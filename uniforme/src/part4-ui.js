/* ================= HISTÓRICO ================= */
function VendaEditor({v, onClose}){
  const {data, calc}=CTX;
  const [f,setF]=useState(()=>({...clone(v), desconto:fmtIn(v.desconto||0), pagamentos:clone(v.pagamentos||[]).map(p=>({...p,valor:fmtIn(p.valor)})), itens:clone(v.itens||[]).map(i=>({...i,preco:fmtIn(i.preco)}))}));
  const [conf,setConf]=useState(false); const [motivo,setMotivo]=useState(''); const [busy,setBusy]=useState(false); const [trocaAluno,setTrocaAluno]=useState(false); const [troca,setTroca]=useState(null); const [excV,setExcV]=useState(false);
  function confirmarTroca(it,n){ const now=agoraISO(); setF(x=>({...x,itens:[...x.itens.map(i=>i.id===it.id?{...i,status:'trocado',trocadoEm:now}:i),{id:uid(),...n,preco:fmtIn(n.preco),qtd:it.qtd,status:n.tipo==='pronta'?'entregue':'aguardando',chegouEm:null,entregueEm:n.tipo==='pronta'?now:null,trocaDe:it.id}]})); setTroca(null); toast('Troca montada. Confira e salve.'); }
  const up=p=>setF(x=>({...x,...p}));
  const upIt=(id,p)=>setF(x=>({...x,itens:x.itens.map(i=>i.id===id?{...i,...p}:i)}));
  const upPg=(id,p)=>setF(x=>({...x,pagamentos:x.pagamentos.map(i=>i.id===id?{...i,...p}:i)}));
  const prods=data.produtos.slice().sort(byNome);
  const norm2=x=>({...x, desconto:r2(parseNum(x.desconto)), itens:x.itens.map(i=>({...i,qtd:Math.max(1,parseInt(i.qtd)||1),preco:r2(parseNum(i.preco))})), pagamentos:x.pagamentos.map(p=>({...p,valor:r2(parseNum(p.valor))})).filter(p=>p.valor>0||(p.estorno&&p.valor<0))});
  const nf=norm2(f);
  const neg=useMemo(()=>{ const m=new Map(); const add=(it,s)=>{ if(consome(it)){ const k=sku(it.produtoId,it.tamanho); m.set(k,(m.get(k)||0)+s*it.qtd); } };
    if(!v.cancelada) (v.itens||[]).forEach(it=>add(it,1)); if(!nf.cancelada) nf.itens.forEach(it=>add(it,-1));
    const out=[]; for (const [k,d] of m){ if (d<0 && (calc.est.get(k)||ZERO).livre+d<0){ const [pid,t]=k.split('|'); out.push((calc.prodMap.get(pid)?.nome||'Produto')+' '+tamLabel(t)); } } return out; },[f]);
  function setProd(it,pid){ const p=calc.prodMap.get(pid); const t=tamanhosDe(p)[0]; upIt(it.id,{produtoId:pid,nome:p?.nome||'',categoria:p?.categoria||'',tamanho:t?.tam||'',preco:fmtIn(t?.preco??0),custo:t?.custo??null}); }
  function setTamanho(it,t){ const p=calc.prodMap.get(it.produtoId); upIt(it.id,{tamanho:t,preco:fmtIn(precoDe(p,t)??parseNum(it.preco)),custo:custoDe(p,t)}); }
  function setStatus(it,st){ const now=agoraISO(); const p={status:st}; if(st==='aguardando'){ p.chegouEm=null; p.entregueEm=null; } if(st==='chegou'){ p.chegouEm=it.chegouEm||now; p.entregueEm=null; } if(st==='entregue'){ p.entregueEm=it.entregueEm||now; if(it.tipo==='encomenda') p.chegouEm=it.chegouEm||now; } upIt(it.id,p); }
  function setTipo(it,tipo){ upIt(it.id,{tipo}); setStatus({...it,tipo}, tipo==='pronta'?'entregue':'aguardando'); }
  function addItem(){ const p=prods[0]; if(!p) return; const t=tamanhosDe(p)[0]; setF(x=>({...x,itens:[...x.itens,{id:uid(),produtoId:p.id,nome:p.nome,categoria:p.categoria||'',tamanho:t?.tam||'',qtd:1,preco:fmtIn(t?.preco||0),custo:t?.custo??null,tipo:'pronta',status:'entregue',chegouEm:null,entregueEm:agoraISO()}]})); }
  function addPg(){ setF(x=>({...x,pagamentos:[...x.pagamentos,{id:uid(),valor:fmtIn(saldoV(norm2(x)).toFixed(2)),forma:'PIX',parcelas:1,data:hoje(),em:agoraISO(),por:S.me.id||null}]})); }
  function setDia(k){ if(!k) return; const d=new Date(f.data); const [y,m,dd]=k.split('-').map(Number); d.setFullYear(y,m-1,dd); up({data:d.toISOString()}); }
  function resumoMud(){ const a=[]; const J=JSON.stringify;
    if (J(v.itens)!==J(nf.itens)) a.push('itens'); if (J(v.pagamentos||[])!==J(nf.pagamentos)) a.push('pagamentos'); if ((+v.desconto||0)!==nf.desconto) a.push('desconto');
    if (J(v.aluno)!==J(nf.aluno)) a.push('aluno'); if (v.data!==nf.data) a.push('data'); if ((v.obs||'')!==(nf.obs||'')) a.push('observação'); if ((v.canal||'')!==(nf.canal||'')) a.push('canal');
    return a.length? 'Editado: '+a.join(', ') : 'Salvo sem alterações'; }
  async function gravar(extra={}, msg){
    setBusy(true); const now=agoraISO(); const o={...nf,...extra}; const acao=msg||resumoMud();
    const body={...o, atualizadoEm:now, log:[...(v.log||[]),{em:now,por:S.me.id||null,acao}]}; delete body.id;
    const ok=await salvar(()=>dbSet('vendas',v.id,body),'Venda atualizada'); setBusy(false); if(ok) onClose();
  }
  if (!nf.itens.length && !v.cancelada){}
  return html`<${Modal} wide title=${'Venda nº '+nVenda(v.numero)} onClose=${onClose} footer=${html`
      ${CTX.admin ? html`<button class="btn danger" onClick=${()=>setExcV(true)}>${I('trash','ic sm')} Excluir</button>` : null}
      ${!v.cancelada ? html`<button class="btn danger" style="margin-right:auto" onClick=${()=>setConf(true)}>Cancelar venda</button>` : html`<button class="btn ok" style="margin-right:auto" onClick=${()=>gravar({cancelada:false,canceladaEm:null,motivoCancelamento:null},'Venda reativada')}>Reativar venda</button>`}
      <button class="btn" onClick=${()=>reciboPDF(nf.cancelada?nf:{...nf,id:v.id})}>${I('download')} Recibo PDF</button>
      <button class="btn" onClick=${onClose}>Fechar</button>
      <button class="btn pri" disabled=${busy} onClick=${()=>gravar()}>Salvar alterações</button>`}>
    ${excV ? html`<${MotivoModal} titulo="Excluir venda definitivamente" texto="A venda some do sistema (relatórios, estoque e caixa). Use só para lançamentos errados ou duplicados. Para desistência do responsável, prefira Cancelar." okLabel="Excluir venda" onClose=${()=>setExcV(false)} onOk=${async m=>{ if(await excluirVendaForcado(v,m)) onClose(); }}/>` : null}
    ${conf ? html`<${Confirm} msg="Cancelar esta venda? As peças voltam para o estoque e ela sai dos relatórios." ok=${()=>{ auditar('Venda cancelada','Venda nº '+nVenda(v.numero)+' · '+(v.aluno?.nome||''),motivo||'sem motivo informado',null); gravar({cancelada:true,canceladaEm:agoraISO(),motivoCancelamento:motivo},'Venda cancelada'+(motivo?': '+motivo:'')); }} cancel=${()=>setConf(false)} okLabel="Cancelar venda"><input id="ve-motivo" class="sm" style="max-width:220px" placeholder="Motivo (opcional)" value=${motivo} onInput=${e=>setMotivo(e.target.value)}/><//>` : null}
    ${v.cancelada ? html`<div class="banner warn">Venda cancelada em ${fData(v.canceladaEm)}${v.motivoCancelamento?': '+v.motivoCancelamento:''}.</div>` : null}
    <div class="frow">
      <div class="fld"><label for="ve-data">Data da venda</label><input id="ve-data" type="date" value=${dayKey(f.data)} onInput=${e=>setDia(e.target.value)}/></div>
      <div class="fld"><label for="ve-canal">Canal</label><select id="ve-canal" value=${f.canal||'Presencial'} onChange=${e=>up({canal:e.target.value})}>${CANAIS.map(c=>html`<option value=${c}>${c}</option>`)}</select></div>
      <div class="fld"><span class="lbl">Atendimento</span><div style="padding:8px 0">${nomeUsuario(v.vendedorId)}</div></div>
    </div>
    <div class="card pad stack gap8">
      <div class="row gap8"><b>Aluno</b><button class="btn ghost sm right" onClick=${()=>setTrocaAluno(t=>!t)}>${trocaAluno?'Manter aluno':'Trocar aluno'}</button></div>
      ${trocaAluno ? html`<${AlunoPicker} onPick=${a=>{ if(a.novo) return toast('Cadastre o aluno em Alunos antes.','aviso'); up({alunoId:a.id,aluno:{nome:a.nome,serie:a.serie||'',turma:a.turma||'',responsavel:a.responsavel||'',telefone:a.telefone||''}}); setTrocaAluno(false); }}/>` : null}
      <div class="frow">
        <div class="fld"><label for="ve-an">Nome</label><input id="ve-an" value=${f.aluno?.nome||''} onInput=${e=>up({aluno:{...f.aluno,nome:e.target.value}})}/></div>
        <div class="fld"><label for="ve-as">Série</label><input id="ve-as" value=${f.aluno?.serie||''} onInput=${e=>up({aluno:{...f.aluno,serie:e.target.value}})}/></div>
        <div class="fld"><label for="ve-ar">Responsável</label><input id="ve-ar" value=${f.aluno?.responsavel||''} onInput=${e=>up({aluno:{...f.aluno,responsavel:e.target.value}})}/></div>
        <div class="fld"><label for="ve-at">Telefone</label><input id="ve-at" value=${f.aluno?.telefone||''} onInput=${e=>up({aluno:{...f.aluno,telefone:e.target.value}})}/></div>
      </div>
    </div>
    <div class="stack gap8">
      <div class="row"><b>Itens</b><button class="btn sm right" onClick=${addItem}>${I('plus','ic sm')} Adicionar item</button></div>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Produto</th><th>Tam.</th><th class="n">Qtd</th><th class="n">Preço</th><th>Tipo</th><th>Situação</th><th></th></tr></thead>
        <tbody>${f.itens.map(it=>{ const p=calc.prodMap.get(it.produtoId); const tams=tamanhosDe(p); return html`<tr key=${it.id} class=${it.status==='cancelado'?'dim':''}>
          <td><select class="sm" style="min-width:180px" value=${it.produtoId} onChange=${e=>setProd(it,e.target.value)}>${!p?html`<option value=${it.produtoId}>${it.nome}</option>`:null}${prods.map(x=>html`<option value=${x.id}>${x.nome}</option>`)}</select></td>
          <td><select class="sm" value=${it.tamanho} onChange=${e=>setTamanho(it,e.target.value)}>${!tams.some(t=>t.tam===it.tamanho)?html`<option value=${it.tamanho}>${tamLabel(it.tamanho)}</option>`:null}${tams.map(t=>html`<option value=${t.tam}>${tamLabel(t.tam)}</option>`)}</select></td>
          <td class="n"><input type="number" min="1" class="sm num" style="width:62px" value=${it.qtd} onInput=${e=>upIt(it.id,{qtd:e.target.value})}/></td>
          <td class="n"><input class="sm num" inputmode="decimal" style="width:88px" value=${it.preco} onInput=${e=>upIt(it.id,{preco:e.target.value})}/></td>
          <td><select class="sm" value=${it.tipo} onChange=${e=>setTipo(it,e.target.value)}><option value="pronta">Pronta entrega</option><option value="encomenda">Encomenda</option></select></td>
          <td>${it.status==='trocado'?Pill(['Trocado','muted']):html`<select class="sm" value=${it.status} onChange=${e=>setStatus(it,e.target.value)}>${(it.tipo==='pronta'?[['entregue','Entregue'],['cancelado','Cancelado']]:[['aguardando','Aguardando fornecedor'],['chegou','Pronto p/ retirada'],['entregue','Entregue'],['cancelado','Cancelado']]).map(([k,l])=>html`<option value=${k}>${l}</option>`)}</select>`}</td>
          <td class="acts nowrap">${it.status==='entregue'?html`<button class="btn sm ghost" onClick=${()=>setTroca(it)}>Trocar</button>`:null}<button class="icon-btn" aria-label="Remover item" onClick=${()=>setF(x=>({...x,itens:x.itens.filter(i=>i.id!==it.id)}))}>${I('trash','ic sm')}</button></td></tr>`; })}</tbody></table></div>
      ${troca ? html`<${TrocaModal} it=${troca} onClose=${()=>setTroca(null)} onOk=${n=>confirmarTroca(troca,n)}/>` : null}
      ${!v.cancelada ? html`<div class="row gap16 wrap small"><span class="row gap6"><b>SophiA:</b> <${SophiaCheck} v=${v}/></span>${v.envio?html`<span class="row gap6"><b>Envio:</b> <${EnvioCheck} v=${v}/></span>`:null}</div>` : null}
      ${neg.length ? html`<div class="banner warn">${I('alerta')} <span>O estoque livre ficará negativo para: ${neg.join(', ')}. Confira antes de salvar.</span></div>` : null}
    </div>
    <div class="grid2">
      <div class="stack gap8">
        <div class="row"><b>Pagamentos</b><button class="btn sm right" onClick=${addPg}>${I('plus','ic sm')} Registrar pagamento</button></div>
        ${!f.pagamentos.length ? html`<p class="small muted">Nenhum pagamento registrado.</p>` : f.pagamentos.map(p=>html`<div class="row gap6 wrap" key=${p.id}>
          <input type="date" class="sm inline-input" value=${dayKey(p.data)} onInput=${e=>upPg(p.id,{data:e.target.value})}/>
          <select class="sm inline-input" value=${p.forma} onChange=${e=>upPg(p.id,{forma:e.target.value})}>${FORMAS.map(x=>html`<option value=${x}>${x}</option>`)}</select>
          <input class="sm num" style="width:96px" inputmode="decimal" value=${p.valor} onInput=${e=>upPg(p.id,{valor:e.target.value})}/>
          <button class="icon-btn" aria-label="Remover pagamento" onClick=${()=>setF(x=>({...x,pagamentos:x.pagamentos.filter(i=>i.id!==p.id)}))}>${I('trash','ic sm')}</button></div>`)}
        <div class="fld"><label for="ve-obs">Observação</label><input id="ve-obs" value=${f.obs||''} onInput=${e=>up({obs:e.target.value})}/></div>
      </div>
      <div class="totals card" style="border-radius:var(--r)">
        <div class="tr"><span>Subtotal</span><span>${brl(subV(nf))}</span></div>
        <div class="tr"><span>Desconto</span><input class="sm num" style="width:96px" inputmode="decimal" value=${f.desconto} onInput=${e=>up({desconto:e.target.value})}/></div>
        <div class="tr big"><span>Total</span><span>${brl(totV(nf))}</span></div>
        <div class="tr"><span>Pago</span><span>${brl(pagoV(nf))}</span></div>
        <div class="tr b"><span>Saldo</span><span style=${saldoV(nf)>0?'color:var(--bad)':''}>${brl(saldoV(nf))}</span></div>
      </div>
    </div>
    ${(v.log||[]).length ? html`<div class="stack gap6"><b>Registro de alterações</b><div class="log">${v.log.slice().reverse().map(l=>html`<div>${fDataHora(l.em)} · ${nomeUsuario(l.por)} · ${l.acao}</div>`)}</div></div>` : null}
  <//>`;
}
function ViewHistorico(){
  const {data, params}=CTX;
  const [q,setQ]=useState(''); const [per,setPer]=useState(params.per||'90'); const [fp,setFp]=useState(params.pag||'todos'); const [canc,setCanc]=useState(false); const [ed,setEd]=useState(null); const [lim,setLim]=useState(100);
  const H=hoje(); const desde = per==='mes'? H.slice(0,7)+'-01' : per==='ano'? H.slice(0,4)+'-01-01' : per==='tudo'? '' : addDias(H,-(+per));
  const nq=norm(q);
  const vs=data.vendas.filter(v=>(canc||!v.cancelada)&&(!desde||dayKey(v.data)>=desde))
    .filter(v=>fp==='todos'?true: fp==='pendentes'? saldoV(v)>0 : fp==='pagos'? (!v.cancelada&&saldoV(v)<=0) : ativos(v).some(i=>i.tipo==='encomenda'))
    .filter(v=>!nq||norm(v.aluno?.nome).includes(nq)||norm(v.aluno?.responsavel).includes(nq)||String(v.numero)===q.trim()||nVenda(v.numero).includes(q.trim())||norm(v.aluno?.serie).includes(nq))
    .sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const vEd=ed? data.vendas.find(x=>x.id===ed) : null;
  return html`<div>
    <div class="pagehead"><div><h1>Histórico de vendas</h1><p class="sub">Abra uma venda para corrigir itens, tamanhos, preços, pagamentos ou cancelar. O estoque se ajusta sozinho e cada mudança fica registrada.</p></div></div>
    ${vEd ? html`<${VendaEditor} key=${vEd.id} v=${vEd} onClose=${()=>setEd(null)}/>` : null}
    <div class="row gap8 wrap">
      <${SearchBox} id="hist-busca" value=${q} onInput=${setQ} placeholder="Buscar aluno, responsável, série ou nº"/>
      <select id="hist-per" class="inline-input" value=${per} onChange=${e=>setPer(e.target.value)}><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="mes">Este mês</option><option value="ano">Este ano</option><option value="tudo">Tudo</option></select>
      <div class="seg">${[['todos','Todas'],['pendentes','A receber'],['pagos','Pagas'],['enc','Com encomenda']].map(([k,l])=>html`<button class=${fp===k?'on':''} onClick=${()=>setFp(k)}>${l}</button>`)}</div>
      <label class="check small"><input type="checkbox" checked=${canc} onChange=${e=>setCanc(e.target.checked)}/> Mostrar canceladas</label>
    </div>
    ${(()=>{ const H=hoje(); const pg=[]; data.vendas.forEach(v=>{ if(!v.cancelada) (v.pagamentos||[]).forEach(p=>{ if(dayKey(p.data)===H) pg.push(p); }); }); const fm=new Map(); pg.forEach(p=>fm.set(p.forma,(fm.get(p.forma)||0)+(+p.valor||0)));
      return html`<div class="card pad row gap16 wrap sect" style="margin-bottom:6px"><b>Caixa de hoje: ${brl(soma(pg,p=>p.valor))}</b>${[...fm.entries()].map(([k,v])=>html`<span class="small ink2">${k}: <b>${brl(v)}</b></span>`)}${!pg.length?html`<span class="small muted">Nenhum recebimento hoje.</span>`:null}</div>`; })()}
    <p class="small muted" style="margin:10px 0">${num(vs.length)} venda(s) · ${brl(soma(vs.filter(v=>!v.cancelada),v=>totV(v)))} · a receber ${brl(soma(vs,v=>saldoV(v)))}</p>
    ${!vs.length ? html`<${Empty} t="Nenhuma venda encontrada">Ajuste o período ou a busca.<//>` : html`<div class="tblwrap"><table class="tbl cards">
      <thead><tr><th>Nº</th><th>Data</th><th>Aluno</th><th>Itens</th><th class="n">Total</th><th>Pagamento</th><th>Situação</th><th>Atendimento</th></tr></thead>
      <tbody>${vs.slice(0,lim).map(v=>html`<tr class=${'click'+(v.cancelada?' dim':'')} key=${v.id} onClick=${()=>setEd(v.id)} tabindex="0" onKeyDown=${e=>e.key==='Enter'&&setEd(v.id)}>
        <td class="tagnum" data-l="Nº">${nVenda(v.numero)}</td><td class="nowrap" data-l="Data">${fData(v.data)}<span class="sub">${fHora(v.data)}</span></td>
        <td class="c-tit"><b>${v.aluno?.nome}</b><span class="sub">${[v.aluno?.serie,v.aluno?.turma].filter(Boolean).join(' · ')}</span></td>
        <td class="small" data-l="Itens" style="max-width:280px">${resumoItens(v,2)}</td>
        <td class="n b" data-l="Total">${brl(totV(v))}</td><td data-l="Pagamento">${Pill(pagInfo(v))}</td><td data-l="Situação">${Pill(situacaoVenda(v))}</td><td class="small ink2" data-l="Atendimento">${nomeUsuario(v.vendedorId)}</td></tr>`)}</tbody></table></div>
      ${vs.length>lim ? html`<div class="row" style="justify-content:center;margin-top:12px"><button class="btn" onClick=${()=>setLim(l=>l+200)}>Mostrar mais</button></div>` : null}`}
  </div>`;
}

/* ================= ESTOQUE ================= */
function AjusteModal({onClose}){
  const {data, calc}=CTX; const prods=data.produtos.filter(p=>p.ativo!==false).sort(byNome);
  const [pid,setPid]=useState(prods[0]?.id||''); const p=calc.prodMap.get(pid); const tams=tamanhosDe(p);
  const [tam,setTam]=useState(tams[0]?.tam||''); const [dir,setDir]=useState(1); const [q,setQ]=useState('1'); const [mot,setMot]=useState(MOTIVOS_AJUSTE[0]); const [obs,setObs]=useState(''); const [busy,setBusy]=useState(false);
  useEffect(()=>{ const t=tamanhosDe(calc.prodMap.get(pid))[0]; setTam(t?.tam||''); },[pid]);
  const atual=(calc.est.get(sku(pid,tam))||ZERO).livre;
  async function ok(){
    const n=parseInt(q)||0; if(!pid||!tam||n<=0) return toast('Informe produto, tamanho e quantidade.','erro');
    setBusy(true); const id=uid(); const now=agoraISO();
    const r=await salvar(()=>dbSet('ajustes',id,{data:hoje(),criadoEm:now,motivo:mot,obs,itens:[{produtoId:pid,tamanho:tam,delta:dir*n}],por:S.me.id||null}),'Estoque ajustado');
    if (r && dir>0){ await aguardar(()=>S.data.ajustes.some(a=>a.id===id)); const lib=await alocarEncomendas(); if(lib.length) toast(`${soma(lib,x=>x.ids.length)} encomenda(s) separada(s) para retirada`); }
    setBusy(false); if(r) onClose();
  }
  return html`<${Modal} title="Ajuste de estoque" onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${ok}>Salvar ajuste</button>`}>
    <div class="seg"><button class=${dir>0?'on':''} onClick=${()=>setDir(1)}>Entrada (+)</button><button class=${dir<0?'on':''} onClick=${()=>setDir(-1)}>Saída (−)</button></div>
    <div class="frow">
      <div class="fld" style="grid-column:span 2"><label for="aj-prod">Produto</label><select id="aj-prod" value=${pid} onChange=${e=>setPid(e.target.value)}>${prods.map(x=>html`<option value=${x.id}>${x.nome}</option>`)}</select></div>
      <div class="fld"><label for="aj-tam">Tamanho</label><select id="aj-tam" value=${tam} onChange=${e=>setTam(e.target.value)}>${tams.map(t=>html`<option value=${t.tam}>${tamLabel(t.tam)}</option>`)}</select></div>
      <div class="fld"><label for="aj-q">Quantidade</label><input id="aj-q" type="number" min="1" value=${q} onInput=${e=>setQ(e.target.value)}/></div>
    </div>
    <div class="frow">
      <div class="fld"><label for="aj-mot">Motivo</label><select id="aj-mot" value=${mot} onChange=${e=>setMot(e.target.value)}>${MOTIVOS_AJUSTE.map(m=>html`<option value=${m}>${m}</option>`)}</select></div>
      <div class="fld"><label for="aj-obs">Observação</label><input id="aj-obs" value=${obs} onInput=${e=>setObs(e.target.value)}/></div>
    </div>
    <p class="note">Estoque livre atual: <b>${atual}</b> → depois do ajuste: <b>${atual+dir*(parseInt(q)||0)}</b></p>
  <//>`;
}
function ViewEstoque(){
  const {data, calc, params}=CTX; const cfg=data.config;
  const [q,setQ]=useState(''); const [cat,setCat]=useState(''); const [forn,setForn]=useState(''); const [baixo,setBaixo]=useState(false);
  const [cont,setCont]=useState(null); const [aj,setAj]=useState(!!params.ajuste); const [busy,setBusy]=useState(false); const [confDel,setConfDel]=useState(null); const [sit,setSit]=useState(params.sit||null); const [mins,setMins]=useState(null);
  async function importarCont(e){ const fl=e.target.files[0]; e.target.value=''; if(!fl) return; try{ const r=await lerContagem(fl); if(!r.n) return toast('Nenhuma quantidade preenchida na coluna Contado.','aviso'); const c={}; data.produtos.forEach(p=>tamanhosDe(p).forEach(t=>{ c[sku(p.id,t.tam)]=String((calc.est.get(sku(p.id,t.tam))||ZERO).livre); })); setCont({...c,...r.out}); toast(`${r.n} tamanhos lidos da planilha${r.miss?' · '+r.miss+' não reconhecidos':''}. Confira e salve a contagem.`); }catch(er){ toast('Não consegui ler a planilha.','erro'); } }
  const prods=data.produtos.filter(p=>p.ativo!==false).filter(p=>(!cat||p.categoria===cat)&&(!forn||p.fornecedorId===forn)&&(!q||norm(p.nome).includes(norm(q))))
    .filter(p=>!baixo||tamanhosDe(p).some(t=>(calc.est.get(sku(p.id,t.tam))||ZERO).livre<minDe(p,cfg,t.tam))).sort(byNome);
  const todosT=[...new Set(prods.flatMap(p=>tamanhosDe(p).map(x=>x.tam)))]; const cols=[...ORDEM_TAM.filter(t=>todosT.includes(t)),...todosT.filter(t=>!ORDEM_TAM.includes(t))];
  const cats=[...new Set(data.produtos.map(p=>p.categoria).filter(Boolean))].sort();
  let pecas=0, valor=0; for (const p of data.produtos){ if(p.ativo===false) continue; for (const t of tamanhosDe(p)){ const l=Math.max(0,(calc.est.get(sku(p.id,t.tam))||ZERO).livre); pecas+=l; valor+=l*t.preco; } }
  const reservadas=soma([...calc.est.values()],o=>o.res);
  async function salvarCont(){
    const itens=[]; for (const [k,val] of Object.entries(cont)){ if(val===''||val===null) continue; const n=parseInt(val); if(isNaN(n)) continue; const cur=(calc.est.get(k)||ZERO).livre; if(n!==cur){ const [pid,t]=k.split('|'); itens.push({produtoId:pid,tamanho:t,delta:n-cur}); } }
    if (!itens.length){ setCont(null); return toast('Nenhuma diferença encontrada na contagem.'); }
    setBusy(true); const id=uid();
    const ok=await salvar(()=>dbSet('ajustes',id,{data:hoje(),criadoEm:agoraISO(),motivo:'Contagem de inventário',obs:`${itens.length} tamanho(s) corrigido(s)`,itens,por:S.me.id||null}),'Contagem salva');
    if (ok){ await aguardar(()=>S.data.ajustes.some(a=>a.id===id)); const lib=await alocarEncomendas(); if(lib.length) toast(`${soma(lib,x=>x.ids.length)} encomenda(s) separada(s) para retirada`); setCont(null); }
    setBusy(false);
  }
  function abrirMins(){ const m={}; data.produtos.filter(p=>p.ativo!==false).forEach(p=>tamanhosDe(p).forEach(t=>{ const v=p.minimos?.[t.tam]; m[sku(p.id,t.tam)]= vazio(v)? '' : String(v); })); setMins(m); }
  async function salvarMins(){
    const por=new Map(); for (const [k,val] of Object.entries(mins)){ const [pid,t]=k.split('|'); if(!por.has(pid)) por.set(pid,{}); const n=parseInt(val); if(!isNaN(n)&&n>=0) por.get(pid)[t]=n; }
    const mud=[]; for (const [pid,m] of por){ const p=calc.prodMap.get(pid); if(!p) continue; const ant=JSON.stringify(Object.fromEntries(Object.entries(p.minimos||{}).filter(([,v])=>!vazio(v)).sort())); if(ant!==JSON.stringify(Object.fromEntries(Object.entries(m).sort()))) mud.push([pid,m]); }
    if (!mud.length){ setMins(null); return toast('Nenhum mínimo mudou.'); }
    setBusy(true); let ok=true; for (const [pid,m] of mud){ const r=await salvar(()=>dbUpdate('produtos',pid,{minimos:m,atualizadoEm:agoraISO()}),null); if(!r) ok=false; }
    setBusy(false); if(ok){ toast(`Mínimos salvos em ${mud.length} peça(s)`); setMins(null); }
  }
  const linhaMin=(p,v)=>{ const m={...mins}; tamanhosDe(p).forEach(t=>{ m[sku(p.id,t.tam)]=v; }); setMins(m); };
  const ajustes=data.ajustes.slice().sort((a,b)=>(b.criadoEm||'').localeCompare(a.criadoEm||'')).slice(0,10);
  return html`<div>
    <div class="pagehead"><div><h1>Estoque</h1><p class="sub">Calculado a partir das entradas dos fornecedores, vendas, encomendas separadas e ajustes. Nada é digitado à mão, exceto contagens e ajustes.</p></div>
      <div class="acts">${mins ? html`<button class="btn" onClick=${()=>setMins(null)}>Descartar</button><button class="btn pri" disabled=${busy} onClick=${salvarMins}>Salvar mínimos</button>` : cont ? html`<button class="btn" onClick=${()=>setCont(null)}>Descartar contagem</button><button class="btn pri" disabled=${busy} onClick=${salvarCont}>Salvar contagem</button>` : html`<button class="btn" onClick=${abrirMins}>Estoque mínimo</button><button class="btn" onClick=${()=>setAj(true)}>Ajuste / entrada avulsa</button><button class="btn pri" onClick=${()=>{ const c={}; prods.forEach(p=>tamanhosDe(p).forEach(t=>{ c[sku(p.id,t.tam)]=String((calc.est.get(sku(p.id,t.tam))||ZERO).livre); })); setCont(c); }}>Fazer contagem</button>`}</div></div>
    ${aj ? html`<${AjusteModal} onClose=${()=>setAj(false)}/>` : null}
    <div class="kpis">
      <${Kpi} l="Peças livres em estoque" v=${num(pecas)} d=${'valor de venda '+brl(valor)}/>
      <${Kpi} l="Separadas para encomendas" v=${num(reservadas)} d="aguardando retirada"/>
      <${Kpi} l="Tamanhos abaixo do mínimo" v=${num(calc.abaixoMin)} cls=${calc.abaixoMin?'down':''} d=${'mínimo padrão '+cfg.estoqueMinimo+' un.'}/>
      <${Kpi} l="A caminho dos fornecedores" v=${num(soma([...calc.est.values()],o=>o.cam))} d=${calc.abertosPO.length+' pedido(s) aberto(s)'}/>
    </div>
    ${mins ? html`<div class="banner sect">${I('alerta')}<span>Estoque mínimo por peça e tamanho. Deixe em branco para usar o mínimo da peça (ou o padrão geral de <b>${cfg.estoqueMinimo}</b>). Use a coluna <b>Todos</b> para preencher a linha inteira de uma vez.</span></div>` : null}
    ${cont ? html`<div class="banner sect">${I('alerta')}<span>Modo contagem: digite a quantidade <b>livre</b> que está na prateleira. Não conte as peças já separadas para encomendas (prontas para retirada). Só as diferenças serão gravadas como ajuste.</span></div>` : null}
    <div class="sect"><div class="sect-h"><h2>Situação do estoque</h2><span class="muted">toque num quadro para ver a lista</span></div><${SituacaoEstoque} sel=${sit} setSel=${setSit}/></div>
    <div class="sect row gap8 wrap"><button class="btn sm" onClick=${planilhaContagem}>${I('download','ic sm')} Planilha de contagem</button><label class="btn sm">${I('upload','ic sm')} Importar contagem<input type="file" accept=".xlsx,.xls,.csv" hidden onChange=${importarCont}/></label></div>
    <div class="sect row gap8 wrap">
      <${SearchBox} id="est-busca" value=${q} onInput=${setQ} placeholder="Buscar produto"/>
      <select id="est-cat" class="inline-input" value=${cat} onChange=${e=>setCat(e.target.value)}><option value="">Todas as categorias</option>${cats.map(c=>html`<option value=${c}>${c}</option>`)}</select>
      <select id="est-forn" class="inline-input" value=${forn} onChange=${e=>setForn(e.target.value)}><option value="">Todos os fornecedores</option>${data.fornecedores.map(f=>html`<option value=${f.id}>${f.nome}</option>`)}</select>
      <label class="check small"><input type="checkbox" checked=${baixo} onChange=${e=>setBaixo(e.target.checked)}/> Só abaixo do mínimo</label>
    </div>
    <div class="legend-stk" style="margin:10px 0"><span><i style="background:var(--bad-soft);outline:2px solid var(--bad)"></i>encomenda sem pedido</span><span><i style="background:var(--bad-soft)"></i>zerado</span><span><i style="background:var(--warn-soft)"></i>abaixo do mínimo</span><span><b style="color:var(--info)">+2</b> a caminho</span><span><b style="color:var(--warn)">e1</b> encomendas aguardando</span></div>
    ${!prods.length ? html`<${Empty} t="Nenhum produto neste filtro"><//>` : html`<div class="tblwrap"><table class="tbl stk"><thead><tr><th>Produto</th>${cols.map(t=>html`<th class="c">${tamLabel(t)}</th>`)}<th class="n">${mins?'Todos':'Total'}</th></tr></thead>
      <tbody>${prods.map(p=>{ const ts=new Set(tamanhosDe(p).map(t=>t.tam)); let tot=0;
        const cells=cols.map(t=>{ if(!ts.has(t)) return html`<td class="c na"></td>`; const k=sku(p.id,t); const o=calc.est.get(k)||ZERO; tot+=o.livre; const min=minDe(p,cfg,t);
          if (mins) return html`<td class="c"><input type="number" min="0" class="minin" aria-label=${'Mínimo '+p.nome+' '+tamLabel(t)} placeholder=${String(vazio(p.minimo)?cfg.estoqueMinimo:p.minimo)} value=${mins[k]??''} onInput=${e=>setMins({...mins,[k]:e.target.value})}/></td>`;
          if (cont) return html`<td class="c"><input type="number" min="0" aria-label=${p.nome+' '+tamLabel(t)} value=${cont[k]??''} onInput=${e=>setCont({...cont,[k]:e.target.value})}/></td>`;
          return html`<td class=${'c'+(o.agu>Math.max(0,o.livre)+o.cam?' urg':o.livre<=0?' z':o.livre<min?' low':'')}><b>${o.livre}</b>${(o.cam||o.agu)?html`<span class="mk">${o.cam?html`<span class="cam">+${o.cam}</span>`:null}${o.cam&&o.agu?' ':''}${o.agu?html`<span class="enc">e${o.agu}</span>`:null}</span>`:null}</td>`; });
        return html`<tr key=${p.id}><td class="pn"><b>${p.nome}</b><span class="sub">${calc.fornMap.get(p.fornecedorId)?.nome||'Sem fornecedor'} · ${temMinTam(p)?'mín. por tamanho':'mín. '+minDe(p,cfg)}</span></td>${cells}${mins?html`<td class="n"><input type="number" min="0" class="minin" aria-label=${'Mínimo de todos os tamanhos de '+p.nome} placeholder="—" onChange=${e=>e.target.value!==''&&linhaMin(p,e.target.value)}/></td>`:html`<td class="n b">${tot}</td>`}</tr>`; })}</tbody></table></div>`}
    ${ajustes.length ? html`<div class="sect"><div class="sect-h"><h2>Últimos ajustes</h2><span class="muted">Contagens, entradas avulsas, devoluções e perdas</span></div>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Data</th><th>Motivo</th><th>Itens</th><th class="n">Peças</th><th>Por</th><th></th></tr></thead><tbody>${ajustes.map(a=>html`<tr key=${a.id}>
        <td>${fData(a.data)}</td><td>${a.motivo}${a.obs?html`<span class="sub">${a.obs}</span>`:null}</td>
        <td class="small" style="max-width:320px">${(a.itens||[]).slice(0,3).map(i=>`${calc.prodMap.get(i.produtoId)?.nome||'?'} ${tamLabel(i.tamanho)} (${i.delta>0?'+':''}${i.delta})`).join(', ')}${(a.itens||[]).length>3?` e mais ${a.itens.length-3}`:''}</td>
        <td class="n">${(()=>{ const s=soma(a.itens||[],i=>i.delta); return (s>0?'+':'')+s; })()}</td><td class="small">${nomeUsuario(a.por)}</td>
        <td class="acts">${CTX.admin ? (confDel===a.id ? html`<span class="row gap4"><button class="btn sm" onClick=${()=>setConfDel(null)}>Voltar</button><button class="btn sm dangerfill" onClick=${async()=>{ await auditar('Ajuste de estoque desfeito',a.motivo+' · '+fData(a.data),'Desfeito no estoque',a); await salvar(()=>dbDel('ajustes',a.id),'Ajuste desfeito'); setConfDel(null); }}>Desfazer</button></span>` : html`<button class="icon-btn" aria-label="Desfazer ajuste" onClick=${()=>setConfDel(a.id)}>${I('trash','ic sm')}</button>`) : null}</td></tr>`)}</tbody></table></div></div>` : null}
  </div>`;
}

/* ================= ALUNOS ================= */
function ImportModal({onClose}){
  const [rows,setRows]=useState(null); const [map,setMap]=useState({}); const [txt,setTxt]=useState(''); const [prog,setProg]=useState(null); const [err,setErr]=useState('');
  function carregar(rs){ if(!rs||rs.length<2){ setErr('Não encontrei linhas suficientes. A primeira linha deve ter os nomes das colunas.'); return; } setErr(''); setRows(rs); setMap(mapearColunas(rs[0])); }
  async function arquivo(file){
    if(!file) return; setErr('');
    try{
      if (/\.(xlsx|xls)$/i.test(file.name)){ await loadScript(CDN.xlsx); const buf=await file.arrayBuffer(); const wb=window.XLSX.read(buf,{type:'array'}); const ws=wb.Sheets[wb.SheetNames[0]]; carregar(window.XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:''}).map(r=>r.map(x=>String(x??'')))); }
      else { const t=await file.text(); carregar(parseCSV(t)); }
    }catch(e){ console.error(e); setErr('Não consegui ler o arquivo. Salve como CSV ou XLSX e tente de novo.'); }
  }
  const corpo=rows? rows.slice(1) : [];
  const get=(r,k)=>map[k]>=0? String(r[map[k]]??'').trim() : '';
  const exist=CTX.data.alunos; const porMat=new Map(exist.filter(a=>a.matricula).map(a=>[String(a.matricula),a]));
  const porNome=new Map(); exist.forEach(a=>{ const k=nomeChave(a.nome); porNome.set(k,[...(porNome.get(k)||[]),a]); });
  // Mesmo aluno: mesma matrícula; senão, mesmo nome (sem matrícula diferente), preferindo a mesma série. Nunca cria duplicado de quem entrou sem matrícula.
  const acharExistente=o=>{ if (o.matricula&&porMat.get(o.matricula)) return porMat.get(o.matricula);
    let c=(porNome.get(nomeChave(o.nome))||[]).filter(a=>!o.matricula||!a.matricula||String(a.matricula)===o.matricula);
    if (c.length>1){ const s=c.filter(a=>norm(a.serie)===norm(o.serie)); if (s.length) c=s; }
    return c.length===1? c[0] : null; };
  const plano=corpo.map(r=>{ const o={}; CAMPOS_ALUNO.forEach(c=>o[c.k]=get(r,c.k)); if(!o.nome) return null; return {o, ex:acharExistente(o)}; }).filter(Boolean);
  const novos=plano.filter(x=>!x.ex).length, atual=plano.length-novos;
  const [inativar,setInativar]=useState(false); const naLista=new Set(plano.filter(x=>x.ex).map(x=>x.ex.id)); const fora=exist.filter(a=>a.ativo!==false&&!naLista.has(a.id));
  async function importar(){
    setProg({f:0,t:plano.length,e:0}); let f=0,e=0; const now=agoraISO(); const fila=[...plano];
    const worker=async()=>{ while(fila.length){ const {o,ex}=fila.shift(); const id=ex?.id||novoIdAluno(); const body={...(ex?{...ex}:{criadoEm:now,ativo:true}),...Object.fromEntries(Object.entries(o).filter(([k,v])=>v!==''||!ex)),atualizadoEm:now};
      try{ await dbSet('alunos',id,body); f++; }catch(er){ e++; console.warn(er); } setProg({f,t:plano.length,e}); } };
    await Promise.all([worker(),worker(),worker()]);
    let ni=0; if (inativar) for (const a of fora){ try{ await dbUpdate('alunos',a.id,{ativo:false,atualizadoEm:now}); ni++; }catch(er){ e++; console.warn(er); } }
    toast(`${f} aluno(s) importado(s)${ni?` · ${ni} marcado(s) como inativo(s)`:''}${e?` · ${e} com erro`:''}`, e?'aviso':'ok');
  }
  return html`<${Modal} wide title="Importar base de alunos" onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>${prog&&prog.f+prog.e>=prog.t?'Concluir':'Cancelar'}</button>${rows&&!prog?html`<button class="btn pri" disabled=${!plano.length||map.nome<0} onClick=${importar}>Importar ${plano.length} aluno(s)</button>`:null}`}>
    ${!rows ? html`<div class="stack gap12">
      <p class="ink2">Use a planilha exportada do sistema da escola (SophiA ou outro) em <b>CSV</b> ou <b>Excel</b>. A primeira linha precisa ter os títulos das colunas, por exemplo: Nome, Série, Turma, Matrícula, Responsável, Telefone, E-mail.</p>
      <div class="fld"><label for="imp-file">Arquivo</label><input id="imp-file" type="file" accept=".csv,.txt,.xlsx,.xls" onChange=${e=>arquivo(e.target.files[0])}/></div>
      <div class="fld"><label for="imp-txt">Ou cole aqui as linhas da planilha</label><textarea id="imp-txt" rows="6" placeholder=${'Nome;Série;Turma;Responsável;Telefone\nAna Souza;3º ano;A;Maria Souza;21999990000'} value=${txt} onInput=${e=>setTxt(e.target.value)}></textarea></div>
      <div><button class="btn" disabled=${!txt.trim()} onClick=${()=>carregar(parseCSV(txt))}>Ler texto colado</button></div>
      ${err ? html`<div class="banner warn">${err}</div>` : null}
    </div>` : prog ? html`<div class="stack gap12"><b>${prog.f+prog.e>=prog.t?'Importação concluída':'Importando…'} ${prog.f} de ${prog.t}</b><div class="progress"><div style=${{width:(prog.t?(prog.f+prog.e)/prog.t*100:0)+'%'}}></div></div>${prog.e?html`<p class="small" style="color:var(--bad)">${prog.e} linha(s) não foram salvas. Tente importar de novo; as já salvas serão atualizadas, sem duplicar.</p>`:null}
      ${prog.f+prog.e>=prog.t && vendasSemCadastro().length?html`<div class="banner"><span><b>${vendasSemCadastro().length} venda(s) sem cadastro</b> podem ser ligadas aos alunos que acabaram de entrar.</span> <button class="btn sm pri" onClick=${()=>{ onClose(); CTX.go('alunos',{conciliar:1}); }}>Ligar agora</button></div>`:null}</div>`
    : html`<div class="stack gap12">
      <p class="ink2">${corpo.length} linha(s) lidas. Confira qual coluna corresponde a cada campo:</p>
      <div class="frow">${CAMPOS_ALUNO.map(c=>html`<div class="fld"><label>${c.l}</label><select value=${map[c.k]} onChange=${e=>setMap({...map,[c.k]:+e.target.value})}><option value="-1">— não importar —</option>${rows[0].map((h,i)=>html`<option value=${i}>${h||'Coluna '+(i+1)}</option>`)}</select></div>`)}</div>
      ${map.nome<0 ? html`<div class="banner warn">Escolha a coluna do nome do aluno.</div>` : null}
      <p class="small"><b>${novos}</b> novo(s) · <b>${atual}</b> já cadastrado(s) serão atualizados (mesma matrícula, ou mesmo nome). Nenhum aluno é apagado: o histórico de quem saiu do colégio fica guardado.</p>
      ${fora.length?html`<label class="check small"><input type="checkbox" checked=${inativar} onChange=${e=>setInativar(e.target.checked)}/> Marcar como <b>inativos</b> os ${fora.length} aluno(s) ativos que não estão nesta lista (saíram do colégio). Eles continuam na base, com o histórico de compras.</label>`:null}
      <div class="tblwrap"><table class="tbl"><thead><tr>${CAMPOS_ALUNO.map(c=>html`<th>${c.l}</th>`)}</tr></thead><tbody>${plano.slice(0,6).map(({o})=>html`<tr>${CAMPOS_ALUNO.map(c=>html`<td class="small">${o[c.k]}</td>`)}</tr>`)}</tbody></table></div>
    </div>`}
  <//>`;
}
function AlunoModal({a, onClose}){
  const [f,setF]=useState({...a}); const [busy,setBusy]=useState(false); const vs=a.id? vendasDoAluno(a.id) : [];
  const tams={}; vs.filter(v=>!v.cancelada).forEach(v=>ativos(v).forEach(i=>{ if(!tams[i.nome] || (tams[i.nome].d<v.data)) tams[i.nome]={t:i.tamanho,d:v.data}; }));
  return html`<${Modal} wide title=${a.id?a.nome:'Novo aluno'} onClose=${onClose} footer=${html`
    ${a.id ? html`<label class="check small" style="margin-right:auto"><input type="checkbox" checked=${f.ativo!==false} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Aluno ativo</label>` : null}
    <button class="btn" onClick=${onClose}>Fechar</button><button class="btn pri" disabled=${busy} onClick=${async()=>{ setBusy(true); const r=await salvarAluno(f); setBusy(false); if(r) onClose(); }}>Salvar</button>`}>
    <div class="grid2">
      <${AlunoForm} f=${f} set=${setF}/>
      <div class="stack gap12">
        <div class="kpis"><${Kpi} l="Compras" v=${vs.filter(v=>!v.cancelada).length}/><${Kpi} l="Total comprado" v=${brl(soma(vs.filter(v=>!v.cancelada),v=>totV(v)))}/><${Kpi} l="Em aberto" v=${brl(soma(vs,v=>saldoV(v)))} cls=${soma(vs,v=>saldoV(v))>0?'down':''}/></div>
        ${Object.keys(tams).length ? html`<div><div class="lbl" style="margin-bottom:6px">Últimos tamanhos comprados</div><div class="row gap8 wrap">${Object.entries(tams).map(([n,x])=>html`<span class="small row gap4">${n} <${Tam} t=${x.t}/></span>`)}</div></div>` : null}
      </div>
    </div>
    <div class="stack gap8"><b>Histórico de compras</b>
      ${!vs.length ? html`<p class="small muted">Nenhuma compra registrada.</p>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Nº</th><th>Data</th><th>Itens</th><th class="n">Total</th><th>Pagamento</th><th>Situação</th></tr></thead>
        <tbody>${vs.map(v=>html`<tr class=${v.cancelada?'dim':''}><td class="tagnum">${nVenda(v.numero)}</td><td>${fData(v.data)}</td><td class="small">${resumoItens(v,4)}</td><td class="n">${brl(totV(v))}</td><td>${Pill(pagInfo(v))}</td><td>${Pill(situacaoVenda(v))}</td></tr>`)}</tbody></table></div>`}
    </div>
  <//>`;
}
function ViewAlunos({params}){
  const {data}=CTX; const [conc,setConc]=useState(!!params?.conciliar); const semCad=vendasSemCadastro(); const [q,setQ]=useState(''); const [serie,setSerie]=useState(''); const [m,setM]=useState(null); const [imp,setImp]=useState(false); const [lim,setLim]=useState(150); const [inat,setInat]=useState(false);
  const stats=useMemo(()=>{ const s=new Map(); for (const v of data.vendas){ if(!v.alunoId) continue; let o=s.get(v.alunoId); if(!o){ o={n:0,tot:0,saldo:0,ult:''}; s.set(v.alunoId,o); } if(!v.cancelada){ o.n++; o.tot+=totV(v); o.saldo+=saldoV(v); if((v.data||'')>o.ult) o.ult=v.data; } } return s; },[CTX.ver]);
  const series=[...new Set(data.alunos.map(a=>a.serie).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
  const nq=norm(q);
  const lista=data.alunos.filter(a=>(inat||a.ativo!==false)&&(!serie||a.serie===serie)&&(!nq||norm(a.nome).includes(nq)||norm(a.responsavel).includes(nq)||String(a.matricula||'')===q.trim())).sort(byNome);
  return html`<div>
    <div class="pagehead"><div><h1>Alunos</h1><p class="sub">Base usada nas vendas. Cada aluno guarda o histórico de compras e os tamanhos que já levou.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>setImp(true)}>${I('upload')} Importar planilha</button><button class="btn pri" onClick=${()=>setM({})}>${I('plus')} Novo aluno</button></div></div>
    ${imp ? html`<${ImportModal} onClose=${()=>setImp(false)}/>` : null}
    ${conc ? html`<${ConciliarModal} onClose=${()=>setConc(false)}/>` : null}
    ${semCad.length ? html`<div class="banner" style="margin-bottom:12px"><span><b>${semCad.length} venda(s) sem cadastro.</b> Depois de atualizar a lista de alunos, ligue essas vendas ao aluno certo para o histórico não ficar duplicado.</span> <button class="btn sm" onClick=${()=>setConc(true)}>Ligar vendas</button></div>` : null}
    ${m ? html`<${AlunoModal} key=${m.id||'novo'} a=${m} onClose=${()=>setM(null)}/>` : null}
    ${!data.alunos.length ? html`<${Empty} t="A base de alunos está vazia"><p>Importe a planilha de alunos do sistema da escola (CSV ou Excel) para ter o histórico de compras por aluno.</p><div style="margin-top:12px"><button class="btn pri" onClick=${()=>setImp(true)}>${I('upload')} Importar planilha</button></div><//>` : html`
    <div class="row gap8 wrap">
      <${SearchBox} id="al-busca" value=${q} onInput=${setQ} placeholder="Buscar aluno, responsável ou matrícula"/>
      <select id="al-serie-f" class="inline-input" value=${serie} onChange=${e=>setSerie(e.target.value)}><option value="">Todas as séries</option>${series.map(s=>html`<option value=${s}>${s}</option>`)}</select>
      <label class="check small"><input type="checkbox" checked=${inat} onChange=${e=>setInat(e.target.checked)}/> Incluir inativos</label>
    </div>
    <p class="small muted" style="margin:10px 0">${num(lista.length)} aluno(s)</p>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Aluno</th><th>Série / turma</th><th>Responsável</th><th class="n">Compras</th><th class="n">Total</th><th class="n">Em aberto</th><th>Última compra</th></tr></thead>
      <tbody>${lista.slice(0,lim).map(a=>{ const s=stats.get(a.id); return html`<tr class=${'click'+(a.ativo===false?' dim':'')} key=${a.id} onClick=${()=>setM(a)} tabindex="0" onKeyDown=${e=>e.key==='Enter'&&setM(a)}>
        <td><b>${a.nome}</b>${a.matricula?html`<span class="sub">Matr. ${a.matricula}</span>`:null}</td><td>${[a.serie,a.turma].filter(Boolean).join(' · ')||'—'}</td>
        <td>${a.responsavel||'—'}<span class="sub">${a.telefone||''}</span></td><td class="n">${s?.n||0}</td><td class="n">${s?brl(s.tot):'—'}</td>
        <td class="n" style=${s?.saldo>0?'color:var(--bad);font-weight:600':''}>${s?.saldo>0?brl(s.saldo):'—'}</td><td>${s?.ult?fData(s.ult):'—'}</td></tr>`; })}</tbody></table></div>
    ${lista.length>lim ? html`<div class="row" style="justify-content:center;margin-top:12px"><button class="btn" onClick=${()=>setLim(l=>l+300)}>Mostrar mais</button></div>` : null}`}
  </div>`;
}

/* ================= COMPRAS ================= */
function novoRascunho(fid, rows){ const f=CTX.calc.fornMap.get(fid); return {id:null, fornecedorId:fid||'', itens:(rows||[]).map(r=>({id:uid(),produtoId:r.p.id,nome:r.p.nome,tamanho:r.tam,qtd:String(r.qtd??r.sug),custo:fmtIn(r.custo??'')})), previsao:addDias(hoje(),+(f?.prazoDias)||20), enviadoEm:hoje(), obs:''}; }
function poParaRascunho(po){ return {id:po.id, numero:po.numero, fornecedorId:po.fornecedorId, itens:(po.itens||[]).map(i=>({...i,qtd:String(i.qtd),custo:fmtIn(i.custo??'')})), previsao:po.previsao||'', enviadoEm:po.enviadoEm||hoje(), obs:po.obs||'', status:po.status}; }
function Sugestao({onMontar}){
  const {calc}=CTX; const [qt,setQt]=useState({}); const [off,setOff]=useState({});
  if (!calc.sug.length) return html`<${Empty} t="Nada para comprar agora">Estoque acima do mínimo, encomendas cobertas e pedidos a caminho suficientes.<//>`;
  return html`<div class="stack gap16">
    <p class="note">Sugerido = encomendas aguardando + estoque-alvo − estoque livre − o que já está a caminho. O estoque-alvo é o maior valor entre o mínimo do produto e o que se vendeu nos últimos 30 dias. Ajuste as quantidades antes de montar o pedido.</p>
    ${calc.sug.map(g=>{ const f=calc.fornMap.get(g.fid); const rows=g.rows.map(r=>({...r,qtd:qt[r.k]!==undefined?qt[r.k]:String(r.sug),on:!off[r.k]})); const sel=rows.filter(r=>r.on&&parseInt(r.qtd)>0);
      return html`<div class="card" key=${g.fid}>
        <div class="pad row gap12 wrap" style="border-bottom:1px solid var(--line)"><div class="grow"><b style="font-size:16px">${f?.nome||'Sem fornecedor definido'}</b><div class="small muted">${f?.email||'cadastre o fornecedor do produto em Cadastros'}${f?.prazoDias?' · prazo médio '+f.prazoDias+' dias':''}</div></div>
          <span class="small ink2">${soma(sel,r=>parseInt(r.qtd)||0)} peças em ${sel.length} itens</span>
          <button class="btn pri" disabled=${!sel.length||!f} onClick=${()=>onMontar(novoRascunho(g.fid, sel.map(r=>({...r,qtd:parseInt(r.qtd)}))))}>Montar pedido</button></div>
        <div class="tblwrap" style="border:0;border-radius:0 0 var(--r) var(--r)"><table class="tbl"><thead><tr><th></th><th>Produto</th><th>Tam.</th><th class="n">Livre</th><th class="n">Mín.</th><th class="n">Encomendas</th><th class="n">A caminho</th><th class="n">Vendas 30d</th><th class="n">Pedir</th></tr></thead>
          <tbody>${rows.map(r=>html`<tr key=${r.k} class=${r.on?'':'dim'}><td><input type="checkbox" aria-label="Incluir" checked=${r.on} onChange=${e=>setOff({...off,[r.k]:!e.target.checked})}/></td>
            <td>${r.p.nome}</td><td><${Tam} t=${r.tam}/></td><td class="n" style=${r.livre<=0?'color:var(--bad)':''}>${r.livre}</td><td class="n">${r.min}</td><td class="n" style=${r.agu?'color:var(--warn);font-weight:700':''}>${r.agu||'—'}</td><td class="n">${r.cam||'—'}</td><td class="n">${r.giro||'—'}</td>
            <td class="n"><input type="number" min="0" class="sm num" style="width:70px" value=${r.qtd} onInput=${e=>setQt({...qt,[r.k]:e.target.value})}/></td></tr>`)}</tbody></table></div>
      </div>`; })}
  </div>`;
}
function EmailBox({po, aviso}){
  const em=emailPedido(po); const mail=em.para?`mailto:${em.para}?subject=${encodeURIComponent(em.assunto)}&body=${encodeURIComponent(em.corpo)}`:null;
  return html`<div class="card pad mailbox">
    <div class="row gap8"><b>E-mail para o fornecedor</b>${aviso?html`<span class="small muted">${aviso}</span>`:null}</div>
    <div class="mailrow"><span class="lbl">Para</span><span class="val">${em.para||html`<span style="color:var(--bad)">fornecedor sem e-mail cadastrado</span>`}</span>${em.para?html`<button class="btn sm ghost" onClick=${()=>copiar(em.para,'E-mail do fornecedor copiado')}>${I('copy','ic sm')}</button>`:html`<span></span>`}</div>
    <div class="mailrow"><span class="lbl">Assunto</span><span class="val">${em.assunto}</span><button class="btn sm ghost" onClick=${()=>copiar(em.assunto,'Assunto copiado')}>${I('copy','ic sm')}</button></div>
    <pre class="mailbody">${em.corpo}</pre>
    <div class="row gap8 wrap">
      <button class="btn pri" onClick=${()=>copiar(em.corpo,'Texto do e-mail copiado')}>${I('copy')} Copiar texto do e-mail</button>
      ${mail ? html`<a class="btn" href=${mail} target="_blank" rel="noopener">${I('mail')} Abrir no app de e-mail</a>` : null}
    </div>
    <p class="tiny muted">Se o botão do app de e-mail não abrir, copie o texto e cole numa nova mensagem.</p>
  </div>`;
}
function Composer({draft, setDraft, onSaved}){
  const {data, calc}=CTX; const [todos,setTodos]=useState(false); const [np,setNp]=useState(''); const [nt,setNt]=useState(''); const [nq,setNq]=useState('1'); const [busy,setBusy]=useState(false);
  const d=draft; const forns=data.fornecedores.filter(f=>f.ativo!==false).sort(byNome);
  const prods=data.produtos.filter(p=>p.ativo!==false&&(todos||!d.fornecedorId||p.fornecedorId===d.fornecedorId)).sort(byNome);
  const pSel=calc.prodMap.get(np); const tams=tamanhosDe(pSel);
  const old=d.id? data.pedidosForn.find(x=>x.id===d.id) : null;
  const up=p=>setDraft({...d,...p}); const upIt=(id,p)=>setDraft({...d,itens:d.itens.map(i=>i.id===id?{...i,...p}:i)});
  function add(){ if(!pSel||!nt) return toast('Escolha produto e tamanho.','erro'); const q=parseInt(nq)||0; if(q<=0) return; const ex=d.itens.find(i=>i.produtoId===np&&i.tamanho===nt); if(ex) upIt(ex.id,{qtd:String((parseInt(ex.qtd)||0)+q)}); else up({itens:[...d.itens,{id:uid(),produtoId:np,nome:pSel.nome,tamanho:nt,qtd:String(q),custo:fmtIn(custoDe(pSel,nt)??'')}]}); setNq('1'); }
  const poPrev={...d, numero:d.numero||null, itens:d.itens.map(i=>({...i,qtd:parseInt(i.qtd)||0,custo:i.custo===''?null:parseNum(i.custo)}))};
  async function gravar(enviar){
    if (!d.fornecedorId) return toast('Escolha o fornecedor.','erro');
    const itens=poPrev.itens.filter(i=>i.qtd>0); if(!itens.length) return toast('Adicione itens ao pedido.','erro');
    if (old) for (const it of old.itens||[]){ const rec=recebidoItem(old,it.id); const n=itens.find(i=>i.id===it.id); if(rec>0 && (!n || n.qtd<rec)) return toast(`${it.nome} ${tamLabel(it.tamanho)} já teve ${rec} peças recebidas. A quantidade não pode ser menor.`,'erro'); }
    setBusy(true); const id=d.id||uid(); const now=agoraISO(); let numero=old?.numero; if(!numero){ try{ numero=await proximoNumero('pedido'); }catch(e){ setBusy(false); return toast(msgErro(e),'erro'); } }
    const status = old && old.status!=='rascunho' ? old.status : (enviar?'enviado':'rascunho');
    const body={...(old||{}), numero, fornecedorId:d.fornecedorId, itens:itens.map(i=>({id:i.id,produtoId:i.produtoId,nome:i.nome,tamanho:i.tamanho,qtd:i.qtd,custo:i.custo})), previsao:d.previsao||null, enviadoEm: status==='rascunho'?null:(d.enviadoEm||hoje()), obs:d.obs||'', status, entregas:old?.entregas||[], criadoEm:old?.criadoEm||now, atualizadoEm:now,
      log:[...(old?.log||[]),{em:now,por:S.me.id||null,acao: !old? (enviar?'Pedido criado e marcado como enviado':'Rascunho criado') : (old.status==='rascunho'&&enviar?'Pedido marcado como enviado':'Pedido editado')}]};
    const ok=await salvar(()=>dbSet('pedidosForn',id,body), enviar&&(!old||old.status==='rascunho')?`Pedido ${nPedido(numero)} gerado`:'Pedido salvo');
    setBusy(false); if(ok){ setDraft({...d,id,numero,status}); onSaved&&onSaved(id); }
  }
  const pecas=soma(poPrev.itens,i=>i.qtd); const valor=soma(poPrev.itens,i=>i.qtd*(i.custo||0));
  const enviado=old && old.status!=='rascunho';
  return html`<div class="grid2" style="align-items:start">
    <div class="card pad stack gap16">
      <div class="row gap8"><b style="font-size:16px">${d.id? 'Pedido '+nPedido(d.numero) : 'Novo pedido ao fornecedor'}</b>${old?Pill(PO_INFO[statusPO(old)]):null}<button class="btn ghost sm right" onClick=${()=>setDraft(novoRascunho(''))}>Limpar</button></div>
      <div class="frow">
        <div class="fld"><label for="pc-forn">Fornecedor</label><select id="pc-forn" value=${d.fornecedorId} onChange=${e=>{ const f=calc.fornMap.get(e.target.value); up({fornecedorId:e.target.value, previsao: d.previsao || addDias(hoje(),+(f?.prazoDias)||20)}); }} disabled=${!!(old&&(old.entregas||[]).length)}><option value="">Escolha…</option>${forns.map(f=>html`<option value=${f.id}>${f.nome}</option>`)}</select></div>
        <div class="fld"><label for="pc-env">Data do pedido</label><input id="pc-env" type="date" value=${d.enviadoEm||hoje()} onInput=${e=>up({enviadoEm:e.target.value})}/></div>
        <div class="fld"><label for="pc-prev">Entrega desejada até</label><input id="pc-prev" type="date" value=${d.previsao||''} onInput=${e=>up({previsao:e.target.value})}/></div>
      </div>
      <div class="stack gap8">
        <div class="lbl">Itens</div>
        ${!d.itens.length ? html`<p class="small muted">Nenhum item. Adicione abaixo ou use a sugestão de compra.</p>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Produto</th><th>Tam.</th><th class="n">Qtd</th><th class="n">Custo unit.</th><th></th></tr></thead><tbody>${d.itens.slice().sort((a,b)=>(a.nome||'').localeCompare(b.nome||'')||tamIdx(a.tamanho)-tamIdx(b.tamanho)).map(i=>{ const rec=old?recebidoItem(old,i.id):0; return html`<tr key=${i.id}>
          <td>${i.nome}${rec?html`<span class="sub">${rec} já recebida(s)</span>`:null}</td><td><${Tam} t=${i.tamanho}/></td>
          <td class="n"><input type="number" min=${rec||0} class="sm num" style="width:66px" value=${i.qtd} onInput=${e=>upIt(i.id,{qtd:e.target.value})}/></td>
          <td class="n"><input class="sm num" style="width:84px" inputmode="decimal" placeholder="opcional" value=${i.custo} onInput=${e=>upIt(i.id,{custo:e.target.value})}/></td>
          <td class="acts">${rec?null:html`<button class="icon-btn" aria-label="Remover" onClick=${()=>up({itens:d.itens.filter(x=>x.id!==i.id)})}>${I('trash','ic sm')}</button>`}</td></tr>`; })}</tbody></table></div>`}
        <div class="row gap6 wrap" style="align-items:flex-end">
          <div class="fld grow"><label for="pc-np">Adicionar produto</label><select id="pc-np" value=${np} onChange=${e=>{ setNp(e.target.value); const t=tamanhosDe(calc.prodMap.get(e.target.value))[0]; setNt(t?.tam||''); }}><option value="">Escolha…</option>${prods.map(p=>html`<option value=${p.id}>${p.nome}</option>`)}</select></div>
          <div class="fld"><label for="pc-nt">Tam.</label><select id="pc-nt" value=${nt} onChange=${e=>setNt(e.target.value)}>${tams.map(t=>html`<option value=${t.tam}>${tamLabel(t.tam)}</option>`)}</select></div>
          <div class="fld"><label for="pc-nq">Qtd</label><input id="pc-nq" type="number" min="1" style="width:70px" value=${nq} onInput=${e=>setNq(e.target.value)}/></div>
          <button class="btn" onClick=${add}>${I('plus','ic sm')} Adicionar</button>
        </div>
        <label class="check small"><input type="checkbox" checked=${todos} onChange=${e=>setTodos(e.target.checked)}/> Mostrar produtos de outros fornecedores</label>
      </div>
      <div class="fld"><label for="pc-obs">Observações para o fornecedor</label><textarea id="pc-obs" rows="2" value=${d.obs} onInput=${e=>up({obs:e.target.value})} placeholder="Ex.: bordado do brasão no peito esquerdo"></textarea></div>
      <div class="row gap8 wrap"><span class="small ink2 grow">${pecas} peças${valor>0?' · custo estimado '+brl(valor):''}</span>
        ${enviado ? html`<button class="btn pri" disabled=${busy} onClick=${()=>gravar(true)}>Salvar alterações</button>` : html`<button class="btn" disabled=${busy} onClick=${()=>gravar(false)}>Salvar rascunho</button><button class="btn pri" disabled=${busy} onClick=${()=>gravar(true)}>Gerar pedido e e-mail</button>`}</div>
    </div>
    <${EmailBox} po=${poPrev} aviso=${!enviado?(d.numero?'rascunho: nº '+nPedido(d.numero):'o número do pedido é gerado ao salvar'):'pedido enviado em '+fData(old.enviadoEm)}/>
  </div>`;
}
function PedidoDetalhe({po, onClose, onEditar}){
  const {calc}=CTX; const f=calc.fornMap.get(po.fornecedorId); const st=statusPO(po); const [conf,setConf]=useState(null);
  const temEnt=(po.entregas||[]).length>0;
  async function acao(k){
    const now=agoraISO(); const L=a=>[...(po.log||[]),{em:now,por:S.me.id||null,acao:a}];
    if (k==='cancelar') await salvar(()=>dbUpdate('pedidosForn',po.id,{status:'cancelado',log:L('Pedido cancelado')}),'Pedido cancelado');
    if (k==='encerrar') await salvar(()=>dbUpdate('pedidosForn',po.id,{saldoEncerrado:true,encerradoEm:now,log:L(`Saldo pendente de ${faltaPO(po)} peças encerrado`)}),'Pendência encerrada');
    if (k==='reabrir') await salvar(()=>dbUpdate('pedidosForn',po.id,{saldoEncerrado:false,status:po.status==='cancelado'?'enviado':po.status,log:L('Pedido reaberto')}),'Pedido reaberto');
    if (k==='excluir') { await salvar(()=>dbDel('pedidosForn',po.id),'Rascunho excluído'); }
    setConf(null); onClose();
  }
  return html`<${Modal} wide title=${'Pedido '+nPedido(po.numero)+' · '+(f?.nome||'')} onClose=${onClose} footer=${html`
    ${st==='rascunho' ? html`<button class="btn danger" style="margin-right:auto" onClick=${()=>setConf('excluir')}>Excluir rascunho</button>` : null}
    ${['enviado'].includes(st) && !temEnt ? html`<button class="btn danger" style="margin-right:auto" onClick=${()=>setConf('cancelar')}>Cancelar pedido</button>` : null}
    ${st==='parcial' ? html`<button class="btn danger" style="margin-right:auto" onClick=${()=>setConf('encerrar')}>Encerrar pendência</button>` : null}
    ${['encerrado','cancelado'].includes(st) ? html`<button class="btn" style="margin-right:auto" onClick=${()=>acao('reabrir')}>Reabrir</button>` : null}
    ${CTX.admin && st!=='rascunho' && st!=='cancelado' ? html`<button class="btn" onClick=${()=>{ onClose(); CTX.go('financeiro',{lancarPO:po.id}); }}>${I('financeiro','ic sm')} Lançar pagamento</button>` : null}
    ${poAberto(po) ? html`<button class="btn" onClick=${()=>{ onClose(); CTX.go('recebimento',{po:po.id}); }}>${I('chegada','ic sm')} Registrar chegada</button>` : null}
    ${!['cancelado','recebido','encerrado'].includes(st) ? html`<button class="btn pri" onClick=${()=>onEditar(po)}>${I('edit','ic sm')} Editar</button>` : null}`}>
    ${conf ? html`<${Confirm} msg=${conf==='excluir'?'Excluir este rascunho?':conf==='cancelar'?'Cancelar este pedido? Os itens voltam para a sugestão de compra.':`Encerrar as ${faltaPO(po)} peças que faltam? Elas voltam para a sugestão de compra.`} ok=${()=>acao(conf)} cancel=${()=>setConf(null)} okLabel="Confirmar"/>` : null}
    <div class="row gap12 wrap">${Pill(PO_INFO[st])}<span class="small ink2">Enviado em ${fData(po.enviadoEm)} · previsão ${fData(po.previsao)}</span>${poAtrasado(po)?Pill([diffDias(po.previsao,hoje())+' dias de atraso','bad']):null}</div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Produto</th><th>Tam.</th><th class="n">Pedido</th><th class="n">Recebido</th><th class="n">Falta</th></tr></thead>
      <tbody>${(po.itens||[]).slice().sort((a,b)=>(a.nome||'').localeCompare(b.nome||'')||tamIdx(a.tamanho)-tamIdx(b.tamanho)).map(i=>{ const r=recebidoItem(po,i.id); return html`<tr><td>${i.nome}</td><td><${Tam} t=${i.tamanho}/></td><td class="n">${i.qtd}</td><td class="n">${r}</td><td class="n" style=${i.qtd-r>0?'font-weight:700':''}>${Math.max(0,i.qtd-r)}</td></tr>`; })}</tbody></table></div>
    ${temEnt ? html`<div class="stack gap6"><b>Entregas</b><div class="log">${po.entregas.map(e=>html`<div>${fData(e.data)} · ${soma(Object.values(e.itens||{}),x=>x)} peças${e.nf?' · NF '+e.nf:''} · ${nomeUsuario(e.por)}</div>`)}</div></div>` : null}
    ${st!=='rascunho' ? html`<${EmailBox} po=${po}/>` : null}
    ${(po.log||[]).length ? html`<div class="stack gap6"><b>Registro</b><div class="log">${po.log.slice().reverse().map(l=>html`<div>${fDataHora(l.em)} · ${nomeUsuario(l.por)} · ${l.acao}</div>`)}</div></div>` : null}
  <//>`;
}
function valorPO(po){ return r2(soma(po.itens||[],i=>i.qtd*(i.custo!==null&&i.custo!==undefined&&i.custo!==''?+i.custo:(custoDe(CTX.calc.prodMap.get(i.produtoId),i.tamanho)||0)))); }
function pagPO(po){ const v=valorPO(po), p=+po.pagoValor||0; if (['rascunho','cancelado'].includes(statusPO(po))) return ['—','muted']; if (p<=0) return ['A pagar '+brl(v),'warn']; if (p>=v-0.01) return ['Pago','ok']; return ['Pago '+brl(p)+' de '+brl(v),'info']; }
function ListaPedidos({onEditar}){
  const {data, calc}=CTX; const [f,setF]=useState('abertos'); const [det,setDet]=useState(null); const [can,setCan]=useState(null); const [exP,setExP]=useState(null); const H=hoje();
  const pos=data.pedidosForn.filter(po=>{ const st=statusPO(po); return f==='abertos'? ['rascunho','enviado','parcial'].includes(st) : f==='todos'? true : st===f; }).sort((a,b)=>(b.numero||0)-(a.numero||0));
  const poDet=det? data.pedidosForn.find(x=>x.id===det) : null;
  return html`<div class="stack gap12">
    ${poDet ? html`<${PedidoDetalhe} po=${poDet} onClose=${()=>setDet(null)} onEditar=${po=>{ setDet(null); onEditar(po); }}/>` : null}
    <div class="seg">${[['abertos','Em aberto'],['parcial','Entrega parcial'],['recebido','Recebidos'],['todos','Todos']].map(([k,l])=>html`<button class=${f===k?'on':''} onClick=${()=>setF(k)}>${l}</button>`)}</div>
    ${!pos.length ? html`<${Empty} t="Nenhum pedido aqui">Monte um pedido a partir da sugestão de compra.<//>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Pedido</th><th>Fornecedor</th><th>Enviado</th><th>Previsão</th><th>Recebido</th><th>Pagamento</th><th>Situação</th><th></th></tr></thead>
      <tbody>${pos.map(po=>{ const tot=soma(po.itens||[],i=>i.qtd); const rec=soma(po.itens||[],i=>Math.min(i.qtd,recebidoItem(po,i.id))); const at=poAtrasado(po,H); return html`<tr class="click" key=${po.id} onClick=${()=>setDet(po.id)} tabindex="0" onKeyDown=${e=>e.key==='Enter'&&setDet(po.id)}>
        <td class="tagnum">${nPedido(po.numero)}</td><td><b>${calc.fornMap.get(po.fornecedorId)?.nome||'—'}</b></td><td>${fData(po.enviadoEm)}</td>
        <td>${fData(po.previsao)}${at?html`<span class="sub" style="color:var(--bad);font-weight:600">${diffDias(po.previsao,H)} dias de atraso</span>`:null}</td>
        <td><div class="row gap8"><div class=${'progress'+(rec>0&&rec<tot?' part':'')} style="width:80px"><div style=${{width:(tot?rec/tot*100:0)+'%'}}></div></div><span class="small n">${rec}/${tot}</span></div></td>
        <td>${Pill(pagPO(po))}</td><td>${Pill(PO_INFO[statusPO(po)])}</td>
        <td class="acts nowrap" onClick=${e=>e.stopPropagation()}>${['rascunho','enviado','parcial'].includes(statusPO(po))?html`<button class="btn sm ghost" onClick=${()=>setCan(po)}>${(po.entregas||[]).length?'Cancelar restante':'Cancelar'}</button>`:null}${CTX.admin?html`<button class="icon-btn" title="Excluir (direção)" aria-label="Excluir pedido" onClick=${()=>setExP(po)}>${I('trash','ic sm')}</button>`:null}</td></tr>`; })}</tbody></table></div>`}
    ${can?html`<${MotivoModal} titulo=${'Cancelar '+nPedido(can.numero)} texto=${(can.entregas||[]).length?'O que já chegou fica no estoque; as '+faltaPO(can)+' peças que faltam são canceladas e voltam para a sugestão de compra.':'O pedido inteiro é cancelado e os itens voltam para a sugestão de compra. Avise a confecção.'} okLabel="Cancelar pedido" onClose=${()=>setCan(null)} onOk=${m=>cancelarPedido(can,m)}/>`:null}
    ${exP?html`<${MotivoModal} titulo=${'Excluir '+nPedido(exP.numero)} texto="O pedido some do sistema, inclusive as entradas de estoque que ele registrou. Use só para pedidos lançados por engano." okLabel="Excluir pedido" onClose=${()=>setExP(null)} onOk=${m=>excluirPedidoForcado(exP,m)}/>`:null}
  </div>`;
}
function ViewCompras(){
  const {calc, params}=CTX;
  const [aba,setAba]=useState(params.aba||'sugestao'); const [draft,setDraft]=useState(()=>novoRascunho(''));
  useEffect(()=>{ if(params.aba) setAba(params.aba); },[params]);
  const nAbertos=CTX.data.pedidosForn.filter(po=>['rascunho','enviado','parcial'].includes(statusPO(po))).length;
  return html`<div>
    <div class="pagehead"><div><h1>Compras</h1><p class="sub">Sugestão automática por fornecedor, montagem do pedido com e-mail pronto e acompanhamento das entregas.</p></div></div>
    <div class="subtabs" role="tablist">
      <button class=${aba==='sugestao'?'on':''} onClick=${()=>setAba('sugestao')}>Sugestão de compra<span class="c">${calc.sugSkus}</span></button>
      <button class=${aba==='montar'?'on':''} onClick=${()=>setAba('montar')}>Montar pedido${draft.itens.length?html`<span class="c">${draft.itens.length}</span>`:null}</button>
      <button class=${aba==='pedidos'?'on':''} onClick=${()=>setAba('pedidos')}>Pedidos ao fornecedor<span class="c">${nAbertos}</span></button>
    </div>
    ${aba==='sugestao' ? html`<${Sugestao} onMontar=${d=>{ setDraft(d); setAba('montar'); }}/>` : null}
    ${aba==='montar' ? html`<${Composer} draft=${draft} setDraft=${setDraft}/>` : null}
    ${aba==='pedidos' ? html`<${ListaPedidos} onEditar=${po=>{ setDraft(poParaRascunho(po)); setAba('montar'); }}/>` : null}
  </div>`;
}

/* ================= PRAZOS ================= */
function ViewPrazos(){
  const {data, calc}=CTX; const [jan,setJan]=useState('90'); const H=hoje();
  const desde=jan==='tudo'?null:addDias(H,-(+jan)); const P=useMemo(()=>calcPrazos(data,desde),[CTX.ver,jan]);
  const meses=[]; for (let i=5;i>=0;i--){ const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()-i); meses.push(d.getFullYear()+'-'+pad(d.getMonth()+1)); }
  const mix=meses.map(m=>{ const per=periodo({gran:'mes',ref:m}); const A=agVendas(data,per); return {label:MESES[+m.slice(5)-1], full:MESES_L[+m.slice(5)-1]+' de '+m.slice(0,4), p:A.pP, e:A.pE, vp:A.pronta, ve:A.enc}; });
  const tP=soma(mix,m=>m.p), tE=soma(mix,m=>m.e);
  const encMes=meses.map(m=>{ const xs=P.enc.filter(e=>e.it.status==='entregue'&&e.it.entregueEm&&dayKey(e.it.entregueEm).startsWith(m)).map(e=>diffDias(e.v.data,e.it.entregueEm)); return {m, n:xs.length, med:media(xs)}; });
  return html`<div>
    <div class="pagehead"><div><h1>Prazos e entregas</h1><p class="sub">Quanto tempo as encomendas levam para chegar ao aluno, como cada fornecedor está cumprindo os prazos e quanto vendemos de pronta entrega.</p></div>
      <div class="acts"><select id="prz-jan" class="inline-input" value=${jan} onChange=${e=>setJan(e.target.value)}><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Últimos 12 meses</option><option value="tudo">Desde o início</option></select></div></div>
    <div class="kpis">
      <${Kpi} l="Encomenda: venda até chegar" v=${fDias(P.mediaChegar)} d="média"/>
      <${Kpi} l="Encomenda: venda até entregar ao aluno" v=${fDias(P.mediaEntregar)} d=${P.nEntregues? pct(P.noPrazo,P.nEntregues)+' dentro de '+P.prazo+' dias':'sem entregas no período'} cls=${P.nEntregues&&P.noPrazo/P.nEntregues<0.7?'down':''}/>
      <${Kpi} l="Fornecedor: pedido até entrega completa" v=${fDias(P.leadMedio)} d=${'1ª entrega em '+fDias(P.lead1Medio)}/>
      <${Kpi} l="Pedidos entregues no prazo" v=${P.poAvaliados?pct(P.poNoPrazo,P.poAvaliados):'—'} d=${P.poAvaliados+' pedido(s) avaliado(s)'}/>
      <${Kpi} l="Vendas de pronta entrega" v=${pct(tP,tP+tE)} d=${'das peças nos últimos 6 meses'}/>
    </div>
    <div class="grid2 sect">
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Encomendas atrasadas</h2><span class="muted">aguardando há mais de ${P.prazo} dias</span></div>
        ${!calc.prz.atrasadas.length ? html`<p class="small" style="color:var(--ok)">Nenhuma encomenda atrasada.</p>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Aluno</th><th>Item</th><th class="n">Dias</th></tr></thead><tbody>${calc.prz.atrasadas.slice(0,8).map(e=>html`<tr><td>${e.v.aluno?.nome}<span class="sub">nº ${nVenda(e.v.numero)}</span></td><td>${e.it.nome} <${Tam} t=${e.it.tamanho}/></td><td class="n" style="color:var(--bad);font-weight:700">${e.dias}</td></tr>`)}</tbody></table></div>`}
        ${calc.prz.paradas.length ? html`<p class="small" style="color:var(--warn)"><b>${calc.prz.paradas.length}</b> encomenda(s) prontas há mais de ${P.prazoRet} dias sem retirada.</p>` : null}
      </div>
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Pedidos ao fornecedor atrasados</h2><span class="muted">passaram da data prevista</span></div>
        ${!calc.prz.poAtrasados.length ? html`<p class="small" style="color:var(--ok)">Nenhum pedido atrasado.</p>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Pedido</th><th>Fornecedor</th><th class="n">Falta</th><th class="n">Atraso</th></tr></thead><tbody>${calc.prz.poAtrasados.map(x=>html`<tr class="click" onClick=${()=>CTX.go('recebimento',{po:x.po.id})}><td class="tagnum">${nPedido(x.po.numero)}</td><td>${calc.fornMap.get(x.po.fornecedorId)?.nome}</td><td class="n">${faltaPO(x.po)} pç</td><td class="n" style="color:var(--bad);font-weight:700">${x.diasAtraso} d</td></tr>`)}</tbody></table></div>`}
      </div>
    </div>
    <div class="sect"><div class="sect-h"><h2>Desempenho por fornecedor</h2></div>
      ${!P.fornRows.length ? html`<${Empty} t="Sem pedidos no período"><//>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Fornecedor</th><th class="n">Pedidos</th><th class="n">Peças</th><th class="n">1ª entrega</th><th class="n">Entrega completa</th><th class="n">No prazo</th><th class="n">Com entrega parcial</th><th class="n">Em aberto</th></tr></thead>
        <tbody>${P.fornRows.map(r=>html`<tr><td><b>${calc.fornMap.get(r.fid)?.nome||'—'}</b></td><td class="n">${r.n}</td><td class="n">${num(r.pecas)}</td><td class="n">${fDias(r.lead1)}</td><td class="n">${fDias(r.leadT)}</td><td class="n">${r.avaliados?pct(r.noPrazo,r.avaliados):'—'}</td><td class="n">${r.parciais}</td><td class="n" style=${r.atrasados?'color:var(--bad);font-weight:700':''}>${r.abertos}${r.atrasados?` (${r.atrasados} atrasado${r.atrasados>1?'s':''})`:''}</td></tr>`)}</tbody></table></div>`}
    </div>
    <div class="grid2 sect">
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Pronta entrega × encomenda</h2><span class="muted">peças vendidas por mês</span></div>
        <div class="legend"><span><i style="background:var(--s1)"></i>Pronta entrega</span><span><i style="background:var(--s2)"></i>Encomenda</span></div>
        <${ColChart} buckets=${mix} series=${[{key:'p',label:'Pronta entrega',color:'var(--s1)'},{key:'e',label:'Encomenda',color:'var(--s2)'}]} fmtTick=${v=>num(v)} fmtVal=${v=>num(v)+' pç'} height=${210} label="Peças por tipo de venda nos últimos 6 meses"/>
        <${MixBar} a=${soma(mix,m=>m.vp)} b=${soma(mix,m=>m.ve)}/>
      </div>
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Tempo de entrega das encomendas</h2><span class="muted">da venda até o aluno receber</span></div>
        <${HBars} rows=${P.faixas.map(f=>({label:f.l,v:f.n}))} fmt=${v=>num(v)+' itens'}/>
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Mês</th><th class="n">Entregues</th><th class="n">Média</th></tr></thead><tbody>${encMes.map(r=>html`<tr><td>${MESES_L[+r.m.slice(5)-1]}</td><td class="n">${r.n}</td><td class="n">${fDias(r.med)}</td></tr>`)}</tbody></table></div>
      </div>
    </div>
  </div>`;
}

/* ================= PAINEL (DIREÇÃO) ================= */
function exportarPainel(per){
  const d=S.data; const A=agVendas(d,per); const R=agReceb(d,per);
  const vendas=[['Nº','Data','Hora','Aluno','Série','Turma','Responsável','Canal','Atendimento','Peças','Subtotal','Desconto','Total','Pago','Saldo','Pagamento','Situação']];
  const itens=[['Nº venda','Data','Aluno','Série','Produto','Categoria','Tamanho','Qtd','Preço unit.','Total','Tipo','Situação','Chegou em','Entregue em']];
  for (const v of A.vs.slice().sort((a,b)=>(a.data||'').localeCompare(b.data||''))){
    vendas.push([v.numero,fData(v.data),fHora(v.data),v.aluno?.nome,v.aluno?.serie,v.aluno?.turma,v.aluno?.responsavel,v.canal,nomeUsuario(v.vendedorId),soma(ativos(v),i=>i.qtd),subV(v),+v.desconto||0,totV(v),pagoV(v),saldoV(v),pagInfo(v)[0],situacaoVenda(v)[0]]);
    for (const i of ativos(v)) itens.push([v.numero,fData(v.data),v.aluno?.nome,v.aluno?.serie,i.nome,i.categoria||'',tamLabel(i.tamanho),i.qtd,i.preco,r2(i.qtd*i.preco),i.tipo==='pronta'?'Pronta entrega':'Encomenda',itemInfo(i)[0],i.chegouEm?fData(i.chegouEm):'',i.entregueEm?fData(i.entregueEm):'']);
  }
  const prod=[['Produto','Categoria','Tamanho','Peças','Receita']];
  for (const p of [...A.prod.values()].sort((a,b)=>b.receita-a.receita)) for (const [t,q] of Object.entries(p.tams).sort((a,b)=>tamIdx(a[0])-tamIdx(b[0]))) prod.push([p.nome,p.cat,tamLabel(t),q,'']);
  for (const p of [...A.prod.values()].sort((a,b)=>b.receita-a.receita)) prod.push([p.nome,p.cat,'TOTAL',p.pecas,r2(p.receita)]);
  const porDia=[[per.gran==='ano'?'Mês':per.gran==='mes'?'Dia':'Hora','Pedidos','Pronta entrega (R$)','Encomenda (R$)','Total (R$)']];
  for (const b of per.buckets){ const x=A.buckets.get(b.key)||{p:0,e:0,n:0}; porDia.push([b.full||b.label,x.n,r2(x.p),r2(x.e),r2(x.p+x.e)]); }
  const rec=[['Data','Nº venda','Aluno','Forma','Parcelas','Valor']]; for (const {v,p} of R.lista.sort((a,b)=>(a.p.data||'').localeCompare(b.p.data||''))) rec.push([fData(p.data),v.numero,v.aluno?.nome,p.forma,p.parcelas||1,+p.valor]);
  const resumo=[['Período',per.label],['Vendas (R$)',r2(A.total)],['Pedidos',A.n],['Peças',A.pecas],['Ticket médio (R$)',r2(A.ticket)],['Pronta entrega (R$)',r2(A.pronta)],['Encomenda (R$)',r2(A.enc)],['Peças pronta entrega',A.pP],['Peças encomenda',A.pE],['Recebido no período (R$)',r2(R.total)],[],['Forma de pagamento','Valor (R$)'],...[...R.formas.entries()].map(([k,v])=>[k,r2(v)])];
  const sheets=[{name:'Resumo',rows:resumo},{name:'Vendas',rows:vendas},{name:'Itens vendidos',rows:itens},{name:'Produtos',rows:prod},{name:per.gran==='ano'?'Por mês':per.gran==='mes'?'Por dia':'Por hora',rows:porDia},{name:'Recebimentos',rows:rec}];
  if (S.me.admin){ const dre=calcDRE(d,per); const fl=calcFluxo(d,per);
    sheets.push({name:'Mini DRE',rows:[['Linha','R$'],['Receita bruta de vendas',r2(dre.bruto)],['(-) Descontos e cupons',r2(dre.desc)],['(-) Taxas de pagamento',r2(dre.taxas)],['= Receita líquida',r2(dre.liquida)],['(-) Custo das peças vendidas',r2(dre.cmv)],['= Lucro bruto',r2(dre.lucroBruto)],['(-) Outras despesas',r2(dre.despesas)],['(-) Uniformes de professores',r2(dre.prof)],['Pago às confecções (caixa)',r2(dre.compras)],['= Resultado',r2(dre.resultado)],['Margem',dre.margem===null?'':Math.round(dre.margem*1000)/10+'%']]});
    sheets.push({name:'Fluxo de caixa',rows:[['Período','Entradas','Saídas','Saldo','Acumulado'],...fl.rows.map(r=>[r.label,r2(r.ent),r2(r.sai),r2(r.saldo),r2(r.acc)])]}); }
  const nomeArq=`uniformes-${per.gran==='dia'?per.ini:per.gran==='mes'?per.ini.slice(0,7):per.ini.slice(0,4)}.xlsx`;
  return exportarExcel(nomeArq, sheets);
}
function ViewPainel(){
  const {data, calc, go}=CTX; const [p,setP]=useState({gran:'mes',ref:hoje().slice(0,7)}); const [busy,setBusy]=useState(false);
  const per=periodo(p); const prev=periodo({gran:p.gran,ref:shiftRef(p,-1)}); const pl=PREV_LABEL[p.gran];
  const A=useMemo(()=>agVendas(data,per),[CTX.ver,p.gran,p.ref]); const B=useMemo(()=>agVendas(data,prev),[CTX.ver,p.gran,p.ref]);
  const R=useMemo(()=>agReceb(data,per),[CTX.ver,p.gran,p.ref]); const RB=useMemo(()=>agReceb(data,prev),[CTX.ver,p.gran,p.ref]);
  const prz=calc.prz;
  const alerts=[
    {n:prz.atrasadas.length, t:`encomenda(s) aguardando há mais de ${prz.prazo} dias`, sev:'bad', go:()=>go('encomendas',{filtro:'aguardando'})},
    {n:prz.poAtrasados.length, t:'pedido(s) ao fornecedor atrasado(s)', sev:'bad', go:()=>go('compras',{aba:'pedidos'})},
    {n:prz.paradas.length, t:`encomenda(s) prontas há mais de ${prz.prazoRet} dias sem retirada`, sev:'warn', go:()=>go('encomendas',{filtro:'chegou'})},
    {n:calc.abaixoMin, t:'tamanho(s) abaixo do estoque mínimo', sev:'warn', go:()=>go('compras',{aba:'sugestao'})},
    {n:calc.contasVencidas.length, t:'conta(s) a pagar vencida(s)', sev:'bad', go:()=>go('financeiro')},
    {v:brl(calc.aReceber), n:calc.aReceber>0?1:0, t:'a receber de responsáveis', sev:'warn', go:()=>go('historico',{pag:'pendentes',per:'tudo'})},
  ];
  const ativosAl=alerts.filter(a=>a.n>0);
  const buckets=per.buckets.map(b=>{ const x=A.buckets.get(b.key)||{p:0,e:0,n:0}; return {label:b.label, full:b.full, p:r2(x.p), e:r2(x.e), extra:x.n? x.n+' pedido(s)':null}; });
  const formas=[...R.formas.entries()].sort((a,b)=>b[1]-a[1]).map(([k,v])=>({label:k,v}));
  const top=[...A.prod.values()].sort((a,b)=>b.receita-a.receita).slice(0,10);
  const dV=delta(A.total,B.total,pl), dR=delta(R.total,RB.total,pl), dN=delta(A.n,B.n,pl), dT=delta(A.ticket,B.ticket,pl), dP=delta(A.pecas,B.pecas,pl);
  return html`<div>
    <div class="pagehead"><div><h1>Painel da direção</h1><p class="sub">Vendas efetivadas, recebimentos por forma de pagamento e o que está atrasado. Período: ${per.label}.</p></div>
      <div class="acts"><${PeriodoPicker} p=${p} set=${setP}/><button class="btn pri" disabled=${busy} onClick=${async()=>{ setBusy(true); await exportarPainel(per); setBusy(false); }}>${I('download')} Exportar Excel</button></div></div>
    <div class="sect-h"><h2>Avisos</h2><span class="muted">situação de hoje</span></div>
    ${!ativosAl.length ? html`<div class="al ok" style="cursor:default"><div class="ico">${I('check')}</div><div><div class="v">Tudo em dia</div><div class="t">Sem encomendas ou pedidos atrasados.</div></div></div>` :
      html`<div class="alerts">${ativosAl.map(a=>html`<button class=${'al '+a.sev} onClick=${a.go}><div class="ico">${I('alerta')}</div><div><div class="v">${a.v||num(a.n)}</div><div class="t">${a.t}</div></div></button>`)}</div>`}
    <div class="kpis sect">
      <${Kpi} hero l="Vendas efetivadas" v=${brl(A.total)} d=${dV.d} cls=${dV.cls}/>
      <${Kpi} l="Recebido no período" v=${brl(R.total)} d=${dR.d} cls=${dR.cls}/>
      <${Kpi} l="Pedidos" v=${num(A.n)} d=${dN.d} cls=${dN.cls}/>
      <${Kpi} l="Peças vendidas" v=${num(A.pecas)} d=${dP.d} cls=${dP.cls}/>
      <${Kpi} l="Ticket médio" v=${brl(A.ticket)} d=${dT.d} cls=${dT.cls}/>
    </div>
    <div class="card pad sect stack gap12">
      <div class="sect-h" style="margin:0"><h2>Vendas por ${p.gran==='ano'?'mês':p.gran==='mes'?'dia':'hora'}</h2><span class="muted">valor das vendas efetivadas, por tipo</span>
        <div class="legend right"><span><i style="background:var(--s1)"></i>Pronta entrega</span><span><i style="background:var(--s2)"></i>Encomenda</span></div></div>
      ${A.n ? html`<${ColChart} buckets=${buckets} series=${[{key:'p',label:'Pronta entrega',color:'var(--s1)'},{key:'e',label:'Encomenda',color:'var(--s2)'}]} label=${'Vendas por período em '+per.label}/>` : html`<${Empty} t="Nenhuma venda neste período"><//>`}
    </div>
    <div class="grid2 sect">
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Formas de pagamento</h2><span class="muted">valores recebidos no período</span></div>
        ${formas.length ? html`<${HBars} rows=${formas}/>` : html`<p class="small muted">Nenhum recebimento no período.</p>`}
      </div>
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Pronta entrega × encomenda</h2></div>
        <${MixBar} a=${A.pronta} b=${A.enc}/>
        <div class="small ink2">${num(A.pP)} peças de pronta entrega · ${num(A.pE)} peças por encomenda</div>
        <div class="kpis"><${Kpi} l="Encomenda até o aluno" v=${fDias(prz.mediaEntregar)}/><${Kpi} l="Pedido ao fornecedor" v=${fDias(prz.leadMedio)}/></div>
      </div>
    </div>
    <div class="grid2 sect">
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Pedidos por canal</h2><span class="muted">presencial, Layers, WhatsApp, e-mail</span></div>
        ${A.canais.size?html`<${HBars} rows=${[...A.canais.entries()].sort((a,b)=>b[1].v-a[1].v).map(([k,c])=>({label:k+' ('+c.n+')',v:c.v}))}/>`:html`<p class="small muted">Sem vendas no período.</p>`}</div>
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Cupons e promoções</h2><span class="muted">${brl(A.descCupom)} em descontos</span></div>
        ${A.cupons.size?html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Cupom</th><th class="n">Usos</th><th class="n">Desconto</th><th class="n">Vendas</th></tr></thead><tbody>${[...A.cupons.values()].map(c=>html`<tr><td class="mono b">${c.codigo}</td><td class="n">${c.n}</td><td class="n">${brl(c.desc)}</td><td class="n">${brl(c.vendas)}</td></tr>`)}</tbody></table></div>`:html`<p class="small muted">Nenhum cupom usado no período.</p>`}</div>
    </div>
    <${RankingAno} ano=${per.ini.slice(0,4)}/>
    <div class="sect"><div class="sect-h"><h2>Produtos mais vendidos</h2><span class="muted">${per.label}</span></div>
      ${!top.length ? html`<${Empty} t="Sem vendas no período"><//>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Produto</th><th>Tamanhos mais vendidos</th><th class="n">Peças</th><th class="n">Receita</th><th class="n">Participação</th></tr></thead>
        <tbody>${top.map(x=>html`<tr><td><b>${x.nome}</b><span class="sub">${x.cat}</span></td><td><div class="row gap4 wrap">${Object.entries(x.tams).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([t,q])=>html`<span class="row gap4 small"><${Tam} t=${t}/>${q}</span>`)}</div></td><td class="n">${num(x.pecas)}</td><td class="n b">${brl(x.receita)}</td><td class="n">${pct(x.receita,A.total)}</td></tr>`)}</tbody></table></div>`}
    </div>
    ${p.gran==='dia' && A.vs.length ? html`<div class="sect"><div class="sect-h"><h2>Vendas do dia</h2></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Hora</th><th>Nº</th><th>Aluno</th><th>Itens</th><th class="n">Total</th><th>Pagamento</th></tr></thead><tbody>${A.vs.slice().sort((a,b)=>(a.data||'').localeCompare(b.data||'')).map(v=>html`<tr><td>${fHora(v.data)}</td><td class="tagnum">${nVenda(v.numero)}</td><td>${v.aluno?.nome}</td><td class="small">${resumoItens(v)}</td><td class="n">${brl(totV(v))}</td><td>${Pill(pagInfo(v))}</td></tr>`)}</tbody></table></div></div>` : null}
  </div>`;
}

/* ================= FINANCEIRO (DIREÇÃO) ================= */
function LancModal({l, onClose}){
  const {data, calc}=CTX;
  const [f,setF]=useState(()=>({tipo:'fornecedor',fornecedorId:'',pedidoFornId:'',descricao:'',categoria:'Compras de uniformes',valor:'',competencia:hoje(),vencimento:hoje(),pago:true,dataPagamento:hoje(),forma:'PIX',...l,valor:fmtIn(l?.valor??'')}));
  const [busy,setBusy]=useState(false); const up=p=>setF(x=>({...x,...p}));
  const pos=data.pedidosForn.filter(po=>po.fornecedorId===f.fornecedorId&&!['rascunho','cancelado'].includes(statusPO(po))).sort((a,b)=>(b.numero||0)-(a.numero||0));
  async function ok(){
    const valor=r2(parseNum(f.valor)); if(!(valor>0)) return toast('Informe o valor.','erro'); if(f.tipo==='fornecedor'&&!f.fornecedorId) return toast('Escolha o fornecedor.','erro');
    const desc=f.descricao.trim() || (f.tipo==='fornecedor'? 'Pagamento '+(f.pedidoFornId? nPedido(data.pedidosForn.find(x=>x.id===f.pedidoFornId)?.numero):(calc.fornMap.get(f.fornecedorId)?.nome||'')) : f.categoria);
    setBusy(true); const id=f.id||uid();
    const body={tipo:f.tipo,fornecedorId:f.tipo==='fornecedor'?f.fornecedorId:null,pedidoFornId:f.tipo==='fornecedor'?(f.pedidoFornId||null):null,descricao:desc,categoria:f.tipo==='fornecedor'?'Compras de uniformes':f.categoria,valor,competencia:f.competencia||hoje(),vencimento:f.vencimento||f.competencia||hoje(),pago:!!f.pago,dataPagamento:f.pago?(f.dataPagamento||hoje()):null,forma:f.forma,criadoEm:f.criadoEm||agoraISO(),atualizadoEm:agoraISO(),por:S.me.id||null};
    const r=await salvar(()=>dbSet('financeiro',id,body),'Lançamento salvo');
    const pos=new Set([body.pedidoFornId, l?.pedidoFornId].filter(Boolean)); if (r) for (const pid of pos){ await aguardar(()=>S.data.financeiro.some(x=>x.id===id)); const tot=r2(soma(S.data.financeiro.filter(x=>x.pedidoFornId===pid&&x.pago),x=>x.valor)); await salvar(()=>dbUpdate('pedidosForn',pid,{pagoValor:tot})); }
    setBusy(false); if(r) onClose();
  }
  return html`<${Modal} title=${f.id?'Editar lançamento':'Novo lançamento'} onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${ok}>Salvar</button>`}>
    <div class="seg"><button class=${f.tipo==='fornecedor'?'on':''} onClick=${()=>up({tipo:'fornecedor'})}>Pagamento a fornecedor</button><button class=${f.tipo==='despesa'?'on':''} onClick=${()=>up({tipo:'despesa',categoria:CATS_DESPESA[0]})}>Outra despesa</button></div>
    ${f.tipo==='fornecedor' ? html`<div class="frow">
      <div class="fld"><label for="lc-forn">Fornecedor</label><select id="lc-forn" value=${f.fornecedorId} onChange=${e=>up({fornecedorId:e.target.value,pedidoFornId:''})}><option value="">Escolha…</option>${data.fornecedores.map(x=>html`<option value=${x.id}>${x.nome}</option>`)}</select></div>
      <div class="fld"><label for="lc-po">Pedido vinculado (opcional)</label><select id="lc-po" value=${f.pedidoFornId} onChange=${e=>up({pedidoFornId:e.target.value})}><option value="">Nenhum</option>${pos.map(po=>html`<option value=${po.id}>${nPedido(po.numero)} · ${fData(po.enviadoEm)}</option>`)}</select></div>
    </div>` : html`<div class="fld"><label for="lc-cat">Categoria</label><select id="lc-cat" value=${f.categoria} onChange=${e=>up({categoria:e.target.value})}>${CATS_DESPESA.map(c=>html`<option value=${c}>${c}</option>`)}</select></div>`}
    <div class="frow">
      <div class="fld"><label for="lc-desc">Descrição</label><input id="lc-desc" value=${f.descricao} placeholder="Ex.: boleto 1/2 do pedido" onInput=${e=>up({descricao:e.target.value})}/></div>
      <div class="fld"><label for="lc-valor">Valor (R$)</label><input id="lc-valor" class="num" inputmode="decimal" value=${f.valor} onInput=${e=>up({valor:e.target.value})}/></div>
    </div>
    <div class="frow">
      <div class="fld"><label for="lc-comp">Competência</label><input id="lc-comp" type="date" value=${f.competencia} onInput=${e=>up({competencia:e.target.value})}/><span class="hint">Mês em que entra no resultado (DRE)</span></div>
      <div class="fld"><label for="lc-venc">Vencimento</label><input id="lc-venc" type="date" value=${f.vencimento} onInput=${e=>up({vencimento:e.target.value})}/></div>
    </div>
    <div class="seg"><button class=${f.pago?'on':''} onClick=${()=>up({pago:true,dataPagamento:f.dataPagamento||hoje()})}>Já pago</button><button class=${!f.pago?'on':''} onClick=${()=>up({pago:false})}>A pagar</button></div>
    ${f.pago ? html`<div class="frow"><div class="fld"><label for="lc-dp">Data do pagamento</label><input id="lc-dp" type="date" value=${f.dataPagamento||''} onInput=${e=>up({dataPagamento:e.target.value})}/><span class="hint">Entra no fluxo de caixa nesta data</span></div>
      <div class="fld"><label for="lc-forma">Forma</label><select id="lc-forma" value=${f.forma} onChange=${e=>up({forma:e.target.value})}>${FORMAS.map(x=>html`<option value=${x}>${x}</option>`)}</select></div></div>` : null}
  <//>`;
}
function ViewFinanceiro(){
  const {data, calc, params}=CTX; const [p,setP]=useState({gran:'mes',ref:hoje().slice(0,7)}); const [m,setM]=useState(null); const [fs,setFs]=useState('periodo'); const [conf,setConf]=useState(null); const [busy,setBusy]=useState(false);
  useEffect(()=>{ if(params.lancarPO){ const po=data.pedidosForn.find(x=>x.id===params.lancarPO); if(po){ const v=soma(po.itens||[],i=>(recebidoItem(po,i.id)||i.qtd)*(+i.custo||0)); setM({tipo:'fornecedor',fornecedorId:po.fornecedorId,pedidoFornId:po.id,descricao:'Pagamento '+nPedido(po.numero),valor:v||'',competencia:(po.entregas||[])[0]?.data||hoje(),pago:false,vencimento:addDias(hoje(),15)}); } } },[params]);
  if (!CTX.admin) return html`<${Empty} t="Área da direção">O financeiro aparece só para quem tem acesso de direção.<//>`;
  const per=periodo(p); const dre=calcDRE(data,per); const fl=calcFluxo(data,per); const H=hoje();
  const aPagar=data.financeiro.filter(l=>!l.pago); const totAP=soma(aPagar,l=>l.valor);
  const lancs=data.financeiro.filter(l=>fs==='periodo'? (inPer(compFin(l),per)||(l.pago&&inPer(l.dataPagamento,per))) : fs==='apagar'? !l.pago : true).sort((a,b)=>(compFin(b)||'').localeCompare(compFin(a)||''));
  const semLanc=data.pedidosForn.filter(po=>(po.entregas||[]).length && !data.financeiro.some(l=>l.pedidoFornId===po.id));
  async function marcarPago(l){ await salvar(()=>dbUpdate('financeiro',l.id,{pago:true,dataPagamento:hoje(),atualizadoEm:agoraISO()}),'Marcado como pago'); }
  async function exportar(){ setBusy(true);
    await exportarExcel(`financeiro-${per.gran==='dia'?per.ini:per.gran==='mes'?per.ini.slice(0,7):per.ini.slice(0,4)}.xlsx`,[
      {name:'Mini DRE',rows:[['Período',per.label],['Receita bruta de vendas',r2(dre.bruto)],['(-) Descontos e cupons',r2(dre.desc)],['(-) Taxas de pagamento',r2(dre.taxas)],['= Receita líquida',r2(dre.liquida)],['(-) Custo das peças vendidas',r2(dre.cmv)],['= Lucro bruto',r2(dre.lucroBruto)],['(-) Outras despesas',r2(dre.despesas)],['(-) Uniformes de professores',r2(dre.prof)],['Pago às confecções (caixa)',r2(dre.compras)],['= Resultado',r2(dre.resultado)],['Margem',dre.margem===null?'':Math.round(dre.margem*1000)/10+'%']]},
      {name:'Fluxo de caixa',rows:[['Período','Entradas','Saídas','Saldo','Acumulado'],...fl.rows.map(r=>[r.label,r2(r.ent),r2(r.sai),r2(r.saldo),r2(r.acc)])]},
      {name:'Lançamentos',rows:[['Competência','Tipo','Descrição','Fornecedor','Pedido','Categoria','Valor','Vencimento','Situação','Pago em','Forma'],...data.financeiro.slice().sort((a,b)=>(compFin(a)||'').localeCompare(compFin(b)||'')).map(l=>[fData(compFin(l)),l.tipo==='fornecedor'?'Fornecedor':'Despesa',l.descricao,calc.fornMap.get(l.fornecedorId)?.nome||'',l.pedidoFornId?nPedido(data.pedidosForn.find(x=>x.id===l.pedidoFornId)?.numero):'',l.categoria,+l.valor,fData(l.vencimento),l.pago?'Pago':'A pagar',l.pago?fData(l.dataPagamento):'',l.forma||''])]},
    ]); setBusy(false); }
  return html`<div>
    <div class="pagehead"><div><h1>Financeiro</h1><p class="sub">Mini DRE por competência e fluxo de caixa por data de pagamento. Lance aqui os pagamentos aos fornecedores e outras despesas dos uniformes.</p></div>
      <div class="acts"><${PeriodoPicker} p=${p} set=${setP}/><button class="btn" disabled=${busy} onClick=${exportar}>${I('download')} Excel</button><button class="btn pri" onClick=${()=>setM({})}>${I('plus')} Lançar pagamento</button></div></div>
    ${m ? html`<${LancModal} l=${m} onClose=${()=>setM(null)}/>` : null}
    <div class="kpis">
      <${Kpi} hero l=${'Resultado · '+per.label} v=${brl(dre.resultado)} cls=${dre.resultado<0?'down':'up'} d=${dre.margem===null?'sem vendas no período':'margem de '+Math.round(dre.margem*100)+'%'}/>
      <${Kpi} l="Entradas de caixa" v=${brl(fl.ent)} d="recebimentos de vendas"/>
      <${Kpi} l="Saídas de caixa" v=${brl(fl.sai)} d="pagamentos lançados"/>
      <${Kpi} l="A receber de responsáveis" v=${brl(calc.aReceber)} d="todas as vendas em aberto"/>
      <${Kpi} l="A pagar" v=${brl(totAP)} cls=${calc.contasVencidas.length?'down':''} d=${calc.contasVencidas.length? calc.contasVencidas.length+' vencida(s)':aPagar.length+' lançamento(s)'}/>
    </div>
    <div class="grid2 sect" style="align-items:start">
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Mini DRE</h2><span class="muted">por competência · ${per.label}</span></div>
        <table class="dre"><tbody>
          <tr><td>Receita bruta de vendas</td><td>${brl(dre.bruto)}</td></tr>
          <tr class="sub"><td>(−) Descontos e cupons${dre.descCupom?' (cupons '+brl(dre.descCupom)+')':''}</td><td>${brl(-dre.desc)}</td></tr>
          <tr class="sub"><td>(−) Taxas de cartão, PIX e boleto</td><td>${brl(-dre.taxas)}</td></tr>
          <tr class="tot"><td>Receita líquida</td><td>${brl(dre.liquida)}</td></tr>
          <tr class="sub"><td>(−) Custo das peças vendidas</td><td>${brl(-dre.cmv)}</td></tr>
          <tr class="tot"><td>Lucro bruto</td><td>${brl(dre.lucroBruto)}</td></tr>
          <tr class="sub"><td>(−) Outras despesas</td><td>${brl(-dre.despesas)}</td></tr>
          <tr class="sub"><td>(−) Uniformes de professores (custo)</td><td>${brl(-dre.prof)}</td></tr>
          <tr class="res"><td>Resultado do período</td><td style=${dre.resultado<0?'color:var(--bad)':'color:var(--ok)'}>${brl(dre.resultado)}</td></tr>
        </tbody></table>
        <p class="tiny muted">Custo das peças pela tabela de precificação. Pagamentos às confecções (${brl(dre.compras)} no período) aparecem no fluxo de caixa.</p>
      </div>
      <div class="card pad stack gap12"><div class="sect-h" style="margin:0"><h2>Fluxo de caixa</h2><span class="muted">por data de pagamento</span></div>
        <div class="tblwrap" style="max-height:380px;overflow:auto"><table class="tbl"><thead><tr><th>${p.gran==='ano'?'Mês':'Dia'}</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Saldo</th><th class="n">Acumulado</th></tr></thead>
          <tbody>${fl.rows.filter(r=>p.gran!=='mes'||r.ent||r.sai||r.key<=H).map(r=>html`<tr class=${r.ent||r.sai?'':'dim'}><td>${r.label}</td><td class="n">${r.ent?brl(r.ent):'—'}</td><td class="n">${r.sai?brl(r.sai):'—'}</td><td class="n" style=${r.saldo<0?'color:var(--bad)':''}>${brl(r.saldo)}</td><td class="n b">${brl(r.acc)}</td></tr>`)}</tbody>
          <tfoot><tr><td>Total</td><td class="n">${brl(fl.ent)}</td><td class="n">${brl(fl.sai)}</td><td class="n">${brl(fl.ent-fl.sai)}</td><td></td></tr></tfoot></table></div>
      </div>
    </div>
    ${semLanc.length ? html`<div class="banner warn sect">${I('alerta')}<div class="grow stack gap6"><b>Pedidos recebidos sem pagamento lançado</b>${semLanc.slice(0,5).map(po=>html`<div class="row gap8 wrap small"><span class="grow">${nPedido(po.numero)} · ${calc.fornMap.get(po.fornecedorId)?.nome} · chegada em ${fData(po.entregas[0].data)}</span><button class="btn sm" onClick=${()=>{ const v=soma(po.itens||[],i=>recebidoItem(po,i.id)*(+i.custo||0)); setM({tipo:'fornecedor',fornecedorId:po.fornecedorId,pedidoFornId:po.id,descricao:'Pagamento '+nPedido(po.numero),valor:v||'',competencia:po.entregas[0].data,pago:false,vencimento:addDias(hoje(),15)}); }}>Lançar</button></div>`)}</div></div>` : null}
    <div class="sect"><div class="sect-h"><h2>Lançamentos</h2><div class="seg sm right">${[['periodo','Do período'],['apagar','A pagar'],['todos','Todos']].map(([k,l])=>html`<button class=${fs===k?'on':''} onClick=${()=>setFs(k)}>${l}</button>`)}</div></div>
      ${!lancs.length ? html`<${Empty} t="Nenhum lançamento">Lance os pagamentos aos fornecedores para ver o resultado do mês.<//>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Competência</th><th>Descrição</th><th class="n">Valor</th><th>Vencimento</th><th>Situação</th><th></th></tr></thead>
        <tbody>${lancs.map(l=>{ const venc=!l.pago&&l.vencimento&&l.vencimento<H; return html`<tr key=${l.id}>
          <td>${fData(compFin(l))}</td><td><b>${l.descricao}</b><span class="sub">${l.tipo==='fornecedor'?(calc.fornMap.get(l.fornecedorId)?.nome||'Fornecedor'):l.categoria}</span></td>
          <td class="n b">${brl(l.valor)}</td><td>${fData(l.vencimento)}</td>
          <td>${l.pago?Pill(['Pago em '+fDataC(l.dataPagamento),'ok']):venc?Pill(['Vencido','bad']):Pill(['A pagar','warn'])}</td>
          <td class="acts">${conf===l.id ? html`<span class="row gap4"><button class="btn sm" onClick=${()=>setConf(null)}>Voltar</button><button class="btn sm dangerfill" onClick=${async()=>{ await auditar('Lançamento financeiro excluído',l.descricao+' · '+brl(l.valor),'Excluído no financeiro',l); await salvar(()=>dbDel('financeiro',l.id),'Lançamento excluído'); setConf(null); }}>Excluir</button></span>` : html`<span class="row gap4" style="justify-content:flex-end">${!l.pago?html`<button class="btn sm ok" onClick=${()=>marcarPago(l)}>Marcar pago</button>`:null}<button class="icon-btn" aria-label="Editar" onClick=${()=>setM({...l})}>${I('edit','ic sm')}</button><button class="icon-btn" aria-label="Excluir" onClick=${()=>setConf(l.id)}>${I('trash','ic sm')}</button></span>`}</td></tr>`; })}</tbody></table></div>`}
    </div>
  </div>`;
}

/* ================= CADASTROS (DIREÇÃO) ================= */
function FornModal({f0, onClose}){
  const [f,setF]=useState({nome:'',contato:'',email:'',telefone:'',prazoDias:20,obs:'',ativo:true,...f0}); const [busy,setBusy]=useState(false); const up=x=>setF(o=>({...o,...x}));
  async function ok(){ if(!f.nome.trim()) return toast('Informe o nome.','erro'); setBusy(true); const id=f.id||uid();
    const r=await salvar(()=>dbSet('fornecedores',id,{nome:f.nome.trim(),contato:f.contato.trim(),email:f.email.trim(),telefone:f.telefone.trim(),prazoDias:parseInt(f.prazoDias)||20,condicaoPagamento:(f.condicaoPagamento||'').trim(),obs:f.obs,ativo:f.ativo!==false,atualizadoEm:agoraISO()}),'Fornecedor salvo'); setBusy(false); if(r) onClose(); }
  return html`<${Modal} title=${f.id?'Editar fornecedor':'Novo fornecedor'} onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${ok}>Salvar</button>`}>
    <div class="frow"><div class="fld"><label for="fo-nome">Nome</label><input id="fo-nome" value=${f.nome} onInput=${e=>up({nome:e.target.value})}/></div><div class="fld"><label for="fo-cont">Contato (nome)</label><input id="fo-cont" value=${f.contato} onInput=${e=>up({contato:e.target.value})}/></div></div>
    <div class="frow"><div class="fld"><label for="fo-email">E-mail para pedidos</label><input id="fo-email" type="email" value=${f.email} onInput=${e=>up({email:e.target.value})}/></div><div class="fld"><label for="fo-tel">Telefone</label><input id="fo-tel" value=${f.telefone} onInput=${e=>up({telefone:e.target.value})}/></div><div class="fld"><label for="fo-prazo">Prazo médio (dias)</label><input id="fo-prazo" type="number" min="1" value=${f.prazoDias} onInput=${e=>up({prazoDias:e.target.value})}/></div></div>
    <div class="fld"><label for="fo-cond">Condição de pagamento</label><input id="fo-cond" value=${f.condicaoPagamento||''} placeholder="Ex.: 50% no pedido e 50% na entrega" onInput=${e=>up({condicaoPagamento:e.target.value})}/></div>
    <div class="fld"><label for="fo-obs">Observações</label><textarea id="fo-obs" rows="2" value=${f.obs} onInput=${e=>up({obs:e.target.value})}></textarea></div>
  <//>`;
}
function ViewCadastros(){
  const {data, calc}=CTX; const [aba,setAba]=useState('produtos'); const [pm,setPm]=useState(null); const [fm,setFm]=useState(null);
  const [cfg,setCfg]=useState(()=>clone(data.config)); const [busy,setBusy]=useState(false);
  useEffect(()=>{ setCfg(clone(S.data.config)); },[aba]);
  if (!CTX.admin) return html`<${Empty} t="Área da direção">Cadastros aparecem só para quem tem acesso de direção.<//>`;
  const upC=x=>setCfg(o=>({...o,...x})); const upE=x=>setCfg(o=>({...o,escola:{...o.escola,...x}}));
  async function salvarCfg(){ setBusy(true); const body={...cfg,estoqueMinimo:parseInt(cfg.estoqueMinimo)||0,prazoEncomendaDias:parseInt(cfg.prazoEncomendaDias)||15,prazoRetiradaDias:parseInt(cfg.prazoRetiradaDias)||7,coberturaDias:parseInt(cfg.coberturaDias)||30}; await salvar(()=>dbSet('config','geral',body),'Configurações salvas'); setBusy(false); }
  const prods=data.produtos.slice().sort(byNome);
  return html`<div>
    <div class="pagehead"><div><h1>Cadastros</h1><p class="sub">Produtos e faixas de tamanho, confecções e regras do sistema. Preços e custos se ajustam em Precificação.</p></div></div>
    ${pm ? html`<${ProdutoModal} p=${pm} onClose=${()=>setPm(null)}/>` : null}${fm ? html`<${FornModal} f0=${fm} onClose=${()=>setFm(null)}/>` : null}
    <div class="subtabs"><button class=${aba==='produtos'?'on':''} onClick=${()=>setAba('produtos')}>Produtos e preços<span class="c">${data.produtos.length}</span></button><button class=${aba==='forn'?'on':''} onClick=${()=>setAba('forn')}>Fornecedores<span class="c">${data.fornecedores.length}</span></button><button class=${aba==='cfg'?'on':''} onClick=${()=>setAba('cfg')}>Configurações e acessos</button></div>
    ${aba==='produtos' ? html`<div class="stack gap12"><div class="row"><button class="btn pri right" onClick=${()=>setPm({})}>${I('plus')} Novo produto</button></div>
      ${!prods.length ? html`<${Empty} t="Nenhum produto cadastrado"><//>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Produto</th><th>Confecção</th><th>Faixas</th><th class="n">Preço</th><th class="n">Mín.</th><th>Status</th></tr></thead>
        <tbody>${prods.map(p=>html`<tr class=${'click'+(p.ativo===false?' dim':'')} onClick=${()=>setPm(p)} tabindex="0" onKeyDown=${e=>e.key==='Enter'&&setPm(p)}><td><span class="row gap6"><${UIco} sm nome=${p.nome}/><span><b>${p.nome}</b><span class="sub">${p.categoria}</span></span></span></td><td class="small">${calc.fornMap.get(p.fornecedorId)?.nome||'—'}</td><td class="small">${(p.variacoes||[]).map(v=>v.label).join(' · ')}</td><td class="n">${faixaPreco(p)}</td><td class="n">${temMinTam(p)?html`<span class="small">por tamanho</span>`:p.minimo??html`<span class="muted">${data.config.estoqueMinimo}</span>`}</td><td>${p.ativo===false?Pill(['Fora de venda','muted']):Pill(['À venda','ok'])}</td></tr>`)}</tbody></table></div>`}</div>` : null}
    ${aba==='forn' ? html`<div class="stack gap12"><div class="row"><button class="btn pri right" onClick=${()=>setFm({})}>${I('plus')} Novo fornecedor</button></div>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Fornecedor</th><th>E-mail</th><th>Telefone</th><th class="n">Prazo médio</th><th>Pagamento</th><th class="n">Produtos</th></tr></thead>
        <tbody>${data.fornecedores.slice().sort(byNome).map(f=>html`<tr class="click" onClick=${()=>setFm(f)} tabindex="0" onKeyDown=${e=>e.key==='Enter'&&setFm(f)}><td><b>${f.nome}</b><span class="sub">${f.contato||f.obs||''}</span></td><td>${f.email||'—'}</td><td>${f.telefone||'—'}</td><td class="n">${f.prazoDias||'—'} dias</td><td class="small">${f.condicaoPagamento||'—'}</td><td class="n">${data.produtos.filter(p=>p.fornecedorId===f.id).length}</td></tr>`)}</tbody></table></div></div>` : null}
    ${aba==='cfg' ? html`<div class="grid2" style="align-items:start">
      <div class="card pad stack gap12"><b>Dados da escola (recibo e e-mails)</b>
        <div class="fld"><label for="cf-nome">Nome</label><input id="cf-nome" value=${cfg.escola.nome} onInput=${e=>upE({nome:e.target.value})}/></div>
        <div class="frow"><div class="fld"><label for="cf-cnpj">CNPJ</label><input id="cf-cnpj" value=${cfg.escola.cnpj} onInput=${e=>upE({cnpj:e.target.value})}/></div><div class="fld"><label for="cf-tel">Telefone</label><input id="cf-tel" value=${cfg.escola.telefone} onInput=${e=>upE({telefone:e.target.value})}/></div></div>
        <div class="frow"><div class="fld"><label for="cf-email">E-mail</label><input id="cf-email" value=${cfg.escola.email} onInput=${e=>upE({email:e.target.value})}/></div><div class="fld"><label for="cf-end">Endereço</label><input id="cf-end" value=${cfg.escola.endereco} onInput=${e=>upE({endereco:e.target.value})}/></div></div>
        <div class="fld"><label for="cf-rod">Texto no rodapé do recibo</label><textarea id="cf-rod" rows="2" placeholder="Ex.: política de trocas" value=${cfg.rodapeRecibo} onInput=${e=>upC({rodapeRecibo:e.target.value})}></textarea></div>
        <b style="margin-top:6px">Regras</b>
        <div class="frow">
          <div class="fld"><label for="cf-min">Estoque mínimo padrão</label><input id="cf-min" type="number" min="0" value=${cfg.estoqueMinimo} onInput=${e=>upC({estoqueMinimo:e.target.value})}/><span class="hint">por tamanho</span></div>
          <div class="fld"><label for="cf-prazo">Prazo da encomenda (dias)</label><input id="cf-prazo" type="number" min="1" value=${cfg.prazoEncomendaDias} onInput=${e=>upC({prazoEncomendaDias:e.target.value})}/><span class="hint">depois disso, fica atrasada</span></div>
          <div class="fld"><label for="cf-ret">Alerta de retirada (dias)</label><input id="cf-ret" type="number" min="1" value=${cfg.prazoRetiradaDias} onInput=${e=>upC({prazoRetiradaDias:e.target.value})}/></div>
          <div class="fld"><label for="cf-cob">Cobertura de estoque (dias)</label><input id="cf-cob" type="number" min="1" value=${cfg.coberturaDias} onInput=${e=>upC({coberturaDias:e.target.value})}/><span class="hint">usa o giro de vendas na sugestão</span></div>
        </div>
        <div><button class="btn pri" disabled=${busy} onClick=${salvarCfg}>Salvar configurações</button></div>
      </div>
      <div class="card pad stack gap12"><b>Quem acessa o quê</b>
        ${S.mode==='api' ? html`<p class="small ink2">O acesso vem do login único do novameta.app. A Direção convida e muda o acesso em <b>Usuários</b>.</p>
          <div class="tblwrap"><table class="tbl"><thead><tr><th>Acesso</th><th>O que faz</th></tr></thead><tbody>
          <tr><td><b>Direção</b></td><td>Painel, financeiro e DRE, cadastros e preços, cupons, contagem de estoque, exclusões, usuários e tudo da secretaria</td></tr>
          <tr><td><b>Secretaria</b></td><td>Vendas, encomendas, chegada de produtos, entregas, trocas, histórico, estoque, alunos e compras</td></tr>
          <tr><td><b>Consulta</b></td><td>Só consulta, sem valores e sem registrar nada</td></tr></tbody></table></div>
          <p class="small">Seu acesso agora: <b>${PAPEIS_UNI[S.me.papel]}</b></p>` : html`
        <p class="small ink2">O acesso vem do nível de compartilhamento deste sistema no Claude.</p>
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Nível no compartilhamento</th><th>Acesso</th></tr></thead><tbody>
          <tr><td><b>Editor</b></td><td>Direção: painel, financeiro e DRE, cadastros e preços, além de tudo da secretaria</td></tr>
          <tr><td><b>Contributor</b></td><td>Vendedor: vendas, encomendas, chegada de produtos, entregas, histórico, alunos e compras</td></tr>
          <tr><td><b>Viewer</b></td><td>Só consulta, sem registrar nada</td></tr></tbody></table></div>
        <p class="small ink2">Os lançamentos financeiros só são lidos por quem é Editor. Preços, produtos e fornecedores só são alterados pela direção.</p>
        <p class="small">Seu acesso agora: <b>${S.mode==='local'?'demonstração local':S.me.owner?'dono do sistema':S.me.admin?'Editor (direção)':'Contributor (vendedor)'}</b></p>`}
      </div>
      <div class="card pad stack gap12"><b>Teste de impressão</b><p class="small ink2">Gera um pedido de exemplo (marcado como TESTE) para conferir a impressora térmica de 58 mm e a etiqueta. Não entra em nenhum relatório.</p>
        <div class="row gap8 wrap"><button class="btn pri" onClick=${()=>cupomTermico(vendaTeste())}>${I('file')} Cupom 58 mm de teste</button><button class="btn" onClick=${()=>etiquetaPDF(vendaTeste(),[vendaTeste().itens[1]])}>${I('tag')} Etiqueta de teste</button><button class="btn" onClick=${()=>reciboPDF(vendaTeste())}>${I('download')} Recibo A4 de teste</button></div>
        ${window.claude ? html`<p class="tiny muted">No celular: baixe o PDF e mande para o app da impressora Bluetooth (ex.: RawBT ou o app do fabricante). No sistema publicado no Hostinger, o botão imprime direto.</p>` : html`<${EscolhaImpressora}/>`}</div>
    </div>` : null}
  </div>`;
}

/* ================= APP ================= */
const VIEWS={usuarios:ViewUsuarios,trocas:ViewTrocas,professores:ViewProfessores,auditoria:ViewAuditoria,conferencia:ViewConferencia,consulta:ViewConsulta,cupons:ViewCupons,precificacao:ViewPrecificacao,venda:ViewVenda,encomendas:ViewEncomendas,recebimento:ViewRecebimento,historico:ViewHistorico,estoque:ViewEstoque,alunos:ViewAlunos,compras:ViewCompras,prazos:ViewPrazos,painel:ViewPainel,financeiro:ViewFinanceiro,cadastros:ViewCadastros};
function navDe(perfil, calc){
  const b={
    venda:{id:'venda',label:'Nova venda',icon:'venda'},
    encomendas:{id:'encomendas',label:'Encomendas',icon:'encomendas',bdg:calc.prz.atrasadas.length||calc.prz.prontas.length||0,bk:calc.prz.atrasadas.length?'bad':''},
    recebimento:{id:'recebimento',label:'Chegada de produtos',icon:'chegada',bdg:calc.abertosPO.length,bk:calc.prz.poAtrasados.length?'bad':''},
    historico:{id:'historico',label:'Histórico',icon:'historico'},
    estoque:{id:'estoque',label:'Estoque',icon:'estoque'},
    alunos:{id:'alunos',label:'Alunos',icon:'alunos'},
    compras:{id:'compras',label:'Compras',icon:'compras',bdg:calc.sugSkus,bk:'warn'},
    prazos:{id:'prazos',label:'Prazos e entregas',icon:'prazos'},
    painel:{id:'painel',label:'Painel',icon:'painel',bdg:calc.prz.atrasadas.length+calc.prz.poAtrasados.length+calc.contasVencidas.length,bk:'bad'},
    financeiro:{id:'financeiro',label:'Financeiro e DRE',icon:'financeiro',bdg:calc.contasVencidas.length,bk:'bad'},
    cadastros:{id:'cadastros',label:'Cadastros',icon:'cadastros'},
    conferencia:{id:'conferencia',label:'Conferências',icon:'check',bdg:calc.confPend,bk:'warn'},
    precificacao:{id:'precificacao',label:'Precificação',icon:'tag'},
    cupons:{id:'cupons',label:'Cupons',icon:'financeiro'},
    consulta:{id:'consulta',label:'Consulta',icon:'eye'},
    trocas:{id:'trocas',label:'Trocas e devoluções',icon:'swap'},
    professores:{id:'professores',label:'Professores',icon:'alunos'},
    auditoria:{id:'auditoria',label:'Histórico de alterações',icon:'historico'},
  };
  if (perfil==='consulta') return [{t:'Consulta',items:[b.consulta]}];
  const usuarios = S.mode==='api' ? [{id:'usuarios',label:'Usuários',icon:'alunos'}] : [];
  if (perfil==='direcao') return [{t:'Direção e financeiro',items:[b.painel,b.financeiro,b.precificacao,b.cupons,b.prazos,b.compras,b.cadastros,b.auditoria,...usuarios]},{t:'Secretaria',items:[b.venda,b.encomendas,b.trocas,b.recebimento,b.conferencia,b.historico,b.estoque,b.professores,b.alunos]}];
  return [{t:'Atendimento',items:[b.venda,b.encomendas,b.trocas,b.recebimento,b.conferencia,b.historico]},{t:'Apoio',items:[b.estoque,b.professores,b.alunos,b.compras,b.prazos]}];
}
function Toasts({list}){
  return html`<div class="toasts" role="status" aria-live="polite">${list.map(t=>html`<div class=${'toast '+t.kind} key=${t.id}>${t.msg}</div>`)}</div>`;
}
function EscolhaPerfil({onPick}){
  const adm=S.me.admin;
  return html`<div class="gate"><div class="gate-in">
    <div><${Logo} h=${72}/><span class="tagnum" style="display:block;margin-top:12px">${S.data.config.escola.nome}</span><h1>Uniformes</h1><p class="lead">Escolha como você vai usar o sistema agora. Dá para trocar depois pelo menu.</p></div>
    <div class="gate-opts">
      <button class="gopt" onClick=${()=>onPick('vendedor')}><span class="tagline">Secretaria</span><h2>Vendedor</h2><ul><li>Registrar vendas e encomendas</li><li>Lançar chegada de produtos do fornecedor</li><li>Entregar encomendas e imprimir recibo</li><li>Histórico, estoque e alunos</li></ul></button>
      <button class="gopt" disabled=${!adm} onClick=${()=>adm&&onPick('direcao')}><span class="tagline">Gestão</span><h2>Direção</h2><ul><li>Painel de vendas por dia, mês e ano</li><li>Formas de pagamento e exportação em Excel</li><li>Pagamentos a fornecedores, mini DRE e fluxo de caixa</li><li>Avisos de atraso, cadastros e preços</li></ul>
        ${!adm ? html`<span class="small" style="color:var(--warn)">Disponível para quem tem acesso de Editor. Peça à direção.</span>` : null}</button>
      <button class="gopt" onClick=${()=>onPick('consulta')}><span class="tagline">Consulta</span><h2>Só consulta</h2><ul><li>Encomendas em aberto por aluno</li><li>Uniformes comprados</li><li>Sem valores</li></ul></button>
    </div>
    ${S.mode==='local' ? html`<p class="small muted">Você está vendo uma demonstração com dados de exemplo, salvos só neste navegador.</p>` : null}
  </div></div>`;
}
function App(){
  const [ver,setVer]=useState(S.ver);
  useEffect(()=>{ const f=v=>setVer(v); S.subs.add(f); setVer(S.ver); return ()=>S.subs.delete(f); },[]);
  const [toasts,setToasts]=useState([]); toastSet=setToasts;
  const [perfil,setPerfil]=useState(()=>lsGet('nm-uniformes-perfil'));
  const [view,setView]=useState(()=>lsGet('nm-uniformes-view'));
  const [params,setParams]=useState({});
  const [names,setNames]=useState({}); const [navOpen,setNavOpen]=useState(false);
  const calc=useMemo(()=>computeAll(S.data),[ver]);
  useEffect(()=>{ if(S.mode==='api'){ setNames(S.nomes||{}); return; } if(!S.user) return; const ids=new Set(); S.data.vendas.forEach(v=>{ if(v.vendedorId) ids.add(v.vendedorId); (v.log||[]).forEach(l=>l.por&&ids.add(l.por)); }); S.data.ajustes.forEach(a=>a.por&&ids.add(a.por)); if(S.me.id) ids.add(S.me.id); const arr=[...ids].filter(x=>x!=='local'); if(!arr.length) return;
    S.user.profiles(arr).then(ps=>{ const o={}; arr.forEach(id=>o[id]=ps[id]?.name||''); setNames(prev=>JSON.stringify(prev)===JSON.stringify(o)?prev:o); }).catch(()=>{}); },[ver]);
  const admin=S.me.admin; let pf=perfil==='direcao'&&!admin?'vendedor':perfil; if (S.mode==='db' && S.me.canWrite===false) pf='consulta';
  // Na API o papel vem do login: Direção, Secretaria (tela de vendedor) ou Consulta.
  if (S.mode==='api') pf = S.me.papel==='direcao' ? 'direcao' : S.me.papel==='secretaria' ? 'vendedor' : 'consulta';
  const go=(v,p={})=>{ setNavOpen(false); setView(v); setParams({...p,_t:Date.now()}); lsSet('nm-uniformes-view',v); try{ window.scrollTo(0,0); }catch{} };
  Object.assign(CTX,{data:S.data, calc, go, params, ver, perfil:pf, admin, names});
  const toastsEl=html`<${Toasts} list=${toasts} set=${setToasts}/>`;
  const carregando = S.mode==='init' || (S.mode==='db' && !(S.loaded.produtos && S.loaded.vendas && S.loaded.config));
  if (carregando) return html`<div class="gate"><div class="loading"><span class="spin"></span>Carregando uniformes…</div></div>`;
  if (S.mode==='api' && !S.sessao && !S.criarSenha && !/[?&]entrar\b/.test(location.search)){ irParaPortal(); return html`<div class="gate"><div class="loading"><span class="spin"></span>Abrindo o login do Portal…</div></div>`; }
  if (S.mode==='api' && !S.sessao && !S.criarSenha) return html`<${Login} key=${S.ver}/>${toastsEl}`;
  if (S.mode==='api' && S.criarSenha) return html`<${CriarSenha}/>${toastsEl}`;
  if (!pf) return html`<${EscolhaPerfil} onPick=${p=>{ setPerfil(p); lsSet('nm-uniformes-perfil',p); const first=p==='direcao'?'painel':p==='consulta'?'consulta':'venda'; setView(first); lsSet('nm-uniformes-view',first); }}/>${toastsEl}`;
  const nav=navDe(pf,calc); const ids=nav.flatMap(g=>g.items.map(i=>i.id)); const cur=ids.includes(view)?view:ids[0]; const V=VIEWS[cur];
  return html`<div class="shell">
    <header class="topbar"><div class="t"><${Logo} h=${32}/><span>Nova Meta Uniformes</span></div><button class="menu-btn" aria-label="Abrir menu" aria-expanded=${navOpen} onClick=${()=>setNavOpen(true)}>${I('menu')}</button></header>
    ${navOpen?html`<div class="side-veu" onClick=${()=>setNavOpen(false)}></div>`:null}
    <nav class=${'side'+(navOpen?' open':'')} aria-label="Menu">
      <button class="side-x" aria-label="Fechar menu" onClick=${()=>setNavOpen(false)}>${I('x')}</button>
      <div class="brand"><${Logo} h=${40}/><div><b>Nova Meta Uniformes</b><span>Colégio Nova Meta</span></div></div>
      ${nav.map(g=>html`<div class="navg"><h4>${g.t}</h4>${g.items.map(it=>html`<button class=${'navb'+(cur===it.id?' on':'')} aria-current=${cur===it.id?'page':null} onClick=${()=>go(it.id)}>${I(it.icon)}<span>${it.label}</span>${it.bdg?html`<span class=${'bdg '+(it.bk||'')}>${it.bdg}</span>`:null}</button>`)}</div>`)}
      <div class="side-foot">
        <div><span class="who">${S.me.id && S.me.id!=='local' ? (names[S.me.id]||'Você') : S.mode==='local'?'Demonstração':'Você'}</span>
        <span class="lvl">${S.mode==='api'?PAPEIS_UNI[S.me.papel]:pf==='direcao'?'Direção':pf==='consulta'?'Consulta':'Secretaria'}</span></div>
        <div class="foot-acts">
        ${S.mode==='api' ? html`<a class="swap" href="../">${I('home','ic sm')} Portal</a>` : null}
        <${BotaoTema}/>
        ${S.mode==='api' ? html`<button class="swap" onClick=${sairApi}>${I('sair','ic sm')} Sair</button>`
          : html`<button class="swap" onClick=${()=>{ setPerfil(null); lsSet('nm-uniformes-perfil',null); }}>${I('swap','ic sm')} Trocar acesso</button>`}
        </div>
      </div>
    </nav>
    <main class="main"><div class="main-in">
      ${S.mode==='local' ? html`<div class="banner">${I('alerta')}<span><b>Modo demonstração.</b> Os dados são exemplos e ficam só neste navegador. Aberto pelo Claude, o sistema usa a base compartilhada da equipe.</span></div>` : null}
      
      <${CatalogoInicial}/>
      ${S.offline ? html`<div class="banner warn" role="status">${I('alerta')}<span><b>Sem conexão.</b> As telas mostram o último dado carregado. O que você salvar agora pode falhar; tente de novo quando a internet voltar.</span></div>` : null}
      ${S.erro ? html`<div class="banner warn">${I('alerta')}<span>Parte dos dados não carregou. Recarregue a página; se continuar, confira seu acesso.</span></div>` : null}
      <${V} key=${cur}/>
    </div></main>
    ${toastsEl}
  </div>`;
}
render(html`<${App}/>`, document.getElementById('app'));
boot();
