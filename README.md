# novameta-app

Portal de gestão das BUs do Colégio Nova Meta, publicado em **novameta.app** (Hostinger).

| Caminho | BU | Status |
|---|---|---|
| `/` | Portal (escolha da BU) | pronto |
| `/uniforme` | Uniformes: vendas, encomendas, estoque, compras, trocas, DRE | pronto (validado como artefato) |
| `/passeios` | Passeios e eventos | código no repositório; falta migrar para API PHP + MySQL |
| `/limpeza-manutencao` | Higienização e estoque de limpeza | Fase 0 em Apps Script; migrar para PHP + MySQL |
| — | Cantina, Cursos extras | planejado |

## Arquitetura alvo
- **Um login só**: a Direção entra uma vez e vê todas as BUs; Secretaria e Consulta veem só o que o perfil libera.
- **Banco e autenticação únicos**: MySQL do Hostinger + API em PHP, com uma tabela de usuários e permissões por BU. Sem Supabase e sem Vercel (decisão de 12/12/2026).
- Alunos e turmas numa base comum, importada do SophiA.
- Front-ends estáticos por BU, hospedados no Hostinger em subpastas.
- Contexto completo, decisões e ordem de trabalho: `CLAUDE.md`. Histórico por BU: `docs/historico/`.

## Uniforme
- `uniforme/src/` — código-fonte (CSS + JS em partes, Preact + htm, sem build de Node).
- `uniforme/build.py` — junta as partes em `uniforme/index.html`: `python3 uniforme/build.py`.
- `uniforme/tests/` — testes Playwright (`PLAYWRIGHT=… LIBS=… node uniforme/tests/smoke.js`).
- Fora do Claude o sistema roda em **modo demonstração** (dados no navegador). Para produção falta o adaptador para a API PHP + MySQL.
- O catálogo embutido é só de demonstração: **custos fictícios**. Custos reais ficam apenas no banco.

## Deploy (Hostinger)
`hostinger up . --domain novameta.app` publica o repositório inteiro na raiz do domínio.
