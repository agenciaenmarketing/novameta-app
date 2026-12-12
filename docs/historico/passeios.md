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

## Pendências
- Exportar dados do Supabase antes de desligar.
- `apiBackend.ts` + regras do banco na API PHP.
- Usar alunos/turmas da base comum.
