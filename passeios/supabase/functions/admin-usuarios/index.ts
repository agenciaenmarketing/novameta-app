// Edge function: gestão de usuários (somente Direção).
// Ações: convidar {email, nome, papel} | definir_papeis {user_id, papeis[]} | ativar {user_id, ativo}
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const PAPEIS = ["coordenacao", "financeiro", "direcao", "professor"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: "Não autenticado" }, 401);
    const { data: dir } = await caller.rpc("has_role", { _user_id: user.id, _role: "direcao" });
    if (!dir) return json({ error: "Somente a Direção gerencia usuários." }, 403);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json();

    if (body.acao === "convidar") {
      if (!PAPEIS.includes(body.papel)) return json({ error: "Papel inválido" }, 400);
      const { data, error } = await admin.auth.admin.inviteUserByEmail(body.email, {
        data: { nome: body.nome, papel: body.papel },
        redirectTo: body.redirectTo,
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true, user_id: data.user?.id });
    }

    if (body.acao === "definir_papeis") {
      const papeis: string[] = (body.papeis ?? []).filter((p: string) => PAPEIS.includes(p));
      if (body.user_id === user.id && !papeis.includes("direcao")) {
        return json({ error: "Você não pode remover o próprio papel de Direção." }, 400);
      }
      const del = admin.from("user_roles").delete().eq("user_id", body.user_id);
      await (papeis.length ? del.not("role", "in", `(${papeis.join(",")})`) : del);
      if (papeis.length) {
        await admin.from("user_roles").upsert(papeis.map((role) => ({ user_id: body.user_id, role })), { onConflict: "user_id,role" });
      }
      return json({ ok: true });
    }

    if (body.acao === "ativar") {
      if (body.user_id === user.id && !body.ativo) return json({ error: "Você não pode desativar a si mesmo." }, 400);
      const { error } = await admin.from("profiles").update({ ativo: !!body.ativo }).eq("id", body.user_id);
      if (error) return json({ error: error.message }, 400);
      await admin.auth.admin.updateUserById(body.user_id, { ban_duration: body.ativo ? "none" : "876000h" });
      return json({ ok: true });
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
