// Minha conta: e-mail para recuperar a senha e verificação em duas etapas (aplicativo autenticador).
import { useEffect, useState } from "react";
import { api } from "../api";
import { Modal } from "./Gaveta";

interface Conta { login: string; nome: string; email: string; totp_ativo: boolean; envio: boolean; restantes: number; obrigatorio: boolean }

export function MinhaConta({ fechar }: { fechar: () => void }) {
  const [c, setC] = useState<Conta | null>(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [email, setEmail] = useState("");
  const [senhaEmail, setSenhaEmail] = useState("");
  const [etapa, setEtapa] = useState<"" | "qr" | "codigos" | "desligar">("");
  const [segredo, setSegredo] = useState("");
  const [novo, setNovo] = useState({ token: "", qr: "" });
  const [codigo, setCodigo] = useState("");
  const [codigos, setCodigos] = useState<string[]>([]);
  const [senha2fa, setSenha2fa] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = () => api<Conta>("/api/conta").then((d) => { setC(d); setEmail(d.email); }).catch((e) => setErro(e.message));
  useEffect(() => { carregar(); }, []);

  const fazer = async (fn: () => Promise<void>) => {
    setErro(""); setOk(""); setOcupado(true);
    try { await fn(); } catch (e) { setErro((e as Error).message); } finally { setOcupado(false); }
  };
  const salvarEmail = () => fazer(async () => {
    const r = await api<{ email: string }>("/api/conta/email", { email, senha: senhaEmail });
    setSenhaEmail(""); setOk(r.email ? "E-mail salvo." : "E-mail apagado."); await carregar();
  });
  const iniciar = () => fazer(async () => {
    const r = await api<{ segredo: string; token: string; qr: string }>("/api/conta/2fa/iniciar", {});
    setSegredo(r.segredo); setNovo({ token: r.token, qr: r.qr }); setCodigo(""); setEtapa("qr");
  });
  const ativar = () => fazer(async () => {
    const r = await api<{ codigos: string[] }>("/api/conta/2fa/ativar", { codigo, token: novo.token });
    setCodigos(r.codigos); setEtapa("codigos"); await carregar();
  });
  const desligar = () => fazer(async () => {
    await api("/api/conta/2fa/desativar", { senha: senha2fa });
    setSenha2fa(""); setEtapa(""); setOk("Verificação em duas etapas desligada."); await carregar();
  });
  const copiar = () => navigator.clipboard?.writeText(codigos.join("\n")).then(() => setOk("Códigos copiados.")).catch(() => {});

  return (
    <Modal titulo="Minha conta" fechar={fechar} classe="minha-conta">
      {!c ? <p>{erro || "Carregando..."}</p> : <>
        <p className="conta-quem"><strong>{c.nome}</strong> · login {c.login}</p>
        {erro && <div className="aviso erro">{erro}</div>}
        {ok && <div className="aviso ok">{ok}</div>}

        <section className="conta-sec">
          <h3>E-mail</h3>
          <p className="nota">Usado no "Esqueci minha senha"{c.envio ? "" : " (o envio de e-mail ainda não está ligado neste servidor)"}.</p>
          <div className="conta-linha">
            <input className="campo" type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} />
            <input className="campo" type="password" placeholder="Sua senha atual" autoComplete="current-password" value={senhaEmail}
              onChange={(e) => setSenhaEmail(e.target.value)} />
            <button className="btn" disabled={ocupado || !senhaEmail || email === c.email} onClick={salvarEmail}>Salvar</button>
          </div>
        </section>

        <section className="conta-sec">
          <h3>Verificação em duas etapas</h3>
          {etapa === "qr" ? <>
            <ol className="conta-passos">
              <li>Instale um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator ou outro).</li>
              <li>No aplicativo, adicione uma conta lendo este QR Code:</li>
            </ol>
            <img className="conta-qr" src={novo.qr} alt="QR Code para o aplicativo autenticador" width={200} height={200} />
            <p className="nota">Sem câmera? Digite a chave no aplicativo: <code className="conta-chave">{segredo.replace(/(.{4})/g, "$1 ").trim()}</code></p>
            <ol className="conta-passos" start={3}><li>Digite o código de 6 dígitos que aparece no aplicativo:</li></ol>
            <div className="conta-linha">
              <input className="campo campo-codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000"
                value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ativar(); }} autoFocus />
              <button className="btn primario" disabled={ocupado || codigo.replace(/\D/g, "").length !== 6} onClick={ativar}>Ativar</button>
              <button className="btn" onClick={() => setEtapa("")}>Cancelar</button>
            </div>
          </> : etapa === "codigos" ? <>
            <div className="aviso ok">Verificação em duas etapas ligada.</div>
            <p><strong>Guarde estes códigos de recuperação</strong> num lugar seguro. Cada um permite entrar uma vez sem o celular.
              Eles não serão mostrados de novo.</p>
            <div className="conta-codigos">{codigos.map((x) => <code key={x}>{x}</code>)}</div>
            <div className="conta-linha">
              <button className="btn" onClick={copiar}>Copiar os códigos</button>
              <button className="btn primario" onClick={() => setEtapa("")}>Já guardei</button>
            </div>
          </> : c.totp_ativo ? <>
            <p><span className="tag entrada">Ligada</span> Toda vez que você entrar, o TP DASH pede o código do aplicativo.
              Códigos de recuperação restantes: <strong>{c.restantes}</strong>.
              {c.obrigatorio && " Ela é obrigatória para todos os usuários."} "Trocar de celular" gera um QR Code e códigos de recuperação novos.</p>
            {etapa === "desligar" ? <div className="conta-linha">
              <input className="campo" type="password" placeholder="Sua senha atual" autoComplete="current-password" value={senha2fa}
                onChange={(e) => setSenha2fa(e.target.value)} autoFocus />
              <button className="btn" disabled={ocupado || !senha2fa} onClick={desligar}>Desligar</button>
              <button className="btn" onClick={() => setEtapa("")}>Cancelar</button>
            </div> : <div className="conta-linha">
              <button className="btn" onClick={iniciar} disabled={ocupado}>Trocar de celular</button>
              {!c.obrigatorio && <button className="btn" onClick={() => setEtapa("desligar")}>Desligar</button>}
            </div>}
          </> : <>
            <p>Além da senha, pede um código do aplicativo autenticador do celular toda vez que você entrar.
              Protege a conta mesmo que alguém descubra a senha.</p>
            <button className="btn primario" onClick={iniciar} disabled={ocupado}>Ativar</button>
          </>}
        </section>

        <section className="conta-sec">
          <h3>Senha</h3>
          <a className="btn" href="/trocar-senha">Trocar minha senha</a>
        </section>
      </>}
    </Modal>
  );
}
