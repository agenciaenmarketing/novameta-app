<?php
// Rotas /api/limpeza/*: higienização dos banheiros. QR por ambiente, equipe com PIN no celular da escola,
// checklist dos 8 procedimentos com foto obrigatória (hora do servidor), pendências do dia e validação pela supervisão.
declare(strict_types=1);

// Itens do checklist (lim_procedimentos), tipos de problema (lim_tipos_problema) e produtos (est_produtos) são editáveis pela gestão.

final class CtxLim
{
    public static array $u = [];
    public static string $papel = '';
    public static ?array $colab = null;
    public static function ger(): bool { return self::$papel === 'direcao'; }
    public static function sup(): bool { return in_array(self::$papel, ['direcao', 'supervisao'], true); }
    public static function equipe(): bool { return self::$papel === 'equipe'; }
}

function rotas_limpeza(string $acao, string $metodo): never
{
    $u = exigir_login();
    $p = papeis($u, 'limpeza');
    CtxLim::$u = $u;
    CtxLim::$papel = in_array('direcao', $p, true) ? 'direcao' : (in_array('supervisao', $p, true) ? 'supervisao' : (in_array('equipe', $p, true) ? 'equipe' : ''));
    if (!CtxLim::$papel) throw new ErroApi('Você não tem acesso à Limpeza. Peça ao administrador do Portal.', 403);
    if ($metodo === 'GET' && $acao === 'compras_csv') { if (!CtxLim::sup()) throw new ErroApi('Só a supervisão faz isso.', 403); est_compras_csv('limpeza'); }
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $d = entrada();
    CtxLim::$colab = lim_pin_valido((string) ($d['pin_token'] ?? ''));
    $sup = ['dia', 'execucoes', 'validar', 'dispensar', 'desfazer_dispensa', 'retroativo', 'ocorrencia_resolver', 'execucao',
        'estoque', 'mov', 'compras', 'pedido', 'recebido', 'movimentos', 'relatorio'];
    $ger = ['ambiente_salvar', 'qr', 'qr_regenerar', 'colab_salvar', 'config_salvar', 'proc_salvar', 'tipo_salvar', 'produto_salvar', 'ordem'];
    if (in_array($acao, $sup, true) && !CtxLim::sup()) throw new ErroApi('Só a supervisão faz isso.', 403);
    if (in_array($acao, $ger, true) && !CtxLim::ger()) throw new ErroApi('Só a gestão faz isso.', 403);
    responder(match ($acao) {
        'carregar' => lim_carregar(),
        'pin' => lim_pin((string) ($d['colaborador_id'] ?? ''), (string) ($d['pin'] ?? '')),
        'ambiente' => lim_ambiente_qr((string) ($d['id'] ?? ''), (string) ($d['k'] ?? '')),
        'registrar' => lim_registrar($d),
        'ocorrencia' => lim_ocorrencia($d),
        'ocorrencias' => lim_ocorrencias(),
        'dia' => ['data' => lim_data((string) ($d['data'] ?? '')), 'ambientes' => lim_quadro(lim_data((string) ($d['data'] ?? '')))],
        'execucoes' => lim_execucoes($d),
        'execucao' => lim_execucao((string) ($d['id'] ?? '')),
        'validar' => lim_validar((string) ($d['id'] ?? ''), !empty($d['ok']), trim((string) ($d['motivo'] ?? ''))),
        'dispensar' => lim_dispensar(lim_data((string) ($d['data'] ?? '')), (string) ($d['ambiente_id'] ?? ''), trim((string) ($d['motivo'] ?? ''))),
        'desfazer_dispensa' => lim_desfazer_dispensa(lim_data((string) ($d['data'] ?? '')), (string) ($d['ambiente_id'] ?? '')),
        'retroativo' => lim_retroativo($d),
        'ocorrencia_resolver' => lim_ocorrencia_resolver((string) ($d['id'] ?? '')),
        'ambiente_salvar' => lim_ambiente_salvar((array) ($d['ambiente'] ?? [])),
        'qr' => lim_qr(),
        'qr_regenerar' => lim_qr_regenerar((string) ($d['id'] ?? '')),
        'colab_salvar' => lim_colab_salvar((array) ($d['colab'] ?? [])),
        'config_salvar' => lim_config_salvar((array) ($d['config'] ?? [])),
        'proc_salvar' => lim_proc_salvar((array) ($d['proc'] ?? [])),
        'tipo_salvar' => lim_tipo_salvar((array) ($d['tipo'] ?? [])),
        'ordem' => lim_ordem((string) ($d['lista'] ?? ''), (array) ($d['ids'] ?? [])),
        'produto_salvar' => ['produto' => est_produto_salvar('limpeza', (array) ($d['produto'] ?? []), $u['id'])] + lim_estoque(),
        'estoque' => lim_estoque(),
        'mov' => lim_mov($d),
        'compras' => ['compras' => est_compras('limpeza')],
        'pedido' => ['produto' => est_pedido('limpeza', (int) ($d['id'] ?? 0), !empty($d['feito']), est_num($d['qtd'] ?? 0), $u['id'])],
        'recebido' => ['produto' => est_recebido('limpeza', (int) ($d['id'] ?? 0), est_num($d['qtd'] ?? 0), $u['id'])],
        'movimentos' => ['movimentos' => est_movimentos('limpeza', $d)],
        'relatorio' => est_relatorio('limpeza', lim_data((string) ($d['de'] ?? '')), lim_data((string) ($d['ate'] ?? ''))),
        default => throw new ErroApi('Rota não encontrada.', 404),
    });
}

/* ---------- configuração e tempo (horário de São Paulo) ---------- */
function lim_cfg(): array
{
    static $c = null;
    if ($c === null) $c = q('SELECT chave, valor FROM lim_config')->fetchAll(PDO::FETCH_KEY_PAIR);
    return $c;
}
function lim_cfg_int(string $k, int $padrao): int { return (int) (lim_cfg()[$k] ?? $padrao); }
function lim_lista(string $s): array { $t = lim_proc_todos(); return array_values(array_filter(array_map('intval', explode(',', $s)), fn ($n) => isset($t[$n]))); }

/** Itens do checklist por id (inclui desativados, para o histórico), na ordem da tela. */
function lim_proc_todos(bool $recarregar = false): array
{
    static $l = null;
    if ($l === null || $recarregar) {
        $l = [];
        foreach (q('SELECT * FROM lim_procedimentos ORDER BY ordem, id')->fetchAll() as $r)
            $l[(int) $r['id']] = ['id' => (int) $r['id'], 'nome' => $r['nome'], 'obrigatorio' => (bool) $r['obrigatorio'], 'ativo' => (bool) $r['ativo'],
                'produto_id' => $r['produto_id'] === null ? null : (int) $r['produto_id'], 'qtd' => (float) $r['qtd'], 'ordem' => (int) $r['ordem']];
    }
    return $l;
}
function lim_obrig_padrao(): array { return array_keys(array_filter(lim_proc_todos(), fn ($p) => $p['ativo'] && $p['obrigatorio'])); }
function lim_agora(): DateTimeImmutable { return new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')); }
function lim_hoje(): string { return lim_agora()->format('Y-m-d'); }
function lim_min(string $hhmm): int { [$h, $m] = array_map('intval', explode(':', $hhmm . ':0')); return $h * 60 + $m; }
function lim_data(string $d): string
{
    if ($d === '') return lim_hoje();
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) throw new ErroApi('Data inválida.');
    return $d;
}
function lim_dia_operacao(string $data): bool
{
    $dias = array_map('intval', explode(',', lim_cfg()['dias_operacao'] ?? '1,2,3,4,5'));
    return in_array((int) (new DateTimeImmutable($data))->format('N'), $dias, true);
}

/** Segredo do sistema (assina o PIN da equipe). Gerado no servidor na primeira vez; nunca no código. */
function lim_segredo(): string
{
    $s = q("SELECT valor FROM lim_config WHERE chave = 'segredo'")->fetchColumn();
    if (!$s) {
        q("INSERT IGNORE INTO lim_config (chave, valor) VALUES ('segredo', ?)", [bin2hex(random_bytes(32))]);
        $s = q("SELECT valor FROM lim_config WHERE chave = 'segredo'")->fetchColumn();
    }
    return (string) $s;
}

/* ---------- equipe: nome + PIN no celular compartilhado ---------- */
function lim_b64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

function lim_pin_valido(string $tok): ?array
{
    if ($tok === '' || !str_contains($tok, '.')) return null;
    [$corpo, $sig] = explode('.', $tok, 2);
    if (!hash_equals(lim_b64(hash_hmac('sha256', $corpo, lim_segredo(), true)), $sig)) return null;
    $j = json_decode((string) base64_decode(strtr($corpo, '-_', '+/')), true);
    if (!is_array($j) || ($j['u'] ?? '') !== CtxLim::$u['id'] || (int) ($j['e'] ?? 0) < time()) return null;
    $c = q('SELECT id, nome FROM lim_colaboradores WHERE id = ? AND ativo = 1', [(string) ($j['c'] ?? '')])->fetch();
    return $c ?: null;
}

function lim_pin(string $colabId, string $pin): array
{
    $c = e_uuid($colabId) ? q('SELECT * FROM lim_colaboradores WHERE id = ? AND ativo = 1', [$colabId])->fetch() : null;
    if (!$c) throw new ErroApi('Escolha o seu nome.', 404);
    if (!$c['pin_hash']) throw new ErroApi('Você ainda não tem PIN. Peça à supervisão.');
    if ($c['bloqueado_ate'] && strtotime($c['bloqueado_ate'] . ' UTC') > time()) {
        throw new ErroApi('PIN bloqueado por excesso de tentativas. Tente de novo em ' . max(1, (int) ceil((strtotime($c['bloqueado_ate'] . ' UTC') - time()) / 60)) . ' min.', 429);
    }
    if (!password_verify($pin, $c['pin_hash'])) {
        $t = (int) $c['tentativas'] + 1;
        $max = lim_cfg_int('pin_tentativas', 5);
        if ($t >= $max) {
            q('UPDATE lim_colaboradores SET tentativas = 0, bloqueado_ate = ? WHERE id = ?', [gmdate('Y-m-d H:i:s', time() + 60 * lim_cfg_int('pin_bloqueio_min', 15)), $c['id']]);
            throw new ErroApi('PIN errado. Bloqueado por ' . lim_cfg_int('pin_bloqueio_min', 15) . ' minutos.', 429);
        }
        q('UPDATE lim_colaboradores SET tentativas = ? WHERE id = ?', [$t, $c['id']]);
        throw new ErroApi('PIN errado. Restam ' . ($max - $t) . ' tentativa(s).');
    }
    q('UPDATE lim_colaboradores SET tentativas = 0, bloqueado_ate = NULL WHERE id = ?', [$c['id']]);
    $corpo = lim_b64(json_encode(['c' => $c['id'], 'u' => CtxLim::$u['id'], 'e' => time() + 3600 * lim_cfg_int('sessao_horas', 12)]));
    return ['token' => $corpo . '.' . lim_b64(hash_hmac('sha256', $corpo, lim_segredo(), true)), 'colab' => ['id' => $c['id'], 'nome' => $c['nome']]];
}

/** Quem está registrando: a colaboradora do PIN (no celular da equipe) ou a própria pessoa logada. */
function lim_autor(): array
{
    if (CtxLim::equipe() && !CtxLim::$colab) throw new ErroApi('Digite o seu PIN para continuar.', 428);
    return ['colaborador_id' => CtxLim::$colab['id'] ?? null, 'usuario_id' => CtxLim::$u['id']];
}

/* ---------- ambientes e quadro do dia ---------- */
function lim_ambientes(bool $todos = false): array
{
    $rows = q('SELECT id, nome, local, horario_limite, obrigatorios, ordem, ativo FROM lim_ambientes' . ($todos ? '' : ' WHERE ativo = 1') . ' ORDER BY ordem, id')->fetchAll();
    $c = lim_cfg();
    return array_map(fn ($a) => [
        'id' => $a['id'], 'nome' => $a['nome'], 'local' => $a['local'], 'ativo' => (bool) $a['ativo'], 'ordem' => (int) $a['ordem'],
        'horario_limite' => $a['horario_limite'] ?: ($c['horario_limite'] ?? '10:00'), 'limite_proprio' => (bool) $a['horario_limite'],
        'obrigatorios' => lim_obrig_amb($a['obrigatorios']), 'obrig_proprio' => (bool) $a['obrigatorios'],
    ], $rows);
}

/** Obrigatórios do banheiro: os marcados no próprio banheiro (só itens ativos) ou os itens com flag de obrigatório. */
function lim_obrig_amb(?string $proprio): array
{
    if (!$proprio) return lim_obrig_padrao();
    $t = lim_proc_todos();
    return array_values(array_filter(lim_lista($proprio), fn ($n) => $t[$n]['ativo']));
}

function lim_exec_linha(array $e): array
{
    return [
        'id' => $e['id'], 'data_ref' => $e['data_ref'], 'ambiente_id' => $e['ambiente_id'], 'colaborador_id' => $e['colaborador_id'], 'usuario_id' => $e['usuario_id'],
        'procedimentos' => lim_lista($e['procedimentos']), 'cumpriu' => (bool) $e['cumpriu'], 'obs' => $e['obs'], 'status' => $e['status'], 'origem' => $e['origem'],
        'validacao' => $e['validacao'], 'validado_por' => $e['validado_por'], 'validado_em' => iso_ts($e['validado_em']), 'motivo' => $e['motivo'],
        'em' => iso_ts($e['criado_em']), 'fotos' => array_column(fotos_de('limpeza', $e['id']), 'id'),
    ];
}

/** Situação de cada ambiente numa data: feito, pendente, atrasado, não feito, dispensado ou sem rotina. */
function lim_quadro(string $data): array
{
    $hoje = lim_hoje();
    $agora = lim_agora();
    $min = (int) $agora->format('H') * 60 + (int) $agora->format('i');
    $tol = lim_cfg_int('tolerancia_min', 15);
    $fecha = lim_min(lim_cfg()['fechamento'] ?? '18:00');
    $operacao = lim_dia_operacao($data);
    $execs = q('SELECT * FROM lim_execucoes WHERE data_ref = ? ORDER BY criado_em', [$data])->fetchAll();
    $disp = q('SELECT ambiente_id, motivo FROM lim_dispensas WHERE data_ref = ?', [$data])->fetchAll(PDO::FETCH_KEY_PAIR);
    $out = [];
    foreach (lim_ambientes() as $a) {
        $es = array_map('lim_exec_linha', array_values(array_filter($execs, fn ($e) => $e['ambiente_id'] === $a['id'])));
        $boas = array_filter($es, fn ($e) => $e['validacao'] !== 'REPROVADA');
        $limite = lim_min($a['horario_limite']);
        if (isset($disp[$a['id']])) $st = 'DISPENSADA';
        elseif ($boas) $st = 'REALIZADA';
        elseif (!$operacao) $st = 'SEM_ROTINA';
        elseif ($data < $hoje) $st = 'NAO_REALIZADA';
        elseif ($data > $hoje) $st = 'PENDENTE';
        elseif ($min >= $fecha) $st = 'NAO_REALIZADA';
        elseif ($min > $limite + $tol) $st = 'ATRASADA';
        else $st = 'PENDENTE';
        $out[] = $a + ['status_dia' => $st, 'refazer' => $es && !$boas, 'dispensa' => $disp[$a['id']] ?? null,
            'lembrete' => $st === 'PENDENTE' && $data === $hoje && $min >= $limite - 30, 'execucoes' => $es];
    }
    return $out;
}

function lim_carregar(): array
{
    $hoje = lim_hoje();
    $colabs = q('SELECT id, nome, ativo, pin_hash IS NOT NULL tem_pin, bloqueado_ate FROM lim_colaboradores ORDER BY nome')->fetchAll();
    $nomes = q("SELECT u.id, u.nome FROM usuarios u JOIN usuario_papeis p ON p.usuario_id = u.id AND p.bu = 'limpeza'")->fetchAll(PDO::FETCH_KEY_PAIR);
    foreach ($colabs as $c) $nomes[$c['id']] = $c['nome'];
    $ret = [
        'eu' => ['id' => CtxLim::$u['id'], 'nome' => CtxLim::$u['nome'], 'papel' => CtxLim::$papel],
        'colab' => CtxLim::$colab,
        'hoje' => $hoje,
        'procedimentos' => array_map(fn ($p) => $p['nome'], lim_proc_todos()),
        'procs' => array_values(array_filter(lim_proc_todos(), fn ($p) => $p['ativo'] || CtxLim::ger())),
        'tipos_problema' => lim_tipos(CtxLim::ger()),
        'prioridades' => prioridades(),
        'config' => array_diff_key(lim_cfg(), ['segredo' => 1, 'obrigatorios' => 1]),
        'colaboradores' => array_map(fn ($c) => CtxLim::ger()
            ? ['id' => $c['id'], 'nome' => $c['nome'], 'ativo' => (bool) $c['ativo'], 'tem_pin' => (bool) $c['tem_pin'], 'bloqueado' => $c['bloqueado_ate'] && strtotime($c['bloqueado_ate'] . ' UTC') > time()]
            : ['id' => $c['id'], 'nome' => $c['nome']], array_values(array_filter($colabs, fn ($c) => $c['ativo'] || CtxLim::ger()))),
        'nomes' => $nomes,
        'ambientes' => lim_quadro($hoje),
    ];
    if (CtxLim::ger()) $ret['todos_ambientes'] = lim_ambientes(true);
    if (CtxLim::sup()) {
        $ret['para_validar'] = (int) q("SELECT COUNT(*) FROM lim_execucoes WHERE validacao = 'PENDENTE'")->fetchColumn();
        $ret['ocorrencias_abertas'] = (int) q("SELECT COUNT(*) FROM lim_ocorrencias WHERE status = 'ABERTA'")->fetchColumn();
        $ret['comprar'] = (int) q("SELECT COUNT(*) FROM est_produtos WHERE bu = 'limpeza' AND ativo = 1 AND estoque <= minimo")->fetchColumn();
    }
    if (CtxLim::ger()) $ret['produtos'] = est_produtos('limpeza', true);
    return $ret;
}

function lim_amb(string $id): array
{
    $a = q('SELECT * FROM lim_ambientes WHERE id = ?', [$id])->fetch();
    if (!$a) throw new ErroApi('Ambiente não encontrado.', 404);
    return $a;
}

function lim_chave_ok(array $a, string $k): bool
{
    return $a['qr_chave'] !== null && $a['qr_chave'] !== '' && hash_equals($a['qr_chave'], $k);
}

/** Tela aberta pelo QR: confere a chave e devolve como está o ambiente hoje. */
function lim_ambiente_qr(string $id, string $k): array
{
    $a = lim_amb($id);
    if (!$a['ativo']) throw new ErroApi('Este ambiente está desativado.');
    if (!lim_chave_ok($a, $k)) throw new ErroApi('QR Code inválido ou antigo. Avise a supervisão para imprimir o novo.', 403);
    $q = array_values(array_filter(lim_quadro(lim_hoje()), fn ($x) => $x['id'] === $id));
    return ['ambiente' => $q[0] ?? null];
}

function lim_procs(mixed $v): array
{
    $t = lim_proc_todos();
    $l = array_values(array_unique(array_filter(array_map('intval', (array) $v), fn ($n) => isset($t[$n]) && $t[$n]['ativo'])));
    sort($l);
    if (!$l) throw new ErroApi('Marque o que foi feito.');
    return $l;
}

/** 1.1: só bloqueia quando falta item obrigatório; a mensagem diz exatamente quais. */
function lim_exigir_obrigatorios(array $obrig, array $procs): void
{
    $falta = array_diff($obrig, $procs);
    if (!$falta) return;
    $t = lim_proc_todos();
    $nomes = array_map(fn ($n) => $t[$n]['nome'], array_values($falta));
    throw new ErroApi((count($nomes) === 1 ? 'Falta marcar o item obrigatório: ' : 'Faltam itens obrigatórios: ') . implode(', ', $nomes) . '.');
}

/** Baixa automática: cada item marcado que tem produto vinculado debita a quantidade configurada. */
function lim_baixar(array $procs, string $ambId, string $execId, array $autor): void
{
    $t = lim_proc_todos();
    auditar_origem('automatico');
    try {
        foreach ($procs as $n) {
            $p = $t[$n] ?? null;
            if (!$p || !$p['produto_id'] || $p['qtd'] <= 0) continue;
            est_mover('limpeza', $p['produto_id'], 'BAIXA_AUTO', $p['qtd'], 'Checklist: ' . $p['nome'],
                ['usuario_id' => $autor['usuario_id'], 'colaborador_id' => $autor['colaborador_id'], 'ambiente_id' => $ambId, 'ref' => $execId]);
        }
    } finally { auditar_origem('tela'); }
}

function lim_registrar(array $d): array
{
    $autor = lim_autor();
    $a = lim_amb((string) ($d['ambiente_id'] ?? ''));
    if (!$a['ativo']) throw new ErroApi('Este ambiente está desativado.');
    if (!lim_chave_ok($a, (string) ($d['k'] ?? ''))) throw new ErroApi('QR Code inválido ou antigo. Avise a supervisão.', 403);
    $procs = lim_procs($d['procedimentos'] ?? []);
    $fotos = array_values(array_filter((array) ($d['fotos'] ?? []), 'is_string'));
    $fmin = lim_cfg_int('fotos_min', 1); $fmax = lim_cfg_int('fotos_max', 3);
    if (count($fotos) < $fmin) throw new ErroApi($fmin === 1 ? 'Tire a foto do banheiro limpo (sem pessoas).' : "Tire pelo menos $fmin fotos.");
    if (count($fotos) > $fmax) throw new ErroApi("No máximo $fmax fotos.");
    $amb = array_values(array_filter(lim_ambientes(), fn ($x) => $x['id'] === $a['id']))[0];
    lim_exigir_obrigatorios($amb['obrigatorios'], $procs);
    $hoje = lim_hoje();
    $agora = lim_agora();
    $min = (int) $agora->format('H') * 60 + (int) $agora->format('i');
    $ja = (int) q("SELECT COUNT(*) FROM lim_execucoes WHERE data_ref = ? AND ambiente_id = ? AND validacao <> 'REPROVADA'", [$hoje, $a['id']])->fetchColumn();
    $status = $ja ? 'EXTRA' : ($min <= lim_min($amb['horario_limite']) + lim_cfg_int('tolerancia_min', 15) ? 'NO_PRAZO' : 'ATRASADA');
    $id = uuid();
    pdo()->beginTransaction();
    try {
        q('INSERT INTO lim_execucoes (id, data_ref, ambiente_id, colaborador_id, usuario_id, procedimentos, cumpriu, obs, status, origem, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [
            $id, $hoje, $a['id'], $autor['colaborador_id'], $autor['usuario_id'], implode(',', $procs), (int) !array_diff($amb['obrigatorios'], $procs),
            mb_substr(trim((string) ($d['obs'] ?? '')), 0, 500) ?: null, $status, 'QR', agora_sql()]);
        foreach ($fotos as $f) salvar_foto($f, 'limpeza', $id, 'execucao', CtxLim::$u['id']);
        lim_baixar($procs, $a['id'], $id, $autor);
        pdo()->commit();
    } catch (Throwable $e) {
        pdo()->rollBack();
        apagar_fotos_de('limpeza', $id);
        throw $e;
    }
    return ['execucao' => lim_exec_linha(q('SELECT * FROM lim_execucoes WHERE id = ?', [$id])->fetch())];
}

/* ---------- supervisão ---------- */
function lim_execucoes(array $d): array
{
    $w = []; $a = [];
    if (!empty($d['de'])) { $w[] = 'data_ref >= ?'; $a[] = lim_data((string) $d['de']); }
    if (!empty($d['ate'])) { $w[] = 'data_ref <= ?'; $a[] = lim_data((string) $d['ate']); }
    if (!empty($d['ambiente_id'])) { $w[] = 'ambiente_id = ?'; $a[] = (string) $d['ambiente_id']; }
    if (!empty($d['validacao']) && in_array($d['validacao'], ['PENDENTE', 'VALIDADA', 'REPROVADA'], true)) { $w[] = 'validacao = ?'; $a[] = $d['validacao']; }
    $sql = 'SELECT * FROM lim_execucoes' . ($w ? ' WHERE ' . implode(' AND ', $w) : '') . ' ORDER BY criado_em DESC LIMIT 500';
    return ['execucoes' => array_map('lim_exec_linha', q($sql, $a)->fetchAll())];
}

function lim_execucao(string $id): array
{
    $e = e_uuid($id) ? q('SELECT * FROM lim_execucoes WHERE id = ?', [$id])->fetch() : null;
    if (!$e) throw new ErroApi('Registro não encontrado.', 404);
    return $e;
}

function lim_validar(string $id, bool $ok, string $motivo): array
{
    $e = lim_execucao($id);
    if (!$ok && $motivo === '') throw new ErroApi('Diga o motivo para reprovar (vira retrabalho).');
    q('UPDATE lim_execucoes SET validacao = ?, validado_por = ?, validado_em = ?, motivo = ? WHERE id = ?',
        [$ok ? 'VALIDADA' : 'REPROVADA', CtxLim::$u['id'], agora_sql(), $ok ? null : mb_substr($motivo, 0, 300), $id]);
    auditar('limpeza', 'lim_execucoes', $id, 'validacao', CtxLim::$u['id'], ['validacao' => $e['validacao']], ['validacao' => $ok ? 'VALIDADA' : 'REPROVADA'], $ok ? null : $motivo);
    return ['execucao' => lim_exec_linha(lim_execucao($id))];
}

function lim_dispensar(string $data, string $amb, string $motivo): array
{
    if ($motivo === '') throw new ErroApi('Diga o motivo (ex.: banheiro interditado, feriado).');
    $ids = $amb === 'TODOS' ? array_column(lim_ambientes(), 'id') : [lim_amb($amb)['id']];
    foreach ($ids as $i) {
        q('INSERT INTO lim_dispensas (data_ref, ambiente_id, motivo, por, em) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE motivo = VALUES(motivo), por = VALUES(por), em = VALUES(em)',
            [$data, $i, mb_substr($motivo, 0, 200), CtxLim::$u['id'], agora_sql()]);
        auditar('limpeza', 'lim_dispensas', "$data/$i", 'insert', CtxLim::$u['id'], null, null, $motivo);
    }
    return ['data' => $data, 'ambientes' => lim_quadro($data)];
}

function lim_desfazer_dispensa(string $data, string $amb): array
{
    q('DELETE FROM lim_dispensas WHERE data_ref = ? AND ambiente_id = ?', [$data, $amb]);
    auditar('limpeza', 'lim_dispensas', "$data/$amb", 'delete', CtxLim::$u['id'], null, null);
    return ['data' => $data, 'ambientes' => lim_quadro($data)];
}

/** Lançamento da folha de contingência (sem QR): só supervisão, motivo obrigatório, foto opcional. */
function lim_retroativo(array $d): array
{
    $data = lim_data((string) ($d['data'] ?? ''));
    if ($data > lim_hoje()) throw new ErroApi('Não dá para lançar no futuro.');
    $a = lim_amb((string) ($d['ambiente_id'] ?? ''));
    $procs = lim_procs($d['procedimentos'] ?? []);
    $motivo = trim((string) ($d['motivo'] ?? ''));
    if ($motivo === '') throw new ErroApi('Diga o motivo do lançamento sem QR (ex.: sem internet, folha de papel).');
    $colab = (string) ($d['colaborador_id'] ?? '');
    if ($colab !== '' && !q('SELECT 1 FROM lim_colaboradores WHERE id = ?', [$colab])->fetchColumn()) throw new ErroApi('Colaboradora não encontrada.');
    $amb = array_values(array_filter(lim_ambientes(true), fn ($x) => $x['id'] === $a['id']))[0];
    $id = uuid();
    q('INSERT INTO lim_execucoes (id, data_ref, ambiente_id, colaborador_id, usuario_id, procedimentos, cumpriu, obs, status, origem, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [
        $id, $data, $a['id'], $colab ?: null, CtxLim::$u['id'], implode(',', $procs), (int) !array_diff($amb['obrigatorios'], $procs),
        mb_substr($motivo, 0, 500), 'RETROATIVA', 'MANUAL', agora_sql()]);
    foreach (array_slice(array_values(array_filter((array) ($d['fotos'] ?? []), 'is_string')), 0, 3) as $f) salvar_foto($f, 'limpeza', $id, 'execucao', CtxLim::$u['id']);
    lim_baixar($procs, $a['id'], $id, ['usuario_id' => CtxLim::$u['id'], 'colaborador_id' => $colab ?: null]);
    auditar('limpeza', 'lim_execucoes', $id, 'insert', CtxLim::$u['id'], null, ['data' => $data, 'ambiente' => $a['id'], 'procedimentos' => $procs], $motivo);
    return ['data' => $data, 'ambientes' => lim_quadro($data)];
}

/* ---------- ocorrências ---------- */
function lim_tipos(bool $todos = false): array
{
    return array_map(fn ($t) => ['id' => $t['id'], 'nome' => $t['nome'], 'gera_tarefa_manutencao' => (bool) $t['gera_tarefa_manutencao'], 'ativo' => (bool) $t['ativo'], 'ordem' => (int) $t['ordem']],
        q('SELECT * FROM lim_tipos_problema' . ($todos ? '' : ' WHERE ativo = 1') . ' ORDER BY ordem, nome')->fetchAll());
}

function lim_ocorrencia(array $d): array
{
    $autor = lim_autor();
    $a = lim_amb((string) ($d['ambiente_id'] ?? ''));
    $tipo = q('SELECT * FROM lim_tipos_problema WHERE id = ? AND ativo = 1', [(string) ($d['tipo'] ?? '')])->fetch();
    if (!$tipo) throw new ErroApi('Escolha o tipo do problema.');
    $prio = isset($d['prioridade']) ? max(0, min(3, (int) $d['prioridade'])) : (['BAIXA' => 0, 'MEDIA' => 1, 'ALTA' => 2][$d['gravidade'] ?? ''] ?? 1);
    $grav = $prio >= 2 ? 'ALTA' : ($prio === 1 ? 'MEDIA' : 'BAIXA');
    $desc = mb_substr(trim((string) ($d['descricao'] ?? '')), 0, 500);
    if ($desc === '') throw new ErroApi('Conte o que aconteceu.');
    $foto = is_string($d['foto'] ?? null) && $d['foto'] !== '' ? $d['foto'] : null;
    $id = uuid();
    $quem = CtxLim::$colab['nome'] ?? CtxLim::$u['nome'];
    pdo()->beginTransaction();
    try {
        q('INSERT INTO lim_ocorrencias (id, ambiente_id, colaborador_id, usuario_id, tipo, gravidade, prioridade, descricao, criado_em) VALUES (?,?,?,?,?,?,?,?,?)',
            [$id, $a['id'], $autor['colaborador_id'], $autor['usuario_id'], $tipo['id'], $grav, $prio, $desc, agora_sql()]);
        if ($foto) salvar_foto($foto, 'limpeza', $id, 'ocorrencia', CtxLim::$u['id']);
        $tarefa = null;
        if ($tipo['gera_tarefa_manutencao']) {
            $tarefa = evento_problema_reportado(['id' => $id, 'descricao' => $desc, 'prioridade' => $prio], $tipo['nome'], $a['nome'], $a['local'], $foto, $quem, CtxLim::$u['id']);
            q('UPDATE lim_ocorrencias SET man_tarefa_id = ? WHERE id = ?', [$tarefa, $id]);
        }
        pdo()->commit();
    } catch (Throwable $e) {
        pdo()->rollBack();
        apagar_fotos_de('limpeza', $id);
        throw $e;
    }
    alertar('problema_limpeza', 'Problema na limpeza: ' . $tipo['nome'] . ' · ' . $a['nome'], "$quem reportou:\n$desc" . ($tarefa ? "\n\nTarefa criada na Manutenção." : ''));
    return ['ok' => true, 'id' => $id, 'man_tarefa_id' => $tarefa];
}

function lim_ocorrencias(): array
{
    $w = CtxLim::sup() ? '' : " WHERE o.status = 'ABERTA'";
    $rows = q("SELECT o.*, t.status tarefa_status, tp.nome tipo_nome FROM lim_ocorrencias o LEFT JOIN man_tarefas t ON t.id = o.man_tarefa_id
        LEFT JOIN lim_tipos_problema tp ON tp.id = o.tipo$w ORDER BY o.status = 'RESOLVIDA', o.prioridade DESC, o.criado_em DESC LIMIT 300")->fetchAll();
    return ['ocorrencias' => array_map(fn ($o) => [
        'id' => $o['id'], 'ambiente_id' => $o['ambiente_id'], 'colaborador_id' => $o['colaborador_id'], 'usuario_id' => $o['usuario_id'], 'tipo' => $o['tipo'],
        'tipo_nome' => $o['tipo_nome'] ?? $o['tipo'], 'prioridade' => (int) $o['prioridade'], 'gravidade' => $o['gravidade'], 'descricao' => $o['descricao'], 'status' => $o['status'],
        'man_tarefa_id' => $o['man_tarefa_id'], 'tarefa_status' => $o['tarefa_status'], 'resolvido_por' => $o['resolvido_por'],
        'resolvido_em' => iso_ts($o['resolvido_em']), 'em' => iso_ts($o['criado_em']), 'fotos' => array_column(fotos_de('limpeza', $o['id']), 'id'),
    ], $rows)];
}

function lim_ocorrencia_resolver(string $id): array
{
    $o = e_uuid($id) ? q('SELECT * FROM lim_ocorrencias WHERE id = ?', [$id])->fetch() : null;
    if (!$o) throw new ErroApi('Ocorrência não encontrada.', 404);
    if ($o['man_tarefa_id'] && q("SELECT 1 FROM man_tarefas WHERE id = ? AND status NOT IN ('feito','aprovado')", [$o['man_tarefa_id']])->fetchColumn())
        throw new ErroApi('Este problema fecha sozinho quando a Manutenção concluir a tarefa.');
    q("UPDATE lim_ocorrencias SET status = 'RESOLVIDA', resolvido_por = ?, resolvido_em = ? WHERE id = ?", [CtxLim::$u['id'], agora_sql(), $id]);
    auditar('limpeza', 'lim_ocorrencias', $id, 'status', CtxLim::$u['id'], ['status' => $o['status']], ['status' => 'RESOLVIDA']);
    return lim_ocorrencias();
}

/* ---------- checklist, tipos de problema e estoque (gestão) ---------- */
function lim_proc_salvar(array $d): array
{
    $nome = mb_substr(trim((string) ($d['nome'] ?? '')), 0, 80);
    if ($nome === '') throw new ErroApi('Escreva o nome do item.');
    $prod = (int) ($d['produto_id'] ?? 0) ?: null;
    if ($prod) est_produto($prod, 'limpeza');
    $qtd = $prod ? max(0, est_num($d['qtd'] ?? 1)) : 0;
    if ($prod && $qtd <= 0) throw new ErroApi('Diga quanto do produto sai a cada vez.');
    $c = ['nome' => $nome, 'obrigatorio' => (int) !empty($d['obrigatorio']), 'produto_id' => $prod, 'qtd' => $qtd, 'ativo' => array_key_exists('ativo', $d) ? (int) !empty($d['ativo']) : 1];
    $id = (int) ($d['id'] ?? 0);
    if ($id) {
        $antes = q('SELECT * FROM lim_procedimentos WHERE id = ?', [$id])->fetch();
        if (!$antes) throw new ErroApi('Item não encontrado.', 404);
        q('UPDATE lim_procedimentos SET nome=?, obrigatorio=?, produto_id=?, qtd=?, ativo=? WHERE id=?', [...array_values($c), $id]);
        auditar('limpeza', 'lim_procedimentos', (string) $id, 'editar', CtxLim::$u['id'], array_intersect_key($antes, $c), $c);
    } else {
        q('INSERT INTO lim_procedimentos (nome, obrigatorio, produto_id, qtd, ativo, ordem) VALUES (?,?,?,?,?,?)', [...array_values($c), 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM lim_procedimentos')->fetchColumn()]);
        auditar('limpeza', 'lim_procedimentos', (string) pdo()->lastInsertId(), 'criar', CtxLim::$u['id'], null, $c);
    }
    lim_proc_todos(true);
    if (!lim_obrig_padrao()) throw new ErroApi('Deixe pelo menos um item obrigatório.');
    return lim_carregar();
}

function lim_tipo_salvar(array $d): array
{
    $nome = mb_substr(trim((string) ($d['nome'] ?? '')), 0, 60);
    if ($nome === '') throw new ErroApi('Escreva o nome do tipo de problema.');
    $c = ['nome' => $nome, 'gera_tarefa_manutencao' => (int) !empty($d['gera_tarefa_manutencao']), 'ativo' => array_key_exists('ativo', $d) ? (int) !empty($d['ativo']) : 1];
    $id = (string) ($d['id'] ?? '');
    if ($id !== '') {
        $antes = q('SELECT * FROM lim_tipos_problema WHERE id = ?', [$id])->fetch();
        if (!$antes) throw new ErroApi('Tipo não encontrado.', 404);
        q('UPDATE lim_tipos_problema SET nome=?, gera_tarefa_manutencao=?, ativo=? WHERE id=?', [...array_values($c), $id]);
        auditar('limpeza', 'lim_tipos_problema', $id, 'editar', CtxLim::$u['id'], array_intersect_key($antes, $c), $c);
    } else {
        $n = 1;
        while (q('SELECT 1 FROM lim_tipos_problema WHERE id = ?', ['T' . $n])->fetchColumn()) $n++;
        q('INSERT INTO lim_tipos_problema (id, nome, gera_tarefa_manutencao, ativo, ordem) VALUES (?,?,?,?,?)', ['T' . $n, ...array_values($c), 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM lim_tipos_problema')->fetchColumn()]);
        auditar('limpeza', 'lim_tipos_problema', 'T' . $n, 'criar', CtxLim::$u['id'], null, $c);
    }
    return lim_carregar();
}

/** Reordenar itens do checklist ou tipos de problema: ids na nova ordem. */
function lim_ordem(string $lista, array $ids): array
{
    $tab = ['procs' => 'lim_procedimentos', 'tipos' => 'lim_tipos_problema'][$lista] ?? throw new ErroApi('Lista inválida.');
    foreach (array_values($ids) as $i => $id) q("UPDATE $tab SET ordem = ? WHERE id = ?", [$i + 1, (string) $id]);
    auditar('limpeza', $tab, null, 'ordem', CtxLim::$u['id'], null, array_values($ids));
    lim_proc_todos(true);
    return lim_carregar();
}

function lim_estoque(): array
{
    return ['produtos' => est_produtos('limpeza', true), 'compras' => est_compras('limpeza'), 'tipos_mov' => EST_TIPOS, 'unidades' => EST_UNIDADES];
}

/** Lançamento manual: entrada, saída (uso), ajuste (contagem) ou perda. Baixa automática só pelo checklist. */
function lim_mov(array $d): array
{
    $tipo = (string) ($d['tipo'] ?? '');
    if ($tipo === 'BAIXA_AUTO') throw new ErroApi('A baixa automática vem do checklist.');
    $amb = (string) ($d['ambiente_id'] ?? '');
    if ($amb !== '') lim_amb($amb);
    est_mover('limpeza', (int) ($d['produto_id'] ?? 0), $tipo, est_num($d['qtd'] ?? 0), (string) ($d['motivo'] ?? ''),
        ['usuario_id' => CtxLim::$u['id'], 'colaborador_id' => CtxLim::$colab['id'] ?? null, 'ambiente_id' => $amb ?: null]);
    return lim_estoque();
}

/* ---------- cadastros (gestão) ---------- */
function lim_hhmm(mixed $v, bool $nulo = true): ?string
{
    $v = trim((string) $v);
    if ($v === '' && $nulo) return null;
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v)) throw new ErroApi('Horário inválido (use HH:MM).');
    return $v;
}

function lim_ambiente_salvar(array $d): array
{
    $nome = mb_substr(trim((string) ($d['nome'] ?? '')), 0, 80);
    if ($nome === '') throw new ErroApi('Dê um nome ao ambiente.');
    $obr = $d['obrigatorios'] ?? null;
    $campos = [
        'nome' => $nome, 'local' => mb_substr(trim((string) ($d['local'] ?? '')), 0, 120) ?: null,
        'horario_limite' => lim_hhmm($d['horario_limite'] ?? ''),
        'obrigatorios' => $obr === null || $obr === '' ? null : implode(',', lim_lista(is_array($obr) ? implode(',', $obr) : (string) $obr)),
        'ativo' => array_key_exists('ativo', $d) ? (int) !empty($d['ativo']) : 1, 'ordem' => (int) ($d['ordem'] ?? 0),
    ];
    $id = (string) ($d['id'] ?? '');
    if ($id === '' || !q('SELECT 1 FROM lim_ambientes WHERE id = ?', [$id])->fetchColumn()) {
        if ($id === '') {
            $n = 1;
            while (q('SELECT 1 FROM lim_ambientes WHERE id = ?', [sprintf('AMB%02d', $n)])->fetchColumn()) $n++;
            $id = sprintf('AMB%02d', $n);
        } elseif (!preg_match('/^[A-Z0-9]{3,10}$/', $id)) throw new ErroApi('Código inválido (letras maiúsculas e números, ex.: BAN07).');
        if (!$campos['ordem']) $campos['ordem'] = 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM lim_ambientes')->fetchColumn();
        q('INSERT INTO lim_ambientes (id, nome, local, horario_limite, obrigatorios, ordem, ativo) VALUES (?,?,?,?,?,?,?)',
            [$id, $campos['nome'], $campos['local'], $campos['horario_limite'], $campos['obrigatorios'], $campos['ordem'], $campos['ativo']]);
        auditar('limpeza', 'lim_ambientes', $id, 'insert', CtxLim::$u['id'], null, $campos);
    } else {
        $antes = lim_amb($id);
        if (!$campos['ordem']) $campos['ordem'] = (int) $antes['ordem'];
        q('UPDATE lim_ambientes SET nome=?, local=?, horario_limite=?, obrigatorios=?, ordem=?, ativo=? WHERE id=?',
            [$campos['nome'], $campos['local'], $campos['horario_limite'], $campos['obrigatorios'], $campos['ordem'], $campos['ativo'], $id]);
        auditar('limpeza', 'lim_ambientes', $id, 'update', CtxLim::$u['id'], array_intersect_key($antes, $campos), $campos);
    }
    return lim_carregar();
}

/** QRs para imprimir: a chave de cada ambiente nasce aqui (aleatória, guardada só no banco). */
function lim_qr(): array
{
    foreach (q("SELECT id FROM lim_ambientes WHERE qr_chave IS NULL OR qr_chave = ''")->fetchAll(PDO::FETCH_COLUMN) as $id) {
        q('UPDATE lim_ambientes SET qr_chave = ? WHERE id = ?', [lim_b64(random_bytes(9)), $id]);
    }
    $base = rtrim((string) cfg('url_base', 'https://novameta.app'), '/');
    return ['qrs' => array_map(fn ($a) => ['id' => $a['id'], 'nome' => $a['nome'], 'local' => $a['local'], 'ativo' => (bool) $a['ativo'],
        'url' => $base . '/limpeza/?amb=' . rawurlencode($a['id']) . '&k=' . rawurlencode($a['qr_chave'])],
        q('SELECT * FROM lim_ambientes ORDER BY ordem, id')->fetchAll())];
}

function lim_qr_regenerar(string $id): array
{
    lim_amb($id);
    q('UPDATE lim_ambientes SET qr_chave = ? WHERE id = ?', [lim_b64(random_bytes(9)), $id]);
    auditar('limpeza', 'lim_ambientes', $id, 'qr_regenerar', CtxLim::$u['id'], null, null, 'QR antigo deixa de valer');
    return lim_qr();
}

function lim_colab_salvar(array $d): array
{
    $nome = mb_substr(trim((string) ($d['nome'] ?? '')), 0, 80);
    if ($nome === '') throw new ErroApi('Escreva o nome.');
    $pin = trim((string) ($d['pin'] ?? ''));
    if ($pin !== '' && !preg_match('/^\d{4,6}$/', $pin)) throw new ErroApi('O PIN tem de 4 a 6 números.');
    $id = (string) ($d['id'] ?? '');
    $ativo = array_key_exists('ativo', $d) ? (int) !empty($d['ativo']) : 1;
    if ($id === '') {
        if ($pin === '') throw new ErroApi('Defina o PIN (4 a 6 números).');
        $id = uuid();
        q('INSERT INTO lim_colaboradores (id, nome, pin_hash, ativo, criado_em) VALUES (?,?,?,?,?)', [$id, $nome, password_hash($pin, PASSWORD_DEFAULT), $ativo, agora_sql()]);
        auditar('limpeza', 'lim_colaboradores', $id, 'insert', CtxLim::$u['id'], null, ['nome' => $nome]);
    } else {
        if (!e_uuid($id) || !q('SELECT 1 FROM lim_colaboradores WHERE id = ?', [$id])->fetchColumn()) throw new ErroApi('Colaboradora não encontrada.', 404);
        q('UPDATE lim_colaboradores SET nome = ?, ativo = ? WHERE id = ?', [$nome, $ativo, $id]);
        if ($pin !== '') q('UPDATE lim_colaboradores SET pin_hash = ?, tentativas = 0, bloqueado_ate = NULL WHERE id = ?', [password_hash($pin, PASSWORD_DEFAULT), $id]);
        auditar('limpeza', 'lim_colaboradores', $id, 'update', CtxLim::$u['id'], null, ['nome' => $nome, 'ativo' => $ativo, 'pin_trocado' => $pin !== '']);
    }
    return lim_carregar();
}

function lim_config_salvar(array $d): array
{
    $v = [
        'horario_limite' => lim_hhmm($d['horario_limite'] ?? '', false),
        'fechamento' => lim_hhmm($d['fechamento'] ?? '', false),
        'tolerancia_min' => (string) max(0, min(240, (int) ($d['tolerancia_min'] ?? 15))),
        'dias_operacao' => implode(',', array_values(array_filter(array_map('intval', (array) ($d['dias_operacao'] ?? [])), fn ($n) => $n >= 1 && $n <= 7))),
        'fotos_min' => (string) max(1, min(3, (int) ($d['fotos_min'] ?? 1))),
        'fotos_max' => (string) max(1, min(6, (int) ($d['fotos_max'] ?? 3))),
    ];
    if ($v['dias_operacao'] === '') throw new ErroApi('Escolha ao menos um dia de rotina.');
    if ((int) $v['fotos_max'] < (int) $v['fotos_min']) throw new ErroApi('Máximo de fotos menor que o mínimo.');
    $antes = lim_cfg();
    foreach ($v as $k => $x) q('INSERT INTO lim_config (chave, valor) VALUES (?,?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)', [$k, $x]);
    auditar('limpeza', 'lim_config', null, 'update', CtxLim::$u['id'], array_intersect_key($antes, $v), $v);
    return ['ok' => true];
}
