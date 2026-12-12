// Backend da API PHP + MySQL do novameta.app (api/ na raiz do repositório).
// Mesmo contrato do Supabase: as regras (RLS e triggers) ficam em api/passeios/regras.php.
import type { Backend, Usuario } from "./backend";
import { marcarPrecisaSenha, senhaDefinida } from "./senha";

class ErroHttp extends Error {
  constructor(msg: string, public status: number) { super(msg); }
}

export function criarApiBackend(base: string): Backend {
  const ouvintes = new Set<() => void>();
  const emitir = () => ouvintes.forEach((cb) => setTimeout(cb, 0));
  let ultimoLink: string | null = null;

  async function chamar<T>(rota: string, corpo?: unknown): Promise<T> {
    const r = await fetch(`${base}/${rota}`, {
      method: corpo === undefined ? "GET" : "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Requested-With": "novameta" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    let dados: any = null;
    try { dados = await r.json(); } catch { /* resposta vazia */ }
    if (!r.ok) {
      if (r.status === 401 && !rota.startsWith("auth/")) emitir(); // sessão caiu: volta ao login
      throw new ErroHttp(dados?.error ?? `Falha de comunicação (${r.status}).`, r.status);
    }
    return dados as T;
  }

  // Link de convite/recuperação: troca o token por uma sessão e pede a nova senha.
  const pronto: Promise<void> = (async () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const token = url.searchParams.get("token");
    const tipo = url.searchParams.get("type");
    if (!token || !tipo) return;
    marcarPrecisaSenha(); // já antes da troca: a tela de senha precisa saber na montagem
    url.searchParams.delete("token");
    url.searchParams.delete("type");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    try {
      await chamar("auth/token", { token });
    } catch (e) {
      senhaDefinida();
      try { sessionStorage.setItem("novameta-erro-link", (e as Error).message); } catch { /* */ }
    }
  })();

  const retorno = () => (typeof window === "undefined" ? undefined : window.location.origin + import.meta.env.BASE_URL);
  const p = <T,>(acao: string, corpo: unknown) => chamar<T>(`passeios/${acao}`, corpo);

  return {
    modo: "api",

    select: (tabela, filtro) => p("select", { tabela, filtro: filtro ?? null }),
    insert: async (tabela, linhas) => (linhas.length ? p("insert", { tabela, linhas }) : []),
    update: (tabela, filtro, patch) => p("update", { tabela, filtro, patch }),
    upsert: async (tabela, linhas, onConflict) => (linhas.length ? p("upsert", { tabela, linhas, on_conflict: onConflict }) : []),
    remove: async (tabela, filtro) => { await p("remove", { tabela, filtro }); },

    gerarParticipacoes: (passeioId) => p("gerar_participacoes", { passeio_id: passeioId }),
    statusPagamento: (passeioId) => p("status_pagamento", { passeio_id: passeioId }),
    marcarComunicadoEnviado: async (id) => { await p("marcar_comunicado_enviado", { id }); },
    dispensarComunicado: async (id) => { await p("dispensar_comunicado", { id }); },

    async ia(tarefa, contexto) {
      try {
        const r = await p<{ texto: string | null }>("ia", { tarefa, contexto });
        return r.texto;
      } catch (e) {
        console.warn("IA indisponível:", (e as Error).message);
        return null;
      }
    },

    async usuarioAtual(): Promise<Usuario | null> {
      await pronto;
      const r = await chamar<{ usuario: Usuario | null }>("auth/eu?bu=passeios");
      return r.usuario;
    },
    async entrar(email, senha) {
      await chamar("auth/entrar", { email, senha });
      emitir();
    },
    async cadastrar(email, senha, nome) {
      await chamar("auth/cadastrar", { email, senha, nome });
      emitir();
    },
    async recuperarSenha(email) {
      await chamar("auth/recuperar", { email, retorno: retorno() });
    },
    async definirSenha(senha) {
      await chamar("auth/senha", { senha });
    },
    async sair() {
      await chamar("auth/sair", {});
      emitir();
    },
    aoMudarSessao(cb) {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },

    async convidarUsuario(email, nome, papel) {
      const r = await p<{ user_id: string; link: string | null }>("convidar", { email, nome, papel, retorno: retorno() });
      ultimoLink = r.link;
      return r.user_id;
    },
    async definirPapeis(userId, papeis) {
      await p("definir_papeis", { user_id: userId, papeis });
    },
    async ativarUsuario(userId, ativo) {
      await p("ativar", { user_id: userId, ativo });
    },
    async excluirUsuario(userId) {
      await p("excluir_usuario", { user_id: userId });
    },
    ultimoConvite: () => ultimoLink,
    importar: (dados) => p("importar", { dados }),
  };
}
