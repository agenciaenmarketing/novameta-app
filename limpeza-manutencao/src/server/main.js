/**
 * Ponto de entrada do Web App (HtmlService) e utilitário de include de templates.
 * O roteamento completo por perfil/tela chega na Fase 1 — por ora serve a página base.
 */

function doGet(e) {
  var template = HtmlService.createTemplateFromFile('index');
  return template.evaluate()
    .setTitle(obterConfig('NOME_SISTEMA', 'Higienização Nova Meta'))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setFaviconUrl('https://www.google.com/images/icons/product/sheets-32.png');
}

/** Inclui o conteúdo de um arquivo .html do client dentro de outro template (padrão do HtmlService). */
function include(nomeArquivo) {
  return HtmlService.createHtmlOutputFromFile(nomeArquivo).getContent();
}
