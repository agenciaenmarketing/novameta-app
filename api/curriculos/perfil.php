<?php
// Currículos: funil de seleção, ficha estruturada (extraída do currículo pela IA quando há chave), eliminatórias, status do Drive e candidatos de teste.
declare(strict_types=1);

const CUR_STATUS = ['novo' => 'Novo', 'triado' => 'Triado', 'entrevista' => 'Entrevista', 'aprovado' => 'Aprovado', 'reprovado' => 'Reprovado', 'banco' => 'Banco de talentos'];
const CUR_PERFIL_CAMPOS = ['experiencias', 'formacao', 'cursos', 'idiomas', 'habilidades', 'disponibilidade', 'pretensao', 'referencias', 'resumo'];

/* ---------- Drive: situação para a tela ---------- */
function cur_drive_status(): array
{
    if (!drive_configurado()) return ['status' => 'nao_configurado', 'mensagem' => 'Falta o acesso ao Google no servidor: google_client_id e google_client_secret no arquivo de configuração (fora do repositório). Sem isso o botão de conectar não funciona. Passo a passo em api/README.md.'];
    if (!drive_conectado()) return ['status' => 'desconectado', 'mensagem' => 'Não conectado: os currículos ficam guardados aqui até conectar.'];
    $e = cur_cfg('drive_ultimo_erro');
    return $e !== '' ? ['status' => 'erro', 'mensagem' => $e] : ['status' => 'conectado', 'mensagem' => ''];
}

/** Testa a conexão (renova o token e acha a pasta principal). Grava o erro para a tela. */
function cur_drive_testar(): array
{
    try {
        drive_token();
        drive_pasta('raiz', cur_cfg('pasta_raiz_nome') ?: 'Currículos - Colégio Nova Meta', null);
        cur_cfg_set('drive_ultimo_erro', '');
    } catch (Throwable $e) {
        cur_cfg_set('drive_ultimo_erro', mb_substr($e->getMessage(), 0, 300));
    }
    return cur_carregar();
}

/* ---------- eliminatórias ---------- */
/** Diz se a resposta elimina. elimina_se: lista separada por "|" (opções/sim-não) ou "<N" / ">N" (número). */
function cur_elimina(array $p, mixed $v): bool
{
    $r = trim((string) ($p['elimina_se'] ?? ''));
    if (!$p['eliminatoria'] || $r === '' || $v === '' || $v === []) return false;
    if ($p['tipo'] === 'numero') {
        if (!preg_match('/^([<>]=?)\s*(-?\d+(?:[.,]\d+)?)$/', $r, $m)) return false;
        $n = (float) $v; $lim = (float) str_replace(',', '.', $m[2]);
        return match ($m[1]) { '<' => $n < $lim, '<=' => $n <= $lim, '>' => $n > $lim, default => $n >= $lim };
    }
    $alvos = array_map('trim', explode('|', $r));
    return (bool) array_intersect($alvos, array_map('strval', (array) $v));
}

/* ---------- funil ---------- */
function cur_status_salvar(string $id, array $d): array
{
    $c = cur_cand($id);
    $set = []; $p = []; $nota = [];
    if (isset($d['status'])) {
        if (!isset(CUR_STATUS[$d['status']])) throw new ErroApi('Etapa inválida.');
        if ($d['status'] !== $c['status']) { $set[] = 'status = ?'; $p[] = $d['status']; $nota[] = 'Etapa: ' . CUR_STATUS[$c['status']] . ' → ' . CUR_STATUS[$d['status']]; }
    }
    if (array_key_exists('nota_entrevista', $d)) {
        $n = $d['nota_entrevista'] === '' || $d['nota_entrevista'] === null ? null : (float) str_replace(',', '.', (string) $d['nota_entrevista']);
        if ($n !== null && ($n < 0 || $n > 10)) throw new ErroApi('Nota da entrevista de 0 a 10.');
        $set[] = 'nota_entrevista = ?'; $p[] = $n;
        if ($n !== null && (float) $c['nota_entrevista'] !== $n) $nota[] = 'Nota da entrevista: ' . str_replace('.', ',', (string) $n);
    }
    if (!$set) return cur_ficha($id);
    q('UPDATE cur_candidatos SET ' . implode(', ', $set) . ', lido_em = COALESCE(lido_em, ?) WHERE id = ?', [...$p, agora_sql(), $id]);
    if ($nota) q('INSERT INTO cur_notas (id, candidato_id, texto, usuario_id, criado_em) VALUES (?,?,?,?,?)', [uuid(), $id, implode("\n", $nota), CtxCur::$u['id'], agora_sql()]);
    auditar('curriculos', 'cur_candidatos', $id, 'status', CtxCur::$u['id'], ['status' => $c['status'], 'nota_entrevista' => $c['nota_entrevista']], $d);
    return cur_ficha($id);
}

/* ---------- ficha estruturada ---------- */
function cur_mes(?string $s): ?int
{
    if (!$s || !preg_match('/^(\d{4})-(\d{2})/', $s, $m)) return null;
    return (int) $m[1] * 12 + (int) $m[2] - 1;
}

/** Meses de experiência sem contar duas vezes períodos sobrepostos. $soArea: só as marcadas como da área pretendida. */
function cur_meses(array $exps, bool $soArea = false): int
{
    $hoje = (int) gmdate('Y') * 12 + (int) gmdate('n') - 1;
    $iv = [];
    foreach ($exps as $e) {
        if ($soArea && empty($e['na_area'])) continue;
        $a = cur_mes($e['inicio'] ?? null);
        if ($a === null) continue;
        $b = cur_mes($e['fim'] ?? null) ?? $hoje;
        if ($b >= $a) $iv[] = [$a, $b + 1];
    }
    usort($iv, fn ($x, $y) => $x[0] <=> $y[0]);
    $tot = 0; $fim = -1;
    foreach ($iv as [$a, $b]) { if ($a < $fim) $a = $fim; if ($b > $a) { $tot += $b - $a; $fim = $b; } }
    return $tot;
}

/** Limpa o perfil vindo da tela ou da IA para o formato fixo. */
function cur_perfil_limpo(array $p): array
{
    $t = fn ($v, $n = 200) => mb_substr(trim((string) $v), 0, $n);
    $lst = fn ($v, $n = 60) => array_values(array_slice(array_filter(array_map(fn ($x) => $t(is_array($x) ? implode(' ', $x) : $x, 120), (array) $v)), 0, $n));
    $mes = fn ($v) => preg_match('/^\d{4}-\d{2}/', (string) $v) ? substr((string) $v, 0, 7) : null;
    return [
        'experiencias' => array_values(array_slice(array_map(fn ($e) => ['empresa' => $t($e['empresa'] ?? '', 120), 'cargo' => $t($e['cargo'] ?? '', 120),
            'inicio' => $mes($e['inicio'] ?? ''), 'fim' => $mes($e['fim'] ?? ''), 'atividades' => $t($e['atividades'] ?? '', 600), 'na_area' => !empty($e['na_area'])],
            array_filter((array) ($p['experiencias'] ?? []), 'is_array')), 0, 30)),
        'formacao' => array_values(array_slice(array_map(fn ($f) => ['curso' => $t($f['curso'] ?? '', 120), 'instituicao' => $t($f['instituicao'] ?? '', 120), 'conclusao' => $t($f['conclusao'] ?? '', 20)],
            array_filter((array) ($p['formacao'] ?? []), 'is_array')), 0, 15)),
        'cursos' => $lst($p['cursos'] ?? []),
        'idiomas' => $lst($p['idiomas'] ?? [], 10),
        'habilidades' => $lst($p['habilidades'] ?? []),
        'disponibilidade' => $t($p['disponibilidade'] ?? ''),
        'pretensao' => $t($p['pretensao'] ?? '', 80),
        'referencias' => $lst($p['referencias'] ?? [], 10),
        'resumo' => $t($p['resumo'] ?? '', 600),
    ];
}

/** Grava o perfil. $auto: veio da extração (marca os campos como automáticos). Na edição, o campo que mudou deixa de ser automático. */
function cur_perfil_gravar(string $id, array $novo, bool $auto, array $tags = []): void
{
    $c = cur_cand($id);
    $antes = $c['perfil'] ? json_decode($c['perfil'], true) : [];
    $novo = cur_perfil_limpo($novo);
    $autoAntes = $c['perfil_auto'] ? json_decode($c['perfil_auto'], true) : [];
    if ($auto) $marcados = array_values(array_filter(CUR_PERFIL_CAMPOS, fn ($k) => $novo[$k] !== '' && $novo[$k] !== []));
    else $marcados = array_values(array_filter($autoAntes, fn ($k) => json_encode($antes[$k] ?? null) === json_encode($novo[$k] ?? null)));
    q('UPDATE cur_candidatos SET perfil = ?, perfil_auto = ?, exp_meses = ?, exp_area_meses = ?, perfil_em = ?, perfil_erro = NULL WHERE id = ?', [
        json_encode($novo, JSON_UNESCAPED_UNICODE), json_encode($marcados), cur_meses($novo['experiencias']), cur_meses($novo['experiencias'], true), agora_sql(), $id]);
    if ($tags) {
        $t = array_values(array_unique(array_filter(array_merge($c['tags'] ? explode(',', $c['tags']) : [], array_map(fn ($x) => mb_strtolower(cur_txt(str_replace(',', ' ', (string) $x), 30)), $tags)))));
        q('UPDATE cur_candidatos SET tags = ? WHERE id = ?', [mb_substr(implode(',', array_slice($t, 0, 12)), 0, 240), $id]);
    }
    auditar('curriculos', 'cur_candidatos', $id, $auto ? 'extracao' : 'perfil', CtxCur::$u['id'] ?? null, null, ['campos' => $auto ? $marcados : 'edição']);
}

function cur_perfil_salvar(string $id, array $p): array
{
    cur_perfil_gravar($id, $p, false);
    return cur_ficha($id);
}

/* ---------- extração pela IA (Claude) ---------- */
function cur_ia_ativa(): bool { return (bool) (cfg('anthropic_chave') || cfg('ia_fake')); }

/** Texto de um .docx (word/document.xml). */
function cur_docx_texto(string $bin): string
{
    if (!class_exists('ZipArchive')) return '';
    $tmp = tempnam(sys_get_temp_dir(), 'nmd'); file_put_contents($tmp, $bin);
    $z = new ZipArchive(); $t = '';
    if ($z->open($tmp) === true) { $x = (string) $z->getFromName('word/document.xml'); $z->close(); $t = html_entity_decode(strip_tags(str_replace(['</w:p>', '<w:tab/>'], ["\n", ' '], $x)), ENT_QUOTES | ENT_XML1, 'UTF-8'); }
    @unlink($tmp);
    return trim($t);
}

function cur_ia_prompt(string $area): string
{
    return "Você lê currículos para o Colégio Nova Meta (escola). Extraia os dados do currículo anexado. Área pretendida: \"$area\".\n"
        . "Responda SÓ com um objeto JSON, sem texto em volta, neste formato (deixe vazio o que não estiver no currículo, não invente):\n"
        . '{"experiencias":[{"empresa":"","cargo":"","inicio":"AAAA-MM","fim":"AAAA-MM ou vazio se atual","atividades":"","na_area":true}],'
        . '"formacao":[{"curso":"","instituicao":"","conclusao":"AAAA ou cursando"}],"cursos":[""],"idiomas":["Inglês - básico"],"habilidades":[""],'
        . '"disponibilidade":"","pretensao":"","referencias":["Nome - contato - relação"],'
        . '"resumo":"3 linhas objetivas sobre o perfil para a seleção","tags":["até 5 etiquetas curtas, ex.: experiência em cozinha escolar"]}' . "\n"
        . "na_area = a experiência tem a ver com a área pretendida. Datas só com mês e ano; se só houver o ano, use -01.";
}

/** Chama a API do Claude com o currículo. Devolve o perfil (array) ou lança RuntimeException. */
function cur_ia_extrair(string $bin, string $mime, string $area): array
{
    if (cfg('ia_fake')) {
        return ['experiencias' => [['empresa' => 'Escola Exemplo', 'cargo' => 'Auxiliar', 'inicio' => '2020-01', 'fim' => '2022-12', 'atividades' => 'Apoio', 'na_area' => true],
            ['empresa' => 'Loja Exemplo', 'cargo' => 'Vendedor', 'inicio' => '2022-06', 'fim' => '', 'atividades' => 'Vendas', 'na_area' => false]],
            'formacao' => [['curso' => 'Ensino médio', 'instituicao' => 'EE Exemplo', 'conclusao' => '2019']], 'cursos' => ['Boas práticas'], 'idiomas' => [], 'habilidades' => ['Organização'],
            'disponibilidade' => 'Manhã', 'pretensao' => '', 'referencias' => [], 'resumo' => 'Perfil de teste.', 'tags' => ['teste ia']];
    }
    if ($mime === 'application/pdf') $doc = ['type' => 'document', 'source' => ['type' => 'base64', 'media_type' => 'application/pdf', 'data' => base64_encode($bin)]];
    elseif (in_array($mime, ['image/jpeg', 'image/png'], true)) $doc = ['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => $mime, 'data' => base64_encode($bin)]];
    elseif (str_contains($mime, 'wordprocessingml') && ($tx = cur_docx_texto($bin)) !== '') $doc = ['type' => 'text', 'text' => "Currículo:\n" . mb_substr($tx, 0, 60000)];
    else throw new RuntimeException('Formato sem leitura automática (.doc antigo). Preencha a ficha à mão.');
    $corpo = [
        'model' => (string) cfg('anthropic_modelo', 'claude-opus-5-5'),
        'max_tokens' => 4096,
        'output_config' => ['effort' => 'low'],
        'fallbacks' => 'default',
        'messages' => [['role' => 'user', 'content' => [$doc, ['type' => 'text', 'text' => cur_ia_prompt($area)]]]],
    ];
    $c = curl_init('https://api.anthropic.com/v1/messages');
    curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 120, CURLOPT_POSTFIELDS => json_encode($corpo),
        CURLOPT_HTTPHEADER => ['content-type: application/json', 'anthropic-version: 2023-06-01', 'anthropic-beta: server-side-fallback-2026-07-01', 'x-api-key: ' . cfg('anthropic_chave')]]);
    $r = curl_exec($c);
    $st = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    if ($r === false) throw new RuntimeException('Sem conexão com a IA: ' . curl_error($c));
    $j = json_decode((string) $r, true) ?: [];
    if ($st !== 200) throw new RuntimeException('IA recusou (' . $st . '): ' . mb_substr((string) ($j['error']['message'] ?? $r), 0, 200));
    if (($j['stop_reason'] ?? '') === 'refusal') throw new RuntimeException('A IA não leu este arquivo. Preencha a ficha à mão.');
    $txt = '';
    foreach ((array) ($j['content'] ?? []) as $b) if (($b['type'] ?? '') === 'text') $txt .= $b['text'];
    $a = strpos($txt, '{'); $b = strrpos($txt, '}');
    $p = $a !== false && $b > $a ? json_decode(substr($txt, $a, $b - $a + 1), true) : null;
    if (!is_array($p)) throw new RuntimeException('A IA não devolveu a ficha no formato esperado. Tente de novo.');
    return $p;
}

/** Lê o currículo mais recente do candidato e preenche a ficha. */
function cur_extrair(string $id): array
{
    $c = cur_cand($id);
    if (!cur_ia_ativa()) throw new ErroApi('Leitura automática desligada: falta a chave da IA (anthropic_chave) na configuração do servidor. Preencha a ficha à mão.');
    $i = q('SELECT * FROM cur_inscricoes WHERE candidato_id = ? ORDER BY criado_em DESC LIMIT 1', [$id])->fetch();
    if (!$i) throw new ErroApi('Este candidato não tem currículo anexado.');
    $bin = null;
    if ($i['arquivo_local_id']) { $a = q('SELECT caminho FROM arquivos WHERE id = ?', [$i['arquivo_local_id']])->fetch(); $bin = $a ? @file_get_contents(arquivos_dir() . '/' . $a['caminho']) : null; }
    elseif ($i['drive_id']) { try { $bin = drive_baixar($i['drive_id']); } catch (Throwable $e) { $bin = null; } }
    if (!$bin) throw new ErroApi('Não deu para abrir o arquivo do currículo agora.');
    try {
        $p = cur_ia_extrair($bin, (string) $i['arquivo_mime'], trim($i['area_nome'] . ' ' . ($i['cargo_nome'] ?? '')));
    } catch (RuntimeException $e) {
        q('UPDATE cur_candidatos SET perfil_erro = ? WHERE id = ?', [mb_substr($e->getMessage(), 0, 300), $id]);
        throw new ErroApi($e->getMessage());
    }
    auditar_origem('integracao');
    cur_perfil_gravar($id, $p, true, array_slice((array) ($p['tags'] ?? []), 0, 5));
    return cur_ficha($id);
}

/* ---------- candidatos de teste ---------- */
/** PDF de uma página com linhas de texto (currículo de exemplo). */
function cur_pdf_simples(array $linhas): string
{
    $esc = fn ($s) => str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], mb_convert_encoding($s, 'Windows-1252', 'UTF-8'));
    $txt = "BT /F1 12 Tf 50 790 Td 16 TL\n";
    foreach ($linhas as $l) $txt .= '(' . $esc($l) . ") '\n";
    $txt .= 'ET';
    $obj = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Length ' . strlen($txt) . " >>\nstream\n$txt\nendstream"];
    $pdf = "%PDF-1.4\n"; $pos = [];
    foreach ($obj as $i => $o) { $pos[] = strlen($pdf); $pdf .= ($i + 1) . " 0 obj\n$o\nendobj\n"; }
    $x = strlen($pdf);
    $pdf .= "xref\n0 " . (count($obj) + 1) . "\n0000000000 65535 f \n";
    foreach ($pos as $p) $pdf .= sprintf("%010d 00000 n \n", $p);
    return $pdf . "trailer\n<< /Size " . (count($obj) + 1) . " /Root 1 0 R >>\nstartxref\n$x\n%%EOF";
}

function cur_teste_criar(): array
{
    $n = 0; $agora = agora_sql();
    $exemplos = [
        'professores' => ['Ana Teste Souza', 'Professora', 'Colégio Exemplo', 'Professora de Matemática', ['Licenciatura em Matemática']],
        'administrativo' => ['Bruno Teste Lima', 'Assistente administrativo', 'Escola Exemplo', 'Auxiliar de secretaria', ['Técnico em Administração']],
        'apoio' => ['Carla Teste Rocha', 'Auxiliar de limpeza', 'Condomínio Exemplo', 'Auxiliar de serviços gerais', ['Ensino médio']],
        'cozinha' => ['Diego Teste Alves', 'Cozinheiro', 'Restaurante Exemplo', 'Auxiliar de cozinha', ['Curso de boas práticas de manipulação']],
        'cantina' => ['Elisa Teste Melo', 'Atendente', 'Lanchonete Exemplo', 'Atendente de balcão', ['Ensino médio']],
    ];
    foreach (cur_estrutura(false) as $k => $a) {
        $slug = trim(preg_replace('/[^a-z0-9]+/', '-', strtr(mb_strtolower($a['nome']), ['ç' => 'c', 'ã' => 'a', 'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ê' => 'e', 'õ' => 'o'])), '-');
        $email = 'teste.' . $slug . '@exemplo.invalid';
        if (q('SELECT 1 FROM cur_candidatos WHERE email = ?', [$email])->fetchColumn()) continue;
        $ex = $exemplos[explode('-', $slug)[0]] ?? array_values($exemplos)[$k % count($exemplos)];
        [$nome, $cargoAtual, $emp, $cargoAnt, $form] = $ex;
        $cargo = $a['cargos'][0] ?? null;
        $resp = [];
        foreach ($a['perguntas'] as $p) {
            if ($p['cargo_id'] && $p['cargo_id'] !== ($cargo['id'] ?? null)) continue;
            $v = match ($p['tipo']) { 'opcoes' => $p['opcoes'][min(2, count($p['opcoes']) - 1)] ?? '', 'multipla' => array_slice($p['opcoes'], 0, 2), 'sim_nao' => 'Sim', 'numero' => '3',
                'data' => gmdate('Y-m-d', strtotime('+15 days')), 'upload' => '', 'paragrafo' => 'Gosto de trabalhar com crianças e quero crescer numa escola organizada. (resposta de teste)', default => 'Resposta de teste' };
            if ($v !== '' && $v !== []) $resp[] = ['id' => $p['id'], 'pergunta' => $p['rotulo'], 'tipo' => $p['tipo'], 'valor' => $v];
        }
        $cid = uuid(); $iid = uuid();
        q('INSERT INTO cur_candidatos (id, nome, email, telefone, cidade, bairro, nascimento, escolaridade, status, tags, teste, consentimento_em, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$cid, $nome . ' (' . $a['nome'] . ')', $email, '(11) 90000-0000', 'São Paulo', 'Centro', '1995-05-10', 'Médio completo', 'triado', 'teste', 1, $agora, $agora, $agora]);
        $pdf = cur_pdf_simples(['CURRÍCULO DE TESTE (fictício)', '', $nome, 'teste@exemplo.invalid · (11) 90000-0000 · São Paulo, Centro', '', 'OBJETIVO: ' . ($cargo['nome'] ?? $a['nome']), '',
            'EXPERIÊNCIA', $emp . ' — ' . $cargoAtual . ' (03/2022 – atual)', 'Empresa Antiga Exemplo — ' . $cargoAnt . ' (01/2019 – 02/2022)', '', 'FORMAÇÃO', ...$form, '', 'Documento gerado para testar o sistema.']);
        $local = cur_guardar_local($pdf, 'application/pdf', 'pdf', $iid);
        q('INSERT INTO cur_inscricoes (id, candidato_id, area_id, cargo_id, area_nome, cargo_nome, respostas, como_soube, arquivo_nome, arquivo_mime, arquivo_bytes, arquivo_local_id, drive_status, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$iid, $cid, $a['id'], $cargo['id'] ?? null, $a['nome'], $cargo['nome'] ?? null, json_encode($resp, JSON_UNESCAPED_UNICODE), 'Outro', 'Currículo de teste - ' . $a['nome'] . '.pdf', 'application/pdf', strlen($pdf), $local, 'SEM', $agora]);
        $perfil = ['experiencias' => [
            ['empresa' => $emp, 'cargo' => $cargoAtual, 'inicio' => '2022-03', 'fim' => '', 'atividades' => 'Atividades da função (exemplo).', 'na_area' => true],
            ['empresa' => 'Empresa Antiga Exemplo', 'cargo' => $cargoAnt, 'inicio' => '2019-01', 'fim' => '2022-02', 'atividades' => 'Apoio à equipe (exemplo).', 'na_area' => true]],
            'formacao' => array_map(fn ($f) => ['curso' => $f, 'instituicao' => 'Instituição Exemplo', 'conclusao' => '2018'], $form),
            'cursos' => ['Primeiros socorros'], 'idiomas' => ['Inglês - básico'], 'habilidades' => ['Pontualidade', 'Trabalho em equipe'],
            'disponibilidade' => 'Manhã e tarde', 'pretensao' => 'A combinar', 'referencias' => ['Maria Exemplo - (11) 90000-0001 - ex-gestora'],
            'resumo' => 'Candidato fictício para teste. Experiência de cerca de 6 anos na função, sendo os últimos em ' . $emp . '. Formação: ' . implode(', ', $form) . '.'];
        q('UPDATE cur_candidatos SET perfil = ?, perfil_auto = ?, exp_meses = ?, exp_area_meses = ?, perfil_em = ? WHERE id = ?', [json_encode(cur_perfil_limpo($perfil), JSON_UNESCAPED_UNICODE),
            json_encode(['experiencias', 'formacao', 'resumo']), cur_meses($perfil['experiencias']), cur_meses($perfil['experiencias'], true), $agora, $cid]);
        $n++;
    }
    auditar('curriculos', 'cur_candidatos', 'teste', 'insert', CtxCur::$u['id'], null, ['criados' => $n]);
    return ['criados' => $n] + cur_carregar();
}

function cur_teste_excluir(): array
{
    $ids = q('SELECT id FROM cur_candidatos WHERE teste = 1')->fetchAll(PDO::FETCH_COLUMN);
    foreach ($ids as $id) cur_apagar($id, 'candidato de teste');
    return ['excluidos' => count($ids)] + cur_carregar();
}

/** Inclui a área Cantina (pacote dez/2026) uma vez: separa da "Cozinha e Cantina". */
function cur_semear_cantina(): void
{
    if (cur_cfg('semeado_cantina') !== '') return;
    cur_cfg_set('semeado_cantina', '1');
    if (q("SELECT 1 FROM cur_areas WHERE nome = 'Cantina'")->fetchColumn()) return;
    $coz = q("SELECT id FROM cur_areas WHERE nome = 'Cozinha e Cantina'")->fetchColumn();
    if ($coz) {
        q("UPDATE cur_areas SET nome = 'Cozinha', descricao = 'Cozinheiro(a) e auxiliar de cozinha.' WHERE id = ?", [$coz]);
        q("UPDATE cur_cargos SET ativo = 0 WHERE area_id = ? AND nome = 'Atendente de cantina'", [$coz]);
        q("DELETE FROM cur_drive_pastas WHERE chave = ?", ['a:' . $coz]);
    }
    $aid = uuid();
    q('INSERT INTO cur_areas (id, nome, descricao, icone, ordem) VALUES (?,?,?,?,?)', [$aid, 'Cantina', 'Atendimento e caixa da cantina.', 'cozinha', 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM cur_areas')->fetchColumn()]);
    foreach (['Atendente de cantina', 'Caixa da cantina'] as $j => $c) q('INSERT INTO cur_cargos (id, area_id, nome, ordem) VALUES (?,?,?,?)', [uuid(), $aid, $c, $j + 1]);
    $exp = ['Sem experiência', 'Até 1 ano', '1 a 3 anos', '3 a 5 anos', 'Mais de 5 anos'];
    $pergs = [['Tempo de experiência com atendimento', 'opcoes', $exp, 1, 0, null], ['Tem experiência com caixa e troco?', 'sim_nao', null, 1, 0, null],
        ['Tem curso de boas práticas / manipulação de alimentos?', 'sim_nao', null, 0, 0, null], ['Turnos disponíveis', 'multipla', ['Manhã', 'Tarde', 'Integral'], 1, 0, null],
        ['Pode trabalhar no horário do intervalo (recreio)?', 'sim_nao', null, 1, 1, 'Não'], ['Por que você quer trabalhar no Colégio Nova Meta?', 'paragrafo', null, 0, 0, null]];
    foreach ($pergs as $j => [$r, $t, $op, $ob, $el, $es])
        q('INSERT INTO cur_perguntas (id, area_id, rotulo, tipo, opcoes, obrigatoria, eliminatoria, elimina_se, ordem) VALUES (?,?,?,?,?,?,?,?,?)',
            [uuid(), $aid, $r, $t, $op ? json_encode($op, JSON_UNESCAPED_UNICODE) : null, $ob, $el, $es, $j + 1]);
}
