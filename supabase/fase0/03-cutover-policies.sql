-- ═══════════════════════════════════════════════════════════════════════════
-- VetTooth Pro — Fase 0 (Auth) — Script 03: CUTOVER — policies por clínica
-- ⚠️  SÓ NO CUTOVER (passo 4 do lançamento, spec §6): com o Gabriel presente,
--     flag authV2 ligada e validada, migração conferida pelo script 02
--     (em especial: ZERO linhas de dados_clinica sem clinic_id).
-- O que faz:
--   1. derruba as policies "allow all" das 13 tabelas do schema atual;
--   2. cria as policies por clínica da spec §2.4 para clinicas,
--      clinic_members, usuarios_app e dados_clinica;
--   3. idem, via bloco dinâmico, para as tabelas relacionais clínicas
--      (tutores, pacientes, atendimentos, agenda, odontogramas,
--      procedimentos, vacinas, exames, financeiro, assinaturas);
--   4. ao final, dados_clinica: clinic_id NOT NULL + PK passa a ser
--      clinic_id (com guarda que aborta se houver linha sem clinic_id).
-- Emergência: sql/00-rollback-policies.sql recria as "allow all".
-- Idempotente: drops usam "if exists" e as policies são recriadas.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────
-- 0) RLS ligado em tudo (já estava; repetir é inofensivo)
-- ─────────────────────────────────────────────────────────────────────────
alter table clinicas       enable row level security;
alter table clinic_members enable row level security;
alter table app_admins     enable row level security;
alter table usuarios_app   enable row level security;
alter table dados_clinica  enable row level security;
alter table tutores        enable row level security;
alter table pacientes      enable row level security;
alter table atendimentos   enable row level security;
alter table agenda         enable row level security;
alter table odontogramas   enable row level security;
alter table procedimentos  enable row level security;
alter table vacinas        enable row level security;
alter table exames         enable row level security;
alter table financeiro     enable row level security;
alter table assinaturas    enable row level security;

-- ─────────────────────────────────────────────────────────────────────────
-- 1) Fora as "allow all"
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists "allow all" on clinicas;
drop policy if exists "allow all" on usuarios_app;
drop policy if exists "allow all" on dados_clinica;
drop policy if exists "allow all" on tutores;
drop policy if exists "allow all" on pacientes;
drop policy if exists "allow all" on atendimentos;
drop policy if exists "allow all" on agenda;
drop policy if exists "allow all" on odontogramas;
drop policy if exists "allow all" on procedimentos;
drop policy if exists "allow all" on vacinas;
drop policy if exists "allow all" on exames;
drop policy if exists "allow all" on financeiro;
drop policy if exists "allow all" on assinaturas;

-- ─────────────────────────────────────────────────────────────────────────
-- 2) clinicas — membro da clínica ou super-admin leem; insert só via RPC
--    bootstrap_clinic (security definer) ou super-admin; update pelo owner
--    da clínica ou super-admin; delete: ninguém pelo cliente (sem policy).
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists "clinicas_select" on clinicas;
create policy "clinicas_select" on clinicas
  for select
  using (id in (select auth_clinic_ids()) or is_app_admin());

drop policy if exists "clinicas_insert" on clinicas;
create policy "clinicas_insert" on clinicas
  for insert
  with check (is_app_admin());

drop policy if exists "clinicas_update" on clinicas;
create policy "clinicas_update" on clinicas
  for update
  using (has_clinic_role(id, array['owner']) or is_app_admin())
  with check (has_clinic_role(id, array['owner']) or is_app_admin());

-- ─────────────────────────────────────────────────────────────────────────
-- 3) clinic_members — mesmas policies restritivas do script 01 (recriadas
--    aqui para o script de cutover ser autocontido).
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists "clinic_members_select" on clinic_members;
create policy "clinic_members_select" on clinic_members
  for select
  using (clinic_id in (select auth_clinic_ids()) or is_app_admin());

drop policy if exists "clinic_members_insert" on clinic_members;
create policy "clinic_members_insert" on clinic_members
  for insert
  with check (
    has_clinic_role(clinic_id, array['owner', 'admin']) or is_app_admin()
  );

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

drop policy if exists "clinic_members_delete" on clinic_members;
create policy "clinic_members_delete" on clinic_members
  for delete
  using (has_clinic_role(clinic_id, array['owner']) or is_app_admin());

-- app_admins: continua só leitura para super-admin, sem escrita pelo cliente.
drop policy if exists "app_admins_select" on app_admins;
create policy "app_admins_select" on app_admins
  for select
  using (is_app_admin());

-- ─────────────────────────────────────────────────────────────────────────
-- 4) usuarios_app (perfil) — o próprio usuário lê/edita a própria linha;
--    membros da mesma clínica leem (nome/CRMV visíveis à equipe);
--    super-admin lê tudo. Insert só via bootstrap/convite (RPC definer)
--    ou super-admin. Delete: ninguém pelo cliente (sem policy).
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists "usuarios_app_select" on usuarios_app;
create policy "usuarios_app_select" on usuarios_app
  for select
  using (
    user_id = auth.uid()
    or clinic_id in (select auth_clinic_ids())
    or is_app_admin()
  );

drop policy if exists "usuarios_app_insert" on usuarios_app;
create policy "usuarios_app_insert" on usuarios_app
  for insert
  with check (is_app_admin());

drop policy if exists "usuarios_app_update" on usuarios_app;
create policy "usuarios_app_update" on usuarios_app
  for update
  using (user_id = auth.uid() or is_app_admin())
  with check (user_id = auth.uid() or is_app_admin());

-- ─────────────────────────────────────────────────────────────────────────
-- 5) dados_clinica (workspace) — leitura por vínculo; INSERT pela primeira
--    gravação (bootstrap); UPDATE **negado ao cliente**: a escrita é só via
--    RPC push_workspace (security definer, versão otimista). Por isso NÃO
--    há policy de update/delete aqui — sem policy, o cliente é negado.
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists "dados_clinica_select" on dados_clinica;
create policy "dados_clinica_select" on dados_clinica
  for select
  using (clinic_id in (select auth_clinic_ids()) or is_app_admin());

drop policy if exists "dados_clinica_insert" on dados_clinica;
create policy "dados_clinica_insert" on dados_clinica
  for insert
  with check (clinic_id in (select auth_clinic_ids()) or is_app_admin());

-- (propositalmente sem "dados_clinica_update" / "dados_clinica_delete")

-- ─────────────────────────────────────────────────────────────────────────
-- 6) Tabelas relacionais clínicas + assinaturas (planos de saúde de pets):
--    SELECT/INSERT/UPDATE/DELETE só onde clinica_id ∈ clínicas do usuário
--    (ou super-admin). Bloco dinâmico para as 10 tabelas, que têm o mesmo
--    desenho de policy (spec §2.4).
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'tutores', 'pacientes', 'atendimentos', 'agenda', 'odontogramas',
    'procedimentos', 'vacinas', 'exames', 'financeiro', 'assinaturas'
  ]
  loop
    execute format('drop policy if exists %I on %I', t || '_select', t);
    execute format(
      'create policy %I on %I for select using (clinica_id in (select auth_clinic_ids()) or is_app_admin())',
      t || '_select', t);

    execute format('drop policy if exists %I on %I', t || '_insert', t);
    execute format(
      'create policy %I on %I for insert with check (clinica_id in (select auth_clinic_ids()) or is_app_admin())',
      t || '_insert', t);

    execute format('drop policy if exists %I on %I', t || '_update', t);
    execute format(
      'create policy %I on %I for update using (clinica_id in (select auth_clinic_ids()) or is_app_admin()) with check (clinica_id in (select auth_clinic_ids()) or is_app_admin())',
      t || '_update', t);

    execute format('drop policy if exists %I on %I', t || '_delete', t);
    execute format(
      'create policy %I on %I for delete using (clinica_id in (select auth_clinic_ids()) or is_app_admin())',
      t || '_delete', t);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────────────────
-- 7) dados_clinica: clinic_id NOT NULL + PK passa a ser clinic_id.
--    GUARDA: aborta se existir qualquer linha sem clinic_id (confira antes
--    com a consulta 4.3 do script 02). A coluna `email` é MANTIDA nesta
--    fase (auditoria/rollback — spec §1.2); ela só perde o NOT NULL para
--    linhas futuras nascerem por clínica.
-- ─────────────────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from dados_clinica where clinic_id is null) then
    raise exception 'dados_clinica tem linhas sem clinic_id — rode o script 02, resolva os órfãos e tente de novo. PK NÃO foi trocada.';
  end if;
end $$;

alter table dados_clinica alter column clinic_id set not null;
alter table dados_clinica alter column email drop not null;

-- O índice único parcial do script 01 cumpriu o papel; a PK o substitui.
drop index if exists dados_clinica_clinic_id_unique;

alter table dados_clinica drop constraint if exists dados_clinica_pkey;
alter table dados_clinica
  add constraint dados_clinica_pkey primary key (clinic_id);

-- Fim do script 03 (cutover). Próximo, dias depois: 04-pos-cutover-limpeza.sql.
