# Histórico — BU Passeios

## Out–dez/2026 (repositório colegionovameta-limpeza)
- Construído em React + Vite + TypeScript + Tailwind, com Supabase (auth, Postgres, RLS, edge functions) e Vercel.
- Perfis: Coordenação, Financeiro, Direção e Professor (só presença das próprias turmas).
- Serve para passeios e eventos (campo `tipo`).
- Respostas: importação do export da Layers (Sim/Não + data). Alteração manual exige o canal por onde a família avisou e grava quem alterou (tabela `historico`).
- Pagamentos: importação do relatório de recebidos do SophiA; alteração manual com canal e autor.
- Precificação salva por etapa (custos, parâmetros, preço/justificativa); taxas por forma de pagamento em Configurações.
- Comunicado oficial persuasivo (modelo Wet'n Wild) e régua de 6 lembretes; envio por copiar e colar na Layers.
- Fechamento com PDF completo de indicadores. Direção pode excluir passeio/evento.

## 12/12/2026
- Código trazido para `passeios/` deste repositório.
- Decisão: sair do Vercel e do Supabase e rodar no Hostinger com a API PHP + MySQL da base comum.

- Atualização antes da migração (validada com a usuária): nome **Nova Meta Eventos**; categorias fixas + etiquetas; planos com preço próprio (resposta Sim + plano); precificação por plano com cenários e modelos de custo; ficha de respostas por turma com pagamento (sai o embarque geral); botão "Listas e PDFs"; régua com 3 e 1 dia antes do prazo e 3 dias antes do vencimento, criada junto com o evento; relatório geral ao fechar; Relatórios com DRE anual (a partir de 2027); design system 2027 com tema escuro. Migração `20261212000001_categorias_planos.sql`.

- API PHP + MySQL (`api/`) com login único; regras do Supabase (RLS, guardas, histórico, cobrança automática, auditoria) passaram para `api/passeios/regras.php`. Front ganhou `apiBackend.ts` e `npm run build:hostinger` (publica em `/passeios`).
- Migração dos dados: a Direção roda uma consulta no SQL Editor do Supabase, baixa o CSV e envia em Configurações. Traz usuários com as mesmas senhas. Só funciona com o sistema novo vazio.
- Alunos e turmas já ficam nas tabelas comuns (`alunos`, `turmas`).
- IA (justificativa, comunicados, insights) pelo SDK oficial da Anthropic em PHP; sem chave, o app usa os textos padrão.

- Ajustes pedidos pela usuária: saiu o modo presença e a lista de presença em PDF (participantes = confirmados no fechamento; eventos antigos com check-in mantêm a presença); Direção pode apagar usuário; disparos da régua podem ser excluídos (o oficial não) e não voltam ao recalcular; evento **gratuito** para os alunos (com ou sem custo para o colégio): abre a adesão direto, Sim gera cobrança isenta, régua sem lembretes de pagamento, aba Custos no lugar da Precificação, fluxo sem "Em cobrança". Migração `api/sql/011_passeios_gratuito.sql`.

## 14–15/12/2026
- No ar no Hostinger (novameta.app/passeios); dados do Supabase importados (10 eventos).
- Importar recebidos: a planilha do banco (Audição Musical) vinha com datas em mês/dia e cabeçalhos como `VALOR_PAGAMENTO`; agora lê dia/mês, aceita sublinhado, usa a coluna TURMA e grava em lotes de 50.
- Financeiro com painel do caixa (recebido, a vencer, vencido, a emitir; por sala; por forma; entradas no tempo). Lista com pendências primeiro.
- Régua: depois da data do evento só a cobrança continua; avisos de resposta e orientação viram "Dispensável" (botão para dispensar todos).
- Atenção: duas conversas publicaram em `/passeios` ao mesmo tempo e o index.html ficou apontando para um arquivo inexistente; foi reposto. Só uma conversa publica o Eventos.

## 15/12/2026 (checklist da auditoria)

- Publicação só por `scripts/publicar.sh` (versão anterior guardada, volta com `voltar`).
- Backup diário do banco (cron 03:41 UTC, 14 dias, fora do `public_html`); restauração conferida em cópia. Monitor de hora em hora no GitHub Actions.
- Evento vira **Realizado** sozinho depois da data (viagem de vários dias: depois do último dia); Início mostra os realizados com cobrança em aberto.
- Fechamento: custo sem valor lançado fica vazio com o previsto como sugestão (botão "= prev."); lucro negativo não quebra linha.
- Comunicados: Copiar/Excluir não aparecem duas vezes.
- Financeiro no celular: um cartão por aluno.
- Mensagem de cobrança: versão curta (WhatsApp) e e-mail (assunto + texto) para copiar; nada é enviado.
- Portal (comum): "O que fazer hoje" (vencidas, a emitir, avisos, realizados com cobrança aberta; encomendas prontas/atrasadas e saldos do Uniforme) e ficha única do aluno (eventos + uniformes). Coordenação vê status sem valores.
- E-mail (comum): caixa nao-responda@novameta.app no Hostinger (MX, DKIM, SPF, DMARC). Convites e recuperação de senha saem pela API de e-mail da Hostinger (token só no config do servidor, só essa caixa); se falhar, cai no mail() do PHP.

## 15/12/2026 (usuários no Portal e padrão de ID)
- A tela Usuários saiu do Eventos: convites e acessos agora só em Portal → Usuários (administrador do Portal). As rotas antigas respondem 403.
- Título da aba: "Eventos · Nova Meta".

## Pendências
- Desligar Vercel e Supabase (janeiro/2027).
- Planos criados no Supabase depois da migração `20261212000001` não entram na importação (a consulta não inclui `planos`).
