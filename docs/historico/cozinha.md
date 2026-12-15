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

## 2026-12-15 · Pacote de alterações (seção 3)
- **Notas fiscais** (Gestão e Cozinha): envia o **XML da NF-e** ou a **planilha padrão** (CSV `;` UTF-8 ou XLSX, aba `itens`, colunas da seção 3.2) e o sistema lê os itens; **PDF** fica anexado e os itens entram à mão ou pelo texto da Skill. Prévia com erros por linha, item sugerido (vínculo lembrado / parecido) ou cadastro de item novo (só Gestão). Botão **Baixar modelo** (CSV com cabeçalho + 1 exemplo).
- Registro da nota em `coz_notas` (número, série, emissão, fornecedor, CNPJ, valor, arquivo original em `arquivos`, origem). **Mesma nota (número sem zeros à esquerda + CNPJ, ou nome do fornecedor sem CNPJ) é bloqueada** (409). Vínculo descrição/código → item memorizado no servidor (`coz_mapa`), vale para todos os aparelhos. Importação grava auditoria com origem `importacao`. Entradas levam `nota_id` e lote (`coz_lotes.lote`).
- Documentos (PDF/XML/CSV/XLSX) entram por `salvar_documento` (tipo pelo conteúdo, máx. 8 MB) e são servidos com download forçado (PDF abre no navegador) e CSP `sandbox`.
- **Usei** (tela inicial de quem é Cozinha, pensada para celular): busca, favoritos (estrela, `coz_itens.favorito`) e mais usados nos últimos 30 dias no topo; modos Usei / Chegou (reposição sem nota, com validade e lote) / Perda (motivo obrigatório: Vencido, Estragou, Caiu/derramou, Sobra descartada, Outro). **PVPS**: mostra o lote que deve sair primeiro. Ao cruzar o mínimo, avisa por e-mail (`estoque_minimo`).
- **Validades**: Vencidos / Vencendo em X dias (X em Check-in e ajustes, padrão 7, `config_geral.coz_dias_validade`) / Próximos 30 dias, com lote.
- **Check-in diário** (abertura e fechamento): itens editáveis pela Gestão (texto, obrigatório, tipo marcar/número/foto, faixa mín./máx. para temperatura, ordem, ativo). Obrigatório faltando → erro com a lista; temperatura fora da faixa exige observação e marca o check-in. Histórico de 30 dias para a Gestão. Horários-limite configuráveis; se não feito até o horário (dias úteis), e-mail `checkin_cozinha` uma vez por dia (gatilho em `tarefas_periodicas()`: carga da Cozinha, "Hoje" do Portal e `/api/saude`, que o monitor chama de hora em hora — não há cron).
- **Manual da Cozinha**: conteúdo inicial do pacote, editável pela Gestão (títulos, listas, negrito, fotos enviadas, vídeo do YouTube por link), versão; "Li e entendi" registra leitura por pessoa e versão (`coz_manual_leituras`); mudança importante pede nova leitura. Gestão vê quem leu.
- Tabelas/colunas novas: `api/sql/100_cozinha.sql`. Rotas novas: `nf_previa`, `nf_importar`, `nf_lista`, `favorito`, `config_salvar`, `checkin_salvar`, `checkins`, `checkin_item_salvar`, `checkin_ordem`, `manual`, `manual_salvar`, `manual_lido`, `manual_foto`. A rota antiga `cozinha/nota` continua (sem registro da nota); a tela usa `nf_importar`.
