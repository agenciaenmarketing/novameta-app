/**
 * Camada de configuração: lê a aba Config com cache (CacheService).
 * Nenhum parâmetro de negócio deve ser hardcoded fora daqui — sempre ler via obterConfig*.
 */

var CACHE_CONFIG_CHAVE = 'config_valores_v1';
var CACHE_CONFIG_TTL_SEGUNDOS = 21600; // 6h — invalidado manualmente ao salvar Config

function obterTodasConfigs_() {
  var cache = CacheService.getScriptCache();
  var cacheado = cache.get(CACHE_CONFIG_CHAVE);
  if (cacheado) return JSON.parse(cacheado);

  var linhas = lerLinhas('Config');
  var mapa = {};
  linhas.forEach(function (linha) {
    mapa[linha.chave] = linha.valor;
  });
  cache.put(CACHE_CONFIG_CHAVE, JSON.stringify(mapa), CACHE_CONFIG_TTL_SEGUNDOS);
  return mapa;
}

function invalidarCacheConfig() {
  CacheService.getScriptCache().remove(CACHE_CONFIG_CHAVE);
}

/** Retorna o valor bruto (string) de uma chave de Config, ou o padrão se ausente. */
function obterConfig(chave, valorPadrao) {
  var configs = obterTodasConfigs_();
  if (Object.prototype.hasOwnProperty.call(configs, chave)) return configs[chave];
  if (valorPadrao === undefined) {
    throw new Error('Config ausente e sem padrão: ' + chave);
  }
  return valorPadrao;
}

function obterConfigNumero(chave, valorPadrao) {
  var valor = obterConfig(chave, valorPadrao === undefined ? undefined : String(valorPadrao));
  var numero = Number(valor);
  if (isNaN(numero)) throw new Error('Config "' + chave + '" não é numérica: ' + valor);
  return numero;
}

function obterConfigLista(chave, valorPadrao) {
  var valor = obterConfig(chave, valorPadrao);
  if (!valor) return [];
  return String(valor).split(',').map(function (item) { return item.trim(); }).filter(Boolean);
}

function obterConfigBooleana(chave, valorPadrao) {
  var valor = obterConfig(chave, valorPadrao === undefined ? undefined : (valorPadrao ? 'S' : 'N'));
  return String(valor).toUpperCase() === 'S' || String(valor).toLowerCase() === 'true';
}
