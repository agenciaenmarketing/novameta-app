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

## Pendências
- Exportar dados do Supabase antes de desligar.
- `apiBackend.ts` + regras do banco na API PHP.
- Usar alunos/turmas da base comum.
