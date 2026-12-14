const { chromium } = require(process.env.PLAYWRIGHT||'playwright');
const fs=require('fs'); const path=require('path'); const T=path.join(__dirname,'out'); require('fs').mkdirSync(T+'/shots',{recursive:true}); const L=process.env.LIBS||path.join(__dirname,'libs');
const files={'htm@3.1.1/preact/standalone.umd.js':L+'/htm-3.1.1/preact/standalone.umd.js','jspdf/2.5.1/jspdf.umd.min.js':L+'/jspdf-2.5.1/dist/jspdf.umd.min.js','xlsx/0.18.5/xlsx.full.min.js':L+'/xlsx-0.18.5/dist/xlsx.full.min.js'};
const route=r=>{ const u=r.request().url(); for (const k in files) if (u.includes(k)) return r.fulfill({path:files[k], contentType:'application/javascript'}); if (u.startsWith('file:')) return r.continue(); return r.abort(); };
(async()=>{
  const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}); const ctx=await b.newContext({viewport:{width:1366,height:900},acceptDownloads:true}); await ctx.route('**/*',route);
  const page=await ctx.newPage(); page.setDefaultTimeout(8000); const errs=[]; page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
  const step=async(n,fn)=>{ try{ await fn(); console.log('OK  ',n);}catch(e){ console.log('FAIL',n,e.message.split('\n')[0]); await page.screenshot({path:T+'/shots/fail-'+n.replace(/\W+/g,'_')+'.png'}); } };
  const dl=async(click,name)=>{ const [d]=await Promise.all([page.waitForEvent('download',{timeout:20000}), click()]); await d.saveAs(T+'/'+name); console.log('   ',name,fs.statSync(T+'/'+name).size); };
  await page.goto('file://'+path.resolve(__dirname,'../index.html')); await page.waitForSelector('.gopt');
  await page.screenshot({path:T+'/shots/00-gate.png'});
  await step('vendedor',async()=>{ await page.click('.gopt >> text=Vendedor'); await page.waitForSelector('h1:has-text("Nova venda")'); });
  await step('venda com cupom',async()=>{
    await page.fill('#aluno-busca','Ana'); await page.click('.picker-it >> nth=0');
    for (const r of await page.$$('.prow-h')){ if((await r.innerText()).includes('em estoque')){ await r.click(); await page.click('.size:not(.enc) >> nth=0'); break; } }
    for (const r of await page.$$('.prow-h')){ await r.click(); const e=await page.$('.size.enc'); if(e){ await e.click(); break; } await r.click(); }
    await page.fill('#venda-cupom','matricula2027'); await page.click('text=Aplicar');
    await page.screenshot({path:T+'/shots/01-pdv.png'});
    await page.click('text=Registrar venda'); await page.waitForSelector('text=Venda registrada'); await page.screenshot({path:T+'/shots/02-feita.png'});
  });
  await step('cupom 58mm',async()=>{ await page.click('text=Imprimir cupom 58 mm'); await page.waitForTimeout(500); console.log('   print-area', (await page.$eval('#print-cupom',e=>e.innerText)).slice(0,300).replace(/\n/g,' | ')); });
  await step('nova venda paga',async()=>{ await page.click('text=Nova venda >> nth=-1'); await page.fill('#aluno-busca','Lucas'); await page.click('.picker-it >> nth=0'); const r=(await page.$$('.prow-h'))[2]; await r.click(); await page.click('.size >> nth=0'); await page.selectOption('#venda-canal','WhatsApp'); await page.click('text=Registrar venda'); await page.waitForSelector('text=Venda registrada'); });
  await step('conferencias',async()=>{ await page.click('.navb >> text=Conferências'); await page.waitForSelector('h1:has-text("Conferências")'); await page.click('.tbl tbody tr >> nth=0 >> input[type=checkbox]'); await page.click('text=Envio ao responsável'); await page.screenshot({path:T+'/shots/03-conf.png'}); });
  await step('estoque situacao',async()=>{ await page.click('.navb >> text=Estoque'); await page.waitForSelector('text=Situação do estoque'); await page.click('.al >> nth=0'); await page.screenshot({path:T+'/shots/04-estoque.png'}); });
  await step('planilha contagem',()=>dl(()=>page.click('text=Planilha de contagem'),'contagem.xlsx'));
  await step('importar contagem',async()=>{ await page.setInputFiles('input[type=file]', T+'/contagem.xlsx'); await page.waitForTimeout(800); });
  await step('historico troca',async()=>{ await page.click('.navb >> text=Histórico'); await page.click('.tbl tbody tr >> nth=1'); await page.waitForSelector('.mdl'); const t=await page.$('.mdl td.acts button:has-text("Trocar")'); if(t){ await t.click(); await page.click('.mdl label:has-text("Conferi") input'); await page.click('text=Confirmar troca'); } await page.screenshot({path:T+'/shots/05-editor.png'}); await page.click('text=Salvar alterações'); await page.waitForSelector('.mdl',{state:'detached'}); });
  await step('trocas',async()=>{ await page.click('.navb >> text=Trocas e devoluções'); await page.fill('#tr-busca','Ana'); await page.click('.al >> nth=0'); await page.click('.card button:has-text("Devolver") >> nth=0'); await page.click('label:has-text("Conferi") input'); await page.screenshot({path:T+'/shots/30-trocas.png'}); await page.click('text=Registrar troca/devolução'); await page.waitForTimeout(500); });
  await step('professores',async()=>{ await page.click('.navb >> text=Professores'); await page.click('text=Registrar entrega'); await page.fill('#pf-nome','Prof. Carla'); await page.selectOption('#pf-p',{index:1}); await page.click('.mdl button:has-text("Adicionar")'); await page.click('text=Registrar saída'); await page.waitForSelector('.mdl',{state:'detached'}); await page.screenshot({path:T+'/shots/31-prof.png'}); });
  await step('direcao',async()=>{ await page.click('text=Trocar acesso'); await page.click('.gopt >> text=Direção'); await page.waitForSelector('text=Painel da direção'); await page.screenshot({path:T+'/shots/06-painel.png',fullPage:true}); });
  await step('precificacao',async()=>{ await page.click('.navb >> text=Precificação'); await page.waitForSelector('h1:has-text("Precificação")'); await page.fill('input[placeholder="%"]','5'); await page.click('text=Aplicar (arredonda'); await page.screenshot({path:T+'/shots/07-prec.png'}); });
  await step('coluna custo',async()=>{ await page.fill('input[placeholder="Ex.: Etiqueta"]','Etiqueta'); await page.click('text=Adicionar coluna'); await page.waitForTimeout(300); await page.screenshot({path:T+'/shots/32-col.png'}); });
  await step('pdf tabela',()=>dl(()=>page.click('text=Tabela de valores (PDF)'),'tabela.pdf'));
  await step('excel prec',()=>dl(()=>page.click('.acts >> text=Excel'),'prec.xlsx'));
  await step('salvar prec',async()=>{ await page.click('text=/Salvar alterações/'); await page.waitForTimeout(400); });
  await step('cupons',async()=>{ await page.click('.navb >> text=Cupons'); await page.click('text=Novo cupom'); await page.fill('#cp-cod','volta10'); await page.fill('#cp-val','10'); await page.selectOption('#cp-prod',{index:2}); await page.click('text=Salvar cupom'); await page.waitForSelector('.mdl',{state:'detached'}); await page.screenshot({path:T+'/shots/08-cupons.png'}); });
  await step('financeiro',async()=>{ await page.click('.navb >> text=Financeiro'); await page.waitForSelector('text=Mini DRE'); await page.click('text=Lançar pagamento'); await page.selectOption('#lc-forn',{index:1}); await page.selectOption('#lc-po',{index:1}).catch(()=>{}); await page.fill('#lc-valor','500'); await page.click('.mdl-f >> text=Salvar'); await page.waitForSelector('.mdl',{state:'detached'}); await page.screenshot({path:T+'/shots/09-fin.png',fullPage:true}); });
  await step('compras pedidos',async()=>{ await page.click('.navb >> text=Compras'); await page.click('text=Pedidos ao fornecedor'); await page.click('.seg button:has-text("Todos")'); await page.screenshot({path:T+'/shots/10-pedidos.png'}); });
  await step('cancelar PO',async()=>{ await page.click('.tbl button:has-text("Cancelar") >> nth=0'); await page.fill('#mt-mot','Pedido em duplicidade teste'); await page.click('.mdl-f button.dangerfill'); await page.waitForSelector('.mdl',{state:'detached'}); });
  await step('auditoria',async()=>{ await page.click('.navb >> text=Histórico de alterações'); await page.waitForSelector('text=Pedido ao fornecedor cancelado'); await page.screenshot({path:T+'/shots/33-aud.png'}); });
  await step('cadastros',async()=>{ await page.click('.navb >> text=Cadastros'); await page.click('.tbl tbody tr >> nth=0'); await page.waitForSelector('text=Nome da faixa'); await page.screenshot({path:T+'/shots/11-prod.png'}); await page.click('.mdl-f >> text=Cancelar'); });
  await step('consulta',async()=>{ await page.click('text=Trocar acesso'); await page.click('.gopt >> text=Só consulta'); await page.waitForSelector('h1:has-text("Consulta")'); await page.screenshot({path:T+'/shots/12-consulta.png'}); });
  const m=await b.newContext({viewport:{width:390,height:844},colorScheme:'dark'}); await m.route('**/*',route); const mp=await m.newPage(); mp.on('pageerror',e=>errs.push('M '+e.message));
  await mp.goto('file://'+path.resolve(__dirname,'../index.html')); await mp.click('.gopt >> text=Vendedor'); await mp.waitForSelector('h1'); await mp.screenshot({path:T+'/shots/20-mob.png'}); console.log('sw',await mp.evaluate(()=>document.documentElement.scrollWidth));
  console.log('ERRORS:',errs.join('\n')||'none'); await b.close();
})();
