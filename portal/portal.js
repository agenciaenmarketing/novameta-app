// Portal novameta.app (Preact + htm, sem build): login único, BUs liberadas, usuários, alunos e histórico.
const { html, render, useState, useEffect, useMemo } = htmPreact;

const BUS_INFO = [
  { id: 'uniforme', nome: 'Uniformes', desc: 'Vendas, encomendas, estoque, DRE', icone: '👕', href: '/uniforme/' },
  { id: 'passeios', nome: 'Passeios', desc: 'Inscrições, pagamentos, listas', icone: '🚌', href: '/passeios/' },
  { id: null, nome: 'Limpeza', desc: 'Em breve', icone: '🧽' },
  { id: null, nome: 'Cantina', desc: 'Em breve', icone: '🥪' },
  { id: null, nome: 'Cursos extras', desc: 'Em breve', icone: '🎓' },
];
const PERFIS = { direcao: 'Direção', secretaria: 'Secretaria', consulta: 'Consulta' };
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

/* ---------- utilidades ---------- */
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const fDataHora = s => { if (!s) return '—'; const [d, h] = String(s).split(' '); const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}` + (h ? ' ' + h.slice(0, 5) : ''); };
function destinoVoltar() {
  const v = new URLSearchParams(location.search).get('voltar') || '';
  return /^\/[a-z0-9-]+\/?/i.test(v) && !v.startsWith('//') ? v : null; // só caminhos do próprio site
}
let _xlsx = null;
function carregarXlsx() {
  return _xlsx ||= new Promise((ok, erro) => {
    const s = document.createElement('script'); s.src = XLSX_URL; s.onload = ok;
    s.onerror = () => { _xlsx = null; erro(new Error('Não foi possível carregar o leitor de planilhas. Verifique a internet.')); };
    document.head.appendChild(s);
  });
}

// Cabeçalhos aceitos da planilha do SophiA (sem acento e minúsculos) → campo da base comum.
const COLUNAS = {
  matricula: ['matricula', 'n matricula', 'no matricula', 'numero matricula', 'ra', 'codigo', 'cod aluno', 'codigo do aluno'],
  nome: ['nome', 'aluno', 'nome do aluno', 'nome aluno', 'estudante'],
  serie: ['serie', 'ano', 'curso', 'serie/ano', 'ano/serie', 'segmento'],
  turma: ['turma', 'classe', 'sala'],
  turno: ['turno', 'periodo'],
  responsavel: ['responsavel', 'responsavel financeiro', 'resp financeiro', 'nome do responsavel', 'responsavel legal', 'mae', 'pai'],
  telefone: ['telefone', 'celular', 'fone', 'whatsapp', 'telefone do responsavel', 'celular do responsavel'],
  email: ['email', 'e-mail', 'email do responsavel', 'e-mail do responsavel'],
};
function mapearColunas(cabecalhos) {
  const m = {};
  for (const [campo, nomes] of Object.entries(COLUNAS)) {
    const achado = cabecalhos.find(h => nomes.includes(norm(h).replace(/[º°.]/g, '').replace(/\s+/g, ' ')));
    if (achado !== undefined) m[campo] = achado;
  }
  return m;
}

/* ---------- avisos ---------- */
let setToasts = null;
function toast(msg, tipo = 'ok') {
  const id = Math.random();
  setToasts?.(t => [...t.slice(-2), { id, msg, tipo }]);
  setTimeout(() => setToasts?.(t => t.filter(x => x.id !== id)), tipo === 'erro' ? 6000 : 3500);
}
function Toasts() {
  const [t, set] = useState([]);
  setToasts = set;
  return html`<div class="toasts" role="status">${t.map(x => html`<div key=${x.id} class=${'toast ' + x.tipo}>${x.msg}</div>`)}</div>`;
}

/** Envio com botão travado e erro na tela. */
function useEnvio() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  async function enviar(fn) {
    setOcupado(true); setErro('');
    try { return await fn(); } catch (e) { setErro(e.message); return undefined; } finally { setOcupado(false); }
  }
  return { ocupado, erro, setErro, enviar };
}

const Escudo = ({ cls = 'escudo' }) => html`<img class=${cls} src="/comum/logo-cor.svg" alt="Colégio Nova Meta" />`;

/* ---------- entrada ---------- */
function Entrada({ primeiro, aoEntrar }) {
  const [f, setF] = useState({ nome: '', email: '', senha: '', senha2: '' });
  const { ocupado, erro, setErro, enviar } = useEnvio();
  const campo = k => e => setF({ ...f, [k]: e.target.value });
  async function submeter(e) {
    e.preventDefault();
    if (primeiro && f.senha !== f.senha2) return setErro('As senhas não conferem.');
    const r = await enviar(() => primeiro
      ? NM.api('POST', 'primeiro-acesso', { nome: f.nome, email: f.email, senha: f.senha })
      : NM.api('POST', 'entrar', { email: f.email, senha: f.senha }));
    if (r) aoEntrar(r.usuario);
  }
  return html`<div class="entrada"><form class="card stack" onSubmit=${submeter}>
    <${Escudo} />
    <h1>${primeiro ? 'Primeiro acesso' : 'Portal Nova Meta'}</h1>
    <p class="sub">${primeiro ? 'Crie a conta da Direção geral. Ela cadastra os demais usuários.' : 'Entre com seu e-mail e senha.'}</p>
    ${primeiro && html`<label class="campo">Seu nome<input required autocomplete="name" value=${f.nome} onInput=${campo('nome')} /></label>`}
    <label class="campo">E-mail<input required type="email" autocomplete="username" value=${f.email} onInput=${campo('email')} /></label>
    <label class="campo">Senha<input required type="password" minlength="8" autocomplete=${primeiro ? 'new-password' : 'current-password'} value=${f.senha} onInput=${campo('senha')} /></label>
    ${primeiro && html`<label class="campo">Repita a senha<input required type="password" minlength="8" autocomplete="new-password" value=${f.senha2} onInput=${campo('senha2')} /></label>`}
    ${erro && html`<div class="aviso erro">${erro}</div>`}
    <button class="btn pri block" disabled=${ocupado}>${ocupado ? 'Aguarde…' : primeiro ? 'Criar conta' : 'Entrar'}</button>
    ${!primeiro && html`<p class="small muted" style="text-align:center">Esqueceu a senha? Peça à Direção para redefinir.</p>`}
  </form></div>`;
}

function TrocarSenha({ obrigatoria, aoConcluir, aoCancelar }) {
  const [f, setF] = useState({ atual: '', nova: '', nova2: '' });
  const { ocupado, erro, setErro, enviar } = useEnvio();
  const campo = k => e => setF({ ...f, [k]: e.target.value });
  async function submeter(e) {
    e.preventDefault();
    if (f.nova !== f.nova2) return setErro('As senhas novas não conferem.');
    if (await enviar(() => NM.api('POST', 'senha', { atual: f.atual, nova: f.nova }))) { toast('Senha alterada.'); aoConcluir(); }
  }
  const form = html`<form class="stack" onSubmit=${submeter}>
    <h2>${obrigatoria ? 'Crie sua senha' : 'Trocar senha'}</h2>
    ${obrigatoria && html`<p class="muted">Você entrou com uma senha provisória. Escolha uma senha pessoal com pelo menos 8 caracteres.</p>`}
    <label class="campo">${obrigatoria ? 'Senha provisória' : 'Senha atual'}<input required type="password" autocomplete="current-password" value=${f.atual} onInput=${campo('atual')} /></label>
    <label class="campo">Nova senha<input required type="password" minlength="8" autocomplete="new-password" value=${f.nova} onInput=${campo('nova')} /></label>
    <label class="campo">Repita a nova senha<input required type="password" minlength="8" autocomplete="new-password" value=${f.nova2} onInput=${campo('nova2')} /></label>
    ${erro && html`<div class="aviso erro">${erro}</div>`}
    <div class="row">${aoCancelar && html`<button type="button" class="btn" onClick=${aoCancelar}>Cancelar</button>`}
      <button class="btn pri right" disabled=${ocupado}>Salvar senha</button></div>
  </form>`;
  return obrigatoria ? html`<div class="entrada"><div class="card">${form}</div></div>` : html`<${Janela} aoFechar=${aoCancelar}>${form}<//>`;
}

function Janela({ aoFechar, children }) {
  useEffect(() => {
    const esc = e => e.key === 'Escape' && aoFechar?.();
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, [aoFechar]);
  return html`<div class="fundo" onMouseDown=${e => e.target === e.currentTarget && aoFechar?.()}><div class="janela" role="dialog" aria-modal="true">${children}</div></div>`;
}

/* ---------- unidades ---------- */
function Unidades({ usuario }) {
  const liberadas = BUS_INFO.filter(b => b.id && usuario.permissoes[b.id]);
  return html`<div class="stack">
    ${!liberadas.length && html`<div class="aviso alerta">Nenhuma unidade liberada para você ainda. Fale com a Direção.</div>`}
    <div class="bus">
      ${liberadas.map(b => html`<a class="bu" href=${b.href}><div class="i">${b.icone}</div><b>${b.nome}</b><span>${b.desc}</span>
        <div style="margin-top:10px"><span class="selo">${PERFIS[usuario.permissoes[b.id]]}</span></div></a>`)}
      ${BUS_INFO.filter(b => !b.id).map(b => html`<a class="bu off" aria-disabled="true"><div class="i">${b.icone}</div><b>${b.nome}</b><span>${b.desc}</span></a>`)}
    </div>
  </div>`;
}

/* ---------- usuários ---------- */
function Usuarios({ eu }) {
  const [lista, setLista] = useState(null);
  const [editando, setEditando] = useState(null); // {} = novo
  const [senha, setSenha] = useState(null);       // {nome, senha} recém-gerada
  const carregar = () => NM.api('GET', 'usuarios').then(r => setLista(r.usuarios)).catch(e => toast(e.message, 'erro'));
  useEffect(() => { carregar(); }, []);
  if (!lista) return html`<p class="muted">Carregando…</p>`;
  return html`<div class="stack">
    <div class="row"><p class="muted grow">Cada pessoa tem login próprio. A senha provisória aparece uma vez para você repassar.</p>
      <button class="btn pri" onClick=${() => setEditando({})}>Novo usuário</button></div>
    <div class="card" style="padding:6px 8px"><table class="tbl">
      <thead><tr><th>Nome</th><th>E-mail</th><th>Acesso</th><th>Último acesso</th><th>Situação</th></tr></thead>
      <tbody>${lista.map(u => html`<tr key=${u.id} class=${'clica' + (u.ativo ? '' : ' inativo')} onClick=${() => setEditando(u)}>
        <td data-l="Nome">${u.nome}${u.id === eu.id && html` <span class="muted small">(você)</span>`}</td>
        <td data-l="E-mail">${u.email}</td>
        <td data-l="Acesso">${u.admin ? html`<span class="selo dir">Direção geral</span>` :
          Object.entries(u.permissoes).map(([bu, p]) => html`<span class="selo" style="margin:0 4px 4px 0">${BUS_INFO.find(b => b.id === bu)?.nome || bu}: ${PERFIS[p]}</span>`)}</td>
        <td data-l="Último acesso">${fDataHora(u.ultimoAcesso)}</td>
        <td data-l="Situação">${!u.ativo ? html`<span class="selo bad">Desativado</span>` : u.trocarSenha ? html`<span class="selo">Senha provisória</span>` : html`<span class="selo ok">Ativo</span>`}</td>
      </tr>`)}</tbody></table></div>
    ${editando && html`<${EditarUsuario} u=${editando} eu=${eu} aoFechar=${() => setEditando(null)}
      aoSalvar=${(nova, nome) => { setEditando(null); carregar(); if (nova) setSenha({ nome, senha: nova }); }} />`}
    ${senha && html`<${Janela} aoFechar=${() => setSenha(null)}>
      <h2>Senha provisória</h2>
      <p>Repasse para <b>${senha.nome}</b>. No primeiro acesso a pessoa cria a própria senha.</p>
      <div class="senha-prov">${senha.senha}</div>
      <div class="row"><button class="btn" onClick=${() => navigator.clipboard?.writeText(senha.senha).then(() => toast('Senha copiada.'))}>Copiar</button>
        <button class="btn pri right" onClick=${() => setSenha(null)}>Pronto</button></div>
    <//>`}
  </div>`;
}

function EditarUsuario({ u, eu, aoFechar, aoSalvar }) {
  const novo = !u.id;
  const [f, setF] = useState({ nome: u.nome || '', email: u.email || '', admin: !!u.admin, ativo: u.ativo !== false, permissoes: { ...(u.admin ? {} : u.permissoes || {}) }, motivo: '' });
  const [confirmaSenha, setConfirmaSenha] = useState(false);
  const { ocupado, erro, enviar } = useEnvio();
  const desativando = !novo && u.ativo && !f.ativo;
  async function salvar(e) {
    e.preventDefault();
    const dados = { nome: f.nome, admin: f.admin, permissoes: f.admin ? {} : f.permissoes };
    if (novo) {
      const r = await enviar(() => NM.api('POST', 'usuarios', { ...dados, email: f.email }));
      if (r) { toast('Usuário criado.'); aoSalvar(r.senhaProvisoria, f.nome); }
    } else {
      const r = await enviar(() => NM.api('PATCH', 'usuarios/' + u.id, { ...dados, ativo: f.ativo, motivo: f.motivo }));
      if (r) { toast('Usuário salvo.'); aoSalvar(null); }
    }
  }
  async function redefinir() {
    const r = await enviar(() => NM.api('POST', `usuarios/${u.id}/redefinir-senha`));
    if (r) aoSalvar(r.senhaProvisoria, u.nome);
  }
  const ehEu = u.id === eu.id;
  return html`<${Janela} aoFechar=${aoFechar}><form class="stack" onSubmit=${salvar}>
    <h2>${novo ? 'Novo usuário' : u.nome}</h2>
    <div class="grade2">
      <label class="campo">Nome<input required value=${f.nome} onInput=${e => setF({ ...f, nome: e.target.value })} /></label>
      <label class="campo">E-mail<input required type="email" disabled=${!novo} value=${f.email} onInput=${e => setF({ ...f, email: e.target.value })} /></label>
    </div>
    <label class="check"><input type="checkbox" checked=${f.admin} disabled=${ehEu} onChange=${e => setF({ ...f, admin: e.target.checked })} />
      <span><b>Direção geral</b><br /><span class="muted small">Vê todas as unidades como Direção, cadastra usuários e vê o histórico.</span></span></label>
    ${!f.admin && html`<div class="stack" style="gap:8px">
      <span class="small b">Acesso por unidade</span>
      ${BUS_INFO.filter(b => b.id).map(b => html`<div class="bu-perm" key=${b.id}><span>${b.icone} ${b.nome}</span>
        <select aria-label=${'Acesso a ' + b.nome} value=${f.permissoes[b.id] || ''} onChange=${e => setF({ ...f, permissoes: { ...f.permissoes, [b.id]: e.target.value || undefined } })}>
          <option value="">Sem acesso</option>${Object.entries(PERFIS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}
        </select></div>`)}
    </div>`}
    ${!novo && !ehEu && html`<label class="check"><input type="checkbox" checked=${f.ativo} onChange=${e => setF({ ...f, ativo: e.target.checked })} /><span>Usuário ativo</span></label>`}
    ${desativando && html`<label class="campo">Motivo da desativação<input required value=${f.motivo} onInput=${e => setF({ ...f, motivo: e.target.value })} placeholder="Ex.: saiu do colégio" /></label>`}
    ${erro && html`<div class="aviso erro">${erro}</div>`}
    ${confirmaSenha && html`<div class="aviso alerta stack" style="gap:8px"><span>Gerar nova senha provisória? A senha atual deixa de funcionar e a pessoa sai de todos os aparelhos.</span>
      <div class="row"><button type="button" class="btn sm" onClick=${() => setConfirmaSenha(false)}>Cancelar</button>
        <button type="button" class="btn sm danger" disabled=${ocupado} onClick=${redefinir}>Gerar nova senha</button></div></div>`}
    <div class="row">
      ${!novo && !confirmaSenha && html`<button type="button" class="btn" onClick=${() => setConfirmaSenha(true)}>Redefinir senha</button>`}
      <button type="button" class="btn right" onClick=${aoFechar}>Cancelar</button>
      <button class="btn pri" disabled=${ocupado}>${novo ? 'Criar usuário' : 'Salvar'}</button>
    </div>
  </form><//>`;
}

/* ---------- alunos ---------- */
function Alunos({ podeEditar }) {
  const [lista, setLista] = useState(null);
  const [busca, setBusca] = useState('');
  const [importar, setImportar] = useState(false);
  const [editando, setEditando] = useState(null);
  const [todos, setTodos] = useState(false);
  const carregar = () => NM.api('GET', 'alunos' + (todos ? '?todos=1' : '')).then(r => setLista(r.alunos)).catch(e => toast(e.message, 'erro'));
  useEffect(() => { carregar(); }, [todos]);
  const filtrados = useMemo(() => {
    if (!lista) return [];
    const q = norm(busca);
    return q ? lista.filter(a => norm(a.nome).includes(q) || a.matricula === busca.trim() || norm(a.responsavel).includes(q) || norm(`${a.serie} ${a.turma}`).includes(q)) : lista;
  }, [lista, busca]);
  if (!lista) return html`<p class="muted">Carregando…</p>`;
  const visiveis = filtrados.slice(0, 300);
  return html`<div class="stack">
    <div class="row">
      <input class="grow" style="max-width:360px" type="search" placeholder="Buscar por nome, matrícula, turma ou responsável" aria-label="Buscar aluno" value=${busca} onInput=${e => setBusca(e.target.value)} />
      <label class="check small"><input type="checkbox" checked=${todos} onChange=${e => setTodos(e.target.checked)} />Mostrar inativos</label>
      ${podeEditar && html`<div class="row right"><button class="btn" onClick=${() => setEditando({})}>Novo aluno</button>
        <button class="btn pri" onClick=${() => setImportar(true)}>Importar planilha do SophiA</button></div>`}
    </div>
    <p class="small muted">${filtrados.length} aluno(s)${filtrados.length > visiveis.length ? ` · mostrando os primeiros ${visiveis.length}; refine a busca` : ''}. A base é a mesma para todas as unidades.</p>
    ${lista.length === 0 ? html`<div class="card muted">Nenhum aluno ainda. ${podeEditar ? 'Importe a planilha exportada do SophiA.' : ''}</div>` :
      html`<div class="card" style="padding:6px 8px"><table class="tbl">
      <thead><tr><th>Aluno</th><th>Matrícula</th><th>Série / turma</th><th>Responsável</th><th>Contato</th></tr></thead>
      <tbody>${visiveis.map(a => html`<tr key=${a.id} class=${(podeEditar ? 'clica' : '') + (a.ativo ? '' : ' inativo')} onClick=${() => podeEditar && setEditando(a)}>
        <td data-l="Aluno">${a.nome}${!a.ativo && html` <span class="selo bad">Inativo</span>`}</td>
        <td data-l="Matrícula">${a.matricula}</td>
        <td data-l="Série / turma">${[a.serie, a.turma, a.turno].filter(Boolean).join(' · ') || '—'}</td>
        <td data-l="Responsável">${a.responsavel || '—'}</td>
        <td data-l="Contato">${[a.telefone, a.email].filter(Boolean).join(' · ') || '—'}</td>
      </tr>`)}</tbody></table></div>`}
    ${importar && html`<${ImportarAlunos} aoFechar=${() => setImportar(false)} aoConcluir=${() => { setImportar(false); carregar(); }} />`}
    ${editando && html`<${EditarAluno} a=${editando} aoFechar=${() => setEditando(null)} aoSalvar=${() => { setEditando(null); carregar(); }} />`}
  </div>`;
}

function EditarAluno({ a, aoFechar, aoSalvar }) {
  const novo = !a.id;
  const [f, setF] = useState({ matricula: '', nome: '', serie: '', turma: '', turno: '', responsavel: '', telefone: '', email: '', ...a, ativo: a.ativo !== false });
  const { ocupado, erro, enviar } = useEnvio();
  const c = (k, rot, extra = {}) => html`<label class="campo">${rot}<input value=${f[k] || ''} onInput=${e => setF({ ...f, [k]: e.target.value })} ...${extra} /></label>`;
  async function salvar(e) {
    e.preventDefault();
    if (await enviar(() => NM.api(novo ? 'POST' : 'PATCH', novo ? 'alunos' : 'alunos/' + a.id, f))) { toast('Aluno salvo.'); aoSalvar(); }
  }
  return html`<${Janela} aoFechar=${aoFechar}><form class="stack" onSubmit=${salvar}>
    <h2>${novo ? 'Novo aluno' : a.nome}</h2>
    <div class="grade2">${c('nome', 'Nome', { required: true })}${c('matricula', 'Matrícula', { required: true })}
      ${c('serie', 'Série / ano')}${c('turma', 'Turma')}${c('turno', 'Turno')}${c('responsavel', 'Responsável')}
      ${c('telefone', 'Telefone', { type: 'tel' })}${c('email', 'E-mail', { type: 'email' })}</div>
    ${!novo && html`<label class="check"><input type="checkbox" checked=${f.ativo} onChange=${e => setF({ ...f, ativo: e.target.checked })} /><span>Aluno ativo (matriculado)</span></label>`}
    ${erro && html`<div class="aviso erro">${erro}</div>`}
    <div class="row"><button type="button" class="btn right" onClick=${aoFechar}>Cancelar</button><button class="btn pri" disabled=${ocupado}>Salvar</button></div>
  </form><//>`;
}

function ImportarAlunos({ aoFechar, aoConcluir }) {
  const [arq, setArq] = useState(null);      // {nome, linhas, mapa, cabecalhos}
  const [desativar, setDesativar] = useState(false);
  const [resultado, setResultado] = useState(null);
  const { ocupado, erro, setErro, enviar } = useEnvio();
  async function ler(e) {
    const file = e.target.files[0]; if (!file) return;
    setErro(''); setResultado(null);
    await enviar(async () => {
      await carregarXlsx();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const brutas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      if (!brutas.length) throw new Error('A planilha está vazia.');
      const cabecalhos = Object.keys(brutas[0]);
      const mapa = mapearColunas(cabecalhos);
      if (!mapa.matricula || !mapa.nome) throw new Error('Não encontrei as colunas de matrícula e nome. Colunas da planilha: ' + cabecalhos.join(', '));
      const linhas = brutas.map(l => Object.fromEntries(Object.entries(mapa).map(([campo, col]) => [campo, String(l[col] ?? '').trim()])));
      setArq({ nome: file.name, linhas, mapa });
    });
  }
  async function importar() {
    const r = await enviar(() => NM.api('POST', 'alunos/importar', { linhas: arq.linhas, desativarAusentes: desativar, arquivo: arq.nome }));
    if (r) setResultado(r);
  }
  return html`<${Janela} aoFechar=${resultado ? aoConcluir : aoFechar}><div class="stack">
    <h2>Importar alunos do SophiA</h2>
    ${!resultado && html`
      <p class="muted">Exporte a lista de alunos do SophiA em Excel ou CSV. Pode importar quantas vezes quiser: quem já existe é atualizado pela matrícula, sem duplicar.</p>
      <label class="campo">Planilha (.xlsx, .xls ou .csv)<input type="file" accept=".xlsx,.xls,.csv" onChange=${ler} /></label>
      ${arq && html`<div class="aviso ok">${arq.linhas.length} linha(s) em <b>${arq.nome}</b>. Colunas reconhecidas: ${Object.entries(arq.mapa).map(([k, v]) => `${k} ← "${v}"`).join(', ')}.</div>
        <label class="check"><input type="checkbox" checked=${desativar} onChange=${e => setDesativar(e.target.checked)} />
          <span>Desativar alunos que não estão nesta planilha<br /><span class="muted small">Use só com a lista completa de matriculados. Inativos continuam no histórico das vendas.</span></span></label>`}
    `}
    ${resultado && html`<div class="aviso ok stack" style="gap:4px"><b>Importação concluída</b>
      <span>${resultado.novos} novo(s) · ${resultado.atualizados} atualizado(s) · ${resultado.iguais} sem mudança · ${resultado.ignorados} ignorado(s) (sem matrícula/nome ou repetido)${resultado.desativados ? ` · ${resultado.desativados} desativado(s)` : ''}</span></div>`}
    ${erro && html`<div class="aviso erro">${erro}</div>`}
    <div class="row">
      ${resultado ? html`<button class="btn pri right" onClick=${aoConcluir}>Fechar</button>` : html`
        <button class="btn right" onClick=${aoFechar}>Cancelar</button>
        <button class="btn pri" disabled=${!arq || ocupado} onClick=${importar}>${ocupado ? 'Importando…' : 'Importar'}</button>`}
    </div>
  </div><//>`;
}

/* ---------- histórico ---------- */
const ACOES = {
  primeiro_acesso: 'Primeiro acesso', criar_usuario: 'Criou usuário', editar_usuario: 'Editou usuário', redefinir_senha: 'Redefiniu senha',
  trocar_senha: 'Trocou a senha', criar_aluno: 'Cadastrou aluno', editar_aluno: 'Editou aluno', importar_alunos: 'Importou alunos',
};
function Historico() {
  const [lista, setLista] = useState(null);
  useEffect(() => { NM.api('GET', 'auditoria').then(r => setLista(r.registros)).catch(e => toast(e.message, 'erro')); }, []);
  if (!lista) return html`<p class="muted">Carregando…</p>`;
  return html`<div class="stack"><p class="muted small">Últimas 200 alterações do portal e das unidades: quem fez, quando e o motivo.</p>
    <div class="card" style="padding:6px 8px"><table class="tbl">
    <thead><tr><th>Quando</th><th>Quem</th><th>Unidade</th><th>O quê</th><th>Motivo</th></tr></thead>
    <tbody>${lista.map(a => html`<tr key=${a.id}>
      <td data-l="Quando">${fDataHora(a.em)}</td><td data-l="Quem">${a.usuario || '—'}</td><td data-l="Unidade">${a.bu}</td>
      <td data-l="O quê">${ACOES[a.acao] || a.acao}${a.alvo && html` <span class="muted small">${a.alvo}</span>`}</td><td data-l="Motivo">${a.motivo || '—'}</td>
    </tr>`)}</tbody></table></div></div>`;
}

/* ---------- app ---------- */
function App() {
  const [estado, setEstado] = useState({ fase: 'carregando' });
  const [aba, setAba] = useState('unidades');
  const [trocandoSenha, setTrocandoSenha] = useState(false);

  async function iniciar() {
    try {
      const u = await NM.eu();
      if (u) return entrou(u);
      const e = await NM.api('GET', 'estado');
      setEstado({ fase: e.temUsuarios ? 'login' : 'primeiro' });
    } catch (e) { setEstado({ fase: 'erro', msg: e.message }); }
  }
  function entrou(u) {
    const voltar = destinoVoltar();
    if (!u.trocarSenha && voltar && Object.keys(u.permissoes).some(bu => voltar.startsWith('/' + bu))) { location.href = voltar; return; }
    setEstado({ fase: u.trocarSenha ? 'senha' : 'dentro', u });
  }
  async function sair() { await NM.api('POST', 'sair').catch(() => {}); setAba('unidades'); setEstado({ fase: 'login' }); }
  useEffect(() => { iniciar(); }, []);

  const { fase, u } = estado;
  if (fase === 'carregando') return html`<div class="carregando">Carregando…</div>`;
  if (fase === 'erro') return html`<div class="entrada"><div class="card stack"><h1>Portal Nova Meta</h1><div class="aviso erro">${estado.msg}</div><button class="btn" onClick=${iniciar}>Tentar de novo</button></div></div>`;
  if (fase === 'login' || fase === 'primeiro') return html`<${Entrada} primeiro=${fase === 'primeiro'} aoEntrar=${entrou} />`;
  if (fase === 'senha') return html`<${TrocarSenha} obrigatoria aoConcluir=${iniciar} />`;

  const podeEditarAlunos = u.admin || Object.values(u.permissoes).some(p => p === 'direcao' || p === 'secretaria');
  const abas = [['unidades', 'Unidades'], ['alunos', 'Alunos'], ...(u.admin ? [['usuarios', 'Usuários'], ['historico', 'Histórico']] : [])];
  return html`
    <header class="topo"><div class="w">
      <${Escudo} /><div><h1>Portal de gestão</h1><p>Colégio Nova Meta · unidades de negócio</p></div>
      <div class="quem"><span>Olá, <b>${u.nome.split(' ')[0]}</b></span>
        <button class="btn sm" onClick=${() => setTrocandoSenha(true)}>Trocar senha</button>
        <button class="btn sm" onClick=${sair}>Sair</button></div>
    </div></header>
    <main class="w">
      <nav class="abas">${abas.map(([k, v]) => html`<button class=${aba === k ? 'on' : ''} onClick=${() => setAba(k)}>${v}</button>`)}</nav>
      ${aba === 'unidades' && html`<${Unidades} usuario=${u} />`}
      ${aba === 'alunos' && html`<${Alunos} podeEditar=${podeEditarAlunos} />`}
      ${aba === 'usuarios' && html`<${Usuarios} eu=${u} />`}
      ${aba === 'historico' && html`<${Historico} />`}
    </main>
    ${trocandoSenha && html`<${TrocarSenha} aoConcluir=${() => setTrocandoSenha(false)} aoCancelar=${() => setTrocandoSenha(false)} />`}`;
}

render(html`<${App} /><${Toasts} />`, document.getElementById('app'));
