/* ---------- Notas fiscais: XML da NF-e, planilha padrão (CSV/XLSX), PDF anexado ou texto da Skill; prévia, conferência e importação ---------- */
function nfColunas(){ return ['nf_numero','nf_serie','nf_data_emissao','fornecedor_nome','fornecedor_cnpj','produto_codigo','produto_descricao','categoria','quantidade','unidade','valor_unitario','valor_total','validade','lote','observacao']; }
function baixarModelo(){
  const ex=['123456','1','2026-12-15','Atacadão','75315333000109','7891234567890','ARROZ TIPO 1 5KG','Grãos','5','pacote','27.90','139.50','2027-06-30','L2345',''];
  const blob=new Blob(['﻿'+nfColunas().join(';')+'\r\n'+ex.join(';')+'\r\n'],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='modelo-nota-cozinha.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function lerArquivoB64(f){ return new Promise((ok,erro)=>{ const r=new FileReader(); r.onload=()=>ok(String(r.result)); r.onerror=()=>erro(new Error('Não deu para ler o arquivo.')); r.readAsDataURL(f); }); }
function dataIso(v){ v=String(v??'').trim(); if(!v) return ''; if(/^\d{4}-\d{2}-\d{2}$/.test(v)) return v; const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if(!m) return ''; const y=m[3].length===2?'20'+m[3]:m[3]; return y+'-'+pad(+m[2])+'-'+pad(+m[1]); }
/** Texto da Skill do Claude: JSON (mesmo com texto em volta) ou linhas "nome; qtd; unidade; valor total; validade". */
function lerNota(txt){
  const a=txt.indexOf('{'), b=txt.lastIndexOf('}');
  if (a>=0 && b>a){ try{ const j=JSON.parse(txt.slice(a,b+1)); if (Array.isArray(j.itens)) return {nota:{fornecedor:j.fornecedor||'', numero:String(j.numero||''), data:dataIso(j.data), cnpj:String(j.cnpj||'').replace(/\D/g,''), serie:'', valor_total:null},
    linhas:j.itens.map(i=>({descricao:String(i.nome||i.descricao||'').trim(), codigo:'', qtd:+parseNum(i.qtd??i.quantidade)||0, unidade:String(i.unidade||'').trim(), valor_total:i.valor_total==null||i.valor_total===''?null:+parseNum(i.valor_total), validade:dataIso(i.validade), lote:'', erros:[]})).filter(i=>i.descricao)}; }catch{} }
  const linhas=txt.split(/\r?\n/).map(l=>l.split(/;|\t/).map(x=>x.trim())).filter(c=>c.length>=2 && c[0] && !isNaN(parseNum(c[1])))
    .map(c=>({descricao:c[0], codigo:'', qtd:+parseNum(c[1])||0, unidade:c[2]||'', valor_total:c[3]?+parseNum(c[3]):null, validade:dataIso(c[4]), lote:'', erros:[]}));
  return linhas.length? {nota:{fornecedor:'', numero:'', data:'', cnpj:'', serie:'', valor_total:null}, linhas} : null;
}
function nfNum(v){ return v==null||v===''? '' : String(v).replace('.',','); }
function nfLinha(l, g){ const um=(UNIDADES.find(u=>norm(u)===norm(l.unidade))||'un');
  return {...l, incluir:true, item_id:l.item_id || (g?'novo':''), como:l.como||'', qtdE:nfNum(l.qtd), valorE:nfNum(l.valor_total), validade:l.validade||'', lote:l.lote||'', unidadeNova:um,
    nomeNovo:l.descricao ? l.descricao.charAt(0)+l.descricao.slice(1).toLowerCase() : ''}; }

function Notas({irPara}){
  const [lista,setLista]=useState(null); const [n,setN]=useState(null); const [modo,setModo]=useState(null);
  const carregar=()=>api('cozinha/nf_lista',{}).then(r=>setLista(r.notas)).catch(e=>toast(e.message,'erro'));
  useEffect(()=>{ carregar(); },[]);
  if (n) return html`<${NotaConferir} n=${n} setN=${setN} voltar=${()=>setN(null)} feito=${()=>{ setN(null); setModo(null); carregar(); }}/>`;
  if (modo) return html`<${NotaEnviar} voltar=${()=>setModo(null)} abrir=${setN}/>`;
  return html`<div>
    <div class="pagehead"><div><h1>Notas fiscais</h1><p class="sub">Cada nota entra uma vez só (mesmo número + CNPJ é bloqueado).</p></div>
      <div class="acts"><button class="btn" onClick=${baixarModelo}>${I('baixar')} Baixar modelo</button><button class="btn pri" onClick=${()=>setModo('novo')}>${I('upload')} Lançar nota</button></div></div>
    ${!lista? html`<div class="loading"><span class="spin"></span>Carregando…</div>` : !lista.length? html`<${Empty} t="Nenhuma nota lançada ainda.">Envie o XML, o PDF ou a planilha padrão da nota.<//>` : html`
      <div class="tblwrap"><table class="tbl cards"><thead><tr><th>Nota</th><th>Fornecedor</th><th>Emissão</th><th class="n">Itens</th>${ehGestao()?html`<th class="n">Valor</th>`:null}<th>Lançada</th><th></th></tr></thead><tbody>
      ${lista.map(x=>html`<tr><td class="c-tit"><b>Nº ${x.numero}${x.serie?' / '+x.serie:''}</b> <span class="small muted">${{planilha:'planilha',xml:'XML',pdf:'PDF',manual:'manual'}[x.origem]||x.origem}</span></td>
        <td data-l="Fornecedor">${x.fornecedor_nome}${x.fornecedor_cnpj?html`<div class="small muted">${x.fornecedor_cnpj}</div>`:null}</td><td data-l="Emissão">${fData(x.data_emissao)}</td>
        <td class="n" data-l="Itens">${x.itens}</td>${ehGestao()?html`<td class="n" data-l="Valor">${x.valor_total==null?'—':brl(x.valor_total)}</td>`:null}
        <td data-l="Lançada">${fData(x.criado_em)} · ${x.usuario||'—'}</td>
        <td class="acts">${x.arquivo_id?html`<a class="btn sm" href=${fotoUrl(x.arquivo_id)} target="_blank" rel="noopener">${I('file','ic sm')} Arquivo</a>`:null}</td></tr>`)}
      </tbody></table></div>`}
  </div>`;
}

function NotaEnviar({voltar, abrir}){
  const ref=useRef(null); const [busy,setBusy]=useState(false); const [txt,setTxt]=useState(''); const g=ehGestao();
  async function escolher(e){ const f=e.target.files[0]; e.target.value=''; if(!f) return;
    if (f.size>8*1024*1024) return toast('Arquivo grande demais (máx. 8 MB).','erro');
    setBusy(true);
    try{ const b64=await lerArquivoB64(f); const r=await api('cozinha/nf_previa',{arquivo:b64, nome:f.name});
      abrir({...r, origem:{csv:'planilha',xlsx:'planilha',xml:'xml',pdf:'pdf'}[r.tipo], arquivo:b64, arquivo_nome:f.name, linhas:r.linhas.map(l=>nfLinha(l,g))});
    }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  function colar(){ const r=lerNota(txt); if(!r) return toast('Não reconheci o texto. Cole o bloco que a Skill gerou.','erro');
    abrir({tipo:'texto', origem:'manual', nota:r.nota, duplicada:null, linhas:r.linhas.map(l=>nfLinha(l,g))}); }
  return html`<div>
    <div class="pagehead"><div><h1>Lançar nota</h1><p class="sub">Confira a mercadoria com a nota antes de lançar.</p></div><div class="acts"><button class="btn" onClick=${voltar}>${I('left')} Voltar</button></div></div>
    <div class="grid2">
      <div class="card pad stack gap12">
        <h2 class="h2">${I('upload')} Arquivo da nota</h2>
        <p class="small ink2"><b>XML</b> da NF-e e <b>planilha padrão</b> (CSV ou XLSX, aba <code>itens</code>) já vêm com os itens. <b>PDF</b> fica anexado e os itens você confere à mão ou cola o texto da Skill.</p>
        <button class="btn pri" disabled=${busy} onClick=${()=>ref.current.click()}>${busy?html`<span class="spin"></span> Lendo…`:html`${I('upload')} Escolher arquivo`}</button>
        <input ref=${ref} type="file" hidden accept=".pdf,.xml,.csv,.xlsx,application/pdf,text/xml,text/csv" onChange=${escolher}/>
        <button class="btn ghost sm" onClick=${baixarModelo}>${I('baixar','ic sm')} Baixar modelo da planilha</button>
      </div>
      <div class="card pad stack gap12">
        <h2 class="h2">${I('copy')} Texto da Skill do Claude</h2>
        <p class="small ink2">Mande a foto da nota para a Skill <b>Nota fiscal Nova Meta</b> e cole aqui o bloco que ela devolver.</p>
        <textarea style="min-height:130px;font-family:var(--f-mono);font-size:12.5px" value=${txt} onInput=${e=>setTxt(e.target.value)} placeholder='{"fornecedor":"…","numero":"…","data":"2026-12-15","itens":[…]}'></textarea>
        <button class="btn" disabled=${!txt.trim()} onClick=${colar}>${I('file')} Ler texto</button>
      </div>
    </div>
  </div>`;
}

function NotaConferir({n, setN, voltar, feito}){
  const g=ehGestao(); const ativos=C.d.itens.filter(i=>i.ativo); const [busy,setBusy]=useState(false); const [txt,setTxt]=useState('');
  const upN=k=>e=>setN({...n, nota:{...n.nota,[k]:e.target.value}, duplicada:null});
  const upL=(k,campo)=>e=>setN({...n, linhas:n.linhas.map((l,j)=>j===k?{...l,[campo]: e.target.type==='checkbox'?e.target.checked:e.target.value}:l)});
  const novaLinha=()=>setN({...n, linhas:[...n.linhas, nfLinha({descricao:'', qtd:null, unidade:'', valor_total:null, erros:[]}, false)]});
  function colar(){ const r=lerNota(txt); if(!r) return toast('Não reconheci o texto.','erro'); setN({...n, linhas:[...n.linhas, ...r.linhas.map(l=>nfLinha(l,g))]}); setTxt(''); }
  const sel=n.linhas.filter(l=>l.incluir);
  const probl=l=>[!l.item_id && 'escolha o item', l.item_id==='novo' && !(l.nomeNovo||'').trim() && 'dê nome ao item novo', !(parseNum(l.qtdE)>0) && 'quantidade', l.valorE!=='' && !(parseNum(l.valorE)>=0) && 'valor'].filter(Boolean);
  const pend=sel.filter(l=>probl(l).length).length;
  const total=sel.reduce((s,l)=>s+(parseNum(l.valorE)||0),0);
  const cabOk=n.nota.numero.trim() && n.nota.fornecedor.trim() && n.nota.data;
  async function lancar(){ setBusy(true);
    try{
      const itens=sel.map(l=>({...(l.item_id==='novo'?{novo:{nome:(l.nomeNovo||l.descricao).trim(), unidade:l.unidadeNova, categoria:l.categoria||''}}:{item_id:l.item_id}),
        descricao:l.descricao, codigo:l.codigo||'', qtd:parseNum(l.qtdE), custo_total:l.valorE===''?null:parseNum(l.valorE), validade:l.validade||null, lote:l.lote||''}));
      const r=await api('cozinha/nf_importar',{nota:{...n.nota, valor_total:n.nota.valor_total===''?null:n.nota.valor_total}, itens, origem:n.origem, arquivo:n.arquivo||'', arquivo_nome:n.arquivo_nome||''});
      aplicar(r); toast('Nota lançada: '+r.lancados+' entrada(s).'); feito();
    }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  return html`<div>
    <div class="pagehead"><div><h1>Conferir nota</h1><p class="sub">${n.linhas.length?n.linhas.length+' item(ns). Confira o item do estoque, a quantidade (na unidade do estoque) e a validade.':'Arquivo anexado. Inclua os itens da nota.'}</p></div>
      <div class="acts"><button class="btn" onClick=${voltar}>${I('left')} Voltar</button></div></div>
    ${n.duplicada?html`<div class="aviso bad" style="margin-bottom:12px">${I('alerta')}<span>Essa nota já foi lançada (nº ${n.duplicada.numero} de ${n.duplicada.fornecedor}, em ${fData(n.duplicada.em)}). Não dá para lançar de novo.</span></div>`:null}
    <div class="card pad" style="margin-bottom:14px"><div class="frow">
      <${Fld} label="Número da nota"><input value=${n.nota.numero} onInput=${upN('numero')} class=${n.nota.numero.trim()?'':'falta'}/><//>
      <${Fld} label="Série"><input value=${n.nota.serie||''} onInput=${upN('serie')} style="max-width:90px"/><//>
      <${Fld} label="Emissão"><input type="date" value=${n.nota.data} onInput=${upN('data')} class=${n.nota.data?'':'falta'}/><//>
    </div><div class="frow">
      <${Fld} label="Fornecedor"><input value=${n.nota.fornecedor} onInput=${upN('fornecedor')} class=${n.nota.fornecedor.trim()?'':'falta'}/><//>
      <${Fld} label="CNPJ" hint="Só números."><input inputmode="numeric" value=${n.nota.cnpj||''} onInput=${upN('cnpj')}/><//>
      ${n.arquivo_nome?html`<${Fld} label="Arquivo"><span class="small ink2" style="padding-top:8px">${I('file','ic sm')} ${n.arquivo_nome}</span><//>`:null}
    </div></div>
    <div class="stack gap8">${n.linhas.map((l,k)=>{ const it=ativos.find(i=>i.id===l.item_id); const pr=l.incluir?probl(l):[]; return html`<div class=${'card pad nota-l'+(l.incluir?'':' off')+(pr.length?' erro':'')}>
      <label class="check nota-n"><input type="checkbox" checked=${l.incluir} onChange=${upL(k,'incluir')}/><span>${l.descricao?html`<b>${l.descricao}</b>`:html`<input class="sm" value=${l.descricao} onInput=${upL(k,'descricao')} placeholder="Descrição na nota"/>`}<span class="small muted"> ${l.qtd!=null?'· nota: '+qtdF(l.qtd)+' '+l.unidade:''}${l.valor_total!=null?' · '+brl(l.valor_total):''}${l.codigo?' · cód. '+l.codigo:''}</span>
        ${l.como==='memorizado'?Pill('vínculo lembrado','ok'):l.como==='parecido'?Pill('sugestão, confira','warn'):null}</span></label>
      ${l.erros&&l.erros.length?html`<p class="small" style="color:var(--bad);margin:4px 0 0">Na planilha: ${l.erros.join('; ')}.</p>`:null}
      ${l.incluir?html`<div class="frow">
        <${Fld} label="Item do estoque"><select value=${l.item_id} onChange=${upL(k,'item_id')} class=${l.item_id?'':'falta'}><option value="">Escolha…</option>${g?html`<option value="novo">+ Cadastrar item novo</option>`:null}${ativos.map(i=>html`<option value=${i.id}>${i.nome} (${i.unidade})</option>`)}</select><//>
        ${l.item_id==='novo'?html`<${Fld} label="Nome do item novo"><input value=${l.nomeNovo} onInput=${upL(k,'nomeNovo')}/><//><${Fld} label="Unidade"><select value=${l.unidadeNova} onChange=${upL(k,'unidadeNova')}>${UNIDADES.map(u=>html`<option value=${u}>${u}</option>`)}</select><//>`:null}
        <${Fld} label=${'Quantidade'+(it?' ('+it.unidade+')':'')}><input inputmode="decimal" class=${'num'+(parseNum(l.qtdE)>0?'':' falta')} value=${l.qtdE} onInput=${upL(k,'qtdE')}/><//>
        <${Fld} label="Valor total"><input inputmode="decimal" class="num" value=${l.valorE} onInput=${upL(k,'valorE')} placeholder="R$"/><//>
        <${Fld} label="Validade"><input type="date" value=${l.validade} onInput=${upL(k,'validade')}/><//>
        <${Fld} label="Lote"><input value=${l.lote} onInput=${upL(k,'lote')} style="max-width:110px"/><//>
      </div>${pr.length?html`<p class="small" style="color:var(--bad);margin:0">Falta: ${pr.join(', ')}.</p>`:null}`:null}
    </div>`; })}</div>
    <div class="row gap8 wrap" style="margin:12px 0">
      <button class="btn sm" onClick=${novaLinha}>${I('plus','ic sm')} Linha</button>
      ${n.tipo==='pdf'?html`<input class="sm grow" style="max-width:420px" value=${txt} onInput=${e=>setTxt(e.target.value)} placeholder="Ou cole o texto da Skill para preencher os itens"/><button class="btn sm" disabled=${!txt.trim()} onClick=${colar}>Ler texto</button>`:null}
    </div>
    <div class="nota-rodape"><span class="grow small">${sel.length} de ${n.linhas.length} itens · ${brl(total)}${pend?html` · <b style="color:var(--bad)">${pend} a completar</b>`:''}${!cabOk?html` · <b style="color:var(--bad)">preencha número, emissão e fornecedor</b>`:''}</span>
      <button class="btn pri" disabled=${busy||!!n.duplicada||pend||!cabOk||(!sel.length&&!n.arquivo)} onClick=${lancar}>${busy?'Lançando…':sel.length?'Lançar '+sel.length+' entrada(s)':'Registrar nota'}</button></div>
  </div>`;
}
