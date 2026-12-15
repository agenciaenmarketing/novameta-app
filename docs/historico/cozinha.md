# Histórico — Cozinha (estoque)

## 15/12/2026
- Sistema novo em `/cozinha`, acesso pelo Portal (mesmo login).
- Itens com unidade, mínimo e ideal; entradas com validade, custo e fornecedor (cada entrada é um lote); saídas e perdas consomem o lote que vence primeiro; contagem ajusta o saldo; desfazer movimento só pela Gestão, com motivo.
- Alertas: abaixo do mínimo, lotes vencidos e vencendo (`cfg('cozinha_dias_validade')`, padrão 7 dias), também no "O que fazer hoje" do Portal.
- Lista de compras: sugestão = ideal (ou 2 × mínimo) menos o saldo, texto para copiar.
- Papéis: Gestão (`direcao`: cadastra itens, vê custos, desfaz), Cozinha (`cozinha`: lança entrada, saída, perda e contagem), Consulta.
- API `/api/cozinha`, tabelas `coz_itens`, `coz_lotes`, `coz_movimentos` (`api/sql/040_cozinha.sql`).
