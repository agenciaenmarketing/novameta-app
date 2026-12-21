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

## Respostas da Direção (14/12/2026)
1. Camiseta Manga Curta e Baby Look são produtos separados (mesmo preço); Regata e Nadador também. O catálogo já está assim.
2. Custo do Meião de Futebol: a Direção valida; fica editável em Precificação.
3. Peças [Professor] não são vendidas. Entram só com custo, para a DRE do Uniforme mostrar o custo total (tela Professores).
4. Contatos das confecções Padrão e Marabá: a Direção preenche em Cadastros → Fornecedores (cadastro livre: nome, contato, telefone, e-mail, prazo, condição de pagamento).
5. As 231 encomendas antigas não entram: o sistema começa do zero, junto com a recontagem do estoque (Estoque → contagem de inventário, só Direção).

## Produção (API PHP + MySQL) — 14/12/2026
- Publicado em `/uniforme`, o front usa a API comum (`/api/uniforme/*`). Aberto como arquivo, no artefato ou com `?demo`, continua em modo demonstração.
- Login único do novameta.app (mesmo e-mail e senha do Passeios). Papéis no Uniforme: Direção, Secretaria, Consulta. A Direção convida em **Usuários** (link por e-mail ou para mandar no WhatsApp).
- Dados: tabela `uni_docs` (uma linha por documento de cada coleção do front: vendas, produtos, pedidos às confecções…), `uni_contadores` (número de venda/pedido sem repetir). Toda gravação entra na `auditoria` comum com antes e depois.
- Alunos vêm da base comum (`alunos` + `turmas`): "5º Ano A" vira série "5º Ano" e turma "A". Aluno cadastrado no PDV entra na base comum (sem matrícula, a chave é `NOME-…`, igual ao Passeios). Aluno não se exclui, só desativa.
- Permissões no servidor (não só na tela): Secretaria não mexe em preços, cadastros, cupons, financeiro e config; não exclui venda; não faz contagem de inventário nem desfaz ajuste; só exclui pedido em rascunho. Consulta não grava e não recebe financeiro, pedidos, cupons nem fornecedores.
- Sincronização: cada tela busca o que mudou a cada 8 s e ao voltar para a aba (venda feita no celular aparece no computador da secretaria sem recarregar).
- Banco novo: a Direção clica em "Carregar catálogo 2027" (custos de exemplo: ajustar em Precificação antes de vender).
- Custos reais ficam só no banco, nunca no repositório.
- Testes: `api/testes/rodar.sh` (inclui `uniforme_test.php`) e `uniforme/tests/api.test.js` (navegador, com o servidor de `api/testes/servidor-dev.php`).

- Impressão: em Cadastros → Configurações cada aparelho escolhe a impressora: navegador (impressora comum/maquininha), térmica Bluetooth direto (Chrome no Android/computador, impressoras BLE, só em https) ou app RawBT (Android, qualquer térmica pareada). O cupom vai em ESC/POS, 32 colunas, sem acento. iPhone: só pelo navegador/PDF.

## Impressora e novidades — 14/12/2026
- Impressora da secretaria: TB-1025 (58 mm genérica, Bluetooth clássico). Funciona no Android pelo app RawBT (driver ESC/POS, 58 mm); o sistema abre o RawBT pelo formato `intent:` do Chrome. No Android o padrão já é RawBT. iPhone só funciona se a impressora tiver BLE (navegador Bluefy).
- Trocas e devoluções também para itens encomendados (aguardando a confecção ou prontos para retirada). Encomenda trocada: a nova peça fica separada se tem estoque, senão vira encomenda; não pede "sem lavar".
- Cupom pode ser excluído pela Direção (as vendas guardam código e desconto; painel e DRE não mudam). Limite = nº de vendas que usaram; venda cancelada devolve o uso.
- Vendas "sem cadastro" podem ser ligadas ao aluno da base (Alunos → Ligar vendas; também aparece ao fim da importação). Sugestão automática pelo nome.
- Importação de alunos nunca apaga ninguém; casa por matrícula ou nome (sem duplicar quem entrou sem matrícula). Opção de marcar como inativos os que não vieram na lista. O servidor recusa excluir aluno também pelos Passeios.
- Portal novameta.app com login único (entrar, esqueci a senha, sair) mostrando os sistemas de cada pessoa; favicon e ícone de tela inicial no portal e no Uniforme.

## Estoque mínimo, usuários no Portal — 21/12/2026
- Estoque mínimo por peça e tamanho (`produtos.minimos = {P:10, EG:2}`), com ordem tamanho → mínimo da peça → padrão geral (`minDe(p,cfg,tam)`). Grade editável em Estoque → "Estoque mínimo" (coluna Todos preenche a linha) e no cadastro do produto.
- Usuários: a tela do Uniforme só aponta para o Portal (rotas uniforme/convidar, definir_papel e ativar respondem 403).
- Sem sessão, o Uniforme manda para o login do Portal (`/?volta=/uniforme/`). `/uniforme/?entrar` mantém o login local (primeiro acesso e testes).
- Celular: `.shell{align-content:start}` tira o espaço vazio no topo.

## Pendências
- Migrar o Uniforme de uni_docs (JSON) para tabelas relacionais com validação no servidor: decidido para janeiro/2027, depois do pico de vendas.
- Consulta: o servidor ainda manda os valores das vendas (a tela esconde).

