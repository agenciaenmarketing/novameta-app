# Portal — histórico

## 16/12/2026 — Avisos, Alunos, Central de Compras e Painel da Direção (pacote dez/2026, seções 5–6)
- Migração `120_portal.sql`:
  - `avisos`, `aviso_leituras`;
  - `alunos.situacao`, `ano_entrada`, `ano_saida` (inativos viram `ex_aluno`);
  - `aluno_historico`, `compras_status`.
- API (`api/portal/`):
  - `avisos.php`: público por todos/perfil/setor/pessoa, agenda, fixado, prioridade, categoria em `config_geral.avisos_categorias`, confirmação de leitura, anexos em `arquivos` com bu `avisos`;
  - `alunos.php`: situação com motivo e histórico, filtros, CSV, situações em `config_geral.alunos_situacoes`;
  - `compras.php`: Central de Compras com chaves `est:`, `coz:` e `man:`, e `painel_direcao()`.
- Front (`portal/src/`):
  - `a-avisos.js`, `a-alunos.js` (substitui a antiga "Ficha do aluno" por Alunos + ficha com linha do tempo), `a-compras.js`;
  - editores de categorias e situações em `a-config.js`.
- Quem edita alunos: administrador do Portal, direção/coordenação dos Eventos, direção/secretaria do Uniforme.
- Compras e Painel: só o administrador do Portal.
- Testes: `api/testes/portal_test.php`.
- Comum: correção do nome de documentos em `salvar_documento()` (antes virava "arquivo.pdf").
