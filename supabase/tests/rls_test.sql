-- Testes das regras de segurança. Rodar após stub + migração.
\set ON_ERROR_STOP 1
insert into auth.users values
 ('00000000-0000-0000-0000-00000000000a','admin.a@x.com'),
 ('00000000-0000-0000-0000-00000000000b','prod.a@x.com'),
 ('00000000-0000-0000-0000-00000000000c','admin.b@x.com'),
 ('00000000-0000-0000-0000-00000000000d','prod2.a@x.com');

set role authenticated;
-- Empresa A
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select criar_empresa('Agência A','Ana Admin') as empresa_a \gset
-- Empresa B
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
select criar_empresa('Produtora B','Bruno Admin') as empresa_b \gset
reset role;
-- produtores da empresa A (no app isso é feito pela função de servidor)
insert into perfis (id, empresa_id, nome, email, papel) values
 ('00000000-0000-0000-0000-00000000000b', :'empresa_a', 'Pedro Produtor', 'prod.a@x.com', 'produtor'),
 ('00000000-0000-0000-0000-00000000000d', :'empresa_a', 'Paula Produtora', 'prod2.a@x.com', 'produtor');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into clientes (empresa_id, nome) values (:'empresa_a','Cliente X') returning id as cli \gset
insert into jobs (empresa_id, numero, nome, cliente_id) values (:'empresa_a','2026-001','Convenção',:'cli') returning id as job \gset
insert into job_produtores values (:'job','00000000-0000-0000-0000-00000000000b',:'empresa_a');
insert into adiantamentos (empresa_id, job_id, produtor_id, valor) values (:'empresa_a',:'job','00000000-0000-0000-0000-00000000000b',500) returning id as adi \gset
select id as prest from prestacoes where adiantamento_id = :'adi' \gset

-- Admin B não vê nada da A
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
do $$ begin
  if (select count(*) from jobs) <> 0 then raise exception 'FALHA: B vê jobs de A'; end if;
  if (select count(*) from perfis) <> 1 then raise exception 'FALHA: B vê perfis de A'; end if;
  if (select count(*) from prestacoes) <> 0 then raise exception 'FALHA: B vê prestações de A'; end if;
end $$;

-- Paula (não está no job) não vê o job
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
do $$ begin if (select count(*) from jobs) <> 0 then raise exception 'FALHA: produtor fora do job vê o job'; end if; end $$;

-- Pedro vê o job, lança despesa e tenta se autovalidar
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
do $$ begin if (select count(*) from jobs) <> 1 then raise exception 'FALHA: produtor não vê o próprio job'; end if; end $$;
select id as cat from categorias where tipo='valor' order by ordem limit 1 \gset
insert into despesas (empresa_id, prestacao_id, categoria_id, data, descritivo, valor, status_item)
  values (:'empresa_a', :'prest', :'cat', '2026-11-28', 'Táxi', 50, 'validado') returning id as desp \gset
do $$ begin if (select status_item from despesas limit 1) <> 'pendente' then raise exception 'FALHA: produtor se autovalidou'; end if; end $$;
-- não pode alterar status direto
update prestacoes set status='aprovada';
do $$ begin if (select status from prestacoes limit 1) <> 'rascunho' then raise exception 'FALHA: produtor mudou status'; end if; end $$;
select enviar_prestacao(:'prest');
-- depois de enviada não edita
update despesas set valor = 999;
do $$ begin if (select valor from despesas limit 1) <> 50 then raise exception 'FALHA: editou após envio'; end if; end $$;
-- não pode aprovar
do $$ begin perform aprovar_prestacao((select id from prestacoes limit 1)); raise exception 'FALHA: produtor aprovou';
exception when others then if sqlerrm like 'FALHA%' then raise; end if; end $$;

-- Admin A reprova, Pedro corrige e reenvia, Admin aprova
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
update despesas set status_item='validado', comentario_gestor='ok' where id = :'desp';
select reprovar_prestacao(:'prest','Falta nota');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
update despesas set valor = 45 where id = :'desp';
select enviar_prestacao(:'prest');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select aprovar_prestacao(:'prest');
do $$ begin if (select status from prestacoes limit 1) <> 'aprovada' then raise exception 'FALHA: não aprovou'; end if;
  if (select count(*) from prestacao_eventos) <> 4 then raise exception 'FALHA: auditoria (% eventos)', (select count(*) from prestacao_eventos); end if; end $$;

-- limite de adiantamentos
update empresas set max_adiantamentos = 1 where id = :'empresa_a';
do $$ begin
  insert into adiantamentos (empresa_id, job_id, produtor_id, valor) select empresa_id, job_id, produtor_id, 10 from adiantamentos limit 1;
  raise exception 'FALHA: passou do limite';
exception when others then if sqlerrm like 'FALHA%' then raise; end if; end $$;

-- storage: Pedro sobe na própria pasta, não na de outro
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
insert into storage.objects (bucket_id, name) values ('comprovantes', :'empresa_a' || '/00000000-0000-0000-0000-00000000000b/nota.jpg');
do $$ begin
  insert into storage.objects (bucket_id, name) values ('comprovantes', (select minha_empresa())::text || '/00000000-0000-0000-0000-00000000000a/x.jpg');
  raise exception 'FALHA: subiu em pasta alheia';
exception when others then if sqlerrm like 'FALHA%' then raise; end if; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
do $$ begin if (select count(*) from storage.objects) <> 0 then raise exception 'FALHA: B vê arquivo de A'; end if; end $$;
select 'TODOS OS TESTES PASSARAM' as resultado;
