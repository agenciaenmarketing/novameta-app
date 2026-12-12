# BU Passeios

Controle de passeios e eventos do Colégio Nova Meta: adesão por aluno, cobrança e pagamento, precificação, fechamento financeiro, comunicado oficial com régua de lembretes e avaliação por sala.

## Situação
- **Versão atual:** feita em outra sessão do Claude Code, rodando no Vercel + Supabase. O código dessa versão **ainda não está** neste repositório.
- **Decisão (12/12/2026):** sair do Vercel e do Supabase. O Passeios passa a rodar no Hostinger, em `novameta.app/passeios`, com o MySQL e o login único da base comum (ver `CLAUDE.md` na raiz).

## Migração
- [ ] Trazer o código da sessão atual para esta pasta.
- [ ] Exportar os dados de cada tabela do Supabase em CSV (passeios, alunos, turmas, participações, cobranças, custos, comunicados, usuários). Não versionar os CSVs.
- [ ] Trocar Supabase (auth e banco) pela API PHP + MySQL da base comum.
- [ ] Usar alunos e turmas da base comum, sem tabela própria.
- [ ] Publicar em `/passeios` e desligar Vercel e Supabase.

## Arquivos
- `ESPECIFICACAO.md` — especificação funcional: perfis, fluxo do passeio, módulos, cálculos de precificação, modelo de dados e ordem de construção.
