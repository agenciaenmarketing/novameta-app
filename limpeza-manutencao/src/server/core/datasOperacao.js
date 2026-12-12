/**
 * Funções puras de dias de operação (calendário de limpeza).
 * Sem dependência de SpreadsheetApp/PropertiesService — testável via Jest.
 * Datas de entrada/saída são strings 'AAAA-MM-DD' para evitar ambiguidade de fuso horário;
 * a conversão de/para Date do Apps Script fica na camada de servidor (config.js/triggers.js).
 */

var ABREVIACOES_DIA_SEMANA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];

var TIPOS_CALENDARIO_QUE_SUSPENDEM = ['FERIADO', 'RECESSO', 'SEM_LIMPEZA'];

function diaSemanaAbreviado(dataISO) {
  var partes = dataISO.split('-').map(Number);
  var data = new Date(partes[0], partes[1] - 1, partes[2]);
  return ABREVIACOES_DIA_SEMANA[data.getDay()];
}

function eDiaOperacaoPadrao(dataISO, diasOperacao) {
  return diasOperacao.indexOf(diaSemanaAbreviado(dataISO)) !== -1;
}

function buscarExcecao(dataISO, calendarioExcecoes) {
  for (var i = 0; i < calendarioExcecoes.length; i++) {
    if (calendarioExcecoes[i].data === dataISO) return calendarioExcecoes[i];
  }
  return null;
}

/**
 * Decide se `dataISO` é dia de operação, aplicando as exceções do Calendário
 * sobre o padrão semanal (DIAS_OPERACAO). EXTRA força operação mesmo fora do padrão;
 * FERIADO/RECESSO/SEM_LIMPEZA suspendem mesmo em dia do padrão.
 */
function eDiaOperacao(dataISO, diasOperacao, calendarioExcecoes) {
  var excecao = buscarExcecao(dataISO, calendarioExcecoes || []);
  if (excecao) {
    if (excecao.tipo === 'EXTRA') return true;
    if (TIPOS_CALENDARIO_QUE_SUSPENDEM.indexOf(excecao.tipo) !== -1) return false;
  }
  return eDiaOperacaoPadrao(dataISO, diasOperacao);
}

function adicionarDias(dataISO, n) {
  var partes = dataISO.split('-').map(Number);
  var data = new Date(partes[0], partes[1] - 1, partes[2]);
  data.setDate(data.getDate() + n);
  var mm = String(data.getMonth() + 1).padStart(2, '0');
  var dd = String(data.getDate()).padStart(2, '0');
  return data.getFullYear() + '-' + mm + '-' + dd;
}

/** Lista (inclusive) as datas 'AAAA-MM-DD' de operação entre dataInicioISO e dataFimISO. */
function listarDiasOperacao(dataInicioISO, dataFimISO, diasOperacao, calendarioExcecoes) {
  var resultado = [];
  var atual = dataInicioISO;
  var guardaLoop = 0;
  while (atual <= dataFimISO && guardaLoop < 3660) {
    if (eDiaOperacao(atual, diasOperacao, calendarioExcecoes)) resultado.push(atual);
    atual = adicionarDias(atual, 1);
    guardaLoop++;
  }
  return resultado;
}

function contarDiasOperacao(dataInicioISO, dataFimISO, diasOperacao, calendarioExcecoes) {
  return listarDiasOperacao(dataInicioISO, dataFimISO, diasOperacao, calendarioExcecoes).length;
}

if (typeof module !== 'undefined') {
  module.exports = {
    diaSemanaAbreviado: diaSemanaAbreviado,
    eDiaOperacaoPadrao: eDiaOperacaoPadrao,
    eDiaOperacao: eDiaOperacao,
    adicionarDias: adicionarDias,
    listarDiasOperacao: listarDiasOperacao,
    contarDiasOperacao: contarDiasOperacao
  };
}
