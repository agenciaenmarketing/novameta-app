/* ================= componentes base ================= */
const CTX = {};
const ICON = {
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  sair:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  lua:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  venda:'<path d="M3 4h2l2.4 10.3c.1.5.6.9 1.1.9h8.4c.5 0 1-.3 1.1-.8L20 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  encomendas:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  chegada:'<path d="M2.5 6.5h11v9h-11zM13.5 10h4l3 3.2v2.3h-7"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17" cy="17.5" r="1.7"/>',
  historico:'<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4h4M12 7.5V12l3 2"/>',
  estoque:'<path d="M4 4h16v6H4zM4 14h16v6H4zM9 7h6M9 17h6"/>',
  alunos:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3"/><path d="M16 4.8a3 3 0 0 1 0 6M17.5 14.9c2 .6 3.2 2.4 3.5 5.1"/>',
  compras:'<path d="M8 4h8v3H8z"/><path d="M8 5.5H5.5v15h13v-15H16M9 11h6M9 15h4"/>',
  prazos:'<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>',
  painel:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  financeiro:'<path d="M3.5 7.5h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-15z"/><path d="M3.5 7.5 15 4v3.5M16 13.5h2"/>',
  cadastros:'<path d="M5 4v16M12 4v16M19 4v16"/><circle cx="5" cy="9" r="2"/><circle cx="12" cy="15" r="2"/><circle cx="19" cy="7" r="2"/>',
  alerta:'<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.2"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  copy:'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  download:'<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>', upload:'<path d="M12 20V9M7 13.5l5-5 5 5M5 4.5h14"/>',
  whats:'<path d="M4.5 19.5l1.2-3.6A7.8 7.8 0 1 1 8.6 18.6z"/><path d="M9.3 9.2c.2 2.3 2.2 4.6 5.4 5.5l1-1.3-1.8-1-.8.8c-1-.4-2-1.4-2.4-2.4l.8-.8-1-1.8z"/>',
  mail:'<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash:'<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  swap:'<path d="M7 4 3.5 7.5 7 11M3.5 7.5h13M17 13l3.5 3.5L17 20M20.5 16.5h-13"/>',
  left:'<path d="m14.5 6-6 6 6 6"/>', right:'<path d="m9.5 6 6 6-6 6"/>',
  file:'<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h7M9 16h5"/>',
  tag:'<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.4"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
};
const UICON={
  camiseta:'<path d="M8 3.5 4 5.5 2.5 9.5l3 1.3v9.7h13v-9.7l3-1.3L20 5.5l-4-2c-.6 1.5-2.2 2.5-4 2.5S8.6 5 8 3.5z"/>',
  regata:'<path d="M8.5 3v2c0 2 1.6 3.5 3.5 3.5S15.5 7 15.5 5V3"/><path d="M8.5 3l-2 .8c.4 3-.7 5.5-1.5 6.7v10h14v-10c-.8-1.2-1.9-3.7-1.5-6.7l-2-.8"/>',
  calca:'<path d="M6.5 3h11l1 17.5h-4.6L12 9.5l-1.9 11H5.5z"/><path d="M6.5 6h11"/>',
  bermuda:'<path d="M5.5 5h13l1.5 10.5h-5.6L12 10.5l-2.4 5H4z"/><path d="M5.5 7.5h13"/>',
  saia:'<path d="M7 5h10l3 14H4z"/><path d="M7 7.5h10M10 7.5 9 19M14 7.5l1 11.5"/>',
  jaqueta:'<path d="M9 3.5 4.5 5.5 3 10.5l2 1v9h14v-9l2-1-1.5-5L15 3.5"/><path d="M9 3.5c.5 1.5 1.6 2.3 3 2.3s2.5-.8 3-2.3M12 5.8v14.7M8 15h2M14 15h2"/>',
  collant:'<path d="M8.5 3c0 2.2 1.5 3.8 3.5 3.8S15.5 5.2 15.5 3"/><path d="M8.5 3 7 3.6c.6 2.8.5 5.4-.4 8.4l3.6 7.5h3.6l3.6-7.5c-.9-3-1-5.6-.4-8.4L15.5 3"/>',
  meia:'<path d="M8.5 3h5.5v10.5l3.6 3.4c1 1 1 2.6 0 3.6s-2.6 1-3.6 0L8.5 15.2z"/><path d="M8.5 6.3H14"/>',
  mochila:'<path d="M6.5 8.5a5.5 5.5 0 0 1 11 0v12h-11z"/><path d="M9.5 4.2V3h5v1.2M6.5 13.5h11M10.5 16.5h3"/>',
  tiara:'<path d="M4 16c0-5.3 3.6-9 8-9s8 3.7 8 9"/><path d="M9 7.6 8.2 5M12 7V4.2M15 7.6l.8-2.6"/>',
  futebol:'<path d="M8 3.5 4 5.5 2.5 9.5l3 1.3v9.7h13v-9.7l3-1.3L20 5.5l-4-2c-.6 1.5-2.2 2.5-4 2.5S8.6 5 8 3.5z"/><path d="M11 11.5h2v5"/>',
};
function iconeDe(nome){ const n=norm(nome);
  if (n.includes('meia')||n.includes('meiao')) return 'meia'; if (n.includes('tiara')) return 'tiara'; if (n.includes('mochila')) return 'mochila'; if (n.includes('collant')) return 'collant';
  if (n.includes('saia')) return 'saia'; if (n.includes('futebol')&&(n.includes('camiseta')||n.includes('conjunto'))) return 'futebol'; if (n.includes('shorts')||n.includes('bermuda')) return 'bermuda';
  if (n.includes('calca')) return 'calca'; if (n.includes('agasalho')||n.includes('jaqueta')||n.includes('moletom')||n.includes('blusao')) return 'jaqueta';
  if (n.includes('regata')||n.includes('nadador')) return 'regata'; return 'camiseta'; }
const UIco = ({nome, sm}) => html`<span class=${'uico'+(sm?' sm':'')} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" dangerouslySetInnerHTML=${{__html:UICON[iconeDe(nome)]}}></svg></span>`;
const I = (n, cls='ic') => html`<svg class=${cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{__html:ICON[n]||''}}></svg>`;
const Pill = ([t,k]) => html`<span class=${'pill '+k}>${t}</span>`;
const Tam = ({t}) => html`<span class="tam">${tamLabel(t)}</span>`;

function Modal({title, onClose, children, wide, footer}){
  useEffect(()=>{ const k=e=>{ if(e.key==='Escape' && onClose) onClose(); }; window.addEventListener('keydown',k); return ()=>window.removeEventListener('keydown',k); },[onClose]);
  return html`<div class="ovl"><div class=${'mdl'+(wide?' wide':'')} role="dialog" aria-modal="true" aria-label=${title}>
    <div class="mdl-h"><h2>${title}</h2><button class="icon-btn" onClick=${onClose} aria-label="Fechar">${I('x')}</button></div>
    <div class="mdl-b">${children}</div>
    ${footer ? html`<div class="mdl-f">${footer}</div>` : null}
  </div></div>`;
}
function Kpi({l, v, d, cls, hero}){ return html`<div class=${'kpi'+(hero?' hero':'')}><div class="l">${l}</div><div class="v">${v}</div>${d ? html`<div class=${'d '+(cls||'')}>${d}</div>` : null}</div>`; }
function Empty({t, children}){ return html`<div class="empty"><b>${t}</b>${children}</div>`; }
function SearchBox({value, onInput, placeholder, id}){ return html`<div class="searchbox grow">${I('search')}<input type="search" id=${id} placeholder=${placeholder} value=${value} onInput=${e=>onInput(e.target.value)}/></div>`; }
function delta(cur, prev, label, upGood=true){
  if (!(prev>0)) return {d: cur>0? 'sem base no '+label : '—', cls:''};
  const p=(cur-prev)/prev*100; const s=(p>=0?'+':'')+Math.round(p)+'% vs '+label;
  return {d:s, cls: Math.abs(p)<0.5? '' : ((p>0)===upGood ? 'up':'down')};
}
function useWidth(){
  const ref=useRef(null); const [w,setW]=useState(640);
  useEffect(()=>{ const el=ref.current; if(!el||typeof ResizeObserver==='undefined') return; const ro=new ResizeObserver(es=>{ const cw=Math.floor(es[0].contentRect.width); if(cw>0) setW(cw); }); ro.observe(el); return ()=>ro.disconnect(); },[]);
  return [ref,w];
}
function niceTicks(max, n=4){
  if (!(max>0)) return [0,1];
  const raw=max/n, p=Math.pow(10,Math.floor(Math.log10(raw))), m=raw/p;
  const step=(m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*p; const top=Math.ceil(max/step-1e-9)*step; const out=[];
  for (let v=0; v<=top+step*1e-6; v+=step) out.push(+v.toFixed(6));
  return out;
}
function roundTop(x,y,w,h,r){ if(h<=0) return ''; r=Math.max(0,Math.min(r,h,w/2)); return `M${x},${y+h}V${y+r}Q${x},${y} ${x+r},${y}H${x+w-r}Q${x+w},${y} ${x+w},${y+r}V${y+h}Z`; }
function ColChart({buckets, series, fmtTick=brlK, fmtVal=brl, height=230, label}){
  const [ref,w]=useWidth(); const [hi,setHi]=useState(-1);
  const n=buckets.length||1; const padL=58, padR=8, padT=10, padB=26; const iw=Math.max(40,w-padL-padR), ih=height-padT-padB;
  const tot=b=>series.reduce((s,se)=>s+(b[se.key]||0),0);
  const ticks=niceTicks(Math.max(0,...buckets.map(tot))); const top=ticks[ticks.length-1]||1;
  const band=iw/n, bw=Math.max(3,Math.min(24,band*0.62)); const y=v=>padT+ih-(v/top)*ih;
  const every=Math.max(1,Math.ceil(n/Math.max(1,Math.floor(iw/34))));
  return html`<div class="chart" ref=${ref}>
    <svg width=${w} height=${height} role="img" aria-label=${label||'Gráfico'}>
      ${ticks.map(t=>html`<g key=${'t'+t}><line class="grid" x1=${padL} x2=${w-padR} y1=${y(t)} y2=${y(t)}/><text class="tick" x=${padL-8} y=${y(t)+4} text-anchor="end">${fmtTick(t)}</text></g>`)}
      ${hi>=0 ? html`<rect class="hl" x=${padL+band*hi} y=${padT} width=${band} height=${ih} rx="4"/>` : null}
      ${buckets.map((b,i)=>{
        const cx=padL+band*i+band/2; let acc=0; const segs=[];
        series.forEach(se=>{ const v=b[se.key]||0; if(v>0){ segs.push({se,y0:y(acc),y1:y(acc+v)}); acc+=v; } });
        return html`<g key=${'b'+i}>
          ${segs.map((s,j)=>{ const gap=j>0?2:0; const h=Math.max(0,s.y0-s.y1-gap); const x=cx-bw/2; const last=j===segs.length-1;
            return last ? html`<path d=${roundTop(x,s.y1,bw,h,4)} style=${{fill:s.se.color}}/>` : html`<rect x=${x} y=${s.y1} width=${bw} height=${h} style=${{fill:s.se.color}}/>`; })}
          ${i%every===0 ? html`<text class="tick" x=${cx} y=${height-8} text-anchor="middle">${b.label}</text>` : null}
          <rect x=${padL+band*i} y=${padT} width=${band} height=${ih} fill="transparent" onMouseEnter=${()=>setHi(i)} onMouseLeave=${()=>setHi(-1)} onClick=${()=>setHi(i)}/>
        </g>`; })}
      <line class="axis" x1=${padL} x2=${w-padR} y1=${y(0)} y2=${y(0)}/>
    </svg>
    ${hi>=0 && buckets[hi] ? html`<div class="tip" style=${{left:Math.max(0,Math.min(w-180,padL+band*hi+band/2-90))+'px', top:'0px'}}>
      <b>${buckets[hi].full||buckets[hi].label}</b>
      ${series.map(se=>html`<div class="tip-r"><i style=${{background:se.color}}></i>${se.label}<span>${fmtVal(buckets[hi][se.key]||0)}</span></div>`)}
      ${series.length>1 ? html`<div class="tip-r tot">Total<span>${fmtVal(tot(buckets[hi]))}</span></div>` : null}
      ${buckets[hi].extra ? html`<div class="tip-r">${buckets[hi].extra}</div>` : null}
    </div>` : null}
  </div>`;
}
function HBars({rows, fmt=brl}){
  const tot=soma(rows,r=>r.v); const max=Math.max(1,...rows.map(r=>r.v));
  return html`<div class="hbars">${rows.map(r=>html`<div class="hb"><span class="hb-l">${r.label}</span><div class="hb-t"><div class="hb-f" style=${{width:(r.v/max*100)+'%'}}></div></div><span class="hb-v">${fmt(r.v)}</span><span class="hb-p">${pct(r.v,tot)}</span></div>`)}</div>`;
}
function MixBar({a, b, la='Pronta entrega', lb='Encomenda', fmt=brl}){
  const t=a+b;
  return html`<div class="stack gap8">
    <div class="split" role="img" aria-label=${`${la} ${pct(a,t)}, ${lb} ${pct(b,t)}`}>${t>0 ? html`<div style=${{width:(a/t*100)+'%',background:'var(--s1)'}}></div><div style=${{width:(b/t*100)+'%',background:'var(--s2)'}}></div>` : html`<div style=${{width:'100%',background:'var(--sunk)'}}></div>`}</div>
    <div class="legend"><span><i style=${{background:'var(--s1)'}}></i>${la}: <b>${pct(a,t)}</b> · ${fmt(a)}</span><span><i style=${{background:'var(--s2)'}}></i>${lb}: <b>${pct(b,t)}</b> · ${fmt(b)}</span></div>
  </div>`;
}
function PeriodoPicker({p, set}){
  const anos=[]; const y0=+hoje().slice(0,4); for (let y=y0; y>=y0-5; y--) anos.push(String(y));
  return html`<div class="row gap8 wrap">
    <div class="seg" role="group" aria-label="Período">${[['dia','Dia'],['mes','Mês'],['ano','Ano']].map(([g,l])=>html`<button class=${p.gran===g?'on':''} onClick=${()=>set({gran:g,ref:refPadrao(g)})}>${l}</button>`)}</div>
    <button class="icon-btn" aria-label="Período anterior" onClick=${()=>set({...p,ref:shiftRef(p,-1)})}>${I('left')}</button>
    ${p.gran==='dia' ? html`<input type="date" id="per-dia" class="inline-input" value=${p.ref} onInput=${e=>e.target.value&&set({...p,ref:e.target.value})}/>` : null}
    ${p.gran==='mes' ? html`<input type="month" id="per-mes" class="inline-input" value=${p.ref} onInput=${e=>e.target.value&&set({...p,ref:e.target.value})}/>` : null}
    ${p.gran==='ano' ? html`<select id="per-ano" class="inline-input" value=${p.ref} onChange=${e=>set({...p,ref:e.target.value})}>${anos.map(a=>html`<option value=${a}>${a}</option>`)}</select>` : null}
    <button class="icon-btn" aria-label="Próximo período" onClick=${()=>set({...p,ref:shiftRef(p,1)})}>${I('right')}</button>
  </div>`;
}
function Confirm({msg, ok, cancel, okLabel='Confirmar', children}){
  return html`<div class="confirm"><span class="grow">${msg}</span>${children}<button class="btn sm" onClick=${cancel}>Voltar</button><button class="btn sm dangerfill" onClick=${ok}>${okLabel}</button></div>`;
}

/* ================= aluno: busca e cadastro ================= */
function AlunoPicker({onPick, placeholder='Buscar aluno, responsável, turma ou matrícula'}){
  const [q,setQ]=useState(''); const [open,setOpen]=useState(false);
  const res=useMemo(()=>{ const n=norm(q); if(!n) return []; return CTX.data.alunos.filter(a=>a.ativo!==false && (norm(a.nome).includes(n)||norm(a.responsavel).includes(n)||norm((a.serie||'')+' '+(a.turma||'')).includes(n)||String(a.matricula||'')===q.trim())).sort(byNome).slice(0,8); },[q, CTX.ver]);
  return html`<div class="picker">
    <div class="searchbox">${I('search')}<input type="search" id="aluno-busca" placeholder=${placeholder} value=${q} autocomplete="off" onInput=${e=>{ setQ(e.target.value); setOpen(true); }} onFocus=${()=>setOpen(true)} onBlur=${()=>setTimeout(()=>setOpen(false),180)}/></div>
    ${open && q.trim() ? html`<div class="picker-list">
      ${res.map(a=>html`<button class="picker-it" onMouseDown=${e=>e.preventDefault()} onClick=${()=>{ onPick(a); setQ(''); setOpen(false); }}><b>${a.nome}</b><span>${[a.serie,a.turma&&'turma '+a.turma].filter(Boolean).join(' · ')}${a.responsavel?' · Resp.: '+a.responsavel:''}</span></button>`)}
      ${!res.length ? html`<div class="picker-empty">Nenhum aluno com esse nome na base.</div>` : null}
      <button class="picker-it add" onMouseDown=${e=>e.preventDefault()} onClick=${()=>{ onPick({novo:true,nome:q.trim()}); setQ(''); setOpen(false); }}>+ Cadastrar “${q.trim()}” como novo aluno</button>
    </div>` : null}
  </div>`;
}
function AlunoForm({f, set}){
  const series=[...new Set([...SERIES_SUG, ...CTX.data.alunos.map(a=>a.serie).filter(Boolean)])];
  const up=(k,v)=>set({...f,[k]:v});
  return html`<div class="stack gap12">
    <div class="fld"><label for="al-nome">Nome do aluno</label><input id="al-nome" value=${f.nome||''} onInput=${e=>up('nome',e.target.value)}/></div>
    <div class="frow">
      <div class="fld"><label for="al-serie">Série / ano</label><input id="al-serie" list="dl-series" value=${f.serie||''} onInput=${e=>up('serie',e.target.value)}/><datalist id="dl-series">${series.map(s=>html`<option value=${s}/>`)}</datalist></div>
      <div class="fld"><label for="al-turma">Turma</label><input id="al-turma" value=${f.turma||''} onInput=${e=>up('turma',e.target.value)}/></div>
      <div class="fld"><label for="al-mat">Matrícula</label><input id="al-mat" value=${f.matricula||''} onInput=${e=>up('matricula',e.target.value)}/></div>
    </div>
    <div class="frow">
      <div class="fld"><label for="al-resp">Responsável</label><input id="al-resp" value=${f.responsavel||''} onInput=${e=>up('responsavel',e.target.value)}/></div>
      <div class="fld"><label for="al-tel">Telefone / WhatsApp</label><input id="al-tel" type="tel" value=${f.telefone||''} onInput=${e=>up('telefone',e.target.value)}/></div>
      <div class="fld"><label for="al-email">E-mail</label><input id="al-email" type="email" value=${f.email||''} onInput=${e=>up('email',e.target.value)}/></div>
    </div>
  </div>`;
}
async function salvarAluno(f){
  if (!(f.nome||'').trim()) { toast('Informe o nome do aluno.','erro'); return null; }
  const id=f.id||novoIdAluno(); const o={nome:f.nome.trim(), serie:(f.serie||'').trim(), turma:(f.turma||'').trim(), matricula:(f.matricula||'').trim(), responsavel:(f.responsavel||'').trim(), telefone:(f.telefone||'').trim(), email:(f.email||'').trim(), ativo:f.ativo!==false, atualizadoEm:agoraISO(), criadoEm:f.criadoEm||agoraISO()};
  const ok=await salvar(()=>dbSet('alunos',id,o),'Aluno salvo'); return ok? {...o,id} : null;
}
function NovoAlunoModal({inicial, onClose, onSaved}){
  const [f,setF]=useState({nome:inicial||''}); const [busy,setBusy]=useState(false);
  return html`<${Modal} title="Cadastrar aluno" onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${async()=>{ setBusy(true); const a=await salvarAluno(f); setBusy(false); if(a) onSaved(a); }}>Salvar aluno</button>`}>
    <${AlunoForm} f=${f} set=${setF}/>
  <//>`;
}
function vendasDoAluno(id){ return CTX.data.vendas.filter(v=>v.alunoId===id).sort((a,b)=>(b.data||'').localeCompare(a.data||'')); }
function resumoItens(v, max=3){ const its=ativos(v); const s=its.slice(0,max).map(i=>`${i.nome} ${tamLabel(i.tamanho)}${i.qtd>1?' ×'+i.qtd:''}`).join(', '); return its.length>max? s+` e mais ${its.length-max}` : s; }

/* ================= recibo (visualização) ================= */
function ReciboView({v}){
  const esc=CTX.data.config.escola;
  return html`<div class="paper">
    <div class="ph"><div><b>${esc.nome}</b><div class="small" style="color:#5b6270">${[esc.cnpj&&'CNPJ '+esc.cnpj, esc.telefone, esc.email].filter(Boolean).join(' · ')}</div></div>
      <div><div class="rn">Recibo nº ${nVenda(v.numero)}</div><div class="small" style="text-align:right;color:#5b6270">${fDataHora(v.data)}</div></div></div>
    <div class="grid-k small">
      <div><span class="k">Aluno:</span> <b>${v.aluno?.nome}</b></div><div><span class="k">Série/turma:</span> ${[v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' · ')||'—'}</div>
      <div><span class="k">Responsável:</span> ${v.aluno?.responsavel||'—'}</div><div><span class="k">Canal:</span> ${v.canal||'Presencial'}</div>
    </div>
    <table><thead><tr><th>Produto</th><th>Tam.</th><th style="text-align:right">Qtd</th><th style="text-align:right">Unit.</th><th style="text-align:right">Total</th><th>Situação</th></tr></thead>
      <tbody>${(v.itens||[]).map(i=>html`<tr style=${i.status==='cancelado'?'color:#999;text-decoration:line-through':''}><td>${i.nome}</td><td>${tamLabel(i.tamanho)}</td><td style="text-align:right">${i.qtd}</td><td style="text-align:right">${brl(i.preco)}</td><td style="text-align:right">${brl(i.qtd*i.preco)}</td><td>${i.status==='aguardando'?'Encomenda':i.status==='chegou'?'Separado':i.status==='cancelado'?'Cancelado':'Entregue'}</td></tr>`)}</tbody></table>
    <div class="stack gap4" style="align-items:flex-end;font-variant-numeric:tabular-nums">
      <div class="tt"><span>Subtotal</span><span>${brl(subV(v))}</span></div>
      ${+v.desconto ? html`<div class="tt"><span>Desconto</span><span>- ${brl(v.desconto)}</span></div>` : null}
      <div class="tt" style="font-weight:700;font-size:15px"><span>Total</span><span>${brl(totV(v))}</span></div>
      <div class="tt"><span>Pago</span><span>${brl(pagoV(v))}</span></div>
      <div class="tt" style="font-weight:700"><span>Saldo a pagar</span><span>${brl(saldoV(v))}</span></div>
    </div>
    ${(v.pagamentos||[]).length ? html`<div class="small" style="margin-top:8px;color:#5b6270">Pagamentos: ${v.pagamentos.map(p=>`${fDataC(p.data)} ${p.forma}${p.parcelas>1?' '+p.parcelas+'x':''} ${brl(p.valor)}`).join(' · ')}</div>` : null}
  </div>`;
}

function validarCupom(cod){
  const c=(cod||'').trim().toUpperCase(); if(!c) return {erro:'Digite o código do cupom.'};
  const cu=CTX.data.cupons.find(x=>(x.codigo||'').toUpperCase()===c); if(!cu) return {erro:'Cupom não encontrado.'};
  if (cu.ativo===false) return {erro:'Este cupom está desativado.'};
  if (cu.validade && hoje()>cu.validade) return {erro:'Este cupom venceu em '+fData(cu.validade)+'.'};
  if (cu.limite){ const usos=CTX.data.vendas.filter(v=>!v.cancelada&&v.cupom?.id===cu.id).length; if (usos>=+cu.limite) return {erro:'Este cupom já atingiu o limite de usos.'}; }
  return {cupom:cu};
}
/* ================= NOVA VENDA ================= */
function ViewVenda(){
  const {data, calc}=CTX;
  const [aluno,setAluno]=useState(null); const [novoAluno,setNovoAluno]=useState(null);
  const [canal,setCanalS]=useState('Presencial'); const [cart,setCart]=useState([]); const [desc,setDesc]=useState(''); const [cupomTxt,setCupomTxt]=useState(''); const [cupom,setCupom]=useState(null);
  const setCanal=c=>{ setCanalS(c); if (CANAL_DIGITAL(c)) setPag(p=>({...p,pronta:'pago',enc:'pago'})); };
  const [pag,setPag]=useState({pronta:'pago',enc:'retirada',sinal:'',forma:'PIX',parcelas:1});
  const [obs,setObs]=useState(''); const [busca,setBusca]=useState(''); const [cat,setCat]=useState(''); const [aberto,setAberto]=useState(null);
  const [busy,setBusy]=useState(false); const [feita,setFeita]=useState(null); const [verRec,setVerRec]=useState(false); const [cartOpen,setCartOpen]=useState(false);
  const prods=data.produtos.filter(p=>p.ativo!==false&&tamanhosVenda(p).length).sort(byNome);
  const cats=[...new Set(prods.map(p=>p.categoria).filter(Boolean))].sort();
  const lista=prods.filter(p=>(!cat||p.categoria===cat)&&(!busca||norm(p.nome).includes(norm(busca))));
  const livre=k=>(calc.est.get(k)||ZERO).livre;
  const usado=(k,ex)=>soma(cart.filter(l=>l.k===k&&l.tipo==='pronta'&&l.id!==ex),l=>l.qtd);
  const disp=(k,ex)=>livre(k)-usado(k,ex);
  function addItem(p,t){
    const k=sku(p.id,t.tam); const tipo=disp(k)>=1?'pronta':'encomenda';
    setCart(c=>{ const i=c.findIndex(l=>l.k===k&&l.tipo===tipo); if(i>=0){ const n=[...c]; n[i]={...n[i],qtd:n[i].qtd+1}; return n; } return [...c,{id:uid(),k,produtoId:p.id,nome:p.nome,categoria:p.categoria||'',tamanho:t.tam,qtd:1,preco:t.preco,custo:t.custo,tipo}]; });
  }
  function setQtd(l,q){
    if (q<1) return setCart(c=>c.filter(x=>x.id!==l.id));
    if (l.tipo==='pronta' && q>l.qtd && disp(l.k,l.id)<q){
      const max=Math.max(0,disp(l.k,l.id)); const resto=q-max;
      setCart(c=>{ let n=c.map(x=>x.id===l.id?{...x,qtd:max}:x).filter(x=>x.qtd>0); const j=n.findIndex(x=>x.k===l.k&&x.tipo==='encomenda'); if(j>=0) n[j]={...n[j],qtd:n[j].qtd+resto}; else n.push({...l,id:uid(),qtd:resto,tipo:'encomenda'}); return n; });
      return toast(`Só há ${max} em estoque. ${resto} un. foi para encomenda.`,'aviso');
    }
    setCart(c=>c.map(x=>x.id===l.id?{...x,qtd:q}:x));
  }
  function setTipo(l,tipo){ if (tipo==='pronta' && disp(l.k,l.id)<l.qtd) return toast('Estoque insuficiente para pronta entrega.','aviso'); setCart(c=>c.map(x=>x.id===l.id?{...x,tipo}:x)); }
  const subP=r2(soma(cart.filter(l=>l.tipo==='pronta'),l=>l.qtd*l.preco)), subE=r2(soma(cart.filter(l=>l.tipo==='encomenda'),l=>l.qtd*l.preco));
  const sub=r2(subP+subE); const baseCupom=cupom? (cupom.produtoId? r2(soma(cart.filter(l=>l.produtoId===cupom.produtoId),l=>l.qtd*l.preco)) : sub) : 0; const descCupom=cupom? r2(Math.min(baseCupom, cupom.tipo==='pct'? baseCupom*(+cupom.valor||0)/100 : (+cupom.valor||0))) : 0; const descN=r2(Math.min(sub,Math.max(0,parseNum(desc))+descCupom)); const total=r2(sub-descN); const f=sub>0?total/sub:1;
  function aplicarCupom(){ const c=validarCupom(cupomTxt); if (c.erro) return toast(c.erro,'erro'); setCupom(c.cupom); setCupomTxt(''); const rest=c.cupom.limite? +c.cupom.limite-CTX.data.vendas.filter(v=>!v.cancelada&&v.cupom?.id===c.cupom.id).length-1 : null; toast('Cupom '+c.cupom.codigo+' aplicado'+(rest!==null?` · restam ${rest} uso(s) depois desta venda`:'')); }
  let agora=0; if (subP>0&&pag.pronta==='pago') agora+=subP*f; if (subE>0){ if(pag.enc==='pago') agora+=subE*f; else if(pag.enc==='sinal') agora+=parseNum(pag.sinal); }
  agora=r2(Math.min(agora,total)); const depois=r2(total-agora);
  async function registrar(){
    if (!aluno || !(aluno.nome||'').trim()) return toast('Escolha o aluno antes de registrar.','erro');
    if (!cart.length) return toast('Adicione pelo menos um produto.','erro');
    if (agora>0 && !pag.forma) return toast('Escolha a forma de pagamento.','erro');
    const cOk=cupom? validarCupom(cupom.codigo) : null; if (cOk?.erro){ setCupom(null); return toast('Cupom retirado: '+cOk.erro,'erro'); }
    setBusy(true);
    let numero; try{ numero=await proximoNumero('venda'); }catch(e){ setBusy(false); return toast(msgErro(e),'erro'); } const now=agoraISO(); const id=uid();
    const v={numero, data:now, alunoId:aluno.id||null, aluno:{nome:aluno.nome.trim(),serie:aluno.serie||'',turma:aluno.turma||'',responsavel:aluno.responsavel||'',telefone:aluno.telefone||''}, canal, vendedorId:S.me.id||null, cupom: cupom? {id:cupom.id,codigo:cupom.codigo,desconto:descCupom,banca:cupom.banca||''} : null, envio: CANAL_DIGITAL(canal)? {enviado:false} : null, sophia:{lancado:false,titulo:''},
      itens:cart.map(l=>({id:l.id,produtoId:l.produtoId,nome:l.nome,categoria:l.categoria,tamanho:l.tamanho,qtd:l.qtd,preco:l.preco,custo:l.custo??null,tipo:l.tipo,status:l.tipo==='pronta'?'entregue':'aguardando',chegouEm:null,entregueEm:l.tipo==='pronta'?now:null})),
      desconto:descN, pagamentos: agora>0?[{id:uid(),valor:agora,forma:pag.forma,parcelas:pag.forma==='Cartão de crédito'?(+pag.parcelas||1):1,data:hoje(),em:now,por:S.me.id||null}]:[],
      obs:obs.trim(), cancelada:false, criadoEm:now, atualizadoEm:now, log:[{em:now,por:S.me.id||null,acao:'Venda registrada'}]};
    const ok=await salvar(()=>dbSet('vendas',id,v)); setBusy(false);
    if (ok){ setCartOpen(false); setFeita({...v,id}); toast(`Venda nº ${nVenda(numero)} registrada`); }
  }
  function nova(){ setCupom(null); setCupomTxt(''); setAluno(null); setCart([]); setDesc(''); setObs(''); setPag({pronta:'pago',enc:'retirada',sinal:'',forma:'PIX',parcelas:1}); setFeita(null); setCanal('Presencial'); setAberto(null); }
  const hist=aluno?.id ? vendasDoAluno(aluno.id).filter(v=>!v.cancelada) : [];
  const saldoAluno=r2(soma(hist,v=>saldoV(v)));

  if (feita) return html`<div>
    <div class="pagehead"><div><h1>Venda registrada</h1><p class="sub">Nº ${nVenda(feita.numero)} · ${feita.aluno.nome} · ${brl(totV(feita))}</p></div></div>
    <div class="grid2">
      <div class="card done">
        <div class="ok-mark">${I('check')}</div>
        <div><b style="font-size:17px">Pedido nº ${nVenda(feita.numero)} salvo</b>
          <p class="ink2" style="margin-top:4px">${ativos(feita).some(i=>i.tipo==='encomenda') ? 'Os itens de encomenda já aparecem em Encomendas e entram na sugestão de compra ao fornecedor.' : 'Itens entregues e estoque atualizado.'}</p></div>
        <div class="row gap8 wrap">${Pill(pagInfo(feita))}${ativos(feita).some(i=>i.tipo==='encomenda')?Pill(['Com encomenda','warn']):null}</div>
        <div class="row gap8 wrap">
          <button class="btn pri" onClick=${()=>cupomTermico(feita)}>${I('file')} Imprimir cupom 58 mm</button>
          <button class="btn" onClick=${()=>reciboPDF(feita)}>${I('download')} Recibo A4 (PDF)</button>
          <button class="btn" onClick=${()=>setVerRec(v=>!v)}>${I('eye')} ${verRec?'Ocultar':'Ver'} recibo</button>
          <button class="btn" onClick=${nova}>${I('plus')} Nova venda</button>
        </div>
        <p class="small muted">O recibo em PDF sai em duas vias (responsável e secretaria) numa folha A4. Abra o arquivo e imprima.</p>
      </div>
      ${verRec ? html`<${ReciboView} v=${feita}/>` : null}
    </div>
  </div>`;

  return html`<div>
    <div class="pagehead"><div><h1>Nova venda</h1><p class="sub">Com estoque, o item sai na hora como pronta entrega. Sem estoque, vira encomenda e entra na sugestão de compra.</p></div></div>
    ${novoAluno!==null ? html`<${NovoAlunoModal} inicial=${novoAluno} onClose=${()=>setNovoAluno(null)} onSaved=${a=>{ setAluno(a); setNovoAluno(null); }}/>` : null}
    <div class="pdv">
      <div>
        <div class="step">
          <div class="step-h"><span class="num">1</span><h3>Aluno</h3>
            <div class="right row gap8"><span class="small muted">Canal</span><select id="venda-canal" class="sm inline-input" value=${canal} onChange=${e=>setCanal(e.target.value)}>${CANAIS.map(c=>html`<option value=${c}>${c}</option>`)}</select></div></div>
          ${!aluno ? html`<div class="stack gap8">
              <${AlunoPicker} onPick=${a=>a.novo?setNovoAluno(a.nome):setAluno(a)}/>
              <div class="row gap8 wrap small muted"><span>${data.alunos.length ? num(data.alunos.length)+' alunos na base.' : 'A base de alunos está vazia. Importe a planilha em Alunos.'}</span>
                <button class="btn ghost sm" onClick=${()=>setAluno({avulso:true,nome:'',serie:'',turma:'',responsavel:'',telefone:''})}>Venda sem cadastro</button></div>
            </div>`
          : aluno.avulso ? html`<div class="card pad stack gap12">
              <div class="row"><b>Venda sem cadastro</b><button class="btn ghost sm right" onClick=${()=>setAluno(null)}>Buscar na base</button></div>
              <div class="frow">
                <div class="fld"><label for="av-nome">Nome do aluno</label><input id="av-nome" value=${aluno.nome} onInput=${e=>setAluno({...aluno,nome:e.target.value})}/></div>
                <div class="fld"><label for="av-serie">Série</label><input id="av-serie" value=${aluno.serie} onInput=${e=>setAluno({...aluno,serie:e.target.value})}/></div>
              </div>
              <div class="frow">
                <div class="fld"><label for="av-resp">Responsável</label><input id="av-resp" value=${aluno.responsavel} onInput=${e=>setAluno({...aluno,responsavel:e.target.value})}/></div>
                <div class="fld"><label for="av-tel">Telefone</label><input id="av-tel" type="tel" value=${aluno.telefone} onInput=${e=>setAluno({...aluno,telefone:e.target.value})}/></div>
              </div>
            </div>`
          : html`<div class="card alunocard">
              <div class="grow">
                <div class="nm">${aluno.nome}</div>
                <div class="ink2 small">${[aluno.serie,aluno.turma&&'turma '+aluno.turma].filter(Boolean).join(' · ')||'Sem série'}${aluno.responsavel?' · Resp.: '+aluno.responsavel:''}${aluno.telefone?' · '+aluno.telefone:''}</div>
                ${hist.length ? html`<div class="hist-mini">
                    <div class="b" style="color:var(--ink)">Histórico: ${hist.length} compra${hist.length>1?'s':''} · ${brl(soma(hist,v=>totV(v)))}</div>
                    ${hist.slice(0,3).map(v=>html`<div>${fData(v.data)} · nº ${nVenda(v.numero)} · ${resumoItens(v)}</div>`)}
                  </div>` : html`<div class="small muted" style="margin-top:6px">Primeira compra deste aluno.</div>`}
                ${saldoAluno>0 ? html`<div style="margin-top:8px">${Pill(['Tem '+brl(saldoAluno)+' em aberto','bad'])}</div>` : null}
              </div>
              <button class="btn sm" onClick=${()=>setAluno(null)}>Trocar aluno</button>
            </div>`}
        </div>
        <div class="step">
          <div class="step-h"><span class="num">2</span><h3>Produtos</h3></div>
          <div class="row gap8 wrap"><${SearchBox} id="prod-busca" value=${busca} onInput=${setBusca} placeholder="Buscar produto"/></div>
          <div class="chips"><button class=${'chip'+(!cat?' on':'')} onClick=${()=>setCat('')}>Todos</button>${cats.map(c=>html`<button class=${'chip'+(cat===c?' on':'')} onClick=${()=>setCat(c)}>${c}</button>`)}</div>
          ${!prods.length ? html`<${Empty} t="Nenhum produto cadastrado">A direção cadastra produtos e preços em Cadastros.<//>` :
          html`<div class="prods">${lista.map(p=>{
            const tams=tamanhosVenda(p); const totL=soma(tams,t=>Math.max(0,disp(sku(p.id,t.tam)))); const open=aberto===p.id;
            return html`<div class=${'prow'+(open?' open':'')} key=${p.id}>
              <button class="prow-h" aria-expanded=${open} onClick=${()=>setAberto(open?null:p.id)}>
                <span class="row gap8"><${UIco} nome=${p.nome}/><span><span class="prow-n">${p.nome}</span><br/><span class="prow-c">${p.categoria||''}</span></span></span>
                <span class="prow-p">${faixaPreco(p)}</span>
                <span class=${'prow-s '+(totL>0?'ok':'none')}>${totL>0? totL+' em estoque':'Sem estoque'}</span>
              </button>
              ${open ? html`<div class="sizes">${tams.map(t=>{ const l=disp(sku(p.id,t.tam)); return html`<button class=${'size'+(l>0?'':' enc')} onClick=${()=>addItem(p,t)} aria-label=${`Adicionar ${p.nome} tamanho ${tamLabel(t.tam)}`}><b>${tamLabel(t.tam)}</b><small>${l>0? l+' em estoque' : 'encomenda'}</small><em>${brl(t.preco)}</em></button>`; })}</div>` : null}
            </div>`; })}
            ${!lista.length ? html`<div class="pad muted">Nenhum produto encontrado.</div>` : null}
          </div>`}
        </div>
      </div>
      ${cart.length ? html`<button class="cart-fab" onClick=${()=>setCartOpen(true)}><span>Ver pedido · ${soma(cart,l=>l.qtd)} peça(s)</span><span>${brl(total)}</span></button>` : null}
      <aside class=${'card cart'+(cartOpen?' open':'')} id="pdv-cart">
        <div class="cart-h"><button class="btn ghost sm cart-close" onClick=${()=>setCartOpen(false)}>${I('left','ic sm')} Produtos</button><h3>Pedido</h3><span class="small muted">${cart.length? soma(cart,l=>l.qtd)+' peça(s)' : ''}</span></div>
        <div class="cart-body">
          ${!cart.length ? html`<p class="muted small">Toque num produto e escolha o tamanho para adicionar.</p>` : cart.map(l=>{ const okP=disp(l.k,l.id)>=l.qtd; return html`<div class="cl" key=${l.id}>
            <div><div class="nm">${l.nome}</div><div class="small muted">${brl(l.preco)} cada</div></div>
            <div class="b nowrap n">${brl(l.qtd*l.preco)}</div>
            <div class="meta"><${Tam} t=${l.tamanho}/>
              <div class="stepper"><button aria-label="Diminuir" onClick=${()=>setQtd(l,l.qtd-1)}>${I('minus','ic sm')}</button><span>${l.qtd}</span><button aria-label="Aumentar" onClick=${()=>setQtd(l,l.qtd+1)}>${I('plus','ic sm')}</button></div>
              <div class="seg sm"><button class=${l.tipo==='pronta'?'on':''} disabled=${!okP&&l.tipo!=='pronta'} onClick=${()=>setTipo(l,'pronta')}>Pronta</button><button class=${l.tipo==='encomenda'?'on':''} onClick=${()=>setTipo(l,'encomenda')}>Encomenda</button></div>
              <button class="icon-btn right" aria-label="Remover" onClick=${()=>setCart(c=>c.filter(x=>x.id!==l.id))}>${I('trash','ic sm')}</button>
            </div>
          </div>`; })}
        </div>
        ${cart.length ? html`
          <div class="totals">
            ${subP>0 ? html`<div class="tr small"><span>Pronta entrega</span><span>${brl(subP)}</span></div>` : null}
            ${subE>0 ? html`<div class="tr small"><span>Encomenda</span><span>${brl(subE)}</span></div>` : null}
            <div class="tr small"><span>Desconto manual (R$)</span><input id="venda-desc" class="sm num" style="width:100px" inputmode="decimal" value=${desc} placeholder="0,00" onInput=${e=>setDesc(e.target.value)}/></div>
            ${cupom ? html`<div class="tr small"><span>Cupom <b>${cupom.codigo}</b>${cupom.produtoId?html` <span class="muted">(só ${CTX.calc.prodMap.get(cupom.produtoId)?.nome||'produto'})</span>`:null} <button class="btn ghost sm" onClick=${()=>setCupom(null)}>remover</button></span><span>- ${brl(descCupom)}</span></div>`
              : html`<div class="tr small"><span>Cupom</span><span class="row gap4"><input id="venda-cupom" class="sm" style="width:120px;text-transform:uppercase" placeholder="CÓDIGO" value=${cupomTxt} onInput=${e=>setCupomTxt(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&aplicarCupom()}/><button class="btn sm" onClick=${aplicarCupom}>Aplicar</button></span></div>`}
            <div class="tr big"><span>Total</span><span>${brl(total)}</span></div>
          </div>
          <div class="paybox">
            ${subP>0 ? html`<div class="payline"><div class="top"><span>Pronta entrega</span><span class="n">${brl(subP*f)}</span></div>
              <div class="seg sm"><button class=${pag.pronta==='pago'?'on':''} onClick=${()=>setPag({...pag,pronta:'pago'})}>Pago agora</button><button class=${pag.pronta==='pendente'?'on':''} onClick=${()=>setPag({...pag,pronta:'pendente'})}>Fica pendente</button></div></div>` : null}
            ${subE>0 ? html`<div class="payline"><div class="top"><span>Encomenda já foi paga?</span><span class="n">${brl(subE*f)}</span></div>
              <div class="seg sm"><button class=${pag.enc==='pago'?'on':''} onClick=${()=>setPag({...pag,enc:'pago'})}>Sim, paga</button><button class=${pag.enc==='retirada'?'on':''} onClick=${()=>setPag({...pag,enc:'retirada'})}>Não, paga na retirada</button><button class=${pag.enc==='sinal'?'on':''} onClick=${()=>setPag({...pag,enc:'sinal'})}>Sinal</button></div>
              ${pag.enc==='sinal' ? html`<div class="row gap8"><span class="small muted">Valor do sinal</span><input id="venda-sinal" class="sm num" style="width:110px" inputmode="decimal" placeholder="0,00" value=${pag.sinal} onInput=${e=>setPag({...pag,sinal:e.target.value})}/></div>` : null}
            </div>` : null}
            ${agora>0 ? html`<div class="frow">
              <div class="fld"><label for="venda-forma">Forma de pagamento</label><select id="venda-forma" value=${pag.forma} onChange=${e=>setPag({...pag,forma:e.target.value})}>${FORMAS.map(x=>html`<option value=${x}>${x}</option>`)}</select></div>
              ${pag.forma==='Cartão de crédito' ? html`<div class="fld"><label for="venda-parc">Parcelas</label><select id="venda-parc" value=${pag.parcelas} onChange=${e=>setPag({...pag,parcelas:+e.target.value})}>${Array.from({length:+CTX.data.config.maxParcelas||6},(_,k)=>k+1).map(n=>html`<option value=${n}>${n}x</option>`)}</select></div>` : null}
            </div>` : null}
            <div class="totals" style="margin:0 -16px -14px;border-radius:0">
              <div class="tr"><span>Recebido agora</span><b>${brl(agora)}</b></div>
              <div class="tr"><span>Fica a receber</span><b style=${depois>0?'color:var(--bad)':''}>${brl(depois)}</b></div>
            </div>
          </div>
          <div class="cart-foot">
            <div class="fld"><label for="venda-obs">Observação (opcional)</label><input id="venda-obs" value=${obs} onInput=${e=>setObs(e.target.value)} placeholder="Ex.: troca combinada, entregar ao irmão"/></div>
            <button class="btn pri lg block" disabled=${busy} onClick=${registrar}>${busy?'Salvando…':'Registrar venda'}</button>
            <button class="btn ghost sm" onClick=${()=>setCart([])}>Limpar pedido</button>
          </div>` : null}
      </aside>
    </div>
  </div>`;
}

/* ================= ENCOMENDAS ================= */
function EntregaModal({v, onClose}){
  const prontos=(v.itens||[]).filter(i=>i.status==='chegou');
  const [sel,setSel]=useState(prontos.map(i=>i.id)); const saldo=saldoV(v);
  const [valor,setValor]=useState(saldo>0?fmtIn(saldo.toFixed(2)):''); const [forma,setForma]=useState('PIX'); const [busy,setBusy]=useState(false);
  async function ok(){
    if (!sel.length) return toast('Marque ao menos um item.','erro');
    setBusy(true); const now=agoraISO(); const val=r2(parseNum(valor));
    const itens=clone(v.itens).map(i=>sel.includes(i.id)?{...i,status:'entregue',entregueEm:now}:i);
    const pagamentos=[...(v.pagamentos||[])]; if (val>0) pagamentos.push({id:uid(),valor:val,forma,parcelas:1,data:hoje(),em:now,por:S.me.id||null});
    const r=await salvar(()=>dbUpdate('vendas',v.id,{itens,pagamentos,atualizadoEm:now,log:[...(v.log||[]),{em:now,por:S.me.id||null,acao:`Entregue ao responsável: ${sel.length} item(ns)${val>0?' · recebido '+brl(val):''}`}]}),'Entrega registrada');
    setBusy(false); if (r) onClose();
  }
  return html`<${Modal} title=${'Entregar encomenda · nº '+nVenda(v.numero)} onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${ok}>Confirmar entrega</button>`}>
    <div><b>${v.aluno?.nome}</b> <span class="muted">· ${[v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' · ')}</span></div>
    <div class="stack gap8">${prontos.map(i=>html`<label class="check"><input type="checkbox" checked=${sel.includes(i.id)} onChange=${e=>setSel(s=>e.target.checked?[...s,i.id]:s.filter(x=>x!==i.id))}/> ${i.nome} <${Tam} t=${i.tamanho}/> ${i.qtd>1?'× '+i.qtd:''}</label>`)}</div>
    ${saldo>0 ? html`<div class="note"><b>Esta venda tem ${brl(saldo)} a pagar.</b> Registre o valor recebido agora (deixe 0 se o pagamento continuar pendente).</div>
      <div class="frow"><div class="fld"><label for="ent-valor">Valor recebido</label><input id="ent-valor" class="num" inputmode="decimal" value=${valor} onInput=${e=>setValor(e.target.value)}/></div>
      <div class="fld"><label for="ent-forma">Forma</label><select id="ent-forma" value=${forma} onChange=${e=>setForma(e.target.value)}>${FORMAS.map(x=>html`<option value=${x}>${x}</option>`)}</select></div></div>` : html`<div class="note">Venda já paga. Só confirme a entrega.</div>`}
  <//>`;
}
function MensagemChegadaModal({v, ids, onClose}){
  const w=msgChegada(v,ids); const e=emailChegada(v,ids); const wl=linkWhats(v.aluno?.telefone,w);
  return html`<${Modal} title="Mensagem: encomenda chegou" onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Fechar</button>`}>
    <p class="note">Nada é enviado pelo sistema. Copie a versão que for usar e envie pelo WhatsApp ou pelo seu e-mail.</p>
    <div class="stack gap6"><div class="row gap8 wrap"><b class="grow">WhatsApp (curta)</b><button class="btn sm" onClick=${()=>copiar(w,'Mensagem copiada')}>${I('copy','ic sm')} Copiar</button>${wl?html`<a class="btn sm" href=${wl} target="_blank" rel="noopener">${I('whats','ic sm')} Abrir WhatsApp</a>`:html`<span class="small muted">sem telefone</span>`}</div>
      <textarea id="msg-whats" readonly rows="5" style="width:100%">${w}</textarea></div>
    <div class="stack gap6" style="margin-top:14px"><div class="row gap8 wrap"><b class="grow">E-mail${e.para?html` <span class="small muted">· ${e.para}</span>`:null}</b><button class="btn sm" onClick=${()=>copiar(e.assunto,'Assunto copiado')}>Copiar assunto</button><button class="btn sm" onClick=${()=>copiar(e.corpo,'Texto copiado')}>${I('copy','ic sm')} Copiar texto</button></div>
      <input id="msg-assunto" readonly value=${e.assunto}/>
      <textarea id="msg-corpo" readonly rows="10" style="width:100%">${e.corpo}</textarea></div>
  <//>`;
}
function BotaoMensagem({v, ids, label, sm=true}){
  const [ab,setAb]=useState(false);
  return html`<button class=${'btn'+(sm?' sm':'')} title="Mensagem para o responsável" onClick=${e=>{ e.stopPropagation(); setAb(true); }}>${I('whats','ic sm')}${label?' '+label:''}</button>${ab?html`<${MensagemChegadaModal} v=${v} ids=${ids} onClose=${()=>setAb(false)}/>`:null}`;
}
function ViewEncomendas(){
  const {data, calc, params}=CTX; const H=hoje(); const prz=calc.prz;
  const [filtro,setFiltro]=useState(params.filtro||'abertas'); const [q,setQ]=useState(''); const [ent,setEnt]=useState(null); const [exc,setExc]=useState(null); const [busy,setBusy]=useState(false); const [lib,setLib]=useState(null);
  const rows=[];
  for (const v of data.vendas){ if (v.cancelada) continue; for (const it of v.itens||[]) if (it.tipo==='encomenda'&&it.status!=='cancelado') rows.push({v,it,dias:diffDias(v.data,it.entregueEm||H)}); }
  const cnt={abertas:rows.filter(r=>r.it.status!=='entregue').length, aguardando:rows.filter(r=>r.it.status==='aguardando').length, chegou:rows.filter(r=>r.it.status==='chegou').length, entregue:rows.filter(r=>r.it.status==='entregue').length};
  const nq=norm(q);
  const vis=rows.filter(r=>filtro==='abertas'?r.it.status!=='entregue':filtro==='todas'?true:r.it.status===filtro)
    .filter(r=>!nq||norm(r.v.aluno?.nome).includes(nq)||norm(r.it.nome).includes(nq)||String(r.v.numero).includes(q.trim())||norm(r.v.aluno?.responsavel).includes(nq))
    .sort((a,b)=> filtro==='entregue' ? (b.it.entregueEm||'').localeCompare(a.it.entregueEm||'') : (a.v.data||'').localeCompare(b.v.data||''));
  async function liberar(){ setBusy(true); const r=await alocarEncomendas(); setBusy(false); setLib(r); toast(r.length? `${soma(r,x=>x.ids.length)} encomenda(s) separada(s) para retirada` : 'Nada para liberar agora.'); }
  async function reservar(v,it){ const now=agoraISO(); const itens=clone(v.itens).map(i=>i.id===it.id?{...i,status:'chegou',chegouEm:now}:i); await salvar(()=>dbUpdate('vendas',v.id,{itens,atualizadoEm:now,log:[...(v.log||[]),{em:now,por:S.me.id||null,acao:`${it.nome} ${tamLabel(it.tamanho)} separado do estoque`}]}),'Item separado para retirada'); }
  async function desfazer(v,it){ const now=agoraISO(); const itens=clone(v.itens).map(i=>i.id===it.id?{...i,status:'aguardando',chegouEm:null}:i); await salvar(()=>dbUpdate('vendas',v.id,{itens,atualizadoEm:now,log:[...(v.log||[]),{em:now,por:S.me.id||null,acao:`Separação desfeita: ${it.nome} ${tamLabel(it.tamanho)}`}]}),'Item voltou para aguardando'); }
  const atrasoIds=new Set(prz.atrasadas.map(e=>e.it.id)); const paradaIds=new Set(prz.paradas.map(e=>e.it.id));
  return html`<div>
    <div class="pagehead"><div><h1>Encomendas</h1><p class="sub">Itens vendidos sem estoque. Quando o fornecedor entrega, eles são separados por ordem de compra e ficam prontos para retirada.</p></div>
      <div class="acts">${calc.podeLiberar.length ? html`<button class="btn pri" disabled=${busy} onClick=${liberar}>${I('check')} Separar ${calc.podeLiberar.length} com estoque disponível</button>` : null}</div></div>
    ${exc ? html`<${MotivoModal} titulo="Excluir item de encomenda" texto=${'Excluir '+exc.it.nome+' '+tamLabel(exc.it.tamanho)+' da venda nº '+nVenda(exc.v.numero)+'? O valor sai do total da venda.'} okLabel="Excluir" onClose=${()=>setExc(null)} onOk=${m=>excluirItemForcado(exc.v,exc.it,m)}/>` : null}
    ${ent ? html`<${EntregaModal} v=${data.vendas.find(x=>x.id===ent)||{}} onClose=${()=>setEnt(null)}/>` : null}
    <div class="kpis">
      <${Kpi} l="Aguardando fornecedor" v=${num(soma(prz.aguardando,e=>e.it.qtd))+' peças'} d=${prz.aguardando.length+' itens'}/>
      <${Kpi} l="Prontas para retirada" v=${num(soma(prz.prontas,e=>e.it.qtd))+' peças'} d=${prz.paradas.length? prz.paradas.length+' há mais de '+prz.prazoRet+' dias' : 'nenhuma parada'} cls=${prz.paradas.length?'down':''}/>
      <${Kpi} l=${'Atrasadas (mais de '+prz.prazo+' dias)'} v=${num(prz.atrasadas.length)} cls=${prz.atrasadas.length?'down':'up'} d=${prz.atrasadas.length?'precisam de cobrança ao fornecedor':'dentro do prazo'}/>
      <${Kpi} l="Tempo médio até entregar" v=${fDias(prz.mediaEntregar)} d=${prz.nEntregues? pct(prz.noPrazo,prz.nEntregues)+' no prazo' : 'sem entregas ainda'}/>
    </div>
    ${lib && lib.length ? html`<div class="result sect"><b>Separadas para retirada agora</b>${lib.map(({v,ids})=>{ const l=linkWhats(v.aluno?.telefone,msgChegada(v,ids)); return html`<div class="row gap8 wrap small"><span class="grow">${v.aluno?.nome} · ${(v.itens||[]).filter(i=>ids.includes(i.id)).map(i=>i.nome+' '+tamLabel(i.tamanho)).join(', ')}</span><${BotaoMensagem} v=${v} ids=${ids} label="Mensagem"/></div>`; })}</div>` : null}
    <div class="sect row gap12 wrap">
      <div class="seg">${[['abertas','Em aberto'],['aguardando','Aguardando fornecedor'],['chegou','Prontas p/ retirada'],['entregue','Entregues'],['todas','Todas']].map(([k,l])=>html`<button class=${filtro===k?'on':''} onClick=${()=>setFiltro(k)}>${l}${k!=='todas'?html` <span class="muted">${cnt[k]}</span>`:null}</button>`)}</div>
      <${SearchBox} id="enc-busca" value=${q} onInput=${setQ} placeholder="Buscar aluno, produto ou nº"/>
    </div>
    <div class="sect" style="margin-top:12px">${!vis.length ? html`<${Empty} t=${filtro==='abertas'?'Nenhuma encomenda em aberto':'Nada por aqui'}>Encomendas aparecem quando um item é vendido sem estoque.<//>` : html`<div class="tblwrap"><table class="tbl cards">
      <thead><tr><th>Pedido</th><th>Aluno</th><th>Item</th><th class="n">Espera</th><th>Pagamento</th><th>Situação</th><th></th></tr></thead>
      <tbody>${vis.map(({v,it,dias})=>{ const k=sku(it.produtoId,it.tamanho); const o=calc.est.get(k)||ZERO; const atras=atrasoIds.has(it.id)||paradaIds.has(it.id);
        return html`<tr key=${it.id}>
          <td data-l="Pedido"><span class="tagnum">${nVenda(v.numero)}</span><span class="sub">${fData(v.data)}</span></td>
          <td class="c-tit"><b>${v.aluno?.nome}</b><span class="sub">${[v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' · ')}</span></td>
          <td data-l="Item"><div class="row gap6">${it.nome} <${Tam} t=${it.tamanho}/>${it.qtd>1?html`<span class="muted">×${it.qtd}</span>`:null}</div>
            ${it.status==='aguardando' ? html`<span class="sub">${o.livre>=it.qtd? 'Há '+o.livre+' livre(s) no estoque' : o.cam>0? o.cam+' a caminho do fornecedor' : 'Ainda sem pedido ao fornecedor'}</span>` : it.status==='chegou' ? html`<span class="sub">Separado em ${fData(it.chegouEm)}</span>` : html`<span class="sub">Entregue em ${fData(it.entregueEm)}</span>`}</td>
          <td class="n" data-l="Espera" style=${atras?'color:var(--bad);font-weight:700':''}>${dias} d</td>
          <td data-l="Pagamento">${Pill(pagInfo(v))}</td>
          <td data-l="Situação">${Pill(itemInfo(it))}</td>
          <td class="acts">
            ${CTX.admin && it.status!=='entregue' ? html`<button class="icon-btn" title="Excluir (direção)" aria-label="Excluir item" onClick=${()=>setExc({v,it})}>${I('trash','ic sm')}</button>` : null}
            ${it.status==='aguardando' && o.livre>=it.qtd ? html`<button class="btn sm" onClick=${()=>reservar(v,it)}>Separar do estoque</button>` : null}
            ${it.status==='aguardando' && o.livre<it.qtd && o.cam<=0 ? html`<button class="btn sm ghost" onClick=${()=>CTX.go('compras',{aba:'sugestao'})}>Pedir ao fornecedor</button>` : null}
            ${it.status==='chegou' ? html`<div class="row gap4" style="justify-content:flex-end">
              <${BotaoMensagem} v=${v} ids=${[it.id]}/>
              <button class="btn sm" title="Etiqueta de reserva (PDF)" onClick=${()=>etiquetaPDF(v,[it])}>${I('tag','ic sm')}</button>
              <button class="btn sm ghost" title="Voltar para aguardando" onClick=${()=>desfazer(v,it)}>Desfazer</button>
              <button class="btn sm pri" onClick=${()=>setEnt(v.id)}>Entregar</button></div>` : null}
          </td></tr>`; })}</tbody></table></div>`}</div>
  </div>`;
}

/* ================= CHEGADA DE PRODUTOS ================= */
function ViewRecebimento(){
  const {data, calc, params}=CTX; const H=hoje();
  const abertos=data.pedidosForn.filter(poAberto).sort((a,b)=>(a.previsao||'9').localeCompare(b.previsao||'9'));
  const [sel,setSel]=useState(params.po||abertos[0]?.id||null);
  const po=data.pedidosForn.find(x=>x.id===sel);
  const [qt,setQt]=useState({}); const [dataCh,setDataCh]=useState(H); const [nfe,setNfe]=useState(''); const [res,setRes]=useState(null); const [busy,setBusy]=useState(false); const [confEnc,setConfEnc]=useState(false);
  useEffect(()=>{ setQt({}); setConfEnc(false); setNfe(''); },[sel]);
  const recentes=data.pedidosForn.filter(x=>['recebido','encerrado'].includes(statusPO(x))).sort((a,b)=>((b.entregas||[]).slice(-1)[0]?.data||'').localeCompare((a.entregas||[]).slice(-1)[0]?.data||'')).slice(0,6);
  async function registrar(){
    const itens={}; let tot=0; for (const it of po.itens||[]){ const q=parseInt(qt[it.id]||0)||0; if (q>0){ itens[it.id]=q; tot+=q; } }
    if (!tot) return toast('Informe quantas peças chegaram em pelo menos um item.','erro');
    setBusy(true); const now=agoraISO(); const e={id:uid(),data:dataCh||H,itens,nf:nfe.trim(),em:now,por:S.me.id||null};
    const ok=await salvar(()=>dbUpdate('pedidosForn',po.id,{entregas:[...(po.entregas||[]),e],atualizadoEm:now,log:[...(po.log||[]),{em:now,por:S.me.id||null,acao:`Entrada de ${tot} peças${e.nf?' (NF '+e.nf+')':''}`}]}));
    if (!ok){ setBusy(false); return; }
    await aguardar(()=>(S.data.pedidosForn.find(x=>x.id===po.id)?.entregas||[]).some(x=>x.id===e.id));
    const lib=await alocarEncomendas(); const novo=S.data.pedidosForn.find(x=>x.id===po.id)||po;
    setRes({tot, falta:faltaPO(novo), num:po.numero, lib, st:statusPO(novo)}); setQt({}); setNfe(''); setBusy(false);
  }
  async function encerrar(){ const now=agoraISO(); await salvar(()=>dbUpdate('pedidosForn',po.id,{saldoEncerrado:true,encerradoEm:now,log:[...(po.log||[]),{em:now,por:S.me.id||null,acao:`Saldo pendente de ${faltaPO(po)} peças encerrado`}]}),'Pendência encerrada'); setConfEnc(false); setSel(null); }
  const forn=po? calc.fornMap.get(po.fornecedorId) : null;
  return html`<div>
    <div class="pagehead"><div><h1>Chegada de produtos</h1><p class="sub">Registre só o que o fornecedor entregou. O que faltar continua pendente no pedido, e as encomendas dos alunos são separadas automaticamente.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>CTX.go('estoque',{ajuste:true})}>Entrada sem pedido</button></div></div>
    ${res ? html`<div class="result" style="margin-bottom:18px">
      <b>${num(res.tot)} peças registradas no pedido ${nPedido(res.num)}.</b>
      <span class="small">${res.falta>0 ? `O pedido continua pendente: faltam ${num(res.falta)} peças.` : 'Pedido recebido por completo.'}</span>
      ${res.lib.length ? html`<div class="stack gap6"><span class="small b">Encomendas separadas para retirada (${soma(res.lib,x=>x.ids.length)}):</span>${res.lib.map(({v,ids})=>{ const l=linkWhats(v.aluno?.telefone,msgChegada(v,ids)); return html`<div class="row gap8 wrap small"><span class="grow">${v.aluno?.nome} · ${(v.itens||[]).filter(i=>ids.includes(i.id)).map(i=>i.nome+' '+tamLabel(i.tamanho)).join(', ')}</span><${BotaoMensagem} v=${v} ids=${ids} label="Mensagem ao responsável"/></div>`; })}</div>` : html`<span class="small">Nenhuma encomenda de aluno esperava por essas peças. Tudo entrou como estoque livre.</span>`}
    </div>` : null}
    ${!abertos.length && !po ? html`<${Empty} t="Nenhum pedido aguardando entrega">Pedidos ao fornecedor marcados como enviados aparecem aqui. Monte um em Compras.<//>` : html`<div class="mdsplit">
      <div class="stack gap8">
        <div class="lbl">Pedidos aguardando entrega (${abertos.length})</div>
        ${abertos.map(x=>{ const f=calc.fornMap.get(x.fornecedorId); const tot=soma(x.itens||[],i=>i.qtd); const rec=tot-faltaPO(x); const at=poAtrasado(x,H);
          return html`<button class="al" style=${sel===x.id?'border-color:var(--ink);box-shadow:0 0 0 2px var(--accent)':''} onClick=${()=>{ setSel(x.id); setRes(null); }}>
            <div class="grow stack gap4"><div class="row gap8"><span class="tagnum">${nPedido(x.numero)}</span>${Pill(PO_INFO[statusPO(x)])}</div>
              <b>${f?.nome||'Fornecedor'}</b>
              <span class="small muted">${rec}/${tot} peças · previsão ${fData(x.previsao)}</span>
              ${at ? html`<span class="small" style="color:var(--bad);font-weight:600">${diffDias(x.previsao,H)} dias de atraso</span>` : null}
              <div class=${'progress'+(rec>0&&rec<tot?' part':'')}><div style=${{width:(tot?rec/tot*100:0)+'%'}}></div></div>
            </div></button>`; })}
      </div>
      ${po ? html`<div class="card">
        <div class="pad row gap12 wrap" style="border-bottom:1px solid var(--line)">
          <div class="grow"><div class="row gap8"><span class="tagnum">${nPedido(po.numero)}</span>${Pill(PO_INFO[statusPO(po)])}</div><b style="font-size:16px">${forn?.nome}</b>
            <div class="small muted">Enviado em ${fData(po.enviadoEm)} · previsão ${fData(po.previsao)}${(po.entregas||[]).length?' · '+po.entregas.length+' entrega(s) anteriores':''}</div></div>
          <button class="btn sm" onClick=${()=>{ const n={}; (po.itens||[]).forEach(i=>{ const f=Math.max(0,i.qtd-recebidoItem(po,i.id)); if(f) n[i.id]=String(f); }); setQt(n); }}>Marcar tudo que falta</button>
        </div>
        <div class="tblwrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>Produto</th><th>Tam.</th><th class="n">Pedido</th><th class="n">Já chegou</th><th class="n">Falta</th><th class="n">Chegou agora</th></tr></thead>
          <tbody>${(po.itens||[]).slice().sort((a,b)=>(a.nome||'').localeCompare(b.nome||'')||tamIdx(a.tamanho)-tamIdx(b.tamanho)).map(it=>{ const rec=recebidoItem(po,it.id); const f=Math.max(0,it.qtd-rec); return html`<tr class=${f?'':'dim'} key=${it.id}>
            <td>${it.nome}</td><td><${Tam} t=${it.tamanho}/></td><td class="n">${it.qtd}</td><td class="n">${rec}</td><td class="n" style=${f?'font-weight:700':''}>${f}</td>
            <td class="n"><input id=${'rc-'+it.id} type="number" min="0" class="sm num" style="width:76px" value=${qt[it.id]||''} placeholder="0" onInput=${e=>setQt({...qt,[it.id]:e.target.value})}/></td></tr>`; })}</tbody></table></div>
        <div class="pad stack gap12" style="border-top:1px solid var(--line)">
          <div class="frow">
            <div class="fld"><label for="rc-data">Data da chegada</label><input id="rc-data" type="date" value=${dataCh} onInput=${e=>setDataCh(e.target.value)}/></div>
            <div class="fld"><label for="rc-nf">Nota fiscal / romaneio (opcional)</label><input id="rc-nf" value=${nfe} onInput=${e=>setNfe(e.target.value)}/></div>
          </div>
          <div class="row gap8 wrap">
            <button class="btn pri" disabled=${busy} onClick=${registrar}>${busy?'Registrando…':'Registrar entrada'}</button>
            <span class="small muted grow">Peças a mais do que o pedido também entram no estoque.</span>
            ${statusPO(po)==='parcial' && !confEnc ? html`<button class="btn sm danger" onClick=${()=>setConfEnc(true)}>Encerrar pendência</button>` : null}
          </div>
          ${confEnc ? html`<${Confirm} msg=${`O fornecedor não vai entregar as ${faltaPO(po)} peças que faltam? O pedido será fechado e essas peças voltam para a sugestão de compra.`} ok=${encerrar} cancel=${()=>setConfEnc(false)} okLabel="Encerrar"/>` : null}
        </div>
      </div>` : html`<${Empty} t="Escolha um pedido">Selecione um pedido ao lado para registrar o que chegou.<//>`}
    </div>`}
    ${recentes.length ? html`<div class="sect"><div class="sect-h"><h2>Recebidos recentemente</h2></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Pedido</th><th>Fornecedor</th><th>Última entrega</th><th class="n">Peças</th><th>Situação</th></tr></thead>
      <tbody>${recentes.map(x=>html`<tr><td class="tagnum">${nPedido(x.numero)}</td><td>${calc.fornMap.get(x.fornecedorId)?.nome||'—'}</td><td>${fData((x.entregas||[]).slice(-1)[0]?.data)}</td><td class="n">${soma(x.itens||[],i=>Math.min(i.qtd,recebidoItem(x,i.id)))}/${soma(x.itens||[],i=>i.qtd)}</td><td>${Pill(PO_INFO[statusPO(x)])}</td></tr>`)}</tbody></table></div></div>` : null}
  </div>`;
}

