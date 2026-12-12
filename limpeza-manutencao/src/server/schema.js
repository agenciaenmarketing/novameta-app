/**
 * Definição central das abas da planilha BD_Higienizacao.
 * Fonte única de verdade para setup.js (criação/seed) e db.js (leitura/escrita).
 * Cabeçalhos usados como chave de mapeamento — nunca índice fixo de coluna.
 */

var NOME_PLANILHA = 'BD_Higienizacao';

var ESQUEMA_ABAS = {
  Config: {
    headers: ['chave', 'valor', 'descricao', 'tipo'],
    chavePrimaria: 'chave',
    geraId: false
  },
  Destinatarios: {
    headers: ['evento', 'tipo_envio', 'emails_to', 'emails_cc', 'ativo'],
    chavePrimaria: 'evento',
    geraId: false
  },
  Usuarios: {
    headers: ['id', 'nome', 'email', 'perfil', 'pin_hash', 'pin_salt', 'turno', 'dias_escala', 'ativo', 'tentativas_pin', 'bloqueado_ate'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  Ambientes: {
    headers: ['id', 'nome', 'localizacao', 'tipo', 'frequencia_dia', 'horario_limite', 'procedimentos_obrigatorios', 'responsavel_padrao_id', 'qr_chave', 'ativo'],
    chavePrimaria: 'id',
    geraId: false
  },
  Procedimentos: {
    headers: ['id', 'nome', 'descricao', 'ordem', 'ativo'],
    chavePrimaria: 'id',
    geraId: false
  },
  ProcedimentoProduto: {
    headers: ['procedimento_id', 'produto_id', 'sugestao_qtd_padrao'],
    chavePrimaria: null,
    geraId: false
  },
  Calendario: {
    headers: ['data', 'tipo', 'descricao'],
    chavePrimaria: null,
    geraId: false
  },
  Execucoes: {
    headers: ['id', 'data_ref', 'hora_inicio', 'hora_envio', 'ambiente_id', 'colaborador_id', 'procedimentos', 'cumpriu_obrigatorios', 'fotos_ids', 'fotos_urls', 'observacao', 'status', 'validacao', 'validado_por', 'validado_em', 'motivo_reprovacao', 'origem', 'user_agent', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  Pendencias: {
    headers: ['data_ref', 'ambiente_id', 'status_dia', 'execucao_id', 'alertado_lembrete', 'alertado_atraso', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: null,
    geraId: false
  },
  Ocorrencias: {
    headers: ['id', 'data', 'ambiente_id', 'colaborador_id', 'tipo', 'descricao', 'foto_id', 'gravidade', 'status', 'resolvido_por', 'resolvido_em', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  Produtos: {
    headers: ['id', 'codigo', 'nome', 'categoria', 'unidade_estoque', 'unidade_consumo', 'fator_conversao', 'embalagem_compra', 'qtd_por_embalagem', 'modo_baixa', 'controla_validade', 'estoque_minimo_manual', 'fornecedor_preferencial_id', 'custo_medio_atual', 'ativo', 'observacao'],
    chavePrimaria: 'id',
    geraId: false
  },
  Fornecedores: {
    headers: ['id', 'razao_social', 'nome_fantasia', 'cnpj', 'contato', 'telefone', 'email', 'prazo_entrega_dias_uteis', 'observacao', 'ativo'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  ProdutoFornecedor: {
    headers: ['produto_id', 'fornecedor_id', 'preferencial', 'prazo_especifico_dias', 'codigo_no_fornecedor', 'embalagem_compra'],
    chavePrimaria: null,
    geraId: false
  },
  Lotes: {
    headers: ['id', 'produto_id', 'lote', 'validade', 'data_entrada', 'qtd_entrada', 'saldo_lote', 'valor_unitario', 'recebimento_id', 'status', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  Movimentacoes: {
    headers: ['id', 'data_hora', 'tipo', 'produto_id', 'lote_id', 'qtd', 'qtd_informada', 'unidade_informada', 'colaborador_id', 'ambiente_id', 'execucao_id', 'pedido_id', 'valor_unitario', 'custo_total', 'motivo', 'registrado_por'],
    chavePrimaria: 'id',
    geraId: 'UUID',
    imutavel: true
  },
  Saldos: {
    headers: ['produto_id', 'saldo_total', 'saldo_disponivel', 'consumo_medio_diario', 'desvio_padrao_diario', 'estoque_seguranca', 'ponto_pedido', 'estoque_maximo', 'cobertura_dias', 'status', 'qtd_em_pedidos_abertos', 'calculado_em', 'base_calculo'],
    chavePrimaria: 'produto_id',
    geraId: false
  },
  Pedidos: {
    headers: ['id', 'data_criacao', 'origem', 'fornecedor_id', 'status', 'aprovado_por', 'aprovado_em', 'motivo_reprovacao', 'comprado_em', 'comprado_por_email', 'previsao_entrega', 'recebido_em', 'observacao', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: 'id',
    geraId: 'SEQUENCIAL_PEDIDO'
  },
  PedidoItens: {
    headers: ['pedido_id', 'produto_id', 'qtd_sugerida', 'qtd_aprovada', 'qtd_recebida', 'unidade', 'observacao', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: null,
    geraId: false
  },
  Recebimentos: {
    headers: ['id', 'pedido_id', 'data', 'recebido_por', 'observacao', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  RecebimentoItens: {
    headers: ['recebimento_id', 'produto_id', 'lote', 'validade', 'qtd', 'valor_unitario', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: null,
    geraId: false
  },
  Inventarios: {
    headers: ['id', 'data', 'responsavel', 'status', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: 'id',
    geraId: 'UUID'
  },
  InventarioItens: {
    headers: ['inventario_id', 'produto_id', 'lote_id', 'saldo_sistema', 'contagem', 'diferenca', 'motivo', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'],
    chavePrimaria: null,
    geraId: false
  },
  AlertasEnviados: {
    headers: ['chave_evento', 'evento', 'referencia', 'nivel', 'enviado_em', 'destinatarios'],
    chavePrimaria: 'chave_evento',
    geraId: false
  },
  Auditoria: {
    headers: ['data_hora', 'usuario', 'perfil', 'acao', 'entidade', 'entidade_id', 'antes', 'depois'],
    chavePrimaria: null,
    geraId: false
  },
  Logs: {
    headers: ['data_hora', 'nivel', 'funcao', 'mensagem', 'stack'],
    chavePrimaria: null,
    geraId: false
  }
};

var PASTAS_DRIVE = ['Fotos', 'Relatorios', 'QR Codes', 'Backups'];
var NOME_PASTA_RAIZ = 'Sistema Higienização – Nova Meta';

if (typeof module !== 'undefined') {
  module.exports = { NOME_PLANILHA: NOME_PLANILHA, ESQUEMA_ABAS: ESQUEMA_ABAS, PASTAS_DRIVE: PASTAS_DRIVE, NOME_PASTA_RAIZ: NOME_PASTA_RAIZ };
}
