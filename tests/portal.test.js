// Teste do portal no navegador (computador e celular 390 px) contra a API local com banco vazio.
// Uso: veja tests/README.md
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path'); const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:8092';
const L = process.env.LIBS || path.join(__dirname, 'libs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const libs = { 'htm@3.1.1/preact/standalone.umd.js': L + '/htm/preact/standalone.umd.js', 'xlsx/0.18.5/xlsx.full.min.js': L + '/xlsx/dist/xlsx.full.min.js' };
const rota = r => { const u = r.request().url(); for (const k in libs) if (u.includes(k)) return r.fulfill({ path: libs[k], contentType: 'application/javascript' }); if (u.startsWith(BASE)) return r.continue(); return r.abort(); };

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  let falhas = 0;
  const passo = async (page, n, fn) => { try { await fn(); console.log('OK   ', n); } catch (e) { falhas++; console.log('FALHA', n, e.message.split('\n')[0]); await page.screenshot({ path: `${OUT}/falha-${n.replace(/\W+/g, '_')}.png` }); } };
  const semRolagemLateral = async page => { const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) throw new Error('rolagem lateral de ' + w + 'px'); };

  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } }); await ctx.route('**/*', rota);
  const page = await ctx.newPage(); page.setDefaultTimeout(6000);
  const erros = []; page.on('pageerror', e => erros.push(e.message)); page.on('dialog', d => { erros.push('dialog do navegador: ' + d.message()); d.dismiss(); });
  let provisoria = '';

  await page.goto(BASE + '/');
  await passo(page, 'primeiro acesso', async () => {
    await page.waitForSelector('text=Primeiro acesso');
    await page.fill('input[autocomplete=name]', 'Diretora Teste'); await page.fill('input[type=email]', 'dir@teste.com');
    const s = page.locator('input[type=password]'); await s.nth(0).fill('senha-forte-1'); await s.nth(1).fill('senha-forte-1');
    await page.click('text=Criar conta'); await page.waitForSelector('text=Olá, Diretora');
    await page.screenshot({ path: OUT + '/01-unidades.png' });
  });
  await passo(page, 'cria usuário com senha provisória', async () => {
    await page.click('nav.abas >> text=Usuários'); await page.click('text=Novo usuário');
    await page.fill('.janela input:not([type])', 'Ana Secretaria'); await page.fill('.janela input[type=email]', 'ana@teste.com');
    await page.selectOption('select[aria-label="Acesso a Uniformes"]', 'secretaria');
    await page.click('text=Criar usuário'); await page.waitForSelector('.senha-prov');
    provisoria = (await page.textContent('.senha-prov')).trim();
    await page.screenshot({ path: OUT + '/02-senha.png' }); await page.click('text=Pronto');
    await page.waitForSelector('td:has-text("ana@teste.com")');
  });
  await passo(page, 'importa planilha do SophiA', async () => {
    const XLSX = require(L + '/xlsx');
    const ws = XLSX.utils.aoa_to_sheet([['Matrícula', 'Nome do Aluno', 'Série', 'Turma', 'Responsável Financeiro', 'Celular'], ['2027001', 'Ana Beatriz Souza', '3º ano', 'A', 'Maria Souza', '(91) 99999-0001'], ['2027002', 'Bruno Lima', '5º ano', 'B', 'João Lima', '']]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Alunos'); XLSX.writeFile(wb, OUT + '/sophia.xlsx');
    await page.click('nav.abas >> text=Alunos'); await page.click('text=Importar planilha do SophiA');
    await page.setInputFiles('.janela input[type=file]', OUT + '/sophia.xlsx');
    await page.waitForSelector('text=Colunas reconhecidas'); await page.click('.janela button:has-text("Importar")');
    await page.waitForSelector('text=2 novo(s)'); await page.screenshot({ path: OUT + '/03-importado.png' });
    await page.click('.janela >> text=Fechar'); await page.waitForSelector('td:has-text("Bruno Lima")');
  });
  await passo(page, 'histórico', async () => { await page.click('nav.abas >> text=Histórico'); await page.waitForSelector('text=Importou alunos'); });
  await passo(page, 'sair', async () => { await page.click('text=Sair'); await page.waitForSelector('text=Entre com seu e-mail e senha'); });

  // Celular: secretaria troca a senha provisória e vê só a BU liberada
  const cel = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await cel.route('**/*', rota);
  const p2 = await cel.newPage(); p2.setDefaultTimeout(6000); p2.on('pageerror', e => erros.push(e.message));
  await p2.goto(BASE + '/');
  await passo(p2, 'celular: login com provisória', async () => {
    await p2.fill('input[type=email]', 'ana@teste.com'); await p2.fill('input[type=password]', provisoria); await p2.click('button:has-text("Entrar")');
    await p2.waitForSelector('text=Crie sua senha'); await semRolagemLateral(p2);
    const s = p2.locator('input[type=password]'); await s.nth(0).fill(provisoria); await s.nth(1).fill('senha-da-ana'); await s.nth(2).fill('senha-da-ana');
    await p2.click('text=Salvar senha'); await p2.waitForSelector('text=Olá, Ana');
  });
  await passo(p2, 'celular: só Uniformes liberado', async () => {
    if (await p2.locator('a.bu:not(.off)').count() !== 1) throw new Error('BUs liberadas erradas');
    if (await p2.locator('nav.abas >> text=Usuários').count()) throw new Error('secretaria vê Usuários');
    await semRolagemLateral(p2); await p2.screenshot({ path: OUT + '/04-cel-unidades.png' });
  });
  await passo(p2, 'celular: alunos em cartões', async () => {
    await p2.click('nav.abas >> text=Alunos'); await p2.waitForSelector('td:has-text("Ana Beatriz")');
    await semRolagemLateral(p2); await p2.screenshot({ path: OUT + '/05-cel-alunos.png', fullPage: true });
  });
  await passo(p2, 'volta para a BU depois do login', async () => {
    await p2.click('text=Sair'); await p2.goto(BASE + '/?voltar=/uniforme/');
    await p2.fill('input[type=email]', 'ana@teste.com'); await p2.fill('input[type=password]', 'senha-da-ana'); await p2.click('button:has-text("Entrar")');
    await p2.waitForURL('**/uniforme/');
  });

  if (erros.length) { falhas++; console.log('FALHA erros na página:', erros); }
  await b.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
  process.exit(falhas ? 1 : 0);
})();
