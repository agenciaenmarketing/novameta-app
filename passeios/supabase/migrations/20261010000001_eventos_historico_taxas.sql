-- Ajustes de 10/10/2026
-- 1) Passeios e Eventos: campo "tipo" + campos novos do comunicado (chamada, não permitido, avisos).
-- 2) Histórico de respostas e pagamentos: quem mudou, de onde veio a informação (canal) e a origem
--    (importação da Layers, relatório do SophiA ou alteração manual).
-- 3) Taxas por forma de pagamento (configuração geral).
-- 4) Direção pode excluir passeios/eventos, inclusive fechados.
-- 5) Precificação: preço em estudo e justificativa ficam salvos.
-- Seguro para rodar mais de uma vez.

-- 1) Tipo e campos do comunicado
alter table public.passeios add column if not exists tipo text not null default 'passeio';
do $$ begin
  alter table public.passeios add constraint passeios_tipo_chk check (tipo in ('passeio', 'evento'));
exception when duplicate_object then null; end $$;
alter table public.passeios add column if not exists chamada text;        -- frase de impacto do comunicado
alter table public.passeios add column if not exists nao_permitido text;  -- o que não é permitido levar/fazer
alter table public.passeios add column if not exists avisos text;         -- avisos importantes (chuva, objetos perdidos, aula…)

-- 2) Quem registrou e de onde veio a informação
alter table public.participacoes add column if not exists registrado_por uuid references auth.users(id);
alter table public.participacoes add column if not exists origem_resposta text; -- layers | manual
alter table public.cobrancas add column if not exists canal_informacao text;    -- comunicado | layers_atendimento | telefone | whatsapp | pessoalmente
alter table public.cobrancas add column if not exists registrado_por uuid references auth.users(id);
alter table public.cobrancas add column if not exists origem text;              -- sophia | manual

create table if not exists public.historico (
  id uuid primary key default gen_random_uuid(),
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  participacao_id uuid references public.participacoes(id) on delete cascade,
  tipo text not null check (tipo in ('resposta', 'pagamento')),
  de text,
  para text,
  canal text,
  origem text,
  detalhe text,
  usuario_id uuid,
  em timestamptz not null default now()
);
create index if not exists historico_participacao_idx on public.historico(participacao_id, em desc);
alter table public.historico enable row level security;

drop policy if exists "histórico de respostas" on public.historico;
create policy "histórico de respostas" on public.historico for select to authenticated
  using (tipo = 'resposta' and (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao')));
drop policy if exists "histórico de pagamentos" on public.historico;
create policy "histórico de pagamentos" on public.historico for select to authenticated
  using (tipo = 'pagamento' and (public.has_role(auth.uid(), 'financeiro') or public.has_role(auth.uid(), 'direcao')));

-- Carimba quem registrou a resposta/pagamento.
create or replace function public.carimbar_registro()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_table_name = 'participacoes' then
    if tg_op = 'INSERT' or new.resposta is distinct from old.resposta or new.canal_resposta is distinct from old.canal_resposta then
      if auth.uid() is not null then new.registrado_por := auth.uid(); end if;
      if new.resposta = 'pendente' then new.origem_resposta := null; end if;
    end if;
  else
    if tg_op = 'INSERT' or new.status is distinct from old.status or new.valor_pago is distinct from old.valor_pago or new.pago_em is distinct from old.pago_em then
      if auth.uid() is not null then new.registrado_por := auth.uid(); end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists carimbar_participacoes on public.participacoes;
create trigger carimbar_participacoes before insert or update on public.participacoes for each row execute function public.carimbar_registro();
drop trigger if exists carimbar_cobrancas on public.cobrancas;
create trigger carimbar_cobrancas before insert or update on public.cobrancas for each row execute function public.carimbar_registro();

-- Grava o histórico a cada mudança de resposta ou de pagamento.
create or replace function public.registrar_historico()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_table_name = 'participacoes' then
    if (tg_op = 'INSERT' and new.resposta <> 'pendente') or (tg_op = 'UPDATE' and new.resposta is distinct from old.resposta) then
      insert into public.historico (passeio_id, participacao_id, tipo, de, para, canal, origem, detalhe, usuario_id)
      values (new.passeio_id, new.id, 'resposta', case when tg_op = 'UPDATE' then old.resposta::text end, new.resposta::text,
              new.canal_resposta::text, new.origem_resposta, new.respondido_por, auth.uid());
    end if;
  else
    if (tg_op = 'INSERT' and new.status <> 'nao_emitido')
       or (tg_op = 'UPDATE' and (new.status is distinct from old.status or new.valor_pago is distinct from old.valor_pago)) then
      insert into public.historico (passeio_id, participacao_id, tipo, de, para, canal, origem, detalhe, usuario_id)
      values (new.passeio_id, new.participacao_id, 'pagamento', case when tg_op = 'UPDATE' then old.status::text end, new.status::text, new.canal_informacao, new.origem,
              case when new.status = 'pago' then concat('R$ ', coalesce(new.valor_pago, new.valor), ' em ', to_char(new.pago_em, 'DD/MM/YYYY')) end,
              auth.uid());
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists historico_participacoes on public.participacoes;
create trigger historico_participacoes after insert or update on public.participacoes for each row execute function public.registrar_historico();
drop trigger if exists historico_cobrancas on public.cobrancas;
create trigger historico_cobrancas after insert or update on public.cobrancas for each row execute function public.registrar_historico();

-- 3) Taxas por forma de pagamento (R$ fixo por cobrança e % sobre o valor)
insert into public.configuracoes (chave, valor) values
  ('taxas_pagamento', '{"boleto": {"fixo": 3.5, "pct": 0}, "pix": {"fixo": 0, "pct": 0}, "cartao_vista": {"fixo": 0, "pct": 3.2}, "cartao_parcelado": {"fixo": 0, "pct": 4.5}, "dinheiro": {"fixo": 0, "pct": 0}}')
on conflict (chave) do nothing;

-- 4) Exclusão em cascata: filhos de um passeio que está sendo apagado não são bloqueados.
create or replace function public.passeio_editavel(_passeio_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select status not in ('fechado', 'cancelado') from public.passeios where id = _passeio_id), true)
$$;

create or replace function public.guard_passeio_aberto()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare pid uuid;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  pid := case when tg_op = 'DELETE' then old.passeio_id else new.passeio_id end;
  -- Exclusão do passeio inteiro pela Direção: libera a cascata.
  if tg_op = 'DELETE' and public.has_role(auth.uid(), 'direcao') then return old; end if;
  if not public.passeio_editavel(pid) then
    raise exception 'Passeio fechado: somente leitura.';
  end if;
  return coalesce(new, old);
end;
$$;

-- 5) Precificação salva por etapa: preço em estudo e justificativa.
alter table public.parametros_precificacao add column if not exists preco_escolhido numeric(10,2);
alter table public.parametros_precificacao add column if not exists justificativa text;
alter table public.parametros_precificacao alter column arredondamento set default 1;

notify pgrst, 'reload schema';
