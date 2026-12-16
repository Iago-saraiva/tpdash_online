// Estoque: saldo por produto e local, com gráficos de valor e de quantidade lado a lado.
import { useEffect, useState } from "react";
import { opcoesGerais, type Opcoes } from "../api";
import { F } from "../formatos";
import { Kpis } from "../componentes/Kpis";
import { Barras, type ItemBarra } from "../componentes/Graficos";
import { Modal } from "../componentes/Gaveta";
import { Tabela, type DadosTabela } from "../componentes/Tabela";
import { Escolha, Exportar, FormFiltros, Marcar, Texto, useDados, useFiltros } from "../componentes/Filtros";

interface Produto extends ItemBarra { codigo?: string; produto?: string; und?: string; qtd?: number; preco?: number; valor_estoque?: number }
interface Resp {
  kpis: { valor: number; itens: number; negativos: number; sem_custo: number };
  por_local: ItemBarra[]; por_local_qtd: ItemBarra[]; por_grupo: ItemBarra[]; por_grupo_qtd: ItemBarra[];
  top_produtos: Produto[]; top_produtos_qtd: Produto[];
  tabela: DadosTabela; truncado: boolean;
}
type Modo = "valor" | "qtd";

const PADRAO = { filial: "", local: "", grupo: "", busca: "", negativos: "" };

/* produtos de maior valor: janela com quantidade e preço de venda de cada um */
function JanelaTop({ lista, fechar, titulo }: { lista: Produto[]; fechar: () => void; titulo: string }) {
  let somaVenda = 0, somaCusto = 0;
  const linhas = lista.map((p, i) => {
    const totVenda = (p.preco || 0) * (p.qtd || 0);
    somaVenda += totVenda; somaCusto += p.valor_estoque ?? p.valor ?? 0;
    return (
      <tr key={i}>
        <td>{p.codigo}</td><td title={p.produto}>{p.produto}</td><td>{p.und}</td>
        <td className="num">{F.numero(p.qtd)}</td>
        <td className="num">{p.preco ? F.moeda(p.preco) : "-"}</td>
        <td className="num">{p.preco ? F.moeda(totVenda) : "-"}</td>
        <td className="num">{F.moeda(p.valor_estoque ?? p.valor)}</td>
      </tr>
    );
  });
  return (
    <Modal titulo={titulo} fechar={fechar}>
      <div className="tabela-wrap">
        <table className="dados">
          <thead><tr>
            <th>Código</th><th>Produto</th><th>Und</th><th className="num">Quantidade</th><th className="num">Preço de venda</th>
            <th className="num">Total a preço de venda</th><th className="num">Valor em estoque (custo)</th>
          </tr></thead>
          <tbody>{linhas}</tbody>
          <tfoot><tr><td>Total</td><td></td><td></td><td className="num"></td><td className="num"></td>
            <td className="num">{F.moeda(somaVenda)}</td><td className="num">{F.moeda(somaCusto)}</td></tr></tfoot>
        </table>
      </div>
      <p className="nota">Quantidade somada de todos os locais filtrados. Preço de venda do cadastro do produto.</p>
    </Modal>
  );
}

export default function Estoque() {
  const f = useFiltros(PADRAO);
  const [o, setO] = useState<Opcoes | null>(null);
  useEffect(() => { opcoesGerais().then(setO).catch(() => setO({})); }, []);
  const { dados: d, carregando } = useDados<Resp>("/api/estoque", f, o !== null);
  const [janela, setJanela] = useState<Modo | null>(null);
  const opc = (m: Modo) => (m === "qtd" ? { formato: F.numero } : { formato: F.moeda, compacto: true, moeda: true });
  const topDe = (m: Modo) => (d ? (m === "qtd" ? d.top_produtos_qtd : d.top_produtos) || [] : []);
  const abrirTop = (m: Modo) => { if (topDe(m).length) setJanela(m); };
  const local = (x: ItemBarra) => { if (x.rotulo !== "Outros") f.aplicar({ local: x.rotulo.split(" ")[0] }); };
  const cartaoTop = (m: Modo) => (
    <div className="cartao c6 clicavel" tabIndex={0} role="button" title="Clique para ver quantidade e preço de venda de cada produto"
      onClick={() => abrirTop(m)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirTop(m); } }}>
      <div className="cartao-cab"><h2>{m === "qtd" ? "Produtos com maior quantidade em estoque" : "Produtos de maior valor em estoque"} <span className="sub">· clique para detalhes</span></h2></div>
      <div>{d && <Barras dados={topDe(m)} {...opc(m)} cor={m === "qtd" ? "var(--serie-6)" : "var(--serie-2)"} larguraRotulo={200} />}</div>
    </div>
  );

  return (
    <div className={carregando ? "carregando" : ""} style={{ display: "contents" }}>
      <FormFiltros f={f}>
        <label>Filial<Escolha f={f} nome="filial" auto lista={o?.filiais || []} vazio="Todas" /></label>
        <label>Local<Escolha f={f} nome="local" className="largo" auto lista={o?.locais || []} vazio="Todos os locais" /></label>
        <label>Grupo<Escolha f={f} nome="grupo" className="largo" auto lista={o?.grupos || []} vazio="Todos os grupos" /></label>
        <label>Produto<Texto f={f} nome="busca" placeholder="código ou nome" className="largo" /></label>
        <Marcar f={f} nome="negativos" auto>só saldos negativos</Marcar>
      </FormFiltros>
      <div className="kpis">
        {d && <Kpis lista={[
          { rotulo: "Valor em estoque", valor: F.compacto(d.kpis.valor, true), detalhe: F.moeda(d.kpis.valor), classe: "destaque" },
          { rotulo: "Produtos com saldo", valor: F.inteiro(d.kpis.itens) },
          { rotulo: "Saldos negativos", valor: F.inteiro(d.kpis.negativos), classe: d.kpis.negativos ? "critico" : "", detalhe: "produto × local" },
          { rotulo: "Com saldo e sem custo", valor: F.inteiro(d.kpis.sem_custo), detalhe: "não entram no valor" },
        ]} />}
      </div>
      <div className="grade">
        <div className="cartao c6">
          <div className="cartao-cab"><h2>Valor por local <span className="sub">· clique para filtrar</span></h2></div>
          <div>{d && <Barras dados={d.por_local} {...opc("valor")} onClick={local} />}</div>
        </div>
        <div className="cartao c6">
          <div className="cartao-cab"><h2>Quantidade por local <span className="sub">· clique para filtrar</span></h2></div>
          <div>{d && <Barras dados={d.por_local_qtd} {...opc("qtd")} cor="var(--serie-5)" onClick={local} />}</div>
        </div>
        <div className="cartao c6">
          <div className="cartao-cab"><h2>Valor por grupo</h2></div>
          <div>{d && <Barras dados={d.por_grupo} {...opc("valor")} cor="var(--serie-3)" />}</div>
        </div>
        <div className="cartao c6">
          <div className="cartao-cab"><h2>Quantidade por grupo</h2></div>
          <div>{d && <Barras dados={d.por_grupo_qtd} {...opc("qtd")} cor="var(--serie-4)" />}</div>
        </div>
        {cartaoTop("valor")}
        {cartaoTop("qtd")}
        <div className="cartao c12">
          <div className="cartao-cab"><h2>Saldo por produto e local</h2><Exportar url="/api/estoque" f={f} /></div>
          <div><Tabela dados={d?.tabela || null} truncado={d?.truncado} /></div>
        </div>
      </div>
      {janela && <JanelaTop lista={topDe(janela)} fechar={() => setJanela(null)}
        titulo={janela === "qtd" ? "Produtos com maior quantidade em estoque" : "Produtos de maior valor em estoque"} />}
    </div>
  );
}
