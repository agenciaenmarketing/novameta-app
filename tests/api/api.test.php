<?php
// Testes da API da base comum contra um MySQL/MariaDB local de teste.
// Uso: php tests/api/api.test.php   (sobe o servidor PHP, recria o banco novameta_teste e roda tudo)
declare(strict_types=1);
$raiz = dirname(__DIR__, 2);
$cfg = require __DIR__ . '/config-teste.php';
$c = $cfg['db'];
$pdo = new PDO("mysql:host={$c['host']}", $c['usuario'], $c['senha'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pdo->exec("DROP DATABASE IF EXISTS {$c['nome']}; CREATE DATABASE {$c['nome']} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec("USE {$c['nome']}");
$pdo->exec(file_get_contents("$raiz/api/sql/001_base_comum.sql"));

$porta = 8091;
$srv = proc_open(['php', '-S', "127.0.0.1:$porta", "$raiz/tests/dev-router.php"], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $_, $raiz, ['NOVAMETA_CONFIG' => __DIR__ . '/config-teste.php'] + getenv());
register_shutdown_function(fn() => proc_terminate($srv));
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $porta); $i++) usleep(100000);

/** Cliente com cookie próprio (cada "pessoa" é um cliente). */
function cliente(): object {
  return new class {
    public array $cookies = [];
    public function req(string $m, string $rota, ?array $corpo = null, bool $comCabecalho = true): array {
      global $porta;
      $h = ['Content-Type: application/json'];
      if ($comCabecalho) $h[] = 'X-NM: 1';
      if ($this->cookies) $h[] = 'Cookie: ' . implode('; ', array_map(fn($k, $v) => "$k=$v", array_keys($this->cookies), $this->cookies));
      $ctx = stream_context_create(['http' => ['method' => $m, 'header' => $h, 'content' => $corpo === null ? '' : json_encode($corpo), 'ignore_errors' => true]]);
      $body = file_get_contents("http://127.0.0.1:$porta/api/$rota", false, $ctx);
      $status = (int)explode(' ', $http_response_header[0])[1];
      foreach ($http_response_header as $l) if (preg_match('/^Set-Cookie: ([^=]+)=([^;]*)/i', $l, $mm)) { if ($mm[2] === '' || $mm[2] === 'deleted') unset($this->cookies[$mm[1]]); else $this->cookies[$mm[1]] = $mm[2]; }
      return [$status, json_decode($body, true)];
    }
  };
}

$falhas = 0;
function ok(string $nome, bool $cond, mixed $info = null): void {
  global $falhas;
  echo ($cond ? 'OK   ' : 'FALHA') . " $nome" . ($cond ? '' : ' → ' . json_encode($info, JSON_UNESCAPED_UNICODE)) . "\n";
  if (!$cond) $falhas++;
}

$dir = cliente();
[$s, $r] = $dir->req('GET', 'estado');
ok('estado sem usuários', $s === 200 && $r['temUsuarios'] === false, $r);
[$s] = $dir->req('GET', 'eu');
ok('eu sem login = 401', $s === 401);
[$s] = $dir->req('POST', 'primeiro-acesso', ['nome' => 'Direção', 'email' => 'dir@x.com', 'senha' => 'curta']);
ok('senha curta recusada', $s === 422);
[$s, $r] = $dir->req('POST', 'primeiro-acesso', ['nome' => 'Diretora', 'email' => 'DIR@x.com', 'senha' => 'senha-forte-1']);
ok('primeiro acesso vira Direção geral', $s === 200 && $r['usuario']['admin'] && $r['usuario']['permissoes']['uniforme'] === 'direcao', $r);
[$s] = cliente()->req('POST', 'primeiro-acesso', ['nome' => 'Outro', 'email' => 'o@x.com', 'senha' => 'senha-forte-2']);
ok('segundo primeiro acesso recusado', $s === 409);
[$s] = $dir->req('POST', 'usuarios', ['nome' => 'X', 'email' => 'x@x.com', 'permissoes' => ['uniforme' => 'secretaria']], false);
ok('escrita sem cabeçalho X-NM recusada (CSRF)', $s === 403);

[$s, $r] = $dir->req('POST', 'usuarios', ['nome' => 'Sec', 'email' => 'sec@x.com', 'permissoes' => []]);
ok('usuário sem BU recusado', $s === 422);
[$s, $r] = $dir->req('POST', 'usuarios', ['nome' => 'Sec', 'email' => 'sec@x.com', 'permissoes' => ['uniforme' => 'chefe']]);
ok('perfil inválido recusado', $s === 422);
[$s, $r] = $dir->req('POST', 'usuarios', ['nome' => 'Secretaria Ana', 'email' => 'sec@x.com', 'permissoes' => ['uniforme' => 'secretaria']]);
ok('cria secretaria com senha provisória', $s === 201 && strlen($r['senhaProvisoria']) === 10, $r);
$idSec = $r['id']; $provisoria = $r['senhaProvisoria'];
[$s] = $dir->req('POST', 'usuarios', ['nome' => 'Dup', 'email' => 'SEC@x.com', 'permissoes' => ['uniforme' => 'consulta']]);
ok('e-mail duplicado recusado', $s === 409);

$sec = cliente();
[$s, $r] = $sec->req('POST', 'entrar', ['email' => 'sec@x.com', 'senha' => $provisoria]);
ok('secretaria entra com provisória', $s === 200 && $r['usuario']['trocarSenha'] === true, $r);
[$s] = $sec->req('GET', 'alunos');
ok('provisória bloqueia uso até trocar', $s === 403);
[$s] = $sec->req('POST', 'senha', ['atual' => $provisoria, 'nova' => 'nova-senha-sec']);
ok('troca a senha', $s === 200);
[$s, $r] = $sec->req('GET', 'eu');
ok('só vê a BU liberada', $s === 200 && $r['usuario']['permissoes'] === ['uniforme' => 'secretaria'], $r);
[$s] = $sec->req('GET', 'usuarios');
ok('secretaria não lista usuários', $s === 403);
[$s] = $sec->req('GET', 'auditoria');
ok('secretaria não vê auditoria', $s === 403);

// Alunos
$planilha = [
  ['matricula' => '1001', 'nome' => 'Ana Souza', 'serie' => '3º ano', 'turma' => 'A', 'responsavel' => 'Maria Souza', 'telefone' => '(91) 99999-0001'],
  ['matricula' => '1002', 'nome' => 'Bruno Lima', 'serie' => '5º ano', 'turma' => 'B'],
  ['matricula' => '1002', 'nome' => 'Bruno Duplicado'],
  ['matricula' => '', 'nome' => 'Sem matrícula'],
];
[$s, $r] = $sec->req('POST', 'alunos/importar', ['linhas' => $planilha, 'arquivo' => 'sophia.xlsx']);
ok('importa planilha', $s === 200 && $r['novos'] === 2 && $r['ignorados'] === 2, $r);
$planilha2 = [
  ['matricula' => '1001', 'nome' => 'Ana Souza', 'serie' => '4º ano', 'turma' => 'A', 'responsavel' => ''],
  ['matricula' => '1003', 'nome' => 'Carla Dias', 'serie' => '1º ano'],
];
[$s, $r] = $sec->req('POST', 'alunos/importar', ['linhas' => $planilha2, 'desativarAusentes' => true]);
ok('reimporta sem duplicar', $s === 200 && $r['novos'] === 1 && $r['atualizados'] === 1 && $r['desativados'] === 1, $r);
[$s, $r] = $sec->req('GET', 'alunos');
$ana = array_values(array_filter($r['alunos'], fn($a) => $a['matricula'] === '1001'))[0] ?? null;
ok('lista só ativos', $s === 200 && count($r['alunos']) === 2, $r);
ok('campo vazio na planilha não apaga dado', $ana && $ana['serie'] === '4º ano' && $ana['responsavel'] === 'Maria Souza', $ana);
[$s, $r] = $sec->req('GET', 'alunos?q=souza');
ok('busca por nome', count($r['alunos']) === 1);
[$s] = $sec->req('PATCH', 'alunos/' . $ana['id'], ['matricula' => '1003', 'nome' => 'Ana']);
ok('matrícula repetida na edição recusada', $s === 409);
[$s] = $sec->req('PATCH', 'alunos/' . $ana['id'], ['matricula' => '1001', 'nome' => 'Ana Souza', 'serie' => '4º ano', 'turma' => 'B']);
ok('edita aluno', $s === 200);

// Consulta: lê alunos, não importa
[$s, $r] = $dir->req('POST', 'usuarios', ['nome' => 'Consulta', 'email' => 'con@x.com', 'permissoes' => ['passeios' => 'consulta']]);
$con = cliente();
$con->req('POST', 'entrar', ['email' => 'con@x.com', 'senha' => $r['senhaProvisoria']]);
$con->req('POST', 'senha', ['atual' => $r['senhaProvisoria'], 'nova' => 'consulta-123']);
[$s] = $con->req('GET', 'alunos');
ok('consulta lê alunos', $s === 200);
[$s] = $con->req('POST', 'alunos/importar', ['linhas' => $planilha]);
ok('consulta não importa', $s === 403);

// Gestão de usuários
[$s] = $dir->req('PATCH', "usuarios/$idSec", ['ativo' => false]);
ok('desativar exige motivo', $s === 422);
[$s] = $dir->req('PATCH', "usuarios/$idSec", ['ativo' => false, 'motivo' => 'Saiu do colégio']);
ok('desativa usuário', $s === 200);
[$s] = $sec->req('GET', 'eu');
ok('sessão do desativado cai na hora', $s === 401);
[$s, $r] = cliente()->req('POST', 'entrar', ['email' => 'sec@x.com', 'senha' => 'nova-senha-sec']);
ok('desativado não entra', $s === 403, $r);
[$s, $r] = $dir->req('GET', 'eu');
[$s] = $dir->req('PATCH', 'usuarios/' . $r['usuario']['id'], ['admin' => false]);
ok('não tira o próprio acesso de Direção geral', $s === 422);
[$s, $r] = $dir->req('POST', "usuarios/$idSec/redefinir-senha");
ok('redefine senha', $s === 200 && strlen($r['senhaProvisoria']) === 10);
[$s, $r] = $dir->req('GET', 'usuarios');
ok('lista usuários', $s === 200 && count($r['usuarios']) === 3, $r);

// Tentativas de senha
$x = cliente();
for ($i = 0; $i < 5; $i++) $x->req('POST', 'entrar', ['email' => 'con@x.com', 'senha' => 'errada']);
[$s] = $x->req('POST', 'entrar', ['email' => 'con@x.com', 'senha' => 'consulta-123']);
ok('bloqueia após 5 erros', $s === 429);

[$s, $r] = $dir->req('GET', 'auditoria');
$acoes = array_column($r['registros'], 'acao');
ok('auditoria registra as ações', $s === 200 && in_array('importar_alunos', $acoes) && in_array('editar_usuario', $acoes) && in_array('editar_aluno', $acoes), $acoes);
$desat = array_values(array_filter($r['registros'], fn($a) => $a['acao'] === 'editar_usuario'))[0];
ok('auditoria guarda motivo e dados de antes', $desat['motivo'] === 'Saiu do colégio' && str_contains($desat['antes'], 'Secretaria Ana'), $desat);

[$s] = $dir->req('POST', 'sair');
[$s2] = $dir->req('GET', 'eu');
ok('sair encerra a sessão', $s === 200 && $s2 === 401);
[$s] = $dir->req('GET', 'nada');
ok('rota inexistente = 401/404', in_array($s, [401, 404]));

echo $falhas ? "\n$falhas FALHA(S)\n" : "\nTODOS OS TESTES PASSARAM\n";
exit($falhas ? 1 : 0);
