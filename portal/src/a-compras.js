/* ================= Portal: Central de Compras e Painel da Direção =================
   Compras: tudo abaixo do mínimo (Limpeza e outros estoques comuns, Cozinha) + material pedido pela Manutenção,
   agrupado por módulo ou por fornecedor, com status pendente → pedido → recebido.
   Painel: cartões do dia para a Direção (aparece no Início do administrador). */
const CP_ST = {pendente:['Pendente','warn'], pedido:['Pedido feito',''], recebido:['Recebido','ok']};
const qtdF2 = n => n==null?'':(+n).toLocaleString('pt-BR',{maximumFractionDigits:3});

function Compras(){
  const [d,setD]=useState(null); const [por,setPor]=useState(lsGet('nm-cp-por')||'modulo'); const [mod,setMod]=useState(''); const [rec,setRec]=useState(null);
  useEffect(()=>{ api('portal/compras',{}).then(setD, e=>toast(e.message,'erro')); },[]);
  async function mudar(i, status, qtd){ try{ setD(await api('portal/compra_status',{chave:i.chave, status, qtd:qtd||0})); setRec(null);
      toast(status==='recebido'?(i.chave.startsWith('man:')?'Recebido. A tarefa voltou para "A fazer" na Manutenção.':i.chave.startsWith('coz:')?'Recebido. Lance a entrada (nota) na Cozinha.':'Recebido. Entrada lançada no estoque.'):status==='pedido'?'Marcado como pedido.':'Voltou para pendente.'); }
    catch(e){ toast(e.message,'erro'); } }
  if (!d) return html`<div class="loading"><span class="spin"></span>Carregando…</div>`;
  const itens=d.itens.filter(i=>!mod||i.modulo===mod);
  const chave=i=>por==='modulo'?(d.modulos[i.modulo]||i.modulo):i.fornecedor;
  const grupos={}; itens.forEach(i=>{ (grupos[chave(i)]=grupos[chave(i)]||[]).push(i); });
  const cont=s=>d.itens.filter(i=>i.status===s).length;
  return html`<div>
    <div class="pagehead"><span class="ph-ic">${I('compras')}</span><div class="grow"><h1>Central de Compras</h1><p class="sub">Tudo que está abaixo do mínimo nos sistemas e o material que a Manutenção está esperando.</p></div></div>
    <div class="kpis" style="margin-bottom:16px"><${Kpi} l="Pendentes" v=${cont('pendente')} cls=${cont('pendente')?'bad':''}/><${Kpi} l="Pedidos feitos" v=${cont('pedido')}/><${Kpi} l="Itens na lista" v=${d.itens.length}/></div>
    <div class="bar-filtros">
      <div class="seg" role="group" aria-label="Agrupar"><button class=${por==='modulo'?'on':''} onClick=${()=>{ setPor('modulo'); lsSet('nm-cp-por','modulo'); }}>Por módulo</button><button class=${por==='fornecedor'?'on':''} onClick=${()=>{ setPor('fornecedor'); lsSet('nm-cp-por','fornecedor'); }}>Por fornecedor</button></div>
      <select class="inline-input" aria-label="Módulo" value=${mod} onChange=${e=>setMod(e.target.value)}><option value="">Todos os módulos</option>${Object.entries(d.modulos).map(([k,v])=>html`<option value=${k}>${v}</option>`)}</select>
    </div>
    ${!itens.length?html`<${Empty} t="Nada para comprar agora."/>`:Object.keys(grupos).sort((a,b)=>a.localeCompare(b,'pt')).map(g=>html`
      <h3 class="grupo-h">${g} <span class="muted">(${grupos[g].length})</span></h3>
      <div class="lst">${grupos[g].map(i=>{ const s=CP_ST[i.status]||[i.status,''];
        return html`<div class="lin cp">
          <div class="grow"><b>${i.nome}</b>
            <div class="sub">${por==='modulo'?i.fornecedor:(d.modulos[i.modulo]||i.modulo)}${i.minimo!=null?' · tem '+qtdF2(i.estoque)+' '+(i.unidade||'')+', mínimo '+qtdF2(i.minimo):''}${i.sugerido?' · comprar ~'+qtdF2(i.sugerido)+' '+(i.unidade||''):''}${i.detalhe?' · '+i.detalhe:''}</div>
            ${i.status!=='pendente'&&i.pedido_em?html`<div class="sub">${s[0]} em ${fData(i.pedido_em)}${i.pedido_qtd?' · '+qtdF2(i.pedido_qtd)+' '+(i.unidade||''):''}</div>`:null}</div>
          ${Pill(s[0],s[1])}
          <div class="row gap6 wrap cp-acts">
            ${i.status==='pendente'?html`<button class="btn sm" onClick=${()=>mudar(i,'pedido',i.sugerido)}>Marcar pedido</button>`:null}
            ${i.status!=='recebido'?html`<button class="btn sm pri" onClick=${()=>i.minimo!=null&&i.chave.startsWith('est:')?setRec({i, qtd:i.pedido_qtd||i.sugerido||''}):mudar(i,'recebido')}>Recebido</button>`:null}
            ${i.status!=='pendente'?html`<button class="btn sm" onClick=${()=>mudar(i,'pendente')}>Desfazer</button>`:null}
          </div></div>`; })}</div>`)}
    ${rec?html`<${Modal} title=${'Recebido: '+rec.i.nome} onClose=${()=>setRec(null)}>
      <form class="stack gap12" onSubmit=${e=>{ e.preventDefault(); mudar(rec.i,'recebido',+String(rec.qtd).replace(',','.')); }}>
        <${Fld} label=${'Quantidade recebida ('+(rec.i.unidade||'un')+')'} hint="Entra no estoque na hora."><input inputmode="decimal" required value=${rec.qtd} onInput=${e=>setRec({...rec, qtd:e.target.value})}/><//>
        <div class="row"><button class="btn pri right">Lançar entrada</button></div>
      </form><//>`:null}
  </div>`;
}

function PainelDirecao({ir}){
  const [p,setP]=useState(null);
  useEffect(()=>{ api('portal/painel',{}).then(setP, ()=>setP(false)); },[]);
  if (p===false) return null;
  if (!p) return html`<div class="loading"><span class="spin"></span>Carregando painel…</div>`;
  const C=({ic, t, v, d, nivel, href, onClick})=>html`<a class=${'pd-c '+(nivel||'')} href=${href} onClick=${onClick?(e=>{ e.preventDefault(); onClick(); }):undefined}><span class="bola-p">${I(ic,'ic sm')}</span><div class="grow"><div class="pd-t">${t}</div><div class="pd-v">${v}</div>${d?html`<div class="sub">${d}</div>`:null}</div></a>`;
  const ck=p.checkin;
  return html`<div class="pd">
    <${C} ic="limpeza" t="Limpeza hoje" v=${p.limpeza.feitas+' feitas · '+p.limpeza.pendentes+' pendentes'} d=${p.limpeza.atrasadas?p.limpeza.atrasadas+' atrasada(s)':'Nada atrasado'} nivel=${p.limpeza.atrasadas?'bad':p.limpeza.pendentes?'warn':'ok'} href="/limpeza/"/>
    <${C} ic="manutencao" t="Manutenção" v=${p.manutencao.urgentes+' urgente(s)'} d=${p.manutencao.atrasadas+' atrasada(s)'} nivel=${p.manutencao.urgentes||p.manutencao.atrasadas?'bad':'ok'} href="/manutencao/"/>
    <${C} ic="compras" t="Abaixo do mínimo" v=${p.abaixo_minimo+' item(ns)'} d="Ver Central de Compras" nivel=${p.abaixo_minimo?'warn':'ok'} onClick=${()=>ir('compras')}/>
    <${C} ic="cozinha" t="Produtos vencendo" v=${p.vencendo+' lote(s)'} d="Cozinha" nivel=${p.vencendo?'warn':'ok'} href="/cozinha/"/>
    <${C} ic="checklist" t="Check-in da cozinha" v=${(ck.abertura?'Abertura feita':'Abertura pendente')} d=${ck.fechamento?'Fechamento feito':'Fechamento pendente'} nivel=${ck.abertura?'ok':'warn'} href="/cozinha/"/>
    <${C} ic="candidato" t="Candidatos novos" v=${p.candidatos+' sem ler'} d="Currículos" nivel=${p.candidatos?'warn':'ok'} href="/curriculos/"/>
    <${C} ic="aviso" t="Avisos sem leitura" v=${p.avisos_sem_leitura.avisos+' aviso(s)'} d=${p.avisos_sem_leitura.pessoas+' pessoa(s) ainda não leram'} nivel=${p.avisos_sem_leitura.avisos?'warn':'ok'} onClick=${()=>ir('avisos')}/>
  </div>`;
}
