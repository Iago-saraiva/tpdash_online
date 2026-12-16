"""Campos que o usuário pode incluir nas tabelas pelo botão "Mudar grade".

Cada tela tem uma lista fechada de campos (id, expressão SQL, rótulo). O navegador só manda os ids;
a expressão vem sempre daqui, então nada do que o usuário escolhe entra no SQL como texto.
As expressões usam os apelidos das consultas de cada tela (M = TMOV, C = FCFO, L = FLAN, P = TPRODUTO).
"""

_MOV = [
    ("X_SERIE", "M.SERIE", "Série"),
    ("X_FILIAL", "M.CODFILIAL", "Filial"),
    ("X_DATASAIDA", "M.DATASAIDA", "Data de saída"),
    ("X_DATAENTREGA", "M.DATAENTREGA", "Data de entrega"),
    ("X_CODCPG", "M.CODCPG", "Cond. pagamento"),
    ("X_VALORTOTALPRODUTO", "M.VALORTOTALPRODUTO", "Total produtos"),
    ("X_VALORTOTALSERVICO", "M.VALORTOTALSERVICO", "Total serviços"),
    ("X_VALORDESCITENS", "M.VALORDESCITENS", "Desconto nos itens"),
    ("X_VALORDESC", "M.VALORDESC", "Desconto"),
    ("X_VALORFRETE", "M.VALORFRETE", "Frete"),
    ("X_VALORSEGURO", "M.VALORSEGURO", "Seguro"),
    ("X_VALORDESP", "M.VALORDESP", "Despesas"),
    ("X_PESOBRUTO", "M.PESOBRUTO", "Peso bruto"),
    ("X_PESOLIQUIDO", "M.PESOLIQUIDO", "Peso líquido"),
    ("X_CODTRA", "M.CODTRA", "Transportadora"),
    ("X_PLACA", "M.PLACA", "Placa"),
    ("X_CODLOC", "M.CODLOC", "Local de estoque"),
    ("X_CODUSUARIO", "M.CODUSUARIO", "Usuário que lançou"),
    ("X_SEGUNDONUMERO", "M.SEGUNDONUMERO", "Segundo número"),
    ("X_CAMPOLIVRE1", "M.CAMPOLIVRE1", "Campo livre 1"),
    ("X_CAMPOLIVRE2", "M.CAMPOLIVRE2", "Campo livre 2"),
    ("X_CAMPOLIVRE3", "M.CAMPOLIVRE3", "Campo livre 3"),
    ("X_FANTASIA", "C.NOMEFANTASIA", "Nome fantasia do cliente"),
    ("X_CPF_CNPJ", "C.CGCCFO", "CPF/CNPJ do cliente"),
    ("X_CIDADE", "C.CIDADE", "Cidade do cliente"),
    ("X_UF", "C.CODETD", "UF do cliente"),
    ("X_TELEFONE", "C.TELEFONE", "Telefone do cliente"),
]

CATALOGO = {
    "movimentos": _MOV,
    "fiscal": [c for c in _MOV if c[0] not in ("X_FILIAL", "X_SERIE", "X_CPF_CNPJ")] + [
        ("X_VALORBRUTO", "M.VALORBRUTO", "Valor bruto"),
        ("X_SUBTOTAL", "M.VALOROUTROS", "Subtotal"),
    ],
    "financeiro": [
        ("X_FILIAL", "L.CODFILIAL", "Filial"),
        ("X_NPARCELA", "L.NPARCELA", "Nº da parcela"),
        ("X_SEGUNDONUMERO", "L.SEGUNDONUMERO", "Segundo número"),
        ("X_NOSSONUMERO", "L.NOSSONUMERO", "Nosso número"),
        ("X_CODPORT", "L.CODPORT", "Portador"),
        ("X_CODFORMA", "L.CODFORMA", "Forma de pagamento"),
        ("X_DATAPREVBAIXA", "L.DATAPREVBAIXA", "Previsão de baixa"),
        ("X_DATAPAG", "L.DATAPAG", "Data de pagamento"),
        ("X_DATADIGITACAO", "L.DATADIGITACAO", "Data de digitação"),
        ("X_VALORJUROS", "L.VALORJUROS", "Juros"),
        ("X_VALORMULTA", "L.VALORMULTA", "Multa"),
        ("X_VALORDESCONTO", "L.VALORDESCONTO", "Desconto"),
        ("X_NUMEROCHEQUE", "L.NUMEROCHEQUE", "Nº do cheque"),
        ("X_IDMOV", "L.IDMOV", "Movimento de origem"),
        ("X_USUARIO", "L.USUARIO", "Usuário"),
        ("X_CODVEN", "L.CODVEN", "Vendedor"),
        ("X_FANTASIA", "C.NOMEFANTASIA", "Nome fantasia"),
        ("X_CPF_CNPJ", "C.CGCCFO", "CPF/CNPJ"),
        ("X_CIDADE", "C.CIDADE", "Cidade"),
        ("X_UF", "C.CODETD", "UF"),
        ("X_TELEFONE", "C.TELEFONE", "Telefone"),
    ],
    "clientes": [
        ("X_INSCRESTADUAL", "C.INSCRESTADUAL", "Inscrição estadual"),
        ("X_INSCRMUNICIPAL", "C.INSCRMUNICIPAL", "Inscrição municipal"),
        ("X_RUA", "C.RUA", "Rua"),
        ("X_NUMERO", "C.NUMERO", "Número"),
        ("X_BAIRRO", "C.BAIRRO", "Bairro"),
        ("X_CEP", "C.CEP", "CEP"),
        ("X_TELEFONE2", "C.TELEFONE2", "Telefone 2"),
        ("X_CONTATO", "C.CONTATO", "Contato"),
        ("X_CODVEN", "C.CODVEN", "Vendedor"),
        ("X_CODCPG", "C.CODCPG", "Cond. pagamento"),
        ("X_CODREGIAO", "C.CODREGIAO", "Região"),
        ("X_DATANASC", "C.DATANASC", "Data de nascimento"),
        ("X_DATAULTMOV", "C.DATAULTMOVIMENTO", "Último movimento"),
        ("X_VALOREMABERTO", "C.VALOREMABERTO", "Valor em aberto"),
        ("X_DESCONTOMAX", "C.DESCONTOMAX", "Desconto máximo"),
        ("X_CAMPOLIVRE", "C.CAMPOLIVRE", "Campo livre"),
    ],
    "produtos": [
        ("X_CODPRD", "P.CODPRD", "Cód. interno"),
        ("X_CODBARRAS", "P.CODBARRAS", "Código de barras"),
        ("X_CODIGOREDUZIDO", "P.CODIGOREDUZIDO", "Código reduzido"),
        ("X_CODUNDCOMPRA", "P.CODUNDCOMPRA", "Und. compra"),
        ("X_PRECO2", "P.PRECO2", "Preço 2"),
        ("X_PRECO3", "P.PRECO3", "Preço 3"),
        ("X_PRECO4", "P.PRECO4", "Preço 4"),
        ("X_PRECO5", "P.PRECO5", "Preço 5"),
        ("X_CUSTOUNITARIO", "P.CUSTOUNITARIO", "Custo unitário"),
        ("X_ULTPRECOCOMPRA", "P.ULTPRECOCOMPRA", "Último preço de compra"),
        ("X_ULTPRECOVENDA", "P.ULTPRECOVENDA", "Último preço de venda"),
        ("X_MARGEM", "P.MARGEMBRUTALUCRO", "Margem bruta"),
        ("X_ESTOQUEMINIMO", "P.ESTOQUEMINIMO", "Estoque mínimo"),
        ("X_ESTOQUEMAXIMO", "P.ESTOQUEMAXIMO", "Estoque máximo"),
        ("X_PONTOPEDIDO", "P.PONTOPEDIDO", "Ponto de pedido"),
        ("X_PESOBRUTO", "P.PESOBRUTO", "Peso bruto"),
        ("X_PESOLIQUIDO", "P.PESOLIQUIDO", "Peso líquido"),
        ("X_PRATELEIRA", "P.PRATELEIRA", "Prateleira"),
        ("X_MARCA", "P.CODFAB", "Fabricante"),
        ("X_DTCADASTRO", "P.DTCADASTRAMENTO", "Data de cadastro"),
        ("X_DTULTIMACOMPRA", "P.DTULTIMACOMPRA", "Última compra"),
        ("X_DTULTIMAVENDA", "P.DTULTIMAVENDA", "Última venda"),
        ("X_CLASSEABC", "P.CLASSIFICACAOABC", "Curva ABC"),
    ],
}

import re

_NUM = re.compile(r"\.(VALOR|PRECO|PESO|CUSTO|MARGEM|ESTOQUE|PONTOPEDIDO|DESCONTO|ULTPRECO|LIMITE)", re.I)
NUMERICOS = {i for lista_ in CATALOGO.values() for i, e, _r in lista_ if _NUM.search(e)}

_POR_ID = {tela: {i: (e, r) for i, e, r in lista} for tela, lista in CATALOGO.items()}


def lista(tela):
    """[{id, rotulo}] dos campos que podem ser incluídos na tela."""
    return [{"id": i, "rotulo": r} for i, _e, r in CATALOGO.get(tela, [])]


def rotulos(tela):
    return {i: r for i, _e, r in CATALOGO.get(tela, [])}


def escolhidos(tela, texto):
    """Ids pedidos pelo navegador (parâmetro "campos"), só os que existem no catálogo da tela."""
    validos = _POR_ID.get(tela, {})
    vistos = []
    for i in str(texto or "").split(","):
        i = i.strip().upper()
        if i in validos and i not in vistos:
            vistos.append(i)
    return vistos[:30]


def incluir(sql, tela, texto):
    """Acrescenta os campos escolhidos ao SELECT (antes do primeiro FROM). Devolve (sql, ids)."""
    ids = escolhidos(tela, texto)
    if not ids:
        return sql, []
    pos = sql.find("\nFROM ")
    if pos < 0:
        return sql, []
    extra = "".join(f", {_POR_ID[tela][i][0]} AS {i}" for i in ids)
    return sql[:pos] + extra + sql[pos:], ids
