/* ============================================================
   VetTooth Pro — Auth v2 (Fase 0, p38) — Supabase Auth
   JS puro (sem JSX): pode ser carregado como <script> comum.
   Vive ATRÁS da flag authV2 (window.VT_AUTH_V2 / override local
   'vettooth:authV2' === '1'); com a flag desligada nada aqui é
   chamado — o legado (vt-auth.jsx) segue byte a byte no comando.
   Expõe window.VtAuth2 e window.VtAuthV2On.
   Contrato: rodadaFase0Auth/AUDITORIA.md §2.1 e §2.2.
   ============================================================ */
window.VtAuth2 = (function () {
  // Mesma URL/anon key de vt-db.jsx (orig). O cliente próprio só é
  // criado quando window.vtDB ainda não existe (caso EquiChart).
  var SB_URL = 'https://rqdxybuxjtzzzpjqzojk.supabase.co';
  var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJxZHh5YnV4anR6enpwanF6b2prIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMzNjcwOTIsImV4cCI6MjA5ODk0MzA5Mn0.5-lMvhedwmXNYI6n_GbjBu4jlvNAJVTZl-RAz3fSQTU';

  var SESSION_CACHE_KEY = 'vettooth:v2:session-cache'; // só exibição; NÃO é credencial
  var ACTIVE_CLINIC_KEY = 'vettooth:activeClinic';
  var PENDING_SIGNUP_KEY = 'vettooth:v2:pending-signup';
  var NS_PREFIX = 'vettooth:db:v2:'; // + clinicId → { workspace, syncMeta }
  var MIN_PASSWORD = 10;

  /* ── Flag (§2.1) ─────────────────────────────────────────── */
  window.VtAuthV2On = function () {
    if (window.VT_AUTH_V2 === true) return true;
    try { return localStorage.getItem('vettooth:authV2') === '1'; } catch (e) { return false; }
  };

  /* ── Cliente Supabase ────────────────────────────────────── */
  // Reutiliza window.vtDB; senão cria com a mesma URL/anon key.
  // NUNCA personalizar storageKey: o default (sb-<ref>-auth-token)
  // precisa ser idêntico nos dois entrypoints para a sessão Auth
  // ser compartilhada entre VetTooth Pro.html e EquiChart.html.
  var _ownClient = null;
  function client() {
    if (window.vtDB) return window.vtDB;
    if (_ownClient) return _ownClient;
    if (typeof window.supabase !== 'undefined' && window.supabase && window.supabase.createClient) {
      _ownClient = window.supabase.createClient(SB_URL, SB_KEY);
      return _ownClient;
    }
    return null;
  }
  function noClient() {
    return { ok: false, error: 'Serviço de autenticação indisponível no momento.' };
  }

  var norm = function (email) { return (email || '').trim().toLowerCase(); };
  var isObject = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };

  /* ── Session-cache (exibição) ────────────────────────────── */
  function writeSessionCache(user) {
    try { localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user || null)); } catch (e) {}
  }
  function readSessionCache() {
    try {
      var parsed = JSON.parse(localStorage.getItem(SESSION_CACHE_KEY));
      return isObject(parsed) ? parsed : null;
    } catch (e) { return null; }
  }
  function clearLocalSession() {
    try {
      localStorage.removeItem(SESSION_CACHE_KEY);
      localStorage.removeItem(ACTIVE_CLINIC_KEY);
    } catch (e) {}
  }
  function getCachedUser() { return readSessionCache(); }

  /* ── Clínica ativa ───────────────────────────────────────── */
  function activeClinicId() {
    try { return localStorage.getItem(ACTIVE_CLINIC_KEY) || null; } catch (e) { return null; }
  }
  function setActiveClinic(id) {
    try {
      if (id) localStorage.setItem(ACTIVE_CLINIC_KEY, String(id));
      else localStorage.removeItem(ACTIVE_CLINIC_KEY);
    } catch (e) {}
  }

  /* ── Namespace v2 por clínica: { workspace, syncMeta } ───── */
  function defaultSyncMeta() {
    return { version: 0, updatedAt: null, pending: false, conflict: false };
  }
  function readNamespace(clinicId) {
    if (!clinicId) return null;
    try {
      var parsed = JSON.parse(localStorage.getItem(NS_PREFIX + clinicId));
      if (!isObject(parsed)) return null;
      return {
        workspace: ('workspace' in parsed) ? parsed.workspace : null,
        syncMeta: isObject(parsed.syncMeta) ? parsed.syncMeta : defaultSyncMeta(),
      };
    } catch (e) { return null; }
  }
  function writeNamespace(clinicId, entry) {
    if (!clinicId) return false;
    try {
      localStorage.setItem(NS_PREFIX + clinicId, JSON.stringify(entry));
      return true;
    } catch (e) { return false; }
  }
  function ensureNamespace(clinicId) {
    if (!clinicId) return;
    if (!readNamespace(clinicId)) {
      writeNamespace(clinicId, { workspace: null, syncMeta: defaultSyncMeta() });
    }
  }
  function getWorkspace() {
    var entry = readNamespace(activeClinicId());
    return entry ? entry.workspace : null;
  }
  function setWorkspace(ws) {
    var clinicId = activeClinicId();
    if (!clinicId) return false;
    var entry = readNamespace(clinicId) || { workspace: null, syncMeta: defaultSyncMeta() };
    entry.workspace = ws;
    return writeNamespace(clinicId, entry);
  }
  function getSyncMeta() {
    var entry = readNamespace(activeClinicId());
    return entry ? entry.syncMeta : defaultSyncMeta();
  }
  function setSyncMeta(m) {
    var clinicId = activeClinicId();
    if (!clinicId) return false;
    var entry = readNamespace(clinicId) || { workspace: null, syncMeta: defaultSyncMeta() };
    entry.syncMeta = Object.assign(defaultSyncMeta(), isObject(m) ? m : {});
    return writeNamespace(clinicId, entry);
  }

  /* ── Cadastro pendente (nome da clínica p/ o bootstrap) ──── */
  function savePendingSignup(p) {
    try { localStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(p || {})); } catch (e) {}
  }
  function loadPendingSignup() {
    try {
      var parsed = JSON.parse(localStorage.getItem(PENDING_SIGNUP_KEY));
      return isObject(parsed) ? parsed : null;
    } catch (e) { return null; }
  }
  function clearPendingSignup() {
    try { localStorage.removeItem(PENDING_SIGNUP_KEY); } catch (e) {}
  }

  /* ── Perfil + vínculos ───────────────────────────────────── */
  function toPublicUser(profile, email, active) {
    var p = profile || {};
    var perms = (active && Array.isArray(active.perms) && active.perms.length)
      ? active.perms
      : (Array.isArray(p.perms) && p.perms.length ? p.perms : ['Administrador']);
    return {
      name: p.name || '',
      clinic: (active && active.clinicName) || p.clinic || '',
      email: p.email || email || '',
      perms: perms,
      avatar: p.avatar || '',
      crmv: p.crmv || '',
      crmvUF: p.crmv_uf || p.crmvUF || '',
      clinicId: active ? active.clinicId : null,
      role: active ? (active.role || null) : null,
    };
  }

  async function fetchProfile(sb, authUser) {
    var profile = null;
    try {
      var byId = await sb.from('usuarios_app').select('*').eq('user_id', authUser.id).maybeSingle();
      if (!byId.error && byId.data) profile = byId.data;
    } catch (e) {}
    if (!profile && authUser.email) {
      try {
        var byEmail = await sb.from('usuarios_app').select('*').eq('email', norm(authUser.email)).maybeSingle();
        if (!byEmail.error && byEmail.data) profile = byEmail.data;
      } catch (e) {}
    }
    return profile;
  }

  async function resolveClinicsFor(sb, userId) {
    var rows = null;
    try {
      var res = await sb.from('clinic_members')
        .select('clinic_id, role, perms, status, clinicas(name)')
        .eq('user_id', userId)
        .eq('status', 'ativo');
      if (!res.error && Array.isArray(res.data)) rows = res.data;
    } catch (e) {}
    if (!rows) {
      // Fallback sem o embed (nome da clínica fica vazio, vínculo vale).
      try {
        var res2 = await sb.from('clinic_members')
          .select('clinic_id, role, perms, status')
          .eq('user_id', userId)
          .eq('status', 'ativo');
        if (!res2.error && Array.isArray(res2.data)) rows = res2.data;
      } catch (e) {}
    }
    if (!rows) return [];
    return rows.map(function (row) {
      return {
        clinicId: row.clinic_id,
        clinicName: (row.clinicas && row.clinicas.name) || '',
        role: row.role || 'member',
        perms: Array.isArray(row.perms) ? row.perms : [],
      };
    });
  }

  async function resolveClinics() {
    var sb = client();
    if (!sb || !sb.auth) return [];
    try {
      var sessRes = await sb.auth.getSession();
      var session = sessRes && sessRes.data ? sessRes.data.session : null;
      if (!session || !session.user) return [];
      return await resolveClinicsFor(sb, session.user.id);
    } catch (e) { return []; }
  }

  // Resolve perfil + clínicas, ativa a clínica (preferência salva se
  // válida, senão a primeira), grava o session-cache e garante o
  // namespace v2 local da clínica ativa.
  async function resolveContext(sb, authUser) {
    var profile = await fetchProfile(sb, authUser);
    var clinics = await resolveClinicsFor(sb, authUser.id);
    var active = null;
    var saved = activeClinicId();
    if (saved) {
      for (var i = 0; i < clinics.length; i++) {
        if (clinics[i].clinicId === saved) { active = clinics[i]; break; }
      }
    }
    if (!active && clinics.length) active = clinics[0];
    if (active) setActiveClinic(active.clinicId);
    else setActiveClinic(null);
    var user = toPublicUser(profile, authUser.email, active);
    writeSessionCache(user);
    ensureNamespace(active ? active.clinicId : null);
    if (active) await adoptServerWorkspace(sb, active.clinicId);
    return { user: user, profile: profile, clinics: clinics, active: active };
  }

  // Adoção inicial do workspace do servidor (integração p38): num
  // namespace recém-criado (workspace null), o payload e a versão
  // canônicos são os do servidor — a linha de dados_clinica nasce no
  // bootstrap/migração já com version >= 1. Sem isto, o primeiro push
  // sairia com base_version 0 e tomaria version_conflict da RPC contra
  // a linha que o bootstrap acabou de criar. NUNCA sobrescreve um
  // workspace local existente: divergência com dado local é assunto
  // da bridge de sync (vt-db), não da resolução de sessão.
  async function adoptServerWorkspace(sb, clinicId) {
    if (!clinicId) return;
    var entry = readNamespace(clinicId);
    if (!entry || entry.workspace) return;
    try {
      var res = await sb.from('dados_clinica')
        .select('payload, version, updated_at')
        .eq('clinic_id', clinicId)
        .maybeSingle();
      if (res.error || !res.data) return;
      entry.workspace = ('payload' in res.data) ? res.data.payload : null;
      entry.syncMeta = Object.assign(defaultSyncMeta(), {
        version: Number(res.data.version) || 0,
        updatedAt: res.data.updated_at || null,
      });
      writeNamespace(clinicId, entry);
    } catch (e) {}
  }

  /* ── Bootstrap da clínica (RPC) ──────────────────────────── */
  async function bootstrap() {
    var sb = client();
    if (!sb) return noClient();
    var pending = loadPendingSignup();
    var cache = readSessionCache();
    var p_nome = (pending && pending.clinic) || (cache && cache.clinic) || '';
    var p_tipo = (pending && pending.tipo) || 'clínica';
    try {
      var res = await sb.rpc('bootstrap_clinic', { p_nome: p_nome, p_tipo: p_tipo });
      if (res.error) return { ok: false, error: res.error.message };
      var data = res.data;
      var clinicId = null;
      if (typeof data === 'string') clinicId = data;
      else if (isObject(data)) clinicId = data.clinic_id || data.clinicId || data.id || null;
      if (clinicId) setActiveClinic(clinicId);
      return { ok: true, clinicId: clinicId };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  /* ── Cadastro / login ────────────────────────────────────── */
  async function signUp(input) {
    var sb = client();
    if (!sb) return noClient();
    var data = input || {};
    var name = data.name || '';
    var clinic = data.clinic || '';
    var key = norm(data.email);
    var password = data.password || '';
    var phone = data.phone || '';
    if (!name || !key || !password) return { ok: false, error: 'Preencha todos os campos.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return { ok: false, error: 'Email inválido.' };
    if (password.length < MIN_PASSWORD) return { ok: false, error: 'A senha deve ter ao menos 10 caracteres.' };
    savePendingSignup({ email: key, name: name, clinic: clinic, tipo: 'clínica', phone: phone });
    var res;
    try {
      res = await sb.auth.signUp({
        email: key,
        password: password,
        options: { data: { name: name, clinic: clinic, phone: phone } },
      });
    } catch (e) { return { ok: false, error: e.message }; }
    if (res.error) return { ok: false, error: res.error.message };
    var authUser = res.data && res.data.user;
    var session = res.data && res.data.session;
    if (!authUser) return { ok: false, error: 'Não foi possível criar a conta.' };
    if (!session) {
      // Confirmação de e-mail ligada: sem sessão imediata.
      return { ok: true, needsConfirm: true };
    }
    var boot = await bootstrap();
    if (!boot.ok) return boot;
    var ctx = await resolveContext(sb, authUser);
    clearPendingSignup();
    return { ok: true, user: ctx.user };
  }

  async function signIn(input) {
    var sb = client();
    if (!sb) return noClient();
    var data = input || {};
    var key = norm(data.email);
    var password = data.password || '';
    if (!key || !password) return { ok: false, error: 'Preencha email e senha.' };
    var res;
    try {
      res = await sb.auth.signInWithPassword({ email: key, password: password });
    } catch (e) { return { ok: false, error: e.message }; }
    if (res.error) return { ok: false, error: res.error.message };
    var authUser = res.data && res.data.user;
    if (!authUser) return { ok: false, error: 'Usuário não encontrado.' };
    var ctx = await resolveContext(sb, authUser);
    if (!ctx.clinics.length) {
      // Conta criada sem sessão imediata (confirmação de e-mail) e que
      // nunca passou pelo bootstrap: usa o cadastro pendente local.
      var pending = loadPendingSignup();
      if (pending && pending.email === key) {
        var boot = await bootstrap();
        if (boot.ok) {
          ctx = await resolveContext(sb, authUser);
          clearPendingSignup();
        }
      }
    }
    return { ok: true, user: ctx.user };
  }

  async function signInWithGoogle() {
    var sb = client();
    if (!sb) return noClient();
    try {
      var redirectTo = window.location.href.split('#')[0];
      var res = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectTo },
      });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  async function signOut() {
    var sb = client();
    try { if (sb && sb.auth) await sb.auth.signOut(); } catch (e) {}
    // O cache do workspace v2 permanece no aparelho (como o legado
    // mantém db:v1 após o logout); saem só clínica ativa e cache.
    clearLocalSession();
    return { ok: true };
  }

  /* ── Restauração de sessão ───────────────────────────────── */
  var _listenerRegistered = false;
  function ensureAuthListener(sb) {
    if (_listenerRegistered || !sb.auth || !sb.auth.onAuthStateChange) return;
    _listenerRegistered = true;
    try {
      sb.auth.onAuthStateChange(function (event, session) {
        if (event === 'SIGNED_OUT') { clearLocalSession(); return; }
        if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session && session.user) {
          resolveContext(sb, session.user);
        }
      });
    } catch (e) {}
  }

  async function restoreSession() {
    var sb = client();
    if (!sb) return noClient();
    ensureAuthListener(sb);
    try {
      var res = await sb.auth.getSession();
      if (res.error) return { ok: false, error: res.error.message };
      var session = res.data && res.data.session;
      if (!session || !session.user) {
        clearLocalSession();
        return { ok: false, error: 'Sem sessão ativa.' };
      }
      var ctx = await resolveContext(sb, session.user);
      return { ok: true, user: ctx.user };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  /* ── Senha: reset por link, troca e redefinição ──────────── */
  async function requestReset(email) {
    var sb = client();
    if (!sb) return noClient();
    var key = norm(email);
    if (!key) return { ok: false, error: 'Informe o email da conta.' };
    try {
      var redirectTo = window.location.origin + window.location.pathname;
      var res = await sb.auth.resetPasswordForEmail(key, { redirectTo: redirectTo });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true, email: key };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  async function updatePassword(nova) {
    var sb = client();
    if (!sb) return noClient();
    if (!nova || nova.length < MIN_PASSWORD) {
      return { ok: false, error: 'Nova senha precisa de 10+ caracteres.' };
    }
    try {
      var res = await sb.auth.updateUser({ password: nova });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  async function changePassword(atual, nova) {
    var sb = client();
    if (!sb) return noClient();
    if (!nova || nova.length < MIN_PASSWORD) {
      return { ok: false, error: 'Nova senha precisa de 10+ caracteres.' };
    }
    try {
      var sessRes = await sb.auth.getSession();
      var session = sessRes && sessRes.data ? sessRes.data.session : null;
      var email = session && session.user ? session.user.email : null;
      if (!email) return { ok: false, error: 'Sessão expirada.' };
      var check = await sb.auth.signInWithPassword({ email: email, password: atual || '' });
      if (check.error) return { ok: false, error: 'Senha atual incorreta.' };
      var res = await sb.auth.updateUser({ password: nova });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  /* ── Perfil ──────────────────────────────────────────────── */
  async function updateProfile(patch) {
    var sb = client();
    if (!sb) return { ok: false };
    var p = patch || {};
    var out = {};
    if ('name' in p) out.name = p.name;
    if ('clinic' in p) out.clinic = p.clinic;
    if ('avatar' in p) out.avatar = p.avatar;
    if ('crmv' in p) out.crmv = p.crmv;
    if ('crmvUF' in p) out.crmv_uf = p.crmvUF;
    if ('phone' in p) out.phone = p.phone;
    if ('specialty' in p) out.specialty = p.specialty;
    if ('perms' in p) out.perms = p.perms;
    out.updated_at = new Date().toISOString();

    var userId = null;
    var email = null;
    try {
      var sessRes = await sb.auth.getSession();
      var session = sessRes && sessRes.data ? sessRes.data.session : null;
      if (session && session.user) { userId = session.user.id; email = session.user.email; }
    } catch (e) {}
    if (!email) {
      var cache0 = readSessionCache();
      if (cache0) email = cache0.email;
    }

    try {
      var done = false;
      if (userId) {
        var r1 = await sb.from('usuarios_app').update(out).eq('user_id', userId).select('email');
        if (!r1.error && r1.data && r1.data.length) done = true;
      }
      if (!done && email) {
        var r2 = await sb.from('usuarios_app').update(out).eq('email', norm(email));
        if (r2.error) return { ok: false, error: r2.error.message };
      }
    } catch (e) { return { ok: false, error: e.message }; }

    var cache = readSessionCache();
    if (cache) {
      var merged = Object.assign({}, cache);
      if ('name' in p) merged.name = p.name;
      if ('clinic' in p) merged.clinic = p.clinic;
      if ('avatar' in p) merged.avatar = p.avatar;
      if ('crmv' in p) merged.crmv = p.crmv;
      if ('crmvUF' in p) merged.crmvUF = p.crmvUF;
      if ('perms' in p) merged.perms = p.perms;
      writeSessionCache(merged);
      return { ok: true, user: merged };
    }
    return { ok: true };
  }

  var api = {
    signUp: signUp,
    bootstrap: bootstrap,
    signIn: signIn,
    signInWithGoogle: signInWithGoogle,
    signOut: signOut,
    restoreSession: restoreSession,
    requestReset: requestReset,
    updatePassword: updatePassword,
    changePassword: changePassword,
    updateProfile: updateProfile,
    resolveClinics: resolveClinics,
    activeClinicId: activeClinicId,
    setActiveClinic: setActiveClinic,
    getWorkspace: getWorkspace,
    setWorkspace: setWorkspace,
    getSyncMeta: getSyncMeta,
    setSyncMeta: setSyncMeta,
    getCachedUser: getCachedUser,
  };

  // Com a flag ligada, restaura a sessão Auth já na carga (popula o
  // session-cache que o VtStore.currentUser lê de forma síncrona).
  // Com a flag desligada, este arquivo é totalmente inerte.
  if (window.VtAuthV2On()) {
    try { restoreSession(); } catch (e) {}
  }

  return api;
})();
