import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Backend, Filtro, Usuario } from "./backend";
import type { Papel } from "@/lib/tipos";

function aplicarFiltro<Q extends { eq: any; in: any; is: any }>(q: Q, filtro?: Filtro): Q {
  if (!filtro) return q;
  for (const [col, v] of Object.entries(filtro)) {
    if (Array.isArray(v)) q = q.in(col, v);
    else if (v === null) q = q.is(col, null);
    else q = q.eq(col, v);
  }
  return q;
}

function erro(e: { message: string } | null) {
  if (e) throw new Error(e.message);
}

const CHAVE_SENHA = "novameta-uniformes-precisa-senha";
function marcarPrecisaSenha() {
  try { sessionStorage.setItem(CHAVE_SENHA, "1"); } catch { /* sem storage */ }
}
/** Convite e recuperação chegam com "type=invite|recovery" no endereço: a pessoa precisa criar a senha. */
export function precisaDefinirSenha(): boolean {
  try { return sessionStorage.getItem(CHAVE_SENHA) === "1"; } catch { return false; }
}
export function senhaDefinida() {
  try { sessionStorage.removeItem(CHAVE_SENHA); } catch { /* */ }
}
if (typeof window !== "undefined" && /type=(invite|recovery)/.test(window.location.hash + window.location.search)) marcarPrecisaSenha();

export function criarSupabaseBackend(url: string, chave: string): Backend {
  const sb: SupabaseClient = createClient(url, chave, {
    auth: { persistSession: true, autoRefreshToken: true, storage: localStorage },
  });

  const PAGINA = 1000;

  return {
    modo: "supabase",

    async select(tabela, filtro) {
      // PostgREST limita a 1000 linhas: pagina até esgotar.
      const out: any[] = [];
      for (let de = 0; ; de += PAGINA) {
        const { data, error } = await aplicarFiltro(sb.from(tabela).select("*") as any, filtro).range(de, de + PAGINA - 1);
        erro(error);
        out.push(...(data ?? []));
        if (!data || data.length < PAGINA) break;
      }
      return out;
    },
    async insert(tabela, linhas) {
      if (!linhas.length) return [];
      const { data, error } = await sb.from(tabela).insert(linhas as any).select();
      erro(error);
      return (data ?? []) as any;
    },
    async update(tabela, filtro, patch) {
      const { data, error } = await aplicarFiltro(sb.from(tabela).update(patch as any) as any, filtro).select();
      erro(error);
      return (data ?? []) as any;
    },
    async upsert(tabela, linhas, onConflict) {
      if (!linhas.length) return [];
      const { data, error } = await sb.from(tabela).upsert(linhas as any, { onConflict }).select();
      erro(error);
      return (data ?? []) as any;
    },
    async remove(tabela, filtro) {
      const { error } = await aplicarFiltro(sb.from(tabela).delete() as any, filtro);
      erro(error);
    },

    async salvarVenda(venda, itens, pagamentos) {
      const { data, error } = await sb.rpc("salvar_venda", { _venda: venda, _itens: itens, _pagamentos: pagamentos });
      erro(error);
      return data as any;
    },
    async salvarPedido(pedido, itens) {
      const { data, error } = await sb.rpc("salvar_pedido", { _pedido: pedido, _itens: itens });
      erro(error);
      return data as any;
    },
    async registrarEntrega(pedidoId, dia, notaFiscal, itens) {
      const { data, error } = await sb.rpc("registrar_entrega", { _pedido_id: pedidoId, _data: dia, _nota_fiscal: notaFiscal, _itens: itens });
      erro(error);
      return (data ?? []) as string[];
    },
    async registrarAjuste(dia, motivo, obs, itens) {
      const { data, error } = await sb.rpc("registrar_ajuste", { _data: dia, _motivo: motivo, _obs: obs, _itens: itens });
      erro(error);
      return (data ?? []) as string[];
    },
    async alocarEncomendas() {
      const { data, error } = await sb.rpc("alocar_encomendas");
      erro(error);
      return (data ?? []) as string[];
    },

    async usuarioAtual(): Promise<Usuario | null> {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      const [{ data: prof }, { data: roles }] = await Promise.all([
        sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        sb.from("user_roles").select("role").eq("user_id", user.id),
      ]);
      return {
        profile: prof ?? { id: user.id, nome: user.email ?? "", email: user.email ?? "", ativo: true },
        papeis: (roles ?? []).map((r: { role: Papel }) => r.role),
      };
    },
    async entrar(email, senha) {
      const { error } = await sb.auth.signInWithPassword({ email, password: senha });
      erro(error);
    },
    async cadastrar(email, senha, nome) {
      const { error } = await sb.auth.signUp({
        email, password: senha,
        options: { data: { nome }, emailRedirectTo: window.location.origin },
      });
      erro(error);
    },
    async recuperarSenha(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      erro(error);
    },
    async definirSenha(senha) {
      const { error } = await sb.auth.updateUser({ password: senha });
      erro(error);
    },
    async sair() {
      await sb.auth.signOut();
    },
    aoMudarSessao(cb) {
      const { data } = sb.auth.onAuthStateChange((evento) => {
        if (evento === "PASSWORD_RECOVERY") marcarPrecisaSenha();
        setTimeout(cb, 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async convidarUsuario(email, nome, papel) {
      const { data, error } = await sb.functions.invoke("admin-usuarios", {
        body: { acao: "convidar", email, nome, papel, redirectTo: window.location.origin },
      });
      erro(error ?? (data?.error ? { message: data.error } : null));
      return (data?.user_id as string) ?? null;
    },
    async definirPapeis(userId, papeis) {
      const { data, error } = await sb.functions.invoke("admin-usuarios", { body: { acao: "definir_papeis", user_id: userId, papeis } });
      erro(error ?? (data?.error ? { message: data.error } : null));
    },
    async ativarUsuario(userId, ativo) {
      const { data, error } = await sb.functions.invoke("admin-usuarios", { body: { acao: "ativar", user_id: userId, ativo } });
      erro(error ?? (data?.error ? { message: data.error } : null));
    },
  };
}
