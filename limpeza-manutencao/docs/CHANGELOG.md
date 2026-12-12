# Changelog

## Fase 0 — Fundação
- Estrutura do repositório (`src/server`, `src/client`, `src/emails`, `tests`, `docs`).
- `src/server/schema.js`: definição central de todas as abas de `BD_Higienizacao`.
- `src/server/setup.js`: setup idempotente (planilha, abas, formatação/validação,
  proteção de abas, pastas do Drive, seeds de Config/Procedimentos/Ambientes/
  Produtos/ProcedimentoProduto via upsert por chave).
- `src/server/db.js`: repositório genérico sobre Sheets (leitura/escrita em lote,
  `LockService`, `CacheService` para catálogos).
- `src/server/config.js`: camada de configuração com cache sobre a aba `Config`.
- `src/server/core/datasOperacao.js`: funções puras de dias de operação (testadas
  com Jest).
- `src/server/main.js` + `src/client/index.html`/`estilos.html`/`logo.html`: Web App
  esqueleto (doGet, identidade visual, logo placeholder).
- `docs/README.md`, `docs/INSTALACAO.md`, `docs/DECISOES.md`, `docs/MODELO_DE_DADOS.md`.
- `package.json` (Jest), `appsscript.json`, `.clasp.json.example`, `.claspignore`,
  `.gitignore`.
