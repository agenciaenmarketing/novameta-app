# Histórico — Cozinha (estoque)

## 15/12/2026
- Sistema novo em `/cozinha`, acesso pelo Portal (mesmo login).
- Itens com unidade, mínimo e ideal; entradas com validade, custo e fornecedor (cada entrada é um lote); saídas e perdas consomem o lote que vence primeiro; contagem ajusta o saldo; desfazer movimento só pela Gestão, com motivo.
- Alertas: abaixo do mínimo, lotes vencidos e vencendo (`cfg('cozinha_dias_validade')`, padrão 7 dias), também no "O que fazer hoje" do Portal.
- Lista de compras: sugestão = ideal (ou 2 × mínimo) menos o saldo, texto para copiar.
- Papéis: Gestão (`direcao`: cadastra itens, vê custos, desfaz), Cozinha (`cozinha`: lança entrada, saída, perda e contagem), Consulta.
- API `/api/cozinha`, tabelas `coz_itens`, `coz_lotes`, `coz_movimentos` (`api/sql/040_cozinha.sql`).

## 2026-12-15 · Lançar nota fiscal
- Tela "Lançar nota fiscal" (Gestão e Cozinha): cola o bloco que a Skill do Claude gera a partir da foto da nota, confere item a item (item do estoque, quantidade na unidade do estoque, valor, validade) e lança tudo de uma vez.
- Casamento automático pelo nome (palavras em comum) e o aparelho lembra as escolhas anteriores (`nm-coz-nota-mapa`). Item novo só a Gestão cadastra pela nota.
- API `cozinha/nota`: tudo ou nada (transação); erro aponta a linha. Fornecedor e "Nota nº de dd/mm/aaaa" vão no movimento.
- Skill: `docs/skills/nota-fiscal-novameta/SKILL.md` (zipar a pasta e enviar em claude.ai → Configurações → Capacidades → Skills).
