// Estoque mínimo por peça e tamanho (modo demonstração).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path'); const L = process.env.LIBS || path.join(__dirname, 'libs');
const files = { 'htm@3.1.1': L + '/htm-3.1.1/preact/standalone.umd.js', 'jspdf/2.5.1': L + '/jspdf-2.5.1/dist/jspdf.umd.min.js', 'xlsx/0.18.5': L + '/xlsx-0.18.5/dist/xlsx.full.min.js' };
const route = r => { const u = r.request().url(); for (const k in files) if (u.includes(k)) return r.fulfill({ path: files[k], contentType: 'application/javascript' }); if (u.startsWith('file:')) return r.continue(); return r.abort(); };
let falhas = 0; const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const c = await b.newContext({ viewport: { width: 1366, height: 900 } }); await c.route('**/*', route);
  const p = await c.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.click('.gopt >> text=Direção'); await p.waitForSelector('text=Painel da direção');
  await p.click('.navb >> text="Estoque"'); await p.waitForSelector('.tbl.stk tbody tr');
  const linha = p.locator('.tbl.stk tbody tr').first(); const nome = (await linha.locator('td.pn b').innerText()).trim();
  const abaixo0 = await p.locator('.kpi:has-text("abaixo do mínimo") .v').innerText(); const livre0 = +(await linha.locator('td.c:not(.na) b').first().innerText());
  await p.click('.pagehead button:has-text("Estoque mínimo")'); await p.waitForSelector('input.minin');
  const ins = linha.locator('td.c input.minin'); const n = await ins.count(); ok(n >= 2, 'grade de mínimo por tamanho na linha', n);
  await ins.nth(0).fill('99'); await ins.nth(n - 1).fill('0');
  await p.click('button:has-text("Salvar mínimos")'); await p.waitForSelector('text=/Mínimos salvos em 1/');
  ok(await linha.locator('td.pn .sub').innerText().then(t => t.includes('mín. por tamanho')), 'peça mostra "mín. por tamanho"');
  ok(await linha.locator('td.c:not(.na)').nth(0).evaluate(e => e.classList.contains('low') || e.classList.contains('z') || e.classList.contains('urg')), 'primeiro tamanho fica abaixo do mínimo (99)');
  const abaixo1 = await p.locator('.kpi:has-text("abaixo do mínimo") .v').innerText(); ok(livre0 >= 99 || abaixo1 !== abaixo0 || livre0 < 3, 'contagem de abaixo do mínimo muda', [abaixo0, abaixo1]);
  // coluna Todos preenche a linha
  await p.click('.pagehead button:has-text("Estoque mínimo")'); const todos = linha.locator('td.n input.minin'); await todos.fill('7'); await todos.dispatchEvent('change');
  const vals = await linha.locator('td.c input.minin').evaluateAll(es => es.map(e => e.value)); ok(vals.every(v => v === '7'), '"Todos" preenche todos os tamanhos', vals);
  await p.click('button:has-text("Descartar")');
  // cadastro do produto mostra a grade com os valores salvos
  await p.click('.navb >> text="Cadastros"'); await p.click(`.tbl tbody tr:has-text("${nome}")`); await p.waitForSelector('.minbox');
  const mv = await p.locator('.minbox input').evaluateAll(es => es.map(e => e.value)); ok(mv[0] === '99' && mv[mv.length - 1] === '0', 'cadastro mostra mínimos por tamanho', mv);
  await p.locator('.minbox input').nth(0).fill('12'); await p.click('.mdl-f button:has-text("Salvar")'); await p.waitForSelector('text=Produto salvo');
  await p.click('.navb >> text="Estoque"'); await p.click('.pagehead button:has-text("Estoque mínimo")');
  ok(await p.locator('.tbl.stk tbody tr').first().locator('td.c input.minin').first().inputValue() === '12', 'mínimo editado no cadastro aparece na grade');
  ok(!errs.length, 'sem erros na página', errs);
  await b.close(); console.log(falhas ? `\n${falhas} FALHA(S)` : '\nMínimo: todos os testes passaram'); process.exit(falhas ? 1 : 0);
})();
