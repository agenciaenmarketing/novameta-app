/* ================= Portal: Alunos (lista com situação e filtros) e ficha do aluno =================
   Situação (Ativo, Ex-aluno, Transferido, Trancado, Pré-matrícula; lista editável em Configurações), filtros por situação,
   turma, segmento e anos de entrada/saída, CSV, e a ficha com linha do tempo (matrícula, rematrícula, saída, ocorrências, observações). */
const RESP={sim:['Vai','ok'],nao:['Não vai','bad'],pendente:['Sem resposta','warn']};
const COB={pago:['Pago','ok'],emitido:['A vencer',''],nao_emitido:['A emitir',''],isento:['Isento',''],cancelado:['Cancelado',''],reembolsado:['Reembolsado','']};
const ITEM={chegou:'pronto p/ retirada',aguardando:'aguardando confecção',cancelado:'cancelado',trocado:'trocado',devolvido:'devolvido'};
const SIT_COR={ativo:'ok', ex_aluno:'', transferido:'warn', trancado:'bad', pre_matricula:'warn'};
const sitNome=(l,k)=>((l||[]).find(s=>s.k===k)||{}).nome||k||'—';

function Alunos(){
  const [f,setF]=useState({q:'', situacao:lsGet('nm-al-sit')??'ativo', turma_id:'', segmento:'', ano_entrada:'', ano_saida:''});
  const [d,setD]=useState(null); const [abre,setAbre]=useState(null); const t=useRef(0);
  async function carregar(){ try{ setD(await api('portal/alunos',f)); }catch(e){ toast(e.message,'erro'); } }
  useEffect(()=>{ clearTimeout(t.current); t.current=setTimeout(carregar, f.q?300:0); },[f]);
  const up=(k,v)=>{ setF(x=>({...x,[k]:v})); if(k==='situacao') lsSet('nm-al-sit',v); };
  const csv='/api/portal/alunos_csv?'+new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([,v])=>v))).toString();
  const segs=d?[...new Set(d.turmas.map(t=>t.segmento).filter(Boolean))]:[];
  if (abre) return html`<${FichaAluno} id=${abre} voltar=${()=>{ setAbre(null); carregar(); }}/>`;
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('alunos')}</span><div class="grow"><h1>Alunos</h1><p class="sub">Situação, histórico e o que cada aluno tem em eventos e uniformes.</p></div>
      <a class="btn" href=${csv}>${I('baixar')} Exportar CSV</a></div>
    ${d?html`<div class="seg wrap cur-funil" role="group" aria-label="Situação"><button class=${!f.situacao?'on':''} onClick=${()=>up('situacao','')}>Todas <span class="n">${Object.values(d.por_situacao).reduce((a,b)=>a+(+b),0)}</span></button>${d.situacoes.map(s=>html`<button class=${f.situacao===s.k?'on':''} onClick=${()=>up('situacao',f.situacao===s.k?'':s.k)}>${s.nome} <span class="n">${d.por_situacao[s.k]||0}</span></button>`)}</div>`:null}
    <div class="bar-filtros">
      <${SearchBox} value=${f.q} onInput=${v=>up('q',v)} placeholder="Nome do aluno, do responsável ou matrícula"/>
      ${d?html`<select class="inline-input" aria-label="Segmento" value=${f.segmento} onChange=${e=>up('segmento',e.target.value)}><option value="">Todos os segmentos</option>${segs.map(s=>html`<option>${s}</option>`)}</select>
      <select class="inline-input" aria-label="Turma" value=${f.turma_id} onChange=${e=>up('turma_id',e.target.value)}><option value="">Todas as turmas</option>${d.turmas.filter(t=>!f.segmento||t.segmento===f.segmento).map(t=>html`<option value=${t.id}>${t.nome}${t.ano_letivo?' ('+t.ano_letivo+')':''}</option>`)}</select>
      <select class="inline-input" aria-label="Ano de entrada" value=${f.ano_entrada} onChange=${e=>up('ano_entrada',e.target.value)}><option value="">Entrada: todos</option>${d.anos.map(a=>html`<option>${a}</option>`)}</select>
      <select class="inline-input" aria-label="Ano de saída" value=${f.ano_saida} onChange=${e=>up('ano_saida',e.target.value)}><option value="">Saída: todos</option>${d.anos.map(a=>html`<option>${a}</option>`)}</select>`:null}
    </div>
    ${!d?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:!d.alunos.length?html`<${Empty} t="Nenhum aluno com esses filtros."/>`:html`
      <p class="small muted" style="margin:0 0 8px">${d.alunos.length}${d.limite?'+ (mostrando os 500 primeiros; refine a busca)':''} aluno(s)</p>
      <div class="lst">${d.alunos.map(a=>html`<button class="lin aud" onClick=${()=>setAbre(a.id)}>
        <div class="grow"><b>${a.nome}</b><div class="sub">${a.turma||'sem turma'}${a.responsavel?' · '+a.responsavel:''}${a.ano_entrada?' · entrou em '+a.ano_entrada:''}${a.ano_saida?' · saiu em '+a.ano_saida:''}</div></div>
        ${Pill(sitNome(d.situacoes,a.situacao), SIT_COR[a.situacao]||'')}${I('right')}</button>`)}</div>`}
  </div>`;
}

function FichaAluno({id, voltar}){
  const [f,setF]=useState(null); const [erro,setErro]=useState(''); const [mod,setMod]=useState(null);
  async function carregar(){ try{ setF(await api('portal/ficha',{id})); }catch(e){ setErro(e.message); } }
  useEffect(()=>{ carregar(); },[id]);
  const h=hoje();
  if (erro) return html`<div><button class="btn" onClick=${voltar}>${I('left')} Voltar</button><${Aviso} erro=${erro}/></div>`;
  if (!f) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  const a=f.aluno;
  return html`<div>
    <button class="btn" style="margin-bottom:12px" onClick=${voltar}>${I('left')} Alunos</button>
    <div class="card pad ficha">
      <div class="row gap8 wrap" style="align-items:flex-start"><div class="grow"><h2 style="font-family:var(--f-display);font-size:22px">${a.nome}</h2>
        <p class="small ink2">${a.turma||'sem turma'} · matrícula ${a.matricula}${a.ano_entrada?' · entrou em '+a.ano_entrada:''}${a.ano_saida?' · saiu em '+a.ano_saida:''}</p></div>
        ${Pill(sitNome(f.situacoes,a.situacao), SIT_COR[a.situacao]||'')}</div>
      <p class="small ink2">Responsável: ${a.responsavel||'não informado'}${a.telefone?' · '+a.telefone:''}${a.email?' · '+a.email:''}</p>
      ${f.pode_editar?html`<div class="row gap8 wrap" style="margin-top:10px"><button class="btn" onClick=${()=>setMod('sit')}>${I('edit')} Mudar situação</button><button class="btn" onClick=${()=>setMod('nota')}>${I('plus')} Registrar na linha do tempo</button></div>`:null}
      <h5>Linha do tempo</h5>
      ${f.historico.length?html`<ol class="tl">${f.historico.map(e=>html`<li class=${'tl-'+e.tipo}><span class="tl-d">${fData(e.data)}</span><div><b>${f.tipos[e.tipo]||e.tipo}${e.tipo==='situacao'||e.tipo==='saida'?': '+sitNome(f.situacoes,e.de)+' → '+sitNome(f.situacoes,e.para):''}</b>
          ${e.texto?html`<div class="small">${e.texto}</div>`:null}<div class="sub">${e.por||'Sistema'}</div></div></li>`)}</ol>`
        :html`<p class="small ink2">Nada registrado ainda.${a.criado_em?' Cadastrado em '+fData(a.criado_em)+'.':''}</p>`}
      ${f.eventos?html`<h5>Eventos</h5>${f.eventos.length?html`<div class="lst">${f.eventos.map(e=>{
          let c=e.cobranca?(COB[e.cobranca]||[e.cobranca,'']):null;
          if (e.cobranca==='emitido'&&e.vencimento&&e.vencimento<h) c=['Vencido','bad'];
          const val=e.cobranca==='pago'? brl(e.valor_pago??e.valor)+' em '+fData(e.pago_em) : (e.valor!=null? brl(e.valor)+(e.vencimento?' · vence '+fData(e.vencimento):'') : '');
          const r=RESP[e.resposta]||[e.resposta,''];
          return html`<div class="lin"><div class="grow"><a href=${'/passeios/passeios/'+e.passeio_id}><b>${e.nome}</b></a><div class="sub">${fData(e.data)}${val&&e.resposta==='sim'?' · '+val:''}</div></div>
            <div class="row gap6 wrap">${Pill(r[0],r[1])}${c&&e.resposta==='sim'?Pill(c[0],c[1]):null}</div></div>`; })}</div>`
        : html`<p class="small ink2">Nenhum evento.</p>`}`:null}
      ${f.uniforme?html`<h5>Uniformes</h5>${f.uniforme.length?html`<div class="lst">${f.uniforme.map(v=>html`<div class="lin">
          <div class="grow"><b>${v.numero?'Venda nº '+v.numero+' · ':''}${fData(v.data)}</b>
            <div class="sub">${v.itens.map(i=>i.nome+' '+i.tamanho+(i.qtd>1?' ×'+i.qtd:'')+(ITEM[i.status]?' ('+ITEM[i.status]+')':'')).join('; ')}</div></div>
          ${v.cancelada?Pill('Cancelada'):v.saldo>0?Pill('Falta '+brl(v.saldo),'bad'):Pill('Pago','ok')}</div>`)}</div>`
        : html`<p class="small ink2">Nenhuma compra de uniforme.</p>`}`:null}
    </div>
    ${mod==='sit'?html`<${MudarSituacao} f=${f} fechar=${()=>setMod(null)} feito=${()=>{ setMod(null); toast('Situação atualizada.'); carregar(); }}/>`:null}
    ${mod==='nota'?html`<${AnotarAluno} f=${f} fechar=${()=>setMod(null)} feito=${()=>{ setMod(null); toast('Registrado.'); carregar(); }}/>`:null}
  </div>`;
}

function MudarSituacao({f, fechar, feito}){
  const [x,setX]=useState({situacao:f.aluno.situacao, data:hoje(), motivo:''}); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  async function ok(e){ e.preventDefault(); setBusy(true); setErro('');
    try{ await api('portal/aluno_situacao',{id:f.aluno.id, ...x}); feito(); }catch(er){ setErro(er.message); setBusy(false); } }
  return html`<${Modal} title=${'Situação de '+f.aluno.nome} onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Nova situação"><select value=${x.situacao} onChange=${e=>setX({...x, situacao:e.target.value})}>${f.situacoes.map(s=>html`<option value=${s.k}>${s.nome}</option>`)}</select><//>
      <${Fld} label="Data"><input type="date" required value=${x.data} onInput=${e=>setX({...x, data:e.target.value})}/><//>
      <${Fld} label="Motivo" hint="Fica no histórico do aluno e na auditoria."><textarea required rows="3" maxlength="1000" value=${x.motivo} onInput=${e=>setX({...x, motivo:e.target.value})}></textarea><//>
      <${Aviso} erro=${erro}/>
      <div class="row"><button class="btn pri right" disabled=${busy||x.situacao===f.aluno.situacao||!x.motivo.trim()}>${busy?'Salvando…':'Salvar'}</button></div>
    </form>
  <//>`;
}

function AnotarAluno({f, fechar, feito}){
  const tipos=Object.entries(f.tipos).filter(([k])=>k!=='saida');
  const [x,setX]=useState({tipo:'observacao', data:hoje(), texto:''}); const [busy,setBusy]=useState(false); const [erro,setErro]=useState('');
  async function ok(e){ e.preventDefault(); setBusy(true); setErro('');
    try{ await api('portal/aluno_anotar',{id:f.aluno.id, ...x}); feito(); }catch(er){ setErro(er.message); setBusy(false); } }
  return html`<${Modal} title="Registrar na linha do tempo" onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Tipo"><div class="seg wrap">${tipos.map(([k,t])=>html`<button type="button" class=${x.tipo===k?'on':''} onClick=${()=>setX({...x, tipo:k})}>${t}</button>`)}</div><//>
      <${Fld} label="Data"><input type="date" required value=${x.data} onInput=${e=>setX({...x, data:e.target.value})}/><//>
      <${Fld} label="Descrição"><textarea rows="3" maxlength="1000" value=${x.texto} onInput=${e=>setX({...x, texto:e.target.value})}></textarea><//>
      <${Aviso} erro=${erro}/>
      <div class="row"><button class="btn pri right" disabled=${busy}>${busy?'Salvando…':'Registrar'}</button></div>
    </form>
  <//>`;
}
