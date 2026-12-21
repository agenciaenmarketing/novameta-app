const {html, render, useState, useEffect, useMemo, useRef} = htmPreact;

/* ================= constantes ================= */
const GRUPOS = {
  g1:{label:'2/4/6/8', tam:['2','4','6','8']},
  g2:{label:'10/12/14/16', tam:['10','12','14','16']},
  g3:{label:'P/M/G', tam:['P','M','G']},
  g4:{label:'GG/EG', tam:['GG','EG']},
  un:{label:'Único', tam:['UN']},
};
const ORDEM_GRUPOS = ['g1','g2','g3','g4','un'];
const ORDEM_TAM = ['00','0','2','4','6','8','10','12','14','16','P','M','G','GG','EG','23-27','28-32','34-38','39-44','UN'];
const FORMAS = ['PIX','Dinheiro','Cartão de débito','Cartão de crédito','Boleto'];
const CANAIS = ['Presencial','Sophia by Layers','WhatsApp','E-mail','Ato da matrícula'];
const CANAL_DIGITAL = c => ['Sophia by Layers','WhatsApp','E-mail'].includes(c);
const CATS_DESPESA = ['Embalagens e sacolas','Frete','Bordado / personalização','Taxas de cartão','Outras'];
const MOTIVOS_AJUSTE = ['Entrada avulsa (sem pedido)','Devolução de cliente','Troca','Avaria / perda','Correção de contagem'];
const SERIES_SUG = ['Berçário','Maternal I','Maternal II','Pré I','Pré II','1º ano','2º ano','3º ano','4º ano','5º ano','6º ano','7º ano','8º ano','9º ano','1ª série EM','2ª série EM','3ª série EM'];
const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const MESES_L = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const DIAS = ['dom','seg','ter','qua','qui','sex','sáb'];
const CFG_PADRAO = {
  escola:{nome:'Colégio Nova Meta', cnpj:'', endereco:'', telefone:'', email:''},
  estoqueMinimo:3, prazoEncomendaDias:15, prazoRetiradaDias:7, coberturaDias:30,
  colunasCusto:[{id:'conf',label:'Confecção'},{id:'maraba',label:'Marabá'},{id:'bordado',label:'Bordado'}],
  rodapeRecibo:'Trocas: peça sem lavar e sem uso, com este comprovante.', maxParcelas:6,
  taxas:{pix:{pct:0,fixo:0.69}, debito:{pct:1.28,fixo:0}, credito:{pct:1.386,fixo:0}, parcelado:{pct:2.15,fixo:0}, boleto:{pct:0,fixo:2.15}, dinheiro:{pct:0,fixo:0}},
};
const CDN = {
  jspdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  xlsx:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
};
const TAB = Math.random().toString(36).slice(2,10);

/* ================= utilidades ================= */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
const clone = o => JSON.parse(JSON.stringify(o));
const clean = o => JSON.parse(JSON.stringify(o, (k,v) => v===undefined ? null : v));
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const pad = (n,w=2) => String(n).padStart(w,'0');
const r2 = n => Math.round((+n||0)*100)/100;
const _brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const brl = n => _brl.format(+n||0);
const nf0 = new Intl.NumberFormat('pt-BR');
const num = n => nf0.format(Math.round(+n||0));
const pct = (a,b) => b>0 ? Math.round(a/b*100)+'%' : '—';
function brlK(n){ n=+n||0; if (Math.abs(n)>=1000) return 'R$ '+(n/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil'; return 'R$ '+Math.round(n); }
function parseNum(s){ if (typeof s==='number') return s; s=String(s??'').trim().replace(/\s|R\$/g,''); if(!s) return 0; if (s.includes(',')) s=s.replace(/\./g,'').replace(',','.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,''); const v=parseFloat(s); return isFinite(v)?v:0; }
const fmtIn = n => (n===null||n===undefined||n==='') ? '' : String(n).replace('.',',');
const norm = s => (s??'').toString().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
function dayKey(x){ if(!x) return ''; if (typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) return x; const d=new Date(x); if(isNaN(d)) return ''; return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
const hoje = () => dayKey(new Date());
const agoraISO = () => new Date().toISOString();
function parseDay(k){ const [y,m,d]=dayKey(k).split('-').map(Number); return new Date(y,m-1,d); }
function addDias(k,n){ const d=parseDay(k); d.setDate(d.getDate()+n); return dayKey(d); }
function diffDias(a,b){ if(!a||!b) return null; return Math.round((parseDay(b)-parseDay(a))/864e5); }
function fData(x){ const k=dayKey(x); if(!k) return '—'; const [y,m,d]=k.split('-'); return `${d}/${m}/${y}`; }
function fDataC(x){ const k=dayKey(x); if(!k) return '—'; const [,m,d]=k.split('-'); return `${d}/${m}`; }
function fHora(x){ const d=new Date(x); return isNaN(d)?'':pad(d.getHours())+':'+pad(d.getMinutes()); }
function fDataHora(x){ return fData(x)+' '+fHora(x); }
function fDataLonga(k){ const d=parseDay(k); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES_L[d.getMonth()]} de ${d.getFullYear()}`; }
const nVenda = n => n ? String(n).padStart(5,'0') : '—';
const nPedido = n => n ? 'PF-'+String(n).padStart(4,'0') : 'PF-novo';
const tamLabel = t => t==='UN' ? 'Único' : t;
const primeiroNome = s => (s||'').trim().split(/\s+/)[0]||'';
const byNome = (a,b) => (a.nome||'').localeCompare(b.nome||'','pt-BR');
const tamIdx = t => { const i=ORDEM_TAM.indexOf(t); return i<0?99:i; };
function lsGet(k){ try{ return localStorage.getItem(k); }catch{ return null; } }
function lsSet(k,v){ try{ v===null? localStorage.removeItem(k) : localStorage.setItem(k,v); }catch{} }
function soma(arr, f){ let s=0; for (const x of arr) s+= +f(x)||0; return s; }
function media(arr){ return arr.length ? arr.reduce((s,x)=>s+x,0)/arr.length : null; }
const fDias = d => d===null||d===undefined ? '—' : (Math.round(d*10)/10).toLocaleString('pt-BR')+(Math.abs(d)===1?' dia':' dias');

/* ================= toasts ================= */
let toastSet = null;
function toast(msg, kind='ok'){ if(!toastSet) return; const id=uid(); toastSet(t=>[...t.slice(-3),{id,msg,kind}]); setTimeout(()=>toastSet&&toastSet(t=>t.filter(x=>x.id!==id)), kind==='erro'?6500:3400); }
function msgErro(e){
  if (e && e.api) return e.message;
  const c=e&&e.code;
  if (c==='invalid_argument') return 'Seu acesso não permite salvar isso. Peça à direção para ajustar seu nível de acesso.';
  if (c==='quota_exceeded') return 'O armazenamento do sistema está cheio. Exporte e arquive registros antigos.';
  if (c==='resource_exhausted') return 'Muitas operações seguidas. Aguarde alguns segundos e tente de novo.';
  if (c==='revoked'||c==='not_granted') return 'O acesso a este sistema foi alterado. Recarregue a página.';
  return 'Não foi possível salvar agora. Verifique a conexão e tente de novo.';
}
async function salvar(fn, okMsg){ try{ await fn(); if(okMsg) toast(okMsg); return true; } catch(e){ console.error(e); toast(msgErro(e),'erro'); return false; } }

/* ================= armazenamento ================= */
const COLS = ['config','produtos','fornecedores','alunos','vendas','pedidosForn','ajustes','financeiro','cupons','professores','auditoria'];
const S = { mode:'init', db:null, user:null, me:{id:null, admin:false, owner:false, canWrite:null}, raw:{}, data:{config:{...CFG_PADRAO}}, loaded:{}, ver:0, subs:new Set() };
COLS.forEach(c=>{ S.raw[c]={}; if(c!=='config') S.data[c]=[]; });
function emit(){ S.ver++; S.subs.forEach(f=>f(S.ver)); }
function rebuild(c){
  const arr = Object.entries(S.raw[c]).map(([id,o])=>({...o,id}));
  if (c==='config'){ const g=arr.find(x=>x.id==='geral')||{}; S.data.config={...CFG_PADRAO,...g, escola:{...CFG_PADRAO.escola,...(g.escola||{})}, taxas:{...CFG_PADRAO.taxas,...(g.taxas||{})}}; }
  else S.data[c]=arr;
}
const LS_KEY='uniformes-nova-meta-demo-v3';
function localSave(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(S.raw)); }catch{} }
async function retry(fn){
  try { return await fn(); }
  catch(e){
    if (e && e.code==='unavailable'){ await sleep(400+Math.random()*600); return await fn(); }
    if (e && e.code==='resource_exhausted'){ await sleep(1500+Math.random()*800); return await fn(); }
    throw e;
  }
}
async function dbSet(c,id,obj){
  obj=clean(obj); delete obj.id;
  if (S.mode==='api') return gravarApi(c,{op:'set',c,id,dados:obj},()=>{ S.raw[c][id]=obj; });
  if (S.mode==='db') return retry(()=>S.db.collection(c).doc(id).set(obj));
  S.raw[c][id]=obj; localSave(); rebuild(c); emit();
}
async function dbUpdate(c,id,part){
  part=clean(part); delete part.id;
  if (S.mode==='api') return gravarApi(c,{op:'update',c,id,dados:part},()=>{ S.raw[c][id]={...(S.raw[c][id]||{}),...part}; });
  if (S.mode==='db') return retry(()=>S.db.collection(c).doc(id).update(part));
  S.raw[c][id]={...(S.raw[c][id]||{}),...part}; localSave(); rebuild(c); emit();
}
async function dbDel(c,id){
  if (S.mode==='api') return gravarApi(c,{op:'delete',c,id},()=>{ delete S.raw[c][id]; });
  if (S.mode==='db') return retry(()=>S.db.collection(c).doc(id).delete());
  delete S.raw[c][id]; localSave(); rebuild(c); emit();
}
async function auditar(acao, alvo, motivo, antes){ try{ await dbSet('auditoria', uid(), {em:agoraISO(), por:S.me.id||null, acao, alvo, motivo:motivo||'', antes: antes? JSON.stringify(antes).slice(0,20000) : null}); }catch(e){ console.warn('auditoria',e); } }
async function aguardar(pred, ms=4000){ const t0=Date.now(); while(Date.now()-t0<ms){ if(pred()) return true; await sleep(120); } return pred(); }
async function proximoNumero(kind){
  const col = kind==='venda' ? 'vendas' : 'pedidosForn';
  const maxLocal = Math.max(0, ...S.data[col].map(x=>+x.numero||0));
  if (S.mode==='api') return (await api('uniforme/numero',{tipo:kind==='venda'?'venda':'pedido', minimo:maxLocal})).numero;
  if (S.mode!=='db') return maxLocal+1;
  const ref = S.db.doc('contadores/geral');
  for (let i=0;i<6;i++){
    try{
      const r = await ref.acquire({holder:TAB, ttlMs:5000});
      if (r.acquired){
        const s = await ref.get(); const body = s.exists ? {...s.data()} : {};
        const n = Math.max(+body[kind]||0, maxLocal)+1; body[kind]=n;
        await ref.set(clean(body)); return n;
      }
    }catch(e){ console.warn('contador', e); break; }
    await sleep(250+Math.random()*500);
  }
  return maxLocal+1;
}

/* ================= API do novameta.app (Hostinger) ================= */
// Publicado em novameta.app/uniforme, os dados ficam no MySQL pela API comum (/api/uniforme/*).
// Sem a API (arquivo aberto direto, artefato), o sistema cai no modo demonstração.
const SYNC_MS = 8000;
class ErroApi extends Error{ constructor(status,msg){ super(msg); this.status=status; this.api=true; } }
async function api(rota, corpo){
  let r;
  try{ r=await fetch('/api/'+rota,{method:corpo===undefined?'GET':'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','X-Requested-With':'novameta'}, body:corpo===undefined?undefined:JSON.stringify(corpo)}); }
  catch{ throw new ErroApi(0,'Sem conexão com o servidor. Verifique a internet e tente de novo.'); }
  let d=null; try{ d=await r.json(); }catch{ d=null; }
  if (!r.ok){
    if (r.status===401 && S.mode==='api' && S.sessao){ S.sessao=false; emit(); }
    throw new ErroApi(r.status, (d&&d.error) || (r.status===404?'Serviço não encontrado.':'Erro no servidor ('+r.status+'). Tente de novo.'));
  }
  return d;
}
async function gravarApi(c, op, aplicar){
  await api('uniforme/gravar',{ops:[op]});
  aplicar(); rebuild(c); emit();
}
/** Novo id de aluno: a base comum usa UUID. */
const novoIdAluno = () => (S.mode==='api' && crypto.randomUUID) ? crypto.randomUUID() : uid();
function aplicarCarga(r){
  S.mode='api'; S.sessao=true; S.erro=null;
  const p=r.eu.papel;
  S.me={id:r.eu.id, nome:r.eu.nome, email:r.eu.email, papel:p, admin:p==='direcao', owner:false, canWrite:p!=='consulta'};
  S.nomes=r.nomes||{}; S.seq=r.seq; S.alunosEm=r.alunosEm;
  for (const c of COLS){ S.raw[c]=r.docs[c]||{}; rebuild(c); S.loaded[c]=true; }
  emit();
}
async function sincronizar(){
  if (S.mode!=='api' || !S.sessao || S.sincronizando) return;
  S.sincronizando=true;
  try{
    const r=await api('uniforme/mudancas',{desde:S.seq, alunosEm:S.alunosEm});
    const mud=new Set();
    for (const x of r.docs){ if(!S.raw[x.c]) continue; if (x.dados===null) delete S.raw[x.c][x.id]; else S.raw[x.c][x.id]=x.dados; mud.add(x.c); }
    if (r.alunos){ S.raw.alunos=r.alunos; mud.add('alunos'); }
    S.seq=r.seq; S.alunosEm=r.alunosEm;
    mud.forEach(rebuild);
    if (mud.size || S.offline){ S.offline=false; emit(); }
  }catch(e){ if (e.status===0 && !S.offline){ S.offline=true; emit(); } }
  finally{ S.sincronizando=false; }
}
let _sync=null;
function iniciarSync(){
  if (_sync) return;
  _sync=setInterval(()=>{ if (document.visibilityState==='visible') sincronizar(); }, SYNC_MS);
  window.addEventListener('focus', sincronizar);
  document.addEventListener('visibilitychange', ()=>{ if (document.visibilityState==='visible') sincronizar(); });
}
/** Link de convite ou de nova senha (?type=invite|recovery&token=…): abre a sessão e pede a senha. */
async function tratarLinkAcesso(){
  const q=new URLSearchParams(location.search); const token=q.get('token');
  if (!token) return;
  history.replaceState(null,'',location.pathname);
  await api('auth/token',{token});
  S.criarSenha=q.get('type')==='invite'?'convite':'recuperacao';
}
/** Tenta a API. Devolve false quando não há API (modo demonstração). */
async function bootApi(){
  if (!/^https?:$/.test(location.protocol) || new URLSearchParams(location.search).has('demo')) return false;
  S.authErro='';
  try{ await tratarLinkAcesso(); }catch(e){ S.authErro=e.message; }
  try{ aplicarCarga(await api('uniforme/carregar',{})); iniciarSync(); return true; }
  catch(e){
    if (e.status===404 && !S.criarSenha) return false;
    S.mode='api'; S.sessao=false;
    if (e.status===403) S.authErro=e.message;
    else if (e.status!==401) S.authErro=e.message;
    emit(); return true;
  }
}
async function sairApi(){ try{ await api('auth/sair',{}); }catch{} S.sessao=false; S.criarSenha=null; for (const c of COLS){ S.raw[c]={}; rebuild(c); } emit(); }

/* ================= domínio ================= */
const sku = (pid,t) => pid+'|'+t;
const custoVar = v => { const c=v?.custo||{}; let t=0; for (const k in c) t+=(+c[k]||0); return t>0? r2(t) : null; };
function tamanhosDe(p){
  const out=[]; if(!p) return out;
  if (Array.isArray(p.variacoes)){ for (const v of p.variacoes){ for (const t of v.tams||[]) out.push({tam:t, grupo:v.id, preco:+v.preco>0?+v.preco:null, custo:custoVar(v)}); } return out; }
  for (const g of ORDEM_GRUPOS){ const pr=p.precos?.[g]; if (pr!==null && pr!==undefined && pr!=='' && +pr>0){ const cu=p.custos?.[g]; GRUPOS[g].tam.forEach(t=>out.push({tam:t, grupo:g, preco:+pr, custo:(cu===null||cu===undefined||cu==='')?null:+cu})); } }
  return out;
}
const tamanhosVenda = p => tamanhosDe(p).filter(t=>t.preco>0);
function grupoDe(t){ for (const g of ORDEM_GRUPOS) if (GRUPOS[g].tam.includes(t)) return g; return null; }
function precoDe(p,t){ const x=tamanhosDe(p).find(z=>z.tam===t); return x? x.preco : null; }
function custoDe(p,t){ if (Array.isArray(p?.variacoes)){ const v=p.variacoes.find(z=>(z.tams||[]).includes(t)); return v? custoVar(v) : null; } const x=tamanhosDe(p).find(z=>z.tam===t); return x? x.custo : null; }
function faixaPreco(p){ const ps=tamanhosVenda(p).map(t=>t.preco); if(!ps.length) return 'sem preço'; const a=Math.min(...ps), b=Math.max(...ps); return a===b? brl(a) : brl(a)+' a '+brl(b); }
function taxaKey(p){ const f=p.forma||''; if (f==='PIX') return 'pix'; if (f==='Cartão de débito') return 'debito'; if (f==='Cartão de crédito') return (+p.parcelas||1)>1?'parcelado':'credito'; if (f==='Boleto') return 'boleto'; return 'dinheiro'; }
function taxaPag(p, cfg=S.data.config){ const t=(cfg.taxas||CFG_PADRAO.taxas)[taxaKey(p)]||{pct:0,fixo:0}; return +p.valor>0 ? r2((+p.valor)*(+t.pct||0)/100 + (+t.fixo||0)) : 0; }
function taxaSimulada(valor, key, cfg=S.data.config){ const t=(cfg.taxas||CFG_PADRAO.taxas)[key]||{pct:0,fixo:0}; return r2(valor*(+t.pct||0)/100+(+t.fixo||0)); }
function custoItem(i){ if (i.custo!==null && i.custo!==undefined && i.custo!=='') return +i.custo; const p=S.data.produtos.find(x=>x.id===i.produtoId); return custoDe(p,i.tamanho)||0; }
const consome = it => it.status==='entregue' || it.status==='chegou';
const ativos = v => (v.itens||[]).filter(i=>!['cancelado','trocado','devolvido'].includes(i.status));
const subV = v => r2(soma(ativos(v), i=>i.qtd*i.preco));
const totV = v => r2(Math.max(0, subV(v)-(+v.desconto||0)));
const pagoV = v => r2(soma(v.pagamentos||[], p=>p.valor));
const saldoV = v => v.cancelada ? 0 : r2(Math.max(0, totV(v)-pagoV(v)));
function pagInfo(v){
  if (v.cancelada) return ['Cancelada','muted'];
  const t=totV(v), p=pagoV(v);
  if (p > t+0.005) return ['Crédito '+brl(p-t),'info'];
  if (p >= t-0.005) return ['Pago','ok'];
  if (p>0) return ['Falta '+brl(t-p),'warn'];
  return ['A pagar '+brl(t),'bad'];
}
function itemInfo(it){
  if (it.status==='cancelado') return ['Cancelado','muted'];
  if (it.status==='trocado') return ['Trocado','muted'];
  if (it.status==='devolvido') return ['Devolvido','muted'];
  if (it.status==='aguardando') return ['Aguardando fornecedor','warn'];
  if (it.status==='chegou') return ['Pronto p/ retirada','info'];
  return [it.tipo==='encomenda'?'Entregue (encomenda)':'Entregue','ok'];
}
function situacaoVenda(v){
  if (v.cancelada) return ['Cancelada','muted'];
  const its=ativos(v);
  if (its.some(i=>i.status==='aguardando')) return ['Encomenda pendente','warn'];
  if (its.some(i=>i.status==='chegou')) return ['Pronto p/ retirada','info'];
  return ['Concluída','ok'];
}
const recebidoItem = (po,iid) => soma(po.entregas||[], e=>e.itens?.[iid]||0);
function statusPO(po){
  if (po.status==='cancelado') return 'cancelado';
  if (po.status==='rascunho') return 'rascunho';
  const tot=soma(po.itens||[],i=>i.qtd); const rec=soma(po.itens||[],i=>Math.min(i.qtd,recebidoItem(po,i.id)));
  if (rec>=tot && tot>0) return 'recebido';
  if (po.saldoEncerrado) return 'encerrado';
  if (rec>0) return 'parcial';
  return 'enviado';
}
const poAberto = po => ['enviado','parcial'].includes(statusPO(po));
const faltaPO = po => soma(po.itens||[], i=>Math.max(0, i.qtd-recebidoItem(po,i.id)));
const PO_INFO = {rascunho:['Rascunho','muted'], enviado:['Enviado','info'], parcial:['Entrega parcial','warn'], recebido:['Recebido','ok'], encerrado:['Encerrado com falta','muted'], cancelado:['Cancelado','muted']};
function poAtrasado(po, H=hoje()){ return poAberto(po) && po.previsao && H>po.previsao; }

function calcEstoque(d){
  const m=new Map();
  const g = k => { let o=m.get(k); if(!o){ o={ent:0,aj:0,sai:0,res:0,agu:0,cam:0,livre:0}; m.set(k,o); } return o; };
  for (const po of d.pedidosForn){
    for (const e of po.entregas||[]) for (const [iid,q] of Object.entries(e.itens||{})){ const it=(po.itens||[]).find(x=>x.id===iid); if(it) g(sku(it.produtoId,it.tamanho)).ent += +q||0; }
    if (poAberto(po)) for (const it of po.itens||[]){ const pend=it.qtd-recebidoItem(po,it.id); if(pend>0) g(sku(it.produtoId,it.tamanho)).cam += pend; }
  }
  for (const a of d.ajustes) for (const it of a.itens||[]) g(sku(it.produtoId,it.tamanho)).aj += +it.delta||0;
  for (const sp of d.professores){ if (sp.cancelada) continue; for (const it of sp.itens||[]) g(sku(it.produtoId,it.tamanho)).sai += +it.qtd||0; }
  for (const v of d.vendas){ if (v.cancelada) continue; for (const it of v.itens||[]){ const o=g(sku(it.produtoId,it.tamanho)); const q=+it.qtd||0; if (consome(it)) o.sai+=q; if (it.status==='chegou') o.res+=q; if (it.status==='aguardando') o.agu+=q; } }
  for (const o of m.values()) o.livre = o.ent + o.aj - o.sai;
  return m;
}
const ZERO = {ent:0,aj:0,sai:0,res:0,agu:0,cam:0,livre:0};
function calcGiro(d, dias=30){
  const desde=addDias(hoje(),-dias); const m=new Map();
  for (const v of d.vendas){ if (v.cancelada || dayKey(v.data)<desde) continue; for (const it of ativos(v)){ const k=sku(it.produtoId,it.tamanho); m.set(k,(m.get(k)||0)+(+it.qtd||0)); } }
  return m;
}
// Mínimo: tamanho → produto → padrão geral.
function vazio(x){ return x===null||x===undefined||x===''||Number.isNaN(+x); }
function minDe(p, cfg, tam){ const t=tam!=null&&p.minimos? p.minimos[tam] : undefined; if(!vazio(t)) return +t; return vazio(p.minimo) ? (+cfg.estoqueMinimo||0) : +p.minimo; }
function temMinTam(p){ return !!p.minimos && Object.values(p.minimos).some(v=>!vazio(v)); }
function recomendacao(d, est, giro){
  const cfg=d.config; const grupos=new Map();
  for (const p of d.produtos){
    // Peça fora de venda só entra se ainda tem encomenda de aluno esperando.
    if (p.ativo===false && !tamanhosDe(p).some(t=>(est.get(sku(p.id,t.tam))||ZERO).agu>0)) continue;
    for (const t of tamanhosDe(p)){
      const k=sku(p.id,t.tam); const o=est.get(k)||ZERO; const min=minDe(p,cfg,t.tam); const gi=giro.get(k)||0;
      const alvo=Math.max(min, Math.ceil(gi*(+cfg.coberturaDias||30)/30));
      const sug=Math.max(0, o.agu + alvo - o.livre - o.cam);
      if (sug>0){ const fk=p.fornecedorId||'_'; if(!grupos.has(fk)) grupos.set(fk,[]); grupos.get(fk).push({p, tam:t.tam, custo:t.custo, k, livre:o.livre, min, agu:o.agu, cam:o.cam, giro:gi, alvo, sug}); }
    }
  }
  const out=[...grupos.entries()].map(([fid,rows])=>({fid, rows:rows.sort((a,b)=>a.p.nome.localeCompare(b.p.nome,'pt-BR')||tamIdx(a.tam)-tamIdx(b.tam))}));
  out.sort((a,b)=>b.rows.length-a.rows.length);
  return out;
}
function simularAlocacao(d, est){
  const livre=new Map([...est].map(([k,o])=>[k,o.livre]));
  const pend=[];
  for (const v of d.vendas){ if (v.cancelada) continue; for (const it of v.itens||[]) if (it.tipo==='encomenda' && it.status==='aguardando') pend.push({v,it}); }
  pend.sort((a,b)=>(a.v.data||'').localeCompare(b.v.data||''));
  const ok=[];
  for (const r of pend){ const k=sku(r.it.produtoId,r.it.tamanho); const l=livre.get(k)||0; if (l>=r.it.qtd){ livre.set(k,l-r.it.qtd); ok.push(r); } }
  return ok;
}
async function alocarEncomendas(){
  const est=calcEstoque(S.data); const lista=simularAlocacao(S.data, est);
  if (!lista.length) return [];
  const now=agoraISO(); const porVenda=new Map();
  for (const {v,it} of lista){ if(!porVenda.has(v.id)) porVenda.set(v.id,{v, ids:[]}); porVenda.get(v.id).ids.push(it.id); }
  const liberadas=[];
  for (const {v,ids} of porVenda.values()){
    const itens=clone(v.itens).map(i=>ids.includes(i.id)?{...i,status:'chegou',chegouEm:now}:i);
    const ok=await salvar(()=>dbUpdate('vendas',v.id,{itens, atualizadoEm:now, log:[...(v.log||[]),{em:now,por:S.me.id||null,acao:`${ids.length} item(ns) de encomenda separado(s) para retirada`}]}));
    if (ok) liberadas.push({v:{...v,itens}, ids});
  }
  return liberadas;
}
function calcPrazos(d, desde=null){
  const cfg=d.config, H=hoje(); const prazo=+cfg.prazoEncomendaDias||15, prazoRet=+cfg.prazoRetiradaDias||7;
  const enc=[];
  for (const v of d.vendas){ if (v.cancelada) continue; for (const it of v.itens||[]) if (it.tipo==='encomenda' && it.status!=='cancelado') enc.push({v,it,dia:dayKey(v.data)}); }
  const encP = desde ? enc.filter(e=>e.dia>=desde) : enc;
  const chegaram = encP.filter(e=>e.it.chegouEm).map(e=>diffDias(e.v.data,e.it.chegouEm));
  const entregues = encP.filter(e=>e.it.status==='entregue'&&e.it.entregueEm).map(e=>diffDias(e.v.data,e.it.entregueEm));
  const abertas = enc.filter(e=>e.it.status==='aguardando'||e.it.status==='chegou').map(e=>({...e, dias:diffDias(e.v.data,H)}));
  const atrasadas = abertas.filter(e=>e.it.status==='aguardando' && e.dias>prazo).sort((a,b)=>b.dias-a.dias);
  const paradas = abertas.filter(e=>e.it.status==='chegou' && diffDias(e.it.chegouEm,H)>prazoRet).sort((a,b)=>a.it.chegouEm.localeCompare(b.it.chegouEm));
  const faixas=[{l:'até 7 dias',a:0,b:7},{l:'8 a 15 dias',a:8,b:15},{l:'16 a 30 dias',a:16,b:30},{l:'mais de 30',a:31,b:1e9}].map(f=>({...f, n:entregues.filter(x=>x>=f.a&&x<=f.b).length}));
  // fornecedores
  const pos = d.pedidosForn.filter(po=>!['rascunho','cancelado'].includes(statusPO(po))).filter(po=>!desde || (po.enviadoEm||dayKey(po.criadoEm))>=desde);
  const poInfo = pos.map(po=>{
    const env=po.enviadoEm||dayKey(po.criadoEm); const ents=[...(po.entregas||[])].sort((a,b)=>(a.data||'').localeCompare(b.data||''));
    const st=statusPO(po); const primeira=ents[0]?.data||null; const ultima=ents.length?ents[ents.length-1].data:null;
    const completo = st==='recebido' ? ultima : null;
    return {po, st, env, lead1: primeira? diffDias(env,primeira):null, leadT: completo? diffDias(env,completo):null,
      noPrazo: completo && po.previsao ? completo<=po.previsao : (st==='recebido'&&!po.previsao? null : (po.previsao && H>po.previsao ? false : null)),
      parcial: ents.length>1 || st==='parcial' || st==='encerrado', atrasado: poAtrasado(po,H), diasAtraso: po.previsao? diffDias(po.previsao,H):null};
  });
  const porForn=new Map();
  for (const x of poInfo){ const k=x.po.fornecedorId||'_'; if(!porForn.has(k)) porForn.set(k,[]); porForn.get(k).push(x); }
  const fornRows=[...porForn.entries()].map(([fid,xs])=>({fid, n:xs.length, pecas:soma(xs,x=>soma(x.po.itens||[],i=>i.qtd)), lead1:media(xs.filter(x=>x.lead1!==null).map(x=>x.lead1)), leadT:media(xs.filter(x=>x.leadT!==null).map(x=>x.leadT)),
    noPrazo:xs.filter(x=>x.noPrazo===true).length, avaliados:xs.filter(x=>x.noPrazo!==null).length, parciais:xs.filter(x=>x.parcial).length, abertos:xs.filter(x=>poAberto(x.po)).length, atrasados:xs.filter(x=>x.atrasado).length}));
  return {prazo, prazoRet, enc:encP, abertas, atrasadas, paradas, faixas,
    mediaChegar: media(chegaram), mediaEntregar: media(entregues), noPrazo: entregues.filter(x=>x<=prazo).length, nEntregues: entregues.length,
    aguardando: abertas.filter(e=>e.it.status==='aguardando'), prontas: abertas.filter(e=>e.it.status==='chegou'),
    poInfo, fornRows, poAtrasados: poInfo.filter(x=>x.atrasado).sort((a,b)=>b.diasAtraso-a.diasAtraso),
    leadMedio: media(poInfo.filter(x=>x.leadT!==null).map(x=>x.leadT)), lead1Medio: media(poInfo.filter(x=>x.lead1!==null).map(x=>x.lead1)),
    poNoPrazo: poInfo.filter(x=>x.noPrazo===true).length, poAvaliados: poInfo.filter(x=>x.noPrazo!==null).length};
}
function computeAll(d){
  const est=calcEstoque(d); const giro=calcGiro(d,30); const sug=recomendacao(d,est,giro); const prz=calcPrazos(d,null);
  const prodMap=new Map(d.produtos.map(p=>[p.id,p])); const fornMap=new Map(d.fornecedores.map(f=>[f.id,f])); const alunoMap=new Map(d.alunos.map(a=>[a.id,a]));
  let abaixoMin=0;
  for (const p of d.produtos){ if(p.ativo===false) continue; for (const t of tamanhosDe(p)){ const o=est.get(sku(p.id,t.tam))||ZERO; if (o.livre<minDe(p,d.config,t.tam)) abaixoMin++; } }
  const aReceber=r2(soma(d.vendas,v=>saldoV(v)));
  const H=hoje();
  const contasVencidas=d.financeiro.filter(l=>!l.pago && l.vencimento && l.vencimento<H);
  const podeLiberar=simularAlocacao(d,est);
  const abertosPO=d.pedidosForn.filter(poAberto);
  const sugPecas=soma(sug, g=>soma(g.rows,r=>r.sug)); const sugSkus=soma(sug,g=>g.rows.length);
  const confPend=d.vendas.filter(v=>!v.cancelada&&(!v.sophia?.lancado||(v.envio&&!v.envio.enviado))).length;
  return {est, giro, sug, prz, prodMap, fornMap, alunoMap, abaixoMin, aReceber, contasVencidas, podeLiberar, abertosPO, sugPecas, sugSkus, confPend};
}

/* ================= períodos ================= */
function periodo({gran,ref}){
  if (gran==='dia'){
    const bs=[]; for (let h=7;h<=19;h++) bs.push({key:pad(h), label:h+'h', full:`${fData(ref)}, das ${h}h às ${h+1}h`});
    return {gran, ini:ref, fim:ref, label:fDataLonga(ref), buckets:bs, bk:iso=>{ const d=new Date(iso); return pad(Math.min(19,Math.max(7,d.getHours()))); }, fluxo:[{key:ref,label:fData(ref)}], fk:k=>k};
  }
  if (gran==='mes'){
    const [y,m]=ref.split('-').map(Number); const last=new Date(y,m,0).getDate(); const bs=[];
    for (let dd=1; dd<=last; dd++){ const k=`${ref}-${pad(dd)}`; bs.push({key:k, label:String(dd), full:`${DIAS[parseDay(k).getDay()]}, ${fData(k)}`}); }
    return {gran, ini:`${ref}-01`, fim:`${ref}-${pad(last)}`, label:`${MESES_L[m-1]} de ${y}`, buckets:bs, bk:iso=>dayKey(iso), fluxo:bs.map(b=>({key:b.key,label:fData(b.key)})), fk:k=>k};
  }
  const bs=MESES.map((mm,i)=>({key:`${ref}-${pad(i+1)}`, label:mm, full:`${MESES_L[i]} de ${ref}`}));
  return {gran, ini:`${ref}-01-01`, fim:`${ref}-12-31`, label:`ano de ${ref}`, buckets:bs, bk:iso=>dayKey(iso).slice(0,7), fluxo:bs.map(b=>({key:b.key,label:b.full})), fk:k=>k.slice(0,7)};
}
function shiftRef({gran,ref},n){
  if (gran==='dia') return addDias(ref,n);
  if (gran==='mes'){ const [y,m]=ref.split('-').map(Number); const d=new Date(y,m-1+n,1); return d.getFullYear()+'-'+pad(d.getMonth()+1); }
  return String(+ref+n);
}
const refPadrao = g => g==='dia' ? hoje() : g==='mes' ? hoje().slice(0,7) : hoje().slice(0,4);
const PREV_LABEL = {dia:'dia anterior', mes:'mês anterior', ano:'ano anterior'};
const inPer = (k,per) => !!k && k>=per.ini && k<=per.fim;
function agVendas(d, per){
  const o={n:0,total:0,bruto:0,desc:0,descCupom:0,cmv:0,taxas:0,pecas:0,pronta:0,enc:0,pP:0,pE:0,buckets:new Map(),prod:new Map(),vs:[],cats:new Map(),cupons:new Map(),canais:new Map()};
  for (const v of d.vendas){
    if (v.cancelada || !inPer(dayKey(v.data),per)) continue;
    const its=ativos(v); const sub=soma(its,i=>i.qtd*i.preco); const tot=Math.max(0,sub-(+v.desconto||0)); const f=sub>0?tot/sub:1;
    o.n++; o.total+=tot; o.bruto+=sub; o.desc+=(+v.desconto||0); o.vs.push(v);
    o.taxas+=soma(v.pagamentos||[],p=>taxaPag(p)); const cn=v.canal||'Presencial'; const cc=o.canais.get(cn)||{n:0,v:0}; cc.n++; cc.v+=tot; o.canais.set(cn,cc);
    if (v.cupom?.codigo){ const dc=Math.min(+v.cupom.desconto||0,+v.desconto||0); o.descCupom+=dc; const cu=o.cupons.get(v.cupom.codigo)||{codigo:v.cupom.codigo,n:0,desc:0,vendas:0}; cu.n++; cu.desc+=dc; cu.vendas+=tot; o.cupons.set(v.cupom.codigo,cu); }
    const bk=per.bk(v.data); let b=o.buckets.get(bk); if(!b){ b={p:0,e:0,n:0}; o.buckets.set(bk,b); } b.n++;
    for (const i of its){
      const val=i.qtd*i.preco*f; o.pecas+=i.qtd; o.cmv+=i.qtd*custoItem(i);
      if (i.tipo==='pronta'){ o.pronta+=val; o.pP+=i.qtd; b.p+=val; } else { o.enc+=val; o.pE+=i.qtd; b.e+=val; }
      let pr=o.prod.get(i.produtoId); if(!pr){ pr={id:i.produtoId,nome:i.nome,cat:i.categoria||'',pecas:0,receita:0,tams:{}}; o.prod.set(i.produtoId,pr); }
      pr.pecas+=i.qtd; pr.receita+=val; pr.tams[i.tamanho]=(pr.tams[i.tamanho]||0)+i.qtd;
      const c=i.categoria||'Outros'; o.cats.set(c,(o.cats.get(c)||0)+val);
    }
  }
  o.ticket=o.n?o.total/o.n:0; return o;
}
function agReceb(d, per){
  const o={total:0, formas:new Map(), lista:[]};
  for (const v of d.vendas){ if (v.cancelada) continue; for (const p of v.pagamentos||[]){ if(!inPer(dayKey(p.data),per)) continue; o.total+=+p.valor||0; o.formas.set(p.forma||'Não informado',(o.formas.get(p.forma||'Não informado')||0)+(+p.valor||0)); o.lista.push({v,p}); } }
  return o;
}
const compFin = l => l.competencia || l.vencimento || l.dataPagamento || dayKey(l.criadoEm);
function calcDRE(d, per){
  const A=agVendas(d,per);
  const fin=d.financeiro.filter(l=>inPer(compFin(l),per));
  const compras=soma(fin.filter(l=>l.tipo==='fornecedor'),l=>l.valor); const despesas=soma(fin.filter(l=>l.tipo!=='fornecedor'),l=>l.valor);
  const prof=soma(d.professores.filter(x=>!x.cancelada&&inPer(dayKey(x.data),per)),x=>soma(x.itens||[],i=>(+i.qtd||0)*(+i.custo||0)));
  const liquida=A.bruto-A.desc-A.taxas; const lucroBruto=liquida-A.cmv; const resultado=lucroBruto-despesas-prof;
  return {prof, bruto:A.bruto, desc:A.desc, descCupom:A.descCupom, taxas:A.taxas, liquida, cmv:A.cmv, lucroBruto, compras, despesas, resultado, margem: A.bruto-A.desc>0? resultado/(A.bruto-A.desc) : null};
}
function calcFluxo(d, per){
  const rows=new Map(per.fluxo.map(b=>[b.key,{key:b.key,label:b.label,ent:0,sai:0}]));
  for (const v of d.vendas){ if (v.cancelada) continue; for (const p of v.pagamentos||[]){ const k=dayKey(p.data); if(!inPer(k,per)) continue; const r=rows.get(per.fk(k)); if(r) r.ent+=+p.valor||0; } }
  for (const l of d.financeiro){ if(!l.pago) continue; const k=l.dataPagamento; if(!inPer(k,per)) continue; const r=rows.get(per.fk(k)); if(r) r.sai+=+l.valor||0; }
  let acc=0; const out=[...rows.values()].map(r=>{ acc+=r.ent-r.sai; return {...r, saldo:r.ent-r.sai, acc}; });
  return {rows:out, ent:soma(out,r=>r.ent), sai:soma(out,r=>r.sai)};
}

/* ================= arquivos: PDF, Excel, cópia ================= */
const _scripts={};
function loadScript(src){ return _scripts[src] ||= new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.async=true; s.onload=()=>res(); s.onerror=()=>{ delete _scripts[src]; rej(new Error('Falha ao carregar '+src)); }; document.head.appendChild(s); }); }
async function salvarArquivo(nome, data, mime){
  let dl=null; try{ dl = window.claude?.use ? await window.claude.use('downloads') : null; }catch{ dl=null; }
  if (dl){
    try{ await dl.save({filename:nome, data}); toast('Arquivo pronto: '+nome); }
    catch(e){ if (e?.code==='declined') return; if (e?.code==='rate_limited') return toast('Já há um download aguardando confirmação.','aviso'); toast('Não foi possível gerar o arquivo neste aparelho.','erro'); }
    return;
  }
  try{
    const blob = data instanceof Blob ? data : new Blob([data],{type:mime||'application/octet-stream'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome; document.body.appendChild(a); a.click();
    setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500); toast('Arquivo gerado: '+nome);
  }catch{ toast('O download não está disponível nesta visualização.','erro'); }
}
async function copiar(txt, okMsg='Copiado'){
  try{ await navigator.clipboard.writeText(txt); toast(okMsg); }
  catch{
    const ta=document.createElement('textarea'); ta.value=txt; ta.setAttribute('readonly',''); ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select();
    let ok=false; try{ ok=document.execCommand('copy'); }catch{} ta.remove();
    toast(ok? okMsg : 'Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C.', ok?'ok':'aviso');
  }
}
async function exportarExcel(nome, sheets){
  try{ await loadScript(CDN.xlsx); }catch{ return toast('Não foi possível carregar o gerador de Excel. Verifique a conexão.','erro'); }
  const X=window.XLSX; const wb=X.utils.book_new();
  for (const s of sheets){
    const ws=X.utils.aoa_to_sheet(s.rows);
    const w=(s.rows[0]||[]).map((_,i)=>({wch:Math.min(42,Math.max(9,...s.rows.slice(0,300).map(r=>String(r[i]??'').length+1)))}));
    ws['!cols']=w; X.utils.book_append_sheet(wb, ws, s.name.slice(0,31));
  }
  const out=X.write(wb,{type:'array',bookType:'xlsx'});
  await salvarArquivo(nome, out, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
const pdfT = s => String(s??'').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/…/g,'...').replace(/[^\x00-\xFF]/g,'');
function nomeUsuario(id){ if(!id) return '—'; if (id==='local') return 'Você'; return (CTX.names&&CTX.names[id]) || (S.nomes&&S.nomes[id]) || 'Equipe'; }
async function reciboPDF(v){
  try{ await loadScript(CDN.jspdf); }catch{ return toast('Não foi possível carregar o gerador de PDF. Verifique a conexão.','erro'); }
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:'mm',format:'a4'});
  const cfg=S.data.config, esc=cfg.escola; const itens=(v.itens||[]); const ativosV=ativos(v);
  const T=(t,x,y,o)=>doc.text(pdfT(t),x,y,o);
  const draw=(y0, via)=>{
    let y=y0;
    doc.setFont('helvetica','bold'); doc.setFontSize(13); T(esc.nome||'Colégio Nova Meta',14,y+5);
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(90);
    const linha1=[esc.cnpj?'CNPJ '+esc.cnpj:'', esc.telefone, esc.email].filter(Boolean).join('  ·  ');
    if (linha1) T(linha1,14,y+10); if (esc.endereco) T(esc.endereco,14,y+14);
    doc.setTextColor(0); doc.setFont('helvetica','bold'); doc.setFontSize(12); T('RECIBO Nº '+nVenda(v.numero),196,y+5,{align:'right'});
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); T(fDataHora(v.data),196,y+10,{align:'right'});
    doc.setTextColor(110); T(via,196,y+14,{align:'right'}); doc.setTextColor(0);
    y+=18; doc.setDrawColor(0); doc.setLineWidth(0.4); doc.line(14,y,196,y); y+=6;
    doc.setFontSize(9);
    const kv=(k,val,x,yy)=>{ doc.setTextColor(100); T(k,x,yy); doc.setTextColor(0); T(val||'—',x+24,yy); };
    kv('Aluno', v.aluno?.nome, 14, y); kv('Série/Turma', [v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' / '), 110, y); y+=5;
    kv('Responsável', v.aluno?.responsavel, 14, y); kv('Telefone', v.aluno?.telefone, 110, y); y+=5;
    kv('Canal', v.canal||'Presencial', 14, y); kv('Atendimento', nomeUsuario(v.vendedorId), 110, y); y+=7;
    doc.setFillColor(238,241,246); doc.rect(14,y-4,182,6,'F'); doc.setFont('helvetica','bold'); doc.setFontSize(8);
    T('PRODUTO',16,y); T('TAM.',112,y); T('QTD',126,y,{align:'right'}); T('UNIT.',148,y,{align:'right'}); T('TOTAL',170,y,{align:'right'}); T('SITUAÇÃO',173,y);
    doc.setFont('helvetica','normal'); doc.setFontSize(8.8); y+=5.5;
    for (const it of itens){
      const can=it.status==='cancelado'; if(can) doc.setTextColor(150);
      T(doc.splitTextToSize(pdfT(it.nome),92)[0],16,y); T(tamLabel(it.tamanho),112,y); T(String(it.qtd),126,y,{align:'right'});
      T(brl(it.preco),148,y,{align:'right'}); T(brl(it.qtd*it.preco),170,y,{align:'right'});
      T(can?'Cancelado': it.status==='aguardando'?'Encomenda': it.status==='chegou'?'Separado':'Entregue',173,y);
      doc.setTextColor(0); doc.setDrawColor(215); doc.setLineWidth(0.2); doc.line(14,y+1.8,196,y+1.8); y+=5.2;
    }
    y+=3; const tot=totV(v), pago=pagoV(v), saldo=saldoV(v);
    let yr=y;
    const tl=(k,val,bold)=>{ doc.setFont('helvetica',bold?'bold':'normal'); T(k,148,yr,{align:'right'}); T(val,170,yr,{align:'right'}); yr+=4.6; };
    doc.setFontSize(9); tl('Subtotal',brl(subV(v))); if(+v.desconto) tl('Desconto','- '+brl(v.desconto)); doc.setFontSize(10.5); tl('TOTAL',brl(tot),true); doc.setFontSize(9); tl('Pago',brl(pago)); tl('Saldo a pagar',brl(saldo),saldo>0);
    const pags=(v.pagamentos||[]).map(p=>`${fDataC(p.data)}  ${p.forma}${p.parcelas>1?' '+p.parcelas+'x':''}: ${brl(p.valor)}`);
    let yl=y; doc.setFontSize(9); doc.setFont('helvetica','bold'); T(v.cancelada?'VENDA CANCELADA': saldo<=0.005?'PAGAMENTO QUITADO': pago>0?'PAGAMENTO PARCIAL':'PAGAMENTO PENDENTE',14,yl); yl+=4.6;
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5);
    for (const s of pags.slice(0,4)){ T(s,14,yl); yl+=4.2; }
    y=Math.max(yr,yl)+2;
    if (ativosV.some(i=>i.status==='aguardando')){ doc.setFontSize(8); T('Itens sob encomenda: avisaremos pelo WhatsApp quando chegarem para retirada na secretaria.',14,y); y+=4.2; }
    if (cfg.rodapeRecibo){ doc.setFontSize(8); doc.splitTextToSize(pdfT(cfg.rodapeRecibo),180).slice(0,2).forEach(l=>{ T(l,14,y); y+=4; }); }
    y+=6; doc.setDrawColor(0); doc.setLineWidth(0.2); doc.line(14,y,90,y); doc.line(120,y,196,y); doc.setFontSize(7.5); doc.setTextColor(90);
    T('Assinatura do responsável',14,y+3.5); T('Secretaria',120,y+3.5); doc.setTextColor(0);
    return y+6;
  };
  if (itens.length<=6){
    draw(10,'Via do responsável');
    doc.setLineDashPattern([1.5,1.5],0); doc.setDrawColor(150); doc.line(8,148.5,202,148.5); doc.setLineDashPattern([],0);
    doc.setFontSize(7); doc.setTextColor(150); T('corte aqui',105,147.3,{align:'center'}); doc.setTextColor(0);
    draw(156,'Via da secretaria');
  } else { draw(10,'Via do responsável'); doc.addPage(); draw(10,'Via da secretaria'); }
  await salvarArquivo(`recibo-${nVenda(v.numero)}.pdf`, doc.output('arraybuffer'), 'application/pdf');
}
async function etiquetaPDF(v, its){
  try{ await loadScript(CDN.jspdf); }catch{ return toast('Não foi possível carregar o gerador de PDF.','erro'); }
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:'mm',format:[100,62],orientation:'landscape'});
  const T=(t,x,y,o)=>doc.text(pdfT(t),x,y,o); const saldo=saldoV(v);
  its.forEach((it,i)=>{
    if(i) doc.addPage([100,62],'landscape');
    doc.setLineWidth(0.5); doc.rect(3,3,94,56); doc.setLineDashPattern([1,1],0); doc.rect(5,5,90,52); doc.setLineDashPattern([],0);
    doc.setFont('helvetica','bold'); doc.setFontSize(9); T((S.data.config.escola.nome||'').toUpperCase()+' - RESERVA',8,11);
    doc.setFontSize(14); T(doc.splitTextToSize(pdfT(v.aluno?.nome||''),84)[0],8,20);
    doc.setFont('helvetica','normal'); doc.setFontSize(9.5); T([v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' · ')||'—',8,26);
    doc.setFont('helvetica','bold'); doc.setFontSize(11); T(doc.splitTextToSize(pdfT(it.nome),66)[0],8,35);
    doc.setFontSize(22); T(tamLabel(it.tamanho),92,38,{align:'right'});
    doc.setFont('helvetica','normal'); doc.setFontSize(9); T(`Qtd: ${it.qtd}   ·   Pedido nº ${nVenda(v.numero)}`,8,42);
    T(`Chegou em ${fData(it.chegouEm||hoje())}`,8,47.5);
    doc.setFont('helvetica','bold'); T(saldo>0?`COBRAR NA RETIRADA: ${brl(saldo)}`:'PAGO',8,54);
  });
  await salvarArquivo(`etiqueta-${nVenda(v.numero)}.pdf`, doc.output('arraybuffer'), 'application/pdf');
}
/* cupom térmico 58 mm */
function linhasCupom(v){
  const esc=S.data.config.escola, L=[]; const its=ativos(v);
  const levou=its.filter(i=>i.tipo==='pronta'||i.status==='entregue'), enc=its.filter(i=>!(i.tipo==='pronta'||i.status==='entregue'));
  L.push({t:esc.nome||'Colégio Nova Meta',b:1,c:1}); if(esc.telefone) L.push({t:esc.telefone,c:1,s:1});
  L.push({hr:1}); L.push({t:'PEDIDO Nº '+nVenda(v.numero),b:1,c:1}); L.push({t:fDataHora(v.data),c:1,s:1}); L.push({t:'Canal: '+(v.canal||'Presencial'),c:1,s:1}); L.push({hr:1});
  L.push({t:'Aluno: '+(v.aluno?.nome||'')}); const st=[v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' / '); if(st) L.push({t:'Série: '+st,s:1}); if(v.aluno?.responsavel) L.push({t:'Resp.: '+v.aluno.responsavel,s:1});
  const bloco=(tit,arr,obs)=>{ if(!arr.length) return; L.push({hr:1}); L.push({t:tit,b:1}); for (const i of arr){ L.push({t:`${i.qtd}x ${i.nome}`}); L.push({l:`   Tam. ${tamLabel(i.tamanho)}${obs?' · '+obs(i):''}`, r:brl(i.qtd*i.preco),s:1}); } };
  bloco('LEVOU AGORA',levou); bloco('ENCOMENDADO',enc,i=>i.status==='chegou'?'separado':'aguardando');
  L.push({hr:1}); L.push({l:'Subtotal',r:brl(subV(v))}); if(+v.desconto) L.push({l:v.cupom?.codigo?'Desc. ('+v.cupom.codigo+')':'Desconto',r:'- '+brl(v.desconto)});
  L.push({l:'TOTAL',r:brl(totV(v)),b:1}); for (const p of v.pagamentos||[]) L.push({l:`Pago ${p.forma}${p.parcelas>1?' '+p.parcelas+'x':''}`,r:brl(p.valor),s:1});
  const sd=saldoV(v); L.push({l:sd>0?'FALTA PAGAR':'SITUAÇÃO',r:sd>0?brl(sd):'QUITADO',b:1});
  if (enc.length){ L.push({hr:1}); L.push({t:'Avisaremos quando a encomenda chegar.',s:1,c:1}); }
  if (S.data.config.rodapeRecibo){ L.push({hr:1}); L.push({t:S.data.config.rodapeRecibo,s:1,c:1}); }
  L.push({t:' '}); L.push({t:'_______________________',c:1}); L.push({t:'Assinatura do responsável',s:1,c:1});
  return L;
}
function htmlCupom(v){
  const e=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  return linhasCupom(v).map(l=> l.hr? '<hr>' : l.l!==undefined? `<div class="cr${l.b?' b':''}${l.s?' s':''}"><span>${e(l.l)}</span><span>${e(l.r)}</span></div>` : `<div class="${l.b?'b ':''}${l.s?'s ':''}${l.c?'c':''}">${e(l.t)}</div>`).join('');
}
async function cupomTermico(v){
  if (!(window.claude && typeof window.claude.use==='function')){
    if (await imprimirTermica(v)) return;
    let el=document.getElementById('print-cupom'); if(!el){ el=document.createElement('div'); el.id='print-cupom'; document.body.appendChild(el); }
    el.innerHTML=htmlCupom(v); document.body.classList.add('imprimindo-cupom');
    setTimeout(()=>{ try{ window.print(); }catch{} setTimeout(()=>document.body.classList.remove('imprimindo-cupom'),500); },50); return;
  }
  try{ await loadScript(CDN.jspdf); }catch{ return toast('Não foi possível carregar o gerador de PDF.','erro'); }
  const L=linhasCupom(v); const {jsPDF}=window.jspdf; const W=58, M=3, lh=3.6;
  const tmp=new jsPDF({unit:'mm',format:[W,200]}); let h=6; for (const l of L){ if(l.hr){ h+=2.2; continue; } const t=l.t!==undefined? tmp.splitTextToSize(pdfT(l.t),W-2*M).length : 1; h+=lh*t; } h+=6;
  const doc=new jsPDF({unit:'mm',format:[W,Math.max(60,h)]}); let y=5; doc.setFont('courier','normal');
  for (const l of L){
    if (l.hr){ doc.setLineDashPattern([0.6,0.6],0); doc.line(M,y-1.6,W-M,y-1.6); doc.setLineDashPattern([],0); y+=2.2; continue; }
    doc.setFont('courier',l.b?'bold':'normal'); doc.setFontSize(l.s?7:8);
    if (l.l!==undefined){ doc.text(pdfT(l.l),M,y); doc.text(pdfT(l.r),W-M,y,{align:'right'}); y+=lh; continue; }
    for (const ln of doc.splitTextToSize(pdfT(l.t),W-2*M)){ doc.text(ln, l.c? W/2 : M, y, l.c?{align:'center'}:undefined); y+=lh; }
  }
  await salvarArquivo(`cupom-${nVenda(v.numero)}.pdf`, doc.output('arraybuffer'), 'application/pdf');
}
function linkWhats(tel, msg){ let d=(tel||'').replace(/\D/g,''); if(d.length<10) return null; if(d.length<=11) d='55'+d; return `https://wa.me/${d}?text=${encodeURIComponent(msg)}`; }
function msgChegada(v, ids){
  const its=(v.itens||[]).filter(i=>ids? ids.includes(i.id) : i.status==='chegou'); const saldo=saldoV(v);
  const nome=S.data.config.escola.nome||'colégio';
  return `Olá${v.aluno?.responsavel? ', '+primeiroNome(v.aluno.responsavel):''}! Aqui é da secretaria do ${nome}. A encomenda de uniforme de ${primeiroNome(v.aluno?.nome)} chegou: ${its.map(i=>`${i.nome} tam. ${tamLabel(i.tamanho)}${i.qtd>1?' ('+i.qtd+' un.)':''}`).join('; ')}. ${saldo>0? 'Valor a pagar na retirada: '+brl(saldo)+'.' : 'O pedido já está pago.'} Pode retirar na secretaria.`;
}
function emailChegada(v, ids){
  const its=(v.itens||[]).filter(i=>ids? ids.includes(i.id) : i.status==='chegou'); const saldo=saldoV(v); const esc=S.data.config.escola||{};
  const nome=esc.nome||'Colégio'; const aluno=v.aluno?.nome||'';
  const assunto=`Uniforme de ${primeiroNome(aluno)} chegou · ${nome}`;
  const corpo=[`Olá${v.aluno?.responsavel? ', '+primeiroNome(v.aluno.responsavel):''},`,'',
    `A encomenda de uniforme de ${aluno} (pedido nº ${nVenda(v.numero)}) chegou e está separada na secretaria:`,'',
    ...its.map(i=>`• ${i.nome} tam. ${tamLabel(i.tamanho)}${i.qtd>1?' ('+i.qtd+' un.)':''}`),'',
    saldo>0? `Valor a pagar na retirada: ${brl(saldo)}.` : 'O pedido já está pago.',
    'Pode retirar na secretaria no horário de atendimento.','','Atenciosamente,',`Secretaria · ${nome}`,[esc.telefone,esc.email].filter(Boolean).join(' · ')||null].filter(x=>x!==null).join('\n');
  return {para:v.aluno?.email||'', assunto, corpo};
}
function emailPedido(po){
  const f=CTX.calc.fornMap.get(po.fornecedorId); const esc=S.data.config.escola;
  const grupos=new Map();
  for (const it of po.itens||[]){ if(!(+it.qtd>0)) continue; if(!grupos.has(it.produtoId)) grupos.set(it.produtoId,{nome:it.nome||CTX.calc.prodMap.get(it.produtoId)?.nome||'Produto',itens:[]}); grupos.get(it.produtoId).itens.push(it); }
  const linhas=[]; let pecas=0, valor=0, temCusto=true;
  for (const g of grupos.values()){
    g.itens.sort((a,b)=>tamIdx(a.tamanho)-tamIdx(b.tamanho)); const q=soma(g.itens,i=>i.qtd); pecas+=q;
    for (const i of g.itens){ if (i.custo===null||i.custo===undefined||i.custo==='') temCusto=false; else valor+=i.qtd*i.custo; }
    linhas.push(`- ${g.nome}: ${g.itens.map(i=>`tam. ${tamLabel(i.tamanho)} = ${i.qtd} un.`).join(' | ')}  (${q} un.)`);
  }
  const assunto=`Pedido de uniformes ${po.numero?nPedido(po.numero):''} - ${esc.nome}`.replace(/\s+/g,' ');
  const corpo=[
    `Olá${f?.contato? ', '+f.contato : ''},`, '',
    `Segue o pedido de uniformes do ${esc.nome}${po.numero? ' (nº '+nPedido(po.numero)+')':''}.`, '',
    `Data do pedido: ${fData(po.enviadoEm||hoje())}`,
    po.previsao? `Entrega desejada até: ${fData(po.previsao)}` : null, '',
    'ITENS', ...linhas, '',
    `Total: ${pecas} peças`,
    temCusto && valor>0 ? `Valor estimado: ${brl(valor)}` : null,
    po.obs ? `\nObservações: ${po.obs}` : null, '',
    'Por favor, confirme o recebimento deste pedido e o prazo de entrega. Se alguma peça não estiver disponível agora, pode enviar o restante e nos avisar o que ficou pendente.', '',
    'Obrigado,', esc.nome, [esc.telefone, esc.email].filter(Boolean).join(' · ') || null,
  ].filter(x=>x!==null).join('\n');
  return {para:f?.email||'', assunto, corpo, pecas, valor: temCusto?valor:null};
}

/* ================= importação de planilha ================= */
function parseCSV(txt){
  const firstLine=(txt.split(/\r?\n/)[0]||'');
  const delim=[';','\t',','].map(d=>[d,firstLine.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const rows=[]; let row=[], cur='', q=false;
  for (let i=0;i<txt.length;i++){
    const c=txt[i];
    if (q){ if(c==='"'){ if(txt[i+1]==='"'){ cur+='"'; i++; } else q=false; } else cur+=c; continue; }
    if (c==='"'){ q=true; continue; }
    if (c===delim){ row.push(cur); cur=''; continue; }
    if (c==='\n' || c==='\r'){ if(c==='\r'&&txt[i+1]==='\n') i++; row.push(cur); rows.push(row); row=[]; cur=''; continue; }
    cur+=c;
  }
  if (cur!==''||row.length){ row.push(cur); rows.push(row); }
  return rows.filter(r=>r.some(x=>String(x).trim()!==''));
}
const CAMPOS_ALUNO=[
  {k:'nome', l:'Nome do aluno', syn:['nome','aluno','nome do aluno','estudante','nome completo','nome aluno']},
  {k:'serie', l:'Série / ano', syn:['serie','ano','ano/serie','serie/ano','curso','segmento','nivel','etapa']},
  {k:'turma', l:'Turma', syn:['turma','classe','sala']},
  {k:'matricula', l:'Matrícula', syn:['matricula','ra','codigo','cod','id','numero matricula']},
  {k:'responsavel', l:'Responsável', syn:['responsavel','responsavel financeiro','nome do responsavel','mae','pai','resp']},
  {k:'telefone', l:'Telefone / WhatsApp', syn:['telefone','celular','whatsapp','fone','tel','contato','telefone responsavel','celular responsavel']},
  {k:'email', l:'E-mail', syn:['email','e-mail','email responsavel']},
];
function mapearColunas(head){
  const h=head.map(x=>norm(x)); const out={};
  for (const c of CAMPOS_ALUNO){ let idx=h.findIndex(x=>c.syn.includes(x)); if(idx<0) idx=h.findIndex(x=>c.syn.some(s=>x.includes(s))); out[c.k]=idx; }
  if (out.nome>=0 && out.responsavel===out.nome) out.responsavel=-1;
  return out;
}

/* ================= demonstração (só quando o banco compartilhado não está disponível) ================= */
function mulberry(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
// Catálogo de DEMONSTRAÇÃO: preços reais 2027, custos FICTÍCIOS (60% do preço). Custos reais ficam só no banco.
const CATALOGO_2027={"p-agasalho-helanca-calca-e-jaqueta":{"nome":"Agasalho Helanca (Calça e Jaqueta)","categoria":"Agasalhos","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":172.99,"custo":{"conf":103.79,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":209.99,"custo":{"conf":125.99,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":254.99,"custo":{"conf":152.99,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":293.99,"custo":{"conf":176.39,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-bermuda-ciclista-feminino":{"nome":"Bermuda Ciclista (Feminino)","categoria":"Bermudas e shorts","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":79.99,"custo":{"conf":47.99,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":84.99,"custo":{"conf":50.99,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":96.99,"custo":{"conf":58.19,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":105.99,"custo":{"conf":63.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-bermuda-tactel-masculino":{"nome":"Bermuda Tactel (Masculino)","categoria":"Bermudas e shorts","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":92.99,"custo":{"conf":55.79,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":97.99,"custo":{"conf":58.79,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":114.99,"custo":{"conf":68.99,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":126.99,"custo":{"conf":76.19,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-blusao-moletom-sem-capuz":{"nome":"Blusão Moletom sem Capuz","categoria":"Agasalhos","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":131.99,"custo":{"conf":79.19,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":144.99,"custo":{"conf":86.99,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":177.99,"custo":{"conf":106.79,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":210.99,"custo":{"conf":126.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-calca-bailarina-helanca":{"nome":"Calça Bailarina Helanca","categoria":"Calças","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":82.99,"custo":{"conf":49.79,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":98.99,"custo":{"conf":59.39,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":115.99,"custo":{"conf":69.59,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":131.99,"custo":{"conf":79.19,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-calca-flanelada":{"nome":"Calça Flanelada","categoria":"Calças","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":95.99,"custo":{"conf":57.59,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":116.99,"custo":{"conf":70.19,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":134.99,"custo":{"conf":80.99,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":153.99,"custo":{"conf":92.39,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-calca-helanca":{"nome":"Calça Helanca","categoria":"Calças","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":83.99,"custo":{"conf":50.39,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":101.99,"custo":{"conf":61.19,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":122.99,"custo":{"conf":73.79,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":141.99,"custo":{"conf":85.19,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-calca-suplex":{"nome":"Calça Suplex","categoria":"Calças","variacoes":[{"id":"v1","label":"8 a 14","tams":["8","10","12","14"],"preco":75.99,"custo":{"conf":45.59,"maraba":0,"bordado":0}},{"id":"v2","label":"16 - P / M","tams":["16","P","M"],"preco":82.99,"custo":{"conf":49.79,"maraba":0,"bordado":0}},{"id":"v3","label":"G - GG","tams":["G","GG"],"preco":105.99,"custo":{"conf":63.59,"maraba":0,"bordado":0}},{"id":"v4","label":"EG","tams":["EG"],"preco":110.99,"custo":{"conf":66.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-calca-tactel-forrada":{"nome":"Calça Tactel Forrada","categoria":"Calças","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":104.99,"custo":{"conf":62.99,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":115.99,"custo":{"conf":69.59,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":134.99,"custo":{"conf":80.99,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":153.99,"custo":{"conf":92.39,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-manga-curta":{"nome":"Camiseta Manga Curta","categoria":"Camisetas","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":66.99,"custo":{"conf":40.19,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":77.99,"custo":{"conf":46.79,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":87.99,"custo":{"conf":52.79,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":100.99,"custo":{"conf":60.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-baby-look":{"nome":"Camiseta Baby Look","categoria":"Camisetas","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":66.99,"custo":{"conf":40.19,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":77.99,"custo":{"conf":46.79,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":87.99,"custo":{"conf":52.79,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":100.99,"custo":{"conf":60.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-manga-longa":{"nome":"Camiseta Manga Longa","categoria":"Camisetas","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":82.99,"custo":{"conf":49.79,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":93.99,"custo":{"conf":56.39,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":108.99,"custo":{"conf":65.39,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":115.99,"custo":{"conf":69.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-regata":{"nome":"Camiseta Regata","categoria":"Camisetas","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":57.99,"custo":{"conf":34.79,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":64.99,"custo":{"conf":38.99,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":75.99,"custo":{"conf":45.59,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":85.99,"custo":{"conf":51.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-nadador":{"nome":"Camiseta Nadador","categoria":"Camisetas","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":57.99,"custo":{"conf":34.79,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":64.99,"custo":{"conf":38.99,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":75.99,"custo":{"conf":45.59,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":85.99,"custo":{"conf":51.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-collant-ballet":{"nome":"Collant Ballet","categoria":"Ballet e ginástica","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":123.99,"custo":{"conf":0,"maraba":74.39,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":123.99,"custo":{"conf":0,"maraba":74.39,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":129.99,"custo":{"conf":0,"maraba":77.99,"bordado":0}}],"fornecedorId":"f-maraba","minimo":null,"ativo":true},"p-collant-ginastica":{"nome":"Collant Ginástica","categoria":"Ballet e ginástica","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":90.99,"custo":{"conf":0,"maraba":54.59,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":98.99,"custo":{"conf":0,"maraba":59.39,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":106.99,"custo":{"conf":0,"maraba":64.19,"bordado":0}}],"fornecedorId":"f-maraba","minimo":null,"ativo":true},"p-jaqueta-flanelada-c-capuz":{"nome":"Jaqueta Flanelada c/ Capuz","categoria":"Agasalhos","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":134.99,"custo":{"conf":80.99,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":150.99,"custo":{"conf":90.59,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":172.99,"custo":{"conf":103.79,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":191.99,"custo":{"conf":115.19,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-jaqueta-tactel-c-capuz":{"nome":"Jaqueta Tactel c/ Capuz","categoria":"Agasalhos","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":143.99,"custo":{"conf":86.39,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":160.99,"custo":{"conf":96.59,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":182.99,"custo":{"conf":109.79,"maraba":0,"bordado":0}},{"id":"v4","label":"GG / EG","tams":["GG","EG"],"preco":238.99,"custo":{"conf":143.39,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-meia-de-ballet":{"nome":"Meia de Ballet","categoria":"Ballet e ginástica","variacoes":[{"id":"v1","label":"oo","tams":["00"],"preco":27.99,"custo":{"conf":0,"maraba":16.79,"bordado":0}},{"id":"v2","label":"0","tams":["0"],"preco":27.99,"custo":{"conf":0,"maraba":16.79,"bordado":0}},{"id":"v3","label":"P","tams":["P"],"preco":27.99,"custo":{"conf":0,"maraba":16.79,"bordado":0}},{"id":"v4","label":"M","tams":["M"],"preco":27.99,"custo":{"conf":0,"maraba":16.79,"bordado":0}},{"id":"v5","label":"G","tams":["G"],"preco":27.99,"custo":{"conf":0,"maraba":16.79,"bordado":0}},{"id":"v6","label":"GG","tams":["GG"],"preco":27.99,"custo":{"conf":0,"maraba":16.79,"bordado":0}}],"fornecedorId":"f-maraba","minimo":null,"ativo":true},"p-meiao-de-futebol":{"nome":"Meião de Futebol","categoria":"Futebol","variacoes":[{"id":"v1","label":"23 a 27","tams":["23-27"],"preco":32.99,"custo":{"conf":19.79,"maraba":0,"bordado":0}},{"id":"v2","label":"28 a 32","tams":["28-32"],"preco":32.99,"custo":{"conf":19.79,"maraba":0,"bordado":0}},{"id":"v3","label":"34 a 38","tams":["34-38"],"preco":32.99,"custo":{"conf":19.79,"maraba":0,"bordado":0}},{"id":"v4","label":"39 a 44","tams":["39-44"],"preco":32.99,"custo":{"conf":19.79,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-saia-shorts-helanca":{"nome":"Saia Shorts Helanca","categoria":"Bermudas e shorts","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":85.99,"custo":{"conf":51.59,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":103.99,"custo":{"conf":62.39,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":117.99,"custo":{"conf":70.79,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-conjunto-de-futebol":{"nome":"Conjunto de Futebol","categoria":"Futebol","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":90.99,"custo":{"conf":54.59,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":107.99,"custo":{"conf":64.79,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":130.99,"custo":{"conf":78.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-futebol":{"nome":"Camiseta Futebol","categoria":"Futebol","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":46.99,"custo":{"conf":28.19,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":54.99,"custo":{"conf":32.99,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":65.99,"custo":{"conf":39.59,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-shorts-futebol":{"nome":"Shorts Futebol","categoria":"Futebol","variacoes":[{"id":"v1","label":"2 a 8","tams":["2","4","6","8"],"preco":44.99,"custo":{"conf":26.99,"maraba":0,"bordado":0}},{"id":"v2","label":"10 a 16","tams":["10","12","14","16"],"preco":52.99,"custo":{"conf":31.79,"maraba":0,"bordado":0}},{"id":"v3","label":"P / M / G","tams":["P","M","G"],"preco":64.99,"custo":{"conf":38.99,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-tiara-ballet":{"nome":"Tiara Ballet","categoria":"Ballet e ginástica","variacoes":[{"id":"v1","label":"Tam.único","tams":["UN"],"preco":12.99,"custo":{"conf":0,"maraba":7.79,"bordado":0}}],"fornecedorId":"f-maraba","minimo":null,"ativo":true},"p-camiseta-professor":{"nome":"Camiseta [Professor]","categoria":"Professor","variacoes":[{"id":"v1","label":"P / M / G","tams":["P","M","G"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}},{"id":"v2","label":"GG / EG","tams":["GG","EG"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-bermuda-professor":{"nome":"Bermuda [Professor]","categoria":"Professor","variacoes":[{"id":"v1","label":"P / M / G","tams":["P","M","G"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-bermuda-tactel-professor":{"nome":"Bermuda Tactel [Professor]","categoria":"Professor","variacoes":[{"id":"v1","label":"P / M / G","tams":["P","M","G"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-calca-bailarina-professor":{"nome":"Calça Bailarina [Professor]","categoria":"Professor","variacoes":[{"id":"v1","label":"P / M / G","tams":["P","M","G"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-moletom-professor":{"nome":"Moletom [Professor]","categoria":"Professor","variacoes":[{"id":"v1","label":"P / M / G","tams":["P","M","G"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}},{"id":"v2","label":"GG / EG","tams":["GG","EG"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-camiseta-nadador-professor":{"nome":"Camiseta Nadador [Professor]","categoria":"Professor","variacoes":[{"id":"v1","label":"P / M / G","tams":["P","M","G"],"preco":null,"custo":{"conf":48.0,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true},"p-mochila-bercario":{"nome":"Mochila Berçário","categoria":"Acessórios","variacoes":[{"id":"v1","label":"Tamanho único","tams":["UN"],"preco":148.0,"custo":{"conf":88.8,"maraba":0,"bordado":0}}],"fornecedorId":"f-padrao","minimo":null,"ativo":true}};
function demoCatalogo(){
  const fornecedores={
    'f-padrao':{nome:'Confecção Padrão',contato:'',telefone:'',email:'',prazoDias:20,condicaoPagamento:'',obs:'Fornecedor principal de uniformes',ativo:true},
    'f-maraba':{nome:'Marabá',contato:'',telefone:'',email:'',prazoDias:20,condicaoPagamento:'',obs:'Collants, meias e tiara de ballet',ativo:true},
  };
  return {fornecedores, produtos:clone(CATALOGO_2027)};
}
function demoDados(){
  const {fornecedores, produtos}=demoCatalogo(); const rnd=mulberry(20261009); const pick=a=>a[Math.floor(rnd()*a.length)];
  const H=hoje(); const raw={config:{geral:{...CFG_PADRAO}}, produtos, fornecedores, alunos:{}, vendas:{}, pedidosForn:{}, ajustes:{}, financeiro:{}, cupons:{'c-demo':{codigo:'MATRICULA2027',descricao:'Matrícula grátis com uniforme (exemplo)',tipo:'pct',valor:100,banca:'Colégio',validade:'',ativo:true,limite:null,criadoEm:agoraISO()}}};
  const AL=[['Ana Clara Ribeiro','3º ano','A','Juliana Ribeiro'],['Pedro Henrique Lima','5º ano','B','Marcos Lima'],['Laura Mendes','Pré II','A','Fernanda Mendes'],['Gabriel Souza','7º ano','A','Patrícia Souza'],['Maria Eduarda Costa','1º ano','B','Renata Costa'],['Lucas Almeida','9º ano','A','Carlos Almeida'],['Sofia Martins','Maternal II','A','Aline Martins'],['Davi Oliveira','4º ano','A','Tatiana Oliveira'],['Helena Rocha','2º ano','B','Bruno Rocha'],['Miguel Ferreira','6º ano','B','Simone Ferreira'],['Valentina Barros','Pré I','A','Camila Barros'],['Arthur Nogueira','8º ano','A','Rodrigo Nogueira']];
  const alunoIds=AL.map((a,i)=>{ const id='a-demo-'+i; raw.alunos[id]={nome:a[0],serie:a[1],turma:a[2],responsavel:a[3],telefone:'2198765'+pad(4000+i*37,4),email:'',matricula:String(2026100+i),ativo:true}; return id; });
  const prodIds=Object.keys(produtos).filter(k=>tamanhosVenda(produtos[k]).length); const livre=new Map(); const addL=(k,q)=>livre.set(k,(livre.get(k)||0)+q);
  const ini=addDias(H,-80); const ajItens=[];
  for (const pid of prodIds) for (const t of tamanhosVenda(produtos[pid])){ const q=Math.floor(rnd()*5); if(q){ ajItens.push({produtoId:pid,tamanho:t.tam,delta:q}); addL(sku(pid,t.tam),q); } }
  raw.ajustes['aj-demo']={data:ini,criadoEm:ini+'T09:00:00.000Z',motivo:'Contagem de inventário',obs:'Estoque inicial (exemplo)',itens:ajItens,por:'local'};
  const vendas=[]; const waiting=[]; let num=0;
  const pos=[{dia:-52,prev:-32,ent:[[-34,1]]},{dia:-24,prev:-6,ent:[[-9,0.6]]},{dia:-5,prev:15,ent:[]}];
  let poNum=0; const fornIds=Object.keys(fornecedores);
  for (let dd=-75; dd<=0; dd++){
    const dia=addDias(H,dd);
    for (const pc of pos){
      if (pc.dia===dd){
        const f=fornIds[poNum%fornIds.length]; poNum++; const itensMap=new Map();
        for (const w of waiting) if (produtos[w.it.produtoId].fornecedorId===f && w.it.status==='aguardando'){ const k=sku(w.it.produtoId,w.it.tamanho); itensMap.set(k,(itensMap.get(k)||0)+w.it.qtd); }
        for (const pid of prodIds.filter(p=>produtos[p].fornecedorId===f)) for (const t of tamanhosDe(produtos[pid])) if ((livre.get(sku(pid,t.tam))||0)<2 && rnd()<0.35){ const k=sku(pid,t.tam); itensMap.set(k,(itensMap.get(k)||0)+3); }
        const itens=[...itensMap.entries()].map(([k,q])=>{ const [pid,t]=k.split('|'); return {id:uid(),produtoId:pid,nome:produtos[pid].nome,tamanho:t,qtd:q,custo:null}; });
        pc.po={numero:poNum,fornecedorId:f,itens,previsao:addDias(H,pc.prev),obs:'',status:'enviado',enviadoEm:dia,criadoEm:dia+'T10:00:00.000Z',entregas:[],log:[]};
      }
      for (const [ed,frac] of pc.ent){ if (ed===dd && pc.po){
        const its={}; for (const it of pc.po.itens){ const q=Math.max(frac<1?0:it.qtd, Math.floor(it.qtd*frac)); if(q>0){ its[it.id]=q; addL(sku(it.produtoId,it.tamanho),q); } }
        pc.po.entregas.push({id:uid(),data:dia,itens:its,nf:String(4400+poNum),em:dia+'T14:00:00.000Z',por:'local'});
        for (const w of waiting){ if (w.it.status!=='aguardando') continue; const k=sku(w.it.produtoId,w.it.tamanho); if((livre.get(k)||0)>=w.it.qtd){ addL(k,-w.it.qtd); w.it.status='chegou'; w.it.chegouEm=dia+'T15:00:00.000Z'; w.pick=addDias(dia,1+Math.floor(rnd()*9)); } }
      }}
    }
    for (const w of waiting){ if (w.it.status==='chegou' && w.pick===dia){ w.it.status='entregue'; w.it.entregueEm=dia+'T16:00:00.000Z'; const v=w.v; const s=saldoV(v); if(s>0) v.pagamentos.push({id:uid(),valor:s,forma:pick(['PIX','PIX','Dinheiro','Cartão de débito']),parcelas:1,data:dia,em:dia+'T16:00:00.000Z',por:'local'}); } }
    if (parseDay(dia).getDay()===0) continue;
    const n=rnd()<0.25?0:1+Math.floor(rnd()*2.4);
    for (let s=0;s<n;s++){
      const aid=pick(alunoIds); const a=raw.alunos[aid]; num++; const hora=8+Math.floor(rnd()*10);
      const ts=new Date(parseDay(dia).getTime()+hora*36e5+Math.floor(rnd()*59)*6e4).toISOString();
      const v={numero:num,data:ts,alunoId:aid,aluno:{nome:a.nome,serie:a.serie,turma:a.turma,responsavel:a.responsavel,telefone:a.telefone},canal:pick(['Presencial','Presencial','Presencial','Presencial','Sophia by Layers','WhatsApp','E-mail']),vendedorId:'local',itens:[],desconto:0,pagamentos:[],obs:'',cancelada:false,criadoEm:ts,atualizadoEm:ts,log:[{em:ts,por:'local',acao:'Venda registrada'}]};
      const ni=1+Math.floor(rnd()*2.6);
      for (let j=0;j<ni;j++){ const pid=pick(prodIds); const tams=tamanhosVenda(produtos[pid]); const t=pick(tams); const k=sku(pid,t.tam); const tem=(livre.get(k)||0)>=1;
        if (tem) addL(k,-1);
        const it={id:uid(),produtoId:pid,nome:produtos[pid].nome,categoria:produtos[pid].categoria,tamanho:t.tam,qtd:1,preco:t.preco,custo:null,tipo:tem?'pronta':'encomenda',status:tem?'entregue':'aguardando',chegouEm:null,entregueEm:tem?ts:null};
        v.itens.push(it); if(!tem) waiting.push({v,it}); }
      const subP=soma(v.itens.filter(i=>i.tipo==='pronta'),i=>i.preco), subE=soma(v.itens.filter(i=>i.tipo==='encomenda'),i=>i.preco);
      const forma=pick(['PIX','PIX','PIX','Cartão de crédito','Cartão de débito','Dinheiro','Boleto']);
      let pago=subP; if (subE>0 && rnd()<0.55) pago+=subE; if (pago>0) v.pagamentos.push({id:uid(),valor:r2(pago),forma,parcelas:forma==='Cartão de crédito'&&rnd()<0.4?2:1,data:dia,em:ts,por:'local'});
      v.sophia={lancado:dd<-6,titulo:dd<-6?String(88000+num):''}; v.envio=CANAL_DIGITAL(v.canal)?{enviado:dd<-3}:null;
      vendas.push(v);
    }
  }
  vendas.forEach((v,i)=>{ raw.vendas['v-demo-'+i]=v; });
  pos.forEach((pc,i)=>{ if(pc.po) raw.pedidosForn['po-demo-'+i]=pc.po; });
  const po1=pos[0].po;
  raw.financeiro['fin-demo-1']={tipo:'fornecedor',fornecedorId:po1.fornecedorId,pedidoFornId:'po-demo-0',descricao:'Pagamento '+nPedido(po1.numero),categoria:'Compras de uniformes',valor:2860,competencia:addDias(H,-34),vencimento:addDias(H,-20),pago:true,dataPagamento:addDias(H,-20),forma:'Boleto',criadoEm:agoraISO()};
  raw.financeiro['fin-demo-2']={tipo:'fornecedor',fornecedorId:pos[1].po.fornecedorId,pedidoFornId:'po-demo-1',descricao:'1ª parcela '+nPedido(pos[1].po.numero),categoria:'Compras de uniformes',valor:1450,competencia:addDias(H,-9),vencimento:addDias(H,-2),pago:false,dataPagamento:null,forma:'Boleto',criadoEm:agoraISO()};
  raw.financeiro['fin-demo-3']={tipo:'despesa',fornecedorId:null,pedidoFornId:null,descricao:'Sacolas personalizadas',categoria:'Embalagens e sacolas',valor:320,competencia:addDias(H,-15),vencimento:addDias(H,-15),pago:true,dataPagamento:addDias(H,-15),forma:'PIX',criadoEm:agoraISO()};
  return raw;
}

/* ================= inicialização ================= */
async function boot(){
  let db=null, user=null;
  const temClaude = !!(window.claude && typeof window.claude.use==='function');
  if (!temClaude && await bootApi()) return;
  if (temClaude){ try{ [db,user]=await Promise.all([window.claude.use('db'), window.claude.use('user')]); }catch(e){ console.warn(e); } }
  if (db){
    S.mode='db'; S.db=db; S.user=user;
    if (user){
      try{
        const [canEdit,isOwner,id,canWrite]=await Promise.all([user.canEdit(),user.isOwner(),user.id(),user.can('data.write')]);
        S.me={id, admin:!!(canEdit||isOwner), owner:!!isOwner, canWrite};
      }catch(e){ console.warn(e); }
    }
    for (const c of COLS){
      if ((c==='financeiro'||c==='auditoria') && !S.me.admin){ S.loaded[c]=true; continue; }
      try{
        db.collection(c).onSnapshot(snap=>{
          const o={}; snap.docs.forEach(dc=>{ o[dc.id]=dc.data(); }); S.raw[c]=o; rebuild(c); S.loaded[c]=true; emit();
        }, err=>{ console.warn('snapshot',c,err); S.loaded[c]=true; S.erro=err?.code||'erro'; emit(); });
      }catch(e){ console.warn(e); S.loaded[c]=true; }
    }
  } else {
    S.mode='local'; S.me={id:'local', admin:true, owner:true, canWrite:true};
    let raw=null; try{ raw=JSON.parse(localStorage.getItem(LS_KEY)||'null'); }catch{ raw=null; }
    if (!raw || !raw.produtos || !Object.keys(raw.produtos).length) raw=demoDados();
    for (const c of COLS){ S.raw[c]=raw[c]||{}; rebuild(c); S.loaded[c]=true; }
    localSave();
  }
  emit();
}

