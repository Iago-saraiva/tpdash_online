// Documento (movimento) na gaveta: cabeçalho, itens e PDF.
import { Fragment, useEffect, useState } from "react";
import { api, baixar } from "../api";
import { DADOS } from "../dados";
import { F, fmtCel, fmtData, rotuloCol, sem$ } from "../formatos";
import { Campos, useGaveta } from "./Gaveta";
import { Tabela, type DadosTabela } from "./Tabela";

type Trb = [string, string, number, number | null, number];
interface Resp {
  cabecalho: DadosTabela; itens: DadosTabela;
  tributos_item?: Record<string, Trb[]> | null; tributos_nota?: [string, string, number, number | null, number, string][]; retido?: number;
}

const ROT_ITENS: Record<string, string> = { CFOP: "CFOP", CST: "CST", CST_PISCOFINS: "CST PIS/COFINS", REGRA_TRIBUTARIA: "Regra tributária", CCLASSTRIB: "cClassTrib" };
const EXTRAS = ["CODPRD_INT", "REGRA_TRIBUTARIA", "CCLASSTRIB"];
const n2 = (v: number) => sem$(F.moeda(v));

/** Tabela de tributos no formato do Puma: Tributo, Descrição, Base Cálculo, % Alíquota, Valor. */
function TabelaTributos({ linhas, retido }: { linhas: (Trb | [string, string, number, number | null, number, string])[]; retido?: boolean }) {
  return <table className="dados tributos-item">
    <thead><tr><th>Tributo</th><th>Descrição</th><th className="num">Base Cálculo</th><th className="num">% Alíquota</th><th className="num">Valor</th>
      {retido && <th>Retido</th>}</tr></thead>
    <tbody>{linhas.map((t, j) => <tr key={j}>
      <td><b>{t[0]}</b></td><td>{t[1]}</td><td className="num">{n2(t[2])}</td>
      <td className="num">{t[3] === null ? "" : n2(t[3])}</td><td className="num">{n2(t[4])}</td>
      {retido && <td>{t[5]}</td>}</tr>)}</tbody>
  </table>;
}

/** Itens com os tributos de cada um logo abaixo (TTRBMOV), mais regra tributária e cClassTrib do item. */
function ItensComTributos({ itens, trb }: { itens: DadosTabela; trb: Record<string, Trb[]> }) {
  const cols = itens.colunas.map((c, i) => ({ c, i })).filter((x) => !EXTRAS.includes(x.c));
  const num = new Set(cols.filter((x) => itens.linhas.some((r) => typeof r[x.i] === "number")).map((x) => x.i));
  const iSeq = itens.colunas.indexOf("SEQ"), iTot = itens.colunas.indexOf("TOTAL");
  const iReg = itens.colunas.indexOf("REGRA_TRIBUTARIA"), iCls = itens.colunas.indexOf("CCLASSTRIB");
  const total = itens.linhas.reduce((a, r) => a + ((r[iTot] as number) || 0), 0);
  return <div className="tabela-wrap" style={{ maxHeight: "none" }}><table className="dados itens-trb">
    <thead><tr>{cols.map(({ c, i }) => <th key={i} className={num.has(i) ? "num" : undefined}>{ROT_ITENS[c] || rotuloCol(c)}</th>)}</tr></thead>
    <tbody>{itens.linhas.map((r, k) => {
      const t = trb[String(r[iSeq])] || [];
      const reg = iReg >= 0 ? r[iReg] : null, cls = iCls >= 0 ? r[iCls] : null;
      return <Fragment key={k}>
        <tr className="item-com-trb">
          {cols.map(({ c, i }) => <td key={i} className={num.has(i) ? "num" : undefined}>{fmtCel(c, r[i])}</td>)}
        </tr>
        {(t.length > 0 || !!reg || !!cls) && <tr className="linha-trb"><td />
          <td colSpan={cols.length - 1} style={{ padding: "2px 10px 12px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 24px", fontSize: 12, margin: "2px 0 6px", color: "var(--texto-2)" }}>
              <span>Regra tributária: <b style={{ color: "var(--texto)" }}>{String(reg || "—")}</b></span>
              <span>cClassTrib: <b style={{ color: "var(--texto)" }}>{String(cls || "—")}</b></span>
            </div>
            {t.length > 0 && <TabelaTributos linhas={t} />}
          </td></tr>}
      </Fragment>;
    })}</tbody>
    <tfoot><tr>{cols.map(({ i }, k) => <td key={i} className={i === iTot ? "num" : undefined}>{i === iTot ? n2(total) : k === 0 ? "Total" : ""}</td>)}</tr></tfoot>
  </table></div>;
}

export function Erro({ msg, tipo = "erro" }: { msg: string; tipo?: string }) {
  return msg ? <div className={"aviso " + tipo}>{msg}</div> : null;
}

/** Abre o documento na gaveta. `voltar`: botão para voltar à janela anterior (ficha, produto). */
export function useAbrirDocumento() {
  const g = useGaveta();
  return (idmov: unknown, voltar?: () => void, rotuloVoltar?: string) =>
    g.abrir({ titulo: "Carregando…", larga: true, corpo: <Documento idmov={String(idmov)} voltar={voltar} rotuloVoltar={rotuloVoltar} /> });
}

function Documento({ idmov, voltar, rotuloVoltar }: { idmov: string; voltar?: () => void; rotuloVoltar?: string }) {
  const g = useGaveta();
  const [d, setD] = useState<Resp | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    api<Resp>("/api/movimentos/" + idmov).then((x) => {
      if (!x.cabecalho.linhas.length) { g.titulo("Documento"); setErro("Documento não encontrado ou não liberado para você."); return; }
      const c = x.cabecalho.colunas, r = x.cabecalho.linhas[0];
      g.titulo(`DOCUMENTO ${r[c.indexOf("DOCUMENTO")] || ""}`);
      setD(x);
    }).catch((e) => setErro(e.message));
  }, [idmov]);  // eslint-disable-line react-hooks/exhaustive-deps

  let corpo = null;
  if (d) {
    const c = d.cabecalho.colunas, r = d.cabecalho.linhas[0];
    const v = (n: string) => r[c.indexOf(n)] as string | number | null;
    const pdf = () => baixar(`/api/relatorio/documentos?ini=1900-01-01&fim=2999-12-31&cancelados=1&cliente=${encodeURIComponent(String(v("CODCFO") || ""))}` +
      `&tipos=${encodeURIComponent(String(v("CODTMV") || ""))}&doc=${idmov}&formato=pdf`).catch((e) => setErro(e.message));
    corpo = <>
      <Campos pares={[
        ["Tipo", `${v("CODTMV") || ""} ${v("TIPO") || ""}`], ["Emissão", fmtData(v("EMISSAO"))], ["Status", v("STATUS")],
        ["Cliente", `${v("CODCFO") || ""} ${v("CLIENTE") || ""}`], ["Vendedor", v("VENDEDOR")], ["Valor bruto", F.moeda(v("VALOR_BRUTO") as number)], ["Subtotal", F.moeda(v("SUBTOTAL") as number)], ["Valor líquido", F.moeda(v("VALOR") as number)],
        ["Centro de custo", v("CENTRO_CUSTO")], ["Departamento", v("DEPARTAMENTO")],
      ]} />
      {d.tributos_item && Object.keys(d.tributos_item).length > 0
        ? <ItensComTributos itens={d.itens} trb={d.tributos_item} />
        : <div><Tabela dados={d.itens} porPagina={500} ocultar={["CODPRD_INT"]} rotulos={ROT_ITENS} /></div>}
      {d.tributos_item === null && <Erro tipo="neutro" msg="Não consegui ler os tributos deste documento agora." />}
      {!!d.tributos_nota?.length && <div>
        <h3 style={{ fontSize: 13, margin: "8px 0 6px" }}>Tributos da nota</h3>
        <div className="tabela-wrap"><TabelaTributos linhas={d.tributos_nota} retido /></div>
        {!!d.retido && <p style={{ fontSize: 13, margin: "8px 0 0", textAlign: "right" }}>Total retido na fonte: <b>{F.moeda(d.retido)}</b></p>}
      </div>}
      {DADOS.usuario?.modulos.includes("relatorios") && <button className="btn" onClick={pdf}>PDF deste documento</button>}
    </>;
  }
  return <>
    {voltar && <button className="btn pequeno" style={{ marginBottom: 12 }} onClick={voltar}>{rotuloVoltar || "‹ Voltar para a ficha"}</button>}
    <Erro msg={erro} />
    {corpo}
  </>;
}
