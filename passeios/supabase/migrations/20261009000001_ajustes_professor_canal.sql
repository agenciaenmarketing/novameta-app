-- Ajustes de 09/10/2026
-- 1) Papel "professor": só faz a presença das próprias turmas.
-- 2) Canal da resposta (Comunicado Oficial, Atendimento Layers, Telefone, WhatsApp, Pessoalmente) e quem respondeu.
-- 3) "Sim" já vale como autorização; motivo do "Não" passa a ser opcional.
-- 4) Impostos em % ou em R$ por aluno; arredondamento padrão de R$ 1.
-- Seguro para rodar mais de uma vez.

-- O novo valor do enum só é comparado como texto neste script (não pode ser usado
-- na mesma transação em que é criado).
alter type public.app_role add value if not exists 'professor';

do $$ begin
  create type public.canal_resposta as enum ('comunicado', 'layers_atendimento', 'telefone', 'whatsapp', 'pessoalmente');
exception when duplicate_object then null; end $$;

alter table public.participacoes add column if not exists canal_resposta public.canal_resposta;
alter table public.participacoes add column if not exists respondido_por text;

alter table public.parametros_precificacao add column if not exists impostos_modo text not null default 'pct';
alter table public.parametros_precificacao add column if not exists impostos_valor numeric(10,2) not null default 0;
alter table public.parametros_precificacao alter column arredondamento set default 1;
do $$ begin
  alter table public.parametros_precificacao add constraint parametros_impostos_modo_chk check (impostos_modo in ('pct', 'valor'));
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------
-- Professores x turmas
-- ------------------------------------------------------------
create table if not exists public.professor_turmas (
  user_id uuid not null references auth.users(id) on delete cascade,
  turma_id uuid not null references public.turmas(id) on delete cascade,
  primary key (user_id, turma_id)
);
alter table public.professor_turmas enable row level security;

create or replace function public.is_professor(_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role::text = 'professor' and p.ativo
  )
$$;

/** Professor sem nenhum outro papel. */
create or replace function public.so_professor(_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_professor(_user_id)
     and not exists (select 1 from public.user_roles r where r.user_id = _user_id and r.role::text <> 'professor')
$$;

create or replace function public.professor_da_turma(_user_id uuid, _turma_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_professor(_user_id)
     and exists (select 1 from public.professor_turmas pt where pt.user_id = _user_id and pt.turma_id = _turma_id)
$$;

drop policy if exists "professor lê as próprias turmas" on public.professor_turmas;
create policy "professor lê as próprias turmas" on public.professor_turmas for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'direcao'));
drop policy if exists "direção vincula professores" on public.professor_turmas;
create policy "direção vincula professores" on public.professor_turmas for all to authenticated
  using (public.has_role(auth.uid(), 'direcao')) with check (public.has_role(auth.uid(), 'direcao'));

-- Alunos: professor (sem outro papel) só vê os da própria turma.
drop policy if exists "staff lê alunos" on public.alunos;
create policy "staff lê alunos" on public.alunos for select to authenticated
  using (public.is_staff(auth.uid()) and (not public.so_professor(auth.uid()) or public.professor_da_turma(auth.uid(), turma_id)));

-- Participações: professor vê os "Sim" da turma e só pode marcar presença.
drop policy if exists "professor lê confirmados da turma" on public.participacoes;
create policy "professor lê confirmados da turma" on public.participacoes for select to authenticated
  using (resposta = 'sim' and public.professor_da_turma(auth.uid(), turma_id));
drop policy if exists "professor marca presença" on public.participacoes;
create policy "professor marca presença" on public.participacoes for update to authenticated
  using (public.professor_da_turma(auth.uid(), turma_id)) with check (public.professor_da_turma(auth.uid(), turma_id));

-- Professor não altera passeios.
drop policy if exists "staff atualiza passeios" on public.passeios;
create policy "staff atualiza passeios" on public.passeios for update to authenticated
  using (public.is_staff(auth.uid()) and not public.so_professor(auth.uid()))
  with check (public.is_staff(auth.uid()) and not public.so_professor(auth.uid()));

-- ------------------------------------------------------------
-- Regras da resposta
-- ------------------------------------------------------------
create or replace function public.participacao_resposta()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- Professor (sem outro papel) só altera presença.
  if tg_op = 'UPDATE' and auth.uid() is not null
     and not (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao')) then
    if (to_jsonb(new) - 'presenca_ida' - 'presenca_volta' - 'checkin_em') is distinct from (to_jsonb(old) - 'presenca_ida' - 'presenca_volta' - 'checkin_em') then
      raise exception 'Professor(a) só registra presença.';
    end if;
  end if;

  if tg_op = 'INSERT' then
    if new.resposta = 'pendente' then new.respondido_em := null;
    elsif new.respondido_em is null then new.respondido_em := now(); end if;
  elsif new.resposta is distinct from old.resposta then
    -- Data informada (ex.: importação da Layers) prevalece; senão, agora.
    if new.resposta = 'pendente' then new.respondido_em := null;
    elsif new.respondido_em is null or new.respondido_em is not distinct from old.respondido_em then new.respondido_em := now(); end if;
  end if;

  if new.resposta <> 'nao' then new.motivo_nao := null; end if;
  if new.resposta = 'pendente' then new.canal_resposta := null; new.respondido_por := null; end if;
  new.autorizacao := (new.resposta = 'sim'); -- responder "Sim" já vale como autorização
  if (new.presenca_ida or new.presenca_volta) and new.checkin_em is null then new.checkin_em := now(); end if;
  return new;
end;
$$;

-- Dados existentes: Sim = autorizado.
update public.participacoes set autorizacao = (resposta = 'sim') where autorizacao is distinct from (resposta = 'sim');

-- Faz a API do Supabase enxergar as tabelas/colunas novas na hora.
notify pgrst, 'reload schema';
