/* ================= Portal: Configurações da Direção e Auditoria =================
   Prioridades (nome, cor, SLA) usadas em todos os sistemas, destinatários de alertas, atalhos para os cadastros de cada sistema
   e a auditoria (quem, quando, o quê: antes → depois) com filtros e CSV. */
const CADASTROS = [
  {url:'/limpeza/', icon:'limpeza', t:'Limpeza', d:'Checklist, banheiros e QR, equipe e PINs, produtos e estoque, tipos de problema'},
  {url:'/manutencao/', icon:'manutencao', t:'Manutenção', d:'Locais, equipe e regras do quadro'},
  {url:'/cozinha/', icon:'cozinha', t:'Cozinha', d:'Itens, unidades, mínimos, check-in e manual'},
  {url:'/curriculos/', icon:'curriculos', t:'Currículos', d:'Áreas, cargos, perguntas e Google Drive'},
];
function ConfigDirecao(){
  const [c,setC]=useState(null); const [f,setF]=useState(null); const [busy,setBusy]=useState(false);
  useEffect(()=>{ api('portal/config',{}).then(r=>{ setC(r); setF({prioridades:r.prioridades.map(p=>({...p})), alertas:Object.fromEntries(r.alertas.map(a=>[a.tipo,a.emails])), avisos_categorias:[...r.avisos_categorias], alunos_situacoes:r.alunos_situacoes.map(x=>({...x}))}); }, e=>toast(e.message,'erro')); },[]);
  if (!c) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  const upP=(i,k,v)=>setF(x=>({...x, prioridades:x.prioridades.map((p,j)=>j===i?{...p,[k]:v}:p)}));
  async function salvar(e){ e.preventDefault(); setBusy(true); try{ const r=await api('portal/config_salvar',f); setC(r); toast('Configurações salvas. Valem para todos os sistemas.'); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('config')}</span><div><h1>Configurações</h1><p class="sub">Regras que valem para todos os sistemas. Os cadastros de cada área ficam dentro do próprio sistema.</p></div></div>
    <h3 class="grupo-h">Cadastros de cada sistema</h3>
    <div class="sis">${CADASTROS.map(s=>html`<a href=${s.url}><span class="bola">${I(s.icon)}</span>${I('right','ic seta')}<b>${s.t}</b><span>${s.d}</span></a>`)}</div>
    <form class="stack gap16" onSubmit=${salvar}>
      <section class="card pad">
        <h3 class="sec-t">Prioridades</h3><p class="small muted" style="margin:0 0 12px">Nome, cor e prazo (SLA) de cada nível. Usados nos cartões da Manutenção, nos problemas da Limpeza e nos avisos.</p>
        <div class="prio-ed">${f.prioridades.map((p,i)=>html`<div class="prio-l">
          <span class="prio-amostra" style=${'background:'+p.cor}></span>
          <input aria-label="Nome" maxlength="30" value=${p.nome} onInput=${e=>upP(i,'nome',e.target.value)}/>
          <label class="small">Cor <input type="color" value=${p.cor} onInput=${e=>upP(i,'cor',e.target.value.toUpperCase())}/></label>
          <label class="small">Prazo <input type="number" min="1" max="8760" value=${p.sla_horas} onInput=${e=>upP(i,'sla_horas',+e.target.value)}/> h</label>
        </div>`)}</div>
      </section>
      <section class="card pad">
        <h3 class="sec-t">Quem recebe cada alerta</h3><p class="small muted" style="margin:0 0 12px">E-mails separados por vírgula. Os alertas também aparecem em "O que fazer hoje" de quem tem acesso.</p>
        <div class="stack gap12">${c.alertas.map(a=>html`<${Fld} label=${a.nome}><input type="text" inputmode="email" placeholder="ex.: direcao@colegionovameta.com.br" value=${f.alertas[a.tipo]||''} onInput=${e=>setF(x=>({...x, alertas:{...x.alertas,[a.tipo]:e.target.value}}))}/><//>`)}</div>
      </section>
      <section class="card pad">
        <h3 class="sec-t">Categorias de aviso</h3><p class="small muted" style="margin:0 0 12px">Usadas para organizar e filtrar os avisos.</p>
        <${ListaEd} itens=${f.avisos_categorias} set=${l=>setF(x=>({...x, avisos_categorias:l}))} nome=${c=>c} novo=${n=>n} rotulo="Categoria"/>
      </section>
      <section class="card pad">
        <h3 class="sec-t">Situações do aluno</h3><p class="small muted" style="margin:0 0 12px">"Ativo" não sai da lista. Uma situação com alunos só sai depois de mudar esses alunos.</p>
        <${ListaEd} itens=${f.alunos_situacoes} set=${l=>setF(x=>({...x, alunos_situacoes:l}))} nome=${s=>s.nome} muda=${(s,n)=>({...s, nome:n})} novo=${n=>({k:'', nome:n})} fixo=${s=>s.k==='ativo'} rotulo="Situação"/>
      </section>
      <div class="row"><button class="btn pri right" disabled=${busy}>${busy?'Salvando…':'Salvar configurações'}</button></div>
    </form>
  </div>`;
}

/** Lista editável simples (renomear, remover, adicionar). */
function ListaEd({itens, set, nome, muda, novo, fixo, rotulo}){
  const [n,setN]=useState('');
  const ren=(i,v)=>set(itens.map((x,j)=>j===i?(muda?muda(x,v):v):x));
  function add(){ const t=n.trim(); if(!t) return; set([...itens, novo(t)]); setN(''); }
  return html`<div class="stack gap6">
    ${itens.map((x,i)=>html`<div class="row gap8"><input class="grow" aria-label=${rotulo} maxlength="40" value=${nome(x)} onInput=${e=>ren(i,e.target.value)}/>
      ${fixo&&fixo(x)?html`<span class="small muted" style="width:36px;text-align:center">${I('cadeado','ic sm')}</span>`:html`<button type="button" class="icon-btn" aria-label=${'Remover '+nome(x)} onClick=${()=>set(itens.filter((_,j)=>j!==i))}>${I('trash','ic sm')}</button>`}</div>`)}
    <div class="row gap8"><input class="grow" aria-label=${'Nova '+rotulo.toLowerCase()} maxlength="40" placeholder=${'Nova '+rotulo.toLowerCase()} value=${n} onInput=${e=>setN(e.target.value)} onKeyDown=${e=>{ if(e.key==='Enter'){ e.preventDefault(); add(); } }}/><button type="button" class="btn" onClick=${add}>${I('plus')} Adicionar</button></div>
  </div>`;
}

const ACAO_N = {criar:'Criou', editar:'Editou', excluir:'Excluiu', mover:'Moveu', aprovar:'Aprovou', baixa:'Baixa', entrada:'Entrada'};
function Auditoria(){
  const [c,setC]=useState(null); const [f,setF]=useState({bu:'', usuario_id:'', de:addDias(hoje(),-30), ate:hoje(), q:'', pagina:0});
  const [r,setR]=useState(null); const [abre,setAbre]=useState(null); const t=useRef(0);
  useEffect(()=>{ api('portal/config',{}).then(setC).catch(()=>{}); },[]);
  useEffect(()=>{ clearTimeout(t.current); t.current=setTimeout(()=>api('portal/auditoria',f).then(setR, e=>toast(e.message,'erro')), f.q?300:0); },[f]);
  const up=(k,v)=>setF(x=>({...x,[k]:v, pagina:k==='pagina'?v:0}));
  const csv='/api/portal/auditoria_csv?'+new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([k,v])=>v&&k!=='pagina'))).toString();
  const curto=s=>{ if(!s) return ''; try{ const j=JSON.parse(s); return typeof j==='object'&&j?Object.entries(j).slice(0,6).map(([k,v])=>k+': '+(typeof v==='object'?JSON.stringify(v):v)).join(' · '):String(j); }catch{ return s; } };
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('escudo')}</span><div class="grow"><h1>Auditoria</h1><p class="sub">Tudo que foi criado, mudado, aprovado ou excluído nos sistemas.</p></div>
      <a class="btn" href=${csv}>${I('baixar')} Exportar CSV</a></div>
    <div class="bar-filtros">
      <${SearchBox} value=${f.q} onInput=${v=>up('q',v)} placeholder="Buscar no conteúdo…"/>
      <select class="inline-input" aria-label="Sistema" value=${f.bu} onChange=${e=>up('bu',e.target.value)}><option value="">Todos os sistemas</option>${c&&Object.entries(c.bus).map(([k,v])=>html`<option value=${k}>${v}</option>`)}</select>
      <select class="inline-input" aria-label="Pessoa" value=${f.usuario_id} onChange=${e=>up('usuario_id',e.target.value)}><option value="">Todas as pessoas</option>${c&&c.usuarios.map(u=>html`<option value=${u.id}>${u.nome}</option>`)}</select>
      <input class="inline-input" type="date" aria-label="De" value=${f.de} onInput=${e=>up('de',e.target.value)}/>
      <input class="inline-input" type="date" aria-label="Até" value=${f.ate} onInput=${e=>up('ate',e.target.value)}/>
    </div>
    ${!r?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:!r.linhas.length?html`<${Empty} t="Nada registrado com esses filtros."/>`:html`
      <p class="small muted" style="margin:0 0 8px">${r.total} registro(s)</p>
      <div class="lst">${r.linhas.map(l=>html`<button class="lin aud" onClick=${()=>setAbre(abre===l.id?null:l.id)} aria-expanded=${abre===l.id}>
        <span class="bola-p">${I(((typeof SISTEMAS!=='undefined'&&SISTEMAS.find(s=>s.bu===l.bu))||{}).icon||'escudo','ic sm')}</span>
        <div class="grow"><b>${l.usuario||'Sistema'} · ${ACAO_N[l.acao]||l.acao} ${l.tabela.replace(/^[a-z]+_/,'')}</b>
          <div class="sub">${(c&&c.bus[l.bu])||l.bu} · ${fData(l.em)} ${fHora(l.em)}${l.origem!=='tela'?' · '+l.origem:''}${l.motivo?' · '+l.motivo:''}</div>
          ${abre===l.id?html`<div class="aud-d">${l.antes?html`<div><b>Antes:</b> ${curto(l.antes)}</div>`:null}${l.depois?html`<div><b>Depois:</b> ${curto(l.depois)}</div>`:null}${l.registro?html`<div class="muted">Registro: ${l.registro}</div>`:null}</div>`:null}
        </div></button>`)}</div>
      ${r.total>100?html`<div class="row gap8" style="margin-top:12px;justify-content:center"><button class="btn" disabled=${!f.pagina} onClick=${()=>up('pagina',f.pagina-1)}>${I('left')} Anteriores</button><span class="small">Página ${f.pagina+1} de ${Math.ceil(r.total/100)}</span><button class="btn" disabled=${(f.pagina+1)*100>=r.total} onClick=${()=>up('pagina',f.pagina+1)}>Próximos ${I('right')}</button></div>`:null}`}
  </div>`;
}
