<?php
// Importa os dados do Supabase (ou do seed de teste) para o MySQL, sem passar pelas regras.
// Entrada: {"profiles": [...], "user_roles": [...], "senhas": {"<id>": "<hash bcrypt>"}, "turmas": [...], ...}
// com os nomes de tabela do Supabase. Usuário com e-mail já existente é reaproveitado (ids remapeados).
declare(strict_types=1);

require_once dirname(__DIR__) . '/passeios/esquema.php';

const ORDEM_IMPORTACAO = ['turmas', 'alunos', 'passeios', 'passeio_turmas', 'planos', 'participacoes', 'cobrancas',
    'custos_passeio', 'parametros_precificacao', 'comunicados', 'historico', 'configuracoes', 'professor_turmas', 'audit_log'];
const COLS_USUARIO = ['created_by', 'registrado_por', 'aprovado_por', 'enviado_por', 'usuario_id', 'user_id'];

function importar_dados(array $d, ?string $quem = null): array
{
    $mapa = []; // id antigo do usuário → id no MySQL
    $cont = [];
    $senhas = (array) ($d['senhas'] ?? []);
    foreach ((array) ($d['profiles'] ?? []) as $p) {
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        if ($email === '' || !e_uuid($p['id'] ?? null)) continue;
        $existente = q('SELECT id FROM usuarios WHERE email = ?', [$email])->fetchColumn();
        if ($existente) { $mapa[$p['id']] = $existente; continue; }
        $hash = $senhas[$p['id']] ?? null;
        $hash = is_string($hash) && preg_match('/^\$2[aby]\$\d\d\$/', $hash) ? $hash : null;
        q('INSERT INTO usuarios (id, nome, email, senha_hash, ativo, criado_em) VALUES (?,?,?,?,?,?)', [
            $p['id'], mb_substr((string) ($p['nome'] ?? ''), 0, 160), $email, $hash, empty($p['ativo']) ? 0 : 1,
            para_sql('t', $p['created_at'] ?? null) ?? agora_sql(),
        ]);
        $mapa[$p['id']] = $p['id'];
        $cont['usuarios'] = ($cont['usuarios'] ?? 0) + 1;
    }
    $novo = fn ($id) => $id === null ? null : ($mapa[$id] ?? $id);
    foreach ((array) ($d['user_roles'] ?? []) as $r) {
        $uid = $novo($r['user_id'] ?? null);
        if (!$uid || !isset($mapa[$r['user_id']])) continue;
        q("INSERT IGNORE INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'passeios', ?)", [$uid, (string) $r['role']]);
    }
    $usuariosValidos = array_flip(q('SELECT id FROM usuarios')->fetchAll(PDO::FETCH_COLUMN));

    foreach (ORDEM_IMPORTACAO as $t) {
        $linhas = (array) ($d[$t] ?? []);
        if (!$linhas) continue;
        $m = meta($t);
        $n = 0;
        foreach ($linhas as $l) {
            $l = (array) $l;
            if ($t === 'passeios' && ($l['tipo'] ?? '') === 'evento') $l['tipo'] = 'evento_pedagogico';
            foreach (COLS_USUARIO as $c) {
                if (!array_key_exists($c, $l)) continue;
                $l[$c] = $novo($l[$c]);
                // Referência a usuário que não veio: some (menos onde é obrigatório).
                if ($l[$c] !== null && !isset($usuariosValidos[$l[$c]]) && $c !== 'user_id') $l[$c] = null;
            }
            if ($t === 'audit_log') {
                q('INSERT INTO auditoria (bu, tabela, registro_id, acao, usuario_id, antes, depois, em) VALUES (?,?,?,?,?,?,?,?)', [
                    'passeios', (string) $l['tabela'], isset($l['registro_id']) ? substr((string) $l['registro_id'], 0, 80) : null, (string) $l['acao'],
                    $l['usuario_id'] ?? null,
                    isset($l['antes']) ? json_encode($l['antes'], JSON_UNESCAPED_UNICODE) : null,
                    isset($l['depois']) ? json_encode($l['depois'], JSON_UNESCAPED_UNICODE) : null,
                    para_sql('t', $l['em'] ?? null) ?? agora_sql(),
                ]);
                $n++;
                continue;
            }
            if ($t === 'professor_turmas' && !isset($usuariosValidos[$l['user_id'] ?? ''])) continue;
            $cols = []; $vals = [];
            foreach ($m['cols'] as $c => $def) {
                if (!array_key_exists($c, $l)) {
                    if (!array_key_exists(1, $def)) continue;
                    $v = $def[1] === '@uuid' ? null : ($def[1] === '@agora' ? agora_iso() : ($def[1] === '@usuario' ? null : ($def[1] === '@ano' ? (int) gmdate('Y') : $def[1])));
                    if ($v === null && $def[1] === '@uuid') continue;
                } else {
                    $v = $l[$c];
                }
                $cols[] = '`' . col_sql($m, $c) . '`';
                $vals[] = para_sql($def[0], $v);
            }
            $verbo = $t === 'configuracoes' ? 'REPLACE' : 'INSERT';
            try {
                q("$verbo INTO `{$m['sql']}` (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', $vals);
                $n++;
            } catch (PDOException $e) {
                if ((int) ($e->errorInfo[1] ?? 0) !== 1062) throw new ErroApi("Importação parou em $t: " . $e->getMessage(), 400);
            }
        }
        $cont[$t] = $n;
    }
    auditar('passeios', 'importacao', null, 'importar', $quem, null, $cont);
    return $cont;
}
