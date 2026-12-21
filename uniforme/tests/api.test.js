// Uniforme publicado (API PHP + MySQL): primeiro acesso, catálogo, convite, venda da secretaria e sincronização.
// Precisa do servidor: NOVAMETA_CONFIG=... php -S 127.0.0.1:8094 api/testes/servidor-dev.php (banco vazio, email_arquivo na config).
// Uso: BASE=http://127.0.0.1:8094 EMAILS=<arquivo de e-mails> LIBS=... PLAYWRIGHT=... CHROMIUM=... node uniforme/tests/api.test.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8094';
const T = path.join(__dirname, 'out'); fs.mkdirSync(T + '/shots', { recursive: true });
const L = process.env.LIBS || path.join(__dirname, 'libs');
const files = { 'htm@3.1.1': L + '/htm/preact/standalone.umd.js', 'jspdf/2.5.1': L + '/jspdf/dist/jspdf.umd.min.js', 'xlsx/0.18.5': L + '/xlsx/dist/xlsx.full.min.js' };
const route = r => { const u = r.request().url(); for (const k in files) if (u.includes(k)) return r.fulfill({ path: files[k], contentType: 'application/javascript' }); if (u.startsWith(BASE)) return r.continue(); return r.abort(); };

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  let falhas = 0; const errs = [];
  const step = async (p, n, fn) => { try { await fn(); console.log('OK   ', n); } catch (e) { falhas++; console.log('FALHA', n, e.message.split('\n')[0]); await p.screenshot({ path: T + '/shots/falha-' + n.replace(/\W+/g, '_') + '.png' }); } };
  const semRolagem = async p => { const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) throw new Error('rolagem lateral de ' + w + 'px'); };
  const nova = async (vp) => { const c = await b.newContext({ viewport: vp, acceptDownloads: true }); await c.route('**/*', route); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); }); return p; };

  const dir = await nova({ width: 1366, height: 900 });
  // Sem sessão o Uniforme manda para o Portal; ?entrar mantém o login local (primeiro acesso / testes).
  await step(dir, 'sem sessão vai para o Portal', async () => { await dir.goto(BASE + '/uniforme/'); await dir.waitForURL(/\/\?volta=%2Funiforme/); });
  await dir.goto(BASE + '/uniforme/?entrar');
  await step(dir, 'primeiro acesso da Direção', async () => {
    await dir.click('text=Primeiro acesso');
    await dir.fill('#lg-nome', 'Diretora'); await dir.fill('#lg-email', 'dono@teste.com'); await dir.fill('#lg-senha', 'senha-teste-123');
    await dir.click('text=Criar conta da Direção'); await dir.waitForSelector('text=Sistema vazio');
  });
  await step(dir, 'carrega catálogo 2027', async () => {
    await dir.click('text=Carregar catálogo 2027'); await dir.waitForSelector('text=Catálogo carregado');
    await dir.click('.navb >> text=Estoque'); await dir.waitForSelector('text=Camiseta Baby Look');
  });
  let link = '';
  await step(dir, 'tela Usuários aponta para o Portal', async () => {
    await dir.click('.navb >> text=Usuários'); await dir.waitForSelector('text=Usuários ficam no Portal');
  });
  await step(dir, 'convida secretaria (pelo Portal)', async () => {
    const r = await dir.evaluate(async () => (await fetch('/api/portal/usuarios_convidar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'novameta' }, body: JSON.stringify({ nome: 'Ana Secretaria', email: 'ana@teste.com', papeis: { uniforme: ['secretaria'] } }) })).json());
    if (!r.link) throw new Error(JSON.stringify(r)); link = r.link.replace(/^(https?:\/\/[^/]+)\/(?:\?|#)/, (m, h) => h + '/uniforme/' + m.slice(h.length + 1));
  });

  const sec = await nova({ width: 390, height: 844 });
  await step(sec, 'secretaria aceita convite no celular', async () => {
    await sec.goto(link); await sec.waitForSelector('#ns-1'); await semRolagem(sec);
    await sec.fill('#ns-1', 'senha-da-ana'); await sec.fill('#ns-2', 'senha-da-ana'); await sec.click('text=Salvar senha');
    await sec.waitForSelector('h1:has-text("Nova venda")'); await semRolagem(sec);
    if (await sec.locator('.navb >> text=Financeiro').count()) throw new Error('secretaria vê financeiro');
  });
  await step(sec, 'secretaria vende para aluno novo', async () => {
    await sec.fill('#aluno-busca', 'Lia Rocha'); await sec.click('.picker-it.add');
    await sec.waitForSelector('.mdl'); await sec.fill('#al-tel', '91999990000'); await sec.click('.mdl-f >> text=Salvar aluno');
    await sec.waitForSelector('.mdl', { state: 'detached' });
    await sec.click('.prow-h >> nth=0'); await sec.click('.size >> nth=0');
    await sec.click('.cart-fab'); await sec.click('text=Registrar venda'); await sec.waitForSelector('text=Venda registrada');
    await sec.screenshot({ path: T + '/shots/api-venda-cel.png' });
  });
  await step(dir, 'Direção vê a venda sem recarregar', async () => {
    await dir.click('.navb span:text-is("Histórico")');
    await dir.evaluate(() => window.dispatchEvent(new Event('focus')));
    await dir.waitForSelector('text=Lia Rocha', { timeout: 12000 });
  });
  await step(dir, 'recarregar mantém tudo (banco)', async () => {
    await dir.reload(); await dir.click('.navb span:text-is("Histórico")'); await dir.waitForSelector('text=Lia Rocha');
  });
  await step(dir, 'sair com ?entrar volta ao login local', async () => { await dir.click('button.swap:has-text("Sair")'); await dir.waitForSelector('#lg-email'); });
  await step(sec, 'login com senha errada mostra erro', async () => {
    await sec.click('.menu-btn'); await sec.click('button.swap:has-text("Sair")'); await sec.waitForURL(/\/\?volta=%2Funiforme/); await sec.goto(BASE + '/uniforme/?entrar'); await sec.fill('#lg-email', 'ana@teste.com'); await sec.fill('#lg-senha', 'errada');
    await sec.click('button:has-text("Entrar")'); await sec.waitForSelector('text=E-mail ou senha incorretos'); await semRolagem(sec);
    await sec.screenshot({ path: T + '/shots/api-login-cel.png' });
  });

  if (errs.length) { falhas++; console.log('FALHA erros na página:', errs); }
  await b.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
  process.exit(falhas ? 1 : 0);
})();
