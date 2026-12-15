/* ================= Nova Meta Cozinha: estoque com validade, consumo e compras ================= */
const PAPEL = {direcao:'Gestão', cozinha:'Cozinha', consulta:'Consulta'};
const UNIDADES = ['un','kg','g','L','ml','pct','cx','dz','lata','fardo'];
const TIPO = {entrada:['Entrada','ok'], saida:['Saída',''], perda:['Perda','bad'], contagem:['Contagem','info'], estorno:['Desfeito','warn']};
const C = {d:null, set:null};

const ehGestao = () => C.d.eu.papel==='direcao';
const lanca = () => ['direcao','cozinha'].includes(C.d.eu.papel);
const lotesDe = id => C.d.lotes.filter(l=>l.item_id===id);
function situacao(i){
  if (i.saldo<=0.0005) return ['Zerado','bad'];
  if (i.minimo>0 && i.saldo<i.minimo) return ['Abaixo do mínimo','warn'];
  return ['OK','ok'];
}
function validadePill(v){
  if (!v) return null;
  const d=diffDias(C.d.hoje,v);
  if (d<0) return Pill('Vencido '+fDataC(v),'bad');
  if (d<=C.d.dias_validade) return Pill(d===0?'Vence hoje':'Vence em '+d+(d===1?' dia':' dias'),'warn');
  return html`<span class="small muted">${fData(v)}</span>`;
}
const sugestao = i => Math.max(0, Math.ceil(((i.ideal ?? i.minimo*2) - i.saldo)*10)/10);
function aplicar(r){ C.set({itens:r.itens, lotes:r.lotes, hoje:r.hoje}); }

/* ---------- lançamento: entrada, saída, perda, contagem ---------- */
function Lancar({tipo:tipo0, item:item0, fechar}){
  const [tipo,setTipo]=useState(tipo0||'entrada');
  const ativos=C.d.itens.filter(i=>i.ativo);
  const [f,setF]=useState({item_id:item0||'', qtd:'', validade:'', custo_total:'', fornecedor:'', obs:''});
  const [busy,setBusy]=useState(false);
  const up=k=>e=>setF({...f,[k]:e.target.value});
  const it=C.d.itens.find(i=>i.id===f.item_id);
  async function salvar(e){ e.preventDefault();
    const qtd=parseNum(f.qtd); if(!(qtd>=0) || (tipo!=='contagem' && !(qtd>0))) return toast('Informe a quantidade.','erro');
    setBusy(true);
    try{
      const corpo = tipo==='entrada' ? {item_id:f.item_id, qtd, validade:f.validade||null, custo_total:f.custo_total===''?null:parseNum(f.custo_total), fornecedor:f.fornecedor, obs:f.obs}
        : tipo==='contagem' ? {item_id:f.item_id, qtd, obs:f.obs} : {item_id:f.item_id, qtd, tipo, obs:f.obs};
      const r=await api('cozinha/'+(tipo==='perda'?'saida':tipo), corpo); aplicar(r);
      toast(tipo==='contagem' ? (r.diferenca? 'Saldo ajustado ('+(r.diferenca>0?'+':'')+qtdF(r.diferenca)+').' : 'Contagem confere.') : 'Lançado.');
      fechar();
    }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  const tit={entrada:'Entrada (compra, doação)', saida:'Saída (uso na cozinha)', perda:'Perda (vencido, estragou)', contagem:'Contagem do estoque'}[tipo];
  return html`<${Modal} title=${tit} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-lanc" disabled=${busy||!f.item_id}>${busy?'Salvando…':'Lançar'}</button>`}>
    <form id="f-lanc" class="stack gap12" onSubmit=${salvar}>
      <div class="seg">${['entrada','saida','perda','contagem'].map(t=>html`<button type="button" class=${tipo===t?'on':''} onClick=${()=>setTipo(t)}>${{entrada:'Entrada',saida:'Saída',perda:'Perda',contagem:'Contagem'}[t]}</button>`)}</div>
      <${Fld} label="Item"><select required value=${f.item_id} onChange=${up('item_id')}><option value="">Escolha o item</option>${ativos.map(i=>html`<option value=${i.id}>${i.nome} (${i.unidade})</option>`)}</select><//>
      ${it?html`<p class="small ink2">Em estoque: <b>${qtdF(it.saldo)} ${it.unidade}</b>${it.minimo?` · mínimo ${qtdF(it.minimo)}`:''}</p>`:null}
      <div class="frow">
        <${Fld} label=${tipo==='contagem'?'Quantidade contada agora':'Quantidade'+(it?' ('+it.unidade+')':'')} hint=${tipo==='contagem'?'O sistema ajusta a diferença.':tipo!=='entrada'?'Sai primeiro o que vence antes.':null}><input inputmode="decimal" class="num" required value=${f.qtd} onInput=${up('qtd')} autofocus/><//>
        ${tipo==='entrada'?html`<${Fld} label="Validade"><input type="date" value=${f.validade} onInput=${up('validade')}/><//>`:null}
      </div>
      ${tipo==='entrada'?html`<div class="frow">
        ${ehGestao()||C.d.eu.papel==='cozinha'?html`<${Fld} label="Valor pago (total)" hint="Opcional. Dá o custo do consumo."><input inputmode="decimal" class="num" value=${f.custo_total} onInput=${up('custo_total')} placeholder="R$"/><//>`:null}
        <${Fld} label="Fornecedor"><input value=${f.fornecedor} onInput=${up('fornecedor')}/><//>
      </div>`:null}
      <${Fld} label=${tipo==='perda'?'Motivo da perda':'Observação'}><input required=${tipo==='perda'} value=${f.obs} onInput=${up('obs')} placeholder=${tipo==='perda'?'Ex.: venceu, embalagem furada':tipo==='saida'?'Ex.: almoço do integral':''}/><//>
    </form>
  <//>`;
}

function FormItem({item, fechar}){
  const [f,setF]=useState(item? {...item, minimo:String(item.minimo).replace('.',','), ideal:item.ideal==null?'':String(item.ideal).replace('.',',')} : {nome:'', categoria:'', unidade:'un', minimo:'', ideal:'', ativo:true});
  const [busy,setBusy]=useState(false);
  const up=k=>e=>setF({...f,[k]: e.target.type==='checkbox'?e.target.checked:e.target.value});
  const cats=[...new Set(C.d.itens.map(i=>i.categoria).filter(Boolean))].sort();
  async function salvar(e){ e.preventDefault(); setBusy(true);
    try{ const r=await api('cozinha/item_salvar',{item:{...f, minimo:f.minimo===''?0:parseNum(f.minimo), ideal:f.ideal===''?null:parseNum(f.ideal)}}); aplicar(r); toast('Item salvo.'); fechar(); }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  return html`<${Modal} title=${item?'Editar item':'Novo item'} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class="btn pri" form="f-item" disabled=${busy}>Salvar</button>`}>
    <form id="f-item" class="stack gap12" onSubmit=${salvar}>
      <${Fld} label="Nome"><input required value=${f.nome} onInput=${up('nome')} placeholder="Ex.: Arroz agulhinha 5 kg"/><//>
      <div class="frow">
        <${Fld} label="Categoria"><input list="cats" value=${f.categoria||''} onInput=${up('categoria')} placeholder="Ex.: Grãos, Laticínios, Limpeza"/><datalist id="cats">${cats.map(c=>html`<option value=${c}/>`)}</datalist><//>
        <${Fld} label="Unidade"><select value=${f.unidade} onChange=${up('unidade')}>${UNIDADES.map(u=>html`<option>${u}</option>`)}</select><//>
      </div>
      <div class="frow">
        <${Fld} label="Estoque mínimo" hint="Abaixo disso, avisa e entra na lista de compras."><input inputmode="decimal" class="num" value=${f.minimo} onInput=${up('minimo')}/><//>
        <${Fld} label="Estoque ideal" hint="Quanto ter depois da compra. Vazio = 2× o mínimo."><input inputmode="decimal" class="num" value=${f.ideal} onInput=${up('ideal')}/><//>
      </div>
      ${item?html`<label class="check"><input type="checkbox" checked=${f.ativo} onChange=${up('ativo')}/> Item em uso</label>`:null}
    </form>
  <//>`;
}

function DetalheItem({id, fechar, lancar}){
  const i=C.d.itens.find(x=>x.id===id); const [m,setM]=useState(null);
  const de=addDias(C.d.hoje,-90);
  useEffect(()=>{ api('cozinha/movimentos',{item_id:id, de}).then(r=>setM(r.movimentos)).catch(e=>toast(e.message,'erro')); },[id, i?.saldo]);
  if(!i) return null;
  const ls=lotesDe(id);
  return html`<${Modal} title=${i.nome} wide onClose=${fechar}
    footer=${html`${lanca()?html`<button class="btn" onClick=${()=>lancar('saida',id)}>${I('saida')} Saída</button><button class="btn" onClick=${()=>lancar('contagem',id)}>${I('balanca')} Contagem</button>`:null}<span class="grow"></span>${lanca()?html`<button class="btn pri" onClick=${()=>lancar('entrada',id)}>${I('entrada')} Entrada</button>`:null}`}>
    <div class="stack gap16">
      <div class="kpis"><${Kpi} l="Em estoque" v=${qtdF(i.saldo)+' '+i.unidade}/><${Kpi} l="Mínimo" v=${qtdF(i.minimo)}/>${ehGestao()?html`<${Kpi} l="Valor em estoque" v=${brl(i.valor)}/>`:null}</div>
      <div><div class="lbl" style="margin-bottom:6px">Lotes em estoque</div>
        ${ls.length? html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Entrou</th><th>Validade</th><th class="n">Saldo</th>${ehGestao()?html`<th class="n">Custo/un</th>`:null}</tr></thead><tbody>
          ${ls.map(l=>html`<tr><td>${fData(l.criado_em)}</td><td>${validadePill(l.validade)||html`<span class="muted small">sem validade</span>`}</td><td class="n">${qtdF(l.saldo)}</td>${ehGestao()?html`<td class="n">${l.custo_unit==null?'—':brl(l.custo_unit)}</td>`:null}</tr>`)}</tbody></table></div>`
          : html`<p class="small muted">Nada em estoque.</p>`}</div>
      <div><div class="lbl" style="margin-bottom:6px">Movimentos dos últimos 90 dias</div>
        ${!m? html`<div class="loading"><span class="spin"></span>Carregando…</div>` : m.length? html`<div class="tl">${m.map(x=>html`<div class="tl-it">${I(x.qtd>0?'entrada':'saida')}<div><div>${Pill(TIPO[x.tipo][0],TIPO[x.tipo][1])} <b>${x.qtd>0?'+':''}${qtdF(x.qtd)} ${i.unidade}</b>${x.obs?' · '+x.obs:''}${x.estornado_por?html` <span class="small muted">(desfeito)</span>`:null}</div><div class="q">${fData(x.em)} ${fHora(x.em)} · ${x.usuario||'—'}</div></div></div>`)}</div>` : html`<p class="small muted">Sem movimentos.</p>`}
      </div>
    </div>
  <//>`;
}

function Estoque({lancar, abrir}){
  const [busca,setBusca]=useState(''); const [cat,setCat]=useState(''); const [filtro,setFiltro]=useState('todos');
  const ativos=C.d.itens.filter(i=>i.ativo);
  const cats=[...new Set(ativos.map(i=>i.categoria).filter(Boolean))].sort();
  const lim=addDias(C.d.hoje,C.d.dias_validade);
  const baixo=ativos.filter(i=>situacao(i)[1]!=='ok');
  const vencendo=C.d.lotes.filter(l=>l.validade && l.validade<=lim).length;
  const lista=ativos.filter(i=>(!busca||norm(i.nome).includes(norm(busca))) && (!cat||i.categoria===cat) &&
    (filtro==='todos' || (filtro==='baixo' ? situacao(i)[1]!=='ok' : (i.prox_validade && i.prox_validade<=lim))));
  return html`<div>
    <div class="pagehead"><div><h1>Estoque da cozinha</h1><p class="sub">${fDataLonga(C.d.hoje)}</p></div>
      <div class="acts">${lanca()?html`<button class="btn" onClick=${()=>lancar('saida')}>${I('saida')} Saída</button><button class="btn pri" onClick=${()=>lancar('entrada')}>${I('entrada')} Entrada</button>`:null}</div></div>
    <div class="kpis" style="margin-bottom:18px">
      <${Kpi} l="Itens em uso" v=${ativos.length}/>
      <${Kpi} l="Abaixo do mínimo" v=${baixo.length} cls=${baixo.length?'bad':''}/>
      <${Kpi} l=${'Lotes vencendo em '+C.d.dias_validade+' dias'} v=${vencendo}/>
      ${ehGestao()?html`<${Kpi} l="Valor em estoque" v=${brl(ativos.reduce((s,i)=>s+i.valor,0))}/>`:null}
    </div>
    <div class="bar-filtros">
      <${SearchBox} value=${busca} onInput=${setBusca} placeholder="Buscar item"/>
      ${cats.length?html`<select class="inline-input" value=${cat} onChange=${e=>setCat(e.target.value)} aria-label="Categoria"><option value="">Todas as categorias</option>${cats.map(c=>html`<option>${c}</option>`)}</select>`:null}
      <div class="seg"><button class=${filtro==='todos'?'on':''} onClick=${()=>setFiltro('todos')}>Todos</button><button class=${filtro==='baixo'?'on':''} onClick=${()=>setFiltro('baixo')}>Abaixo do mínimo</button><button class=${filtro==='validade'?'on':''} onClick=${()=>setFiltro('validade')}>Vencendo</button></div>
    </div>
    ${!ativos.length? html`<${Empty} t="Nenhum item cadastrado.">${ehGestao()?'Cadastre em "Itens".':'Peça à gestão para cadastrar os itens.'}<//>` :
      !lista.length? html`<${Empty} t="Nada com esse filtro."><//>` : html`<div class="tblwrap"><table class="tbl cards"><thead><tr><th>Item</th><th class="n">Em estoque</th><th class="n">Mínimo</th><th>Situação</th><th>Próxima validade</th><th></th></tr></thead><tbody>
      ${lista.map(i=>{ const s=situacao(i); return html`<tr>
        <td class="c-tit"><button class="btn ghost sm" style="padding:0;min-height:0;font-weight:600;font-size:inherit;color:var(--ink)" onClick=${()=>abrir(i.id)}>${i.nome}</button>${i.categoria?html`<div class="small muted">${i.categoria}</div>`:null}</td>
        <td class="n" data-l="Em estoque"><b>${qtdF(i.saldo)}</b> ${i.unidade}</td>
        <td class="n" data-l="Mínimo">${i.minimo?qtdF(i.minimo):'—'}</td>
        <td data-l="Situação">${Pill(s[0],s[1])}</td>
        <td data-l="Validade">${validadePill(i.prox_validade)||html`<span class="muted small">—</span>`}</td>
        <td class="acts">${lanca()?html`<div class="row gap6" style="justify-content:flex-end"><button class="btn sm" onClick=${()=>lancar('saida',i.id)}>Saída</button><button class="btn sm" onClick=${()=>lancar('entrada',i.id)}>Entrada</button></div>`:null}</td>
      </tr>`; })}</tbody></table></div>`}
  </div>`;
}

function Validades({lancar}){
  const lim=addDias(C.d.hoje, 30);
  const ls=C.d.lotes.filter(l=>l.validade && l.validade<=lim).sort((a,b)=>a.validade.localeCompare(b.validade));
  const nome=id=>C.d.itens.find(i=>i.id===id);
  return html`<div>
    <div class="pagehead"><div><h1>Validades</h1><p class="sub">Lotes que vencem nos próximos 30 dias. Use primeiro.</p></div></div>
    ${ls.length? html`<div class="lst">${ls.map(l=>{ const i=nome(l.item_id); return html`<div class="lin"><div class="grow"><b>${i?.nome}</b><div class="sub">${qtdF(l.saldo)} ${i?.unidade} · entrou em ${fData(l.criado_em)}</div></div>${validadePill(l.validade)}${lanca()&&l.validade<C.d.hoje?html`<button class="btn sm danger" onClick=${()=>lancar('perda',l.item_id)}>Perda</button>`:null}</div>`; })}</div>`
      : html`<${Empty} t="Nenhum lote vencendo."><//>`}
  </div>`;
}

function Compras(){
  const precisa=C.d.itens.filter(i=>i.ativo && i.minimo>0 && i.saldo<i.minimo);
  const [sel,setSel]=useState(()=>Object.fromEntries(precisa.map(i=>[i.id,true])));
  const [qtd,setQtd]=useState(()=>Object.fromEntries(precisa.map(i=>[i.id,String(sugestao(i)).replace('.',',')])));
  const escolhidos=precisa.filter(i=>sel[i.id]);
  const txt='Lista de compras da cozinha ('+fData(C.d.hoje)+'):\n'+escolhidos.map(i=>'• '+i.nome+': '+(qtd[i.id]||'?')+' '+i.unidade).join('\n');
  return html`<div>
    <div class="pagehead"><div><h1>Lista de compras</h1><p class="sub">Itens abaixo do mínimo, com a quantidade para chegar ao estoque ideal.</p></div></div>
    ${!precisa.length? html`<${Empty} t="Nada para comprar.">Todos os itens estão acima do mínimo.<//>` : html`
      <div class="tblwrap"><table class="tbl cards"><thead><tr><th></th><th>Item</th><th class="n">Em estoque</th><th class="n">Mínimo</th><th class="n">Comprar</th></tr></thead><tbody>
        ${precisa.map(i=>html`<tr><td><input type="checkbox" checked=${!!sel[i.id]} aria-label=${'Incluir '+i.nome} onChange=${e=>setSel({...sel,[i.id]:e.target.checked})}/></td>
          <td class="c-tit"><b>${i.nome}</b></td><td class="n" data-l="Em estoque">${qtdF(i.saldo)} ${i.unidade}</td><td class="n" data-l="Mínimo">${qtdF(i.minimo)}</td>
          <td class="n" data-l="Comprar"><input class="sm num" style="width:90px" inputmode="decimal" value=${qtd[i.id]} onInput=${e=>setQtd({...qtd,[i.id]:e.target.value})}/> ${i.unidade}</td></tr>`)}
      </tbody></table></div>
      <div class="sect"><div class="sect-h"><h2>Texto para enviar</h2><button class="btn sm right" onClick=${()=>copiar(txt)}>${I('copy','ic sm')} Copiar</button></div><div class="txtcopia">${txt}</div></div>`}
  </div>`;
}

function Movimentos(){
  const [de,setDe]=useState(C.d.hoje.slice(0,8)+'01'); const [ate,setAte]=useState(C.d.hoje);
  const [tipo,setTipo]=useState(''); const [m,setM]=useState(null); const [desf,setDesf]=useState(null);
  const carregar=()=>api('cozinha/movimentos',{de, ate}).then(r=>setM(r.movimentos)).catch(e=>toast(e.message,'erro'));
  useEffect(()=>{ setM(null); carregar(); },[de, ate]);
  const lista=(m||[]).filter(x=>!tipo||x.tipo===tipo);
  const ef=(m||[]).filter(x=>!x.estornado_por && x.tipo!=='estorno');
  const soma=(t,f)=>ef.filter(x=>x.tipo===t).reduce((s,x)=>s+(+f(x)||0),0);
  async function desfazer(){ try{ const r=await api('cozinha/estornar',{id:desf.id, motivo:desf.motivo}); aplicar(r); toast('Lançamento desfeito.'); setDesf(null); carregar(); }catch(e){ toast(e.message,'erro'); } }
  return html`<div>
    <div class="pagehead"><div><h1>Movimentos</h1><p class="sub">Entradas, uso, perdas e contagens.</p></div>
      <div class="acts"><input type="date" class="inline-input" value=${de} onInput=${e=>e.target.value&&setDe(e.target.value)} aria-label="De"/><input type="date" class="inline-input" value=${ate} max=${C.d.hoje} onInput=${e=>e.target.value&&setAte(e.target.value)} aria-label="Até"/></div></div>
    ${ehGestao()&&m?html`<div class="kpis" style="margin-bottom:18px"><${Kpi} l="Compras no período" v=${brl(soma('entrada',x=>x.custo_total))}/><${Kpi} l="Custo do que foi usado" v=${brl(soma('saida',x=>x.custo_saida))}/><${Kpi} l="Perdas" v=${brl(soma('perda',x=>x.custo_saida))} cls=${soma('perda',x=>x.custo_saida)?'bad':''}/></div>`:null}
    <div class="bar-filtros"><div class="seg">${[['','Todos'],['entrada','Entradas'],['saida','Saídas'],['perda','Perdas'],['contagem','Contagens']].map(([k,t])=>html`<button class=${tipo===k?'on':''} onClick=${()=>setTipo(k)}>${t}</button>`)}</div></div>
    ${desf?html`<div class="confirm" style="margin-bottom:12px"><span class="grow">Desfazer o lançamento de <b>${desf.item}</b> (${qtdF(desf.qtd)} ${desf.unidade})? Diga o motivo.</span><input class="sm" style="max-width:240px" value=${desf.motivo} onInput=${e=>setDesf({...desf,motivo:e.target.value})} placeholder="Motivo"/><button class="btn sm dangerfill" disabled=${!desf.motivo.trim()} onClick=${desfazer}>Desfazer</button><button class="btn sm" onClick=${()=>setDesf(null)}>Cancelar</button></div>`:null}
    ${!m? html`<div class="loading"><span class="spin"></span>Carregando…</div>` : !lista.length ? html`<${Empty} t="Nenhum movimento no período."><//>` : html`
      <div class="tblwrap"><table class="tbl cards"><thead><tr><th>Quando</th><th>Item</th><th>Tipo</th><th class="n">Qtd.</th>${ehGestao()?html`<th class="n">Valor</th>`:null}<th>Quem</th><th>Obs.</th>${ehGestao()?html`<th></th>`:null}</tr></thead><tbody>
      ${lista.map(x=>html`<tr style=${x.estornado_por?'opacity:.55':''}>
        <td data-l="Quando">${fData(x.em)} ${fHora(x.em)}</td><td class="c-tit"><b>${x.item}</b></td><td data-l="Tipo">${Pill(TIPO[x.tipo][0],TIPO[x.tipo][1])}</td>
        <td class="n" data-l="Qtd.">${x.qtd>0?'+':''}${qtdF(x.qtd)} ${x.unidade}</td>
        ${ehGestao()?html`<td class="n" data-l="Valor">${x.custo_total!=null?brl(x.custo_total):x.custo_saida!=null?brl(x.custo_saida):'—'}</td>`:null}
        <td data-l="Quem">${x.usuario||'—'}</td><td data-l="Obs.">${[x.fornecedor,x.obs].filter(Boolean).join(' · ')||'—'}${x.estornado_por?' (desfeito)':''}</td>
        ${ehGestao()?html`<td class="acts">${!x.estornado_por&&x.tipo!=='estorno'?html`<button class="btn sm ghost" onClick=${()=>setDesf({...x,motivo:''})}>Desfazer</button>`:null}</td>`:null}
      </tr>`)}</tbody></table></div>`}
  </div>`;
}

function Itens(){
  const [edit,setEdit]=useState(null); const [ver,setVer]=useState('ativos');
  const l=C.d.itens.filter(i=>ver==='todos'||i.ativo);
  return html`<div>
    <div class="pagehead"><div><h1>Itens</h1><p class="sub">Cadastro, unidade e estoque mínimo.</p></div>
      <div class="acts"><button class="btn pri" onClick=${()=>setEdit({})}>${I('plus')} Novo item</button></div></div>
    <div class="bar-filtros"><div class="seg"><button class=${ver==='ativos'?'on':''} onClick=${()=>setVer('ativos')}>Em uso</button><button class=${ver==='todos'?'on':''} onClick=${()=>setVer('todos')}>Todos</button></div></div>
    ${l.length? html`<div class="tblwrap"><table class="tbl cards"><thead><tr><th>Item</th><th>Categoria</th><th>Unidade</th><th class="n">Mínimo</th><th class="n">Ideal</th><th></th></tr></thead><tbody>
      ${l.map(i=>html`<tr style=${i.ativo?'':'opacity:.55'}><td class="c-tit"><b>${i.nome}</b>${i.ativo?'':' (fora de uso)'}</td><td data-l="Categoria">${i.categoria||'—'}</td><td data-l="Unidade">${i.unidade}</td><td class="n" data-l="Mínimo">${qtdF(i.minimo)}</td><td class="n" data-l="Ideal">${i.ideal==null?'2× mín.':qtdF(i.ideal)}</td><td class="acts"><button class="btn sm" onClick=${()=>setEdit(i)}>${I('edit','ic sm')} Editar</button></td></tr>`)}
    </tbody></table></div>` : html`<${Empty} t="Nenhum item ainda.">Comece pelo que a cozinha mais usa.<//>`}
    ${edit?html`<${FormItem} item=${edit.id?edit:null} fechar=${()=>setEdit(null)}/>`:null}
  </div>`;
}

/* ---------- nota fiscal: texto gerado pela Skill do Claude a partir da foto, conferido aqui ---------- */
function dataIso(v){ v=String(v??'').trim(); if(!v) return ''; if(/^\d{4}-\d{2}-\d{2}$/.test(v)) return v; const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if(!m) return ''; const y=m[3].length===2?'20'+m[3]:m[3]; return y+'-'+pad(+m[2])+'-'+pad(+m[1]); }
/** Aceita o JSON da Skill (mesmo com texto em volta) ou linhas "nome; qtd; unidade; valor total; validade". */
function lerNota(txt){
  const a=txt.indexOf('{'), b=txt.lastIndexOf('}');
  if (a>=0 && b>a){ try{ const j=JSON.parse(txt.slice(a,b+1)); if (Array.isArray(j.itens)) return {fornecedor:j.fornecedor||'', numero:String(j.numero||''), data:dataIso(j.data), itens:j.itens.map(i=>({nome:String(i.nome||i.descricao||'').trim(), qtd:+parseNum(i.qtd??i.quantidade)||0, unidade:String(i.unidade||'').trim(), valor:i.valor_total==null||i.valor_total===''?null:+parseNum(i.valor_total), validade:dataIso(i.validade)})).filter(i=>i.nome)}; }catch{} }
  const itens=txt.split(/\r?\n/).map(l=>l.split(/;|\t/).map(x=>x.trim())).filter(c=>c.length>=2 && c[0] && !isNaN(parseNum(c[1])))
    .map(c=>({nome:c[0], qtd:+parseNum(c[1])||0, unidade:c[2]||'', valor:c[3]?+parseNum(c[3]):null, validade:dataIso(c[4])}));
  return itens.length? {fornecedor:'', numero:'', data:'', itens} : null;
}
const PALAVRAS_FRACAS = new Set(['de','da','do','com','sem','tipo','t1','un','kg','g','ml','l','pct','cx','c','1']);
const tokens = s => norm(s).replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(t=>t.length>1 && !PALAVRAS_FRACAS.has(t) && !/^\d+(g|kg|ml|l)?$/.test(t));
function lsMapa(){ try{ return JSON.parse(lsGet('nm-coz-nota-mapa')||'{}'); }catch{ return {}; } }
/** Item do estoque mais parecido com o nome da nota (lembra as escolhas feitas antes neste aparelho). */
function casar(nome, itens){
  const lembrado=lsMapa()[norm(nome)]; if (lembrado && itens.some(i=>i.id===lembrado)) return lembrado;
  const tn=tokens(nome); let melhor='', nota=0;
  for (const i of itens){ const ti=tokens(i.nome); if(!ti.length) continue; const com=ti.filter(t=>tn.some(x=>x===t||x.startsWith(t)||t.startsWith(x))).length; const sc=com/ti.length; if (sc>nota){ nota=sc; melhor=i.id; } }
  return nota>=0.5? melhor : '';
}
function Nota({irPara}){
  const g=ehGestao(); const ativos=C.d.itens.filter(i=>i.ativo);
  const [txt,setTxt]=useState(''); const [n,setN]=useState(null); const [busy,setBusy]=useState(false);
  function ler(){ const r=lerNota(txt); if(!r) return toast('Não reconheci a nota. Cole o texto que a Skill gerou.','erro');
    setN({...r, linhas:r.itens.map(i=>{ const id=casar(i.nome,ativos); return {...i, incluir:true, item_id: id || (g?'novo':''), qtdE:qtdF(i.qtd), valorE:i.valor==null?'':String(i.valor).replace('.',','), unidadeNova:(UNIDADES.find(u=>norm(u)===norm(i.unidade))||'un'), nomeNovo:i.nome.charAt(0)+i.nome.slice(1).toLowerCase()}; })}); }
  const upL=(k,campo)=>e=>setN({...n, linhas:n.linhas.map((l,j)=>j===k?{...l,[campo]: e.target.type==='checkbox'?e.target.checked:e.target.value}:l)});
  const sel=n? n.linhas.filter(l=>l.incluir) : [];
  const pend=sel.filter(l=>!l.item_id || !(parseNum(l.qtdE)>0) || (l.item_id==='novo' && !(l.nomeNovo||'').trim())).length;
  const total=sel.reduce((s,l)=>s+(parseNum(l.valorE)||0),0);
  async function lancar(){ setBusy(true);
    try{
      const itens=sel.map(l=>({...(l.item_id==='novo'?{novo:{nome:(l.nomeNovo||l.nome).trim(), unidade:l.unidadeNova}}:{item_id:l.item_id}), qtd:parseNum(l.qtdE), custo_total:l.valorE===''?null:parseNum(l.valorE), validade:l.validade||null}));
      const r=await api('cozinha/nota',{fornecedor:n.fornecedor, numero:n.numero, data:n.data, itens}); aplicar(r);
      const mapa=lsMapa(); sel.forEach(l=>{ if(l.item_id && l.item_id!=='novo') mapa[norm(l.nome)]=l.item_id; else { const novo=r.itens.find(i=>i.nome===(l.nomeNovo||l.nome).trim()); if(novo) mapa[norm(l.nome)]=novo.id; } }); lsSet('nm-coz-nota-mapa',JSON.stringify(mapa));
      toast(r.lancados+' entrada(s) lançada(s).'); setN(null); setTxt(''); irPara('movimentos');
    }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  if (!n) return html`<div>
    <div class="pagehead"><div><h1>Lançar nota fiscal</h1><p class="sub">Foto da nota → Skill do Claude → cole aqui, confira e lance tudo de uma vez.</p></div></div>
    <div class="card pad stack gap12" style="max-width:760px">
      <ol class="small ink2" style="margin:0 0 0 18px;line-height:1.7"><li>No Claude, abra a Skill <b>Nota fiscal Nova Meta</b> e mande a foto da nota.</li><li>Copie o bloco que ela devolver.</li><li>Cole abaixo e toque em <b>Ler nota</b>.</li></ol>
      <textarea style="min-height:200px;font-family:var(--f-mono);font-size:12.5px" value=${txt} onInput=${e=>setTxt(e.target.value)} placeholder='{"fornecedor":"…","numero":"…","data":"2026-12-15","itens":[{"nome":"Arroz 5kg","qtd":4,"unidade":"pct","valor_total":119.6,"validade":null}]}'></textarea>
      <div class="row"><button class="btn pri right" disabled=${!txt.trim()} onClick=${ler}>${I('file')} Ler nota</button></div>
    </div>
  </div>`;
  return html`<div>
    <div class="pagehead"><div><h1>Conferir nota</h1><p class="sub">${n.linhas.length} item(ns) lido(s). Confira item do estoque, quantidade (na unidade do estoque) e validade.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>setN(null)}>${I('left')} Voltar</button></div></div>
    <div class="card pad" style="margin-bottom:14px"><div class="frow">
      <${Fld} label="Fornecedor"><input value=${n.fornecedor} onInput=${e=>setN({...n,fornecedor:e.target.value})}/><//>
      <${Fld} label="Número da nota"><input value=${n.numero} onInput=${e=>setN({...n,numero:e.target.value})}/><//>
      <${Fld} label="Data"><input type="date" value=${n.data} onInput=${e=>setN({...n,data:e.target.value})}/><//>
    </div></div>
    <div class="stack gap8">${n.linhas.map((l,k)=>{ const it=ativos.find(i=>i.id===l.item_id); return html`<div class=${'card pad nota-l'+(l.incluir?'':' off')}>
      <label class="check nota-n"><input type="checkbox" checked=${l.incluir} onChange=${upL(k,'incluir')}/><span><b>${l.nome}</b><span class="small muted"> · nota: ${qtdF(l.qtd)} ${l.unidade}${l.valor!=null?' · '+brl(l.valor):''}</span></span></label>
      ${l.incluir?html`<div class="frow">
        <${Fld} label="Item do estoque"><select value=${l.item_id} onChange=${upL(k,'item_id')} class=${l.item_id?'':'falta'}><option value="">Escolha…</option>${g?html`<option value="novo">+ Cadastrar "${l.nome}"</option>`:null}${ativos.map(i=>html`<option value=${i.id}>${i.nome} (${i.unidade})</option>`)}</select><//>
        ${l.item_id==='novo'?html`<${Fld} label="Nome do item novo"><input value=${l.nomeNovo} onInput=${upL(k,'nomeNovo')}/><//><${Fld} label="Unidade"><select value=${l.unidadeNova} onChange=${upL(k,'unidadeNova')}>${UNIDADES.map(u=>html`<option value=${u}>${u}</option>`)}</select><//>`:null}
        <${Fld} label=${'Quantidade'+(it?' ('+it.unidade+')':'')}><input inputmode="decimal" class="num" value=${l.qtdE} onInput=${upL(k,'qtdE')}/><//>
        <${Fld} label="Valor total"><input inputmode="decimal" class="num" value=${l.valorE} onInput=${upL(k,'valorE')} placeholder="R$"/><//>
        <${Fld} label="Validade"><input type="date" value=${l.validade} onInput=${upL(k,'validade')}/><//>
      </div>`:null}
    </div>`; })}</div>
    <div class="nota-rodape"><span class="grow small">${sel.length} de ${n.linhas.length} itens · ${brl(total)}${pend?html` · <b style="color:var(--bad)">${pend} a completar</b>`:''}</span>
      <button class="btn pri" disabled=${busy||!sel.length||pend} onClick=${lancar}>${busy?'Lançando…':'Lançar '+sel.length+' entrada(s)'}</button></div>
  </div>`;
}

function App(){
  const [st, , mesclar] = useCarga('cozinha/carregar');
  const [view,setView]=useState(lsGet('nm-coz-view')||'estoque');
  const [lanc,setLanc]=useState(null); const [item,setItem]=useState(null);
  C.d=st.d; C.set=mesclar;
  if (!st.ok) return html`<${Carregando} t="Carregando o estoque…"/>`;
  if (st.erro) return html`<${SemAcesso} sistema="Cozinha" msg=${st.erro.message}/>`;
  const d=st.d;
  const baixo=d.itens.filter(i=>i.ativo&&i.minimo>0&&i.saldo<i.minimo).length;
  const venc=d.lotes.filter(l=>l.validade&&l.validade<=addDias(d.hoje,d.dias_validade)).length;
  const nav=[{items:[
    {id:'estoque', label:'Estoque', icon:'estoque'},
    {id:'validades', label:'Validades', icon:'prazos', bdg:venc||null, bk:'warn'},
    {id:'compras', label:'Lista de compras', icon:'compras', bdg:baixo||null},
    ...(lanca()?[{id:'nota', label:'Lançar nota fiscal', icon:'file'}]:[]),
    {id:'movimentos', label:'Movimentos', icon:'historico'},
    ...(ehGestao()?[{id:'itens', label:'Itens', icon:'lista'}]:[]),
  ]}];
  const ir=v=>{ setView(v); lsSet('nm-coz-view',v); };
  const lancar=(tipo,itemId)=>{ setItem(null); setLanc({tipo,item:itemId}); };
  const V={estoque:Estoque, validades:Validades, compras:Compras, movimentos:Movimentos, itens:ehGestao()?Itens:Estoque, nota:lanca()?Nota:Estoque}[view]||Estoque;
  return html`<${Shell} sistema="Cozinha" nav=${nav} atual=${view} ir=${ir} quem=${d.eu.nome} papel=${PAPEL[d.eu.papel]}>
    <${V} key=${view} lancar=${lancar} abrir=${setItem} irPara=${ir}/>
    ${item?html`<${DetalheItem} id=${item} fechar=${()=>setItem(null)} lancar=${lancar}/>`:null}
    ${lanc?html`<${Lancar} tipo=${lanc.tipo} item=${lanc.item} fechar=${()=>setLanc(null)}/>`:null}
  <//>`;
}
render(html`<${App}/>`, document.getElementById('app'));
