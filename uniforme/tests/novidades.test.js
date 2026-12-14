// Trocas de itens encomendados, exclusão de cupom e conciliação de venda sem cadastro (modo demonstração).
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

  // 1) troca de item encomendado (sem conferir "sem lavar")
  await p.click('.navb >> text=Trocas e devoluções');
  let achou = false;
  for (let n = 1; n <= 80 && !achou; n++) {
    await p.fill('#tr-busca', String(n)); const al = await p.$('.al'); if (!al) continue; await al.click();
    const btn = await p.$('.card button:has-text("Cancelar item")');
    if (btn) { achou = true; break; }
    await p.click('text=Trocar venda');
  }
  ok(achou, 'item encomendado aparece com opção de troca/cancelamento');
  if (achou) {
    const linhas = await p.$$eval('.card .row.wrap', rs => rs.length);
    const btnT = await p.$$('.card .row.wrap');
    for (const r of btnT) { if (await r.$('button:has-text("Cancelar item")')) { await (await r.$('button:has-text("Trocar")')).click(); break; } }
    await p.waitForSelector('.mdl >> text=Trocando a encomenda');
    ok(!(await p.$('.mdl label:has-text("Conferi")')), 'troca de encomenda não pede "sem lavar"');
    await p.click('text=Confirmar troca');
    ok(!(await p.$('label:has-text("Conferi: peças")')), 'registro sem a confirmação de peça usada');
    await p.click('text=Registrar troca/devolução'); await p.waitForSelector('text=Troca/devolução registrada');
    ok(true, 'troca de encomenda registrada (' + linhas + ' itens na venda)');
  }

  // 2) excluir cupom
  await p.click('.navb >> text=Cupons'); await p.click('.tbl tbody tr >> nth=0'); await p.click('.mdl button:has-text("Excluir")');
  await p.waitForSelector('text=/Excluir o cupom/'); await p.click('.mdl-f button.dangerfill'); await p.waitForSelector('text=Cupom excluído');
  ok(await p.$('text=Nenhum cupom criado') !== null, 'cupom excluído some da lista');

  // 3) venda sem cadastro → ligar ao aluno da base
  await p.click('.navb >> text=Alunos'); const nomeBase = (await p.$eval('.tbl tbody tr td b', e => e.textContent)).trim();
  await p.click('.navb >> text=Nova venda'); await p.click('text=Venda sem cadastro'); await p.fill('#av-nome', nomeBase.toUpperCase());
  for (const r of await p.$$('.prow-h')) { if ((await r.innerText()).includes('em estoque')) { await r.click(); await p.click('.size:not(.enc) >> nth=0'); break; } }
  await p.click('text=Registrar venda'); await p.waitForSelector('text=Venda registrada');
  await p.click('.navb >> text=Alunos'); await p.waitForSelector('text=/venda\\(s\\) sem cadastro/');
  await p.click('text=Ligar vendas'); await p.waitForSelector('.mdl >> text=Ligar vendas sem cadastro');
  const btn = await p.$('.mdl-f button.pri'); ok(!(await btn.isDisabled()), 'sugere o aluno da base pelo nome (ignora maiúsculas)', nomeBase);
  await btn.click(); await p.waitForSelector('text=/venda\\(s\\) ligada\\(s\\)/');
  await p.waitForTimeout(300); ok(!(await p.$('text=/venda\\(s\\) sem cadastro\\./')), 'aviso some depois de ligar');
  await p.fill('#al-busca', nomeBase); await p.click('.tbl tbody tr >> nth=0'); await p.waitForSelector('.mdl');
  const hist = await p.$eval('.mdl', e => e.innerText); ok(/Histórico de compras/.test(hist) && !/Nenhuma compra/.test(hist), 'compra aparece no histórico do aluno');

  ok(errs.length === 0, 'sem erros na página', errs);
  await b.close(); console.log(falhas ? `\n${falhas} FALHA(S)` : '\nNovidades: todos os testes passaram'); process.exit(falhas ? 1 : 0);
})();
