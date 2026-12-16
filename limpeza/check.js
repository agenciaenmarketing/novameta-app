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

/* ---------- Limpeza: estoque (motor comum est_*), Precisa comprar, consumo e cadastros do checklist ----------
   Só declarações de função: este arquivo entra depois do app.js e o render() já está lá. */
function estFmt(n){ return (Math.round(n*100)/100).toLocaleString('pt-BR'); }
function estSit(p){ return p.situacao==='ZERADO'?['Zerado','bad']:p.situacao==='BAIXO'?['Abaixo do mínimo','warn']:['OK','ok']; }
function estTipos(){ return {ENTRADA:'Entrada (compra)', SAIDA:'Saída (uso)', AJUSTE:'Ajuste (contagem)', PERDA:'Perda / avaria'}; }
function estTipoNome(t){ return ({BAIXA_AUTO:'Baixa automática'})[t] || estTipos()[t] || t; }

function Estoque(){
  const [d,setD]=useState(null); const [mov,setMov]=useState(null); const [ed,setEd]=useState(null); const [q,setQ]=useState(''); const [hist,setHist]=useState(null);
  const carregar=()=>apiL('estoque').then(r=>{ setD(r); L.set({comprar:r.compras.length}); }, e=>toast(e.message,'erro'));
  useEffect(()=>{ carregar(); },[]);
  if (!d) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  const l=d.produtos.filter(p=>(p.ativo||ehGer()) && (!q || p.nome.toLowerCase().includes(q.toLowerCase()) || (p.categoria||'').toLowerCase().includes(q.toLowerCase())));
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('estoque')}</span><div><h1>Produtos de limpeza</h1><p class="sub">Estoque atual, mínimo e ideal. Os itens do checklist dão baixa sozinhos.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>setHist({})}>${I('historico')} Movimentações</button>${ehGer()?html`<button class="btn" onClick=${()=>setEd({})}>${I('plus')} Produto</button>`:null}<button class="btn pri" onClick=${()=>setMov({})}>${I('entrada')} Lançar</button></div></div>
    <div class="kpis" style="margin-bottom:14px"><${Kpi} l="Produtos" v=${d.produtos.filter(p=>p.ativo).length}/><${Kpi} l="Zerados" v=${d.compras.filter(p=>p.situacao==='ZERADO').length} cls=${d.compras.some(p=>p.situacao==='ZERADO')?'bad':''}/><${Kpi} l="Abaixo do mínimo" v=${d.compras.filter(p=>p.situacao==='BAIXO').length}/></div>
    <div class="bar-filtros"><${SearchBox} value=${q} onInput=${setQ} placeholder="Buscar produto ou categoria"/></div>
    ${!l.length?html`<${Empty} t="Nenhum produto."/>`:html`<div class="lst">${l.map(p=>{ const [st,k]=estSit(p); return html`<div class=${'lin est '+p.situacao} style=${p.ativo?'':'opacity:.55'}>
      <span class=${'est-sinal '+k} title=${st}></span>
      <div class="grow"><b>${p.nome}</b><div class="sub">${p.categoria||'Sem categoria'}${p.local?' · '+p.local:''}${p.fornecedor?' · '+p.fornecedor:''}${p.ativo?'':' · desativado'}</div>
        <div class="sub">mínimo ${estFmt(p.minimo)} · ideal ${estFmt(p.ideal)}${p.pedido_em?' · pedido feito':''}</div></div>
      <div class="est-qtd"><b>${estFmt(p.estoque)}</b><span>${p.unidade}</span></div>
      <div class="row gap8"><button class="btn sm" onClick=${()=>setMov({produto_id:p.id})}>${I('entrada','ic sm')} Lançar</button>${ehGer()?html`<button class="btn sm ghost" aria-label=${'Editar '+p.nome} onClick=${()=>setEd(p)}>${I('edit','ic sm')}</button>`:null}</div>
    </div>`; })}</div>`}
    ${mov?html`<${MovEstoque} ini=${mov} produtos=${d.produtos.filter(p=>p.ativo)} fechar=${()=>setMov(null)} pronto=${r=>{ setD(r); L.set({comprar:r.compras.length}); }}/>`:null}
    ${ed?html`<${FormProduto} p=${ed.id?ed:null} unidades=${d.unidades} fechar=${()=>setEd(null)} pronto=${r=>{ setD(r); L.set({comprar:r.compras.length, produtos:r.produtos}); }}/>`:null}
    ${hist?html`<${Movimentos} produtos=${d.produtos} fechar=${()=>setHist(null)}/>`:null}
  </div>`;
}

function MovEstoque({ini, produtos, fechar, pronto}){
  const [f,setF]=useState({produto_id:ini.produto_id||'', tipo:'ENTRADA', qtd:'', motivo:'', ambiente_id:''}); const [busy,setBusy]=useState(false);
  const p=produtos.find(x=>x.id===+f.produto_id);
  async function ok(e){ e.preventDefault(); setBusy(true); try{ pronto(await apiL('mov',{...f, produto_id:+f.produto_id})); toast('Lançado.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title="Lançar no estoque" onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-mov" disabled=${busy||!f.produto_id||f.qtd===''||!f.motivo.trim()}>Lançar</button>`}>
    <form id="f-mov" class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Produto"><select required value=${f.produto_id} onChange=${e=>setF({...f,produto_id:e.target.value})}><option value="">Escolha</option>${produtos.map(x=>html`<option value=${x.id}>${x.nome} (${estFmt(x.estoque)} ${x.unidade})</option>`)}</select><//>
      <${Fld} label="Tipo"><div class="seg wrap">${Object.entries(estTipos()).map(([k,t])=>html`<button type="button" class=${f.tipo===k?'on':''} onClick=${()=>setF({...f,tipo:k})}>${t}</button>`)}</div><//>
      <div class="frow"><${Fld} label=${f.tipo==='AJUSTE'?'Quantidade contada':'Quantidade'} hint=${p?(f.tipo==='AJUSTE'?'O estoque passa a ser este número. Hoje: '+estFmt(p.estoque):'Em '+p.unidade+'. Hoje: '+estFmt(p.estoque)):''}><input type="number" min="0" step="0.01" required value=${f.qtd} onInput=${e=>setF({...f,qtd:e.target.value})}/><//>
        ${['SAIDA','PERDA'].includes(f.tipo)?html`<${Fld} label="Banheiro (opcional)"><select value=${f.ambiente_id} onChange=${e=>setF({...f,ambiente_id:e.target.value})}><option value="">—</option>${L.d.ambientes.map(a=>html`<option value=${a.id}>${a.nome}</option>`)}</select><//>`:null}</div>
      <${Fld} label="Motivo"><input required value=${f.motivo} onInput=${e=>setF({...f,motivo:e.target.value})} placeholder=${{ENTRADA:'Ex.: compra no atacado, NF 1234', SAIDA:'Ex.: limpeza pesada da quadra', AJUSTE:'Ex.: contagem de sexta', PERDA:'Ex.: frasco vazou'}[f.tipo]}/><//>
    </form>
  <//>`;
}

function FormProduto({p, unidades, fechar, pronto}){
  const [f,setF]=useState({id:p?.id||0, nome:p?.nome||'', categoria:p?.categoria||'', unidade:p?.unidade||'unidade', estoque:'', minimo:p?.minimo??'', ideal:p?.ideal??'', local:p?.local||'', fornecedor:p?.fornecedor||'', ativo:p?p.ativo:true});
  const [fotos,setFotos]=useState([]); const [busy,setBusy]=useState(false);
  async function ok(e){ e.preventDefault(); setBusy(true); try{ const r=await apiL('produto_salvar',{produto:{...f, foto:fotos[0]||''}}); pronto(r); toast('Salvo.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${p?'Editar '+p.nome:'Novo produto'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-prod" disabled=${busy}>Salvar</button>`}>
    <form id="f-prod" class="stack gap12" onSubmit=${ok}>
      <div class="frow"><${Fld} label="Nome"><input required value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})}/><//><${Fld} label="Categoria"><input value=${f.categoria} onInput=${e=>setF({...f,categoria:e.target.value})} placeholder="Ex.: Produtos de limpeza"/><//></div>
      <div class="frow"><${Fld} label="Unidade"><select value=${f.unidade} onChange=${e=>setF({...f,unidade:e.target.value})}>${[...new Set([...unidades, f.unidade])].map(u=>html`<option>${u}</option>`)}</select><//>
        ${!p?html`<${Fld} label="Estoque atual" hint="Vira um ajuste de inventário."><input type="number" min="0" step="0.01" value=${f.estoque} onInput=${e=>setF({...f,estoque:e.target.value})}/><//>`:null}</div>
      <div class="frow"><${Fld} label="Estoque mínimo" hint="Chegou nele, entra no Precisa comprar."><input type="number" min="0" step="0.01" value=${f.minimo} onInput=${e=>setF({...f,minimo:e.target.value})}/><//>
        <${Fld} label="Estoque ideal" hint="Para sugerir quanto comprar."><input type="number" min="0" step="0.01" value=${f.ideal} onInput=${e=>setF({...f,ideal:e.target.value})}/><//></div>
      <div class="frow"><${Fld} label="Onde fica guardado"><input value=${f.local} onInput=${e=>setF({...f,local:e.target.value})}/><//><${Fld} label="Fornecedor preferencial"><input value=${f.fornecedor} onInput=${e=>setF({...f,fornecedor:e.target.value})}/><//></div>
      <${Fld} label="Foto (opcional)">${p&&p.fotos.length&&!fotos.length?html`<${Galeria} fotos=${p.fotos.map(id=>({id}))}/>`:null}<${FotosNovas} fotos=${fotos} setFotos=${setFotos} max=${1} rotulo=${p&&p.fotos.length?'Trocar foto':'Foto'}/><//>
      ${p?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Em uso (desativado some das listas, o histórico fica)</label>`:null}
    </form>
  <//>`;
}

function Movimentos({produtos, fechar}){
  const [pid,setPid]=useState(''); const [l,setL]=useState(null);
  useEffect(()=>{ setL(null); apiL('movimentos',{produto_id:+pid||0}).then(r=>setL(r.movimentos), e=>toast(e.message,'erro')); },[pid]);
  return html`<${Modal} title="Movimentações" wide onClose=${fechar} footer=${html`<button class="btn pri" onClick=${fechar}>Fechar</button>`}>
    <div class="stack gap12">
      <select class="inline-input" value=${pid} onChange=${e=>setPid(e.target.value)} aria-label="Produto"><option value="">Todos os produtos</option>${produtos.map(p=>html`<option value=${p.id}>${p.nome}</option>`)}</select>
      ${!l?html`<div class="loading"><span class="spin"></span></div>`:!l.length?html`<${Empty} t="Nada lançado ainda."/>`:html`<div class="tblwrap"><table class="tbl cards"><thead><tr><th>Quando</th><th>Produto</th><th>Tipo</th><th>Qtd</th><th>Saldo</th><th>Motivo</th><th>Quem</th></tr></thead><tbody>
        ${l.map(m=>html`<tr><td class="c-tit">${fData(m.em)} ${fHora(m.em)}</td><td data-l="Produto">${m.produto}</td><td data-l="Tipo">${estTipoNome(m.tipo)}</td>
          <td data-l="Qtd" style=${'color:'+(m.qtd<0?'var(--bad)':'var(--ok)')}>${m.qtd>0?'+':''}${estFmt(m.qtd)}</td><td data-l="Saldo">${estFmt(m.saldo)} ${m.unidade}</td>
          <td data-l="Motivo">${m.motivo}${m.ambiente_id?' · '+ambNome(m.ambiente_id):''}</td><td data-l="Quem">${nomeDe(m.colaborador_id||m.usuario_id)}</td></tr>`)}
      </tbody></table></div>`}
    </div>
  <//>`;
}

function Comprar(){
  const [l,setL]=useState(null); const [rec,setRec]=useState(null);
  const carregar=()=>apiL('compras').then(r=>{ setL(r.compras); L.set({comprar:r.compras.length}); }, e=>toast(e.message,'erro'));
  useEffect(()=>{ carregar(); },[]);
  async function pedido(p, feito){ try{ await apiL('pedido',{id:p.id, feito}); toast(feito?'Pedido marcado.':'Pedido desmarcado.'); carregar(); }catch(e){ toast(e.message,'erro'); } }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('compras')}</span><div><h1>Precisa comprar</h1><p class="sub">Produtos no mínimo ou abaixo. Zerados primeiro. Sugestão = ideal − estoque atual.</p></div>
      <div class="acts nao-imprime"><a class="btn" href="/api/limpeza/compras_csv" download>${I('baixar')} CSV</a><button class="btn" onClick=${()=>window.print()}>${I('impressora')} Imprimir / PDF</button></div></div>
    ${!l?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:!l.length?html`<${Empty} t="Nada para comprar.">Todos os produtos acima do mínimo.<//>`:html`
    <div class="tblwrap"><table class="tbl cards compras"><thead><tr><th>Produto</th><th>Estoque</th><th>Mínimo</th><th>Comprar</th><th>Fornecedor</th><th class="nao-imprime"></th></tr></thead><tbody>
      ${l.map(p=>{ const [st,k]=estSit(p); return html`<tr class=${p.situacao}><td class="c-tit"><b>${p.nome}</b> ${Pill(st,k)}${p.pedido_em?html` ${Pill('Pedido feito '+fData(p.pedido_em),'info')}`:null}</td>
        <td data-l="Estoque">${estFmt(p.estoque)} ${p.unidade}</td><td data-l="Mínimo">${estFmt(p.minimo)}</td><td data-l="Comprar"><b>${estFmt(p.pedido_qtd||p.sugerido)} ${p.unidade}</b></td><td data-l="Fornecedor">${p.fornecedor||'—'}</td>
        <td class="acts nao-imprime">${p.pedido_em?html`<button class="btn sm pri" onClick=${()=>setRec(p)}>${I('entrada','ic sm')} Recebido</button><button class="btn sm ghost" onClick=${()=>pedido(p,false)}>Desfazer</button>`
          :html`<button class="btn sm" onClick=${()=>pedido(p,true)}>${I('check','ic sm')} Pedido feito</button>`}</td></tr>`; })}
    </tbody></table></div>`}
    ${rec?html`<${Recebido} p=${rec} fechar=${()=>setRec(null)} pronto=${carregar}/>`:null}
  </div>`;
}
function Recebido({p, fechar, pronto}){
  const [q,setQ]=useState(String(p.pedido_qtd||p.sugerido||'')); const [busy,setBusy]=useState(false);
  async function ok(){ setBusy(true); try{ await apiL('recebido',{id:p.id, qtd:+q}); toast('Entrada lançada no estoque.'); pronto(); fechar(); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${'Chegou: '+p.nome} onClose=${fechar} footer=${html`<button class="btn" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy||!(+q>0)} onClick=${ok}>Lançar entrada</button>`}>
    <${Fld} label=${'Quantidade que chegou ('+p.unidade+')'}><input type="number" min="0" step="0.01" autofocus value=${q} onInput=${e=>setQ(e.target.value)}/><//>
  <//>`;
}

function Consumo(){
  const [de,setDe]=useState(addDias(L.d.hoje,-29)); const [ate,setAte]=useState(L.d.hoje); const [r,setR]=useState(null);
  useEffect(()=>{ setR(null); apiL('relatorio',{de, ate}).then(setR, e=>toast(e.message,'erro')); },[de,ate]);
  const porAmb={}; (r?.ambientes||[]).forEach(x=>{ (porAmb[x.ambiente_id]=porAmb[x.ambiente_id]||[]).push(x); });
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('painel')}</span><div><h1>Consumo</h1><p class="sub">Saídas, baixas do checklist e perdas no período. Média por dia e previsão de quando acaba.</p></div></div>
    <div class="bar-filtros"><input type="date" class="inline-input" value=${de} onInput=${e=>e.target.value&&setDe(e.target.value)} aria-label="De"/><span class="small muted">até</span><input type="date" class="inline-input" value=${ate} onInput=${e=>e.target.value&&setAte(e.target.value)} aria-label="Até"/></div>
    ${!r?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:html`
    <div class="tblwrap"><table class="tbl cards"><thead><tr><th>Produto</th><th>Consumo (${r.dias} dias)</th><th>Média/dia</th><th>Estoque</th><th>Acaba em</th></tr></thead><tbody>
      ${r.produtos.map(p=>html`<tr><td class="c-tit"><b>${p.nome}</b></td><td data-l="Consumo">${estFmt(p.consumo)} ${p.unidade}</td><td data-l="Média/dia">${estFmt(p.media_dia)}</td><td data-l="Estoque">${estFmt(p.estoque)}</td>
        <td data-l="Acaba em">${p.dias_ate_zerar===null?'—':html`<b style=${p.dias_ate_zerar<=7?'color:var(--bad)':''}>${p.dias_ate_zerar} dia${p.dias_ate_zerar===1?'':'s'}</b>`}</td></tr>`)}
    </tbody></table></div>
    <h2 class="sec-t" style="margin-top:22px">Por banheiro</h2>
    ${!Object.keys(porAmb).length?html`<${Empty} t="Sem baixas por banheiro no período."/>`:html`<div class="cfg-grid">${Object.entries(porAmb).map(([a,itens])=>html`<div class="card pad"><b>${ambNome(a)}</b>
      <div class="stack gap4" style="margin-top:8px">${itens.map(x=>html`<div class="row"><span class="grow small">${x.produto}</span><b class="small">${estFmt(x.consumo)} ${x.unidade}</b></div>`)}</div></div>`)}</div>`}`}
  </div>`;
}

/* ---------- gestão: itens do checklist e tipos de problema ---------- */
function Checklist(){
  const [ed,setEd]=useState(null); const [tp,setTp]=useState(null);
  const procs=L.d.procs, tipos=L.d.tipos_problema, prods=(L.d.produtos||[]).filter(p=>p.ativo);
  async function mover(lista, ids, i, d){ const n=ids.slice(); const j=i+d; if(j<0||j>=n.length) return; [n[i],n[j]]=[n[j],n[i]]; try{ L.set(await apiL('ordem',{lista, ids:n})); }catch(e){ toast(e.message,'erro'); } }
  const prodNome=id=>(L.d.produtos||[]).find(p=>p.id===id)?.nome||'—';
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('checklist')}</span><div><h1>Checklist e problemas</h1><p class="sub">O que a equipe marca em cada limpeza e os tipos de problema que ela pode reportar.</p></div></div>
    <div class="row gap8" style="margin:4px 0 10px"><h2 class="sec-t grow" style="margin:0">Itens do checklist</h2><button class="btn sm" onClick=${()=>setEd({})}>${I('plus','ic sm')} Item</button></div>
    <p class="small ink2" style="margin:0 0 10px">Só os itens <b>obrigatórios</b> bloqueiam o envio. Item com produto vinculado dá baixa no estoque a cada limpeza.</p>
    <div class="lst">${procs.map((p,i)=>html`<div class="lin" style=${p.ativo?'':'opacity:.55'}>
      <div class="ordem"><button class="icon-btn" aria-label="Subir" disabled=${!i} onClick=${()=>mover('procs',procs.map(x=>x.id),i,-1)}>${I('left','ic sm')}</button><button class="icon-btn" aria-label="Descer" disabled=${i===procs.length-1} onClick=${()=>mover('procs',procs.map(x=>x.id),i,1)}>${I('right','ic sm')}</button></div>
      <div class="grow"><b>${p.nome}</b> ${p.obrigatorio?Pill('Obrigatório','bad'):Pill('Opcional','')}<div class="sub">${p.produto_id?'Baixa: '+estFmt(p.qtd)+' × '+prodNome(p.produto_id):'Sem baixa de estoque'}${p.ativo?'':' · desativado'}</div></div>
      <button class="btn sm" onClick=${()=>setEd(p)}>${I('edit','ic sm')} Editar</button></div>`)}</div>
    <div class="row gap8" style="margin:24px 0 10px"><h2 class="sec-t grow" style="margin:0">Tipos de problema</h2><button class="btn sm" onClick=${()=>setTp({})}>${I('plus','ic sm')} Tipo</button></div>
    <p class="small ink2" style="margin:0 0 10px">Os do <b>grupo Manutenção</b> criam tarefa no quadro da Manutenção na hora, com foto, local e prioridade.</p>
    <div class="lst">${tipos.map((t,i)=>html`<div class="lin" style=${t.ativo?'':'opacity:.55'}>
      <div class="ordem"><button class="icon-btn" aria-label="Subir" disabled=${!i} onClick=${()=>mover('tipos',tipos.map(x=>x.id),i,-1)}>${I('left','ic sm')}</button><button class="icon-btn" aria-label="Descer" disabled=${i===tipos.length-1} onClick=${()=>mover('tipos',tipos.map(x=>x.id),i,1)}>${I('right','ic sm')}</button></div>
      <div class="grow"><b>${t.nome}</b> ${t.gera_tarefa_manutencao?Pill('Grupo Manutenção','info'):null}${t.ativo?'':html` <span class="small muted">desativado</span>`}</div>
      <button class="btn sm" onClick=${()=>setTp(t)}>${I('edit','ic sm')} Editar</button></div>`)}</div>
    ${ed?html`<${FormProc} p=${ed.id?ed:null} prods=${prods} fechar=${()=>setEd(null)}/>`:null}
    ${tp?html`<${FormTipo} t=${tp.id?tp:null} fechar=${()=>setTp(null)}/>`:null}
  </div>`;
}
function FormProc({p, prods, fechar}){
  const [f,setF]=useState({id:p?.id||0, nome:p?.nome||'', obrigatorio:p?p.obrigatorio:false, produto_id:p?.produto_id||'', qtd:p?.qtd||1, ativo:p?p.ativo:true}); const [busy,setBusy]=useState(false);
  async function ok(e){ e.preventDefault(); setBusy(true); try{ L.set(await apiL('proc_salvar',{proc:{...f, produto_id:+f.produto_id||0}})); toast('Salvo.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${p?'Editar item':'Novo item do checklist'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-proc" disabled=${busy}>Salvar</button>`}>
    <form id="f-proc" class="stack gap12" onSubmit=${ok}>
      <${Fld} label="O que a equipe marca"><input required value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})} placeholder="Ex.: Refil de papel higiênico"/><//>
      <label class="chk"><input type="checkbox" checked=${f.obrigatorio} onChange=${e=>setF({...f,obrigatorio:e.target.checked})}/> Obrigatório (sem ele, a limpeza não é enviada)</label>
      <div class="frow"><${Fld} label="Dá baixa em (opcional)"><select value=${f.produto_id} onChange=${e=>setF({...f,produto_id:e.target.value})}><option value="">Nenhum produto</option>${prods.map(x=>html`<option value=${x.id}>${x.nome}</option>`)}</select><//>
        ${f.produto_id?html`<${Fld} label=${'Quantidade por limpeza ('+(prods.find(x=>x.id===+f.produto_id)?.unidade||'')+')'}><input type="number" min="0.01" step="0.01" value=${f.qtd} onInput=${e=>setF({...f,qtd:e.target.value})}/><//>`:null}</div>
      ${p?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Em uso (desativado some do checklist, o histórico fica)</label>`:null}
    </form>
  <//>`;
}
function FormTipo({t, fechar}){
  const [f,setF]=useState({id:t?.id||'', nome:t?.nome||'', gera_tarefa_manutencao:t?t.gera_tarefa_manutencao:true, ativo:t?t.ativo:true}); const [busy,setBusy]=useState(false);
  async function ok(e){ e.preventDefault(); setBusy(true); try{ L.set(await apiL('tipo_salvar',{tipo:f})); toast('Salvo.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} title=${t?'Editar tipo':'Novo tipo de problema'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-tipo" disabled=${busy}>Salvar</button>`}>
    <form id="f-tipo" class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Nome"><input required value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})} placeholder="Ex.: Ar-condicionado"/><//>
      <label class="chk"><input type="checkbox" checked=${f.gera_tarefa_manutencao} onChange=${e=>setF({...f,gera_tarefa_manutencao:e.target.checked})}/> Grupo Manutenção (cria tarefa no quadro da Manutenção)</label>
      ${t?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Em uso</label>`:null}
    </form>
  <//>`;
}

}