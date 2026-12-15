# Histórico — Manutenção (zeladoria)

## 15/12/2026
- Sistema novo em `/manutencao`, acesso pelo Portal (mesmo login). Quadro kanban das tarefas da zeladoria: A fazer, Em andamento, Falta material, Em espera (stand-by), Feito, Aprovado.
- Prioridade, prazo de entrega, responsável, orientações da gestão, observações e serviços registrados por dia (linha do tempo da tarefa).
- Papéis: Gestão (`direcao`: cria, define prioridade/prazo/responsável, aprova), Zeladoria (`zelador`: vê e move as suas tarefas e as sem responsável, registra serviço e observação; não aprova), Consulta.
- Regras: "Falta material" pede o que comprar; só a Gestão aprova e só a partir de "Feito"; devolver um "Feito" pede o motivo; excluir pede motivo (auditoria).
- Telas: Quadro (arrastar no computador, abas no celular), Prazos, Serviços do dia, Material a comprar (lista para copiar).
- Portal "O que fazer hoje": atrasadas, prioritárias, falta material (gestão), feitas para aprovar.
- API `/api/manutencao`, tabelas `man_tarefas` e `man_registros` (`api/sql/030_manutencao.sql`).
- Substitui a ideia de manutenção da pasta `limpeza-manutencao/` (Fase 0 em Apps Script); a parte de higienização segue planejada.
