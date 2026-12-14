"""Quais módulos do menu a empresa realmente usa.

Uma loja de NFC-e não tem frota; uma empresa de obras por orçamento não emite nota. Em vez de cada
empresa configurar o menu, o painel olha o banco (últimos 12 meses) e esconde o que não tem uso:

    fiscal         notas em TMOVNFE (NF-e/NFC-e) ou TMOVNFSE (NFS-e)
    financeiro     lançamentos em FLAN
    estoque        produtos com saldo em TPRODSALDO (vale também para Movimentações)
    frotas         movimentos com máquina (TMOV.CODMAQUINA) ou movimentos do Frotas já escolhidos

O ADMIN pode forçar "sempre mostrar" ou "esconder" cada um. Esconder só tira do menu: a permissão do
usuário continua a mesma e um link direto ainda abre a tela.
Se a verificação der erro no banco, o módulo continua aparecendo (melhor sobrar do que sumir).
"""
import datetime as dt

CHAVE_CONFIG = "modulos_menu"      # config_empresa: {modulo: "mostrar" | "esconder"}

# módulo -> texto da regra (aparece na tela do ADMIN)
VERIFICADOS = {
    "fiscal": "notas fiscais emitidas",
    "financeiro": "lançamentos financeiros",
    "estoque": "produtos com saldo",
    "movimentacoes": "produtos com saldo",
    "frotas": "movimentos com máquina",
}
UNIDADE = {"fiscal": "notas", "financeiro": "lançamentos", "estoque": "produtos", "movimentacoes": "produtos",
           "frotas": "movimentos"}


def _contar(banco, sql, params):
    _, linhas, _ = banco.consultar(sql, params, 1)
    return int(linhas[0][0] or 0) if linhas else 0


def detectar(banco, empresa, frota_configurada=False):
    """{modulo: {"qtd": n | None, "usado": bool, "erro": str}} para os módulos verificados."""
    ini = dt.date.today() - dt.timedelta(days=366)
    r = {}

    def medir(mod, fn, erro_esconde=False):
        try:
            n = fn()
            r[mod] = {"qtd": n, "usado": n > 0, "erro": ""}
        except Exception as e:  # noqa: BLE001 - tabela/coluna que não existe neste banco
            r[mod] = {"qtd": None, "usado": not erro_esconde, "erro": str(e)[:200]}

    def fiscal():
        n = 0
        for tab in ("TMOVNFE", "TMOVNFSE"):
            try:
                n += _contar(banco, f"SELECT COUNT(*) FROM {tab} N JOIN TMOV M ON M.IDMOV = N.IDMOV AND M.CODEMPRESA = N.CODEMPRESA "
                                    "WHERE M.CODEMPRESA = ? AND M.DATAEMISSAO >= ?", (empresa, ini))
            except Exception:  # noqa: BLE001 - banco sem NFS-e (ou sem NF-e)
                if tab == "TMOVNFE":
                    raise
        return n

    medir("fiscal", fiscal)
    medir("financeiro", lambda: _contar(banco, "SELECT COUNT(*) FROM FLAN WHERE CODEMPRESA = ? AND DATAEMISSAO >= ?", (empresa, ini)))
    medir("estoque", lambda: _contar(banco, "SELECT COUNT(*) FROM TPRODSALDO WHERE CODEMPRESA = ? AND SALDOFISICO1 <> 0", (empresa,)))
    r["movimentacoes"] = dict(r["estoque"])
    medir("frotas", lambda: _contar(banco, "SELECT COUNT(*) FROM TMOV WHERE CODEMPRESA = ? AND CODMAQUINA IS NOT NULL "
                                           "AND CODMAQUINA <> '' AND DATAEMISSAO >= ?", (empresa, ini)), erro_esconde=True)
    if frota_configurada:
        r["frotas"]["usado"] = True
    return r


def ocultos(deteccao, ajustes):
    """Módulos que saem do menu: os sem uso (automático) e os que o ADMIN mandou esconder."""
    ajustes = ajustes or {}
    out = set()
    for mod, d in deteccao.items():
        escolha = ajustes.get(mod)
        if escolha == "esconder" or (escolha != "mostrar" and not d["usado"]):
            out.add(mod)
    return out


def limpar_ajustes(d):
    return {m: v for m, v in (d or {}).items() if m in VERIFICADOS and v in ("mostrar", "esconder")}
