<?php
// Tabelas que o front do Passeios enxerga (mesmos nomes do Supabase) → tabelas MySQL.
// Tipos: u uuid, s texto, i inteiro, n decimal, b booleano, d data, t data-hora, h hora, j JSON.
// Padrões: valores fixos, '@uuid' ou '@agora'. Coluna ausente na lista = não existe para a API.
declare(strict_types=1);

const PADROES_PARAMETROS = [
    'adesao_estimada' => 80, 'gratuidades' => 0, 'alunos_por_acompanhante' => 10, 'min_acompanhantes' => 2,
    'impostos_pct' => 0, 'inadimplencia_pct' => 0, 'margem_minima_pct' => 5, 'margem_alvo_pct' => 15,
    'margem_premium_pct' => 25, 'arredondamento' => 1, 'impostos_modo' => 'pct', 'impostos_valor' => 0,
];

function esquema(): array
{
    static $e = null;
    if ($e !== null) return $e;
    $e = [
        'profiles' => ['sql' => 'usuarios', 'pk' => ['id'], 'cols' => [
            'id' => ['u'], 'nome' => ['s', ''], 'email' => ['s', ''], 'ativo' => ['b', true], 'created_at' => ['t', '@agora', 'criado_em'],
        ]],
        'user_roles' => ['sql' => 'usuario_papeis', 'pk' => ['id'], 'cols' => [
            'id' => ['s'], 'user_id' => ['u'], 'role' => ['s'],
        ]],
        'professor_turmas' => ['sql' => 'professor_turmas', 'pk' => ['user_id', 'turma_id'], 'cols' => [
            'user_id' => ['u'], 'turma_id' => ['u'],
        ]],
        'audit_log' => ['sql' => 'auditoria', 'pk' => ['id'], 'cols' => [
            'id' => ['s'], 'tabela' => ['s'], 'registro_id' => ['s'], 'acao' => ['s'], 'usuario_id' => ['u'],
            'antes' => ['j'], 'depois' => ['j'], 'em' => ['t'],
        ]],
        'configuracoes' => ['sql' => 'pas_configuracoes', 'pk' => ['chave'], 'cols' => [
            'chave' => ['s'], 'valor' => ['j'],
        ]],
        'turmas' => ['sql' => 'turmas', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'nome' => ['s'], 'segmento' => ['s'], 'ano_letivo' => ['i', '@ano'],
            'professor' => ['s', null], 'ativo' => ['b', true],
        ]],
        'alunos' => ['sql' => 'alunos', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'matricula' => ['s'], 'nome' => ['s'], 'turma_id' => ['u', null], 'responsavel' => ['s', null],
            'telefone' => ['s', null], 'email' => ['s', null], 'ativo' => ['b', true], 'updated_at' => ['t', '@agora'],
        ]],
        'passeios' => ['sql' => 'pas_passeios', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'tipo' => ['s', 'passeio'], 'chamada' => ['s', null], 'nao_permitido' => ['s', null], 'avisos' => ['s', null],
            'nome' => ['s'], 'destino' => ['s'], 'objetivo' => ['s', null], 'data' => ['d'], 'hora_saida' => ['h', null], 'hora_retorno' => ['h', null],
            'programacao' => ['s', null], 'valor_inclui' => ['s', null], 'politica_cancelamento' => ['s', null], 'local_embarque' => ['s', null],
            'prazo_confirmacao' => ['d', null], 'vencimento_pagamento' => ['d', null], 'formas_pagamento' => ['j', ['pix', 'boleto']],
            'parcelas_max' => ['i', 1], 'o_que_levar' => ['s', null], 'uniforme' => ['s', null], 'lanche_incluso' => ['b', false],
            'lanche_obs' => ['s', null], 'contato_responsavel' => ['s', null], 'meta_adesao' => ['n', 80], 'minimo_alunos' => ['i', 0],
            'valor_final' => ['n', null], 'status' => ['s', 'rascunho'], 'aprendizados' => ['s', null], 'fechado_em' => ['t', null],
            'tags' => ['j', []], 'gratuito' => ['b', false], 'sem_custo' => ['b', false],
            'created_by' => ['u', '@usuario'], 'created_at' => ['t', '@agora'],
        ]],
        'passeio_turmas' => ['sql' => 'pas_passeio_turmas', 'pk' => ['passeio_id', 'turma_id'], 'cols' => [
            'passeio_id' => ['u'], 'turma_id' => ['u'],
        ]],
        'planos' => ['sql' => 'pas_planos', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'passeio_id' => ['u'], 'nome' => ['s'], 'descricao' => ['s', null], 'dias' => ['i', 1],
            'valor' => ['n', null], 'mix_pct' => ['n', 0], 'ordem' => ['i', 0],
        ]],
        'participacoes' => ['sql' => 'pas_participacoes', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'passeio_id' => ['u'], 'aluno_id' => ['u'], 'turma_id' => ['u', null], 'resposta' => ['s', 'pendente'],
            'motivo_nao' => ['s', null], 'motivo_obs' => ['s', null], 'respondido_em' => ['t', null], 'autorizacao' => ['b', false],
            'observacoes' => ['s', null], 'presenca_ida' => ['b', false], 'presenca_volta' => ['b', false], 'checkin_em' => ['t', null],
            'avulso' => ['b', false], 'canal_resposta' => ['s', null], 'respondido_por' => ['s', null], 'registrado_por' => ['u', null],
            'origem_resposta' => ['s', null], 'plano_id' => ['u', null],
        ]],
        'cobrancas' => ['sql' => 'pas_cobrancas', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'participacao_id' => ['u'], 'passeio_id' => ['u'], 'forma' => ['s', null], 'valor' => ['n', null],
            'parcelas' => ['i', 1], 'emitido_em' => ['d', null], 'vencimento' => ['d', null], 'status' => ['s', 'nao_emitido'],
            'pago_em' => ['d', null], 'valor_pago' => ['n', null], 'taxa_real' => ['n', null], 'observacoes' => ['s', null],
            'canal_informacao' => ['s', null], 'registrado_por' => ['u', null], 'origem' => ['s', null],
        ]],
        'custos_passeio' => ['sql' => 'pas_custos_passeio', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'passeio_id' => ['u'], 'categoria' => ['s'], 'descricao' => ['s', null], 'tipo' => ['s'],
            'valor_previsto' => ['n', 0], 'capacidade' => ['i', null], 'quantidade_realizada' => ['n', null],
            'valor_realizado' => ['n', null], 'comprovante_url' => ['s', null],
        ]],
        'parametros_precificacao' => ['sql' => 'pas_parametros_precificacao', 'pk' => ['passeio_id'], 'cols' => [
            'passeio_id' => ['u'], 'adesao_estimada' => ['n', 80], 'gratuidades' => ['i', 0], 'alunos_por_acompanhante' => ['i', 10],
            'min_acompanhantes' => ['i', 2], 'mix_pagamento' => ['j', []], 'impostos_pct' => ['n', 0], 'inadimplencia_pct' => ['n', 0],
            'margem_minima_pct' => ['n', 5], 'margem_alvo_pct' => ['n', 15], 'margem_premium_pct' => ['n', 25], 'arredondamento' => ['n', 1],
            'impostos_modo' => ['s', 'pct'], 'impostos_valor' => ['n', 0], 'preco_escolhido' => ['n', null], 'justificativa' => ['s', null],
        ]],
        'comunicados' => ['sql' => 'pas_comunicados', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'passeio_id' => ['u'], 'chave' => ['s'], 'titulo' => ['s'], 'publico' => ['s', 'todos'],
            'data_prevista' => ['d', null], 'texto' => ['s', ''], 'status' => ['s', 'rascunho'], 'ordem' => ['i', 0],
            'aprovado_por' => ['u', null], 'aprovado_em' => ['t', null], 'enviado_por' => ['u', null], 'enviado_em' => ['t', null],
        ]],
        'historico' => ['sql' => 'pas_historico', 'pk' => ['id'], 'cols' => [
            'id' => ['u', '@uuid'], 'passeio_id' => ['u'], 'participacao_id' => ['u', null], 'tipo' => ['s'], 'de' => ['s', null],
            'para' => ['s', null], 'canal' => ['s', null], 'origem' => ['s', null], 'detalhe' => ['s', null], 'usuario_id' => ['u', null],
            'em' => ['t', '@agora'],
        ]],
    ];
    return $e;
}

function meta(string $tabela): array
{
    $m = esquema()[$tabela] ?? null;
    if (!$m) throw new ErroApi("Tabela desconhecida: $tabela.", 400);
    return $m;
}

/** Nome da coluna no MySQL. */
function col_sql(array $m, string $c): string
{
    return $m['cols'][$c][2] ?? $c;
}

/** Valor vindo do front → valor para gravar. */
function para_sql(string $tipo, mixed $v): mixed
{
    if ($v === null) return null;
    switch ($tipo) {
        case 'b': return $v ? 1 : 0;
        case 'i': return is_numeric($v) ? (int) $v : throw new ErroApi('Número inválido.');
        case 'n': return is_numeric($v) ? (string) $v : ($v === '' ? null : throw new ErroApi('Valor numérico inválido.'));
        case 'j': return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
        case 'u': return $v === '' ? null : (e_uuid($v) ? strtolower($v) : throw new ErroApi('Identificador inválido.'));
        case 'd': {
            if ($v === '') return null;
            $s = substr((string) $v, 0, 10);
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $s)) throw new ErroApi('Data inválida.');
            return $s;
        }
        case 't': {
            if ($v === '') return null;
            try { return (new DateTimeImmutable((string) $v))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.v'); }
            catch (Exception) { throw new ErroApi('Data e hora inválidas.'); }
        }
        case 'h': {
            if ($v === '') return null;
            if (!preg_match('/^\d{2}:\d{2}(:\d{2})?$/', (string) $v)) throw new ErroApi('Hora inválida.');
            return strlen((string) $v) === 5 ? $v . ':00' : (string) $v;
        }
        default: return is_scalar($v) ? (string) $v : throw new ErroApi('Texto inválido.');
    }
}

/** Valor do MySQL → valor para o front (mesmo formato do Supabase). */
function do_sql(string $tipo, mixed $v): mixed
{
    if ($v === null) return null;
    return match ($tipo) {
        'b' => (bool) $v,
        'i' => (int) $v,
        'n' => (float) $v,
        'j' => json_decode((string) $v, true),
        't' => iso_ts((string) $v),
        'h' => (string) $v,
        default => (string) $v,
    };
}

/** Normaliza um valor do front para comparar com o que veio do banco (regras e "mudou?"). */
function normalizar(string $tipo, mixed $v): mixed
{
    return $v === null ? null : do_sql($tipo, para_sql($tipo, $v));
}
