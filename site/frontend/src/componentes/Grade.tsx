// "Mudar grade": cada usuário escolhe as colunas de uma tabela (mostrar, esconder, ordem) e inclui outros campos.
// A escolha fica guardada no servidor, por usuário e por tela.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { rotuloCol } from "../formatos";
import { useAvisar } from "./Avisos";

export interface Campo { id: string; rotulo: string }
export interface Escolhas { ordem: string[]; ocultas: string[]; extras: string[] }
export interface GradeCtl {
  tela: string;
  pronto: boolean;
  campos: Campo[];
  escolhas: Escolhas;
  /** parâmetro da consulta com os campos incluídos ("" quando não há) */
  param: string;
  salvar: (e: Escolhas) => Promise<void>;
}

const VAZIA: Escolhas = { ordem: [], ocultas: [], extras: [] };

export function useGrade(tela: string): GradeCtl {
  const avisar = useAvisar();
  const [pronto, setPronto] = useState(false);
  const [campos, setCampos] = useState<Campo[]>([]);
  const [escolhas, setEscolhas] = useState<Escolhas>(VAZIA);
  useEffect(() => {
    api<{ campos: Campo[]; grade: Partial<Escolhas> }>(`/api/grade/${tela}`)
      .then((r) => { setCampos(r.campos || []); setEscolhas({ ...VAZIA, ...(r.grade || {}) }); })
      .catch(() => { /* sem a grade a tabela abre no padrão */ })
      .finally(() => setPronto(true));
  }, [tela]);
  const salvar = useCallback(async (e: Escolhas) => {
    try {
      const r = await api<{ grade: Escolhas }>(`/api/grade/${tela}`, e);
      setEscolhas({ ...VAZIA, ...r.grade });
    } catch (x) { avisar((x as Error).message); }
  }, [tela, avisar]);
  const param = escolhas.extras.length ? `campos=${encodeURIComponent(escolhas.extras.join(","))}` : "";
  return { tela, pronto, campos, escolhas, param, salvar };
}

/** Aplica a grade às colunas da tabela: tira as escondidas e põe na ordem escolhida. */
export function ordenarColunas<T extends { c: string }>(cols: T[], e: Escolhas): T[] {
  const ocultas = new Set(e.ocultas);
  const pos = new Map(e.ordem.map((c, i) => [c, i]));
  return cols
    .filter((x) => !ocultas.has(x.c))
    .map((x, i) => ({ x, k: pos.has(x.c) ? pos.get(x.c)! : 1000 + i }))
    .sort((a, b) => a.k - b.k)
    .map((y) => y.x);
}

interface Props {
  grade: GradeCtl;
  colunas: string[];                 // colunas que a tabela pode mostrar (já sem as internas)
  titulo: (c: string) => string;
  fechar: () => void;
}

export function JanelaGrade({ grade, colunas, titulo, fechar }: Props) {
  const rotExtra = useMemo(() => Object.fromEntries(grade.campos.map((c) => [c.id, c.rotulo])), [grade.campos]);
  const extrasIds = new Set(grade.campos.map((c) => c.id));
  // lista de trabalho: todas as colunas atuais (padrão + incluídas), na ordem escolhida
  const inicial = useMemo(() => {
    const base = colunas.filter((c) => !extrasIds.has(c) || grade.escolhas.extras.includes(c));
    for (const x of grade.escolhas.extras) if (!base.includes(x)) base.push(x);
    const pos = new Map(grade.escolhas.ordem.map((c, i) => [c, i]));
    return base.map((c, i) => ({ c, k: pos.has(c) ? pos.get(c)! : 1000 + i })).sort((a, b) => a.k - b.k).map((y) => y.c);
  }, [colunas, grade.escolhas]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [lista, setLista] = useState<string[]>(inicial);
  const [ocultas, setOcultas] = useState<Set<string>>(new Set(grade.escolhas.ocultas));
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState(false);

  const nome = (c: string) => rotExtra[c] || titulo(c) || rotuloCol(c);
  const mover = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= lista.length) return;
    const n = lista.slice(); [n[i], n[j]] = [n[j], n[i]]; setLista(n);
  };
  const alternar = (c: string) => { const n = new Set(ocultas); if (n.has(c)) n.delete(c); else n.add(c); setOcultas(n); };
  const incluir = (id: string) => { if (!lista.includes(id)) setLista([...lista, id]); const n = new Set(ocultas); n.delete(id); setOcultas(n); };
  const tirar = (id: string) => setLista(lista.filter((c) => c !== id));
  const disponiveis = grade.campos.filter((c) => !lista.includes(c.id) && c.rotulo.toLowerCase().includes(busca.trim().toLowerCase()));

  const salvar = async (e: Escolhas) => { setSalvando(true); await grade.salvar(e); setSalvando(false); fechar(); };
  const aplicar = () => salvar({
    ordem: lista,
    ocultas: lista.filter((c) => ocultas.has(c)),
    extras: lista.filter((c) => extrasIds.has(c)),
  });

  return (
    <div className="modal-fundo" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="modal grade-modal" role="dialog" aria-label="Mudar grade">
        <div className="modal-cab"><h2>Mudar grade</h2><button className="btn pequeno" onClick={fechar}>Fechar ✕</button></div>
        <div className="modal-corpo grade-corpo">
          <section>
            <h3>Colunas da tabela</h3>
            <p className="nota">Desmarque para esconder. Use as setas para mudar a ordem.</p>
            <ul className="grade-lista">
              {lista.map((c, i) => (
                <li key={c} className={ocultas.has(c) ? "oculta" : ""}>
                  <label className="check"><input type="checkbox" checked={!ocultas.has(c)} onChange={() => alternar(c)} />{nome(c)}</label>
                  {extrasIds.has(c) && <span className="tag atencao" title="Campo incluído por você">incluído</span>}
                  <span className="grade-acoes">
                    <button className="btn pequeno" type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
                    <button className="btn pequeno" type="button" aria-label="Descer" disabled={i === lista.length - 1} onClick={() => mover(i, 1)}>↓</button>
                    {extrasIds.has(c) && <button className="btn pequeno" type="button" title="Tirar este campo da tabela" onClick={() => tirar(c)}>Tirar</button>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3>Incluir outros campos</h3>
            <input className="campo busca" placeholder="Buscar campo…" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <ul className="grade-lista">
              {disponiveis.map((c) => (
                <li key={c.id}>
                  <span>{c.rotulo}</span>
                  <span className="grade-acoes"><button className="btn pequeno" type="button" onClick={() => incluir(c.id)}>+ Incluir</button></span>
                </li>
              ))}
              {!disponiveis.length && <li className="nota">{grade.campos.length ? "Nenhum outro campo." : "Esta tabela não tem outros campos para incluir."}</li>}
            </ul>
          </section>
        </div>
        <div className="modal-rodape">
          <p className="nota">A grade fica guardada só para você.</p>
          <button className="btn" type="button" disabled={salvando} onClick={() => salvar(VAZIA)}>Voltar ao padrão</button>
          <button className="btn primario" type="button" disabled={salvando} onClick={aplicar}>Salvar grade</button>
        </div>
      </div>
    </div>
  );
}
