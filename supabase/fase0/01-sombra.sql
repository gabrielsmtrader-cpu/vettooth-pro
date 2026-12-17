-- ═══════════════════════════════════════════════════════════════════════════
-- VetTooth Pro — Fase 0 (Auth) — Script 01: SOMBRA (aditivo)
-- Momento de aplicação: PASSO 1 do lançamento (spec §6), com o app legado
-- no ar e a flag authV2 DESLIGADA. É seguro rodar com o legado funcionando:
-- nada é removido, nenhuma policy existente é alterada.
-- Idempotente: pode ser executado mais de uma vez sem erro nem duplicação.
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────
-- 1) clinicas: dono (auth.users) + status de ciclo de vida (spec §1.2)
-- ─────────────────────────────────────────────────────────────────────────
alter table clinicas
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null;

alter table clinicas
  add column if not exists status text default 'ativa';

update clinicas set status = 'ativa' where status is null;
alter table clinicas alter column status set default 'ativa';
alter table clinicas alter column status set not null;

create index if not exists idx_clinicas_owner_user_id on clinicas(owner_user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 2) clinic_members (nova — spec §1.2): vínculo usuário × clínica × papel
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists clinic_members (
  clinic_id  uuid not null references clinicas(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'member',   -- 'owner' | 'admin' | 'member'
  perms      jsonb not null default '[]',
  team_ref   text,
  status     text not null default 'ativo',    -- 'ativo' | 'convidado' | 'inativo'
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);

create index if not exists idx_clinic_members_user_id on clinic_members(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 3) app_admins (nova — spec §1.2): super-admins (escrita só via service role)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists app_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────
-- 4) usuarios_app: user_id (vínculo com auth.users, unique)
-- ─────────────────────────────────────────────────────────────────────────
alter table usuarios_app
  add column if not exists user_id uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'usuarios_app_user_id_unique'
  ) then
    alter table usuarios_app
      add constraint usuarios_app_user_id_unique unique (user_id);
  end if;
end $$;

create index if not exists idx_usuarios_app_user_id on usuarios_app(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 5) dados_clinica: clinic_id + version (versão otimista, spec §1.3)
--    A PK continua sendo `email` nesta fase; a troca é no script 03 (cutover).
-- ─────────────────────────────────────────────────────────────────────────
alter table dados_clinica
  add column if not exists clinic_id uuid references clinicas(id) on delete cascade;

alter table dados_clinica
  add column if not exists version bigint default 1;

update dados_clinica set version = 1 where version is null;
alter table dados_clinica alter column version set default 1;
alter table dados_clinica alter column version set not null;

-- Uma linha de workspace por clínica (linhas legadas têm clinic_id null e
-- não participam do índice — por isso o índice é parcial).
create unique index if not exists dados_clinica_clinic_id_unique
  on dados_clinica (clinic_id) where clinic_id is not null;

create index if not exists idx_dados_clinica_clinic_id on dados_clinica(clinic_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 6) Funções auxiliares de RLS (spec §2.4) — security definer, stable.
--    Rodam com os direitos do dono da função: enxergam clinic_members /
--    app_admins sem disparar as policies dessas tabelas (sem recursão).
-- ─────────────────────────────────────────────────────────────────────────
create or replace function auth_clinic_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select clinic_id
    from clinic_members
   where user_id = auth.uid()
     and status = 'ativo'
$$;

create or replace function is_app_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from app_admins where user_id = auth.uid())
$$;

-- Papel do usuário logado numa clínica ('owner'|'admin'|'member'|null).
-- Usada pelas policies de clinic_members (que não podem consultar a
-- própria tabela diretamente — isso causaria recursão de policy).
create or replace function auth_clinic_role(p_clinic_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select role
    from clinic_members
   where clinic_id = p_clinic_id
     and user_id = auth.uid()
     and status = 'ativo'
  limit 1
$$;

create or replace function has_clinic_role(p_clinic_id uuid, p_roles text[])
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(auth_clinic_role(p_clinic_id) = any (p_roles), false)
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- 7) RPC push_workspace — escrita do workspace com versão otimista (§1.3.3)
--    - exige vínculo ativo do auth.uid() com a clínica (ou super-admin);
--    - sem linha por clínica e base_version = 0 → INSERT (versão 1);
--    - com linha → UPDATE só se version = base_version; senão
--      raise exception 'version_conflict';
--    - retorna a nova versão.
--    Transição: se ainda existir a linha legada do usuário (clinic_id null),
--    ela é reivindicada para a clínica em vez de criar uma segunda linha
--    (a PK atual é o e-mail — não cabem duas linhas com o mesmo e-mail).
-- ─────────────────────────────────────────────────────────────────────────
create or replace function push_workspace(
  p_clinic_id   uuid,
  p_payload     jsonb,
  p_base_version bigint
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_email   text;
  v_version bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if not (p_clinic_id in (select auth_clinic_ids()) or is_app_admin()) then
    raise exception 'forbidden';
  end if;

  select email into v_email from usuarios_app where user_id = v_uid;

  -- Linha já vinculada à clínica?
  select version into v_version
    from dados_clinica
   where clinic_id = p_clinic_id;

  if not found then
    -- Linha legada do próprio usuário, ainda sem clínica? Reivindica.
    if v_email is not null then
      select version into v_version
        from dados_clinica
       where email = v_email
         and clinic_id is null;
      if found then
        if coalesce(p_base_version, 0) <> 0 and p_base_version <> v_version then
          raise exception 'version_conflict';
        end if;
        update dados_clinica
           set clinic_id  = p_clinic_id,
               payload    = p_payload,
               version    = v_version + 1,
               updated_at = now()
         where email = v_email
        returning version into v_version;
        return v_version;
      end if;
    end if;

    -- INSERT: só com base_version = 0 (cliente sabe que não há linha).
    if coalesce(p_base_version, 0) <> 0 then
      raise exception 'version_conflict';
    end if;
    insert into dados_clinica (email, clinic_id, payload, version, updated_at)
    values (v_email, p_clinic_id, p_payload, 1, now())
    returning version into v_version;
    return v_version;
  end if;

  -- UPDATE otimista.
  if v_version <> p_base_version then
    raise exception 'version_conflict';
  end if;

  update dados_clinica
     set payload    = p_payload,
         version    = version + 1,
         updated_at = now()
   where clinic_id = p_clinic_id
  returning version into v_version;

  return v_version;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- 8) RPC bootstrap_clinic — mínimo da Fase 0 (spec §3.2 sem trial/assinatura,
--    que são Fase 1): clínica + vínculo owner + perfil + workspace vazio.
--    Idempotente: quem já tem vínculo ativo recebe a clínica existente.
--    O payload inicial é o JSON literal do emptyData() de
--    orig/src/core/vt-auth.jsx (copiado verbatim — não inventar campos).
-- ─────────────────────────────────────────────────────────────────────────
create or replace function bootstrap_clinic(
  p_nome text,
  p_tipo text default 'clinica'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_name   text;
  v_clinic uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- Idempotência: já tem vínculo ativo → devolve a clínica (owner primeiro).
  select clinic_id into v_clinic
    from clinic_members
   where user_id = v_uid
     and status = 'ativo'
   order by (role = 'owner') desc, created_at asc
   limit 1;
  if v_clinic is not null then
    return v_clinic;
  end if;

  select email,
         coalesce(nullif(raw_user_meta_data ->> 'name', ''), split_part(email, '@', 1))
    into v_email, v_name
    from auth.users
   where id = v_uid;

  insert into clinicas (nome, tipo, owner_user_id, status)
  values (
    coalesce(nullif(trim(p_nome), ''), 'Minha clínica'),
    coalesce(nullif(trim(p_tipo), ''), 'clinica'),
    v_uid,
    'ativa'
  )
  returning id into v_clinic;

  insert into clinic_members (clinic_id, user_id, role, perms, status)
  values (v_clinic, v_uid, 'owner', '["Administrador"]'::jsonb, 'ativo')
  on conflict (clinic_id, user_id)
  do update set role = 'owner', status = 'ativo';

  -- Perfil em usuarios_app (por e-mail / user_id).
  -- NOTA: pass_hash é NOT NULL no schema legado e só sai no script 04;
  -- gravamos '' — o v2 nunca lê essa coluna (a senha vive no Supabase Auth).
  insert into usuarios_app (email, user_id, clinic_id, name, clinic, pass_hash)
  values (v_email, v_uid, v_clinic, v_name, coalesce(p_nome, ''), '')
  on conflict (email)
  do update set user_id   = excluded.user_id,
                clinic_id = coalesce(usuarios_app.clinic_id, excluded.clinic_id);

  -- Linha de workspace vazia da clínica (payload = emptyData() do app).
  insert into dados_clinica (email, clinic_id, payload, version, updated_at)
  values (
    v_email,
    v_clinic,
    '{"patients": [], "owners": [], "charts": {}, "atendimentos": [], "agendaAppts": [], "inventory": [], "weights": {}, "vaccines": {}, "vacAgenda": [], "propriedades": [], "parceiras": [], "fin": {"caixa": {"open": false, "abertura": 0, "saldo": 0}, "tx": []}}'::jsonb,
    1,
    now()
  )
  on conflict (email)
  do update set clinic_id = coalesce(dados_clinica.clinic_id, excluded.clinic_id);

  return v_clinic;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- 9) RLS + policies restritivas SOMENTE nas tabelas novas.
--    As policies "allow all" das 13 tabelas existentes NÃO são tocadas
--    aqui — elas só caem no cutover (script 03).
-- ─────────────────────────────────────────────────────────────────────────
alter table clinic_members enable row level security;
alter table app_admins     enable row level security;

-- clinic_members: membros leem os vínculos da própria clínica; super-admin lê tudo.
drop policy if exists "clinic_members_select" on clinic_members;
create policy "clinic_members_select" on clinic_members
  for select
  using (clinic_id in (select auth_clinic_ids()) or is_app_admin());

-- clinic_members: owner/admin da clínica (ou super-admin) inserem.
drop policy if exists "clinic_members_insert" on clinic_members;
create policy "clinic_members_insert" on clinic_members
  for insert
  with check (
    has_clinic_role(clinic_id, array['owner', 'admin']) or is_app_admin()
  );

-- clinic_members: owner/admin atualizam; o próprio usuário pode atualizar a
-- própria linha (sair da clínica → status 'inativo', spec §2.4).
drop policy if exists "clinic_members_update" on clinic_members;
create policy "clinic_members_update" on clinic_members
  for update
  using (
    has_clinic_role(clinic_id, array['owner', 'admin'])
    or is_app_admin()
    or user_id = auth.uid()
  )
  with check (
    has_clinic_role(clinic_id, array['owner', 'admin'])
    or is_app_admin()
    or user_id = auth.uid()
  );

-- clinic_members: só o owner da clínica (ou super-admin) remove membro.
drop policy if exists "clinic_members_delete" on clinic_members;
create policy "clinic_members_delete" on clinic_members
  for delete
  using (has_clinic_role(clinic_id, array['owner']) or is_app_admin());

-- app_admins: leitura só para quem já é super-admin (o painel se reconhecer);
-- NENHUMA escrita pelo cliente (sem policy de insert/update/delete = negado).
drop policy if exists "app_admins_select" on app_admins;
create policy "app_admins_select" on app_admins
  for select
  using (is_app_admin());

-- Fim do script 01 (sombra). Próximo: script de migração (migracao/migrar-auth.js)
-- e, depois, 02-verificacao.sql. As policies por clínica das tabelas
-- existentes só entram no cutover (03-cutover-policies.sql).
