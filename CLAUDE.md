# novameta-app — contexto para o Claude

Portal de minisistemas (BUs) do **Colégio Nova Meta**, publicado em **novameta.app** (Hostinger).
Faz parte do Business Plan de 5–10 anos do colégio. Toda a produção dos sistemas acontece neste repositório, pelo Claude Code.

- Idioma: português (BR). Moeda R$ 1.234,56. Datas dd/mm/aaaa.
- O usuário quer respostas curtas e diretas, sem introdução nem conclusão.

## BUs

| Pasta | BU | Situação |
|---|---|---|
| `/` (index.html) | Portal: login único, atalhos dos sistemas, "O que fazer hoje" (pendências de todas as BUs por perfil), Avisos (público-alvo, agenda, leitura), Alunos (situação, filtros, CSV, linha do tempo, eventos e uniformes), e para o administrador: Painel da Direção, Central de Compras, Configurações, Auditoria e **gestão de usuários de todos os sistemas** (`/api/portal/*`) | Preact; fonte em `portal/src/`, montado por `comum/montar.py portal` |
| `uniforme/` | Vendas, encomendas, estoque, compras às confecções, trocas, cupons, DRE | front v4 ligado à API (`/api/uniforme`, login único); modo demonstração só sem API. Falta publicar. `uniforme/versao-vite-supabase/` = versão React/Supabase anterior, só referência |
| `passeios/` | Nova Meta Eventos: adesão, cobrança, precificação, fechamento, comunicados, avaliação por sala | React + Vite + TS rodando na API PHP + MySQL (`npm run build:hostinger`); Vercel + Supabase antigos ainda no ar até a importação |
| `api/` | API PHP comum: login único, usuários, papéis por BU, turmas, alunos, auditoria, e as rotas de cada BU | pronta para Passeios e Uniforme; ver `api/README.md` |
| `manutencao/` | Manutenção: quadro (kanban) da zeladoria, prioridades, prazos, falta de material, aprovação, serviços do dia | `/api/manutencao`; fonte em `manutencao/src/`, montado por `comum/montar.py` |
| `cozinha/` | Cozinha: estoque com lotes e validade (PVPS), painel Usei, notas fiscais (XML/planilha/PDF, sem duplicidade), check-in diário, Manual, alertas, Precisa comprar | `/api/cozinha`; fonte em `cozinha/src/`, montado por `comum/montar.py` |
| `limpeza/` | Nova Meta Limpeza: QR por banheiro, PIN da equipe, checklist dos 8 procedimentos com foto, pendências do dia, validação da supervisão | `/api/limpeza` (fase 1); fonte em `limpeza/src/`, montado por `comum/montar.py`. Próximas fases: estoque/FEFO, compras, e-mails, relatórios, folha de contingência |
| `curriculos/` + `trabalhe/` | Nova Meta Currículos: banco de talentos. `/trabalhe/` é o formulário público (sem login) por área e cargo, com perguntas editadas pela gestão; ficha única por e-mail; currículo no Google Drive (`<pasta>/Área/Cargo`); funil de seleção, eliminatórias, ficha estruturada (extração pela API do Claude se `anthropic_chave` estiver no config do servidor; `ia_fake` nos testes) e candidatos de teste (`teste=1`) | `/api/curriculos`; fontes em `curriculos/src/` e `trabalhe/src/`, montados por `comum/montar.py` |
| `limpeza-manutencao/` | Fase 0 antiga (Apps Script + Sheets) | só referência de regras |
| `cantina/` | Cantina | planejado |
| `cursos/` | Cursos extras | planejado |

Histórico e decisões de cada BU: `docs/historico/<bu>.md`.

## Decisões de arquitetura (valem para todas as BUs)

- **Hospedagem:** Hostinger, domínio `novameta.app`. Cada BU numa subpasta (`/uniforme`, `/passeios`…), portal na raiz.
- **Banco e backend:** MySQL do Hostinger + API em PHP. **Sem Supabase e sem Vercel** (decisão de 12/12/2026).
  - O app conecta no MySQL por `localhost`/`127.0.0.1`, nunca pelo host externo.
  - Credenciais ficam num arquivo de config no servidor, fora do repositório.
- **Login único:** uma tabela de usuários com permissão por BU e por perfil. A Direção entra uma vez e vê todas as BUs. Os outros perfis veem só o que for liberado. Login individual por pessoa (não por perfil compartilhado).
- **Gestão de usuários só no Portal (15/12/2026):** convidar, mudar acessos, desativar e excluir ficam em Portal → Usuários, só para o administrador do Portal (papel `portal/admin` em `usuario_papeis`). As rotas antigas de usuários das BUs respondem 403. Catálogo de papéis: `PAPEIS_BU` em `api/nucleo/sessao.php`. Os sistemas sem sessão mandam para `/?volta=<caminho>`.
- **Base comum:** alunos, turmas e responsáveis existem uma vez só, importados do SophiA (CSV/XLSX) e deduplicados por matrícula. Nenhuma BU cria tabela própria de alunos.
- **Auditoria:** toda alteração grava quem fez e quando. Ações forçadas da Direção (excluir, desfazer) exigem motivo.
- **Repositório público (por enquanto):** nunca versionar custos reais, planilhas, dados de alunos, senhas ou `.env`. O catálogo do Uniforme no repo tem custos fictícios.

## API comum (`api/`)

- PHP 8.3 sem framework, PDO MySQL. Entrada única `api/index.php`; `.htaccess` bloqueia as pastas internas.
- Config fora do repositório: `domains/novameta.app/config/novameta.php` no servidor (banco, `admin_email`, e-mail remetente, token da API de e-mail Hostinger da caixa nao-responda@, chave da IA). Em dev: `api/config.local.php` (ignorado pelo git).
- Esquema em `api/sql/NNN_*.sql`, aplicado sozinho uma vez cada (tabela `schema_migracoes`). Comum: `usuarios`, `usuario_papeis (usuario_id, bu, papel)`, `sessoes`, `tokens_acesso`, `turmas`, `alunos`, `professor_turmas`, `auditoria`. Tabelas de BU com prefixo (`pas_` = Passeios, `uni_` = Uniforme, `man_` = Manutenção, `coz_` = Cozinha, `lim_` = Limpeza, `cur_` = Currículos; fotos em `arquivos`, servidas por `/api/arquivo`). O primeiro cadastro vira Direção em todas as BUs de `cfg('bus')` (padrão: todas de `PAPEIS_BU`) e administrador do Portal.
- Avisos por horário (sem cron): `tarefas_periodicas()` em `api/nucleo/eventos.php` roda na carga da Cozinha, no "Hoje" do Portal e em `/api/saude` (monitor de hora em hora). Documentos (PDF/XML/CSV/XLSX) entram por `salvar_documento()` e saem por `/api/arquivo` com download forçado e CSP sandbox.
- Login único: cookie `nm_sessao` (HttpOnly, 30 dias). Primeiro cadastro só com o `admin_email` (vira Direção em todas as BUs); os demais entram por convite. Pedidos que alteram dados exigem o cabeçalho `X-Requested-With: novameta`.
- Testes: `api/testes/rodar.sh` (MySQL/MariaDB local).

## Design system Nova Meta

- Cores: amarelo `#FFF200` (acento), tinta `#242021`, papel `#F7F3EA`, cosmos `#1E1A3A` (barra lateral), linha `#E4DED2`. Tema claro e escuro.
- Fontes: Fraunces (títulos e números) e Poppins (texto).
- Escudo: `uniforme/assets/logo-cor.svg` (fundo claro) e `logo-neg.svg` (fundo escuro).
- Tokens completos: `uniforme/src/part1-style.html`. Novas BUs reutilizam esses tokens.
- Nomes: marca "Nova Meta <Sistema>" (Nova Meta Eventos, Nova Meta Uniformes, Nova Meta Manutenção, Nova Meta Cozinha, Nova Meta Limpeza, Nova Meta Currículos; o Portal é "Portal Nova Meta"); nos cartões do Portal só o nome curto. Título da aba: "<Área> · Nova Meta".
- Ícones: traço 1,8 em grade 24 (conjunto `ICON` em `comum/nucleo.js`; o Passeios usa lucide, mesmo estilo). Sem emoji na interface.
- Tipografia: h1 da página em Fraunces 700, 26–30 px; texto em Poppins. Botão principal na cor tinta (amarelo no tema escuro).

## Padrão de front

Novas BUs seguem o padrão do Uniforme:
- Preact + htm, sem build de Node. Código em partes em `src/`, juntadas por `build.py` num `index.html`.
- Celular: menu em gaveta, campos com fonte de 16 px, nenhuma rolagem lateral em 390 px.
- Confirmações dentro da tela, sem `alert`/`confirm` do navegador.
- Testes Playwright em `tests/`.

Kit comum (`comum/`): `nucleo.js` (api, casca com menu, ícones, modal, formatação), `extra.css` e `montar.py`, que junta os tokens do Uniforme + kit + `<sistema>/src/*.js` num `index.html` (Portal, Manutenção, Cozinha, Limpeza, Currículos, Trabalhe conosco). Mudou o kit: rode `python3 comum/montar.py` e salve todos os `index.html`.

Visual (padrão do Portal antigo): faixa amarela `.pagehead` no topo de cada tela, ícones em círculos amarelos (`.bola`), cartões que sobem no hover, KPI principal escuro (`.kpi.hero`). Ícones: só os de `ICON` em `nucleo.js` (traços do Lucide, os mesmos do Eventos).

O Passeios mantém React + Vite + TS (decidido ao migrar), com os mesmos tokens.

## Sistemas externos do colégio

SophiA (ERP escolar), Layers (app dos pais; comunicados via copiar e colar), Crescer Lumni (CRM). Sem integração por API na v1.

## Como trabalhar

- Uma sessão por BU ou tarefa. Mexa só na pasta da BU.
- Mudança em parte comum (este arquivo, portal, usuários, alunos, schema comum, design system): diga no commit e atualize este arquivo.
- Ao fechar uma etapa, atualize `docs/historico/<bu>.md` (decisões e pendências, não o passo a passo).
- Deploy: só com `scripts/publicar.sh` a partir de `main` (ver `api/README.md`); uma sessão publica cada BU. Não usar `hostinger up .` no site inteiro: ele sobrescreve tudo, e a pasta `cronograma-pedagogico/` do servidor não está no repositório. Confirme com o usuário antes de qualquer publicação.

## Ordem de trabalho combinada

1. **Base comum:** API PHP + MySQL com login, usuários e permissões por BU, alunos e turmas com importação do SophiA.
2. **Uniforme:** ~~trocar o modo demonstração pela API~~ (feito em 14/12/2026) e publicar em `/uniforme`.
3. **Passeios:** trazer o código para `passeios/`, migrar os dados do Supabase para o MySQL e publicar em `/passeios`.
4. Próximas BUs: limpeza e manutenção, cantina, cursos.

## Origem do código

Em 12/12/2026 todo o código do repositório antigo `agenciaenmarketing/colegionovameta-limpeza` foi trazido para cá: `passeios/` (app em produção no Vercel + Supabase), `limpeza-manutencao/` (Apps Script, Fase 0) e `uniforme/versao-vite-supabase/` (versão React do Uniforme). A partir daqui, todo trabalho acontece só neste repositório.

## Pendências abertas

- Repositório: passar para privado.
- Uniforme: publicar e pendências em `docs/historico/uniforme.md`.
- Passeios: publicar no Hostinger, importar os dados do Supabase (Configurações → Trazer os dados do sistema antigo) e depois desligar Vercel e Supabase.
- Limpeza: ainda não usa a API comum.
