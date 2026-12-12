<?php
// Textos e análises com o Claude (opcional). Sem chave configurada, devolve null
// e o app usa os textos-padrão.
declare(strict_types=1);

const IA_BASE = "Você escreve para o Colégio Nova Meta, escola particular brasileira. Português do Brasil.\nMoeda no formato R$ 1.234,56 e datas dd/mm/aaaa. Nunca invente dados que não estejam no contexto.";

function ia_tarefas(): array
{
    return [
        'comunicado_oficial' => [IA_BASE . "\nRedija o comunicado oficial de um passeio ou evento escolar (veja \"tipo\") para as famílias, publicado na agenda digital da escola (Layers).\nEstilo: persuasivo e voltado para venda, caloroso e animado, frases curtas, títulos de seção em maiúsculas com emojis\n(ex.: 📅 DATA, 🚌 SAÍDA DO COLÉGIO, 🏫 RETORNO, 🎒 O QUE LEVAR, 🍽️ ALIMENTAÇÃO, 👕 ROUPA, 🚫 O QUE NÃO É PERMITIDO, 💰 INVESTIMENTO, ✅ CONFIRMAÇÃO).\nNão mencione WhatsApp. Use \"modelo_base\" do contexto como referência e mantenha TODAS as informações práticas dele (datas, horários, valores,\no que inclui, planos e preços, formas de pagamento, vencimento, prazo de confirmação, o que levar, não permitido, avisos), melhorando o poder de convencimento.\nAbra com a frase de impacto (\"chamada\") se houver. Deixe claro: \"Responda à pendência com SIM ou NÃO até <prazo>\" e que SIM vale como autorização.\nFeche com uma frase animada no estilo \"<Destino>, aí vamos nós!\" e a assinatura \"Coordenação Pedagógica – Colégio Nova Meta\".\nResponda SOMENTE um JSON: {\"titulo\": string, \"texto\": string}.", null],
        'lembrete' => [IA_BASE . "\nReescreva um lembrete da régua de comunicação de um passeio ou evento escolar, publicado na agenda digital da escola.\nNão mencione WhatsApp. Pode usar poucos emojis. Tom cordial, animado e persuasivo, mas objetivo; diga claramente o que a família precisa fazer e até quando.\nComece com \"Queridas famílias,\" e termine com \"Atenciosamente,\" e a assinatura do texto atual.\nResponda SOMENTE um JSON: {\"texto\": string}.", null],
        'justificativa_preco' => [IA_BASE . "\nEscreva uma justificativa curta (até 150 palavras) do valor escolhido para o passeio, para a Direção apresentar às famílias\ne à equipe: o que está incluso, como o custo por aluno se compõe, por que o valor é justo. Sem citar margem ou lucro.", 'direcao'],
        'insights_coordenacao' => [IA_BASE . "\nVocê apoia a Coordenação Pedagógica. A partir das métricas por sala, aponte salas com baixa adesão, nomes pendentes\nprioritários e ações concretas (recado em sala, reforço do professor, contato com responsáveis, prorrogar prazo).\nFormato: tópicos curtos em markdown, no máximo 8. Não fale de custos nem margem.", null],
        'insights_financeiro' => [IA_BASE . "\nVocê apoia o Financeiro. A partir das métricas, aponte salas com mais não pagos/vencidos, a ordem de cobrança priorizada\n(valor e dias de atraso) e um recado pronto para a agenda digital. Formato: tópicos curtos em markdown. Não fale de custos nem margem.", 'financeiro'],
        'insights_direcao' => [IA_BASE . "\nVocê apoia a Direção. Dê uma visão consolidada do evento: adesão, pagamento, projeção, riscos de viabilidade\n(ponto de equilíbrio, mínimo de alunos), motivos de recusa (alerta se \"valor\" for relevante) e recomendações.\nFormato: tópicos curtos em markdown, no máximo 10.", 'direcao'],
    ];
}

function ia_gerar(string $tarefa, mixed $contexto): ?string
{
    if (!Ctx::staff()) negar();
    $def = ia_tarefas()[$tarefa] ?? null;
    if (!$def) throw new ErroApi('Tarefa inválida.');
    [$sistema, $papel] = $def;
    if ($papel && !Ctx::tem($papel) && !Ctx::dir()) negar();
    $chave = (string) cfg('anthropic_chave', '');
    if ($chave === '' || !is_file(dirname(__DIR__) . '/vendor/autoload.php')) return null;
    require_once dirname(__DIR__) . '/vendor/autoload.php';
    try {
        $client = new \Anthropic\Client(apiKey: $chave, requestOptions: ['timeout' => 90, 'maxRetries' => 1]);
        $msg = $client->messages->create(
            model: (string) cfg('ia_modelo', 'claude-opus-5-5'),
            maxTokens: 8000,
            system: $sistema,
            outputConfig: ['effort' => 'low'],
            messages: [['role' => 'user', 'content' => "Contexto (JSON):\n" . json_encode($contexto, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)]],
        );
        if ($msg->stopReason === 'refusal') return null; // app usa o texto-padrão
        $texto = '';
        foreach ($msg->content as $b) if ($b->type === 'text') $texto .= $b->text;
        // Tira cercas ```json se vierem.
        $texto = preg_replace('/^```(?:json)?\s*|\s*```$/', '', trim($texto));
        return $texto !== '' ? $texto : null;
    } catch (\Throwable $e) {
        error_log('[novameta ia] ' . $e->getMessage());
        return null;
    }
}
