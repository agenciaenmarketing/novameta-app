# novameta-app

Portal de gestão das BUs do Colégio Nova Meta, publicado em **novameta.app** (Hostinger).

| Caminho | BU | Status |
|---|---|---|
| `/` | Portal (escolha da BU) | pronto |
| `/uniforme` | Uniformes: vendas, encomendas, estoque, compras, trocas, DRE | pronto (validado como artefato) |
| `/passeios` | Passeios | aguardando migração do código |
| — | Limpeza, Cursos extras | planejado |

## Arquitetura alvo
- **Um login só**: a Direção entra uma vez e vê todas as BUs; Secretaria e Consulta veem só o que o perfil libera.
- **Banco e autenticação únicos** (Supabase, já usado nos Passeios), com uma tabela de usuários e permissões por BU.
- Front-ends estáticos por BU, hospedados no Hostinger em subpastas.

## Uniforme
- `uniforme/src/` — código-fonte (CSS + JS em partes, Preact + htm, sem build de Node).
- `uniforme/build.py` — junta as partes em `uniforme/index.html`: `python3 uniforme/build.py`.
- `uniforme/tests/` — testes Playwright (`PLAYWRIGHT=… LIBS=… node uniforme/tests/smoke.js`).
- Fora do Claude o sistema roda em **modo demonstração** (dados no navegador). Para produção falta o adaptador de dados para o Supabase.
- O catálogo embutido é só de demonstração: **custos fictícios**. Custos reais ficam apenas no banco.

## Deploy (Hostinger)
`hostinger up . --domain novameta.app` publica o repositório inteiro na raiz do domínio.
