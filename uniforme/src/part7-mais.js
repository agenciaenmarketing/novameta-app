/* ================= ação forçada com motivo (registra auditoria) ================= */
function MotivoModal({titulo, texto, okLabel='Confirmar', onClose, onOk}){
  const [m,setM]=useState(''); const [busy,setBusy]=useState(false);
  return html`<${Modal} title=${titulo} onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Voltar</button><button class="btn dangerfill" disabled=${busy||m.trim().length<4} onClick=${async()=>{ setBusy(true); await onOk(m.trim()); setBusy(false); onClose(); }}>${okLabel}</button>`}>
    <p>${texto}</p>
    <div class="fld"><label for="mt-mot">Motivo (fica registrado no histórico de alterações)</label><textarea id="mt-mot" rows="3" value=${m} onInput=${e=>setM(e.target.value)} placeholder="Ex.: pedido lançado em duplicidade"></textarea></div>
  <//>`;
}
async function excluirVendaForcado(v, motivo){ await auditar('Venda excluída','Venda nº '+nVenda(v.numero)+' · '+(v.aluno?.nome||''),motivo,v); return salvar(()=>dbDel('vendas',v.id),'Venda excluída'); }
async function excluirItemForcado(v, it, motivo){ const now=agoraISO(); await auditar('Item de encomenda excluído','Venda nº '+nVenda(v.numero)+' · '+it.nome+' '+tamLabel(it.tamanho),motivo,it);
  return salvar(()=>dbUpdate('vendas',v.id,{itens:(v.itens||[]).filter(i=>i.id!==it.id),atualizadoEm:now,log:[...(v.log||[]),{em:now,por:S.me.id||null,acao:'Item excluído pela direção: '+it.nome+' '+tamLabel(it.tamanho)+' · '+motivo}]}),'Item excluído'); }
async function excluirPedidoForcado(po, motivo){ await auditar('Pedido ao fornecedor excluído',nPedido(po.numero),motivo,po); return salvar(()=>dbDel('pedidosForn',po.id),'Pedido excluído'); }
async function cancelarPedido(po, motivo){ const now=agoraISO(); const temEnt=(po.entregas||[]).length>0;
  await auditar(temEnt?'Saldo de pedido cancelado':'Pedido ao fornecedor cancelado',nPedido(po.numero),motivo,null);
  return salvar(()=>dbUpdate('pedidosForn',po.id,temEnt?{saldoEncerrado:true,encerradoEm:now,log:[...(po.log||[]),{em:now,por:S.me.id||null,acao:'Restante cancelado: '+motivo}]}:{status:'cancelado',canceladoEm:now,log:[...(po.log||[]),{em:now,por:S.me.id||null,acao:'Pedido cancelado: '+motivo}]}), temEnt?'Restante do pedido cancelado':'Pedido cancelado'); }

/* ================= TROCAS E DEVOLUÇÕES ================= */
function ViewTrocas(){
  const {data, calc}=CTX; const [q,setQ]=useState(''); const [vid,setVid]=useState(null); const [acoes,setAcoes]=useState({}); const [troca,setTroca]=useState(null);
  const [cond,setCond]=useState(false); const [forma,setForma]=useState('PIX'); const [motivo,setMotivo]=useState(''); const [busy,setBusy]=useState(false);
  const v=vid? data.vendas.find(x=>x.id===vid) : null; const nq=norm(q);
  const res=q.trim()? data.vendas.filter(x=>!x.cancelada&&(String(x.numero)===q.trim()||nVenda(x.numero)===q.trim()||norm(x.aluno?.nome).includes(nq))).sort((a,b)=>(b.data||'').localeCompare(a.data||'')).slice(0,8) : [];
  useEffect(()=>{ setAcoes({}); setCond(false); setMotivo(''); },[vid]);
  let nv=null, dif=0;
  if (v){ const now=agoraISO(); let itens=clone(v.itens||[]); const novos=[];
    for (const [iid,a] of Object.entries(acoes)){ const it=itens.find(i=>i.id===iid); if(!it) continue;
      if (a.tipo==='devolver'){ it.status='devolvido'; it.devolvidoEm=now; }
      if (a.tipo==='trocar'){ it.status='trocado'; it.trocadoEm=now; novos.push({id:uid(),...a.novo,qtd:it.qtd,status:a.novo.tipo==='pronta'?'entregue':'aguardando',chegouEm:null,entregueEm:a.novo.tipo==='pronta'?now:null,trocaDe:it.id}); } }
    nv={...v,itens:[...itens,...novos]}; nv.desconto=Math.min(+v.desconto||0, subV(nv)); dif=r2(totV(nv)-pagoV(v)); }
  const nAc=Object.keys(acoes).length;
  async function confirmar(){
    if (!nAc) return toast('Escolha ao menos um item para trocar ou devolver.','erro'); if (!cond) return toast('Confirme que as peças estão sem lavar e sem uso.','erro');
    setBusy(true); const now=agoraISO(); const pag=[...(v.pagamentos||[])];
    if (dif>0.005) pag.push({id:uid(),valor:dif,forma,parcelas:1,data:hoje(),em:now,por:S.me.id||null,obs:'Diferença de troca'});
    if (dif<-0.005) pag.push({id:uid(),valor:dif,forma,parcelas:1,data:hoje(),em:now,por:S.me.id||null,estorno:true,obs:'Devolução ao responsável'});
    const reg={id:uid(),em:now,por:S.me.id||null,motivo,itens:Object.entries(acoes).map(([iid,a])=>{ const it=v.itens.find(i=>i.id===iid); return {de:it.nome+' '+tamLabel(it.tamanho), tipo:a.tipo, para:a.novo? a.novo.nome+' '+tamLabel(a.novo.tamanho):null}; }), diferenca:dif};
    const resumo=reg.itens.map(x=>x.tipo==='trocar'?`troca ${x.de} → ${x.para}`:`devolução ${x.de}`).join('; ');
    const ok=await salvar(()=>dbUpdate('vendas',v.id,{itens:nv.itens,desconto:nv.desconto,pagamentos:pag,trocas:[...(v.trocas||[]),reg],atualizadoEm:now,log:[...(v.log||[]),{em:now,por:S.me.id||null,acao:'Troca/devolução: '+resumo+(dif?` · ${dif>0?'recebido':'devolvido'} ${brl(Math.abs(dif))}`:'')}]}),'Troca/devolução registrada');
    setBusy(false); if (ok){ setAcoes({}); setCond(false); setMotivo(''); }
  }
  const hist=[]; data.vendas.forEach(x=>(x.trocas||[]).forEach(t=>hist.push({v:x,t}))); hist.sort((a,b)=>(b.t.em||'').localeCompare(a.t.em||''));
  return html`<div>
    <div class="pagehead"><div><h1>Trocas e devoluções</h1><p class="sub">A peça volta para o estoque, a nova sai do estoque (ou vira encomenda) e a diferença de valor é cobrada ou devolvida ao responsável, tudo registrado na venda.</p></div></div>
    ${troca?html`<${TrocaModal} it=${troca} onClose=${()=>setTroca(null)} onOk=${n=>{ setAcoes(a=>({...a,[troca.id]:{tipo:'trocar',novo:n}})); setTroca(null); }}/>`:null}
    <div class="grid2" style="align-items:start">
      <div class="stack gap12">
        <${SearchBox} id="tr-busca" value=${q} onInput=${setQ} placeholder="Nº da venda ou nome do aluno"/>
        ${res.map(x=>html`<button class=${'al'+(vid===x.id?' sel':'')} onClick=${()=>{ setVid(x.id); setQ(''); }}><div class="grow"><b>${x.aluno?.nome}</b> <span class="tagnum">nº ${nVenda(x.numero)}</span><div class="small muted">${fData(x.data)} · ${resumoItens(x,3)}</div></div></button>`)}
        ${v ? html`<div class="card pad stack gap12">
          <div class="row gap8"><b>Venda nº ${nVenda(v.numero)}</b><span class="small muted">${v.aluno?.nome} · ${fData(v.data)}</span><button class="btn ghost sm right" onClick=${()=>setVid(null)}>Trocar venda</button></div>
          ${ativos(v).map(it=>{ const a=acoes[it.id]; const pode=it.status==='entregue'; return html`<div class="row gap8 wrap" style="border-bottom:1px dashed var(--line);padding-bottom:8px"><${UIco} sm nome=${it.nome}/><span class="grow">${it.nome} <${Tam} t=${it.tamanho}/> ${it.qtd>1?'× '+it.qtd:''} <span class="muted small">${brl(it.preco)}</span>${a?html`<br/><b class="small">${a.tipo==='devolver'?'Será devolvido':'Troca por '+a.novo.nome+' '+tamLabel(a.novo.tamanho)}</b>`:null}</span>
            ${!pode?html`<span class="small muted">${itemInfo(it)[0]}</span>`: a? html`<button class="btn sm ghost" onClick=${()=>setAcoes(x=>{ const n={...x}; delete n[it.id]; return n; })}>Desfazer</button>` : html`<button class="btn sm" onClick=${()=>setTroca(it)}>Trocar</button><button class="btn sm" onClick=${()=>setAcoes(x=>({...x,[it.id]:{tipo:'devolver'}}))}>Devolver</button>`}</div>`; })}
          ${nAc ? html`<div class="note">${dif>0.005?html`<b>O responsável paga ${brl(dif)} de diferença.</b>`:dif<-0.005?html`<b>Devolver ${brl(-dif)} ao responsável.</b>`:html`<b>Sem diferença de valor.</b>`} Total da venda passa de ${brl(totV(v))} para ${brl(totV(nv))}.</div>
            ${Math.abs(dif)>0.005?html`<div class="fld"><label for="tr-forma">${dif>0?'Forma de recebimento':'Forma da devolução'}</label><select id="tr-forma" value=${forma} onChange=${e=>setForma(e.target.value)}>${FORMAS.map(x=>html`<option value=${x}>${x}</option>`)}</select></div>`:null}
            <div class="fld"><label for="tr-mot">Motivo</label><input id="tr-mot" value=${motivo} placeholder="Ex.: tamanho pequeno" onInput=${e=>setMotivo(e.target.value)}/></div>
            <label class="check"><input type="checkbox" checked=${cond} onChange=${e=>setCond(e.target.checked)}/> Conferi: peças sem lavar e sem uso</label>
            <button class="btn pri" disabled=${busy} onClick=${confirmar}>Registrar troca/devolução</button>` : html`<p class="small muted">Só peças já entregues podem ser trocadas ou devolvidas.</p>`}
        </div>` : !q ? html`<${Empty} t="Busque a venda">Digite o número do pedido ou o nome do aluno.<//>` : null}
      </div>
      <div class="stack gap12"><div class="sect-h" style="margin:0"><h2>Últimas trocas e devoluções</h2></div>
        ${!hist.length?html`<p class="small muted">Nenhuma registrada.</p>`:html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Data</th><th>Aluno</th><th>O que mudou</th><th class="n">Diferença</th></tr></thead><tbody>${hist.slice(0,40).map(({v:x,t})=>html`<tr><td>${fData(t.em)}</td><td>${x.aluno?.nome}<span class="sub">nº ${nVenda(x.numero)}</span></td><td class="small">${t.itens.map(i=>i.tipo==='trocar'?`${i.de} → ${i.para}`:`Devolveu ${i.de}`).join('; ')}${t.motivo?html`<span class="sub">${t.motivo}</span>`:null}</td><td class="n" style=${t.diferenca<0?'color:var(--bad)':''}>${t.diferenca?brl(t.diferenca):'—'}</td></tr>`)}</tbody></table></div>`}
      </div>
    </div>
  </div>`;
}

/* ================= UNIFORMES DE PROFESSORES ================= */
function ViewProfessores(){
  const {data, calc}=CTX; const [m,setM]=useState(false); const [f,setF]=useState('');
  const [prof,setProf]=useState(''); const [dt,setDt]=useState(hoje()); const [itens,setItens]=useState([]); const [obs,setObs]=useState(''); const [np,setNp]=useState(''); const [nt,setNt]=useState(''); const [nq,setNq]=useState('1'); const [busy,setBusy]=useState(false); const [canc,setCanc]=useState(null);
  const prods=data.produtos.filter(p=>p.ativo!==false&&tamanhosDe(p).length).sort((a,b)=>(a.categoria==='Professor'?0:1)-(b.categoria==='Professor'?0:1)||byNome(a,b));
  const pSel=calc.prodMap.get(np); const tams=tamanhosDe(pSel);
  const nomes=[...new Set(data.professores.map(x=>x.professor).filter(Boolean))].sort();
  function add(){ if(!pSel||!nt) return toast('Escolha a peça e o tamanho.','erro'); const q=parseInt(nq)||0; if(q<=0) return; setItens(x=>[...x,{id:uid(),produtoId:np,nome:pSel.nome,tamanho:nt,qtd:q,custo:custoDe(pSel,nt)||0}]); setNq('1'); }
  async function salvarSaida(){ if(!prof.trim()) return toast('Informe o professor.','erro'); if(!itens.length) return toast('Adicione as peças.','erro'); setBusy(true);
    const ok=await salvar(()=>dbSet('professores',uid(),{professor:prof.trim(),data:dt||hoje(),itens,obs:obs.trim(),cancelada:false,criadoEm:agoraISO(),por:S.me.id||null}),'Saída registrada');
    setBusy(false); if(ok){ setItens([]); setObs(''); setM(false); } }
  const lista=data.professores.filter(x=>!f||x.professor===f).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const ano=hoje().slice(0,4); const doAno=data.professores.filter(x=>!x.cancelada&&(x.data||'').startsWith(ano));
  return html`<div>
    <div class="pagehead"><div><h1>Uniformes de professores</h1><p class="sub">Peças entregues sem cobrança. A saída baixa o estoque e o custo entra na DRE como despesa da BU de Uniforme.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>CTX.go('compras',{aba:'montar'})}>Comprar para professores</button><button class="btn pri" onClick=${()=>setM(true)}>${I('plus')} Registrar entrega</button></div></div>
    ${canc?html`<${MotivoModal} titulo="Cancelar entrega" texto=${'As peças entregues a '+canc.professor+' voltam para o estoque e o custo sai da DRE.'} okLabel="Cancelar entrega" onClose=${()=>setCanc(null)} onOk=${async mt=>{ await auditar('Entrega a professor cancelada',canc.professor+' · '+fData(canc.data),mt,canc); await salvar(()=>dbUpdate('professores',canc.id,{cancelada:true,motivoCancelamento:mt}),'Entrega cancelada'); }}/>`:null}
    ${m?html`<${Modal} wide title="Entrega de uniforme a professor" onClose=${()=>setM(false)} footer=${html`<button class="btn" onClick=${()=>setM(false)}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${salvarSaida}>Registrar saída</button>`}>
      <div class="frow"><div class="fld"><label for="pf-nome">Professor(a)</label><input id="pf-nome" list="dl-prof" value=${prof} onInput=${e=>setProf(e.target.value)}/><datalist id="dl-prof">${nomes.map(n=>html`<option value=${n}/>`)}</datalist></div><div class="fld"><label for="pf-data">Data</label><input id="pf-data" type="date" value=${dt} onInput=${e=>setDt(e.target.value)}/></div></div>
      <div class="row gap6 wrap" style="align-items:flex-end">
        <div class="fld grow"><label for="pf-p">Peça</label><select id="pf-p" value=${np} onChange=${e=>{ setNp(e.target.value); setNt(tamanhosDe(calc.prodMap.get(e.target.value))[0]?.tam||''); }}><option value="">Escolha…</option>${prods.map(p=>html`<option value=${p.id}>${p.nome}</option>`)}</select></div>
        <div class="fld"><label for="pf-t">Tam.</label><select id="pf-t" value=${nt} onChange=${e=>setNt(e.target.value)}>${tams.map(t=>html`<option value=${t.tam}>${tamLabel(t.tam)} (${(calc.est.get(sku(np,t.tam))||ZERO).livre} livre)</option>`)}</select></div>
        <div class="fld"><label for="pf-q">Qtd</label><input id="pf-q" type="number" min="1" style="width:70px" value=${nq} onInput=${e=>setNq(e.target.value)}/></div>
        <button class="btn" onClick=${add}>${I('plus','ic sm')} Adicionar</button></div>
      ${itens.length?html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Peça</th><th>Tam.</th><th class="n">Qtd</th><th class="n">Custo</th><th></th></tr></thead><tbody>${itens.map(i=>html`<tr><td>${i.nome}</td><td><${Tam} t=${i.tamanho}/></td><td class="n">${i.qtd}</td><td class="n">${brl(i.qtd*i.custo)}</td><td><button class="icon-btn" aria-label="Remover" onClick=${()=>setItens(x=>x.filter(y=>y.id!==i.id))}>${I('trash','ic sm')}</button></td></tr>`)}</tbody></table></div>`:null}
      <div class="fld"><label for="pf-obs">Observação</label><input id="pf-obs" value=${obs} onInput=${e=>setObs(e.target.value)}/></div>
    <//>`:null}
    <div class="kpis"><${Kpi} l=${'Peças entregues em '+ano} v=${num(soma(doAno,x=>soma(x.itens||[],i=>i.qtd)))}/><${Kpi} l=${'Custo em '+ano} v=${brl(soma(doAno,x=>soma(x.itens||[],i=>i.qtd*(+i.custo||0))))} d="entra na DRE"/><${Kpi} l="Professores atendidos" v=${num(new Set(doAno.map(x=>x.professor)).size)}/></div>
    <div class="row gap8 sect"><select id="pf-f" class="inline-input" value=${f} onChange=${e=>setF(e.target.value)}><option value="">Todos os professores</option>${nomes.map(n=>html`<option value=${n}>${n}</option>`)}</select></div>
    <div style="margin-top:12px">${!lista.length?html`<${Empty} t="Nenhuma entrega registrada">Registre a primeira entrega de uniforme a um professor.<//>`:html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Data</th><th>Professor(a)</th><th>Peças</th><th class="n">Custo</th><th></th></tr></thead><tbody>${lista.map(x=>html`<tr class=${x.cancelada?'dim':''}><td>${fData(x.data)}</td><td><b>${x.professor}</b>${x.obs?html`<span class="sub">${x.obs}</span>`:null}</td><td class="small">${(x.itens||[]).map(i=>`${i.qtd}× ${i.nome} ${tamLabel(i.tamanho)}`).join(', ')}</td><td class="n">${brl(soma(x.itens||[],i=>i.qtd*(+i.custo||0)))}</td><td class="acts">${x.cancelada?Pill(['Cancelada','muted']):CTX.admin?html`<button class="btn sm ghost" onClick=${()=>setCanc(x)}>Cancelar</button>`:null}</td></tr>`)}</tbody></table></div>`}</div>
  </div>`;
}

/* ================= HISTÓRICO DE ALTERAÇÕES (auditoria) ================= */
function ViewAuditoria(){
  const {data}=CTX; const [ab,setAb]=useState(null);
  if (!CTX.admin) return html`<${Empty} t="Área da direção"><//>`;
  const l=data.auditoria.slice().sort((a,b)=>(b.em||'').localeCompare(a.em||''));
  return html`<div>
    <div class="pagehead"><div><h1>Histórico de alterações</h1><p class="sub">Toda exclusão, cancelamento e ajuste forçado feito pela direção, com quem fez, quando e o motivo.</p></div></div>
    ${!l.length?html`<${Empty} t="Nenhuma alteração manual registrada"><//>`:html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Sobre</th><th>Motivo</th><th></th></tr></thead><tbody>${l.map(a=>html`<tr><td class="nowrap">${fDataHora(a.em)}</td><td>${nomeUsuario(a.por)}</td><td><b>${a.acao}</b></td><td class="small">${a.alvo}</td><td class="small">${a.motivo}</td><td>${a.antes?html`<button class="btn sm ghost" onClick=${()=>setAb(ab===a.id?null:a.id)}>${ab===a.id?'Ocultar':'Ver dados'}</button>`:null}</td></tr>${ab===a.id?html`<tr><td colspan="6"><pre class="mailbody" style="max-height:240px">${(()=>{ try{ return JSON.stringify(JSON.parse(a.antes),null,2); }catch{ return a.antes; } })()}</pre></td></tr>`:null}`)}</tbody></table></div>`}
  </div>`;
}

/* ================= RANKING DO ANO (painel) ================= */
function RankingAno({ano}){
  const {data}=CTX; const per=periodo({gran:'ano',ref:ano}); const A=agVendas(data,per); const R=agReceb(data,per);
  const alunos=new Map(); for (const v of A.vs){ const k=v.alunoId||norm(v.aluno?.nome); const o=alunos.get(k)||{nome:v.aluno?.nome,serie:v.aluno?.serie||'',n:0,pecas:0,total:0}; o.n++; o.pecas+=soma(ativos(v),i=>i.qtd); o.total+=totV(v); alunos.set(k,o); }
  const topA=[...alunos.values()].sort((a,b)=>b.total-a.total).slice(0,10);
  const topP=[...A.prod.values()].sort((a,b)=>b.pecas-a.pecas).slice(0,10);
  return html`<div class="sect"><div class="sect-h"><h2>Ranking de ${ano}</h2><span class="muted">${num(A.n)} pedidos no ano</span></div>
    <div class="grid2">
      <div class="card pad stack gap12"><b>Alunos que mais compraram</b>${!topA.length?html`<p class="small muted">Sem vendas no ano.</p>`:html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Aluno</th><th class="n">Pedidos</th><th class="n">Peças</th><th class="n">Total</th></tr></thead><tbody>${topA.map((a,i)=>html`<tr><td><b>${i+1}. ${a.nome}</b><span class="sub">${a.serie}</span></td><td class="n">${a.n}</td><td class="n">${a.pecas}</td><td class="n">${brl(a.total)}</td></tr>`)}</tbody></table></div>`}</div>
      <div class="card pad stack gap12"><b>Peças mais compradas</b>${!topP.length?html`<p class="small muted">Sem vendas no ano.</p>`:html`<${HBars} rows=${topP.map(p=>({label:p.nome,v:p.pecas}))} fmt=${v=>num(v)+' pç'}/>`}</div>
      <div class="card pad stack gap12"><b>Formas de pagamento no ano</b>${R.formas.size?html`<${HBars} rows=${[...R.formas.entries()].sort((a,b)=>b[1]-a[1]).map(([k,v])=>({label:k,v}))}/>`:html`<p class="small muted">Sem recebimentos.</p>`}</div>
      <div class="card pad stack gap12"><b>Canais mais usados no ano</b>${A.canais.size?html`<${HBars} rows=${[...A.canais.entries()].sort((a,b)=>b[1].n-a[1].n).map(([k,c])=>({label:k,v:c.n}))} fmt=${v=>num(v)+' pedidos'}/>`:html`<p class="small muted">Sem vendas.</p>`}</div>
    </div></div>`;
}

function vendaTeste(){
  const now=agoraISO();
  return {id:'teste',numero:0,data:now,aluno:{nome:'ALUNO TESTE',serie:'5º ano',turma:'A',responsavel:'Responsável Teste',telefone:''},canal:'Presencial',vendedorId:S.me.id||null,
    itens:[{id:'t1',nome:'Camiseta Manga Curta',tamanho:'10',qtd:1,preco:77.99,tipo:'pronta',status:'entregue'},{id:'t2',nome:'Calça Helanca',tamanho:'12',qtd:1,preco:101.99,tipo:'encomenda',status:'chegou',chegouEm:now},{id:'t3',nome:'Agasalho Helanca (Calça e Jaqueta)',tamanho:'P',qtd:1,preco:254.99,tipo:'encomenda',status:'aguardando'}],
    desconto:0,pagamentos:[{id:'p',valor:179.98,forma:'PIX',parcelas:1,data:hoje()}],cancelada:false,log:[]};
}
