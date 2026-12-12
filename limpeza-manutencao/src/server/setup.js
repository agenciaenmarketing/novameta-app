/**
 * Setup idempotente do sistema: cria a planilha BD_Higienizacao, todas as abas do esquema,
 * pastas do Drive e os dados iniciais (seeds). Rodar duas vezes NUNCA duplica dados —
 * toda inserção de seed é um upsert por chave.
 *
 * Uso: abrir o editor do Apps Script (conta institucional) e rodar `setup()` manualmente.
 */

function setup() {
  var planilha = obterOuCriarPlanilha_();
  criarAbasFaltantes_(planilha);
  aplicarFormatacaoEValidacoes_(planilha);
  protegerAbas_(planilha);
  obterOuCriarPastasDrive_();

  semearConfig_();
  semearProcedimentos_();
  semearAmbientes_();
  semearProdutos_();
  semearProcedimentoProduto_();

  invalidarCacheConfig();
  Object.keys(ESQUEMA_ABAS).forEach(invalidarCacheAba);

  Logger.log('Setup concluído. Planilha: ' + planilha.getUrl());
  return { planilhaUrl: planilha.getUrl() };
}

// ---------------------------------------------------------------------------
// Planilha e abas
// ---------------------------------------------------------------------------

function obterOuCriarPlanilha_() {
  var propriedades = PropertiesService.getScriptProperties();
  var id = propriedades.getProperty('ID_PLANILHA_BD');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      Logger.log('ID_PLANILHA_BD salvo não abre mais (' + e.message + '). Criando nova planilha.');
    }
  }
  var planilha = SpreadsheetApp.create(NOME_PLANILHA);
  propriedades.setProperty('ID_PLANILHA_BD', planilha.getId());
  return planilha;
}

function criarAbasFaltantes_(planilha) {
  Object.keys(ESQUEMA_ABAS).forEach(function (nomeAba) {
    var esquema = ESQUEMA_ABAS[nomeAba];
    var aba = planilha.getSheetByName(nomeAba);
    if (!aba) {
      aba = planilha.insertSheet(nomeAba);
      aba.getRange(1, 1, 1, esquema.headers.length).setValues([esquema.headers]);
      aba.setFrozenRows(1);
      aba.getRange(1, 1, 1, esquema.headers.length).setFontWeight('bold');
    } else {
      var cabecalhoAtual = aba.getRange(1, 1, 1, esquema.headers.length).getValues()[0];
      var confere = esquema.headers.every(function (h, i) { return cabecalhoAtual[i] === h; });
      if (!confere) {
        Logger.log('ATENÇÃO: cabeçalho da aba "' + nomeAba + '" não confere com o esquema. Corrija manualmente antes de continuar.');
      }
    }
  });

  // Remove a aba padrão em branco criada automaticamente pelo Sheets ("Página1"/"Sheet1"),
  // só quando ela não faz parte do nosso esquema e está vazia.
  planilha.getSheets().forEach(function (aba) {
    var nome = aba.getName();
    if (!ESQUEMA_ABAS[nome] && aba.getLastRow() === 0 && aba.getLastColumn() === 0) {
      planilha.deleteSheet(aba);
    }
  });
}

var LISTAS_VALIDACAO_ = {
  Config: { tipo: ['TEXTO', 'NUMERO', 'LISTA', 'HORA', 'EMAIL', 'BOOLEANO'] },
  Usuarios: { perfil: ['ADMIN', 'SUPERVISAO', 'LIMPEZA'], ativo: ['S', 'N'] },
  Ambientes: { ativo: ['S', 'N'] },
  Procedimentos: { ativo: ['S', 'N'] },
  Produtos: { modo_baixa: ['EXECUCAO', 'RETIRADA'], controla_validade: ['S', 'N'], ativo: ['S', 'N'] },
  Fornecedores: { ativo: ['S', 'N'] },
  Calendario: { tipo: ['FERIADO', 'RECESSO', 'SEM_LIMPEZA', 'EXTRA'] }
};

function aplicarFormatacaoEValidacoes_(planilha) {
  Object.keys(LISTAS_VALIDACAO_).forEach(function (nomeAba) {
    var esquema = ESQUEMA_ABAS[nomeAba];
    var aba = planilha.getSheetByName(nomeAba);
    if (!aba) return;
    var colunas = LISTAS_VALIDACAO_[nomeAba];
    Object.keys(colunas).forEach(function (nomeColuna) {
      var indice = esquema.headers.indexOf(nomeColuna);
      if (indice === -1) return;
      var regra = SpreadsheetApp.newDataValidation()
        .requireValueInList(colunas[nomeColuna], true)
        .setAllowInvalid(false)
        .build();
      aba.getRange(2, indice + 1, Math.max(aba.getMaxRows() - 1, 1), 1).setDataValidation(regra);
    });
  });
}

function protegerAbas_(planilha) {
  Object.keys(ESQUEMA_ABAS).forEach(function (nomeAba) {
    var aba = planilha.getSheetByName(nomeAba);
    if (!aba) return;
    var protecoes = aba.getProtections(SpreadsheetApp.ProtectionType.SHEET);
    if (protecoes.length > 0) return; // já protegida — idempotente
    aba.protect()
      .setDescription('Editado apenas pelo Web App do sistema — edição manual aqui fura a auditoria.')
      .setWarningOnly(true);
  });
}

// ---------------------------------------------------------------------------
// Pastas do Drive
// ---------------------------------------------------------------------------

function obterOuCriarPastaPorNomeEPropriedade_(nome, chavePropriedade, pastaPai) {
  var propriedades = PropertiesService.getScriptProperties();
  var id = propriedades.getProperty(chavePropriedade);
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (e) {
      Logger.log('Pasta salva em ' + chavePropriedade + ' não existe mais. Recriando.');
    }
  }
  var existentes = pastaPai.getFoldersByName(nome);
  var pasta = existentes.hasNext() ? existentes.next() : pastaPai.createFolder(nome);
  propriedades.setProperty(chavePropriedade, pasta.getId());
  return pasta;
}

function obterOuCriarPastasDrive_() {
  var raiz = obterOuCriarPastaPorNomeEPropriedade_(NOME_PASTA_RAIZ, 'ID_PASTA_RAIZ', DriveApp.getRootFolder());
  var mapaChaves = { Fotos: 'ID_PASTA_FOTOS', Relatorios: 'ID_PASTA_RELATORIOS', 'QR Codes': 'ID_PASTA_QRCODES', Backups: 'ID_PASTA_BACKUPS' };
  PASTAS_DRIVE.forEach(function (nomePasta) {
    obterOuCriarPastaPorNomeEPropriedade_(nomePasta, mapaChaves[nomePasta], raiz);
  });
  return raiz;
}

// ---------------------------------------------------------------------------
// Seeds (upsert por chave — idempotentes)
// ---------------------------------------------------------------------------

function semearPorChave_(nomeAba, registros, obterChave) {
  var existentes = lerLinhas(nomeAba);
  var chavesExistentes = {};
  existentes.forEach(function (linha) { chavesExistentes[obterChave(linha)] = true; });
  var faltantes = registros.filter(function (r) { return !chavesExistentes[obterChave(r)]; });
  if (faltantes.length > 0) inserirLinhas(nomeAba, faltantes, 'setup');
  return faltantes.length;
}

function semearConfig_() {
  var configs = [
    ['NOME_SISTEMA', 'Higienização Nova Meta', 'Nome exibido no app e nos e-mails', 'TEXTO'],
    ['FUSO', 'America/Sao_Paulo', 'Fuso horário do sistema', 'TEXTO'],
    ['DIAS_OPERACAO', 'SEG,TER,QUA,QUI,SEX', 'Dias da semana com operação padrão', 'LISTA'],
    ['HORARIO_LIMITE_PADRAO', '10:00', 'Horário limite padrão da limpeza diária', 'HORA'],
    ['LEMBRETE_ANTES_MIN', '30', 'Minutos antes do limite para lembrete', 'NUMERO'],
    ['TOLERANCIA_ATRASO_MIN', '15', 'Minutos de tolerância após o limite antes de marcar atraso', 'NUMERO'],
    ['HORARIO_FECHAMENTO_DIA', '18:00', 'Horário em que pendências viram NAO_REALIZADA', 'HORA'],
    ['HORARIO_RESUMO_DIARIO', '18:00', 'Horário de envio do resumo diário', 'HORA'],
    ['PROCEDIMENTOS_OBRIGATORIOS_PADRAO', '1,2,3,4', 'Procedimentos obrigatórios padrão por ambiente', 'LISTA'],
    ['FOTOS_MIN', '1', 'Mínimo de fotos por execução', 'NUMERO'],
    ['FOTOS_MAX', '3', 'Máximo de fotos por execução', 'NUMERO'],
    ['FOTO_LARGURA_MAX_PX', '1280', 'Largura máxima da foto após compressão', 'NUMERO'],
    ['FOTO_QUALIDADE', '0.7', 'Qualidade JPEG da compressão (0 a 1)', 'NUMERO'],
    ['RETENCAO_FOTOS_MESES', '12', 'Meses de retenção de fotos antes da limpeza', 'NUMERO'],
    ['JANELA_CONSUMO_DIAS', '60', 'Janela (dias) usada no cálculo de consumo médio', 'NUMERO'],
    ['HISTORICO_MINIMO_DIAS', '14', 'Dias mínimos de histórico para usar cálculo automático', 'NUMERO'],
    ['DIAS_SEGURANCA', '5', 'Dias de estoque de segurança mínimo', 'NUMERO'],
    ['NIVEL_SERVICO_Z', '1.65', 'Fator Z do nível de serviço (estoque de segurança)', 'NUMERO'],
    ['DIAS_COBERTURA', '30', 'Dias de cobertura alvo do estoque máximo', 'NUMERO'],
    ['LEAD_TIME_PADRAO_DIAS', '7', 'Prazo de entrega padrão quando não há fornecedor definido', 'NUMERO'],
    ['ALERTA_VALIDADE_DIAS', '30', 'Dias antes do vencimento para alertar validade', 'NUMERO'],
    ['FAIXA_ATENCAO_FATOR', '1.3', 'Multiplicador do ponto de pedido para status ATENCAO', 'NUMERO'],
    ['PIN_MAX_TENTATIVAS', '5', 'Tentativas de PIN erradas antes de bloquear', 'NUMERO'],
    ['PIN_BLOQUEIO_MIN', '15', 'Minutos de bloqueio após exceder tentativas de PIN', 'NUMERO'],
    ['SESSAO_HORAS', '12', 'Duração da sessão da equipe de limpeza', 'NUMERO'],
    ['EMAIL_REMETENTE_NOME', 'Sistema Higienização – Colégio Nova Meta', 'Nome exibido como remetente dos e-mails', 'TEXTO'],
    ['EMAIL_FINANCEIRO', 'Financeiro@colegionovameta.com.br', 'E-mail padrão do Financeiro', 'EMAIL'],
    ['EMAIL_DIRETORIA', 'Diretoria@colegionovameta.com.br', 'E-mail padrão da Diretoria', 'EMAIL'],
    ['EMAIL_COMUNICACAO', 'Comunicacao@colegionovameta.com.br', 'E-mail padrão da Comunicação', 'EMAIL'],
    ['DIA_RELATORIO_MENSAL', '1', 'Dia do mês de envio do relatório mensal', 'NUMERO'],
    ['BACKUP_SEMANAL_DIA', 'DOM', 'Dia da semana do backup automático', 'TEXTO']
  ].map(function (linha) {
    return { chave: linha[0], valor: linha[1], descricao: linha[2], tipo: linha[3] };
  });
  semearPorChave_('Config', configs, function (r) { return r.chave; });
}

function semearProcedimentos_() {
  var procedimentos = [
    [1, 'Coleta de lixo', 'Recolher e trocar sacos de lixo'],
    [2, 'Limpeza vaso sanitário', 'Limpeza e desinfecção do vaso sanitário'],
    [3, 'Limpeza pia', 'Limpeza da pia e espelho'],
    [4, 'Limpeza piso', 'Varrer e passar pano no piso'],
    [5, 'Refil papel higiênico', 'Reposição do papel higiênico'],
    [6, 'Refil de copo', 'Reposição de copos descartáveis'],
    [7, 'Refil sabonete', 'Reposição de sabonete líquido / álcool em gel'],
    [8, 'Refil papel secar mão', 'Reposição de papel toalha']
  ].map(function (linha, indice) {
    return { id: String(linha[0]), nome: linha[1], descricao: linha[2], ordem: indice + 1, ativo: 'S' };
  });
  semearPorChave_('Procedimentos', procedimentos, function (r) { return r.id; });
}

function semearAmbientes_() {
  var ambientes = [];
  for (var i = 1; i <= 6; i++) {
    var id = 'BAN' + String(i).padStart(2, '0');
    ambientes.push({
      id: id,
      nome: 'Banheiro ' + String(i).padStart(2, '0'),
      localizacao: 'A DEFINIR',
      tipo: 'BANHEIRO',
      frequencia_dia: 1,
      horario_limite: '',
      procedimentos_obrigatorios: '',
      responsavel_padrao_id: '',
      qr_chave: Utilities.getUuid(),
      ativo: 'S'
    });
  }
  semearPorChave_('Ambientes', ambientes, function (r) { return r.id; });
}

var PRODUTOS_SEED_ = [
  ['P001', 'Papel higiênico rolão 300 m folha dupla', 'Descartáveis', 'rolo', 'rolo', 1, 'fardo 8 rolos', 8, 'EXECUCAO', 'N', 40, ''],
  ['P002', 'Papel higiênico rolo convencional 30 m', 'Descartáveis', 'rolo', 'rolo', 1, 'fardo 64 rolos', 64, 'EXECUCAO', 'N', 64, 'Usar P001 ou P002, conforme dispenser do ambiente'],
  ['P003', 'Papel toalha interfolhado 2 dobras', 'Descartáveis', 'pacote 1.000 fl', 'pacote', 1, 'caixa 5 pacotes', 5, 'EXECUCAO', 'N', 15, ''],
  ['P004', 'Papel toalha bobina', 'Descartáveis', 'rolo', 'rolo', 1, 'fardo 6 rolos', 6, 'EXECUCAO', 'N', 6, 'Somente para ambientes com dispenser de bobina'],
  ['P005', 'Sabonete líquido refil 800 ml', 'Higiene', 'refil', 'refil', 1, 'caixa 12', 12, 'EXECUCAO', 'S', 12, ''],
  ['P006', 'Sabonete líquido galão 5 L', 'Higiene', 'galão', 'ml', 5000, 'unidade', 1, 'EXECUCAO', 'S', 2, ''],
  ['P007', 'Álcool em gel 70% refil 800 ml', 'Higiene', 'refil', 'refil', 1, 'caixa 12', 12, 'EXECUCAO', 'S', 6, ''],
  ['P008', 'Copo descartável 180 ml', 'Descartáveis', 'pacote 100', 'pacote', 1, 'caixa 25 pacotes', 25, 'EXECUCAO', 'N', 10, ''],
  ['P009', 'Saco de lixo 30 L', 'Descartáveis', 'pacote 100', 'unidade', 100, 'pacote', 1, 'EXECUCAO', 'N', 3, ''],
  ['P010', 'Saco de lixo 50 L', 'Descartáveis', 'pacote 100', 'unidade', 100, 'pacote', 1, 'EXECUCAO', 'N', 3, ''],
  ['P011', 'Saco de lixo 100 L reforçado', 'Descartáveis', 'pacote 100', 'unidade', 100, 'pacote', 1, 'EXECUCAO', 'N', 2, ''],
  ['P012', 'Saquinho para absorvente', 'Descartáveis', 'pacote 100', 'unidade', 100, 'pacote', 1, 'EXECUCAO', 'N', 2, 'Banheiro feminino'],
  ['P013', 'Bloco/pedra sanitária', 'Higiene', 'unidade', 'unidade', 1, 'caixa 12', 12, 'EXECUCAO', 'N', 12, ''],
  ['P014', 'Gel adesivo sanitário refil', 'Higiene', 'refil', 'refil', 1, 'caixa 6', 6, 'EXECUCAO', 'S', 6, ''],
  ['P015', 'Odorizador automático refil aerossol', 'Higiene', 'refil', 'refil', 1, 'caixa 6', 6, 'EXECUCAO', 'S', 6, ''],
  ['P020', 'Desinfetante 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 4, ''],
  ['P021', 'Água sanitária 2,5% 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 4, ''],
  ['P022', 'Detergente neutro 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 2, ''],
  ['P023', 'Limpador multiuso 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 2, ''],
  ['P024', 'Limpador sanitário / desincrustante ácido 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 2, ''],
  ['P025', 'Limpa-vidros 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 1, ''],
  ['P026', 'Desengordurante 5 L', 'Químicos', 'galão', 'galão', 1, 'caixa 4', 4, 'RETIRADA', 'S', 1, ''],
  ['P027', 'Álcool 70% líquido 1 L', 'Químicos', 'frasco', 'frasco', 1, 'caixa 12', 12, 'RETIRADA', 'S', 6, ''],
  ['P028', 'Sabão em pó 1 kg', 'Químicos', 'pacote', 'pacote', 1, 'fardo 10', 10, 'RETIRADA', 'S', 2, 'Lavagem de panos'],
  ['P040', 'Pano de chão (saco alvejado)', 'Utensílios', 'unidade', 'unidade', 1, 'pacote 10', 10, 'RETIRADA', 'N', 10, ''],
  ['P041', 'Pano multiuso tipo Perfex', 'Utensílios', 'rolo', 'rolo', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P042', 'Esponja dupla face', 'Utensílios', 'unidade', 'unidade', 1, 'pacote 10', 10, 'RETIRADA', 'N', 10, ''],
  ['P043', 'Fibra de limpeza pesada', 'Utensílios', 'unidade', 'unidade', 1, 'pacote 10', 10, 'RETIRADA', 'N', 5, ''],
  ['P044', 'Escova sanitária com suporte', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 3, ''],
  ['P045', 'Escova de lavar/limpeza', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P046', 'Refil de mop úmido', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P047', 'Vassoura', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P048', 'Rodo 60 cm', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P049', 'Balde 20 L', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 1, ''],
  ['P050', 'Pá de lixo', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 1, ''],
  ['P051', 'Borrifador 500 ml', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 3, ''],
  ['P052', 'Desentupidor', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 1, ''],
  ['P053', 'Placa sinalizadora "piso molhado"', 'Utensílios', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P054', 'Flanela', 'Utensílios', 'unidade', 'unidade', 1, 'pacote 10', 10, 'RETIRADA', 'N', 5, ''],
  ['P060', 'Luva de borracha cano longo (par) M/G', 'EPI', 'par', 'par', 1, 'pacote 12', 12, 'RETIRADA', 'N', 4, ''],
  ['P061', 'Luva descartável nitrílica', 'EPI', 'caixa 100', 'caixa', 1, 'caixa', 1, 'RETIRADA', 'S', 2, ''],
  ['P062', 'Máscara descartável', 'EPI', 'caixa 50', 'caixa', 1, 'caixa', 1, 'RETIRADA', 'S', 1, ''],
  ['P063', 'Óculos de proteção', 'EPI', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P064', 'Avental impermeável', 'EPI', 'unidade', 'unidade', 1, 'unidade', 1, 'RETIRADA', 'N', 2, ''],
  ['P065', 'Bota de borracha (par)', 'EPI', 'par', 'par', 1, 'unidade', 1, 'RETIRADA', 'N', 2, '']
];

function semearProdutos_() {
  var produtos = PRODUTOS_SEED_.map(function (l) {
    return {
      id: l[0], codigo: l[0], nome: l[1], categoria: l[2], unidade_estoque: l[3], unidade_consumo: l[4],
      fator_conversao: l[5], embalagem_compra: l[6], qtd_por_embalagem: l[7], modo_baixa: l[8],
      controla_validade: l[9], estoque_minimo_manual: l[10], fornecedor_preferencial_id: '',
      custo_medio_atual: 0, ativo: 'S', observacao: l[11]
    };
  });
  semearPorChave_('Produtos', produtos, function (r) { return r.id; });
}

// procedimento_id -> [codigo_produto, sugestao_qtd_padrao]
var PROCEDIMENTO_PRODUTO_SEED_ = {
  1: [['P009', 1], ['P010', 1], ['P011', 1]],
  2: [['P024', ''], ['P020', ''], ['P013', 1], ['P014', 1]],
  3: [['P023', ''], ['P025', ''], ['P042', '']],
  4: [['P020', ''], ['P021', ''], ['P022', ''], ['P040', ''], ['P046', '']],
  5: [['P001', 1], ['P002', 1]],
  6: [['P008', 1]],
  7: [['P005', 1], ['P007', 1]],
  8: [['P003', 1], ['P004', 1]]
};

function semearProcedimentoProduto_() {
  var registros = [];
  Object.keys(PROCEDIMENTO_PRODUTO_SEED_).forEach(function (procedimentoId) {
    PROCEDIMENTO_PRODUTO_SEED_[procedimentoId].forEach(function (par) {
      registros.push({ procedimento_id: procedimentoId, produto_id: par[0], sugestao_qtd_padrao: par[1] });
    });
  });
  var existentes = lerLinhas('ProcedimentoProduto');
  var chave = function (r) { return r.procedimento_id + '|' + r.produto_id; };
  var chavesExistentes = {};
  existentes.forEach(function (l) { chavesExistentes[chave(l)] = true; });
  var faltantes = registros.filter(function (r) { return !chavesExistentes[chave(r)]; });
  if (faltantes.length > 0) inserirLinhas('ProcedimentoProduto', faltantes, 'setup');
}
