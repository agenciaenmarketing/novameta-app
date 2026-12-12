// Cliente da API do portal novameta.app, usado pelo portal e pelas BUs.
// Uso: const eu = await NM.eu(); await NM.api('POST', 'alunos/importar', {...});
(function () {
  // A API fica em /api na raiz do domínio; o portal e as BUs moram em subpastas.
  const base = (window.NM_API || '/api').replace(/\/$/, '');

  class ErroApi extends Error {
    constructor(status, msg) { super(msg); this.status = status; }
  }

  async function api(metodo, rota, corpo) {
    let r;
    try {
      r = await fetch(base + '/' + rota, {
        method: metodo,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-NM': '1' },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new ErroApi(0, 'Sem conexão com o servidor. Verifique a internet e tente de novo.');
    }
    let dados = null;
    try { dados = await r.json(); } catch { /* resposta sem JSON */ }
    if (!r.ok) throw new ErroApi(r.status, (dados && dados.erro) || 'Erro no servidor (' + r.status + ').');
    return dados;
  }

  /** Usuário logado ou null. */
  async function eu() {
    try { return (await api('GET', 'eu')).usuario; }
    catch (e) { if (e.status === 401) return null; throw e; }
  }

  /** Para as BUs: exige login com acesso à BU; senão volta ao portal. Devolve {usuario, perfil}. */
  async function exigirBU(bu) {
    const u = await eu();
    const perfil = u && !u.trocarSenha && u.permissoes[bu];
    if (!perfil) { location.href = '/?voltar=' + encodeURIComponent(location.pathname); return new Promise(() => {}); }
    return { usuario: u, perfil };
  }

  window.NM = { api, eu, exigirBU, ErroApi };
})();
