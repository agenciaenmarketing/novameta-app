<?php
// Testes do Portal: Avisos, situação e histórico do aluno, Central de Compras e Painel da Direção.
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
// ---------- Portal: Avisos, alunos (situação e histórico), Central de Compras e Painel da Direção ----------
const SENHA = 'senha-teste-123';
$db = new PDO('mysql:host=127.0.0.1;port=' . (getenv('NM_DB_PORTA') ?: '3306') . ';dbname=nm_teste;charset=utf8mb4', 'nm', 'nm');
if (req('dono', 'auth/entrar', ['email' => 'dono@teste.com', 'senha' => SENHA])[0] !== 200) req('dono', 'auth/cadastrar', ['email' => 'dono@teste.com', 'senha' => SENHA, 'nome' => 'Dono']);
$uLim = convidar('plim', 'p-lim@teste.com', ['limpeza' => ['supervisao']]);
$uCoz = convidar('pcoz', 'p-coz@teste.com', ['cozinha' => ['cozinha']]);
$uSec = convidar('psec', 'p-sec@teste.com', ['uniforme' => ['secretaria']]);

// Avisos
ok(req('plim', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'x', 'texto' => 'y']])[0] === 403, 'só o administrador cria aviso');
ok(req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'Só setor', 'texto' => 'y', 'publico_tipo' => 'setor']])[0] === 400, 'público sem destino recusado');
ok(req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'L', 'texto' => 'y', 'links' => ['javascript:alert(1)']]])[0] === 400, 'link precisa ser https');
$r = req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'Reunião geral', 'texto' => 'Sexta às 8h.', 'categoria' => 'Geral', 'prioridade' => 2, 'exige_leitura' => true,
    'links' => ['https://www.youtube.com/watch?v=abc'], 'anexos_novos' => [['nome' => 'pauta.pdf', 'dados' => 'data:application/pdf;base64,' . base64_encode("%PDF-1.4\n%%EOF\n")]]]]);
ok($r[0] === 200 && count($r[1]['avisos']) === 1 && count($r[1]['avisos'][0]['anexos']) === 1, 'cria aviso para todos com anexo', $r[1]);
$todos = $r[1]['avisos'][0];
req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'Só limpeza', 'texto' => 'Produtos novos.', 'publico_tipo' => 'setor', 'publico_valores' => ['limpeza'], 'fixado' => true]]);
req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'Para a secretaria', 'texto' => 'Pessoal.', 'publico_tipo' => 'pessoa', 'publico_valores' => [$uSec]]]);
req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'Futuro', 'texto' => 'Depois.', 'publicar_em' => gmdate('Y-m-d', time() + 5 * 86400) . 'T08:00']]);
req('dono', 'portal/aviso_salvar', ['aviso' => ['titulo' => 'Perfil cozinha', 'texto' => 'Uniforme branco.', 'publico_tipo' => 'perfil', 'publico_valores' => ['cozinha']]]);
$al = array_column(req('plim', 'portal/avisos', [])[1]['avisos'], 'titulo');
ok($al[0] === 'Só limpeza' && in_array('Reunião geral', $al, true) && !in_array('Para a secretaria', $al, true) && !in_array('Futuro', $al, true) && !in_array('Perfil cozinha', $al, true), 'limpeza vê o do setor (fixado no topo) e o geral', $al);
$ac = array_column(req('pcoz', 'portal/avisos', [])[1]['avisos'], 'titulo');
ok(in_array('Perfil cozinha', $ac, true) && !in_array('Só limpeza', $ac, true), 'aviso por perfil', $ac);
ok(in_array('Para a secretaria', array_column(req('psec', 'portal/avisos', [])[1]['avisos'], 'titulo'), true), 'aviso por pessoa');
$g = req('dono', 'portal/avisos', ['gestao' => true])[1];
ok(in_array('agendado', array_column($g['avisos'], 'situacao'), true), 'gestão vê o agendado');
$hj = req('plim', 'portal/hoje', [])[1];
ok($hj['avisos_nao_lidos'] === 2 && $hj['itens'][0]['bu'] === 'avisos', 'aviso novo aparece no Hoje', $hj['avisos_nao_lidos']);
$c = curl_init(getenv('NM_URL') . '/api/arquivo?id=' . $todos['anexos'][0]['id']); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => $jarras['plim']]);
ok(str_starts_with((string) curl_exec($c), '%PDF'), 'quem recebe abre o anexo');
$sl = array_values(array_filter($g['avisos'], fn ($a) => $a['titulo'] === 'Para a secretaria'))[0];
$fut = array_values(array_filter($g['avisos'], fn ($a) => $a['titulo'] === 'Futuro'))[0];
ok(req('plim', 'portal/aviso_ler', ['id' => $sl['id']])[0] === 404 && req('plim', 'portal/aviso_ler', ['id' => $fut['id']])[0] === 404, 'não lê aviso que não é para ele');
$rl = req('plim', 'portal/aviso_ler', ['id' => $todos['id']]);
ok(($rl[1]['nao_lidos'] ?? null) === 1, 'confirma leitura', $rl);
$lt = req('dono', 'portal/aviso_leituras', ['id' => $todos['id']])[1]['pessoas'];
$lidos = array_filter($lt, fn ($p) => $p['lido_em']);
ok(count($lt) >= 4 && count($lidos) === 1 && array_values($lidos)[0]['id'] === $uLim, 'relatório: quem leu e quem não leu', $lt);
ok(req('plim', 'portal/aviso_leituras', ['id' => $todos['id']])[0] === 403, 'relatório só para a gestão');
req('dono', 'portal/aviso_excluir', ['id' => $fut['id']]);
ok(!in_array('Futuro', array_column(req('dono', 'portal/avisos', ['gestao' => true])[1]['avisos'], 'titulo'), true), 'exclui aviso');

// Alunos
$tid = $db->query('SELECT id FROM turmas LIMIT 1')->fetchColumn();
if (!$tid) { $tid = 'a0000000-0000-4000-8000-000000000001'; $db->exec("INSERT INTO turmas (id, nome, segmento, ano_letivo) VALUES ('$tid', '5º A', 'fund1', 2026)"); }
$db->exec("INSERT INTO alunos (id, matricula, nome, turma_id) VALUES ('b0000000-0000-4000-8000-000000000001', 'T-001', 'Zeca Teste Situação', '$tid')");
$aid = 'b0000000-0000-4000-8000-000000000001';
ok(req('plim', 'portal/alunos', [])[0] === 403, 'sem acesso a alunos: 403');
$l = req('psec', 'portal/alunos', ['q' => 'Zeca Teste'])[1];
ok(count($l['alunos']) === 1 && $l['alunos'][0]['situacao'] === 'ativo' && $l['pode_editar'], 'lista alunos com situação', $l['alunos']);
ok(req('psec', 'portal/aluno_situacao', ['id' => $aid, 'situacao' => 'ex_aluno'])[0] === 400, 'mudar situação exige motivo');
ok(req('psec', 'portal/aluno_situacao', ['id' => $aid, 'situacao' => 'ex_aluno', 'data' => '2026-12-10', 'motivo' => 'Mudou de cidade'])[0] === 200, 'vira ex-aluno');
ok(req('psec', 'portal/aluno_anotar', ['id' => $aid, 'tipo' => 'ocorrencia', 'texto' => 'Esqueceu o material.', 'data' => '2026-11-01'])[0] === 200, 'registra ocorrência');
$f = req('psec', 'portal/ficha', ['id' => $aid])[1];
ok($f['aluno']['situacao'] === 'ex_aluno' && (int) $f['aluno']['ano_saida'] === 2026 && (int) $f['aluno']['ativo'] === 0 && count($f['historico']) === 2 && $f['historico'][0]['tipo'] === 'saida' && $f['historico'][0]['texto'] === 'Mudou de cidade', 'histórico preservado na ficha', $f);
ok(count(req('psec', 'portal/alunos', ['situacao' => 'ex_aluno'])[1]['alunos']) === 1 && !in_array($aid, array_column(req('psec', 'portal/alunos', ['situacao' => 'ativo'])[1]['alunos'], 'id'), true), 'filtra Ativo / Ex-aluno');
ok(count(req('psec', 'portal/alunos', ['ano_saida' => 2026])[1]['alunos']) === 1, 'filtra por ano de saída');
$c = curl_init(getenv('NM_URL') . '/api/portal/alunos_csv?situacao=ex_aluno'); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => $jarras['psec']]);
$csv = (string) curl_exec($c);
ok(str_contains($csv, 'Zeca Teste Situação') && str_contains($csv, 'Ex-aluno'), 'exporta CSV filtrado', substr($csv, 0, 200));
ok(req('dono', 'portal/config_salvar', ['alunos_situacoes' => [['k' => 'ativo', 'nome' => 'Ativo']]])[0] === 400, 'não tira situação em uso');
$cf = req('dono', 'portal/config_salvar', ['alunos_situacoes' => array_merge(req('dono', 'portal/config', [])[1]['alunos_situacoes'], [['nome' => 'Bolsista em análise']]), 'avisos_categorias' => ['Geral', 'Festas']])[1];
ok(in_array('bolsista_em_analise', array_column($cf['alunos_situacoes'], 'k'), true) && $cf['avisos_categorias'] === ['Geral', 'Festas'], 'situações e categorias editáveis', $cf['alunos_situacoes']);
$au = req('dono', 'portal/auditoria', ['bu' => 'portal', 'de' => '2000-01-01', 'ate' => '2100-01-01', 'q' => 'Mudou de cidade'])[1];
ok($au['total'] >= 1, 'mudança de situação na auditoria', $au);

// Central de Compras
$db->exec("INSERT INTO man_tarefas (id, titulo, local, material, prioridade, status, criado_em, atualizado_em) VALUES ('c0000000-0000-4000-8000-000000000001', 'Trocar torneira', 'Banheiro 2', '1 torneira de mesa', 2, 'falta_material', NOW(3), NOW(3))");
ok(req('plim', 'portal/compras', [])[0] === 403, 'compras só para a Direção');
$cp = req('dono', 'portal/compras', [])[1];
$mods = array_unique(array_column($cp['itens'], 'modulo'));
ok(in_array('limpeza', $mods, true) && in_array('manutencao', $mods, true), 'compras junta limpeza e manutenção', $mods);
$it = array_values(array_filter($cp['itens'], fn ($i) => $i['modulo'] === 'limpeza'))[0];
$cp = req('dono', 'portal/compra_status', ['chave' => $it['chave'], 'status' => 'pedido', 'qtd' => 10])[1];
ok(array_values(array_filter($cp['itens'], fn ($i) => $i['chave'] === $it['chave']))[0]['status'] === 'pedido', 'marca pedido');
$antes = (float) $db->query('SELECT estoque FROM est_produtos WHERE id = ' . (int) substr($it['chave'], 4))->fetchColumn();
req('dono', 'portal/compra_status', ['chave' => $it['chave'], 'status' => 'recebido', 'qtd' => 10]);
ok((float) $db->query('SELECT estoque FROM est_produtos WHERE id = ' . (int) substr($it['chave'], 4))->fetchColumn() === $antes + 10, 'recebido lança entrada no estoque');
$mi = array_values(array_filter($cp['itens'], fn ($i) => $i['modulo'] === 'manutencao'))[0];
req('dono', 'portal/compra_status', ['chave' => $mi['chave'], 'status' => 'pedido']);
req('dono', 'portal/compra_status', ['chave' => $mi['chave'], 'status' => 'recebido']);
ok($db->query("SELECT status FROM man_tarefas WHERE id = '" . substr($mi['chave'], 4) . "'")->fetchColumn() === 'a_fazer', 'material recebido devolve a tarefa para A fazer');
ok(req('dono', 'portal/compra_status', ['chave' => 'xyz:1', 'status' => 'pedido'])[0] === 400, 'item inválido');

// Painel da Direção
$pn = req('dono', 'portal/painel', [])[1];
ok(isset($pn['limpeza']['feitas'], $pn['manutencao']['urgentes'], $pn['checkin']['abertura'], $pn['avisos_sem_leitura']['avisos']) && $pn['avisos_sem_leitura']['avisos'] >= 1, 'painel da direção', $pn);
ok(req('plim', 'portal/painel', [])[0] === 403, 'painel só para a Direção');

echo $falhas ? "\n$falhas falha(s)\n" : "\nPortal: todos os testes passaram\n";
exit($falhas ? 1 : 0);
