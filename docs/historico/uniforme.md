# Histórico — BU Uniforme

Origem: conversa no claude.ai "Sistema de controle de vendas de uniformes" (out–dez/2026). O sistema foi validado lá como artefato e o código foi trazido para `uniforme/` em 12/12/2026 (v4).

## Problema
Controle de uniformes em papel e planilha. Usado diariamente por cerca de 4 pessoas da secretaria e pela direção.

## Perfis
- **Direção:** tudo, mais painel, financeiro/DRE, precificação, cupons, cadastros, ações forçadas com motivo.
- **Secretaria:** vendas, encomendas, chegada de peças, entregas, trocas, conferências, estoque, alunos, compras.
- **Consulta:** encomendas abertas e compras por aluno, sem preços.

## O que a v4 faz
- **PDV / Nova venda:** pronta entrega e encomenda no mesmo pedido; encomenda marca se já foi paga. Canal do pedido: Presencial, Sophia by Layers, WhatsApp, E-mail, Ato da matrícula (pedido digital já vem pago).
- **Estoque calculado, nunca digitado:** entregas recebidas + ajustes − itens entregues/separados. Quatro situações por tamanho: encomenda sem pedido à confecção (urgente), encomenda já pedida, abaixo do mínimo, em estoque. Planilha de contagem para inventário.
- **Encomendas:** alocação automática por ordem de chegada (FIFO) quando a peça chega.
- **Compras às confecções:** sugestão de compra por fornecedor, e-mail do pedido pronto, entrega parcial (registra só o que chegou e o pedido fica pendente), cancelamento total ou do que falta, prazo médio e condição de pagamento por confecção. Pagamento lançado no financeiro atualiza o pedido.
- **Prazos:** painel de demora em encomendas e em pedidos; proporção pronta entrega × encomenda.
- **Trocas e devoluções:** confirma "sem lavar e sem uso", peça volta ao estoque, calcula diferença (recebe ou devolve).
- **Professores:** entrega de uniforme a professor baixa o estoque; o custo entra na DRE como "Uniformes de professores".
- **Precificação (Direção):** edita custos e preços, colunas de custo extras, taxas por forma de pagamento, simulação com 0/5/10% de desconto, reajuste em massa arredondando para ,99, novo produto com tamanhos livres. Exporta Tabela de Valores (PDF A4) e precificação (Excel).
- **Cupons:** a Direção cria (ex.: MATRICULA2027 = 100%), define quem banca (Colégio ou BU) e pode limitar a um produto.
- **DRE da BU:** receita, descontos e cupons, taxas de cartão/PIX/boleto, CMV, lucro bruto, resultado; fluxo por dia, mês e ano.
- **Painel:** vendas, formas de pagamento, canais, alertas de atraso, ranking do ano (alunos que mais compraram, peças mais vendidas, formas e canais).
- **Conferências:** check "lançado no SophiA" (com nº do título) e "enviado ao pai".
- **Histórico:** edição de lançamentos, "Caixa de hoje", aba Histórico de alterações (quem, quando, motivo, dados de antes).
- **Impressão:** cupom 58 mm ("levou agora" × "encomendado"), etiqueta e recibo A4; tela de teste de impressão. No artefato sai em PDF; no Hostinger deve abrir a impressão direto (Android com RawBT; iPhone só por PDF).
- **Alunos:** importação da planilha do SophiA quantas vezes quiser, sem duplicar.
- Catálogo 2027: 32 itens, Confecção Padrão e Marabá, mais custo de bordado.

## Melhorias recomendadas e ainda não feitas
1. Celular: recolher o bloco do aluno na Nova venda e fixar busca e categorias no topo.
2. Celular: tabelas (histórico, encomendas, compras) em cartões.
3. Desempenho: resumo mensal de estoque no banco acima de ~5 mil itens.
4. Login individual por pessoa e backup diário do banco.
5. Foto opcional por peça.
6. Fechamento de caixa diário com conferência do dinheiro.
7. Importar o histórico de encomendas da planilha (231 linhas, nov/2025 em diante).

## Perguntas sem resposta
1. Camiseta Manga Curta e Baby Look são produtos separados (mesmo preço)? E Regata e Nadador?
2. Qual o custo do Meião de Futebol?
3. Peças [Professor] são vendidas em algum caso? A que preço?
4. Contatos reais das confecções (e-mail, WhatsApp, condição de pagamento).
5. O histórico de 231 encomendas entra no sistema ou começamos zerados?

## Para produção
- O front roda em modo demonstração (dados no navegador). Falta o adaptador para a API PHP + MySQL da base comum.
- Custos reais ficam só no banco, nunca no repositório.
