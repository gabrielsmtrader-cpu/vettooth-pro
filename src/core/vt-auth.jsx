/* ============================================================
   VetTooth Pro — Auth + "banco de dados" local (localStorage)
   Persiste usuários e os dados do app por usuário.
   Exposto em window.VtStore
   ============================================================ */
window.VtStore = (function () {
  const DB_KEY = 'vettooth:db:v1';
  const SESSION_KEY = 'vettooth:session';

  const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

  function loadDB() {
    try {
      const parsed = JSON.parse(localStorage.getItem(DB_KEY));
      if (!isObject(parsed)) return { users: {}, data: {} };
      return {
        ...parsed,
        users: isObject(parsed.users) ? parsed.users : {},
        data: isObject(parsed.data) ? parsed.data : {},
      };
    } catch (e) { return { users: {}, data: {} }; }
  }
  /* Rodada Atendimento & Prontuário (p36, Parte C): saveDB NÃO lança
     mais. Um anexo grande (data URL dentro do JSON único) estoura a
     cota do localStorage (~5 MB) e o setItem lançava
     QuotaExceededError sem tratamento: o autosave do prontuário
     morria no meio (o cabeçalho ficava em "Salvando…") e a
     finalização quebrava EM SILÊNCIO — o Gabriel subiu um anexo e
     "não conseguia finalizar", sem nenhum aviso. Agora a falha fica
     registrada (saveError) e o setData a transforma em aviso
     explícito; quem precisa (a finalização) confere o resultado e
     não finge sucesso. */
  let lastSaveError = null;
  let lastSaveToastAt = 0;
  function saveDB(db) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
      lastSaveError = null;
      return true;
    } catch (e) {
      lastSaveError = { message: (e && e.message) || String(e), at: Date.now() };
      return false;
    }
  }
  function saveError() { return lastSaveError; }

  const CORE_ARRAY_FIELDS = [
    'patients', 'owners', 'atendimentos', 'agendaAppts', 'inventory',
    'vacAgenda', 'propriedades', 'parceiras',
  ];
  const OPTIONAL_ARRAY_FIELDS = [
    'inventoryMoves',
    'contasPagar', 'orcamentos', 'prestadores', 'splitReps', 'accessLog',
    'sedProtocols', 'examPresets', 'diagCfg', 'rxPresets', 'serviceCatalog',
    'team', 'treatments', 'procProtocols', 'consultTypes', 'anamneseCfg',
    'examCfg', 'sistemasCfg',
  ];
  const CORE_OBJECT_FIELDS = ['charts', 'weights', 'vaccines'];
  const OPTIONAL_OBJECT_FIELDS = [
    'agendaCfg', 'anamneseByModel',
    'callbackPrefs', 'catCustom', 'clinic', 'consultInclude', 'consultRoteiros',
    'customConsultModels', 'docTemplates', 'estoqueCfg', 'financeiroCfg',
    'integrations', 'integrationsCfg', 'lgpdCfg',
    'notifCfg', 'odontoCfg', 'odontoDxCfg', 'odontoFindings', 'odontoHistory',
    'odontoGraficos', 'payCfg', 'precos', 'securityCfg', 'signatures',
    'splitCfg', 'sysCfg', 'vtConfig',
  ];

  // Algumas versões antigas podiam salvar o workspace inteiro ou coleções
  // internas em formatos incompatíveis. Repara só a estrutura, preservando
  // todos os registros válidos e campos desconhecidos do usuário.
  function normalizeData(value) {
    let data = value;
    for (let i = 0; i < 2 && typeof data === 'string'; i++) {
      try { data = JSON.parse(data); }
      catch (e) { return emptyData(); }
    }
    if (!isObject(data)) return emptyData();

    let out = data;
    const ensureCopy = () => {
      if (out === data) out = { ...data };
      return out;
    };
    const recoverArray = (field, required) => {
      const valueAtField = data[field];
      if (valueAtField === undefined) {
        if (required) ensureCopy()[field] = [];
        return;
      }
      if (Array.isArray(valueAtField)) {
        if (required) {
          const cleaned = valueAtField.filter(isObject);
          if (cleaned.length !== valueAtField.length) ensureCopy()[field] = cleaned;
        }
        return;
      }
      // Recupera arrays que foram serializados como {"0": ..., "1": ...}.
      if (isObject(valueAtField)) {
        const keys = Object.keys(valueAtField);
        if (keys.length && keys.every((key) => /^\d+$/.test(key))) {
          ensureCopy()[field] = keys.sort((a, b) => Number(a) - Number(b)).map((key) => valueAtField[key]);
          return;
        }
      }
      if (required) ensureCopy()[field] = [];
      else { ensureCopy(); delete out[field]; }
    };

    CORE_ARRAY_FIELDS.forEach((field) => recoverArray(field, true));
    OPTIONAL_ARRAY_FIELDS.forEach((field) => recoverArray(field, false));
    CORE_OBJECT_FIELDS.forEach((field) => {
      if (!isObject(data[field])) ensureCopy()[field] = {};
    });
    OPTIONAL_OBJECT_FIELDS.forEach((field) => {
      if (data[field] !== undefined && !isObject(data[field])) {
        ensureCopy();
        delete out[field];
      }
    });

    const fin = isObject(data.fin) ? data.fin : {};
    const caixa = isObject(fin.caixa) ? fin.caixa : {};
    let tx = Array.isArray(fin.tx) ? fin.tx.filter(isObject) : [];
    if (!Array.isArray(fin.tx) && isObject(fin.tx)) {
      const txKeys = Object.keys(fin.tx);
      if (txKeys.length && txKeys.every((key) => /^\d+$/.test(key))) {
        tx = txKeys.sort((a, b) => Number(a) - Number(b)).map((key) => fin.tx[key]);
      }
    }
    if (!isObject(data.fin) || !isObject(fin.caixa) || !Array.isArray(fin.tx) || tx.length !== fin.tx.length) {
      ensureCopy().fin = {
        ...fin,
        caixa: { open: false, abertura: 0, saldo: 0, ...caixa },
        tx,
      };
    }
    return out;
  }

  // hash simples (não-criptográfico, suficiente p/ protótipo)
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16);
  }

  const norm = (email) => (email || '').trim().toLowerCase();

  function hasRemoteDB() {
    return !!(window.vtDB && window.vtDB.from);
  }

  function waitRemoteDB(timeoutMs = 2500) {
    if (hasRemoteDB()) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        document.removeEventListener('vtDBReady', onReady);
        resolve(ok);
      };
      const onReady = () => finish(true);
      document.addEventListener('vtDBReady', onReady);
      setTimeout(() => finish(hasRemoteDB()), timeoutMs);
    });
  }

  async function remoteGetUser(email) {
    if (!hasRemoteDB()) return null;
    const { data, error } = await window.vtDB
      .from('usuarios_app')
      .select('*')
      .eq('email', email)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  function remoteToLocalUser(u) {
    if (!u) return null;
    return {
      name: u.name || '',
      clinic: u.clinic || '',
      email: u.email,
      pass: u.pass_hash || '',
      perms: Array.isArray(u.perms) ? u.perms : ['Administrador'],
      avatar: u.avatar || '',
      crmv: u.crmv || '',
      crmvUF: u.crmv_uf || '',
      phone: u.phone || '',
      specialty: u.specialty || '',
      createdAt: u.created_at ? new Date(u.created_at).getTime() : Date.now(),
      resetCode: u.reset_code || undefined,
      resetAt: u.reset_at ? new Date(u.reset_at).getTime() : undefined,
    };
  }

  function isDuplicateUserError(error) {
    const msg = (error && (error.message || error.details || String(error))) || '';
    return error && (error.code === '23505' || /duplicate key value|usuarios_app_pkey/i.test(msg));
  }

  async function remoteCreateUser(u, opts) {
    if (!hasRemoteDB()) return;
    const { error } = await window.vtDB.from('usuarios_app').upsert({
      email: u.email,
      name: u.name,
      clinic: u.clinic || '',
      pass_hash: u.pass,
      perms: u.perms || ['Administrador'],
      avatar: u.avatar || '',
      crmv: u.crmv || '',
      crmv_uf: u.crmvUF || '',
      phone: u.phone || '',
      specialty: u.specialty || '',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'email' });
    if (error && opts && opts.ignoreDuplicate && isDuplicateUserError(error)) return;
    if (error) throw error;
  }

  async function remoteUpdateUser(email, patch) {
    if (!hasRemoteDB()) return;
    const out = {};
    if ('name' in patch) out.name = patch.name;
    if ('clinic' in patch) out.clinic = patch.clinic;
    if ('pass' in patch) out.pass_hash = patch.pass;
    if ('perms' in patch) out.perms = patch.perms;
    if ('avatar' in patch) out.avatar = patch.avatar;
    if ('crmv' in patch) out.crmv = patch.crmv;
    if ('crmvUF' in patch) out.crmv_uf = patch.crmvUF;
    if ('phone' in patch) out.phone = patch.phone;
    if ('specialty' in patch) out.specialty = patch.specialty;
    if ('resetCode' in patch) out.reset_code = patch.resetCode || null;
    if ('resetAt' in patch) out.reset_at = patch.resetAt ? new Date(patch.resetAt).toISOString() : null;
    out.updated_at = new Date().toISOString();
    const { error } = await window.vtDB.from('usuarios_app').update(out).eq('email', email);
    if (error) throw error;
  }

  async function register({ name, clinic, email, password, phone }) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.signUp({ name, clinic, email, password, phone });
    const db = loadDB();
    const key = norm(email);
    if (!name || !email || !password) return { ok: false, error: 'Preencha todos os campos.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return { ok: false, error: 'Email inválido.' };
    if (password.length < 6) return { ok: false, error: 'A senha deve ter ao menos 6 caracteres.' };
    await waitRemoteDB();
    try {
      const remote = await remoteGetUser(key);
      if (remote) return { ok: false, error: 'Este email já possui cadastro.' };
    } catch (e) {
      return { ok: false, error: 'Não foi possível verificar o cadastro no Supabase: ' + e.message };
    }
    if (db.users[key]) return { ok: false, error: 'Este email já possui cadastro neste navegador. Tente entrar ou redefinir a senha.' };
    db.users[key] = { name, clinic: clinic || '', email: key, pass: hash(password), perms: ['Administrador'], createdAt: Date.now() };
    db.data[key] = emptyData();
    saveDB(db);
    setSession(key);
    try {
      await remoteCreateUser(db.users[key]);
      if (hasRemoteDB()) {
        await window.vtDB.from('dados_clinica').upsert({
          email: key,
          payload: db.data[key],
          updated_at: new Date().toISOString(),
        });
      }
    } catch (e) {
      delete db.users[key];
      delete db.data[key];
      saveDB(db);
      clearSession();
      return { ok: false, error: 'Cadastro local criado, mas falhou ao salvar no Supabase: ' + e.message };
    }
    return { ok: true, user: publicUser(db.users[key]) };
  }

  async function login({ email, password }) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.signIn({ email, password });
    const db = loadDB();
    const key = norm(email);
    let u = db.users[key];
    if (!u) await waitRemoteDB();
    if (!u && hasRemoteDB()) {
      try {
        const remote = await remoteGetUser(key);
        if (remote) {
          u = remoteToLocalUser(remote);
          db.users[key] = u;
          if (!db.data[key]) db.data[key] = emptyData();
          saveDB(db);
        }
      } catch (e) {
        return { ok: false, error: 'Servidor de login (Supabase) indisponível no momento. Restaure o projeto no Supabase ou tente entrar pelo aparelho/navegador onde você já acessou antes. (' + e.message + ')' };
      }
    }
    await waitRemoteDB();
    if (hasRemoteDB()) {
      try {
        const remote = await remoteGetUser(key);
        if (remote) {
          const remoteUser = remoteToLocalUser(remote);
          if (remoteUser.pass === hash(password)) {
            u = remoteUser;
            db.users[key] = u;
            if (!db.data[key]) db.data[key] = emptyData();
            saveDB(db);
          }
        } else if (u) {
          await remoteCreateUser(u, { ignoreDuplicate: true });
        }
      } catch (e) {
        // Supabase fora do ar não pode travar quem já tem usuário local:
        // segue para a validação local da senha logo abaixo.
        console.warn('[VtStore] Supabase indisponível; seguindo com login local:', e.message);
      }
    }
    if (!u) return { ok: false, error: 'Usuário não encontrado.' };
    if (u.pass !== hash(password)) return { ok: false, error: 'Senha incorreta.' };
    setSession(key);
    return { ok: true, user: publicUser(u) };
  }

  function publicUser(u) { return { name: u.name, clinic: u.clinic, email: u.email, perms: u.perms || ['Administrador'], avatar: u.avatar || '', crmv: u.crmv || '', crmvUF: u.crmvUF || '' }; }

  // workspace vazio — começa só com os dados reais do próprio usuário
  function emptyData() {
    return {
      patients: [], owners: [], charts: {}, atendimentos: [],
      agendaAppts: [], inventory: [], weights: {}, vaccines: {}, vacAgenda: [],
      propriedades: [], parceiras: [],
      fin: { caixa: { open: false, abertura: 0, saldo: 0 }, tx: [] },
    };
  }

  // exporta TODOS os dados do usuário logado (backup)
  function exportData() {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      const cachedUser = window.VtAuth2.getCachedUser();
      if (!cachedUser) return null;
      return { exportedAt: new Date().toISOString(), user: cachedUser, data: window.VtAuth2.getWorkspace() || {} };
    }
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return null;
    const db = loadDB();
    return { exportedAt: new Date().toISOString(), user: publicUser(db.users[key] || {}), data: db.data[key] || {} };
  }
  // importa/restaura dados no usuário logado (merge ou substituição)
  function importData(payload, mode) {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      if (!window.VtAuth2.getCachedUser() || !payload || !payload.data) return { ok: false, error: 'Backup inválido.' };
      const incomingV2 = isObject(payload.data) ? payload.data : normalizeData(payload.data);
      const mergedV2 = mode === 'replace'
        ? normalizeData(incomingV2)
        : normalizeData({ ...normalizeData(window.VtAuth2.getWorkspace()), ...incomingV2 });
      return window.VtAuth2.setWorkspace(mergedV2) ? { ok: true } : { ok: false, error: 'Não foi possível salvar o backup.' };
    }
    const key = localStorage.getItem(SESSION_KEY);
    if (!key || !payload || !payload.data) return { ok: false, error: 'Backup inválido.' };
    const db = loadDB();
    const incoming = isObject(payload.data) ? payload.data : normalizeData(payload.data);
    db.data[key] = mode === 'replace'
      ? normalizeData(incoming)
      : normalizeData({ ...normalizeData(db.data[key]), ...incoming });
    saveDB(db);
    return { ok: true };
  }
  // altera a senha do usuário logado
  async function changePassword(atual, nova) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.changePassword(atual, nova);
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return { ok: false, error: 'Sessão expirada.' };
    const db = loadDB();
    const u = db.users[key];
    if (!u || u.pass !== hash(atual)) return { ok: false, error: 'Senha atual incorreta.' };
    if (!nova || nova.length < 6) return { ok: false, error: 'Nova senha precisa de 6+ caracteres.' };
    u.pass = hash(nova); saveDB(db);
    try { await remoteUpdateUser(key, { pass: u.pass }); }
    catch (e) { return { ok: false, error: 'Senha local alterada, mas falhou no Supabase: ' + e.message }; }
    return { ok: true };
  }

  // recuperação de senha por "email" (gera código; sem servidor, exibe no fluxo)
  async function requestReset(email) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.requestReset(email);
    const db = loadDB();
    const key = norm(email);
    if (!db.users[key] && hasRemoteDB()) {
      try {
        const remote = await remoteGetUser(key);
        if (remote) { db.users[key] = remoteToLocalUser(remote); saveDB(db); }
      } catch (e) { return { ok: false, error: 'Falha ao consultar Supabase: ' + e.message }; }
    }
    if (!db.users[key]) return { ok: false, error: 'Não há conta com este email.' };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.users[key].resetCode = code;
    db.users[key].resetAt = Date.now();
    saveDB(db);
    try { await remoteUpdateUser(key, { resetCode: code, resetAt: db.users[key].resetAt }); }
    catch (e) { return { ok: false, error: 'Falha ao salvar código no Supabase: ' + e.message }; }
    return { ok: true, code, email: key, name: db.users[key].name };
  }
  async function confirmReset(email, code, nova) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return { ok: false, error: 'Na nova autenticação, a redefinição de senha é feita pelo link enviado ao seu e-mail. Toque em "Esqueci a senha" e use o link recebido.' };
    const db = loadDB();
    const key = norm(email);
    const u = db.users[key];
    if (!u || !u.resetCode) return { ok: false, error: 'Solicite um novo código.' };
    if (String(code).trim() !== u.resetCode) return { ok: false, error: 'Código incorreto.' };
    if (Date.now() - (u.resetAt || 0) > 30 * 60 * 1000) return { ok: false, error: 'Código expirado. Solicite outro.' };
    if (!nova || nova.length < 6) return { ok: false, error: 'Nova senha precisa de 6+ caracteres.' };
    u.pass = hash(nova); delete u.resetCode; delete u.resetAt; saveDB(db);
    try { await remoteUpdateUser(key, { pass: u.pass, resetCode: null, resetAt: null }); }
    catch (e) { return { ok: false, error: 'Senha local redefinida, mas falhou no Supabase: ' + e.message }; }
    return { ok: true };
  }

  function setSession(key) { localStorage.setItem(SESSION_KEY, key); }
  function clearSession() { localStorage.removeItem(SESSION_KEY); }
  function currentUser() {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.getCachedUser();
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return null;
    const db = loadDB();
    return db.users[key] ? publicUser(db.users[key]) : null;
  }

  // ---- dados do app por usuário ----
  function getData() {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      if (!window.VtAuth2.getCachedUser()) return null;
      let ws = window.VtAuth2.getWorkspace();
      if (!ws) { ws = emptyData(); window.VtAuth2.setWorkspace(ws); }
      const normalizedV2 = normalizeData(ws);
      if (normalizedV2 !== ws) window.VtAuth2.setWorkspace(normalizedV2);
      return normalizedV2;
    }
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return null;
    const db = loadDB();
    if (!db.data[key]) { db.data[key] = emptyData(); saveDB(db); }
    const normalized = normalizeData(db.data[key]);
    if (normalized !== db.data[key]) { db.data[key] = normalized; saveDB(db); }
    return normalized;
  }
  function setData(patch) {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      if (!window.VtAuth2.getCachedUser()) return false;
      const nextV2 = normalizeData({ ...normalizeData(window.VtAuth2.getWorkspace()), ...(isObject(patch) ? patch : {}) });
      const okV2 = window.VtAuth2.setWorkspace(nextV2);
      if (!okV2) {
        const agoraV2 = Date.now();
        if (agoraV2 - lastSaveToastAt > 10000 && typeof window !== 'undefined' && typeof window.vtToast === 'function') {
          lastSaveToastAt = agoraV2;
          window.vtToast('Não foi possível salvar: o armazenamento local do app está cheio. Anexos grandes são a causa mais comum — remova ou reduza o anexo maior para voltar a salvar.', 'err');
        }
        return false;
      }
      return true;
    }
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return false;
    const db = loadDB();
    db.data[key] = normalizeData({ ...normalizeData(db.data[key]), ...(isObject(patch) ? patch : {}) });
    const ok = saveDB(db);
    if (!ok) {
      // Aviso explícito (com trava de repetição: o autosave chama
      // setData a cada 650 ms e não pode empilhar o mesmo alerta).
      const agora = Date.now();
      if (agora - lastSaveToastAt > 10000 && typeof window !== 'undefined' && typeof window.vtToast === 'function') {
        lastSaveToastAt = agora;
        window.vtToast('Não foi possível salvar: o armazenamento local do app está cheio. Anexos grandes são a causa mais comum — remova ou reduza o anexo maior para voltar a salvar.', 'err');
      }
      return false;
    }
    return true;
  }

  // Reexecuta a migração estrutural de forma segura a partir da tela de erro.
  function repairData() {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      if (!window.VtAuth2.getCachedUser()) return false;
      window.VtAuth2.setWorkspace(normalizeData(window.VtAuth2.getWorkspace()));
      return true;
    }
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return false;
    const db = loadDB();
    db.data[key] = normalizeData(db.data[key]);
    saveDB(db);
    return true;
  }

  // ---- migração segura: nunca apaga dados existentes em atualizações ----
  function migrate() {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      if (!window.VtAuth2.getCachedUser()) return;
      const wsM = window.VtAuth2.getWorkspace();
      if (!wsM) return;
      const dM = normalizeData(wsM);
      const defaultsM = {
        patients: [], owners: [], charts: {}, atendimentos: [],
        agendaAppts: [], inventory: [], weights: {}, vaccines: {}, vacAgenda: [],
        propriedades: [], parceiras: [],
        fin: { caixa: { open: false, abertura: 0, saldo: 0 }, tx: [] },
      };
      let changedM = dM !== wsM;
      Object.keys(defaultsM).forEach((k) => { if (dM[k] === undefined) { dM[k] = defaultsM[k]; changedM = true; } });
      if (changedM) window.VtAuth2.setWorkspace(dM);
      return;
    }
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return;
    const db = loadDB();
    if (!db.data[key]) return;
    const d = normalizeData(db.data[key]);
    const wasNormalized = d !== db.data[key];
    if (wasNormalized) db.data[key] = d;
    // garante que chaves novas existam sem sobrescrever as do usuário
    const defaults = {
      patients: [], owners: [], charts: {}, atendimentos: [],
      agendaAppts: [], inventory: [], weights: {}, vaccines: {}, vacAgenda: [],
      propriedades: [], parceiras: [],
      fin: { caixa: { open: false, abertura: 0, saldo: 0 }, tx: [] },
    };
    let changed = wasNormalized;
    Object.keys(defaults).forEach((k) => { if (d[k] === undefined) { d[k] = defaults[k]; changed = true; } });
    if (changed) saveDB(db);
  }

  // atualiza dados do perfil do usuário logado (avatar, nome, etc.)
  async function updateProfile(patch) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.updateProfile(patch);
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return { ok: false };
    const db = loadDB();
    const u = db.users[key];
    if (!u) return { ok: false };
    Object.assign(u, patch || {});
    saveDB(db);
    try { await remoteUpdateUser(key, patch || {}); }
    catch (e) { console.warn('[VtStore] updateProfile Supabase:', e.message); }
    return { ok: true };
  }

  // login social (novo, §2.3): só existe no v2; no legado, erro orientando.
  async function loginGoogle() {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.signInWithGoogle();
    return { ok: false, error: 'Login com Google indisponível no momento.' };
  }

  // nova senha pela sessão de recuperação do link de e-mail (novo, §2.3)
  async function updatePassword(nova) {
    if (window.VtAuthV2On && window.VtAuthV2On()) return window.VtAuth2.updatePassword(nova);
    return { ok: false, error: 'Disponível apenas na nova autenticação.' };
  }

  // logout: no legado chama clearSession() (idêntico ao antigo
  // `logout: clearSession`); no v2 encerra a sessão Auth e também
  // limpa a sessão legada, por segurança.
  function logout() {
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      const p = window.VtAuth2.signOut();
      clearSession();
      return p;
    }
    clearSession();
  }

  return { register, login, loginGoogle, logout, currentUser, getData, setData, repairData, exportData, importData, changePassword, updatePassword, updateProfile, requestReset, confirmReset, migrate, saveError, _loadDB: loadDB, _normalizeData: normalizeData };
})();
