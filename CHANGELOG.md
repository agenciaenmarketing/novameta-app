# CHANGELOG — Pacote de Alterações (dez/2026)

Implementação do "Pacote de Alterações do Portal CNM (dez/2026)", na ordem das seções.
O ROADMAP (visão de longo prazo) não entra aqui.

## Feito

### 0. Princípios globais (commit 45063c4)
- Prioridades da Direção (nome, cor, prazo/SLA) editáveis em Portal → Configurações e usadas em todos os sistemas.
- Destinatários de alertas por e-mail configuráveis.
- Auditoria única (quem, quando, o quê, antes → depois, motivo, origem) com tela, filtros e CSV.
- Gestão de usuários e papéis só no Portal (administrador).

### 1. Limpeza (commit bec125b)
- Checklist editável; só bloqueia por item obrigatório faltante (regra por banheiro opcional).
- Estoque de produtos com baixa automática pelo checklist (refil), "Precisa comprar", consumo.
- Reportar problema: tipos que geram tarefa na Manutenção (ex.: vazamento) com link nos dois lados; outros (ex.: sujeira) não geram.

### 2. Manutenção (commit a35133b)
- Cores de prioridade da Direção nos cartões; ordem por prioridade e prazo; "Atrasado" com dias.
- Selo de origem Limpeza e link direto para a tarefa. Concluir exige foto (já existia, mantido).

### 3. Cozinha (commit cb4a7c6)
- Nota fiscal por XML, planilha padrão ou PDF, com bloqueio de NF duplicada.
- Painel "Usei" para o celular, com PVPS (primeiro que vence, primeiro que sai) e favoritos.
- Validades configuráveis; check-in diário (abertura/fechamento) e Manual da Cozinha editáveis, com leitura registrada.

### 4. Currículos (commit 684b7d4)
- Status do Google Drive com "Testar conexão" e "Reconectar".
- Área Cantina; perguntas eliminatórias e de anexo.
- Funil de etapas, ficha estruturada (experiências com tempo por empresa) com extração automática do currículo e edição manual.
- Filtros novos; candidatos de teste (criar e excluir).

### 5. Avisos e ficha de alunos (este pacote)
- **Avisos (Portal → Avisos):**
  - público-alvo: todos, por perfil, por setor ou pessoas escolhidas;
  - agenda: publicar em / expira em; fixar no topo;
  - prioridade e categoria (lista editável em Configurações);
  - confirmação de leitura opcional ("Li e entendi") com relatório de quem leu e quem não leu;
  - anexos PDF e imagem, e links de vídeo/página;
  - contador de não lidos no menu e em "O que fazer hoje".
- **Alunos (Portal → Alunos):**
  - situação do aluno (Ativo, Ex-aluno, Transferido, Trancado, Pré-matrícula/Lead; lista editável);
  - filtros por situação, segmento, turma, ano de entrada e ano de saída; exportação em CSV;
  - mudar a situação pede data e motivo e fica no histórico e na auditoria;
  - linha do tempo do aluno (matrícula, rematrícula, saída, ocorrências, observações), além de eventos e uniformes.

### 6. Infraestrutura comum (este pacote)
- **6.1 Motor de estoque:** estoque comum `est_*` (Limpeza e futuros módulos) e Cozinha com lotes próprios (validade/PVPS). A Central lê os dois.
- **6.2 Central de Compras (Direção):**
  - reúne tudo abaixo do mínimo (Limpeza/estoque comum e Cozinha) e o material que a Manutenção espera;
  - agrupa por módulo ou fornecedor;
  - status pendente → pedido → recebido. No estoque comum, "recebido" lança a entrada; na Manutenção, devolve a tarefa para "A fazer".
- **6.3 Painel da Direção (Início do administrador):**
  - limpeza do dia (feitas/pendentes/atrasadas) e manutenção urgente/atrasada;
  - itens abaixo do mínimo, lotes vencendo e check-in da cozinha;
  - candidatos novos e avisos sem leitura.
- **6.4 Configurações:** prioridades, alertas, categorias de aviso, situações do aluno e atalhos para os cadastros de cada sistema.

### Correção encontrada no caminho
- Nome de documentos enviados (PDF de aviso, NF da Cozinha) era gravado como "arquivo.pdf": o filtro do nome estava quebrado. Corrigido em `api/nucleo/arquivos.php`.

## 7. Critérios de aceite
Cobertos por testes automáticos da API (`api/testes/`) e testes de tela (desktop e celular):

- [x] Direção cria produto novo, define mínimo e faz baixa sem tocar no código.
- [x] Checklist só bloqueia por item obrigatório faltante.
- [x] Trocar refil no checklist debita estoque; abaixo do mínimo aparece em "Precisa comprar" (e na Central de Compras).
- [x] Reportar "vazamento" cria tarefa na Manutenção com link nos dois lados; "sujeira" não cria.
- [x] Card urgente aparece vermelho no quadro da Manutenção.
- [x] Não é possível concluir tarefa de manutenção sem foto.
- [x] Importação da planilha padrão gera entradas e bloqueia NF duplicada.
- [x] Painel "Usei" funciona no celular.
- [x] Check-in da cozinha e Manual editáveis pela Direção.
- [x] Drive mostra status e testa a conexão. Falta configurar as credenciais do Google no servidor (ver Pendente).
- [x] Candidato de teste exibe ficha completa com tempo por empresa.
- [x] Ficha de alunos filtra Ativo / Ex-aluno (e as demais situações).
- [x] Toda ação aparece na Auditoria.

## Pendente
- **Publicação:** nada deste pacote está no ar ainda (último publicado: c77d313). Falta aprovar e publicar a API (migrações 080–120), o Portal, a Limpeza, a Manutenção, a Cozinha, os Currículos e o Trabalhe conosco.
- **Google Drive:** cadastrar `google_client_id` e `google_client_secret` no config do servidor e conectar.
- **Extração automática por IA:** opcional; precisa da chave `anthropic_chave` no config do servidor. Sem ela, a ficha é preenchida à mão.
- **E-mails:** o envio está bloqueado pela Hostinger até liberarem; depois, reenviar o e-mail de teste.
- **Backup da Hostinger:** conferir se está ativo.
- **Distância até o colégio** (Currículos): não implementado.
- **Alertas por horário:** sem cron. Rodam quando alguém abre o sistema e pelo monitor de hora em hora.
- **Central de Compras × Cozinha:** "recebido" não lança entrada na Cozinha. A entrada continua pela nota fiscal, por causa de lote e validade.
- **Uniforme:** quando o Uniforme cadastra ou reativa um aluno, a situação nova não é atualizada junto. Entra na migração das tabelas do Uniforme (item 14, janeiro).
- **Janeiro:**
  - item 14 (tabelas relacionais do Uniforme, com backup antes);
  - desligar o Vercel e o Supabase antigos.
