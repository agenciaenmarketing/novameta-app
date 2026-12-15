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
