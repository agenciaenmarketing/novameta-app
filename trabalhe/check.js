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

}