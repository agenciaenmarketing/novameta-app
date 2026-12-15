<?php
// Regras do Passeios: o que era RLS + triggers no Supabase (passeios/supabase/migrations).
// Se mudar uma regra aqui, mude também passeios/src/data/localBackend.ts (modo demonstração).
declare(strict_types=1);

final class Ctx
{
    public static ?array $usuario = null;
    public static array $papeis = [];
    private static ?array $turmasProf = null;

    public static function definir(?array $u, array $papeis): void
    {
        self::$usuario = $u;
        self::$papeis = $papeis;
        self::$turmasProf = null;
    }
    public static function id(): ?string { return self::$usuario['id'] ?? null; }
    public static function tem(string $p): bool { return in_array($p, self::$papeis, true); }
    public static function dir(): bool { return self::tem('direcao'); }
    public static function coordOuDir(): bool { return self::tem('coordenacao') || self::dir(); }
    public static function finOuDir(): bool { return self::tem('financeiro') || self::dir(); }
    public static function staff(): bool { return (bool) self::$papeis; }
    public static function soProfessor(): bool
    {
        return self::tem('professor') && !self::tem('coordenacao') && !self::tem('financeiro') && !self::dir();
    }
    /** Turmas vinculadas ao(à) professor(a) logado(a). */
    public static function turmasProf(): array
    {
        if (self::$turmasProf === null) {
            self::$turmasProf = self::id() && self::tem('professor')
                ? q('SELECT turma_id FROM professor_turmas WHERE user_id = ?', [self::id()])->fetchAll(PDO::FETCH_COLUMN)
                : [];
        }
        return self::$turmasProf;
    }
}

function negar(string $msg = 'Sem permissão.'): never
{
    throw new ErroApi($msg, 403);
}

/** Lista "IN (?,?)" segura; vazia vira condição falsa. */
function sql_in(string $col, array $vals, array &$params): string
{
    if (!$vals) return '0=1';
    foreach ($vals as $v) $params[] = $v;
    return $col . ' IN (' . implode(',', array_fill(0, count($vals), '?')) . ')';
}

/** RLS de leitura em SQL (também limita quais linhas um update/delete alcança). */
function sql_visivel(string $t, array &$params): string
{
    if (!Ctx::staff()) return $t === 'profiles' ? sql_in('id', [Ctx::id() ?? ''], $params) : ($t === 'user_roles' ? sql_in('usuario_id', [Ctx::id() ?? ''], $params) : '0=1');
    switch ($t) {
        case 'cobrancas': return Ctx::finOuDir() ? '1=1' : '0=1';
        case 'custos_passeio':
        case 'parametros_precificacao':
        case 'audit_log': return Ctx::dir() ? '1=1' : '0=1';
        case 'user_roles': return Ctx::dir() ? '1=1' : sql_in('usuario_id', [Ctx::id()], $params);
        case 'professor_turmas': return Ctx::dir() ? '1=1' : sql_in('user_id', [Ctx::id()], $params);
        case 'historico':
            $tipos = array_merge(Ctx::coordOuDir() ? ['resposta'] : [], Ctx::finOuDir() ? ['pagamento'] : []);
            return sql_in('tipo', $tipos, $params);
        case 'participacoes': {
            if (Ctx::coordOuDir()) return '1=1';
            $ou = [];
            if (Ctx::tem('financeiro')) $ou[] = "resposta = 'sim'";
            if (Ctx::tem('professor')) $ou[] = "(resposta = 'sim' AND " . sql_in('turma_id', Ctx::turmasProf(), $params) . ')';
            return $ou ? '(' . implode(' OR ', $ou) . ')' : '0=1';
        }
        case 'alunos': return Ctx::soProfessor() ? sql_in('turma_id', Ctx::turmasProf(), $params) : '1=1';
        default: return '1=1';
    }
}

/** RLS de escrita (linha já visível). */
function pode_escrever(string $t, string $op, ?array $antes): bool
{
    if (!Ctx::staff()) return false;
    switch ($t) {
        case 'participacoes':
            if (Ctx::coordOuDir()) return true;
            return $op === 'update' && Ctx::tem('professor') && in_array($antes['turma_id'] ?? '', Ctx::turmasProf(), true);
        case 'turmas': case 'alunos': case 'passeio_turmas': case 'planos': return Ctx::coordOuDir();
        case 'professor_turmas': case 'configuracoes': return Ctx::dir();
        case 'passeios': return $op === 'insert' ? Ctx::coordOuDir() : ($op === 'delete' ? Ctx::dir() : !Ctx::soProfessor());
        case 'cobrancas': return Ctx::finOuDir();
        case 'custos_passeio': case 'parametros_precificacao': return Ctx::dir();
        case 'comunicados':
            if (Ctx::coordOuDir()) return true;
            return $op === 'update' && Ctx::tem('financeiro') && in_array($antes['publico'] ?? '', ['sim', 'emitidos_nao_pagos', 'vencidos'], true);
        case 'profiles': return $op === 'update' && (Ctx::dir() || ($antes['id'] ?? null) === Ctx::id());
        default: return false; // user_roles, audit_log, historico: só pela API
    }
}

function passeio_editavel(?string $id): bool
{
    if (!$id) return true;
    $s = q('SELECT status FROM pas_passeios WHERE id = ?', [$id])->fetchColumn();
    return $s === false || !in_array($s, ['fechado', 'cancelado'], true);
}

const FILHOS_DE_PASSEIO = ['participacoes', 'cobrancas', 'custos_passeio', 'parametros_precificacao', 'comunicados', 'passeio_turmas', 'planos'];

/** Triggers "before": validam e completam a linha. */
function antes_gravar(string $t, string $op, ?array &$novo, ?array $antigo): void
{
    if (in_array($t, FILHOS_DE_PASSEIO, true)) {
        // Direção exclui livremente (inclusive filhos de encerrados).
        if (!($op === 'delete' && Ctx::dir())) {
            if (!passeio_editavel(($novo ?? $antigo)['passeio_id'] ?? null)) negar($t === 'planos' ? 'Encerrado: somente leitura.' : 'Passeio fechado: somente leitura.');
        }
    }
    if ($op === 'delete') {
        if ($t === 'comunicados' && ($antigo['chave'] ?? '') === 'oficial' && !Ctx::dir()) negar('O comunicado oficial não pode ser excluído.');
        return;
    }

    if ($t === 'passeios') {
        // Evento gratuito: valor zero e adesão liberada sem precificação.
        if (!empty($novo['gratuito'])) {
            $novo['valor_final'] = 0;
            if (in_array($novo['status'], ['rascunho', 'precificacao'], true)) $novo['status'] = 'aberto';
        } else {
            $novo['sem_custo'] = false;
        }
        if ($op === 'update' && !empty($antigo['gratuito']) && empty($novo['gratuito'])) {
            $pagos = (int) q("SELECT COUNT(*) FROM pas_participacoes WHERE passeio_id = ? AND resposta = 'sim'", [$antigo['id']])->fetchColumn();
            if ($pagos) negar('Já há famílias com resposta Sim: o evento não pode deixar de ser gratuito.');
            $novo['valor_final'] = null;
            if ($novo['status'] === 'aberto') $novo['status'] = 'precificacao';
        }
    }

    if ($t === 'passeios' && $op === 'update') {
        $o = $antigo; $n = &$novo;
        $mudouGratuito = !empty($o['gratuito']) !== !empty($n['gratuito']);
        if (in_array($o['status'], ['fechado', 'cancelado'], true) && !Ctx::dir()) negar("Passeio {$o['status']} está somente leitura. Só a Direção reabre.");
        if ($n['valor_final'] !== $o['valor_final'] && !Ctx::dir() && !$mudouGratuito) negar('Só a Direção define o valor final.');
        if ($n['status'] !== $o['status'] && in_array($n['status'], ['fechado', 'cancelado'], true) && !Ctx::dir()) negar('Só a Direção fecha ou cancela o passeio.');
        if ($n['status'] !== $o['status'] && $n['status'] === 'aberto' && in_array($o['status'], ['rascunho', 'precificacao'], true) && !Ctx::dir() && empty($n['gratuito'])) negar('A Direção libera a adesão ao escolher o valor final.');
        if ($n['status'] === 'aberto' && $n['valor_final'] === null) negar('Defina o valor final antes de abrir a adesão.');
        if (!Ctx::coordOuDir()) {
            if ($mudouGratuito) negar('Financeiro não edita dados do passeio.');
            $a = $o; $b = $n; unset($a['status'], $b['status']);
            if ($a != $b) negar('Financeiro não edita dados do passeio.');
            if (!in_array($n['status'], ['em_cobranca', 'confirmado'], true)) negar('Financeiro só move o passeio para Em cobrança/Confirmado.');
        }
        if ($n['status'] === 'fechado' && $o['status'] !== 'fechado') $n['fechado_em'] = agora_iso();
        if ($n['status'] !== 'fechado' && $o['status'] === 'fechado') $n['fechado_em'] = null;
    }

    if ($t === 'passeios' && $op === 'insert' && $novo['status'] === 'aberto' && $novo['valor_final'] === null) negar('Defina o valor final antes de abrir a adesão.');

    if ($t === 'participacoes') {
        $n = &$novo; $o = $antigo;
        if ($op === 'update' && !Ctx::coordOuDir()) {
            $a = $o; $b = $n;
            foreach (['presenca_ida', 'presenca_volta', 'checkin_em'] as $k) unset($a[$k], $b[$k]);
            if ($a != $b) negar('Professor(a) só registra presença.');
        }
        if ($op === 'insert') {
            if ($n['resposta'] === 'pendente') $n['respondido_em'] = null;
            elseif (!$n['respondido_em']) $n['respondido_em'] = agora_iso();
        } elseif ($n['resposta'] !== $o['resposta']) {
            // Data informada (ex.: importação da Layers) prevalece; senão, agora.
            if ($n['resposta'] === 'pendente') $n['respondido_em'] = null;
            elseif (!$n['respondido_em'] || $n['respondido_em'] === $o['respondido_em']) $n['respondido_em'] = agora_iso();
        }
        if ($n['resposta'] !== 'nao') $n['motivo_nao'] = null;
        if ($n['resposta'] === 'pendente') { $n['canal_resposta'] = null; $n['respondido_por'] = null; }
        $n['autorizacao'] = $n['resposta'] === 'sim'; // "Sim" já vale como autorização
        if ($n['resposta'] !== 'sim') $n['plano_id'] = null;
        if (($n['presenca_ida'] || $n['presenca_volta']) && !$n['checkin_em']) $n['checkin_em'] = agora_iso();
    }

    if ($t === 'planos' && !Ctx::dir() && ($op === 'insert' ? $novo['valor'] !== null : $novo['valor'] !== $antigo['valor'])) {
        negar('Só a Direção define o preço dos planos.');
    }

    if ($t === 'comunicados' && $op === 'update') {
        $n = &$novo; $o = $antigo;
        if ($n['status'] === 'aprovado' && $o['status'] !== 'aprovado' && !Ctx::dir()) negar('Só a Direção aprova comunicados.');
        if ($n['status'] === 'aprovado' && $o['status'] === 'aprovado' && !Ctx::dir() && $n['texto'] !== $o['texto']) {
            $n['status'] = 'rascunho'; $n['aprovado_por'] = null; $n['aprovado_em'] = null;
        }
        if ($n['status'] === 'aprovado' && $o['status'] !== 'aprovado') { $n['aprovado_por'] = Ctx::id(); $n['aprovado_em'] = agora_iso(); }
    }

    if ($t === 'profiles' && $op === 'update' && $novo['ativo'] !== $antigo['ativo']) {
        if (!Ctx::dir()) negar('Só a Direção ativa ou desativa usuários.');
        if ($antigo['id'] === Ctx::id() && !$novo['ativo']) negar('Você não pode desativar a si mesmo.');
    }
    if ($t === 'alunos' && $op === 'update') $novo['updated_at'] = agora_iso();
}

/** Quem registrou a resposta ou o pagamento. */
function carimbar(string $t, array &$novo, ?array $antigo): void
{
    if ($t === 'participacoes' && (!$antigo || $novo['resposta'] !== $antigo['resposta'] || $novo['canal_resposta'] !== $antigo['canal_resposta'])) {
        if (Ctx::id()) $novo['registrado_por'] = Ctx::id();
        if ($novo['resposta'] === 'pendente') $novo['origem_resposta'] = null;
    }
    if ($t === 'cobrancas' && (!$antigo || $novo['status'] !== $antigo['status'] || $novo['valor_pago'] !== $antigo['valor_pago'] || $novo['pago_em'] !== $antigo['pago_em'])) {
        if (Ctx::id()) $novo['registrado_por'] = Ctx::id();
    }
}

/** Trilha de mudanças de resposta e de pagamento. */
function registrar_historico(string $t, array $novo, ?array $antigo): void
{
    $linha = null;
    if ($t === 'participacoes' && ((!$antigo && $novo['resposta'] !== 'pendente') || ($antigo && $novo['resposta'] !== $antigo['resposta']))) {
        $linha = ['participacao_id' => $novo['id'], 'tipo' => 'resposta', 'de' => $antigo['resposta'] ?? null, 'para' => $novo['resposta'],
            'canal' => $novo['canal_resposta'], 'origem' => $novo['origem_resposta'], 'detalhe' => $novo['respondido_por']];
    }
    if ($t === 'cobrancas' && ((!$antigo && $novo['status'] !== 'nao_emitido') || ($antigo && ($novo['status'] !== $antigo['status'] || $novo['valor_pago'] !== $antigo['valor_pago'])))) {
        $det = null;
        if ($novo['status'] === 'pago') {
            $v = $novo['valor_pago'] ?? $novo['valor'];
            $det = 'R$ ' . ($v === null ? '' : rtrim(rtrim(number_format((float) $v, 2, '.', ''), '0'), '.')) . ' em ' . ($novo['pago_em'] ? implode('/', array_reverse(explode('-', $novo['pago_em']))) : '');
        }
        $linha = ['participacao_id' => $novo['participacao_id'], 'tipo' => 'pagamento', 'de' => $antigo['status'] ?? null, 'para' => $novo['status'],
            'canal' => $novo['canal_informacao'], 'origem' => $novo['origem'], 'detalhe' => $det];
    }
    if ($linha) {
        q('INSERT INTO pas_historico (id, passeio_id, participacao_id, tipo, de, para, canal, origem, detalhe, usuario_id, em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [
            uuid(), $novo['passeio_id'], $linha['participacao_id'], $linha['tipo'], $linha['de'], $linha['para'], $linha['canal'], $linha['origem'], $linha['detalhe'], Ctx::id(), agora_sql(),
        ]);
    }
}

/** "Sim" cria a cobrança (valor do plano ou valor final); troca de plano atualiza cobrança não emitida. */
function depois_gravar(string $t, array $novo, ?array $antigo): void
{
    if ($t === 'passeios' && !empty($novo['gratuito']) && ($antigo === null || empty($antigo['gratuito']))) {
        $ids = q("SELECT id FROM pas_cobrancas WHERE passeio_id = ? AND status = 'nao_emitido'", [$novo['id']])->fetchAll(PDO::FETCH_COLUMN);
        if ($ids) {
            q("UPDATE pas_cobrancas SET status = 'isento', valor = 0 WHERE passeio_id = ? AND status = 'nao_emitido'", [$novo['id']]);
            foreach ($ids as $cid) auditar('passeios', 'cobrancas', $cid, 'update', Ctx::id(), ['status' => 'nao_emitido'], ['status' => 'isento', 'valor' => 0]);
        }
        return;
    }
    if ($t !== 'participacoes' || $novo['resposta'] !== 'sim') return;
    if ($antigo && $antigo['resposta'] === $novo['resposta'] && $antigo['plano_id'] === $novo['plano_id']) return;
    $p = q('SELECT p.valor_final, p.vencimento_pagamento, p.gratuito, pl.valor AS valor_plano FROM pas_passeios p LEFT JOIN pas_planos pl ON pl.id = ? WHERE p.id = ?', [$novo['plano_id'], $novo['passeio_id']])->fetch();
    if (!$p) return;
    if ((int) $p['gratuito'] === 1) {
        if (q('SELECT 1 FROM pas_cobrancas WHERE participacao_id = ?', [$novo['id']])->fetchColumn()) return;
        $id = uuid();
        q("INSERT INTO pas_cobrancas (id, participacao_id, passeio_id, valor, vencimento, status, registrado_por) VALUES (?,?,?,0,NULL,'isento',?)", [$id, $novo['id'], $novo['passeio_id'], Ctx::id()]);
        auditar('passeios', 'cobrancas', $id, 'insert', Ctx::id(), null, ['id' => $id, 'participacao_id' => $novo['id'], 'valor' => 0, 'status' => 'isento']);
        return;
    }
    $valor = $p['valor_plano'] ?? $p['valor_final'];
    $c = q('SELECT * FROM pas_cobrancas WHERE participacao_id = ? FOR UPDATE', [$novo['id']])->fetch();
    if ($c) {
        if ($c['status'] === 'nao_emitido' && $valor !== null && (float) $c['valor'] !== (float) $valor) {
            q('UPDATE pas_cobrancas SET valor = ? WHERE id = ?', [$valor, $c['id']]);
            auditar('passeios', 'cobrancas', $c['id'], 'update', Ctx::id(), ['valor' => $c['valor']], ['valor' => $valor]);
        }
        return;
    }
    $id = uuid();
    q('INSERT INTO pas_cobrancas (id, participacao_id, passeio_id, valor, vencimento, registrado_por) VALUES (?,?,?,?,?,?)', [$id, $novo['id'], $novo['passeio_id'], $valor, $p['vencimento_pagamento'], Ctx::id()]);
    auditar('passeios', 'cobrancas', $id, 'insert', Ctx::id(), null, ['id' => $id, 'participacao_id' => $novo['id'], 'valor' => $valor]);
}
