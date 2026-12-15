/* ---------- funil, ficha estruturada (extraída do currículo) e candidatos de teste ----------
   Só declarações de função: este arquivo entra depois do app.js no index.html. */
function fMeses(m){
  if (!m) return '0 mês';
  const a=Math.floor(m/12), r=m%12;
  return [a?a+(a>1?' anos':' ano'):'', r?r+(r>1?' meses':' mês'):''].filter(Boolean).join(' e ');
}
function fMes(s){ if(!s) return 'atual'; const [a,m]=s.split('-'); return m+'/'+a; }

function StatusPill({s}){
  const k={novo:'info', triado:'plain', entrevista:'warn', aprovado:'ok', reprovado:'bad', banco:'plain'}[s]||'plain';
  return html`<span class=${'pill sem-ponto st-'+s+' '+k}>${(C.d.status||{})[s]||s}</span>`;
}

function Funil({c, id, setR, pode}){
  const [nota,setNota]=useState(c.nota_entrevista==null?'':String(c.nota_entrevista).replace('.',','));
  const [busy,setBusy]=useState(false);
  async function salvar(dados, msg){ setBusy(true); try{ setR(await apiC('status_salvar',{id, ...dados})); if(msg) toast(msg); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  const etapas=Object.entries(C.d.status);
  return html`<div class="funil card pad">
    <div class="row gap8 wrap" style="align-items:center"><b class="grow">Etapa da seleção</b>${c.teste?html`<span class="pill plain sem-ponto">Candidato de teste</span>`:null}</div>
    ${pode?html`<div class="seg wrap funil-seg" role="group" aria-label="Etapa da seleção">${etapas.map(([k,t])=>html`<button type="button" class=${c.status===k?'on st-'+k:''} aria-pressed=${c.status===k} disabled=${busy} onClick=${()=>c.status!==k&&salvar({status:k},'Etapa: '+t+'.')}>${t}</button>`)}</div>`
      :html`<div><${StatusPill} s=${c.status}/></div>`}
    <div class="row gap8 wrap" style="align-items:center">
      <label class="small" for="nota-ent">Nota da entrevista (0 a 10)</label>
      ${pode?html`<input id="nota-ent" class="inline-input" style="width:80px" inputmode="decimal" value=${nota} onInput=${e=>setNota(e.target.value)}/>
        <button class="btn sm" disabled=${busy||nota===(c.nota_entrevista==null?'':String(c.nota_entrevista).replace('.',','))} onClick=${()=>salvar({nota_entrevista:nota.trim()},'Nota salva.')}>Salvar nota</button>`
        :html`<b>${c.nota_entrevista==null?'—':String(c.nota_entrevista).replace('.',',')}</b>`}
    </div>
  </div>`;
}

function perfilVazio(){ return {experiencias:[], formacao:[], cursos:[], idiomas:[], habilidades:[], disponibilidade:'', pretensao:'', referencias:[], resumo:''}; }
function PerfilFicha({c, id, setR, pode}){
  const [ed,setEd]=useState(false); const [busy,setBusy]=useState(false);
  const p=c.perfil; const auto=new Set(c.perfil_auto||[]);
  const A=k=>auto.has(k)?html`<span class="pill info sem-ponto auto" title="Preenchido automaticamente a partir do currículo. Confira.">automático</span>`:null;
  async function extrair(){ setBusy(true); try{ setR(await apiC('extrair',{id})); toast('Ficha preenchida a partir do currículo. Confira os campos.'); }catch(e){ toast(e.message,'erro'); } setBusy(false); }
  const lista=v=>v&&v.length?v.join(' · '):'—';
  return html`<div class="perfil">
    <div class="row gap8 wrap" style="align-items:center;margin-top:16px"><h5 class="grow" style="margin:0">Ficha do candidato</h5>
      ${pode&&C.d.ia?html`<button class="btn sm" disabled=${busy} onClick=${extrair}>${busy?html`<span class="spin"></span> Lendo o currículo…`:html`${I('brilho','ic sm')} ${p?'Ler de novo do currículo':'Extrair do currículo'}`}</button>`:null}
      ${pode?html`<button class="btn sm" onClick=${()=>setEd(true)}>${I('edit','ic sm')} ${p?'Editar':'Preencher'}</button>`:null}</div>
    ${c.perfil_erro?html`<div class="banner warn">${I('alerta')}<span class="small">Leitura automática: ${c.perfil_erro}</span></div>`:null}
    ${!p?html`<p class="small muted">${C.d.ia?'Ainda não preenchida. Use "Extrair do currículo" ou preencha à mão.':'Ainda não preenchida. A leitura automática do currículo está desligada (falta a chave da IA no servidor); preencha à mão.'}</p>`
    :html`
      ${p.resumo?html`<div class="perfil-res">${A('resumo')}<p>${p.resumo}</p></div>`:null}
      <div class="kpis perfil-k">
        <${Kpi} l="Experiência total" v=${fMeses(c.exp_meses||0)}/>
        <${Kpi} l="Na área pretendida" v=${fMeses(c.exp_area_meses||0)}/>
      </div>
      <div class="perfil-sec"><b>Experiências</b> ${A('experiencias')}
        ${p.experiencias.length?html`<div class="tl">${p.experiencias.map(e=>html`<div class="tl-it"><span>${I('pasta','ic sm')}</span><div>
          <div><b>${e.cargo||'—'}</b>${e.empresa?' · '+e.empresa:''} ${e.na_area?html`<span class="pill ok sem-ponto">na área</span>`:null}</div>
          <div class="q">${e.inicio?fMes(e.inicio)+' – '+fMes(e.fim):'período não informado'}</div>
          ${e.atividades?html`<div class="small">${e.atividades}</div>`:null}</div></div>`)}</div>`:html`<span class="muted small"> nenhuma</span>`}</div>
      <dl class="ficha-dl perfil-dl">
        <div><dt>Formação ${A('formacao')}</dt><dd>${p.formacao.length?p.formacao.map(f=>html`<div>${f.curso}${f.instituicao?' · '+f.instituicao:''}${f.conclusao?' ('+f.conclusao+')':''}</div>`):'—'}</dd></div>
        <div><dt>Cursos e certificações ${A('cursos')}</dt><dd>${lista(p.cursos)}</dd></div>
        <div><dt>Idiomas ${A('idiomas')}</dt><dd>${lista(p.idiomas)}</dd></div>
        <div><dt>Habilidades ${A('habilidades')}</dt><dd>${lista(p.habilidades)}</dd></div>
        <div><dt>Disponibilidade ${A('disponibilidade')}</dt><dd>${p.disponibilidade||'—'}</dd></div>
        <div><dt>Pretensão salarial ${A('pretensao')}</dt><dd>${p.pretensao||'—'}</dd></div>
        <div><dt>Referências ${A('referencias')}</dt><dd>${p.referencias.length?p.referencias.map(x=>html`<div>${x}</div>`):'—'}</dd></div>
      </dl>
      ${c.perfil_em?html`<p class="q small">Atualizada em ${fData(c.perfil_em)} ${fHora(c.perfil_em)}.</p>`:null}`}
    ${ed?html`<${PerfilEd} p=${{...perfilVazio(), ...(p||{})}} id=${id} fechar=${()=>setEd(false)} setR=${setR}/>`:null}
  </div>`;
}

function PerfilEd({p, id, fechar, setR}){
  const lin=v=>(v||[]).join('\n');
  const [f,setF]=useState({...p, experiencias:p.experiencias.map(e=>({...e})), formacao:p.formacao.map(x=>({...x})), cursosT:lin(p.cursos), idiomasT:lin(p.idiomas), habilidadesT:lin(p.habilidades), referenciasT:lin(p.referencias)});
  const [busy,setBusy]=useState(false);
  const sp=t=>t.split('\n').map(x=>x.trim()).filter(Boolean);
  const upE=(i,k,v)=>setF(x=>({...x, experiencias:x.experiencias.map((e,j)=>j===i?{...e,[k]:v}:e)}));
  const upF=(i,k,v)=>setF(x=>({...x, formacao:x.formacao.map((e,j)=>j===i?{...e,[k]:v}:e)}));
  async function ok(e){ e.preventDefault(); setBusy(true);
    const perfil={experiencias:f.experiencias.filter(x=>x.empresa||x.cargo), formacao:f.formacao.filter(x=>x.curso), cursos:sp(f.cursosT), idiomas:sp(f.idiomasT), habilidades:sp(f.habilidadesT),
      referencias:sp(f.referenciasT), disponibilidade:f.disponibilidade, pretensao:f.pretensao, resumo:f.resumo};
    try{ setR(await apiC('perfil_salvar',{id, perfil})); toast('Ficha salva.'); fechar(); }catch(er){ toast(er.message,'erro'); } setBusy(false); }
  return html`<${Modal} wide title="Ficha do candidato" onClose=${fechar}>
    <form class="stack gap12" onSubmit=${ok}>
      <${Fld} label="Resumo (até 3 linhas)"><textarea rows="3" maxlength="600" value=${f.resumo} onInput=${e=>setF({...f,resumo:e.target.value})}></textarea><//>
      <div><div class="row" style="align-items:center"><b class="grow">Experiências</b><button type="button" class="btn sm" onClick=${()=>setF({...f, experiencias:[...f.experiencias,{empresa:'',cargo:'',inicio:'',fim:'',atividades:'',na_area:false}]})}>${I('plus','ic sm')} Incluir</button></div>
        ${f.experiencias.map((e,i)=>html`<div class="card pad stack gap8 exp-ed">
          <div class="frow"><${Fld} label="Empresa"><input maxlength="120" value=${e.empresa} onInput=${x=>upE(i,'empresa',x.target.value)}/><//><${Fld} label="Cargo"><input maxlength="120" value=${e.cargo} onInput=${x=>upE(i,'cargo',x.target.value)}/><//></div>
          <div class="frow"><${Fld} label="Início"><input type="month" value=${e.inicio||''} onInput=${x=>upE(i,'inicio',x.target.value)}/><//><${Fld} label="Fim" hint="Vazio = emprego atual."><input type="month" value=${e.fim||''} onInput=${x=>upE(i,'fim',x.target.value)}/><//></div>
          <${Fld} label="Atividades"><textarea rows="2" maxlength="600" value=${e.atividades} onInput=${x=>upE(i,'atividades',x.target.value)}></textarea><//>
          <div class="row gap8"><label class="chk grow"><input type="checkbox" checked=${e.na_area} onChange=${x=>upE(i,'na_area',x.target.checked)}/> Experiência na área pretendida</label>
            <button type="button" class="btn sm ghost danger-t" onClick=${()=>setF(x=>({...x, experiencias:x.experiencias.filter((_,j)=>j!==i)}))}>${I('trash','ic sm')} Tirar</button></div>
        </div>`)}</div>
      <div><div class="row" style="align-items:center"><b class="grow">Formação</b><button type="button" class="btn sm" onClick=${()=>setF({...f, formacao:[...f.formacao,{curso:'',instituicao:'',conclusao:''}]})}>${I('plus','ic sm')} Incluir</button></div>
        ${f.formacao.map((x,i)=>html`<div class="frow form-ed-l"><${Fld} label="Curso"><input maxlength="120" value=${x.curso} onInput=${e=>upF(i,'curso',e.target.value)}/><//><${Fld} label="Instituição"><input maxlength="120" value=${x.instituicao} onInput=${e=>upF(i,'instituicao',e.target.value)}/><//>
          <${Fld} label="Conclusão"><input maxlength="20" value=${x.conclusao} onInput=${e=>upF(i,'conclusao',e.target.value)} placeholder="2020 ou cursando"/><//></div>`)}</div>
      <div class="frow"><${Fld} label="Cursos e certificações" hint="Um por linha."><textarea rows="3" value=${f.cursosT} onInput=${e=>setF({...f,cursosT:e.target.value})}></textarea><//>
        <${Fld} label="Idiomas" hint="Um por linha, com o nível."><textarea rows="3" value=${f.idiomasT} onInput=${e=>setF({...f,idiomasT:e.target.value})}></textarea><//></div>
      <div class="frow"><${Fld} label="Habilidades" hint="Uma por linha."><textarea rows="3" value=${f.habilidadesT} onInput=${e=>setF({...f,habilidadesT:e.target.value})}></textarea><//>
        <${Fld} label="Referências" hint="Nome - contato - relação, uma por linha."><textarea rows="3" value=${f.referenciasT} onInput=${e=>setF({...f,referenciasT:e.target.value})}></textarea><//></div>
      <div class="frow"><${Fld} label="Disponibilidade"><input maxlength="200" value=${f.disponibilidade} onInput=${e=>setF({...f,disponibilidade:e.target.value})}/><//>
        <${Fld} label="Pretensão salarial"><input maxlength="80" value=${f.pretensao} onInput=${e=>setF({...f,pretensao:e.target.value})}/><//></div>
      <p class="small muted">O campo que você mudar perde a marca "automático".</p>
      <div class="row gap8"><button type="button" class="btn ghost right" onClick=${fechar}>Cancelar</button><button class="btn pri" disabled=${busy}>${busy?'Salvando…':'Salvar ficha'}</button></div>
    </form>
  <//>`;
}

function CfgTestes(){
  const d=C.d; const [busy,setBusy]=useState(''); const [conf,setConf]=useState(false);
  async function criar(){ setBusy('c'); try{ const r=await apiC('teste_criar'); C.set(r); toast(r.criados?r.criados+' candidato(s) de teste criados. Veja no Banco de talentos (etiqueta "teste").':'Os candidatos de teste já existem.'); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  async function excluir(){ setBusy('e'); try{ const r=await apiC('teste_excluir'); C.set(r); setConf(false); toast(r.excluidos+' candidato(s) de teste excluídos.'); }catch(e){ toast(e.message,'erro'); } setBusy(''); }
  return html`<section class="card pad stack gap12">
    <h3 class="sec-t" style="margin:0">Candidatos de teste</h3>
    <p class="small">Cria um candidato fictício por área (currículo de exemplo, respostas e ficha preenchida) para treinar a equipe. Ficam marcados como <b>teste</b> e saem todos de uma vez.</p>
    <div class="row gap8 wrap">
      <button class="btn" disabled=${!!busy} onClick=${criar}>${busy==='c'?html`<span class="spin"></span> Criando…`:html`${I('plus')} Criar candidatos de teste`}</button>
      ${d.testes?(conf?html`<span class="small">Excluir ${d.testes} de teste?</span><button class="btn ghost" onClick=${()=>setConf(false)}>Não</button><button class="btn danger" disabled=${!!busy} onClick=${excluir}>${I('trash')} Excluir</button>`
        :html`<button class="btn ghost danger-t" onClick=${()=>setConf(true)}>${I('trash')} Excluir os ${d.testes} de teste</button>`):null}
    </div>
    <h3 class="sec-t" style="margin:8px 0 0">Leitura automática do currículo</h3>
    <p class="small">${d.ia?html`<span class="pill ok sem-ponto">Ligada</span> Na ficha do candidato, o botão "Extrair do currículo" preenche experiências, formação, cursos e resumo. Sempre confira: os campos ficam marcados como "automático".`
      :html`<span class="pill warn sem-ponto">Desligada</span> Para ligar, o técnico coloca a chave da IA (anthropic_chave) no arquivo de configuração do servidor, fora do repositório. Sem ela, a ficha é preenchida à mão.`}</p>
  </section>`;
}
