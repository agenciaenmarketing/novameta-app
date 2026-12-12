-- Ajustes de 12/12/2026 — Nova Meta Eventos
-- 1) Categoria fixa (passeio, festa, evento pedagógico, formatura, curso) + etiquetas livres.
-- 2) Planos (ex.: curso de férias semanal/quinzenal/mensal): a família responde Sim e escolhe um plano;
--    cada plano tem preço próprio e a cobrança usa o preço do plano.
-- 3) Custo "por aluno por dia" (cursos).
-- Seguro para rodar mais de uma vez. O novo valor do enum não é usado neste script.

alter type public.tipo_custo add value if not exists 'por_aluno_dia';

-- 1) Categoria e etiquetas
alter table public.passeios drop constraint if exists passeios_tipo_chk;
update public.passeios set tipo = 'evento_pedagogico' where tipo = 'evento';
alter table public.passeios add constraint passeios_tipo_chk
  check (tipo in ('passeio', 'festa', 'evento_pedagogico', 'formatura', 'curso'));
alter table public.passeios add column if not exists tags text[] not null default '{}';

-- 2) Planos
create table if not exists public.planos (
  id uuid primary key default gen_random_uuid(),
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  nome text not null,
  descricao text,
  dias int not null default 1,          -- duração, usada no rateio da precificação
  valor numeric(10,2),                  -- preço cobrado (definido pela Direção)
  mix_pct numeric(5,2) not null default 0, -- % estimado dos alunos que escolhem este plano
  ordem int not null default 0
);
create index if not exists planos_passeio_idx on public.planos(passeio_id, ordem);
alter table public.planos enable row level security;

drop policy if exists "staff lê planos" on public.planos;
create policy "staff lê planos" on public.planos for select to authenticated using (public.is_staff(auth.uid()));
drop policy if exists "coord/direção editam planos" on public.planos;
create policy "coord/direção editam planos" on public.planos for all to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));

create or replace function public.guard_planos()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_op = 'DELETE' and public.has_role(auth.uid(), 'direcao') then return old; end if;
  if not public.passeio_editavel(case when tg_op = 'DELETE' then old.passeio_id else new.passeio_id end) then
    raise exception 'Encerrado: somente leitura.';
  end if;
  if tg_op <> 'DELETE' and not public.has_role(auth.uid(), 'direcao')
     and (tg_op = 'INSERT' and new.valor is not null or tg_op = 'UPDATE' and new.valor is distinct from old.valor) then
    raise exception 'Só a Direção define o preço dos planos.';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists guard_planos on public.planos;
create trigger guard_planos before insert or update or delete on public.planos for each row execute function public.guard_planos();

alter table public.participacoes add column if not exists plano_id uuid references public.planos(id) on delete set null;

-- Plano só vale para quem respondeu Sim.
create or replace function public.participacao_plano()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.resposta <> 'sim' then new.plano_id := null; end if;
  return new;
end;
$$;
drop trigger if exists participacao_plano on public.participacoes;
create trigger participacao_plano before insert or update on public.participacoes for each row execute function public.participacao_plano();

-- Cobrança: valor do plano (ou o valor final); troca de plano atualiza cobrança ainda não emitida.
create or replace function public.participacao_cria_cobranca()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare v numeric;
begin
  if new.resposta = 'sim' then
    select coalesce(pl.valor, p.valor_final) into v
      from public.passeios p left join public.planos pl on pl.id = new.plano_id
     where p.id = new.passeio_id;
    insert into public.cobrancas (participacao_id, passeio_id, valor, vencimento)
    select new.id, new.passeio_id, v, p.vencimento_pagamento from public.passeios p where p.id = new.passeio_id
    on conflict (participacao_id) do update set valor = excluded.valor
      where public.cobrancas.status = 'nao_emitido' and excluded.valor is not null;
  end if;
  return new;
end;
$$;
drop trigger if exists participacao_cria_cobranca on public.participacoes;
create trigger participacao_cria_cobranca after insert or update of resposta, plano_id on public.participacoes
  for each row execute function public.participacao_cria_cobranca();

-- Professor: plano_id também não pode ser alterado por ele (a regra compara a linha inteira).

notify pgrst, 'reload schema';
