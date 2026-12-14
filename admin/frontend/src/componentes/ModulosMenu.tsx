// TP DASH ADMIN (ficha da empresa): módulos que aparecem no menu. O painel esconde sozinho o que a empresa não usa (sem notas, sem frota...);
// aqui o administrador vê o motivo e pode mandar sempre mostrar ou esconder.
import { useEffect, useState } from "react";
import { api } from "../api";
import type { Aviso, Empresa } from "../tipos";

const inteiro = (v: number) => (v || 0).toLocaleString("pt-BR");

interface Mod { modulo: string; titulo: string; regra: string; unidade: string; qtd: number | null; usado: boolean; erro: boolean; escolha: string; no_menu: boolean }
interface Resp { modulos: Mod[] }
interface Props { empresa: Empresa; avisar: (m: string, t?: Aviso["tipo"]) => void }

export default function ModulosMenu({ empresa, avisar }: Props) {
  const url = `/api/empresas/${encodeURIComponent(empresa.id)}/modulos`;
  const [d, setD] = useState<Resp | null>(null);
  const [erro, setErro] = useState("");
  const ler = (q = "") => { setErro(""); return api<Resp>(url + q).then(setD).catch((e) => setErro((e as Error).message)); };
  useEffect(() => { setD(null); ler(); }, [url]);  // eslint-disable-line react-hooks/exhaustive-deps

  const escolher = async (m: string, v: string) => {
    if (!d) return;
    const aj = Object.fromEntries(d.modulos.map((x) => [x.modulo, x.modulo === m ? v : x.escolha]).filter(([, e]) => e));
    try { setD(await api<Resp>(url, { ajustes: aj })); avisar("Menu da empresa atualizado. Vale a partir da próxima tela aberta no site.", "atencao"); }
    catch (e) { avisar((e as Error).message); }
  };

  return (
    <>
      <div className="cartao-cab"><h2>Módulos do menu · {empresa.nome}</h2>
        <button className="btn pequeno" onClick={() => ler("?atualizar=1")}>Verificar de novo</button></div>
      <p className="nota" style={{ fontSize: 13, margin: "0 0 10px" }}>
        O menu esconde sozinho os módulos que a empresa não usa nos últimos 12 meses (por exemplo, Fiscal sem nenhuma nota emitida ou Frotas sem
        movimento com máquina). Esconder só tira do menu; a permissão de cada usuário continua a mesma.
      </p>
      {erro && <div className="aviso erro">{erro}</div>}
      {d && <div className="tabela-wrap"><table className="dados classif">
        <thead><tr><th>Módulo</th><th>Uso nos últimos 12 meses</th><th>No menu</th><th>Escolha</th></tr></thead>
        <tbody>{d.modulos.map((m) => (
          <tr key={m.modulo}>
            <td>{m.titulo}</td>
            <td className="motivo">{m.erro ? "não foi possível verificar (fica no menu)" : m.qtd ? `${inteiro(m.qtd)} ${m.unidade} · em uso` : `nenhum(a) ${m.regra.split(" ")[0]} · sem uso`}</td>
            <td>{m.no_menu ? <span className="tag entrada">aparece</span> : <span className="tag atencao">escondido</span>}</td>
            <td><select className="campo" value={m.escolha} onChange={(e) => escolher(m.modulo, e.target.value)}>
              <option value="">Automático</option><option value="mostrar">Sempre mostrar</option><option value="esconder">Esconder</option>
            </select></td>
          </tr>
        ))}</tbody>
      </table></div>}
    </>
  );
}
