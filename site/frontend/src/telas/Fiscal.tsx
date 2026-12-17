// Fiscal: notas emitidas (NF-e, NFC-e e NFS-e), situação na SEFAZ / prefeitura, pendências e detalhes da nota.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { baixar, opcoesGerais, type Opcoes } from "../api";
import { DADOS } from "../dados";
import { F, fmtData } from "../formatos";
import { Kpis } from "../componentes/Kpis";
import { Barras, Colunas, Rosca, type ItemBarra, type Serie } from "../componentes/Graficos";
import { Tabela, type Celula, type DadosTabela, type Linha } from "../componentes/Tabela";
import { Campos, useGaveta } from "../componentes/Gaveta";
import { useAbrirDocumento } from "../componentes/Documento";
import { useGrade } from "../componentes/Grade";
import { Escolha, Exportar, FormFiltros, MultiEscolha, Periodo, Texto, paraBusca, useDados, useFiltros, type Filtros } from "../componentes/Filtros";
import { useAvisar } from "../componentes/Avisos";

interface Resp {
  kpis: { qtd: number; autorizadas: number; valor_autorizado: number; canceladas: number; valor_cancelado: number; pendencias: number; rejeitadas: number; denegadas: number; digitacao: number; inutilizadas: number };
  periodo: [string, string];
  por_mes: Serie[]; por_situacao: ItemBarra[]; por_modelo: (ItemBarra & { qtd: number })[]; top_clientes: ItemBarra[];
  pendencias: DadosTabela; tabela: DadosTabela; truncado: boolean; avisos: string[];
}

const PADRAO = { ini: "", fim: "", modelo: "", situacao: "", cliente: "", busca: "", filial: "" };
const MODELOS = [{ cod: "55", nome: "NF-e (modelo 55)" }, { cod: "65", nome: "NFC-e (modelo 65)" }, { cod: "NFSE", nome: "NFS-e (serviço)" }];
const COD_MODELO: Record<string, string> = { "NF-e": "55", "NFC-e": "65", "NFS-e": "NFSE" };
const SITUACOES = ["Em digitação", "Rejeitada", "Autorizada", "Cancelada", "Denegada", "Inutilizada"].map((s) => ({ cod: s, nome: s }));
const COR_SIT: Record<string, string> = {
  Autorizada: "var(--serie-1)", Cancelada: "var(--serie-6)", Rejeitada: "var(--serie-8)", Denegada: "var(--serie-5)", "Em digitação": "var(--serie-4)", Inutilizada: "var(--serie-7)",
};
const CLASSE_SIT: Record<string, string> = { Autorizada: "entrada", Rejeitada: "critico", Denegada: "atencao", Cancelada: "critico", "Em digitação": "atencao" };
const CLASSE_MOD: Record<string, string> = { "NF-e": "nfe", "NFC-e": "nfce", "NFS-e": "nfse", NFSE: "nfse" };
const OCULTAR = ["IDMOV", "STATUS_MOV", "CODCFO", "COD_VERIFICACAO", "CANCELAMENTO", "JUSTIFICATIVA", "TIPO_MOV", "FILIAL", "CSTAT", "DOCUMENTO"];
const ROTULOS = { SITUACAO: "Situação", AUTORIZACAO: "Autorização", CHAVE: "Chave de acesso", NUMERO: "Número", SERIE: "Série", CSTAT: "Código", CODTMV: "Tipo mov.", ARQUIVOS: "Arquivos" };

const celula: Celula = (c, v) => {
  if (c === "SITUACAO" && v) return { conteudo: <span className={"tag sit " + (CLASSE_SIT[v as string] || "")}><i />{v as string}</span> };
  if (c === "MODELO" && v) return { conteudo: <span className={"modelo-doc " + (CLASSE_MOD[v as string] || "")}>{v as string}</span> };
  if (c === "CPF_CNPJ") return { conteudo: v as string, className: "suave" };
  return null;
};

/** chave com espaços a cada 4 dígitos, como no DANFE */
const chaveLegivel = (c: unknown) => (typeof c === "string" ? c.replace(/(.{4})/g, "$1 ").trim() : "");

function Nota({ linha, cols }: { linha: Linha; cols: string[] }) {
  const v = (n: string) => linha[cols.indexOf(n)] as string | number | null;
  const abrirDoc = useAbrirDocumento();
  const g = useGaveta();
  const [copiado, setCopiado] = useState(false);
  const chave = String(v("CHAVE") || "");
  const sit = String(v("SITUACAO") || "");
  const nfse = v("MODELO") === "NFS-e";
  const inut = sit === "Inutilizada" || !v("IDMOV");
  const copiar = () => {
    navigator.clipboard?.writeText(chave).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1800); }).catch(() => {});
  };
  return <>
    <div className={"aviso " + (({ Autorizada: "ok", Cancelada: "neutro", Inutilizada: "neutro", "Em digitação": "atencao" } as Record<string, string>)[sit] || "erro")} style={{ marginBottom: 12 }}>
      <strong>{sit}</strong>{v("CSTAT") ? ` · código ${v("CSTAT")}` : ""}{v("MOTIVO") ? ` · ${v("MOTIVO")}` : ""}
    </div>
    {inut ? <Campos pares={[
      ["Modelo", `${v("MODELO")}${v("SERIE") ? " · série " + v("SERIE") : ""}`], ["Numeração inutilizada", v("NUMERO")],
      ["Data", fmtData(v("EMISSAO"))], ["Autorização", fmtData(v("AUTORIZACAO"))], ["Protocolo", v("PROTOCOLO")],
      ["Filial", v("FILIAL")], ["Justificativa", v("MOTIVO")],
    ]} /> : <Campos pares={[
      ["Modelo", `${v("MODELO")}${v("SERIE") ? " · série " + v("SERIE") : ""}`], ["Número", v("NUMERO")],
      ["Emissão", fmtData(v("EMISSAO"))], ["Valor", F.moeda(v("VALOR") as number)],
      ["Cliente", `${v("CODCFO") || ""} ${v("CLIENTE") || ""}`.trim()], ["CPF / CNPJ", v("CPF_CNPJ")],
      ["Tipo de movimento", `${v("CODTMV") || ""} ${v("TIPO_MOV") || ""}`.trim()], ["Documento no Puma", v("DOCUMENTO")],
      ["Autorização", fmtData(v("AUTORIZACAO"))], ["Protocolo", v("PROTOCOLO")],
      ...(nfse ? [["Código de verificação", v("COD_VERIFICACAO")] as [string, string | number | null]] : []),
      ...(v("CANCELAMENTO") ? [["Cancelada em", fmtData(v("CANCELAMENTO"))], ["Justificativa", v("JUSTIFICATIVA")]] as [string, string | number | null][] : []),
    ]} />}
    {chave && <div className="nota-chave">
      <span>Chave de acesso</span>
      <code>{chaveLegivel(chave)}</code>
      <button className="btn pequeno" onClick={copiar}>{copiado ? "Copiada ✓" : "Copiar chave"}</button>
    </div>}
    {!inut && <ArquivosNota idmov={v("IDMOV")} nfse={nfse} sit={sit} />}
    {!inut && DADOS.usuario?.modulos.includes("movimentos") && (
      <button className="btn" onClick={() => abrirDoc(v("IDMOV"), () => g.abrir({ titulo: tituloNota(linha, cols), corpo: <Nota linha={linha} cols={cols} /> }), "‹ Voltar para a nota")}>
        Ver os itens do documento
      </button>
    )}
  </>;
}

/** situações em que a nota tem protocolo e, portanto, DANFE */
const COM_DANFE = ["Autorizada", "Cancelada", "Denegada"];

/** botões "XML" e "DANFE" de uma nota */
function ArquivosNota({ idmov, nfse, sit }: { idmov: unknown; nfse: boolean; sit: string }) {
  const avisar = useAvisar();
  const [ocupado, setOcupado] = useState("");
  const ir = async (tipo: string) => {
    setOcupado(tipo);
    try { await baixar(`/api/fiscal/${nfse ? "nfse" : "nfe"}/${idmov}/${tipo}`); }
    catch (e) { avisar((e as Error).message); } finally { setOcupado(""); }
  };
  const danfe = COM_DANFE.includes(sit);
  return <div className="nota-arquivos">
    <button className="btn" disabled={!!ocupado} onClick={() => ir("xml")}>{ocupado === "xml" ? "Baixando..." : "Baixar XML"}</button>
    <button className="btn" disabled={!!ocupado || !danfe} onClick={() => ir("danfe")}
      title={danfe ? "" : "A nota ainda não foi autorizada, então não tem DANFE"}>
      {ocupado === "danfe" ? "Gerando..." : nfse ? "DANFSe (PDF)" : "DANFE (PDF)"}
    </button>
  </div>;
}

/** botões XML e DANFE pequenos, dentro da linha da tabela (não abrem a nota) */
function ArquivosLinha({ idmov, nfse, sit }: { idmov: unknown; nfse: boolean; sit: string }) {
  const avisar = useAvisar();
  const [ocupado, setOcupado] = useState("");
  const ir = async (e: MouseEvent, tipo: string) => {
    e.stopPropagation();
    setOcupado(tipo);
    try { await baixar(`/api/fiscal/${nfse ? "nfse" : "nfe"}/${idmov}/${tipo}`); }
    catch (er) { avisar((er as Error).message); } finally { setOcupado(""); }
  };
  if (!idmov || sit === "Inutilizada") return null;
  const danfe = COM_DANFE.includes(sit);
  return <span className="arquivos-linha">
    <button disabled={!!ocupado} onClick={(e) => ir(e, "xml")} title="Baixar o XML">{ocupado === "xml" ? "..." : "XML"}</button>
    <button disabled={!!ocupado || !danfe} onClick={(e) => ir(e, "danfe")} title={danfe ? "Baixar o PDF" : "Nota não autorizada, sem PDF"}>
      {ocupado === "danfe" ? "..." : nfse ? "DANFSe" : "DANFE"}</button>
  </span>;
}

/** filtros rápidos (de um clique) sobre as notas já carregadas: por modelo e por situação */
function FiltrosRapidos({ tabela, modelo, sit, setModelo, setSit }: {
  tabela: DadosTabela; modelo: string; sit: string; setModelo: (m: string) => void; setSit: (s: string) => void;
}) {
  const im = tabela.colunas.indexOf("MODELO"), is = tabela.colunas.indexOf("SITUACAO");
  const contar = (i: number, linhas: Linha[]) => {
    const m = new Map<string, number>();
    linhas.forEach((l) => { const k = String(l[i] || ""); if (k) m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const mods = contar(im, tabela.linhas);
  const sits = contar(is, modelo ? tabela.linhas.filter((l) => l[im] === modelo) : tabela.linhas);
  if (im < 0 || is < 0) return null;
  return <div className="filtros-rapidos">
    <button className={"chip-rapido" + (!modelo ? " on" : "")} onClick={() => setModelo("")}>Todas <b>{F.inteiro(tabela.linhas.length)}</b></button>
    {mods.map(([m, n]) => <button key={m} className={"chip-rapido" + (modelo === m ? " on" : "")} onClick={() => setModelo(modelo === m ? "" : m)}>
      {m} <b>{F.inteiro(n)}</b></button>)}
    <span className="sep" />
    {sits.map(([x, n]) => <button key={x} className={"chip-rapido " + (CLASSE_SIT[x] || "") + (sit === x ? " on" : "")} onClick={() => setSit(sit === x ? "" : x)}>
      <i />{x} <b>{F.inteiro(n)}</b></button>)}
  </div>;
}

/** menu "Baixar notas": .zip com o XML e/ou o DANFE de todas as notas do filtro */
function BaixarNotas({ f }: { f: Filtros }) {
  const avisar = useAvisar();
  const ref = useRef<HTMLDetailsElement>(null);
  const [ocupado, setOcupado] = useState("");
  const ir = async (conteudo: string) => {
    if (ref.current) ref.current.open = false;
    const p = paraBusca(f.aplicado);
    p.set("conteudo", conteudo);
    setOcupado(conteudo);
    try { await baixar("/api/fiscal/lote?" + p); } catch (e) { avisar((e as Error).message); } finally { setOcupado(""); }
  };
  return <details className="menu-baixar" ref={ref}>
    <summary className="btn pequeno">{ocupado ? "Preparando o .zip..." : "Baixar notas ▾"}</summary>
    <div className="menu-baixar-lista">
      <button disabled={!!ocupado} onClick={() => ir("xml")}>Só os XML <small>até 1.000 notas</small></button>
      <button disabled={!!ocupado} onClick={() => ir("danfe")}>Só os DANFE em PDF <small>até 200 notas</small></button>
      <button disabled={!!ocupado} onClick={() => ir("ambos")}>XML e DANFE <small>até 200 notas</small></button>
      <p>Baixa as notas do filtro atual em um arquivo .zip.</p>
    </div>
  </details>;
}

const tituloNota = (l: Linha, cols: string[]) => `${l[cols.indexOf("MODELO")]} ${l[cols.indexOf("NUMERO")] || ""}`.trim();

export default function Fiscal() {
  const f = useFiltros(PADRAO, { periodo: true });
  const [o, setO] = useState<Opcoes | null>(null);
  useEffect(() => { opcoesGerais().then(setO).catch(() => setO({})); }, []);
  const grade = useGrade("fiscal");
  const { dados: d, carregando } = useDados<Resp>("/api/fiscal", f, o !== null && grade.pronto, grade.param);
  const g = useGaveta();
  const ini = f.form.ini || d?.periodo[0] || "", fim = f.form.fim || d?.periodo[1] || "";
  const abrirNota = (r: Linha, cols: string[]) => g.abrir({ titulo: tituloNota(r, cols), corpo: <Nota linha={r} cols={cols} /> });
  const k = d?.kpis;
  const [rapModelo, setRapModelo] = useState(""), [rapSit, setRapSit] = useState("");
  useEffect(() => { setRapModelo(""); setRapSit(""); }, [d]);
  const tabela = useMemo<DadosTabela | null>(() => {
    const t = d?.tabela;
    if (!t) return null;
    const im = t.colunas.indexOf("MODELO"), is = t.colunas.indexOf("SITUACAO"), ii = t.colunas.indexOf("IDMOV");
    const linhas = t.linhas.filter((l) => (!rapModelo || l[im] === rapModelo) && (!rapSit || l[is] === rapSit));
    // coluna "Arquivos" logo depois do Valor (ou no fim): guarda [idmov, nfse, situação] para os botões
    const iv = t.colunas.indexOf("VALOR"), pos = iv >= 0 ? iv + 1 : t.colunas.length;
    const com = <T,>(a: T[], x: T) => [...a.slice(0, pos), x, ...a.slice(pos)];
    return { colunas: com(t.colunas, "ARQUIVOS"), linhas: linhas.map((l) => com(l, ii >= 0 ? [l[ii], String(l[im]).startsWith("NFS"), String(l[is])] : null)) };
  }, [d, rapModelo, rapSit]);
  const celulaNotas: Celula = (c, v, l) => {
    if (c === "ARQUIVOS") {
      const a = v as [unknown, boolean, string] | null;
      return { conteudo: a ? <ArquivosLinha idmov={a[0]} nfse={a[1]} sit={a[2]} /> : null };
    }
    return celula(c, v, l);
  };

  return (
    <div className={carregando ? "carregando" : ""} style={{ display: "contents" }}>
      <FormFiltros f={f}>
        <Periodo f={f} ini={ini} fim={fim} rotulo="Período · emissão" />
        <MultiEscolha f={f} nome="modelo" rotulo="Modelo" lista={MODELOS} vazio="NF-e, NFC-e e NFS-e" unidade="modelos" />
        <MultiEscolha f={f} nome="situacao" rotulo="Situação" lista={SITUACOES} vazio="Todas" unidade="situações" />
        <label>Número ou chave<Texto f={f} nome="busca" placeholder="nº da nota ou chave de acesso" className="largo" /></label>
        <label>Cliente<Texto f={f} nome="cliente" placeholder="código, nome ou CNPJ" /></label>
        <label>Filial<Escolha f={f} nome="filial" auto lista={o?.filiais || []} vazio="Todas" /></label>
      </FormFiltros>
      {d?.avisos?.map((a, i) => <div key={i} className="aviso erro">{a}</div>)}
      <div className="kpis">
        {k && <Kpis lista={[
          { rotulo: "Valor autorizado", valor: F.compacto(k.valor_autorizado, true), detalhe: F.moeda(k.valor_autorizado), classe: "destaque" },
          { rotulo: "Notas autorizadas", valor: F.inteiro(k.autorizadas), detalhe: `de ${F.inteiro(k.qtd)} no filtro · ${fmtData(d!.periodo[0])} a ${fmtData(d!.periodo[1])}` },
          { rotulo: "Canceladas", valor: F.inteiro(k.canceladas),
            detalhe: [F.moeda(k.valor_cancelado), k.denegadas ? `${k.denegadas} denegada(s)` : "", k.inutilizadas ? `${k.inutilizadas} inutilizada(s)` : ""].filter(Boolean).join(" · ") },
          { rotulo: "Ticket médio", valor: k.autorizadas ? F.compacto(k.valor_autorizado / k.autorizadas, true) : "-",
            detalhe: k.autorizadas ? `${F.moeda(k.valor_autorizado / k.autorizadas)} por nota autorizada` : "Nenhuma nota autorizada" },
          { rotulo: "Com pendência", valor: F.inteiro(k.pendencias), classe: k.pendencias ? "critico" : "",
            detalhe: k.pendencias ? [[k.rejeitadas, "rejeitada(s)"], [k.digitacao, "em digitação"]]
              .filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(" · ") : "Nenhuma nota parada" },
        ]} />}
      </div>
      <div className="grade">
        <div className="cartao c8">
          <div className="cartao-cab"><h2>Valor autorizado por mês <span className="sub">· por modelo</span></h2></div>
          <div>{d && <Colunas series={d.por_mes} formato={F.moeda} moeda />}</div>
        </div>
        <div className="cartao c4">
          <div className="cartao-cab"><h2>Por situação <span className="sub">· quantidade, clique para filtrar</span></h2></div>
          <div>{d && <Rosca dados={d.por_situacao.map((x) => ({ ...x, cor: COR_SIT[x.rotulo] }))} rotuloTotal="notas"
            onClick={(x) => f.aplicar({ situacao: x.rotulo })} />}</div>
        </div>
        {d && d.kpis.pendencias > 0 && (
          <div className="cartao c12 pendencias-fiscais">
            <div className="cartao-cab"><h2>Notas com pendência <span className="sub">· rejeitadas ou ainda em digitação · clique para ver o motivo</span></h2></div>
            <div><Tabela dados={d.pendencias} ocultar={["IDMOV"]} rotulos={ROTULOS} celula={celula} porPagina={10}
              onClick={(r) => {
                const t = d.tabela, i = t.colunas.indexOf("IDMOV"), m = t.colunas.indexOf("MODELO");
                const l = t.linhas.find((x) => x[i] === r[0] && x[m] === r[1]);
                if (l) abrirNota(l, t.colunas);
              }} /></div>
          </div>
        )}
        <div className="cartao c6">
          <div className="cartao-cab"><h2>Por modelo <span className="sub">· valor autorizado, clique para filtrar</span></h2></div>
          <div>{d && <Barras dados={d.por_modelo.map((x) => ({ ...x, rotulo: `${x.rotulo} · ${F.inteiro(x.qtd)} notas` }))} formato={F.moeda} compacto moeda
            larguraRotulo={140} onClick={(x) => f.aplicar({ modelo: COD_MODELO[x.rotulo.split(" ·")[0]] || "" })} />}</div>
        </div>
        <div className="cartao c6">
          <div className="cartao-cab"><h2>10 maiores clientes <span className="sub">· valor autorizado, clique para filtrar</span></h2></div>
          <div>{d && <Barras dados={d.top_clientes} formato={F.moeda} compacto moeda cor="var(--serie-3)"
            onClick={(x) => { if (x.rotulo !== "Outros") f.aplicar({ cliente: x.rotulo }); }} />}</div>
        </div>
        <div className="cartao c12">
          <div className="cartao-cab"><h2>Notas emitidas <span className="sub">· clique em uma nota para ver chave, protocolo e itens</span></h2>
            <BaixarNotas f={f} /><Exportar url="/api/fiscal" f={f} extra={grade.param} /></div>
          {d?.tabela && <FiltrosRapidos tabela={d.tabela} modelo={rapModelo} sit={rapSit} setModelo={(m) => { setRapModelo(m); setRapSit(""); }} setSit={setRapSit} />}
          <div className="tabela-notas"><Tabela dados={tabela} truncado={d?.truncado} ocultar={OCULTAR} rotulos={ROTULOS} celula={celulaNotas} grade={grade}
            onClick={(r, cols) => { const a = cols.indexOf("ARQUIVOS"); abrirNota(r.filter((_, i) => i !== a), cols.filter((_, i) => i !== a)); }} /></div>
        </div>
      </div>
    </div>
  );
}
