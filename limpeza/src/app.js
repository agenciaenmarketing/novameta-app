/* ================= Nova Meta Limpeza: higienização dos banheiros =================
   Equipe: celular da escola logado na conta da limpeza; cada pessoa escolhe o nome e digita o PIN.
   Registro só pelo QR do banheiro: checklist (itens editáveis, com obrigatórios) + foto do ambiente vazio (hora do servidor).
   Supervisão: quadro do dia, validar/reprovar, dispensar, lançar sem QR, problemas (os do grupo Manutenção viram tarefa),
   estoque, Precisa comprar e consumo (src/estoque.js).
   Gestão: equipe e PINs, banheiros, QR Codes, checklist e tipos de problema, produtos, configurações. */
const PAPEL = {direcao:'Gestão', supervisao:'Supervisão', equipe:'Equipe'};
const ST = {
  REALIZADA:['Feito','ok','check'], PENDENTE:['Pendente','warn','prazos'], ATRASADA:['Atrasado','bad','alerta'],
  NAO_REALIZADA:['Não feito','bad','x'], DISPENSADA:['Dispensado','','minus'], SEM_ROTINA:['Sem rotina','','minus'],
};
const EST = {NO_PRAZO:['No prazo','ok'], ATRASADA:['Atrasada','bad'], EXTRA:['Extra','info'], RETROATIVA:['Sem QR','warn']};
const VAL = {PENDENTE:['A validar','warn'], VALIDADA:['Validada','ok'], REPROVADA:['Reprovada','bad']};
const TAREFA_ST = {a_fazer:['Na fila da Manutenção','warn'], em_andamento:['Manutenção trabalhando','info'], falta_material:['Manutenção: falta material','warn'], stand_by:['Manutenção: em espera',''], feito:['Manutenção concluiu','ok'], aprovado:['Manutenção concluiu','ok']};
const DIAS_S = ['','Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const L = {d:null, set:null};

const PIN_K = 'nm-lim-pin';
function pinTok(){ try{ const j=JSON.parse(lsGet(PIN_K)||'null'); return j && j.exp>Date.now() ? j.token : ''; }catch{ return ''; } }
function pinSalvar(t){ lsSet(PIN_K, t ? JSON.stringify({token:t, exp:Date.now()+12*3600e3}) : null); }
/** Chamada à API levando o PIN da equipe; sem PIN válido (428) volta para a escolha do nome. */
async function apiL(rota, corpo={}){
  try{ return await api('limpeza/'+rota, {...corpo, pin_token:pinTok()}); }
  catch(e){ if (e.status===428){ pinSalvar(null); L.set && L.set({colab:null}); } throw e; }
}
const nomeDe = id => id ? (L.d.nomes[id] || '—') : '—';
const ehSup = () => ['direcao','supervisao'].includes(L.d.eu.papel);
const ehGer = () => L.d.eu.papel==='direcao';
const procNome = n => L.d.procedimentos[n] || ('Item '+n);
const procIds = () => L.d.procs.filter(p=>p.ativo).map(p=>p.id);
const obrigPadrao = () => L.d.procs.filter(p=>p.ativo&&p.obrigatorio).map(p=>p.id);
const ambNome = id => (L.d.ambientes.concat(L.d.todos_ambientes||[]).find(a=>a.id===id)||{nome:id}).nome;
const stPill = s => { const [t,k,i]=ST[s]||[s,'','minus']; return html`<span class=${'pill sem-ponto '+k}>${I(i,'ic sm')} ${t}</span>`; };
function qs(){ const p=new URLSearchParams(location.search); return {amb:p.get('amb')||'', k:p.get('k')||''}; }
function limparQs(){ history.replaceState(null,'',location.pathname); }

/* ---------- PIN: escolher o nome e digitar ---------- */
function PinGate(){
  const [quem,setQuem]=useState(null); const [pin,setPin]=useState(''); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  const colabs=L.d.colaboradores;
  async function entrar(p=pin){ if(p.length<4) return; setBusy(true); setErro('');
    try{ const r=await api('limpeza/pin',{colaborador_id:quem.id, pin:p}); pinSalvar(r.token); L.set({colab:r.colab}); }
    catch(e){ setErro(e.message); setPin(''); }
    setBusy(false); }
  const tecla=n=>{ if(busy) return; const p=(pin+n).slice(0,6); setPin(p); setErro(''); };
  return html`<div class="eq">
    <${TopoEq}/>
    ${!quem ? html`<div class="eq-in">
      <h1 class="eq-t">Quem está usando o celular?</h1>
      ${colabs.length ? html`<div class="eq-nomes">${colabs.map(c=>html`<button class="eq-nome" onClick=${()=>setQuem(c)}><span class="bola">${primeiroNome(c.nome).charAt(0)}</span>${c.nome}</button>`)}</div>`
        : html`<${Empty} t="Ninguém cadastrado ainda.">A gestão cadastra a equipe e o PIN de cada pessoa.<//>`}
    </div>` : html`<div class="eq-in pinbox">
      <button class="btn ghost" onClick=${()=>{ setQuem(null); setPin(''); setErro(''); }}>${I('left')} Não sou ${primeiroNome(quem.nome)}</button>
      <h1 class="eq-t">Olá, ${primeiroNome(quem.nome)}! Digite seu PIN</h1>
      <div class="pin-dots" aria-label=${pin.length+' números digitados'}>${[0,1,2,3,4,5].map(i=>html`<span class=${i<pin.length?'on':''}></span>`)}</div>
      ${erro?html`<p class="eq-erro" role="alert">${erro}</p>`:null}
      <div class="pin-pad">${[1,2,3,4,5,6,7,8,9].map(n=>html`<button onClick=${()=>tecla(n)} disabled=${busy}>${n}</button>`)}
        <button class="fraco" onClick=${()=>setPin(pin.slice(0,-1))} aria-label="Apagar">${I('left')}</button><button onClick=${()=>tecla(0)} disabled=${busy}>0</button>
        <button class="ok" disabled=${busy||pin.length<4} onClick=${()=>entrar()} aria-label="Entrar">${busy?html`<span class="spin"></span>`:I('check')}</button></div>
    </div>`}
  </div>`;
}
function TopoEq(){
  const c=L.d.colab;
  return html`<header class="eq-topo"><${Logo} h=${34}/><div class="grow"><b>Limpeza</b><span>Colégio Nova Meta</span></div>
    ${c?html`<button class="eq-troca" onClick=${()=>{ pinSalvar(null); L.set({colab:null}); }}>${I('alunos','ic sm')} ${primeiroNome(c.nome)} · Trocar</button>`
      :html`<button class="eq-troca" onClick=${sair}>${I('sair','ic sm')} Sair</button>`}
  </header>`;
}

/* ---------- registro pelo QR ---------- */
function Registro({amb, k, voltar}){
  const [a,setA]=useState(null); const [erro,setErro]=useState('');
  const [marc,setMarc]=useState([]); const [fotos,setFotos]=useState([]); const [obs,setObs]=useState('');
  const [busy,setBusy]=useState(false); const [falhou,setFalhou]=useState(''); const [feito,setFeito]=useState(null); const [prob,setProb]=useState(false);
  const cfg=L.d.config; const fmin=+cfg.fotos_min||1, fmax=+cfg.fotos_max||3;
  useEffect(()=>{ apiL('ambiente',{id:amb,k}).then(r=>setA(r.ambiente), e=>setErro(e.message)); },[amb,k]);
  if (erro) return html`<div class="eq-in"><${Empty} t="Não deu para abrir este banheiro.">${erro}<//><button class="btn big" onClick=${voltar}>${I('home')} Voltar ao início</button></div>`;
  if (!a) return html`<div class="loading"><span class="spin"></span>Abrindo o banheiro…</div>`;
  const tog=n=>setMarc(marc.includes(n)?marc.filter(x=>x!==n):[...marc,n].sort());
  const faltaObr=a.obrigatorios.filter(n=>!marc.includes(n));
  async function enviar(){ setFalhou('');
    if (faltaObr.length){ setFalhou((faltaObr.length===1?'Falta marcar o item obrigatório: ':'Faltam itens obrigatórios: ')+faltaObr.map(procNome).join(', ')+'.'); return; }
    setBusy(true);
    try{ const r=await apiL('registrar',{ambiente_id:amb, k, procedimentos:marc, fotos, obs}); setFeito(r.execucao); }
    catch(e){ setFalhou(e.status===0?'Sem conexão. Suas marcações e fotos estão guardadas: toque em Enviar de novo.':e.message); }
    setBusy(false); }
  if (feito) return html`<div class="eq-in sucesso">
    <div class="ok-grande">${I('check')}</div>
    <h1 class="eq-t">Limpeza registrada!</h1>
    <p class="eq-sub">${a.nome} · ${fHora(feito.em)} · ${(EST[feito.status]||[feito.status])[0]}</p>
    ${!feito.cumpriu?html`<p class="banner warn" style="margin:0">${I('alerta')}<span>Faltou algum procedimento obrigatório. A supervisão vai ver.</span></p>`:null}
    <button class="btn pri big" onClick=${voltar}>${I('home')} Voltar ao início</button>
  </div>`;
  const ja=a.execucoes.filter(e=>e.validacao!=='REPROVADA');
  return html`<div class="eq-in">
    <div class="amb-topo">
      <div class="grow"><h1>${a.nome}</h1><p>${a.local||''}${a.local?' · ':''}até ${a.horario_limite}</p></div>${stPill(a.status_dia)}
    </div>
    ${ja.length?html`<p class="banner info" style="margin:0">${I('check')}<span>Já limpo hoje às ${fHora(ja[ja.length-1].em)} por ${nomeDe(ja[ja.length-1].colaborador_id||ja[ja.length-1].usuario_id)}. Se registrar de novo, conta como limpeza extra.</span></p>`:null}
    ${a.refazer&&!ja.length?html`<p class="banner bad" style="margin:0">${I('alerta')}<span>A supervisão pediu para refazer: ${a.execucoes[a.execucoes.length-1].motivo||''}</span></p>`:null}
    <div class="eq-passo"><span class="n">1</span> O que você fez?</div>
    <div class="procs">${procIds().map(n=>html`<button class=${'proc'+(marc.includes(n)?' on':'')} aria-pressed=${marc.includes(n)} onClick=${()=>tog(n)}>
      <span class="num">${marc.includes(n)?I('check'):procIds().indexOf(n)+1}</span><span class="grow">${procNome(n)}</span>${a.obrigatorios.includes(n)?html`<span class="obr">obrigatório</span>`:null}</button>`)}</div>
    <button class="btn ghost" onClick=${()=>setMarc(procIds())}>${I('checklist')} Marcar todos</button>
    <div class="eq-passo"><span class="n">2</span> Foto do banheiro limpo</div>
    <div class="lgpd">${I('camera')}<span><b>Fotografe apenas o ambiente vazio.</b> Nunca fotografe pessoas.</span></div>
    <${FotosNovas} fotos=${fotos} setFotos=${setFotos} max=${fmax} rotulo="Tirar foto"/>
    <details class="eq-obs"><summary>Quer deixar uma observação?</summary><textarea value=${obs} onInput=${e=>setObs(e.target.value)} placeholder="Ex.: faltou papel toalha no estoque"></textarea></details>
    ${falhou?html`<p class="eq-erro" role="alert">${falhou}</p>`:null}
    <div class="eq-enviar">
      ${faltaObr.length&&marc.length&&!falhou?html`<p class="small">Falta obrigatório: ${faltaObr.map(procNome).join(', ')}</p>`:null}
      <button class="btn pri big" disabled=${busy||!marc.length||fotos.length<fmin} onClick=${enviar}>${busy?html`<span class="spin"></span> Enviando…`:html`${I('check')} Enviar`}</button>
      <button class="btn ghost" onClick=${()=>setProb(true)}>${I('alerta')} Reportar problema</button>
    </div>
    ${prob?html`<${Ocorrencia} amb=${amb} fechar=${()=>setProb(false)}/>`:null}
  </div>`;
}

function Ocorrencia({amb, fechar}){
  const tipos=L.d.tipos_problema.filter(t=>t.ativo);
  const [f,setF]=useState({ambiente_id:amb||'', tipo:'', prioridade:1, descricao:''}); const [fotos,setFotos]=useState([]); const [busy,setBusy]=useState(false);
  const tp=tipos.find(t=>t.id===f.tipo);
  async function enviar(){ setBusy(true); try{ const r=await apiL('ocorrencia',{...f, foto:fotos[0]||''}); toast(r.man_tarefa_id?'Enviado. Já virou tarefa na Manutenção.':'Problema enviado para a supervisão.'); fechar(); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  return html`<${Modal} title="Reportar problema" onClose=${fechar}
    footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy||!f.ambiente_id||!f.tipo||!f.descricao.trim()} onClick=${enviar}>${busy?'Enviando…':'Enviar'}</button>`}>
    <div class="stack gap12">
      ${!amb?html`<${Fld} label="Onde"><select value=${f.ambiente_id} onChange=${e=>setF({...f,ambiente_id:e.target.value})}><option value="">Escolha o banheiro</option>${L.d.ambientes.map(a=>html`<option value=${a.id}>${a.nome}</option>`)}</select><//>`:null}
      <${Fld} label="O que aconteceu" hint=${tp&&tp.gera_tarefa_manutencao?'Vai direto para o quadro da Manutenção.':''}><div class="seg wrap">${tipos.map(t=>html`<button type="button" class=${f.tipo===t.id?'on':''} onClick=${()=>setF({...f,tipo:t.id})}>${t.nome}</button>`)}</div><//>
      <${Fld} label="Urgência"><${PrioSeg} v=${f.prioridade} set=${v=>setF({...f,prioridade:v})} lista=${L.d.prioridades}/><//>
      <${Fld} label="Conte o problema"><textarea value=${f.descricao} onInput=${e=>setF({...f,descricao:e.target.value})} placeholder="Ex.: torneira da pia pingando"></textarea><//>
      <${Fld} label="Foto (opcional)" hint="Só do problema, sem pessoas."><${FotosNovas} fotos=${fotos} setFotos=${setFotos} max=${1} rotulo="Foto"/><//>
    </div>
  <//>`;
}

/* ---------- equipe: início ---------- */
function EquipeHome({abrirProb}){
  const amb=L.d.ambientes; const atr=amb.filter(a=>a.status_dia==='ATRASADA'||a.lembrete);
  return html`<div class="eq-in">
    <h1 class="eq-t">Banheiros de hoje</h1><p class="eq-sub">${fDataLonga(L.d.hoje)}</p>
    ${atr.length?html`<p class="banner bad" style="margin:0">${I('alerta')}<span><b>${atr.map(a=>a.nome).join(', ')}</b>: ${atr.some(a=>a.status_dia==='ATRASADA')?'limpeza atrasada':'horário perto do limite'}.</span></p>`:null}
    <div class="eq-lista">${amb.map(a=>html`<div class=${'eq-amb '+a.status_dia}><div class="grow"><b>${a.nome}</b><span>${a.local||''}${a.local?' · ':''}até ${a.horario_limite}</span></div>${stPill(a.status_dia)}</div>`)}</div>
    <div class="eq-dica">${I('qr')}<span>Para registrar, abra a <b>câmera</b> do celular e aponte para o <b>QR Code</b> na porta do banheiro.</span></div>
    <button class="btn big" onClick=${abrirProb}>${I('alerta')} Reportar problema</button>
  </div>`;
}

/* ---------- supervisão ---------- */
function ExecModal({e, fechar, mudou}){
  const [mot,setMot]=useState(null); const [busy,setBusy]=useState(false);
  const amb=L.d.ambientes.concat(L.d.todos_ambientes||[]).find(a=>a.id===e.ambiente_id)||{obrigatorios:[]};
  async function validar(ok){ setBusy(true); try{ const r=await apiL('validar',{id:e.id, ok, motivo:mot||''}); toast(ok?'Validada.':'Reprovada: vira retrabalho.'); mudou&&mudou(r.execucao); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${ambNome(e.ambiente_id)+' · '+fData(e.data_ref)} wide onClose=${fechar}
    footer=${ehSup()?html`${mot===null?html`<button class="btn danger" onClick=${()=>setMot('')}>${I('x')} Reprovar</button>`:null}<span class="grow"></span>${e.validacao!=='VALIDADA'?html`<button class="btn pri" disabled=${busy} onClick=${()=>validar(true)}>${I('check')} Validar</button>`:html`<button class="btn" onClick=${fechar}>Fechar</button>`}`:html`<button class="btn pri" onClick=${fechar}>Fechar</button>`}>
    <div class="stack gap16">
      ${mot!==null?html`<div class="confirm"><span class="grow">Por que reprovar? A equipe vai ver.</span><input class="sm" style="max-width:280px" value=${mot} onInput=${ev=>setMot(ev.target.value)} placeholder="Ex.: pia suja na foto" autofocus/><button class="btn sm dangerfill" disabled=${busy||!mot.trim()} onClick=${()=>validar(false)}>Reprovar</button><button class="btn sm" onClick=${()=>setMot(null)}>Cancelar</button></div>`:null}
      <div class="row gap8 wrap">${Pill(...(EST[e.status]||[e.status]))}${Pill(...(VAL[e.validacao]||[e.validacao]))}${!e.cumpriu?Pill('Faltou obrigatório','bad'):null}
        <span class="small muted">${nomeDe(e.colaborador_id||e.usuario_id)} · ${fHora(e.em)}${e.origem==='MANUAL'?' (lançado por '+nomeDe(e.usuario_id)+')':''}</span></div>
      ${e.fotos.length?html`<${Galeria} fotos=${e.fotos.map(id=>({id}))}/>`:html`<p class="small muted">Sem foto.</p>`}
      <div class="procs-ver">${procIds().map(n=>{ const f=e.procedimentos.includes(n); const o=amb.obrigatorios.includes(n);
        return html`<div class=${f?'on':o?'falta':''}>${I(f?'check':o?'alerta':'minus','ic sm')} ${procNome(n)}${o&&!f?' (obrigatório)':''}</div>`; })}</div>
      ${e.obs?html`<div><div class="lbl">Observação</div><p style="white-space:pre-wrap;margin-top:4px">${e.obs}</p></div>`:null}
      ${e.motivo?html`<p class="banner bad" style="margin:0">${I('alerta')}<span><b>Reprovada:</b> ${e.motivo} · ${nomeDe(e.validado_por)}</span></p>`:null}
    </div>
  <//>`;
}

function Dispensar({alvo, data, fechar, pronto}){
  const [m,setM]=useState(''); const [busy,setBusy]=useState(false);
  async function ok(){ setBusy(true); try{ pronto(await apiL('dispensar',{data, ambiente_id:alvo.id, motivo:m})); toast('Dispensado.'); fechar(); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${'Dispensar '+(alvo.id==='TODOS'?'todos os banheiros':alvo.nome)} onClose=${fechar}
    footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy||!m.trim()} onClick=${ok}>Dispensar</button>`}>
    <p class="small ink2" style="margin-bottom:10px">${fDataLonga(data)}: não conta como atraso nem como não feito.</p>
    <${Fld} label="Motivo"><input autofocus value=${m} onInput=${e=>setM(e.target.value)} placeholder=${alvo.id==='TODOS'?'Ex.: feriado, recesso':'Ex.: banheiro interditado para obra'}/><//>
  <//>`;
}

function Retroativo({amb, data, fechar, pronto}){
  const [f,setF]=useState({ambiente_id:amb||'', data, colaborador_id:'', motivo:''}); const [marc,setMarc]=useState([]); const [fotos,setFotos]=useState([]); const [busy,setBusy]=useState(false);
  async function ok(){ setBusy(true); try{ pronto(await apiL('retroativo',{...f, procedimentos:marc, fotos})); toast('Lançado.'); fechar(); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  return html`<${Modal} title="Lançar limpeza sem QR" onClose=${fechar}
    footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy||!f.ambiente_id||!marc.length||!f.motivo.trim()} onClick=${ok}>Lançar</button>`}>
    <div class="stack gap12">
      <p class="small ink2">Para a folha de papel (sem internet) ou esquecimento. Fica marcado como "Sem QR" e auditado.</p>
      <div class="frow">
        <${Fld} label="Banheiro"><select value=${f.ambiente_id} onChange=${e=>setF({...f,ambiente_id:e.target.value})}><option value="">Escolha</option>${L.d.ambientes.map(a=>html`<option value=${a.id}>${a.nome}</option>`)}</select><//>
        <${Fld} label="Dia"><input type="date" max=${L.d.hoje} value=${f.data} onInput=${e=>setF({...f,data:e.target.value})}/><//>
      </div>
      <${Fld} label="Quem fez"><select value=${f.colaborador_id} onChange=${e=>setF({...f,colaborador_id:e.target.value})}><option value="">Não sei / outra pessoa</option>${L.d.colaboradores.map(c=>html`<option value=${c.id}>${c.nome}</option>`)}</select><//>
      <${Fld} label="Procedimentos feitos"><div class="chks">${procIds().map(n=>html`<label class="chk"><input type="checkbox" checked=${marc.includes(n)} onChange=${()=>setMarc(marc.includes(n)?marc.filter(x=>x!==n):[...marc,n])}/> ${procNome(n)}</label>`)}</div><//>
      <${Fld} label="Motivo"><input value=${f.motivo} onInput=${e=>setF({...f,motivo:e.target.value})} placeholder="Ex.: sem internet, veio da folha de papel"/><//>
      <${Fld} label="Foto (opcional)"><${FotosNovas} fotos=${fotos} setFotos=${setFotos} max=${3} rotulo="Foto"/><//>
    </div>
  <//>`;
}

function Quadro(){
  const [data,setData]=useState(L.d.hoje); const [q,setQ]=useState(null); const [ver,setVer]=useState(null);
  const [disp,setDisp]=useState(null); const [retro,setRetro]=useState(null);
  const carregar=()=>apiL('dia',{data}).then(r=>setQ(r.ambientes), e=>toast(e.message,'erro'));
  useEffect(()=>{ setQ(null); carregar();
    apiL('carregar').then(x=>L.set({para_validar:x.para_validar, ocorrencias_abertas:x.ocorrencias_abertas})).catch(()=>{});
    if (data!==L.d.hoje) return; const t=setInterval(carregar, 60000); return ()=>clearInterval(t); },[data]);
  const pronto=r=>{ if (r.data===data) setQ(r.ambientes); };
  const n=s=>(q||[]).filter(a=>a.status_dia===s).length;
  const rot=(q||[]).filter(a=>!['DISPENSADA','SEM_ROTINA'].includes(a.status_dia)).length;
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('limpeza')}</span><div><h1>Banheiros ${data===L.d.hoje?'hoje':'em '+fData(data)}</h1><p class="sub">${fDataLonga(data)}</p></div>
      <div class="acts"><button class="btn" aria-label="Dia anterior" onClick=${()=>setData(addDias(data,-1))}>${I('left')}</button>
        <input type="date" class="inline-input" value=${data} onInput=${e=>e.target.value&&setData(e.target.value)}/>
        <button class="btn" aria-label="Próximo dia" onClick=${()=>setData(addDias(data,1))}>${I('right')}</button></div></div>
    ${!q?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:html`
    <div class="kpis" style="margin-bottom:18px"><${Kpi} hero l="Feitos" v=${n('REALIZADA')+' de '+rot}/><${Kpi} l="Pendentes" v=${n('PENDENTE')}/><${Kpi} l="Atrasados / não feitos" v=${n('ATRASADA')+n('NAO_REALIZADA')} cls=${n('ATRASADA')+n('NAO_REALIZADA')?'bad':''}/><${Kpi} l="Para validar" v=${L.d.para_validar||0}/></div>
    <div class="row gap8 wrap" style="margin-bottom:12px"><button class="btn sm" onClick=${()=>setRetro({amb:''})}>${I('plus','ic sm')} Lançar sem QR</button><button class="btn sm" onClick=${()=>setDisp({id:'TODOS'})}>${I('minus','ic sm')} Dispensar o dia todo</button></div>
    <div class="amb-grid">${q.map(a=>{ const ult=a.execucoes[a.execucoes.length-1]; return html`<div class=${'amb-card '+a.status_dia}>
      <div class="row gap8"><div class="grow"><b>${a.nome}</b><span class="sub">${a.local||'—'} · até ${a.horario_limite}</span></div>${stPill(a.status_dia)}</div>
      ${ult&&ult.fotos[0]?html`<button class="amb-foto" onClick=${()=>setVer(ult)}><img loading="lazy" src=${fotoUrl(ult.fotos[0])} alt=${'Foto de '+a.nome}/></button>`:null}
      ${a.execucoes.map(e=>html`<button class="amb-exec" onClick=${()=>setVer(e)}><span>${fHora(e.em)} · ${primeiroNome(nomeDe(e.colaborador_id||e.usuario_id))}</span><span class="procs-n">${e.procedimentos.join(' ')}</span>${Pill(...(VAL[e.validacao]))}</button>`)}
      ${a.dispensa?html`<p class="small muted">Motivo: ${a.dispensa}</p>`:null}
      <div class="row gap8 wrap" style="margin-top:auto">
        ${a.status_dia==='DISPENSADA'?html`<button class="btn sm" onClick=${async()=>{ try{ pronto(await apiL('desfazer_dispensa',{data, ambiente_id:a.id})); }catch(e){ toast(e.message,'erro'); } }}>Desfazer dispensa</button>`
          :a.status_dia!=='REALIZADA'?html`<button class="btn sm" onClick=${()=>setRetro({amb:a.id})}>Lançar sem QR</button><button class="btn sm ghost" onClick=${()=>setDisp(a)}>Dispensar</button>`:null}
      </div>
    </div>`; })}</div>`}
    ${ver?html`<${ExecModal} e=${ver} fechar=${()=>setVer(null)} mudou=${()=>{ carregar(); }}/>`:null}
    ${disp?html`<${Dispensar} alvo=${disp} data=${data} fechar=${()=>setDisp(null)} pronto=${pronto}/>`:null}
    ${retro?html`<${Retroativo} amb=${retro.amb} data=${data} fechar=${()=>setRetro(null)} pronto=${pronto}/>`:null}
  </div>`;
}

function Validar(){
  const [l,setL]=useState(null); const [ver,setVer]=useState(null);
  const carregar=()=>apiL('execucoes',{validacao:'PENDENTE'}).then(r=>{ setL(r.execucoes); L.set({para_validar:r.execucoes.length}); }, e=>toast(e.message,'erro'));
  useEffect(()=>{ carregar(); },[]);
  async function rapido(e){ try{ await apiL('validar',{id:e.id, ok:true}); toast('Validada.'); carregar(); }catch(er){ toast(er.message,'erro'); } }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('checklist')}</span><div><h1>Validar limpezas</h1><p class="sub">Confira as fotos. Reprovar pede o motivo e vira retrabalho.</p></div></div>
    ${!l?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:!l.length?html`<${Empty} t="Nada para validar.">Tudo conferido.<//>`:html`
    <div class="val-grid">${l.map(e=>html`<div class="card val">
      ${e.fotos[0]?html`<button class="amb-foto" onClick=${()=>setVer(e)}><img loading="lazy" src=${fotoUrl(e.fotos[0])} alt="Foto"/></button>`:null}
      <div class="pad stack gap8"><div class="row gap8"><b class="grow">${ambNome(e.ambiente_id)}</b>${Pill(...(EST[e.status]||[e.status]))}</div>
        <span class="small muted">${fData(e.data_ref)} ${fHora(e.em)} · ${nomeDe(e.colaborador_id||e.usuario_id)}</span>
        <span class="small">Feito: ${e.procedimentos.map(procNome).join(', ')}${!e.cumpriu?html` · <b style="color:var(--bad)">faltou obrigatório</b>`:''}</span>
        <div class="row gap8"><button class="btn sm" onClick=${()=>setVer(e)}>${I('eye','ic sm')} Ver</button><button class="btn sm pri right" onClick=${()=>rapido(e)}>${I('check','ic sm')} Validar</button></div></div>
    </div>`)}</div>`}
    ${ver?html`<${ExecModal} e=${ver} fechar=${()=>setVer(null)} mudou=${carregar}/>`:null}
  </div>`;
}

function Historico(){
  const [de,setDe]=useState(addDias(L.d.hoje,-6)); const [ate,setAte]=useState(L.d.hoje); const [amb,setAmb]=useState('');
  const [l,setL]=useState(null); const [ver,setVer]=useState(null);
  const carregar=()=>apiL('execucoes',{de, ate, ambiente_id:amb}).then(r=>setL(r.execucoes), e=>toast(e.message,'erro'));
  useEffect(()=>{ setL(null); carregar(); },[de,ate,amb]);
  const noPrazo=(l||[]).filter(e=>e.status==='NO_PRAZO').length;
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('historico')}</span><div><h1>Histórico</h1><p class="sub">Registros por período e banheiro.</p></div></div>
    <div class="bar-filtros"><input type="date" class="inline-input" value=${de} onInput=${e=>e.target.value&&setDe(e.target.value)} aria-label="De"/><span class="small muted">até</span><input type="date" class="inline-input" value=${ate} onInput=${e=>e.target.value&&setAte(e.target.value)} aria-label="Até"/>
      <select class="inline-input" value=${amb} onChange=${e=>setAmb(e.target.value)} aria-label="Banheiro"><option value="">Todos os banheiros</option>${(L.d.todos_ambientes||L.d.ambientes).map(a=>html`<option value=${a.id}>${a.nome}</option>`)}</select></div>
    ${!l?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:!l.length?html`<${Empty} t="Nenhum registro no período."/>`:html`
    <div class="kpis" style="margin-bottom:14px"><${Kpi} l="Registros" v=${l.length}/><${Kpi} l="No prazo" v=${Math.round(100*noPrazo/l.length)+'%'}/><${Kpi} l="Reprovadas" v=${l.filter(e=>e.validacao==='REPROVADA').length}/></div>
    <div class="tblwrap"><table class="tbl cards"><thead><tr><th>Quando</th><th>Banheiro</th><th>Quem</th><th>Procedimentos</th><th>Situação</th><th>Validação</th><th></th></tr></thead><tbody>
      ${l.map(e=>html`<tr><td class="c-tit"><b>${fData(e.data_ref)}</b> ${fHora(e.em)}</td><td data-l="Banheiro">${ambNome(e.ambiente_id)}</td><td data-l="Quem">${nomeDe(e.colaborador_id||e.usuario_id)}</td>
        <td data-l="Procedimentos">${e.procedimentos.join(' ')}${!e.cumpriu?' ⚠':''}</td><td data-l="Situação">${Pill(...(EST[e.status]||[e.status]))}</td><td data-l="Validação">${Pill(...(VAL[e.validacao]||[e.validacao]))}</td>
        <td class="acts"><button class="btn sm" onClick=${()=>setVer(e)}>${I('eye','ic sm')} Ver</button></td></tr>`)}
    </tbody></table></div>`}
    ${ver?html`<${ExecModal} e=${ver} fechar=${()=>setVer(null)} mudou=${carregar}/>`:null}
  </div>`;
}

function Problemas(){
  const [l,setL]=useState(null); const [nova,setNova]=useState(false);
  const carregar=()=>apiL('ocorrencias').then(r=>{ setL(r.ocorrencias); L.set({ocorrencias_abertas:r.ocorrencias.filter(o=>o.status==='ABERTA').length}); }, e=>toast(e.message,'erro'));
  useEffect(()=>{ carregar(); },[]);
  async function resolver(o){ try{ const r=await apiL('ocorrencia_resolver',{id:o.id}); setL(r.ocorrencias); L.set({ocorrencias_abertas:r.ocorrencias.filter(x=>x.status==='ABERTA').length}); toast('Marcado como resolvido.'); }catch(e){ toast(e.message,'erro'); } }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('alerta')}</span><div><h1>Problemas nos banheiros</h1><p class="sub">O que a equipe reportou. Os tipos do grupo Manutenção viram tarefa no quadro e fecham quando ela for concluída.</p></div>
      <div class="acts"><button class="btn pri" onClick=${()=>setNova(true)}>${I('plus')} Reportar</button></div></div>
    ${!l?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:!l.length?html`<${Empty} t="Nenhum problema reportado."/>`:html`
    <div class="lst">${l.map(o=>html`<div class=${'lin oco '+(o.status==='ABERTA'?'aberta':'')}>
      ${o.fotos[0]?html`<${Galeria} fotos=${[{id:o.fotos[0]}]}/>`:null}
      <div class="grow"><b>${o.tipo_nome} · ${ambNome(o.ambiente_id)}</b><div class="sub">${o.descricao}</div><div class="sub">${nomeDe(o.colaborador_id||o.usuario_id)} · ${fData(o.em)} ${fHora(o.em)}${o.status==='RESOLVIDA'?' · resolvido'+(o.resolvido_por?' por '+nomeDe(o.resolvido_por):''):''}</div>
        ${o.man_tarefa_id?html`<div class="row gap8 wrap" style="margin-top:6px">${Pill(...(TAREFA_ST[o.tarefa_status]||['Tarefa removida da Manutenção','']))}<a class="link small" href=${'/manutencao/?tarefa='+o.man_tarefa_id}>${I('externo','ic sm')} Ver tarefa</a></div>`:null}</div>
      ${PrioPill(o.prioridade, L.d.prioridades)}${o.status!=='ABERTA'?Pill('Resolvido','ok'):o.man_tarefa_id&&!['feito','aprovado'].includes(o.tarefa_status)&&o.tarefa_status?null:html`<button class="btn sm" onClick=${()=>resolver(o)}>${I('check','ic sm')} Resolvido</button>`}
    </div>`)}</div>`}
    ${nova?html`<${Ocorrencia} fechar=${()=>{ setNova(false); carregar(); }}/>`:null}
  </div>`;
}

/* ---------- gestão ---------- */
function Equipe(){
  const [ed,setEd]=useState(null);
  const l=L.d.colaboradores;
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('chave')}</span><div><h1>Equipe e PINs</h1><p class="sub">Quem usa o celular da limpeza. Cada pessoa entra com o próprio PIN (4 a 6 números).</p></div>
      <div class="acts"><button class="btn pri" onClick=${()=>setEd({})}>${I('plus')} Nova pessoa</button></div></div>
    <p class="banner info" style="margin:0 0 14px">${I('alerta')}<span>O celular da limpeza entra no Portal com uma conta própria (papel <b>Equipe</b> na Limpeza, criada em Usuários do Portal). As pessoas abaixo não precisam de e-mail.</span></p>
    ${l.length?html`<div class="lst">${l.map(c=>html`<div class="lin" style=${c.ativo?'':'opacity:.55'}><span class="bola-p">${primeiroNome(c.nome).charAt(0)}</span><div class="grow"><b>${c.nome}</b><div class="sub">${c.tem_pin?'PIN definido':'Sem PIN'}${c.bloqueado?' · bloqueado por tentativas':''}${c.ativo?'':' · fora da equipe'}</div></div>
      <button class="btn sm" onClick=${()=>setEd(c)}>${I('edit','ic sm')} Editar</button></div>`)}</div>`:html`<${Empty} t="Ninguém cadastrado.">Cadastre a equipe da limpeza e defina um PIN para cada pessoa.<//>`}
    ${ed?html`<${FormColab} c=${ed.id?ed:null} fechar=${()=>setEd(null)}/>`:null}
  </div>`;
}
function FormColab({c, fechar}){
  const [f,setF]=useState({id:c?.id||'', nome:c?.nome||'', pin:'', ativo:c?c.ativo:true}); const [busy,setBusy]=useState(false);
  async function ok(e){ e.preventDefault(); setBusy(true); try{ const r=await apiL('colab_salvar',{colab:f}); L.set(r); toast('Salvo.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${c?'Editar pessoa':'Nova pessoa da equipe'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-col" disabled=${busy}>Salvar</button>`}>
    <form id="f-col" class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Nome"><input required value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})}/><//>
      <${Fld} label=${c?'Novo PIN (deixe em branco para manter)':'PIN'} hint="4 a 6 números. Combine com a pessoa e não anote no celular."><input inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" required=${!c} value=${f.pin} onInput=${e=>setF({...f,pin:e.target.value.replace(/\D/g,'')})} autocomplete="off"/><//>
      ${c?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Faz parte da equipe</label>`:null}
    </form>
  <//>`;
}

function Ambientes(){
  const [ed,setEd]=useState(null); const [qr,setQr]=useState(null);
  async function abrirQr(){ try{ await carregarQrLib(); setQr((await apiL('qr')).qrs); }catch(e){ toast(e.message,'erro'); } }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('qr')}</span><div><h1>Banheiros e QR Codes</h1><p class="sub">Nome, local, horário limite e procedimentos obrigatórios de cada banheiro.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>setEd({})}>${I('plus')} Novo</button><button class="btn pri" onClick=${abrirQr}>${I('impressora')} Imprimir QR Codes</button></div></div>
    <div class="lst">${(L.d.todos_ambientes||[]).map(a=>html`<div class="lin" style=${a.ativo?'':'opacity:.55'}><span class="bola-p">${I('banheiro','ic sm')}</span>
      <div class="grow"><b>${a.nome}</b><div class="sub">${a.id} · ${a.local||'—'} · até ${a.horario_limite}${a.limite_proprio?'':' (padrão)'} · obrigatórios: ${a.obrig_proprio?a.obrigatorios.map(procNome).join(', '):'os do checklist'}${a.ativo?'':' · desativado'}</div></div>
      <button class="btn sm" onClick=${()=>setEd(a)}>${I('edit','ic sm')} Editar</button></div>`)}</div>
    ${ed?html`<${FormAmb} a=${ed.id?ed:null} fechar=${()=>setEd(null)}/>`:null}
    ${qr?html`<${QrImprimir} qrs=${qr} setQrs=${setQr} fechar=${()=>setQr(null)}/>`:null}
  </div>`;
}
function FormAmb({a, fechar}){
  const [f,setF]=useState({id:a?.id||'', nome:a?.nome||'', local:a?.local||'', horario_limite:a?.limite_proprio?a.horario_limite:'', obrigatorios:a?.obrig_proprio?a.obrigatorios:null, ativo:a?a.ativo:true}); const [busy,setBusy]=useState(false);
  const padrao=obrigPadrao();
  const obr=f.obrigatorios||padrao;
  async function ok(e){ e.preventDefault(); setBusy(true); try{ const r=await apiL('ambiente_salvar',{ambiente:{...f, obrigatorios:f.obrigatorios?f.obrigatorios:''}}); L.set(r); toast('Salvo.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${a?'Editar '+a.nome:'Novo ambiente'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-amb" disabled=${busy}>Salvar</button>`}>
    <form id="f-amb" class="stack gap12" onSubmit=${ok}>
      <div class="frow"><${Fld} label="Nome"><input required value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})} placeholder="Ex.: Banheiro Feminino Térreo"/><//>
        ${!a?html`<${Fld} label="Código" hint="Opcional. Ex.: BAN07"><input value=${f.id} onInput=${e=>setF({...f,id:e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')})}/><//>`:null}</div>
      <div class="frow"><${Fld} label="Onde fica"><input value=${f.local} onInput=${e=>setF({...f,local:e.target.value})} placeholder="Ex.: térreo, perto da cantina"/><//>
        <${Fld} label="Horário limite" hint=${'Em branco: padrão '+L.d.config.horario_limite}><input type="time" value=${f.horario_limite} onInput=${e=>setF({...f,horario_limite:e.target.value})}/><//></div>
      <${Fld} label="Procedimentos obrigatórios" hint=${f.obrigatorios?html`Regra própria deste banheiro. <button type="button" class="link" onClick=${()=>setF({...f,obrigatorios:null})}>Voltar ao padrão do checklist</button>`:'Usando os obrigatórios do checklist.'}><div class="chks">${procIds().map(n=>html`<label class="chk"><input type="checkbox" checked=${obr.includes(n)} onChange=${()=>setF({...f, obrigatorios: obr.includes(n)?obr.filter(x=>x!==n):[...obr,n].sort((a,b)=>a-b)})}/> ${procNome(n)}</label>`)}</div><//>
      ${a?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Em uso (aparece no quadro do dia)</label>`:null}
    </form>
  <//>`;
}

/* QR: biblioteca qrcode-generator só nesta tela (desenho do QR é feito no navegador). */
function carregarQrLib(){
  if (window.qrcode) return Promise.resolve();
  return new Promise((ok,falha)=>{ const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    s.onload=()=>window.qrcode?ok():falha(new Error('Não deu para carregar o gerador de QR.')); s.onerror=()=>falha(new Error('Sem conexão para gerar o QR.')); document.head.appendChild(s); });
}
function svgQr(url){ const q=window.qrcode(0,'M'); q.addData(url); q.make(); return q.createSvgTag({cellSize:8, margin:2, scalable:true}); }
function QrImprimir({qrs, setQrs, fechar}){
  const [so,setSo]=useState(''); const [conf,setConf]=useState(false);
  const lista=qrs.filter(q=>q.ativo && (!so || q.id===so));
  async function novo(q){ setConf(false); try{ setQrs((await apiL('qr_regenerar',{id:q.id})).qrs); toast('QR novo gerado. Imprima e troque na porta.'); }catch(e){ toast(e.message,'erro'); } }
  return html`<div class="qr-tela">
    <div class="qr-barra"><b class="grow">QR Codes (A5, um por página)</b>
      <select class="inline-input" value=${so} onChange=${e=>setSo(e.target.value)}><option value="">Todos</option>${qrs.filter(q=>q.ativo).map(q=>html`<option value=${q.id}>${q.nome}</option>`)}</select>
      ${so&&!conf?html`<button class="btn" onClick=${()=>setConf(true)}>Gerar QR novo</button>`:null}
      ${so&&conf?html`<span class="confirm"><span>O QR impresso hoje deixa de funcionar.</span><button class="btn sm dangerfill" onClick=${()=>novo(qrs.find(q=>q.id===so))}>Gerar</button><button class="btn sm" onClick=${()=>setConf(false)}>Cancelar</button></span>`:null}
      <button class="btn pri" onClick=${()=>window.print()}>${I('impressora')} Imprimir</button><button class="btn" onClick=${fechar}>${I('x')} Fechar</button></div>
    <div class="qr-folhas">${lista.map(q=>html`<section class="qr-folha">
      <div class="qr-cab"><${Logo} h=${56}/><div><b>Colégio Nova Meta</b><span>Rotina de higienização</span></div></div>
      <h2>${q.nome}</h2><p class="qr-local">${q.local||''}</p>
      <div class="qr-img" dangerouslySetInnerHTML=${{__html:svgQr(q.url)}}></div>
      <ol class="qr-passos"><li>Aponte a <b>câmera do celular da escola</b> para o código.</li><li>Marque o que fez.</li><li>Tire a foto do banheiro <b>vazio</b> e envie.</li></ol>
      <p class="qr-cod">${q.id}</p>
    </section>`)}</div>
  </div>`;
}

function Config(){
  const c=L.d.config;
  const [f,setF]=useState({horario_limite:c.horario_limite, fechamento:c.fechamento, tolerancia_min:c.tolerancia_min, dias_operacao:(c.dias_operacao||'').split(',').map(Number), fotos_min:c.fotos_min, fotos_max:c.fotos_max});
  const [busy,setBusy]=useState(false);
  const tg=(k,n)=>setF({...f,[k]: f[k].includes(n)?f[k].filter(x=>x!==n):[...f[k],n].sort()});
  async function ok(e){ e.preventDefault(); setBusy(true); try{ await apiL('config_salvar',{config:f}); const d=await apiL('carregar'); L.set(d); toast('Configurações salvas.'); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('config')}</span><div><h1>Configurações</h1><p class="sub">Valem para todos os banheiros (cada um pode ter horário próprio).</p></div></div>
    <form class="card pad stack gap16" style="max-width:720px" onSubmit=${ok}>
      <div class="frow"><${Fld} label="Horário limite" hint="Até quando a limpeza do dia deve estar feita."><input type="time" required value=${f.horario_limite} onInput=${e=>setF({...f,horario_limite:e.target.value})}/><//>
        <${Fld} label="Tolerância (min)"><input type="number" min="0" max="240" value=${f.tolerancia_min} onInput=${e=>setF({...f,tolerancia_min:e.target.value})}/><//>
        <${Fld} label="Fim do dia" hint="Depois disso, pendente vira não feito."><input type="time" required value=${f.fechamento} onInput=${e=>setF({...f,fechamento:e.target.value})}/><//></div>
      <${Fld} label="Dias com rotina"><div class="seg wrap">${[1,2,3,4,5,6,7].map(n=>html`<button type="button" class=${f.dias_operacao.includes(n)?'on':''} onClick=${()=>tg('dias_operacao',n)}>${DIAS_S[n]}</button>`)}</div><//>
      <p class="small ink2">Os itens do checklist e quais são obrigatórios ficam em <b>Checklist e problemas</b>.</p>
      <div class="frow"><${Fld} label="Fotos: mínimo"><input type="number" min="1" max="3" value=${f.fotos_min} onInput=${e=>setF({...f,fotos_min:e.target.value})}/><//><${Fld} label="Fotos: máximo"><input type="number" min="1" max="6" value=${f.fotos_max} onInput=${e=>setF({...f,fotos_max:e.target.value})}/><//></div>
      <div class="row"><button class="btn pri right" disabled=${busy}>${busy?'Salvando…':'Salvar'}</button></div>
    </form>
  </div>`;
}

/* ---------- app ---------- */
function App(){
  const [st,setSt]=useState({ok:false, d:null, erro:null});
  const [view,setView]=useState(lsGet('nm-lim-view')||'quadro');
  const [alvo,setAlvo]=useState(qs()); const [prob,setProb]=useState(false);
  L.d=st.d; L.set=x=>setSt(s=>({...s, d:{...s.d, ...x}}));
  useEffect(()=>{ apiL('carregar').then(d=>setSt({ok:true, d, erro:null}), e=>{ if(e.status!==401) setSt({ok:true, d:null, erro:e}); }); },[]);
  if (!st.ok) return html`<${Carregando} t="Carregando a limpeza…"/>`;
  if (st.erro) return html`<${SemAcesso} sistema="Limpeza" msg=${st.erro.message}/>`;
  const d=st.d;
  const voltar=()=>{ limparQs(); setAlvo({amb:'',k:''}); apiL('carregar').then(x=>L.set(x)).catch(()=>{}); };
  if (d.eu.papel==='equipe'){
    if (!d.colab) return html`<${PinGate}/>`;
    return html`<div class="eq"><${TopoEq}/>
      ${alvo.amb?html`<${Registro} amb=${alvo.amb} k=${alvo.k} voltar=${voltar}/>`:html`<${EquipeHome} abrirProb=${()=>setProb(true)}/>`}
      ${prob?html`<${Ocorrencia} fechar=${()=>setProb(false)}/>`:null}<${Toasts}/></div>`;
  }
  const nav=[{items:[
    {id:'quadro', label:'Hoje', icon:'limpeza'},
    {id:'validar', label:'Validar', icon:'checklist', bdg:d.para_validar||null, bk:'warn'},
    {id:'historico', label:'Histórico', icon:'historico'},
    {id:'problemas', label:'Problemas', icon:'alerta', bdg:d.ocorrencias_abertas||null, bk:'warn'},
  ]}, {t:'Estoque', items:[
    {id:'estoque', label:'Produtos', icon:'estoque'},
    {id:'comprar', label:'Precisa comprar', icon:'compras', bdg:d.comprar||null, bk:'bad'},
    {id:'consumo', label:'Consumo', icon:'painel'},
  ]}, ...(ehGer()?[{t:'Gestão', items:[
    {id:'equipe', label:'Equipe e PINs', icon:'chave'},
    {id:'ambientes', label:'Banheiros e QR', icon:'qr'},
    {id:'checklist', label:'Checklist e problemas', icon:'checklist'},
    {id:'config', label:'Configurações', icon:'config'},
  ]}]:[])];
  const ir=v=>{ if (alvo.amb) voltar(); setView(v); lsSet('nm-lim-view',v); };
  const V={quadro:Quadro, validar:Validar, historico:Historico, problemas:Problemas, estoque:Estoque, comprar:Comprar, consumo:Consumo,
    ...(ehGer()?{equipe:Equipe, ambientes:Ambientes, checklist:Checklist, config:Config}:{})}[view]||Quadro;
  return html`<${Shell} sistema="Limpeza" nav=${nav} atual=${alvo.amb?'':view} ir=${ir} quem=${d.eu.nome} papel=${PAPEL[d.eu.papel]}>
    ${alvo.amb?html`<${Registro} amb=${alvo.amb} k=${alvo.k} voltar=${voltar}/>`:html`<${V} key=${view}/>`}
  <//>`;
}
render(html`<${App}/>`, document.getElementById('app'));
