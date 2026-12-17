"""Saúde das empresas no TP DASH ADMIN: o que está com problema em cada uma e o aviso por e-mail
quando o agente de uma empresa para de falar com o site.

E-mail (variáveis de ambiente no Render; sem elas o aviso fica desligado e o painel mostra isso).
Com TPDASH_BREVO_CHAVE o envio vai pela API do Brevo (HTTPS, funciona no plano Free do Render, que bloqueia
as portas de SMTP); sem ela, vai pelo SMTP abaixo.
  TPDASH_BREVO_CHAVE=xkeysib-...      chave de API do Brevo (opcional)
  TPDASH_BREVO_REMETENTE=a@x.com      remetente validado no Brevo (padrão: TPDASH_SMTP_DE / TPDASH_SMTP_USUARIO)
  TPDASH_SMTP_HOST=smtp.gmail.com     servidor de envio
  TPDASH_SMTP_PORTA=587               587 (STARTTLS) ou 465 (SSL)
  TPDASH_SMTP_USUARIO=...             login do e-mail que envia
  TPDASH_SMTP_SENHA=...               senha (no Gmail: senha de app)
  TPDASH_SMTP_DE=...                  remetente (padrão: o usuário)
  TPDASH_ALERTA_EMAILS=a@x.com,b@y.com    quem recebe
  TPDASH_ALERTA_MIN=60                minutos sem contato para avisar (padrão 60)

A verificação roda logo depois do batimento do site (a cada 30 min), quando o banco já está acordado:
não acorda o Neon por conta própria.
"""
import datetime as dt
import json
import os
import re
import smtplib
import ssl
import time
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import parseaddr

CHAVE_ENVIADOS = ("_tpdash", "alertas_agentes")    # (empresa_id, chave) em config_empresa


def _env(nome, padrao=""):
    return (os.environ.get(nome) or padrao).strip()


def minutos_alerta():
    try:
        return max(5, int(_env("TPDASH_ALERTA_MIN", "60")))
    except ValueError:
        return 60


def config_email():
    para = [x.strip() for x in _env("TPDASH_ALERTA_EMAILS").replace(";", ",").split(",") if x.strip()]
    host = _env("TPDASH_SMTP_HOST")
    via = "brevo" if _env("TPDASH_BREVO_CHAVE") else ("smtp" if host else "")
    return {"ligado": bool(via and para), "via": via, "host": host, "para": para, "minutos": minutos_alerta()}


def envio_pronto():
    """Há como mandar e-mail (Brevo ou SMTP), mesmo sem a lista de quem recebe os avisos?"""
    return bool(_env("TPDASH_BREVO_CHAVE") or _env("TPDASH_SMTP_HOST"))


def tempo(seg):
    seg = max(0, int(seg))
    if seg < 3600:
        return f"{max(1, seg // 60)} min"
    if seg < 86400:
        h, m = divmod(seg // 60, 60)
        return f"{h} h {m:02d} min" if m else f"{h} h"
    d = seg // 86400
    return f"{d} dia{'s' if d > 1 else ''}"


def _hora(t):
    return dt.datetime.fromtimestamp(t).strftime("%d/%m %H:%M") if t else "nunca"


def _versao(v):
    try:
        return tuple(int(x) for x in str(v).strip().lstrip("vV").split("."))
    except ValueError:
        return None


def problemas(e, visto, copia_em, agora=None, versao_nova=None):
    """Lista de problemas de uma empresa: [{"nivel": "critico"|"alerta"|"info", "texto": ...}]."""
    agora = agora or time.time()
    p = []
    add = lambda n, t: p.append({"nivel": n, "texto": t})  # noqa: E731
    if not e.get("ativa"):
        return p
    if not e.get("tem_chave"):
        add("alerta", "Sem chave do agente: o site não recebe dados desta empresa.")
        return p
    if not visto:
        add("alerta", "O agente ainda não se conectou nenhuma vez.")
    elif not e.get("online"):
        parado = agora - visto
        if parado >= minutos_alerta() * 60:
            add("critico", f"Agente parado há {tempo(parado)} (último contato {_hora(visto)}).")
        else:
            add("alerta", f"Agente sem contato há {tempo(parado)}.")
    sinc = (e.get("agente") or {}).get("sincronizacao") or {}
    if sinc.get("erro"):
        add("alerta", f"Erro na última sincronização: {str(sinc['erro'])[:160]}")
    if copia_em and sinc.get("ativa") is not False and e.get("online"):
        limite = max(3 * 3600, 3 * 60 * int(sinc.get("intervalo_min") or 0))
        if agora - copia_em > limite:
            add("alerta", f"Cópia no site sem atualizar há {tempo(agora - copia_em)}, com o agente conectado.")
    hoje = (e.get("consultas") or {}).get("hoje") or {}
    if hoje.get("erros"):
        add("alerta", f"{hoje['erros']} consulta{'s' if hoje['erros'] > 1 else ''} ao banco com erro hoje.")
    if e.get("filiais_erro") and e.get("online"):      # agente parado já aparece acima
        add("info", f"Erro ao ler as filiais: {e['filiais_erro'][:200]}")
    v = _versao(e.get("versao"))
    if versao_nova and v and v < versao_nova:
        add("info", f"Agente na versão {e['versao']}; a mais nova em uso é {'.'.join(map(str, versao_nova))}.")
    return p


def versao_mais_nova(empresas):
    vs = [v for v in (_versao(e.get("versao")) for e in empresas if e.get("versao")) if v]
    return max(vs) if vs else None


# ------------------------------------------------------------------ aviso por e-mail
class ErroEnvio(Exception):
    """Falha ao mandar o e-mail, com uma mensagem que dá para mostrar na tela."""


def _remetente():
    nome, email = parseaddr(_env("TPDASH_BREVO_REMETENTE") or _env("TPDASH_SMTP_DE") or _env("TPDASH_SMTP_USUARIO"))
    return nome or "TP DASH", email


def _brevo(assunto, texto, para):
    nome, email = _remetente()
    if not email:
        raise ErroEnvio("Falta o remetente: crie TPDASH_BREVO_REMETENTE com um e-mail validado no Brevo.")
    corpo = json.dumps({"sender": {"name": nome, "email": email}, "to": [{"email": x} for x in para],
                        "subject": assunto, "textContent": texto}).encode("utf-8")
    req = urllib.request.Request("https://api.brevo.com/v3/smtp/email", data=corpo, method="POST", headers={
        "api-key": _env("TPDASH_BREVO_CHAVE"), "Content-Type": "application/json", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            r.read()
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8", "replace")).get("message") or ""
        except Exception:  # noqa: BLE001
            msg = ""
        if e.code == 401:
            raise ErroEnvio("O Brevo recusou a chave de API (TPDASH_BREVO_CHAVE). Confira se ela foi copiada inteira "
                            "e se o IP não está bloqueado em Brevo > Segurança > IPs autorizados.") from e
        if "sender" in msg.lower():
            raise ErroEnvio(f"O Brevo não aceitou o remetente {email}: ele precisa estar validado em Brevo > Remetentes. "
                            f"({msg[:150]})") from e
        raise ErroEnvio(f"O Brevo devolveu erro {e.code}: {msg[:200] or e.reason}") from e
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise ErroEnvio(f"Não consegui falar com o Brevo: {getattr(e, 'reason', e)}") from e


def _smtp(assunto, texto, para, host):
    porta = int(_env("TPDASH_SMTP_PORTA", "587") or 587)
    usuario, senha = _env("TPDASH_SMTP_USUARIO"), re.sub(r"\s", "", os.environ.get("TPDASH_SMTP_SENHA") or "")
    msg = EmailMessage()
    msg["Subject"] = assunto
    msg["From"] = _env("TPDASH_SMTP_DE") or usuario
    msg["To"] = ", ".join(para)
    msg.set_content(texto)
    ctx = ssl.create_default_context()
    try:
        if porta == 465:
            with smtplib.SMTP_SSL(host, porta, context=ctx, timeout=15) as s:
                if usuario:
                    s.login(usuario, senha)
                s.send_message(msg)
        else:
            with smtplib.SMTP(host, porta, timeout=15) as s:
                s.starttls(context=ctx)
                if usuario:
                    s.login(usuario, senha)
                s.send_message(msg)
    except smtplib.SMTPAuthenticationError as e:
        raise ErroEnvio("O servidor de e-mail recusou o usuário ou a senha (no Gmail, use uma senha de app).") from e
    except (TimeoutError, ConnectionError, OSError) as e:
        if isinstance(e, smtplib.SMTPException):
            raise ErroEnvio(f"O servidor de e-mail recusou o envio: {e}") from e
        raise ErroEnvio(f"Não consegui conectar em {host}:{porta} ({e}). No plano Free do Render as portas de "
                        "e-mail são bloqueadas: use o Brevo (TPDASH_BREVO_CHAVE).") from e
    except smtplib.SMTPException as e:
        raise ErroEnvio(f"O servidor de e-mail recusou o envio: {e}") from e


def enviar(assunto, texto, cfg=None, para=None):
    """Manda o e-mail pelo Brevo (se houver chave) ou pelo SMTP. Sem `para`, vai para quem recebe os avisos.
    Devolve False se o envio não está configurado; ErroEnvio se tentou e falhou."""
    cfg = cfg or config_email()
    para = list(para or cfg["para"])
    if not para or not cfg["via"]:
        return False
    if cfg["via"] == "brevo":
        _brevo(assunto, texto, para)
    else:
        _smtp(assunto, texto, para, cfg["host"])
    return True


def verificar_alertas(usuarios, vivo, agora=None, log=None):
    """Avisa por e-mail os agentes que pararam (e os que voltaram). Guarda no banco quem já foi avisado,
    para não repetir o e-mail a cada 30 min nem depois de o site reiniciar."""
    cfg = config_email()
    if not cfg["ligado"]:
        return None
    agora = agora or time.time()
    limite = cfg["minutos"] * 60
    est = usuarios.estado_agentes()
    avisados = usuarios.config_empresa(*CHAVE_ENVIADOS) or {}
    parados, voltaram, novo = [], [], dict(avisados)
    for e in usuarios.listar_empresas(so_ativas=True):
        if not e.get("tem_chave"):
            continue
        visto = max((vivo or {}).get(e["id"]) or 0, (est.get(e["id"]) or {}).get("visto") or 0)
        if not visto:
            continue                          # nunca conectou: aparece no painel, não vira e-mail
        if agora - visto >= limite:
            if e["id"] not in avisados:
                parados.append((e["nome"], visto))
                novo[e["id"]] = visto
        elif e["id"] in avisados:
            voltaram.append((e["nome"], avisados[e["id"]]))
            novo.pop(e["id"], None)
    if not parados and not voltaram:
        return {"parados": 0, "voltaram": 0}
    linhas = []
    if parados:
        linhas.append("Agentes parados (sem falar com o TP DASH online):")
        linhas += [f"  - {n}: último contato {_hora(v)} (há {tempo(agora - v)})" for n, v in parados]
        linhas.append("")
    if voltaram:
        linhas.append("Agentes que voltaram a se conectar:")
        linhas += [f"  - {n} (estava parado desde {_hora(v)})" for n, v in voltaram]
        linhas.append("")
    linhas.append("Confira no TP DASH ADMIN. Este aviso é enviado uma vez quando o agente para e outra quando volta.")
    if parados:
        assunto = f"TP DASH: {len(parados)} agente{'s' if len(parados) > 1 else ''} parado{'s' if len(parados) > 1 else ''}"
        assunto += f" ({', '.join(n for n, _ in parados[:3])}{'...' if len(parados) > 3 else ''})"
    else:
        assunto = f"TP DASH: agente{'s' if len(voltaram) > 1 else ''} conectado{'s' if len(voltaram) > 1 else ''} de novo"
    try:
        enviar(assunto, "\n".join(linhas), cfg)
    except Exception as x:  # noqa: BLE001 - e-mail fora do ar: tenta de novo no próximo batimento
        if log:
            log(f"Aviso por e-mail não enviado: {x}")
        return {"erro": str(x)}
    usuarios.gravar_config_empresa(*CHAVE_ENVIADOS, novo, "aviso automático")
    return {"parados": len(parados), "voltaram": len(voltaram)}
