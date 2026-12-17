// Saúde das empresas: o que precisa de atenção agora (agente parado, cópia velha, erros), em ordem de gravidade.
import { useState } from "react";
import { api } from "../api";
import type { Alertas, Empresa, Problema } from "../tipos";

interface Props {
  empresas: Empresa[];
  alertas: Alertas | null;
  onEscolher: (id: string) => void;
  agir: (fn: () => Promise<unknown>, ok?: string) => Promise<boolean>;
}

const PESO: Record<Problema["nivel"], number> = { critico: 0, alerta: 1, info: 2 };
const ROTULO: Record<Problema["nivel"], string> = { critico: "Crítico", alerta: "Atenção", info: "Aviso" };

export const pior = (e: Empresa): Problema["nivel"] | null =>
  (e.problemas || []).reduce<Problema["nivel"] | null>((m, p) => (m === null || PESO[p.nivel] < PESO[m] ? p.nivel : m), null);

export default function Saude({ empresas, alertas, onEscolher, agir }: Props) {
  const [testando, setTestando] = useState(false);
  const testar = async () => {
    setTestando(true);
    await agir(() => api("/api/alertas/teste", {}), `E-mail de teste enviado para ${alertas?.para.join(", ")}. Confira a caixa de entrada e o spam.`);
    setTestando(false);
  };
  const linhas = empresas
    .flatMap((e) => (e.problemas || []).map((p) => ({ e, p })))
    .sort((a, b) => PESO[a.p.nivel] - PESO[b.p.nivel] || a.e.nome.localeCompare(b.e.nome));
  const n = (nv: Problema["nivel"]) => new Set(linhas.filter((l) => l.p.nivel === nv).map((l) => l.e.id)).size;
  const criticas = n("critico"), atencao = n("alerta");
  const ok = empresas.filter((e) => e.ativa && !(e.problemas || []).some((p) => p.nivel !== "info")).length;

  return (
    <>
      <div className="cartao-cab">
        <h2>Saúde das empresas</h2>
        <span className="saude-contagem">
          {criticas > 0 && <span className="tag saude-critico">{criticas} crítica{criticas > 1 ? "s" : ""}</span>}
          {atencao > 0 && <span className="tag atencao">{atencao} com atenção</span>}
          <span className="tag entrada">{ok} sem problema</span>
        </span>
      </div>
      {linhas.length === 0 && <p className="saude-tudo-ok">Tudo certo: todos os agentes conectados e nenhum erro.</p>}
      {linhas.length > 0 && (
        <ul className="saude-lista">
          {linhas.map(({ e, p }, i) => (
            <li key={e.id + i} className={"saude-item " + p.nivel} onClick={() => onEscolher(e.id)} title="Abrir a ficha da empresa">
              <span className={"saude-nivel sn-" + p.nivel}>{ROTULO[p.nivel]}</span>
              <strong>{e.nome}</strong>
              <span className="saude-texto">{p.texto}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="saude-email nota">
        {alertas?.ligado ? <>
          Aviso por e-mail <strong>ligado</strong>: agente parado há mais de {alertas.minutos} min avisa{" "}
          <strong>{alertas.para.join(", ")}</strong> (conferido a cada 30 min).{" "}
          {!alertas.junto && "Só funciona no TP DASH online (Render). "}
          Envio pelo <strong>{alertas.via === "brevo" ? "Brevo" : "SMTP"}</strong>.{" "}
          <button className="btn pequeno" type="button" disabled={testando} onClick={testar}>
            {testando ? "Enviando..." : "Enviar e-mail de teste"}</button>
        </> : <>
          Aviso por e-mail <strong>desligado</strong>. Para ligar, crie no Render TPDASH_ALERTA_EMAILS (quem recebe) e
          TPDASH_BREVO_CHAVE com TPDASH_BREVO_REMETENTE (Brevo) ou as variáveis TPDASH_SMTP_... (servidor de e-mail).
        </>}
      </div>
    </>
  );
}
