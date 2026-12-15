<?php
// Rotas /api/curriculos/*: banco de talentos. Formulário público (sem login) por área e cargo, com perguntas editadas
// pela gestão; cada envio cria/atualiza a ficha do candidato (por e-mail) e o currículo vai para o Google Drive,
// em <pasta raiz>/<Área>/<Cargo>. Se o Drive falhar, o arquivo espera aqui (PENDENTE) e sobe na próxima sincronização.
declare(strict_types=1);

require_once __DIR__ . '/drive.php';
require_once __DIR__ . '/perfil.php';

const CUR_TIPOS = ['texto', 'paragrafo', 'opcoes', 'multipla', 'sim_nao', 'numero', 'data', 'upload'];
const CUR_ESCOLARIDADE = ['Fundamental incompleto', 'Fundamental completo', 'Médio incompleto', 'Médio completo', 'Técnico',
    'Superior incompleto', 'Superior completo', 'Pós-graduação', 'Mestrado', 'Doutorado'];
const CUR_COMO_SOUBE = ['Site do colégio', 'Instagram', 'Indicação', 'Faixa ou placa', 'Já trabalhei aqui', 'Outro'];
const CUR_ICONES = ['cursos', 'pasta', 'manutencao', 'cozinha', 'limpeza', 'alunos', 'eventos', 'escudo', 'ficha', 'brilho'];
const CUR_ARQ_MAX = 5 * 1024 * 1024;

final class CtxCur
{
    public static array $u = [];
    public static string $papel = '';
    public static function ger(): bool { return self::$papel === 'direcao'; }
    public static function edita(): bool { return in_array(self::$papel, ['direcao', 'selecao'], true); }
}

function rotas_curriculos(string $acao, string $metodo): never
{
    // Público: o formulário "Trabalhe conosco".
    if ($acao === 'publico') responder(cur_publico());
    if ($acao === 'candidatar') { if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405); responder(cur_candidatar(entrada())); }
    if ($acao === 'drive_retorno') drive_retorno();

    $u = exigir_login();
    $p = papeis($u, 'curriculos');
    CtxCur::$u = $u;
    CtxCur::$papel = in_array('direcao', $p, true) ? 'direcao' : (in_array('selecao', $p, true) ? 'selecao' : (in_array('consulta', $p, true) ? 'consulta' : ''));
    if (!CtxCur::$papel) throw new ErroApi('Você não tem acesso aos Currículos. Peça ao administrador do Portal.', 403);
    if ($acao === 'arquivo' && isset($_GET['anexo'])) cur_anexo((string) $_GET['anexo']);
    if ($acao === 'arquivo') cur_arquivo((string) ($_GET['id'] ?? ''));
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $d = entrada();
    $edita = ['candidato_salvar', 'nota', 'status_salvar', 'perfil_salvar', 'extrair'];
    $ger = ['candidato_excluir', 'area_salvar', 'cargo_salvar', 'pergunta_salvar', 'pergunta_excluir', 'mover', 'config_salvar',
        'drive_conectar', 'drive_desconectar', 'drive_sincronizar', 'excluir_vencidos', 'drive_testar', 'teste_criar', 'teste_excluir'];
    if (in_array($acao, $edita, true) && !CtxCur::edita()) throw new ErroApi('Seu acesso é só de consulta.', 403);
    if (in_array($acao, $ger, true) && !CtxCur::ger()) throw new ErroApi('Só a gestão faz isso.', 403);
    responder(match ($acao) {
        'carregar' => cur_carregar(),
        'candidatos' => cur_candidatos($d),
        'candidato' => cur_ficha((string) ($d['id'] ?? '')),
        'candidato_salvar' => cur_candidato_salvar((string) ($d['id'] ?? ''), (array) ($d['dados'] ?? [])),
        'nota' => cur_nota((string) ($d['id'] ?? ''), trim((string) ($d['texto'] ?? ''))),
        'candidato_excluir' => cur_candidato_excluir((string) ($d['id'] ?? '')),
        'area_salvar' => cur_area_salvar((array) ($d['area'] ?? [])),
        'cargo_salvar' => cur_cargo_salvar((array) ($d['cargo'] ?? [])),
        'pergunta_salvar' => cur_pergunta_salvar((array) ($d['pergunta'] ?? [])),
        'pergunta_excluir' => cur_pergunta_excluir((string) ($d['id'] ?? '')),
        'mover' => cur_mover((string) ($d['tipo'] ?? ''), (string) ($d['id'] ?? ''), (int) ($d['dir'] ?? 0)),
        'config_salvar' => cur_config_salvar((array) ($d['config'] ?? [])),
        'drive_conectar' => ['url' => drive_url_conectar($u['id'])],
        'drive_desconectar' => (function () { drive_desconectar(); return cur_carregar(); })(),
        'drive_sincronizar' => cur_sincronizar(50),
        'excluir_vencidos' => cur_excluir_vencidos(),
        'drive_testar' => cur_drive_testar(),
        'status_salvar' => cur_status_salvar((string) ($d['id'] ?? ''), $d),
        'perfil_salvar' => cur_perfil_salvar((string) ($d['id'] ?? ''), (array) ($d['perfil'] ?? [])),
        'extrair' => cur_extrair((string) ($d['id'] ?? '')),
        'teste_criar' => cur_teste_criar(),
        'teste_excluir' => cur_teste_excluir(),
        default => throw new ErroApi('Rota não encontrada.', 404),
    });
}

/* ---------- configuração ---------- */
function cur_cfg(string $k): string
{
    return (string) (q('SELECT valor FROM cur_config WHERE chave = ?', [$k])->fetchColumn() ?: '');
}
function cur_cfg_set(string $k, string $v): void { q('REPLACE INTO cur_config (chave, valor) VALUES (?, ?)', [$k, $v]); }

/** Áreas, cargos e perguntas iniciais (só na primeira vez; depois a gestão edita). */
function cur_semear(): void
{
    if (cur_cfg('semeado') !== '') return;
    cur_cfg_set('semeado', '1');
    if (q('SELECT COUNT(*) FROM cur_areas')->fetchColumn()) return;
    $turnos = ['Manhã', 'Tarde', 'Integral'];
    $inicio = ['Imediato', 'Em 15 dias', 'Em 30 dias', 'Mais de 30 dias'];
    $exp = ['Sem experiência', 'Até 1 ano', '1 a 3 anos', '3 a 5 anos', 'Mais de 5 anos'];
    $porque = ['Por que você quer trabalhar no Colégio Nova Meta?', 'paragrafo', null, false];
    $areas = [
        ['Professores', 'Educação Infantil ao Ensino Médio.', 'cursos',
            ['Educação Infantil', 'Ensino Fundamental I (1º ao 5º ano)', 'Ensino Fundamental II (6º ao 9º ano)', 'Ensino Médio', 'Auxiliar de classe'],
            [['Formação (curso e instituição)', 'texto', null, true],
             ['Disciplinas que você leciona', 'multipla', ['Polivalente', 'Português', 'Matemática', 'Ciências', 'História', 'Geografia', 'Inglês', 'Espanhol', 'Arte', 'Educação Física', 'Física', 'Química', 'Biologia', 'Filosofia', 'Sociologia', 'Outra'], true],
             ['Tempo de experiência em sala de aula', 'opcoes', $exp, true],
             ['Pós-graduação ou especialização', 'texto', null, false],
             ['Turnos disponíveis', 'multipla', $turnos, true],
             ['Tem experiência com plataformas digitais de ensino?', 'sim_nao', null, false],
             $porque]],
        ['Administrativo', 'Secretaria, financeiro, recepção e comunicação.', 'pasta',
            ['Secretaria escolar', 'Financeiro', 'Recepção', 'Comunicação e marketing', 'Coordenação'],
            [['Formação', 'texto', null, true],
             ['Tempo de experiência na função', 'opcoes', $exp, true],
             ['Já trabalhou em escola?', 'sim_nao', null, true],
             ['Programas e sistemas que domina', 'texto', null, false],
             ['Turnos disponíveis', 'multipla', $turnos, true],
             ['Disponibilidade para começar', 'opcoes', $inicio, true],
             $porque]],
        ['Apoio', 'Limpeza, manutenção, portaria e monitoria.', 'manutencao',
            ['Limpeza', 'Manutenção', 'Portaria', 'Monitor(a) / inspetor(a)'],
            [['Tempo de experiência na função', 'opcoes', $exp, true],
             ['Já trabalhou em escola?', 'sim_nao', null, true],
             ['Turnos disponíveis', 'multipla', $turnos, true],
             ['Disponibilidade para começar', 'opcoes', $inicio, true],
             ['Conte um pouco das suas experiências', 'paragrafo', null, false],
             $porque]],
        ['Cozinha e Cantina', 'Cozinha, auxiliar de cozinha e atendimento da cantina.', 'cozinha',
            ['Cozinheiro(a)', 'Auxiliar de cozinha', 'Atendente de cantina'],
            [['Tempo de experiência na função', 'opcoes', $exp, true],
             ['Tem curso de boas práticas / manipulação de alimentos?', 'sim_nao', null, true],
             ['Já trabalhou em cozinha de escola ou industrial?', 'sim_nao', null, false],
             ['Turnos disponíveis', 'multipla', $turnos, true],
             ['Disponibilidade para começar', 'opcoes', $inicio, true],
             $porque]],
    ];
    foreach ($areas as $i => [$nome, $desc, $ic, $cargos, $pergs]) {
        $aid = uuid();
        q('INSERT INTO cur_areas (id, nome, descricao, icone, ordem) VALUES (?,?,?,?,?)', [$aid, $nome, $desc, $ic, $i + 1]);
        foreach ($cargos as $j => $c) q('INSERT INTO cur_cargos (id, area_id, nome, ordem) VALUES (?,?,?,?)', [uuid(), $aid, $c, $j + 1]);
        foreach ($pergs as $j => [$r, $t, $op, $ob])
            q('INSERT INTO cur_perguntas (id, area_id, rotulo, tipo, opcoes, obrigatoria, ordem) VALUES (?,?,?,?,?,?,?)',
                [uuid(), $aid, $r, $t, $op ? json_encode($op, JSON_UNESCAPED_UNICODE) : null, $ob ? 1 : 0, $j + 1]);
    }
}

/** Estrutura do formulário. $todas: inclui inativos (editor da gestão). */
function cur_estrutura(bool $todas): array
{
    cur_semear();
    cur_semear_cantina();
    $w = $todas ? '' : ' WHERE ativo = 1';
    $areas = q('SELECT id, nome, descricao, icone, ordem, ativo FROM cur_areas' . $w . ' ORDER BY ordem, nome')->fetchAll();
    $cargos = q('SELECT id, area_id, nome, ordem, ativo FROM cur_cargos' . $w . ' ORDER BY ordem, nome')->fetchAll();
    $pergs = q('SELECT id, area_id, cargo_id, rotulo, ajuda, tipo, opcoes, obrigatoria, eliminatoria, elimina_se, ordem, ativo FROM cur_perguntas' . $w . ' ORDER BY ordem')->fetchAll();
    $porArea = [];
    foreach ($cargos as $c) $porArea[$c['area_id']]['cargos'][] = ['id' => $c['id'], 'nome' => $c['nome'], 'ativo' => (bool) $c['ativo']];
    foreach ($pergs as $p) $porArea[$p['area_id']]['perguntas'][] = cur_perg_json($p);
    return array_map(fn ($a) => ['id' => $a['id'], 'nome' => $a['nome'], 'descricao' => $a['descricao'], 'icone' => $a['icone'], 'ativo' => (bool) $a['ativo'],
        'cargos' => $porArea[$a['id']]['cargos'] ?? [], 'perguntas' => $porArea[$a['id']]['perguntas'] ?? []], $areas);
}
function cur_perg_json(array $p): array
{
    return ['id' => $p['id'], 'cargo_id' => $p['cargo_id'], 'rotulo' => $p['rotulo'], 'ajuda' => $p['ajuda'], 'tipo' => $p['tipo'],
        'opcoes' => $p['opcoes'] ? json_decode($p['opcoes'], true) : [], 'obrigatoria' => (bool) $p['obrigatoria'], 'eliminatoria' => (bool) $p['eliminatoria'], 'elimina_se' => $p['elimina_se'], 'ativo' => (bool) $p['ativo']];
}

function cur_publico(): array
{
    $areas = array_map(function ($a) { $a['perguntas'] = array_map(fn ($p) => array_diff_key($p, ['eliminatoria' => 1, 'elimina_se' => 1]), $a['perguntas']); return $a; }, cur_estrutura(false));
    return ['areas' => array_values(array_filter($areas, fn ($a) => $a['cargos'] || $a['perguntas'])),
        'escolaridade' => CUR_ESCOLARIDADE, 'como_soube' => CUR_COMO_SOUBE, 'aviso_lgpd' => cur_cfg('aviso_lgpd'), 'arquivo_max' => CUR_ARQ_MAX];
}

/* ---------- envio do formulário público ---------- */
function cur_txt(mixed $v, int $max): string { return mb_substr(trim(preg_replace('/\s+/u', ' ', (string) $v)), 0, $max); }

function cur_candidatar(array $d): array
{
    // Robô: o campo escondido "site" vem preenchido. Responde como se tivesse dado certo.
    if (trim((string) ($d['site'] ?? '')) !== '') return ['ok' => true];
    $ip = hash('sha256', ip_cliente() . '|' . cur_segredo());
    q('DELETE FROM cur_envios WHERE em < ?', [gmdate('Y-m-d H:i:s', time() - 86400)]);
    $lim = max(1, (int) (cur_cfg('envios_por_hora') ?: 5));
    if ((int) q('SELECT COUNT(*) FROM cur_envios WHERE ip_hash = ? AND em > ?', [$ip, gmdate('Y-m-d H:i:s', time() - 3600)])->fetchColumn() >= $lim)
        throw new ErroApi('Muitos envios seguidos deste aparelho. Tente de novo em uma hora.', 429);

    if (empty($d['aceite'])) throw new ErroApi('Marque a autorização para guardarmos seus dados.');
    $area = q('SELECT * FROM cur_areas WHERE id = ? AND ativo = 1', [(string) ($d['area_id'] ?? '')])->fetch();
    if (!$area) throw new ErroApi('Escolha a área.');
    $temCargos = (int) q('SELECT COUNT(*) FROM cur_cargos WHERE area_id = ? AND ativo = 1', [$area['id']])->fetchColumn() > 0;
    $cargo = null;
    if ($temCargos) {
        $cargo = q('SELECT * FROM cur_cargos WHERE id = ? AND area_id = ? AND ativo = 1', [(string) ($d['cargo_id'] ?? ''), $area['id']])->fetch();
        if (!$cargo) throw new ErroApi('Escolha o cargo.');
    }
    $nome = cur_txt($d['nome'] ?? '', 120);
    $email = strtolower(cur_txt($d['email'] ?? '', 160));
    $tel = cur_txt($d['telefone'] ?? '', 30);
    if (mb_strlen($nome) < 3 || !str_contains($nome, ' ')) throw new ErroApi('Escreva seu nome completo.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new ErroApi('E-mail inválido.');
    if (strlen(preg_replace('/\D/', '', $tel)) < 10) throw new ErroApi('Telefone com DDD, por favor.');
    $nasc = (string) ($d['nascimento'] ?? '');
    if ($nasc !== '' && (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $nasc) || $nasc < '1930-01-01' || $nasc > gmdate('Y-m-d', strtotime('-14 years')))) throw new ErroApi('Data de nascimento inválida.');
    $esc = in_array($d['escolaridade'] ?? '', CUR_ESCOLARIDADE, true) ? $d['escolaridade'] : null;
    if (!$esc) throw new ErroApi('Informe a escolaridade.');
    $como = in_array($d['como_soube'] ?? '', CUR_COMO_SOUBE, true) ? $d['como_soube'] : null;
    $link = cur_txt($d['linkedin'] ?? '', 200);
    if ($link !== '' && !preg_match('#^https?://#i', $link)) $link = 'https://' . $link;

    // Respostas: guarda a pergunta junto (se a gestão mudar o texto depois, a ficha continua legível).
    $pergs = q('SELECT * FROM cur_perguntas WHERE area_id = ? AND ativo = 1 AND (cargo_id IS NULL OR cargo_id = ?) ORDER BY ordem', [$area['id'], $cargo['id'] ?? ''])->fetchAll();
    $resp = (array) ($d['respostas'] ?? []);
    $out = []; $anexos = []; $elim = [];
    foreach ($pergs as $p) {
        $v = $resp[$p['id']] ?? null;
        if ($p['tipo'] === 'upload') {
            $ab = is_array($v) ? base64_decode((string) preg_replace('#^data:[^,]*,#', '', (string) ($v['dados'] ?? '')), true) : false;
            if (!$ab) { if ($p['obrigatoria']) throw new ErroApi('Anexe: ' . $p['rotulo']); continue; }
            if (strlen($ab) > CUR_ARQ_MAX) throw new ErroApi('Arquivo grande demais em "' . $p['rotulo'] . '" (máximo 5 MB).');
            $tp = cur_tipo_arquivo($ab) ?? throw new ErroApi('Em "' . $p['rotulo'] . '", envie PDF, Word, JPG ou PNG.');
            $anexos[] = [$p, $ab, $tp, cur_txt($v['nome'] ?? '', 120) ?: 'anexo.' . $tp[1]];
            continue;
        }
        $op = $p['opcoes'] ? json_decode($p['opcoes'], true) : [];
        $v = match ($p['tipo']) {
            'multipla' => array_values(array_intersect($op, array_map('strval', (array) $v))),
            'opcoes' => in_array((string) $v, $op, true) ? (string) $v : '',
            'sim_nao' => in_array($v, ['Sim', 'Não'], true) ? $v : '',
            'numero' => is_numeric($v) ? (string) (0 + $v) : '',
            'data' => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $v) ? (string) $v : '',
            'paragrafo' => mb_substr(trim((string) $v), 0, 3000),
            default => cur_txt($v, 300),
        };
        if ($p['obrigatoria'] && ($v === '' || $v === [])) throw new ErroApi('Responda: ' . $p['rotulo']);
        if ($v !== '' && $v !== []) $out[] = ['id' => $p['id'], 'pergunta' => $p['rotulo'], 'tipo' => $p['tipo'], 'valor' => $v];
        if (cur_elimina($p, $v)) $elim[] = $p['rotulo'] . ': ' . (is_array($v) ? implode(', ', $v) : $v);
    }

    // Arquivo do currículo (obrigatório): PDF, Word ou foto, até 5 MB.
    $arq = (array) ($d['arquivo'] ?? []);
    $bin = base64_decode((string) preg_replace('#^data:[^,]*,#', '', (string) ($arq['dados'] ?? '')), true);
    if (!$bin) throw new ErroApi('Anexe seu currículo (PDF, Word ou foto).');
    if (strlen($bin) > CUR_ARQ_MAX) throw new ErroApi('Arquivo grande demais (máximo 5 MB).');
    [$mime, $ext] = cur_tipo_arquivo($bin) ?? throw new ErroApi('Envie o currículo em PDF, Word (.doc/.docx), JPG ou PNG.');

    $agora = agora_sql();
    pdo()->beginTransaction();
    try {
        $c = q('SELECT id FROM cur_candidatos WHERE email = ? FOR UPDATE', [$email])->fetch();
        $cid = $c['id'] ?? uuid();
        $dados = [$nome, $tel, cur_txt($d['cidade'] ?? '', 80) ?: null, cur_txt($d['bairro'] ?? '', 80) ?: null, $nasc ?: null, $esc, $link ?: null];
        if ($c) q('UPDATE cur_candidatos SET nome=?, telefone=?, cidade=?, bairro=?, nascimento=?, escolaridade=?, linkedin=?, arquivado=0, lido_em=NULL, consentimento_em=?, atualizado_em=? WHERE id=?',
            [...$dados, $agora, $agora, $cid]);
        else q('INSERT INTO cur_candidatos (nome, telefone, cidade, bairro, nascimento, escolaridade, linkedin, id, email, consentimento_em, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [...$dados, $cid, $email, $agora, $agora, $agora]);
        $iid = uuid();
        $arqNome = drive_nome_seguro($nome . ' - ' . ($cargo['nome'] ?? $area['nome']) . ' - ' . (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d')) . '.' . $ext;
        $local = cur_guardar_local($bin, $mime, $ext, $iid);
        foreach ($anexos as [$p, $ab, $tp, $an]) {
            $aid = cur_guardar_local($ab, $tp[0], $tp[1], $iid);
            q("UPDATE arquivos SET tipo = 'anexo', nome = ? WHERE id = ?", [$an, $aid]);
            $out[] = ['id' => $p['id'], 'pergunta' => $p['rotulo'], 'tipo' => 'upload', 'valor' => ['arquivo_id' => $aid, 'nome' => $an]];
        }
        q('INSERT INTO cur_inscricoes (id, candidato_id, area_id, cargo_id, area_nome, cargo_nome, respostas, como_soube, arquivo_nome, arquivo_mime, arquivo_bytes, arquivo_local_id, drive_status, eliminada, eliminacao, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$iid, $cid, $area['id'], $cargo['id'] ?? null, $area['nome'], $cargo['nome'] ?? null, json_encode($out, JSON_UNESCAPED_UNICODE), $como, $arqNome, $mime, strlen($bin), $local, 'PENDENTE', $elim ? 1 : 0, $elim ? mb_substr(implode('; ', $elim), 0, 400) : null, $agora]);
        if ($elim) {
            // Eliminatória: reprova sozinho (a gestão pode mudar a etapa) e deixa anotado o motivo.
            q("UPDATE cur_candidatos SET status = 'reprovado' WHERE id = ? AND status IN ('novo', 'reprovado')", [$cid]);
            q('INSERT INTO cur_notas (id, candidato_id, texto, usuario_id, criado_em) VALUES (?,?,?,?,?)', [uuid(), $cid, 'Reprovado automaticamente (pergunta eliminatória): ' . implode('; ', $elim), null, $agora]);
        } elseif ($c) q("UPDATE cur_candidatos SET status = 'novo' WHERE id = ? AND status = 'reprovado'", [$cid]);
        q('INSERT INTO cur_envios (ip_hash, em) VALUES (?, ?)', [$ip, $agora]);
        pdo()->commit();
    } catch (Throwable $e) { pdo()->rollBack(); throw $e; }
    cur_subir($iid); // tenta já mandar para o Drive; se falhar, fica PENDENTE e não atrapalha o candidato
    return ['ok' => true];
}

/** Descobre o tipo pelo conteúdo (não pelo nome). */
function cur_tipo_arquivo(string $b): ?array
{
    if (str_starts_with($b, '%PDF')) return ['application/pdf', 'pdf'];
    if (str_starts_with($b, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1")) return ['application/msword', 'doc'];
    if (str_starts_with($b, "PK\x03\x04") && str_contains(substr($b, 0, 4000) . substr($b, -22000), 'word/')) return ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'];
    if (str_starts_with($b, "\xFF\xD8\xFF")) return ['image/jpeg', 'jpg'];
    if (str_starts_with($b, "\x89PNG")) return ['image/png', 'png'];
    return null;
}

function cur_segredo(): string
{
    $s = cur_cfg('segredo');
    if ($s === '') { cur_cfg_set('segredo', bin2hex(random_bytes(32))); $s = cur_cfg('segredo'); }
    return $s;
}

/** Guarda o arquivo aqui até o Drive confirmar (fora do public_html, tabela arquivos). */
function cur_guardar_local(string $bin, string $mime, string $ext, string $ref): string
{
    $id = uuid();
    $rel = 'curriculos/' . gmdate('Y/m') . '/' . $id . '.' . $ext;
    $dest = arquivos_dir() . '/' . $rel;
    if (!is_dir(dirname($dest)) && !mkdir(dirname($dest), 0750, true) && !is_dir(dirname($dest))) throw new RuntimeException('Sem pasta para arquivos: ' . dirname($dest));
    if (file_put_contents($dest, $bin) === false) throw new RuntimeException('Não gravou o arquivo em ' . $dest);
    q('INSERT INTO arquivos (id, bu, ref, tipo, caminho, mime, bytes, criado_em) VALUES (?,?,?,?,?,?,?,?)', [$id, 'curriculos', $ref, 'curriculo', $rel, $mime, strlen($bin), agora_sql()]);
    return $id;
}

/** Sobe uma inscrição PENDENTE para o Drive. Devolve true se subiu. */
function cur_subir(string $iid): bool
{
    $i = q('SELECT * FROM cur_inscricoes WHERE id = ?', [$iid])->fetch();
    if (!$i || $i['drive_status'] !== 'PENDENTE' || !$i['arquivo_local_id']) return false;
    if (!drive_conectado()) { q('UPDATE cur_inscricoes SET drive_erro = ? WHERE id = ?', ['Google Drive ainda não conectado.', $iid]); return false; }
    $a = q('SELECT caminho FROM arquivos WHERE id = ?', [$i['arquivo_local_id']])->fetch();
    $bin = $a ? @file_get_contents(arquivos_dir() . '/' . $a['caminho']) : false;
    if ($bin === false) { q("UPDATE cur_inscricoes SET drive_erro = 'Arquivo local não encontrado.' WHERE id = ?", [$iid]); return false; }
    try {
        try { [$id, $link] = drive_enviar($bin, $i['arquivo_nome'], $i['arquivo_mime'], drive_pasta_cargo($i)); }
        catch (RuntimeException $e) { if (!str_contains($e->getMessage(), 'será criada de novo')) throw $e; [$id, $link] = drive_enviar($bin, $i['arquivo_nome'], $i['arquivo_mime'], drive_pasta_cargo($i)); }
    } catch (Throwable $e) {
        error_log('[novameta] curriculos drive: ' . $e->getMessage());
        q('UPDATE cur_inscricoes SET drive_erro = ? WHERE id = ?', [mb_substr($e->getMessage(), 0, 300), $iid]);
        cur_cfg_set('drive_ultimo_erro', mb_substr($e->getMessage(), 0, 300));
        return false;
    }
    cur_cfg_set('drive_ultimo_erro', '');
    q("UPDATE cur_inscricoes SET drive_id = ?, drive_link = ?, drive_status = 'OK', drive_erro = NULL, arquivo_local_id = NULL WHERE id = ?", [$id, $link, $iid]);
    apagar_foto($i['arquivo_local_id']); // remove a cópia local: o currículo fica só no Drive
    return true;
}

function cur_sincronizar(int $max): array
{
    if (!drive_conectado()) throw new ErroApi('Conecte o Google Drive primeiro.');
    $ok = 0; $falha = 0;
    foreach (q("SELECT id FROM cur_inscricoes WHERE drive_status = 'PENDENTE' ORDER BY criado_em LIMIT " . (int) $max)->fetchAll(PDO::FETCH_COLUMN) as $id)
        cur_subir($id) ? $ok++ : $falha++;
    $resto = (int) q("SELECT COUNT(*) FROM cur_inscricoes WHERE drive_status = 'PENDENTE'")->fetchColumn();
    $ultimo = $falha ? q("SELECT drive_erro FROM cur_inscricoes WHERE drive_status = 'PENDENTE' AND drive_erro IS NOT NULL ORDER BY criado_em DESC LIMIT 1")->fetchColumn() : null;
    return ['enviados' => $ok, 'falhas' => $falha, 'pendentes' => $resto, 'erro' => $ultimo ?: null];
}

/** GET /api/curriculos/arquivo?id=<inscrição>: abre o currículo (do Drive, ou daqui se ainda não subiu). */
/** Anexo de uma pergunta do tipo upload (fica guardado aqui, não vai para o Drive). */
function cur_anexo(string $id): never
{
    $a = e_uuid($id) ? q("SELECT * FROM arquivos WHERE id = ? AND bu = 'curriculos' AND tipo = 'anexo'", [$id])->fetch() : null;
    $bin = $a ? @file_get_contents(arquivos_dir() . '/' . $a['caminho']) : false;
    if (!$bin) throw new ErroApi('Anexo não encontrado.', 404);
    header('Content-Type: ' . $a['mime']);
    header('Content-Length: ' . strlen($bin));
    header('Content-Disposition: ' . (empty($_GET['baixar']) ? 'inline' : 'attachment') . "; filename*=UTF-8''" . rawurlencode((string) ($a['nome'] ?: 'anexo')));
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; plugin-types application/pdf; sandbox");
    echo $bin;
    exit;
}

function cur_arquivo(string $iid): never
{
    $i = e_uuid($iid) ? q('SELECT * FROM cur_inscricoes WHERE id = ?', [$iid])->fetch() : null;
    if (!$i) throw new ErroApi('Currículo não encontrado.', 404);
    $bin = null;
    if ($i['arquivo_local_id']) { $a = q('SELECT caminho FROM arquivos WHERE id = ?', [$i['arquivo_local_id']])->fetch(); $bin = $a ? @file_get_contents(arquivos_dir() . '/' . $a['caminho']) : null; }
    elseif ($i['drive_id']) { try { $bin = drive_baixar($i['drive_id']); } catch (Throwable $e) { error_log('[novameta] curriculos baixar: ' . $e->getMessage()); } }
    if (!$bin) throw new ErroApi('Não deu para abrir o arquivo agora. Tente pelo link do Drive.', 404);
    $baixar = !empty($_GET['baixar']);
    header('Content-Type: ' . $i['arquivo_mime']);
    header('Content-Length: ' . strlen($bin));
    header('Content-Disposition: ' . ($baixar ? 'attachment' : 'inline') . "; filename*=UTF-8''" . rawurlencode((string) $i['arquivo_nome']));
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; plugin-types application/pdf; sandbox");
    echo $bin;
    exit;
}

/* ---------- painel ---------- */
function cur_carregar(): array
{
    $areas = cur_estrutura(true);
    $c = q("SELECT COUNT(*) total, SUM(lido_em IS NULL AND arquivado = 0) novos, SUM(favorito = 1 AND arquivado = 0) favoritos, SUM(arquivado = 1) arquivados,
        SUM(criado_em >= ?) mes FROM cur_candidatos", [gmdate('Y-m-01 00:00:00')])->fetch();
    $porArea = q('SELECT area_id, COUNT(DISTINCT candidato_id) n FROM cur_inscricoes GROUP BY area_id')->fetchAll(PDO::FETCH_KEY_PAIR);
    $porCargo = q('SELECT cargo_id, COUNT(DISTINCT candidato_id) n FROM cur_inscricoes WHERE cargo_id IS NOT NULL GROUP BY cargo_id')->fetchAll(PDO::FETCH_KEY_PAIR);
    $meses = max(1, (int) (cur_cfg('retencao_meses') ?: 24));
    $r = [
        'eu' => ['id' => CtxCur::$u['id'], 'nome' => CtxCur::$u['nome'], 'papel' => CtxCur::$papel],
        'areas' => $areas, 'por_area' => $porArea, 'por_cargo' => $porCargo,
        'kpi' => ['total' => (int) $c['total'], 'novos' => (int) $c['novos'], 'favoritos' => (int) $c['favoritos'], 'arquivados' => (int) $c['arquivados'], 'mes' => (int) $c['mes']],
        'escolaridade' => CUR_ESCOLARIDADE, 'como_soube' => CUR_COMO_SOUBE, 'tipos' => CUR_TIPOS, 'icones' => CUR_ICONES,
        'cidades' => q("SELECT DISTINCT cidade FROM cur_candidatos WHERE cidade IS NOT NULL AND cidade <> '' ORDER BY cidade LIMIT 200")->fetchAll(PDO::FETCH_COLUMN),
        'link_publico' => rtrim((string) cfg('url_base', ''), '/') . '/trabalhe/',
        'status' => CUR_STATUS, 'ia' => cur_ia_ativa(),
        'por_status' => q('SELECT status, COUNT(*) FROM cur_candidatos WHERE arquivado = 0 GROUP BY status')->fetchAll(PDO::FETCH_KEY_PAIR),
        'testes' => (int) q('SELECT COUNT(*) FROM cur_candidatos WHERE teste = 1')->fetchColumn(),
        'bairros' => q("SELECT DISTINCT bairro FROM cur_candidatos WHERE bairro IS NOT NULL AND bairro <> '' ORDER BY bairro LIMIT 300")->fetchAll(PDO::FETCH_COLUMN),
        'todas_tags' => array_values(array_unique(array_filter(explode(',', (string) q("SELECT GROUP_CONCAT(tags) FROM cur_candidatos WHERE tags IS NOT NULL")->fetchColumn())))),
        'drive' => cur_drive_status() + ['configurado' => drive_configurado(), 'conectado' => drive_conectado(), 'conta' => drive_fake() ? 'teste (pasta local)' : cur_cfg('drive_conta'),
            'pendentes' => (int) q("SELECT COUNT(*) FROM cur_inscricoes WHERE drive_status = 'PENDENTE'")->fetchColumn(),
            'erro' => q("SELECT drive_erro FROM cur_inscricoes WHERE drive_status = 'PENDENTE' AND drive_erro IS NOT NULL ORDER BY criado_em DESC LIMIT 1")->fetchColumn() ?: null,
            'pasta' => ($p = q("SELECT pasta_id FROM cur_drive_pastas WHERE chave = 'raiz'")->fetchColumn()) ? 'https://drive.google.com/drive/folders/' . $p : null],
        'vencidos' => (int) q('SELECT COUNT(*) FROM cur_candidatos WHERE atualizado_em < ?', [gmdate('Y-m-d H:i:s', strtotime("-$meses months"))])->fetchColumn(),
    ];
    if (CtxCur::ger()) $r['config'] = ['pasta_raiz_nome' => cur_cfg('pasta_raiz_nome'), 'retencao_meses' => cur_cfg('retencao_meses'), 'aviso_lgpd' => cur_cfg('aviso_lgpd'), 'envios_por_hora' => cur_cfg('envios_por_hora')];
    return $r;
}

function cur_idade(?string $nasc): ?int { return $nasc ? (int) (new DateTimeImmutable($nasc))->diff(new DateTimeImmutable('today'))->y : null; }

/** Busca no banco de talentos. Filtros: q, area_id, cargo_id, escolaridade, cidade, situacao (ativos|novos|favoritos|arquivados|todos), ordem, idade_min/max. */
function cur_candidatos(array $f): array
{
    $w = []; $p = [];
    $sit = (string) ($f['situacao'] ?? 'ativos');
    if ($sit === 'novos') $w[] = 'c.lido_em IS NULL AND c.arquivado = 0';
    elseif ($sit === 'favoritos') $w[] = 'c.favorito = 1 AND c.arquivado = 0';
    elseif ($sit === 'arquivados') $w[] = 'c.arquivado = 1';
    elseif ($sit !== 'todos') $w[] = 'c.arquivado = 0';
    if ($v = trim((string) ($f['q'] ?? ''))) {
        $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $v) . '%';
        $w[] = '(c.nome LIKE ? OR c.email LIKE ? OR c.telefone LIKE ? OR c.cidade LIKE ? OR c.bairro LIKE ? OR c.tags LIKE ? OR EXISTS (SELECT 1 FROM cur_inscricoes i2 WHERE i2.candidato_id = c.id AND i2.respostas LIKE ?) OR EXISTS (SELECT 1 FROM cur_notas n WHERE n.candidato_id = c.id AND n.texto LIKE ?))';
        array_push($p, $like, $like, $like, $like, $like, $like, $like, $like);
    }
    if (e_uuid($f['area_id'] ?? null)) { $w[] = 'EXISTS (SELECT 1 FROM cur_inscricoes i3 WHERE i3.candidato_id = c.id AND i3.area_id = ?)'; $p[] = $f['area_id']; }
    if (e_uuid($f['cargo_id'] ?? null)) { $w[] = 'EXISTS (SELECT 1 FROM cur_inscricoes i4 WHERE i4.candidato_id = c.id AND i4.cargo_id = ?)'; $p[] = $f['cargo_id']; }
    if (in_array($f['escolaridade'] ?? '', CUR_ESCOLARIDADE, true)) { $w[] = 'c.escolaridade = ?'; $p[] = $f['escolaridade']; }
    if ($v = trim((string) ($f['cidade'] ?? ''))) { $w[] = 'c.cidade = ?'; $p[] = $v; }
    if (isset(CUR_STATUS[$f['status'] ?? ''])) { $w[] = 'c.status = ?'; $p[] = $f['status']; }
    if ((float) ($f['exp_min'] ?? 0) > 0) { $w[] = 'c.exp_meses >= ?'; $p[] = (int) round((float) $f['exp_min'] * 12); }
    if ($v = trim((string) ($f['bairro'] ?? ''))) { $w[] = 'c.bairro = ?'; $p[] = $v; }
    if ($v = trim((string) ($f['tag'] ?? ''))) { $w[] = 'FIND_IN_SET(?, c.tags)'; $p[] = mb_strtolower($v); }
    if ((int) ($f['avaliacao_min'] ?? 0) > 0) { $w[] = 'c.avaliacao >= ?'; $p[] = (int) $f['avaliacao_min']; }
    $ordem = match ($f['ordem'] ?? '') { 'nome' => 'c.nome', 'avaliacao' => 'c.avaliacao DESC, c.atualizado_em DESC', default => 'c.atualizado_em DESC' };
    $rows = q('SELECT c.*, (SELECT COUNT(*) FROM cur_inscricoes i WHERE i.candidato_id = c.id) n_insc,
        (SELECT CONCAT(i.area_nome, IFNULL(CONCAT(" · ", i.cargo_nome), "")) FROM cur_inscricoes i WHERE i.candidato_id = c.id ORDER BY i.criado_em DESC LIMIT 1) ultima,
        (SELECT GROUP_CONCAT(DISTINCT IFNULL(i.cargo_nome, i.area_nome) SEPARATOR "|") FROM cur_inscricoes i WHERE i.candidato_id = c.id) vagas,
        (SELECT COUNT(*) FROM cur_inscricoes i WHERE i.candidato_id = c.id AND i.drive_status = "PENDENTE") pend,
        (SELECT MAX(i.eliminada) FROM cur_inscricoes i WHERE i.candidato_id = c.id) elim
        FROM cur_candidatos c' . ($w ? ' WHERE ' . implode(' AND ', $w) : '') . ' ORDER BY ' . $ordem . ' LIMIT 500', $p)->fetchAll();
    $imin = (int) ($f['idade_min'] ?? 0); $imax = (int) ($f['idade_max'] ?? 0);
    $out = [];
    foreach ($rows as $c) {
        $id = cur_idade($c['nascimento']);
        if (($imin && ($id === null || $id < $imin)) || ($imax && ($id === null || $id > $imax))) continue;
        $out[] = ['id' => $c['id'], 'nome' => $c['nome'], 'email' => $c['email'], 'telefone' => $c['telefone'], 'cidade' => $c['cidade'], 'bairro' => $c['bairro'],
            'idade' => $id, 'escolaridade' => $c['escolaridade'], 'avaliacao' => (int) $c['avaliacao'], 'favorito' => (bool) $c['favorito'], 'arquivado' => (bool) $c['arquivado'],
            'tags' => $c['tags'] ? explode(',', $c['tags']) : [], 'novo' => $c['lido_em'] === null, 'inscricoes' => (int) $c['n_insc'], 'ultima' => $c['ultima'],
            'vagas' => $c['vagas'] ? explode('|', $c['vagas']) : [], 'em' => iso_ts($c['atualizado_em']), 'pendente_drive' => (int) $c['pend'] > 0,
            'status' => $c['status'], 'nota_entrevista' => $c['nota_entrevista'] === null ? null : (float) $c['nota_entrevista'], 'exp_meses' => $c['exp_meses'] === null ? null : (int) $c['exp_meses'],
            'eliminada' => (bool) $c['elim'], 'teste' => (bool) $c['teste']];
    }
    return ['candidatos' => $out, 'limite' => count($rows) >= 500];
}

function cur_cand(string $id): array
{
    $c = e_uuid($id) ? q('SELECT * FROM cur_candidatos WHERE id = ?', [$id])->fetch() : null;
    if (!$c) throw new ErroApi('Candidato não encontrado.', 404);
    return $c;
}

function cur_ficha(string $id): array
{
    $c = cur_cand($id);
    if ($c['lido_em'] === null && CtxCur::edita()) q('UPDATE cur_candidatos SET lido_em = ? WHERE id = ?', [agora_sql(), $id]);
    $ins = q('SELECT * FROM cur_inscricoes WHERE candidato_id = ? ORDER BY criado_em DESC', [$id])->fetchAll();
    $notas = q('SELECT n.id, n.texto, n.criado_em, u.nome autor FROM cur_notas n LEFT JOIN usuarios u ON u.id = n.usuario_id WHERE n.candidato_id = ? ORDER BY n.criado_em DESC', [$id])->fetchAll();
    return ['candidato' => ['id' => $c['id'], 'nome' => $c['nome'], 'email' => $c['email'], 'telefone' => $c['telefone'], 'cidade' => $c['cidade'], 'bairro' => $c['bairro'],
        'nascimento' => $c['nascimento'], 'idade' => cur_idade($c['nascimento']), 'escolaridade' => $c['escolaridade'], 'linkedin' => $c['linkedin'],
        'avaliacao' => (int) $c['avaliacao'], 'favorito' => (bool) $c['favorito'], 'arquivado' => (bool) $c['arquivado'], 'tags' => $c['tags'] ? explode(',', $c['tags']) : [],
        'criado_em' => iso_ts($c['criado_em']), 'atualizado_em' => iso_ts($c['atualizado_em']), 'consentimento_em' => iso_ts($c['consentimento_em']),
        'status' => $c['status'], 'nota_entrevista' => $c['nota_entrevista'] === null ? null : (float) $c['nota_entrevista'], 'teste' => (bool) $c['teste'],
        'perfil' => $c['perfil'] ? json_decode($c['perfil'], true) : null, 'perfil_auto' => $c['perfil_auto'] ? json_decode($c['perfil_auto'], true) : [],
        'perfil_em' => $c['perfil_em'] ? iso_ts($c['perfil_em']) : null, 'perfil_erro' => $c['perfil_erro'],
        'exp_meses' => $c['exp_meses'] === null ? null : (int) $c['exp_meses'], 'exp_area_meses' => $c['exp_area_meses'] === null ? null : (int) $c['exp_area_meses']],
        'inscricoes' => array_map(fn ($i) => ['id' => $i['id'], 'area' => $i['area_nome'], 'cargo' => $i['cargo_nome'], 'area_id' => $i['area_id'], 'cargo_id' => $i['cargo_id'],
            'respostas' => json_decode($i['respostas'], true) ?: [], 'como_soube' => $i['como_soube'], 'em' => iso_ts($i['criado_em']),
            'eliminada' => (bool) $i['eliminada'], 'eliminacao' => $i['eliminacao'],
            'arquivo' => ['nome' => $i['arquivo_nome'], 'mime' => $i['arquivo_mime'], 'bytes' => (int) $i['arquivo_bytes'], 'drive' => $i['drive_status'], 'link' => $i['drive_link'], 'erro' => $i['drive_erro']]], $ins),
        'notas' => array_map(fn ($n) => ['id' => $n['id'], 'texto' => $n['texto'], 'autor' => $n['autor'], 'em' => iso_ts($n['criado_em'])], $notas)];
}

function cur_candidato_salvar(string $id, array $d): array
{
    $c = cur_cand($id);
    $set = []; $p = [];
    if (array_key_exists('avaliacao', $d)) { $set[] = 'avaliacao = ?'; $p[] = max(0, min(5, (int) $d['avaliacao'])); }
    if (array_key_exists('favorito', $d)) { $set[] = 'favorito = ?'; $p[] = $d['favorito'] ? 1 : 0; }
    if (array_key_exists('arquivado', $d)) { $set[] = 'arquivado = ?'; $p[] = $d['arquivado'] ? 1 : 0; }
    if (array_key_exists('tags', $d)) {
        $t = array_values(array_unique(array_filter(array_map(fn ($x) => mb_strtolower(cur_txt(str_replace(',', ' ', (string) $x), 30)), (array) $d['tags']))));
        $set[] = 'tags = ?'; $p[] = $t ? mb_substr(implode(',', array_slice($t, 0, 12)), 0, 240) : null;
    }
    if (array_key_exists('nao_lido', $d)) { $set[] = 'lido_em = ?'; $p[] = $d['nao_lido'] ? null : agora_sql(); }
    if (!$set) throw new ErroApi('Nada para salvar.');
    q('UPDATE cur_candidatos SET ' . implode(', ', $set) . ' WHERE id = ?', [...$p, $id]);
    auditar('curriculos', 'cur_candidatos', $id, 'editar', CtxCur::$u['id'], null, $d);
    return cur_ficha($id);
}

function cur_nota(string $id, string $texto): array
{
    cur_cand($id);
    if ($texto === '') throw new ErroApi('Escreva a anotação.');
    q('INSERT INTO cur_notas (id, candidato_id, texto, usuario_id, criado_em) VALUES (?,?,?,?,?)', [uuid(), $id, mb_substr($texto, 0, 4000), CtxCur::$u['id'], agora_sql()]);
    return cur_ficha($id);
}

/** Exclui a ficha, as inscrições, as anotações e os arquivos (no Drive também). Pedido de exclusão (LGPD) ou prazo vencido. */
function cur_apagar(string $id, string $motivo): void
{
    $c = cur_cand($id);
    foreach (q('SELECT id, drive_id, arquivo_local_id FROM cur_inscricoes WHERE candidato_id = ?', [$id])->fetchAll() as $i) {
        if ($i['drive_id']) { try { drive_apagar($i['drive_id']); } catch (Throwable $e) { error_log('[novameta] curriculos apagar drive: ' . $e->getMessage()); } }
        if ($i['arquivo_local_id']) apagar_foto($i['arquivo_local_id']);
        apagar_fotos_de('curriculos', $i['id']); // anexos das perguntas
    }
    q('DELETE FROM cur_inscricoes WHERE candidato_id = ?', [$id]);
    q('DELETE FROM cur_notas WHERE candidato_id = ?', [$id]);
    q('DELETE FROM cur_candidatos WHERE id = ?', [$id]);
    auditar('curriculos', 'cur_candidatos', $id, 'excluir', CtxCur::$u['id'] ?? null, ['nome' => $c['nome']], null, $motivo);
}
function cur_candidato_excluir(string $id): array { cur_apagar($id, 'exclusão pela gestão'); return ['ok' => true]; }
function cur_excluir_vencidos(): array
{
    $meses = max(1, (int) (cur_cfg('retencao_meses') ?: 24));
    $ids = q('SELECT id FROM cur_candidatos WHERE atualizado_em < ?', [gmdate('Y-m-d H:i:s', strtotime("-$meses months"))])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($ids as $id) cur_apagar($id, "prazo de guarda vencido ($meses meses)");
    return ['excluidos' => count($ids)];
}

/* ---------- editor do formulário (gestão) ---------- */
function cur_area_salvar(array $a): array
{
    $nome = cur_txt($a['nome'] ?? '', 80);
    if ($nome === '') throw new ErroApi('Dê um nome para a área.');
    $ic = in_array($a['icone'] ?? '', CUR_ICONES, true) ? $a['icone'] : 'ficha';
    $desc = cur_txt($a['descricao'] ?? '', 240) ?: null;
    if (e_uuid($a['id'] ?? null) && q('SELECT 1 FROM cur_areas WHERE id = ?', [$a['id']])->fetchColumn())
        q('UPDATE cur_areas SET nome = ?, descricao = ?, icone = ?, ativo = ? WHERE id = ?', [$nome, $desc, $ic, !empty($a['ativo']) ? 1 : 0, $a['id']]);
    else q('INSERT INTO cur_areas (id, nome, descricao, icone, ordem) VALUES (?,?,?,?,?)', [uuid(), $nome, $desc, $ic, 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM cur_areas')->fetchColumn()]);
    return ['areas' => cur_estrutura(true)];
}

function cur_cargo_salvar(array $c): array
{
    $nome = cur_txt($c['nome'] ?? '', 80);
    if ($nome === '') throw new ErroApi('Dê um nome para o cargo.');
    if (e_uuid($c['id'] ?? null) && ($ant = q('SELECT * FROM cur_cargos WHERE id = ?', [$c['id']])->fetch())) {
        q('UPDATE cur_cargos SET nome = ?, ativo = ? WHERE id = ?', [$nome, !empty($c['ativo']) ? 1 : 0, $c['id']]);
        if ($ant['nome'] !== $nome) q('DELETE FROM cur_drive_pastas WHERE chave = ?', ['c:' . $c['id']]); // próxima pasta com o nome novo
    } else {
        $aid = (string) ($c['area_id'] ?? '');
        if (!q('SELECT 1 FROM cur_areas WHERE id = ?', [$aid])->fetchColumn()) throw new ErroApi('Área não encontrada.');
        q('INSERT INTO cur_cargos (id, area_id, nome, ordem) VALUES (?,?,?,?)', [uuid(), $aid, $nome, 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM cur_cargos WHERE area_id = ?', [$aid])->fetchColumn()]);
    }
    return ['areas' => cur_estrutura(true)];
}

function cur_pergunta_salvar(array $p): array
{
    $rot = cur_txt($p['rotulo'] ?? '', 200);
    if ($rot === '') throw new ErroApi('Escreva a pergunta.');
    $tipo = in_array($p['tipo'] ?? '', CUR_TIPOS, true) ? $p['tipo'] : throw new ErroApi('Tipo de resposta inválido.');
    $op = null;
    if (in_array($tipo, ['opcoes', 'multipla'], true)) {
        $l = array_values(array_unique(array_filter(array_map(fn ($x) => cur_txt($x, 80), (array) ($p['opcoes'] ?? [])))));
        if (count($l) < 2) throw new ErroApi('Coloque pelo menos 2 opções.');
        $op = json_encode(array_slice($l, 0, 40), JSON_UNESCAPED_UNICODE);
    }
    $ajuda = cur_txt($p['ajuda'] ?? '', 200) ?: null;
    $cargo = e_uuid($p['cargo_id'] ?? null) ? $p['cargo_id'] : null;
    $obr = !empty($p['obrigatoria']) ? 1 : 0;
    $el = !empty($p['eliminatoria']) && in_array($tipo, ['opcoes', 'multipla', 'sim_nao', 'numero'], true) ? 1 : 0;
    $es = $el ? cur_txt($p['elimina_se'] ?? '', 200) : '';
    if ($el && $es === '') throw new ErroApi('Diga qual resposta elimina o candidato.');
    if ($el && $tipo === 'numero' && !preg_match('/^[<>]=?\s*-?\d+([.,]\d+)?$/', $es)) throw new ErroApi('Para número, use por exemplo "<2" (elimina abaixo de 2).');
    if (e_uuid($p['id'] ?? null) && q('SELECT 1 FROM cur_perguntas WHERE id = ?', [$p['id']])->fetchColumn())
        q('UPDATE cur_perguntas SET rotulo = ?, ajuda = ?, tipo = ?, opcoes = ?, obrigatoria = ?, eliminatoria = ?, elimina_se = ?, cargo_id = ?, ativo = ? WHERE id = ?', [$rot, $ajuda, $tipo, $op, $obr, $el, $es ?: null, $cargo, !empty($p['ativo']) ? 1 : 0, $p['id']]);
    else {
        $aid = (string) ($p['area_id'] ?? '');
        if (!q('SELECT 1 FROM cur_areas WHERE id = ?', [$aid])->fetchColumn()) throw new ErroApi('Área não encontrada.');
        if ($cargo && !q('SELECT 1 FROM cur_cargos WHERE id = ? AND area_id = ?', [$cargo, $aid])->fetchColumn()) throw new ErroApi('Cargo não é desta área.');
        q('INSERT INTO cur_perguntas (id, area_id, cargo_id, rotulo, ajuda, tipo, opcoes, obrigatoria, eliminatoria, elimina_se, ordem) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
            [uuid(), $aid, $cargo, $rot, $ajuda, $tipo, $op, $obr, $el, $es ?: null, 1 + (int) q('SELECT COALESCE(MAX(ordem),0) FROM cur_perguntas WHERE area_id = ?', [$aid])->fetchColumn()]);
    }
    return ['areas' => cur_estrutura(true)];
}

function cur_pergunta_excluir(string $id): array
{
    q('DELETE FROM cur_perguntas WHERE id = ?', [$id]); // as respostas já enviadas guardam o texto da pergunta
    return ['areas' => cur_estrutura(true)];
}

/** Sobe/desce área, cargo ou pergunta (troca a ordem com o vizinho). */
function cur_mover(string $tipo, string $id, int $dir): array
{
    [$tab, $grupo] = match ($tipo) { 'area' => ['cur_areas', null], 'cargo' => ['cur_cargos', 'area_id'], 'pergunta' => ['cur_perguntas', 'area_id'], default => throw new ErroApi('Tipo inválido.') };
    $it = q("SELECT * FROM $tab WHERE id = ?", [$id])->fetch();
    if (!$it || !in_array($dir, [-1, 1], true)) throw new ErroApi('Item não encontrado.');
    $l = q("SELECT id FROM $tab" . ($grupo ? " WHERE $grupo = ?" : '') . ' ORDER BY ordem, id', $grupo ? [$it[$grupo]] : [])->fetchAll(PDO::FETCH_COLUMN);
    $pos = array_search($id, $l, true);
    $alvo = $pos + $dir;
    if ($alvo >= 0 && $alvo < count($l)) { [$l[$pos], $l[$alvo]] = [$l[$alvo], $l[$pos]]; }
    foreach ($l as $i => $x) q("UPDATE $tab SET ordem = ? WHERE id = ?", [$i + 1, $x]);
    return ['areas' => cur_estrutura(true)];
}

function cur_config_salvar(array $c): array
{
    if (isset($c['pasta_raiz_nome'])) {
        $n = cur_txt($c['pasta_raiz_nome'], 100);
        if ($n === '') throw new ErroApi('Dê um nome para a pasta do Drive.');
        if ($n !== cur_cfg('pasta_raiz_nome')) { cur_cfg_set('pasta_raiz_nome', $n); q('DELETE FROM cur_drive_pastas'); }
    }
    if (isset($c['retencao_meses'])) cur_cfg_set('retencao_meses', (string) max(6, min(120, (int) $c['retencao_meses'])));
    if (isset($c['envios_por_hora'])) cur_cfg_set('envios_por_hora', (string) max(1, min(50, (int) $c['envios_por_hora'])));
    if (isset($c['aviso_lgpd'])) { $t = trim((string) $c['aviso_lgpd']); if (mb_strlen($t) < 30) throw new ErroApi('O texto de autorização está curto demais.'); cur_cfg_set('aviso_lgpd', mb_substr($t, 0, 1000)); }
    return cur_carregar();
}
