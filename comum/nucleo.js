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
