# Modelo de dados

Fonte única de verdade: `src/server/schema.js` (`ESQUEMA_ABAS`). Este documento é a
versão legível; se divergir do código, o código manda.

Planilha: `BD_Higienizacao`. Uma aba por entidade, cabeçalho na linha 1 (congelada),
mapeamento sempre por nome de cabeçalho.

## Cadastro / configuração
- **Config** `chave | valor | descricao | tipo` — todo parâmetro de negócio do sistema.
- **Destinatarios** — quem recebe cada tipo de e-mail (editável pelo Admin).
- **Usuarios** — equipe (perfil ADMIN/SUPERVISAO/LIMPEZA), PIN com hash+salt.
- **Ambientes** — os 6 banheiros (`BAN01`..`BAN06`), chave HMAC do QR.
- **Procedimentos** — os 8 procedimentos oficiais.
- **ProcedimentoProduto** — quais produtos aparecem em cada procedimento.
- **Calendario** — feriados/recessos/dias extra (exceções sobre `DIAS_OPERACAO`).
- **Produtos**, **Fornecedores**, **ProdutoFornecedor** — catálogo do almoxarifado.

## Operação (Fase 2+)
- **Execucoes** — cada limpeza registrada (checklist, fotos, status, validação).
- **Pendencias** — gerada diariamente por ambiente/dia de operação.
- **Ocorrencias** — problemas reportados pela equipe.

## Estoque (Fase 3+)
- **Lotes** — lotes com validade, saldo por lote (consumo FEFO).
- **Movimentacoes** — ledger imutável de toda entrada/saída/ajuste.
- **Saldos** — materializada a partir do ledger, recalculada a cada movimento + rotina noturna.

## Compras (Fase 4+)
- **Pedidos** / **PedidoItens** — ciclo de aprovação e compra.
- **Recebimentos** / **RecebimentoItens** — entrada física no estoque, gera Lotes.
- **Inventarios** / **InventarioItens** — contagem física e ajuste.

## Auditoria e operação do sistema
- **AlertasEnviados** — deduplicação de e-mails automáticos.
- **Auditoria** — antes/depois (JSON) de toda criação/edição/aprovação.
- **Logs** — erros e eventos técnicos.

## Regras de esquema
- `chavePrimaria`: coluna usada por `buscarPorId`/`atualizarLinha`. `null` quando a
  aba não tem registro único (ex.: tabelas de associação como `ProcedimentoProduto`).
- `geraId`: `'UUID'` (via `Utilities.getUuid()`), `'SEQUENCIAL_PEDIDO'` (formato
  `PED-AAAA-0001`, contador por ano em Script Properties) ou `false` (id fornecido
  pelo seed/chamador, como os códigos de produto ou os ids fixos de `BAN01..06`).
- `imutavel: true` (só em `Movimentacoes`): `atualizarLinha` recusa a operação — o
  ledger nunca é editado, só recebe novos lançamentos (inclusive estornos/ajustes).
- Campos de auditoria (`criado_em`, `criado_por`, `atualizado_em`, `atualizado_por`)
  em todas as abas transacionais (Execucoes, Pendencias, Ocorrencias, Lotes, Pedidos,
  PedidoItens, Recebimentos, RecebimentoItens, Inventarios, InventarioItens),
  preenchidos automaticamente por `inserirLinha(s)`/`atualizarLinha`.
