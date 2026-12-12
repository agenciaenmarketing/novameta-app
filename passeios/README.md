# BU Passeios

Controle de passeios e eventos do Colégio Nova Meta: adesão por aluno, cobrança e pagamento, precificação, fechamento financeiro, comunicado oficial com régua de lembretes e avaliação por sala.

## Situação
- **Versão atual:** gerada no Lovable a partir de `ESPECIFICACAO.md`, rodando no Vercel + Supabase. O código dessa versão **não está** neste repositório.
- **Decisão (12/12/2026):** sair do Vercel e do Supabase. A BU será reconstruída aqui para rodar no Hostinger, em `novameta.app/passeios`, com banco MySQL do próprio Hostinger.

## Antes de desligar Vercel/Supabase
- [ ] Exportar os dados de cada tabela em CSV (passeios, alunos, turmas, participações, cobranças, custos, comunicados, usuários).
- [ ] Opcional: conectar o projeto do Lovable ao GitHub para guardar o código antigo como referência.

## Arquivos
- `ESPECIFICACAO.md` — especificação funcional completa: perfis de acesso, fluxo do passeio, módulos, modelo de dados e ordem de construção.
