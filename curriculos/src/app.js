/* ================= Nova Meta Currículos: banco de talentos =================
   Candidatos chegam pelo formulário público /trabalhe/ (área → cargo → perguntas → arquivo).
   Seleção: busca e filtros, ficha do candidato (dados, inscrições, respostas, currículo no Drive), estrelas, favoritos, etiquetas, anotações.
   Gestão: editor do formulário (áreas, cargos, perguntas), Google Drive, prazo de guarda (LGPD) e configurações. */
const PAPEL = {direcao:'Gestão', selecao:'Seleção', consulta:'Consulta'};
const TIPO_N = {texto:'Resposta curta', paragrafo:'Texto longo', opcoes:'Uma opção', multipla:'Várias opções', sim_nao:'Sim ou não', numero:'Número', data:'Data', upload:'Arquivo (anexo)'};
const C = {d:null, set:null};
const ehGer = () => C.d.eu.papel==='direcao';
const edita = () => ['direcao','selecao'].includes(C.d.eu.papel);
const apiC = (rota, corpo={}) => api('curriculos/'+rota, corpo);
const iniciais = n => (n||'').trim().split(/\s+/).filter(p=>/^\p{L}/u.test(p)).map((p,i,a)=>i===0||i===a.length-1?p[0]:'').join('').toUpperCase().slice(0,2);
const arqUrl = (id, baixar) => '/api/curriculos/arquivo?id='+encodeURIComponent(id)+(baixar?'&baixar=1':'');
const whats = t => { const d=(t||'').replace(/\D/g,''); return d ? 'https://wa.me/'+(d.length<=11?'55':'')+d : ''; };
const fBytes = n => n>=1048576 ? (n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB' : Math.max(1,Math.round(n/1024))+' KB';
const valorTxt = v => v && typeof v==='object' && !Array.isArray(v) ? html`<a href=${'/api/curriculos/arquivo?anexo='+encodeURIComponent(v.arquivo_id)} target="_blank" rel="noopener">${I('file','ic sm')} ${v.nome||'anexo'}</a>` : Array.isArray(v) ? v.join(', ') : (/^\d{4}-\d{2}-\d{2}$/.test(v)?fData(v):v);

function Estrelas({v, set, tam}){
  return html`<span class=${'estrelas'+(tam?' '+tam:'')} role=${set?'radiogroup':null} aria-label=${'Avaliação: '+v+' de 5'}>${[1,2,3,4,5].map(n=>set
    ? html`<button type="button" class=${n<=v?'on':''} aria-label=${n+' estrela'+(n>1?'s':'')} aria-checked=${n===v} role="radio" onClick=${()=>set(n===v?0:n)}>${I('estrela','ic sm')}</button>`
    : html`<span class=${n<=v?'on':''}>${I('estrela','ic sm')}</span>`)}</span>`;
}

/* ---------- banco de talentos ---------- */
const FILTRO0 = {q:'', area_id:'', cargo_id:'', escolaridade:'', cidade:'', situacao:'ativos', ordem:'recentes', avaliacao_min:0, status:'', exp_min:'', bairro:'', tag:''};
function Banco(){
  const d=C.d;
  const [f,setF]=useState(()=>{ try{ return {...FILTRO0, ...JSON.parse(lsGet('nm-cur-filtro')||'{}')}; }catch{ return FILTRO0; } });
  const [l,setL]=useState(null); const [aberto,setAberto]=useState(null); const [mais,setMais]=useState(false);
  const t=useRef(0);
  const buscar=async(x=f)=>{ try{ setL(await apiC('candidatos', x)); }catch(e){ toast(e.message,'erro'); } };
  useEffect(()=>{ lsSet('nm-cur-filtro', JSON.stringify(f)); clearTimeout(t.current); t.current=setTimeout(()=>buscar(f), f.q?300:0); },[f]);
  const up=(k,v)=>setF(x=>({...x,[k]:v, ...(k==='area_id'?{cargo_id:''}:{})}));
  const area=d.areas.find(a=>a.id===f.area_id);
  const filtrosAtivos=['escolaridade','cidade','avaliacao_min','exp_min','bairro','tag'].filter(k=>f[k]).length;
  const fechar=async(mudou)=>{ setAberto(null); if(mudou){ buscar(); C.recarregar(); } };
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('curriculos')}</span><div class="grow"><h1>Banco de talentos</h1><p class="sub">Candidatos que se inscreveram pelo formulário "Trabalhe conosco".</p></div>
      <button class="btn" onClick=${()=>copiar(d.link_publico)}>${I('copy')} Link do formulário</button></div>
    <div class="kpis">
      <${Kpi} hero l="Novos para ver" v=${d.kpi.novos}/>
      <${Kpi} l="No banco" v=${d.kpi.total-d.kpi.arquivados} d=${d.kpi.arquivados?d.kpi.arquivados+' arquivados':null}/>
      <${Kpi} l="Favoritos" v=${d.kpi.favoritos}/>
      <${Kpi} l="Chegaram este mês" v=${d.kpi.mes}/>
    </div>
    <div class="cur-areas">${d.areas.filter(a=>a.ativo||d.por_area[a.id]).map(a=>html`<button class=${'cur-area'+(f.area_id===a.id?' on':'')} onClick=${()=>up('area_id', f.area_id===a.id?'':a.id)}>
      <span class="bola-p">${I(a.icone,'ic sm')}</span>${a.nome}<b>${d.por_area[a.id]||0}</b></button>`)}</div>
    ${area&&area.cargos.length?html`<div class="seg wrap cur-cargos"><button class=${!f.cargo_id?'on':''} onClick=${()=>up('cargo_id','')}>Todos os cargos</button>${area.cargos.map(c=>html`<button class=${f.cargo_id===c.id?'on':''} onClick=${()=>up('cargo_id',c.id)}>${c.nome} <span class="n">${d.por_cargo[c.id]||0}</span></button>`)}</div>`:null}
    <div class="seg wrap cur-funil" role="group" aria-label="Etapa"><button class=${!f.status?'on':''} onClick=${()=>up('status','')}>Todas as etapas</button>${Object.entries(d.status).map(([k,t])=>html`<button class=${f.status===k?'on':''} onClick=${()=>up('status',f.status===k?'':k)}>${t} <span class="n">${d.por_status[k]||0}</span></button>`)}</div>
    <div class="bar-filtros">
      <${SearchBox} value=${f.q} onInput=${v=>up('q',v)} placeholder="Nome, e-mail, cidade, resposta, etiqueta…"/>
      <select class="inline-input" aria-label="Situação" value=${f.situacao} onChange=${e=>up('situacao',e.target.value)}>
        <option value="ativos">Ativos</option><option value="novos">Só novos</option><option value="favoritos">Favoritos</option><option value="arquivados">Arquivados</option><option value="todos">Todos</option></select>
      <select class="inline-input" aria-label="Ordem" value=${f.ordem} onChange=${e=>up('ordem',e.target.value)}><option value="recentes">Mais recentes</option><option value="avaliacao">Melhor avaliados</option><option value="nome">Nome (A–Z)</option></select>
      <button class=${'btn'+(filtrosAtivos?' pri':'')} onClick=${()=>setMais(!mais)} aria-expanded=${mais}>${I('filtro')} Filtros${filtrosAtivos?' ('+filtrosAtivos+')':''}</button>
    </div>
    ${mais?html`<div class="card pad cur-mais">
      <div class="frow">
        <${Fld} label="Escolaridade"><select value=${f.escolaridade} onChange=${e=>up('escolaridade',e.target.value)}><option value="">Qualquer</option>${d.escolaridade.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Cidade"><select value=${f.cidade} onChange=${e=>up('cidade',e.target.value)}><option value="">Qualquer</option>${d.cidades.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Experiência (pela ficha)"><select value=${f.exp_min} onChange=${e=>up('exp_min',e.target.value)}><option value="">Qualquer</option>${[1,2,3,5,10].map(n=>html`<option value=${n}>${n}+ ano${n>1?'s':''}</option>`)}</select><//>
        <${Fld} label="Bairro"><select value=${f.bairro} onChange=${e=>up('bairro',e.target.value)}><option value="">Qualquer</option>${d.bairros.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Etiqueta"><select value=${f.tag} onChange=${e=>up('tag',e.target.value)}><option value="">Qualquer</option>${d.todas_tags.map(x=>html`<option value=${x}>${x}</option>`)}</select><//>
        <${Fld} label="Avaliação mínima"><div style="padding-top:6px"><${Estrelas} v=${f.avaliacao_min} set=${n=>up('avaliacao_min',n)}/></div><//>
      </div>
      <div class="row"><button class="btn ghost right" onClick=${()=>setF({...FILTRO0, q:f.q})}>Limpar filtros</button></div>
    </div>`:null}
    ${!l?html`<div class="loading"><span class="spin"></span>Buscando…</div>`
      : !l.candidatos.length?html`<${Empty} t=${d.kpi.total?'Ninguém com esses filtros.':'Nenhum currículo ainda.'}>${d.kpi.total?'Mude os filtros ou a busca.':html`Divulgue o link <b>${d.link_publico}</b> no site, no Instagram e nas faixas.`}<//>`
      : html`<p class="small muted" style="margin:0 0 8px">${l.candidatos.length}${l.limite?'+':''} candidato(s)</p>
        <div class="cands">${l.candidatos.map(c=>html`<button class=${'cand'+(c.novo?' novo':'')+(c.arquivado?' arq':'')} onClick=${()=>setAberto(c.id)}>
          <span class="cand-av">${iniciais(c.nome)}</span>
          <div class="cand-c">
            <div class="cand-t"><b>${c.nome}</b>${c.favorito?html`<span class="fav" title="Favorito">${I('estrela','ic sm')}</span>`:null}${c.teste?html`<span class="pill plain">Teste</span>`:null}<span class="grow"></span><${StatusPill} s=${c.status}/></div>
            <div class="cand-v">${c.vagas.slice(0,3).join(' · ')}${c.vagas.length>3?' …':''}</div>
            <div class="cand-m">${[c.bairro||c.cidade, c.idade?c.idade+' anos':null, c.escolaridade, c.exp_meses?fMeses(c.exp_meses)+' de experiência':null, c.nota_entrevista!=null?'entrevista '+String(c.nota_entrevista).replace('.',','):null].filter(Boolean).join(' · ')}${c.eliminada?html` <span class="pill bad sem-ponto">Eliminatória</span>`:null}</div>
            <div class="cand-r">${c.avaliacao?html`<${Estrelas} v=${c.avaliacao}/>`:null}${c.tags.map(t=>html`<span class="tagc">${t}</span>`)}<span class="grow"></span><span class="q">${fDataC(c.em)}</span>${c.pendente_drive?html`<span title="Arquivo ainda não foi para o Drive" class="warn-ic">${I('drive','ic sm')}</span>`:null}</div>
          </div></button>`)}</div>`}
    ${aberto?html`<${Ficha} id=${aberto} fechar=${fechar}/>`:null}
  </div>`;
}

function Ficha({id, fechar}){
  const [r,setR]=useState(null); const [nota,setNota]=useState(''); const [tag,setTag]=useState(''); const [busy,setBusy]=useState(false);
  const [excl,setExcl]=useState(false); const mudou=useRef(false);
  useEffect(()=>{ apiC('candidato',{id}).then(setR, e=>{ toast(e.message,'erro'); fechar(); }); mudou.current=true; },[id]);
  async function salvar(dados, msg){ setBusy(true); try{ setR(await apiC('candidato_salvar',{id, dados})); mudou.current=true; if(msg) toast(msg); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  async function anotar(e){ e.preventDefault(); if(!nota.trim()) return; setBusy(true); try{ setR(await apiC('nota',{id, texto:nota})); setNota(''); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  async function excluir(){ setBusy(true); try{ await apiC('candidato_excluir',{id}); toast('Candidato e arquivos excluídos.'); fechar(true); }catch(e){ toast(e.message,'erro'); setBusy(false); } }
  if (!r) return html`<${Modal} title="Candidato" onClose=${()=>fechar(false)}><div class="loading"><span class="spin"></span>Abrindo…</div><//>`;
  const c=r.candidato; const pode=edita();
  const addTag=e=>{ e.preventDefault(); const t=tag.trim(); if(!t) return; salvar({tags:[...c.tags, t]}); setTag(''); };
  const footer=html`<div class="row gap8 wrap" style="width:100%">
    ${pode?html`<button class="btn" disabled=${busy} onClick=${()=>salvar({arquivado:!c.arquivado}, c.arquivado?'Voltou para o banco.':'Arquivado.')}>${I('arquivar')} ${c.arquivado?'Desarquivar':'Arquivar'}</button>
      <button class="btn ghost" disabled=${busy} onClick=${()=>{ salvar({nao_lido:true}); fechar(true); }}>Marcar como não visto</button>`:null}
    <span class="grow"></span>
    ${ehGer()?(excl?html`<span class="small">Excluir tudo, inclusive no Drive?</span><button class="btn ghost" onClick=${()=>setExcl(false)}>Não</button><button class="btn danger" disabled=${busy} onClick=${excluir}>${I('trash')} Sim, excluir</button>`
      :html`<button class="btn ghost danger-t" onClick=${()=>setExcl(true)}>${I('trash')} Excluir (LGPD)</button>`):null}
  </div>`;
  return html`<${Modal} wide title=${c.nome} onClose=${()=>fechar(mudou.current)} footer=${footer}>
    <div class="ficha-c">
      <div class="ficha-top">
        <span class="cand-av g">${iniciais(c.nome)}</span>
        <div class="grow">
          <div class="row gap8 wrap" style="align-items:center">${pode?html`<${Estrelas} v=${c.avaliacao} set=${n=>salvar({avaliacao:n})} tam="g"/>`:html`<${Estrelas} v=${c.avaliacao} tam="g"/>`}
            ${pode?html`<button class=${'btn sm'+(c.favorito?' pri':'')} onClick=${()=>salvar({favorito:!c.favorito}, c.favorito?null:'Marcado como favorito.')}>${I('estrela','ic sm')} ${c.favorito?'Favorito':'Favoritar'}</button>`:null}
            ${c.arquivado?html`<span class="pill">Arquivado</span>`:null}</div>
          <div class="ficha-ct">
            <a href=${'mailto:'+c.email}>${I('email','ic sm')} ${c.email}</a>
            <a href=${whats(c.telefone)} target="_blank" rel="noopener">${I('telefone','ic sm')} ${c.telefone}</a>
            ${c.linkedin?html`<a href=${c.linkedin} target="_blank" rel="noopener noreferrer">${I('externo','ic sm')} LinkedIn / portfólio</a>`:null}
          </div>
        </div>
      </div>
      <dl class="ficha-dl">
        <div><dt>Idade</dt><dd>${c.idade?c.idade+' anos ('+fData(c.nascimento)+')':'—'}</dd></div>
        <div><dt>Escolaridade</dt><dd>${c.escolaridade||'—'}</dd></div>
        <div><dt>Cidade / bairro</dt><dd>${[c.cidade,c.bairro].filter(Boolean).join(' · ')||'—'}</dd></div>
        <div><dt>No banco desde</dt><dd>${fData(c.criado_em)}</dd></div>
      </dl>
      <div class="ficha-tags">${I('tag','ic sm')}${c.tags.map(t=>html`<span class="tagc">${t}${pode?html`<button aria-label=${'Tirar '+t} onClick=${()=>salvar({tags:c.tags.filter(x=>x!==t)})}>${I('x','ic sm')}</button>`:null}</span>`)}
        ${pode?html`<form onSubmit=${addTag} class="tag-add"><input placeholder="+ etiqueta (ex.: entrevistar)" maxlength="30" value=${tag} onInput=${e=>setTag(e.target.value)}/></form>`:(!c.tags.length?html`<span class="muted small">Sem etiquetas</span>`:null)}</div>

      <${Funil} c=${c} id=${id} setR=${x=>{ setR(x); mudou.current=true; }} pode=${pode}/>
      <${PerfilFicha} c=${c} id=${id} setR=${x=>{ setR(x); mudou.current=true; }} pode=${pode}/>

      <h5>Inscrições (${r.inscricoes.length})</h5>
      ${r.inscricoes.map(i=>html`<div class="insc">
        <div class="insc-h"><span class="bola-p">${I((C.d.areas.find(a=>a.id===i.area_id)||{}).icone||'ficha','ic sm')}</span><div class="grow"><b>${i.cargo||i.area}</b><span>${i.cargo?i.area+' · ':''}${fData(i.em)} ${fHora(i.em)}${i.como_soube?' · soube por: '+i.como_soube:''}</span></div></div>
        <div class="insc-arq">${I('file','ic sm')}<span class="grow">${i.arquivo.nome||'—'} <span class="muted">${i.arquivo.bytes?fBytes(i.arquivo.bytes):''}</span></span>
          <a class="btn sm" href=${arqUrl(i.id)} target="_blank" rel="noopener">${I('eye','ic sm')} Abrir</a>
          <a class="btn sm ghost" href=${arqUrl(i.id,1)}>${I('baixar','ic sm')}</a>
          ${i.arquivo.link?html`<a class="btn sm ghost" href=${i.arquivo.link} target="_blank" rel="noopener">${I('drive','ic sm')} Drive</a>`
            :i.arquivo.drive==='PENDENTE'?html`<span class="pill warn" title=${i.arquivo.erro||''}>Indo para o Drive</span>`:null}</div>
        ${i.eliminada?html`<div class="banner bad">${I('alerta')}<span><b>Eliminado por pergunta eliminatória.</b><br/><span class="small">${i.eliminacao}</span></span></div>`:null}
        ${i.respostas.length?html`<dl class="insc-r">${i.respostas.map(x=>html`<div><dt>${x.pergunta}</dt><dd>${valorTxt(x.valor)}</dd></div>`)}</dl>`:null}
      </div>`)}

      <h5>Anotações da seleção</h5>
      ${pode?html`<form class="nota-f" onSubmit=${anotar}><textarea rows="2" placeholder="Ex.: liguei dia 10, entrevista marcada para…" value=${nota} onInput=${e=>setNota(e.target.value)}></textarea><button class="btn pri" disabled=${busy||!nota.trim()}>${I('plus')} Anotar</button></form>`:null}
      ${r.notas.length?html`<div class="tl">${r.notas.map(n=>html`<div class="tl-it"><span>${I('nota','ic sm')}</span><div><div style="white-space:pre-wrap">${n.texto}</div><div class="q">${n.autor||'—'} · ${fData(n.em)} ${fHora(n.em)}</div></div></div>`)}</div>`:html`<p class="muted small">Nenhuma anotação.</p>`}
      <p class="small muted" style="margin-top:16px">${I('escudo','ic sm')} Autorizou guardar os dados em ${fData(c.consentimento_em)}.</p>
    </div>
  <//>`;
}

/* ---------- editor do formulário (gestão) ---------- */
function Formulario(){
  const d=C.d;
  const [sel,setSel]=useState(d.areas[0]?d.areas[0].id:'');
  const [ed,setEd]=useState(null); const [areaEd,setAreaEd]=useState(null); const [novoCargo,setNovoCargo]=useState('');
  const a=d.areas.find(x=>x.id===sel);
  const aplica=r=>C.set({areas:r.areas});
  async function chamar(rota, corpo, msg){ try{ aplica(await apiC(rota, corpo)); if(msg) toast(msg); return true; }catch(e){ toast(e.message,'erro'); return false; } }
  const mover=(tipo,id,dir)=>chamar('mover',{tipo,id,dir});
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('checklist')}</span><div class="grow"><h1>Formulário por área</h1><p class="sub">Cada área abre as próprias perguntas. Uma pergunta pode valer para a área toda ou só para um cargo.</p></div>
      <a class="btn" href=${'/trabalhe/'+(a?'#'+a.id:'')} target="_blank" rel="noopener">${I('eye')} Ver como o candidato vê</a></div>
    <div class="form-ed">
      <aside class="form-areas">
        ${d.areas.map((x,i)=>html`<div class=${'fa'+(x.id===sel?' on':'')+(x.ativo?'':' off')}>
          <button class="fa-b" onClick=${()=>setSel(x.id)}><span class="bola-p">${I(x.icone,'ic sm')}</span><span class="grow">${x.nome}${x.ativo?'':html` <span class="muted">(oculta)</span>`}</span></button>
          <span class="fa-mv"><button class="icon-btn" aria-label="Subir" disabled=${i===0} onClick=${()=>mover('area',x.id,-1)}>${I('left','ic sm rot90')}</button><button class="icon-btn" aria-label="Descer" disabled=${i===d.areas.length-1} onClick=${()=>mover('area',x.id,1)}>${I('right','ic sm rot90')}</button></span>
        </div>`)}
        <button class="btn ghost" onClick=${()=>setAreaEd({nome:'', descricao:'', icone:'ficha', ativo:true})}>${I('plus')} Nova área</button>
      </aside>
      ${a?html`<section class="form-area stack gap16">
        <div class="card pad">
          <div class="row gap12" style="align-items:center"><span class="bola">${I(a.icone)}</span><div class="grow"><h2 style="margin:0">${a.nome}</h2><p class="small muted" style="margin:2px 0 0">${a.descricao||'Sem descrição'}</p></div>
            <button class="btn" onClick=${()=>setAreaEd({...a})}>${I('edit')} Editar área</button></div>
        </div>
        <div class="card pad">
          <h3 class="sec-t">Cargos</h3>
          ${a.cargos.length?html`<div class="lst">${a.cargos.map((c,i)=>html`<${CargoLinha} key=${c.id} c=${c} primeiro=${i===0} ultimo=${i===a.cargos.length-1} chamar=${chamar} mover=${mover}/>`)}</div>`:html`<p class="small muted">Sem cargos: o candidato só escolhe a área.</p>`}
          <form class="row gap8" style="margin-top:10px" onSubmit=${async e=>{ e.preventDefault(); if(novoCargo.trim() && await chamar('cargo_salvar',{cargo:{area_id:a.id, nome:novoCargo}},'Cargo criado.')) setNovoCargo(''); }}>
            <input class="grow" placeholder="Novo cargo (ex.: Professor de Inglês)" maxlength="80" value=${novoCargo} onInput=${e=>setNovoCargo(e.target.value)}/><button class="btn" disabled=${!novoCargo.trim()}>${I('plus')} Incluir</button></form>
        </div>
        <div class="card pad">
          <div class="row" style="align-items:center"><h3 class="sec-t grow">Perguntas</h3><button class="btn pri" onClick=${()=>setEd({area_id:a.id, cargo_id:'', rotulo:'', ajuda:'', tipo:'texto', opcoes:[], obrigatoria:false, eliminatoria:false, elimina_se:'', ativo:true})}>${I('plus')} Nova pergunta</button></div>
          <p class="small muted" style="margin:4px 0 12px">Nome, e-mail, telefone, nascimento, escolaridade, cidade, LinkedIn e o arquivo do currículo já vêm em todas as áreas.</p>
          ${a.perguntas.length?html`<div class="pergs">${a.perguntas.map((p,i)=>html`<div class=${'perg'+(p.ativo?'':' off')}>
            <span class="perg-n">${i+1}</span>
            <div class="grow"><b>${p.rotulo}</b>
              <div class="perg-m"><span class="pill sem-ponto">${TIPO_N[p.tipo]||p.tipo}</span>${p.obrigatoria?html`<span class="pill warn sem-ponto">Obrigatória</span>`:null}${p.eliminatoria?html`<span class="pill bad sem-ponto" title=${'Elimina se: '+p.elimina_se}>Eliminatória: ${p.elimina_se}</span>`:null}
                ${p.cargo_id?html`<span class="pill info sem-ponto">Só: ${(a.cargos.find(c=>c.id===p.cargo_id)||{nome:'?'}).nome}</span>`:null}${p.ativo?null:html`<span class="pill sem-ponto">Oculta</span>`}</div>
              ${p.opcoes.length?html`<div class="small muted">${p.opcoes.join(' · ')}</div>`:null}</div>
            <span class="perg-a"><button class="icon-btn" aria-label="Subir" disabled=${i===0} onClick=${()=>mover('pergunta',p.id,-1)}>${I('left','ic sm rot90')}</button><button class="icon-btn" aria-label="Descer" disabled=${i===a.perguntas.length-1} onClick=${()=>mover('pergunta',p.id,1)}>${I('right','ic sm rot90')}</button>
              <button class="icon-btn" aria-label="Editar" onClick=${()=>setEd({...p, cargo_id:p.cargo_id||'', area_id:a.id})}>${I('edit','ic sm')}</button></span>
          </div>`)}</div>`:html`<${Empty} t="Nenhuma pergunta nesta área."/>`}
        </div>
      </section>`:html`<${Empty} t="Crie a primeira área."/>`}
    </div>
    ${ed?html`<${PerguntaEd} p=${ed} area=${a} fechar=${()=>setEd(null)} chamar=${chamar}/>`:null}
    ${areaEd?html`<${AreaEd} a=${areaEd} fechar=${()=>setAreaEd(null)} chamar=${chamar}/>`:null}
  </div>`;
}

function CargoLinha({c, primeiro, ultimo, chamar, mover}){
  const [nome,setNome]=useState(c.nome); const mud=nome.trim()&&nome.trim()!==c.nome;
  return html`<div class=${'lin'+(c.ativo?'':' off')}>
    <input class="grow inline-input" aria-label="Nome do cargo" value=${nome} maxlength="80" onInput=${e=>setNome(e.target.value)}/>
    ${mud?html`<button class="btn sm pri" onClick=${()=>chamar('cargo_salvar',{cargo:{...c, nome}},'Cargo renomeado.')}>Salvar</button>`:null}
    <label class="chk small"><input type="checkbox" checked=${c.ativo} onChange=${e=>chamar('cargo_salvar',{cargo:{...c, ativo:e.target.checked}}, e.target.checked?'Cargo aberto.':'Cargo fechado: some do formulário.')}/> Aberto</label>
    <button class="icon-btn" aria-label="Subir" disabled=${primeiro} onClick=${()=>mover('cargo',c.id,-1)}>${I('left','ic sm rot90')}</button><button class="icon-btn" aria-label="Descer" disabled=${ultimo} onClick=${()=>mover('cargo',c.id,1)}>${I('right','ic sm rot90')}</button>
  </div>`;
}

function AreaEd({a, fechar, chamar}){
  const [f,setF]=useState(a); const [busy,setBusy]=useState(false);
  async function ok(e){ e.preventDefault(); setBusy(true); if(await chamar('area_salvar',{area:f}, f.id?'Área salva.':'Área criada.')) fechar(); setBusy(false); }
  return html`<${Modal} title=${f.id?'Editar área':'Nova área'} onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Nome"><input required maxlength="80" value=${f.nome} onInput=${e=>setF({...f,nome:e.target.value})}/><//>
      <${Fld} label="Descrição" hint="Aparece no cartão da área para o candidato."><input maxlength="240" value=${f.descricao||''} onInput=${e=>setF({...f,descricao:e.target.value})}/><//>
      <${Fld} label="Ícone"><div class="ic-esc">${C.d.icones.map(n=>html`<button type="button" class=${f.icone===n?'on':''} aria-label=${n} aria-pressed=${f.icone===n} onClick=${()=>setF({...f,icone:n})}>${I(n)}</button>`)}</div><//>
      ${f.id?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Aparece no formulário</label>`:null}
      <div class="row gap8"><button type="button" class="btn ghost right" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy}>${busy?'Salvando…':'Salvar'}</button></div>
    </form>
  <//>`;
}

function PerguntaEd({p, area, fechar, chamar}){
  const [f,setF]=useState({...p, opTxt:(p.opcoes||[]).join('\n')}); const [busy,setBusy]=useState(false); const [del,setDel]=useState(false);
  const comOp=['opcoes','multipla'].includes(f.tipo);
  async function ok(e){ e.preventDefault(); setBusy(true);
    if (await chamar('pergunta_salvar',{pergunta:{...f, opcoes:f.opTxt.split('\n').map(s=>s.trim()).filter(Boolean)}}, f.id?'Pergunta salva.':'Pergunta incluída.')) fechar();
    setBusy(false); }
  async function excluir(){ setBusy(true); if (await chamar('pergunta_excluir',{id:f.id},'Pergunta excluída.')) fechar(); setBusy(false); }
  return html`<${Modal} title=${f.id?'Editar pergunta':'Nova pergunta'} onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Pergunta"><input required maxlength="200" value=${f.rotulo} onInput=${e=>setF({...f,rotulo:e.target.value})} placeholder="Ex.: Tem disponibilidade aos sábados?"/><//>
      <${Fld} label="Tipo de resposta"><div class="seg wrap">${Object.entries(TIPO_N).map(([k,t])=>html`<button type="button" class=${f.tipo===k?'on':''} onClick=${()=>setF({...f,tipo:k})}>${t}</button>`)}</div><//>
      ${comOp?html`<${Fld} label="Opções" hint="Uma por linha."><textarea rows="5" value=${f.opTxt} onInput=${e=>setF({...f,opTxt:e.target.value})}></textarea><//>`:null}
      <${Fld} label="Explicação (opcional)" hint="Texto pequeno embaixo da pergunta."><input maxlength="200" value=${f.ajuda||''} onInput=${e=>setF({...f,ajuda:e.target.value})}/><//>
      ${area.cargos.length?html`<${Fld} label="Vale para"><select value=${f.cargo_id||''} onChange=${e=>setF({...f,cargo_id:e.target.value})}><option value="">Todos os cargos de ${area.nome}</option>${area.cargos.map(c=>html`<option value=${c.id}>Só ${c.nome}</option>`)}</select><//>`:null}
      ${['opcoes','multipla','sim_nao','numero'].includes(f.tipo)?html`<div class="card pad stack gap8 elim-box">
        <label class="chk"><input type="checkbox" checked=${!!f.eliminatoria} onChange=${e=>setF({...f,eliminatoria:e.target.checked})}/> <b>Eliminatória</b> <span class="small muted">a resposta abaixo reprova o candidato sozinho (a seleção pode mudar depois)</span></label>
        ${f.eliminatoria?(f.tipo==='numero'
          ?html`<${Fld} label="Elimina quando o número for" hint='Ex.: "<2" elimina abaixo de 2; ">=60" elimina a partir de 60.'><input required maxlength="20" value=${f.elimina_se||''} onInput=${e=>setF({...f,elimina_se:e.target.value})} placeholder="<2"/><//>`
          :html`<${Fld} label="Elimina quando responder"><div class="seg wrap">${(f.tipo==='sim_nao'?['Sim','Não']:f.opTxt.split('\n').map(x=>x.trim()).filter(Boolean)).map(o=>{ const at=(f.elimina_se||'').split('|').filter(Boolean); const on=at.includes(o);
              return html`<button type="button" class=${on?'on':''} aria-pressed=${on} onClick=${()=>setF({...f,elimina_se:(on?at.filter(x=>x!==o):[...at,o]).join('|')})}>${o}</button>`; })}</div><//>`):null}
      </div>`:null}
      <div class="row gap16 wrap"><label class="chk"><input type="checkbox" checked=${f.obrigatoria} onChange=${e=>setF({...f,obrigatoria:e.target.checked})}/> Obrigatória</label>
        ${f.id?html`<label class="chk"><input type="checkbox" checked=${f.ativo} onChange=${e=>setF({...f,ativo:e.target.checked})}/> Aparece no formulário</label>`:null}</div>
      <div class="row gap8 wrap">${f.id?(del?html`<span class="small">Excluir esta pergunta? As respostas já enviadas ficam guardadas.</span><button type="button" class="btn ghost" onClick=${()=>setDel(false)}>Não</button><button type="button" class="btn danger" disabled=${busy} onClick=${excluir}>Excluir</button>`
          :html`<button type="button" class="btn ghost danger-t" onClick=${()=>setDel(true)}>${I('trash')} Excluir</button>`):null}
        <button type="button" class="btn ghost right" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy}>${busy?'Salvando…':'Salvar'}</button></div>
    </form>
  <//>`;
}

/* ---------- configurações: Drive, link público, LGPD ---------- */
function carregarQr(){
  if (window.qrcode) return Promise.resolve();
  return new Promise((ok,falha)=>{ const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    s.onload=()=>window.qrcode?ok():falha(new Error('Não deu para carregar o gerador de QR.')); s.onerror=()=>falha(new Error('Sem conexão para gerar o QR.')); document.head.appendChild(s); });
}
function svgQr(url){ const q=window.qrcode(0,'M'); q.addData(url); q.make(); return q.createSvgTag({cellSize:8, margin:2, scalable:true}); }

function Config(){
  const d=C.d; const dr=d.drive;
  const [f,setF]=useState({...d.config}); const [busy,setBusy]=useState(''); const [qr,setQr]=useState(''); const [venc,setVenc]=useState(false); const [desc,setDesc]=useState(false);
  useEffect(()=>{ carregarQr().then(()=>setQr(svgQr(d.link_publico))).catch(()=>{}); },[]);
  async function salvar(e){ e.preventDefault(); setBusy('cfg'); try{ C.set(await apiC('config_salvar',{config:f})); toast('Configurações salvas.'); }catch(er){ toast(er.message,'erro'); } setBusy(''); }
  async function conectar(){ setBusy('drive'); try{ location.href=(await apiC('drive_conectar')).url; }catch(e){ toast(e.message,'erro'); setBusy(''); } }
  async function desconectar(){ setBusy('drive'); try{ C.set(await apiC('drive_desconectar')); toast('Drive desconectado.'); setDesc(false); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function testar(){ setBusy('testar'); try{ const r=await apiC('drive_testar'); C.set(r); toast(r.drive.status==='conectado'?'Drive respondendo normalmente.':'O Drive deu erro: '+r.drive.mensagem, r.drive.status==='conectado'?'ok':'erro'); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function sinc(){ setBusy('sinc'); try{ const r=await apiC('drive_sincronizar'); toast(r.falhas?`Enviados ${r.enviados}; ${r.falhas} falharam: ${r.erro||''}`:`Enviados ${r.enviados} para o Drive.`, r.falhas?'erro':'ok'); await C.recarregar(); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function excluirVenc(){ setBusy('venc'); try{ const r=await apiC('excluir_vencidos'); toast(r.excluidos+' ficha(s) excluída(s).'); setVenc(false); await C.recarregar(); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('config')}</span><div><h1>Configurações</h1><p class="sub">Google Drive, link do formulário e proteção de dados.</p></div></div>
    <div class="cfg-grid">
      <section class="card pad stack gap12">
        <div class="row gap12" style="align-items:center"><span class=${'bola'+(dr.status==='conectado'?' ok':'')}>${I('drive')}</span><div class="grow"><h3 class="sec-t" style="margin:0">Google Drive <span class=${'pill sem-ponto '+({conectado:'ok',erro:'bad',desconectado:'warn',nao_configurado:'warn'}[dr.status]||'')}>${{conectado:'Conectado',erro:'Com erro',desconectado:'Desconectado',nao_configurado:'Sem configuração'}[dr.status]||dr.status}</span></h3>
          <p class="small muted" style="margin:2px 0 0">${dr.status==='conectado'?html`Conectado${dr.conta?html` como <b>${dr.conta}</b>`:''}. Os currículos vão para <b>${d.config.pasta_raiz_nome}</b> › Área › Cargo.`:dr.mensagem}</p></div></div>
        ${dr.status==='erro'?html`<div class="banner bad">${I('alerta')}<span><b>O Drive respondeu com erro.</b> Clique em Reconectar e entre de novo com a conta do Google. Os currículos continuam guardados aqui até dar certo.<br/><span class="small">${dr.mensagem}</span></span></div>`:null}
        ${dr.pendentes?html`<div class="banner warn">${I('alerta')}<span><b>${dr.pendentes}</b> currículo(s) esperando ir para o Drive.${dr.erro?html`<br/><span class="small">Último erro: ${dr.erro}</span>`:null}</span></div>`:null}
        <div class="row gap8 wrap">
          ${dr.conectado?html`${dr.pasta?html`<a class="btn" href=${dr.pasta} target="_blank" rel="noopener">${I('externo')} Abrir pasta</a>`:null}
            ${dr.pendentes?html`<button class="btn pri" disabled=${!!busy} onClick=${sinc}>${busy==='sinc'?html`<span class="spin"></span> Enviando…`:html`${I('upload')} Enviar pendentes`}</button>`:null}
            <button class="btn" disabled=${!!busy} onClick=${testar}>${busy==='testar'?html`<span class="spin"></span> Testando…`:html`${I('check')} Testar conexão`}</button>
            ${dr.status==='erro'?html`<button class="btn pri" disabled=${!!busy} onClick=${conectar}>${I('drive')} Reconectar</button>`:null}
            ${desc?html`<span class="small">Desconectar? Novos currículos ficam aqui até conectar de novo.</span><button class="btn ghost" onClick=${()=>setDesc(false)}>Não</button><button class="btn danger" disabled=${!!busy} onClick=${desconectar}>Desconectar</button>`
              :html`<button class="btn ghost" onClick=${()=>setDesc(true)}>Desconectar</button>`}`
          :html`<button class="btn pri" disabled=${!!busy||!dr.configurado} onClick=${conectar}>${I('drive')} Conectar Google Drive</button>
            ${dr.configurado?null:html`<p class="small muted">Falta o acesso ao Google no servidor (o técnico configura uma vez).</p>`}`}
        </div>
        <p class="small muted">${I('cadeado','ic sm')} O sistema só enxerga as pastas e arquivos que ele mesmo criou no Drive. Para a equipe ver os arquivos pelo Drive, compartilhe a pasta com ela lá no Google Drive.</p>
      </section>

      <section class="card pad stack gap12">
        <h3 class="sec-t" style="margin:0">Link do formulário</h3>
        <div class="row gap8"><input class="grow inline-input" readonly value=${d.link_publico} onFocus=${e=>e.target.select()}/><button class="btn" onClick=${()=>copiar(d.link_publico)}>${I('copy')} Copiar</button><a class="btn ghost" href="/trabalhe/" target="_blank" rel="noopener" aria-label="Abrir">${I('externo')}</a></div>
        ${qr?html`<div class="cfg-qr"><div dangerouslySetInnerHTML=${{__html:qr}}></div><p class="small muted">QR para faixas, cartazes e redes. Clique com o botão direito para salvar, ou imprima a página.</p></div>`:null}
      </section>

      <form class="card pad stack gap12" onSubmit=${salvar}>
        <h3 class="sec-t" style="margin:0">Regras</h3>
        <${Fld} label="Nome da pasta principal no Drive"><input required maxlength="100" value=${f.pasta_raiz_nome} onInput=${e=>setF({...f,pasta_raiz_nome:e.target.value})}/><//>
        <div class="frow"><${Fld} label="Guardar dados por (meses)" hint="Prazo informado ao candidato (LGPD)."><input type="number" min="6" max="120" value=${f.retencao_meses} onInput=${e=>setF({...f,retencao_meses:e.target.value})}/><//>
          <${Fld} label="Envios por hora (mesmo aparelho)" hint="Contra robôs."><input type="number" min="1" max="50" value=${f.envios_por_hora} onInput=${e=>setF({...f,envios_por_hora:e.target.value})}/><//></div>
        <${Fld} label="Texto da autorização (LGPD)" hint="O candidato marca esta caixa antes de enviar."><textarea rows="4" maxlength="1000" value=${f.aviso_lgpd} onInput=${e=>setF({...f,aviso_lgpd:e.target.value})}></textarea><//>
        <div class="row"><button class="btn pri right" disabled=${!!busy}>${busy==='cfg'?'Salvando…':'Salvar'}</button></div>
      </form>

      <${CfgTestes}/>

      <section class="card pad stack gap12">
        <h3 class="sec-t" style="margin:0">Prazo de guarda (LGPD)</h3>
        <p class="small">${d.vencidos?html`<b>${d.vencidos}</b> ficha(s) sem atualização há mais de ${d.config.retencao_meses} meses.`:`Nenhuma ficha passou de ${d.config.retencao_meses} meses.`} Ao excluir, o currículo também sai do Drive.</p>
        ${d.vencidos?(venc?html`<div class="row gap8 wrap"><span class="small">Excluir ${d.vencidos} ficha(s) para sempre?</span><button class="btn ghost" onClick=${()=>setVenc(false)}>Não</button><button class="btn danger" disabled=${!!busy} onClick=${excluirVenc}>${I('trash')} Excluir</button></div>`
          :html`<div><button class="btn" onClick=${()=>setVenc(true)}>${I('trash')} Excluir vencidos</button></div>`):null}
      </section>
    </div>
  </div>`;
}

/* ---------- app ---------- */
function App(){
  const [st,setSt]=useState({ok:false, d:null, erro:null});
  const [view,setView]=useState(lsGet('nm-cur-view')||'banco');
  C.d=st.d; C.set=x=>setSt(s=>({...s, d:{...s.d, ...x}}));
  C.recarregar=async()=>{ try{ const d=await apiC('carregar'); C.set(d); return d; }catch{ return null; } };
  useEffect(()=>{
    const p=new URLSearchParams(location.search);
    apiC('carregar').then(d=>{ setSt({ok:true, d, erro:null});
      if (p.get('drive')){ setTimeout(()=>toast(p.get('drive')==='ok'?'Google Drive conectado!':(p.get('msg')||'Não deu para conectar o Drive.'), p.get('drive')==='ok'?'ok':'erro'),50); setView('config'); history.replaceState(null,'',location.pathname);
        if (p.get('drive')==='ok' && d.drive.pendentes) apiC('drive_sincronizar').then(()=>C.recarregar()).catch(()=>{}); }
    }, e=>{ if(e.status!==401) setSt({ok:true, d:null, erro:e}); });
  },[]);
  if (!st.ok) return html`<${Carregando} t="Carregando os currículos…"/>`;
  if (st.erro) return html`<${SemAcesso} sistema="Currículos" msg=${st.erro.message}/>`;
  const d=st.d;
  const nav=[{items:[{id:'banco', label:'Banco de talentos', icon:'curriculos', bdg:d.kpi.novos||null, bk:'info'}]},
    ...(ehGer()?[{t:'Gestão', items:[{id:'formulario', label:'Formulário por área', icon:'checklist'}, {id:'config', label:'Drive e configurações', icon:'config', bdg:d.drive.pendentes||(!d.drive.conectado?'!':null), bk:'warn'}]}]:[])];
  const ir=v=>{ setView(v); lsSet('nm-cur-view',v); };
  const V={banco:Banco, ...(ehGer()?{formulario:Formulario, config:Config}:{})}[view]||Banco;
  return html`<${Shell} sistema="Currículos" nav=${nav} atual=${view} ir=${ir} quem=${d.eu.nome} papel=${PAPEL[d.eu.papel]}><${V} key=${view}/><//>`;
}
render(html`<${App}/>`, document.getElementById('app'));
