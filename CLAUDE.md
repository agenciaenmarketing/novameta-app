# novameta-app — contexto para o Claude

Portal de minisistemas (BUs) do **Colégio Nova Meta**, publicado em **novameta.app** (Hostinger).
Faz parte do Business Plan de 5–10 anos do colégio. Toda a produção dos sistemas acontece neste repositório, pelo Claude Code.

- Idioma: português (BR). Moeda R$ 1.234,56. Datas dd/mm/aaaa.
- O usuário quer respostas curtas e diretas, sem introdução nem conclusão.

## BUs

| Pasta | BU | Situação |
|---|---|---|
| `/` (index.html + `portal/`) | Portal: login único, BUs liberadas, usuários, alunos, histórico | pronto (base comum) |
| `api/` | API PHP + MySQL da base comum | pronto: login, usuários, permissões, alunos, auditoria |
| `uniforme/` | Vendas, encomendas, estoque, compras às confecções, trocas, cupons, DRE | front v4 pronto, em modo demonstração; falta backend |
| `passeios/` | Adesão, cobrança, precificação, fechamento, comunicados, avaliação por sala | versão atual feita em outra sessão do Claude Code (Vercel + Supabase); código ainda não está aqui |
| `limpeza-manutencao/` | Limpeza e manutenção | planejado |
| `cantina/` | Cantina | planejado |
| `cursos/` | Cursos extras | planejado |

Histórico e decisões de cada BU: `docs/historico/<bu>.md`.

## Decisões de arquitetura (valem para todas as BUs)

- **Hospedagem:** Hostinger, domínio `novameta.app`. Cada BU numa subpasta (`/uniforme`, `/passeios`…), portal na raiz.
- **Banco e backend:** MySQL do Hostinger + API em PHP. **Sem Supabase e sem Vercel** (decisão de 12/12/2026).
  - O app conecta no MySQL por `localhost`/`127.0.0.1`, nunca pelo host externo.
  - Credenciais ficam num arquivo de config no servidor, fora do repositório.
- **Login único:** uma tabela de usuários com permissão por BU e por perfil. A Direção entra uma vez e vê todas as BUs. Os outros perfis veem só o que for liberado. Login individual por pessoa (não por perfil compartilhado).
- **Base comum:** alunos, turmas e responsáveis existem uma vez só, importados do SophiA (CSV/XLSX) e deduplicados por matrícula. Nenhuma BU cria tabela própria de alunos.
- **Auditoria:** toda alteração grava quem fez e quando. Ações forçadas da Direção (excluir, desfazer) exigem motivo.
- **Repositório público (por enquanto):** nunca versionar custos reais, planilhas, dados de alunos, senhas ou `.env`. O catálogo do Uniforme no repo tem custos fictícios.

## Design system Nova Meta

- Cores: amarelo `#FFF200` (acento), tinta `#242021`, papel `#F7F3EA`, cosmos `#1E1A3A` (barra lateral), linha `#E4DED2`. Tema claro e escuro.
- Fontes: Fraunces (títulos e números) e Poppins (texto).
- Escudo: `uniforme/assets/logo-cor.svg` (fundo claro) e `logo-neg.svg` (fundo escuro).
- Tokens completos: `uniforme/src/part1-style.html`. Novas BUs reutilizam esses tokens.

## Base comum (pronta)

- `api/`: PHP 8 + PDO MySQL, sem dependências. Rotas em `api/index.php`; regras em `api/lib/auth.php` (lista `BUS` com os perfis de cada BU: nova BU entra ali).
- Schema: `api/sql/001_base_comum.sql` (usuarios, permissoes, sessoes, tentativas_login, alunos, auditoria). Mudanças de schema = novo arquivo numerado.
- Config real fora do repositório: `~/novameta-config.php` no servidor (modelo em `api/config.exemplo.php`).
- Sessão: token aleatório em cookie HttpOnly; só o hash fica no banco. Escritas exigem o cabeçalho `X-NM: 1` (anti-CSRF).
- Perfis: `admin` = Direção geral (todas as BUs como direção + usuários + histórico). Por BU: `direcao`, `secretaria`, `consulta`.
- Senha provisória gerada pela Direção; troca obrigatória no primeiro acesso. 5 erros de senha bloqueiam 15 min.
- `comum/nm.js`: cliente da API para as BUs. `NM.exigirBU('uniforme')` devolve `{usuario, perfil}` ou manda para o login do portal e volta depois.
- Testes: `tests/README.md` (API em PHP + portal no Playwright, computador e celular 390 px).

## Padrão de front

Novas BUs seguem o padrão do Uniforme:
- Preact + htm, sem build de Node. Código em partes em `src/`, juntadas por `build.py` num `index.html`.
- Celular: menu em gaveta, campos com fonte de 16 px, nenhuma rolagem lateral em 390 px.
- Confirmações dentro da tela, sem `alert`/`confirm` do navegador.
- Testes Playwright em `tests/`.

O Passeios pode manter a stack atual se ela rodar no Hostinger. Decidir ao migrar.

## Sistemas externos do colégio

SophiA (ERP escolar), Layers (app dos pais; comunicados via copiar e colar), Crescer Lumni (CRM). Sem integração por API na v1.

## Como trabalhar

- Uma sessão por BU ou tarefa. Mexa só na pasta da BU.
- Mudança em parte comum (este arquivo, portal, usuários, alunos, schema comum, design system): diga no commit e atualize este arquivo.
- Ao fechar uma etapa, atualize `docs/historico/<bu>.md` (decisões e pendências, não o passo a passo).
- Deploy: `hostinger up . --domain novameta.app --format json`. Ele sobrescreve o site: confirme com o usuário antes.

## Ordem de trabalho combinada

1. ~~**Base comum:** API PHP + MySQL com login, usuários e permissões por BU, alunos e turmas com importação do SophiA.~~ Feito (falta publicar).
2. **Uniforme:** trocar o modo demonstração pela API e publicar em `/uniforme`.
3. **Passeios:** trazer o código para `passeios/`, migrar os dados do Supabase para o MySQL e publicar em `/passeios`.
4. Próximas BUs: limpeza e manutenção, cantina, cursos.

## Pendências abertas

- Repositório: passar para privado.
- Uniforme: ver "Perguntas sem resposta" em `docs/historico/uniforme.md`.
- Passeios: trazer o código da sessão atual do Claude Code; exportar os dados do Supabase (CSV por tabela) antes de desligá-lo.
