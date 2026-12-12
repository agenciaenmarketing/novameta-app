# Sistema de Uniformes — Proposta (etapa 1, aprovada)

> Aprovado: stack Vite (igual passeios), projeto Supabase separado, mesmo controle de usuários (profiles + user_roles),
> mesma identidade visual e campo "onde o pedido foi feito": Secretaria, Ligação, WhatsApp ou Layers.

Referência de comportamento e interface: protótipo `uniformes-nova-meta.html`.

## Stack (proposta: mesma do app `passeios/`)

O prompt sugere Next.js. Proponho **React + Vite + TypeScript + Tailwind (shadcn/ui) + Supabase**, igual ao
`passeios/` deste repositório:

- o app é 100% interno e autenticado: não precisa de SSR, rotas de servidor nem SEO, que são o ganho do Next;
- o padrão já está pronto e validado no `passeios/`: AuthContext, backend Supabase + backend demo no navegador
  (mesma interface), componentes, PDF, exportação Excel, importação SophiA, `vercel.json`;
- uma stack só para a agência manter; deploy na Vercel igual (SPA + rewrite).

Bibliotecas: `@supabase/supabase-js`, `react-router-dom`, `recharts`, `jspdf` + `jspdf-autotable`, `xlsx` (SheetJS),
`papaparse`, `sonner`, `lucide-react`, `vitest`.
Recibo e etiqueta: `window.print()` com `@media print` (A4 duas vias / 100×62 mm) + "Baixar PDF" (jsPDF).

**Supabase:** projeto **separado** do de passeios (o de passeios já tem `alunos` e `profiles` com outro formato).
Se preferirem um projeto só, migro as tabelas para um schema `uniformes`.

## Estrutura

```
uniformes/
  src/
    lib/            regras puras, portadas do protótipo e testadas (Vitest)
      estoque.ts      calcEstoque, alocação FIFO (simularAlocacao), giro
      compras.ts      recomendacao, emailPedido, status do pedido
      vendas.ts       totais, pagamento, situação, split pronta/encomenda
      prazos.ts       calcPrazos
      financeiro.ts   agVendas, calcDRE, calcFluxo, períodos
      recibo.ts       dados do recibo / etiqueta
      importacao.ts   mapeamento de colunas SophiA (CSV/XLSX)
      exportar.ts     abas do Excel
      format.ts       R$, dd/mm/aaaa, America/Sao_Paulo
    data/           backend Supabase + backend demo (localStorage), seed
    auth/           AuthContext (perfil vendedor | direcao)
    components/     ui/ (shadcn), layout (menu lateral → faixa no celular), comuns
    pages/          NovaVenda, Encomendas, Chegada, Compras, Historico, Estoque, Alunos,
                    Prazos, Painel*, Financeiro*, Cadastros*   (* só direção)
    print/          Recibo, Etiqueta (CSS de impressão)
  supabase/
    migrations/     20261012000001_schema.sql  ← para aprovação
    seed.sql        catálogo + fornecedores (etapa 2)
    tests/          testes de RLS e estoque em Postgres puro
  docs/             PROPOSTA.md, INSTALACAO.md
```

## Schema — decisões

Arquivo: `supabase/migrations/20261012000001_schema.sql` (aplicado e testado num Postgres 16 com stub do `auth`).

1. **Estoque calculado** (`v_estoque`): `livre = entregas + ajustes − itens entregue/separado` de vendas não
   canceladas. Também traz `separados`, `encomendas` (aguardando) e `a_caminho` (falta dos pedidos enviados/parciais).
   Editar histórico, cancelar venda ou desfazer ajuste corrige o estoque sozinho.
2. **Status do pedido derivado** (`v_pedidos_status`): grava só `rascunho | enviado | cancelado` + `saldo_encerrado`;
   `parcial`, `recebido` e `encerrado` saem das entregas.
3. **Entrega parcial**: `entregas_fornecedor` + `entrega_fornecedor_itens` (qtd por item do pedido);
   `v_pedido_itens` mostra pedido / recebido / falta.
4. **Alocação FIFO no banco** (`alocar_encomendas(produto?, tamanho?)`): com trava (advisory lock) para dois
   atendentes não separarem a mesma peça; ordem por data e número da venda.
5. **Numeração** por `sequence` (`venda_numero_seq`, `pedido_numero_seq`); exibição `00001` e `PF-0001`.
6. **Snapshot do aluno** na venda (nome, série, turma, responsável, telefone): recibo antigo não muda.
7. **Auditoria**: todas as tabelas têm `criado_por/em` e `atualizado_por/em` (trigger `carimbo`) e geram
   linha em `eventos` com só os campos que mudaram (`{campo: [antes, depois]}`).
8. **Datas do item**: `separado_em` / `entregue_em` preenchidas por trigger ao mudar o status (base dos prazos).
9. Preço por grade em `produto_precos` (`g1..g4`, `un`); `grade_de(tamanho)` valida os tamanhos.
10. `config` é linha única (`id = 1`).

## Perfis e RLS

`usuarios.perfil` = `vendedor | direcao`. O **primeiro cadastro vira direção**; os demais entram como vendedor e a
direção promove em Usuários. Trigger impede alguém mudar o próprio perfil/acesso e remover a última direção.

| Tabela | vendedor | direcao |
|---|---|---|
| alunos | lê, cria, edita | + exclui |
| vendas, venda_itens, venda_pagamentos | lê, cria, edita (cancela) | + exclui |
| pedidos_fornecedor, itens, entregas | tudo | tudo |
| ajustes_estoque (+ itens) | lê, cria | + exclui (desfazer) |
| produtos, produto_precos, fornecedores, config | lê | tudo |
| lancamentos_financeiros | **nada** | tudo |
| eventos | lê (menos financeiro) | lê |
| usuarios | lê; edita o próprio nome | tudo |

Testado: vendedor não lê financeiro, não altera produto, não se promove; FIFO separa a venda mais antiga primeiro;
entrega de 3 de 5 deixa o pedido "parcial" com 2 a caminho.

## Próximas etapas (após aprovação)

2. Auth com os dois perfis + `seed.sql` do catálogo (24 produtos, 3 fornecedores).
3. Nova venda + recibo + encomendas + chegada de produtos.
4. Compras e histórico editável.
5. Estoque, alunos e importação.
6. Painel, prazos, financeiro e exportações.
7. Deploy e instruções de cadastro de usuários.

## Para aprovar

- Stack Vite (igual passeios) em vez de Next.js?
- Projeto Supabase separado?
