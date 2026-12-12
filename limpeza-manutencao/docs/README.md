# Sistema de Higienização e Estoque de Limpeza — Colégio Nova Meta

> Pasta `limpeza-manutencao/` do repositório `novameta-app`. Fase 0 (fundação) feita em Google Apps Script + Google Sheets, no repositório antigo `colegionovameta-limpeza`. Pela decisão de 12/12/2026 a BU deve migrar para a API PHP + MySQL da base comum (ver `CLAUDE.md` na raiz). Comandos (`npm test`, `clasp`) rodam dentro desta pasta.

Sistema interno para controle da equipe de limpeza (registro via QR Code, fotos e
checklist), controle de estoque do almoxarifado (entradas, saídas, lotes, validade),
reposição inteligente e fluxo de compras com e-mails automáticos.

## Arquitetura

| Camada | Tecnologia |
|---|---|
| Backend | Google Apps Script (V8) |
| Front-end | HtmlService (SPA leve, mobile-first) |
| Banco de dados | Google Sheets (`BD_Higienizacao`) |
| Arquivos | Google Drive |
| E-mail | MailApp/GmailApp |
| Agendamentos | Triggers de tempo do Apps Script |
| Dev local | clasp + git; testes de regra de negócio com Jest |

Sem servidor próprio, sem custo de infraestrutura além do Google Workspace já
existente no domínio `colegionovameta.com.br`.

## Estrutura do repositório

```
src/
  appsscript.json        manifest do projeto Apps Script (rootDir do clasp)
  server/
    schema.js             definição das abas da planilha (fonte única de verdade)
    db.js                  repositório genérico sobre Sheets (lock, cache, CRUD)
    config.js               camada de configuração (aba Config, com cache)
    setup.js                 setup idempotente: cria planilha, abas, pastas, seeds
    main.js                   doGet + include() do HtmlService
    core/                      funções puras (testáveis fora do Apps Script)
  client/                      views HtmlService (mobile-first)
  emails/                      templates de e-mail
tests/                          testes Jest das funções puras em core/
docs/                           documentação do projeto
```

## Por que as regras de negócio ficam em `core/`

Toda regra de cálculo (estoque, conformidade, custo, datas de operação) é escrita
como função pura — sem `SpreadsheetApp`, `PropertiesService` etc. — e roda tanto no
Apps Script quanto no Node/Jest, usando o padrão:

```js
if (typeof module !== 'undefined') module.exports = { ... };
```

Isso permite testar a lógica de negócio (ex.: cálculo de ponto de pedido, conformidade
de limpeza) sem precisar de uma planilha real.

## Rodando os testes

```
npm install
npm test
```

## Deploy

Ver [`docs/INSTALACAO.md`](./INSTALACAO.md) para o passo a passo completo (conta
institucional, `clasp`, `setup()`, triggers, publicação do Web App).

## Status

Fase 0 (Fundação) concluída: repositório, `appsscript.json`, `setup()` idempotente,
camada `db.js`/`config.js`, Jest rodando. Ver `docs/CHANGELOG.md`.
