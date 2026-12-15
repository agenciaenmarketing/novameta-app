/* ================= Nova Meta Manutenção: quadro da zeladoria ================= */
const ETAPAS = [
  {id:'a_fazer', t:'A fazer', cor:'var(--ink-3)'},
  {id:'em_andamento', t:'Em andamento', cor:'var(--info)'},
  {id:'falta_material', t:'Falta material', cor:'var(--warn)'},
  {id:'stand_by', t:'Em espera', cor:'var(--ink-2)'},
  {id:'feito', t:'Feito · aprovar', cor:'var(--ok)'},
  {id:'aprovado', t:'Aprovado', cor:'var(--ok)'},
];
const ETAPA = Object.fromEntries(ETAPAS.map(e=>[e.id,e]));
// Prioridades: nome, cor e prazo vêm das Configurações da Direção (Portal).
const prioPill = t => aberta(t) ? PrioPill(t.prioridade, M.d.prioridades) : null;
/** Ordem padrão das colunas: prioridade, depois prazo (sem prazo por último). */
const ordemPadrao = (a,b) => (b.prioridade-a.prioridade) || ((a.prazo||'9999').localeCompare(b.prazo||'9999')) || (a.criado_em||'').localeCompare(b.criado_em||'');
const origemPill = t => t.origem==='limpeza' ? html`<a class="pill info origem" href="/limpeza/" onClick=${e=>{ e.stopPropagation(); lsSet('nm-lim-view','problemas'); }}>${I('limpeza','ic sm')} Origem: Limpeza</a>` : null;
const PAPEL = {direcao:'Gestão', zelador:'Zeladoria', consulta:'Consulta'};
const M = {d:null, set:null}; // estado da carga, visível para as telas

const nomeDe = id => id ? (M.d.nomes[id] || '—') : 'Sem responsável';
const ehGestao = () => M.d.eu.papel==='direcao';
const podeMexer = t => ehGestao() || (M.d.eu.papel==='zelador' && (!t.responsavel_id || t.responsavel_id===M.d.eu.id));
const aberta = t => !['feito','aprovado'].includes(t.status);

function prazoPill(t){
  if (!t.prazo || !aberta(t)) return null;
  const d = diffDias(M.d.hoje, t.prazo);
  if (d<0) return html`<span class="pill bad atrasado">Atrasado · ${-d} dia${d===-1?'':'s'}</span>`;
  if (d===0) return Pill('Para hoje','warn');
  if (d<=2) return Pill('Até '+fDataC(t.prazo),'warn');
  return Pill('Até '+fDataC(t.prazo));
}

/** Troca de etapa; algumas pedem um texto (material que falta, motivo para devolver). */
async function mover(t, status, abrirTexto){
  if (status===t.status) return;
  const precisa = status==='feito' || (status==='falta_material' && !(t.material||'').trim()) || (t.status==='feito' && ehGestao() && status!=='aprovado');
  if (precisa && abrirTexto) return abrirTexto(t, status);
  try{ const r=await api('manutencao/mover',{id:t.id, status}); trocarTarefa(r.tarefa); toast(status==='aprovado'?'Serviço aprovado.':'Movida para '+ETAPA[status].t.split(' ·')[0]+'.'); return r; }
  catch(e){ toast(e.message,'erro'); }
}
function trocarTarefa(nova){ const ts=M.d.tarefas.some(x=>x.id===nova.id) ? M.d.tarefas.map(x=>x.id===nova.id?nova:x) : [nova,...M.d.tarefas]; M.set({tarefas:ts}); }

function TextoEtapa({alvo, fechar}){
  const {t, status}=alvo; const [txt,setTxt]=useState(''); const [busy,setBusy]=useState(false); const [fotos,setFotos]=useState([]);
  const falta = status==='falta_material';
  async function ok(){ setBusy(true); try{ const r=await api('manutencao/mover',{id:t.id, status, texto:txt.trim(), fotos}); trocarTarefa(r.tarefa); toast(status==='feito'?'Serviço marcado como feito.':'Tarefa atualizada.'); fechar(); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  if (status==='feito') return html`<${Modal} title="Serviço pronto" onClose=${fechar}
    footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy||!fotos.length} onClick=${ok}>${busy?'Enviando…':'Marcar como feito'}</button>`}>
    <div class="stack gap12">
      <p class="small ink2"><b>${t.titulo}</b></p>
      <${Fld} label="Foto de como ficou" hint="Obrigatória: é o controle de qualidade do serviço."><${FotosNovas} fotos=${fotos} setFotos=${setFotos} max=${3} rotulo="Tirar foto"/><//>
      <${Fld} label="Comentário (opcional)"><textarea value=${txt} onInput=${e=>setTxt(e.target.value)} placeholder="Ex.: troquei o reparo e testei a descarga"></textarea><//>
    </div>
  <//>`;
  return html`<${Modal} title=${falta?'Qual material está faltando?':'Devolver para '+ETAPA[status].t} onClose=${fechar}
    footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy||!txt.trim()} onClick=${ok}>${falta?'Salvar':'Devolver'}</button>`}>
    <p class="small ink2" style="margin-bottom:10px"><b>${t.titulo}</b></p>
    <${Fld} label=${falta?'Material':'O que falta fazer'} hint=${falta?'Aparece para a gestão comprar.':'Fica na linha do tempo da tarefa.'}>
      <textarea autofocus value=${txt} onInput=${e=>setTxt(e.target.value)} placeholder=${falta?'Ex.: 2 lâmpadas LED 9 W, 1 rolo de veda-rosca':'Ex.: faltou trocar o reparo da descarga'}></textarea>
    <//>
  <//>`;
}

function FormTarefa({t, fechar, onSalvo}){
  const g=ehGestao();
  const [f,setF]=useState(t? {...t} : {titulo:'', local:'', orientacoes:'', material:'', prazo:'', prioridade:1, responsavel_id: g? '' : M.d.eu.id});
  const [fotos,setFotos]=useState([]);
  const [busy,setBusy]=useState(false);
  const up=k=>e=>setF({...f,[k]: e.target.value});
  const zel = M.d.equipe.filter(p=>p.papel!=='consulta');
  async function salvar(e){ e.preventDefault(); setBusy(true);
    try{ const r=await api('manutencao/salvar',{tarefa:{...f, fotos: t?[]:fotos}}); trocarTarefa(r.tarefa); toast(t?'Tarefa salva.':'Tarefa criada.'); onSalvo&&onSalvo(r.tarefa); fechar(); }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  return html`<${Modal} title=${t?'Editar tarefa':'Nova tarefa'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-tarefa" disabled=${busy}>${busy?'Salvando…':'Salvar'}</button>`}>
    <form id="f-tarefa" class="stack gap12" onSubmit=${salvar}>
      <${Fld} label="O que precisa ser feito"><input required value=${f.titulo} onInput=${up('titulo')} placeholder="Ex.: Trocar lâmpada da sala 3"/><//>
      <div class="frow">
        <${Fld} label="Local"><input value=${f.local||''} onInput=${up('local')} placeholder="Ex.: Sala 3, pátio, cozinha"/><//>
        ${g ? html`<${Fld} label="Prazo de entrega"><input type="date" value=${f.prazo||''} onInput=${up('prazo')}/><//>` : null}
      </div>
      ${g ? html`<div class="frow">
        <${Fld} label="Responsável"><select value=${f.responsavel_id||''} onChange=${up('responsavel_id')}><option value="">Sem responsável (qualquer um)</option>${zel.map(p=>html`<option value=${p.id}>${p.nome}</option>`)}</select><//>
      </div>
      <${Fld} label="Orientações" hint="Como fazer, cuidados, quem procurar."><textarea value=${f.orientacoes||''} onInput=${up('orientacoes')}></textarea><//>` : null}
      ${g||!t ? html`<${Fld} label="Prioridade" hint=${g&&!f.prazo?'Sem prazo definido: a prioridade sugere o prazo pelo SLA da Direção.':''}><${PrioSeg} v=${f.prioridade} set=${v=>setF({...f,prioridade:v, prazo: f.prazo || (g ? addDias(M.d.hoje, Math.max(0, Math.ceil(prioDe(v,M.d.prioridades).sla_horas/24))) : f.prazo)})} lista=${M.d.prioridades}/><//>` : null}
      ${!t ? html`<${Fld} label="Fotos do que precisa fazer" hint="Opcional. Ajuda a equipe a achar e entender o problema."><${FotosNovas} fotos=${fotos} setFotos=${setFotos}/><//>` : null}
      <${Fld} label="Material que falta comprar" hint="Deixe em branco se tem tudo."><textarea value=${f.material||''} onInput=${up('material')}></textarea><//>
    </form>
  <//>`;
}

function Detalhe({id, fechar, abrirTexto}){
  const [d,setD]=useState(null); const [edit,setEdit]=useState(false);
  const [reg,setReg]=useState({tipo:'servico', texto:''}); const [busy,setBusy]=useState(false);
  const [excl,setExcl]=useState(null);
  const carregar=async()=>{ try{ setD(await api('manutencao/tarefa',{id})); }catch(e){ toast(e.message,'erro'); fechar(); } };
  useEffect(()=>{ carregar(); },[id, M.d.tarefas.find(x=>x.id===id)?.atualizado_em]);
  if (!d) return html`<${Modal} title="Tarefa" onClose=${fechar}><div class="loading"><span class="spin"></span>Carregando…</div><//>`;
  if (edit) return html`<${FormTarefa} t=${d.tarefa} fechar=${()=>setEdit(false)}/>`;
  const t=d.tarefa; const pode=podeMexer(t); const g=ehGestao();
  async function registrar(e){ e.preventDefault(); if(!reg.texto.trim()) return; setBusy(true);
    try{ const r=await api('manutencao/registrar',{id, ...reg}); setD(r); trocarTarefa({...r.tarefa}); setReg({...reg, texto:''}); toast(reg.tipo==='servico'?'Serviço registrado.':'Observação registrada.'); }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  async function excluir(){ if(!excl?.trim()) return; try{ await api('manutencao/excluir',{id, motivo:excl}); M.set({tarefas:M.d.tarefas.filter(x=>x.id!==id)}); toast('Tarefa excluída.'); fechar(); }catch(er){ toast(er.message,'erro'); } }
  async function addFoto(tipo, lista){ setBusy(true); try{ let r; for (const foto of lista) r=await api('manutencao/foto',{id, tipo, foto}); setD(r); trocarTarefa(r.tarefa); toast('Foto salva.'); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  const conf=useRef(null);
  async function apagarFoto(f){ if(conf.current!==f.id){ conf.current=f.id; setTimeout(()=>{ if(conf.current===f.id) conf.current=null; },4000); toast('Toque de novo para apagar a foto.'); return; } conf.current=null; try{ const r=await api('manutencao/foto_excluir',{foto_id:f.id}); setD(r); trocarTarefa(r.tarefa); toast('Foto apagada.'); }catch(er){ toast(er.message,'erro'); } }
  const podeApagar = f => (g || f.por===M.d.eu.id) && (g || t.status!=='aprovado') ? apagarFoto : null;
  const fAntes=d.fotos.filter(f=>f.tipo==='antes'), fDepois=d.fotos.filter(f=>f.tipo==='depois');
  const etapas = ETAPAS.filter(e=> e.id!=='aprovado' || g);
  return html`<${Modal} title=${t.titulo} wide onClose=${fechar}
    footer=${html`${g&&excl===null?html`<button class="btn danger" onClick=${()=>setExcl('')}>${I('trash')} Excluir</button>`:null}<span class="grow"></span>${pode&&(g||t.status!=='aprovado')?html`<button class="btn" onClick=${()=>setEdit(true)}>${I('edit')} Editar</button>`:null}<button class="btn pri" onClick=${fechar}>Fechar</button>`}>
    <div class="stack gap16">
      ${excl!==null?html`<div class="confirm"><span class="grow">Excluir esta tarefa? Diga o motivo.</span><input class="sm" style="max-width:260px" value=${excl} onInput=${e=>setExcl(e.target.value)} placeholder="Motivo"/><button class="btn sm dangerfill" disabled=${!excl.trim()} onClick=${excluir}>Excluir</button><button class="btn sm" onClick=${()=>setExcl(null)}>Cancelar</button></div>`:null}
      <div class="row gap8 wrap">
        ${prioPill(t)}${prazoPill(t)}${origemPill(t)}${Pill(ETAPA[t.status].t.split(' ·')[0], t.status==='aprovado'||t.status==='feito'?'ok':t.status==='falta_material'?'warn':'')}
        <span class="small muted">${t.local?t.local+' · ':''}${nomeDe(t.responsavel_id)}${t.prazo?' · prazo '+fData(t.prazo):''}</span>
      </div>
      ${t.orientacoes?html`<div><div class="lbl">Orientações</div><p style="white-space:pre-wrap;margin-top:4px">${t.orientacoes}</p></div>`:null}
      ${t.material?html`<div class="banner warn" style="margin:0">${I('compras')}<span><b>Material:</b> ${t.material}</span></div>`:null}
      <div class="frow">
        <div><div class="lbl" style="margin-bottom:6px">Antes · o que precisa fazer</div>${fAntes.length||pode?html`<div class="row gap8 wrap"><${Galeria} fotos=${fAntes} apagar=${podeApagar}/>${pode&&fAntes.length<6?html`<${FotosNovas} fotos=${[]} setFotos=${l=>addFoto('antes',l)} max=${6-fAntes.length} rotulo="Foto"/>`:null}</div>`:html`<p class="small muted">Sem foto.</p>`}</div>
        <div><div class="lbl" style="margin-bottom:6px">Depois · serviço pronto</div>${fDepois.length?html`<${Galeria} fotos=${fDepois} apagar=${podeApagar}/>`:html`<p class="small muted">${aberta(t)?'Pedida ao marcar como feito.':'Sem foto.'}</p>`}</div>
      </div>
      ${pode && !(t.status==='aprovado' && !g) ? html`<div><div class="lbl" style="margin-bottom:6px">Etapa</div><div class="etapas">${etapas.map(e=>html`<button class=${'btn sm'+(t.status===e.id?' on':'')} disabled=${e.id==='aprovado'&&t.status!=='feito'&&t.status!=='aprovado'} onClick=${()=>mover(t,e.id,abrirTexto)}>${e.t.split(' ·')[0]}</button>`)}</div></div>` : null}
      ${pode ? html`<form class="card pad stack gap8" onSubmit=${registrar}>
        <div class="seg"><button type="button" class=${reg.tipo==='servico'?'on':''} onClick=${()=>setReg({...reg,tipo:'servico'})}>Serviço feito</button><button type="button" class=${reg.tipo==='obs'?'on':''} onClick=${()=>setReg({...reg,tipo:'obs'})}>Observação</button></div>
        <textarea value=${reg.texto} onInput=${e=>setReg({...reg,texto:e.target.value})} placeholder=${reg.tipo==='servico'?'O que foi feito hoje nesta tarefa':'Observação para a equipe ou para a gestão'}></textarea>
        <div class="row"><button class="btn pri sm right" disabled=${busy||!reg.texto.trim()}>${I('plus','ic sm')} Registrar</button></div>
      </form>` : null}
      <div><div class="lbl" style="margin-bottom:4px">Linha do tempo</div>
        ${d.registros.length? html`<div class="tl">${d.registros.map(r=>html`<div class=${'tl-it '+r.tipo}>${I(r.tipo==='servico'?'check':r.tipo==='obs'?'file':'right')}<div><div style="white-space:pre-wrap">${r.texto}</div><div class="q">${nomeDe(r.usuario_id)} · ${fData(r.em)} ${fHora(r.em)}</div></div></div>`)}</div>`
          : html`<p class="small muted">Nada registrado ainda. Criada em ${fData(t.criado_em)} por ${nomeDe(t.criado_por)}.</p>`}
      </div>
    </div>
  <//>`;
}

function Cartao({t, abrir}){
  const arrastar = podeMexer(t) && window.matchMedia('(min-width:768px)').matches;
  const p=prioDe(t.prioridade, M.d.prioridades);
  return html`<button class=${'tcard prio n'+p.nivel+(aberta(t)?'':' fechada')} style=${'--pc:'+p.cor} draggable=${arrastar} onDragStart=${e=>{ e.dataTransfer.setData('text/plain',t.id); }} onClick=${()=>abrir(t.id)}>
    <div class="tt">${t.titulo}</div>
    <div class="meta">${prioPill(t)}${prazoPill(t)}${origemPill(t)}${t.local?html`<span>${t.local}</span>`:null}</div>
    <div class="meta"><span>${I('alunos','ic sm')} ${t.responsavel_id?primeiroNome(nomeDe(t.responsavel_id)):'Sem responsável'}</span>${t.material&&t.status==='falta_material'?html`<span>${I('compras','ic sm')} material</span>`:null}${t.n_registros?html`<span>${I('file','ic sm')} ${t.n_registros}</span>`:null}${t.n_fotos?html`<span>${I('camera','ic sm')} ${t.n_fotos}</span>`:null}</div>
  </button>`;
}

function Quadro({abrir, abrirTexto}){
  const g=ehGestao();
  const [quem,setQuem]=useState(M.d.eu.papel==='zelador'?'minhas':'todas');
  const [busca,setBusca]=useState(''); const [soPri,setSoPri]=useState(false);
  const [aba,setAba]=useState(lsGet('nm-man-aba')||'a_fazer'); const [sobre,setSobre]=useState(null);
  const [nova,setNova]=useState(false);
  const lista = M.d.tarefas.filter(t=>
    (quem==='todas' || (quem==='minhas' ? (t.responsavel_id===M.d.eu.id || !t.responsavel_id) : t.responsavel_id===quem)) &&
    (!soPri || t.prioridade>=2) && (!busca || norm(t.titulo+' '+(t.local||'')).includes(norm(busca))));
  const porEtapa = id => lista.filter(t=>t.status===id).sort(ordemPadrao);
  const atrasadas = lista.filter(t=>aberta(t) && t.prazo && t.prazo<M.d.hoje).length;
  async function soltar(e, status){ e.preventDefault(); setSobre(null); const id=e.dataTransfer.getData('text/plain'); const t=M.d.tarefas.find(x=>x.id===id); if(t && podeMexer(t)) mover(t,status,abrirTexto); }
  return html`<div>
    <div class="pagehead"><div><h1>Quadro da manutenção</h1><p class="sub">${fDataLonga(M.d.hoje)}${atrasadas?html` · <b style="color:var(--bad)">${atrasadas} atrasada(s)</b>`:''}</p></div>
      <div class="acts">${M.d.eu.papel!=='consulta'?html`<button class="btn pri" onClick=${()=>setNova(true)}>${I('plus')} Nova tarefa</button>`:null}</div></div>
    <div class="bar-filtros">
      <${SearchBox} value=${busca} onInput=${setBusca} placeholder="Buscar tarefa ou local"/>
      <select class="inline-input" value=${quem} onChange=${e=>setQuem(e.target.value)} aria-label="Responsável">
        <option value="todas">Todas as tarefas</option><option value="minhas">${g?'Minhas e sem responsável':'Minhas'}</option>
        ${g?M.d.equipe.filter(p=>p.papel==='zelador').map(p=>html`<option value=${p.id}>${p.nome}</option>`):null}
      </select>
      <label class="check"><input type="checkbox" checked=${soPri} onChange=${e=>setSoPri(e.target.checked)}/> Só prioritárias</label>
    </div>
    <div class="seg mob-only" style="margin-bottom:12px">${ETAPAS.map(e=>html`<button class=${aba===e.id?'on':''} onClick=${()=>{ setAba(e.id); lsSet('nm-man-aba',e.id); }}>${e.t.split(' ·')[0]} ${porEtapa(e.id).length}</button>`)}</div>
    <div class="kanban">${ETAPAS.map(e=>{ const ts=porEtapa(e.id); return html`<section class=${'kcol'+(aba===e.id?' vis':'')+(sobre===e.id?' drop':'')} aria-label=${e.t}
        onDragOver=${ev=>{ ev.preventDefault(); if(sobre!==e.id) setSobre(e.id); }} onDragLeave=${()=>setSobre(null)} onDrop=${ev=>soltar(ev,e.id)}>
        <div class="kcol-h"><span class="dot" style=${{background:e.cor}}></span>${e.t}<span class="c">${ts.length}</span></div>
        ${ts.length? ts.map(t=>html`<${Cartao} key=${t.id} t=${t} abrir=${abrir}/>`) : html`<p class="small muted" style="padding:6px 4px">Nada aqui.</p>`}
      </section>`; })}</div>
    ${nova?html`<${FormTarefa} fechar=${()=>setNova(false)}/>`:null}
  </div>`;
}

function Prazos({abrir}){
  const abertas = M.d.tarefas.filter(aberta).filter(t=>ehGestao() || M.d.eu.papel==='consulta' || t.responsavel_id===M.d.eu.id || !t.responsavel_id);
  const h=M.d.hoje, sem=addDias(h,7);
  const grupos=[
    ['Atrasadas', abertas.filter(t=>t.prazo && t.prazo<h)],
    ['Para hoje', abertas.filter(t=>t.prazo===h)],
    ['Próximos 7 dias', abertas.filter(t=>t.prazo && t.prazo>h && t.prazo<=sem)],
    ['Depois', abertas.filter(t=>t.prazo && t.prazo>sem)],
    ['Sem prazo', abertas.filter(t=>!t.prazo)],
  ].map(([n,l])=>[n,l.sort((a,b)=>(a.prazo||'').localeCompare(b.prazo||'')||(b.prioridade-a.prioridade))]);
  return html`<div>
    <div class="pagehead"><div><h1>Prazos</h1><p class="sub">Tarefas em aberto pela data de entrega.</p></div></div>
    ${abertas.length? grupos.filter(([,l])=>l.length).map(([n,l])=>html`<div class="grupo-h">${n} · ${l.length}</div><div class="lst">${l.map(t=>html`<button class="lin" style="text-align:left;cursor:pointer;font:inherit;color:inherit" onClick=${()=>abrir(t.id)}>
        <div class="grow"><b>${t.titulo}</b><div class="sub">${t.local?t.local+' · ':''}${nomeDe(t.responsavel_id)} · ${ETAPA[t.status].t}</div></div>${prioPill(t)}${prazoPill(t)||Pill('Sem prazo')}</button>`)}</div>`)
      : html`<${Empty} t="Nenhuma tarefa em aberto.">Tudo em dia.<//>`}
  </div>`;
}

function Dia({abrir}){
  const [data,setData]=useState(M.d.hoje); const [r,setR]=useState(null);
  useEffect(()=>{ setR(null); api('manutencao/dia',{data}).then(setR).catch(e=>toast(e.message,'erro')); },[data, M.d.tarefas]);
  const regs = r? r.registros : [];
  const pessoas = [...new Set(regs.map(x=>x.usuario_id))];
  const concluidas = regs.filter(x=>x.tipo==='etapa' && /→ (Feito|Aprovado)/.test(x.texto));
  return html`<div>
    <div class="pagehead"><div><h1>Serviços do dia</h1><p class="sub">${fDataLonga(data)}</p></div>
      <div class="acts"><button class="btn" aria-label="Dia anterior" onClick=${()=>setData(addDias(data,-1))}>${I('left')}</button>
        <input type="date" class="inline-input" value=${data} max=${M.d.hoje} onInput=${e=>e.target.value&&setData(e.target.value)}/>
        <button class="btn" aria-label="Próximo dia" disabled=${data>=M.d.hoje} onClick=${()=>setData(addDias(data,1))}>${I('right')}</button></div></div>
    ${!r? html`<div class="loading"><span class="spin"></span>Carregando…</div>` : !regs.length ? html`<${Empty} t="Nada registrado neste dia."><//>` : html`
      <div class="kpis" style="margin-bottom:18px"><${Kpi} l="Serviços registrados" v=${regs.filter(x=>x.tipo==='servico').length}/><${Kpi} l="Tarefas concluídas" v=${concluidas.length}/><${Kpi} l="Observações" v=${regs.filter(x=>x.tipo==='obs').length}/></div>
      ${pessoas.map(p=>{ const rs=regs.filter(x=>x.usuario_id===p); return html`<div class="grupo-h">${nomeDe(p)}</div><div class="card pad"><div class="tl">${rs.map(x=>html`<div class=${'tl-it '+x.tipo}>${I(x.tipo==='servico'?'check':x.tipo==='obs'?'file':'right')}<div><button class="btn ghost sm" style="padding:0;min-height:0;font-weight:600" onClick=${()=>abrir(x.tarefa_id)}>${x.titulo}</button><div style="white-space:pre-wrap">${x.texto}</div><div class="q">${fHora(x.em)}${x.local?' · '+x.local:''}</div></div></div>`)}</div></div>`; })}`}
  </div>`;
}

function Material({abrir}){
  const l=M.d.tarefas.filter(t=>aberta(t) && (t.material||'').trim());
  const txt='Material para a manutenção:\n'+l.map(t=>'• '+t.titulo+(t.local?' ('+t.local+')':'')+': '+t.material.replace(/\n+/g,'; ')).join('\n');
  return html`<div>
    <div class="pagehead"><div><h1>Material a comprar</h1><p class="sub">O que as tarefas em aberto estão pedindo.</p></div>
      <div class="acts">${l.length?html`<button class="btn" onClick=${()=>copiar(txt)}>${I('copy')} Copiar lista</button>`:null}</div></div>
    ${l.length? html`<div class="lst">${l.map(t=>html`<button class="lin" style="text-align:left;cursor:pointer;font:inherit;color:inherit" onClick=${()=>abrir(t.id)}><div class="grow"><b>${t.titulo}</b><div class="sub" style="white-space:pre-wrap">${t.material}</div></div>${t.status==='falta_material'?Pill('Parada','warn'):Pill(ETAPA[t.status].t)}</button>`)}</div>`
      : html`<${Empty} t="Nenhum material pendente."><//>`}
  </div>`;
}

function App(){
  const [st, , mesclar] = useCarga('manutencao/carregar');
  const [view,setView]=useState(lsGet('nm-man-view')||'quadro');
  const [aberta_,setAberta]=useState(()=>{ const id=new URLSearchParams(location.search).get('tarefa'); if(id) history.replaceState(null,'',location.pathname); return id; }); const [texto,setTexto]=useState(null);
  M.d=st.d; M.set=mesclar;
  if (!st.ok) return html`<${Carregando} t="Carregando o quadro…"/>`;
  if (st.erro) return html`<${SemAcesso} sistema="Manutenção" msg=${st.erro.message}/>`;
  const d=st.d;
  const vis = d.tarefas.filter(t=>ehGestao()||d.eu.papel==='consulta'||t.responsavel_id===d.eu.id||!t.responsavel_id);
  const atr=vis.filter(t=>aberta(t)&&t.prazo&&t.prazo<d.hoje).length;
  const mat=d.tarefas.filter(t=>aberta(t)&&(t.material||'').trim()).length;
  const apr=d.tarefas.filter(t=>t.status==='feito').length;
  const nav=[{items:[
    {id:'quadro', label:'Quadro', icon:'quadro', bdg: ehGestao()&&apr?apr:null, bk:'warn'},
    {id:'prazos', label:'Prazos', icon:'prazos', bdg: atr||null, bk:'warn'},
    {id:'dia', label:'Serviços do dia', icon:'dia'},
    {id:'material', label:'Material a comprar', icon:'compras', bdg: mat||null},
  ]}];
  const ir=v=>{ setView(v); lsSet('nm-man-view',v); };
  const abrirTexto=(t,status)=>setTexto({t,status});
  const V={quadro:Quadro, prazos:Prazos, dia:Dia, material:Material}[view]||Quadro;
  return html`<${Shell} sistema="Manutenção" nav=${nav} atual=${view} ir=${ir} quem=${d.eu.nome} papel=${PAPEL[d.eu.papel]}>
    <${V} abrir=${setAberta} abrirTexto=${abrirTexto}/>
    ${aberta_&&d.tarefas.some(t=>t.id===aberta_)?html`<${Detalhe} id=${aberta_} fechar=${()=>setAberta(null)} abrirTexto=${abrirTexto}/>`:null}
    ${texto?html`<${TextoEtapa} alvo=${texto} fechar=${()=>setTexto(null)}/>`:null}
  <//>`;
}
render(html`<${App}/>`, document.getElementById('app'));
