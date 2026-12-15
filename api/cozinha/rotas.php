<?php
// Rotas /api/cozinha/*: estoque da cozinha com lotes (validade e custo), consumo do mais antigo primeiro e movimentos que não se editam.
declare(strict_types=1);

require __DIR__ . '/notas.php';
require __DIR__ . '/rotina.php';

final class CtxCoz
{
    public static array $u = [];
    public static string $papel = '';
    public static function ger(): bool { return self::$papel === 'direcao'; }
    public static function lanca(): bool { return in_array(self::$papel, ['direcao', 'cozinha'], true); }
}

function rotas_cozinha(string $acao, string $metodo): never
{
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $u = exigir_login();
    $p = papeis($u, 'cozinha');
    CtxCoz::$u = $u;
    CtxCoz::$papel = in_array('direcao', $p, true) ? 'direcao' : (in_array('cozinha', $p, true) ? 'cozinha' : (in_array('consulta', $p, true) ? 'consulta' : ''));
    if (!CtxCoz::$papel) throw new ErroApi('Você não tem acesso à Cozinha. Peça ao administrador do Portal.', 403);
    $d = entrada();
    if (in_array($acao, ['entrada', 'nota', 'saida', 'contagem', 'nf_previa', 'nf_importar', 'favorito', 'checkin_salvar'], true) && !CtxCoz::lanca()) throw new ErroApi('Seu acesso é só de consulta.', 403);
    if (in_array($acao, ['item_salvar', 'estornar', 'config_salvar', 'checkin_item_salvar', 'checkin_ordem', 'manual_salvar', 'manual_foto'], true) && !CtxCoz::ger()) throw new ErroApi('Só a gestão faz isso.', 403);
    if ($acao === 'carregar') tarefas_periodicas();
    responder(match ($acao) {
        'carregar' => coz_carregar(),
        'movimentos' => coz_movimentos((string) ($d['de'] ?? ''), (string) ($d['ate'] ?? ''), (string) ($d['item_id'] ?? '')),
        'item_salvar' => coz_item_salvar((array) ($d['item'] ?? [])),
        'entrada' => coz_transacao(fn () => coz_entrada($d)),
        'nota' => coz_transacao(fn () => coz_nota($d)),
        'saida' => coz_transacao(fn () => coz_saida((string) ($d['item_id'] ?? ''), coz_qtd($d['qtd'] ?? null), ($d['tipo'] ?? '') === 'perda' ? 'perda' : 'saida', (string) ($d['obs'] ?? ''))),
        'contagem' => coz_transacao(fn () => coz_contagem((string) ($d['item_id'] ?? ''), coz_qtd($d['qtd'] ?? null, true), (string) ($d['obs'] ?? ''))),
        'estornar' => coz_transacao(fn () => coz_estornar((int) ($d['id'] ?? 0), trim((string) ($d['motivo'] ?? '')))),
        'nf_previa' => coz_nf_previa($d),
        'nf_importar' => coz_transacao(fn () => coz_nf_importar($d)),
        'nf_lista' => coz_nf_lista(),
        'favorito' => coz_favorito((string) ($d['item_id'] ?? ''), !empty($d['favorito'])) + coz_carregar(),
        'config_salvar' => coz_config_salvar($d) + coz_carregar(),
        'checkin_salvar' => coz_checkin_salvar($d),
        'checkins' => coz_checkins(),
        'checkin_item_salvar' => coz_checkin_item_salvar((array) ($d['item'] ?? [])),
        'checkin_ordem' => coz_checkin_ordem((int) ($d['id'] ?? 0), (int) ($d['dir'] ?? 1)),
        'manual' => coz_manual(),
        'manual_salvar' => coz_manual_salvar($d),
        'manual_lido' => coz_manual_lido(),
        'manual_foto' => ['id' => salvar_foto((string) ($d['foto'] ?? ''), 'cozinha', 'MANUAL', 'manual', CtxCoz::$u['id'])],
        default => throw new ErroApi('Rota não encontrada.', 404),
    });
}

function coz_transacao(callable $f): array
{
    pdo()->beginTransaction();
    try { $r = $f(); pdo()->commit(); return $r + coz_carregar(); }
    catch (Throwable $e) { if (pdo()->inTransaction()) pdo()->rollBack(); throw $e; }
}

function coz_qtd(mixed $v, bool $zeroOk = false): float
{
    if (is_string($v)) $v = str_replace(',', '.', trim($v));
    if (!is_numeric($v)) throw new ErroApi('Quantidade inválida.');
    $n = round((float) $v, 3);
    if ($n < 0 || (!$zeroOk && $n <= 0) || $n > 1e7) throw new ErroApi('Quantidade inválida.');
    return $n;
}

function coz_hoje(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
}

function coz_carregar(): array
{
    $itens = q('SELECT i.id, i.nome, i.categoria, i.unidade, i.minimo, i.ideal, i.ativo, i.favorito, COALESCE(SUM(l.saldo),0) saldo,
        COALESCE(SUM(l.saldo * l.custo_unit),0) valor, MIN(CASE WHEN l.saldo > 0 THEN l.validade END) prox_validade
        FROM coz_itens i LEFT JOIN coz_lotes l ON l.item_id = i.id AND l.saldo > 0 GROUP BY i.id ORDER BY i.nome')->fetchAll();
    foreach ($itens as &$i) {
        foreach (['minimo', 'saldo', 'valor'] as $k) $i[$k] = (float) $i[$k];
        $i['ideal'] = $i['ideal'] === null ? null : (float) $i['ideal'];
        $i['ativo'] = (bool) $i['ativo'];
        $i['favorito'] = (bool) $i['favorito'];
    }
    $lotes = q('SELECT id, item_id, validade, lote, custo_unit, qtd_inicial, saldo, criado_em FROM coz_lotes WHERE saldo > 0 ORDER BY validade IS NULL, validade, criado_em')->fetchAll();
    foreach ($lotes as &$l) { $l['saldo'] = (float) $l['saldo']; $l['qtd_inicial'] = (float) $l['qtd_inicial']; $l['custo_unit'] = $l['custo_unit'] === null ? null : (float) $l['custo_unit']; $l['criado_em'] = iso_ts($l['criado_em']); }
    return [
        'eu' => ['id' => CtxCoz::$u['id'], 'nome' => CtxCoz::$u['nome'], 'papel' => CtxCoz::$papel],
        'hoje' => coz_hoje(),
        'dias_validade' => coz_cfg()['dias_validade'],
        'config' => coz_cfg(),
        'itens' => $itens,
        'lotes' => $lotes,
        // Saídas dos últimos 30 dias por item: "mais usados" no topo do painel Usei.
        'usos' => array_map('intval', q("SELECT item_id, COUNT(*) FROM coz_movimentos WHERE tipo = 'saida' AND estornado_por IS NULL AND em >= ? GROUP BY item_id",
            [gmdate('Y-m-d H:i:s', time() - 30 * 86400)])->fetchAll(PDO::FETCH_KEY_PAIR)),
        'checkin_hoje' => coz_checkin_hoje(),
        'checkin_itens' => coz_checkin_itens(),
    ];
}

function coz_movimentos(string $de, string $ate, string $item): array
{
    $hoje = coz_hoje();
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $de)) $de = substr($hoje, 0, 8) . '01';
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $ate)) $ate = $hoje;
    $tz = new DateTimeZone('America/Sao_Paulo');
    $ini = (new DateTimeImmutable($de, $tz))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $fim = (new DateTimeImmutable($ate, $tz))->modify('+1 day')->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $sql = 'SELECT m.id, m.item_id, i.nome item, i.unidade, m.tipo, m.qtd, m.custo_total, m.validade, m.fornecedor, m.obs, m.lotes, m.usuario_id, u.nome usuario, m.em, m.estornado_por
        FROM coz_movimentos m JOIN coz_itens i ON i.id = m.item_id LEFT JOIN usuarios u ON u.id = m.usuario_id WHERE m.em >= ? AND m.em < ?';
    $args = [$ini, $fim];
    if ($item !== '') { $sql .= ' AND m.item_id = ?'; $args[] = $item; }
    $rows = q($sql . ' ORDER BY m.em DESC, m.id DESC LIMIT 2000', $args)->fetchAll();
    foreach ($rows as &$r) {
        $r['qtd'] = (float) $r['qtd'];
        $r['custo_total'] = $r['custo_total'] === null ? null : (float) $r['custo_total'];
        $r['lotes'] = $r['lotes'] ? json_decode($r['lotes'], true) : null;
        // Custo do que saiu: pelo custo de cada lote consumido.
        $r['custo_saida'] = null;
        if ($r['qtd'] < 0 && is_array($r['lotes'])) {
            $c = 0.0; $tem = false;
            foreach ($r['lotes'] as $l) if (($l['custo_unit'] ?? null) !== null) { $c += $l['qtd'] * $l['custo_unit']; $tem = true; }
            $r['custo_saida'] = $tem ? round($c, 2) : null;
        }
        $r['em'] = iso_ts($r['em']);
    }
    return ['de' => $de, 'ate' => $ate, 'movimentos' => $rows];
}

function coz_item(string $id): array
{
    $i = q('SELECT * FROM coz_itens WHERE id = ?', [$id])->fetch();
    if (!$i) throw new ErroApi('Item não encontrado.', 404);
    return $i;
}

function coz_item_salvar(array $d): array
{
    $nome = trim((string) ($d['nome'] ?? ''));
    if ($nome === '') throw new ErroApi('Dê um nome ao item.');
    $campos = [
        'nome' => mb_substr($nome, 0, 160),
        'categoria' => mb_substr(trim((string) ($d['categoria'] ?? '')), 0, 80) ?: null,
        'unidade' => mb_substr(trim((string) ($d['unidade'] ?? '')), 0, 20) ?: 'un',
        'minimo' => coz_qtd($d['minimo'] ?? 0, true),
        'ideal' => ($d['ideal'] ?? '') === '' || $d['ideal'] === null ? null : coz_qtd($d['ideal'], true),
        'ativo' => array_key_exists('ativo', $d) ? (!empty($d['ativo']) ? 1 : 0) : 1,
    ];
    $id = (string) ($d['id'] ?? '');
    $dup = q('SELECT id FROM coz_itens WHERE nome = ?', [$campos['nome']])->fetchColumn();
    if ($dup && $dup !== $id) throw new ErroApi('Já existe um item com esse nome.');
    if ($id === '') {
        $id = uuid();
        q('INSERT INTO coz_itens (id, nome, categoria, unidade, minimo, ideal, ativo, criado_em) VALUES (?,?,?,?,?,?,?,?)',
            [$id, $campos['nome'], $campos['categoria'], $campos['unidade'], $campos['minimo'], $campos['ideal'], $campos['ativo'], agora_sql()]);
        auditar('cozinha', 'coz_itens', $id, 'insert', CtxCoz::$u['id'], null, $campos);
    } else {
        $antes = coz_item($id);
        q('UPDATE coz_itens SET nome=?, categoria=?, unidade=?, minimo=?, ideal=?, ativo=? WHERE id=?',
            [$campos['nome'], $campos['categoria'], $campos['unidade'], $campos['minimo'], $campos['ideal'], $campos['ativo'], $id]);
        auditar('cozinha', 'coz_itens', $id, 'update', CtxCoz::$u['id'], array_intersect_key($antes, $campos), $campos);
    }
    return ['id' => $id] + coz_carregar();
}

function coz_mov(string $item, string $tipo, float $qtd, array $extra = []): int
{
    q('INSERT INTO coz_movimentos (item_id, tipo, qtd, custo_total, validade, fornecedor, obs, lotes, usuario_id, em, nota_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [
        $item, $tipo, $qtd, $extra['custo_total'] ?? null, $extra['validade'] ?? null, $extra['fornecedor'] ?? null,
        isset($extra['obs']) && $extra['obs'] !== '' ? mb_substr($extra['obs'], 0, 300) : null,
        isset($extra['lotes']) ? json_encode($extra['lotes']) : null, CtxCoz::$u['id'], agora_sql(), $extra['nota_id'] ?? null,
    ]);
    return (int) pdo()->lastInsertId();
}

function coz_novo_lote(string $item, float $qtd, ?string $validade, ?float $custoUnit, ?string $lote = null): string
{
    $id = uuid();
    q('INSERT INTO coz_lotes (id, item_id, validade, custo_unit, qtd_inicial, saldo, lote, criado_em) VALUES (?,?,?,?,?,?,?,?)', [$id, $item, $validade, $custoUnit, $qtd, $qtd, $lote, agora_sql()]);
    return $id;
}

function coz_entrada(array $d): array
{
    $item = coz_item((string) ($d['item_id'] ?? ''));
    if (!$item['ativo']) throw new ErroApi('Item desativado.');
    $qtd = coz_qtd($d['qtd'] ?? null);
    $validade = trim((string) ($d['validade'] ?? '')) ?: null;
    if ($validade !== null && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $validade)) throw new ErroApi('Validade inválida.');
    $custo = ($d['custo_total'] ?? '') === '' || $d['custo_total'] === null ? null : round((float) $d['custo_total'], 2);
    if ($custo !== null && $custo < 0) throw new ErroApi('Custo inválido.');
    $lote = coz_novo_lote($item['id'], $qtd, $validade, $custo === null ? null : round($custo / $qtd, 4), mb_substr(trim((string) ($d['lote'] ?? '')), 0, 40) ?: null);
    $id = coz_mov($item['id'], 'entrada', $qtd, ['custo_total' => $custo, 'validade' => $validade, 'fornecedor' => mb_substr(trim((string) ($d['fornecedor'] ?? '')), 0, 120) ?: null,
        'obs' => trim((string) ($d['obs'] ?? '')), 'nota_id' => $d['nota_id'] ?? null, 'lotes' => [['id' => $lote, 'qtd' => $qtd, 'custo_unit' => $custo === null ? null : round($custo / $qtd, 4)]]]);
    return ['movimento' => $id];
}

/** Nota fiscal inteira de uma vez (texto que a Skill do Claude lê da foto, conferido na tela). Item novo só a gestão cria. */
function coz_nota(array $d): array
{
    $linhas = array_values(array_filter((array) ($d['itens'] ?? []), 'is_array'));
    if (!$linhas) throw new ErroApi('Nenhum item para lançar.');
    if (count($linhas) > 200) throw new ErroApi('Nota grande demais (máx. 200 itens).');
    $forn = mb_substr(trim((string) ($d['fornecedor'] ?? '')), 0, 120);
    $num = mb_substr(trim((string) ($d['numero'] ?? '')), 0, 40);
    $obs = 'Nota' . ($num !== '' ? ' ' . $num : '') . (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($d['data'] ?? '')) ? ' de ' . implode('/', array_reverse(explode('-', $d['data']))) : '');
    $n = 0;
    foreach ($linhas as $i => $l) {
        $itemId = (string) ($l['item_id'] ?? '');
        if ($itemId === '' && is_array($l['novo'] ?? null)) {
            if (!CtxCoz::ger()) throw new ErroApi('Linha ' . ($i + 1) . ': item novo só a gestão cadastra. Escolha um item existente.', 403);
            $nome = mb_substr(trim((string) ($l['novo']['nome'] ?? '')), 0, 160);
            $itemId = (string) (q('SELECT id FROM coz_itens WHERE nome = ?', [$nome])->fetchColumn() ?: '');
            if ($itemId === '') $itemId = coz_item_salvar(['nome' => $nome, 'unidade' => $l['novo']['unidade'] ?? '', 'categoria' => $l['novo']['categoria'] ?? ''])['id'];
        }
        if ($itemId === '') throw new ErroApi('Linha ' . ($i + 1) . ': escolha o item do estoque.');
        try {
            coz_entrada(['item_id' => $itemId, 'qtd' => $l['qtd'] ?? null, 'validade' => $l['validade'] ?? '', 'custo_total' => $l['custo_total'] ?? '', 'fornecedor' => $forn, 'obs' => $obs]);
        } catch (ErroApi $e) {
            throw new ErroApi('Linha ' . ($i + 1) . ': ' . $e->getMessage(), $e->status);
        }
        $n++;
    }
    return ['lancados' => $n] + coz_carregar();
}

/** Tira do estoque consumindo primeiro o que vence antes (sem validade por último). */
function coz_consumir(string $item, float $qtd): array
{
    $lotes = q('SELECT id, saldo, custo_unit FROM coz_lotes WHERE item_id = ? AND saldo > 0 ORDER BY validade IS NULL, validade, criado_em FOR UPDATE', [$item])->fetchAll();
    $total = array_sum(array_map(fn ($l) => (float) $l['saldo'], $lotes));
    if ($qtd > $total + 0.0005) throw new ErroApi('Só há ' . rtrim(rtrim(number_format($total, 3, ',', '.'), '0'), ',') . ' em estoque. Se a contagem está errada, use "Contagem".');
    $usado = [];
    $falta = $qtd;
    foreach ($lotes as $l) {
        if ($falta <= 0.0005) break;
        $t = min((float) $l['saldo'], $falta);
        q('UPDATE coz_lotes SET saldo = saldo - ? WHERE id = ?', [$t, $l['id']]);
        $usado[] = ['id' => $l['id'], 'qtd' => round($t, 3), 'custo_unit' => $l['custo_unit'] === null ? null : (float) $l['custo_unit']];
        $falta = round($falta - $t, 3);
    }
    return $usado;
}

function coz_saida(string $itemId, float $qtd, string $tipo, string $obs): array
{
    $item = coz_item($itemId);
    if ($tipo === 'perda' && trim($obs) === '') throw new ErroApi('Diga o motivo da perda (vencido, estragou…).');
    $antes = (float) q('SELECT COALESCE(SUM(saldo),0) FROM coz_lotes WHERE item_id = ?', [$item['id']])->fetchColumn();
    $usado = coz_consumir($item['id'], $qtd);
    $mov = coz_mov($item['id'], $tipo, -$qtd, ['obs' => trim($obs), 'lotes' => $usado]);
    coz_alerta_minimo($item, $antes, $antes - $qtd);
    return ['movimento' => $mov];
}

/** Ao cruzar o mínimo para baixo, avisa quem recebe o alerta "estoque_minimo". */
function coz_alerta_minimo(array $item, float $antes, float $depois): void
{
    $min = (float) $item['minimo'];
    if ($min <= 0 || !$item['ativo'] || !($antes >= $min && $depois < $min)) return;
    $f = fn ($n) => rtrim(rtrim(number_format($n, 3, ',', '.'), '0'), ',');
    $sug = max(0, ($item['ideal'] !== null ? (float) $item['ideal'] : $min * 2) - $depois);
    alertar('estoque_minimo', 'Cozinha precisa comprar: ' . $item['nome'],
        $item['nome'] . ' chegou a ' . $f($depois) . ' ' . $item['unidade'] . ' (mínimo ' . $f($min) . ").\nSugestão de compra: " . $f($sug) . ' ' . $item['unidade'] . ".\n\n"
        . rtrim((string) cfg('url_base', 'https://novameta.app'), '/') . '/cozinha/');
}

/** Contagem física: ajusta o saldo para o número contado. */
function coz_contagem(string $itemId, float $contado, string $obs): array
{
    $item = coz_item($itemId);
    $saldo = (float) q('SELECT COALESCE(SUM(saldo),0) FROM coz_lotes WHERE item_id = ?', [$item['id']])->fetchColumn();
    $dif = round($contado - $saldo, 3);
    if (abs($dif) < 0.0005) return ['movimento' => null, 'diferenca' => 0];
    if ($dif < 0) $lotes = coz_consumir($item['id'], -$dif);
    else {
        $custo = q('SELECT custo_unit FROM coz_lotes WHERE item_id = ? AND custo_unit IS NOT NULL ORDER BY criado_em DESC LIMIT 1', [$item['id']])->fetchColumn();
        $custo = $custo === false ? null : (float) $custo;
        $lotes = [['id' => coz_novo_lote($item['id'], $dif, null, $custo), 'qtd' => $dif, 'custo_unit' => $custo]];
    }
    return ['movimento' => coz_mov($item['id'], 'contagem', $dif, ['obs' => trim($obs) ?: 'Contagem: ' . rtrim(rtrim(number_format($contado, 3, ',', '.'), '0'), ','), 'lotes' => $lotes]), 'diferenca' => $dif];
}

/** Desfaz um movimento com outro (o original fica, marcado como estornado). */
function coz_estornar(int $id, string $motivo): array
{
    if ($motivo === '') throw new ErroApi('Diga o motivo para desfazer.');
    $m = q('SELECT * FROM coz_movimentos WHERE id = ? FOR UPDATE', [$id])->fetch();
    if (!$m) throw new ErroApi('Movimento não encontrado.', 404);
    if ($m['tipo'] === 'estorno') throw new ErroApi('Um estorno não pode ser desfeito.');
    if ($m['estornado_por']) throw new ErroApi('Esse movimento já foi desfeito.');
    $lotes = json_decode((string) $m['lotes'], true) ?: [];
    $qtd = (float) $m['qtd'];
    foreach ($lotes as $l) {
        if ($qtd > 0) {
            // Entrada (ou sobra de contagem): tira de volta do mesmo lote.
            $s = (float) q('SELECT saldo FROM coz_lotes WHERE id = ? FOR UPDATE', [$l['id']])->fetchColumn();
            if ($s + 0.0005 < $l['qtd']) throw new ErroApi('Parte dessa entrada já foi usada. Faça uma contagem em vez de desfazer.');
            q('UPDATE coz_lotes SET saldo = saldo - ? WHERE id = ?', [$l['qtd'], $l['id']]);
        } else {
            q('UPDATE coz_lotes SET saldo = saldo + ? WHERE id = ?', [$l['qtd'], $l['id']]);
        }
    }
    $novo = coz_mov($m['item_id'], 'estorno', -$qtd, ['obs' => 'Desfaz o lançamento nº ' . $id . ': ' . $motivo, 'lotes' => $lotes]);
    q('UPDATE coz_movimentos SET estornado_por = ? WHERE id = ?', [$novo, $id]);
    auditar('cozinha', 'coz_movimentos', (string) $id, 'estorno', CtxCoz::$u['id'], ['tipo' => $m['tipo'], 'qtd' => $qtd], null, $motivo);
    return ['movimento' => $novo];
}
