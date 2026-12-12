/**
 * Repositório genérico sobre Google Sheets.
 * Mapeamento por nome de cabeçalho (nunca índice fixo), leitura/escrita em lote,
 * LockService em toda escrita, CacheService para catálogos. Fonte de esquema: schema.js.
 */

var CATALOGOS_CACHEAVEIS = ['Produtos', 'Ambientes', 'Procedimentos', 'ProcedimentoProduto', 'Usuarios', 'Fornecedores', 'ProdutoFornecedor', 'Calendario'];
var CACHE_ABA_TTL_SEGUNDOS = 1800; // 30 min

function obterIdPlanilha_() {
  var id = PropertiesService.getScriptProperties().getProperty('ID_PLANILHA_BD');
  if (!id) throw new Error('Planilha BD_Higienizacao não configurada. Rode setup() primeiro.');
  return id;
}

function obterPlanilha_() {
  return SpreadsheetApp.openById(obterIdPlanilha_());
}

function obterAba_(nomeAba) {
  var esquema = ESQUEMA_ABAS[nomeAba];
  if (!esquema) throw new Error('Aba desconhecida no esquema: ' + nomeAba);
  var aba = obterPlanilha_().getSheetByName(nomeAba);
  if (!aba) throw new Error('Aba não encontrada na planilha: ' + nomeAba);
  return aba;
}

function chaveCacheAba_(nomeAba) {
  return 'aba_' + nomeAba + '_v1';
}

function invalidarCacheAba(nomeAba) {
  CacheService.getScriptCache().remove(chaveCacheAba_(nomeAba));
}

function linhasParaObjetos_(valores) {
  if (valores.length === 0) return [];
  var cabecalhos = valores[0];
  var linhas = [];
  for (var i = 1; i < valores.length; i++) {
    var objeto = {};
    for (var c = 0; c < cabecalhos.length; c++) {
      objeto[cabecalhos[c]] = valores[i][c];
    }
    objeto._linha = i + 1; // linha real na planilha (1-based, já considerando o cabeçalho)
    linhas.push(objeto);
  }
  return linhas;
}

/** Lê todas as linhas de uma aba como array de objetos {cabecalho: valor}. Usa cache para catálogos. */
function lerLinhas(nomeAba) {
  var usaCache = CATALOGOS_CACHEAVEIS.indexOf(nomeAba) !== -1;
  if (usaCache) {
    var cacheado = CacheService.getScriptCache().get(chaveCacheAba_(nomeAba));
    if (cacheado) return JSON.parse(cacheado);
  }
  var aba = obterAba_(nomeAba);
  var linhas = linhasParaObjetos_(aba.getDataRange().getValues());
  if (usaCache) {
    CacheService.getScriptCache().put(chaveCacheAba_(nomeAba), JSON.stringify(linhas), CACHE_ABA_TTL_SEGUNDOS);
  }
  return linhas;
}

/** Busca um registro pela chave primária da aba (ver schema.js). Retorna null se não achar. */
function buscarPorId(nomeAba, id) {
  var esquema = ESQUEMA_ABAS[nomeAba];
  if (!esquema.chavePrimaria) throw new Error('Aba "' + nomeAba + '" não tem chave primária definida.');
  var linhas = lerLinhas(nomeAba);
  for (var i = 0; i < linhas.length; i++) {
    if (String(linhas[i][esquema.chavePrimaria]) === String(id)) return linhas[i];
  }
  return null;
}

function gerarProximoIdSequencial_(prefixo, chavePropriedadeBase) {
  var ano = Utilities.formatDate(new Date(), obterConfig('FUSO', 'America/Sao_Paulo'), 'yyyy');
  var propriedades = PropertiesService.getScriptProperties();
  var chave = chavePropriedadeBase + ano;
  var atual = Number(propriedades.getProperty(chave) || '0') + 1;
  propriedades.setProperty(chave, String(atual));
  return prefixo + '-' + ano + '-' + String(atual).padStart(4, '0');
}

function gerarId_(esquema) {
  if (esquema.geraId === 'UUID') return Utilities.getUuid();
  if (esquema.geraId === 'SEQUENCIAL_PEDIDO') return gerarProximoIdSequencial_('PED', 'SEQ_PEDIDOS_');
  return null;
}

function objetoParaLinha_(cabecalhos, objeto) {
  return cabecalhos.map(function (h) {
    return Object.prototype.hasOwnProperty.call(objeto, h) ? objeto[h] : '';
  });
}

function comLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function usuarioAtual_(usuario) {
  return usuario || Session.getActiveUser().getEmail() || 'sistema';
}

/** Insere uma linha. Preenche id (se a aba gera automaticamente) e campos de auditoria. */
function inserirLinha(nomeAba, objeto, usuario) {
  return inserirLinhas(nomeAba, [objeto], usuario)[0];
}

/** Insere várias linhas de uma vez: uma trava, uma escrita em lote (setValues). */
function inserirLinhas(nomeAba, objetos, usuario) {
  var esquema = ESQUEMA_ABAS[nomeAba];
  if (!esquema) throw new Error('Aba desconhecida no esquema: ' + nomeAba);
  var quemRegistra = usuarioAtual_(usuario);
  var agora = new Date();

  return comLock_(function () {
    var aba = obterAba_(nomeAba);
    var cabecalhos = esquema.headers;
    var temAuditoria = cabecalhos.indexOf('criado_em') !== -1;

    var completos = objetos.map(function (objetoOriginal) {
      var objeto = Object.assign({}, objetoOriginal);
      if (esquema.chavePrimaria && esquema.geraId && !objeto[esquema.chavePrimaria]) {
        objeto[esquema.chavePrimaria] = gerarId_(esquema);
      }
      if (temAuditoria) {
        objeto.criado_em = objeto.criado_em || agora;
        objeto.criado_por = objeto.criado_por || quemRegistra;
        objeto.atualizado_em = objeto.atualizado_em || agora;
        objeto.atualizado_por = objeto.atualizado_por || quemRegistra;
      }
      return objeto;
    });

    var linhas = completos.map(function (objeto) { return objetoParaLinha_(cabecalhos, objeto); });
    aba.getRange(aba.getLastRow() + 1, 1, linhas.length, cabecalhos.length).setValues(linhas);

    if (CATALOGOS_CACHEAVEIS.indexOf(nomeAba) !== -1) invalidarCacheAba(nomeAba);
    return completos;
  });
}

/**
 * Atualiza os campos informados de uma linha identificada por chavePrimaria = valorChave.
 * Só sobrescreve os campos presentes em `camposParciais`; os demais são preservados.
 * Abas marcadas `imutavel` no esquema (ex.: Movimentacoes) recusam atualização.
 */
function atualizarLinha(nomeAba, valorChave, camposParciais, usuario) {
  var esquema = ESQUEMA_ABAS[nomeAba];
  if (!esquema || !esquema.chavePrimaria) throw new Error('Aba "' + nomeAba + '" não suporta atualização por chave.');
  if (esquema.imutavel) throw new Error('Aba "' + nomeAba + '" é um ledger imutável e não pode ser atualizada.');
  var quemAtualiza = usuarioAtual_(usuario);

  return comLock_(function () {
    var aba = obterAba_(nomeAba);
    var cabecalhos = esquema.headers;
    var colunaChave = cabecalhos.indexOf(esquema.chavePrimaria);
    var dados = aba.getDataRange().getValues();

    for (var i = 1; i < dados.length; i++) {
      if (String(dados[i][colunaChave]) === String(valorChave)) {
        var linhaAtual = {};
        cabecalhos.forEach(function (h, c) { linhaAtual[h] = dados[i][c]; });
        var linhaNova = Object.assign({}, linhaAtual, camposParciais);
        if (cabecalhos.indexOf('atualizado_em') !== -1) {
          linhaNova.atualizado_em = new Date();
          linhaNova.atualizado_por = quemAtualiza;
        }
        aba.getRange(i + 1, 1, 1, cabecalhos.length).setValues([objetoParaLinha_(cabecalhos, linhaNova)]);
        if (CATALOGOS_CACHEAVEIS.indexOf(nomeAba) !== -1) invalidarCacheAba(nomeAba);
        return linhaNova;
      }
    }
    throw new Error('Registro não encontrado em "' + nomeAba + '" para ' + esquema.chavePrimaria + ' = ' + valorChave);
  });
}
