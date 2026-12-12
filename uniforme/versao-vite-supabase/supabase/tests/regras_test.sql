-- Testes de RLS e regras de estoque num Postgres puro:
-- psql -d teste -f supabase/tests/auth_stub.sql -f supabase/migrations/20261012000001_schema.sql -f supabase/tests/regras_test.sql
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALHOU: %', msg; end if; raise notice 'ok: %', msg; end $$;

insert into auth.users(id,email,raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000d','dir@x','{"nome":"Direção"}'),
  ('00000000-0000-0000-0000-00000000000e','ven@x','{"nome":"Vendedor","papel":"vendedor"}');
select pg_temp.ok((select count(*) from user_roles where role='direcao') = 1, 'primeiro usuário vira direção');
select pg_temp.ok(exists(select 1 from user_roles where role='vendedor'), 'convidado recebe papel do convite');

set role authenticated;
-- direção
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
insert into fornecedores(id,nome) values ('10000000-0000-0000-0000-000000000001','Estrela');
insert into produtos(id,nome,categoria,fornecedor_id) values ('20000000-0000-0000-0000-000000000001','Camiseta','Camiseta','10000000-0000-0000-0000-000000000001');
insert into produto_precos(produto_id,grade,preco_venda) values ('20000000-0000-0000-0000-000000000001','g3',50);
insert into produto_custos(produto_id,componente,grade,valor) values ('20000000-0000-0000-0000-000000000001','Confecção','g3',20),('20000000-0000-0000-0000-000000000001','Bordado','g3',5);
insert into lancamentos_financeiros(tipo,valor,competencia) values ('despesa',10,current_date);
select pg_temp.ok((select numero from salvar_pedido('{"id":"30000000-0000-0000-0000-000000000001","fornecedor_id":"10000000-0000-0000-0000-000000000001","status":"enviado"}',
  '[{"id":"40000000-0000-0000-0000-000000000001","produto_id":"20000000-0000-0000-0000-000000000001","tamanho":"P","qtd":5}]')) = 1, 'pedido PF-0001');

-- vendedor
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000e',false);
select pg_temp.ok((select count(*) from lancamentos_financeiros) = 0, 'vendedor não lê financeiro');
do $$ begin
  begin update produtos set ativo=false; exception when others then null; end;
end $$;
select pg_temp.ok((select ativo from produtos), 'vendedor não altera produto');
do $$ begin
  begin insert into user_roles(user_id,role) values ('00000000-0000-0000-0000-00000000000e','direcao'); raise exception 'X'; exception when others then if sqlerrm='X' then raise exception 'vendedor se promoveu'; end if; end;
end $$;

select (salvar_venda(jsonb_build_object('id','50000000-0000-0000-0000-000000000001','aluno_nome','Ana','canal','Layers','data',(now()-interval '2 day')::text),
  '[{"produto_id":"20000000-0000-0000-0000-000000000001","nome":"Camiseta","tamanho":"P","qtd":2,"preco_unit":50,"tipo":"encomenda","status":"aguardando"}]',
  '[{"forma":"PIX","valor":30}]')).numero as n1 \gset
select (salvar_venda(jsonb_build_object('id','50000000-0000-0000-0000-000000000002','aluno_nome','Bia','data',(now()-interval '1 day')::text),
  '[{"produto_id":"20000000-0000-0000-0000-000000000001","nome":"Camiseta","tamanho":"P","qtd":2,"preco_unit":50,"tipo":"encomenda","status":"aguardando"}]',
  '[]')).numero as n2 \gset
select pg_temp.ok(:n1 = 1 and :n2 = 2, 'numeração sequencial de vendas');
select pg_temp.ok((select sum(valor) from produto_custos) = 25, 'vendedor lê custos por componente');
do $$ begin
  begin insert into produto_custos(produto_id,componente,grade,valor) values ('20000000-0000-0000-0000-000000000001','X','g3',1); raise exception 'X'; exception when others then if sqlerrm='X' then raise exception 'vendedor alterou custo'; end if; end;
end $$;
select salvar_venda('{"id":"50000000-0000-0000-0000-000000000009","aluno_nome":"Cris","desconto":5,"desconto_tipo":"percentual","desconto_percentual":10}',
  '[{"produto_id":"20000000-0000-0000-0000-000000000001","nome":"Camiseta","tamanho":"P","qtd":1,"preco_unit":50,"tipo":"encomenda","status":"cancelado"}]', '[]');
select pg_temp.ok((select desconto_tipo = 'percentual' and desconto_percentual = 10 and desconto = 5 from vendas where aluno_nome='Cris'), 'desconto em % gravado');
select salvar_venda('{"id":"50000000-0000-0000-0000-000000000009","cancelada":true}', '[]', '[]');
select pg_temp.ok((select canal::text from vendas where numero=1) = 'Layers', 'canal Layers');


do $$ begin
  perform registrar_entrega('30000000-0000-0000-0000-000000000001', null, '', '[{"pedido_item_id":"40000000-0000-0000-0000-000000000001","qtd":1}]');
  raise exception 'X';
exception when others then if sqlerrm='X' then raise exception 'vendedor registrou chegada'; end if; raise notice 'ok: %', sqlerrm; end $$;
do $$ begin
  perform registrar_ajuste(null, 'Contagem de inventário', '', '[{"produto_id":"20000000-0000-0000-0000-000000000001","tamanho":"P","delta":1}]');
  raise exception 'X';
exception when others then if sqlerrm='X' then raise exception 'vendedor fez contagem'; end if; raise notice 'ok: %', sqlerrm; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
-- chegam 3 de 5: separa a encomenda mais antiga (Ana, 2 peças), sobra 1 livre, Bia continua aguardando
select pg_temp.ok((select count(*) from registrar_entrega('30000000-0000-0000-0000-000000000001', null, 'NF 1',
  '[{"pedido_item_id":"40000000-0000-0000-0000-000000000001","qtd":3}]')) = 1, 'FIFO separa só a venda mais antiga');
select pg_temp.ok((select status::text from venda_itens vi join vendas v on v.id=vi.venda_id where v.aluno_nome='Ana') = 'separado', 'Ana separada');
select pg_temp.ok((select status::text from venda_itens vi join vendas v on v.id=vi.venda_id where v.aluno_nome='Bia') = 'aguardando', 'Bia aguardando');
select pg_temp.ok((select status_derivado from v_pedidos_status) = 'parcial', 'pedido com entrega parcial');
select pg_temp.ok((select livre = 1 and separados = 2 and encomendas = 2 and a_caminho = 2 from v_estoque), 'estoque livre 1, a caminho 2');
-- pedido não pode reduzir item abaixo do recebido
do $$ begin
  perform salvar_pedido('{"id":"30000000-0000-0000-0000-000000000001"}', '[{"id":"40000000-0000-0000-0000-000000000001","produto_id":"20000000-0000-0000-0000-000000000001","tamanho":"P","qtd":2}]');
  raise exception 'X';
exception when others then if sqlerrm='X' then raise exception 'reduziu abaixo do recebido'; end if; raise notice 'ok: %', sqlerrm; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000e',false);
-- entrada avulsa de 1 peça separa Bia
select pg_temp.ok((select count(*) from registrar_ajuste(null, 'Entrada avulsa (sem pedido)', '', '[{"produto_id":"20000000-0000-0000-0000-000000000001","tamanho":"P","delta":1}]')) = 1, 'ajuste de entrada separa encomenda');
select pg_temp.ok((select livre from v_estoque) = 0, 'estoque livre zerado');
-- cancelar venda devolve peças ao estoque
select salvar_venda('{"id":"50000000-0000-0000-0000-000000000002","cancelada":true}',
  (select jsonb_agg(to_jsonb(vi)) from venda_itens vi where venda_id='50000000-0000-0000-0000-000000000002'), '[]');
select pg_temp.ok((select livre from v_estoque) = 2, 'cancelar venda devolve 2 peças');
-- editar pagamentos
select salvar_venda('{"id":"50000000-0000-0000-0000-000000000001"}',
  (select jsonb_agg(to_jsonb(vi)) from venda_itens vi where venda_id='50000000-0000-0000-0000-000000000001'), '[{"forma":"Dinheiro","valor":100}]');
select pg_temp.ok((select count(*) = 1 and sum(valor) = 100 from venda_pagamentos where venda_id='50000000-0000-0000-0000-000000000001'), 'pagamento substituído');
select pg_temp.ok((select vendedor_id from vendas where numero=1) = '00000000-0000-0000-0000-00000000000e', 'vendedor gravado');
select pg_temp.ok((select count(*) from eventos where ref_id='50000000-0000-0000-0000-000000000001') >= 4, 'eventos ligados à venda');
select pg_temp.ok((select count(*) from eventos where entidade='lancamentos_financeiros') = 0, 'vendedor não vê eventos do financeiro');
do $$ begin
  begin delete from ajustes_estoque; exception when others then null; end;
end $$;
select pg_temp.ok((select count(*) from ajustes_estoque) = 1, 'vendedor não desfaz ajuste');
-- direção desfaz
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
delete from ajustes_estoque;
select pg_temp.ok((select count(*) from ajustes_estoque) = 0, 'direção desfaz ajuste');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
