"""Envio de e-mail do site (esqueci minha senha). Mesmas variáveis de ambiente do aviso do TP DASH ADMIN:

  TPDASH_BREVO_CHAVE / TPDASH_BREVO_REMETENTE   envio pela API do Brevo (HTTPS; funciona no plano Free do Render)
  TPDASH_SMTP_HOST / _PORTA / _USUARIO / _SENHA / _DE   envio por SMTP (Gmail etc.), quando não há chave do Brevo
"""
import json
import os
import re
import smtplib
import ssl
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import parseaddr


class ErroEnvio(Exception):
    pass


def _env(nome, padrao=""):
    return (os.environ.get(nome) or padrao).strip()


def via():
    return "brevo" if _env("TPDASH_BREVO_CHAVE") else ("smtp" if _env("TPDASH_SMTP_HOST") else "")


def pronto():
    return bool(via())


def _remetente():
    nome, email = parseaddr(_env("TPDASH_BREVO_REMETENTE") or _env("TPDASH_SMTP_DE") or _env("TPDASH_SMTP_USUARIO"))
    return nome or "TP DASH", email


def _brevo(assunto, texto, para):
    nome, email = _remetente()
    if not email:
        raise ErroEnvio("Falta o remetente do Brevo (TPDASH_BREVO_REMETENTE).")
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
        raise ErroEnvio(f"Brevo devolveu erro {e.code}: {msg[:200] or e.reason}") from e
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise ErroEnvio(f"Não consegui falar com o Brevo: {getattr(e, 'reason', e)}") from e


def _smtp(assunto, texto, para):
    host = _env("TPDASH_SMTP_HOST")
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
    except (smtplib.SMTPException, OSError) as e:
        raise ErroEnvio(f"Falha no SMTP {host}:{porta}: {e}") from e


def enviar(assunto, texto, para):
    para = [p for p in para if p]
    if not para:
        return False
    v = via()
    if v == "brevo":
        _brevo(assunto, texto, para)
    elif v == "smtp":
        _smtp(assunto, texto, para)
    else:
        raise ErroEnvio("O envio de e-mail não está configurado no servidor.")
    return True
