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

## 2026-12-15 · Prioridade e fotos (controle de qualidade)
- Prioridade em 4 níveis: Baixa, Normal, Alta, Urgente (0–3; antes era sim/não). Zeladoria escolhe ao lançar; depois só a Gestão muda. "Prioritárias" no filtro e no Portal = Alta ou Urgente.
- Fotos "antes" (o que precisa fazer) ao criar ou no detalhe; foto "depois" obrigatória para marcar Feito (config `man_foto_feito_obrigatoria`, padrão sim). Até 6 por tipo.
- Fotos comprimidas no aparelho (1280 px, JPEG) e guardadas fora do public_html (`arquivos/`, config `arquivos_dir`); servidas por `/api/arquivo?id=` só para quem tem acesso ao sistema.
- Parte comum: `comum/nucleo.js` ganhou `comprimirFoto`, `FotosNovas`, `Galeria` e o ícone `camera`; `api/nucleo/arquivos.php` + tabela `arquivos` (`api/sql/050_arquivos.sql`).

## dez/2026 — pacote de alterações, seção 2
- Cartões na cor da prioridade (lista da Direção em Configurações do Portal; Urgente com borda e fundo vermelho claro).
- Colunas ordenadas por prioridade e depois prazo; prazo vencido mostra "Atrasado · N dias".
- Prioridade escolhida sugere o prazo pelo SLA quando a tarefa ainda não tem prazo.
- Tarefas vindas da Limpeza: selo "Origem: Limpeza" com link; concluir fecha o problema lá. Link direto: /manutencao/?tarefa=<id>.
- Apagar foto sem confirm() do navegador (toque duas vezes).
