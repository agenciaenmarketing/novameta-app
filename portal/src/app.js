/* ================= PORTAL Nova Meta (novameta.app) =================
   Login único, atalhos para os sistemas, "O que fazer hoje", ficha do aluno e gestão de usuários
   (só o administrador do Portal convida e define acessos de todos os sistemas). */

const SISTEMAS = [
  {bu:'passeios', url:'/passeios/', icon:'eventos', t:'Eventos', d:'Passeios, festas e cursos: adesão, pagamentos e listas'},
  {bu:'uniforme', url:'/uniforme/', icon:'uniforme', t:'Uniformes', d:'Vendas, encomendas, estoque e resultado'},
  {bu:'manutencao', url:'/manutencao/', icon:'manutencao', t:'Manutenção', d:'Quadro da zeladoria: tarefas, prazos e material'},
  {bu:'cozinha', url:'/cozinha/', icon:'cozinha', t:'Cozinha', d:'Estoque, validades e lista de compras'},
  {bu:'limpeza', url:'/limpeza/', icon:'limpeza', t:'Limpeza', d:'Higienização dos banheiros: QR, checklist e fotos'},
  {bu:'curriculos', url:'/curriculos/', icon:'curriculos', t:'Currículos', d:'Banco de talentos: candidatos por área e cargo'},
  {icon:'cursos', t:'Cursos extras', d:'Em breve'},
];
const BU_NOME = {passeios:'Eventos', uniforme:'Uniformes', manutencao:'Manutenção', cozinha:'Cozinha', limpeza:'Limpeza', curriculos:'Currículos'};

/** Destino pedido por um sistema (?volta=/manutencao/): só caminho do próprio site. */
function voltaValida(){
  const v = new URLSearchParams(location.search).get('volta') || '';
  return /^\/(?!\/)[\w\-\/.]*(\?[\w\-.=&%]*)?$/.test(v) && v!=='/' ? v : '';
}

/* ---------- acesso ---------- */
function TelaAcesso({sub, children}){
  return html`<div class="gate"><div class="gate-in" style="max-width:420px">
    <div><${Logo} h=${64}/><span class="tagnum" style="display:block;margin-top:12px">Colégio Nova Meta</span><h1>Portal Nova Meta</h1>${sub?html`<p class="lead">${sub}</p>`:null}</div>
    <div class="card pad stack gap12">${children}</div>
  </div></div>`;
}
function Aviso({erro, ok}){
  if (erro) return html`<div class="banner warn" role="alert">${I('alerta')}<span>${erro}</span></div>`;
  if (ok) return html`<div class="banner">${I('check')}<span>${ok}</span></div>`;
  return null;
}

function Login({entrou, erroIni}){
  const [modo,setModo]=useState('entrar');
  const [f,setF]=useState({email:'',senha:''}); const [busy,setBusy]=useState(false);
  const [erro,setErro]=useState(erroIni||''); const [ok,setOk]=useState('');
  const up=k=>e=>setF({...f,[k]:e.target.value});
  async function enviar(e){
    e.preventDefault(); setBusy(true); setErro(''); setOk('');
    try{
      if (modo==='esqueci'){ await api('auth/recuperar',{email:f.email, retorno:location.origin+'/'}); setOk('Se este e-mail tem acesso, enviamos um link para criar uma nova senha. Confira também o spam.'); }
      else { await api('auth/entrar',{email:f.email, senha:f.senha}); await entrou(); }
    }catch(er){ setErro(er.message); }
    setBusy(false);
  }
  return html`<${TelaAcesso} sub=${voltaValida()?'Entre para continuar.':'Um login para todos os sistemas do colégio.'}>
    <form class="stack gap12" onSubmit=${enviar}>
      <b>${modo==='esqueci'?'Esqueci minha senha':'Entrar'}</b>
      <div class="fld"><label for="lg-email">E-mail</label><input id="lg-email" type="email" required autocomplete="username" value=${f.email} onInput=${up('email')}/></div>
      ${modo==='entrar'?html`<div class="fld"><label for="lg-senha">Senha</label><input id="lg-senha" type="password" required autocomplete="current-password" value=${f.senha} onInput=${up('senha')}/></div>`:null}
      <${Aviso} erro=${erro} ok=${ok}/>
      <button class="btn pri lg block" disabled=${busy}>${busy?'Aguarde…':modo==='esqueci'?'Enviar link':'Entrar'}</button>
      <div class="row gap8 wrap small">
        ${modo==='entrar'
          ? html`<button type="button" class="btn ghost sm" onClick=${()=>{setModo('esqueci');setErro('');}}>Esqueci minha senha</button>`
          : html`<button type="button" class="btn ghost sm" onClick=${()=>{setModo('entrar');setErro('');setOk('');}}>Voltar ao login</button>`}
      </div>
    </form>
  <//>`;
}

function CriarSenha({pronto}){
  const [a,setA]=useState(''); const [b,setB]=useState(''); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  async function enviar(e){
    e.preventDefault(); setErro('');
    if (a!==b) return setErro('As duas senhas não são iguais.');
    setBusy(true);
    try{ await api('auth/senha',{senha:a}); await pronto(); }catch(er){ setErro(er.message); }
    setBusy(false);
  }
  return html`<${TelaAcesso} sub="Crie sua senha para entrar.">
    <form class="stack gap12" onSubmit=${enviar}>
      <b>Criar senha</b>
      <div class="fld"><label for="s1">Nova senha</label><input id="s1" type="password" minlength="8" required autocomplete="new-password" value=${a} onInput=${e=>setA(e.target.value)}/><span class="hint">Pelo menos 8 caracteres.</span></div>
      <div class="fld"><label for="s2">Repita a senha</label><input id="s2" type="password" minlength="8" required autocomplete="new-password" value=${b} onInput=${e=>setB(e.target.value)}/></div>
      <${Aviso} erro=${erro}/>
      <button class="btn pri lg block" disabled=${busy}>${busy?'Aguarde…':'Salvar senha'}</button>
    </form>
  <//>`;
}

/* ---------- início ---------- */
function Inicio({eu, hoje}){
  const bus=eu.bus||[];
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('brilho')}</span><div><h1>Olá, ${primeiroNome(eu.profile.nome)||'bem-vindo(a)'}</h1><p class="sub">${fDataLonga(dayKey(new Date()))} · escolha o sistema.</p></div></div>
    <div class="sis">${SISTEMAS.map(s=>{ const tem=s.bu&&bus.includes(s.bu);
      return html`<a class=${tem?'':'off'} href=${tem?s.url:undefined} aria-disabled=${tem?null:'true'}><span class="bola">${I(s.icon)}</span>${tem?I('right','ic seta'):null}<b>${s.t}</b><span>${!s.bu?s.d:tem?s.d:'Sem acesso: peça ao administrador do Portal'}</span></a>`; })}</div>
    <div class="grupo-h">O que fazer hoje</div>
    ${!hoje ? html`<div class="loading"><span class="spin"></span>Carregando…</div>`
      : hoje.erro ? html`<${Aviso} erro=${hoje.erro}/>`
      : !hoje.itens.length ? html`<${Empty} t="Nada pendente hoje."/>`
      : html`<div class="lst hoje">${hoje.itens.map(i=>html`<a class=${'lin '+i.nivel} href=${'/'+String(i.link).replace(/^\//,'')}>
          <span class="bola-p">${I((SISTEMAS.find(x=>x.bu===i.bu)||{}).icon||'alerta','ic sm')}</span><div class="grow"><b>${i.titulo}</b><div class="sub">${i.detalhe}</div></div><span class="bu">${BU_NOME[i.bu]||''} ›</span></a>`)}</div>`}
  </div>`;
}

/* ---------- ficha do aluno ---------- */
const RESP={sim:['Vai','ok'],nao:['Não vai','bad'],pendente:['Sem resposta','warn']};
const COB={pago:['Pago','ok'],emitido:['A vencer',''],nao_emitido:['A emitir',''],isento:['Isento',''],cancelado:['Cancelado',''],reembolsado:['Reembolsado','']};
const ITEM={chegou:'pronto p/ retirada',aguardando:'aguardando confecção',cancelado:'cancelado',trocado:'trocado',devolvido:'devolvido'};

function Ficha(){
  const [q,setQ]=useState(''); const [res,setRes]=useState(null); const [f,setF]=useState(null); const [erro,setErro]=useState('');
  const t=useRef(null);
  useEffect(()=>{ clearTimeout(t.current); const b=q.trim();
    if (b.length<2){ setRes(null); return; }
    t.current=setTimeout(async()=>{ try{ setRes((await api('portal/buscar_aluno',{q:b})).alunos); setErro(''); }catch(e){ setErro(e.message); } },250);
  },[q]);
  async function abrir(id){ setRes(null); setF('carregando'); try{ setF(await api('portal/ficha',{id})); setErro(''); }catch(e){ setF(null); setErro(e.message); } }
  const h=hoje();
  return html`<div>
    <div class="pagehead"><div><h1>Ficha do aluno</h1><p class="sub">Eventos e uniformes do aluno num lugar só.</p></div></div>
    <div class="bar-filtros"><${SearchBox} value=${q} onInput=${setQ} placeholder="Nome do aluno, do responsável ou matrícula"/></div>
    <${Aviso} erro=${erro}/>
    ${res?html`<div class="res-al">${res.length?res.map(a=>html`<button class="lin" style="text-align:left;cursor:pointer;font:inherit;color:inherit" onClick=${()=>abrir(a.id)}>
        <div class="grow"><b>${a.nome}</b><div class="sub">${a.turma||'sem turma'}${a.responsavel?' · '+a.responsavel:''}</div></div>${I('right')}</button>`)
      : html`<${Empty} t="Nenhum aluno encontrado."/>`}</div>`:null}
    ${f==='carregando'?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:f?html`<div class="card pad ficha" style="margin-top:12px">
      <h2 style="font-family:var(--f-display);font-size:22px">${f.aluno.nome}</h2>
      <p class="small ink2">${f.aluno.turma||'sem turma'} · matrícula ${f.aluno.matricula}${(f.aluno.ativo==1)?'':' · inativo'}</p>
      <p class="small ink2">Responsável: ${f.aluno.responsavel||'não informado'}${f.aluno.telefone?' · '+f.aluno.telefone:''}${f.aluno.email?' · '+f.aluno.email:''}</p>
      ${f.eventos?html`<h5>Eventos</h5>${f.eventos.length?html`<div class="lst">${f.eventos.map(e=>{
          let c=e.cobranca?(COB[e.cobranca]||[e.cobranca,'']):null;
          if (e.cobranca==='emitido'&&e.vencimento&&e.vencimento<h) c=['Vencido','bad'];
          const val=e.cobranca==='pago'? brl(e.valor_pago??e.valor)+' em '+fData(e.pago_em) : (e.valor!=null? brl(e.valor)+(e.vencimento?' · vence '+fData(e.vencimento):'') : '');
          const r=RESP[e.resposta]||[e.resposta,''];
          return html`<div class="lin"><div class="grow"><a href=${'/passeios/passeios/'+e.passeio_id}><b>${e.nome}</b></a><div class="sub">${fData(e.data)}${val&&e.resposta==='sim'?' · '+val:''}</div></div>
            <div class="row gap6 wrap">${Pill(r[0],r[1])}${c&&e.resposta==='sim'?Pill(c[0],c[1]):null}</div></div>`; })}</div>`
        : html`<p class="small ink2">Nenhum evento.</p>`}`:null}
      ${f.uniforme?html`<h5>Uniformes</h5>${f.uniforme.length?html`<div class="lst">${f.uniforme.map(v=>html`<div class="lin">
          <div class="grow"><b>${v.numero?'Venda nº '+v.numero+' · ':''}${fData(v.data)}</b>
            <div class="sub">${v.itens.map(i=>i.nome+' '+i.tamanho+(i.qtd>1?' ×'+i.qtd:'')+(ITEM[i.status]?' ('+ITEM[i.status]+')':'')).join('; ')}</div></div>
          ${v.cancelada?Pill('Cancelada'):v.saldo>0?Pill('Falta '+brl(v.saldo),'bad'):Pill('Pago','ok')}</div>`)}</div>`
        : html`<p class="small ink2">Nenhuma compra de uniforme.</p>`}`:null}
    </div>`:null}
  </div>`;
}

/* ---------- usuários (só administrador do Portal) ---------- */
function resumoPapeis(u, sis){
  return sis.filter(s=>(u.papeis[s.bu]||[]).length).map(s=>s.nome+': '+u.papeis[s.bu].map(p=>s.papeis[p]||p).join(', '));
}
function Usuarios({eu}){
  const [d,setD]=useState(null); const [erro,setErro]=useState(''); const [q,setQ]=useState('');
  const [form,setForm]=useState(null); const [excl,setExcl]=useState(null); const [link,setLink]=useState(null);
  const carregar=async()=>{ try{ setD(await api('portal/usuarios',{})); setErro(''); }catch(e){ setErro(e.message); } };
  useEffect(()=>{ carregar(); },[]);
  if (erro&&!d) return html`<${Aviso} erro=${erro}/>`;
  if (!d) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  const lista=d.usuarios.filter(u=>!q||norm(u.nome+' '+u.email).includes(norm(q)));
  async function ativar(u){ try{ await api('portal/usuarios_ativar',{id:u.id, ativo:!u.ativo}); toast(u.ativo?'Acesso desativado.':'Acesso reativado.'); carregar(); }catch(e){ toast(e.message,'erro'); } }
  async function novoLink(u){ try{ const r=await api('portal/usuarios_link',{id:u.id}); setLink({...r, nome:u.nome}); }catch(e){ toast(e.message,'erro'); } }
  return html`<div>
    <div class="pagehead"><div><h1>Usuários</h1><p class="sub">Quem entra e o que pode fazer em cada sistema. Só o administrador do Portal muda acessos.</p></div>
      <div class="acts"><button class="btn pri" onClick=${()=>setForm({})}>${I('plus')} Convidar</button></div></div>
    <div class="bar-filtros"><${SearchBox} value=${q} onInput=${setQ} placeholder="Buscar por nome ou e-mail"/></div>
    <div class="lst">${lista.map(u=>{ const r=resumoPapeis(u,d.sistemas);
      return html`<div class="lin usr" style=${u.ativo?null:'opacity:.6'}>
        <div class="grow"><b>${u.nome}${u.id===eu.profile.id?' (você)':''}</b><div class="sub">${u.email}</div>
          <div class="row gap6 wrap" style="margin-top:6px">${u.admin?Pill('Administrador','info'):null}${!u.ativo?Pill('Desativado','bad'):u.pendente?Pill('Convite pendente','warn'):null}
            ${r.length?r.map(x=>Pill(x,'plain')):!u.admin?html`<span class="small ink2">Sem acesso a sistemas</span>`:null}</div></div>
        <div class="row gap6 wrap acts-u">
          <button class="btn sm" onClick=${()=>setForm(u)}>${I('edit','ic sm')} Editar</button>
          ${u.ativo?html`<button class="btn sm" onClick=${()=>novoLink(u)} title=${u.pendente?'Novo convite':'Link de nova senha'}>${I('copy','ic sm')} Link</button>`:null}
          ${u.id!==eu.profile.id?html`<button class="btn sm" onClick=${()=>ativar(u)}>${u.ativo?'Desativar':'Reativar'}</button>
            <button class="btn sm danger" onClick=${()=>setExcl(u)} aria-label="Excluir">${I('trash','ic sm')}</button>`:null}
        </div></div>`; })}
      ${!lista.length?html`<${Empty} t="Ninguém encontrado."/>`:null}</div>
    ${form?html`<${FormUsuario} u=${form} sis=${d.sistemas} eu=${eu} fechar=${()=>setForm(null)} salvo=${r=>{ setForm(null); carregar(); if (r&&r.link) setLink(r); }}/>`:null}
    ${excl?html`<${ExcluirUsuario} u=${excl} fechar=${()=>setExcl(null)} feito=${()=>{ setExcl(null); carregar(); }}/>`:null}
    ${link?html`<${Modal} title=${link.tipo==='recuperacao'?'Link de nova senha':'Link de convite'} onClose=${()=>setLink(null)}
        footer=${html`<button class="btn" onClick=${()=>setLink(null)}>Fechar</button><button class="btn pri" onClick=${()=>copiar(link.link)}>${I('copy')} Copiar link</button>`}>
        <p class="small ink2" style="margin-bottom:10px">${link.email_enviado?'Enviamos por e-mail. Se não chegar, mande este link pelo WhatsApp:':'O e-mail não foi enviado. Mande este link pelo WhatsApp:'}</p>
        <div class="txtcopia">${link.link}</div>
      <//>`:null}
  </div>`;
}

function FormUsuario({u, sis, eu, fechar, salvo}){
  const novo=!u.id;
  const [f,setF]=useState({nome:u.nome||'', email:u.email||'', admin:!!u.admin, papeis:JSON.parse(JSON.stringify(u.papeis||{}))});
  const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  const setPapel=(bu,multi,p,on)=>{ const at=f.papeis[bu]||[];
    const n= multi ? (on?[...at,p]:at.filter(x=>x!==p)) : (p?[p]:[]);
    setF({...f, papeis:{...f.papeis,[bu]:n}}); };
  async function enviar(e){
    e.preventDefault(); setBusy(true); setErro('');
    try{
      const r= novo ? await api('portal/usuarios_convidar',{nome:f.nome, email:f.email, papeis:f.papeis, admin:f.admin})
                    : await api('portal/usuarios_salvar',{id:u.id, nome:f.nome, papeis:f.papeis, admin:f.admin});
      toast(novo?'Convite criado.':'Acessos salvos.'); salvo(novo?{...r, tipo:'convite'}:null);
    }catch(er){ setErro(er.message); setBusy(false); }
  }
  const self=u.id===eu.profile.id;
  return html`<${Modal} title=${novo?'Convidar pessoa':'Editar acessos'} onClose=${fechar} wide
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-usr" disabled=${busy}>${busy?'Salvando…':novo?'Convidar':'Salvar'}</button>`}>
    <form id="f-usr" class="stack gap12" onSubmit=${enviar}>
      <div class="grid2">
        <${Fld} label="Nome"><input required value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})}/><//>
        <${Fld} label="E-mail" hint=${novo?'O convite chega neste e-mail.':'O e-mail não muda.'}><input type="email" required disabled=${!novo} value=${f.email} onInput=${e=>setF({...f,email:e.target.value})}/><//>
      </div>
      <div class="grupo-h" style="margin:6px 0 0">Acesso por sistema</div>
      ${sis.map(s=>{ const at=f.papeis[s.bu]||[];
        return html`<div class="lin" style="flex-wrap:wrap">
          <div style="min-width:130px"><b>${s.nome}</b></div>
          <div class="grow row gap12 wrap">
            ${s.multi ? Object.entries(s.papeis).map(([k,l])=>html`<label class="chk"><input type="checkbox" checked=${at.includes(k)} onChange=${e=>setPapel(s.bu,true,k,e.target.checked)}/>${l}</label>`)
              : html`<select value=${at[0]||''} onChange=${e=>setPapel(s.bu,false,e.target.value)}><option value="">Sem acesso</option>${Object.entries(s.papeis).map(([k,l])=>html`<option value=${k}>${l}</option>`)}</select>`}
          </div></div>`; })}
      <label class="chk"><input type="checkbox" checked=${f.admin} disabled=${self} onChange=${e=>setF({...f,admin:e.target.checked})}/>Administrador do Portal (convida pessoas e muda acessos de todos os sistemas)</label>
      ${self?html`<span class="small ink2">Você não pode tirar o seu próprio acesso de administrador.</span>`:null}
      <${Aviso} erro=${erro}/>
    </form>
  <//>`;
}

function ExcluirUsuario({u, fechar, feito}){
  const [motivo,setMotivo]=useState(''); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  async function ok(){ setBusy(true); setErro('');
    try{ await api('portal/usuarios_excluir',{id:u.id, motivo}); toast('Usuário excluído.'); feito(); }catch(e){ setErro(e.message); setBusy(false); } }
  return html`<${Modal} title="Excluir usuário" onClose=${fechar}
    footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn dangerfill" disabled=${busy||!motivo.trim()} onClick=${ok}>Excluir</button>`}>
    <div class="stack gap12">
      <p class="small ink2">${u.nome} (${u.email}) perde o acesso a todos os sistemas. Para só bloquear por um tempo, use "Desativar".</p>
      <${Fld} label="Motivo"><input value=${motivo} onInput=${e=>setMotivo(e.target.value)} placeholder="Ex.: saiu do colégio"/><//>
      <${Aviso} erro=${erro}/>
    </div>
  <//>`;
}

/* ---------- app ---------- */
function Painel({eu}){
  const [view,setView]=useState(lsGet('nm-portal-view')||'inicio');
  const [hj,setHj]=useState(null);
  useEffect(()=>{ api('portal/hoje',{}).then(setHj, e=>setHj({erro:e.message, itens:[]})); },[]);
  const nav=[{items:[
    {id:'inicio', label:'Início', icon:'home', bdg:hj&&hj.itens&&hj.itens.length||null, bk:'warn'},
    ...(hj&&hj.ficha?[{id:'ficha', label:'Ficha do aluno', icon:'alunos'}]:[]),
  ]}, ...(eu.admin?[{t:'Direção', items:[
    {id:'usuarios', label:'Usuários e acessos', icon:'usuarios'},
    {id:'config', label:'Configurações', icon:'config'},
    {id:'auditoria', label:'Auditoria', icon:'escudo'},
  ]}]:[])];
  const ir=v=>{ setView(v); lsSet('nm-portal-view',v); };
  let v=view; if (['usuarios','config','auditoria'].includes(v)&&!eu.admin) v='inicio'; if (v==='ficha'&&hj&&!hj.ficha) v='inicio';
  return html`<${Shell} portal nav=${nav} atual=${v} ir=${ir} quem=${eu.profile.nome} papel=${eu.admin?'Administrador':''}>
    ${v==='usuarios'?html`<${Usuarios} eu=${eu}/>`:v==='config'?html`<${ConfigDirecao}/>`:v==='auditoria'?html`<${Auditoria}/>`:v==='ficha'?html`<${Ficha}/>`:html`<${Inicio} eu=${eu} hoje=${hj}/>`}
  <//>`;
}

function App(){
  const [st,setSt]=useState({tela:'carregando'});
  async function carregar(){
    try{
      const u=(await api('auth/eu?bu=portal')).usuario;
      if (!u) return setSt({tela:'login'});
      const v=voltaValida(); if (v){ location.replace(v); return; }
      setSt({tela:'painel', eu:u});
    }catch(e){ setSt({tela:'login', erro:e.message}); }
  }
  useEffect(()=>{ (async()=>{
    const token=new URLSearchParams(location.search).get('token');
    if (token){ history.replaceState(null,'','/');
      try{ await api('auth/token',{token}); setSt({tela:'senha'}); }catch(e){ setSt({tela:'login', erro:e.message}); }
      return; }
    carregar();
  })(); },[]);
  if (st.tela==='carregando') return html`<${Carregando}/>`;
  if (st.tela==='senha') return html`<${CriarSenha} pronto=${carregar}/>`;
  if (st.tela==='login') return html`<${Login} entrou=${carregar} erroIni=${st.erro}/>`;
  return html`<${Painel} eu=${st.eu}/>`;
}
render(html`<${App}/>`, document.getElementById('app'));
