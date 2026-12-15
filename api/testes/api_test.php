<?php
// Testes de permissão e regras da API (equivalentes a passeios/supabase/tests/rls_test.sql).
declare(strict_types=1);

$URL = getenv('NM_URL');
$falhas = 0;
$jarras = [];

function req(string $quem, string $metodo, string $rota, ?array $corpo = null): array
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
    $st = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    return [$st, json_decode((string) $r, true)];
}
function ok(bool $cond, string $msg): void
{
    global $falhas;
    if ($cond) echo "ok: $msg\n"; else { echo "FALHOU: $msg\n"; $falhas++; }
}
function sel(string $quem, string $t, array $f = []): array
{
    [$st, $r] = req($quem, 'POST', 'passeios/select', ['tabela' => $t, 'filtro' => $f ?: null]);
    if ($st !== 200) { echo "select $t ($quem): $st " . json_encode($r) . "\n"; return []; }
    return $r;
}
function op(string $quem, string $acao, array $corpo): array { return req($quem, 'POST', "passeios/$acao", $corpo); }
function erro(array $r): string { return (string) ($r[1]['error'] ?? ''); }

const P40 = '30000000-0000-4000-8000-000000000040';
const P41 = '30000000-0000-4000-8000-000000000041';
const P42 = '30000000-0000-4000-8000-000000000042';
const T1 = '10000000-0000-4000-8000-000000000001';
const SENHA = 'senha-teste-123';

// ---------- Sessão e bootstrap ----------
ok(req('anon', 'GET', 'saude')[0] === 200, 'API responde e migra');
ok(req('anon', 'GET', 'auth/eu')[1]['usuario'] === null, 'sem sessão: usuário nulo');
ok(req('anon', 'POST', 'passeios/select', ['tabela' => 'passeios'])[0] === 401, 'sem sessão: 401');
ok(req('x', 'POST', 'auth/cadastrar', ['email' => 'outro@teste.com', 'senha' => SENHA, 'nome' => 'X'])[0] === 403, 'primeiro cadastro só com o e-mail do dono');
ok(req('dono', 'POST', 'auth/cadastrar', ['email' => 'dono@teste.com', 'senha' => 'curta', 'nome' => 'Dono'])[0] === 400, 'senha curta recusada');
ok(req('dono', 'POST', 'auth/cadastrar', ['email' => 'dono@teste.com', 'senha' => SENHA, 'nome' => 'Dono'])[0] === 200, 'primeiro cadastro vira Direção');
$eu = req('dono', 'GET', 'auth/eu?bu=passeios')[1]['usuario'];
ok($eu['papeis'] === ['direcao'], 'dono é Direção do Passeios');
ok(req('y', 'POST', 'auth/cadastrar', ['email' => 'dono2@teste.com', 'senha' => SENHA])[0] === 403, 'segundo cadastro recusado (só convite)');
$c = curl_init($URL . '/api/passeios/select');
curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_POSTFIELDS => '{"tabela":"passeios"}', CURLOPT_COOKIEFILE => $jarras['dono']]);
curl_exec($c);
ok(curl_getinfo($c, CURLINFO_RESPONSE_CODE) === 403, 'POST sem cabeçalho do app recusado (CSRF)');

// ---------- Importação (seed fictício) ----------
$seed = json_decode(file_get_contents(getenv('NM_SEED')), true);
$seed['senhas'] = [];
foreach ($seed['profiles'] as $p) $seed['senhas'][$p['id']] = password_hash(SENHA, PASSWORD_BCRYPT);
$imp = op('dono', 'importar', ['dados' => $seed]);
ok($imp[0] === 200 && ($imp[1]['participacoes'] ?? 0) === 160, 'importação do seed: ' . json_encode($imp[1]));
ok(op('dono', 'importar', ['dados' => $seed])[0] === 400, 'importação só com banco vazio');
$usuarios = ['coord' => 'coordenacao@colegionovameta.com.br', 'fin' => 'financeiro@colegionovameta.com.br', 'dir' => 'direcao@colegionovameta.com.br', 'prof' => 'professora@colegionovameta.com.br'];
foreach ($usuarios as $q => $email) ok(req($q, 'POST', 'auth/entrar', ['email' => $email, 'senha' => SENHA])[0] === 200, "login $q (hash bcrypt importado)");
ok(req('z', 'POST', 'auth/entrar', ['email' => 'coordenacao@colegionovameta.com.br', 'senha' => 'errada123'])[0] === 401, 'senha errada recusada');
ok(count(sel('dir', 'profiles')) === 5, 'direção vê os 5 perfis');
ok(!array_key_exists('senha_hash', sel('dir', 'profiles')[0]), 'perfil não expõe senha');

// ---------- Coordenação ----------
ok(count(sel('coord', 'cobrancas')) === 0, 'coordenação não lê cobranças');
ok(count(sel('coord', 'custos_passeio')) === 0, 'coordenação não lê custos');
ok(count(sel('coord', 'participacoes')) === 160, 'coordenação lê todas as participações');
ok(count(op('coord', 'status_pagamento', ['passeio_id' => P40])[1]) > 0, 'coordenação vê pago/não pago');
$r = op('coord', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => P40], 'patch' => ['valor_final' => 1]]);
ok($r[0] === 403 && str_contains(erro($r), 'Direção'), 'coordenação não altera valor final');
ok(op('coord', 'update', ['tabela' => 'cobrancas', 'filtro' => ['passeio_id' => P40], 'patch' => ['status' => 'pago']])[1] === [], 'coordenação não edita cobrança');
$pend = array_values(array_filter(sel('coord', 'participacoes', ['passeio_id' => P40]), fn ($p) => $p['resposta'] === 'pendente'));
op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pend[0]['id']], 'patch' => ['resposta' => 'sim']]);
$r = op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['passeio_id' => P41], 'patch' => ['observacoes' => 'x']]);
ok($r[0] === 403 && str_contains(erro($r), 'somente leitura'), 'passeio fechado é somente leitura');
$r = op('coord', 'insert', ['tabela' => 'participacoes', 'linhas' => [['passeio_id' => P40, 'aluno_id' => $pend[1]['aluno_id']]]]);
ok($r[0] === 400 && str_contains(erro($r), 'já está'), 'aluno duplicado no evento: mensagem clara');
ok(op('coord', 'update', ['tabela' => 'passeios', 'filtro' => null, 'patch' => ['nome' => 'x']])[0] === 400, 'update sem filtro recusado');
ok(op('coord', 'select', ['tabela' => 'passeios', 'filtro' => ['nome; DROP TABLE x' => 1]])[0] === 400, 'coluna desconhecida no filtro recusada');

// ---------- Financeiro ----------
ok(count(array_filter(sel('fin', 'participacoes'), fn ($p) => $p['resposta'] !== 'sim')) === 0, 'financeiro só vê Sim');
$cobs = sel('fin', 'cobrancas', ['passeio_id' => P40]);
ok(count($cobs) > 0, 'financeiro lê cobranças');
$sims = array_filter(sel('coord', 'participacoes', ['passeio_id' => P40]), fn ($p) => $p['resposta'] === 'sim');
ok(count($cobs) === count($sims), 'toda participação Sim tem cobrança');
ok(count(sel('fin', 'custos_passeio')) === 0, 'financeiro não lê custos');
ok(op('fin', 'update', ['tabela' => 'participacoes', 'filtro' => ['passeio_id' => P40], 'patch' => ['observacoes' => 'x']])[1] === [], 'financeiro não edita pedagógico');
$hoje = gmdate('Y-m-d');
$r = op('fin', 'update', ['tabela' => 'cobrancas', 'filtro' => ['passeio_id' => P40, 'status' => 'nao_emitido'], 'patch' => ['status' => 'emitido', 'emitido_em' => $hoje]]);
ok($r[0] === 200 && count($r[1]) > 0, 'financeiro emite cobranças');
$r = op('fin', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => P40], 'patch' => ['nome' => 'x']]);
ok($r[0] === 403 && str_contains(erro($r), 'Financeiro'), 'financeiro não edita dados do passeio');

// ---------- Direção ----------
ok(count(sel('dir', 'custos_passeio')) > 0, 'direção lê custos');
$r = op('dir', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => P41], 'patch' => ['status' => 'realizado']]);
ok($r[0] === 200 && $r[1][0]['fechado_em'] === null, 'direção reabre passeio');
ok(count(array_filter(sel('dir', 'audit_log'), fn ($a) => $a['usuario_id'] !== null)) > 0, 'auditoria registra autor');
ok(count(sel('coord', 'audit_log')) === 0, 'coordenação não lê auditoria');

// ---------- Professor ----------
$pend = array_values(array_filter(sel('coord', 'participacoes', ['passeio_id' => P40, 'turma_id' => T1]), fn ($p) => $p['resposta'] !== 'sim'));
op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pend[0]['id']], 'patch' => ['resposta' => 'sim']]);
ok(count(array_filter(sel('dir', 'participacoes'), fn ($p) => $p['autorizacao'] !== ($p['resposta'] === 'sim'))) === 0, 'Sim = autorizado');
$pp = sel('prof', 'participacoes');
ok(count($pp) > 0 && count(array_filter($pp, fn ($p) => $p['turma_id'] !== T1)) === 0, 'professor só vê a própria turma');
ok(count(array_filter($pp, fn ($p) => $p['resposta'] !== 'sim')) === 0, 'professor só vê confirmados');
ok(count(array_filter(sel('prof', 'alunos'), fn ($a) => $a['turma_id'] !== T1)) === 0, 'professor só vê alunos da turma');
ok(count(sel('prof', 'cobrancas')) === 0, 'professor não vê cobranças');
$alvo = array_values(array_filter($pp, fn ($p) => $p['passeio_id'] === P40))[0];
$r = op('prof', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $alvo['id']], 'patch' => ['presenca_ida' => true]]);
ok($r[0] === 200 && $r[1][0]['presenca_ida'] === true && $r[1][0]['checkin_em'] !== null, 'professor marca presença (com horário)');
$r = op('prof', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $alvo['id']], 'patch' => ['resposta' => 'nao']]);
ok($r[0] === 403 && str_contains(erro($r), 'presença'), 'professor não muda resposta');
ok(op('prof', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => P40], 'patch' => ['nome' => 'x']])[1] === [], 'professor não edita passeio');

// ---------- Histórico e exclusão ----------
$pend = array_values(array_filter(sel('coord', 'participacoes', ['passeio_id' => P40]), fn ($p) => $p['resposta'] === 'pendente'));
$r = op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pend[0]['id']], 'patch' => ['resposta' => 'nao', 'canal_resposta' => 'telefone', 'origem_resposta' => 'manual']]);
$coordId = req('coord', 'GET', 'auth/eu')[1]['usuario']['profile']['id'];
ok($r[1][0]['registrado_por'] === $coordId && $r[1][0]['motivo_nao'] === null, 'participação carimba quem registrou');
$h = sel('coord', 'historico', ['participacao_id' => $pend[0]['id']]);
ok(count($h) === 1 && $h[0]['canal'] === 'telefone' && $h[0]['usuario_id'] === $coordId, 'histórico registra quem e o canal');
ok(count(array_filter(sel('coord', 'historico'), fn ($x) => $x['tipo'] === 'pagamento')) === 0, 'coordenação não vê histórico de pagamento');
$emit = array_values(array_filter(sel('fin', 'cobrancas', ['passeio_id' => P40]), fn ($c) => $c['status'] === 'emitido'));
op('fin', 'update', ['tabela' => 'cobrancas', 'filtro' => ['id' => $emit[0]['id']], 'patch' => ['status' => 'pago', 'pago_em' => $hoje, 'valor_pago' => 185, 'canal_informacao' => 'whatsapp', 'origem' => 'manual']]);
$h = array_values(array_filter(sel('fin', 'historico'), fn ($x) => $x['canal'] === 'whatsapp'));
ok(count($h) === 1 && str_starts_with((string) $h[0]['detalhe'], 'R$ 185 em '), 'histórico de pagamento manual');
ok(count(array_filter(sel('fin', 'historico'), fn ($x) => $x['tipo'] === 'resposta')) === 0, 'financeiro não vê histórico de resposta');
op('coord', 'remove', ['tabela' => 'passeios', 'filtro' => ['id' => P41]]);
ok(count(sel('dir', 'passeios', ['id' => P41])) === 1, 'coordenação não exclui passeio');
op('dir', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => P41], 'patch' => ['status' => 'fechado']]);
ok(sel('dir', 'passeios', ['id' => P41])[0]['fechado_em'] !== null, 'fechar carimba a data');
op('dir', 'remove', ['tabela' => 'passeios', 'filtro' => ['id' => P41]]);
ok(count(sel('dir', 'participacoes', ['passeio_id' => P41])) === 0 && count(sel('dir', 'passeios', ['id' => P41])) === 0, 'direção exclui passeio fechado com tudo');

// ---------- Planos ----------
ok(count(sel('coord', 'planos', ['passeio_id' => P42])) === 3, 'coordenação vê os planos');
$r = op('coord', 'update', ['tabela' => 'planos', 'filtro' => ['id' => '80000000-0000-4000-8000-000000000043'], 'patch' => ['valor' => 1]]);
ok($r[0] === 403 && str_contains(erro($r), 'preço'), 'coordenação não altera preço do plano');
$pend = array_values(array_filter(sel('coord', 'participacoes', ['passeio_id' => P42]), fn ($p) => $p['resposta'] === 'pendente'));
usort($pend, fn ($a, $b) => strcmp($a['id'], $b['id']));
$pid = $pend[0]['id'];
op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pid], 'patch' => ['resposta' => 'sim', 'canal_resposta' => 'telefone', 'plano_id' => '80000000-0000-4000-8000-000000000045']]);
ok((float) sel('dir', 'cobrancas', ['participacao_id' => $pid])[0]['valor'] === 1500.0, 'Sim + plano cria cobrança com preço do plano');
op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pid], 'patch' => ['plano_id' => '80000000-0000-4000-8000-000000000043']]);
ok((float) sel('dir', 'cobrancas', ['participacao_id' => $pid])[0]['valor'] === 450.0, 'troca de plano atualiza cobrança não emitida');
op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pid], 'patch' => ['resposta' => 'nao']]);
ok(count(array_filter(sel('dir', 'participacoes'), fn ($p) => $p['resposta'] !== 'sim' && $p['plano_id'] !== null)) === 0, 'plano só fica em quem respondeu Sim');
op('dir', 'update', ['tabela' => 'planos', 'filtro' => ['id' => '80000000-0000-4000-8000-000000000043'], 'patch' => ['valor' => 470]]);
ok(sel('dir', 'planos', ['id' => '80000000-0000-4000-8000-000000000043'])[0]['valor'] === 470.0, 'direção define preço do plano');
ok(count(array_filter(sel('dir', 'passeios'), fn ($p) => $p['tags'] !== [])) >= 1, 'etiquetas gravadas (JSON)');

// ---------- Fluxo de criação (como o app faz) ----------
$r = op('coord', 'insert', ['tabela' => 'passeios', 'linhas' => [['nome' => 'Festa Junina', 'destino' => 'Pátio', 'data' => '2027-06-20', 'tipo' => 'festa', 'hora_saida' => '08:00', 'tags' => ['2027'], 'formas_pagamento' => ['pix']]]]);
ok($r[0] === 200 && $r[1][0]['status'] === 'rascunho' && $r[1][0]['hora_saida'] === '08:00:00' && $r[1][0]['created_by'] === $coordId, 'coordenação cria evento (padrões e autor)');
$novo = $r[1][0]['id'];
op('coord', 'insert', ['tabela' => 'passeio_turmas', 'linhas' => [['passeio_id' => $novo, 'turma_id' => T1]]]);
$r = op('coord', 'gerar_participacoes', ['passeio_id' => $novo]);
ok($r[0] === 200 && $r[1] === 20, 'gerar participações da turma');
ok(op('coord', 'gerar_participacoes', ['passeio_id' => $novo])[1] === 0, 'gerar participações é idempotente');
$r = op('coord', 'upsert', ['tabela' => 'parametros_precificacao', 'linhas' => [['passeio_id' => $novo]], 'on_conflict' => 'passeio_id']);
ok($r[0] === 403, 'coordenação não grava parâmetros de preço');
$r = op('dir', 'upsert', ['tabela' => 'parametros_precificacao', 'linhas' => [['passeio_id' => $novo, 'adesao_estimada' => 70]], 'on_conflict' => 'passeio_id']);
ok($r[0] === 200 && $r[1][0]['margem_alvo_pct'] === 15.0 && $r[1][0]['mix_pagamento'] === [], 'direção grava parâmetros (padrões)');
$r = op('dir', 'upsert', ['tabela' => 'parametros_precificacao', 'linhas' => [['passeio_id' => $novo, 'adesao_estimada' => 75]], 'on_conflict' => 'passeio_id']);
ok($r[1][0]['adesao_estimada'] === 75.0, 'upsert atualiza');
$r = op('coord', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => $novo], 'patch' => ['status' => 'aberto']]);
ok($r[0] === 403, 'coordenação não abre adesão');
$r = op('dir', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => $novo], 'patch' => ['status' => 'aberto']]);
ok($r[0] === 403 && str_contains(erro($r), 'valor final'), 'abrir exige valor final');
$r = op('dir', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => $novo], 'patch' => ['status' => 'aberto', 'valor_final' => 35.5]]);
ok($r[0] === 200 && $r[1][0]['valor_final'] === 35.5, 'direção abre com valor final');
$r = op('coord', 'insert', ['tabela' => 'comunicados', 'linhas' => [['passeio_id' => $novo, 'chave' => 'oficial', 'titulo' => 'Oficial', 'texto' => 'Olá']]]);
$com = $r[1][0]['id'];
ok(op('coord', 'marcar_comunicado_enviado', ['id' => $com])[0] === 403, 'oficial não sai sem aprovação');
ok(op('coord', 'update', ['tabela' => 'comunicados', 'filtro' => ['id' => $com], 'patch' => ['status' => 'aprovado']])[0] === 403, 'só direção aprova');
$r = op('dir', 'update', ['tabela' => 'comunicados', 'filtro' => ['id' => $com], 'patch' => ['status' => 'aprovado']]);
ok($r[1][0]['aprovado_por'] !== null, 'aprovação carimbada');
$r = op('coord', 'update', ['tabela' => 'comunicados', 'filtro' => ['id' => $com], 'patch' => ['texto' => 'Olá!!']]);
ok($r[1][0]['status'] === 'rascunho', 'editar aprovado volta a rascunho');
op('dir', 'update', ['tabela' => 'comunicados', 'filtro' => ['id' => $com], 'patch' => ['status' => 'aprovado']]);
ok(op('fin', 'marcar_comunicado_enviado', ['id' => $com])[0] === 200 && sel('coord', 'comunicados', ['id' => $com])[0]['status'] === 'enviado', 'qualquer perfil marca enviado');
$r = op('dir', 'upsert', ['tabela' => 'configuracoes', 'linhas' => [['chave' => 'semaforo', 'valor' => ['faixa_amarela' => 20]]], 'on_conflict' => 'chave']);
ok(sel('coord', 'configuracoes', ['chave' => 'semaforo'])[0]['valor'] === ['faixa_amarela' => 20], 'configuração em JSON');
ok(op('coord', 'upsert', ['tabela' => 'configuracoes', 'linhas' => [['chave' => 'semaforo', 'valor' => []]], 'on_conflict' => 'chave'])[0] === 403, 'coordenação não altera configurações');

// ---------- Usuários (só no Portal, com o administrador) ----------
function por(string $quem, string $acao, array $corpo = []): array { return req($quem, 'POST', "portal/$acao", $corpo); }
ok(req('dono', 'GET', 'auth/eu')[1]['usuario']['admin'] === true, 'primeiro cadastro é administrador do Portal');
ok(req('dir', 'GET', 'auth/eu')[1]['usuario']['admin'] === false, 'Direção de BU não é administradora do Portal');
ok(op('dir', 'convidar', ['email' => 'x@teste.com', 'nome' => 'X', 'papel' => 'financeiro'])[0] === 403, 'BU não convida mais (só o Portal)');
ok(por('dir', 'usuarios_convidar', ['email' => 'nova@teste.com', 'papeis' => ['passeios' => ['financeiro']]])[0] === 403, 'só o administrador convida');
ok(por('dono', 'usuarios_convidar', ['email' => 'nova@teste.com', 'papeis' => []])[0] === 400, 'convite exige um sistema');
$r = por('dono', 'usuarios_convidar', ['email' => 'Nova@Teste.com', 'nome' => 'Nova', 'papeis' => ['passeios' => ['financeiro', 'xx'], 'uniforme' => ['consulta', 'direcao'], 'zz' => ['a']]]);
ok($r[0] === 200 && str_contains((string) $r[1]['link'], '?type=invite&token='), 'convite gera link');
$novaId = $r[1]['id'];
$lista = por('dono', 'usuarios')[1];
$nova = array_values(array_filter($lista['usuarios'], fn($u) => $u['id'] === $novaId))[0];
ok($nova['papeis'] == ['passeios' => ['financeiro'], 'uniforme' => ['consulta']] && $nova['pendente'], 'papéis filtrados (um só no Uniforme) e convite pendente');
ok(count($lista['sistemas']) === 6, 'catálogo com os 6 sistemas');
ok(str_contains(file_get_contents(getenv('NM_EMAILS')), 'nova@teste.com'), 'convite enviado por e-mail');
ok(por('dono', 'usuarios_convidar', ['email' => 'nova@teste.com', 'papeis' => ['passeios' => ['financeiro']]])[0] === 400, 'convite duplicado recusado');
parse_str((string) parse_url($r[1]['link'], PHP_URL_QUERY), $qs);
ok(req('nova', 'POST', 'auth/token', ['token' => $qs['token']])[1]['tipo'] === 'convite', 'link do convite abre sessão');
ok(req('nova2', 'POST', 'auth/token', ['token' => $qs['token']])[0] === 400, 'link é de uso único');
ok(req('nova', 'POST', 'auth/senha', ['senha' => 'nova-senha-123'])[0] === 200, 'convidada cria senha');
ok(count(sel('nova', 'cobrancas')) > 0, 'convidada usa o papel recebido');
ok(por('dono', 'usuarios_salvar', ['id' => $novaId, 'papeis' => ['passeios' => ['coordenacao']]])[0] === 200 && count(sel('nova', 'cobrancas')) === 0, 'administrador troca papéis');
$donoId = req('dono', 'GET', 'auth/eu')[1]['usuario']['profile']['id'];
$dirId = req('dir', 'GET', 'auth/eu')[1]['usuario']['profile']['id'];
ok(por('dono', 'usuarios_salvar', ['id' => $donoId, 'papeis' => [], 'admin' => false])[0] === 400, 'não tira o próprio acesso de administrador');
ok(por('dono', 'usuarios_ativar', ['id' => $donoId, 'ativo' => false])[0] === 400, 'não desativa a si mesmo');
ok(op('dir', 'update', ['tabela' => 'profiles', 'filtro' => ['id' => $novaId], 'patch' => ['ativo' => false]])[1] === [], 'BU não desativa usuário');
ok(por('dono', 'usuarios_ativar', ['id' => $novaId, 'ativo' => false])[0] === 200, 'administrador desativa usuário');
ok(req('nova', 'GET', 'auth/eu')[1]['usuario'] === null, 'desativar encerra as sessões');
ok(req('nova', 'POST', 'auth/entrar', ['email' => 'nova@teste.com', 'senha' => 'nova-senha-123'])[0] === 403, 'desativado não entra');
ok(por('dono', 'usuarios_link', ['id' => $novaId])[0] === 400, 'sem link para conta desativada');
por('dono', 'usuarios_ativar', ['id' => $novaId, 'ativo' => true]);
$lk = por('dono', 'usuarios_link', ['id' => $novaId]);
ok($lk[0] === 200 && $lk[1]['tipo'] === 'recuperacao', 'quem já tem senha recebe link de nova senha');
ok(op('coord', 'update', ['tabela' => 'profiles', 'filtro' => ['id' => $coordId], 'patch' => ['nome' => 'Marta C.']])[1][0]['nome'] === 'Marta C.', 'usuário edita o próprio nome');
ok(op('coord', 'update', ['tabela' => 'profiles', 'filtro' => ['id' => $dirId], 'patch' => ['nome' => 'x']])[1] === [], 'não edita nome de outro');
// Evento gratuito
$turma = sel('dir', 'turmas')[0]['id'];
$g = op('coord', 'insert', ['tabela' => 'passeios', 'linhas' => [['nome' => 'Aula aberta', 'destino' => 'Quadra', 'data' => date('Y-m-d', strtotime('+20 days')), 'tipo' => 'evento_pedagogico', 'status' => 'precificacao', 'gratuito' => true, 'sem_custo' => true]]]);
$gp = $g[1][0] ?? [];
ok($g[0] === 200 && $gp['status'] === 'aberto' && (float) $gp['valor_final'] === 0.0, 'gratuito nasce aberto com valor zero (coordenação cria)');
op('coord', 'insert', ['tabela' => 'passeio_turmas', 'linhas' => [['passeio_id' => $gp['id'], 'turma_id' => $turma]]]);
op('coord', 'gerar_participacoes', ['passeio_id' => $gp['id']]);
$pt = sel('coord', 'participacoes', ['passeio_id' => $gp['id']])[0];
$rs = op('coord', 'update', ['tabela' => 'participacoes', 'filtro' => ['id' => $pt['id']], 'patch' => ['resposta' => 'sim', 'canal_resposta' => 'whatsapp']]);
$cg = sel('dir', 'cobrancas', ['participacao_id' => $pt['id']])[0] ?? [];
ok(($cg['status'] ?? '') === 'isento' && (float) $cg['valor'] === 0.0, 'Sim em evento gratuito gera cobrança isenta');
ok(op('coord', 'update', ['tabela' => 'passeios', 'filtro' => ['id' => $gp['id']], 'patch' => ['gratuito' => false]])[0] === 403, 'com Sim, não deixa de ser gratuito');
// Excluir disparo
$cm = op('coord', 'insert', ['tabela' => 'comunicados', 'linhas' => [['passeio_id' => $gp['id'], 'chave' => 'extra-x', 'titulo' => 'X', 'texto' => 'x', 'publico' => 'todos', 'data_prevista' => date('Y-m-d', strtotime('-2 days'))]]])[1][0];
ok(op('coord', 'remove', ['tabela' => 'comunicados', 'filtro' => ['id' => $cm['id']]])[0] === 200 && !sel('coord', 'comunicados', ['id' => $cm['id']]), 'coordenação exclui disparo atrasado');
$of = op('coord', 'insert', ['tabela' => 'comunicados', 'linhas' => [['passeio_id' => $gp['id'], 'chave' => 'oficial', 'titulo' => 'O', 'texto' => 'o', 'publico' => 'todos']]])[1][0];
ok(op('coord', 'remove', ['tabela' => 'comunicados', 'filtro' => ['id' => $of['id']]])[0] === 403, 'comunicado oficial não é excluído pela coordenação');
// Apagar usuário
ok(por('dir', 'usuarios_excluir', ['id' => $novaId, 'motivo' => 'x'])[0] === 403, 'só o administrador apaga usuário');
ok(por('dono', 'usuarios_excluir', ['id' => $donoId, 'motivo' => 'x'])[0] === 400, 'não apaga a si mesmo');
ok(por('dono', 'usuarios_excluir', ['id' => $novaId])[0] === 400, 'apagar exige motivo');
ok(por('dono', 'usuarios_excluir', ['id' => $novaId, 'motivo' => 'saiu da escola'])[0] === 200 && !array_filter(sel('dir', 'profiles'), fn($u) => $u['id'] === $novaId), 'administrador apaga usuário');
ok(req('nova', 'POST', 'auth/entrar', ['email' => 'nova@teste.com', 'senha' => 'nova-senha-123'])[0] === 401, 'usuário apagado não entra');
req('dir', 'POST', 'auth/recuperar', ['email' => 'direcao@colegionovameta.com.br']);
ok(str_contains(file_get_contents(getenv('NM_EMAILS')), 'type=recovery'), 'recuperação de senha por e-mail');
ok(req('dir', 'POST', 'auth/recuperar', ['email' => 'ninguem@teste.com'])[0] === 200, 'recuperação não revela quem tem conta');
ok(op('coord', 'ia', ['tarefa' => 'lembrete', 'contexto' => []])[1] === ['texto' => null], 'IA sem chave: texto nulo (app usa padrão)');
ok(op('coord', 'ia', ['tarefa' => 'insights_direcao', 'contexto' => []])[0] === 403, 'IA da direção só para direção');
// Configurações da Direção e auditoria
ok(por('dir', 'config')[0] === 403, 'só a Direção abre Configurações');
$cf = por('dono', 'config')[1];
ok(count($cf['prioridades']) === 4 && $cf['prioridades'][0]['cor'] === '#E53935', 'quatro prioridades com Urgente vermelho primeiro');
ok(por('dono', 'config_salvar', ['prioridades' => [['nivel' => 2, 'nome' => 'Alta', 'cor' => 'laranja', 'sla_horas' => 24]]])[0] === 400, 'cor inválida recusada');
ok(por('dono', 'config_salvar', ['prioridades' => [['nivel' => 2, 'nome' => 'Importante', 'cor' => '#faa300', 'sla_horas' => 12]], 'alertas' => ['estoque_minimo' => 'compras@teste.com']])[0] === 200, 'Direção edita prioridade e alerta');
ok(req('coord', 'GET', 'portal/prioridades')[1]['prioridades'][1]['nome'] === 'Importante', 'todos leem as prioridades');
$au = por('dono', 'auditoria', ['bu' => 'portal', 'q' => 'prioridades'])[1];
ok(($au['linhas'][0]['origem'] ?? '') === 'tela' && $au['total'] >= 1, 'mudança fica na auditoria com origem');
ok(por('dir', 'auditoria')[0] === 403, 'auditoria só para a Direção');
req('coord', 'POST', 'auth/sair');
ok(req('coord', 'GET', 'auth/eu')[1]['usuario'] === null, 'sair encerra a sessão');
for ($i = 0; $i < 8; $i++) req('w', 'POST', 'auth/entrar', ['email' => 'financeiro@colegionovameta.com.br', 'senha' => 'errada000']);
ok(req('w', 'POST', 'auth/entrar', ['email' => 'financeiro@colegionovameta.com.br', 'senha' => SENHA])[0] === 429, 'muitas tentativas: bloqueio temporário');

echo $falhas ? "\n$falhas FALHA(S)\n" : "\nTodos os testes passaram.\n";
exit($falhas ? 1 : 0);
