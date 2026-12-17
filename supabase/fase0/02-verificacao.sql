-- ═══════════════════════════════════════════════════════════════════════════
-- VetTooth Pro — Fase 0 (Auth) — Script 02: VERIFICAÇÃO (somente leitura)
-- Momento de aplicação: depois do script 01 e da migração
-- (migracao/migrar-auth.js --execute), ANTES do cutover (script 03).
-- Só contém SELECTs — não altera nada.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1) Visão geral ────────────────────────────────────────────────────────
select 'usuarios_app (total)'        as item, count(*)::bigint as qtd from usuarios_app
union all
select 'usuarios_app com user_id',   count(*) from usuarios_app where user_id is not null
union all
select 'clinicas',                   count(*) from clinicas
union all
select 'clinic_members',             count(*) from clinic_members
union all
select 'app_admins',                 count(*) from app_admins
union all
select 'dados_clinica (total)',      count(*) from dados_clinica
union all
select 'dados_clinica com clinic_id', count(*) from dados_clinica where clinic_id is not null
union all
select 'dados_clinica sem clinic_id', count(*) from dados_clinica where clinic_id is null;

-- ── 2) Contagens por usuário ──────────────────────────────────────────────
select u.email,
       u.name,
       u.user_id,
       u.clinic_id,
       (u.user_id is not null) as tem_conta_auth
  from usuarios_app u
 order by u.email;

-- ── 3) Contagens por clínica ──────────────────────────────────────────────
select c.id as clinic_id,
       c.nome,
       c.status,
       c.owner_user_id,
       count(distinct m.user_id)                                   as membros_ativos,
       count(distinct m.user_id) filter (where m.role = 'owner')   as owners,
       (select count(*) from dados_clinica d where d.clinic_id = c.id) as linhas_workspace
  from clinicas c
  left join clinic_members m
    on m.clinic_id = c.id and m.status = 'ativo'
 group by c.id, c.nome, c.status, c.owner_user_id
 order by c.nome;

-- ── 4) Órfãos e pendências ────────────────────────────────────────────────

-- 4.1) Perfis ainda sem conta Auth vinculada (user_id null) — a migração
--      precisa criar a conta de TODOS antes do cutover.
select email, name, clinic
  from usuarios_app
 where user_id is null
 order by email;

-- 4.2) Vínculos clinic_members sem perfil correspondente em usuarios_app.
select m.clinic_id, m.user_id, m.role, m.status
  from clinic_members m
  left join usuarios_app u on u.user_id = m.user_id
 where u.email is null
 order by m.clinic_id, m.user_id;

-- 4.3) Linhas de workspace ainda sem clinic_id — o script 03 ABORTA se
--      esta consulta devolver qualquer linha.
select email, updated_at
  from dados_clinica
 where clinic_id is null
 order by email;

-- 4.4) Usuários com conta Auth mas sem nenhum vínculo ativo de clínica
--      ("sem clínica — revisar" no relatório da migração).
select u.email, u.name
  from usuarios_app u
 where u.user_id is not null
   and not exists (
     select 1 from clinic_members m
      where m.user_id = u.user_id and m.status = 'ativo'
   )
 order by u.email;

-- 4.5) Clínicas sem nenhum owner ativo.
select c.id, c.nome
  from clinicas c
 where not exists (
   select 1 from clinic_members m
    where m.clinic_id = c.id and m.role = 'owner' and m.status = 'ativo'
 )
 order by c.nome;

-- 4.6) Clínicas cujo owner_user_id não bate com o clinic_members owner.
select c.id, c.nome, c.owner_user_id
  from clinicas c
 where c.owner_user_id is not null
   and not exists (
     select 1 from clinic_members m
      where m.clinic_id = c.id
        and m.user_id = c.owner_user_id
        and m.role = 'owner'
        and m.status = 'ativo'
   )
 order by c.nome;

-- ── 5) Conferência do workspace (§1.4.5 da spec) ──────────────────────────
-- Contagens do payload de cada linha. Depois da migração, comparar a linha
-- por clínica (clinic_id not null) com o backup exportado / com o relatório
-- do script de migração (que confere também o hash canônico do payload —
-- identidade de valor; o jsonb não preserva os bytes originais, ver
-- AUDITORIA.md §3).
select d.email,
       d.clinic_id,
       d.version,
       d.updated_at,
       jsonb_array_length(coalesce(d.payload -> 'patients', '[]'::jsonb))     as pacientes,
       jsonb_array_length(coalesce(d.payload -> 'atendimentos', '[]'::jsonb)) as atendimentos,
       jsonb_array_length(coalesce(d.payload #> '{fin,tx}', '[]'::jsonb))     as fin_tx,
       jsonb_array_length(coalesce(d.payload -> 'inventory', '[]'::jsonb))    as inventory,
       (select count(*) from jsonb_object_keys(coalesce(d.payload -> 'charts', '{}'::jsonb))) as charts,
       md5(d.payload::text) as fingerprint_jsonb  -- muda se o VALOR mudar; a serialização do jsonb é a do Postgres
  from dados_clinica d
 order by d.clinic_id nulls last, d.email;
