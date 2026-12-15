/* ---------- Usei: baixa rápida pelo celular (consumo, reposição e perda), favoritos e mais usados no topo, PVPS ---------- */
function useiModos(){ return {usei:['Usei','saida','Quanto você usou?'], chegou:['Chegou','entrada','Quanto chegou?'], perda:['Perda','alerta','Quanto foi perdido?']}; }
function useiMotivos(){ return ['Vencido','Estragou','Caiu / derramou','Sobra descartada']; }
/** Lote que deve sair primeiro (validade mais próxima; sem validade por último). */
function lotePVPS(itemId){ return lotesDe(itemId).slice().sort((a,b)=>(a.validade||'9999').localeCompare(b.validade||'9999') || a.criado_em.localeCompare(b.criado_em))[0]||null; }

function Usei(){
  const [modo,setModo]=useState('usei'); const [busca,setBusca]=useState(''); const [sel,setSel]=useState(null);
  const usos=C.d.usos||{};
  const lista=C.d.itens.filter(i=>i.ativo && (!busca || norm(i.nome).includes(norm(busca)) || norm(i.categoria).includes(norm(busca))))
    .sort((a,b)=>(b.favorito-a.favorito) || ((usos[b.id]||0)-(usos[a.id]||0)) || a.nome.localeCompare(b.nome,'pt-BR'));
  async function fav(i,e){ e.stopPropagation(); try{ aplicar(await api('cozinha/favorito',{item_id:i.id, favorito:!i.favorito})); }catch(er){ toast(er.message,'erro'); } }
  const M=useiModos();
  return html`<div class="usei">
    <div class="pagehead"><div><h1>${M[modo][0]}</h1><p class="sub">${modo==='usei'?'Lance na hora, não deixe para o fim do dia.':modo==='chegou'?'Reposição que chegou sem nota (doação, troca). Com nota, use Notas fiscais.':'Toda perda tem motivo.'}</p></div></div>
    <div class="seg usei-seg">${Object.entries(M).map(([k,[t,ic]])=>html`<button class=${modo===k?'on':''} onClick=${()=>setModo(k)}>${I(ic,'ic sm')} ${t}</button>`)}</div>
    <div class="bar-filtros"><${SearchBox} value=${busca} onInput=${setBusca} placeholder="Buscar produto"/></div>
    ${!lista.length? html`<${Empty} t=${busca?'Nada com esse nome.':'Nenhum item cadastrado.'}><//>` : html`<div class="lst usei-l">${lista.map(i=>{ const s=situacao(i); const l=lotePVPS(i.id); return html`
      <div class="lin usei-it" role="button" tabindex="0" onClick=${()=>setSel(i.id)} onKeyDown=${e=>e.key==='Enter'&&setSel(i.id)}>
        <button class=${'icon-btn estrela'+(i.favorito?' on':'')} aria-label=${i.favorito?'Tirar dos favoritos':'Marcar como favorito'} aria-pressed=${i.favorito} onClick=${e=>fav(i,e)}>${I('estrela')}</button>
        <div class="grow"><b>${i.nome}</b><div class="sub">${qtdF(i.saldo)} ${i.unidade}${s[1]!=='ok'?html` · <span class=${'t-'+s[1]}>${s[0]}</span>`:''}${l&&l.validade?html` · vence ${fDataC(l.validade)}`:''}</div></div>
        <span class=${'btn sm '+(modo==='perda'?'danger':modo==='chegou'?'':'pri')}>${M[modo][0]}</span>
      </div>`; })}</div>`}
    ${sel?html`<${UseiLancar} modo=${modo} id=${sel} fechar=${()=>setSel(null)}/>`:null}
  </div>`;
}

function UseiLancar({modo, id, fechar}){
  const i=C.d.itens.find(x=>x.id===id); const M=useiModos();
  const [q,setQ]=useState(''); const [motivo,setMotivo]=useState(''); const [obs,setObs]=useState('');
  const [validade,setValidade]=useState(''); const [lote,setLote]=useState(''); const [busy,setBusy]=useState(false);
  const l=lotePVPS(id); const n=parseNum(q);
  const passo=v=>setQ(String(Math.max(0, Math.round(((parseNum(q)||0)+v)*1000)/1000)).replace('.',','));
  const falta = !(n>0) ? 'Informe a quantidade.' : modo!=='chegou' && n>i.saldo+0.0005 ? 'Só há '+qtdF(i.saldo)+' '+i.unidade+'. Se a prateleira tem mais, peça uma contagem.' : modo==='perda'&&!motivo ? 'Escolha o motivo.' : motivo==='Outro'&&!obs.trim() ? 'Diga o motivo.' : '';
  async function ok(){ setBusy(true);
    try{
      const r = modo==='chegou' ? await api('cozinha/entrada',{item_id:id, qtd:n, validade:validade||null, lote, obs:obs||'Reposição'})
        : await api('cozinha/saida',{item_id:id, qtd:n, tipo:modo==='perda'?'perda':'saida', obs:modo==='perda'?[motivo,obs].filter(Boolean).join(': '):obs});
      aplicar(r);
      const novo=r.itens.find(x=>x.id===id);
      toast(i.nome+': '+(modo==='chegou'?'+':'−')+qtdF(n)+' '+i.unidade+(novo&&modo!=='chegou'&&novo.minimo>0&&novo.saldo<novo.minimo?'. Abaixo do mínimo: entrou em Precisa comprar.':'.'));
      fechar();
    }catch(er){ toast(er.message,'erro'); }
    setBusy(false); }
  if(!i) return null;
  return html`<${Modal} title=${i.nome} onClose=${fechar}
    footer=${html`<button class="btn" type="button" onClick=${fechar}>Cancelar</button><button class=${'btn '+(modo==='perda'?'dangerfill':'pri')} disabled=${busy||!!falta} onClick=${ok}>${busy?'Salvando…':'Confirmar'}</button>`}>
    <div class="stack gap12">
      <p class="small ink2">Em estoque: <b>${qtdF(i.saldo)} ${i.unidade}</b>${i.minimo?' · mínimo '+qtdF(i.minimo):''}</p>
      ${modo!=='chegou'&&l?html`<div class="pvps">${I('prazos','ic sm')}<span>Use primeiro: ${l.lote?'lote '+l.lote+' · ':''}${l.validade?'vence '+fData(l.validade):'sem validade'} · ${qtdF(l.saldo)} ${i.unidade}</span></div>`:null}
      <${Fld} label=${M[modo][2]+' ('+i.unidade+')'}>
        <div class="qstep"><button type="button" class="btn" aria-label="Menos 1" onClick=${()=>passo(-1)}>${I('minus')}</button><input inputmode="decimal" class="num" value=${q} onInput=${e=>setQ(e.target.value)} autofocus aria-label="Quantidade"/><button type="button" class="btn" aria-label="Mais 1" onClick=${()=>passo(1)}>${I('plus')}</button></div>
      <//>
      ${modo==='perda'?html`<${Fld} label="Motivo"><div class="seg wrap">${useiMotivos().map(m=>html`<button type="button" class=${motivo===m?'on':''} onClick=${()=>setMotivo(m)}>${m}</button>`)}<button type="button" class=${motivo==='Outro'?'on':''} onClick=${()=>setMotivo('Outro')}>Outro</button></div><//>`:null}
      ${modo==='chegou'?html`<div class="frow"><${Fld} label="Validade"><input type="date" value=${validade} onInput=${e=>setValidade(e.target.value)}/><//><${Fld} label="Lote"><input value=${lote} onInput=${e=>setLote(e.target.value)}/><//></div>`:null}
      <${Fld} label=${modo==='perda'&&motivo==='Outro'?'Diga o motivo':'Observação (opcional)'}><input value=${obs} onInput=${e=>setObs(e.target.value)} placeholder=${modo==='usei'?'Ex.: almoço do integral':''}/><//>
      ${falta&&q?html`<p class="small" style="color:var(--bad)">${falta}</p>`:null}
    </div>
  <//>`;
}
