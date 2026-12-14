// TP DASH ADMIN (ficha da empresa): classificação dos tipos de movimento em grupos de negócio (venda, pedido, remessa, compra, consumo...).
// O painel classifica sozinho; aqui o administrador confere e corrige o que não ficou certo para a empresa.
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { Aviso, Empresa } from "../tipos";

const F = {
  inteiro: (v: number) => (v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 }),
  moeda: (v: number) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
  compacto: (v: number) => {
    const a = Math.abs(v || 0);
    const [d, s] = a >= 1e9 ? [1e9, " bi"] : a >= 1e6 ? [1e6, " mi"] : a >= 1e3 ? [1e3, " mil"] : [1, ""];
    return "R$ " + ((v || 0) / d).toLocaleString("pt-BR", { maximumFractionDigits: d === 1 ? 2 : 1 }) + s;
  },
};

interface Grupo { id: string; rotulo: string; lado: string; ordem: number }
interface Tipo { cod: string; nome: string; auto: string; motivo: string; grupo: string; ajustado: boolean; qtd: number; valor: number }
interface Resp { grupos: Grupo[]; tipos: Tipo[] }
interface Props { empresa: Empresa; avisar: (m: string, t?: Aviso["tipo"]) => void }

export default function Classificacao({ empresa, avisar }: Props) {
  const url = `/api/empresas/${encodeURIComponent(empresa.id)}/classificacao`;
  const [d, setD] = useState<Resp | null>(null);
  const [erro, setErro] = useState("");
  const [esc, setEsc] = useState<Record<string, string>>({});   // grupo escolhido na tela (cod -> grupo)
  const [busca, setBusca] = useState("");
  const [soUsados, setSoUsados] = useState(true);
  const [filtroGrupo, setFiltroGrupo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const aplicar = (r: Resp) => { setD(r); setEsc(Object.fromEntries(r.tipos.map((t) => [t.cod, t.grupo]))); };
  useEffect(() => {
    setD(null); setErro("");
    api<Resp>(url).then(aplicar).catch((e) => setErro((e as Error).message));
  }, [url]);

  const rot = useMemo(() => Object.fromEntries((d?.grupos || []).map((g) => [g.id, g.rotulo])), [d]);
  const mudados = (d?.tipos || []).filter((t) => esc[t.cod] && esc[t.cod] !== t.grupo);

  // resumo por grupo (com o que está na tela, já com as mudanças ainda não salvas)
  const resumo = useMemo(() => {
    const r: Record<string, { tipos: number; qtd: number; valor: number }> = {};
    for (const t of d?.tipos || []) {
      if (!t.qtd) continue;
      const g = esc[t.cod] || t.grupo;
      r[g] = r[g] || { tipos: 0, qtd: 0, valor: 0 };
      r[g].tipos++; r[g].qtd += t.qtd; r[g].valor += t.valor;
    }
    return (d?.grupos || []).filter((g) => r[g.id]).map((g) => ({ ...g, ...r[g.id] }));
  }, [d, esc]);

  const linhas = (d?.tipos || []).filter((t) => {
    if (soUsados && !t.qtd) return false;
    if (filtroGrupo && (esc[t.cod] || t.grupo) !== filtroGrupo) return false;
    const b = busca.trim().toLowerCase();
    return !b || t.cod.toLowerCase().includes(b) || t.nome.toLowerCase().includes(b);
  });

  const salvar = async (ajustes: Record<string, string>) => {
    setSalvando(true);
    try {
      const r = await api<Resp>(url, { ajustes });
      aplicar(r);
      avisar("Classificação salva. As telas do site desta empresa passam a usar os grupos novos.", "atencao");
    } catch (e) { avisar((e as Error).message); } finally { setSalvando(false); }
  };
  const salvarTela = () => salvar(Object.fromEntries((d?.tipos || []).map((t) => [t.cod, esc[t.cod] || t.grupo]).filter(([c, g]) => {
    const t = d!.tipos.find((x) => x.cod === c)!;
    return g !== t.auto;
  })));
  const nAjustados = (d?.tipos || []).filter((t) => t.ajustado).length;

  return (
    <>
      <div className="cartao-cab">
        <h2>Classificação dos movimentos · {empresa.nome}</h2>
        {mudados.length > 0 && <>
          <button className="btn pequeno" onClick={() => d && aplicar(d)} disabled={salvando}>Desfazer</button>
          <button className="btn pequeno primario" onClick={salvarTela} disabled={salvando}>{`Salvar ${mudados.length} correção(ões)`}</button>
        </>}
        {mudados.length === 0 && nAjustados > 0 &&
          <button className="btn pequeno" disabled={salvando} title="Apaga as correções e volta para a classificação automática"
            onClick={() => salvar({})}>{`Voltar ao automático (${nAjustados})`}</button>}
      </div>
      <p className="nota" style={{ fontSize: 13, margin: "0 0 10px" }}>
        O painel separa sozinho cada tipo de movimento em um grupo (venda faturada, pedido, remessa, compra, consumo, ajuste...)
        pelos grupos do próprio Puma, pelo campo "gera financeiro" e pelo nome do tipo. Assim os totais de venda e de compra não
        misturam orçamentos, remessas e baixas internas. Se algum tipo ficou no grupo errado, troque abaixo e salve.
      </p>
      {erro && <div className="aviso erro">{erro}</div>}
      {!d && !erro && <div className="nota">Carregando…</div>}
      {d && <>
        <div className="classif-resumo">
          {resumo.map((g) => (
            <button key={g.id} className={"classif-card" + (filtroGrupo === g.id ? " ativo" : "")} onClick={() => setFiltroGrupo(filtroGrupo === g.id ? "" : g.id)}
              title="Clique para ver só os tipos deste grupo">
              <span className="classif-rot">{g.rotulo}</span>
              <strong>{F.compacto(g.valor)}</strong>
              <span className="classif-sub">{`${F.inteiro(g.qtd)} mov. · ${g.tipos} tipo(s)`}</span>
            </button>
          ))}
        </div>
        <div className="tabela-barra">
          <input className="campo busca" placeholder="Buscar tipo (código ou nome)" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select className="campo" value={filtroGrupo} onChange={(e) => setFiltroGrupo(e.target.value)}>
            <option value="">Todos os grupos</option>
            {d.grupos.map((g) => <option key={g.id} value={g.id}>{g.rotulo}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={soUsados} onChange={(e) => setSoUsados(e.target.checked)} /> Só tipos usados nos últimos 12 meses</label>
          <span className="info">{`${linhas.length} tipo(s)`}</span>
        </div>
        <div className="tabela-wrap">
          <table className="dados classif">
            <thead><tr><th>Código</th><th>Tipo de movimento</th><th className="num">Mov. 12 meses</th><th className="num">Valor 12 meses</th><th>Grupo</th><th>Por que</th></tr></thead>
            <tbody>
              {linhas.map((t) => {
                const g = esc[t.cod] || t.grupo;
                const mud = g !== t.grupo;
                return (
                  <tr key={t.cod} className={mud ? "mudado" : ""}>
                    <td>{t.cod}</td>
                    <td title={t.nome}>{t.nome}</td>
                    <td className="num">{t.qtd ? F.inteiro(t.qtd) : "–"}</td>
                    <td className="num">{t.qtd ? F.moeda(t.valor) : "–"}</td>
                    <td>
                      <select className="campo" value={g} onChange={(e) => setEsc({ ...esc, [t.cod]: e.target.value })}>
                        {d.grupos.map((x) => <option key={x.id} value={x.id}>{x.rotulo + (x.id === t.auto ? " (automático)" : "")}</option>)}
                      </select>
                    </td>
                    <td className="motivo" title={t.motivo}>
                      {g !== t.auto ? <span className="tag atencao">{`corrigido pelo ADMIN · automático: ${rot[t.auto] || t.auto}`}</span> : t.motivo}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>}
    </>
  );
}
