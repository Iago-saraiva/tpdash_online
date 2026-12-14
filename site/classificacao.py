"""Classificação automática dos tipos de movimento (TTIPOMOV) em grupos de negócio.

Cada empresa do Puma monta os seus tipos de movimento do seu jeito: "2.2.03 Pedido de Venda" é a venda de
verdade numa loja, e "2.2.22 NFe Simples Remessa" não é venda numa empresa de serviços. Para o painel
mostrar números certos em qualquer segmento sem configurar tela por tela, cada tipo cai em um grupo:

    venda, devolucao_venda, pedido_venda, outras_saidas,
    compra, devolucao_compra, pedido_compra, outras_entradas,
    producao, os, transferencia, ajuste, outros

A regra usa, nesta ordem:
  1. o nome dos grupos pai no próprio Puma (ex.: "1.3 Devoluções de Compra", "3.1 Transferências");
  2. a árvore padrão de códigos do Puma (1.1 pedidos de compra, 2.2 movimentos de venda, 4.1 reajustes...);
  3. os campos do tipo: FATURA (gera financeiro), TIPONATUREZANOTA (E/S), GERAMOVPED;
  4. palavras do nome do tipo (pedido, orçamento, consumo, produção...).
O ADMIN pode corrigir qualquer tipo; a correção sempre vale mais que a regra automática.
"""
import datetime as dt
import re
import unicodedata

GRUPOS = {
    "venda":            {"rotulo": "Vendas e serviços faturados", "lado": "S", "ordem": 1},
    "devolucao_venda":  {"rotulo": "Devoluções de venda", "lado": "E", "ordem": 2},
    "pedido_venda":     {"rotulo": "Pedidos e orçamentos de venda", "lado": "S", "ordem": 3},
    "outras_saidas":    {"rotulo": "Outras saídas (remessas, controles)", "lado": "S", "ordem": 4},
    "compra":           {"rotulo": "Compras", "lado": "E", "ordem": 5},
    "devolucao_compra": {"rotulo": "Devoluções de compra", "lado": "S", "ordem": 6},
    "pedido_compra":    {"rotulo": "Pedidos e solicitações de compra", "lado": "E", "ordem": 7},
    "outras_entradas":  {"rotulo": "Outras entradas (retornos, remessas)", "lado": "E", "ordem": 8},
    "producao":         {"rotulo": "Produção e consumo interno", "lado": "", "ordem": 9},
    "os":               {"rotulo": "Ordens de serviço", "lado": "", "ordem": 10},
    "transferencia":    {"rotulo": "Transferências", "lado": "", "ordem": 11},
    "ajuste":           {"rotulo": "Ajustes e inventário de estoque", "lado": "", "ordem": 12},
    "outros":           {"rotulo": "Outros", "lado": "", "ordem": 13},
}

CHAVE_CONFIG = "classificacao_tipos"      # config_empresa: {codtmv: grupo} com as correções do ADMIN

# colunas lidas do TTIPOMOV; bancos antigos ou a cópia podem não ter todas (aí lê só código e nome)
_COLS = ["FATURA", "TIPONATUREZANOTA", "GERAMOVPED", "TIPOMOVCOMPRA", "PAGOURECLAN"]


def _txt(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", s.upper()).strip()


def _tem(txt, padrao):
    return re.search(padrao, txt) is not None


_PEDIDO = r"\bPEDIDO|(?<!SEM )ORCAMENTO|SOLICITAC|COTAC|REQUISIC|LISTA DE MATERI|EMPENHO"
_PRODUCAO = r"PRODUCAO|PRODUZID|MATERIA.?PRIMA|CONSUMO INTERNO|BAIXA P/? ?CONSUMO|BAIXA POR PERDA|\bPERDA\b|APLICAD|CLASSIFICACAO DE ITENS"
_DEVOL = r"DEVOLU|RETORNO"
_NAO_VENDA = r"REMESSA|EMPRESTIMO|COMODATO|BONIFICA|AMOSTRA|\bTROCA|CONSIGNA|DEMONSTRAC|RATEIO"
_DOC_FISCAL = r"\bNF|NOTA FISCAL|NOTAS FISCAIS|CUPOM"
_OS = r"ORDE[MN]S? DE SERVIC|\bOS\b|MANUTENCAO DE VEIC|CONTROLE DE FROTA"
_TRANSF = r"TRANSFER"
_AJUSTE = r"REAJUSTE|AJUSTE|INVENTARIO|SALDO"
_ENTRADA = r"COMPRA|ENTRADA"
_SAIDA = r"VENDA|SAIDA|FATURAMENTO|SERVICO"


def _flag(v):
    v = str(v or "").strip().upper()
    return v[:1] if v else ""


def _familia_por_nome(nome, lado):
    """Família pelo nome de um grupo pai. lado = 'E'/'S'/'' (vem do grupo de 1º nível)."""
    if _tem(nome, _DEVOL):
        if _tem(nome, r"COMPRA"):
            return "devolucao_compra"
        if _tem(nome, r"VENDA"):
            return "devolucao_venda"
        return {"E": "devolucao_compra", "S": "devolucao_venda"}.get(lado, "")
    if _tem(nome, r"PEDIDO|ORCAMENTO|SOLICITAC|COTAC"):
        if _tem(nome, r"COMPRA"):
            return "pedido_compra"
        if _tem(nome, r"VENDA"):
            return "pedido_venda"
        return {"E": "pedido_compra", "S": "pedido_venda"}.get(lado, "")
    if _tem(nome, _OS):
        return "os"
    if _tem(nome, _TRANSF):
        return "transferencia"
    if _tem(nome, _AJUSTE):
        return "ajuste"
    if _tem(nome, r"CONSUMO|PRODUCAO"):
        return "producao"
    if _tem(nome, _ENTRADA):
        return "compra"
    if _tem(nome, _SAIDA):
        return "venda"
    return ""


# árvore padrão do Puma, usada quando o nome do grupo pai não diz nada
_ARVORE = {"1.1": "pedido_compra", "1.2": "compra", "1.3": "devolucao_compra", "2.1": "pedido_venda",
           "2.2": "venda", "2.3": "devolucao_venda", "2.4": "os", "2.5": "os", "3.1": "transferencia",
           "3.2": "transferencia", "4.1": "ajuste", "1": "compra", "2": "venda", "3": "transferencia", "4": "outros"}


def classificar(cod, nome, campos, grupos_pai):
    """Devolve (grupo, motivo) para um tipo de movimento.
    campos: dict com FATURA, TIPONATUREZANOTA, GERAMOVPED... (pode vir vazio).
    grupos_pai: {"1": "Entradas/Compras", "1.2": "Movimentos de Compra", ...} do mesmo banco."""
    cod = str(cod or "").strip()
    n = _txt(nome)
    partes = cod.split(".")
    p1 = partes[0] if partes else ""
    p2 = ".".join(partes[:2]) if len(partes) >= 2 else ""
    fatura = _flag(campos.get("FATURA"))           # T / F / "" (desconhecido)
    natureza = _flag(campos.get("TIPONATUREZANOTA"))   # E / S / ""
    nome1 = _txt(grupos_pai.get(p1, ""))
    nome2 = _txt(grupos_pai.get(p2, "")) if p2 else ""

    lado = ""
    if _tem(nome1, _ENTRADA):
        lado = "E"
    elif _tem(nome1, _SAIDA):
        lado = "S"
    elif p1 in ("1", "2"):
        lado = "E" if p1 == "1" else "S"
    elif natureza in ("E", "S"):
        lado = natureza

    familia, motivo = "", ""
    if nome2:
        familia = _familia_por_nome(nome2, lado)
        if familia:
            motivo = f"grupo {p2} {grupos_pai.get(p2, '').strip()}"
    if not familia and nome1 and p1 not in ("1", "2"):
        familia = _familia_por_nome(nome1, lado)
        if familia:
            motivo = f"grupo {p1} {grupos_pai.get(p1, '').strip()}"
    if not familia:
        familia = _ARVORE.get(p2) or _ARVORE.get(p1) or ""
        if familia:
            motivo = f"código {p2 or p1} do Puma"
    if not familia:
        if natureza == "S":
            familia, motivo = "venda", "nota de saída"
        elif natureza == "E":
            familia, motivo = "compra", "nota de entrada"
        else:
            return "outros", "sem grupo reconhecido"
    if familia in ("compra", "pedido_compra", "devolucao_venda"):
        lado = lado or "E"
    elif familia in ("venda", "pedido_venda", "devolucao_compra"):
        lado = lado or "S"

    # o nome do próprio tipo e os campos refinam a família
    if familia in ("pedido_compra", "pedido_venda") and fatura == "T" and not _tem(n, _PEDIDO) \
            and _tem(n, r"ENTRADA|\bNF|NOTA|CTE|CONHECIMENTO"):
        familia, motivo = ("compra" if familia == "pedido_compra" else "venda"), motivo + " · é nota, não pedido"
    if fatura != "T" and _tem(n, _PEDIDO) and familia in ("venda", "compra", "pedido_venda", "pedido_compra"):
        g = "pedido_compra" if lado == "E" or familia in ("compra", "pedido_compra") else "pedido_venda"
        return g, ("pedido/orçamento pelo nome" if familia not in ("pedido_venda", "pedido_compra") else motivo)
    if fatura != "T" and _tem(n, _PRODUCAO):
        return "producao", "produção/consumo pelo nome"
    if familia in ("pedido_venda", "pedido_compra", "os", "transferencia", "ajuste", "producao", "outros"):
        return familia, motivo

    tipo_sai = familia in ("venda", "devolucao_compra")
    if familia in ("venda", "compra", "devolucao_venda", "devolucao_compra") and _tem(n, _NAO_VENDA):
        return ("outras_saidas" if tipo_sai else "outras_entradas"), motivo + " · remessa, empréstimo ou rateio pelo nome"
    if fatura == "T":
        return familia, motivo + " · gera financeiro"
    if fatura == "F" and familia == "venda" and _tem(n, _DOC_FISCAL):
        return "outras_saidas", motivo + " · nota sem financeiro (a venda é contada no movimento que gera o financeiro)"
    if fatura == "F":
        return ("outras_saidas" if tipo_sai else "outras_entradas"), motivo + " · não gera financeiro"
    # FATURA desconhecido (banco sem o campo): decide pelo nome
    if familia == "venda" and not _tem(n, r"VENDA|SERVICO|NF|FATUR|CUPOM|RECIBO"):
        return "outras_saidas", motivo + " · nome não indica venda"
    if familia == "compra" and not _tem(n, r"COMPRA|NF|NOTA|AQUISIC|CTE|FRETE"):
        return "outras_entradas", motivo + " · nome não indica compra"
    return familia, motivo


def ler_tipos(banco, empresa):
    """Linhas do TTIPOMOV desta empresa como dicts (com os campos que o banco tiver)."""
    cols = ", ".join(_COLS)
    try:
        c, linhas, _ = banco.consultar(f"SELECT CODTIPOMOV, NOME, {cols} FROM TTIPOMOV WHERE CODEMPRESA = ?", (empresa,), None)
    except Exception:  # noqa: BLE001 - banco sem algum dos campos (demonstração, versão antiga, cópia parcial)
        c, linhas, _ = banco.consultar("SELECT CODTIPOMOV, NOME FROM TTIPOMOV WHERE CODEMPRESA = ?", (empresa,), None)
    return [dict(zip([x.upper() for x in c], linha)) for linha in linhas]


def uso_tipos(banco, empresa, meses=12):
    """{codtmv: (quantidade, valor)} dos movimentos não cancelados dos últimos meses."""
    ini = (dt.date.today() - dt.timedelta(days=int(meses * 30.5))).isoformat()
    try:
        c, linhas, _ = banco.consultar(
            "SELECT CODTMV, COUNT(*), SUM(VALORLIQUIDO) FROM TMOV WHERE CODEMPRESA = ? AND DATAEMISSAO >= ? "
            "AND (STATUS IS NULL OR STATUS <> 'C') GROUP BY CODTMV", (empresa, ini), None)
    except Exception:  # noqa: BLE001
        return {}
    return {str(r[0] or "").strip(): (int(r[1] or 0), float(r[2] or 0)) for r in linhas}


def classificar_todos(tipos, ajustes=None):
    """Lista de tipos (só os de 3º nível ou mais, que são os que recebem movimentos) com o grupo
    automático, o motivo e o grupo final (correção do ADMIN, se houver)."""
    ajustes = ajustes or {}
    pais = {}
    for t in tipos:
        cod = str(t.get("CODTIPOMOV") or "").strip()
        if cod and cod.count(".") <= 1:
            pais[cod] = str(t.get("NOME") or "")
    saida = []
    for t in tipos:
        cod = str(t.get("CODTIPOMOV") or "").strip()
        if not cod or cod in pais:
            continue
        auto, motivo = classificar(cod, t.get("NOME"), t, pais)
        final = ajustes.get(cod) if ajustes.get(cod) in GRUPOS else auto
        saida.append({"cod": cod, "nome": str(t.get("NOME") or "").strip(), "auto": auto, "motivo": motivo,
                      "grupo": final, "ajustado": final != auto,
                      "fatura": _flag(t.get("FATURA")), "natureza": _flag(t.get("TIPONATUREZANOTA"))})
    saida.sort(key=lambda x: [int(p) if p.isdigit() else p for p in x["cod"].split(".")])
    return saida


def mapa(tipos_classificados):
    """{codtmv: grupo} pronto para as telas usarem."""
    return {t["cod"]: t["grupo"] for t in tipos_classificados}


def grupos_lista():
    return [{"id": k, **v} for k, v in sorted(GRUPOS.items(), key=lambda kv: kv[1]["ordem"])]


def limpar_ajustes(d, validos):
    """Valida o que veio da tela: só códigos existentes e grupos conhecidos."""
    out = {}
    for cod, g in (d or {}).items():
        cod = str(cod).strip()[:20]
        if cod in validos and g in GRUPOS:
            out[cod] = g
    return out
