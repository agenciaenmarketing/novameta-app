-- Sistema de Controle de Passeios — Colégio Nova Meta
-- Esquema, papéis (user_roles + has_role), RLS, guardas de negócio e auditoria.

-- ============================================================
-- Tipos
-- ============================================================
create type public.app_role as enum ('coordenacao', 'financeiro', 'direcao');
create type public.segmento as enum ('infantil', 'fund1', 'fund2', 'medio');
create type public.status_passeio as enum ('rascunho', 'precificacao', 'aberto', 'em_cobranca', 'confirmado', 'realizado', 'fechado', 'cancelado');
create type public.resposta_participacao as enum ('pendente', 'sim', 'nao');
create type public.motivo_nao as enum ('valor', 'data', 'compromisso', 'saude', 'seguranca', 'transporte', 'alimentacao', 'interesse', 'outro');
create type public.forma_pagamento as enum ('boleto', 'pix', 'cartao_vista', 'cartao_parcelado', 'dinheiro');
-- "vencido" não é gravado: é derivado de emitido + vencimento < hoje (ver view v_cobrancas).
create type public.status_cobranca as enum ('nao_emitido', 'emitido', 'pago', 'isento', 'cancelado', 'reembolsado');
create type public.tipo_custo as enum ('fixo', 'por_aluno', 'por_veiculo', 'por_acompanhante');
create type public.publico_disparo as enum ('todos', 'pendentes', 'sim', 'sem_autorizacao', 'emitidos_nao_pagos', 'vencidos', 'pagos', 'presentes');
create type public.status_comunicado as enum ('rascunho', 'aprovado', 'enviado', 'dispensado');

-- ============================================================
-- Perfis e papéis (papel NUNCA no profile)
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role = _role and p.ativo
  )
$$;

create or replace function public.is_staff(_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and p.ativo
  )
$$;

-- Novo usuário → profile. O primeiro usuário do sistema vira Direção (bootstrap).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)), coalesce(new.email, ''))
  on conflict (id) do nothing;
  if not exists (select 1 from public.user_roles where role = 'direcao') then
    insert into public.user_roles (user_id, role) values (new.id, 'direcao');
  elsif new.raw_user_meta_data ? 'papel' then
    insert into public.user_roles (user_id, role)
    values (new.id, (new.raw_user_meta_data->>'papel')::public.app_role)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Configurações
-- ============================================================
create table public.configuracoes (
  chave text primary key,
  valor jsonb not null
);

-- ============================================================
-- Turmas e alunos
-- ============================================================
create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  segmento public.segmento not null,
  ano_letivo int not null default extract(year from now())::int,
  professor text,
  ativo boolean not null default true,
  unique (nome, ano_letivo)
);

create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  matricula text not null unique,
  nome text not null,
  turma_id uuid references public.turmas(id) on delete set null,
  responsavel text,
  telefone text,
  email text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index alunos_turma_idx on public.alunos(turma_id);

-- ============================================================
-- Passeios
-- ============================================================
create table public.passeios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  destino text not null,
  objetivo text,
  data date not null,
  hora_saida time,
  hora_retorno time,
  programacao text,
  valor_inclui text,
  politica_cancelamento text,
  local_embarque text,
  prazo_confirmacao date,
  vencimento_pagamento date,
  formas_pagamento public.forma_pagamento[] not null default '{pix,boleto}',
  parcelas_max int not null default 1 check (parcelas_max >= 1),
  o_que_levar text,
  uniforme text,
  lanche_incluso boolean not null default false,
  lanche_obs text,
  contato_responsavel text,
  meta_adesao numeric(5,2) not null default 80,
  minimo_alunos int not null default 0,
  valor_final numeric(10,2),
  status public.status_passeio not null default 'rascunho',
  aprendizados text,
  fechado_em timestamptz,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.passeio_turmas (
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  turma_id uuid not null references public.turmas(id) on delete cascade,
  primary key (passeio_id, turma_id)
);

-- Pedagógico (Coordenação) — separado de cobrancas para a RLS isolar os dois lados.
create table public.participacoes (
  id uuid primary key default gen_random_uuid(),
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  turma_id uuid references public.turmas(id) on delete set null, -- turma no momento do passeio
  resposta public.resposta_participacao not null default 'pendente',
  motivo_nao public.motivo_nao,
  motivo_obs text,
  respondido_em timestamptz,
  autorizacao boolean not null default false,
  observacoes text,
  presenca_ida boolean not null default false,
  presenca_volta boolean not null default false,
  checkin_em timestamptz,
  avulso boolean not null default false,
  unique (passeio_id, aluno_id)
);
create index participacoes_passeio_idx on public.participacoes(passeio_id);

-- Financeiro — 1:1 com participação.
create table public.cobrancas (
  id uuid primary key default gen_random_uuid(),
  participacao_id uuid not null unique references public.participacoes(id) on delete cascade,
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  forma public.forma_pagamento,
  valor numeric(10,2),
  parcelas int not null default 1,
  emitido_em date,
  vencimento date,
  status public.status_cobranca not null default 'nao_emitido',
  pago_em date,
  valor_pago numeric(10,2),
  taxa_real numeric(10,2),
  observacoes text
);
create index cobrancas_passeio_idx on public.cobrancas(passeio_id);

-- Direção
create table public.custos_passeio (
  id uuid primary key default gen_random_uuid(),
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  categoria text not null,
  descricao text,
  tipo public.tipo_custo not null,
  valor_previsto numeric(10,2) not null default 0,
  capacidade int,
  quantidade_realizada numeric(10,2),
  valor_realizado numeric(10,2),
  comprovante_url text
);
create index custos_passeio_idx on public.custos_passeio(passeio_id);

create table public.parametros_precificacao (
  passeio_id uuid primary key references public.passeios(id) on delete cascade,
  adesao_estimada numeric(5,2) not null default 80,
  gratuidades int not null default 0,
  alunos_por_acompanhante int not null default 10,
  min_acompanhantes int not null default 2,
  mix_pagamento jsonb not null default '[]',
  impostos_pct numeric(5,2) not null default 0,
  inadimplencia_pct numeric(5,2) not null default 0,
  margem_minima_pct numeric(5,2) not null default 5,
  margem_alvo_pct numeric(5,2) not null default 15,
  margem_premium_pct numeric(5,2) not null default 25,
  arredondamento numeric(10,2) not null default 5
);

create table public.comunicados (
  id uuid primary key default gen_random_uuid(),
  passeio_id uuid not null references public.passeios(id) on delete cascade,
  chave text not null,
  titulo text not null,
  publico public.publico_disparo not null default 'todos',
  data_prevista date,
  texto text not null default '', -- texto para a agenda digital (Layers)
  status public.status_comunicado not null default 'rascunho',
  ordem int not null default 0,
  aprovado_por uuid references auth.users(id),
  aprovado_em timestamptz,
  enviado_por uuid references auth.users(id),
  enviado_em timestamptz,
  unique (passeio_id, chave)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  tabela text not null,
  registro_id text,
  acao text not null,
  usuario_id uuid,
  antes jsonb,
  depois jsonb,
  em timestamptz not null default now()
);
create index audit_log_em_idx on public.audit_log(em desc);

-- ============================================================
-- Guardas de negócio (triggers)
-- ============================================================
create or replace function public.passeio_editavel(_passeio_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select status not in ('fechado', 'cancelado') from public.passeios where id = _passeio_id), false)
$$;

-- Passeio: valor final, fechar, cancelar e reabrir só Direção; fechado é somente leitura.
create or replace function public.guard_passeios()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare dir boolean := public.has_role(auth.uid(), 'direcao');
begin
  if auth.uid() is null then return new; end if; -- service role / seed
  if old.status in ('fechado', 'cancelado') and not dir then
    raise exception 'Passeio % está somente leitura. Só a Direção reabre.', old.status;
  end if;
  if new.valor_final is distinct from old.valor_final and not dir then
    raise exception 'Só a Direção define o valor final.';
  end if;
  if new.status is distinct from old.status and new.status in ('fechado', 'cancelado') and not dir then
    raise exception 'Só a Direção fecha ou cancela o passeio.';
  end if;
  if new.status is distinct from old.status and new.status = 'aberto' and old.status in ('rascunho', 'precificacao') and not dir then
    raise exception 'A Direção libera a adesão ao escolher o valor final.';
  end if;
  if new.status = 'aberto' and new.valor_final is null then
    raise exception 'Defina o valor final antes de abrir a adesão.';
  end if;
  if new.status = 'fechado' and old.status <> 'fechado' then new.fechado_em := now(); end if;
  if new.status <> 'fechado' and old.status = 'fechado' then new.fechado_em := null; end if;
  return new;
end;
$$;
create trigger guard_passeios before update on public.passeios for each row execute function public.guard_passeios();

-- Filhos de passeio fechado/cancelado ficam somente leitura (exceto service role).
create or replace function public.guard_passeio_aberto()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare pid uuid;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  pid := case when tg_op = 'DELETE' then old.passeio_id else new.passeio_id end;
  if not public.passeio_editavel(pid) then
    raise exception 'Passeio fechado: somente leitura.';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger guard_participacoes before insert or update or delete on public.participacoes for each row execute function public.guard_passeio_aberto();
create trigger guard_cobrancas before insert or update or delete on public.cobrancas for each row execute function public.guard_passeio_aberto();
create trigger guard_custos before insert or delete on public.custos_passeio for each row execute function public.guard_passeio_aberto();
create trigger guard_parametros before insert or update or delete on public.parametros_precificacao for each row execute function public.guard_passeio_aberto();
create trigger guard_comunicados before insert or update or delete on public.comunicados for each row execute function public.guard_passeio_aberto();
create trigger guard_passeio_turmas before insert or update or delete on public.passeio_turmas for each row execute function public.guard_passeio_aberto();

-- Custos realizados podem ser lançados enquanto não fechado (o fechamento usa realizado).
create trigger guard_custos_upd before update on public.custos_passeio for each row execute function public.guard_passeio_aberto();

-- Resposta → carimbo de data; Não sem motivo vira "outro"; Sim cria cobrança "não emitido".
create or replace function public.participacao_resposta()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.resposta = 'pendente' then new.respondido_em := null;
    elsif new.respondido_em is null then new.respondido_em := now(); end if;
  elsif new.resposta is distinct from old.resposta then
    new.respondido_em := case when new.resposta = 'pendente' then null else now() end;
  end if;
  if new.resposta <> 'nao' then new.motivo_nao := null; end if;
  if new.resposta = 'nao' and new.motivo_nao is null then new.motivo_nao := 'outro'; end if;
  if (new.presenca_ida or new.presenca_volta) and new.checkin_em is null then new.checkin_em := now(); end if;
  return new;
end;
$$;
create trigger participacao_resposta before insert or update on public.participacoes for each row execute function public.participacao_resposta();

create or replace function public.participacao_cria_cobranca()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.resposta = 'sim' then
    insert into public.cobrancas (participacao_id, passeio_id, valor, vencimento)
    select new.id, new.passeio_id, p.valor_final, p.vencimento_pagamento from public.passeios p where p.id = new.passeio_id
    on conflict (participacao_id) do nothing;
  end if;
  return new;
end;
$$;
create trigger participacao_cria_cobranca after insert or update of resposta on public.participacoes for each row execute function public.participacao_cria_cobranca();

-- Comunicado: aprovar só Direção; editar texto de aprovado volta para rascunho (exceto Direção).
create or replace function public.guard_comunicados_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare dir boolean := public.has_role(auth.uid(), 'direcao');
begin
  if auth.uid() is null then return new; end if;
  if new.status = 'aprovado' and old.status is distinct from 'aprovado' and not dir then
    raise exception 'Só a Direção aprova comunicados.';
  end if;
  if new.status = 'aprovado' and old.status = 'aprovado' and not dir
     and new.texto is distinct from old.texto then
    new.status := 'rascunho'; new.aprovado_por := null; new.aprovado_em := null;
  end if;
  if new.status = 'aprovado' and old.status is distinct from 'aprovado' then
    new.aprovado_por := auth.uid(); new.aprovado_em := now();
  end if;
  return new;
end;
$$;
create trigger guard_comunicados_status before update on public.comunicados for each row execute function public.guard_comunicados_status();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end; $$;
create trigger alunos_updated before update on public.alunos for each row execute function public.touch_updated_at();

-- ============================================================
-- Auditoria
-- ============================================================
create or replace function public.audit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare rid text;
begin
  rid := case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end;
  if rid is null then
    rid := case when tg_op = 'DELETE' then coalesce(to_jsonb(old)->>'passeio_id', to_jsonb(old)->>'chave') else coalesce(to_jsonb(new)->>'passeio_id', to_jsonb(new)->>'chave') end;
  end if;
  insert into public.audit_log (tabela, registro_id, acao, usuario_id, antes, depois)
  values (tg_table_name, rid, lower(tg_op), auth.uid(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['turmas','alunos','passeios','passeio_turmas','participacoes','cobrancas','custos_passeio','parametros_precificacao','comunicados','user_roles','profiles','configuracoes']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.audit()', t);
  end loop;
end $$;

-- ============================================================
-- RPCs
-- ============================================================

-- Gera participação "pendente" para cada aluno ativo das turmas do passeio (idempotente).
create or replace function public.gerar_participacoes(_passeio_id uuid)
returns int
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  if not (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao')) then
    raise exception 'Sem permissão.';
  end if;
  if not public.passeio_editavel(_passeio_id) then raise exception 'Passeio fechado: somente leitura.'; end if;
  insert into public.participacoes (passeio_id, aluno_id, turma_id)
  select _passeio_id, a.id, a.turma_id
  from public.alunos a
  join public.passeio_turmas pt on pt.turma_id = a.turma_id and pt.passeio_id = _passeio_id
  where a.ativo
  on conflict (passeio_id, aluno_id) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Coordenação vê só Pago / Não pago (sem valores).
create or replace function public.status_pagamento(_passeio_id uuid)
returns table (participacao_id uuid, pago boolean)
language sql stable security definer set search_path = public
as $$
  select c.participacao_id, c.status in ('pago', 'isento')
  from public.cobrancas c
  where c.passeio_id = _passeio_id and public.is_staff(auth.uid())
$$;

-- Qualquer perfil marca um disparo como enviado (registra quem e quando).
create or replace function public.marcar_comunicado_enviado(_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare c public.comunicados;
begin
  if not public.is_staff(auth.uid()) then raise exception 'Sem permissão.'; end if;
  select * into c from public.comunicados where id = _id;
  if c.chave = 'oficial' and c.status <> 'aprovado' then
    raise exception 'O comunicado oficial precisa ser aprovado pela Direção antes do envio.';
  end if;
  update public.comunicados set status = 'enviado', enviado_por = auth.uid(), enviado_em = now() where id = _id;
end;
$$;

-- Dispensa um disparo da régua (ex.: sem destinatários). Registra quem e quando.
create or replace function public.dispensar_comunicado(_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then raise exception 'Sem permissão.'; end if;
  if (select chave from public.comunicados where id = _id) = 'oficial' then
    raise exception 'O comunicado oficial não pode ser dispensado.';
  end if;
  update public.comunicados set status = 'dispensado', enviado_por = auth.uid(), enviado_em = now() where id = _id;
end;
$$;

-- Comparação com passeios anteriores (Direção): números agregados por passeio.
create or replace function public.resumo_passeios()
returns table (passeio_id uuid, elegiveis bigint, sim bigint, nao bigint, presentes bigint, recebido numeric, custo_realizado numeric, nao_por_valor bigint)
language sql stable security definer set search_path = public
as $$
  select p.id,
    (select count(*) from public.participacoes x where x.passeio_id = p.id),
    (select count(*) from public.participacoes x where x.passeio_id = p.id and x.resposta = 'sim'),
    (select count(*) from public.participacoes x where x.passeio_id = p.id and x.resposta = 'nao'),
    (select count(*) from public.participacoes x where x.passeio_id = p.id and x.presenca_ida),
    (select coalesce(sum(coalesce(c.valor_pago, c.valor)), 0) from public.cobrancas c where c.passeio_id = p.id and c.status = 'pago'),
    (select coalesce(sum(cp.valor_realizado), 0) from public.custos_passeio cp where cp.passeio_id = p.id),
    (select count(*) from public.participacoes x where x.passeio_id = p.id and x.resposta = 'nao' and x.motivo_nao = 'valor')
  from public.passeios p
  where public.has_role(auth.uid(), 'direcao')
$$;

-- ============================================================
-- RLS
-- ============================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.configuracoes enable row level security;
alter table public.turmas enable row level security;
alter table public.alunos enable row level security;
alter table public.passeios enable row level security;
alter table public.passeio_turmas enable row level security;
alter table public.participacoes enable row level security;
alter table public.cobrancas enable row level security;
alter table public.custos_passeio enable row level security;
alter table public.parametros_precificacao enable row level security;
alter table public.comunicados enable row level security;
alter table public.audit_log enable row level security;

-- profiles
create policy "staff lê perfis" on public.profiles for select to authenticated using (public.is_staff(auth.uid()) or id = auth.uid());
create policy "usuário edita o próprio nome" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Só a Direção ativa/desativa usuários.
create or replace function public.guard_profiles()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and new.ativo is distinct from old.ativo and not public.has_role(auth.uid(), 'direcao') then
    raise exception 'Só a Direção ativa ou desativa usuários.';
  end if;
  return new;
end;
$$;
create trigger guard_profiles before update on public.profiles for each row execute function public.guard_profiles();
create policy "direção gerencia perfis" on public.profiles for all to authenticated using (public.has_role(auth.uid(), 'direcao')) with check (public.has_role(auth.uid(), 'direcao'));

-- user_roles
create policy "lê os próprios papéis" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(), 'direcao'));
create policy "direção gerencia papéis" on public.user_roles for all to authenticated using (public.has_role(auth.uid(), 'direcao')) with check (public.has_role(auth.uid(), 'direcao'));

-- configuracoes
create policy "staff lê configurações" on public.configuracoes for select to authenticated using (public.is_staff(auth.uid()));
create policy "direção altera configurações" on public.configuracoes for all to authenticated using (public.has_role(auth.uid(), 'direcao')) with check (public.has_role(auth.uid(), 'direcao'));

-- turmas / alunos: todos leem; Coordenação e Direção mantêm a base
create policy "staff lê turmas" on public.turmas for select to authenticated using (public.is_staff(auth.uid()));
create policy "coord/direção mantêm turmas" on public.turmas for all to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));
create policy "staff lê alunos" on public.alunos for select to authenticated using (public.is_staff(auth.uid()));
create policy "coord/direção mantêm alunos" on public.alunos for all to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));

-- passeios
create policy "staff lê passeios" on public.passeios for select to authenticated using (public.is_staff(auth.uid()));
create policy "coord/direção criam passeios" on public.passeios for insert to authenticated
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));
create policy "staff atualiza passeios" on public.passeios for update to authenticated
  using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
create policy "direção exclui passeios" on public.passeios for delete to authenticated using (public.has_role(auth.uid(), 'direcao'));

-- Financeiro só pode mexer no status (em_cobranca/confirmado) do passeio, nada mais.
create or replace function public.guard_passeios_financeiro()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao') then
    return new;
  end if;
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'Financeiro não edita dados do passeio.';
  end if;
  if new.status not in ('em_cobranca', 'confirmado') then
    raise exception 'Financeiro só move o passeio para Em cobrança/Confirmado.';
  end if;
  return new;
end;
$$;
create trigger guard_passeios_financeiro before update on public.passeios for each row execute function public.guard_passeios_financeiro();

create policy "staff lê turmas do passeio" on public.passeio_turmas for select to authenticated using (public.is_staff(auth.uid()));
create policy "coord/direção definem turmas do passeio" on public.passeio_turmas for all to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));

-- participacoes: Financeiro só enxerga "Sim" e não edita
create policy "coord/direção leem participações" on public.participacoes for select to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));
create policy "financeiro lê só Sim" on public.participacoes for select to authenticated
  using (public.has_role(auth.uid(), 'financeiro') and resposta = 'sim');
create policy "coord/direção editam participações" on public.participacoes for all to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));

-- cobrancas: Coordenação não lê nem edita (usa status_pagamento())
create policy "financeiro/direção leem cobranças" on public.cobrancas for select to authenticated
  using (public.has_role(auth.uid(), 'financeiro') or public.has_role(auth.uid(), 'direcao'));
create policy "financeiro/direção editam cobranças" on public.cobrancas for all to authenticated
  using (public.has_role(auth.uid(), 'financeiro') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'financeiro') or public.has_role(auth.uid(), 'direcao'));

-- custos / parâmetros: só Direção
create policy "direção custos" on public.custos_passeio for all to authenticated
  using (public.has_role(auth.uid(), 'direcao')) with check (public.has_role(auth.uid(), 'direcao'));
create policy "direção parâmetros" on public.parametros_precificacao for all to authenticated
  using (public.has_role(auth.uid(), 'direcao')) with check (public.has_role(auth.uid(), 'direcao'));

-- comunicados
create policy "staff lê comunicados" on public.comunicados for select to authenticated using (public.is_staff(auth.uid()));
create policy "coord/direção editam comunicados" on public.comunicados for all to authenticated
  using (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'))
  with check (public.has_role(auth.uid(), 'coordenacao') or public.has_role(auth.uid(), 'direcao'));
create policy "financeiro edita textos de cobrança" on public.comunicados for update to authenticated
  using (public.has_role(auth.uid(), 'financeiro') and publico in ('sim', 'emitidos_nao_pagos', 'vencidos'))
  with check (public.has_role(auth.uid(), 'financeiro') and publico in ('sim', 'emitidos_nao_pagos', 'vencidos'));

-- audit_log: só leitura pela Direção (inserção via trigger security definer)
create policy "direção lê auditoria" on public.audit_log for select to authenticated using (public.has_role(auth.uid(), 'direcao'));

-- ============================================================
-- Configurações padrão
-- ============================================================
insert into public.configuracoes (chave, valor) values
  ('escola', '{"nome": "Colégio Nova Meta", "cor_primaria": "#fff200", "cor_secundaria": "#242021"}'),
  ('semaforo', '{"faixa_amarela": 15}')
on conflict (chave) do nothing;
