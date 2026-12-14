// ADMIN: módulos que aparecem no menu. O painel esconde sozinho o que a empresa não usa (sem notas, sem frota...);
// aqui o administrador vê o motivo e pode mandar sempre mostrar ou esconder.
import { useEffect, useState } from "react";
import { api } from "../api";
import { F } from "../formatos";

interface Mod { modulo: string; titulo: string; regra: string; unidade: string; qtd: number | null; usado: boolean; erro: boolean; escolha: string; no_menu: boolean }
interface Resp { modulos: Mod[]; empresa: string }

export function ModulosMenu({ avisar }: { avisar: (m: string) => void }) {
  const [d, setD] = useState<Resp | null>(null);
  const [erro, setErro] = useState("");
  const ler = (q = "") => api<Resp>("/api/admin/modulos" + q).then(setD).catch((e) => setErro((e as Error).message));
  useEffect(() => { ler(); }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  const escolher = async (m: string, v: string) => {
    if (!d) return;
    const aj = Object.fromEntries(d.modulos.map((x) => [x.modulo, x.modulo === m ? v : x.escolha]).filter(([, e]) => e));
    try { setD(await api<Resp>("/api/admin/modulos", { ajustes: aj })); avisar("Menu atualizado. Vale a partir da próxima tela aberta."); }
    catch (e) { avisar((e as Error).message); }
  };

  return (
    <div className="cartao c12">
      <div className="cartao-cab"><h2>Módulos do menu <span className="sub">{d ? `· ${d.empresa}` : ""}</span></h2>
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
            <td className="motivo">{m.erro ? "não foi possível verificar (fica no menu)" : m.qtd ? `${F.inteiro(m.qtd)} ${m.unidade} · em uso` : `nenhum(a) ${m.regra.split(" ")[0]} · sem uso`}</td>
            <td>{m.no_menu ? <span className="tag entrada">aparece</span> : <span className="tag atencao">escondido</span>}</td>
            <td><select className="campo" value={m.escolha} onChange={(e) => escolher(m.modulo, e.target.value)}>
              <option value="">Automático</option><option value="mostrar">Sempre mostrar</option><option value="esconder">Esconder</option>
            </select></td>
          </tr>
        ))}</tbody>
      </table></div>}
    </div>
  );
}
