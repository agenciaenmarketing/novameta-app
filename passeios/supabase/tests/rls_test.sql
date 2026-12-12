-- Testes de RLS/guardas. Rodar após auth_stub.sql + migrations + seed.sql.
-- Falha com exceção se alguma regra não se comportar como esperado.
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Usuários: primeiro cadastrado vira Direção; demais recebem papel via metadata.
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000003', 'dir@x', '{"nome":"Dir"}'),
  ('aaaaaaaa-0000-4000-8000-000000000001', 'coord@x', '{"nome":"Coord","papel":"coordenacao"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'fin@x', '{"nome":"Fin","papel":"financeiro"}'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'prof@x', '{"nome":"Prof","papel":"professor"}');
insert into professor_turmas (user_id, turma_id) values ('aaaaaaaa-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001');

create or replace function pg_temp.como(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.esperar(cond boolean, msg text) returns void language plpgsql as $$
begin if not cond then raise exception 'FALHOU: %', msg; end if; raise notice 'ok: %', msg; end $$;

select pg_temp.esperar((select count(*) from user_roles where role = 'direcao') = 1, 'bootstrap: 1 direção');

-- Coordenação
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.esperar((select count(*) from cobrancas) = 0, 'coordenação não lê cobranças');
select pg_temp.esperar((select count(*) from custos_passeio) = 0, 'coordenação não lê custos');
select pg_temp.esperar((select count(*) from participacoes) = 120, 'coordenação lê todas as participações');
select pg_temp.esperar((select count(*) from status_pagamento('30000000-0000-4000-8000-000000000040')) > 0, 'coordenação vê pago/não pago via RPC');
do $$ begin
  update passeios set valor_final = 1 where id = '30000000-0000-4000-8000-000000000040';
  raise exception 'FALHOU: coordenação alterou valor_final';
exception when raise_exception then
  if sqlerrm like 'FALHOU%' then raise; end if; raise notice 'ok: coordenação não altera valor final (%)', sqlerrm;
end $$;
do $$ declare n int; begin
  update cobrancas set status = 'pago' where true; get diagnostics n = row_count;
  if n > 0 then raise exception 'FALHOU: coordenação editou cobrança'; end if; raise notice 'ok: coordenação não edita cobrança';
end $$;
-- Sim → cobrança criada automaticamente (via trigger security definer)
update participacoes set resposta = 'sim' where id = (select id from participacoes where resposta = 'pendente' and passeio_id = '30000000-0000-4000-8000-000000000040' limit 1);
do $$ begin
  update participacoes set observacoes = 'x' where passeio_id = '30000000-0000-4000-8000-000000000041';
  raise exception 'FALHOU: editou passeio fechado';
exception when raise_exception then
  if sqlerrm like 'FALHOU%' then raise; end if; raise notice 'ok: passeio fechado é somente leitura (%)', sqlerrm;
end $$;
reset role;

-- Financeiro
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.esperar((select count(*) from participacoes where resposta <> 'sim') = 0, 'financeiro só vê Sim');
select pg_temp.esperar((select count(*) from cobrancas) > 0, 'financeiro lê cobranças');
select pg_temp.esperar((select count(*) from cobrancas c join participacoes p on p.id = c.participacao_id where p.resposta='sim' and c.passeio_id='30000000-0000-4000-8000-000000000040') = (select count(*) from participacoes where resposta='sim' and passeio_id='30000000-0000-4000-8000-000000000040'), 'toda participação Sim tem cobrança');
select pg_temp.esperar((select count(*) from custos_passeio) = 0, 'financeiro não lê custos');
do $$ declare n int; begin
  update participacoes set observacoes = 'x' where true; get diagnostics n = row_count;
  if n > 0 then raise exception 'FALHOU: financeiro editou pedagógico'; end if; raise notice 'ok: financeiro não edita pedagógico';
end $$;
update cobrancas set status = 'emitido', emitido_em = current_date where status = 'nao_emitido' and passeio_id = '30000000-0000-4000-8000-000000000040';
do $$ begin
  update passeios set nome = 'x' where id = '30000000-0000-4000-8000-000000000040';
  raise exception 'FALHOU: financeiro editou passeio';
exception when raise_exception then
  if sqlerrm like 'FALHOU%' then raise; end if; raise notice 'ok: financeiro não edita dados do passeio (%)', sqlerrm;
end $$;
reset role;

-- Direção
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.esperar((select count(*) from custos_passeio) > 0, 'direção lê custos');
update passeios set status = 'realizado' where id = '30000000-0000-4000-8000-000000000041';
select pg_temp.esperar((select fechado_em is null from passeios where id = '30000000-0000-4000-8000-000000000041'), 'direção reabre passeio');
select pg_temp.esperar((select count(*) from audit_log where usuario_id is not null) > 0, 'auditoria registra autor');
select pg_temp.esperar((select count(*) from resumo_passeios()) = 2, 'resumo de passeios para direção');
reset role;
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.esperar((select count(*) from audit_log) = 0, 'coordenação não lê auditoria');
select pg_temp.esperar((select count(*) from resumo_passeios()) = 0, 'resumo vazio para coordenação');
reset role;

-- Professor
update participacoes set resposta = 'sim' where id = (select id from participacoes where turma_id = '10000000-0000-4000-8000-000000000001' and passeio_id = '30000000-0000-4000-8000-000000000040' and resposta = 'pendente' limit 1);
select pg_temp.esperar((select bool_and(autorizacao = (resposta = 'sim')) from participacoes), 'Sim = autorizado');
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000004');
select pg_temp.esperar((select count(*) from participacoes where turma_id <> '10000000-0000-4000-8000-000000000001') = 0, 'professor só vê a própria turma');
select pg_temp.esperar((select count(*) from participacoes where resposta <> 'sim') = 0, 'professor só vê confirmados');
select pg_temp.esperar((select count(*) from alunos where turma_id <> '10000000-0000-4000-8000-000000000001') = 0, 'professor só vê alunos da turma');
select pg_temp.esperar((select count(*) from cobrancas) = 0, 'professor não vê cobranças');
update participacoes set presenca_ida = true where id = (select id from participacoes where passeio_id = '30000000-0000-4000-8000-000000000040' limit 1);
select pg_temp.esperar((select count(*) from participacoes where presenca_ida and passeio_id = '30000000-0000-4000-8000-000000000040') = 1, 'professor marca presença');
do $$ begin
  update participacoes set resposta = 'nao' where passeio_id = '30000000-0000-4000-8000-000000000040';
  raise exception 'FALHOU: professor mudou resposta';
exception when raise_exception then
  if sqlerrm like 'FALHOU%' then raise; end if; raise notice 'ok: professor não muda resposta (%)', sqlerrm;
end $$;
do $$ declare n int; begin
  update passeios set nome = 'x' where true; get diagnostics n = row_count;
  if n > 0 then raise exception 'FALHOU: professor editou passeio'; end if; raise notice 'ok: professor não edita passeio';
end $$;
reset role;

-- Histórico e exclusão (migração 3)
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000001');
update participacoes set resposta = 'nao', canal_resposta = 'telefone', origem_resposta = 'manual'
  where id = (select id from participacoes where passeio_id = '30000000-0000-4000-8000-000000000040' and resposta = 'pendente' limit 1);
select pg_temp.esperar((select count(*) from historico where tipo = 'resposta' and canal = 'telefone' and usuario_id = 'aaaaaaaa-0000-4000-8000-000000000001') = 1, 'histórico registra quem e o canal');
select pg_temp.esperar((select registrado_por = 'aaaaaaaa-0000-4000-8000-000000000001' from participacoes where canal_resposta = 'telefone' limit 1), 'participação carimba quem registrou');
select pg_temp.esperar((select count(*) from historico where tipo = 'pagamento') = 0, 'coordenação não vê histórico de pagamento');
reset role;
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000002');
update cobrancas set status = 'pago', pago_em = current_date, valor_pago = 185, canal_informacao = 'whatsapp', origem = 'manual'
  where id = (select id from cobrancas where status = 'emitido' and passeio_id = '30000000-0000-4000-8000-000000000040' limit 1);
select pg_temp.esperar((select count(*) from historico where tipo = 'pagamento' and canal = 'whatsapp') = 1, 'histórico de pagamento manual');
select pg_temp.esperar((select count(*) from historico where tipo = 'resposta') = 0, 'financeiro não vê histórico de resposta');
reset role;
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000001');
do $$ declare n int; begin
  delete from passeios where id = '30000000-0000-4000-8000-000000000041'; get diagnostics n = row_count;
  if n > 0 then raise exception 'FALHOU: coordenação excluiu passeio'; end if; raise notice 'ok: coordenação não exclui passeio';
end $$;
reset role;
select pg_temp.como('aaaaaaaa-0000-4000-8000-000000000003');
update passeios set status = 'fechado' where id = '30000000-0000-4000-8000-000000000041';
delete from passeios where id = '30000000-0000-4000-8000-000000000041';
select pg_temp.esperar((select count(*) from participacoes where passeio_id = '30000000-0000-4000-8000-000000000041') = 0, 'direção exclui passeio fechado com tudo');
reset role;
