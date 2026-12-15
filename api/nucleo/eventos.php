<?php
// Eventos entre módulos (pacote dez/2026, 0.5). Cada tarefa gerada guarda a origem e a origem guarda a tarefa.
declare(strict_types=1);

/**
 * problema_reportado (Limpeza): cria a tarefa no quadro da Manutenção com título, descrição, local, foto,
 * quem reportou e prioridade. Devolve o id da tarefa.
 */
function evento_problema_reportado(array $o, string $tipoNome, string $ambNome, ?string $ambLocal, ?string $foto, string $quem, string $uid): string
{
    $id = uuid();
    $agora = agora_sql();
    $titulo = mb_substr($tipoNome . ' · ' . $ambNome, 0, 200);
    $orient = "Problema reportado pela Limpeza por $quem em " . (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('d/m/Y H:i') . ":\n" . $o['descricao'];
    $sla = 24;
    foreach (prioridades() as $p) if ($p['nivel'] === (int) $o['prioridade']) $sla = $p['sla_horas'];
    $prazo = (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->modify("+$sla hours")->format('Y-m-d');
    auditar_origem('integracao');
    q('INSERT INTO man_tarefas (id, titulo, local, orientacoes, prioridade, prazo, status, criado_por, criado_em, atualizado_em, origem, origem_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [$id, $titulo, mb_substr(trim($ambNome . ($ambLocal ? ' — ' . $ambLocal : '')), 0, 120), $orient, (int) $o['prioridade'], $prazo, 'a_fazer', $uid, $agora, $agora, 'limpeza', $o['id']]);
    q('INSERT INTO man_registros (tarefa_id, usuario_id, tipo, texto, em) VALUES (?,?,?,?,?)', [$id, $uid, 'etapa', 'Criada automaticamente a partir de um problema reportado na Limpeza', $agora]);
    if ($foto) salvar_foto($foto, 'manutencao', $id, 'antes', $uid);
    auditar('manutencao', 'man_tarefas', $id, 'insert', $uid, null, ['titulo' => $titulo, 'origem' => 'limpeza', 'ocorrencia' => $o['id']]);
    auditar_origem('tela');
    if ((int) $o['prioridade'] >= 3) alertar('manutencao_urgente', 'Tarefa urgente: ' . $titulo, $orient . "\n\n" . rtrim((string) cfg('url_base', 'https://novameta.app'), '/') . '/manutencao/');
    return $id;
}

/** A tarefa da Manutenção mudou de etapa: o problema da Limpeza fecha quando ela é concluída (e reabre se for devolvida). */
function evento_tarefa_manutencao(array $t, string $status, string $uid): void
{
    if (($t['origem'] ?? '') !== 'limpeza' || !$t['origem_id']) return;
    $o = q('SELECT o.*, a.nome amb FROM lim_ocorrencias o LEFT JOIN lim_ambientes a ON a.id = o.ambiente_id WHERE o.id = ?', [$t['origem_id']])->fetch();
    if (!$o) return;
    $feita = in_array($status, ['feito', 'aprovado'], true);
    auditar_origem('integracao');
    if ($feita && $o['status'] === 'ABERTA') {
        q("UPDATE lim_ocorrencias SET status = 'RESOLVIDA', resolvido_por = ?, resolvido_em = ? WHERE id = ?", [$uid, agora_sql(), $o['id']]);
        auditar('limpeza', 'lim_ocorrencias', $o['id'], 'status', $uid, ['status' => 'ABERTA'], ['status' => 'RESOLVIDA'], 'Manutenção concluiu a tarefa');
        // Avisa quem reportou (a conta que estava logada no celular).
        $email = q('SELECT email FROM usuarios WHERE id = ? AND ativo = 1', [$o['usuario_id']])->fetchColumn();
        if ($email) {
            try {
                enviar_email((string) $email, 'Problema resolvido: ' . ($o['amb'] ?? $o['ambiente_id']),
                    "A Manutenção concluiu o problema reportado em " . ($o['amb'] ?? $o['ambiente_id']) . ":\n" . $o['descricao'] . "\n\n" . rtrim((string) cfg('url_base', 'https://novameta.app'), '/') . '/limpeza/');
            } catch (Throwable $e) { error_log('[novameta] aviso limpeza: ' . $e->getMessage()); }
        }
    } elseif (!$feita && $o['status'] === 'RESOLVIDA' && in_array($t['status'], ['feito', 'aprovado'], true)) {
        q("UPDATE lim_ocorrencias SET status = 'ABERTA', resolvido_por = NULL, resolvido_em = NULL WHERE id = ?", [$o['id']]);
        auditar('limpeza', 'lim_ocorrencias', $o['id'], 'status', $uid, ['status' => 'RESOLVIDA'], ['status' => 'ABERTA'], 'Tarefa da Manutenção devolvida');
    }
    auditar_origem('tela');
}

/**
 * Avisos que dependem do relógio (não há cron): roda a cada carga da Cozinha e do Portal e no /api/saude (monitor de hora em hora).
 * Check-in da cozinha não feito até o horário configurado → e-mail para a gestão, uma vez por dia e momento (dias úteis).
 */
function tarefas_periodicas(): void
{
    try {
        $agora = new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo'));
        if ((int) $agora->format('N') >= 6) return;
        $hoje = $agora->format('Y-m-d');
        $hm = $agora->format('H:i');
        foreach (['abertura' => '09:00', 'fechamento' => '17:00'] as $m => $padrao) {
            $limite = config_geral('coz_checkin_' . $m . '_ate', $padrao);
            if ($hm <= $limite || config_geral('coz_alerta_' . $m) === $hoje) continue;
            if (q('SELECT 1 FROM coz_checkins WHERE data = ? AND momento = ?', [$hoje, $m])->fetchColumn()) continue;
            config_geral_set('coz_alerta_' . $m, $hoje);
            alertar('checkin_cozinha', 'Cozinha: check-in de ' . $m . ' não feito',
                'O check-in de ' . $m . ' da cozinha de hoje (' . $agora->format('d/m') . ') não foi feito até ' . $limite . ".\n\n"
                . rtrim((string) cfg('url_base', 'https://novameta.app'), '/') . '/cozinha/');
        }
    } catch (Throwable $e) {
        error_log('[novameta] tarefas_periodicas: ' . $e->getMessage());
    }
}
