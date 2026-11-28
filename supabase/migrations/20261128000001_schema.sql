-- Verba em Dia — esquema inicial (multiempresa)
-- Cada empresa cliente tem seus dados isolados por empresa_id + RLS.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------
create type papel_usuario as enum ('admin', 'gestor', 'produtor');
create type status_job as enum ('ativo', 'encerrado', 'finalizado');
create type status_prestacao as enum ('rascunho', 'enviada', 'em_analise', 'aprovada', 'reprovada');
create type tipo_categoria as enum ('valor', 'alimentacao', 'km');
create type status_item as enum ('pendente', 'validado');

-- ---------------------------------------------------------------
-- Empresas (clientes do produto)
-- ---------------------------------------------------------------
create table empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  documento text,                         -- CNPJ (opcional)
  logo_url text,
  cor_primaria text not null default '#0f766e',
  -- Regras configuráveis
  limite_pessoa_alimentacao numeric(12,2) default 40,  -- null = sem limite
  consumo_litros_km numeric(8,4) not null default 0.29,
  preco_litro numeric(8,2) not null default 4.79,
  valor_fixo_km numeric(8,4),             -- se preenchido, substitui consumo×preço
  max_adiantamentos int not null default 6,
  exigir_comprovante boolean not null default true,  -- sem anexo exige justificativa
  ativo boolean not null default true,
  plano text not null default 'teste',
  criado_em timestamptz not null default now()
);

-- Donos da plataforma (você). Inserir manualmente pelo SQL.
create table plataforma_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- ---------------------------------------------------------------
-- Usuários
-- ---------------------------------------------------------------
create table perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  email text not null,
  telefone text,
  papel papel_usuario not null default 'produtor',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on perfis (empresa_id);

-- ---------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------
create table categorias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  tipo tipo_categoria not null default 'valor',
  ordem int not null default 0,
  ativo boolean not null default true
);
create index on categorias (empresa_id);

create table clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);
create index on clientes (empresa_id);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  numero text not null,
  nome text not null,
  cliente_id uuid references clientes(id) on delete set null,
  data_inicio date,
  data_fim date,
  centro_custo text,
  status status_job not null default 'ativo',
  criado_por uuid references auth.users(id),
  criado_em timestamptz not null default now()
);
create index on jobs (empresa_id);

create table job_produtores (
  job_id uuid not null references jobs(id) on delete cascade,
  produtor_id uuid not null references perfis(id) on delete cascade,
  empresa_id uuid not null references empresas(id) on delete cascade,
  primary key (job_id, produtor_id)
);
create index on job_produtores (produtor_id);

create table adiantamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  produtor_id uuid not null references perfis(id) on delete cascade,
  valor numeric(12,2) not null check (valor >= 0),
  data date,
  descricao text,
  criado_em timestamptz not null default now()
);
create index on adiantamentos (job_id, produtor_id);

-- Uma prestação por adiantamento; ou uma "sem adiantamento" por job+produtor.
create table prestacoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  produtor_id uuid not null references perfis(id) on delete cascade,
  adiantamento_id uuid unique references adiantamentos(id) on delete cascade,
  status status_prestacao not null default 'rascunho',
  data_envio timestamptz,
  data_validacao timestamptz,
  validado_por uuid references auth.users(id),
  motivo_reprovacao text,
  criado_em timestamptz not null default now()
);
create unique index prestacao_sem_adiantamento on prestacoes (job_id, produtor_id) where adiantamento_id is null;
create index on prestacoes (empresa_id);

create table despesas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  prestacao_id uuid not null references prestacoes(id) on delete cascade,
  categoria_id uuid not null references categorias(id),
  data date not null,
  descritivo text not null,
  valor numeric(12,2) not null check (valor >= 0),
  nf_numero text,
  planilha_nome text,
  planilha_linha text,
  num_pessoas int,
  justificativa text,               -- acima do limite por pessoa
  origem text,
  destino text,
  km numeric(10,2),
  fator_km numeric(8,4),
  preco_litro numeric(8,2),
  anexo_path text,
  anexo_nome text,
  anexo_tipo text,
  justificativa_sem_anexo text,
  status_item status_item not null default 'pendente',
  comentario_gestor text,
  criado_em timestamptz not null default now()
);
create index on despesas (prestacao_id);

-- Trilha de auditoria
create table prestacao_eventos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references empresas(id) on delete cascade,
  prestacao_id uuid not null references prestacoes(id) on delete cascade,
  acao text not null,
  detalhe text,
  usuario_id uuid references auth.users(id),
  criado_em timestamptz not null default now()
);
create index on prestacao_eventos (prestacao_id);

-- ---------------------------------------------------------------
-- Funções auxiliares (usadas pelas regras de segurança)
-- ---------------------------------------------------------------
create or replace function minha_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from perfis where id = auth.uid() and ativo
$$;

create or replace function meu_papel() returns papel_usuario
language sql stable security definer set search_path = public as $$
  select papel from perfis where id = auth.uid() and ativo
$$;

create or replace function sou_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel in ('admin','gestor') from perfis where id = auth.uid() and ativo), false)
$$;

create or replace function sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel = 'admin' from perfis where id = auth.uid() and ativo), false)
$$;

create or replace function sou_dono_plataforma() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from plataforma_admins where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------
-- Regras de segurança (RLS)
-- ---------------------------------------------------------------
alter table empresas enable row level security;
alter table plataforma_admins enable row level security;
alter table perfis enable row level security;
alter table categorias enable row level security;
alter table clientes enable row level security;
alter table jobs enable row level security;
alter table job_produtores enable row level security;
alter table adiantamentos enable row level security;
alter table prestacoes enable row level security;
alter table despesas enable row level security;
alter table prestacao_eventos enable row level security;

-- Empresas
create policy empresa_ler on empresas for select
  using (id = minha_empresa() or sou_dono_plataforma());
create policy empresa_editar on empresas for update
  using ((id = minha_empresa() and sou_admin()) or sou_dono_plataforma())
  with check ((id = minha_empresa() and sou_admin()) or sou_dono_plataforma());

create policy plataforma_ler on plataforma_admins for select using (user_id = auth.uid());

-- Perfis: todos da empresa se veem (nomes); edição só via função/servidor
create policy perfis_ler on perfis for select
  using (empresa_id = minha_empresa() or id = auth.uid() or sou_dono_plataforma());

-- Categorias
create policy categorias_ler on categorias for select using (empresa_id = minha_empresa());
create policy categorias_admin on categorias for all
  using (empresa_id = minha_empresa() and sou_admin())
  with check (empresa_id = minha_empresa() and sou_admin());

-- Clientes
create policy clientes_ler on clientes for select using (empresa_id = minha_empresa());
create policy clientes_gestor on clientes for all
  using (empresa_id = minha_empresa() and sou_gestor())
  with check (empresa_id = minha_empresa() and sou_gestor());

-- Jobs
create policy jobs_gestor on jobs for all
  using (empresa_id = minha_empresa() and sou_gestor())
  with check (empresa_id = minha_empresa() and sou_gestor());
create policy jobs_produtor on jobs for select
  using (empresa_id = minha_empresa() and status <> 'finalizado'
         and exists (select 1 from job_produtores jp where jp.job_id = jobs.id and jp.produtor_id = auth.uid()));

-- Produtores do job
create policy jp_gestor on job_produtores for all
  using (empresa_id = minha_empresa() and sou_gestor())
  with check (empresa_id = minha_empresa() and sou_gestor());
create policy jp_produtor on job_produtores for select
  using (produtor_id = auth.uid());

-- Adiantamentos
create policy adiant_gestor on adiantamentos for all
  using (empresa_id = minha_empresa() and sou_gestor())
  with check (empresa_id = minha_empresa() and sou_gestor());
create policy adiant_produtor on adiantamentos for select
  using (produtor_id = auth.uid() and empresa_id = minha_empresa());

-- Prestações: leitura; mudanças de status só via funções abaixo
create policy prest_gestor on prestacoes for select
  using (empresa_id = minha_empresa() and sou_gestor());
create policy prest_produtor on prestacoes for select
  using (produtor_id = auth.uid() and empresa_id = minha_empresa());

-- Despesas
create policy desp_gestor_ler on despesas for select
  using (empresa_id = minha_empresa() and sou_gestor());
create policy desp_gestor_validar on despesas for update
  using (empresa_id = minha_empresa() and sou_gestor())
  with check (empresa_id = minha_empresa() and sou_gestor());
create policy desp_produtor_ler on despesas for select
  using (exists (select 1 from prestacoes p where p.id = despesas.prestacao_id and p.produtor_id = auth.uid()));
create policy desp_produtor_inserir on despesas for insert
  with check (empresa_id = minha_empresa() and exists (
    select 1 from prestacoes p where p.id = despesas.prestacao_id and p.produtor_id = auth.uid()
      and p.status in ('rascunho','reprovada')));
create policy desp_produtor_editar on despesas for update
  using (exists (select 1 from prestacoes p where p.id = despesas.prestacao_id and p.produtor_id = auth.uid()
      and p.status in ('rascunho','reprovada')))
  with check (exists (select 1 from prestacoes p where p.id = despesas.prestacao_id and p.produtor_id = auth.uid()
      and p.status in ('rascunho','reprovada')));
create policy desp_produtor_excluir on despesas for delete
  using (exists (select 1 from prestacoes p where p.id = despesas.prestacao_id and p.produtor_id = auth.uid()
      and p.status in ('rascunho','reprovada')));

-- Produtor não pode mexer nos campos de validação do gestor
create or replace function proteger_campos_validacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not sou_gestor() then
    new.status_item := case when tg_op = 'INSERT' then 'pendente' else old.status_item end;
    new.comentario_gestor := case when tg_op = 'INSERT' then null else old.comentario_gestor end;
  end if;
  return new;
end $$;
create trigger despesas_protege before insert or update on despesas
  for each row execute function proteger_campos_validacao();

-- Eventos
create policy eventos_ler on prestacao_eventos for select
  using (empresa_id = minha_empresa() and (sou_gestor() or exists (
    select 1 from prestacoes p where p.id = prestacao_eventos.prestacao_id and p.produtor_id = auth.uid())));

-- Limite de adiantamentos por produtor no job
create or replace function checar_limite_adiantamentos() returns trigger
language plpgsql security definer set search_path = public as $$
declare limite int; atual int;
begin
  select max_adiantamentos into limite from empresas where id = new.empresa_id;
  select count(*) into atual from adiantamentos where job_id = new.job_id and produtor_id = new.produtor_id;
  if atual >= limite then
    raise exception 'Limite máximo de % adiantamentos por produtor.', limite;
  end if;
  return new;
end $$;
create trigger adiantamentos_limite before insert on adiantamentos
  for each row execute function checar_limite_adiantamentos();

-- Cria a prestação automaticamente para cada adiantamento
create or replace function criar_prestacao_do_adiantamento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into prestacoes (empresa_id, job_id, produtor_id, adiantamento_id)
  values (new.empresa_id, new.job_id, new.produtor_id, new.id);
  return new;
end $$;
create trigger adiantamentos_prestacao after insert on adiantamentos
  for each row execute function criar_prestacao_do_adiantamento();

-- ---------------------------------------------------------------
-- Funções de negócio (chamadas pelo app)
-- ---------------------------------------------------------------

-- Cadastro self-service: cria a empresa e torna o usuário atual admin dela
create or replace function criar_empresa(p_nome_empresa text, p_nome_usuario text, p_telefone text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_empresa uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if exists (select 1 from perfis where id = auth.uid()) then
    raise exception 'Este usuário já pertence a uma empresa';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into empresas (nome) values (p_nome_empresa) returning id into v_empresa;
  insert into perfis (id, empresa_id, nome, email, telefone, papel)
    values (auth.uid(), v_empresa, p_nome_usuario, v_email, p_telefone, 'admin');
  insert into categorias (empresa_id, nome, tipo, ordem) values
    (v_empresa, 'Alimentação', 'alimentacao', 1),
    (v_empresa, 'Transporte', 'valor', 2),
    (v_empresa, 'Combustível', 'km', 3),
    (v_empresa, 'Despesas Gerais', 'valor', 4);
  return v_empresa;
end $$;

-- Garante a prestação "sem adiantamento" de um job para o produtor atual
create or replace function obter_prestacao_sem_adiantamento(p_job uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_empresa uuid;
begin
  select j.empresa_id into v_empresa from jobs j
    join job_produtores jp on jp.job_id = j.id and jp.produtor_id = auth.uid()
    where j.id = p_job;
  if v_empresa is null then raise exception 'Job não encontrado'; end if;
  select id into v_id from prestacoes where job_id = p_job and produtor_id = auth.uid() and adiantamento_id is null;
  if v_id is null then
    insert into prestacoes (empresa_id, job_id, produtor_id) values (v_empresa, p_job, auth.uid()) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function enviar_prestacao(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v prestacoes;
begin
  select * into v from prestacoes where id = p_id and produtor_id = auth.uid();
  if v.id is null then raise exception 'Prestação não encontrada'; end if;
  if v.status not in ('rascunho','reprovada') then raise exception 'Esta prestação já foi enviada'; end if;
  if not exists (select 1 from despesas where prestacao_id = p_id) then
    raise exception 'Adicione pelo menos uma despesa';
  end if;
  update prestacoes set status = 'enviada', data_envio = now() where id = p_id;
  insert into prestacao_eventos (empresa_id, prestacao_id, acao, usuario_id) values (v.empresa_id, p_id, 'enviada', auth.uid());
end $$;

create or replace function iniciar_analise(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not sou_gestor() then raise exception 'Sem permissão'; end if;
  update prestacoes set status = 'em_analise'
    where id = p_id and empresa_id = minha_empresa() and status = 'enviada';
end $$;

create or replace function aprovar_prestacao(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v prestacoes;
begin
  if not sou_gestor() then raise exception 'Sem permissão'; end if;
  select * into v from prestacoes where id = p_id and empresa_id = minha_empresa();
  if v.id is null then raise exception 'Prestação não encontrada'; end if;
  if v.status not in ('enviada','em_analise') then raise exception 'Só é possível aprovar uma prestação enviada'; end if;
  update prestacoes set status = 'aprovada', data_validacao = now(), validado_por = auth.uid(), motivo_reprovacao = null where id = p_id;
  insert into prestacao_eventos (empresa_id, prestacao_id, acao, usuario_id) values (v.empresa_id, p_id, 'aprovada', auth.uid());
end $$;

create or replace function reprovar_prestacao(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v prestacoes;
begin
  if not sou_gestor() then raise exception 'Sem permissão'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Informe o motivo'; end if;
  select * into v from prestacoes where id = p_id and empresa_id = minha_empresa();
  if v.id is null then raise exception 'Prestação não encontrada'; end if;
  if v.status not in ('enviada','em_analise') then raise exception 'Só é possível reprovar uma prestação enviada'; end if;
  update prestacoes set status = 'reprovada', data_validacao = now(), validado_por = auth.uid(), motivo_reprovacao = p_motivo where id = p_id;
  insert into prestacao_eventos (empresa_id, prestacao_id, acao, detalhe, usuario_id) values (v.empresa_id, p_id, 'reprovada', p_motivo, auth.uid());
end $$;

-- Reabrir uma prestação aprovada (correção)
create or replace function reabrir_prestacao(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v prestacoes;
begin
  if not sou_admin() then raise exception 'Sem permissão'; end if;
  select * into v from prestacoes where id = p_id and empresa_id = minha_empresa();
  if v.id is null then raise exception 'Prestação não encontrada'; end if;
  update prestacoes set status = 'rascunho', data_validacao = null, validado_por = null where id = p_id;
  insert into prestacao_eventos (empresa_id, prestacao_id, acao, usuario_id) values (v.empresa_id, p_id, 'reaberta', auth.uid());
end $$;

-- Usuário atualiza o próprio nome/telefone
create or replace function atualizar_meu_perfil(p_nome text, p_telefone text)
returns void language sql security definer set search_path = public as $$
  update perfis set nome = p_nome, telefone = p_telefone where id = auth.uid();
$$;

-- ---------------------------------------------------------------
-- Arquivos (Storage)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('comprovantes', 'comprovantes', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('logos', 'logos', true)
  on conflict (id) do nothing;

-- comprovantes/<empresa_id>/<user_id>/<arquivo>
create policy comprovantes_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes'
    and (storage.foldername(name))[1] = minha_empresa()::text
    and (storage.foldername(name))[2] = auth.uid()::text);
create policy comprovantes_ler on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes'
    and (storage.foldername(name))[1] = minha_empresa()::text
    and ((storage.foldername(name))[2] = auth.uid()::text or sou_gestor()));
create policy comprovantes_excluir on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes'
    and (storage.foldername(name))[1] = minha_empresa()::text
    and (storage.foldername(name))[2] = auth.uid()::text);

-- logos/<empresa_id>/<arquivo>
create policy logos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = minha_empresa()::text and sou_admin());
create policy logos_atualizar on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = minha_empresa()::text and sou_admin());

-- Só o dono da plataforma muda plano e suspensão da empresa
create or replace function proteger_campos_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not sou_dono_plataforma() then
    new.ativo := old.ativo;
    new.plano := old.plano;
  end if;
  return new;
end $$;
create trigger empresas_protege before update on empresas
  for each row execute function proteger_campos_empresa();
