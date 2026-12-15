/* ================= Núcleo comum dos sistemas Nova Meta (Preact + htm) =================
   Usado pelos sistemas novos (Manutenção, Cozinha). Visual: tokens e componentes do design system
   (uniforme/src/part1-style.html + comum/extra.css). Login: o do Portal (volta para cá depois). */
const {html, render, useState, useEffect, useMemo, useRef} = htmPreact;

/* ---------- formatação ---------- */
const pad = (n,w=2) => String(n).padStart(w,'0');
const _brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const brl = n => _brl.format(+n||0);
const qtdF = n => (Math.round((+n||0)*1000)/1000).toLocaleString('pt-BR',{maximumFractionDigits:3});
const norm = s => (s??'').toString().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
function dayKey(x){ if(!x) return ''; if (typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) return x; const d=new Date(x); if(isNaN(d)) return ''; return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
const hoje = () => dayKey(new Date());
function parseDay(k){ const [y,m,d]=dayKey(k).split('-').map(Number); return new Date(y,m-1,d); }
function addDias(k,n){ const d=parseDay(k); d.setDate(d.getDate()+n); return dayKey(d); }
function diffDias(a,b){ if(!a||!b) return null; return Math.round((parseDay(b)-parseDay(a))/864e5); }
function fData(x){ const k=dayKey(x); if(!k) return '—'; const [y,m,d]=k.split('-'); return `${d}/${m}/${y}`; }
function fDataC(x){ const k=dayKey(x); if(!k) return '—'; const [,m,d]=k.split('-'); return `${d}/${m}`; }
function fHora(x){ const d=new Date(x); return isNaN(d)?'':pad(d.getHours())+':'+pad(d.getMinutes()); }
const DIAS = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const MESES_L = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function fDataLonga(k){ const d=parseDay(k); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES_L[d.getMonth()]}`; }
function parseNum(s){ if (typeof s==='number') return s; s=String(s??'').trim().replace(/\s|R\$/g,''); if(!s) return NaN; if (s.includes(',')) s=s.replace(/\./g,'').replace(',','.'); return Number(s); }
const primeiroNome = s => (s||'').trim().split(/\s+/)[0]||'';
function lsGet(k){ try{ return localStorage.getItem(k); }catch{ return null; } }
function lsSet(k,v){ try{ v===null? localStorage.removeItem(k) : localStorage.setItem(k,v); }catch{} }

/* ---------- API (mesma do Portal: cookie de sessão + cabeçalho do app) ---------- */
class ErroApi extends Error{ constructor(status,msg){ super(msg); this.status=status; } }
async function api(rota, corpo){
  let r;
  try{ r=await fetch('/api/'+rota,{method:corpo===undefined?'GET':'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','X-Requested-With':'novameta'}, body:corpo===undefined?undefined:JSON.stringify(corpo)}); }
  catch{ throw new ErroApi(0,'Sem conexão com o servidor. Verifique a internet e tente de novo.'); }
  let d=null; try{ d=await r.json(); }catch{ d=null; }
  if (r.status===401){ irParaPortal(); throw new ErroApi(401,'Sessão expirada. Entre de novo.'); }
  if (!r.ok) throw new ErroApi(r.status,(d&&d.error)||'Erro no servidor ('+r.status+'). Tente de novo.');
  return d;
}
function irParaPortal(){ if (location.pathname==='/'||location.pathname==='/index.html') return; location.href='/?volta='+encodeURIComponent(location.pathname); }
async function sair(){ try{ await api('auth/sair',{}); }catch{} location.href='/'; }

/* ---------- avisos rápidos ---------- */
let _toast=null;
function toast(msg, kind='ok'){ if(_toast) _toast(msg,kind); }
function Toasts(){
  const [list,setList]=useState([]);
  useEffect(()=>{ _toast=(msg,kind)=>{ const id=Math.random().toString(36).slice(2); setList(l=>[...l.slice(-3),{id,msg,kind}]); setTimeout(()=>setList(l=>l.filter(t=>t.id!==id)),kind==='erro'?6000:3200); }; return ()=>{ _toast=null; }; },[]);
  return html`<div class="toasts" role="status" aria-live="polite">${list.map(t=>html`<div class=${'toast '+t.kind} key=${t.id}>${t.msg}</div>`)}</div>`;
}

/* ---------- ícones (traço 1,8 em grade 24, mesmo desenho do Uniforme e do Portal) ---------- */
const ICON = {
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  sair:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  lua:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  estoque:'<path d="M4 4h16v6H4zM4 14h16v6H4zM9 7h6M9 17h6"/>',
  historico:'<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4h4M12 7.5V12l3 2"/>',
  compras:'<path d="M8 4h8v3H8z"/><path d="M8 5.5H5.5v15h13v-15H16M9 11h6M9 15h4"/>',
  prazos:'<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>',
  painel:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  alerta:'<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.2"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  copy:'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash:'<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  left:'<path d="m14.5 6-6 6 6 6"/>', right:'<path d="m9.5 6 6 6-6 6"/>',
  file:'<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h7M9 16h5"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  alunos:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3"/><path d="M16 4.8a3 3 0 0 1 0 6M17.5 14.9c2 .6 3.2 2.4 3.5 5.1"/>',
  // sistemas
  eventos:'<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 13.2c-.9-1-2.6-.6-2.6.9 0 1.3 2.6 2.9 2.6 2.9s2.6-1.6 2.6-2.9c0-1.5-1.7-1.9-2.6-.9z"/>',
  uniforme:'<path d="M8 3.5 4 5.5 2.5 9.5l3 1.3v9.7h13v-9.7l3-1.3L20 5.5l-4-2c-.6 1.5-2.2 2.5-4 2.5S8.6 5 8 3.5z"/>',
  manutencao:'<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M14.5 6.5 17 4l3 3-2.5 2.5"/><path d="M5 5l3 3M3.5 8.5l2-2"/>',
  cozinha:'<path d="M6 13.5a4 4 0 0 1-.5-7.9 4.5 4.5 0 0 1 8.4-1.4A4 4 0 1 1 18 13.5"/><path d="M6.5 13v6.5h11V13M6.5 16.5h11"/>',
  cursos:'<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.5 1.4 3.4 2 5.5 2s4-.6 5.5-2V11M21.5 9v5"/>',
  limpeza:'<path d="M14 3.5 9.5 12"/><path d="M6.5 12h7l1 8.5h-9z"/><path d="M8 15.5v5M11 15.5v5"/>',
  usuarios:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.3 6-5.3 1.4 0 2.6.4 3.6 1.1"/><circle cx="17.5" cy="16.5" r="2.2"/><path d="M17.5 12.8v1.5M17.5 18.7v1.5M21.2 16.5h-1.5M15.3 16.5h-1.5"/>',
  quadro:'<rect x="3.5" y="4" width="5" height="16" rx="1.2"/><rect x="9.5" y="4" width="5" height="11" rx="1.2"/><rect x="15.5" y="4" width="5" height="7" rx="1.2"/>',
  dia:'<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14.5l2.5 2.5L16 13"/>',
  bandeira:'<path d="M5 21V4M5 4.5h11.5l-2 4 2 4H5"/>',
  caixa:'<path d="M3.5 8 12 4l8.5 4v8.5L12 20.5 3.5 16.5z"/><path d="M3.5 8 12 12l8.5-4M12 12v8.5"/>',
  entrada:'<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>',
  saida:'<path d="M12 20V9M7 13.5l5-5 5 5M5 4.5h14"/>',
  lista:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.8" cy="6" r="1"/><circle cx="4.8" cy="12" r="1"/><circle cx="4.8" cy="18" r="1"/>',
  camera:'<path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h2.5l1.5-2.5h6L16.5 7H19a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5z"/><circle cx="12" cy="13" r="3.5"/>',
  balanca:'<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7 2.5 13a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z"/>',
};
const I = (n, cls='ic') => html`<svg class=${cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{__html:ICON[n]||''}}></svg>`;
const Pill = (t,k='') => html`<span class=${'pill '+k}>${t}</span>`;

/* ---------- componentes base ---------- */
function Modal({title, onClose, children, wide, footer}){
  useEffect(()=>{ const k=e=>{ if(e.key==='Escape' && onClose) onClose(); }; window.addEventListener('keydown',k); return ()=>window.removeEventListener('keydown',k); },[onClose]);
  return html`<div class="ovl" onClick=${e=>{ if(e.target===e.currentTarget && onClose) onClose(); }}><div class=${'mdl'+(wide?' wide':'')} role="dialog" aria-modal="true" aria-label=${title}>
    <div class="mdl-h"><h2>${title}</h2><button class="icon-btn" onClick=${onClose} aria-label="Fechar">${I('x')}</button></div>
    <div class="mdl-b">${children}</div>
    ${footer ? html`<div class="mdl-f">${footer}</div>` : null}
  </div></div>`;
}
function Kpi({l, v, d, cls, hero}){ return html`<div class=${'kpi'+(hero?' hero':'')}><div class="l">${l}</div><div class=${'v '+(cls||'')}>${v}</div>${d ? html`<div class="d">${d}</div>` : null}</div>`; }
function Empty({t, children}){ return html`<div class="empty"><b>${t}</b>${children?html`<div class="small" style="margin-top:4px">${children}</div>`:null}</div>`; }
function SearchBox({value, onInput, placeholder}){ return html`<div class="searchbox grow">${I('search')}<input type="search" placeholder=${placeholder} value=${value} onInput=${e=>onInput(e.target.value)}/></div>`; }
function Fld({label, hint, children}){ return html`<div class="fld"><label>${label}</label>${children}${hint?html`<span class="hint">${hint}</span>`:null}</div>`; }

function temaEscuroAtivo(){ const t=document.documentElement.dataset.theme; return t? t==='dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
try{ const t=localStorage.getItem('novameta-tema'); if (t==='escuro') document.documentElement.dataset.theme='dark'; else if (t==='claro') document.documentElement.dataset.theme='light'; }catch{}
function BotaoTema(){
  const [esc,setEsc]=useState(temaEscuroAtivo());
  const trocar=()=>{ const n=!esc; document.documentElement.dataset.theme=n?'dark':'light'; try{ localStorage.setItem('novameta-tema',n?'escuro':'claro'); }catch{} setEsc(n); };
  return html`<button class="swap" onClick=${trocar}>${I(esc?'sol':'lua','ic sm')} ${esc?'Tema claro':'Tema escuro'}</button>`;
}

/* Casca padrão: barra lateral (gaveta no celular), marca "Nova Meta <Sistema>", rodapé com Portal, tema e sair. */
function Shell({sistema, nav, atual, ir, quem, papel, children, portal}){
  const [aberto,setAberto]=useState(false);
  const go=id=>{ setAberto(false); ir(id); try{ window.scrollTo(0,0); }catch{} };
  return html`<div class="shell">
    <header class="topbar"><div class="t"><${Logo} h=${32}/><span>${portal?'Portal Nova Meta':'Nova Meta '+sistema}</span></div><button class="menu-btn" aria-label="Abrir menu" aria-expanded=${aberto} onClick=${()=>setAberto(true)}>${I('menu')}</button></header>
    ${aberto?html`<div class="side-veu" onClick=${()=>setAberto(false)}></div>`:null}
    <nav class=${'side'+(aberto?' open':'')} aria-label="Menu">
      <button class="side-x" aria-label="Fechar menu" onClick=${()=>setAberto(false)}>${I('x')}</button>
      <div class="brand"><${Logo} h=${40}/><div><b>${portal?'Portal Nova Meta':'Nova Meta '+sistema}</b><span>Colégio Nova Meta</span></div></div>
      ${nav.map(g=>html`<div class="navg">${g.t?html`<h4>${g.t}</h4>`:null}${g.items.map(it=>html`<button class=${'navb'+(atual===it.id?' on':'')} aria-current=${atual===it.id?'page':null} onClick=${()=>go(it.id)}>${I(it.icon)}<span>${it.label}</span>${it.bdg?html`<span class=${'bdg '+(it.bk||'')}>${it.bdg}</span>`:null}</button>`)}</div>`)}
      <div class="side-foot">
        <div><span class="who">${quem||'Você'}</span><span class="lvl">${papel||''}</span></div>
        <div class="foot-acts">
          ${portal?null:html`<a class="swap" href="/">${I('home','ic sm')} Portal</a>`}
          <${BotaoTema}/>
          <button class="swap" onClick=${sair}>${I('sair','ic sm')} Sair</button>
        </div>
      </div>
    </nav>
    <main class="main"><div class="main-in">${children}</div></main>
    <${Toasts}/>
  </div>`;
}
function Carregando({t='Carregando…'}){ return html`<div class="gate"><div class="loading"><span class="spin"></span>${t}</div></div>`; }
function SemAcesso({sistema, msg}){
  return html`<div class="gate"><div class="gate-in" style="max-width:440px"><div><${Logo} h=${64}/><h1 style="margin-top:12px">${sistema}</h1><p class="lead" style="margin-top:8px">${msg}</p></div>
    <div class="row gap8 wrap"><a class="btn pri" href="/">${I('home')} Voltar ao Portal</a><button class="btn" onClick=${sair}>${I('sair')} Sair</button></div></div></div>`;
}
/** Hook de carga: chama a rota, guarda o resultado e expõe recarregar. Sem sessão, vai para o login do Portal. */
function useCarga(rota){
  const [st,setSt]=useState({d:null, erro:null, ok:false});
  const carregar=async()=>{ try{ const d=await api(rota,{}); setSt({d, erro:null, ok:true}); return d; }catch(e){ if(e.status!==401) setSt(s=>({...s, erro:e, ok:true})); return null; } };
  useEffect(()=>{ carregar(); },[]);
  return [st, carregar, d=>setSt(s=>({...s,d:{...s.d,...d}}))];
}
/* ---------- fotos: comprime no aparelho (lado maior 1280 px, JPEG 0,72) e manda como data URL ---------- */
function comprimirFoto(file, max=1280, q=0.72){
  return new Promise((ok,falha)=>{
    if (!file || !/^image\//.test(file.type)) return falha(new Error('Escolha uma imagem.'));
    const url=URL.createObjectURL(file); const img=new Image();
    img.onload=()=>{ const k=Math.min(1, max/Math.max(img.width,img.height)); const c=document.createElement('canvas');
      c.width=Math.round(img.width*k); c.height=Math.round(img.height*k); c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg',q)); };
    img.onerror=()=>{ URL.revokeObjectURL(url); falha(new Error('Não deu para ler a foto.')); };
    img.src=url;
  });
}
const fotoUrl = id => '/api/arquivo?id='+encodeURIComponent(id);
/** Fotos novas ainda não enviadas: miniaturas + botão de câmera. */
function FotosNovas({fotos, setFotos, max=6, rotulo='Tirar foto'}){
  const ref=useRef(null); const [lendo,setLendo]=useState(false);
  async function escolher(e){ const fs=[...e.target.files]; e.target.value=''; if(!fs.length) return; setLendo(true);
    try{ const novas=[]; for (const f of fs.slice(0, max-fotos.length)) novas.push(await comprimirFoto(f)); setFotos([...fotos,...novas]); }catch(er){ toast(er.message,'erro'); }
    setLendo(false); }
  return html`<div class="fotos">
    ${fotos.map((f,i)=>html`<div class="foto"><img src=${f} alt=${'Foto '+(i+1)}/><button type="button" class="foto-x" aria-label="Tirar esta foto" onClick=${()=>setFotos(fotos.filter((_,j)=>j!==i))}>${I('x','ic sm')}</button></div>`)}
    ${fotos.length<max?html`<button type="button" class="foto add" disabled=${lendo} onClick=${()=>ref.current.click()}>${lendo?html`<span class="spin"></span>`:I('camera')}<span>${rotulo}</span></button>`:null}
    <input ref=${ref} type="file" accept="image/*" capture="environment" multiple hidden onChange=${escolher}/>
  </div>`;
}
/** Fotos já salvas: miniaturas que abrem em tela cheia; apagar opcional. */
function Galeria({fotos, apagar}){
  const [ver,setVer]=useState(null);
  return html`<div class="fotos">
    ${fotos.map(f=>html`<div class="foto"><button type="button" class="foto-ver" onClick=${()=>setVer(f.id)} aria-label="Ver foto"><img loading="lazy" src=${fotoUrl(f.id)} alt="Foto"/></button>${apagar&&apagar(f)?html`<button type="button" class="foto-x" aria-label="Apagar foto" onClick=${()=>apagar(f)(f)}>${I('trash','ic sm')}</button>`:null}</div>`)}
    ${ver?html`<div class="ovl foto-cheia" onClick=${()=>setVer(null)}><img src=${fotoUrl(ver)} alt="Foto"/><button class="icon-btn" aria-label="Fechar">${I('x')}</button></div>`:null}
  </div>`;
}
async function copiar(t){ try{ await navigator.clipboard.writeText(t); toast('Copiado.'); }catch{ toast('Não deu para copiar. Selecione o texto e copie.', 'erro'); } }
