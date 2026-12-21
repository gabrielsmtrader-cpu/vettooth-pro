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
    'notifCfg', 'onboardingCfg', 'saasAssinatura', 'odontoCfg', 'odontoDxCfg', 'odontoFindings', 'odontoHistory',
    'odontoExams', 'odontoGraficos', 'payCfg', 'precos', 'securityCfg', 'signatures',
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

  /* ── Validação do cadastro (p40) ─────────────────────────────
     Regra ÚNICA da tela e da função: o que a tela de "Criar conta"
     aceita é exatamente o que register() aceita — a tela usa esta
     mesma validateSignup para liberar cada passo. Antes, o cadastro
     aceitava nome infinito e qualquer texto em tudo, e o telefone
     nem era gravado pelo register(). Os validadores de documento
     replicam o algoritmo de validCPF/validCNPJ de vt-fields.jsx
     para a regra valer aqui sem depender da ordem de carga dos
     scripts. Parâmetros registrados em rodadaCadastroValidacao/
     AUDITORIA.md (nome 3–80 só letras; clínica opcional 2–80;
     WhatsApp = celular BR 11 dígitos com 9; senha mín. 6; CRMV
     4–6 dígitos ou alternativa de clínica; CPF/CNPJ sempre
     obrigatório, com dígitos verificadores). */
  /* ── Roles da plataforma (p42) ───────────────────────────────
     Papel de plataforma da conta: 'admin' | 'developer' | 'user'.
     É DADO do registro (campo role no local e coluna role em
     usuarios_app), NUNCA derivado do e-mail — nenhuma regra aqui
     compara e-mail para decidir acesso; o primeiro admin nasce
     de um seed de dados (SQL 001 da rodada, idempotente). Conta
     sem role (todas as antigas) vale 'user' por normRole —
     migração sem tocar em registro nenhum. As roles de PLANO
     (Fase 1) não são este campo: vivem em
     saas_assinaturas.plano_id (spec §3.4). No cutover da auth
     v2 (p38): admin/developer → app_admins; user →
     clinic_members (auditoria da rodada). */
  const VT_ROLES = ['admin', 'developer', 'user'];
  window.VtRoles = VT_ROLES;
  function normRole(r) { return VT_ROLES.indexOf(r) >= 0 ? r : 'user'; }
  function roleOf(u) { return normRole(u && u.role); }
  function normAccStatus(s) { return s === 'bloqueado' ? 'bloqueado' : 'ativo'; }
  function canAccessAdmin(role) { const r = normRole(role); return r === 'admin' || r === 'developer'; }
  function canManageUsers(role) { return normRole(role) === 'admin'; }
  function previewRolesFor(role) {
    const r = normRole(role);
    if (r === 'admin') return ['developer', 'user'];
    if (r === 'developer') return ['user'];
    return [];
  }
  // Role que a interface mostra: a prévia ("passear entre as
  // roles") troca só a VISÃO — função pura, não grava nada e
  // nenhuma ação feita nela muda de dono (é a conta real).
  function effectiveRole(realRole, previewRole) {
    return previewRole ? normRole(previewRole) : normRole(realRole);
  }

  const SIGNUP_SPECIALTIES = ['Odontologia Veterinária', 'Clínica Geral', 'Cirurgia', 'Diagnóstico por Imagem', 'Oncologia', 'Cardiologia', 'Dermatologia', 'Oftalmologia', 'Neurologia', 'Endocrinologia', 'Outro'];
  window.VtSpecialties = SIGNUP_SPECIALTIES;

  const onlyDigits = (v) => String(v == null ? '' : v).replace(/\D/g, '');

  function validSignupName(v) {
    const s = String(v || '').trim();
    if (s.length < 3 || s.length > 80) return false;
    return /^[\p{L}][\p{L}\s.'-]*$/u.test(s);
  }
  function validSignupClinic(v) {
    const s = String(v || '').trim();
    if (!s) return true; // clínica é opcional
    if (s.length < 2 || s.length > 80) return false;
    return /^[\p{L}\d][\p{L}\d\s&.'\/()-]*$/u.test(s);
  }
  function validSignupEmail(v) {
    const s = String(v || '').trim();
    if (!s || s.length > 254) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
  }
  function validCelBR(v) {
    if (/[^\d\s()\-+]/.test(String(v || ''))) return false; // letra não entra
    const d = onlyDigits(v);
    if (d.length !== 11) return false;
    const ddd = parseInt(d.slice(0, 2), 10);
    if (!(ddd >= 11 && ddd <= 99)) return false;
    return d.charAt(2) === '9'; // celular: assinante 9XXXX-XXXX
  }
  function maskCelBR(v) { // mesma máscara de maskPhone (vt-fields)
    const d = onlyDigits(v).slice(0, 11);
    if (d.length <= 10) {
      return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
    }
    return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
  }
  function validCPFDoc(v) { // mesmo algoritmo de validCPF (vt-fields)
    const c = onlyDigits(v);
    if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
    let s = 0;
    for (let i = 0; i < 9; i++) s += parseInt(c[i], 10) * (10 - i);
    let r = (s * 10) % 11; if (r === 10) r = 0;
    if (r !== parseInt(c[9], 10)) return false;
    s = 0;
    for (let i = 0; i < 10; i++) s += parseInt(c[i], 10) * (11 - i);
    r = (s * 10) % 11; if (r === 10) r = 0;
    return r === parseInt(c[10], 10);
  }
  function validCNPJDoc(v) { // mesmo algoritmo de validCNPJ (vt-fields)
    const c = onlyDigits(v);
    if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
    const calc = (base) => {
      let len = base.length - 7, sum = 0;
      for (let i = base.length; i >= 1; i--) {
        sum += parseInt(base[base.length - i], 10) * len--;
        if (len < 2) len = 9;
      }
      const r = sum % 11;
      return r < 2 ? 0 : 11 - r;
    };
    const d1 = calc(c.slice(0, 12));
    const d2 = calc(c.slice(0, 12) + d1);
    return c === c.slice(0, 12) + '' + d1 + d2;
  }
  function maskDocBR(v) { // máscara por tamanho: CPF ou CNPJ (vt-fields)
    const d = onlyDigits(v).slice(0, 14);
    if (d.length <= 11) {
      return d
        .replace(/^(\d{3})(\d)/, '$1.$2')
        .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
        .replace(/\.(\d{3})(\d)/, '.$1-$2');
    }
    return d
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }
  function validDocBR(v) {
    if (/[^\d\s.\/-]/.test(String(v || ''))) return false; // letra não entra
    const d = onlyDigits(v);
    if (d.length === 11) return validCPFDoc(d);
    if (d.length === 14) return validCNPJDoc(d);
    return false;
  }

  // fase 'passo1' valida só os dados básicos; sem fase, valida tudo.
  function validateSignup(d, fase) {
    const data = d || {};
    const name = String(data.name || '').trim();
    if (!name) return { ok: false, error: 'Informe o seu nome.' };
    if (!validSignupName(name)) return { ok: false, error: 'Nome inválido: use de 3 a 80 caracteres, somente letras e espaços.' };
    const clinic = String(data.clinic || '').trim();
    if (clinic && !validSignupClinic(clinic)) return { ok: false, error: 'Nome da clínica inválido: use de 2 a 80 caracteres (letras, números e pontuação comum).' };
    const email = norm(data.email);
    if (!email) return { ok: false, error: 'Informe o seu e-mail.' };
    if (!validSignupEmail(email)) return { ok: false, error: 'E-mail inválido: confira o endereço (precisa de @ e de um domínio válido, ex.: nome@gmail.com).' };
    if (!data.phone || !String(data.phone).trim()) return { ok: false, error: 'Informe o seu WhatsApp/celular.' };
    if (!validCelBR(data.phone)) return { ok: false, error: 'WhatsApp inválido: informe um celular com DDD no formato (11) 99999-9999.' };
    if (!data.password) return { ok: false, error: 'Informe uma senha.' };
    if (String(data.password).length < 6) return { ok: false, error: 'A senha deve ter ao menos 6 caracteres.' };
    if (fase === 'passo1') return { ok: true };
    const specialty = String(data.specialty || '').trim();
    if (specialty && SIGNUP_SPECIALTIES.indexOf(specialty) < 0) return { ok: false, error: 'Especialidade inválida: escolha uma opção da lista.' };
    const noCrmv = !!data.noCrmv;
    const crmvRaw = String(data.crmv || '').trim();
    const crmv = onlyDigits(crmvRaw);
    if (!noCrmv) {
      if (crmvRaw && /\D/.test(crmvRaw)) return { ok: false, error: 'CRMV inválido: use somente números (4 a 6 dígitos).' };
      if (!crmv) return { ok: false, error: 'Informe o seu CRMV (somente números) ou marque a opção "Não tenho CRMV — cadastro de clínica".' };
      if (!/^\d{4,6}$/.test(crmv)) return { ok: false, error: 'CRMV inválido: use somente números (4 a 6 dígitos).' };
      const uf = String(data.crmvUF || '').trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(uf)) return { ok: false, error: 'Selecione a UF do CRMV.' };
    }
    if (!data.cpfCnpj || !String(data.cpfCnpj).trim()) return { ok: false, error: 'Informe o CPF ou CNPJ.' };
    if (!validDocBR(data.cpfCnpj)) return { ok: false, error: 'CPF/CNPJ inválido: confira os números digitados.' };
    return { ok: true };
  }

  // Normaliza o que será gravado: nome/clínica sem espaços extras,
  // telefone e documento com a máscara oficial, CRMV só dígitos.
  function normalizeSignup(d) {
    const data = d || {};
    const noCrmv = !!data.noCrmv;
    return {
      name: String(data.name || '').trim(),
      clinic: String(data.clinic || '').trim(),
      email: norm(data.email),
      password: data.password || '',
      phone: maskCelBR(data.phone || ''),
      specialty: String(data.specialty || '').trim(),
      crmv: noCrmv ? '' : onlyDigits(data.crmv),
      crmvUF: noCrmv ? '' : String(data.crmvUF || 'SP').trim().toUpperCase(),
      cpfCnpj: maskDocBR(data.cpfCnpj || ''),
      noCrmv,
    };
  }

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
      cpfCnpj: u.cpf_cnpj || u.cpfCnpj || '',
      specialty: u.specialty || '',
      role: normRole(u.role),
      status: normAccStatus(u.status),
      createdAt: u.created_at ? new Date(u.created_at).getTime() : Date.now(),
      resetCode: u.reset_code || undefined,
      resetAt: u.reset_at ? new Date(u.reset_at).getTime() : undefined,
    };
  }

  function isDuplicateUserError(error) {
    const msg = (error && (error.message || error.details || String(error))) || '';
    return error && (error.code === '23505' || /duplicate key value|usuarios_app_pkey/i.test(msg));
  }

  // usuarios_app ainda não tem a coluna cpf_cnpj (SQL da p40 não
  // aplicado): o erro do PostgREST cita a coluna. Nesse caso o
  // cadastro é refeito SEM o documento — ele fica no registro local
  // e nada quebra; criada a coluna, o espelho grava sozinho.
  function isMissingDocColumnError(error) {
    const msg = (error && (error.message || error.details || String(error))) || '';
    return /cpf_cnpj/i.test(msg);
  }

  // Colunas novas que o servidor pode ainda não ter (o SQL das
  // rodadas é entregue e nem sempre aplicado): cpf_cnpj (p40),
  // role e status (p42). O erro do PostgREST cita a coluna que
  // falta; o espelho retira as citadas e tenta de novo, sem
  // quebrar o cadastro/login — o dado fica no registro local.
  const OPTIONAL_REMOTE_COLUMNS = ['cpf_cnpj', 'role', 'status'];
  function missingOptionalColumns(error) {
    const msg = ((error && (error.message || error.details || String(error))) || '').toLowerCase();
    return OPTIONAL_REMOTE_COLUMNS.filter((c) => msg.indexOf(c) >= 0);
  }

  async function remoteCreateUser(u, opts) {
    if (!hasRemoteDB()) return;
    const payload = {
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
      // p48: role/status são dados do SERVIDOR e NÃO entram neste
      // upsert. Num insert, valem os defaults das colunas ('user' /
      // 'ativo' — o cadastro novo nasce assim); num conflito sobre
      // um registro que já existe, os campos omitidos são
      // preservados — nenhum fluxo de escrita do app rebaixa ou
      // apaga a role/status que o servidor (seed/painel) gravou.
      updated_at: new Date().toISOString(),
    };
    if (u.cpfCnpj) payload.cpf_cnpj = u.cpfCnpj;
    let result = await window.vtDB.from('usuarios_app').upsert(payload, { onConflict: 'email' });
    for (let tent = 0; result.error && tent < 3; tent++) {
      const missing = missingOptionalColumns(result.error).filter((c) => c in payload);
      if (!missing.length) break;
      missing.forEach((c) => { delete payload[c]; });
      result = await window.vtDB.from('usuarios_app').upsert(payload, { onConflict: 'email' });
    }
    if (result.error && opts && opts.ignoreDuplicate && isDuplicateUserError(result.error)) return;
    if (result.error) throw result.error;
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
    if ('cpfCnpj' in patch) out.cpf_cnpj = patch.cpfCnpj || null;
    if ('specialty' in patch) out.specialty = patch.specialty;
    if ('role' in patch) out.role = normRole(patch.role);
    if ('status' in patch) out.status = normAccStatus(patch.status);
    if ('resetCode' in patch) out.reset_code = patch.resetCode || null;
    if ('resetAt' in patch) out.reset_at = patch.resetAt ? new Date(patch.resetAt).toISOString() : null;
    out.updated_at = new Date().toISOString();
    let updResult = await window.vtDB.from('usuarios_app').update(out).eq('email', email);
    for (let tent = 0; updResult.error && tent < 3; tent++) {
      const missing = missingOptionalColumns(updResult.error).filter((c) => c in out);
      if (!missing.length) break;
      missing.forEach((c) => { delete out[c]; });
      updResult = await window.vtDB.from('usuarios_app').update(out).eq('email', email);
    }
    if (updResult.error) throw updResult.error;
  }

  async function register(input) {
    const data = input || {};
    // p40: a validação roda ANTES de qualquer caminho (legado ou
    // auth v2) — nenhum chamador cria cadastro inválido.
    const check = validateSignup(data);
    if (!check.ok) return check;
    const n = normalizeSignup(data);
    if (window.VtAuthV2On && window.VtAuthV2On()) {
      return window.VtAuth2.signUp({
        name: n.name, clinic: n.clinic, email: n.email, password: n.password,
        phone: n.phone, crmv: n.crmv, crmvUF: n.crmvUF, specialty: n.specialty,
        cpfCnpj: n.cpfCnpj, noCrmv: n.noCrmv,
      });
    }
    const db = loadDB();
    const key = n.email;
    await waitRemoteDB();
    try {
      const remote = await remoteGetUser(key);
      if (remote) return { ok: false, error: 'Este email já possui cadastro.' };
    } catch (e) {
      return { ok: false, error: 'Não foi possível verificar o cadastro no Supabase: ' + e.message };
    }
    if (db.users[key]) return { ok: false, error: 'Este email já possui cadastro neste navegador. Tente entrar ou redefinir a senha.' };
    db.users[key] = {
      name: n.name, clinic: n.clinic, email: key, pass: hash(n.password),
      perms: ['Administrador'], phone: n.phone, crmv: n.crmv, crmvUF: n.crmvUF,
      specialty: n.specialty, cpfCnpj: n.cpfCnpj, role: 'user', status: 'ativo', createdAt: Date.now(),
    };
    /* p41: conta NOVA nasce com o assistente de primeiro acesso
       pendente. A marca mora no workspace (viaja na sincronização)
       e é o gatilho do onboarding — contas que já existiam nunca a
       recebem, logo nunca veem o assistente nem o filtro de
       especialidades do atendimento. */
    /* p46: conta nova nasce SEM tipos de atendimento — consultTypes: []
       gravado no workspace que nasce. Sem o campo, window.vtConsults()
       cai no fallback window.VtData.consultTypes (catálogo embutido no
       código, mutável na sessão por vtSaveConsults) e o usuário novo
       "herda" tipos que nunca cadastrou; com o campo presente, mesmo
       vazio, a lista é a dele e só cresce pelo que ele configurar
       (onboarding passo 3 / Configurações › Tipos de consulta). O
       carimbo fica SÓ aqui: emptyData()/login()/getData() servem a
       contas existentes e não podem marcar um workspace legado como
       "configurado vazio". */
    db.data[key] = Object.assign(emptyData(), { consultTypes: [], onboardingCfg: { pending: true, done: false, specialties: null, createdAt: Date.now() } });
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
    // p42: conta bloqueada pelo painel admin não entra — a
    // conferência é depois da senha, para não vazar o status.
    if (normAccStatus(u.status) === 'bloqueado') return { ok: false, error: 'Conta bloqueada. Fale com o suporte do VetTooth Pro.' };
    setSession(key);
    return { ok: true, user: publicUser(u) };
  }

  function publicUser(u) { return { name: u.name, clinic: u.clinic, email: u.email, perms: u.perms || ['Administrador'], avatar: u.avatar || '', crmv: u.crmv || '', crmvUF: u.crmvUF || '', phone: u.phone || '', specialty: u.specialty || '', role: normRole(u.role), status: normAccStatus(u.status) }; }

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

  /* p48: role/status são dados do SERVIDOR — a restauração de
     sessão (currentUser) lê só o registro local, que pode ser
     anterior à role existir (ou a um seed/mudança feita no
     painel). Sem reler o servidor, o aparelho fica com a cópia
     velha e o botão Admin some mesmo com o servidor certo.
     Esta função relê SÓ role/status do registro do servidor e os
     funde no registro local, sem tocar em nenhum outro campo —
     em especial a senha local, que é a que vale no login offline.
     Retorna { user } com o registro fresco, { blocked: true } se
     o servidor diz que a conta foi bloqueada (a sessão cai, como
     no login), ou null quando não há o que atualizar (sem sessão,
     sem servidor, offline ou registro remoto inexistente). */
  async function refreshSessionRole() {
    if (window.VtAuthV2On && window.VtAuthV2On()) return null;
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return null;
    await waitRemoteDB();
    if (!hasRemoteDB()) return null;
    let remote;
    try { remote = await remoteGetUser(key); } catch (e) { return null; }
    if (!remote) return null;
    const role = normRole(remote.role);
    const status = normAccStatus(remote.status);
    if (status === 'bloqueado') { clearSession(); return { blocked: true }; }
    const db = loadDB();
    const u = db.users[key];
    if (!u) return null;
    if (u.role !== role || u.status !== status) {
      u.role = role;
      u.status = status;
      saveDB(db);
    }
    return { user: publicUser(u) };
  }

  /* p41: dados do cadastro do usuário logado para o pré-preenchimento
     do onboarding — inclui o cpfCnpj, que o publicUser NÃO expõe
     (a UI de perfil não lê documento). Uso interno do assistente. */
  function signupProfile() {
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return {};
    const db = loadDB();
    const u = db.users[key];
    if (!u) return {};
    return {
      name: u.name || '', clinic: u.clinic || '', phone: u.phone || '',
      crmv: u.crmv || '', crmvUF: u.crmvUF || '', specialty: u.specialty || '',
      cpfCnpj: u.cpfCnpj || '',
    };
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

  /* ── Painel Admin (p42) ────────────────────────────────────
     Quem chama decide pela ROLE do ator (dado do registro da
     sessão), nunca pelo e-mail. A projeção da lista de usuários
     NUNCA inclui pass_hash nem códigos de recuperação. O painel
     só LÊ saas_assinaturas/saas_incidentes; quem escreve nelas
     é o onboarding (p41) e, na Fase 1, as ações da spec §4. */
  function adminActor() {
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return null;
    const db = loadDB();
    return db.users[key] || null;
  }

  // Normaliza uma linha de saas_assinaturas (spec §3.4) para o
  // que o painel exibe; sem linha, null (o painel mostra o
  // estado real "sem assinatura"). periodo_fim é o vencimento —
  // na trial, quem grava (passo 5 do onboarding) o iguala ao
  // trial_fim, então o vencimento exibido é o fim do teste.
  function assinaturaResumo(row) {
    if (!row) return null;
    const trialFimMs = row.trial_fim ? new Date(row.trial_fim).getTime() : null;
    return {
      status: row.status || 'sem_assinatura',
      planoId: row.plano_id || '',
      ciclo: row.ciclo || '',
      valor: (row.preco_snapshot === null || row.preco_snapshot === undefined || row.preco_snapshot === '') ? null : Number(row.preco_snapshot),
      formaPagamento: row.forma_pagamento || '',
      vencimento: row.periodo_fim || null,
      trialInicio: row.trial_inicio || null,
      trialFim: row.trial_fim || null,
      diasTrialRestantes: (row.status === 'trial' && trialFimMs) ? Math.max(0, Math.ceil((trialFimMs - Date.now()) / 86400000)) : null,
    };
  }

  function tempoDeCasa(createdAt, agoraMs) {
    const ini = Number(createdAt) || 0;
    if (!ini) return { dias: null, rotulo: '—' };
    const agora = agoraMs || Date.now();
    const dias = Math.max(0, Math.floor((agora - ini) / 86400000));
    let rotulo;
    if (dias <= 0) rotulo = 'hoje';
    else if (dias === 1) rotulo = 'há 1 dia';
    else if (dias < 30) rotulo = 'há ' + dias + ' dias';
    else if (dias < 365) { const m = Math.floor(dias / 30); rotulo = 'há ' + m + (m === 1 ? ' mês' : ' meses'); }
    else { const a = Math.floor(dias / 365); rotulo = 'há ' + a + (a === 1 ? ' ano' : ' anos'); }
    return { dias, rotulo };
  }

  async function adminListUsers() {
    const actor = adminActor();
    if (!actor) return { ok: false, error: 'Sessão expirada.' };
    if (!canAccessAdmin(actor.role)) return { ok: false, error: 'Acesso restrito à administração.' };
    if (!hasRemoteDB()) await waitRemoteDB();
    if (!hasRemoteDB()) return { ok: false, error: 'Sem conexão com o servidor para listar os usuários.' };
    let rows;
    try {
      const res = await window.vtDB.from('usuarios_app').select('*').order('created_at', { ascending: true });
      if (res.error) throw res.error;
      rows = res.data || [];
    } catch (e) {
      return { ok: false, error: 'Não foi possível listar os usuários: ' + e.message };
    }
    // A tabela de assinaturas pode ainda não existir no servidor
    // (SQL da rodada não aplicado): o painel avisa e mostra o
    // estado real de cada usuário, sem inventar dado.
    let assinaturas = null;
    try {
      const r = await window.vtDB.from('saas_assinaturas').select('*');
      if (!r.error) assinaturas = r.data || [];
    } catch (e) { assinaturas = null; }
    const porEmail = {};
    (assinaturas || []).forEach((a) => {
      const k = norm(a && a.usuario_email);
      if (!k) return;
      const atual = porEmail[k];
      if (!atual || new Date(a.created_at || 0).getTime() >= new Date(atual.created_at || 0).getTime()) porEmail[k] = a;
    });
    const users = rows.map((row) => {
      const u = remoteToLocalUser(row);
      const proj = publicUser(u);
      proj.cpfCnpj = u.cpfCnpj || '';
      proj.createdAt = u.createdAt;
      proj.assinatura = assinaturas ? assinaturaResumo(porEmail[norm(row.email)] || null) : null;
      return proj;
    });
    return { ok: true, users, assinaturasDisponiveis: !!assinaturas, geradoEm: Date.now() };
  }


  // Lista TODAS as linhas de saas_assinaturas (a seção
  // Assinaturas da Área Admin), normalizadas pelo mesmo
  // assinaturaResumo da p42 + a conta dona da linha. Só a
  // tabela da plataforma: workspace de clínica não é lido
  // aqui (trava de fronteira da p52). Sem a tabela no
  // servidor, devolve disponiveis=false e lista vazia — o
  // estado honesto de módulo inativo, sem inventar linha.
  async function adminListAssinaturas() {
    const actor = adminActor();
    if (!actor) return { ok: false, error: 'Sessão expirada.' };
    if (!canAccessAdmin(actor.role)) return { ok: false, error: 'Acesso restrito à administração.' };
    if (!hasRemoteDB()) await waitRemoteDB();
    if (!hasRemoteDB()) return { ok: false, error: 'Sem conexão com o servidor para listar as assinaturas.' };
    let rows = null;
    try {
      const r = await window.vtDB.from('saas_assinaturas').select('*').order('created_at', { ascending: false });
      if (!r.error) rows = r.data || [];
    } catch (e) { rows = null; }
    if (!rows) return { ok: true, disponiveis: false, assinaturas: [] };
    const assinaturas = rows.map((row) => Object.assign(assinaturaResumo(row) || {}, {
      id: row.id || '',
      usuarioEmail: norm(row.usuario_email),
      criadoEm: row.created_at || null,
      origem: row.origem || '',
    }));
    return { ok: true, disponiveis: true, assinaturas };
  }

  // Agregados da Visão geral (p52) — função PURA sobre a
  // projeção de adminListUsers (contas + assinatura vigente
  // de cada uma). Nenhuma outra fonte entra: sem workspace,
  // sem plano de pet. agoraMs entra por parâmetro para a
  // conta ser determinística (mesmo padrão de tempoDeCasa).
  function adminResumoPlataforma(users, agoraMs) {
    const agora = agoraMs || Date.now();
    const list = Array.isArray(users) ? users : [];
    const porRole = { admin: 0, developer: 0, user: 0 };
    const porStatusAssin = { trial: 0, ativa: 0, atrasada: 0, cancelada: 0, bloqueada: 0, gratis: 0, sem_assinatura: 0 };
    let ativos = 0, bloqueados = 0, trialsVencendo3d = 0, novos7d = 0, novos30d = 0, comAssinatura = 0;
    list.forEach((u) => {
      porRole[normRole(u.role)]++;
      if (normAccStatus(u.status) === 'bloqueado') bloqueados++; else ativos++;
      const criado = Number(u.createdAt) || 0;
      if (criado) {
        const idadeMs = agora - criado;
        if (idadeMs >= 0 && idadeMs <= 7 * 86400000) novos7d++;
        if (idadeMs >= 0 && idadeMs <= 30 * 86400000) novos30d++;
      }
      const a = u.assinatura;
      const st = a && a.status ? a.status : 'sem_assinatura';
      porStatusAssin[st] = (porStatusAssin[st] || 0) + 1;
      if (a && a.status && a.status !== 'sem_assinatura') comAssinatura++;
      if (a && a.status === 'trial' && a.diasTrialRestantes !== null && a.diasTrialRestantes !== undefined && a.diasTrialRestantes <= 3) trialsVencendo3d++;
    });
    return { total: list.length, ativos, bloqueados, porRole, porStatusAssin, comAssinatura, semAssinatura: list.length - comAssinatura, trialsVencendo3d, novos7d, novos30d };
  }

  // Faturamento da Área Admin (p52) — função PURA sobre a
  // mesma projeção: soma os preco_snapshot REGISTRADOS nas
  // assinaturas vigentes (por plano e por status). "Pagantes"
  // = status 'ativa'; "valor mensal esperado" = soma dos
  // valores das ativas. É visão do registrado, NÃO é
  // recebimento — a cobrança real é do gateway da Fase 1.
  function adminFaturamento(users) {
    const list = Array.isArray(users) ? users : [];
    const porPlano = {};
    const porStatus = {};
    let trials = 0, pagantes = 0, mensalAtivas = 0;
    list.forEach((u) => {
      const a = u.assinatura;
      if (!a || !a.status || a.status === 'sem_assinatura') return;
      const valor = (a.valor === null || a.valor === undefined || isNaN(Number(a.valor))) ? null : Number(a.valor);
      const st = a.status;
      if (!porStatus[st]) porStatus[st] = { qtd: 0, valor: 0 };
      porStatus[st].qtd++;
      if (valor !== null) porStatus[st].valor += valor;
      const plano = a.planoId || '(sem plano)';
      if (!porPlano[plano]) porPlano[plano] = { qtd: 0, valor: 0 };
      porPlano[plano].qtd++;
      if (valor !== null) porPlano[plano].valor += valor;
      if (st === 'trial') trials++;
      if (st === 'ativa') { pagantes++; if (valor !== null) mensalAtivas += valor; }
    });
    return { porPlano, porStatus, trials, pagantes, mensalAtivas };
  }

  const ADMIN_EDITABLE = ['name', 'clinic', 'specialty', 'role', 'status'];

  async function adminUpdateUser(email, patch) {
    const actor = adminActor();
    if (!actor) return { ok: false, error: 'Sessão expirada.' };
    if (!canManageUsers(actor.role)) return { ok: false, error: 'Somente o admin pode editar usuários.' };
    const key = norm(email);
    if (!key) return { ok: false, error: 'Usuário inválido.' };
    const clean = {};
    ADMIN_EDITABLE.forEach((f) => { if (patch && f in patch) clean[f] = patch[f]; });
    if ('role' in clean) clean.role = normRole(clean.role);
    if ('status' in clean) clean.status = normAccStatus(clean.status);
    if ('name' in clean) {
      clean.name = String(clean.name || '').trim();
      if (!clean.name) return { ok: false, error: 'O nome não pode ficar vazio.' };
    }
    ['clinic', 'specialty'].forEach((f) => { if (f in clean) clean[f] = String(clean[f] || '').trim(); });
    if (!Object.keys(clean).length) return { ok: false, error: 'Nada para alterar.' };
    // Anti-bloqueio: ninguém tira a própria rede de segurança.
    const euMesmo = key === norm(actor.email);
    if (euMesmo && 'role' in clean && clean.role !== 'admin') return { ok: false, error: 'Você não pode remover a sua própria role de admin.' };
    if (euMesmo && clean.status === 'bloqueado') return { ok: false, error: 'Você não pode bloquear a sua própria conta.' };
    if (!hasRemoteDB()) await waitRemoteDB();
    if (!hasRemoteDB()) return { ok: false, error: 'Sem conexão com o servidor para salvar.' };
    try { await remoteUpdateUser(key, clean); }
    catch (e) { return { ok: false, error: 'Não foi possível salvar no servidor: ' + e.message }; }
    const db = loadDB();
    if (db.users[key]) { Object.assign(db.users[key], clean); saveDB(db); }
    return { ok: true };
  }

  const INCIDENTES_KEY = 'vettooth:admin-incidentes';
  function loadIncidentesLocais() {
    try { const v = JSON.parse(localStorage.getItem(INCIDENTES_KEY)); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function saveIncidentesLocais(list) {
    try { localStorage.setItem(INCIDENTES_KEY, JSON.stringify(list.slice(-50))); } catch (e) {}
  }

  // Status do sistema: verificação VIVA ao abrir o painel (o
  // app respondendo neste aparelho + sonda cronometrada ao
  // Supabase) e o registro de incidentes — do servidor, se a
  // tabela existir; senão, o registro local das quedas do banco
  // detectadas por este aparelho. NÃO é monitoramento 24/7:
  // mede o que o painel vê quando é aberto (limite registrado
  // na auditoria da rodada e avisado no próprio painel).
  async function adminSystemStatus() {
    const actor = adminActor();
    if (!actor) return { ok: false, error: 'Sessão expirada.' };
    if (!canAccessAdmin(actor.role)) return { ok: false, error: 'Acesso restrito à administração.' };
    const agora = new Date();
    let bancoOk = false;
    let bancoMs = null;
    let bancoErro = '';
    if (!hasRemoteDB()) await waitRemoteDB(1500);
    if (hasRemoteDB()) {
      const t0 = Date.now();
      try {
        const probe = await window.vtDB.from('usuarios_app').select('email').limit(1);
        if (probe.error) throw probe.error;
        bancoOk = true;
        bancoMs = Date.now() - t0;
      } catch (e) { bancoErro = (e && e.message) || String(e); }
    } else {
      bancoErro = 'cliente do banco não inicializado neste aparelho';
    }
    let servidor = null;
    if (hasRemoteDB() && bancoOk) {
      try {
        const r = await window.vtDB.from('saas_incidentes').select('*').order('inicio', { ascending: false }).limit(20);
        if (!r.error) servidor = r.data || [];
      } catch (e) { servidor = null; }
    }
    const locais = loadIncidentesLocais();
    const abertoLocal = locais.filter((i) => !i.fim).pop() || null;
    if (!bancoOk && !abertoLocal) {
      locais.push({ inicio: agora.toISOString(), fim: null, origem: 'painel-admin', descricao: 'O banco de dados não respondeu à verificação do painel.' });
      saveIncidentesLocais(locais);
    }
    if (bancoOk && abertoLocal) {
      abertoLocal.fim = agora.toISOString();
      saveIncidentesLocais(locais);
    }
    const ordenados = servidor || locais.slice().reverse();
    return {
      ok: true,
      verificadoEm: agora.getTime(),
      appOk: true,
      bancoOk,
      bancoMs,
      bancoErro,
      incidenteAberto: ordenados.find((i) => !i.fim) || null,
      incidentes: ordenados,
      ultimoIncidente: ordenados[0] || null,
      fonteIncidentes: servidor ? 'servidor' : 'local',
    };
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

  return { register, validateSignup, login, loginGoogle, logout, currentUser, refreshSessionRole, signupProfile, getData, setData, repairData, exportData, importData, changePassword, updatePassword, updateProfile, requestReset, confirmReset, migrate, saveError, roleOf, canAccessAdmin, canManageUsers, previewRolesFor, effectiveRole, adminListUsers, adminUpdateUser, adminSystemStatus, adminListAssinaturas, adminResumoPlataforma, adminFaturamento, assinaturaResumo, tempoDeCasa, _loadDB: loadDB, _normalizeData: normalizeData };
})();
