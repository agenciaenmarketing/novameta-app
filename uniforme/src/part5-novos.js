/* ================= CONFERÊNCIA: SophiA e envio ao pai ================= */
async function marcarVenda(v, patch, acao){ const now=agoraISO(); return salvar(()=>dbUpdate('vendas',v.id,{...patch,atualizadoEm:now,log:[...(v.log||[]),{em:now,por:S.me.id||null,acao}]})); }
function SophiaCheck({v}){
  const [tit,setTit]=useState(v.sophia?.titulo||''); const ok=!!v.sophia?.lancado;
  return html`<div class="row gap6 nowrap">
    <label class="check small"><input type="checkbox" checked=${ok} onChange=${e=>marcarVenda(v,{sophia:{lancado:e.target.checked,titulo:tit.trim(),em:e.target.checked?agoraISO():null,por:S.me.id||null}},e.target.checked?'Lançado no SophiA'+(tit?' (título '+tit+')':''):'Desmarcado: lançado no SophiA')}/> ${ok?'Lançado':'Lançar'}</label>
    <input class="sm" style="width:92px" placeholder="nº título" value=${tit} onInput=${e=>setTit(e.target.value)} onBlur=${()=>{ if(ok && tit.trim()!==(v.sophia?.titulo||'')) marcarVenda(v,{sophia:{...v.sophia,titulo:tit.trim()}},'Título SophiA: '+tit.trim()); }}/>
  </div>`;
}
function EnvioCheck({v}){
  if (!v.envio) return html`<span class="muted small">—</span>`;
  const pend=ativos(v).filter(i=>i.status==='aguardando').length;
  return html`<label class="check small" title=${pend?'Ainda há itens aguardando a confecção':''}><input type="checkbox" checked=${!!v.envio.enviado} onChange=${e=>marcarVenda(v,{envio:{enviado:e.target.checked,em:e.target.checked?agoraISO():null,por:S.me.id||null}},e.target.checked?'Pedido enviado ao responsável':'Envio desmarcado')}/> ${v.envio.enviado?'Enviado '+fDataC(v.envio.em):pend?'Enviar (falta peça)':'Enviar ao pai'}</label>`;
}
function ViewConferencia(){
  const {data}=CTX; const [aba,setAba]=useState('sophia'); const [q,setQ]=useState(''); const [tudo,setTudo]=useState(false);
  const vs=data.vendas.filter(v=>!v.cancelada).sort((a,b)=>(b.data||'').localeCompare(a.data||'')); const nq=norm(q);
  const pendS=vs.filter(v=>!v.sophia?.lancado), pendE=vs.filter(v=>v.envio&&!v.envio.enviado);
  let lista=aba==='sophia'?(tudo?vs:pendS):(tudo?vs.filter(v=>v.envio):pendE);
  lista=lista.filter(v=>!nq||norm(v.aluno?.nome).includes(nq)||String(v.numero).includes(q.trim()));
  return html`<div>
    <div class="pagehead"><div><h1>Conferências</h1><p class="sub">Marque o que já foi lançado no SophiA e os pedidos digitais (Layers, WhatsApp, e-mail) já enviados ao responsável.</p></div></div>
    <div class="kpis"><${Kpi} l="Vendas sem lançar no SophiA" v=${num(pendS.length)} cls=${pendS.length?'down':'up'} d=${brl(soma(pendS,v=>totV(v)))}/><${Kpi} l="Pedidos digitais a enviar" v=${num(pendE.length)} cls=${pendE.length?'down':'up'} d="Layers, WhatsApp e e-mail"/></div>
    <div class="subtabs sect"><button class=${aba==='sophia'?'on':''} onClick=${()=>setAba('sophia')}>Lançamento no SophiA<span class="c">${pendS.length}</span></button><button class=${aba==='envio'?'on':''} onClick=${()=>setAba('envio')}>Envio ao responsável<span class="c">${pendE.length}</span></button></div>
    <div class="row gap8 wrap" style="margin-bottom:12px"><${SearchBox} id="conf-busca" value=${q} onInput=${setQ} placeholder="Buscar aluno ou nº"/><label class="check small"><input type="checkbox" checked=${tudo} onChange=${e=>setTudo(e.target.checked)}/> Mostrar os já conferidos</label></div>
    ${!lista.length ? html`<${Empty} t="Tudo conferido">Nenhuma pendência nesta lista.<//>` : html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Nº</th><th>Data</th><th>Aluno</th><th>Canal</th><th>Itens</th><th class="n">Total</th><th>Pagamento</th><th>${aba==='sophia'?'SophiA':'Envio'}</th></tr></thead>
      <tbody>${lista.slice(0,300).map(v=>html`<tr key=${v.id}><td class="tagnum">${nVenda(v.numero)}</td><td>${fData(v.data)}</td><td><b>${v.aluno?.nome}</b><span class="sub">${v.aluno?.serie||''}</span></td><td class="small">${v.canal||'Presencial'}</td><td class="small">${resumoItens(v,2)}</td><td class="n">${brl(totV(v))}</td><td>${Pill(pagInfo(v))}</td><td>${aba==='sophia'?html`<${SophiaCheck} key=${v.id+'s'} v=${v}/>`:html`<${EnvioCheck} v=${v}/>`}</td></tr>`)}</tbody></table></div>`}
  </div>`;
}

/* ================= CONSULTA (sem preços) ================= */
function ViewConsulta(){
  const {data}=CTX; const [q,setQ]=useState(''); const nq=norm(q); const H=hoje();
  const enc=[]; for (const v of data.vendas){ if(v.cancelada) continue; for (const it of ativos(v)) if (it.tipo==='encomenda' && it.status!=='entregue') enc.push({v,it}); }
  const encF=enc.filter(r=>!nq||norm(r.v.aluno?.nome).includes(nq)||norm(r.v.aluno?.serie).includes(nq)).sort((a,b)=>(a.v.data||'').localeCompare(b.v.data||''));
  const comp=data.vendas.filter(v=>!v.cancelada&&(!nq||norm(v.aluno?.nome).includes(nq)||norm(v.aluno?.serie).includes(nq))).sort((a,b)=>(b.data||'').localeCompare(a.data||'')).slice(0,150);
  return html`<div>
    <div class="pagehead"><div><h1>Consulta de uniformes</h1><p class="sub">Encomendas em aberto e uniformes comprados por aluno. Sem valores.</p></div></div>
    <${SearchBox} id="cons-busca" value=${q} onInput=${setQ} placeholder="Buscar aluno ou série"/>
    <div class="sect"><div class="sect-h"><h2>Encomendas em aberto</h2><span class="muted">${encF.length}</span></div>
      ${!encF.length?html`<${Empty} t="Nenhuma encomenda em aberto"><//>`:html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Aluno</th><th>Série</th><th>Uniforme</th><th>Tam.</th><th>Pedido em</th><th>Situação</th></tr></thead><tbody>${encF.map(({v,it})=>html`<tr><td><b>${v.aluno?.nome}</b></td><td>${v.aluno?.serie||'—'}</td><td><span class="row gap6"><${UIco} sm nome=${it.nome}/>${it.nome}</span></td><td><${Tam} t=${it.tamanho}/></td><td>${fData(v.data)} <span class="muted small">(${diffDias(v.data,H)} d)</span></td><td>${Pill(itemInfo(it))}</td></tr>`)}</tbody></table></div>`}</div>
    <div class="sect"><div class="sect-h"><h2>Uniformes comprados</h2></div>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>Data</th><th>Aluno</th><th>Série</th><th>Itens</th><th>Situação</th></tr></thead><tbody>${comp.map(v=>html`<tr><td>${fData(v.data)}</td><td><b>${v.aluno?.nome}</b></td><td>${v.aluno?.serie||'—'}</td><td class="small">${ativos(v).map(i=>`${i.qtd>1?i.qtd+'× ':''}${i.nome} ${tamLabel(i.tamanho)}`).join(', ')}</td><td>${Pill(situacaoVenda(v))}</td></tr>`)}</tbody></table></div></div>
  </div>`;
}

/* ================= CUPONS ================= */
function CupomModal({c0, onClose}){
  const [f,setF]=useState({codigo:'',descricao:'',tipo:'pct',valor:'',banca:'Colégio',validade:'',limite:'',ativo:true,produtoId:'',...c0,valor:fmtIn(c0?.valor??''),limite:c0?.limite??''}); const [busy,setBusy]=useState(false); const up=x=>setF(o=>({...o,...x}));
  async function ok(){
    const cod=(f.codigo||'').trim().toUpperCase().replace(/\s+/g,''); if(!cod) return toast('Informe o código.','erro');
    if (CTX.data.cupons.some(x=>x.id!==f.id&&(x.codigo||'').toUpperCase()===cod)) return toast('Já existe um cupom com esse código.','erro');
    const valor=r2(parseNum(f.valor)); if(!(valor>0)) return toast('Informe o valor do desconto.','erro'); if (f.tipo==='pct'&&valor>100) return toast('Percentual acima de 100%.','erro');
    setBusy(true); const id=f.id||uid();
    const r=await salvar(()=>dbSet('cupons',id,{codigo:cod,descricao:f.descricao.trim(),tipo:f.tipo,valor,banca:f.banca,validade:f.validade||'',limite:f.limite===''?null:parseInt(f.limite),produtoId:f.produtoId||null,ativo:f.ativo!==false,criadoEm:f.criadoEm||agoraISO(),atualizadoEm:agoraISO(),por:S.me.id||null}),'Cupom salvo'); setBusy(false); if(r) onClose();
  }
  const usos=f.id? CTX.data.vendas.filter(v=>!v.cancelada&&v.cupom?.id===f.id).length : 0; const [del,setDel]=useState(false);
  async function excluir(){ setBusy(true); await auditar('Cupom excluído',f.codigo+(usos?' · usado em '+usos+' venda(s)':''),'Excluído pela direção',c0); const r=await salvar(()=>dbDel('cupons',f.id),'Cupom excluído'); setBusy(false); if(r) onClose(); }
  if (del) return html`<${Modal} title=${'Excluir o cupom '+f.codigo+'?'} onClose=${()=>setDel(false)} footer=${html`<button class="btn" onClick=${()=>setDel(false)}>Voltar</button><button class="btn dangerfill" disabled=${busy} onClick=${excluir}>Excluir cupom</button>`}>
    <p>${usos?`Ele foi usado em ${usos} venda(s). Essas vendas continuam com o desconto e o código registrados, e o painel e a DRE seguem contando esse desconto. O cupom só some desta lista e não pode mais ser aplicado.`:'Ele ainda não foi usado em nenhuma venda.'}</p>
    ${usos?html`<p class="small muted">Se a ideia é só parar de usar, prefira desmarcar "Ativo": o cupom fica na lista com o histórico de usos.</p>`:null}<//>`;
  return html`<${Modal} title=${f.id?'Editar cupom':'Novo cupom'} onClose=${onClose} footer=${html`<label class="check small" style="margin-right:auto"><input type="checkbox" checked=${f.ativo!==false} onChange=${e=>up({ativo:e.target.checked})}/> Ativo</label>${f.id?html`<button class="btn ghost" style="color:var(--bad)" onClick=${()=>setDel(true)}>${I('trash','ic sm')} Excluir</button>`:null}<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${ok}>Salvar cupom</button>`}>
    <div class="frow"><div class="fld"><label for="cp-cod">Código</label><input id="cp-cod" style="text-transform:uppercase" value=${f.codigo} placeholder="MATRICULA2027" onInput=${e=>up({codigo:e.target.value})}/></div>
      <div class="fld"><label for="cp-desc">Descrição / campanha</label><input id="cp-desc" value=${f.descricao} placeholder="Matrícula grátis com uniforme" onInput=${e=>up({descricao:e.target.value})}/></div></div>
    <div class="seg"><button class=${f.tipo==='pct'?'on':''} onClick=${()=>up({tipo:'pct'})}>Percentual (%)</button><button class=${f.tipo==='valor'?'on':''} onClick=${()=>up({tipo:'valor'})}>Valor fixo (R$)</button></div>
    <div class="frow"><div class="fld"><label for="cp-val">${f.tipo==='pct'?'Desconto (%)':'Desconto (R$)'}</label><input id="cp-val" class="num" inputmode="decimal" value=${f.valor} onInput=${e=>up({valor:e.target.value})}/><span class="hint">${f.tipo==='pct'?'100% = uniforme grátis':''}</span></div>
      <div class="fld"><label for="cp-banca">Quem banca o desconto</label><select id="cp-banca" value=${f.banca} onChange=${e=>up({banca:e.target.value})}><option value="Colégio">Colégio (marketing/matrícula)</option><option value="BU Uniforme">BU Uniforme</option></select></div>
      <div class="fld"><label for="cp-vld">Válido até</label><input id="cp-vld" type="date" value=${f.validade} onInput=${e=>up({validade:e.target.value})}/></div>
      <div class="fld"><label for="cp-prod">Vale para</label><select id="cp-prod" value=${f.produtoId||''} onChange=${e=>up({produtoId:e.target.value})}><option value="">Todos os produtos</option>${CTX.data.produtos.filter(p=>tamanhosVenda(p).length).sort(byNome).map(p=>html`<option value=${p.id}>Só ${p.nome}</option>`)}</select></div>
      <div class="fld"><label for="cp-lim">Limite de usos</label><input id="cp-lim" type="number" min="1" placeholder="sem limite" value=${f.limite} onInput=${e=>up({limite:e.target.value})}/><span class="hint">Nº de vendas que podem usar o cupom${f.id?` · já usado ${usos}×`:''}</span></div></div>
    <p class="small muted">Como valem os limites: cada venda que usa o cupom conta 1 uso (não importa quantas peças). Venda cancelada devolve o uso. Em branco = sem limite. Depois da data de validade, ou desmarcado "Ativo", o cupom é recusado na venda.</p>
  <//>`;
}
function ViewCupons(){
  const {data}=CTX; const [m,setM]=useState(null);
  if (!CTX.admin) return html`<${Empty} t="Área da direção">Cupons são criados pela direção e pelo financeiro.<//>`;
  const uso=new Map(); for (const v of data.vendas){ if(v.cancelada||!v.cupom?.id) continue; const u=uso.get(v.cupom.id)||{n:0,desc:0,vendas:0,ult:''}; u.n++; u.desc+=+v.cupom.desconto||0; u.vendas+=totV(v); if((v.data||'')>u.ult) u.ult=v.data; uso.set(v.cupom.id,u); }
  const cs=data.cupons.slice().sort((a,b)=>(b.criadoEm||'').localeCompare(a.criadoEm||''));
  const totDesc=soma([...uso.values()],u=>u.desc), totN=soma([...uso.values()],u=>u.n), colegio=soma(cs.filter(c=>c.banca==='Colégio'),c=>uso.get(c.id)?.desc||0);
  return html`<div>
    <div class="pagehead"><div><h1>Cupons e promoções</h1><p class="sub">Crie um cupom para cada campanha (matrícula grátis, desconto sazonal). A secretaria aplica o código na venda e o sistema registra quanto cada promoção custou.</p></div><div class="acts"><button class="btn pri" onClick=${()=>setM({})}>${I('plus')} Novo cupom</button></div></div>
    ${m?html`<${CupomModal} c0=${m} onClose=${()=>setM(null)}/>`:null}
    <div class="kpis"><${Kpi} l="Vendas com cupom" v=${num(totN)}/><${Kpi} l="Desconto concedido" v=${brl(totDesc)}/><${Kpi} l="Bancado pelo colégio" v=${brl(colegio)} d="sai da conta de marketing, não da BU"/><${Kpi} l="Bancado pela BU Uniforme" v=${brl(totDesc-colegio)}/></div>
    <div class="sect">${!cs.length?html`<${Empty} t="Nenhum cupom criado">Crie o primeiro cupom para a campanha de matrículas.<//>`:html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Código</th><th>Desconto</th><th>Banca</th><th>Validade</th><th class="n">Usos</th><th class="n">Desconto dado</th><th class="n">Vendas</th><th>Status</th></tr></thead>
      <tbody>${cs.map(c=>{ const u=uso.get(c.id)||{n:0,desc:0,vendas:0}; const venc=c.validade&&hoje()>c.validade; return html`<tr class="click" onClick=${()=>setM(c)}><td><b class="mono">${c.codigo}</b><span class="sub">${c.descricao||''}</span></td><td>${c.tipo==='pct'?c.valor+'%':brl(c.valor)}<span class="sub">${c.produtoId?'só '+(CTX.calc.prodMap.get(c.produtoId)?.nome||'produto'):'todos os produtos'}</span></td><td>${c.banca}</td><td>${c.validade?fData(c.validade):'sem validade'}</td><td class="n">${u.n}${c.limite?' / '+c.limite:''}</td><td class="n">${brl(u.desc)}</td><td class="n">${brl(u.vendas)}</td><td>${c.ativo===false?Pill(['Desativado','muted']):venc?Pill(['Vencido','warn']):Pill(['Ativo','ok'])}</td></tr>`; })}</tbody></table></div>`}</div>
  </div>`;
}

/* ================= PRECIFICAÇÃO ================= */
const FORMAS_TAXA=[['pix','PIX'],['debito','Débito'],['credito','Crédito à vista'],['parcelado','Crédito parcelado'],['boleto','Boleto']];
function arred99(v){ return Math.max(0.99, Math.ceil(v)-0.01); }
function linhasPrecificacao(prods, cfg){
  const rows=[];
  for (const p of prods) for (const v of p.variacoes||[]){ const c=custoVar(v)||0; const pr=+v.preco||0; rows.push({p,v,custo:c,preco:pr}); }
  return rows;
}
async function exportarPrecificacao(prods, cfg){
  const COLS_C=cfg.colunasCusto||CFG_PADRAO.colunasCusto; const head=['Uniforme','Tamanho',...COLS_C.map(c=>'Custo '+c.label),'Custo Total','Preço Revenda','Preço 5% Desc.','Preço 10% Desc.'];
  FORMAS_TAXA.forEach(([k,l])=>head.push('Taxa '+l,'Lucro '+l,'Lucro '+l+' 5%','Lucro '+l+' 10%'));
  const rows=[head];
  for (const {p,v,custo,preco} of linhasPrecificacao(prods,cfg)){
    const r=[p.nome,v.label,...COLS_C.map(c=>+v.custo?.[c.id]||0),r2(custo),preco||'',preco?r2(preco*.95):'',preco?r2(preco*.9):''];
    FORMAS_TAXA.forEach(([k])=>{ if(!preco){ r.push('','','',''); return; } const t=taxaSimulada(preco,k,cfg); r.push(t, r2(preco-custo-t), r2(preco*.95-custo-taxaSimulada(preco*.95,k,cfg)), r2(preco*.9-custo-taxaSimulada(preco*.9,k,cfg))); });
    rows.push(r);
  }
  const tab=[['Uniforme','Tamanhos','Preço','5% desc.','10% desc.']]; for (const p of prods) for (const v of p.variacoes||[]) if(+v.preco>0) tab.push([p.nome,v.label,+v.preco,r2(v.preco*.95),r2(v.preco*.9)]);
  await exportarExcel(`precificacao-uniformes-${hoje()}.xlsx`,[{name:'Precificação',rows},{name:'Tabela de valores',rows:tab}]);
}
function logoPNG(px=360){ return new Promise(res=>{ try{ const img=new Image(); img.onload=()=>{ const c=document.createElement('canvas'); c.width=px; c.height=Math.round(px*204/184); const g=c.getContext('2d'); g.drawImage(img,0,0,c.width,c.height); res(c.toDataURL('image/png')); }; img.onerror=()=>res(null); img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(LOGO_COR); }catch{ res(null); } }); }
const COLS_TABELA=[['2 / 4 / 6 / 8',''],['10 / 12 / 14 / 16','38 / 40'],['P / M / G','42 / 44'],['GG / EG','']];
function precosTabela(p){
  const vs=(p.variacoes||[]).filter(v=>+v.preco>0); const out=[null,null,null,null];
  if (!vs.length) return out;
  const iguais=vs.every(v=>+v.preco===+vs[0].preco);
  if (vs.length>4 && iguais) return out.map(()=>+vs[0].preco);
  if (vs.length===1 && (vs[0].tams||[]).includes('UN')){ out[0]=+vs[0].preco; return out; }
  vs.slice(0,4).forEach((v,i)=>out[i]=+v.preco); return out;
}
async function tabelaValoresPDF(prods){
  try{ await loadScript(CDN.jspdf); }catch{ return toast('Não foi possível carregar o gerador de PDF.','erro'); }
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:'mm',format:'a4'}); const T=(t,x,y,o)=>doc.text(pdfT(t),x,y,o);
  const esc=S.data.config.escola; const ano=hoje().slice(0,4)>='2026'&&+hoje().slice(5,7)>=9? String(+hoje().slice(0,4)+1) : hoje().slice(0,4);
  const logo=await logoPNG();
  const AM=[255,242,0], TI=[36,32,33], PA=[247,243,234], LI=[228,222,210], SU=[107,102,108];
  doc.setFillColor(...AM); doc.rect(0,0,210,46,'F');
  if (logo) doc.addImage(logo,'PNG',14,8,27,30);
  doc.setTextColor(...TI); doc.setFont('times','bold'); doc.setFontSize(26); T('Uniformes '+ano,46,22);
  doc.setFont('helvetica','normal'); doc.setFontSize(10.5); T('Tabela de valores · '+(esc.nome||'Colégio Nova Meta'),46,30);
  doc.setFontSize(8.5); T('Do Berçário ao Ensino Médio · @novametacolegio',46,36);
  const vend=prods.filter(p=>p.ativo!==false&&p.categoria!=='Professor'&&(p.variacoes||[]).some(v=>+v.preco>0)).sort(byNome);
  const x0=14, w0=74, cw=(196-x0-w0)/4; let y=56; const rh=Math.min(8.2,Math.max(5.6,(250-63)/Math.max(1,vend.length)));
  doc.setFillColor(...TI); doc.roundedRect(x0,y-6,182,13,2,2,'F'); doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(8.5);
  T('UNIFORME',x0+4,y+1.5);
  COLS_TABELA.forEach(([a,b],i)=>{ const cx=x0+w0+cw*i+cw/2; T(a,cx,b?y-0.2:y+1.5,{align:'center'}); if(b){ doc.setFont('helvetica','normal'); doc.setFontSize(7.5); T(b,cx,y+3.6,{align:'center'}); doc.setFont('helvetica','bold'); doc.setFontSize(8.5); } });
  y+=7+rh;
  vend.forEach((p,k)=>{
    if (y>282){ doc.addPage(); y=20; }
    if (k%2===0){ doc.setFillColor(...PA); doc.rect(x0,y-rh+2,182,rh,'F'); }
    doc.setTextColor(...TI); doc.setFont('helvetica','bold'); doc.setFontSize(9.2); T(doc.splitTextToSize(pdfT(p.nome),w0-6)[0],x0+4,y-rh/2+3.2);
    doc.setFont('helvetica','normal'); doc.setFontSize(9.2);
    precosTabela(p).forEach((v,i)=>{ const cx=x0+w0+cw*i+cw/2; if(v){ doc.setTextColor(...TI); T(brl(v),cx,y-rh/2+3.2,{align:'center'}); } else { doc.setTextColor(...SU); T('-',cx,y-rh/2+3.2,{align:'center'}); } });
    y+=rh;
  });
  doc.setDrawColor(...LI); doc.setLineWidth(0.3); doc.line(x0,y-rh+2,196,y-rh+2);
  y=y+4>270? (doc.addPage(), 24) : Math.max(y+4,262);
  doc.setFillColor(...PA); doc.roundedRect(x0,y-5,182,16,2,2,'F'); doc.setTextColor(...TI); doc.setFont('helvetica','bold'); doc.setFontSize(8.5);
  T('Pagamento: PIX, dinheiro, cartão de débito, crédito em até '+(S.data.config.maxParcelas||6)+'x ou boleto.',x0+4,y+0.5);
  doc.setFont('helvetica','normal'); T('Trocas: peça sem lavar e sem uso, com o comprovante. Pedidos e encomendas na secretaria.',x0+4,y+6);
  doc.setFontSize(7.5); doc.setTextColor(...SU); T([esc.telefone,esc.email,esc.endereco].filter(Boolean).join('  ·  ')||'Colégio Nova Meta · Casa Verde, São Paulo',105,292,{align:'center'});
  await salvarArquivo(`tabela-uniformes-${ano}.pdf`, doc.output('arraybuffer'), 'application/pdf');
}
function ViewPrecificacao(){
  const {data}=CTX; const [draft,setDraft]=useState({}); const [taxas,setTaxas]=useState(()=>clone(data.config.taxas||CFG_PADRAO.taxas)); const [descSel,setDescSel]=useState(0); const [forma,setForma]=useState('pix'); const [q,setQ]=useState(''); const [reaj,setReaj]=useState(''); const [busy,setBusy]=useState(false); const [verProf,setVerProf]=useState(false); const [novaCol,setNovaCol]=useState(''); const [delCol,setDelCol]=useState(null); const [novoP,setNovoP]=useState(null);
  if (!CTX.admin) return html`<${Empty} t="Área da direção">A precificação é editada pela direção e pelo financeiro.<//>`;
  const cfgSim={...data.config,taxas};
  const prodsBase=data.produtos.filter(p=>Array.isArray(p.variacoes)).sort(byNome);
  const prods=prodsBase.map(p=>draft[p.id]||p);
  const vis=prods.filter(p=>(verProf||p.categoria!=='Professor')&&(!q||norm(p.nome).includes(norm(q))));
  const setVar=(p,vid,patch)=>setDraft(d=>{ const cur=clone(d[p.id]||p); cur.variacoes=cur.variacoes.map(v=>v.id===vid?{...v,...patch,custo:{...v.custo,...(patch.custo||{})}}:v); return {...d,[p.id]:cur}; });
  const nMud=Object.keys(draft).length; const COLS_C=data.config.colunasCusto||CFG_PADRAO.colunasCusto;
  async function addCol(){ const l=novaCol.trim(); if(!l) return toast('Dê um nome para a coluna (ex.: Etiqueta, Frete, Embalagem).','erro'); const id='c'+uid().slice(-6); await salvar(()=>dbSet('config','geral',{...data.config,colunasCusto:[...COLS_C,{id,label:l}]}),'Coluna "'+l+'" criada'); setNovaCol(''); }
  async function remCol(c){ await salvar(()=>dbSet('config','geral',{...data.config,colunasCusto:COLS_C.filter(x=>x.id!==c.id)}),'Coluna removida'); await auditar('Coluna de custo removida',c.label,'Removida na precificação',c); setDelCol(null); }
  function aplicarReajuste(){ const pc=parseNum(reaj); if(!pc) return toast('Informe o percentual de reajuste.','erro'); const d={...draft}; for (const p of prods.filter(x=>vis.includes(x))){ const cur=clone(d[p.id]||p); cur.variacoes=cur.variacoes.map(v=>+v.preco>0?{...v,preco:arred99(v.preco*(1+pc/100))}:v); d[p.id]=cur; } setDraft(d); toast(`Reajuste de ${pc}% aplicado na prévia. Revise e salve.`); }
  async function salvarTudo(){ setBusy(true); let ok=0; for (const [id,p] of Object.entries(draft)){ const body={...p}; delete body.id; body.atualizadoEm=agoraISO(); if (await salvar(()=>dbSet('produtos',id,body))) ok++; }
    if (JSON.stringify(taxas)!==JSON.stringify(data.config.taxas)) await salvar(()=>dbSet('config','geral',{...data.config,taxas}));
    setBusy(false); setDraft({}); toast(`${ok} produto(s) atualizado(s)`); }
  const f=1-descSel/100;
  return html`<div>
    <div class="pagehead"><div><h1>Precificação</h1><p class="sub">Custos das confecções, preço de revenda e lucro por forma de pagamento, ao vivo. Ao salvar, os novos preços valem nas próximas vendas.</p></div>
      <div class="acts"><button class="btn" onClick=${()=>setNovoP({})}>${I('plus')} Novo produto</button><button class="btn" onClick=${()=>tabelaValoresPDF(prods)}>${I('file')} Tabela de valores (PDF)</button><button class="btn" onClick=${()=>exportarPrecificacao(prods,cfgSim)}>${I('download')} Excel</button>
        <button class="btn pri" disabled=${busy||(!nMud&&JSON.stringify(taxas)===JSON.stringify(data.config.taxas))} onClick=${salvarTudo}>${busy?'Salvando…':`Salvar alterações${nMud?' ('+nMud+')':''}`}</button></div></div>
    ${novoP?html`<${ProdutoModal} p=${novoP} onClose=${()=>setNovoP(null)}/>`:null}
    <div class="card pad stack gap12">
      <b>Taxas das formas de pagamento</b>
      <div class="frow">${FORMAS_TAXA.map(([k,l])=>html`<div class="fld"><label>${l}</label><div class="row gap4"><input class="sm num" inputmode="decimal" style="width:70px" value=${fmtIn(taxas[k]?.pct??0)} onInput=${e=>setTaxas({...taxas,[k]:{...taxas[k],pct:parseNum(e.target.value)}})}/><span class="small muted">% +</span><input class="sm num" inputmode="decimal" style="width:64px" value=${fmtIn(taxas[k]?.fixo??0)} onInput=${e=>setTaxas({...taxas,[k]:{...taxas[k],fixo:parseNum(e.target.value)}})}/><span class="small muted">R$</span></div></div>`)}</div>
    </div>
    <div class="row gap8 wrap sect">
      <${SearchBox} id="pr-busca" value=${q} onInput=${setQ} placeholder="Buscar uniforme"/>
      <span class="small muted">Simular</span><div class="seg sm">${[0,5,10].map(d=>html`<button class=${descSel===d?'on':''} onClick=${()=>setDescSel(d)}>${d?d+'% desc.':'Preço cheio'}</button>`)}</div>
      <div class="seg sm">${FORMAS_TAXA.map(([k,l])=>html`<button class=${forma===k?'on':''} onClick=${()=>setForma(k)}>${l}</button>`)}</div>
      <label class="check small"><input type="checkbox" checked=${verProf} onChange=${e=>setVerProf(e.target.checked)}/> Itens de professor</label>
    </div>
    <div class="row gap8 wrap" style="margin:10px 0"><span class="small">Nova coluna de custo</span><input class="sm" style="width:160px" placeholder="Ex.: Etiqueta" value=${novaCol} onInput=${e=>setNovaCol(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&addCol()}/><button class="btn sm" onClick=${addCol}>${I('plus','ic sm')} Adicionar coluna</button>
      ${delCol?html`<${Confirm} msg=${'Remover a coluna "'+delCol.label+'"? Os valores dela deixam de entrar no custo.'} ok=${()=>remCol(delCol)} cancel=${()=>setDelCol(null)} okLabel="Remover"/>`:null}</div>
    <div class="row gap8 wrap" style="margin:10px 0"><span class="small">Reajuste em massa dos itens filtrados</span><input class="sm num" style="width:70px" inputmode="decimal" placeholder="%" value=${reaj} onInput=${e=>setReaj(e.target.value)}/><button class="btn sm" onClick=${aplicarReajuste}>Aplicar (arredonda para ,99)</button>${nMud?html`<button class="btn sm ghost" onClick=${()=>setDraft({})}>Descartar prévia</button>`:null}</div>
    <div class="tblwrap"><table class="tbl prec"><thead><tr><th>Uniforme</th><th>Tamanhos</th>${COLS_C.map(c=>html`<th class="n">${c.label}${['conf','maraba','bordado'].includes(c.id)?null:html` <button class="icon-btn" aria-label=${'Remover coluna '+c.label} onClick=${()=>setDelCol(c)}>${I('x','ic sm')}</button>`}</th>`)}<th class="n">Custo total</th><th class="n">Preço revenda</th><th class="n">Preço simulado</th><th class="n">Taxa</th><th class="n">Lucro</th><th class="n">Margem</th></tr></thead>
      <tbody>${vis.map(p=>(p.variacoes||[]).map((v,i)=>{ const c=custoVar(v)||0; const pr=(+v.preco||0)*f; const t=pr?taxaSimulada(pr,forma,cfgSim):0; const lu=pr?pr-c-t:null; const mg=pr?lu/pr:null; const mud=!!draft[p.id];
        const inp=(val,on,w=78)=>html`<input class="sm num" inputmode="decimal" style=${'width:'+w+'px'} value=${fmtIn(val||'')} onChange=${e=>on(r2(parseNum(e.target.value)))}/>`;
        return html`<tr key=${p.id+v.id} class=${mud?'mud':''}>
          <td>${i===0?html`<span class="row gap6"><${UIco} sm nome=${p.nome}/><b>${p.nome}</b></span>`:null}</td><td class="small">${v.label}</td>
          ${COLS_C.map(c=>html`<td class="n">${inp(v.custo?.[c.id],x=>setVar(p,v.id,{custo:{[c.id]:x}}),72)}</td>`)}
          <td class="n b">${c?brl(c):'—'}</td><td class="n">${inp(v.preco,x=>setVar(p,v.id,{preco:x||null}),84)}</td>
          <td class="n">${pr?brl(pr):'—'}</td><td class="n muted">${pr?brl(t):'—'}</td>
          <td class="n b" style=${lu!==null&&lu<0?'color:var(--bad)':''}>${lu===null?'—':brl(lu)}</td>
          <td class="n">${mg===null||!c?'—':html`<span class=${'mg '+(mg<0.15?'bad':mg<0.25?'warn':'ok')}>${Math.round(mg*100)}%</span>`}</td></tr>`; }))}</tbody></table></div>
    <p class="tiny muted" style="margin-top:8px">Margem = lucro ÷ preço simulado. Vermelho abaixo de 15%, amarelo abaixo de 25%. Itens sem custo cadastrado mostram só o preço.</p>
  </div>`;
}

/* ================= PRODUTO (variações) ================= */
function ProdutoModal({p, onClose}){
  const {data}=CTX; const [f,setF]=useState(()=>({nome:'',categoria:'',fornecedorId:'',minimo:'',ativo:true,...clone(p||{}),minimo:p?.minimo??'',minimos:Object.fromEntries(Object.entries(p?.minimos||{}).map(([k,v])=>[k,vazio(v)?'':String(v)])),variacoes:clone(p?.variacoes||[{id:'v1',label:'',tams:[],preco:null,custo:{conf:0,maraba:0,bordado:0}}]).map(v=>({...v,tamsTxt:(v.tams||[]).join(', ')}))}));
  const [busy,setBusy]=useState(false); const up=x=>setF(o=>({...o,...x})); const cats=[...new Set(data.produtos.map(x=>x.categoria).filter(Boolean))];
  const upV=(id,patch)=>up({variacoes:f.variacoes.map(v=>v.id===id?{...v,...patch}:v)});
  async function ok(){
    if(!f.nome.trim()) return toast('Informe o nome do produto.','erro');
    const variacoes=f.variacoes.map(v=>({id:v.id,label:(v.label||v.tamsTxt).trim(),tams:v.tamsTxt.split(/[,;/]+/).map(x=>x.trim().toUpperCase()).filter(Boolean),preco:v.preco===''||v.preco===null?null:r2(parseNum(v.preco)),custo:Object.fromEntries((data.config.colunasCusto||CFG_PADRAO.colunasCusto).map(c=>[c.id,r2(parseNum(v.custo?.[c.id]))]))})).filter(v=>v.tams.length);
    if(!variacoes.length) return toast('Informe ao menos uma faixa de tamanhos.','erro');
    setBusy(true); const id=f.id||uid();
    const r=await salvar(()=>dbSet('produtos',id,{nome:f.nome.trim(),categoria:f.categoria.trim(),fornecedorId:f.fornecedorId||null,variacoes,minimo:f.minimo===''?null:parseInt(f.minimo),minimos:Object.fromEntries(variacoes.flatMap(v=>v.tams).filter(t=>f.minimos?.[t]!==''&&f.minimos?.[t]!=null&&!isNaN(parseInt(f.minimos[t]))).map(t=>[t,Math.max(0,parseInt(f.minimos[t]))])),ativo:f.ativo!==false,atualizadoEm:agoraISO()}),'Produto salvo');
    setBusy(false); if(r) onClose();
  }
  return html`<${Modal} wide title=${f.id?'Editar produto':'Novo produto'} onClose=${onClose} footer=${html`<label class="check small" style="margin-right:auto"><input type="checkbox" checked=${f.ativo!==false} onChange=${e=>up({ativo:e.target.checked})}/> À venda</label><button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${busy} onClick=${ok}>Salvar</button>`}>
    <div class="frow"><div class="fld"><label for="pr-nome">Nome</label><input id="pr-nome" value=${f.nome} onInput=${e=>up({nome:e.target.value})}/></div>
      <div class="fld"><label for="pr-cat">Categoria</label><input id="pr-cat" list="dl-cats" value=${f.categoria} onInput=${e=>up({categoria:e.target.value})}/><datalist id="dl-cats">${cats.map(c=>html`<option value=${c}/>`)}</datalist></div>
      <div class="fld"><label for="pr-forn">Confecção</label><select id="pr-forn" value=${f.fornecedorId||''} onChange=${e=>up({fornecedorId:e.target.value})}><option value="">Sem fornecedor</option>${data.fornecedores.map(x=>html`<option value=${x.id}>${x.nome}</option>`)}</select></div>
      <div class="fld"><label for="pr-min">Estoque mínimo da peça</label><input id="pr-min" type="number" min="0" placeholder=${'padrão: '+data.config.estoqueMinimo} value=${f.minimo} onInput=${e=>up({minimo:e.target.value})}/></div></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Nome da faixa</th><th>Tamanhos (separe por vírgula)</th><th class="n">Preço</th>${(data.config.colunasCusto||CFG_PADRAO.colunasCusto).map(c=>html`<th class="n">${c.label}</th>`)}<th></th></tr></thead>
      <tbody>${f.variacoes.map(v=>html`<tr key=${v.id}><td><input class="sm" style="width:110px" value=${v.label} placeholder="2 a 8" onInput=${e=>upV(v.id,{label:e.target.value})}/></td><td><input class="sm" style="width:150px" value=${v.tamsTxt} placeholder="2, 4, 6, 8" onInput=${e=>upV(v.id,{tamsTxt:e.target.value})}/></td>
        ${['preco'].map(()=>html`<td class="n"><input class="sm num" style="width:84px" inputmode="decimal" value=${fmtIn(v.preco??'')} placeholder="não vende" onInput=${e=>upV(v.id,{preco:e.target.value})}/></td>`)}
        ${(data.config.colunasCusto||CFG_PADRAO.colunasCusto).map(c=>c.id).map(k=>html`<td class="n"><input class="sm num" style="width:76px" inputmode="decimal" value=${fmtIn(v.custo?.[k]??'')} onInput=${e=>upV(v.id,{custo:{...v.custo,[k]:e.target.value}})}/></td>`)}
        <td><button class="icon-btn" aria-label="Remover faixa" onClick=${()=>up({variacoes:f.variacoes.filter(x=>x.id!==v.id)})}>${I('trash','ic sm')}</button></td></tr>`)}</tbody></table></div>
    ${(()=>{ const ts=[...new Set(f.variacoes.flatMap(v=>(v.tamsTxt||'').split(/[,;/]+/).map(x=>x.trim().toUpperCase()).filter(Boolean)))]; return ts.length? html`<div class="stack gap6"><b class="small">Estoque mínimo por tamanho <span class="muted">(em branco usa o mínimo da peça: ${f.minimo===''?data.config.estoqueMinimo:f.minimo})</span></b>
      <div class="row gap8 wrap">${ts.map(t=>html`<label class="minbox"><span>${tamLabel(t)}</span><input type="number" min="0" class="minin" aria-label=${'Mínimo tamanho '+tamLabel(t)} value=${f.minimos?.[t]??''} placeholder=${String(f.minimo===''?data.config.estoqueMinimo:f.minimo)} onInput=${e=>up({minimos:{...f.minimos,[t]:e.target.value}})}/></label>`)}</div></div>` : null; })()}
    <div><button class="btn sm" onClick=${()=>up({variacoes:[...f.variacoes,{id:'v'+uid().slice(-5),label:'',tamsTxt:'',preco:'',custo:{conf:0,maraba:0,bordado:0}}]})}>${I('plus','ic sm')} Adicionar faixa de tamanhos</button></div>
  <//>`;
}

/* ================= SITUAÇÃO DO ESTOQUE ================= */
function situacoesEstoque(){
  const {data, calc}=CTX; const cfg=data.config; const out={urgente:[],pedido:[],minimo:[],ok:[]};
  for (const p of data.produtos){ if(p.ativo===false && !tamanhosDe(p).some(t=>(calc.est.get(sku(p.id,t.tam))||ZERO).agu>0)) continue; 
    for (const t of tamanhosDe(p)){ const min=minDe(p,cfg,t.tam); const k=sku(p.id,t.tam); const o=calc.est.get(k)||ZERO; const r={p,tam:t.tam,k,o,min,faltaPedir:Math.max(0,o.agu-Math.max(0,o.livre)-o.cam)};
      if (r.faltaPedir>0) out.urgente.push(r); else if (o.agu>0) out.pedido.push(r); else if (o.livre<min) out.minimo.push(r); else out.ok.push(r); } }
  return out;
}
function SituacaoEstoque({sel, setSel}){
  const s=situacoesEstoque();
  const cards=[['urgente','Encomenda de pai sem pedido à confecção','bad','Pedir já'],['pedido','Encomenda de pai já pedida, aguardando','warn','A caminho'],['minimo','Abaixo do mínimo, sem encomenda','warn','Repor'],['ok','Em estoque','ok','Tudo certo']];
  const lista=sel? s[sel] : null;
  return html`<div class="stack gap12">
    <div class="alerts">${cards.map(([k,t,sev,tag])=>html`<button class=${'al '+sev+(sel===k?' sel':'')} onClick=${()=>setSel(sel===k?null:k)}><div class="ico">${I(k==='ok'?'check':'alerta')}</div><div><div class="v">${num(s[k].length)} <span class="small muted">tam.</span></div><div class="t">${t}</div>${k!=='ok'?html`<div class="tiny muted">${num(soma(s[k],r=>k==='urgente'?r.faltaPedir:k==='pedido'?r.o.agu:Math.max(0,r.min-r.o.livre)))} peças · ${tag}</div>`:null}</div></button>`)}</div>
    ${lista ? html`<div class="tblwrap"><table class="tbl"><thead><tr><th>Uniforme</th><th>Tam.</th><th class="n">Livre</th><th class="n">Mín.</th><th class="n">Encomendas de pais</th><th class="n">A caminho</th><th class="n">${sel==='urgente'?'Falta pedir':'Repor'}</th><th></th></tr></thead>
      <tbody>${lista.slice().sort((a,b)=>a.p.nome.localeCompare(b.p.nome,'pt-BR')||tamIdx(a.tam)-tamIdx(b.tam)).slice(0,200).map(r=>html`<tr><td><span class="row gap6"><${UIco} sm nome=${r.p.nome}/>${r.p.nome}</span></td><td><${Tam} t=${r.tam}/></td><td class="n">${r.o.livre}</td><td class="n">${r.min}</td><td class="n" style=${r.o.agu?'font-weight:700':''}>${r.o.agu||'—'}</td><td class="n">${r.o.cam||'—'}</td><td class="n b" style=${sel==='urgente'?'color:var(--bad)':''}>${sel==='urgente'?r.faltaPedir:sel==='ok'?'—':Math.max(0,r.min-r.o.livre)}</td>
        <td class="acts">${sel==='urgente'||sel==='minimo'?html`<button class="btn sm" onClick=${()=>CTX.go('compras',{aba:'sugestao'})}>Pedir</button>`:null}</td></tr>`)}</tbody></table></div>` : null}
  </div>`;
}
async function planilhaContagem(){
  const {data, calc}=CTX; const rows=[['Uniforme','Tamanho','Livre no sistema','Contado']];
  for (const p of data.produtos.filter(x=>x.ativo!==false).sort(byNome)) for (const t of tamanhosDe(p)) rows.push([p.nome,tamLabel(t.tam),(calc.est.get(sku(p.id,t.tam))||ZERO).livre,'']);
  await exportarExcel(`contagem-estoque-${hoje()}.xlsx`,[{name:'Contagem',rows}]);
}
async function lerContagem(file){
  await loadScript(CDN.xlsx); const wb=window.XLSX.read(await file.arrayBuffer(),{type:'array'}); const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=window.XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:''}); const out={}; let n=0, miss=0;
  const porNome=new Map(CTX.data.produtos.map(p=>[norm(p.nome),p]));
  for (const r of rows.slice(1)){ const p=porNome.get(norm(r[0])); const tam=String(r[1]||'').trim().toUpperCase().replace('ÚNICO','UN'); const q=String(r[3]??'').trim(); if(q==='') continue; if(!p||!tamanhosDe(p).some(t=>t.tam===tam)){ miss++; continue; } out[sku(p.id,tam)]=String(parseInt(q)||0); n++; }
  return {out,n,miss};
}

/* ================= TROCA ================= */
function TrocaModal({it, onClose, onOk}){
  const {data, calc}=CTX; const prods=data.produtos.filter(p=>p.ativo!==false).sort(byNome);
  const [pid,setPid]=useState(it.produtoId); const p=calc.prodMap.get(pid); const tams=tamanhosVenda(p);
  const [tam,setTam]=useState(tams.find(t=>t.tam!==it.tamanho)?.tam||tams[0]?.tam||''); const [cond,setCond]=useState(false);
  useEffect(()=>{ if(!tams.some(t=>t.tam===tam)) setTam(tams[0]?.tam||''); },[pid]);
  const livre=(calc.est.get(sku(pid,tam))||ZERO).livre; const novoPreco=precoDe(p,tam)??it.preco; const dif=r2((novoPreco-it.preco)*it.qtd);
  return html`<${Modal} title="Registrar troca" onClose=${onClose} footer=${html`<button class="btn" onClick=${onClose}>Cancelar</button><button class="btn pri" disabled=${(it.status==='entregue'&&!cond)||!tam} onClick=${()=>onOk({produtoId:pid,nome:p.nome,categoria:p.categoria||'',tamanho:tam,preco:novoPreco,custo:custoDe(p,tam),tipo:livre>=it.qtd?'pronta':'encomenda'})}>Confirmar troca</button>`}>
    <p>${it.status==='entregue'?'Devolvendo':'Trocando a encomenda'}: <b>${it.nome}</b> <${Tam} t=${it.tamanho}/> ${it.qtd>1?'× '+it.qtd:''}. ${it.status==='entregue'?'A peça devolvida volta para o estoque.':it.status==='chegou'?'A peça separada volta para o estoque livre.':'Se já foi pedida à confecção, entra no estoque livre quando chegar.'}</p>
    <div class="frow"><div class="fld"><label for="tr-p">Trocar por</label><select id="tr-p" value=${pid} onChange=${e=>setPid(e.target.value)}>${prods.map(x=>html`<option value=${x.id}>${x.nome}</option>`)}</select></div>
      <div class="fld"><label for="tr-t">Tamanho</label><select id="tr-t" value=${tam} onChange=${e=>setTam(e.target.value)}>${tams.map(t=>html`<option value=${t.tam}>${tamLabel(t.tam)}</option>`)}</select></div></div>
    <div class="note">${livre>=it.qtd?(it.status==='entregue'?`Tem ${livre} em estoque: sai na hora.`:`Tem ${livre} em estoque: fica separada para retirada.`):'Sem estoque neste tamanho: a nova peça vira encomenda.'} ${dif>0?`O responsável paga a diferença de ${brl(dif)}.`:dif<0?`Fica um crédito de ${brl(-dif)} para o responsável.`:'Mesmo preço, sem diferença.'}</div>
    ${it.status==='entregue'?html`<label class="check"><input type="checkbox" checked=${cond} onChange=${e=>setCond(e.target.checked)}/> Conferi: a peça está sem lavar e sem uso</label>`:null}
  <//>`;
}
