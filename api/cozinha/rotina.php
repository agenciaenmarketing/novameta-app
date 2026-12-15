<?php
// Cozinha: check-in diário (abertura/fechamento, itens editáveis), Manual da Cozinha com "lido e entendido", favoritos e configurações.
declare(strict_types=1);

const COZ_MANUAL_PADRAO = <<<'MD'
# Manual da Cozinha — Rotina e lançamentos no sistema

## 1. Todo dia, ao chegar (check-in de abertura)
1. Entre no portal com seu PIN e abra "Cozinha › Check-in".
2. Anote a temperatura da geladeira (ideal até 5 °C) e do freezer (−18 °C ou menos).
3. Veja o alerta "Vencendo/Vencidos". Separe e retire o que venceu; registre como "Perda/vencido".
4. Higienize bancadas e marque no check-in.

## 2. Quando chegar mercadoria
1. Confira a mercadoria com a nota fiscal (quantidade, produto, validade, embalagem).
2. Lance a NF: envie o PDF ou a planilha padrão em "Cozinha › Notas fiscais".
3. Guarde seguindo o PVPS: o que vence antes fica na frente.

## 3. Sempre que usar um produto
1. Abra "Cozinha › Usei", busque o produto, informe a quantidade e confirme.
2. Lance na hora, não deixe para o fim do dia.

## 4. Ao final do dia (check-in de fechamento)
1. Confira se todo consumo do dia foi lançado.
2. Registre sobras e descartes com motivo.
3. Veja a lista "Precisa comprar" e avise a gestão se algo zerou.

## 5. Regras de ouro
- **Não lançou = não aconteceu.** O estoque do sistema tem que bater com a prateleira.
- **Toda perda tem motivo.**
- **Dúvida? Fale com a gestão antes de improvisar.**
MD;

function coz_cfg(): array
{
    return [
        'dias_validade' => (int) (config_geral('coz_dias_validade') ?: cfg('cozinha_dias_validade', 7)),
        'checkin_abertura_ate' => config_geral('coz_checkin_abertura_ate', '09:00'),
        'checkin_fechamento_ate' => config_geral('coz_checkin_fechamento_ate', '17:00'),
    ];
}

function coz_config_salvar(array $d): array
{
    $dias = (int) ($d['dias_validade'] ?? 7);
    if ($dias < 1 || $dias > 90) throw new ErroApi('Dias de aviso de validade: entre 1 e 90.');
    foreach (['checkin_abertura_ate', 'checkin_fechamento_ate'] as $k)
        if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string) ($d[$k] ?? ''))) throw new ErroApi('Horário inválido (use HH:MM).');
    $antes = coz_cfg();
    config_geral_set('coz_dias_validade', (string) $dias);
    config_geral_set('coz_checkin_abertura_ate', $d['checkin_abertura_ate']);
    config_geral_set('coz_checkin_fechamento_ate', $d['checkin_fechamento_ate']);
    auditar('cozinha', 'config_geral', 'cozinha', 'update', CtxCoz::$u['id'], $antes, coz_cfg());
    return [];
}

function coz_favorito(string $id, bool $fav): array
{
    coz_item($id);
    q('UPDATE coz_itens SET favorito = ? WHERE id = ?', [(int) $fav, $id]);
    return [];
}

/* ---------- check-in ---------- */

function coz_checkin_itens(bool $todos = false): array
{
    $r = q('SELECT * FROM coz_checkin_itens' . ($todos ? '' : ' WHERE ativo = 1') . ' ORDER BY momento, ordem, id')->fetchAll();
    foreach ($r as &$i) {
        $i['id'] = (int) $i['id']; $i['ordem'] = (int) $i['ordem']; $i['obrigatorio'] = (bool) $i['obrigatorio']; $i['ativo'] = (bool) $i['ativo'];
        foreach (['minimo', 'maximo'] as $k) $i[$k] = $i[$k] === null ? null : (float) $i[$k];
    }
    return $r;
}

/** Situação do check-in de hoje: {abertura: {por, em, fora_faixa} | null, fechamento: ...}. */
function coz_checkin_hoje(): array
{
    $r = ['abertura' => null, 'fechamento' => null];
    foreach (q('SELECT c.momento, c.em, c.fora_faixa, u.nome FROM coz_checkins c LEFT JOIN usuarios u ON u.id = c.usuario_id WHERE c.data = ?', [coz_hoje()])->fetchAll() as $c)
        $r[$c['momento']] = ['por' => $c['nome'], 'em' => iso_ts($c['em']), 'fora_faixa' => (bool) $c['fora_faixa']];
    return $r;
}

function coz_checkin_salvar(array $d): array
{
    $momento = ($d['momento'] ?? '') === 'fechamento' ? 'fechamento' : 'abertura';
    $resp = (array) ($d['respostas'] ?? []);
    $fotos = (array) ($d['fotos'] ?? []);
    $itens = array_values(array_filter(coz_checkin_itens(), fn ($i) => $i['momento'] === $momento));
    $falta = []; $foraFaixa = false; $out = [];
    foreach ($itens as $i) {
        $v = $resp[$i['id']] ?? $resp[(string) $i['id']] ?? null;
        if ($i['tipo'] === 'check') { $ok = $v === true || $v === 1 || $v === '1'; $out[$i['id']] = ['texto' => $i['texto'], 'tipo' => 'check', 'valor' => $ok]; if (!$ok && $i['obrigatorio']) $falta[] = $i['texto']; }
        elseif ($i['tipo'] === 'numero') {
            $n = coz_num($v);
            if ($n === null) { if ($i['obrigatorio']) $falta[] = $i['texto']; $out[$i['id']] = ['texto' => $i['texto'], 'tipo' => 'numero', 'valor' => null]; continue; }
            $fora = ($i['minimo'] !== null && $n < $i['minimo']) || ($i['maximo'] !== null && $n > $i['maximo']);
            $foraFaixa = $foraFaixa || $fora;
            $out[$i['id']] = ['texto' => $i['texto'], 'tipo' => 'numero', 'valor' => $n, 'unidade' => $i['unidade'], 'fora_faixa' => $fora];
        } else {
            $f = $fotos[$i['id']] ?? $fotos[(string) $i['id']] ?? '';
            if ($f === '' && $i['obrigatorio']) $falta[] = $i['texto'];
            $out[$i['id']] = ['texto' => $i['texto'], 'tipo' => 'foto', 'valor' => $f !== '' ? '__foto' : null];
        }
    }
    if ($falta) throw new ErroApi((count($falta) === 1 ? 'Falta o item obrigatório: ' : 'Faltam itens obrigatórios: ') . implode(', ', $falta) . '.');
    $obs = mb_substr(trim((string) ($d['obs'] ?? '')), 0, 500) ?: null;
    if ($foraFaixa && !$obs) throw new ErroApi('Temperatura fora da faixa: diga na observação o que foi feito (ex.: avisei a gestão, ajustei o termostato).');
    $hoje = coz_hoje();
    pdo()->beginTransaction();
    try {
        $ant = q('SELECT id, respostas FROM coz_checkins WHERE data = ? AND momento = ? FOR UPDATE', [$hoje, $momento])->fetch();
        $id = $ant ? $ant['id'] : uuid();
        foreach ($out as $iid => &$o) if ($o['valor'] === '__foto') { apagar_fotos_de('cozinha', 'CK' . $id . '-' . $iid); $o['valor'] = salvar_foto((string) ($fotos[$iid] ?? $fotos[(string) $iid]), 'cozinha', 'CK' . $id . '-' . $iid, 'checkin', CtxCoz::$u['id']); }
        unset($o);
        $json = json_encode($out, JSON_UNESCAPED_UNICODE);
        if ($ant) q('UPDATE coz_checkins SET respostas = ?, fora_faixa = ?, obs = ?, usuario_id = ?, em = ? WHERE id = ?', [$json, (int) $foraFaixa, $obs, CtxCoz::$u['id'], agora_sql(), $id]);
        else q('INSERT INTO coz_checkins (id, data, momento, respostas, fora_faixa, obs, usuario_id, em) VALUES (?,?,?,?,?,?,?,?)', [$id, $hoje, $momento, $json, (int) $foraFaixa, $obs, CtxCoz::$u['id'], agora_sql()]);
        auditar('cozinha', 'coz_checkins', $id, $ant ? 'update' : 'insert', CtxCoz::$u['id'], $ant ? json_decode($ant['respostas'], true) : null, $out);
        pdo()->commit();
    } catch (Throwable $e) { if (pdo()->inTransaction()) pdo()->rollBack(); throw $e; }
    return ['checkin_hoje' => coz_checkin_hoje(), 'fora_faixa' => $foraFaixa];
}

function coz_checkins(): array
{
    $r = q('SELECT c.id, c.data, c.momento, c.respostas, c.fora_faixa, c.obs, c.em, u.nome usuario FROM coz_checkins c LEFT JOIN usuarios u ON u.id = c.usuario_id
        WHERE c.data >= ? ORDER BY c.data DESC, c.momento', [(new DateTimeImmutable(coz_hoje()))->modify('-30 days')->format('Y-m-d')])->fetchAll();
    foreach ($r as &$c) { $c['respostas'] = json_decode($c['respostas'], true); $c['fora_faixa'] = (bool) $c['fora_faixa']; $c['em'] = iso_ts($c['em']); }
    return ['checkins' => $r, 'itens' => coz_checkin_itens(true)];
}

function coz_checkin_item_salvar(array $d): array
{
    $texto = mb_substr(trim((string) ($d['texto'] ?? '')), 0, 200);
    if ($texto === '') throw new ErroApi('Escreva o item.');
    $c = [
        'momento' => ($d['momento'] ?? '') === 'fechamento' ? 'fechamento' : 'abertura', 'texto' => $texto,
        'tipo' => in_array($d['tipo'] ?? '', ['check', 'numero', 'foto'], true) ? $d['tipo'] : 'check',
        'obrigatorio' => empty($d['obrigatorio']) ? 0 : 1, 'ativo' => array_key_exists('ativo', $d) && !$d['ativo'] ? 0 : 1,
        'minimo' => coz_num($d['minimo'] ?? ''), 'maximo' => coz_num($d['maximo'] ?? ''), 'unidade' => mb_substr(trim((string) ($d['unidade'] ?? '')), 0, 10) ?: null,
    ];
    if ($c['tipo'] !== 'numero') { $c['minimo'] = $c['maximo'] = $c['unidade'] = null; }
    $id = (int) ($d['id'] ?? 0);
    if ($id) {
        $antes = q('SELECT * FROM coz_checkin_itens WHERE id = ?', [$id])->fetch();
        if (!$antes) throw new ErroApi('Item não encontrado.', 404);
        q('UPDATE coz_checkin_itens SET momento=?, texto=?, tipo=?, obrigatorio=?, ativo=?, minimo=?, maximo=?, unidade=? WHERE id=?', [...array_values($c), $id]);
        auditar('cozinha', 'coz_checkin_itens', (string) $id, 'update', CtxCoz::$u['id'], array_intersect_key($antes, $c), $c);
    } else {
        $ordem = (int) q('SELECT COALESCE(MAX(ordem),0)+1 FROM coz_checkin_itens WHERE momento = ?', [$c['momento']])->fetchColumn();
        q('INSERT INTO coz_checkin_itens (momento, texto, tipo, obrigatorio, ativo, minimo, maximo, unidade, ordem) VALUES (?,?,?,?,?,?,?,?,?)', [...array_values($c), $ordem]);
        auditar('cozinha', 'coz_checkin_itens', (string) pdo()->lastInsertId(), 'insert', CtxCoz::$u['id'], null, $c);
    }
    return coz_checkins();
}

function coz_checkin_ordem(int $id, int $dir): array
{
    $i = q('SELECT * FROM coz_checkin_itens WHERE id = ?', [$id])->fetch();
    if (!$i) throw new ErroApi('Item não encontrado.', 404);
    $ids = q('SELECT id FROM coz_checkin_itens WHERE momento = ? ORDER BY ordem, id', [$i['momento']])->fetchAll(PDO::FETCH_COLUMN);
    $p = array_search($id, array_map('intval', $ids), true);
    $q = $p + ($dir < 0 ? -1 : 1);
    if ($p !== false && isset($ids[$q])) { [$ids[$p], $ids[$q]] = [$ids[$q], $ids[$p]]; foreach ($ids as $k => $x) q('UPDATE coz_checkin_itens SET ordem = ? WHERE id = ?', [$k + 1, $x]); }
    return coz_checkins();
}

/* ---------- manual ---------- */

function coz_manual(): array
{
    $versao = (int) (config_geral('coz_manual_versao') ?: 1);
    $r = [
        'texto' => config_geral('coz_manual', COZ_MANUAL_PADRAO), 'versao' => $versao,
        'atualizado_em' => config_geral('coz_manual_em') ?: null,
        'lido_em' => ($x = q('SELECT lido_em FROM coz_manual_leituras WHERE usuario_id = ? AND versao = ?', [CtxCoz::$u['id'], $versao])->fetchColumn()) ? iso_ts($x) : null,
    ];
    if (CtxCoz::ger()) {
        $l = q("SELECT u.id, u.nome, GROUP_CONCAT(DISTINCT p.papel) papeis, MAX(CASE WHEN m.versao = ? THEN m.lido_em END) lido_em, MAX(m.versao) ultima_versao
            FROM usuario_papeis p JOIN usuarios u ON u.id = p.usuario_id LEFT JOIN coz_manual_leituras m ON m.usuario_id = u.id
            WHERE p.bu = 'cozinha' GROUP BY u.id, u.nome ORDER BY u.nome", [$versao])->fetchAll();
        foreach ($l as &$x) { $x['lido_em'] = $x['lido_em'] ? iso_ts($x['lido_em']) : null; $x['ultima_versao'] = $x['ultima_versao'] === null ? null : (int) $x['ultima_versao']; }
        $r['leituras'] = $l;
    }
    return $r;
}

function coz_manual_salvar(array $d): array
{
    $t = trim((string) ($d['texto'] ?? ''));
    if ($t === '') throw new ErroApi('O manual não pode ficar vazio.');
    if (strlen($t) > 60000) throw new ErroApi('Manual grande demais.');
    $antes = config_geral('coz_manual', COZ_MANUAL_PADRAO);
    $v = (int) (config_geral('coz_manual_versao') ?: 1);
    if (!empty($d['nova_leitura'])) $v++;
    config_geral_set('coz_manual', $t);
    config_geral_set('coz_manual_versao', (string) $v);
    config_geral_set('coz_manual_em', gmdate('Y-m-d\TH:i:s\Z'));
    auditar('cozinha', 'config_geral', 'coz_manual', 'update', CtxCoz::$u['id'], ['texto' => mb_substr($antes, 0, 2000)], ['texto' => mb_substr($t, 0, 2000), 'versao' => $v]);
    return coz_manual();
}

function coz_manual_lido(): array
{
    $v = (int) (config_geral('coz_manual_versao') ?: 1);
    q('INSERT IGNORE INTO coz_manual_leituras (usuario_id, versao, lido_em) VALUES (?,?,?)', [CtxCoz::$u['id'], $v, agora_sql()]);
    auditar('cozinha', 'coz_manual_leituras', CtxCoz::$u['id'], 'insert', CtxCoz::$u['id'], null, ['versao' => $v]);
    return coz_manual();
}
