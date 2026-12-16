"""XML e DANFE das notas emitidas (tela Fiscal).

O Puma guarda o XML de cada nota no próprio banco:
- TMOVNFE.XMLASSINADO (NF-e e NFC-e): o nfeProc completo (nota + protocolo), compactado com zlib;
- TMOVNFSE.XMLASSINADO (NFS-e): o XML devolvido pela prefeitura / padrão nacional, em texto.

O DANFE (NF-e), o DANFCE (NFC-e) e o DANFSe (NFS-e padrão nacional) são gerados aqui a partir do XML,
com a biblioteca BrazilFiscalReport. Ela só é carregada na hora de gerar o PDF.
"""
import io
import re
import zipfile
import zlib

from db import ErroBanco

POR_CONSULTA = 40          # notas por consulta ao banco (cada XML tem de 4 a 16 KB)
LIMITE_XML = 1000          # notas por .zip só com XML
LIMITE_DANFE = 200         # notas por .zip com DANFE (gerar o PDF leva um tempo)

_SQL = {
    "nfe": ("SELECT N.IDMOV, M.CODTMV, M.MODELODOC AS MODELO, M.NUMEROMOV AS NUMERO, N.CHAVEACESSO AS CHAVE, "
            "N.STATUSNFE AS ST, N.XMLASSINADO AS XML FROM TMOVNFE N "
            "JOIN TMOV M ON M.IDMOV = N.IDMOV AND M.CODEMPRESA = N.CODEMPRESA "
            "WHERE N.CODEMPRESA = ? AND N.IDMOV IN ({ids})"),
    "nfse": ("SELECT N.IDMOV, M.CODTMV, 'NFSE' AS MODELO, N.NUMERONFSE AS NUMERO, '' AS CHAVE, "
             "N.STATUSNFSE AS ST, N.XMLASSINADO AS XML FROM TMOVNFSE N "
             "JOIN TMOV M ON M.IDMOV = N.IDMOV AND M.CODEMPRESA = N.CODEMPRESA "
             "WHERE N.CODEMPRESA = ? AND N.IDMOV IN ({ids})"),
}
NFE_CANCELADA = 2
NFSE_CANCELADA = 3


class SemXml(Exception):
    """A nota existe, mas não dá para entregar o que foi pedido (sem XML, não autorizada...)."""


def _texto(b):
    if b is None:
        return None
    if isinstance(b, str):
        b = b.encode("utf-8")
    b = bytes(b)
    if b[:1] == b"x":                    # zlib (é como o Puma grava o XML da NF-e e da NFC-e)
        try:
            b = zlib.decompress(b)
        except zlib.error:
            pass
    elif b[:2] == b"\x1f\x8b":           # gzip
        b = zlib.decompress(b, 16 + zlib.MAX_WBITS)
    b = b.strip()
    if not b.startswith(b"<"):
        return None
    if not b.startswith(b"<?xml"):
        b = b'<?xml version="1.0" encoding="UTF-8"?>' + b
    return b


def _chave_do_xml(x):
    m = re.search(rb'Id="(?:NFe|NFS)(\d{44,53})"', x or b"")
    return m.group(1).decode() if m else ""


def buscar(banco, cfg, origem, ids, perm=None):
    """XML das notas pedidas: [{idmov, origem, modelo, numero, chave, st, xml(bytes|None)}]. Só as do usuário."""
    from servicos import tipo_permitido
    if origem not in _SQL:
        raise ValueError("origem")
    if cfg.get("modo") == "demo":
        raise ErroBanco("O banco de demonstração não tem os XML das notas. No banco do Puma esta opção funciona normalmente.")
    ids = list(dict.fromkeys(int(i) for i in ids))
    saida = []
    for k in range(0, len(ids), POR_CONSULTA):
        parte = ids[k:k + POR_CONSULTA]
        cols, linhas, _ = banco.consultar_blob(_SQL[origem].format(ids=",".join("?" * len(parte))), [cfg["empresa"]] + parte)
        for r in linhas:
            d = dict(zip([c.upper() for c in cols], r))
            if not tipo_permitido(perm, d.get("CODTMV")):
                continue
            x = _texto(d.get("XML"))
            modelo = str(d.get("MODELO") or "").strip()
            chave = str(d.get("CHAVE") or "").strip() or _chave_do_xml(x)
            if origem == "nfe" and not modelo and len(chave) >= 22:
                modelo = chave[20:22]
            saida.append({"idmov": int(d["IDMOV"]), "origem": origem, "modelo": modelo or ("NFSE" if origem == "nfse" else "55"),
                          "numero": str(d.get("NUMERO") or "").strip(), "chave": chave,
                          "st": d.get("ST"), "xml": x})
    return saida


def nome(n, ext):
    """Nome do arquivo: chave de acesso (padrão da SEFAZ) ou modelo + número."""
    if n["origem"] == "nfe" and n["chave"]:
        return f"{n['chave']}-{'procNFe' if ext == 'xml' else 'danfe'}.{ext}"
    rot = {"55": "NFe", "65": "NFCe"}.get(n["modelo"], "NFSe")
    num = re.sub(r"[^0-9A-Za-z_-]", "", n["numero"]) or str(n["idmov"])
    return f"{rot}-{num}{'' if ext == 'xml' else '-danfe'}.{ext}"


def pdf(n):
    """DANFE / DANFCE / DANFSe em PDF (bytes). SemXml se a nota não tem XML autorizado."""
    x = n["xml"]
    if not x:
        raise SemXml("Esta nota não tem XML gravado no Puma.")
    try:
        if n["origem"] == "nfe":
            if b"<protNFe" not in x:
                raise SemXml("A nota ainda não foi autorizada pela SEFAZ, então não tem DANFE. O XML pode ser baixado.")
            cancelada = n["st"] == NFE_CANCELADA
            if n["modelo"] == "65":
                from brazilfiscalreport.danfce import Danfce, DanfceConfig
                doc = Danfce(xml=x.decode("utf-8"), config=DanfceConfig(watermark_cancelled=cancelada))
            else:
                from brazilfiscalreport.danfe import Danfe, DanfeConfig
                doc = Danfe(xml=x.decode("utf-8"), config=DanfeConfig(watermark_cancelled=cancelada))
        else:
            if b"<infNFSe" not in x or b"sped.fazenda.gov.br/nfse" not in x:
                raise SemXml("O DANFSe só é gerado para a NFS-e do padrão nacional. O XML desta nota pode ser baixado.")
            from brazilfiscalreport.danfse import Danfse
            doc = Danfse(xml=x.decode("utf-8"))
    except ImportError as e:
        raise SemXml("O gerador de DANFE não está instalado no servidor (pacote brazilfiscalreport).") from e
    except SemXml:
        raise
    except Exception as e:  # noqa: BLE001 - XML fora do esperado: avisa sem derrubar a tela
        raise SemXml(f"Não consegui montar o DANFE desta nota ({str(e)[:120]}).") from e
    return bytes(doc.output())


def zipar(notas, com_xml=True, com_danfe=False, avisos_extra=()):
    """Um .zip com o XML e/ou o DANFE de cada nota, mais um LEIA-ME com o que ficou de fora."""
    buf = io.BytesIO()
    faltas = list(avisos_extra)
    usados = set()

    def gravar(z, arq, dado):
        base, ext = arq.rsplit(".", 1)
        k = 2
        while arq in usados:
            arq = f"{base}-{k}.{ext}"
            k += 1
        usados.add(arq)
        z.writestr(arq, dado)

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n in notas:
            ident = f"{ {'55': 'NF-e', '65': 'NFC-e'}.get(n['modelo'], 'NFS-e')} {n['numero'] or '?'} (movimento {n['idmov']})"
            if not n["xml"]:
                faltas.append(f"{ident}: sem XML gravado no Puma")
                continue
            if com_xml:
                gravar(z, ("xml/" if com_danfe else "") + nome(n, "xml"), n["xml"])
            if com_danfe:
                try:
                    gravar(z, ("danfe/" if com_xml else "") + nome(n, "pdf"), pdf(n))
                except SemXml as e:
                    faltas.append(f"{ident}: {e}")
        if faltas:
            z.writestr("LEIA-ME.txt", "Notas que ficaram de fora ou sem DANFE:\r\n\r\n" + "\r\n".join(faltas) + "\r\n")
    return buf.getvalue()
