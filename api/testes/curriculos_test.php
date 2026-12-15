<?php
// Testes da BU Currículos: formulário público, ficha por e-mail, Drive (pasta falsa nos testes), editor, LGPD.
// Roda depois de api_test.php (usa o dono já cadastrado).
declare(strict_types=1);

$URL = getenv('NM_URL');
$falhas = 0;
$jarras = [];

function req(string $quem, string $rota, ?array $corpo = null, string $metodo = 'POST'): array
{
    global $URL, $jarras;
    $jarras[$quem] ??= tempnam(sys_get_temp_dir(), 'nmj');
    $c = curl_init($URL . '/api/' . $rota);
    curl_setopt_array($c, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $metodo,
        CURLOPT_COOKIEJAR => $jarras[$quem], CURLOPT_COOKIEFILE => $jarras[$quem],
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Requested-With: novameta'],
    ]);
    if ($corpo !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($corpo));
    $r = curl_exec($c);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode((string) $r, true)];
}
function ok(bool $cond, string $msg, mixed $info = null): void
{
    global $falhas;
    if ($cond) echo "ok: $msg\n"; else { echo "FALHOU: $msg" . ($info === null ? '' : ' → ' . json_encode($info, JSON_UNESCAPED_UNICODE)) . "\n"; $falhas++; }
}
function convidar(string $quem, string $email, array $papeis): string
{
    [, $r] = req('dono', 'portal/usuarios_convidar', ['email' => $email, 'nome' => ucfirst($quem), 'papeis' => $papeis]);
    parse_str((string) parse_url($r['link'], PHP_URL_QUERY), $qs);
    req($quem, 'auth/token', ['token' => $qs['token']]);
    req($quem, 'auth/senha', ['senha' => SENHA]);
    return $r['id'];
}
const SENHA = 'senha-teste-123';
// PNG 1x1
const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
if (req('dono', 'auth/entrar', ['email' => 'dono@teste.com', 'senha' => SENHA])[0] !== 200) req('dono', 'auth/cadastrar', ['email' => 'dono@teste.com', 'senha' => SENHA, 'nome' => 'Dono']);
const PDF = 'data:application/pdf;base64,JVBERi0xLjQKJSBjdXJyaWN1bG8gdGVzdGUKJSVFT0YK';

convidar('semc', 'sem-cur@teste.com', ['cozinha' => ['consulta']]);
ok(req('semc', 'curriculos/carregar', [])[0] === 403, 'sem papel nos currículos: 403');
ok(req('anon', 'curriculos/carregar', [])[0] === 401, 'painel exige login');

// formulário público (sem login)
[$s, $pub] = req('anon', 'curriculos/publico', null, 'GET');
ok($s === 200 && count($pub['areas']) === 5 && count($pub['areas'][0]['cargos']) >= 1 && count($pub['areas'][0]['perguntas']) >= 3, 'formulário público com 5 áreas (inclui Cantina), cargos e perguntas', $pub);
$area = $pub['areas'][0]; $cargo = $area['cargos'][0]['id'];
$resp = [];
foreach ($area['perguntas'] as $p) if ($p['obrigatoria']) $resp[$p['id']] = match ($p['tipo']) { 'multipla' => [$p['opcoes'][1]], 'opcoes' => $p['opcoes'][0], 'sim_nao' => 'Sim', default => 'Licenciatura em Letras' };
$base = ['area_id' => $area['id'], 'cargo_id' => $cargo, 'nome' => 'Maria da Silva', 'email' => 'Maria@Exemplo.com', 'telefone' => '(11) 98888-7777',
    'nascimento' => '1990-05-10', 'cidade' => 'São Paulo', 'escolaridade' => 'Superior completo', 'respostas' => $resp, 'arquivo' => ['nome' => 'cv.pdf', 'dados' => PDF], 'aceite' => true];
ok(req('anon', 'curriculos/candidatar', ['aceite' => false] + $base)[0] === 400, 'sem autorização LGPD recusado');
ok(req('anon', 'curriculos/candidatar', ['respostas' => []] + $base)[0] === 400, 'pergunta obrigatória sem resposta recusada');
ok(req('anon', 'curriculos/candidatar', ['arquivo' => ['dados' => base64_encode('texto qualquer')]] + $base)[0] === 400, 'arquivo que não é PDF/Word/foto recusado');
ok(req('anon', 'curriculos/candidatar', ['cargo_id' => ''] + $base)[0] === 400, 'cargo obrigatório quando a área tem cargos');
$r = req('anon', 'curriculos/candidatar', $base);
ok($r[0] === 200 && $r[1]['ok'], 'candidato envia currículo sem login', $r[1]);
ok(req('anon', 'curriculos/candidatar', ['site' => 'http://spam'] + $base)[0] === 200, 'robô (campo escondido) recebe ok falso');

convidar('ger', 'ger-cur@teste.com', ['curriculos' => ['direcao']]);
convidar('sel', 'sel-cur@teste.com', ['curriculos' => ['selecao']]);
$c = req('ger', 'curriculos/carregar', [])[1];
ok($c['kpi']['total'] === 1 && $c['kpi']['novos'] === 1 && $c['drive']['conectado'] && $c['drive']['pendentes'] === 0, 'ficha criada, nova, arquivo já no Drive (teste)', $c);
$l = req('sel', 'curriculos/candidatos', ['q' => 'letras'])[1]['candidatos'];
ok(count($l) === 1 && $l[0]['email'] === 'maria@exemplo.com' && $l[0]['idade'] >= 30, 'busca acha pela resposta; e-mail em minúsculas', $l);
$id = $l[0]['id'];
ok(count(req('sel', 'curriculos/candidatos', ['area_id' => $pub['areas'][1]['id']])[1]['candidatos']) === 0, 'filtro por área');
$f = req('sel', 'curriculos/candidato', ['id' => $id])[1];
$insc = $f['inscricoes'][0];
ok($insc['arquivo']['drive'] === 'OK' && str_contains((string) $insc['arquivo']['link'], 'drive.google.com') && count($insc['respostas']) >= 3, 'inscrição com respostas e link do Drive', $f);
$pastas = glob(getenv('NM_DRIVE') . '/P*.json');
$nomes = array_map(fn ($x) => json_decode(file_get_contents($x), true)['nome'], $pastas);
ok(in_array('Currículos - Colégio Nova Meta', $nomes, true) && in_array($area['nome'], $nomes, true) && in_array($area['cargos'][0]['nome'], $nomes, true), 'pastas raiz / área / cargo criadas no Drive', $nomes);
$c2 = curl_init(getenv('NM_URL') . '/api/curriculos/arquivo?id=' . $insc['id']);
curl_setopt_array($c2, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => $jarras['sel']]);
$bin = curl_exec($c2);
ok(str_starts_with((string) $bin, '%PDF') && curl_getinfo($c2, CURLINFO_CONTENT_TYPE) === 'application/pdf', 'abre o currículo (vem do Drive)');
ok(req('sel', 'curriculos/carregar', [])[1]['kpi']['novos'] === 0, 'abrir a ficha marca como visto');

// segundo envio do mesmo e-mail: mesma ficha, nova inscrição
$a2 = $pub['areas'][1]; $r2 = [];
foreach ($a2['perguntas'] as $p) if ($p['obrigatoria']) $r2[$p['id']] = match ($p['tipo']) { 'multipla' => [$p['opcoes'][0]], 'opcoes' => $p['opcoes'][0], 'sim_nao' => 'Não', default => 'Administração' };
ok(req('anon', 'curriculos/candidatar', ['area_id' => $a2['id'], 'cargo_id' => $a2['cargos'][0]['id'], 'respostas' => $r2, 'email' => 'maria@exemplo.com'] + $base)[0] === 200, 'mesma pessoa em outra área');
$f = req('sel', 'curriculos/candidato', ['id' => $id])[1];
ok(count($f['inscricoes']) === 2 && req('sel', 'curriculos/carregar', [])[1]['kpi']['total'] === 1, 'uma ficha, duas inscrições');

// seleção: estrelas, favorito, etiquetas, anotação; não edita formulário
$f = req('sel', 'curriculos/candidato_salvar', ['id' => $id, 'dados' => ['avaliacao' => 4, 'favorito' => true, 'tags' => ['Entrevistar', 'inglês']]])[1];
ok($f['candidato']['avaliacao'] === 4 && $f['candidato']['favorito'] && $f['candidato']['tags'] === ['entrevistar', 'inglês'], 'seleção avalia, favorita e etiqueta', $f['candidato']);
ok(count(req('sel', 'curriculos/nota', ['id' => $id, 'texto' => 'Liguei, entrevista dia 20.'])[1]['notas']) === 1, 'anotação');
ok(count(req('sel', 'curriculos/candidatos', ['q' => 'entrevista dia'])[1]['candidatos']) === 1, 'busca acha pela anotação');
ok(req('sel', 'curriculos/area_salvar', ['area' => ['nome' => 'X']])[0] === 403, 'seleção não edita o formulário');
ok(req('sel', 'curriculos/candidato_excluir', ['id' => $id])[0] === 403, 'seleção não exclui');

// editor (gestão)
$ar = req('ger', 'curriculos/area_salvar', ['area' => ['nome' => 'Esportes', 'descricao' => 'Escolinhas', 'icone' => 'brilho']])[1]['areas'];
$esp = array_values(array_filter($ar, fn ($a) => $a['nome'] === 'Esportes'))[0];
ok($esp['icone'] === 'brilho' && $esp['ativo'], 'gestão cria área');
$ar = req('ger', 'curriculos/cargo_salvar', ['cargo' => ['area_id' => $esp['id'], 'nome' => 'Professor de futsal']])[1]['areas'];
ok(req('ger', 'curriculos/pergunta_salvar', ['pergunta' => ['area_id' => $esp['id'], 'rotulo' => 'Tem CREF?', 'tipo' => 'opcoes', 'opcoes' => ['Sim']]])[0] === 400, 'opções: mínimo 2');
$ar = req('ger', 'curriculos/pergunta_salvar', ['pergunta' => ['area_id' => $esp['id'], 'rotulo' => 'Tem CREF?', 'tipo' => 'sim_nao', 'obrigatoria' => true]])[1]['areas'];
$ar = req('ger', 'curriculos/pergunta_salvar', ['pergunta' => ['area_id' => $esp['id'], 'rotulo' => 'Modalidades', 'tipo' => 'multipla', 'opcoes' => ['Futsal', 'Vôlei', 'Judô']]])[1]['areas'];
$esp = array_values(array_filter($ar, fn ($a) => $a['nome'] === 'Esportes'))[0];
ok(count($esp['perguntas']) === 2 && count($esp['cargos']) === 1, 'perguntas e cargo na área nova', $esp);
$ar = req('ger', 'curriculos/mover', ['tipo' => 'pergunta', 'id' => $esp['perguntas'][1]['id'], 'dir' => -1])[1]['areas'];
$esp2 = array_values(array_filter($ar, fn ($a) => $a['nome'] === 'Esportes'))[0];
ok($esp2['perguntas'][0]['rotulo'] === 'Modalidades', 'muda a ordem das perguntas');
$pub2 = req('anon', 'curriculos/publico', null, 'GET')[1];
ok(count($pub2['areas']) === 6, 'área nova aparece no formulário público');
req('ger', 'curriculos/area_salvar', ['area' => ['ativo' => false] + $esp2]);
ok(count(req('anon', 'curriculos/publico', null, 'GET')[1]['areas']) === 5, 'área oculta some do formulário');

// Drive desconectado no meio: fica PENDENTE (não perde o currículo) - simulado pelo envio sem drive no config? (pasta falsa sempre conectada)
// LGPD: exclusão apaga a ficha e os arquivos do Drive
$arqs = count(glob(getenv('NM_DRIVE') . '/P*/F' . str_repeat('?', 16), GLOB_NOSORT));
ok($arqs === 2, 'dois arquivos no Drive', $arqs);
ok(req('ger', 'curriculos/candidato_excluir', ['id' => $id])[0] === 200, 'gestão exclui (LGPD)');
ok(count(glob(getenv('NM_DRIVE') . '/P*/F' . str_repeat('?', 16), GLOB_NOSORT)) === 0 && req('ger', 'curriculos/carregar', [])[1]['kpi']['total'] === 0, 'ficha e arquivos do Drive apagados');

// limite por aparelho
for ($i = 0; $i < 5; $i++) $ult = req('anon', 'curriculos/candidatar', ['email' => "x$i@exemplo.com"] + $base)[0];
ok($ult === 429, 'limite de envios por hora', $ult);

// ---------- pacote dez/2026: Cantina, eliminatória, upload, funil, ficha, filtros, teste, Drive ----------
$db = new PDO('mysql:host=127.0.0.1;port=' . (getenv('NM_DB_PORTA') ?: '3306') . ';dbname=nm_teste;charset=utf8mb4', 'nm', 'nm');
$db->exec('DELETE FROM cur_envios');
$pub = req('anon', 'curriculos/publico', null, 'GET')[1];
$cant = array_values(array_filter($pub['areas'], fn ($a) => $a['nome'] === 'Cantina'))[0] ?? null;
$coz = array_values(array_filter($pub['areas'], fn ($a) => $a['nome'] === 'Cozinha'))[0] ?? null;
ok($cant && $coz && !in_array('Atendente de cantina', array_column($coz['cargos'], 'nome'), true), 'Cantina separada da Cozinha');
ok(!array_key_exists('elimina_se', $cant['perguntas'][0]), 'público não vê a regra eliminatória');
$rc = [];
foreach ($cant['perguntas'] as $p) if ($p['obrigatoria']) $rc[$p['id']] = match ($p['tipo']) { 'multipla' => ['Manhã'], 'opcoes' => $p['opcoes'][0], 'sim_nao' => str_contains($p['rotulo'], 'intervalo') ? 'Não' : 'Sim', default => 'x' };
$bc = ['area_id' => $cant['id'], 'cargo_id' => $cant['cargos'][0]['id'], 'nome' => 'João Recreio', 'email' => 'joao@exemplo.com', 'telefone' => '(11) 97777-6666',
    'nascimento' => '1998-01-01', 'cidade' => 'São Paulo', 'bairro' => 'Vila Teste', 'escolaridade' => 'Médio completo', 'respostas' => $rc, 'arquivo' => ['nome' => 'cv.pdf', 'dados' => PDF], 'aceite' => true];
ok(req('anon', 'curriculos/candidatar', $bc)[0] === 200, 'candidato da Cantina envia');
$jo = req('sel', 'curriculos/candidatos', ['q' => 'João Recreio'])[1]['candidatos'][0] ?? null;
ok($jo && $jo['status'] === 'reprovado' && $jo['eliminada'], 'eliminatória reprova sozinho', $jo);
$fj = req('sel', 'curriculos/candidato', ['id' => $jo['id']])[1];
ok(str_contains((string) $fj['inscricoes'][0]['eliminacao'], 'intervalo') && str_contains($fj['notas'][0]['texto'] ?? '', 'eliminatória'), 'motivo da eliminação na ficha', $fj['inscricoes'][0]);

// gestão: eliminatória e upload no editor
convidar('con', 'con-cur@teste.com', ['curriculos' => ['consulta']]);
ok(req('ger', 'curriculos/pergunta_salvar', ['pergunta' => ['area_id' => $cant['id'], 'rotulo' => 'Anos de experiência', 'tipo' => 'numero', 'eliminatoria' => true, 'elimina_se' => 'abc']])[0] === 400, 'regra numérica inválida recusada');
ok(req('ger', 'curriculos/pergunta_salvar', ['pergunta' => ['area_id' => $cant['id'], 'rotulo' => 'Certificado de boas práticas', 'tipo' => 'upload']])[0] === 200, 'pergunta de upload');
$cant2 = array_values(array_filter(req('anon', 'curriculos/publico', null, 'GET')[1]['areas'], fn ($a) => $a['nome'] === 'Cantina'))[0];
$up = array_values(array_filter($cant2['perguntas'], fn ($p) => $p['tipo'] === 'upload'))[0];
$rc2 = $rc; foreach ($cant2['perguntas'] as $p) if (str_contains($p['rotulo'], 'intervalo')) $rc2[$p['id']] = 'Sim';
$rc2[$up['id']] = ['nome' => 'certificado.png', 'dados' => FOTO];
ok(req('anon', 'curriculos/candidatar', ['respostas' => $rc2, 'email' => 'lia@exemplo.com', 'nome' => 'Lia Anexo'] + $bc)[0] === 200, 'envia com anexo');
$li = req('sel', 'curriculos/candidatos', ['q' => 'Lia Anexo'])[1]['candidatos'][0];
ok($li['status'] === 'novo' && !$li['eliminada'], 'sem eliminação fica Novo', $li);
$fl = req('sel', 'curriculos/candidato', ['id' => $li['id']])[1];
$ax = array_values(array_filter($fl['inscricoes'][0]['respostas'], fn ($r) => $r['tipo'] === 'upload'))[0]['valor'] ?? null;
$c3 = curl_init(getenv('NM_URL') . '/api/curriculos/arquivo?anexo=' . ($ax['arquivo_id'] ?? ''));
curl_setopt_array($c3, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => $jarras['sel']]);
$bin = curl_exec($c3);
ok(str_starts_with((string) $bin, "\x89PNG") && curl_getinfo($c3, CURLINFO_CONTENT_TYPE) === 'image/png', 'abre o anexo', $ax);

// funil e nota da entrevista
ok(req('sel', 'curriculos/status_salvar', ['id' => $li['id'], 'status' => 'xyz'])[0] === 400, 'etapa inválida');
ok(req('sel', 'curriculos/status_salvar', ['id' => $li['id'], 'nota_entrevista' => 11])[0] === 400, 'nota de 0 a 10');
$f = req('sel', 'curriculos/status_salvar', ['id' => $li['id'], 'status' => 'entrevista', 'nota_entrevista' => '8,5'])[1];
ok($f['candidato']['status'] === 'entrevista' && $f['candidato']['nota_entrevista'] === 8.5 && str_contains($f['notas'][0]['texto'], 'Entrevista'), 'muda etapa e nota da entrevista', $f['candidato']);
ok(req('con', 'curriculos/status_salvar', ['id' => $li['id'], 'status' => 'aprovado'])[0] === 403, 'consulta não muda etapa');

// ficha: extração (IA de teste) e edição
$f = req('sel', 'curriculos/extrair', ['id' => $li['id']])[1];
ok(($f['candidato']['perfil']['experiencias'][0]['empresa'] ?? '') === 'Escola Exemplo' && in_array('experiencias', $f['candidato']['perfil_auto'], true) && in_array('teste ia', $f['candidato']['tags'], true), 'extrai a ficha do currículo', $f['candidato']);
ok($f['candidato']['exp_area_meses'] === 36 && $f['candidato']['exp_meses'] > 36, 'tempo total e na área', [$f['candidato']['exp_meses'], $f['candidato']['exp_area_meses']]);
$pf = $f['candidato']['perfil']; $pf['pretensao'] = 'R$ 2.000'; $pf['resumo'] = 'Editado à mão.';
$f = req('sel', 'curriculos/perfil_salvar', ['id' => $li['id'], 'perfil' => $pf])[1];
ok($f['candidato']['perfil']['resumo'] === 'Editado à mão.' && !in_array('resumo', $f['candidato']['perfil_auto'], true) && in_array('experiencias', $f['candidato']['perfil_auto'], true), 'campo editado deixa de ser automático', $f['candidato']['perfil_auto']);

// filtros
ok(count(req('sel', 'curriculos/candidatos', ['status' => 'entrevista'])[1]['candidatos']) === 1, 'filtro por etapa');
ok(count(req('sel', 'curriculos/candidatos', ['exp_min' => 4])[1]['candidatos']) === 1 && count(req('sel', 'curriculos/candidatos', ['exp_min' => 30])[1]['candidatos']) === 0, 'filtro por tempo de experiência');
ok(count(req('sel', 'curriculos/candidatos', ['bairro' => 'Vila Teste'])[1]['candidatos']) === 2, 'filtro por bairro');
ok(count(req('sel', 'curriculos/candidatos', ['tag' => 'teste ia'])[1]['candidatos']) === 1, 'filtro por etiqueta');
$cg = req('sel', 'curriculos/carregar', [])[1];
ok(($cg['por_status']['reprovado'] ?? 0) >= 1 && in_array('Vila Teste', $cg['bairros'], true) && $cg['ia'] === true && isset($cg['status']['banco']), 'carga traz etapas, bairros e IA', array_diff_key($cg, ['areas' => 1]));
ok(in_array($cg['drive']['status'], ['conectado', 'erro', 'desconectado', 'nao_configurado'], true), 'status do Drive na carga', $cg['drive']);
$cg = req('ger', 'curriculos/drive_testar', [])[1];
ok($cg['drive']['status'] === 'conectado', 'testar conexão do Drive', $cg['drive']);

// candidatos de teste
ok(req('sel', 'curriculos/teste_criar', [])[0] === 403, 'seleção não cria teste');
$r = req('ger', 'curriculos/teste_criar', [])[1];
ok($r['criados'] === 5 && $r['testes'] === 5, 'um candidato de teste por área', ['criados' => $r['criados'] ?? null, 'testes' => $r['testes'] ?? null]);
ok(req('ger', 'curriculos/teste_criar', [])[1]['criados'] === 0, 'não duplica os de teste');
$t = req('ger', 'curriculos/candidatos', ['tag' => 'teste'])[1]['candidatos'];
$ft = req('ger', 'curriculos/candidato', ['id' => $t[0]['id']])[1];
ok($t[0]['teste'] && $ft['candidato']['perfil']['resumo'] !== '' && count($ft['inscricoes'][0]['respostas']) >= 3, 'teste com ficha, respostas e currículo', $ft['candidato']);
$c4 = curl_init(getenv('NM_URL') . '/api/curriculos/arquivo?id=' . $ft['inscricoes'][0]['id']);
curl_setopt_array($c4, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => $jarras['ger']]);
ok(str_starts_with((string) curl_exec($c4), '%PDF'), 'currículo de exemplo abre');
$r = req('ger', 'curriculos/teste_excluir', [])[1];
ok($r['excluidos'] === 5 && $r['testes'] === 0 && count(req('ger', 'curriculos/candidatos', ['q' => 'Lia Anexo'])[1]['candidatos']) === 1, 'exclui só os de teste');

$hj = req('ger', 'portal/hoje', [])[1];
ok((bool) array_filter($hj['itens'] ?? [], fn ($i) => $i['bu'] === 'curriculos'), 'portal mostra currículos novos', $hj);

echo $falhas ? "\n$falhas falha(s)\n" : "\nCurrículos: todos os testes passaram\n";
exit($falhas ? 1 : 0);
