> Especificação funcional definida em out/2026 (escrita como prompt para Lovable).
> Stack alvo agora: Hostinger (novameta.app/passeios) + PHP + MySQL, com login e base de alunos comuns. Ver `CLAUDE.md` na raiz.

# Sistema de Controle de Passeios — Colégio Nova Meta

## Contexto
Web app responsivo (desktop + celular) para o Colégio Nova Meta gerenciar passeios escolares de ponta a ponta: adesão dos alunos, cobrança, pagamento, precificação, fechamento financeiro, comunicados aos pais e análise por sala.
- Idioma: português (BR). Moeda: R$ 1.234,56. Datas: dd/mm/aaaa.
- Stack original: React + Tailwind + shadcn/ui + Lovable Cloud/Supabase (auth, banco, RLS, edge functions). Lovable AI para textos e insights.
- O sistema é organizado POR PASSEIO: cada passeio é aberto, recebe a lista de alunos das turmas participantes, percorre o fluxo e é fechado.
- Sistemas da escola (sem integração por API na v1): SophiA (ERP, origem da lista de alunos via CSV/XLSX) e Layers (agenda/app dos pais, destino dos comunicados via copiar/colar).

## Perfis de acesso
Papéis em tabela separada `user_roles` + função `has_role()`. Nunca guardar papel no profile.

### 1. Coordenação Pedagógica
- Cria passeio (dados gerais) e seleciona turmas participantes
- Registra resposta de cada aluno: Pendente / Sim / Não (+ motivo do Não: valor, data, outro)
- Marca autorização assinada e observações (alergia, medicação, cuidados)
- Marca presença no dia (check-in pelo celular)
- Imprime/exporta lista por sala e lista geral de embarque
- Vê status de pagamento apenas como Pago/Não pago (sem custos ou margem)
- Painel de adesão por sala + sugestões de ações de chamada
- Gera comunicados de adesão

### 2. Financeiro / Administrativo
- Vê apenas alunos com resposta Sim
- Registra cobrança: forma de pagamento, valor, nº de parcelas, emissão, vencimento
- Registra pagamento: data, valor pago; status Isento / Cancelado / Reembolsado
- Não edita dados pedagógicos; não vê custos nem margem
- Painel de pagamento por sala + sugestões de ações de cobrança
- Régua de cobrança com mensagens prontas e botão WhatsApp individual (wa.me com texto preenchido)

### 3. Direção
- Vê tudo (pedagógico + financeiro)
- Exclusivo: Precificação, Fechamento e Painel Consolidado
- Define o valor final do passeio
- Aprova o comunicado oficial antes do disparo
- Gestão de usuários (convidar, definir papel, desativar) e configurações
- Única que reabre passeio fechado

## Status do passeio
Rascunho → Precificação → Aberto para adesão → Em cobrança → Confirmado → Realizado → Fechado (ou Cancelado).
Barra de progresso do status no topo de cada passeio.

## Módulos

### 1. Base de alunos
- Importar CSV/XLSX do SophiA com tela de mapeamento de colunas (matrícula, nome, turma, segmento, responsável, telefone, e-mail)
- Deduplicar por matrícula; atualizar turma de quem mudou; inativar quem saiu
- Cadastro e edição manual
- Turmas: nome, segmento (Ed. Infantil, Fund. I, Fund. II, Médio), ano letivo, professor(a) responsável

### 2. Novo passeio
Campos: nome, destino, objetivo pedagógico, data, horário de saída e retorno, local de embarque, turmas participantes, prazo de confirmação, vencimento do pagamento, formas de pagamento aceitas, parcelamento máximo, o que levar, uniforme, lanche (incluso ou não), contato responsável, meta de adesão (%), mínimo de alunos.
- Ao salvar: gerar automaticamente uma participação (Pendente) para cada aluno ativo das turmas selecionadas. Permitir incluir/remover aluno avulso.
- Botão "Exportar lista do passeio" (XLSX/CSV).

### 3. Controle pedagógico
- Tabela por sala com toggle Sim/Não em 1 clique, edição em massa, busca e filtros
- KPIs no topo: total, Sim, Não, Pendentes, % adesão
- Lista de sala em PDF A4: logo, passeio, data, turma, professor(a); colunas nº, aluno, autorização, presença ida, presença volta, observações. Filtro: "Confirmados e pagos" (padrão) / "Todos os Sim"
- Lista geral de embarque (todas as turmas, ordenada por turma)
- Modo presença (mobile): check-in rápido; alerta para aluno sem autorização ou sem pagamento

### 4. Controle financeiro
- Fila "Cobrança a emitir" (Sim sem cobrança)
- Status: Não emitido / Emitido / Pago / Vencido (automático após vencimento) / Isento / Cancelado / Reembolsado
- Formas: boleto, PIX, cartão à vista, cartão parcelado, dinheiro
- Edição em massa (ex.: marcar 20 boletos emitidos com o mesmo vencimento)
- Totais: previsto, recebido, em aberto, vencido

### 5. Precificação (Direção)
Custos por categoria e tipo:
- Fixo (total do passeio): guia, taxa do local etc.
- Por aluno: ingresso, lanche, seguro, camiseta
- Por veículo: ônibus/van, com capacidade de assentos
- Por acompanhante: ingresso/lanche de professores e monitores

Parâmetros: alunos elegíveis (automático), adesão estimada (%), gratuidades (nº), 1 acompanhante a cada X alunos (mín. 2), mix esperado de formas de pagamento (%) com taxa de cada (R$ fixo e/ou %), impostos (%), inadimplência estimada (%), margem alvo (%), arredondamento (ex.: múltiplo de R$ 5).

Cálculo:
- Alunos = elegíveis × adesão; Pagantes = alunos − gratuidades
- Acompanhantes = teto(alunos / X); Veículos = teto((alunos + acompanhantes) / capacidade)
- Custo total = fixos + (por aluno × alunos) + (por acompanhante × acompanhantes) + (por veículo × veículos)
- Preço = (custo total / pagantes + taxa fixa média por cobrança) ÷ (1 − taxa % média − impostos − inadimplência − margem)

Saídas:
- 3 sugestões: Acessível (margem mínima), Recomendado (margem alvo), Premium
- Ponto de equilíbrio: nº mínimo de pagantes sem prejuízo no preço escolhido
- Tabela de sensibilidade: adesão de 50% a 100% → custo/aluno, lucro, margem (destacar faixas negativas)
- Comparação com passeios anteriores similares
- Justificativa do preço gerada por IA
- Direção escolhe o valor final → grava no passeio e libera adesão

### 6. Fechamento (Direção)
- Custos realizados ao lado dos previstos (valor real + comprovante opcional)
- Presentes (do check-in), pagantes, isentos, inadimplentes, reembolsos
- Receita bruta, taxas reais, impostos, receita líquida, lucro, margem %, resultado por aluno
- Previsto × realizado com desvio %
- Campo "Aprendizados para o próximo passeio"
- Relatório de fechamento em PDF; passeio fica somente leitura

### 7. Comunicado oficial + régua de lembretes
- IA gera o comunicado a partir dos dados do passeio: título, saudação, objetivo pedagógico, data e horários, embarque, valor e formas de pagamento, prazos, o que levar, autorização, contato, assinatura "Coordenação Pedagógica – Colégio Nova Meta". Tom institucional, acolhedor e claro.
- Duas versões: completa (agenda Layers) e curta (WhatsApp)
- Editor, botão copiar, PDF com logo; fluxo Rascunho → Aprovado (Direção) → Enviado
- Régua gerada automaticamente pelas datas (editável):
  - D0: comunicado oficial → todos
  - Prazo de confirmação −3d e −1d → Pendentes
  - Cobrança emitida → Sim
  - Vencimento −2d e no dia → Emitidos não pagos
  - Vencimento +1d → Vencidos
  - Passeio −1d (véspera: horário, o que levar) → Pagos
  - Passeio +1d (agradecimento) → Presentes
- Cada disparo: público-alvo, texto, data, lista de destinatários exportável, botão "Marcar como enviado" (registra quem e quando)
- Card "Disparos de hoje" na home de cada perfil

### 8. Avaliação por sala
Métricas por sala e geral: taxa de resposta, adesão, recusa (com motivos), pendentes, taxa de emissão, taxa de pagamento, valor em aberto, vencidos.
- Semáforo por sala: verde ≥ meta; amarelo até 15 p.p. abaixo; vermelho abaixo disso (configurável)
- Ranking de salas + gráfico de evolução diária
- Projeção: "no ritmo atual, adesão final estimada em X%" + alerta se ficar abaixo do ponto de equilíbrio
- Insights por IA, por perfil:
  - Coordenação: salas com baixa adesão, nomes pendentes, ações sugeridas (recado em sala, reforço do professor, contato com responsáveis, prorrogar prazo)
  - Financeiro: salas com mais não pagos/vencidos, lista de cobrança priorizada (valor e dias de atraso), mensagem pronta
  - Direção: visão consolidada + riscos de viabilidade
- Motivos de recusa agregados (ex.: % "valor") como alerta para precificações futuras

### 9. Painel da Direção
Todos os passeios do ano: status, adesão, recebido, lucro, margem; totais anuais; filtros por segmento e período.

## Modelo de dados
profiles, user_roles, turmas, alunos, passeios, participacoes (resposta, motivo, autorização, observações, presença), cobrancas (1:1 com participação), custos_passeio (tipo, qtd, valor previsto, valor realizado), parametros_precificacao, comunicados, audit_log (quem alterou o quê e quando).
Separar participacoes e cobrancas para que o controle de acesso impeça a Coordenação de editar o financeiro e vice-versa.

## Design
Interface limpa e profissional, design system do Colégio Nova Meta. Cards de KPI, tabelas com busca e filtros, ações em massa, estados vazios claros, confirmação em ações irreversíveis. Mobile-first nas telas de resposta e presença.

## Ordem de construção
1. Auth + perfis + base de alunos/turmas com importação
2. Passeios + controle pedagógico + listas de impressão
3. Controle financeiro
4. Precificação + fechamento
5. Comunicados + régua
6. Avaliação por sala + insights + painel da Direção
