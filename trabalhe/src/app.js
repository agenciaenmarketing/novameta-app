/* ================= Trabalhe no Colégio Nova Meta (página pública, sem login) =================
   1) escolhe a área  2) escolhe o cargo e responde as perguntas daquela área  3) anexa o currículo e envia.
   Cada envio cria/atualiza a ficha do candidato no banco de talentos; o arquivo vai para o Google Drive da escola. */
const RASC = 'nm-trab-rascunho';
const fmtTel = v => { const d=(v||'').replace(/\D/g,'').slice(0,11); if(d.length<3) return d; if(d.length<7) return `(${d.slice(0,2)}) ${d.slice(2)}`; return `(${d.slice(0,2)}) ${d.slice(2,d.length-4)}-${d.slice(-4)}`; };
const fmtBytes = n => n>=1048576 ? (n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB' : Math.max(1,Math.round(n/1024))+' KB';
const TIPOS_OK = ['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg','image/png'];

function lerArquivo(f){ return new Promise((ok,falha)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>falha(new Error('Não deu para ler o arquivo.')); r.readAsDataURL(f); }); }

function Topo(){
  return html`<header class="tb-topo"><a href="/trabalhe/" class="tb-marca"><${Logo} h=${38}/><div><b>Colégio Nova Meta</b><span>Trabalhe com a gente</span></div></a></header>`;
}

function Passos({n}){
  const l=['Área','Seus dados','Enviar'];
  return html`<ol class="tb-passos" aria-label="Etapas">${l.map((t,i)=>html`<li class=${i<n?'feito':i===n?'on':''} aria-current=${i===n?'step':null}><span>${i<n?I('check','ic sm'):i+1}</span>${t}</li>`)}</ol>`;
}

function Areas({d, escolher}){
  return html`<div>
    <div class="pagehead tb-hero"><span class="ph-ic">${I('pasta')}</span><div><h1>Venha fazer parte do Nova Meta</h1>
      <p class="sub">Escolha a área em que você quer trabalhar, responda algumas perguntas e envie seu currículo. Leva uns 5 minutos.</p></div></div>
    <${Passos} n=${0}/>
    ${d.areas.length ? html`<div class="sis tb-areas">${d.areas.map(a=>html`<a href=${'#'+a.id} onClick=${e=>{ e.preventDefault(); escolher(a); }}>
      <span class="bola">${I(a.icone||'ficha')}</span>${I('right','ic seta')}<b>${a.nome}</b><span>${a.descricao||''}</span>
      ${a.cargos.length?html`<span class="tb-n">${a.cargos.length} ${a.cargos.length>1?'cargos':'cargo'}</span>`:null}</a>`)}</div>`
      : html`<${Empty} t="Nenhuma vaga aberta no momento.">Volte em breve!<//>`}
  </div>`;
}

function Pergunta({p, v, set}){
  const id='p_'+p.id;
  const rot=html`<label for=${id}>${p.rotulo}${p.obrigatoria?html`<span class="obr" aria-hidden="true"> *</span>`:html`<span class="opc"> (opcional)</span>`}</label>`;
  const aj=p.ajuda?html`<span class="hint">${p.ajuda}</span>`:null;
  if (p.tipo==='opcoes') return html`<fieldset class="fld tb-perg">${html`<legend>${p.rotulo}${p.obrigatoria?html`<span class="obr"> *</span>`:html`<span class="opc"> (opcional)</span>`}</legend>`}${aj}
    <div class="tb-ops">${p.opcoes.map(o=>html`<label class=${'tb-op'+(v===o?' on':'')}><input type="radio" name=${id} checked=${v===o} onChange=${()=>set(o)}/>${o}</label>`)}</div></fieldset>`;
  if (p.tipo==='multipla'){ const a=v||[]; return html`<fieldset class="fld tb-perg"><legend>${p.rotulo}${p.obrigatoria?html`<span class="obr"> *</span>`:html`<span class="opc"> (opcional)</span>`}</legend>${aj||html`<span class="hint">Pode marcar mais de uma.</span>`}
    <div class="tb-ops">${p.opcoes.map(o=>html`<label class=${'tb-op'+(a.includes(o)?' on':'')}><input type="checkbox" checked=${a.includes(o)} onChange=${()=>set(a.includes(o)?a.filter(x=>x!==o):[...a,o])}/>${o}</label>`)}</div></fieldset>`; }
  if (p.tipo==='sim_nao') return html`<fieldset class="fld tb-perg"><legend>${p.rotulo}${p.obrigatoria?html`<span class="obr"> *</span>`:html`<span class="opc"> (opcional)</span>`}</legend>${aj}
    <div class="tb-ops">${['Sim','Não'].map(o=>html`<label class=${'tb-op'+(v===o?' on':'')}><input type="radio" name=${id} checked=${v===o} onChange=${()=>set(o)}/>${o}</label>`)}</div></fieldset>`;
  if (p.tipo==='upload') return html`<${Anexo} p=${p} id=${id} rot=${rot} aj=${aj} v=${v} set=${set}/>`;
  if (p.tipo==='paragrafo') return html`<div class="fld tb-perg">${rot}${aj}<textarea id=${id} rows="4" maxlength="3000" value=${v||''} onInput=${e=>set(e.target.value)}></textarea></div>`;
  return html`<div class="fld tb-perg">${rot}${aj}<input id=${id} type=${p.tipo==='numero'?'number':p.tipo==='data'?'date':'text'} maxlength="300" value=${v||''} onInput=${e=>set(e.target.value)}/></div>`;
}

/** Pergunta com arquivo (ex.: certificado). Vai junto no envio; não fica no rascunho. */
function Anexo({p, id, rot, aj, v, set}){
  const [erro,setErro]=useState('');
  async function pegar(file){
    setErro(''); if (!file) return;
    let tipo=file.type; const nome=file.name||'anexo';
    if (!TIPOS_OK.includes(tipo) && !/\.(pdf|docx?|jpe?g|png)$/i.test(nome)){ setErro('Envie PDF, Word, JPG ou PNG.'); return; }
    try{
      let dados;
      if (/^image\//.test(tipo) && file.size>1.5e6){ dados=await comprimirFoto(file, 2000, 0.82); tipo='image/jpeg'; }
      else dados=await lerArquivo(file);
      const bytes=Math.round((dados.length-dados.indexOf(',')-1)*3/4);
      if (bytes>5*1024*1024){ setErro('Arquivo grande demais (máximo 5 MB).'); return; }
      set({nome, dados, bytes});
    }catch(e){ setErro(e.message); }
  }
  return html`<div class="fld tb-perg">${rot}${aj||html`<span class="hint">PDF, Word ou foto · até 5 MB</span>`}
    ${v&&v.dados?html`<div class="tb-arq">${I('file','ic sm')}<span class="grow">${v.nome} <span class="muted">${fmtBytes(v.bytes||0)}</span></span><button type="button" class="btn sm ghost" onClick=${()=>set('')}>Trocar</button></div>`
      :html`<input id=${id} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,image/*" onChange=${e=>pegar(e.target.files[0])}/>`}
    ${erro?html`<span class="erro small" role="alert">${erro}</span>`:null}</div>`;
}

function Formulario({d, area, voltar, pronto}){
  const rasc=(()=>{ try{ return JSON.parse(lsGet(RASC)||'{}'); }catch{ return {}; } })();
  const [f,setF]=useState({nome:'', email:'', telefone:'', nascimento:'', cidade:'', bairro:'', escolaridade:'', linkedin:'', como_soube:'', ...(rasc.dados||{})});
  const [cargo,setCargo]=useState(area.cargos.length===1?area.cargos[0].id:'');
  const [resp,setResp]=useState(rasc.area===area.id?(rasc.resp||{}):{});
  const [arq,setArq]=useState(null); const [aceite,setAceite]=useState(false); const [site,setSite]=useState('');
  const [busy,setBusy]=useState(false); const [erro,setErro]=useState(''); const [arrasta,setArrasta]=useState(false);
  const fileRef=useRef(null);
  useEffect(()=>{ lsSet(RASC, JSON.stringify({dados:{...f}, area:area.id, resp:Object.fromEntries(Object.entries(resp).filter(([,x])=>!(x&&x.dados)))})); },[f,resp]);
  const up=(k,v)=>setF(x=>({...x,[k]:v}));
  const pergs=area.perguntas.filter(p=>!p.cargo_id||p.cargo_id===cargo);
  async function pegar(file){
    setErro('');
    if (!file) return;
    let tipo=file.type; const nome=file.name||'curriculo';
    if (!TIPOS_OK.includes(tipo) && !/\.(pdf|docx?|jpe?g|png)$/i.test(nome)){ setErro('Envie o currículo em PDF, Word (.doc/.docx), JPG ou PNG.'); return; }
    try{
      let dados;
      if (/^image\//.test(tipo) && file.size>1.5e6){ dados=await comprimirFoto(file, 2000, 0.82); tipo='image/jpeg'; }
      else dados=await lerArquivo(file);
      const bytes=Math.round((dados.length-dados.indexOf(',')-1)*3/4);
      if (bytes>d.arquivo_max){ setErro('Arquivo grande demais (máximo '+fmtBytes(d.arquivo_max)+'). Salve como PDF e tente de novo.'); return; }
      setArq({nome, dados, bytes, tipo});
    }catch(e){ setErro(e.message); }
  }
  async function enviar(e){
    e.preventDefault(); setErro('');
    if (area.cargos.length && !cargo){ setErro('Escolha o cargo.'); document.querySelector('.tb-cargos')?.scrollIntoView({behavior:'smooth',block:'center'}); return; }
    for (const p of pergs){ const v=resp[p.id]; if (p.obrigatoria && (v===undefined||v===''||(Array.isArray(v)&&!v.length))){ setErro('Responda: '+p.rotulo); document.getElementById('p_'+p.id)?.focus(); document.querySelector(`[name="p_${p.id}"]`)?.closest('fieldset')?.scrollIntoView({behavior:'smooth',block:'center'}); return; } }
    if (!arq){ setErro('Anexe seu currículo.'); return; }
    if (!aceite){ setErro('Marque a autorização para guardarmos seus dados.'); return; }
    setBusy(true);
    try{
      await api('curriculos/candidatar',{...f, area_id:area.id, cargo_id:cargo, respostas:Object.fromEntries(Object.entries(resp).map(([k,x])=>[k, x&&x.dados?{nome:x.nome, dados:x.dados}:x])), arquivo:{nome:arq.nome, dados:arq.dados}, aceite, site});
      lsSet(RASC,null); pronto({nome:f.nome, area:area.nome, cargo:(area.cargos.find(c=>c.id===cargo)||{}).nome});
    }catch(er){ setErro(er.message); }
    setBusy(false);
  }
  const passo = !f.nome||!f.email||!f.telefone ? 1 : 2;
  return html`<form onSubmit=${enviar} noValidate>
    <div class="pagehead tb-hero"><span class="ph-ic">${I(area.icone||'ficha')}</span><div class="grow"><h1>${area.nome}</h1><p class="sub">${area.descricao||'Preencha seus dados e envie o currículo.'}</p></div>
      <button type="button" class="btn" onClick=${voltar}>${I('left')} Trocar área</button></div>
    <${Passos} n=${passo}/>

    ${area.cargos.length?html`<section class="card pad tb-sec tb-cargos"><h2><span class="tb-num">1</span>Qual cargo?</h2>
      <div class="tb-ops grande">${area.cargos.map(c=>html`<label class=${'tb-op'+(cargo===c.id?' on':'')}><input type="radio" name="cargo" checked=${cargo===c.id} onChange=${()=>setCargo(c.id)}/>${c.nome}</label>`)}</div></section>`:null}

    <section class="card pad tb-sec"><h2><span class="tb-num">${area.cargos.length?2:1}</span>Seus dados</h2>
      <div class="tb-grid">
        <div class="fld span2"><label for="f-nome">Nome completo <span class="obr">*</span></label><input id="f-nome" autocomplete="name" required maxlength="120" value=${f.nome} onInput=${e=>up('nome',e.target.value)}/></div>
        <div class="fld"><label for="f-email">E-mail <span class="obr">*</span></label><input id="f-email" type="email" autocomplete="email" inputmode="email" required value=${f.email} onInput=${e=>up('email',e.target.value.trim())}/></div>
        <div class="fld"><label for="f-tel">Celular / WhatsApp <span class="obr">*</span></label><input id="f-tel" type="tel" autocomplete="tel" inputmode="tel" required placeholder="(00) 00000-0000" value=${f.telefone} onInput=${e=>up('telefone',fmtTel(e.target.value))}/></div>
        <div class="fld"><label for="f-nasc">Data de nascimento</label><input id="f-nasc" type="date" autocomplete="bday" value=${f.nascimento} onInput=${e=>up('nascimento',e.target.value)}/></div>
        <div class="fld"><label for="f-esc">Escolaridade <span class="obr">*</span></label><select id="f-esc" required value=${f.escolaridade} onChange=${e=>up('escolaridade',e.target.value)}><option value="">Escolha…</option>${d.escolaridade.map(x=>html`<option value=${x}>${x}</option>`)}</select></div>
        <div class="fld"><label for="f-cid">Cidade</label><input id="f-cid" autocomplete="address-level2" maxlength="80" value=${f.cidade} onInput=${e=>up('cidade',e.target.value)}/></div>
        <div class="fld"><label for="f-bai">Bairro</label><input id="f-bai" maxlength="80" value=${f.bairro} onInput=${e=>up('bairro',e.target.value)}/></div>
        <div class="fld span2"><label for="f-in">LinkedIn ou portfólio <span class="opc">(opcional)</span></label><input id="f-in" type="url" inputmode="url" placeholder="linkedin.com/in/…" maxlength="200" value=${f.linkedin} onInput=${e=>up('linkedin',e.target.value.trim())}/></div>
      </div>
      <div class="tb-mel" aria-hidden="true"><label>Site <input tabindex="-1" autocomplete="off" value=${site} onInput=${e=>setSite(e.target.value)}/></label></div>
    </section>

    ${pergs.length?html`<section class="card pad tb-sec"><h2><span class="tb-num">${area.cargos.length?3:2}</span>Sobre você e a vaga</h2>
      <div class="stack gap16">${pergs.map(p=>html`<${Pergunta} key=${p.id} p=${p} v=${resp[p.id]} set=${v=>setResp(r=>({...r,[p.id]:v}))}/>`)}</div></section>`:null}

    <section class="card pad tb-sec"><h2><span class="tb-num">${(area.cargos.length?3:2)+(pergs.length?1:0)}</span>Seu currículo</h2>
      ${arq?html`<div class="tb-arq"><span class="bola">${I(/^image/.test(arq.tipo)?'camera':'file')}</span><div class="grow"><b>${arq.nome}</b><span>${fmtBytes(arq.bytes)}</span></div>
        <button type="button" class="btn ghost" onClick=${()=>{ setArq(null); if(fileRef.current) fileRef.current.value=''; }}>${I('trash')} Trocar</button></div>`
      :html`<label class=${'tb-drop'+(arrasta?' on':'')} onDragOver=${e=>{ e.preventDefault(); setArrasta(true); }} onDragLeave=${()=>setArrasta(false)} onDrop=${e=>{ e.preventDefault(); setArrasta(false); pegar(e.dataTransfer.files[0]); }}>
        <input ref=${fileRef} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,image/*" onChange=${e=>pegar(e.target.files[0])}/>
        <span class="bola">${I('upload')}</span><b>Toque para escolher o arquivo</b><span>PDF, Word ou foto · até ${fmtBytes(d.arquivo_max)}</span></label>`}
      <div class="fld" style="margin-top:16px"><label for="f-como">Como soube da vaga? <span class="opc">(opcional)</span></label><select id="f-como" value=${f.como_soube} onChange=${e=>up('como_soube',e.target.value)}><option value="">Escolha…</option>${d.como_soube.map(x=>html`<option value=${x}>${x}</option>`)}</select></div>
      <label class="tb-aceite"><input type="checkbox" checked=${aceite} onChange=${e=>setAceite(e.target.checked)}/><span>${d.aviso_lgpd}</span></label>
    </section>

    ${erro?html`<div class="banner bad" role="alert">${I('alerta')}<span>${erro}</span></div>`:null}
    <div class="tb-enviar"><button class="btn pri big" disabled=${busy}>${busy?html`<span class="spin"></span> Enviando…`:html`${I('enviar')} Enviar meu currículo`}</button></div>
  </form>`;
}

function Pronto({r, denovo}){
  return html`<div class="tb-pronto card pad">
    <span class="bola grande">${I('check')}</span>
    <h1>Recebemos, ${primeiroNome(r.nome)}!</h1>
    <p class="lead">Seu currículo para <b>${r.cargo||r.area}</b> está no banco de talentos do Colégio Nova Meta. Se o seu perfil combinar com uma vaga, entraremos em contato pelo telefone ou e-mail que você informou.</p>
    <div class="row gap8 wrap" style="justify-content:center"><button class="btn" onClick=${denovo}>${I('plus')} Enviar para outra área</button></div>
  </div>`;
}

function App(){
  const [d,setD]=useState(null); const [erro,setErro]=useState('');
  const [area,setArea]=useState(null); const [ok,setOk]=useState(null);
  useEffect(()=>{ api('curriculos/publico').then(x=>{ setD(x); const h=location.hash.slice(1); const a=h&&x.areas.find(a=>a.id===h); if(a) setArea(a); }, e=>setErro(e.message)); },[]);
  useEffect(()=>{ const f=()=>{ if(!location.hash){ setArea(null); } }; addEventListener('hashchange',f); return ()=>removeEventListener('hashchange',f); },[]);
  const escolher=a=>{ setArea(a); setOk(null); history.pushState(null,'','#'+a.id); scrollTo(0,0); };
  const voltar=()=>{ setArea(null); history.pushState(null,'',location.pathname); scrollTo(0,0); };
  let corpo;
  if (erro) corpo=html`<${Empty} t="Não deu para abrir o formulário.">${erro}<//>`;
  else if (!d) corpo=html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  else if (ok) corpo=html`<${Pronto} r=${ok} denovo=${()=>{ setOk(null); voltar(); }}/>`;
  else if (area) corpo=html`<${Formulario} key=${area.id} d=${d} area=${area} voltar=${voltar} pronto=${r=>{ setOk(r); scrollTo(0,0); }}/>`;
  else corpo=html`<${Areas} d=${d} escolher=${escolher}/>`;
  return html`<div class="tb"><${Topo}/><main class="tb-main">${corpo}</main>
    <footer class="tb-rodape">Colégio Nova Meta · Seus dados são usados só para processos seletivos do colégio.</footer><${Toasts}/></div>`;
}
render(html`<${App}/>`, document.getElementById('app'));
