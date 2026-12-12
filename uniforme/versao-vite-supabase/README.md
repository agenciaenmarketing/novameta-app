> **Versão anterior/paralela do Uniforme** (React + Vite + Supabase + Vercel), feita no repositório antigo `colegionovameta-limpeza` (ramo `claude/jolly-albattani-ev9995`). Guardada aqui só como referência: a versão oficial é o front v4 em `uniforme/` (Preact + htm). Não publicar esta pasta.

# Sistema de Uniformes — Colégio Nova Meta

Controle e vendas de uniformes da secretaria: nova venda (pronta entrega e encomenda), recibo, encomendas,
chegada de produtos com entrega parcial, compras com e-mail ao fornecedor, histórico editável, estoque calculado,
alunos (importação SophiA), prazos, painel da direção, financeiro (mini DRE e fluxo de caixa) e cadastros.

**Stack:** React + Vite + TypeScript + Tailwind (mesma identidade visual e componentes do sistema de passeios) +
Supabase (auth, Postgres, RLS, edge function `admin-usuarios`). Deploy na Vercel.

## Rodar

```
cd uniforme/versao-vite-supabase
npm install
npm run dev            # http://localhost:8080
```

Sem variáveis de ambiente o app abre no **ambiente de teste**: dados fictícios (~80 dias de vendas, encomendas,
3 pedidos ao fornecedor, financeiro) salvos só no navegador, com troca de usuário (Direção / Vendedor) no menu.
O ambiente de teste imita as regras do banco (RLS por perfil, numeração, eventos, separação FIFO).

`npm run build:demo` gera `dist-demo/` (hash router, caminhos relativos) para publicar o ambiente de teste em
qualquer hospedagem estática.

## Perfis (mesmo controle de usuários do sistema de passeios)

`profiles` + `user_roles` + `has_role()`. Papéis: `vendedor` e `direcao` (uma pessoa pode ter os dois).
O primeiro cadastro vira Direção; ela convida os demais em **Usuários** (e-mail com link para criar a senha),
edita nomes, troca perfis e desativa acessos.

| | Vendedor | Direção |
|---|---|---|
| Nova venda, encomendas, entregas, histórico (editar), estoque (consulta e ajuste avulso), alunos, prazos | ✔ | ✔ |
| Compras, chegada de pedidos, contagem de estoque, painel, financeiro, produtos e preços, fornecedores, configurações, usuários, desfazer ajuste | — | ✔ |

## Regras principais

- **Celular e tablet**: abrem só a **Nova venda** (PDV). As demais telas ficam no computador (tela larga com mouse).
- **Custo em componentes**: cada produto tem custo por grade composto de componentes (ex.: confecção + bordado), cada um com o seu fornecedor. A margem usa o custo total; o pedido de compra usa o custo do fornecedor do pedido.
- **Desconto em R$ ou %**: a venda guarda o tipo e o percentual; o recibo mostra "Desconto (10%)".
- **Encomendas → Com estoque agora**: peças encomendadas que já estão disponíveis (separadas ou no estoque livre), com Cobrar/Avisar no WhatsApp, etiqueta, separar e entregar.
- **Fornecedores**: tela própria no menu (cadastro pela direção).

- **Estoque calculado** (`v_estoque`): entregas + ajustes − itens entregues/separados. Editar ou cancelar venda corrige sozinho.
- **Onde o pedido foi feito**: Secretaria, Ligação, WhatsApp ou Layers (campo `canal` da venda, no recibo e no painel).
- **Entrega parcial**: a chegada grava só o que veio; o pedido segue pendente e as encomendas são separadas por ordem de compra (FIFO, RPC `registrar_entrega`).
- **Numeração** por sequence (`00001`, `PF-0001`).
- **Auditoria**: `criado_por/atualizado_por` + tabela `eventos` (quem, quando, o que mudou), exibida no histórico da venda.

## Estrutura

```
src/lib/          regras puras (dominio.ts), PDF, Excel, importação — com testes (dominio.test.ts)
src/data/         backend Supabase e backend de teste (mesma interface), seed
src/pages/        telas
src/print/        recibo A4 (duas vias) e etiqueta 100×62 mm para impressão nativa
supabase/         migration, seed.sql (catálogo), edge function admin-usuarios, testes SQL
```

## Testes

```
npm test                         # regras: estoque, FIFO, entrega parcial, sugestão, prazos, DRE, fluxo, e-mail
npm run seed:sql                 # regenera supabase/seed.sql (catálogo)
# RLS e RPCs num Postgres local:
psql -d teste -f supabase/tests/auth_stub.sql -f supabase/migrations/20261012000001_schema.sql -f supabase/tests/regras_test.sql
```

Instalação no Supabase/Vercel: `docs/INSTALACAO.md`.
