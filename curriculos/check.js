function __x(){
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
function irParaPortal(){ if (location.pathname==='/'||location.pathname==='/index.html') return; location.href='/?volta='+encodeURIComponent(location.pathname+location.search); }
async function sair(){ try{ await api('auth/sair',{}); }catch{} location.href='/'; }

/* ---------- avisos rápidos ---------- */
let _toast=null;
function toast(msg, kind='ok'){ if(_toast) _toast(msg,kind); }
function Toasts(){
  const [list,setList]=useState([]);
  useEffect(()=>{ _toast=(msg,kind)=>{ const id=Math.random().toString(36).slice(2); setList(l=>[...l.slice(-3),{id,msg,kind}]); setTimeout(()=>setList(l=>l.filter(t=>t.id!==id)),kind==='erro'?6000:3200); }; return ()=>{ _toast=null; }; },[]);
  return html`<div class="toasts" role="status" aria-live="polite">${list.map(t=>html`<div class=${'toast '+t.kind} key=${t.id}>${t.msg}</div>`)}</div>`;
}

/* ---------- ícones: Lucide (os mesmos do Eventos), traço 2 em grade 24 ---------- */
const ICON = {
  menu:'<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
  sair:'<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
  lua:'<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  home:'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  estoque:'<path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/>',
  historico:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  aviso:'<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  compras:'<path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18"/><path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25"/><circle cx="18" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
  prazos:'<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  painel:'<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  alerta:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus:'<path d="M5 12h14"/>',
  copy:'<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  search:'<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  edit:'<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  trash:'<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  left:'<path d="m15 18-6-6 6-6"/>',
  right:'<path d="m9 18 6-6-6-6"/>',
  file:'<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  eye:'<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  alunos:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  eventos:'<path d="M12.127 21H5a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5.125"/><path d="M14.62 17.8A2.25 2.25 0 1118 14.836a2.25 2.25 0 113.38 2.966l-2.626 2.856a.998.998 0 01-1.507 0z"/><path d="M16 2v3"/><path d="M3 9h18"/><path d="M8 2v3"/>',
  uniforme:'<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  manutencao:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
  cozinha:'<path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/>',
  cursos:'<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  limpeza:'<path d="M3 3h.01"/><path d="M7 5h.01"/><path d="M11 7h.01"/><path d="M3 7h.01"/><path d="M7 9h.01"/><path d="M3 11h.01"/><rect width="4" height="4" x="15" y="5"/><path d="m19 9 2 2v10c0 .6-.4 1-1 1h-6c-.6 0-1-.4-1-1V11l2-2"/><path d="m13 14 8-2"/><path d="m13 19 8-2"/>',
  usuarios:'<path d="M10 15H6a4 4 0 0 0-4 4v2"/><path d="m14.305 16.53.923-.382"/><path d="m15.228 13.852-.923-.383"/><path d="m16.852 12.228-.383-.923"/><path d="m16.852 17.772-.383.924"/><path d="m19.148 12.228.383-.923"/><path d="m19.53 18.696-.382-.924"/><path d="m20.772 13.852.924-.383"/><path d="m20.772 16.148.924.383"/><circle cx="18" cy="15" r="3"/><circle cx="9" cy="7" r="4"/>',
  quadro:'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
  dia:'<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="m9 15 2 2 4-4"/>',
  bandeira:'<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  caixa:'<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  entrada:'<path d="M12 17V3"/><path d="m6 11 6 6 6-6"/><path d="M19 21H5"/>',
  saida:'<path d="m18 9-6-6-6 6"/><path d="M12 3v14"/><path d="M5 21h14"/>',
  lista:'<path d="M3 5h.01"/><path d="M3 12h.01"/><path d="M3 19h.01"/><path d="M8 5h13"/><path d="M8 12h13"/><path d="M8 19h13"/>',
  balanca:'<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>',
  camera:'<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  qr:'<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
  escudo:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  chave:'<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
  checklist:'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  banheiro:'<path d="M7 12h13a1 1 0 0 1 1 1 5 5 0 0 1-5 5h-.598a.5.5 0 0 0-.424.765l1.544 2.47a.5.5 0 0 1-.424.765H5.402a.5.5 0 0 1-.424-.765L7 18"/><path d="M8 18a5 5 0 0 1-5-5V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8"/>',
  brilho:'<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
  pino:'<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  nota:'<path d="M13 16H8"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z"/>',
  ficha:'<path d="M13 19a4 4 0 00-8 0"/><path d="M16 10h2"/><path d="M16 14h2"/><circle cx="9" cy="12" r="3"/><rect x="2" y="5" width="20" height="14" rx="2"/>',
  cadeado:'<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  config:'<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  impressora:'<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  ok:'<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>',
  pasta:'<path d="M12 12h.01"/><path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M22 13a18.15 18.15 0 0 1-20 0"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  upload:'<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  estrela:'<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  externo:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  arquivar:'<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  baixar:'<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  enviar:'<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  drive:'<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
  telefone:'<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
  email:'<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
  tag:'<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  filtro:'<path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"/>',
  candidato:'<path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="M19 16v6"/><path d="M22 19h-6"/>',
  curriculos:'<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M16 22a4 4 0 0 0-8 0"/><circle cx="12" cy="15" r="3"/>',
};
const I = (n, cls='ic') => html`<svg class=${cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{__html:ICON[n]||''}}></svg>`;
const Pill = (t,k='') => html`<span class=${'pill '+k}>${t}</span>`;
/* Prioridade no padrão da Direção (nome, cor e prazo editáveis em Configurações do Portal; a API manda a lista). */
const PRIO_PADRAO = [{nivel:3,nome:'Urgente',cor:'#E53935',sla_horas:4},{nivel:2,nome:'Alta',cor:'#FAA300',sla_horas:24},{nivel:1,nome:'Média',cor:'#F4D020',sla_horas:168},{nivel:0,nome:'Baixa',cor:'#999999',sla_horas:720}];
const prioLista = l => (l && l.length ? l : PRIO_PADRAO).slice().sort((a,b)=>b.nivel-a.nivel);
const prioDe = (n,l) => prioLista(l).find(p=>p.nivel===+n) || prioLista(l)[prioLista(l).length-1];
const PrioPill = (n,l) => { const p=prioDe(n,l); return html`<span class=${'pill prio n'+p.nivel} style=${'--pc:'+p.cor}>${p.nome}</span>`; };
function PrioSeg({v, set, lista}){ return html`<div class="seg wrap prio-seg">${prioLista(lista).map(p=>html`<button type="button" class=${+v===p.nivel?'on':''} style=${'--pc:'+p.cor} onClick=${()=>set(p.nivel)}><i></i>${p.nome}</button>`)}</div>`; }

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
function Empty({t, children}){ return html`<div class="empty"><span class="bola">${I('brilho')}</span><b>${t}</b>${children?html`<div class="small" style="margin-top:4px">${children}</div>`:null}</div>`; }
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

const LOGO_COR='<svg xmlns="http://www.w3.org/2000/svg" viewBox="163 40 184 204"><path d="M171.3784 53.9311 C213.2484 42.224 213.2484 42.224 255.1184 42.224 C296.9884 42.224 296.9881 42.224 338.8581 53.9311 L344.8397 140.2398 C344.8395 170.9997 296.9881 211.9737 255.1184 241.2408 C213.2484 211.9737 165.3968 170.9997 165.3968 140.2398 L171.3784 53.9311 Z" fill="#242021" fill-rule="evenodd"></path><path d="M177.0619 58.4269 L171.379 140.4278 C171.576 166.3339 212.413 201.1686 231.2161 216.1185 C239.0031 222.3096 246.9923 228.2683 255.1184 234.0303 C263.2445 228.2683 271.2336 222.3096 279.0207 216.1182 C297.824 201.1683 338.6605 166.3336 338.8575 140.4278 L333.1746 58.4269 C326.1841 56.4653 319.1757 54.5009 312.1393 52.7394 C306.6636 51.3686 301.1732 50.1568 295.5699 49.4036 C290.2133 48.6836 284.8377 48.3922 279.4365 48.2479 C271.3436 48.0319 263.2147 48.0776 255.1184 48.0776 C247.0221 48.0776 238.8932 48.0319 230.8003 48.2479 C225.3988 48.3922 220.0235 48.6836 214.6666 49.4036 C209.0631 50.1568 203.5729 51.3686 198.0972 52.7394 C191.0608 54.5009 184.0524 56.4653 177.0619 58.4269 Z" fill="#FFFFFF" fill-rule="evenodd"></path><path d="M182.7482 62.8886 L177.3629 140.5916 C177.7686 163.8522 218.16 198.1962 234.9882 211.5754 C241.5657 216.805 248.2894 221.8671 255.1184 226.7833 C261.9476 221.8671 268.6714 216.805 275.2489 211.5754 C292.0771 198.1962 332.4677 163.8522 332.8736 140.5916 L327.4889 62.8886 C316.7535 59.8184 305.4115 56.6348 294.7558 55.2027 C282.0813 53.4991 267.9097 53.9308 255.1184 53.9308 C242.3273 53.9308 228.155 53.4991 215.4807 55.2027 C204.8255 56.6348 193.4827 59.8184 182.7482 62.8886 Z" fill="#242021" fill-rule="evenodd"></path><path d="M185.0219 64.6773 L179.7571 140.6483 C180.0607 154.0128 195.0163 171.1755 203.8898 180.4405 C213.9231 190.9165 225.1083 200.704 236.4968 209.7581 C242.5907 214.6037 248.8073 219.3015 255.1184 223.8735 C261.4297 219.3015 267.6461 214.6037 273.7406 209.7581 C285.1288 200.7034 296.3137 190.9159 306.3472 180.4399 C315.2203 171.1755 330.1758 154.0128 330.4794 140.6483 L325.2146 64.6773 C315.1519 61.8029 304.7961 58.9156 294.4304 57.522 C281.5554 55.7915 268.0971 56.2723 255.1184 56.2723 C242.1391 56.2723 228.6816 55.7915 215.8061 57.522 C205.4404 58.9156 195.0843 61.8029 185.0219 64.6773 Z" fill="#FFF200" fill-rule="evenodd"></path><path d="M230.0304 110.6923 L230.0304 79.1178 L223.4166 79.1178 L223.4166 63.8819 L246.1802 63.8819 L263.2929 92.6008 L263.2929 79.1178 L256.6791 79.1178 L256.6791 63.8819 L286.8197 63.8819 L286.8197 79.1178 L280.2061 79.1178 L280.2061 125.9283 L264.0566 125.9283 L246.9436 97.2094 L246.9436 110.6923 L253.5571 110.6923 L253.5571 125.9283 L223.4166 125.9283 L223.4166 110.6923 L230.0304 110.6923 L230.0304 110.6923 Z M229.4603 175.7143 L229.4603 144.3926 L223.4166 144.3926 L223.4166 129.1476 L244.6064 129.1476 L255.619 154.7254 L266.5913 129.1476 L286.8197 129.1476 L286.8197 144.3926 L280.7762 144.3926 L280.7762 175.7143 L286.8197 175.7143 L286.8197 190.9593 L259.8562 190.9593 L259.8562 184.405 L255.7953 194.1208 L251.0912 183.2043 L251.0912 190.9593 L223.4166 190.9593 L223.4166 175.7143 L229.4603 175.7143 L229.4603 175.7143 Z M263.4888 175.7143 L265.9045 175.7143 L265.9201 169.8976 L263.4888 175.7143 L263.4888 175.7143 Z M247.8634 175.7143 L245.2252 169.592 L245.2252 175.7143 L247.8634 175.7143 Z " fill="#242021" fill-rule="evenodd"></path><path d="M225.2112 124.1722 L225.2112 112.4481 L231.8247 112.4481 L231.8247 77.3617 L225.2112 77.3617 L225.2112 65.6379 L245.1492 65.6379 L265.0873 99.0981 L265.0873 77.3617 L258.4738 77.3617 L258.4738 65.6379 L285.0253 65.6379 L285.0253 77.3617 L278.4118 77.3617 L278.4118 124.1722 L265.0873 124.1722 L245.1492 90.7118 L245.1492 112.4481 L251.7627 112.4481 L251.7627 124.1722 L225.2112 124.1722 L225.2112 124.1722 Z M225.2112 189.2001 L225.2112 177.4732 L231.2546 177.4732 L231.2546 142.6337 L225.2112 142.6337 L225.2112 130.9065 L243.4161 130.9065 L255.6218 159.2563 L267.7833 130.9065 L285.0253 130.9065 L285.0253 142.6337 L278.9819 142.6337 L278.9819 177.4732 L285.0253 177.4732 L285.0253 189.2001 L261.6506 189.2001 L261.6506 177.4732 L267.6943 177.4732 L267.7388 160.9072 L255.7701 189.5417 L243.4309 160.9072 L243.4309 177.4732 L249.2969 177.4732 L249.2969 189.2001 L225.2112 189.2001 Z " fill="#FFFFFF" fill-rule="evenodd"></path><path d="M227.0055 122.4162 L249.9684 122.4162 L249.9684 114.2042 L243.3549 114.2042 L243.3549 84.2145 L266.1182 122.4162 L276.6175 122.4162 L276.6175 75.6057 L283.231 75.6057 L283.231 67.394 L260.2681 67.394 L260.2681 75.6057 L266.8819 75.6057 L266.8819 105.5957 L244.1183 67.394 L227.0055 67.394 L227.0055 75.6057 L233.619 75.6057 L233.619 114.2042 L227.0055 114.2042 L227.0055 122.4162 L227.0055 122.4162 Z M227.0055 187.4412 L247.5023 187.4412 L247.5023 179.2321 L241.6365 179.2321 L241.6365 152.2225 L255.7449 184.9626 L269.5575 151.9169 L269.4841 179.2321 L263.4452 179.2321 L263.4452 187.4412 L283.231 187.4412 L283.231 179.2321 L277.1875 179.2321 L277.1875 140.8745 L283.231 140.8745 L283.231 132.6657 L268.9753 132.6657 L255.6249 163.7872 L242.2259 132.6657 L227.0055 132.6657 L227.0055 140.8745 L233.0493 140.8745 L233.0493 179.2321 L227.0055 179.2321 L227.0055 187.4412 Z " fill="#242021" fill-rule="evenodd"></path></svg>';
const LOGO_NEG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="163 40 184 204"><path d="M171.3784 53.9311 C213.2484 42.224 213.2484 42.224 255.1184 42.224 C296.9884 42.224 296.9881 42.224 338.8581 53.9311 L344.8397 140.2398 C344.8395 170.9997 296.9881 211.9737 255.1184 241.2408 C213.2484 211.9737 165.3968 170.9997 165.3968 140.2398 L171.3784 53.9311 Z M177.0619 58.4269 L171.379 140.4278 C171.576 166.3339 212.413 201.1686 231.2161 216.1185 C239.0031 222.3096 246.9923 228.2683 255.1184 234.0303 C263.2445 228.2683 271.2336 222.3096 279.0207 216.1182 C297.824 201.1683 338.6605 166.3336 338.8575 140.4278 L333.1746 58.4269 C326.1841 56.4653 319.1757 54.5009 312.1393 52.7394 C306.6636 51.3686 301.1732 50.1568 295.5699 49.4036 C290.2133 48.6836 284.8377 48.3922 279.4365 48.2479 C271.3436 48.0319 263.2147 48.0776 255.1184 48.0776 C247.0221 48.0776 238.8932 48.0319 230.8003 48.2479 C225.3988 48.3922 220.0235 48.6836 214.6666 49.4036 C209.0631 50.1568 203.5729 51.3686 198.0972 52.7394 C191.0608 54.5009 184.0524 56.4653 177.0619 58.4269 Z M182.7482 62.8886 L177.3629 140.5916 C177.7686 163.8522 218.16 198.1962 234.9882 211.5754 C241.5657 216.805 248.2894 221.8671 255.1184 226.7833 C261.9476 221.8671 268.6714 216.805 275.2489 211.5754 C292.0771 198.1962 332.4677 163.8522 332.8736 140.5916 L327.4889 62.8886 C316.7535 59.8184 305.4115 56.6348 294.7558 55.2027 C282.0813 53.4991 267.9097 53.9308 255.1184 53.9308 C242.3273 53.9308 228.155 53.4991 215.4807 55.2027 C204.8255 56.6348 193.4827 59.8184 182.7482 62.8886 Z M185.0219 64.6773 L179.7571 140.6483 C180.0607 154.0128 195.0163 171.1755 203.8898 180.4405 C213.9231 190.9165 225.1083 200.704 236.4968 209.7581 C242.5907 214.6037 248.8073 219.3015 255.1184 223.8735 C261.4297 219.3015 267.6461 214.6037 273.7406 209.7581 C285.1288 200.7034 296.3137 190.9159 306.3472 180.4399 C315.2203 171.1755 330.1758 154.0128 330.4794 140.6483 L325.2146 64.6773 C315.1519 61.8029 304.7961 58.9156 294.4304 57.522 C281.5554 55.7915 268.0971 56.2723 255.1184 56.2723 C242.1391 56.2723 228.6816 55.7915 215.8061 57.522 C205.4404 58.9156 195.0843 61.8029 185.0219 64.6773 Z M230.0304 110.6923 L230.0304 79.1178 L223.4166 79.1178 L223.4166 63.8819 L246.1802 63.8819 L263.2929 92.6008 L263.2929 79.1178 L256.6791 79.1178 L256.6791 63.8819 L286.8197 63.8819 L286.8197 79.1178 L280.2061 79.1178 L280.2061 125.9283 L264.0566 125.9283 L246.9436 97.2094 L246.9436 110.6923 L253.5571 110.6923 L253.5571 125.9283 L223.4166 125.9283 L223.4166 110.6923 L230.0304 110.6923 L230.0304 110.6923 Z M229.4603 175.7143 L229.4603 144.3926 L223.4166 144.3926 L223.4166 129.1476 L244.6064 129.1476 L255.619 154.7254 L266.5913 129.1476 L286.8197 129.1476 L286.8197 144.3926 L280.7762 144.3926 L280.7762 175.7143 L286.8197 175.7143 L286.8197 190.9593 L259.8562 190.9593 L259.8562 184.405 L255.7953 194.1208 L251.0912 183.2043 L251.0912 190.9593 L223.4166 190.9593 L223.4166 175.7143 L229.4603 175.7143 L229.4603 175.7143 Z M263.4888 175.7143 L265.9045 175.7143 L265.9201 169.8976 L263.4888 175.7143 L263.4888 175.7143 Z M247.8634 175.7143 L245.2252 169.592 L245.2252 175.7143 L247.8634 175.7143 Z  M225.2112 124.1722 L225.2112 112.4481 L231.8247 112.4481 L231.8247 77.3617 L225.2112 77.3617 L225.2112 65.6379 L245.1492 65.6379 L265.0873 99.0981 L265.0873 77.3617 L258.4738 77.3617 L258.4738 65.6379 L285.0253 65.6379 L285.0253 77.3617 L278.4118 77.3617 L278.4118 124.1722 L265.0873 124.1722 L245.1492 90.7118 L245.1492 112.4481 L251.7627 112.4481 L251.7627 124.1722 L225.2112 124.1722 L225.2112 124.1722 Z M225.2112 189.2001 L225.2112 177.4732 L231.2546 177.4732 L231.2546 142.6337 L225.2112 142.6337 L225.2112 130.9065 L243.4161 130.9065 L255.6218 159.2563 L267.7833 130.9065 L285.0253 130.9065 L285.0253 142.6337 L278.9819 142.6337 L278.9819 177.4732 L285.0253 177.4732 L285.0253 189.2001 L261.6506 189.2001 L261.6506 177.4732 L267.6943 177.4732 L267.7388 160.9072 L255.7701 189.5417 L243.4309 160.9072 L243.4309 177.4732 L249.2969 177.4732 L249.2969 189.2001 L225.2112 189.2001 Z  M227.0055 122.4162 L249.9684 122.4162 L249.9684 114.2042 L243.3549 114.2042 L243.3549 84.2145 L266.1182 122.4162 L276.6175 122.4162 L276.6175 75.6057 L283.231 75.6057 L283.231 67.394 L260.2681 67.394 L260.2681 75.6057 L266.8819 75.6057 L266.8819 105.5957 L244.1183 67.394 L227.0055 67.394 L227.0055 75.6057 L233.619 75.6057 L233.619 114.2042 L227.0055 114.2042 L227.0055 122.4162 L227.0055 122.4162 Z M227.0055 187.4412 L247.5023 187.4412 L247.5023 179.2321 L241.6365 179.2321 L241.6365 152.2225 L255.7449 184.9626 L269.5575 151.9169 L269.4841 179.2321 L263.4452 179.2321 L263.4452 187.4412 L283.231 187.4412 L283.231 179.2321 L277.1875 179.2321 L277.1875 140.8745 L283.231 140.8745 L283.231 132.6657 L268.9753 132.6657 L255.6249 163.7872 L242.2259 132.6657 L227.0055 132.6657 L227.0055 140.8745 L233.0493 140.8745 L233.0493 179.2321 L227.0055 179.2321 L227.0055 187.4412 Z " fill="#FFFFFF" fill-rule="evenodd"></path></svg>';
const Logo = ({neg, h=40}) => html`<span class="logo" style=${{height:h+'px',width:(h*0.9)+'px'}} role="img" aria-label="Colégio Nova Meta" dangerouslySetInnerHTML=${{__html: neg? LOGO_NEG : LOGO_COR}}></span>`;

/* ================= Nova Meta Currículos: banco de talentos =================
   Candidatos chegam pelo formulário público /trabalhe/ (área → cargo → perguntas → arquivo).
   Seleção: busca e filtros, ficha do candidato (dados, inscrições, respostas, currículo no Drive), estrelas, favoritos, etiquetas, anotações.
   Gestão: editor do formulário (áreas, cargos, perguntas), Google Drive, prazo de guarda (LGPD) e configurações. */
const PAPEL = {direcao:'Gestão', selecao:'Seleção', consulta:'Consulta'};
const TIPO_N = {texto:'Resposta curta', paragrafo:'Texto longo', opcoes:'Uma opção', multipla:'Várias opções', sim_nao:'Sim ou não', numero:'Número', data:'Data', upload:'Arquivo (anexo)'};
const C = {d:null, set:null};
const ehGer = () => C.d.eu.papel==='direcao';
const edita = () => ['direcao','selecao'].includes(C.d.eu.papel);
const apiC = (rota, corpo={}) => api('curriculos/'+rota, corpo);
const iniciais = n => (n||'').trim().split(/\s+/).filter(p=>/^\p{L}/u.test(p)).map((p,i,a)=>i===0||i===a.length-1?p[0]:'').join('').toUpperCase().slice(0,2);
const arqUrl = (id, baixar) => '/api/curriculos/arquivo?id='+encodeURIComponent(id)+(baixar?'&baixar=1':'');
const whats = t => { const d=(t||'').replace(/\D/g,''); return d ? 'https://wa.me/'+(d.length<=11?'55':'')+d : ''; };
const fBytes = n => n>=1048576 ? (n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB' : Math.max(1,Math.round(n/1024))+' KB';
const valorTxt = v => v && typeof v==='object' && !Array.isArray(v) ? html`<a href=${'/api/curriculos/arquivo?anexo='+encodeURIComponent(v.arquivo_id)} target="_blank" rel="noopener">${I('file','ic sm')} ${v.nome||'anexo'}</a>` : Array.isArray(v) ? v.join(', ') : (/^\d{4}-\d{2}-\d{2}$/.test(v)?fData(v):v);

function Estrelas({v, set, tam}){
  return html`<span class=${'estrelas'+(tam?' '+tam:'')} role=${set?'radiogroup':null} aria-label=${'Avaliação: '+v+' de 5'}>${[1,2,3,4,5].map(n=>set
    ? html`<button type="button" class=${n<=v?'on':''} aria-label=${n+' estrela'+(n>1?'s':'')} aria-checked=${n===v} role="radio" onClick=${()=>set(n===v?0:n)}>${I('estrela','ic sm')}</button>`
    : html`<span class=${n<=v?'on':''}>${I('estrela','ic sm')}</span>`)}</span>`;
}

/* ---------- banco de talentos ---------- */
const FILTRO0 = {q:'', area_id:'', cargo_id:'', escolaridade:'', cidade:'', situacao:'ativos', ordem:'recentes', avaliacao_min:0, status:'', exp_min:'', bairro:'', tag:''};
function Banco(){
  const d=C.d;
  const [f,setF]=useState(()=>{ try{ return {...FILTRO0, ...JSON.parse(lsGet('nm-cur-filtro')||'{}')}; }catch{ return FILTRO0; } });
  const [l,setL]=useState(null); const [aberto,setAberto]=useState(null); const [mais,setMais]=useState(false);
  const t=useRef(0);
  const buscar=async(x=f)=>{ try{ setL(await apiC('candidatos', x)); }catch(e){ toast(e.message,'erro'); } };
  useEffect(()=>{ lsSet('nm-cur-filtro', JSON.stringify(f)); clearTimeout(t.current); t.current=setTimeout(()=>buscar(f), f.q?300:0); },[f]);
  const up=(k,v)=>setF(x=>({...x,[k]:v, ...(k==='area_id'?{cargo_id:''}:{})}));
  const area=d.areas.find(a=>a.id===f.area_id);
  const filtrosAtivos=['escolaridade','cidade','avaliacao_min','exp_min','bairro','tag'].filter(k=>f[k]).length;
  const fechar=async(mudou)=>{ setAberto(null); if(mudou){ buscar(); C.recarregar(); } };
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('curriculos')}</span><div class="grow"><h1>Banco de talentos</h1><p class="sub">Candidatos que se inscreveram pelo formulário "Trabalhe conosco".</p></div>
      <button class="btn" onClick=${()=>copiar(d.link_publico)}>${I('copy')} Link do formulário</button></div>
    <div class="kpis">
      <${Kpi} hero l="Novos para ver" v=${d.kpi.novos}/>
      <${Kpi} l="No banco" v=${d.kpi.total-d.kpi.arquivados} d=${d.kpi.arquivados?d.kpi.arquivados+' arquivados':null}/>
      <${Kpi} l="Favoritos" v=${d.kpi.favoritos}/>
      <${Kpi} l="Chegaram este mês" v=${d.kpi.mes}/>
    </div>
    <div class="cur-areas">${d.areas.filter(a=>a.ativo||d.por_area[a.id]).map(a=>html`<button class=${'cur-area'+(f.area_id===a.id?' on':'')} onClick=${()=>up('area_id', f.area_id===a.id?'':a.id)}>
      <span class="bola-p">${I(a.icone,'ic sm')}</span>${a.nome}<b>${d.por_area[a.id]||0}</b></button>`)}</div>
    ${area&&area.cargos.length?html`<div class="seg wrap cur-cargos"><button class=${!f.cargo_id?'on':''} onClick=${()=>up('cargo_id','')}>Todos os cargos</button>${area.cargos.map(c=>html`<button class=${f.cargo_id===c.id?'on':''} onClick=${()=>up('cargo_id',c.id)}>${c.nome} <span class="n">${d.por_cargo[c.id]||0}</span></button>`)}</div>`:null}
    <div class="seg wrap cur-funil" role="group" aria-label="Etapa"><button class=${!f.status?'on':''} onClick=${()=>up('status','')}>Todas as etapas</button>${Object.entries(d.status).map(([k,t])=>html`<button class=${f.status===k?'on':''} onClick=${()=>up('status',f.status===k?'':k)}>${t} <span class="n">${d.por_status[k]||0}</span></button>`)}</div>
    <div class="bar-filtros">
      <${SearchBox} value=${f.q} onInput=${v=>up('q',v)} placeholder="Nome, e-mail, cidade, resposta, etiqueta…"/>
      <select class="inline-input" aria-label="Situação" value=${f.situacao} onChange=${e=>up('situacao',e.target.value)}>
        <option value="ativos">Ativos</option><option value="novos">Só novos</option><option value="favoritos">Favoritos</option><option value="arquivados">Arquivados</option><option value="todos">Todos</option></select>
      <select class="inline-input" aria-label="Ordem" value=${f.ordem} onChange=${e=>up('ordem',e.target.value)}><option value="recentes">Mais recentes</option><option value="avaliacao">Melhor avaliados</option><option value="nome">Nome (A–Z)</option></select>
      <button class=${'btn'+(filtrosAtivos?' pri':'')} onClick=${()=>setMais(!mais)} aria-expanded=${mais}>${I('filtro')} Filtros${filtrosAtivos?' ('+filtrosAtivos+')':''}</button>
    </div>
    ${mais?html`<div class="card pad cur-mais">
      <div class="frow">
        <${Fld} label="Escolaridade"><select value=${f.escolaridade} onChange=${e=>up('escolaridade',e.target.value)}><option value="">Qualquer</option>${d.escolaridade.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Cidade"><select value=${f.cidade} onChange=${e=>up('cidade',e.target.value)}><option value="">Qualquer</option>${d.cidades.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Experiência (pela ficha)"><select value=${f.exp_min} onChange=${e=>up('exp_min',e.target.value)}><option value="">Qualquer</option>${[1,2,3,5,10].map(n=>html`<option value=${n}>${n}+ ano${n>1?'s':''}</option>`)}</select><//>
        <${Fld} label="Bairro"><select value=${f.bairro} onChange=${e=>up('bairro',e.target.value)}><option value="">Qualquer</option>${d.bairros.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Etiqueta"><select value=${f.tag} onChange=${e=>up('tag',e.target.value)}><option value="">Qualquer</option>${d.todas_tags.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Avaliação mínima"><div style="padding-top:6px"><${Estrelas} v=${f.avaliacao_min} set=${n=>up('avaliacao_min',n)}/></div><//>
      </div>
      <div class="row"><button class="btn ghost right" onClick=${()=>setF({...FILTRO0, q:f.q})}>Limpar filtros</button></div>
    </div>`:null}
    ${!l?html`<div class="loading"><span class="spin"></span>Buscando…</div>`
      : !l.candidatos.length?html`<${Empty} t=${d.kpi.total?'Ninguém com esses filtros.':'Nenhum currículo ainda.'}>${d.kpi.total?'Mude os filtros ou a busca.':html`Divulgue o link <b>${d.link_publico}</b> no site, no Instagram e nas faixas.`}<//>`
      : html`<p class="small muted" style="margin:0 0 8px">${l.candidatos.length}${l.limite?'+':''} candidato(s)</p>
        <div class="cands">${l.candidatos.map(c=>html`<button class=${'cand'+(c.novo?' novo':'')+(c.arquivado?' arq':'')} onClick=${()=>setAberto(c.id)}>
          <span class="cand-av">${iniciais(c.nome)}</span>
          <div class="cand-c">
            <div class="cand-t"><b>${c.nome}</b>${c.favorito?html`<span class="fav" title="Favorito">${I('estrela','ic sm')}</span>`:null}${c.teste?html`<span class="pill plain">Teste</span>`:null}<span class="grow"></span><${StatusPill} s=${c.status}/></div>
            <div class="cand-v">${c.vagas.slice(0,3).join(' · ')}${c.vagas.length>3?' …':''}</div>
            <div class="cand-m">${[c.bairro||c.cidade, c.idade?c.idade+' anos':null, c.escolaridade, c.exp_meses?fMeses(c.exp_meses)+' de experiência':null, c.nota_entrevista!=null?'entrevista '+String(c.nota_entrevista).replace('.',','):null].filter(Boolean).join(' · ')}${c.eliminada?html` <span class="pill bad sem-ponto">Eliminatória</span>`:null}</div>
            <div class="cand-r">${c.avaliacao?html`<${Estrelas} v=${c.avaliacao}/>`:null}${c.tags.map(t=>html`<span class="tagc">${t}</span>`)}<span class="grow"></span><span class="q">${fDataC(c.em)}</span>${c.pendente_drive?html`<span title="Arquivo ainda não foi para o Drive" class="warn-ic">${I('drive','ic sm')}</span>`:null}</div>
          </div></button>`)}</div>`}
    ${aberto?html`<${Ficha} id=${aberto} fechar=${fechar}/>`:null}
  </div>`;
}

function Ficha({id, fechar}){
  const [r,setR]=useState(null); const [nota,setNota]=useState(''); const [tag,setTag]=useState(''); const [busy,setBusy]=useState(false);
  const [excl,setExcl]=useState(false); const mudou=useRef(false);
  useEffect(()=>{ apiC('candidato',{id}).then(setR, e=>{ toast(e.message,'erro'); fechar(); }); mudou.current=true; },[id]);
  async function salvar(dados, msg){ setBusy(true); try{ setR(await apiC('candidato_salvar',{id, dados})); mudou.current=true; if(msg) toast(msg); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  async function anotar(e){ e.preventDefault(); if(!nota.trim()) return; setBusy(true); try{ setR(await apiC('nota',{id, texto:nota})); setNota(''); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  async function excluir(){ setBusy(true); try{ await apiC('candidato_excluir',{id}); toast('Candidato e arquivos excluídos.'); fechar(true); }catch(e){ toast(e.message,'erro'); setBusy(false); } }
  if (!r) return html`<${Modal} title="Candidato" onClose=${()=>fechar(false)}><div class="loading"><span class="spin"></span>Abrindo…</div><//>`;
  const c=r.candidato; const pode=edita();
  const addTag=e=>{ e.preventDefault(); const t=tag.trim(); if(!t) return; salvar({tags:[...c.tags, t]}); setTag(''); };
  const footer=html`<div class="row gap8 wrap" style="width:100%">
    ${pode?html`<button class="btn" disabled=${busy} onClick=${()=>salvar({arquivado:!c.arquivado}, c.arquivado?'Voltou para o banco.':'Arquivado.')}>${I('arquivar')} ${c.arquivado?'Desarquivar':'Arquivar'}</button>
      <button class="btn ghost" disabled=${busy} onClick=${()=>{ salvar({nao_lido:true}); fechar(true); }}>Marcar como não visto</button>`:null}
    <span class="grow"></span>
    ${ehGer()?(excl?html`<span class="small">Excluir tudo, inclusive no Drive?</span><button class="btn ghost" onClick=${()=>setExcl(false)}>Não</button><button class="btn danger" disabled=${busy} onClick=${excluir}>${I('trash')} Sim, excluir</button>`
      :html`<button class="btn ghost danger-t" onClick=${()=>setExcl(true)}>${I('trash')} Excluir (LGPD)</button>`):null}
  </div>`;
  return html`<${Modal} wide title=${c.nome} onClose=${()=>fechar(mudou.current)} footer=${footer}>
    <div class="ficha-c">
      <div class="ficha-top">
        <span class="cand-av g">${iniciais(c.nome)}</span>
        <div class="grow">
          <div class="row gap8 wrap" style="align-items:center">${pode?html`<${Estrelas} v=${c.avaliacao} set=${n=>salvar({avaliacao:n})} tam="g"/>`:html`<${Estrelas} v=${c.avaliacao} tam="g"/>`}
            ${pode?html`<button class=${'btn sm'+(c.favorito?' pri':'')} onClick=${()=>salvar({favorito:!c.favorito}, c.favorito?null:'Marcado como favorito.')}>${I('estrela','ic sm')} ${c.favorito?'Favorito':'Favoritar'}</button>`:null}
            ${c.arquivado?html`<span class="pill">Arquivado</span>`:null}</div>
          <div class="ficha-ct">
            <a href=${'mailto:'+c.email}>${I('email','ic sm')} ${c.email}</a>
            <a href=${whats(c.telefone)} target="_blank" rel="noopener">${I('telefone','ic sm')} ${c.telefone}</a>
            ${c.linkedin?html`<a href=${c.linkedin} target="_blank" rel="noopener noreferrer">${I('externo','ic sm')} LinkedIn / portfólio</a>`:null}
          </div>
        </div>
      </div>
      <dl class="ficha-dl">
        <div><dt>Idade</dt><dd>${c.idade?c.idade+' anos ('+fData(c.nascimento)+')':'—'}</dd></div>
        <div><dt>Escolaridade</dt><dd>${c.escolaridade||'—'}</dd></div>
        <div><dt>Cidade / bairro</dt><dd>${[c.cidade,c.bairro].filter(Boolean).join(' · ')||'—'}</dd></div>
        <div><dt>No banco desde</dt><dd>${fData(c.criado_em)}</dd></div>
      </dl>
      <div class="ficha-tags">${I('tag','ic sm')}${c.tags.map(t=>html`<span class="tagc">${t}${pode?html`<button aria-label=${'Tirar '+t} onClick=${()=>salvar({tags:c.tags.filter(x=>x!==t)})}>${I('x','ic sm')}</button>`:null}</span>`)}
        ${pode?html`<form onSubmit=${addTag} class="tag-add"><input placeholder="+ etiqueta (ex.: entrevistar)" maxlength="30" value=${tag} onInput=${e=>setTag(e.target.value)}/></form>`:(!c.tags.length?html`<span class="muted small">Sem etiquetas</span>`:null)}</div>

      <${Funil} c=${c} id=${id} setR=${x=>{ setR(x); mudou.current=true; }} pode=${pode}/>
      <${PerfilFicha} c=${c} id=${id} setR=${x=>{ setR(x); mudou.current=true; }} pode=${pode}/>

      <h5>Inscrições (${r.inscricoes.length})</h5>
      ${r.inscricoes.map(i=>html`<div class="insc">
        <div class="insc-h"><span class="bola-p">${I((C.d.areas.find(a=>a.id===i.area_id)||{}).icone||'ficha','ic sm')}</span><div class="grow"><b>${i.cargo||i.area}</b><span>${i.cargo?i.area+' · ':''}${fData(i.em)} ${fHora(i.em)}${i.como_soube?' · soube por: '+i.como_soube:''}</span></div></div>
        <div class="insc-arq">${I('file','ic sm')}<span class="grow">${i.arquivo.nome||'—'} <span class="muted">${i.arquivo.bytes?fBytes(i.arquivo.bytes):''}</span></span>
          <a class="btn sm" href=${arqUrl(i.id)} target="_blank" rel="noopener">${I('eye','ic sm')} Abrir</a>
          <a class="btn sm ghost" href=${arqUrl(i.id,1)}>${I('baixar','ic sm')}</a>
          ${i.arquivo.link?html`<a class="btn sm ghost" href=${i.arquivo.link} target="_blank" rel="noopener">${I('drive','ic sm')} Drive</a>`
            :i.arquivo.drive==='PENDENTE'?html`<span class="pill warn" title=${i.arquivo.erro||''}>Indo para o Drive</span>`:null}</div>
        ${i.eliminada?html`<div class="banner bad">${I('alerta')}<span><b>Eliminado por pergunta eliminatória.</b><br/><span class="small">${i.eliminacao}</span></span></div>`:null}
        ${i.respostas.length?html`<dl class="insc-r">${i.respostas.map(x=>html`<div><dt>${x.pergunta}</dt><dd>${valorTxt(x.valor)}</dd></div>`)}</dl>`:null}
      </div>`)}

      <h5>Anotações da seleção</h5>
      ${pode?html`<form class="nota-f" onSubmit=${anotar}><textarea rows="2" placeholder="Ex.: liguei dia 10, entrevista marcada para…" value=${nota} onInput=${e=>setNota(e.target.value)}></textarea><button class="btn pri" disabled=${busy||!nota.trim()}>${I('plus')} Anotar</button></form>`:null}
      ${r.notas.length?html`<div class="tl">${r.notas.map(n=>html`<div class="tl-it"><span>${I('nota','ic sm')}</span><div><div style="white-space:pre-wrap">${n.texto}</div><div class="q">${n.autor||'—'} · ${fData(n.em)} ${fHora(n.em)}</div></div></div>`)}</div>`:html`<p class="muted small">Nenhuma anotação.</p>`}
      <p class="small muted" style="margin-top:16px">${I('escudo','ic sm')} Autorizou guardar os dados em ${fData(c.consentimento_em)}.</p>
    </div>
  <//>`;
}

/* ---------- editor do formulário (gestão) ---------- */
function Formulario(){
  const d=C.d;
  const [sel,setSel]=useState(d.areas[0]?d.areas[0].id:'');
  const [ed,setEd]=useState(null); const [areaEd,setAreaEd]=useState(null); const [novoCargo,setNovoCargo]=useState('');
  const a=d.areas.find(x=>x.id===sel);
  const aplica=r=>C.set({areas:r.areas});
  async function chamar(rota, corpo, msg){ try{ aplica(await apiC(rota, corpo)); if(msg) toast(msg); return true; }catch(e){ toast(e.message,'erro'); return false; } }
  const mover=(tipo,id,dir)=>chamar('mover',{tipo,id,dir});
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('checklist')}</span><div class="grow"><h1>Formulário por área</h1><p class="sub">Cada área abre as próprias perguntas. Uma pergunta pode valer para a área toda ou só para um cargo.</p></div>
      <a class="btn" href=${'/trabalhe/'+(a?'#'+a.id:'')} target="_blank" rel="noopener">${I('eye')} Ver como o candidato vê</a></div>
    <div class="form-ed">
      <aside class="form-areas">
        ${d.areas.map((x,i)=>html`<div class=${'fa'+(x.id===sel?' on':'')+(x.ativo?'':' off')}>
          <button class="fa-b" onClick=${()=>setSel(x.id)}><span class="bola-p">${I(x.icone,'ic sm')}</span><span class="grow">${x.nome}${x.ativo?'':html` <span class="muted">(oculta)</span>`}</span></button>
          <span class="fa-mv"><button class="icon-btn" aria-label="Subir" disabled=${i===0} onClick=${()=>mover('area',x.id,-1)}>${I('left','ic sm rot90')}</button><button class="icon-btn" aria-label="Descer" disabled=${i===d.areas.length-1} onClick=${()=>mover('area',x.id,1)}>${I('right','ic sm rot90')}</button></span>
        </div>`)}
        <button class="btn ghost" onClick=${()=>setAreaEd({nome:'', descricao:'', icone:'ficha', ativo:true})}>${I('plus')} Nova área</button>
      </aside>
      ${a?html`<section class="form-area stack gap16">
        <div class="card pad">
          <div class="row gap12" style="align-items:center"><span class="bola">${I(a.icone)}</span><div class="grow"><h2 style="margin:0">${a.nome}</h2><p class="small muted" style="margin:2px 0 0">${a.descricao||'Sem descrição'}</p></div>
            <button class="btn" onClick=${()=>setAreaEd({...a})}>${I('edit')} Editar área</button></div>
        </div>
        <div class="card pad">
          <h3 class="sec-t">Cargos</h3>
          ${a.cargos.length?html`<div class="lst">${a.cargos.map((c,i)=>html`<${CargoLinha} key=${c.id} c=${c} primeiro=${i===0} ultimo=${i===a.cargos.length-1} chamar=${chamar} mover=${mover}/>`)}</div>`:html`<p class="small muted">Sem cargos: o candidato só escolhe a área.</p>`}
          <form class="row gap8" style="margin-top:10px" onSubmit=${async e=>{ e.preventDefault(); if(novoCargo.trim() && await chamar('cargo_salvar',{cargo:{area_id:a.id, nome:novoCargo}},'Cargo criado.')) setNovoCargo(''); }}>
            <input class="grow" placeholder="Novo cargo (ex.: Professor de Inglês)" maxlength="80" value=${novoCargo} onInput=${e=>setNovoCargo(e.target.value)}/><button class="btn" disabled=${!novoCargo.trim()}>${I('plus')} Incluir</button></form>
        </div>
        <div class="card pad">
          <div class="row" style="align-items:center"><h3 class="sec-t grow">Perguntas</h3><button class="btn pri" onClick=${()=>setEd({area_id:a.id, cargo_id:'', rotulo:'', ajuda:'', tipo:'texto', opcoes:[], obrigatoria:false, eliminatoria:false, elimina_se:'', ativo:true})}>${I('plus')} Nova pergunta</button></div>
          <p class="small muted" style="margin:4px 0 12px">Nome, e-mail, telefone, nascimento, escolaridade, cidade, LinkedIn e o arquivo do currículo já vêm em todas as áreas.</p>
          ${a.perguntas.length?html`<div class="pergs">${a.perguntas.map((p,i)=>html`<div class=${'perg'+(p.ativo?'':' off')}>
            <span class="perg-n">${i+1}</span>
            <div class="grow"><b>${p.rotulo}</b>
              <div class="perg-m"><span class="pill sem-ponto">${TIPO_N[p.tipo]||p.tipo}</span>${p.obrigatoria?html`<span class="pill warn sem-ponto">Obrigatória</span>`:null}${p.eliminatoria?html`<span class="pill bad sem-ponto" title=${'Elimina se: '+p.elimina_se}>Eliminatória: ${p.elimina_se}</span>`:null}
                ${p.cargo_id?html`<span class="pill info sem-ponto">Só: ${(a.cargos.find(c=>c.id===p.cargo_id)||{nome:'?'}).nome}</span>`:null}${p.ativo?null:html`<span class="pill sem-ponto">Oculta</span>`}</div>
              ${p.opcoes.length?html`<div class="small muted">${p.opcoes.join(' · ')}</div>`:null}</div>
            <span class="perg-a"><button class="icon-btn" aria-label="Subir" disabled=${i===0} onClick=${()=>mover('pergunta',p.id,-1)}>${I('left','ic sm rot90')}</button><button class="icon-btn" aria-label="Descer" disabled=${i===a.perguntas.length-1} onClick=${()=>mover('pergunta',p.id,1)}>${I('right','ic sm rot90')}</button>
              <button class="icon-btn" aria-label="Editar" onClick=${()=>setEd({...p, cargo_id:p.cargo_id||'', area_id:a.id})}>${I('edit','ic sm')}</button></span>
          </div>`)}</div>`:html`<${Empty} t="Nenhuma pergunta nesta área."/>`}
        </div>
      </section>`:html`<${Empty} t="Crie a primeira área."/>`}
    </div>
    ${ed?html`<${PerguntaEd} p=${ed} area=${a} fechar=${()=>setEd(null)} chamar=${chamar}/>`:null}
    ${areaEd?html`<${AreaEd} a=${areaEd} fechar=${()=>setAreaEd(null)} chamar=${chamar}/>`:null}
  </div>`;
}

function CargoLinha({c, primeiro, ultimo, chamar, mover}){
  const [nome,setNome]=useState(c.nome); const mud=nome.trim()&&nome.trim()!==c.nome;
  return html`<div class=${'lin'+(c.ativo?'':' off')}>
    <input class="grow inline-input" aria-label="Nome do cargo" value=${nome} maxlength="80" onInput=${e=>setNome(e.target.value)}/>
    ${mud?html`<button class="btn sm pri" onClick=${()=>chamar('cargo_salvar',{cargo:{...c, nome}},'Cargo renomeado.')}>Salvar</button>`:null}
    <label class="chk small"><input type="checkbox" checked=${c.ativo} onChange=${e=>chamar('cargo_salvar',{cargo:{...c, ativo:e.target.checked}}, e.target.checked?'Cargo aberto.':'Cargo fechado: some do formulário.')}/> Aberto</label>
    <button class="icon-btn" aria-label="Subir" disabled=${primeiro} onClick=${()=>mover('cargo',c.id,-1)}>${I('left','ic sm rot90')}</button><button class="icon-btn" aria-label="Descer" disabled=${ultimo} onClick=${()=>mover('cargo',c.id,1)}>${I('right','ic sm rot90')}</button>
  </div>`;
}

function AreaEd({a, fechar, chamar}){
  const [f,setF]=useState(a); const [busy,setBusy]=useState(false);
  async function ok(e){ e.preventDefault(); setBusy(true); if(await chamar('area_salvar',{area:f}, f.id?'Área salva.':'Área criada.')) fechar(); setBusy(false); }
  return html`<${Modal} title=${f.id?'Editar área':'Nova área'} onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Nome"><input required maxlength="80" value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})}/><//>
      <${Fld} label="Descrição" hint="Aparece no cartão da área para o candidato."><input maxlength="240" value=${f.descricao||''} onInput=${e=>setF({...f,descricao:e.target.value})}/><//>
      <${Fld} label="Ícone"><div class="ic-esc">${C.d.icones.map(n=>html`<button type="button" class=${f.icone===n?'on':''} aria-label=${n} aria-pressed=${f.icone===n} onClick=${()=>setF({...f,icone:n})}>${I(n)}</button>`)}</div><//>
      ${f.id?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Aparece no formulário</label>`:null}
      <div class="row gap8"><button type="button" class="btn ghost right" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy}>${busy?'Salvando…':'Salvar'}</button></div>
    </form>
  <//>`;
}

function PerguntaEd({p, area, fechar, chamar}){
  const [f,setF]=useState({...p, opTxt:(p.opcoes||[]).join('\n')}); const [busy,setBusy]=useState(false); const [del,setDel]=useState(false);
  const comOp=['opcoes','multipla'].includes(f.tipo);
  async function ok(e){ e.preventDefault(); setBusy(true);
    if (await chamar('pergunta_salvar',{pergunta:{...f, opcoes:f.opTxt.split('\n').map(s=>s.trim()).filter(Boolean)}}, f.id?'Pergunta salva.':'Pergunta incluída.')) fechar();
    setBusy(false); }
  async function excluir(){ setBusy(true); if (await chamar('pergunta_excluir',{id:f.id},'Pergunta excluída.')) fechar(); setBusy(false); }
  return html`<${Modal} title=${f.id?'Editar pergunta':'Nova pergunta'} onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Pergunta"><input required maxlength="200" value=${f.rotulo} onInput=${e=>setF({...f,rotulo:e.target.value})} placeholder="Ex.: Tem disponibilidade aos sábados?"/><//>
      <${Fld} label="Tipo de resposta"><div class="seg wrap">${Object.entries(TIPO_N).map(([k,t])=>html`<button type="button" class=${f.tipo===k?'on':''} onClick=${()=>setF({...f,tipo:k})}>${t}</button>`)}</div><//>
      ${comOp?html`<${Fld} label="Opções" hint="Uma por linha."><textarea rows="5" value=${f.opTxt} onInput=${e=>setF({...f,opTxt:e.target.value})}></textarea><//>`:null}
      <${Fld} label="Explicação (opcional)" hint="Texto pequeno embaixo da pergunta."><input maxlength="200" value=${f.ajuda||''} onInput=${e=>setF({...f,ajuda:e.target.value})}/><//>
      ${area.cargos.length?html`<${Fld} label="Vale para"><select value=${f.cargo_id||''} onChange=${e=>setF({...f,cargo_id:e.target.value})}><option value="">Todos os cargos de ${area.nome}</option>${area.cargos.map(c=>html`<option value=${c.id}>Só ${c.nome}</option>`)}</select><//>`:null}
      ${['opcoes','multipla','sim_nao','numero'].includes(f.tipo)?html`<div class="card pad stack gap8 elim-box">
        <label class="chk"><input type="checkbox" checked=${!!f.eliminatoria} onChange=${e=>setF({...f,eliminatoria:e.target.checked})}/> <b>Eliminatória</b> <span class="small muted">a resposta abaixo reprova o candidato sozinho (a seleção pode mudar depois)</span></label>
        ${f.eliminatoria?(f.tipo==='numero'
          ?html`<${Fld} label="Elimina quando o número for" hint='Ex.: "<2" elimina abaixo de 2; ">=60" elimina a partir de 60.'><input required maxlength="20" value=${f.elimina_se||''} onInput=${e=>setF({...f,elimina_se:e.target.value})} placeholder="<2"/><//>`
          :html`<${Fld} label="Elimina quando responder"><div class="seg wrap">${(f.tipo==='sim_nao'?['Sim','Não']:f.opTxt.split('\n').map(x=>x.trim()).filter(Boolean)).map(o=>{ const at=(f.elimina_se||'').split('|').filter(Boolean); const on=at.includes(o);
              return html`<button type="button" class=${on?'on':''} aria-pressed=${on} onClick=${()=>setF({...f,elimina_se:(on?at.filter(x=>x!==o):[...at,o]).join('|')})}>${o}</button>`; })}</div><//>`):null}
      </div>`:null}
      <div class="row gap16 wrap"><label class="chk"><input type="checkbox" checked=${f.obrigatoria} onChange=${e=>setF({...f,obrigatoria:e.target.checked})}/> Obrigatória</label>
        ${f.id?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Aparece no formulário</label>`:null}</div>
      <div class="row gap8 wrap">${f.id?(del?html`<span class="small">Excluir esta pergunta? As respostas já enviadas ficam guardadas.</span><button type="button" class="btn ghost" onClick=${()=>setDel(false)}>Não</button><button type="button" class="btn danger" disabled=${busy} onClick=${excluir}>Excluir</button>`
          :html`<button type="button" class="btn ghost danger-t" onClick=${()=>setDel(true)}>${I('trash')} Excluir</button>`):null}
        <button type="button" class="btn ghost right" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy}>${busy?'Salvando…':'Salvar'}</button></div>
    </form>
  <//>`;
}

/* ---------- configurações: Drive, link público, LGPD ---------- */
function carregarQr(){
  if (window.qrcode) return Promise.resolve();
  return new Promise((ok,falha)=>{ const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    s.onload=()=>window.qrcode?ok():falha(new Error('Não deu para carregar o gerador de QR.')); s.onerror=()=>falha(new Error('Sem conexão para gerar o QR.')); document.head.appendChild(s); });
}
function svgQr(url){ const q=window.qrcode(0,'M'); q.addData(url); q.make(); return q.createSvgTag({cellSize:8, margin:2, scalable:true}); }

function Config(){
  const d=C.d; const dr=d.drive;
  const [f,setF]=useState({...d.config}); const [busy,setBusy]=useState(''); const [qr,setQr]=useState(''); const [venc,setVenc]=useState(false); const [desc,setDesc]=useState(false);
  useEffect(()=>{ carregarQr().then(()=>setQr(svgQr(d.link_publico))).catch(()=>{}); },[]);
  async function salvar(e){ e.preventDefault(); setBusy('cfg'); try{ C.set(await apiC('config_salvar',{config:f})); toast('Configurações salvas.'); }catch(er){ toast(er.message,'erro'); } setBusy(''); }
  async function conectar(){ setBusy('drive'); try{ location.href=(await apiC('drive_conectar')).url; }catch(e){ toast(e.message,'erro'); setBusy(''); } }
  async function desconectar(){ setBusy('drive'); try{ C.set(await apiC('drive_desconectar')); toast('Drive desconectado.'); setDesc(false); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function testar(){ setBusy('testar'); try{ const r=await apiC('drive_testar'); C.set(r); toast(r.drive.status==='conectado'?'Drive respondendo normalmente.':'O Drive deu erro: '+r.drive.mensagem, r.drive.status==='conectado'?'ok':'erro'); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function sinc(){ setBusy('sinc'); try{ const r=await apiC('drive_sincronizar'); toast(r.falhas?`Enviados ${r.enviados}; ${r.falhas} falharam: ${r.erro||''}`:`Enviados ${r.enviados} para o Drive.`, r.falhas?'erro':'ok'); await C.recarregar(); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function excluirVenc(){ setBusy('venc'); try{ const r=await apiC('excluir_vencidos'); toast(r.excluidos+' ficha(s) excluída(s).'); setVenc(false); await C.recarregar(); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('config')}</span><div><h1>Configurações</h1><p class="sub">Google Drive, link do formulário e proteção de dados.</p></div></div>
    <div class="cfg-grid">
      <section class="card pad stack gap12">
        <div class="row gap12" style="align-items:center"><span class=${'bola'+(dr.status==='conectado'?' ok':'')}>${I('drive')}</span><div class="grow"><h3 class="sec-t" style="margin:0">Google Drive <span class=${'pill sem-ponto '+({conectado:'ok',erro:'bad',desconectado:'warn',nao_configurado:'warn'}[dr.status]||'')}>${{conectado:'Conectado',erro:'Com erro',desconectado:'Desconectado',nao_configurado:'Sem configuração'}[dr.status]||dr.status}</span></h3>
          <p class="small muted" style="margin:2px 0 0">${dr.status==='conectado'?html`Conectado${dr.conta?html` como <b>${dr.conta}</b>`:''}. Os currículos vão para <b>${d.config.pasta_raiz_nome}</b> › Área › Cargo.`:dr.mensagem}</p></div></div>
        ${dr.status==='erro'?html`<div class="banner bad">${I('alerta')}<span><b>O Drive respondeu com erro.</b> Clique em Reconectar e entre de novo com a conta do Google. Os currículos continuam guardados aqui até dar certo.<br/><span class="small">${dr.mensagem}</span></span></div>`:null}
        ${dr.pendentes?html`<div class="banner warn">${I('alerta')}<span><b>${dr.pendentes}</b> currículo(s) esperando ir para o Drive.${dr.erro?html`<br/><span class="small">Último erro: ${dr.erro}</span>`:null}</span></div>`:null}
        <div class="row gap8 wrap">
          ${dr.conectado?html`${dr.pasta?html`<a class="btn" href=${dr.pasta} target="_blank" rel="noopener">${I('externo')} Abrir pasta</a>`:null}
            ${dr.pendentes?html`<button class="btn pri" disabled=${!!busy} onClick=${sinc}>${busy==='sinc'?html`<span class="spin"></span> Enviando…`:html`${I('upload')} Enviar pendentes`}</button>`:null}
            <button class="btn" disabled=${!!busy} onClick=${testar}>${busy==='testar'?html`<span class="spin"></span> Testando…`:html`${I('check')} Testar conexão`}</button>
            ${dr.status==='erro'?html`<button class="btn pri" disabled=${!!busy} onClick=${conectar}>${I('drive')} Reconectar</button>`:null}
            ${desc?html`<span class="small">Desconectar? Novos currículos ficam aqui até conectar de novo.</span><button class="btn ghost" onClick=${()=>setDesc(false)}>Não</button><button class="btn danger" disabled=${!!busy} onClick=${desconectar}>Desconectar</button>`
              :html`<button class="btn ghost" onClick=${()=>setDesc(true)}>Desconectar</button>`}`
          :html`<button class="btn pri" disabled=${!!busy||!dr.configurado} onClick=${conectar}>${I('drive')} Conectar Google Drive</button>
            ${dr.configurado?null:html`<p class="small muted">Falta o acesso ao Google no servidor (o técnico configura uma vez).</p>`}`}
        </div>
        <p class="small muted">${I('cadeado','ic sm')} O sistema só enxerga as pastas e arquivos que ele mesmo criou no Drive. Para a equipe ver os arquivos pelo Drive, compartilhe a pasta com ela lá no Google Drive.</p>
      </section>

      <section class="card pad stack gap12">
        <h3 class="sec-t" style="margin:0">Link do formulário</h3>
        <div class="row gap8"><input class="grow inline-input" readonly value=${d.link_publico} onFocus=${e=>e.target.select()}/><button class="btn" onClick=${()=>copiar(d.link_publico)}>${I('copy')} Copiar</button><a class="btn ghost" href="/trabalhe/" target="_blank" rel="noopener" aria-label="Abrir">${I('externo')}</a></div>
        ${qr?html`<div class="cfg-qr"><div dangerouslySetInnerHTML=${{__html:qr}}></div><p class="small muted">QR para faixas, cartazes e redes. Clique com o botão direito para salvar, ou imprima a página.</p></div>`:null}
      </section>

      <form class="card pad stack gap12" onSubmit=${salvar}>
        <h3 class="sec-t" style="margin:0">Regras</h3>
        <${Fld} label="Nome da pasta principal no Drive"><input required maxlength="100" value=${f.pasta_raiz_nome} onInput=${e=>setF({...f,pasta_raiz_nome:e.target.value})}/><//>
        <div class="frow"><${Fld} label="Guardar dados por (meses)" hint="Prazo informado ao candidato (LGPD)."><input type="number" min="6" max="120" value=${f.retencao_meses} onInput=${e=>setF({...f,retencao_meses:e.target.value})}/><//>
          <${Fld} label="Envios por hora (mesmo aparelho)" hint="Contra robôs."><input type="number" min="1" max="50" value=${f.envios_por_hora} onInput=${e=>setF({...f,envios_por_hora:e.target.value})}/><//></div>
        <${Fld} label="Texto da autorização (LGPD)" hint="O candidato marca esta caixa antes de enviar."><textarea rows="4" maxlength="1000" value=${f.aviso_lgpd} onInput=${e=>setF({...f,aviso_lgpd:e.target.value})}></textarea><//>
        <div class="row"><button class="btn pri right" disabled=${!!busy}>${busy==='cfg'?'Salvando…':'Salvar'}</button></div>
      </form>

      <${CfgTestes}/>

      <section class="card pad stack gap12">
        <h3 class="sec-t" style="margin:0">Prazo de guarda (LGPD)</h3>
        <p class="small">${d.vencidos?html`<b>${d.vencidos}</b> ficha(s) sem atualização há mais de ${d.config.retencao_meses} meses.`:`Nenhuma ficha passou de ${d.config.retencao_meses} meses.`} Ao excluir, o currículo também sai do Drive.</p>
        ${d.vencidos?(venc?html`<div class="row gap8 wrap"><span class="small">Excluir ${d.vencidos} ficha(s) para sempre?</span><button class="btn ghost" onClick=${()=>setVenc(false)}>Não</button><button class="btn danger" disabled=${!!busy} onClick=${excluirVenc}>${I('trash')} Excluir</button></div>`
          :html`<div><button class="btn" onClick=${()=>setVenc(true)}>${I('trash')} Excluir vencidos</button></div>`):null}
      </section>
    </div>
  </div>`;
}

/* ---------- app ---------- */
function App(){
  const [st,setSt]=useState({ok:false, d:null, erro:null});
  const [view,setView]=useState(lsGet('nm-cur-view')||'banco');
  C.d=st.d; C.set=x=>setSt(s=>({...s, d:{...s.d, ...x}}));
  C.recarregar=async()=>{ try{ const d=await apiC('carregar'); C.set(d); return d; }catch{ return null; } };
  useEffect(()=>{
    const p=new URLSearchParams(location.search);
    apiC('carregar').then(d=>{ setSt({ok:true, d, erro:null});
      if (p.get('drive')){ setTimeout(()=>toast(p.get('drive')==='ok'?'Google Drive conectado!':(p.get('msg')||'Não deu para conectar o Drive.'), p.get('drive')==='ok'?'ok':'erro'),50); setView('config'); history.replaceState(null,'',location.pathname);
        if (p.get('drive')==='ok' && d.drive.pendentes) apiC('drive_sincronizar').then(()=>C.recarregar()).catch(()=>{}); }
    }, e=>{ if(e.status!==401) setSt({ok:true, d:null, erro:e}); });
  },[]);
  if (!st.ok) return html`<${Carregando} t="Carregando os currículos…"/>`;
  if (st.erro) return html`<${SemAcesso} sistema="Currículos" msg=${st.erro.message}/>`;
  const d=st.d;
  const nav=[{items:[{id:'banco', label:'Banco de talentos', icon:'curriculos', bdg:d.kpi.novos||null, bk:'info'}]},
    ...(ehGer()?[{t:'Gestão', items:[{id:'formulario', label:'Formulário por área', icon:'checklist'}, {id:'config', label:'Drive e configurações', icon:'config', bdg:d.drive.pendentes||(!d.drive.conectado?'!':null), bk:'warn'}]}]:[])];
  const ir=v=>{ setView(v); lsSet('nm-cur-view',v); };
  const V={banco:Banco, ...(ehGer()?{formulario:Formulario, config:Config}:{})}[view]||Banco;
  return html`<${Shell} sistema="Currículos" nav=${nav} atual=${view} ir=${ir} quem=${d.eu.nome} papel=${PAPEL[d.eu.papel]}><${V} key=${view}/><//>`;
}
render(html`<${App}/>`, document.getElementById('app'));

/* ---------- funil, ficha estruturada (extraída do currículo) e candidatos de teste ----------
   Só declarações de função: este arquivo entra depois do app.js no index.html. */
function fMeses(m){
  if (!m) return '0 mês';
  const a=Math.floor(m/12), r=m%12;
  return [a?a+(a>1?' anos':' ano'):'', r?r+(r>1?' meses':' mês'):''].filter(Boolean).join(' e ');
}
function fMes(s){ if(!s) return 'atual'; const [a,m]=s.split('-'); return m+'/'+a; }

function StatusPill({s}){
  const k={novo:'info', triado:'plain', entrevista:'warn', aprovado:'ok', reprovado:'bad', banco:'plain'}[s]||'plain';
  return html`<span class=${'pill sem-ponto st-'+s+' '+k}>${(C.d.status||{})[s]||s}</span>`;
}

function Funil({c, id, setR, pode}){
  const [nota,setNota]=useState(c.nota_entrevista==null?'':String(c.nota_entrevista).replace('.',','));
  const [busy,setBusy]=useState(false);
  async function salvar(dados, msg){ setBusy(true); try{ setR(await apiC('status_salvar',{id, ...dados})); if(msg) toast(msg); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  const etapas=Object.entries(C.d.status);
  return html`<div class="funil card pad">
    <div class="row gap8 wrap" style="align-items:center"><b class="grow">Etapa da seleção</b>${c.teste?html`<span class="pill plain sem-ponto">Candidato de teste</span>`:null}</div>
    ${pode?html`<div class="seg wrap funil-seg" role="group" aria-label="Etapa da seleção">${etapas.map(([k,t])=>html`<button type="button" class=${c.status===k?'on st-'+k:''} aria-pressed=${c.status===k} disabled=${busy} onClick=${()=>c.status!==k&&salvar({status:k},'Etapa: '+t+'.')}>${t}</button>`)}</div>`
      :html`<div><${StatusPill} s=${c.status}/></div>`}
    <div class="row gap8 wrap" style="align-items:center">
      <label class="small" for="nota-ent">Nota da entrevista (0 a 10)</label>
      ${pode?html`<input id="nota-ent" class="inline-input" style="width:80px" inputmode="decimal" value=${nota} onInput=${e=>setNota(e.target.value)}/>
        <button class="btn sm" disabled=${busy||nota===(c.nota_entrevista==null?'':String(c.nota_entrevista).replace('.',','))} onClick=${()=>salvar({nota_entrevista:nota.trim()},'Nota salva.')}>Salvar nota</button>`
        :html`<b>${c.nota_entrevista==null?'—':String(c.nota_entrevista).replace('.',',')}</b>`}
    </div>
  </div>`;
}

function perfilVazio(){ return {experiencias:[], formacao:[], cursos:[], idiomas:[], habilidades:[], disponibilidade:'', pretensao:'', referencias:[], resumo:''}; }
function PerfilFicha({c, id, setR, pode}){
  const [ed,setEd]=useState(false); const [busy,setBusy]=useState(false);
  const p=c.perfil; const auto=new Set(c.perfil_auto||[]);
  const A=k=>auto.has(k)?html`<span class="pill info sem-ponto auto" title="Preenchido automaticamente a partir do currículo. Confira.">automático</span>`:null;
  async function extrair(){ setBusy(true); try{ setR(await apiC('extrair',{id})); toast('Ficha preenchida a partir do currículo. Confira os campos.'); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  const lista=v=>v&&v.length?v.join(' · '):'—';
  return html`<div class="perfil">
    <div class="row gap8 wrap" style="align-items:center;margin-top:16px"><h5 class="grow" style="margin:0">Ficha do candidato</h5>
      ${pode&&C.d.ia?html`<button class="btn sm" disabled=${busy} onClick=${extrair}>${busy?html`<span class="spin"></span> Lendo o currículo…`:html`${I('brilho','ic sm')} ${p?'Ler de novo do currículo':'Extrair do currículo'}`}</button>`:null}
      ${pode?html`<button class="btn sm" onClick=${()=>setEd(true)}>${I('edit','ic sm')} ${p?'Editar':'Preencher'}</button>`:null}</div>
    ${c.perfil_erro?html`<div class="banner warn">${I('alerta')}<span class="small">Leitura automática: ${c.perfil_erro}</span></div>`:null}
    ${!p?html`<p class="small muted">${C.d.ia?'Ainda não preenchida. Use "Extrair do currículo" ou preencha à mão.':'Ainda não preenchida. A leitura automática do currículo está desligada (falta a chave da IA no servidor); preencha à mão.'}</p>`
    :html`
      ${p.resumo?html`<div class="perfil-res">${A('resumo')}<p>${p.resumo}</p></div>`:null}
      <div class="kpis perfil-k">
        <${Kpi} l="Experiência total" v=${fMeses(c.exp_meses||0)}/>
        <${Kpi} l="Na área pretendida" v=${fMeses(c.exp_area_meses||0)}/>
      </div>
      <div class="perfil-sec"><b>Experiências</b> ${A('experiencias')}
        ${p.experiencias.length?html`<div class="tl">${p.experiencias.map(e=>html`<div class="tl-it"><span>${I('pasta','ic sm')}</span><div>
          <div><b>${e.cargo||'—'}</b>${e.empresa?' · '+e.empresa:''} ${e.na_area?html`<span class="pill ok sem-ponto">na área</span>`:null}</div>
          <div class="q">${e.inicio?fMes(e.inicio)+' – '+fMes(e.fim):'período não informado'}</div>
          ${e.atividades?html`<div class="small">${e.atividades}</div>`:null}</div></div>`)}</div>`:html`<span class="muted small"> nenhuma</span>`}</div>
      <dl class="ficha-dl perfil-dl">
        <div><dt>Formação ${A('formacao')}</dt><dd>${p.formacao.length?p.formacao.map(f=>html`<div>${f.curso}${f.instituicao?' · '+f.instituicao:''}${f.conclusao?' ('+f.conclusao+')':''}</div>`):'—'}</dd></div>
        <div><dt>Cursos e certificações ${A('cursos')}</dt><dd>${lista(p.cursos)}</dd></div>
        <div><dt>Idiomas ${A('idiomas')}</dt><dd>${lista(p.idiomas)}</dd></div>
        <div><dt>Habilidades ${A('habilidades')}</dt><dd>${lista(p.habilidades)}</dd></div>
        <div><dt>Disponibilidade ${A('disponibilidade')}</dt><dd>${p.disponibilidade||'—'}</dd></div>
        <div><dt>Pretensão salarial ${A('pretensao')}</dt><dd>${p.pretensao||'—'}</dd></div>
        <div><dt>Referências ${A('referencias')}</dt><dd>${p.referencias.length?p.referencias.map(x=>html`<div>${x}</div>`):'—'}</dd></div>
      </dl>
      ${c.perfil_em?html`<p class="q small">Atualizada em ${fData(c.perfil_em)} ${fHora(c.perfil_em)}.</p>`:null}`}
    ${ed?html`<${PerfilEd} p=${{...perfilVazio(), ...(p||{})}} id=${id} fechar=${()=>setEd(false)} setR=${setR}/>`:null}
  </div>`;
}

function PerfilEd({p, id, fechar, setR}){
  const lin=v=>(v||[]).join('\n');
  const [f,setF]=useState({...p, experiencias:p.experiencias.map(e=>({...e})), formacao:p.formacao.map(x=>({...x})), cursosT:lin(p.cursos), idiomasT:lin(p.idiomas), habilidadesT:lin(p.habilidades), referenciasT:lin(p.referencias)});
  const [busy,setBusy]=useState(false);
  const sp=t=>t.split('\n').map(x=>x.trim()).filter(Boolean);
  const upE=(i,k,v)=>setF(x=>({...x, experiencias:x.experiencias.map((e,j)=>j===i?{...e,[k]:v}:e)}));
  const upF=(i,k,v)=>setF(x=>({...x, formacao:x.formacao.map((e,j)=>j===i?{...e,[k]:v}:e)}));
  async function ok(e){ e.preventDefault(); setBusy(true);
    const perfil={experiencias:f.experiencias.filter(x=>x.empresa||x.cargo), formacao:f.formacao.filter(x=>x.curso), cursos:sp(f.cursosT), idiomas:sp(f.idiomasT), habilidades:sp(f.habilidadesT),
      referencias:sp(f.referenciasT), disponibilidade:f.disponibilidade, pretensao:f.pretensao, resumo:f.resumo};
    try{ setR(await apiC('perfil_salvar',{id, perfil})); toast('Ficha salva.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} wide title="Ficha do candidato" onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Resumo (até 3 linhas)"><textarea rows="3" maxlength="600" value=${f.resumo} onInput=${e=>setF({...f,resumo:e.target.value})}></textarea><//>
      <div><div class="row" style="align-items:center"><b class="grow">Experiências</b><button type="button" class="btn sm" onClick=${()=>setF({...f, experiencias:[...f.experiencias,{empresa:'',cargo:'',inicio:'',fim:'',atividades:'',na_area:false}]})}>${I('plus','ic sm')} Incluir</button></div>
        ${f.experiencias.map((e,i)=>html`<div class="card pad stack gap8 exp-ed">
          <div class="frow"><${Fld} label="Empresa"><input maxlength="120" value=${e.empresa} onInput=${x=>upE(i,'empresa',x.target.value)}/><//><${Fld} label="Cargo"><input maxlength="120" value=${e.cargo} onInput=${x=>upE(i,'cargo',x.target.value)}/><//></div>
          <div class="frow"><${Fld} label="Início"><input type="month" value=${e.inicio||''} onInput=${x=>upE(i,'inicio',x.target.value)}/><//><${Fld} label="Fim" hint="Vazio = emprego atual."><input type="month" value=${e.fim||''} onInput=${x=>upE(i,'fim',x.target.value)}/><//></div>
          <${Fld} label="Atividades"><textarea rows="2" maxlength="600" value=${e.atividades} onInput=${x=>upE(i,'atividades',x.target.value)}></textarea><//>
          <div class="row gap8"><label class="chk grow"><input type="checkbox" checked=${e.na_area} onChange=${x=>upE(i,'na_area',x.target.checked)}/> Experiência na área pretendida</label>
            <button type="button" class="btn sm ghost danger-t" onClick=${()=>setF(x=>({...x, experiencias:x.experiencias.filter((_,j)=>j!==i)}))}>${I('trash','ic sm')} Tirar</button></div>
        </div>`)}</div>
      <div><div class="row" style="align-items:center"><b class="grow">Formação</b><button type="button" class="btn sm" onClick=${()=>setF({...f, formacao:[...f.formacao,{curso:'',instituicao:'',conclusao:''}]})}>${I('plus','ic sm')} Incluir</button></div>
        ${f.formacao.map((x,i)=>html`<div class="frow form-ed-l"><${Fld} label="Curso"><input maxlength="120" value=${x.curso} onInput=${e=>upF(i,'curso',e.target.value)}/><//><${Fld} label="Instituição"><input maxlength="120" value=${x.instituicao} onInput=${e=>upF(i,'instituicao',e.target.value)}/><//>
          <${Fld} label="Conclusão"><input maxlength="20" value=${x.conclusao} onInput=${e=>upF(i,'conclusao',e.target.value)} placeholder="2020 ou cursando"/><//></div>`)}</div>
      <div class="frow"><${Fld} label="Cursos e certificações" hint="Um por linha."><textarea rows="3" value=${f.cursosT} onInput=${e=>setF({...f,cursosT:e.target.value})}></textarea><//>
        <${Fld} label="Idiomas" hint="Um por linha, com o nível."><textarea rows="3" value=${f.idiomasT} onInput=${e=>setF({...f,idiomasT:e.target.value})}></textarea><//></div>
      <div class="frow"><${Fld} label="Habilidades" hint="Uma por linha."><textarea rows="3" value=${f.habilidadesT} onInput=${e=>setF({...f,habilidadesT:e.target.value})}></textarea><//>
        <${Fld} label="Referências" hint="Nome - contato - relação, uma por linha."><textarea rows="3" value=${f.referenciasT} onInput=${e=>setF({...f,referenciasT:e.target.value})}></textarea><//></div>
      <div class="frow"><${Fld} label="Disponibilidade"><input maxlength="200" value=${f.disponibilidade} onInput=${e=>setF({...f,disponibilidade:e.target.value})}/><//>
        <${Fld} label="Pretensão salarial"><input maxlength="80" value=${f.pretensao} onInput=${e=>setF({...f,pretensao:e.target.value})}/><//></div>
      <p class="small muted">O campo que você mudar perde a marca "automático".</p>
      <div class="row gap8"><button type="button" class="btn ghost right" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy}>${busy?'Salvando…':'Salvar ficha'}</button></div>
    </form>
  <//>`;
}

function CfgTestes(){
  const d=C.d; const [busy,setBusy]=useState(''); const [conf,setConf]=useState(false);
  async function criar(){ setBusy('c'); try{ const r=await apiC('teste_criar'); C.set(r); toast(r.criados?r.criados+' candidato(s) de teste criados. Veja no Banco de talentos (etiqueta "teste").':'Os candidatos de teste já existem.'); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function excluir(){ setBusy('e'); try{ const r=await apiC('teste_excluir'); C.set(r); setConf(false); toast(r.excluidos+' candidato(s) de teste excluídos.'); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  return html`<section class="card pad stack gap12">
    <h3 class="sec-t" style="margin:0">Candidatos de teste</h3>
    <p class="small">Cria um candidato fictício por área (currículo de exemplo, respostas e ficha preenchida) para treinar a equipe. Ficam marcados como <b>teste</b> e saem todos de uma vez.</p>
    <div class="row gap8 wrap">
      <button class="btn" disabled=${!!busy} onClick=${criar}>${busy==='c'?html`<span class="spin"></span> Criando…`:html`${I('plus')} Criar candidatos de teste`}</button>
      ${d.testes?(conf?html`<span class="small">Excluir ${d.testes} de teste?</span><button class="btn ghost" onClick=${()=>setConf(false)}>Não</button><button class="btn danger" disabled=${!!busy} onClick=${excluir}>${I('trash')} Excluir</button>`
        :html`<button class="btn ghost danger-t" onClick=${()=>setConf(true)}>${I('trash')} Excluir os ${d.testes} de teste</button>`):null}
    </div>
    <h3 class="sec-t" style="margin:8px 0 0">Leitura automática do currículo</h3>
    <p class="small">${d.ia?html`<span class="pill ok sem-ponto">Ligada</span> Na ficha do candidato, o botão "Extrair do currículo" preenche experiências, formação, cursos e resumo. Sempre confira: os campos ficam marcados como "automático".`
      :html`<span class="pill warn sem-ponto">Desligada</span> Para ligar, o técnico coloca a chave da IA (anthropic_chave) no arquivo de configuração do servidor, fora do repositório. Sem ela, a ficha é preenchida à mão.`}</p>
  </section>`;
}

}