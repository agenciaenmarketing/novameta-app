/* ================= ACESSO (login único do novameta.app) ================= */
const PAPEIS_UNI = {direcao:'Direção', secretaria:'Secretaria', consulta:'Consulta'};

function TelaAcesso({children, sub}){
  return html`<div class="gate"><div class="gate-in" style="max-width:420px">
    <div><${Logo} h=${64}/><span class="tagnum" style="display:block;margin-top:12px">${S.data.config.escola.nome}</span><h1>Uniformes</h1>${sub?html`<p class="lead">${sub}</p>`:null}</div>
    <div class="card pad stack gap12">${children}</div>
  </div></div>`;
}

function irParaPortal(){ if (location.pathname==='/'||location.pathname==='/index.html') return; location.href='/?volta='+encodeURIComponent(location.pathname+location.search); }
function Login(){
  const [modo,setModo]=useState('entrar'); // entrar | esqueci | primeiro
  const [f,setF]=useState({nome:'',email:'',senha:''}); const [busy,setBusy]=useState(false);
  const [erro,setErro]=useState(S.authErro||''); const [aviso,setAviso]=useState('');
  const up=k=>e=>setF({...f,[k]:e.target.value});
  async function enviar(e){
    e.preventDefault(); setBusy(true); setErro(''); setAviso('');
    try{
      if (modo==='esqueci'){ await api('auth/recuperar',{email:f.email, retorno:location.origin+location.pathname}); setAviso('Se o e-mail tiver acesso, chega um link para criar nova senha. Confira também o spam.'); }
      else { await api(modo==='primeiro'?'auth/cadastrar':'auth/entrar', modo==='primeiro'?f:{email:f.email,senha:f.senha}); S.authErro=''; await bootApi(); }
    }catch(er){ setErro(er.message); }
    setBusy(false);
  }
  const titulo={entrar:'Entrar', esqueci:'Esqueci minha senha', primeiro:'Primeiro acesso do sistema'}[modo];
  return html`<${TelaAcesso} sub="Use o mesmo e-mail e senha dos outros sistemas do colégio.">
    <form class="stack gap12" onSubmit=${enviar}>
      <b>${titulo}</b>
      ${modo==='primeiro' ? html`<p class="small ink2">Só para a primeira conta do novameta.app (Direção). Os demais entram pelo convite enviado pela Direção.</p>
        <div class="fld"><label for="lg-nome">Seu nome</label><input id="lg-nome" required autocomplete="name" value=${f.nome} onInput=${up('nome')}/></div>` : null}
      <div class="fld"><label for="lg-email">E-mail</label><input id="lg-email" type="email" required autocomplete="username" value=${f.email} onInput=${up('email')}/></div>
      ${modo!=='esqueci' ? html`<div class="fld"><label for="lg-senha">Senha</label><input id="lg-senha" type="password" required minlength=${modo==='primeiro'?8:1} autocomplete=${modo==='primeiro'?'new-password':'current-password'} value=${f.senha} onInput=${up('senha')}/></div>` : null}
      ${erro ? html`<div class="banner warn" role="alert">${I('alerta')}<span>${erro}</span></div>` : null}
      ${aviso ? html`<div class="banner">${I('check')}<span>${aviso}</span></div>` : null}
      <button class="btn pri lg block" disabled=${busy}>${busy?'Aguarde…':modo==='esqueci'?'Enviar link':modo==='primeiro'?'Criar conta da Direção':'Entrar'}</button>
      <div class="row gap8 wrap small">
        ${modo!=='entrar' ? html`<button type="button" class="btn ghost sm" onClick=${()=>{setModo('entrar');setErro('');setAviso('');}}>Voltar ao login</button>`
          : html`<button type="button" class="btn ghost sm" onClick=${()=>{setModo('esqueci');setErro('');}}>Esqueci minha senha</button>
                 <button type="button" class="btn ghost sm right" onClick=${()=>{setModo('primeiro');setErro('');}}>Primeiro acesso</button>`}
      </div>
    </form>
  <//>`;
}

function CriarSenha(){
  const [s1,setS1]=useState(''); const [s2,setS2]=useState(''); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  async function enviar(e){
    e.preventDefault(); setErro('');
    if (s1!==s2) return setErro('As senhas não conferem.');
    setBusy(true);
    try{ await api('auth/senha',{senha:s1}); S.criarSenha=null; toast('Senha criada.'); emit(); }catch(er){ setErro(er.message); }
    setBusy(false);
  }
  return html`<${TelaAcesso} sub=${S.criarSenha==='convite'?`Bem-vindo(a), ${S.me.nome||''}. Crie sua senha para os próximos acessos.`:'Crie uma nova senha.'}>
    <form class="stack gap12" onSubmit=${enviar}>
      <div class="fld"><label for="ns-1">Nova senha</label><input id="ns-1" type="password" required minlength="8" autocomplete="new-password" value=${s1} onInput=${e=>setS1(e.target.value)}/><span class="hint">Pelo menos 8 caracteres.</span></div>
      <div class="fld"><label for="ns-2">Repita a senha</label><input id="ns-2" type="password" required minlength="8" autocomplete="new-password" value=${s2} onInput=${e=>setS2(e.target.value)}/></div>
      ${erro ? html`<div class="banner warn" role="alert">${I('alerta')}<span>${erro}</span></div>` : null}
      <button class="btn pri lg block" disabled=${busy}>Salvar senha</button>
    </form>
  <//>`;
}

/* Usuários do Uniforme (Direção): convite por e-mail, papel e desativação. */
// Usuários e acessos são geridos só no Portal (novameta.app → Usuários).
function ViewUsuarios(){
  return html`<div>
    <div class="pagehead"><div><h1>Usuários</h1><p class="sub">Convites, acessos e senhas de todos os sistemas do colégio ficam num lugar só: o Portal.</p></div></div>
    <div class="card pad stack gap12" style="max-width:560px"><b>Usuários ficam no Portal</b><p class="small ink2">Para convidar alguém, mudar o acesso ao Uniforme (Direção, Secretaria ou Consulta) ou desativar uma conta, abra o Portal e vá em Usuários.</p>
      <div><a class="btn pri" href="/">${I('home','ic sm')} Abrir o Portal</a></div></div>
  </div>`;
}
function ConviteModal({f:ini, onClose, onFeito}){
  const [f,setF]=useState(ini); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  async function enviar(){
    setBusy(true); setErro('');
    try{ onFeito(await api('uniforme/convidar',{...f, retorno:location.origin+location.pathname})); }catch(e){ setErro(e.message); }
    setBusy(false);
  }
  return html`<${Modal} title="Convidar para o Uniforme" onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy||!f.email} onClick=${enviar}>${busy?'Enviando…':'Enviar convite'}</button>`}>
    <div class="stack gap12">
      <div class="fld"><label for="cv-nome">Nome</label><input id="cv-nome" value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})}/></div>
      <div class="fld"><label for="cv-email">E-mail</label><input id="cv-email" type="email" value=${f.email} onInput=${e=>setF({...f,email:e.target.value})}/><span class="hint">Se a pessoa já usa outro sistema do colégio, ela só ganha o acesso aqui, com a mesma senha.</span></div>
      <div class="fld"><label for="cv-papel">Acesso</label><select id="cv-papel" value=${f.papel} onChange=${e=>setF({...f,papel:e.target.value})}>${Object.entries(PAPEIS_UNI).map(([k,v])=>html`<option value=${k}>${v}</option>`)}</select></div>
      ${erro ? html`<div class="banner warn" role="alert">${I('alerta')}<span>${erro}</span></div>` : null}
    </div><//>`;
}

/* Banco novo: a Direção começa pelo catálogo 2027 (produtos, variações e as duas confecções), tudo editável depois. */
function CatalogoInicial(){
  const [busy,setBusy]=useState(false);
  if (S.mode!=='api' || !CTX.admin || CTX.data.produtos.length) return null;
  async function carregar(){
    setBusy(true);
    const {fornecedores, produtos}=demoCatalogo();
    const ops=[{op:'set',c:'config',id:'geral',dados:clean({...CFG_PADRAO})},
      ...Object.entries(fornecedores).map(([id,d])=>({op:'set',c:'fornecedores',id,dados:clean(d)})),
      ...Object.entries(produtos).map(([id,d])=>({op:'set',c:'produtos',id,dados:clean(d)}))];
    if (await salvar(()=>api('uniforme/gravar',{ops}),'Catálogo carregado. Confira preços, custos e contatos das confecções em Cadastros e Precificação.')) await sincronizar();
    setBusy(false);
  }
  return html`<div class="banner">${I('alerta')}<span><b>Sistema vazio.</b> Carregue o catálogo 2027 (${Object.keys(CATALOGO_2027).length} itens, confecções Padrão e Marabá) para começar. Os custos vêm como exemplo: ajuste em Precificação antes de vender.</span>
    <button class="btn pri sm" disabled=${busy} onClick=${carregar}>${busy?'Carregando…':'Carregar catálogo 2027'}</button></div>`;
}
