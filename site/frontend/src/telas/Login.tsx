// Telas de entrada e de troca de senha. O formulário é enviado normalmente ao Flask (POST), como antes.
import { useState } from "react";
import { DADOS } from "../dados";
import { painelApp } from "../api";

function TrocarServidor() {
  if (!painelApp?.configurar) return null;
  return <a href="#" className="trocar-servidor" onClick={(e) => { e.preventDefault(); painelApp?.configurar?.(); }}>Trocar servidor</a>;
}

export function Login() {
  const bancos = DADOS.bancos_login || [];
  return (
    <>
      <form className="login-box" method="post">
        <img src="/static/logo-tpdash-preto.svg" width={48} height={48} alt="TP DASH" className="logo-tpdash" />
        <h1>TP DASH</h1>
        {!bancos.length && <p>{DADOS.empresa}</p>}
        {DADOS.info && <div className="aviso ok">{DADOS.info}</div>}
        {DADOS.erro && <div className="aviso erro">{DADOS.erro}</div>}
        <input type="hidden" name="csrf" value={DADOS.csrf} />
        {bancos.length > 0 && (
          <label>Empresa<select name="banco" className="sel-empresa" defaultValue={DADOS.banco_sel}>
            {bancos.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
          </select></label>
        )}
        <label>Login<input name="login" autoFocus autoComplete="username" required /></label>
        <label>Senha<input name="senha" type="password" autoComplete="current-password" required /></label>
        {DADOS.lembrar && <label className="check lembrar"><input type="checkbox" name="lembrar" value="1" /> Manter conectado neste aparelho</label>}
        <button className="btn primario">Entrar</button>
        {DADOS.esqueci && <a className="link-instalar" href="/esqueci">Esqueci minha senha</a>}
        <a className="link-instalar" href="/instalar">Instalar o app no celular ou no computador</a>
      </form>
      <TrocarServidor />
    </>
  );
}

export function TrocarSenha() {
  return (
    <form className="login-box" method="post">
      <h1>Defina sua senha</h1>
      <p>Escolha uma senha pessoal com pelo menos 6 caracteres (letras, números ou os dois).</p>
      {DADOS.erro && <div className="aviso erro">{DADOS.erro}</div>}
      <input type="hidden" name="csrf" value={DADOS.csrf} />
      <label>Senha atual<input name="atual" type="password" autoComplete="current-password" required /></label>
      <label>Nova senha<input name="nova" type="password" autoComplete="new-password" minLength={6} required /></label>
      <label>Confirme a nova senha<input name="confirma" type="password" autoComplete="new-password" minLength={6} required /></label>
      <button className="btn primario">Salvar e entrar</button>
      <a href="/sair" style={{ textAlign: "center", fontSize: 13 }}>Sair</a>
    </form>
  );
}

/** 2ª etapa do login: código do aplicativo autenticador */
export function Codigo() {
  const [recup, setRecup] = useState(false);
  return (
    <form className="login-box" method="post">
      <img src="/static/logo-tpdash-preto.svg" width={48} height={48} alt="TP DASH" className="logo-tpdash" />
      <h1>Verificação em duas etapas</h1>
      <p>{recup ? "Digite um dos códigos de recuperação que você guardou (cada um vale uma vez)."
        : "Abra o aplicativo autenticador no celular e digite o código de 6 dígitos do TP DASH."}</p>
      {DADOS.erro && <div className="aviso erro">{DADOS.erro}</div>}
      <input type="hidden" name="csrf" value={DADOS.csrf} />
      <label>{recup ? "Código de recuperação" : "Código"}
        {recup ? <input key="r" name="codigo" autoFocus autoComplete="off" required placeholder="xxxx-xxxx" />
          : <input key="a" name="codigo" autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required placeholder="000000" className="campo-codigo" />}
      </label>
      <button className="btn primario">Confirmar</button>
      <a href="#" className="link-instalar" onClick={(e) => { e.preventDefault(); setRecup(!recup); }}>
        {recup ? "Usar o código do aplicativo" : "Perdi o celular: usar um código de recuperação"}</a>
      <a href="/login" className="link-instalar">Voltar ao login</a>
    </form>
  );
}

export function Esqueci() {
  return (
    <form className="login-box" method="post">
      <img src="/static/logo-tpdash-preto.svg" width={48} height={48} alt="TP DASH" className="logo-tpdash" />
      <h1>Esqueci minha senha</h1>
      {DADOS.sem_envio ? <p>O envio de e-mail não está ligado neste servidor. Peça ao administrador do TP DASH para trocar a sua senha.</p>
        : DADOS.enviado ? <div className="aviso ok">Se o login ou e-mail estiver cadastrado, enviamos um link para criar a nova senha.
          Confira a caixa de entrada e o spam. O link vale por 30 minutos.</div>
        : <>
          <p>Digite seu login ou o e-mail cadastrado. Enviaremos um link para você criar uma nova senha.</p>
          {DADOS.erro && <div className="aviso erro">{DADOS.erro}</div>}
          <input type="hidden" name="csrf" value={DADOS.csrf} />
          <label>Login ou e-mail<input name="texto" autoFocus autoComplete="username" required maxLength={120} /></label>
          <button className="btn primario">Enviar o link</button>
          <p style={{ fontSize: 12 }}>Quem não tem e-mail cadastrado precisa pedir a troca ao administrador.</p>
        </>}
      <a href="/login" className="link-instalar">Voltar ao login</a>
    </form>
  );
}

export function Redefinir() {
  if (DADOS.invalido) {
    return (
      <div className="login-box">
        <h1>Link expirado</h1>
        <p>Este link já foi usado ou passou dos 30 minutos. Peça um novo.</p>
        <a href="/esqueci" className="btn primario">Pedir um novo link</a>
        <a href="/login" className="link-instalar">Voltar ao login</a>
      </div>
    );
  }
  return (
    <form className="login-box" method="post">
      <h1>Nova senha</h1>
      <p>Login <strong>{DADOS.login_usuario}</strong>. Escolha uma senha com pelo menos 6 caracteres.</p>
      {DADOS.erro && <div className="aviso erro">{DADOS.erro}</div>}
      <input type="hidden" name="csrf" value={DADOS.csrf} />
      <label>Nova senha<input name="nova" type="password" autoComplete="new-password" minLength={6} required autoFocus /></label>
      <label>Confirme a nova senha<input name="confirma" type="password" autoComplete="new-password" minLength={6} required /></label>
      <button className="btn primario">Salvar nova senha</button>
    </form>
  );
}

/** primeiro login com a verificação obrigatória: cadastrar o aplicativo autenticador */
export function Configurar() {
  const [copiado, setCopiado] = useState(false);
  const cods = DADOS.codigos || [];
  if (cods.length) {
    const copiar = () => navigator.clipboard?.writeText(cods.join("\n")).then(() => setCopiado(true)).catch(() => {});
    return (
      <form className="login-box" method="post">
        <h1>Guarde os códigos de recuperação</h1>
        <div className="aviso ok">Verificação em duas etapas ligada.</div>
        <p>Se perder o celular, cada código abaixo permite entrar uma vez. Guarde num lugar seguro: eles não serão mostrados de novo.</p>
        <div className="conta-codigos">{cods.map((x) => <code key={x}>{x}</code>)}</div>
        <button type="button" className="btn" onClick={copiar}>{copiado ? "Copiados ✓" : "Copiar os códigos"}</button>
        <input type="hidden" name="csrf" value={DADOS.csrf} />
        <button className="btn primario">Já guardei, entrar</button>
      </form>
    );
  }
  const chave = (DADOS.segredo || "").replace(/(.{4})/g, "$1 ").trim();
  return (
    <form className="login-box configurar-2fa" method="post">
      <h1>Verificação em duas etapas</h1>
      <p>Para entrar no TP DASH é obrigatório usar um código do celular, além da senha. Faça isso uma vez só:</p>
      <ol className="conta-passos">
        <li>Instale um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator ou outro).</li>
        <li>No aplicativo, adicione uma conta lendo este QR Code:</li>
      </ol>
      <img className="conta-qr" src="/login/configurar/qr.svg" alt="QR Code para o aplicativo autenticador" width={200} height={200} />
      <p style={{ fontSize: 12 }}>Sem câmera? Digite a chave no aplicativo: <code className="conta-chave">{chave}</code></p>
      <ol className="conta-passos" start={3}><li>Digite o código de 6 dígitos que aparece no aplicativo:</li></ol>
      {DADOS.erro && <div className="aviso erro">{DADOS.erro}</div>}
      <input type="hidden" name="csrf" value={DADOS.csrf} />
      <input name="codigo" autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required placeholder="000000" className="campo-codigo" />
      <button className="btn primario">Confirmar e entrar</button>
      <a href="/login" className="link-instalar">Voltar ao login</a>
    </form>
  );
}
