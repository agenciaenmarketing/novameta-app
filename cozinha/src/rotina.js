/* ---------- Check-in diário, Manual da Cozinha e ajustes da gestão ---------- */
function ckFaixa(i){ return i.minimo!=null&&i.maximo!=null ? 'entre '+qtdF(i.minimo)+' e '+qtdF(i.maximo)+' '+(i.unidade||'') : i.maximo!=null ? (i.maximo<0?'até ':'até ')+qtdF(i.maximo)+' '+(i.unidade||'') : i.minimo!=null ? 'a partir de '+qtdF(i.minimo)+' '+(i.unidade||'') : ''; }
function ckFora(i,v){ const n=parseNum(v); if(isNaN(n)) return false; return (i.minimo!=null&&n<i.minimo)||(i.maximo!=null&&n>i.maximo); }

function Checkin({irPara}){
  const h=new Date().getHours();
  const [momento,setMomento]=useState(!C.d.checkin_hoje.abertura||h<12?'abertura':'fechamento');
  const itens=C.d.checkin_itens.filter(i=>i.momento===momento);
  const [r,setR]=useState({}); const [fotos,setFotos]=useState({}); const [obs,setObs]=useState(''); const [busy,setBusy]=useState(false);
  const feito=C.d.checkin_hoje[momento];
  const fora=itens.some(i=>i.tipo==='numero'&&ckFora(i,r[i.id]));
  const faltam=itens.filter(i=>i.obrigatorio && (i.tipo==='check'?!r[i.id]: i.tipo==='numero'? isNaN(parseNum(r[i.id])) : !fotos[i.id]));
  const lim=momento==='abertura'?C.d.config.checkin_abertura_ate:C.d.config.checkin_fechamento_ate;
  async function salvar(){ setBusy(true);
    try{ const fs={}; Object.entries(fotos).forEach(([k,v])=>{ if(v) fs[k]=v; });
      const x=await api('cozinha/checkin_salvar',{momento, respostas:r, fotos:fs, obs}); C.set({checkin_hoje:x.checkin_hoje});
      toast('Check-in de '+momento+' registrado.'+(x.fora_faixa?' Temperatura fora da faixa: a gestão vê no histórico.':'')); setR({}); setFotos({}); setObs('');
    }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  return html`<div>
    <div class="pagehead"><div><h1>Check-in ${momento==='abertura'?'de abertura':'de fechamento'}</h1><p class="sub">${fDataLonga(C.d.hoje)} · fazer até ${lim}</p></div></div>
    <div class="seg usei-seg">${['abertura','fechamento'].map(m=>html`<button class=${momento===m?'on':''} onClick=${()=>{ setMomento(m); setR({}); setFotos({}); setObs(''); }}>${m==='abertura'?'Abertura':'Fechamento'}${C.d.checkin_hoje[m]?html` ${I('check','ic sm')}`:''}</button>`)}</div>
    ${feito?html`<div class="pvps" style="margin-bottom:12px">${I('check','ic sm')}<span>Feito às ${fHora(feito.em)} por ${feito.por||'—'}${feito.fora_faixa?' · temperatura fora da faixa':''}. Se precisar corrigir, preencha de novo.</span></div>`:null}
    ${momento==='abertura'?html`<p class="small ink2" style="margin:0 0 10px">Antes: veja <button class="link" onClick=${()=>irPara('validades')}>Validades</button> e retire o que venceu.</p>`
      : html`<p class="small ink2" style="margin:0 0 10px">Antes: confira <button class="link" onClick=${()=>irPara('compras')}>Precisa comprar</button> e lance as sobras e descartes em <button class="link" onClick=${()=>irPara('usei')}>Usei › Perda</button>.</p>`}
    ${!itens.length? html`<${Empty} t="Nenhum item neste check-in.">${ehGestao()?'Cadastre em Check-in e ajustes.':''}<//>` : html`<div class="card">${itens.map(i=>{ const fx=ckFaixa(i); const fo=i.tipo==='numero'&&ckFora(i,r[i.id]); return html`
      <div class=${'ck-it'+(fo?' fora':'')}>
        ${i.tipo==='check'?html`<input type="checkbox" id=${'ck'+i.id} checked=${!!r[i.id]} onChange=${e=>{ const v=e.target.checked; setR(x=>({...x,[i.id]:v})); }}/>`:null}
        <label class="grow" for=${i.tipo==='check'?'ck'+i.id:null}><b>${i.texto}</b>${i.obrigatorio?'':html` <span class="small muted">(opcional)</span>`}${fx?html`<div class="small muted">Ideal: ${fx}</div>`:null}${fo?html`<div class="small" style="color:var(--bad)">Fora da faixa: diga o que foi feito na observação.</div>`:null}</label>
        ${i.tipo==='numero'?html`<input class="num" inputmode="decimal" aria-label=${i.texto} value=${r[i.id]??''} onInput=${e=>{ const v=e.target.value; setR(x=>({...x,[i.id]:v})); }} placeholder=${i.unidade||''}/>`:null}
        ${i.tipo==='foto'?html`<${FotosNovas} fotos=${fotos[i.id]?[fotos[i.id]]:[]} setFotos=${l=>setFotos(x=>({...x,[i.id]:l[0]||''}))} max=${1} rotulo="Foto"/>`:null}
      </div>`; })}</div>
      <div class="card pad" style="margin-top:12px"><${Fld} label=${fora?'Observação (obrigatória: temperatura fora da faixa)':'Observação (opcional)'}><textarea value=${obs} onInput=${e=>setObs(e.target.value)} placeholder="Ex.: freezer com gelo acumulado, avisei a gestão"></textarea><//></div>
      <div class="nota-rodape"><span class="grow small">${faltam.length?html`<b style="color:var(--bad)">Falta: ${faltam.map(i=>i.texto).join(', ')}</b>`:'Tudo marcado.'}</span>
        <button class="btn pri" disabled=${busy||faltam.length||(fora&&!obs.trim())} onClick=${salvar}>${busy?'Salvando…':'Registrar check-in'}</button></div>`}
  </div>`;
}

/* Manual: texto simples com # títulos, listas, **negrito**, ![foto](url) e links do YouTube numa linha só (viram vídeo). Sem HTML cru. */
function mdInline(t){
  const out=[]; const re=/\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s]+)/g; let m, i=0;
  while((m=re.exec(t))){ if(m.index>i) out.push(t.slice(i,m.index));
    if(m[1]) out.push(html`<b>${m[1]}</b>`); else { const u=m[3]||m[4]; out.push(html`<a href=${u} target="_blank" rel="noopener">${m[2]||u}</a>`); }
    i=re.lastIndex; }
  if(i<t.length) out.push(t.slice(i));
  return out;
}
function mdYoutube(l){ const m=l.trim().match(/^https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,20})\S*$/); return m?m[1]:null; }
function mdRender(txt){
  const out=[]; let lista=null;
  const fecha=()=>{ if(lista){ out.push(lista.tipo==='ol'?html`<ol>${lista.it}</ol>`:html`<ul>${lista.it}</ul>`); lista=null; } };
  for (const l0 of String(txt||'').split(/\r?\n/)){
    const l=l0.trimEnd(); let m;
    if((m=l.match(/^\s*(\d+)\.\s+(.*)$/))||(m=l.match(/^\s*[-*]\s+(.*)$/))){ const tipo=/^\s*\d/.test(l)?'ol':'ul'; if(!lista||lista.tipo!==tipo){ fecha(); lista={tipo,it:[]}; } lista.it.push(html`<li>${mdInline(m[2]??m[1])}</li>`); continue; }
    fecha();
    if(!l.trim()) continue;
    if((m=l.match(/^(#{1,3})\s+(.*)$/))){ const t=mdInline(m[2]); out.push(m[1].length===1?html`<h1>${t}</h1>`:m[1].length===2?html`<h2>${t}</h2>`:html`<h3>${t}</h3>`); continue; }
    if((m=l.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)) && /^(\/api\/arquivo\?id=[\w-]+|https:\/\/)/.test(m[2])){ out.push(html`<p><img src=${m[2]} alt=${m[1]} loading="lazy"/></p>`); continue; }
    const yt=mdYoutube(l); if(yt){ out.push(html`<div class="video"><iframe src=${'https://www.youtube-nocookie.com/embed/'+yt} title="Vídeo" allow="encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`); continue; }
    out.push(html`<p>${mdInline(l)}</p>`);
  }
  fecha();
  return out;
}

function Manual(){
  const [m,setM]=useState(null); const [ed,setEd]=useState(null); const [busy,setBusy]=useState(false); const ref=useRef(null);
  useEffect(()=>{ api('cozinha/manual',{}).then(setM).catch(e=>toast(e.message,'erro')); },[]);
  async function lido(){ setBusy(true); try{ setM(await api('cozinha/manual_lido',{})); toast('Leitura registrada. Obrigado!'); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  async function salvar(){ setBusy(true); try{ setM(await api('cozinha/manual_salvar',{texto:ed.texto, nova_leitura:ed.nova})); setEd(null); toast('Manual salvo.'); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  async function foto(e){ const f=e.target.files[0]; e.target.value=''; if(!f) return; setBusy(true);
    try{ const b=await comprimirFoto(f, 1600, 0.8); const r=await api('cozinha/manual_foto',{foto:b}); setEd(x=>({...x, texto:x.texto.replace(/\s*$/,'')+'\n\n![foto]('+fotoUrl(r.id)+')\n'})); }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  if(!m) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  if(ed) return html`<div>
    <div class="pagehead"><div><h1>Editar manual</h1><p class="sub"># Título, ## Seção, 1. lista numerada, - lista, **negrito**. Foto pelo botão; vídeo: cole o link do YouTube numa linha sozinha.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>setEd(null)}>Cancelar</button><button class="btn pri" disabled=${busy||!ed.texto.trim()} onClick=${salvar}>Salvar</button></div></div>
    <div class="grid2">
      <div class="stack gap8"><textarea style="min-height:460px;font-family:var(--f-mono);font-size:13px" value=${ed.texto} onInput=${e=>setEd({...ed,texto:e.target.value})}></textarea>
        <div class="row gap8 wrap"><button class="btn sm" disabled=${busy} onClick=${()=>ref.current.click()}>${I('camera','ic sm')} Inserir foto</button><input ref=${ref} type="file" accept="image/*" hidden onChange=${foto}/>
          <label class="check small"><input type="checkbox" checked=${ed.nova} onChange=${e=>setEd({...ed,nova:e.target.checked})}/> Pedir nova leitura de todos (mudança importante)</label></div></div>
      <div class="card pad md">${mdRender(ed.texto)}</div>
    </div>
  </div>`;
  return html`<div>
    <div class="pagehead"><div><h1>Manual da Cozinha</h1><p class="sub">Versão ${m.versao}${m.atualizado_em?' · atualizado em '+fData(m.atualizado_em):''}</p></div>
      <div class="acts">${ehGestao()?html`<button class="btn" onClick=${()=>setEd({texto:m.texto, nova:true})}>${I('edit')} Editar</button>`:null}</div></div>
    <div class="card pad md">${mdRender(m.texto)}</div>
    <div class="nota-rodape">${m.lido_em?html`<span class="grow small">${I('check','ic sm')} Você leu e entendeu esta versão em ${fData(m.lido_em)}.</span>`
      : html`<span class="grow small">Leu tudo? Registre para o controle de treinamento.</span><button class="btn pri" disabled=${busy} onClick=${lido}>${I('check')} Li e entendi</button>`}</div>
    ${m.leituras?html`<div class="sect"><div class="sect-h"><h2>Quem leu a versão ${m.versao}</h2></div>
      ${m.leituras.length?html`<div class="tblwrap"><table class="tbl cards"><thead><tr><th>Pessoa</th><th>Acesso</th><th>Leitura</th></tr></thead><tbody>
        ${m.leituras.map(l=>html`<tr><td class="c-tit"><b>${l.nome}</b></td><td data-l="Acesso">${(l.papeis||'').split(',').map(p=>PAPEL[p]||p).join(', ')}</td>
          <td data-l="Leitura">${l.lido_em?Pill('Leu em '+fData(l.lido_em),'ok'):l.ultima_versao?Pill('Leu a versão '+l.ultima_versao,'warn'):Pill('Não leu','bad')}</td></tr>`)}</tbody></table></div>`
        : html`<p class="small muted">Ninguém com acesso à Cozinha ainda.</p>`}</div>`:null}
  </div>`;
}

function ConfigCoz(){
  const [f,setF]=useState({...C.d.config}); const [d,setD]=useState(null); const [edit,setEdit]=useState(null); const [busy,setBusy]=useState(false);
  const carregar=()=>api('cozinha/checkins',{}).then(setD).catch(e=>toast(e.message,'erro'));
  useEffect(()=>{ carregar(); },[]);
  async function salvar(){ setBusy(true); try{ aplicar(await api('cozinha/config_salvar',f)); toast('Ajustes salvos.'); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  async function ordem(id,dir){ try{ const r=await api('cozinha/checkin_ordem',{id,dir}); setD(r); aplicar({checkin_itens:r.itens.filter(i=>i.ativo)}); }catch(e){ toast(e.message,'erro'); } }
  const TIPOS={check:'Marcar',numero:'Número',foto:'Foto'};
  return html`<div>
    <div class="pagehead"><div><h1>Check-in e ajustes</h1><p class="sub">Quem recebe os avisos por e-mail se define no Portal › Configurações.</p></div></div>
    <div class="card pad" style="margin-bottom:16px"><div class="frow">
      <${Fld} label="Avisar validade com quantos dias" hint="Padrão 7."><input type="number" min="1" max="90" class="num" value=${f.dias_validade} onInput=${e=>setF({...f,dias_validade:+e.target.value})}/><//>
      <${Fld} label="Check-in de abertura até" hint="Depois disso, avisa a gestão."><input type="time" value=${f.checkin_abertura_ate} onInput=${e=>setF({...f,checkin_abertura_ate:e.target.value})}/><//>
      <${Fld} label="Check-in de fechamento até"><input type="time" value=${f.checkin_fechamento_ate} onInput=${e=>setF({...f,checkin_fechamento_ate:e.target.value})}/><//>
    </div><div class="row"><button class="btn pri right" disabled=${busy} onClick=${salvar}>Salvar ajustes</button></div></div>
    ${!d? html`<div class="loading"><span class="spin"></span>Carregando…</div>` : html`
    ${['abertura','fechamento'].map(m=>{ const l=d.itens.filter(i=>i.momento===m); return html`<div class="sect"><div class="sect-h"><h2>Itens do check-in de ${m}</h2><button class="btn sm right" onClick=${()=>setEdit({momento:m, texto:'', tipo:'check', obrigatorio:true, ativo:true})}>${I('plus','ic sm')} Item</button></div>
      <div class="lst">${l.map((i,k)=>html`<div class="lin" style=${i.ativo?'':'opacity:.55'}><div class="ordem"><button class="icon-btn" aria-label="Subir" disabled=${!k} onClick=${()=>ordem(i.id,-1)}>▲</button><button class="icon-btn" aria-label="Descer" disabled=${k===l.length-1} onClick=${()=>ordem(i.id,1)}>▼</button></div>
        <div class="grow"><b>${i.texto}</b><div class="sub">${TIPOS[i.tipo]}${i.tipo==='numero'&&ckFaixa(i)?' · ideal '+ckFaixa(i):''} · ${i.obrigatorio?'obrigatório':'opcional'}${i.ativo?'':' · desativado'}</div></div>
        <button class="btn sm" onClick=${()=>setEdit(i)}>${I('edit','ic sm')} Editar</button></div>`)}</div></div>`; })}
    <div class="sect"><div class="sect-h"><h2>Últimos 30 dias</h2></div>
      ${d.checkins.length? html`<div class="tblwrap"><table class="tbl cards"><thead><tr><th>Dia</th><th>Momento</th><th>Quem</th><th>Respostas</th><th>Obs.</th></tr></thead><tbody>
        ${d.checkins.map(c=>html`<tr><td data-l="Dia">${fData(c.data)} ${fHora(c.em)}</td><td data-l="Momento">${c.momento==='abertura'?'Abertura':'Fechamento'}${c.fora_faixa?html` ${Pill('fora da faixa','bad')}`:''}</td><td data-l="Quem">${c.usuario||'—'}</td>
          <td data-l="Respostas" class="small">${Object.values(c.respostas).map(x=>html`<div>${x.tipo==='check'?(x.valor?'✓ ':'✗ '):''}${x.texto}${x.tipo==='numero'?html`: <b style=${x.fora_faixa?'color:var(--bad)':''}>${x.valor==null?'—':qtdF(x.valor)+' '+(x.unidade||'')}</b>`:''}${x.tipo==='foto'&&x.valor?html` <a href=${fotoUrl(x.valor)} target="_blank" rel="noopener">foto</a>`:''}</div>`)}</td>
          <td data-l="Obs.">${c.obs||'—'}</td></tr>`)}</tbody></table></div>` : html`<p class="small muted">Nenhum check-in ainda.</p>`}</div>`}
    ${edit?html`<${FormCheckItem} item=${edit} fechar=${()=>setEdit(null)} pronto=${r=>{ setD(r); aplicar({checkin_itens:r.itens.filter(i=>i.ativo)}); setEdit(null); }}/>`:null}
  </div>`;
}

function FormCheckItem({item, fechar, pronto}){
  const [f,setF]=useState({...item, minimo:item.minimo==null?'':String(item.minimo).replace('.',','), maximo:item.maximo==null?'':String(item.maximo).replace('.',','), unidade:item.unidade||''});
  const [busy,setBusy]=useState(false);
  const up=k=>e=>setF({...f,[k]: e.target.type==='checkbox'?e.target.checked:e.target.value});
  async function salvar(e){ e.preventDefault(); setBusy(true); try{ pronto(await api('cozinha/checkin_item_salvar',{item:f})); toast('Item salvo.'); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${item.id?'Editar item do check-in':'Novo item do check-in'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-ck" disabled=${busy}>Salvar</button>`}>
    <form id="f-ck" class="stack gap12" onSubmit=${salvar}>
      <${Fld} label="Texto"><input required value=${f.texto} onInput=${up('texto')} placeholder="Ex.: Temperatura da geladeira"/><//>
      <div class="frow">
        <${Fld} label="Momento"><select value=${f.momento} onChange=${up('momento')}><option value="abertura">Abertura</option><option value="fechamento">Fechamento</option></select><//>
        <${Fld} label="Tipo"><select value=${f.tipo} onChange=${up('tipo')}><option value="check">Marcar (feito)</option><option value="numero">Número (ex.: temperatura)</option><option value="foto">Foto</option></select><//>
      </div>
      ${f.tipo==='numero'?html`<div class="frow"><${Fld} label="Mínimo"><input inputmode="decimal" class="num" value=${f.minimo} onInput=${up('minimo')}/><//><${Fld} label="Máximo"><input inputmode="decimal" class="num" value=${f.maximo} onInput=${up('maximo')}/><//><${Fld} label="Unidade"><input value=${f.unidade} onInput=${up('unidade')} placeholder="°C" style="max-width:90px"/><//></div>
        <p class="small muted" style="margin:0">Fora da faixa, o sistema pede observação e marca no histórico.</p>`:null}
      <label class="check"><input type="checkbox" checked=${f.obrigatorio} onChange=${up('obrigatorio')}/> Obrigatório</label>
      ${item.id?html`<label class="check"><input type="checkbox" checked=${f.ativo} onChange=${up('ativo')}/> Em uso</label>`:null}
    </form>
  <//>`;
}
