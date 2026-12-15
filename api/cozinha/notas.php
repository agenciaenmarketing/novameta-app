<?php
// Cozinha: notas fiscais (XML da NF-e, planilha padrão CSV/XLSX ou PDF só anexado), sem duplicidade e com vínculo memorizado.
declare(strict_types=1);

const COZ_NF_COLUNAS = ['nf_numero', 'nf_serie', 'nf_data_emissao', 'fornecedor_nome', 'fornecedor_cnpj', 'produto_codigo', 'produto_descricao',
    'categoria', 'quantidade', 'unidade', 'valor_unitario', 'valor_total', 'validade', 'lote', 'observacao'];
const COZ_NF_OBRIG = ['nf_numero', 'nf_data_emissao', 'fornecedor_nome', 'produto_descricao', 'quantidade', 'unidade', 'valor_unitario', 'valor_total'];

function coz_norm(string $s): string
{
    $s = mb_strtolower(trim($s));
    $s = strtr($s, ['á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'é' => 'e', 'ê' => 'e', 'è' => 'e', 'í' => 'i', 'ì' => 'i', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ò' => 'o', 'ú' => 'u', 'ü' => 'u', 'ç' => 'c']);
    return trim(preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9 ]/', ' ', $s)));
}

/** Chave da nota para barrar duplicidade: número sem zeros à esquerda + CNPJ (ou nome do fornecedor). */
function coz_nf_chave(string $numero, string $cnpj, string $fornecedor): string
{
    $n = ltrim(preg_replace('/\D/', '', $numero) ?: coz_norm($numero), '0') ?: '0';
    $c = preg_replace('/\D/', '', $cnpj);
    return mb_substr($n . '|' . ($c !== '' ? $c : 'f:' . coz_norm($fornecedor)), 0, 200);
}

function coz_nf_duplicada(string $chave): ?array
{
    $r = q('SELECT id, numero, fornecedor_nome, criado_em FROM coz_notas WHERE chave = ?', [$chave])->fetch();
    return $r ? ['id' => (int) $r['id'], 'numero' => $r['numero'], 'fornecedor' => $r['fornecedor_nome'], 'em' => iso_ts($r['criado_em'])] : null;
}

function coz_num(mixed $v): ?float
{
    $s = trim((string) $v);
    if ($s === '') return null;
    $s = str_replace(['R$', ' '], '', $s);
    if (str_contains($s, ',')) $s = str_replace(['.', ','], ['', '.'], $s);
    return is_numeric($s) ? (float) $s : null;
}

/** Data AAAA-MM-DD (também aceita DD/MM/AAAA e número de série do Excel). */
function coz_data(mixed $v): ?string
{
    $s = trim((string) $v);
    if ($s === '') return null;
    if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $s, $m)) return checkdate((int) substr($m[1], 5, 2), (int) substr($m[1], 8, 2), (int) $m[1]) ? $m[1] : '';
    if (preg_match('#^(\d{1,2})/(\d{1,2})/(\d{4})$#', $s, $m)) return checkdate((int) $m[2], (int) $m[1], (int) $m[3]) ? sprintf('%04d-%02d-%02d', $m[3], $m[2], $m[1]) : '';
    if (is_numeric($s) && (float) $s > 20000 && (float) $s < 80000) return (new DateTimeImmutable('1899-12-30'))->modify('+' . (int) $s . ' days')->format('Y-m-d');
    return '';
}

/* ---------- leitura dos arquivos ---------- */

function coz_ler_csv(string $bin): array
{
    $bin = preg_replace('/^\xEF\xBB\xBF/', '', $bin);
    if (!mb_check_encoding($bin, 'UTF-8')) $bin = mb_convert_encoding($bin, 'UTF-8', 'Windows-1252');
    $linhas = preg_split('/\r\n|\n|\r/', $bin);
    $cab = (string) ($linhas[0] ?? '');
    $sep = str_contains($cab, ';') ? ';' : (str_contains($cab, "\t") ? "\t" : ',');
    $out = [];
    foreach ($linhas as $l) if (trim($l) !== '') $out[] = str_getcsv($l, $sep, '"', '');
    return $out;
}

function coz_ler_xlsx(string $bin): array
{
    if (!class_exists('ZipArchive')) throw new ErroApi('Este servidor não lê XLSX. Salve a planilha como CSV (separador ;).');
    $tmp = tempnam(sys_get_temp_dir(), 'nmx');
    file_put_contents($tmp, $bin);
    $z = new ZipArchive();
    try {
        if ($z->open($tmp) !== true) throw new ErroApi('Planilha XLSX inválida.');
        $xml = fn (string $n) => ($c = $z->getFromName($n)) === false ? null : simplexml_load_string($c, 'SimpleXMLElement', LIBXML_NONET);
        $wb = $xml('xl/workbook.xml');
        $rels = $xml('xl/_rels/workbook.xml.rels');
        if (!$wb || !$rels) throw new ErroApi('Planilha XLSX inválida.');
        $alvo = null; $primeira = null;
        foreach ($wb->sheets->sheet as $sh) {
            $rid = (string) $sh->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'];
            foreach ($rels->Relationship as $r) if ((string) $r['Id'] === $rid) {
                $t = ltrim((string) $r['Target'], '/');
                $t = str_starts_with($t, 'xl/') ? $t : 'xl/' . $t;
                $primeira ??= $t;
                if (coz_norm((string) $sh['name']) === 'itens') $alvo = $t;
            }
        }
        $sheet = $xml($alvo ?? (string) $primeira);
        if (!$sheet) throw new ErroApi('Não achei a aba "itens" na planilha.');
        $ss = [];
        if ($s = $xml('xl/sharedStrings.xml')) foreach ($s->si as $si) { $t = ''; if (isset($si->t)) $t = (string) $si->t; foreach ($si->r as $r) $t .= (string) $r->t; $ss[] = $t; }
        $out = [];
        foreach ($sheet->sheetData->row as $row) {
            $l = [];
            foreach ($row->c as $c) {
                $col = 0;
                foreach (str_split(preg_replace('/\d/', '', (string) $c['r'])) as $ch) $col = $col * 26 + ord($ch) - 64;
                $t = (string) $c['t'];
                $v = $t === 's' ? ($ss[(int) $c->v] ?? '') : ($t === 'inlineStr' ? (string) $c->is->t : (string) $c->v);
                $l[$col - 1] = $v;
            }
            if (!$l) continue;
            $max = max(array_keys($l));
            $out[] = array_map(fn ($i) => $l[$i] ?? '', range(0, $max));
        }
        return $out;
    } finally { $z->close(); @unlink($tmp); }
}

/** NF-e em XML (nfeProc/NFe): cabeçalho e itens no mesmo formato da planilha. */
function coz_ler_nfe(string $bin): array
{
    $bin = preg_replace('/\sxmlns(:\w+)?="[^"]*"/', '', $bin);
    $x = @simplexml_load_string($bin, 'SimpleXMLElement', LIBXML_NONET);
    if (!$x) throw new ErroApi('XML inválido.');
    $inf = $x->xpath('//infNFe')[0] ?? null;
    if (!$inf) throw new ErroApi('O XML não é de uma NF-e.');
    $nota = [
        'numero' => (string) $inf->ide->nNF, 'serie' => (string) $inf->ide->serie,
        'data' => substr((string) ($inf->ide->dhEmi ?: $inf->ide->dEmi), 0, 10),
        'fornecedor' => (string) ($inf->emit->xFant ?: $inf->emit->xNome), 'cnpj' => (string) ($inf->emit->CNPJ ?: $inf->emit->CPF),
        'valor_total' => coz_num((string) $inf->total->ICMSTot->vNF),
    ];
    $linhas = [];
    foreach ($inf->det as $det) {
        $p = $det->prod;
        $ean = (string) $p->cEAN;
        $linhas[] = [
            'codigo' => preg_match('/^\d{8,14}$/', $ean) ? $ean : (string) $p->cProd, 'descricao' => (string) $p->xProd, 'categoria' => '',
            'qtd' => coz_num((string) $p->qCom), 'unidade' => (string) $p->uCom, 'valor_unit' => coz_num((string) $p->vUnCom), 'valor_total' => coz_num((string) $p->vProd),
            'validade' => isset($p->rastro) ? (coz_data((string) $p->rastro->dVal) ?: null) : null, 'lote' => isset($p->rastro) ? (string) $p->rastro->nLote : '', 'obs' => '', 'erros' => [],
        ];
    }
    return [$nota, $linhas];
}

/** Planilha padrão (contrato fixo da seção 3.2): valida colunas e linhas. */
function coz_ler_planilha(array $tab): array
{
    if (count($tab) < 2) throw new ErroApi('A planilha está vazia. Use o modelo (botão "Baixar modelo").');
    $cab = array_map(fn ($c) => str_replace(' ', '_', coz_norm((string) $c)), $tab[0]);
    $idx = array_flip($cab);
    $faltam = array_values(array_diff(COZ_NF_OBRIG, $cab));
    if ($faltam) throw new ErroApi('Faltam colunas na planilha: ' . implode(', ', $faltam) . '. Use o modelo (botão "Baixar modelo").');
    $g = fn (array $l, string $k) => trim((string) ($l[$idx[$k] ?? -1] ?? ''));
    $nota = null; $linhas = []; $numeros = [];
    foreach (array_slice($tab, 1) as $l) {
        if (!array_filter($l, fn ($v) => trim((string) $v) !== '')) continue;
        $nota ??= ['numero' => $g($l, 'nf_numero'), 'serie' => $g($l, 'nf_serie'), 'data' => coz_data($g($l, 'nf_data_emissao')) ?? '',
            'fornecedor' => $g($l, 'fornecedor_nome'), 'cnpj' => preg_replace('/\D/', '', $g($l, 'fornecedor_cnpj')), 'valor_total' => null];
        $numeros[$g($l, 'nf_numero')] = true;
        $e = [];
        $qtd = coz_num($g($l, 'quantidade')); $vu = coz_num($g($l, 'valor_unitario')); $vt = coz_num($g($l, 'valor_total'));
        $val = coz_data($g($l, 'validade'));
        if ($g($l, 'produto_descricao') === '') $e[] = 'sem descrição';
        if ($qtd === null || $qtd <= 0) $e[] = 'quantidade inválida';
        if ($g($l, 'unidade') === '') $e[] = 'sem unidade';
        if ($vu === null || $vu < 0) $e[] = 'valor unitário inválido';
        if ($vt === null || $vt < 0) $e[] = 'valor total inválido';
        elseif ($qtd && $vu !== null && abs($qtd * $vu - $vt) > max(0.05, $vt * 0.01)) $e[] = 'valor total não bate com quantidade × unitário';
        if ($val === '') $e[] = 'validade inválida (use AAAA-MM-DD)';
        $linhas[] = ['codigo' => $g($l, 'produto_codigo'), 'descricao' => $g($l, 'produto_descricao'), 'categoria' => $g($l, 'categoria'), 'qtd' => $qtd,
            'unidade' => $g($l, 'unidade'), 'valor_unit' => $vu, 'valor_total' => $vt, 'validade' => $val ?: null, 'lote' => $g($l, 'lote'), 'obs' => $g($l, 'observacao'), 'erros' => $e];
    }
    if (!$linhas) throw new ErroApi('A planilha não tem itens.');
    if (count($numeros) > 1) throw new ErroApi('A planilha tem mais de uma nota (' . implode(', ', array_keys($numeros)) . '). Envie uma nota por arquivo.');
    $nota['valor_total'] = round(array_sum(array_map(fn ($l) => (float) $l['valor_total'], $linhas)), 2);
    return [$nota, $linhas];
}

/* ---------- vínculo descrição → item ---------- */

function coz_mapa_chaves(string $codigo, string $descricao, string $cnpj, string $forn): array
{
    $k = [];
    if (trim($codigo) !== '') $k[] = mb_substr('c:' . (preg_replace('/\D/', '', $cnpj) ?: coz_norm($forn)) . ':' . trim($codigo), 0, 200);
    if (coz_norm($descricao) !== '') $k[] = mb_substr('d:' . coz_norm($descricao), 0, 200);
    return $k;
}

const COZ_FRACAS = ['de', 'da', 'do', 'com', 'sem', 'tipo', 't1', 'un', 'kg', 'g', 'ml', 'l', 'pct', 'cx', 'c', 'pc', 'und'];
function coz_tokens(string $s): array
{
    return array_values(array_filter(explode(' ', coz_norm($s)), fn ($t) => strlen($t) > 1 && !in_array($t, COZ_FRACAS, true) && !preg_match('/^\d+(g|kg|ml|l)?$/', $t)));
}

/** Item do estoque para uma linha da nota: [item_id, como] (memorizado, nome, parecido ou nada). */
function coz_casar(string $codigo, string $descricao, string $cnpj, string $forn, array $itens): array
{
    $ativos = array_filter($itens, fn ($i) => (bool) $i['ativo']);
    $ids = array_column($ativos, 'id');
    foreach (coz_mapa_chaves($codigo, $descricao, $cnpj, $forn) as $k) {
        $id = q('SELECT item_id FROM coz_mapa WHERE chave = ?', [$k])->fetchColumn();
        if ($id && in_array($id, $ids, true)) return [$id, 'memorizado'];
    }
    foreach ($ativos as $i) if (coz_norm($i['nome']) === coz_norm($descricao)) return [$i['id'], 'nome'];
    $tn = coz_tokens($descricao); $melhor = ''; $nota = 0.0;
    foreach ($ativos as $i) {
        $ti = coz_tokens($i['nome']);
        if (!$ti) continue;
        $com = count(array_filter($ti, function ($t) use ($tn) { foreach ($tn as $x) if ($x === $t || str_starts_with($x, $t) || str_starts_with($t, $x)) return true; return false; }));
        if ($com / count($ti) > $nota) { $nota = $com / count($ti); $melhor = $i['id']; }
    }
    return $nota >= 0.5 ? [$melhor, 'parecido'] : ['', ''];
}

/* ---------- rotas ---------- */

/** Lê o arquivo e devolve a prévia (nada é gravado). */
function coz_nf_previa(array $d): array
{
    $bin = base64_decode(preg_replace('#^data:[^,]*;base64,#', '', trim((string) ($d['arquivo'] ?? ''))), true);
    if (!$bin) throw new ErroApi('Envie o arquivo da nota (PDF, XML, CSV ou XLSX).');
    if (strlen($bin) > (int) cfg('doc_max_bytes', 8 * 1024 * 1024)) throw new ErroApi('Arquivo grande demais (máx. 8 MB).');
    $t = documento_tipo($bin);
    if (!$t) throw new ErroApi('Envie PDF, XML, CSV ou XLSX.');
    [$nota, $linhas] = match ($t[1]) {
        'pdf' => [['numero' => '', 'serie' => '', 'data' => '', 'fornecedor' => '', 'cnpj' => '', 'valor_total' => null], []],
        'xml' => coz_ler_nfe($bin),
        'xlsx' => coz_ler_planilha(coz_ler_xlsx($bin)),
        default => coz_ler_planilha(coz_ler_csv($bin)),
    };
    $itens = coz_carregar()['itens'];
    foreach ($linhas as &$l) [$l['item_id'], $l['como']] = coz_casar($l['codigo'], $l['descricao'], $nota['cnpj'], $nota['fornecedor'], $itens);
    $dup = $nota['numero'] !== '' ? coz_nf_duplicada(coz_nf_chave($nota['numero'], $nota['cnpj'], $nota['fornecedor'])) : null;
    return ['tipo' => $t[1], 'nota' => $nota, 'linhas' => $linhas, 'duplicada' => $dup];
}

/** Grava a nota conferida: registra a NF, anexa o arquivo original, lança as entradas e memoriza os vínculos. */
function coz_nf_importar(array $d): array
{
    $n = (array) ($d['nota'] ?? []);
    $numero = mb_substr(trim((string) ($n['numero'] ?? '')), 0, 40);
    $forn = mb_substr(trim((string) ($n['fornecedor'] ?? '')), 0, 160);
    $cnpj = substr(preg_replace('/\D/', '', (string) ($n['cnpj'] ?? '')), 0, 14);
    $data = coz_data($n['data'] ?? '');
    if ($numero === '') throw new ErroApi('Informe o número da nota.');
    if ($forn === '') throw new ErroApi('Informe o fornecedor.');
    if ($data === '') throw new ErroApi('Data da nota inválida.');
    if ($cnpj !== '' && strlen($cnpj) !== 14 && strlen($cnpj) !== 11) throw new ErroApi('CNPJ inválido (14 dígitos).');
    $chave = coz_nf_chave($numero, $cnpj, $forn);
    if ($dup = coz_nf_duplicada($chave)) throw new ErroApi('Essa nota já foi lançada (nº ' . $dup['numero'] . ' de ' . $dup['fornecedor'] . ', em ' . date('d/m/Y', strtotime($dup['em'])) . ').', 409);
    $linhas = array_values(array_filter((array) ($d['itens'] ?? []), fn ($l) => is_array($l) && ($l['incluir'] ?? true)));
    $arq = (string) ($d['arquivo'] ?? '');
    if (!$linhas && $arq === '') throw new ErroApi('Nada para lançar: inclua itens ou anexe o arquivo da nota.');
    if (count($linhas) > 300) throw new ErroApi('Nota grande demais (máx. 300 itens).');
    $origem = in_array($d['origem'] ?? '', ['planilha', 'xml', 'pdf', 'manual'], true) ? $d['origem'] : 'manual';
    if (in_array($origem, ['planilha', 'xml'], true)) auditar_origem('importacao');
    $total = ($n['valor_total'] ?? '') === '' || $n['valor_total'] === null ? null : round((float) coz_num($n['valor_total']), 2);
    q('INSERT INTO coz_notas (chave, numero, serie, data_emissao, fornecedor_nome, fornecedor_cnpj, valor_total, itens, origem, usuario_id, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [$chave, $numero, mb_substr(trim((string) ($n['serie'] ?? '')), 0, 10) ?: null, $data, $forn, $cnpj ?: null, $total, count($linhas), $origem, CtxCoz::$u['id'], agora_sql()]);
    $notaId = (int) pdo()->lastInsertId();
    if ($arq !== '') {
        [$aid] = salvar_documento($arq, (string) ($d['arquivo_nome'] ?? ''), 'cozinha', 'NF' . $notaId, 'nota_fiscal', CtxCoz::$u['id']);
        q('UPDATE coz_notas SET arquivo_id = ? WHERE id = ?', [$aid, $notaId]);
    }
    $obs = 'NF ' . $numero . ($data ? ' de ' . implode('/', array_reverse(explode('-', $data))) : '');
    $soma = 0.0;
    foreach ($linhas as $i => $l) {
        try {
            $itemId = (string) ($l['item_id'] ?? '');
            if (($itemId === '' || $itemId === 'novo') && is_array($l['novo'] ?? null)) {
                if (!CtxCoz::ger()) throw new ErroApi('item novo só a gestão cadastra. Vincule a um item existente.', 403);
                $nome = mb_substr(trim((string) ($l['novo']['nome'] ?? '')), 0, 160);
                $itemId = (string) (q('SELECT id FROM coz_itens WHERE nome = ?', [$nome])->fetchColumn() ?: '');
                if ($itemId === '') $itemId = coz_item_salvar(['nome' => $nome, 'unidade' => $l['novo']['unidade'] ?? '', 'categoria' => $l['novo']['categoria'] ?? ''])['id'];
            }
            if ($itemId === '' || $itemId === 'novo') throw new ErroApi('escolha o item do estoque.');
            $custo = ($l['custo_total'] ?? '') === '' || $l['custo_total'] === null ? null : coz_num($l['custo_total']);
            $soma += (float) $custo;
            coz_entrada(['item_id' => $itemId, 'qtd' => $l['qtd'] ?? null, 'validade' => coz_data($l['validade'] ?? '') ?: '', 'custo_total' => $custo,
                'fornecedor' => $forn, 'obs' => $obs, 'lote' => (string) ($l['lote'] ?? ''), 'nota_id' => $notaId]);
            foreach (coz_mapa_chaves((string) ($l['codigo'] ?? ''), (string) ($l['descricao'] ?? ''), $cnpj, $forn) as $k)
                q('REPLACE INTO coz_mapa (chave, item_id, atualizado_em) VALUES (?,?,?)', [$k, $itemId, agora_sql()]);
        } catch (ErroApi $e) {
            throw new ErroApi('Linha ' . ($i + 1) . ': ' . $e->getMessage(), $e->status);
        }
    }
    if ($total === null && $linhas) q('UPDATE coz_notas SET valor_total = ? WHERE id = ?', [round($soma, 2), $notaId]);
    auditar('cozinha', 'coz_notas', (string) $notaId, 'insert', CtxCoz::$u['id'], null, ['numero' => $numero, 'fornecedor' => $forn, 'cnpj' => $cnpj, 'itens' => count($linhas), 'origem' => $origem]);
    return ['nota_id' => $notaId, 'lancados' => count($linhas)];
}

function coz_nf_lista(): array
{
    $r = q('SELECT n.id, n.numero, n.serie, n.data_emissao, n.fornecedor_nome, n.fornecedor_cnpj, n.valor_total, n.itens, n.arquivo_id, a.nome arquivo_nome, n.origem, u.nome usuario, n.criado_em
        FROM coz_notas n LEFT JOIN arquivos a ON a.id = n.arquivo_id LEFT JOIN usuarios u ON u.id = n.usuario_id ORDER BY n.criado_em DESC LIMIT 300')->fetchAll();
    foreach ($r as &$x) { $x['id'] = (int) $x['id']; $x['itens'] = (int) $x['itens']; $x['valor_total'] = $x['valor_total'] === null ? null : (float) $x['valor_total']; $x['criado_em'] = iso_ts($x['criado_em']); }
    return ['notas' => $r];
}
