-- Instalação completa do Sistema de Uniformes (estrutura + catálogo inicial).
-- Cole tudo no SQL Editor do Supabase e clique em Run. Rodar uma única vez num projeto novo.

-- Sistema de Uniformes — Colégio Nova Meta
-- Esquema, papéis (profiles + user_roles + has_role, igual ao sistema de passeios), RLS,
-- numeração, auditoria (eventos) e estoque calculado.
-- Regra central: estoque NÃO é gravado. É derivado de entregas + ajustes − itens entregues/separados (view v_estoque).

create extension if not exists pgcrypto;

-- ============================================================
-- Tipos
-- ============================================================
create type public.app_role as enum ('vendedor', 'direcao');
create type public.grade as enum ('g1', 'g2', 'g3', 'g4', 'un');
create type public.canal_venda as enum ('Secretaria', 'Ligação', 'WhatsApp', 'Layers');
create type public.forma_pagamento as enum ('PIX', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito', 'Boleto', 'Agenda digital', 'Transferência');
create type public.tipo_item as enum ('pronta', 'encomenda');
create type public.status_item as enum ('entregue', 'aguardando', 'separado', 'cancelado');
-- Gravado só o que o usuário decide; "parcial", "recebido" e "encerrado" são derivados (v_pedidos_status).
create type public.status_pedido as enum ('rascunho', 'enviado', 'cancelado');
create type public.tipo_lancamento as enum ('fornecedor', 'despesa');

-- ============================================================
-- Perfis e papéis (papel NUNCA no profile) — mesmo controle do sistema de passeios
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

-- Atalhos usados nas políticas
create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public
as $$ select public.is_staff(auth.uid()) $$;

create or replace function public.eh_direcao() returns boolean
language sql stable security definer set search_path = public
as $$ select public.has_role(auth.uid(), 'direcao') $$;

-- Novo usuário → profile. O primeiro usuário do sistema vira Direção (bootstrap);
-- convidados recebem o papel escolhido no convite (raw_user_meta_data.papel).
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

-- Só a Direção ativa/desativa; cada um edita só o próprio nome.
create or replace function public.guarda_profiles()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.ativo is distinct from old.ativo and not public.eh_direcao() and auth.uid() is not null then
    raise exception 'Só a Direção ativa ou desativa usuários.';
  end if;
  if new.email is distinct from old.email and not public.eh_direcao() and auth.uid() is not null then
    new.email := old.email;
  end if;
  return new;
end;
$$;
create trigger guarda_profiles before update on public.profiles
  for each row execute function public.guarda_profiles();

-- ============================================================
-- Carimbo (criado_por / atualizado_por) e registro de eventos
-- ============================================================
create or replace function public.carimbo()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(new.criado_por, auth.uid());
    new.criado_em := coalesce(new.criado_em, now());
  else
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
  end if;
  new.atualizado_por := auth.uid();
  new.atualizado_em := now();
  return new;
end;
$$;

create table public.eventos (
  id bigint generated always as identity primary key,
  entidade text not null,
  registro_id text not null,
  ref_id text,                      -- registro "pai": venda (itens/pagamentos), pedido (itens/entregas), ajuste ou o próprio
  acao text not null,               -- insert | update | delete
  usuario_id uuid default auth.uid(),
  em timestamptz not null default now(),
  mudancas jsonb                    -- insert/delete: a linha; update: só o que mudou {campo: [antes, depois]}
);
create index eventos_ref_idx on public.eventos (ref_id, em desc);
create index eventos_em_idx on public.eventos (em desc);

create or replace function public.registrar_evento()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(d, a);
  diff jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, jsonb_build_array(a->k, d->k)) into diff
    from jsonb_object_keys(d) k
    where k not in ('atualizado_em', 'atualizado_por') and (a->k) is distinct from (d->k);
    if diff is null then return new; end if;
  else
    diff := r - 'criado_por' - 'criado_em' - 'atualizado_por' - 'atualizado_em';
  end if;
  insert into public.eventos (entidade, registro_id, ref_id, acao, mudancas)
  values (tg_table_name, coalesce(r->>'id', ''),
          coalesce(r->>'venda_id', r->>'pedido_id', r->>'ajuste_id', r->>'user_id', r->>'id'),
          lower(tg_op), diff);
  return coalesce(new, old);
end;
$$;

-- ============================================================
-- Configuração (linha única)
-- ============================================================
create table public.config (
  id int primary key default 1 check (id = 1),
  escola_nome text not null default 'Colégio Nova Meta',
  escola_cnpj text not null default '',
  escola_endereco text not null default '',
  escola_telefone text not null default '',
  escola_email text not null default '',
  estoque_minimo_padrao int not null default 3 check (estoque_minimo_padrao >= 0),
  prazo_encomenda_dias int not null default 15 check (prazo_encomenda_dias > 0),
  alerta_retirada_dias int not null default 7 check (alerta_retirada_dias > 0),
  cobertura_dias int not null default 30 check (cobertura_dias > 0),
  rodape_recibo text not null default '',
  -- a4 = folha A4 com duas vias; 80mm/58mm = cupom para impressora térmica (maquininha de cartão)
  formato_recibo text not null default 'a4' check (formato_recibo in ('a4', '80mm', '58mm')),
  cupom_duas_vias boolean not null default false,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
insert into public.config (id) values (1);

-- ============================================================
-- Cadastros
-- ============================================================
create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  serie text not null default '',
  turma text not null default '',
  matricula text unique,
  responsavel text not null default '',
  telefone text not null default '',
  email text not null default '',
  ativo boolean not null default true,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index alunos_nome_idx on public.alunos (lower(nome));

create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  contato text not null default '',
  email text not null default '',
  telefone text not null default '',
  prazo_medio_dias int not null default 20 check (prazo_medio_dias >= 0),
  obs text not null default '',
  ativo boolean not null default true,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  categoria text not null default '',
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  estoque_minimo int check (estoque_minimo >= 0),   -- nulo = config.estoque_minimo_padrao
  ativo boolean not null default true,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);

create table public.produto_precos (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos(id) on delete cascade,
  grade public.grade not null,
  preco_venda numeric(10,2) not null check (preco_venda > 0),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz,
  unique (produto_id, grade)
);

-- Custo do produto em componentes (ex.: confecção + bordado), por grade. Custo total = soma dos componentes.
-- fornecedor_id nulo = fornecedor do produto (é o custo que entra no pedido a ele).
create table public.produto_custos (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos(id) on delete cascade,
  componente text not null,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  grade public.grade not null,
  valor numeric(10,2) not null check (valor >= 0),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz,
  unique (produto_id, componente, grade)
);
create index produto_custos_produto_idx on public.produto_custos (produto_id);

-- Tamanho → grade (validações e views)
create or replace function public.grade_de(_tamanho text)
returns public.grade
language sql immutable
as $$
  select case
    when _tamanho in ('2','4','6','8') then 'g1'::public.grade
    when _tamanho in ('10','12','14','16') then 'g2'::public.grade
    when _tamanho in ('P','M','G') then 'g3'::public.grade
    when _tamanho in ('GG','EG') then 'g4'::public.grade
    when _tamanho = 'UN' then 'un'::public.grade
  end
$$;

-- ============================================================
-- Vendas
-- ============================================================
create sequence public.venda_numero_seq;

create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.venda_numero_seq'),
  data timestamptz not null default now(),
  aluno_id uuid references public.alunos(id) on delete set null,
  -- snapshot do aluno no momento da venda (o recibo não muda se o cadastro mudar)
  aluno_nome text not null default '',
  aluno_serie text not null default '',
  aluno_turma text not null default '',
  aluno_responsavel text not null default '',
  aluno_telefone text not null default '',
  canal public.canal_venda not null default 'Secretaria',
  vendedor_id uuid references public.profiles(id) on delete set null default auth.uid(),
  desconto numeric(10,2) not null default 0 check (desconto >= 0),       -- sempre em R$ (o que vale no total)
  desconto_tipo text not null default 'valor' check (desconto_tipo in ('valor', 'percentual')),
  desconto_percentual numeric(5,2) check (desconto_percentual between 0 and 100), -- quando o desconto foi dado em %
  obs text not null default '',
  cancelada boolean not null default false,
  motivo_cancelamento text,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index vendas_data_idx on public.vendas (data desc);
create index vendas_aluno_idx on public.vendas (aluno_id);

create table public.venda_itens (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete cascade,
  produto_id uuid not null references public.produtos(id),
  nome text not null,
  tamanho text not null check (public.grade_de(tamanho) is not null),
  qtd int not null check (qtd > 0),
  preco_unit numeric(10,2) not null check (preco_unit >= 0),
  custo numeric(10,2),
  tipo public.tipo_item not null,
  status public.status_item not null,
  separado_em timestamptz,
  entregue_em timestamptz,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz,
  check (tipo = 'encomenda' or status in ('entregue', 'cancelado'))
);
create index venda_itens_venda_idx on public.venda_itens (venda_id);
create index venda_itens_sku_idx on public.venda_itens (produto_id, tamanho);

-- separado_em / entregue_em acompanham o status
create or replace function public.datas_item()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'aguardando' then
    new.separado_em := null;
  elsif new.status = 'separado' or (new.status = 'entregue' and new.tipo = 'encomenda') then
    new.separado_em := coalesce(new.separado_em, now());
  end if;
  if new.status = 'entregue' then
    new.entregue_em := coalesce(new.entregue_em, now());
  else
    new.entregue_em := null;
  end if;
  return new;
end;
$$;
create trigger datas_item before insert or update on public.venda_itens
  for each row execute function public.datas_item();

create table public.venda_pagamentos (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas(id) on delete cascade,
  data date not null default (now() at time zone 'America/Sao_Paulo')::date,
  forma public.forma_pagamento not null,
  parcelas int not null default 1 check (parcelas between 1 and 12),
  valor numeric(10,2) not null check (valor > 0),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index venda_pagamentos_venda_idx on public.venda_pagamentos (venda_id);
create index venda_pagamentos_data_idx on public.venda_pagamentos (data);

-- ============================================================
-- Pedidos ao fornecedor e entregas (parciais)
-- ============================================================
create sequence public.pedido_numero_seq;

create table public.pedidos_fornecedor (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.pedido_numero_seq'),  -- exibido PF-0001
  fornecedor_id uuid not null references public.fornecedores(id),
  data_envio date,
  previsao_entrega date,
  status public.status_pedido not null default 'rascunho',
  saldo_encerrado boolean not null default false,
  obs text not null default '',
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);

create table public.pedido_fornecedor_itens (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos_fornecedor(id) on delete cascade,
  produto_id uuid not null references public.produtos(id),
  tamanho text not null check (public.grade_de(tamanho) is not null),
  qtd int not null check (qtd > 0),
  custo_unit numeric(10,2) check (custo_unit >= 0),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index pfi_pedido_idx on public.pedido_fornecedor_itens (pedido_id);

create table public.entregas_fornecedor (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos_fornecedor(id) on delete cascade,
  data date not null default (now() at time zone 'America/Sao_Paulo')::date,
  nota_fiscal text not null default '',
  registrado_por uuid default auth.uid(),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index ef_pedido_idx on public.entregas_fornecedor (pedido_id);

create table public.entrega_fornecedor_itens (
  id uuid primary key default gen_random_uuid(),
  entrega_id uuid not null references public.entregas_fornecedor(id) on delete cascade,
  -- restrict: item que já teve peça recebida não pode sumir do pedido
  pedido_item_id uuid not null references public.pedido_fornecedor_itens(id) on delete restrict,
  qtd int not null check (qtd > 0),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index efi_item_idx on public.entrega_fornecedor_itens (pedido_item_id);

-- ============================================================
-- Ajustes de estoque (contagem, entrada avulsa, devolução, perda...)
-- ============================================================
create table public.ajustes_estoque (
  id uuid primary key default gen_random_uuid(),
  data date not null default (now() at time zone 'America/Sao_Paulo')::date,
  motivo text not null,
  obs text not null default '',
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);

create table public.ajuste_estoque_itens (
  id uuid primary key default gen_random_uuid(),
  ajuste_id uuid not null references public.ajustes_estoque(id) on delete cascade,
  produto_id uuid not null references public.produtos(id),
  tamanho text not null check (public.grade_de(tamanho) is not null),
  delta int not null check (delta <> 0),
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz
);
create index aei_ajuste_idx on public.ajuste_estoque_itens (ajuste_id);

-- ============================================================
-- Financeiro (só direção)
-- ============================================================
create table public.lancamentos_financeiros (
  id uuid primary key default gen_random_uuid(),
  tipo public.tipo_lancamento not null,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  pedido_fornecedor_id uuid references public.pedidos_fornecedor(id) on delete set null,
  descricao text not null default '',
  categoria text not null default '',
  valor numeric(10,2) not null check (valor > 0),
  competencia date not null,
  vencimento date,
  pago boolean not null default false,
  data_pagamento date,
  forma public.forma_pagamento,
  criado_por uuid, criado_em timestamptz, atualizado_por uuid, atualizado_em timestamptz,
  check (not pago or data_pagamento is not null)
);
create index lf_competencia_idx on public.lancamentos_financeiros (competencia);

-- ============================================================
-- Triggers de carimbo e eventos em todas as tabelas de negócio
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array[
    'config','alunos','fornecedores','produtos','produto_precos','produto_custos',
    'vendas','venda_itens','venda_pagamentos',
    'pedidos_fornecedor','pedido_fornecedor_itens','entregas_fornecedor','entrega_fornecedor_itens',
    'ajustes_estoque','ajuste_estoque_itens','lancamentos_financeiros'
  ] loop
    execute format('create trigger carimbo before insert or update on public.%I for each row execute function public.carimbo()', t);
    execute format('create trigger evento after insert or update or delete on public.%I for each row execute function public.registrar_evento()', t);
  end loop;
end $$;
create trigger evento after insert or update or delete on public.profiles for each row execute function public.registrar_evento();
create trigger evento after insert or update or delete on public.user_roles for each row execute function public.registrar_evento();

-- ============================================================
-- Views derivadas (security_invoker: respeitam a RLS de quem consulta)
-- ============================================================
create view public.v_pedido_itens with (security_invoker = true) as
select i.*,
       coalesce(r.recebido, 0)::int as recebido,
       greatest(i.qtd - coalesce(r.recebido, 0), 0)::int as falta
from public.pedido_fornecedor_itens i
left join lateral (select sum(e.qtd) as recebido from public.entrega_fornecedor_itens e where e.pedido_item_id = i.id) r on true;

-- Status derivado: rascunho, enviado, parcial, recebido, encerrado, cancelado
create view public.v_pedidos_status with (security_invoker = true) as
select p.*,
       coalesce(t.pedido, 0) as pecas_pedidas,
       coalesce(t.recebido, 0) as pecas_recebidas,
       coalesce(t.falta, 0) as pecas_faltando,
       case
         when p.status = 'cancelado' then 'cancelado'
         when p.status = 'rascunho' then 'rascunho'
         when coalesce(t.pedido, 0) > 0 and t.falta = 0 then 'recebido'
         when p.saldo_encerrado then 'encerrado'
         when coalesce(t.recebido, 0) > 0 then 'parcial'
         else 'enviado'
       end as status_derivado
from public.pedidos_fornecedor p
left join lateral (
  select sum(qtd)::int as pedido, sum(least(recebido, qtd))::int as recebido, sum(falta)::int as falta
  from public.v_pedido_itens where pedido_id = p.id
) t on true;

-- Estoque por produto × tamanho
--   livre = entregas + ajustes − itens (entregue | separado) de vendas não canceladas
--   a_caminho = falta dos pedidos enviado/parcial; encomendas = itens aguardando; separados = reservados
create view public.v_estoque with (security_invoker = true) as
with mov as (
  select i.produto_id, i.tamanho, e.qtd as entrada, 0 as ajuste, 0 as saida, 0 as separado, 0 as aguardando, 0 as a_caminho
  from public.entrega_fornecedor_itens e join public.pedido_fornecedor_itens i on i.id = e.pedido_item_id
  union all
  select produto_id, tamanho, 0, delta, 0, 0, 0, 0 from public.ajuste_estoque_itens
  union all
  select vi.produto_id, vi.tamanho, 0, 0,
         case when vi.status in ('entregue', 'separado') then vi.qtd else 0 end,
         case when vi.status = 'separado' then vi.qtd else 0 end,
         case when vi.status = 'aguardando' then vi.qtd else 0 end,
         0
  from public.venda_itens vi join public.vendas v on v.id = vi.venda_id
  where not v.cancelada
  union all
  select pi.produto_id, pi.tamanho, 0, 0, 0, 0, 0, pi.falta
  from public.v_pedido_itens pi join public.v_pedidos_status ps on ps.id = pi.pedido_id
  where ps.status_derivado in ('enviado', 'parcial')
)
select produto_id, tamanho,
       sum(entrada)::int as entradas,
       sum(ajuste)::int as ajustes,
       sum(saida)::int as saidas,
       (sum(entrada) + sum(ajuste) - sum(saida))::int as livre,
       sum(separado)::int as separados,
       sum(aguardando)::int as encomendas,
       sum(a_caminho)::int as a_caminho
from mov
group by produto_id, tamanho;

-- ============================================================
-- Operações atômicas (RPC). security invoker: vale a RLS de quem chama.
-- ============================================================

-- Separa (FIFO) as encomendas 'aguardando' que o estoque livre cobre. Retorna os itens separados.
create or replace function public.alocar_encomendas()
returns setof uuid
language plpgsql security invoker set search_path = public
as $$
declare
  r record;
  disp int;
begin
  if not public.eh_equipe() then raise exception 'Sem acesso.'; end if;
  perform pg_advisory_xact_lock(hashtext('uniformes_alocar'));
  for r in
    select vi.id, vi.produto_id, vi.tamanho, vi.qtd
    from public.venda_itens vi join public.vendas v on v.id = vi.venda_id
    where vi.tipo = 'encomenda' and vi.status = 'aguardando' and not v.cancelada
    order by v.data, v.numero, vi.criado_em
  loop
    select livre into disp from public.v_estoque where produto_id = r.produto_id and tamanho = r.tamanho;
    if coalesce(disp, 0) >= r.qtd then
      update public.venda_itens set status = 'separado' where id = r.id;
      return next r.id;
    end if;
  end loop;
end;
$$;

-- Cria ou edita uma venda inteira (cabeçalho + itens + pagamentos). Itens/pagamentos ausentes são removidos.
create or replace function public.salvar_venda(_venda jsonb, _itens jsonb, _pagamentos jsonb)
returns public.vendas
language plpgsql security invoker set search_path = public
as $$
declare
  v public.vendas;
  atual public.vendas;
begin
  if not public.eh_equipe() then raise exception 'Sem acesso.'; end if;
  select * into atual from public.vendas where id = nullif(_venda->>'id', '')::uuid;
  if found then
    v := jsonb_populate_record(atual, _venda - 'id' - 'numero' - 'criado_por' - 'criado_em' - 'vendedor_id');
    update public.vendas set
      data = v.data, aluno_id = v.aluno_id, aluno_nome = v.aluno_nome, aluno_serie = v.aluno_serie,
      aluno_turma = v.aluno_turma, aluno_responsavel = v.aluno_responsavel, aluno_telefone = v.aluno_telefone,
      canal = v.canal, desconto = v.desconto, desconto_tipo = v.desconto_tipo, desconto_percentual = v.desconto_percentual, obs = v.obs, cancelada = v.cancelada, motivo_cancelamento = v.motivo_cancelamento
    where id = atual.id returning * into v;
  else
    v := jsonb_populate_record(null::public.vendas,
      jsonb_build_object('id', gen_random_uuid(), 'numero', nextval('public.venda_numero_seq'), 'data', now(),
        'vendedor_id', auth.uid(), 'canal', 'Secretaria', 'desconto', 0, 'desconto_tipo', 'valor', 'obs', '', 'cancelada', false,
        'aluno_nome', '', 'aluno_serie', '', 'aluno_turma', '', 'aluno_responsavel', '', 'aluno_telefone', '')
      || jsonb_strip_nulls(_venda - 'numero' - 'criado_por' - 'criado_em'));
    insert into public.vendas select v.* returning * into v;
  end if;

  delete from public.venda_itens where venda_id = v.id
    and id not in (select (x->>'id')::uuid from jsonb_array_elements(_itens) x where x->>'id' is not null);
  insert into public.venda_itens (id, venda_id, produto_id, nome, tamanho, qtd, preco_unit, custo, tipo, status, separado_em, entregue_em)
  select coalesce(r.id, gen_random_uuid()), v.id, r.produto_id, r.nome, r.tamanho, r.qtd, r.preco_unit, r.custo, r.tipo, r.status, r.separado_em, r.entregue_em
  from jsonb_populate_recordset(null::public.venda_itens, _itens) r
  on conflict (id) do update set
    produto_id = excluded.produto_id, nome = excluded.nome, tamanho = excluded.tamanho, qtd = excluded.qtd,
    preco_unit = excluded.preco_unit, custo = excluded.custo, tipo = excluded.tipo, status = excluded.status,
    separado_em = excluded.separado_em, entregue_em = excluded.entregue_em
  where venda_itens.venda_id = v.id;

  delete from public.venda_pagamentos where venda_id = v.id
    and id not in (select (x->>'id')::uuid from jsonb_array_elements(_pagamentos) x where x->>'id' is not null);
  insert into public.venda_pagamentos (id, venda_id, data, forma, parcelas, valor)
  select coalesce(r.id, gen_random_uuid()), v.id, coalesce(r.data, (now() at time zone 'America/Sao_Paulo')::date), r.forma, coalesce(r.parcelas, 1), r.valor
  from jsonb_populate_recordset(null::public.venda_pagamentos, _pagamentos) r
  on conflict (id) do update set data = excluded.data, forma = excluded.forma, parcelas = excluded.parcelas, valor = excluded.valor
  where venda_pagamentos.venda_id = v.id;

  return v;
end;
$$;

-- Cria ou edita um pedido ao fornecedor com os itens. Item já recebido não pode sair nem ficar menor que o recebido.
create or replace function public.salvar_pedido(_pedido jsonb, _itens jsonb)
returns public.pedidos_fornecedor
language plpgsql security invoker set search_path = public
as $$
declare
  p public.pedidos_fornecedor;
  atual public.pedidos_fornecedor;
  falha text;
begin
  if not public.eh_direcao() then raise exception 'Somente a direção faz compras e registra chegada de pedidos.'; end if;
  select * into atual from public.pedidos_fornecedor where id = nullif(_pedido->>'id', '')::uuid;
  if found then
    p := jsonb_populate_record(atual, _pedido - 'id' - 'numero' - 'criado_por' - 'criado_em');
    update public.pedidos_fornecedor set fornecedor_id = p.fornecedor_id, data_envio = p.data_envio,
      previsao_entrega = p.previsao_entrega, status = p.status, saldo_encerrado = p.saldo_encerrado, obs = p.obs
    where id = atual.id returning * into p;
  else
    p := jsonb_populate_record(null::public.pedidos_fornecedor,
      jsonb_build_object('id', gen_random_uuid(), 'numero', nextval('public.pedido_numero_seq'), 'status', 'rascunho',
        'saldo_encerrado', false, 'obs', '') || jsonb_strip_nulls(_pedido - 'numero' - 'criado_por' - 'criado_em'));
    insert into public.pedidos_fornecedor select p.* returning * into p;
  end if;

  select format('%s tam. %s já teve %s peça(s) recebida(s); a quantidade não pode ser menor.', pr.nome, vi.tamanho, vi.recebido)
    into falha
  from public.v_pedido_itens vi join public.produtos pr on pr.id = vi.produto_id
  left join jsonb_populate_recordset(null::public.pedido_fornecedor_itens, _itens) n on n.id = vi.id
  where vi.pedido_id = p.id and vi.recebido > 0 and coalesce(n.qtd, 0) < vi.recebido
  limit 1;
  if falha is not null then raise exception '%', falha; end if;

  delete from public.pedido_fornecedor_itens where pedido_id = p.id
    and id not in (select (x->>'id')::uuid from jsonb_array_elements(_itens) x where x->>'id' is not null);
  insert into public.pedido_fornecedor_itens (id, pedido_id, produto_id, tamanho, qtd, custo_unit)
  select coalesce(r.id, gen_random_uuid()), p.id, r.produto_id, r.tamanho, r.qtd, r.custo_unit
  from jsonb_populate_recordset(null::public.pedido_fornecedor_itens, _itens) r
  on conflict (id) do update set produto_id = excluded.produto_id, tamanho = excluded.tamanho, qtd = excluded.qtd, custo_unit = excluded.custo_unit
  where pedido_fornecedor_itens.pedido_id = p.id;
  return p;
end;
$$;

-- Registra o que chegou de um pedido (entrega parcial ou total) e separa as encomendas. Retorna os itens de venda separados.
create or replace function public.registrar_entrega(_pedido_id uuid, _data date, _nota_fiscal text, _itens jsonb)
returns setof uuid
language plpgsql security invoker set search_path = public
as $$
declare
  e uuid;
begin
  if not public.eh_direcao() then raise exception 'Somente a direção faz compras e registra chegada de pedidos.'; end if;
  insert into public.entregas_fornecedor (pedido_id, data, nota_fiscal)
  values (_pedido_id, coalesce(_data, (now() at time zone 'America/Sao_Paulo')::date), coalesce(_nota_fiscal, ''))
  returning id into e;
  insert into public.entrega_fornecedor_itens (entrega_id, pedido_item_id, qtd)
  select e, r.pedido_item_id, r.qtd
  from jsonb_populate_recordset(null::public.entrega_fornecedor_itens, _itens) r
  join public.pedido_fornecedor_itens i on i.id = r.pedido_item_id and i.pedido_id = _pedido_id
  where r.qtd > 0;
  if not found then raise exception 'Informe quantas peças chegaram em pelo menos um item.'; end if;
  return query select * from public.alocar_encomendas();
end;
$$;

-- Ajuste de estoque (contagem, entrada avulsa, perda...). Entradas separam encomendas. Retorna os itens de venda separados.
create or replace function public.registrar_ajuste(_data date, _motivo text, _obs text, _itens jsonb)
returns setof uuid
language plpgsql security invoker set search_path = public
as $$
declare
  a uuid;
begin
  if not public.eh_equipe() then raise exception 'Sem acesso.'; end if;
  if _motivo = 'Contagem de inventário' and not public.eh_direcao() then
    raise exception 'Somente a direção faz a contagem de estoque.';
  end if;
  insert into public.ajustes_estoque (data, motivo, obs)
  values (coalesce(_data, (now() at time zone 'America/Sao_Paulo')::date), _motivo, coalesce(_obs, ''))
  returning id into a;
  insert into public.ajuste_estoque_itens (ajuste_id, produto_id, tamanho, delta)
  select a, r.produto_id, r.tamanho, r.delta
  from jsonb_populate_recordset(null::public.ajuste_estoque_itens, _itens) r where r.delta <> 0;
  if not found then raise exception 'Nenhuma diferença para gravar.'; end if;
  if exists (select 1 from public.ajuste_estoque_itens where ajuste_id = a and delta > 0) then
    return query select * from public.alocar_encomendas();
  end if;
end;
$$;

-- ============================================================
-- RLS
-- ============================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.eventos enable row level security;
alter table public.config enable row level security;
alter table public.alunos enable row level security;
alter table public.fornecedores enable row level security;
alter table public.produtos enable row level security;
alter table public.produto_precos enable row level security;
alter table public.produto_custos enable row level security;
alter table public.vendas enable row level security;
alter table public.venda_itens enable row level security;
alter table public.venda_pagamentos enable row level security;
alter table public.pedidos_fornecedor enable row level security;
alter table public.pedido_fornecedor_itens enable row level security;
alter table public.entregas_fornecedor enable row level security;
alter table public.entrega_fornecedor_itens enable row level security;
alter table public.ajustes_estoque enable row level security;
alter table public.ajuste_estoque_itens enable row level security;
alter table public.lancamentos_financeiros enable row level security;

-- Perfis e papéis (igual ao sistema de passeios)
create policy "staff lê perfis" on public.profiles for select to authenticated using (public.is_staff(auth.uid()) or id = auth.uid());
create policy "usuário edita o próprio nome" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "direção gerencia perfis" on public.profiles for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy "lê os próprios papéis" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.eh_direcao());
create policy "direção gerencia papéis" on public.user_roles for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());

-- Eventos: equipe lê (menos financeiro e papéis); gravação só pelos triggers
create policy eventos_ler on public.eventos for select to authenticated
  using (public.eh_direcao() or (public.eh_equipe() and entidade not in ('lancamentos_financeiros', 'user_roles')));

-- Cadastros mestres: equipe lê; só a direção altera
create policy config_ler on public.config for select to authenticated using (public.eh_equipe());
create policy config_direcao on public.config for update to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy fornecedores_ler on public.fornecedores for select to authenticated using (public.eh_equipe());
create policy fornecedores_direcao on public.fornecedores for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy produtos_ler on public.produtos for select to authenticated using (public.eh_equipe());
create policy produtos_direcao on public.produtos for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy produto_precos_ler on public.produto_precos for select to authenticated using (public.eh_equipe());
create policy produto_precos_direcao on public.produto_precos for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy produto_custos_ler on public.produto_custos for select to authenticated using (public.eh_equipe());
create policy produto_custos_direcao on public.produto_custos for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());

-- Alunos: equipe cadastra, importa e edita; exclusão só direção (prefira ativo = false)
create policy alunos_ler on public.alunos for select to authenticated using (public.eh_equipe());
create policy alunos_inserir on public.alunos for insert to authenticated with check (public.eh_equipe());
create policy alunos_editar on public.alunos for update to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
create policy alunos_excluir on public.alunos for delete to authenticated using (public.eh_direcao());

-- Vendas: equipe cria e edita tudo (histórico editável); venda é cancelada, não excluída
create policy vendas_ler on public.vendas for select to authenticated using (public.eh_equipe());
create policy vendas_inserir on public.vendas for insert to authenticated with check (public.eh_equipe());
create policy vendas_editar on public.vendas for update to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
create policy vendas_excluir on public.vendas for delete to authenticated using (public.eh_direcao());
create policy venda_itens_equipe on public.venda_itens for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
create policy venda_pagamentos_equipe on public.venda_pagamentos for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());

-- Compras e chegada de pedidos: equipe lê (estoque "a caminho"); só a direção grava
create policy pedidos_ler on public.pedidos_fornecedor for select to authenticated using (public.eh_equipe());
create policy pedidos_direcao on public.pedidos_fornecedor for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy pedido_itens_ler on public.pedido_fornecedor_itens for select to authenticated using (public.eh_equipe());
create policy pedido_itens_direcao on public.pedido_fornecedor_itens for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy entregas_ler on public.entregas_fornecedor for select to authenticated using (public.eh_equipe());
create policy entregas_direcao on public.entregas_fornecedor for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());
create policy entrega_itens_ler on public.entrega_fornecedor_itens for select to authenticated using (public.eh_equipe());
create policy entrega_itens_direcao on public.entrega_fornecedor_itens for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());

-- Ajustes: equipe lança; só direção exclui (desfazer)
create policy ajustes_ler on public.ajustes_estoque for select to authenticated using (public.eh_equipe());
create policy ajustes_inserir on public.ajustes_estoque for insert to authenticated with check (public.eh_equipe());
create policy ajustes_excluir on public.ajustes_estoque for delete to authenticated using (public.eh_direcao());
create policy ajuste_itens_ler on public.ajuste_estoque_itens for select to authenticated using (public.eh_equipe());
create policy ajuste_itens_inserir on public.ajuste_estoque_itens for insert to authenticated with check (public.eh_equipe());
create policy ajuste_itens_excluir on public.ajuste_estoque_itens for delete to authenticated using (public.eh_direcao());

-- Financeiro: exclusivo da direção (leitura e escrita)
create policy financeiro_direcao on public.lancamentos_financeiros for all to authenticated using (public.eh_direcao()) with check (public.eh_direcao());

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

notify pgrst, 'reload schema';

-- Catálogo inicial do Sistema de Uniformes (gerado por scripts/gerar-seed.ts). Pode rodar mais de uma vez.
begin;
insert into public.fornecedores (id, nome, contato, email, telefone, prazo_medio_dias, obs, ativo) values ('f0000000-0000-4000-8000-000000000001', 'Confecções Estrela', '', 'estrela@email.com', '(21) 99999-1111', 20, 'Agasalhos, bermudas, calças, mochila, saia shorts', true) on conflict do nothing;
insert into public.fornecedores (id, nome, contato, email, telefone, prazo_medio_dias, obs, ativo) values ('f0000000-0000-4000-8000-000000000002', 'Têxtil Brasil', '', 'textil@email.com', '(21) 99999-2222', 20, 'Blusão, calças, collants, jaquetas, meia de ballet, tiara', true) on conflict do nothing;
insert into public.fornecedores (id, nome, contato, email, telefone, prazo_medio_dias, obs, ativo) values ('f0000000-0000-4000-8000-000000000003', 'Uniformes São Paulo', '', 'unisp@email.com', '(11) 99999-3333', 20, 'Camisetas, conjuntos e shorts de futebol, meião', true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000001', 'Agasalho Helanca (Calça e Jaqueta)', 'Agasalho', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000002', 'Bermuda Ciclista (Feminino)', 'Bermuda', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000003', 'Bermuda Tactel (Masculino)', 'Bermuda', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000004', 'Blusão Moleton sem Capuz', 'Agasalho', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000005', 'Calça Bailarina Helanca', 'Calça', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000006', 'Calça Flanelada', 'Calça', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000007', 'Calça Helanca', 'Calça', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000008', 'Calça Suplex', 'Calça', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000009', 'Calça Tactel Forrada', 'Calça', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000010', 'Camiseta Curta / Baby Look', 'Camiseta', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000011', 'Camiseta Futebol', 'Esporte', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000012', 'Camiseta Manga Longa', 'Camiseta', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000013', 'Camiseta Regata / Nadador', 'Camiseta', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000014', 'Collant Ballet', 'Ballet', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000015', 'Collant Ginástica', 'Esporte', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000016', 'Conjunto de Futebol', 'Esporte', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000017', 'Jaqueta Flanelada com Capuz', 'Agasalho', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000018', 'Jaqueta Tactel com Capuz', 'Agasalho', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000019', 'Meia de Ballet', 'Ballet', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000020', 'Meião de Futebol', 'Esporte', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000021', 'Mochila Berçário', 'Acessório', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000022', 'Saia Shorts Helanca', 'Bermuda', 'f0000000-0000-4000-8000-000000000001', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000023', 'Shorts Futebol', 'Esporte', 'f0000000-0000-4000-8000-000000000003', null, true) on conflict do nothing;
insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values ('f0000000-0000-4000-9000-000000000024', 'Tiara Ballet', 'Ballet', 'f0000000-0000-4000-8000-000000000002', null, true) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000001', 'f0000000-0000-4000-9000-000000000001', 'g1', 164.5) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-9000-000000000001', 'g2', 200.1) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000003', 'f0000000-0000-4000-9000-000000000001', 'g3', 243.05) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000004', 'f0000000-0000-4000-9000-000000000001', 'g4', 279.7) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000005', 'f0000000-0000-4000-9000-000000000002', 'g1', 76.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000006', 'f0000000-0000-4000-9000-000000000002', 'g2', 80.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000007', 'f0000000-0000-4000-9000-000000000002', 'g3', 92.4) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000008', 'f0000000-0000-4000-9000-000000000002', 'g4', 100.8) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000009', 'f0000000-0000-4000-9000-000000000003', 'g1', 88.2) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000010', 'f0000000-0000-4000-9000-000000000003', 'g2', 93.5) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000011', 'f0000000-0000-4000-9000-000000000003', 'g3', 109.2) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000012', 'f0000000-0000-4000-9000-000000000003', 'g4', 120.75) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000013', 'f0000000-0000-4000-9000-000000000004', 'g1', 125.7) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000014', 'f0000000-0000-4000-9000-000000000004', 'g2', 138.3) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000015', 'f0000000-0000-4000-9000-000000000004', 'g3', 169.7) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000016', 'f0000000-0000-4000-9000-000000000004', 'g4', 201.05) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000017', 'f0000000-0000-4000-9000-000000000005', 'g1', 78.7) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000018', 'f0000000-0000-4000-9000-000000000005', 'g2', 94.45) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000019', 'f0000000-0000-4000-9000-000000000005', 'g3', 110.15) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000020', 'f0000000-0000-4000-9000-000000000005', 'g4', 125.9) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000021', 'f0000000-0000-4000-9000-000000000006', 'g1', 91.45) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000022', 'f0000000-0000-4000-9000-000000000006', 'g2', 111.45) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000023', 'f0000000-0000-4000-9000-000000000006', 'g3', 128.2) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000024', 'f0000000-0000-4000-9000-000000000006', 'g4', 147.05) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000025', 'f0000000-0000-4000-9000-000000000007', 'g1', 79.75) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000026', 'f0000000-0000-4000-9000-000000000007', 'g2', 97.05) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000027', 'f0000000-0000-4000-9000-000000000007', 'g3', 117.55) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000028', 'f0000000-0000-4000-9000-000000000007', 'g4', 134.84) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000029', 'f0000000-0000-4000-9000-000000000008', 'g1', 72.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000030', 'f0000000-0000-4000-9000-000000000008', 'g2', 78.95) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000031', 'f0000000-0000-4000-9000-000000000008', 'g3', 101.05) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000032', 'f0000000-0000-4000-9000-000000000008', 'g4', 105.26) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000033', 'f0000000-0000-4000-9000-000000000009', 'g1', 99.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000034', 'f0000000-0000-4000-9000-000000000009', 'g2', 110.1) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000035', 'f0000000-0000-4000-9000-000000000009', 'g3', 129) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000036', 'f0000000-0000-4000-9000-000000000009', 'g4', 146.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000037', 'f0000000-0000-4000-9000-000000000010', 'g1', 63.95) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000038', 'f0000000-0000-4000-9000-000000000010', 'g2', 74.45) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000039', 'f0000000-0000-4000-9000-000000000010', 'g3', 83.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000040', 'f0000000-0000-4000-9000-000000000010', 'g4', 96.3) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000041', 'f0000000-0000-4000-9000-000000000011', 'g1', 44.5) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000042', 'f0000000-0000-4000-9000-000000000011', 'g2', 52.35) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000043', 'f0000000-0000-4000-9000-000000000011', 'g3', 62.9) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000044', 'f0000000-0000-4000-9000-000000000012', 'g1', 78.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000045', 'f0000000-0000-4000-9000-000000000012', 'g2', 89.1) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000046', 'f0000000-0000-4000-9000-000000000012', 'g3', 103.8) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000047', 'f0000000-0000-4000-9000-000000000012', 'g4', 110.1) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000048', 'f0000000-0000-4000-9000-000000000013', 'g1', 55.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000049', 'f0000000-0000-4000-9000-000000000013', 'g2', 61.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000050', 'f0000000-0000-4000-9000-000000000013', 'g3', 72.3) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000051', 'f0000000-0000-4000-9000-000000000013', 'g4', 81.8) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000052', 'f0000000-0000-4000-9000-000000000014', 'g1', 117.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000053', 'f0000000-0000-4000-9000-000000000014', 'g2', 117.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000054', 'f0000000-0000-4000-9000-000000000014', 'g3', 123.76) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000055', 'f0000000-0000-4000-9000-000000000015', 'g1', 86.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000056', 'f0000000-0000-4000-9000-000000000015', 'g2', 94.5) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000057', 'f0000000-0000-4000-9000-000000000015', 'g3', 102.8) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000058', 'f0000000-0000-4000-9000-000000000016', 'g1', 87) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000059', 'f0000000-0000-4000-9000-000000000016', 'g2', 102.7) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000060', 'f0000000-0000-4000-9000-000000000016', 'g3', 124.8) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000061', 'f0000000-0000-4000-9000-000000000017', 'g1', 128.9) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000062', 'f0000000-0000-4000-9000-000000000017', 'g2', 143.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000063', 'f0000000-0000-4000-9000-000000000017', 'g3', 164.5) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000064', 'f0000000-0000-4000-9000-000000000017', 'g4', 183.3) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000065', 'f0000000-0000-4000-9000-000000000018', 'g1', 137.21) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000066', 'f0000000-0000-4000-9000-000000000018', 'g2', 152.9) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000067', 'f0000000-0000-4000-9000-000000000018', 'g3', 173.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000068', 'f0000000-0000-4000-9000-000000000018', 'g4', 227.2) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000069', 'f0000000-0000-4000-9000-000000000019', 'g1', 26.35) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000070', 'f0000000-0000-4000-9000-000000000019', 'g2', 26.35) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000071', 'f0000000-0000-4000-9000-000000000019', 'g3', 26.35) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000072', 'f0000000-0000-4000-9000-000000000019', 'g4', 26.35) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000073', 'f0000000-0000-4000-9000-000000000020', 'g1', 31.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000074', 'f0000000-0000-4000-9000-000000000020', 'g2', 31.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000075', 'f0000000-0000-4000-9000-000000000020', 'g3', 31.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000076', 'f0000000-0000-4000-9000-000000000020', 'g4', 31.6) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000077', 'f0000000-0000-4000-9000-000000000021', 'un', 148) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000078', 'f0000000-0000-4000-9000-000000000022', 'g1', 81.85) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000079', 'f0000000-0000-4000-9000-000000000022', 'g2', 98.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000080', 'f0000000-0000-4000-9000-000000000022', 'g3', 112.3) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000081', 'f0000000-0000-4000-9000-000000000023', 'g1', 42.5) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000082', 'f0000000-0000-4000-9000-000000000023', 'g2', 50.35) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000083', 'f0000000-0000-4000-9000-000000000023', 'g3', 61.9) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000084', 'f0000000-0000-4000-9000-000000000024', 'g1', 12.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000085', 'f0000000-0000-4000-9000-000000000024', 'g2', 12.65) on conflict do nothing;
insert into public.produto_precos (id, produto_id, grade, preco_venda) values ('f0000000-0000-4000-a000-000000000086', 'f0000000-0000-4000-9000-000000000024', 'g3', 12.65) on conflict do nothing;
commit;
