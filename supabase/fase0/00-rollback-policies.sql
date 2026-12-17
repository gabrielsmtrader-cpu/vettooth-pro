-- ═══════════════════════════════════════════════════════════════════════════
-- VetTooth Pro — Fase 0 (Auth) — Script 00: ROLLBACK DE EMERGÊNCIA (policies)
-- Uso: se o cutover (script 03) quebrar o app, rodar este script devolve o
-- banco ao comportamento de hoje: RLS ligado com policy "allow all" em
-- todas as tabelas (spec §6 — mitigação do passo 4).
-- O que ele faz: derruba TODAS as policies existentes nas tabelas do schema
-- atual + nas tabelas novas da Fase 0 e recria "allow all" em cada uma.
-- O que ele NÃO faz: não desfaz colunas/tabelas novas (são aditivas e o app
-- legado as ignora), não desfaz a troca de PK de dados_clinica (se o script
-- 03 já tiver trocado a PK, o rollback completo é desligar a flag authV2 +
-- restaurar o backup; ver AUDITORIA.md §2.8).
-- Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'clinicas', 'usuarios_app', 'dados_clinica',
    'tutores', 'pacientes', 'atendimentos', 'agenda', 'odontogramas',
    'procedimentos', 'vacinas', 'exames', 'financeiro', 'assinaturas',
    'clinic_members', 'app_admins'
  ]
  loop
    -- derruba todas as policies atuais da tabela
    for p in
      select policyname
        from pg_policies
       where schemaname = 'public' and tablename = t
    loop
      execute format('drop policy if exists %I on %I', p.policyname, t);
    end loop;

    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "allow all" on %I for all using (true) with check (true)', t);
  end loop;
end $$;
