// Cupom ESC/POS da térmica Bluetooth (modo demonstração): 32 colunas, só ASCII, comandos de início e corte, e o envio pelo RawBT.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path'); const L = process.env.LIBS || path.join(__dirname, 'libs');
const files = { 'htm@3.1.1': L + '/htm-3.1.1/preact/standalone.umd.js', 'jspdf/2.5.1': L + '/jspdf-2.5.1/dist/jspdf.umd.min.js', 'xlsx/0.18.5': L + '/xlsx-0.18.5/dist/xlsx.full.min.js' };
const route = r => { const u = r.request().url(); for (const k in files) if (u.includes(k)) return r.fulfill({ path: files[k], contentType: 'application/javascript' }); if (u.startsWith('file:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const c = await b.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', viewport: { width: 390, height: 844 } }); await c.route('**/*', route);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); let falhas = 0;
  const ok = (cond, msg, info) => { console.log((cond ? 'OK    ' : 'FALHA ') + msg + (cond || info === undefined ? '' : ' → ' + JSON.stringify(info))); if (!cond) falhas++; };
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.click('.gopt >> text=Direção'); await p.waitForSelector('text=Painel da direção');
  const r = await p.evaluate(() => {
    const v = { ...vendaTeste(), aluno: { nome: 'Maria Conceição Ávila de Souza Nogueira Brandão', serie: '5º ano', turma: 'A', responsavel: 'João' } };
    const linhas = textoCupom(v); const bytes = bytesCupom(v);
    return { linhas: linhas.map(l => l.t), max: Math.max(...linhas.map(l => l.t.length)), ascii: [...bytes].every(x => x < 128), ini: [...bytes.slice(0, 2)], fim: [...bytes.slice(-4)] };
  });
  ok(r.max <= 32, 'nenhuma linha passa de 32 colunas', r.max);
  ok(r.ascii, 'só ASCII (sem acento quebrado)');
  ok(r.ini.join() === '27,64' && r.fim.join() === '29,86,66,0', 'começa com ESC @ e termina com corte');
  ok(r.linhas.some(l => l.includes('Conceicao')) && r.linhas.some(l => l.includes('TOTAL')), 'nome sem acento e total no cupom', r.linhas.slice(0, 12));
  console.log(r.linhas.join('\n'));
  await p.click('.menu-btn'); await p.click('.navb >> text=Cadastros'); await p.click('text=Configurações e acessos');
  await p.click('text=Térmica Bluetooth pelo app RawBT'); 
  const destino = p.waitForRequest(rq => /^(rawbt|intent):/.test(rq.url()), { timeout: 4000 }).then(rq => rq.url()).catch(() => null);
  await p.click('text=Cupom 58 mm de teste');
  const url = await destino;
  ok(!!url && url.startsWith('intent:base64,'), 'RawBT recebe o cupom (intent do Android)', url && url.slice(0, 40));
  ok(!errs.length, 'sem erros na página', errs);
  await b.close(); console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS OS TESTES PASSARAM'); process.exit(falhas ? 1 : 0);
})();
