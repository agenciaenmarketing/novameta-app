/* ================= Portal: Avisos internos =================
   Lista do que está no ar para a pessoa (fixados primeiro), "Li e entendi" quando o aviso pede confirmação,
   e a gestão (administrador): criar/editar com público-alvo, agenda, anexos, e o relatório de quem leu. */
const AV_PUB = {todos:'Todos', perfil:'Por perfil', setor:'Por setor', pessoa:'Pessoas'};
const AV_SIT = {agendado:['Agendado','warn'], expirado:['Expirado',''], no_ar:['No ar','ok']};
function dtLocal(iso){ if(!iso) return ''; const d=new Date(iso); const p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes()); }
function lerArquivo(file){ return new Promise((ok,er)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>er(new Error('Não leu o arquivo.')); r.readAsDataURL(file); }); }
function ehVideo(l){ return /youtu\.?be|vimeo|drive\.google/i.test(l); }

function Avisos({eu, mudou}){
  const [d,setD]=useState(null); const [gestao,setGestao]=useState(false); const [cat,setCat]=useState('');
  const [ed,setEd]=useState(null); const [lei,setLei]=useState(null); const [abre,setAbre]=useState(null);
  async function carregar(){ try{ const r=await api('portal/avisos',{gestao, categoria:cat}); setD(r); mudou&&mudou(r.nao_lidos); }catch(e){ toast(e.message,'erro'); } }
  useEffect(()=>{ carregar(); },[gestao,cat]);
  async function ler(a){ try{ const r=await api('portal/aviso_ler',{id:a.id}); setD(x=>({...x, avisos:x.avisos.map(v=>v.id===a.id?{...v, lido_em:new Date().toISOString()}:v)})); mudou&&mudou(r.nao_lidos); if(a.exige_leitura) toast('Leitura confirmada.'); }catch(e){ toast(e.message,'erro'); } }
  function abrir(a){ setAbre(abre===a.id?null:a.id); if(!gestao&&!a.lido_em&&!a.exige_leitura) ler(a); }
  async function excluir(a){ try{ setD(await api('portal/aviso_excluir',{id:a.id})); setEd(null); toast('Aviso excluído.'); }catch(e){ toast(e.message,'erro'); } }
  if (!d) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  const pode=d.gestao;
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('aviso')}</span><div class="grow"><h1>Avisos</h1><p class="sub">${gestao?'Gestão: todos os avisos, inclusive agendados e expirados.':'Comunicados da escola para você.'}</p></div>
      ${pode?html`<div class="row gap8 wrap"><button class=${'btn'+(gestao?' on':'')} onClick=${()=>setGestao(!gestao)}>${I(gestao?'left':'config')} ${gestao?'Ver como leitor':'Gestão'}</button><button class="btn pri" onClick=${()=>setEd({})}>${I('plus')} Novo aviso</button></div>`:null}</div>
    <div class="seg wrap cur-funil" role="group" aria-label="Categoria"><button class=${!cat?'on':''} onClick=${()=>setCat('')}>Todas</button>${d.categorias.map(c=>html`<button class=${cat===c?'on':''} onClick=${()=>setCat(cat===c?'':c)}>${c}</button>`)}</div>
    ${!d.avisos.length?html`<${Empty} t=${gestao?'Nenhum aviso criado ainda.':'Nenhum aviso para você agora.'}/>`:html`<div class="stack gap10 avisos">${d.avisos.map(a=>{ const aberto=abre===a.id; const s=AV_SIT[a.situacao];
      return html`<article class=${'card pad av'+(a.fixado?' fix':'')+(!gestao&&!a.lido_em?' novo':'')} style=${'--pc:'+prioDe(a.prioridade).cor}>
        <button class="av-h" onClick=${()=>abrir(a)} aria-expanded=${aberto}>
          <div class="grow"><b>${a.fixado?I('bandeira','ic sm'):null}${a.titulo}</b>
            <div class="sub">${fData(a.publicar_em)} ${fHora(a.publicar_em)}${a.autor?' · '+a.autor:''}${a.expira_em?' · até '+fData(a.expira_em):''}</div></div>
          <div class="row gap6 wrap av-pills">${a.categoria?Pill(a.categoria):null}${a.prioridade>0?PrioPill(a.prioridade):null}
            ${gestao&&s?Pill(s[0],s[1]):null}${gestao&&a.leitura?Pill('Leram '+a.leitura.lidos+'/'+a.leitura.total, a.leitura.lidos<a.leitura.total?'warn':'ok'):null}
            ${!gestao&&!a.lido_em?Pill('Novo','bad'):null}${!gestao&&a.exige_leitura&&a.lido_em?Pill('Lido','ok'):null}</div>
        </button>
        ${aberto?html`<div class="av-b">
          <div class="av-t">${a.texto}</div>
          ${a.anexos.length||a.links.length?html`<div class="av-anx">
            ${a.anexos.filter(x=>/^image\//.test(x.mime)).map(x=>html`<a href=${fotoUrl(x.id)} target="_blank" rel="noopener"><img loading="lazy" src=${fotoUrl(x.id)} alt=${x.nome}/></a>`)}
            ${a.anexos.filter(x=>!/^image\//.test(x.mime)).map(x=>html`<a class="btn" href=${fotoUrl(x.id)} target="_blank" rel="noopener">${I('baixar')} ${x.nome}</a>`)}
            ${a.links.map(l=>html`<a class="btn" href=${l} target="_blank" rel="noopener noreferrer">${I('externo')} ${ehVideo(l)?'Assistir vídeo':'Abrir link'}</a>`)}
          </div>`:null}
          <div class="row gap8 wrap" style="margin-top:12px">
            ${!gestao&&a.exige_leitura&&!a.lido_em?html`<button class="btn pri" onClick=${()=>ler(a)}>${I('check')} Li e entendi</button>`:null}
            ${!gestao&&a.lido_em&&a.exige_leitura?html`<span class="small muted">Você confirmou a leitura em ${fData(a.lido_em)} ${fHora(a.lido_em)}.</span>`:null}
            ${gestao?html`<button class="btn" onClick=${()=>setEd(a)}>${I('edit')} Editar</button>${a.exige_leitura?html`<button class="btn" onClick=${()=>setLei(a)}>${I('usuarios')} Quem leu</button>`:null}
              <span class="small muted">Público: ${AV_PUB[a.publico_tipo]}${a.publico_valores.length?' ('+a.publico_valores.map(v=>(d.opcoes&&(d.opcoes.setores[v]||d.opcoes.perfis[v]||(d.opcoes.pessoas.find(p=>p.id===v)||{}).nome))||v).join(', ')+')':''}</span>`:null}
          </div>
        </div>`:null}
      </article>`; })}</div>`}
    ${ed?html`<${AvisoEd} a=${ed} cats=${d.categorias} op=${d.opcoes} fechar=${()=>setEd(null)} excluir=${excluir} salvo=${r=>{ setD(r); setEd(null); setGestao(true); toast('Aviso salvo.'); }}/>`:null}
    ${lei?html`<${AvisoLeituras} a=${lei} fechar=${()=>setLei(null)}/>`:null}
  </div>`;
}

function AvisoEd({a, cats, op, fechar, salvo, excluir}){
  const novo=!a.id;
  const [f,setF]=useState({titulo:a.titulo||'', texto:a.texto||'', categoria:a.categoria||cats[0]||'', prioridade:a.prioridade||0,
    publico_tipo:a.publico_tipo||'todos', publico_valores:a.publico_valores||[], publicar_em:dtLocal(a.publicar_em), expira_em:dtLocal(a.expira_em),
    fixado:!!a.fixado, exige_leitura:!!a.exige_leitura, links:(a.links||[]).join('\n')});
  const [novos,setNovos]=useState([]); const [rem,setRem]=useState([]); const [busy,setBusy]=useState(false); const [erro,setErro]=useState(''); const [conf,setConf]=useState(false);
  const up=(k,v)=>setF(x=>({...x,[k]:v}));
  const opcoes=f.publico_tipo==='setor'?Object.entries(op.setores):f.publico_tipo==='perfil'?Object.entries(op.perfis):f.publico_tipo==='pessoa'?op.pessoas.map(p=>[p.id,p.nome]):[];
  const marca=k=>up('publico_valores', f.publico_valores.includes(k)?f.publico_valores.filter(x=>x!==k):[...f.publico_valores,k]);
  async function anexar(e){ const fs=[...e.target.files]; e.target.value='';
    for (const file of fs){ try{
      if (/^image\//.test(file.type)) setNovos(x=>[...x,{nome:file.name, dados:null, img:true, p:comprimirFoto(file,1600,0.8)}]);
      else if (file.type==='application/pdf'||/\.pdf$/i.test(file.name)){ if(file.size>8*1024*1024) throw new Error(file.name+': máx. 8 MB.'); setNovos(x=>[...x,{nome:file.name, dados:null, p:lerArquivo(file)}]); }
      else throw new Error(file.name+': envie PDF ou imagem.');
    }catch(er){ toast(er.message,'erro'); } } }
  async function salvar(e){ e.preventDefault(); setBusy(true); setErro('');
    try{
      const an=await Promise.all(novos.map(async n=>({nome:n.nome, dados:await n.p})));
      const r=await api('portal/aviso_salvar',{aviso:{...f, id:a.id||'', links:f.links.split(/\s+/).filter(Boolean), anexos_novos:an, anexos_remover:rem}});
      salvo(r);
    }catch(er){ setErro(er.message); setBusy(false); } }
  return html`<${Modal} title=${novo?'Novo aviso':'Editar aviso'} onClose=${fechar} wide>
    <form class="stack gap12" onSubmit=${salvar}>
      <${Fld} label="Título"><input required maxlength="160" value=${f.titulo} onInput=${e=>up('titulo',e.target.value)}/><//>
      <${Fld} label="Texto"><textarea required rows="6" maxlength="10000" value=${f.texto} onInput=${e=>up('texto',e.target.value)}></textarea><//>
      <div class="cfg-grid">
        <${Fld} label="Categoria"><select value=${f.categoria} onChange=${e=>up('categoria',e.target.value)}>${cats.map(c=>html`<option>${c}</option>`)}</select><//>
        <${Fld} label="Prioridade"><${PrioSeg} v=${f.prioridade} set=${v=>up('prioridade',v)}/><//>
      </div>
      <${Fld} label="Para quem"><div class="seg wrap">${Object.entries(AV_PUB).map(([k,t])=>html`<button type="button" class=${f.publico_tipo===k?'on':''} onClick=${()=>setF(x=>({...x, publico_tipo:k, publico_valores:[]}))}>${t}</button>`)}</div><//>
      ${opcoes.length?html`<div class="chks av-alvos">${opcoes.map(([k,t])=>html`<label class="chk"><input type="checkbox" checked=${f.publico_valores.includes(k)} onChange=${()=>marca(k)}/> ${t}</label>`)}</div>`:null}
      <div class="cfg-grid">
        <${Fld} label="Publicar em" hint="Vazio: agora."><input type="datetime-local" value=${f.publicar_em} onInput=${e=>up('publicar_em',e.target.value)}/><//>
        <${Fld} label="Expira em" hint="Vazio: não expira."><input type="datetime-local" value=${f.expira_em} onInput=${e=>up('expira_em',e.target.value)}/><//>
      </div>
      <div class="row gap16 wrap"><label class="chk"><input type="checkbox" checked=${f.fixado} onChange=${e=>up('fixado',e.target.checked)}/> Fixar no topo</label>
        <label class="chk"><input type="checkbox" checked=${f.exige_leitura} onChange=${e=>up('exige_leitura',e.target.checked)}/> Pedir confirmação de leitura</label></div>
      <${Fld} label="Links (vídeo ou página)" hint="Um por linha, começando com https://"><textarea rows="2" value=${f.links} onInput=${e=>up('links',e.target.value)} placeholder="https://youtu.be/…"></textarea><//>
      <${Fld} label="Anexos (PDF ou imagem)">
        <div class="stack gap6">
          ${(a.anexos||[]).filter(x=>!rem.includes(x.id)).map(x=>html`<div class="row gap8"><span class="grow small">${I('baixar','ic sm')} ${x.nome}</span><button type="button" class="icon-btn" aria-label="Remover anexo" onClick=${()=>setRem([...rem,x.id])}>${I('trash','ic sm')}</button></div>`)}
          ${novos.map((x,i)=>html`<div class="row gap8"><span class="grow small">${I('plus','ic sm')} ${x.nome}</span><button type="button" class="icon-btn" aria-label="Tirar anexo" onClick=${()=>setNovos(novos.filter((_,j)=>j!==i))}>${I('x','ic sm')}</button></div>`)}
          <label class="btn" style="align-self:flex-start">${I('plus')} Anexar arquivo<input type="file" accept="application/pdf,image/*" multiple hidden onChange=${anexar}/></label>
        </div><//>
      <${Aviso} erro=${erro}/>
      <div class="row gap8 wrap">
        ${!novo?(conf?html`<span class="small">Excluir este aviso?</span><button type="button" class="btn bad" onClick=${()=>excluir(a)}>Sim, excluir</button><button type="button" class="btn" onClick=${()=>setConf(false)}>Não</button>`
          :html`<button type="button" class="btn" onClick=${()=>setConf(true)}>${I('trash')} Excluir</button>`):null}
        <button class="btn pri right" disabled=${busy}>${busy?'Salvando…':'Salvar aviso'}</button>
      </div>
    </form>
  <//>`;
}

function AvisoLeituras({a, fechar}){
  const [r,setR]=useState(null);
  useEffect(()=>{ api('portal/aviso_leituras',{id:a.id}).then(setR, e=>{ toast(e.message,'erro'); fechar(); }); },[]);
  const lidos=r?r.pessoas.filter(p=>p.lido_em):[]; const falta=r?r.pessoas.filter(p=>!p.lido_em):[];
  return html`<${Modal} title=${'Quem leu: '+a.titulo} onClose=${fechar}>
    ${!r?html`<div class="loading"><span class="spin"></span>Carregando…</div>`:html`<div class="stack gap12">
      <p class="small">${lidos.length} de ${r.pessoas.length} confirmaram a leitura.</p>
      <h5 class="grupo-h">Ainda não leram (${falta.length})</h5>
      ${falta.length?html`<div class="lst">${falta.map(p=>html`<div class="lin"><div class="grow"><b>${p.nome}</b><div class="sub">${p.email}</div></div>${Pill('Pendente','warn')}</div>`)}</div>`:html`<p class="small muted">Todos leram.</p>`}
      <h5 class="grupo-h">Leram (${lidos.length})</h5>
      ${lidos.length?html`<div class="lst">${lidos.map(p=>html`<div class="lin"><div class="grow"><b>${p.nome}</b><div class="sub">${fData(p.lido_em)} ${fHora(p.lido_em)}</div></div>${Pill('Lido','ok')}</div>`)}</div>`:html`<p class="small muted">Ninguém leu ainda.</p>`}
    </div>`}
  <//>`;
}
