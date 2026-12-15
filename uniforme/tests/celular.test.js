// Celular: tabelas viram cartões abaixo de 640px; mensagem "encomenda chegou" (WhatsApp + e-mail para copiar).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path'); const L = process.env.LIBS || path.join(__dirname, 'libs');
const files = { 'htm@3.1.1': L + '/htm-3.1.1/preact/standalone.umd.js', 'jspdf/2.5.1': L + '/jspdf-2.5.1/dist/jspdf.umd.min.js', 'xlsx/0.18.5': L + '/xlsx-0.18.5/dist/xlsx.full.min.js' };
const route = r => { const u = r.request().url(); for (const k in files) if (u.includes(k)) return r.fulfill({ path: files[k], contentType: 'application/javascript' }); if (u.startsWith('file:')) return r.continue(); return r.abort(); };
let falhas = 0; const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await c.route('**/*', route);
  const p = await c.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.click('.gopt >> text=Direção'); await p.waitForSelector('text=Painel da direção');
  const ir = async t => { await p.click('.menu-btn'); await p.click('.navb >> text="' + t + '"'); };
  await ir('Histórico'); await p.waitForSelector('.tbl.cards tbody tr');
  ok(await p.$eval('.tbl.cards thead', e => getComputedStyle(e).display) === 'none', 'histórico: cabeçalho escondido no celular');
  ok(await p.$eval('.tbl.cards tbody tr', e => getComputedStyle(e).display) === 'grid', 'histórico: cada venda vira cartão');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'histórico: sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth));
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-hist.png' });
  await ir('Encomendas'); await p.click('.seg button:has-text("Todas")'); await p.waitForSelector('.tbl.cards tbody tr');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'encomendas: sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth));
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-enc.png' });
  await p.click('.seg button:has-text("Prontas")');
  await p.click('.seg button:has-text("Aguardando")');
  const nomeItem = (await p.$eval('.tbl.cards tbody tr td[data-l="Item"] .row', e => e.innerText)).trim();
  const tam = await p.$eval('.tbl.cards tbody tr td[data-l="Item"] .row .tam, .tbl.cards tbody tr td[data-l="Item"] .row span:last-child', e => e.innerText.trim()).catch(() => '');
  await ir('Estoque'); await p.click('button:has-text("Ajuste")'); await p.waitForSelector('#aj-prod');
  const prodNome = nomeItem.replace(tam, '').replace(/×\d+/, '').trim();
  await p.selectOption('#aj-prod', { label: prodNome });
  const opts = await p.$$eval('#aj-tam option', os => os.map(o => ({ v: o.value, t: o.textContent.trim() })));
  const o = opts.find(x => x.t === tam) || opts[0]; await p.selectOption('#aj-tam', o.v);
  await p.fill('#aj-q', '20'); await p.click('.mdl button:has-text("Salvar ajuste")'); await p.waitForTimeout(1200);
  await ir('Encomendas'); await p.click('.seg button:has-text("Prontas")'); await p.waitForTimeout(300);
  const btn = await p.$('.tbl.cards button[title="Mensagem para o responsável"]');
  ok(!!btn, 'encomenda pronta tem botão de mensagem');
  if (btn) {
    await btn.click(); await p.waitForSelector('.mdl >> text=Mensagem: encomenda chegou');
    const w = await p.$eval('#msg-whats', e => e.value), a = await p.$eval('#msg-assunto', e => e.value), cpo = await p.$eval('#msg-corpo', e => e.value);
    ok(/chegou/.test(w) && w.length < 450, 'versão curta para WhatsApp', w);
    ok(/chegou/.test(a), 'e-mail com assunto', a);
    ok(/pedido nº/.test(cpo) && /Secretaria/.test(cpo), 'e-mail com texto completo', cpo);
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-msg.png' });
  }
  ok(!errs.length, 'sem erros na página', errs);
  await b.close(); console.log(falhas ? `\n${falhas} FALHA(S)` : '\nCelular: todos os testes passaram'); process.exit(falhas ? 1 : 0);
})();
