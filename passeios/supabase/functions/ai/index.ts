// Edge function: textos e insights via Lovable AI Gateway.
// Tarefas: comunicado_oficial | lembrete | justificativa_preco | insights_coordenacao | insights_financeiro | insights_direcao
// Segredo necessário: LOVABLE_API_KEY (já provisionado no Lovable Cloud).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BASE = `Você escreve para o Colégio Nova Meta, escola particular brasileira. Português do Brasil.
Moeda no formato R$ 1.234,56 e datas dd/mm/aaaa. Nunca invente dados que não estejam no contexto.`;

const TAREFAS: Record<string, { sistema: string; json?: boolean }> = {
  comunicado_oficial: {
    sistema: `${BASE}
Redija o comunicado oficial de um passeio ou evento escolar (veja "tipo") para as famílias, publicado na agenda digital da escola (Layers).
Estilo: persuasivo e voltado para venda, caloroso e animado, frases curtas, títulos de seção em maiúsculas com emojis
(ex.: 📅 DATA, 🚌 SAÍDA DO COLÉGIO, 🏫 RETORNO, 🎒 O QUE LEVAR, 🍽️ ALIMENTAÇÃO, 👕 ROUPA, 🚫 O QUE NÃO É PERMITIDO, 💰 INVESTIMENTO, ✅ CONFIRMAÇÃO).
Não mencione WhatsApp. Use "modelo_base" do contexto como referência e mantenha TODAS as informações práticas dele (datas, horários, valores,
o que inclui, formas de pagamento, vencimento, prazo de confirmação, o que levar, não permitido, avisos), melhorando o poder de convencimento.
Abra com a frase de impacto ("chamada") se houver. Deixe claro: "Responda à pendência com SIM ou NÃO até <prazo>" e que SIM vale como autorização.
Feche com uma frase animada no estilo "<Destino>, aí vamos nós!" e a assinatura "Coordenação Pedagógica – Colégio Nova Meta".
Responda SOMENTE um JSON: {"titulo": string, "texto": string}.`,
    json: true,
  },
  lembrete: {
    sistema: `${BASE}
Reescreva um lembrete da régua de comunicação de um passeio ou evento escolar, publicado na agenda digital da escola.
Não mencione WhatsApp. Pode usar poucos emojis. Tom cordial, animado e persuasivo, mas objetivo; diga claramente o que a família precisa fazer e até quando.
Comece com "Queridas famílias," e termine com "Atenciosamente," e a assinatura do texto atual.
Responda SOMENTE um JSON: {"texto": string}.`,
    json: true,
  },
  justificativa_preco: {
    sistema: `${BASE}
Escreva uma justificativa curta (até 150 palavras) do valor escolhido para o passeio, para a Direção apresentar às famílias
e à equipe: o que está incluso, como o custo por aluno se compõe, por que o valor é justo. Sem citar margem ou lucro.`,
  },
  insights_coordenacao: {
    sistema: `${BASE}
Você apoia a Coordenação Pedagógica. A partir das métricas por sala, aponte salas com baixa adesão, nomes pendentes
prioritários e ações concretas (recado em sala, reforço do professor, contato com responsáveis, prorrogar prazo).
Formato: tópicos curtos em markdown, no máximo 8. Não fale de custos nem margem.`,
  },
  insights_financeiro: {
    sistema: `${BASE}
Você apoia o Financeiro. A partir das métricas, aponte salas com mais não pagos/vencidos, a ordem de cobrança priorizada
(valor e dias de atraso) e um recado pronto para a agenda digital. Formato: tópicos curtos em markdown. Não fale de custos nem margem.`,
  },
  insights_direcao: {
    sistema: `${BASE}
Você apoia a Direção. Dê uma visão consolidada do passeio: adesão, pagamento, projeção, riscos de viabilidade
(ponto de equilíbrio, mínimo de alunos), motivos de recusa (alerta se "valor" for relevante) e recomendações.
Formato: tópicos curtos em markdown, no máximo 10.`,
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: "Não autenticado" }, 401);
    const { data: staff } = await supabase.rpc("is_staff", { _user_id: user.id });
    if (!staff) return json({ error: "Sem permissão" }, 403);

    const { tarefa, contexto } = await req.json();
    const def = TAREFAS[tarefa];
    if (!def) return json({ error: "Tarefa inválida" }, 400);
    // Insights por perfil: só quem tem o papel recebe a análise correspondente.
    const papelExigido = tarefa === "insights_direcao" || tarefa === "justificativa_preco" ? "direcao"
      : tarefa === "insights_financeiro" ? "financeiro" : null;
    if (papelExigido) {
      const { data: ok } = await supabase.rpc("has_role", { _user_id: user.id, _role: papelExigido });
      const { data: dir } = await supabase.rpc("has_role", { _user_id: user.id, _role: "direcao" });
      if (!ok && !dir) return json({ error: "Sem permissão" }, 403);
    }

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY não configurada" }, 500);
    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: def.sistema },
          { role: "user", content: `Contexto (JSON):\n${JSON.stringify(contexto, null, 2)}` },
        ],
        ...(def.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (resp.status === 429) return json({ error: "Limite de uso da IA atingido. Tente em instantes." }, 429);
    if (resp.status === 402) return json({ error: "Créditos de IA esgotados no workspace." }, 402);
    if (!resp.ok) return json({ error: `Falha na IA (${resp.status})` }, 502);
    const out = await resp.json();
    const texto: string = out.choices?.[0]?.message?.content ?? "";
    return json({ texto });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
