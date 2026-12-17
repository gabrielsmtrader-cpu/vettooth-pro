-- ═══════════════════════════════════════════════════════════════════════════
-- VetTooth Pro — Fase 0 (Auth) — Script 04: LIMPEZA PÓS-CUTOVER (passo 4b)
-- ⚠️  SÓ RODAR DIAS DEPOIS do cutover (script 03), junto do deploy que
--     remove o código de auth legado de vt-auth.jsx.
--     Separar este passo do cutover mantém uma janela de rollback em que o
--     código legado ainda roda contra o banco (desvio registrado na
--     AUDITORIA.md §2.7 — a spec §2.2.5 sugeria a remoção no passo 4).
-- Remove as colunas de senha/código do login caseiro: a senha passa a
-- existir SÓ no Supabase Auth (bcrypt no servidor).
-- Idempotente (drop column if exists).
-- ═══════════════════════════════════════════════════════════════════════════

alter table usuarios_app drop column if exists pass_hash;
alter table usuarios_app drop column if exists reset_code;
alter table usuarios_app drop column if exists reset_at;
