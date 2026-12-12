# BU Passeios

Controle de passeios e eventos do Colégio Nova Meta: adesão por aluno, cobrança e pagamento, precificação, fechamento financeiro, comunicado oficial com régua de lembretes e avaliação por sala.

## Situação
- **Código trazido** da sessão anterior do Claude Code (repositório `colegionovameta-limpeza`, pasta `passeios/`) em 12/12/2026. Hoje roda no Vercel + Supabase (passeios-nova-meta.vercel.app).
- **Decisão (12/12/2026):** sair do Vercel e do Supabase. O Passeios passa a rodar no Hostinger, em `novameta.app/passeios`, com o MySQL e o login único da base comum (ver `CLAUDE.md` na raiz).
- A camada de dados já é isolada: `src/data/backend.ts` define a interface; `supabaseBackend.ts` e `localBackend.ts` (modo demonstração) a implementam. A migração é escrever um `apiBackend.ts` para a API PHP.

## Migração
- [x] Trazer o código da sessão atual para esta pasta.
- [ ] Exportar os dados de cada tabela do Supabase em CSV (passeios, alunos, turmas, participações, cobranças, custos, comunicados, histórico, usuários). Não versionar os CSVs.
- [ ] Trocar Supabase (auth e banco) pela API PHP + MySQL da base comum (`apiBackend.ts`); as regras de `supabase/migrations` (RLS, guardas, histórico, auditoria) passam para a API.
- [ ] Usar alunos e turmas da base comum, sem tabela própria.
- [ ] Build com `base: "/passeios/"` e publicar em `/passeios`; desligar Vercel e Supabase.

## Arquivos
- `ESPECIFICACAO.md` — especificação funcional original.
- Abaixo, a documentação técnica da versão atual.

---

## Versão atual (Vercel + Supabase)

Web app responsivo para gerenciar passeios escolares de ponta a ponta: adesão, cobrança,
pagamento, precificação, fechamento, comunicados aos pais e avaliação por sala.

**Stack:** React + Vite + TypeScript + Tailwind (componentes no padrão shadcn/ui) + Supabase / Lovable Cloud
(auth, Postgres, RLS, edge functions) + Lovable AI (textos e insights).

## Rodar

```
cd passeios
npm install
npm run dev          # http://localhost:8080
```

Sem variáveis de ambiente o app abre em **modo demonstração**: dados fictícios (3 turmas, 60 alunos,
1 passeio em andamento + 1 fechado) salvos no navegador, com troca livre de perfil no menu lateral.
O modo demo imita as regras do banco (RLS por papel, passeio fechado somente leitura, triggers, auditoria).

## Conectar ao Lovable Cloud / Supabase

1. Aplicar `supabase/migrations/*.sql` (esquema, `user_roles` + `has_role()`, RLS, guardas, auditoria).
2. (Opcional) carregar `supabase/seed.sql` — dados fictícios com datas relativas a `current_date`.
   Comunicados não entram no seed: gere a régua na aba **Comunicados** do passeio.
3. Publicar as edge functions `ai` (usa o segredo `LOVABLE_API_KEY`) e `admin-usuarios`.
4. Criar `.env` a partir de `.env.example` com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. O **primeiro cadastro** vira Direção; ela convida os demais em **Usuários**.

## Perfis

| | Coordenação | Financeiro | Direção |
|---|---|---|---|
| Alunos, turmas, importação SophiA | edita | lê | edita |
| Passeio, respostas, autorização, presença, listas PDF | edita | — | edita |
| Pagamento | só Pago/Não pago (RPC `status_pagamento`) | edita (só alunos Sim) | edita |
| Custos, margem, precificação, fechamento, painel | — | — | exclusivo |
| Comunicado oficial | redige | — | aprova |
| Usuários, configurações, reabrir passeio fechado | — | — | exclusivo |

As regras estão no banco (RLS + triggers), não só na interface. `participacoes` e `cobrancas` são tabelas
separadas para a RLS isolar pedagógico e financeiro.

## Estrutura

```
src/lib/          regras de negócio puras (precificação, cobrança, métricas, régua, importação, PDF, exportação)
src/data/         backend Supabase e backend demo (mesma interface), seed fictício
src/pages/        telas; src/pages/passeio/ = abas do passeio
supabase/         migrations, seed.sql (gerado), edge functions, testes de RLS
```

## Testes

```
npm test                       # regras de negócio (Vitest)
npm run seed:sql               # regenera supabase/seed.sql a partir de src/data/seed.ts
# RLS num Postgres local:
psql -d teste -f supabase/tests/auth_stub.sql -f supabase/migrations/20261008000001_schema.sql \
     -f supabase/seed.sql -f supabase/tests/rls_test.sql
```

## Pendências conhecidas

- Logo oficial: `public/logo.svg` e o escudo desenhado em `src/lib/pdf.ts` são provisórios.
- Integração por API com SophiA e Layers fica para depois da v1 (hoje: CSV/XLSX e copiar/colar).
