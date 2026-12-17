#!/usr/bin/env node
'use strict';
/*
 * VetTooth Pro — Fase 0 (Auth) — Script de migração de usuários (AUDITORIA.md §2.8)
 *
 * O que faz, por usuário atual (usuarios_app / backups exportData()):
 *   1. cria a conta no Supabase Auth (Admin API, email_confirm=true, SEM senha
 *      utilizável — a definição de senha é pelo e-mail de recuperação);
 *   2. grava usuarios_app.user_id (+ clinic_id);
 *   3. cria a clínica (nome: workspace.clinic.name → usuarios_app.clinic →
 *      fallback) e o vínculo clinic_members role='owner' para quem tem workspace;
 *   4. copia o workspace para a linha de dados_clinica da clínica, SEM
 *      transformar o valor (identidade de valor — ver §3 da auditoria: o
 *      jsonb não preserva bytes; a conferência é por hash canônico +
 *      contagens, §1.4.5 da spec).
 *   Usuário sem workspace: conta Auth + user_id apenas, marcado
 *   "sem clínica — revisar". NUNCA apaga/altera linhas legadas
 *   (o payload original não é tocado; rollback = desligar a flag authV2).
 *
 * Uso:
 *   node migrar-auth.js [--dry-run]                          (default: dry-run)
 *   node migrar-auth.js --execute                            (fonte: banco)
 *   node migrar-auth.js --execute --send-reset-emails
 *   node migrar-auth.js --from-fixtures backup1.json backup2.json [--dry-run]
 *   node migrar-auth.js --from-fixtures a.json b.json --simulate --state estado.json
 *
 * Env (NUNCA gravar em arquivo):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  — fonte banco e --execute
 *   SUPABASE_ANON_KEY                        — só para --send-reset-emails
 *
 * Node ≥ 18, zero dependências (fetch nativo: PostgREST + Auth Admin API).
 */

const fs = require('fs');
const crypto = require('crypto');

// ─────────────────────────────────────────────────────────────────────────
// Args
// ─────────────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = {
    execute: false,
    dryRun: true,
    sendResetEmails: false,
    fixtures: [],
    simulate: false,
    state: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--execute') { args.execute = true; args.dryRun = false; }
    else if (a === '--dry-run') { args.dryRun = true; args.execute = false; }
    else if (a === '--send-reset-emails') { args.sendResetEmails = true; }
    else if (a === '--simulate') { args.simulate = true; }
    else if (a === '--state') { args.state = argv[++i]; }
    else if (a === '--from-fixtures') {
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        args.fixtures.push(argv[++i]);
      }
    } else if (a === '--help' || a === '-h') {
      console.log('Uso: node migrar-auth.js [--dry-run|--execute] [--send-reset-emails] [--from-fixtures <arquivos...>] [--simulate --state <arquivo.json>]');
      process.exit(0);
    } else {
      throw new Error(`Argumento desconhecido: ${a}`);
    }
  }
  if (args.sendResetEmails && !args.execute) {
    throw new Error('--send-reset-emails só é permitido junto de --execute.');
  }
  if (args.simulate && args.execute) {
    throw new Error('--simulate é um dry-run local: não combina com --execute.');
  }
  if (args.simulate && !args.state) {
    throw new Error('--simulate exige --state <arquivo.json>.');
  }
  if (args.simulate && args.fixtures.length === 0) {
    throw new Error('--simulate exige --from-fixtures <arquivos...> (o harness de idempotência roda sobre fixtures).');
  }
  return args;
}

// ─────────────────────────────────────────────────────────────────────────
// Utilidades de valor (hash canônico + contagens — spec §1.4.5)
// ─────────────────────────────────────────────────────────────────────────
function normEmail(e) {
  return String(e || '').trim().toLowerCase();
}

// JSON com chaves ordenadas recursivamente (identidade de valor).
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort()
    .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
    .join(',') + '}';
}

function canonicalHash(value) {
  return crypto.createHash('sha256').update(canonical(value), 'utf8').digest('hex');
}

function arrLen(v) { return Array.isArray(v) ? v.length : 0; }

function workspaceCounts(ws) {
  const w = ws && typeof ws === 'object' ? ws : {};
  const charts = w.charts && typeof w.charts === 'object'
    ? (Array.isArray(w.charts) ? w.charts.length : Object.keys(w.charts).length)
    : 0;
  return {
    patients: arrLen(w.patients),
    atendimentos: arrLen(w.atendimentos),
    finTx: arrLen(w.fin && w.fin.tx),
    inventory: arrLen(w.inventory),
    charts,
  };
}

function countsEqual(a, b) {
  return a.patients === b.patients
    && a.atendimentos === b.atendimentos
    && a.finTx === b.finTx
    && a.inventory === b.inventory
    && a.charts === b.charts;
}

// UUID determinístico (só para o modo --simulate: ids estáveis entre rodadas).
function detUuid(seed) {
  const h = crypto.createHash('sha256').update(String(seed), 'utf8').digest('hex');
  const variant = (8 + (parseInt(h[16], 16) % 4)).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

class AbortError extends Error {}

function verifyCopy(original, copy, email) {
  const c1 = workspaceCounts(original);
  const c2 = workspaceCounts(copy);
  const h1 = canonicalHash(original);
  const h2 = canonicalHash(copy);
  if (!countsEqual(c1, c2) || h1 !== h2) {
    throw new AbortError(
      `Verificação falhou para ${email}: contagens/hash divergem ` +
      `(original ${JSON.stringify(c1)} hash ${h1.slice(0, 12)}… × ` +
      `cópia ${JSON.stringify(c2)} hash ${h2.slice(0, 12)}…). ABORTANDO.`
    );
  }
  return { counts: c1, hash: h1 };
}

// ─────────────────────────────────────────────────────────────────────────
// Fonte: fixtures (backups exportData() do app)
// ─────────────────────────────────────────────────────────────────────────
function loadFixtures(files) {
  const byEmail = new Map();
  const duplicates = [];
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const user = raw.user || {};
    const email = normEmail(user.email);
    if (!email) throw new Error(`Fixture sem user.email: ${file}`);
    const entry = {
      email,
      exportedAt: raw.exportedAt || '',
      profile: {
        name: user.name || '',
        clinic: user.clinic || '',
        perms: Array.isArray(user.perms) ? user.perms : ['Administrador'],
      },
      workspace: raw.data && typeof raw.data === 'object' ? raw.data : null,
      sourceFile: file,
    };
    const prev = byEmail.get(email);
    if (prev) {
      // E-mail repetido → vale o exportedAt mais recente (registrado).
      const keepNew = String(entry.exportedAt) >= String(prev.exportedAt);
      duplicates.push({
        email,
        kept: keepNew ? entry.exportedAt : prev.exportedAt,
        discarded: keepNew ? prev.exportedAt : entry.exportedAt,
      });
      if (keepNew) byEmail.set(email, entry);
    } else {
      byEmail.set(email, entry);
    }
  }
  return { users: [...byEmail.values()], duplicates };
}

// ─────────────────────────────────────────────────────────────────────────
// Backend: Supabase real (PostgREST + Auth Admin API, service role)
// ─────────────────────────────────────────────────────────────────────────
class DbBackend {
  constructor(url, serviceKey) {
    this.url = String(url).replace(/\/+$/, '');
    this.key = serviceKey;
    this.cache = null; // snapshot para idempotência
  }

  async req(path, opts = {}) {
    const res = await fetch(this.url + path, {
      ...opts,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        ...(opts.headers || {}),
      },
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} em ${path}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
      err.status = res.status;
      err.body = body;
      throw err;
    }
    return body;
  }

  async loadSnapshot() {
    if (this.cache) return this.cache;
    const profiles = await this.req('/rest/v1/usuarios_app?select=*');
    const workspaces = await this.req('/rest/v1/dados_clinica?select=email,clinic_id,payload,version');
    const clinicas = await this.req('/rest/v1/clinicas?select=*');
    let members = [];
    try { members = await this.req('/rest/v1/clinic_members?select=*'); } catch { members = []; }
    const authUsers = [];
    for (let page = 1; ; page++) {
      const r = await this.req(`/auth/v1/admin/users?per_page=1000&page=${page}`);
      const list = (r && r.users) || [];
      authUsers.push(...list);
      if (list.length < 1000) break;
    }
    this.cache = { profiles, workspaces, clinicas, members, authUsers };
    return this.cache;
  }

  async getAuthUserId(email) {
    const s = await this.loadSnapshot();
    const u = s.authUsers.find((x) => normEmail(x.email) === email);
    return u ? u.id : null;
  }

  async createAuthUser(user, mutate) {
    if (!mutate) return null;
    try {
      const created = await this.req('/auth/v1/admin/users', {
        method: 'POST',
        // email_confirm=true e SEM senha: ninguém usa a conta até definir a
        // senha pelo link de recuperação (spec §2.2).
        body: JSON.stringify({
          email: user.email,
          email_confirm: true,
          user_metadata: { name: user.profile.name || '' },
        }),
      });
      this.cache.authUsers.push(created);
      return created.id;
    } catch (e) {
      // Já existe (corrida/duplicado): invalida o snapshot, relê e devolve o id.
      this.cache = null;
      const s = await this.loadSnapshot();
      const u = s.authUsers.find((x) => normEmail(x.email) === user.email);
      if (u) return u.id;
      throw e;
    }
  }

  async getProfile(email) {
    const s = await this.loadSnapshot();
    return s.profiles.find((p) => normEmail(p.email) === email) || null;
  }

  async setProfileLink(user, userId, clinicId, mutate) {
    if (!mutate) return;
    const patch = { user_id: userId };
    if (clinicId) patch.clinic_id = clinicId;
    const updated = await this.req(
      `/rest/v1/usuarios_app?email=eq.${encodeURIComponent(user.email)}`,
      { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch) }
    );
    if (Array.isArray(updated) && updated.length > 0) {
      Object.assign(await this.getProfile(user.email), patch);
      return;
    }
    // Sem linha de perfil (ex.: execute a partir de fixtures): cria o perfil.
    // pass_hash é NOT NULL no schema legado até o script 04 — grava '' (o v2
    // nunca lê essa coluna; a senha vive no Supabase Auth).
    const inserted = await this.req('/rest/v1/usuarios_app', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        email: user.email,
        name: user.profile.name || user.email,
        clinic: user.profile.clinic || '',
        pass_hash: '',
        perms: user.profile.perms || ['Administrador'],
        user_id: userId,
        clinic_id: clinicId || null,
      }),
    });
    if (Array.isArray(inserted)) this.cache.profiles.push(...inserted);
  }

  async findClinic({ clinicId, clinicName, userId }) {
    const s = await this.loadSnapshot();
    if (clinicId) {
      const c = s.clinicas.find((x) => x.id === clinicId);
      if (c) return c;
    }
    if (userId) {
      const m = s.members.find((x) => x.user_id === userId && x.status === 'ativo');
      if (m) {
        const c = s.clinicas.find((x) => x.id === m.clinic_id);
        if (c) return c;
      }
    }
    if (clinicName) {
      const alvo = clinicName.trim().toLowerCase();
      const c = s.clinicas.find((x) => String(x.nome || '').trim().toLowerCase() === alvo);
      if (c) return c;
    }
    return null;
  }

  async createClinic(clinicName, ownerUserId, mutate) {
    if (!mutate) return null;
    const created = await this.req('/rest/v1/clinicas', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ nome: clinicName, tipo: 'clinica', owner_user_id: ownerUserId || null, status: 'ativa' }),
    });
    const row = Array.isArray(created) ? created[0] : created;
    this.cache.clinicas.push(row);
    return row;
  }

  async getMember(clinicId, userId) {
    const s = await this.loadSnapshot();
    return s.members.find((m) => m.clinic_id === clinicId && m.user_id === userId) || null;
  }

  async addMember(clinicId, userId, perms, mutate) {
    if (!mutate) return;
    const row = { clinic_id: clinicId, user_id: userId, role: 'owner', perms: perms || ['Administrador'], status: 'ativo' };
    await this.req('/rest/v1/clinic_members', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(row),
    });
    const existing = await this.getMember(clinicId, userId);
    if (!existing) this.cache.members.push(row);
  }

  async getWorkspaceByClinic(clinicId) {
    const s = await this.loadSnapshot();
    return s.workspaces.find((w) => w.clinic_id === clinicId) || null;
  }

  async getWorkspaceByEmail(email) {
    const s = await this.loadSnapshot();
    return s.workspaces.find((w) => normEmail(w.email) === email) || null;
  }

  async claimWorkspaceRow(email, clinicId, mutate) {
    // Linha legada (PK = e-mail): a "cópia" é gravar o clinic_id NELA —
    // o payload não é tocado (identidade de valor garantida por construção).
    if (!mutate) return;
    await this.req(
      `/rest/v1/dados_clinica?email=eq.${encodeURIComponent(email)}`,
      { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ clinic_id: clinicId }) }
    );
    const row = await this.getWorkspaceByEmail(email);
    if (row) row.clinic_id = clinicId;
  }

  async insertWorkspaceRow(email, clinicId, payload, mutate) {
    if (!mutate) return;
    const row = { email, clinic_id: clinicId, payload, version: 1 };
    await this.req('/rest/v1/dados_clinica', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(row),
    });
    this.cache.workspaces.push(row);
  }

  async sendResetEmail(email, anonKey) {
    const res = await fetch(`${this.url}/auth/v1/recover`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) throw new Error(`Falha ao enviar e-mail de definição de senha para ${email}: HTTP ${res.status}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Backend: simulação local (--simulate --state) — "aplica" o plano num
// estado JSON em disco. IDs determinísticos → rodar 2× prova idempotência.
// ─────────────────────────────────────────────────────────────────────────
class SimBackend {
  constructor(stateFile) {
    this.stateFile = stateFile;
    this.state = { authUsers: [], clinicas: [], clinic_members: [], usuarios_app: {}, dados_clinica: [] };
    if (stateFile && fs.existsSync(stateFile)) {
      const loaded = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      this.state = { ...this.state, ...loaded };
    }
  }

  save() {
    fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2));
  }

  async getAuthUserId(email) {
    const u = this.state.authUsers.find((x) => normEmail(x.email) === email);
    return u ? u.id : null;
  }

  async createAuthUser(user) {
    const id = detUuid('auth-user:' + user.email);
    this.state.authUsers.push({ id, email: user.email, email_confirm: true });
    return id;
  }

  async getProfile(email) {
    return this.state.usuarios_app[email] || null;
  }

  async setProfileLink(user, userId, clinicId) {
    const prev = this.state.usuarios_app[user.email] || {};
    this.state.usuarios_app[user.email] = {
      ...prev,
      email: user.email,
      name: user.profile.name || prev.name || '',
      clinic: user.profile.clinic || prev.clinic || '',
      user_id: userId,
      clinic_id: clinicId || prev.clinic_id || null,
    };
  }

  async findClinic({ clinicId, clinicName, userId }) {
    if (clinicId) {
      const c = this.state.clinicas.find((x) => x.id === clinicId);
      if (c) return c;
    }
    if (userId) {
      const m = this.state.clinic_members.find((x) => x.user_id === userId && x.status === 'ativo');
      if (m) {
        const c = this.state.clinicas.find((x) => x.id === m.clinic_id);
        if (c) return c;
      }
    }
    if (clinicName) {
      const alvo = clinicName.trim().toLowerCase();
      const c = this.state.clinicas.find((x) => String(x.nome || '').trim().toLowerCase() === alvo);
      if (c) return c;
    }
    return null;
  }

  async createClinic(clinicName, ownerUserId) {
    const row = { id: detUuid('clinica:' + clinicName.trim().toLowerCase()), nome: clinicName, tipo: 'clinica', owner_user_id: ownerUserId || null, status: 'ativa' };
    this.state.clinicas.push(row);
    return row;
  }

  async getMember(clinicId, userId) {
    return this.state.clinic_members.find((m) => m.clinic_id === clinicId && m.user_id === userId) || null;
  }

  async addMember(clinicId, userId, perms) {
    this.state.clinic_members.push({ clinic_id: clinicId, user_id: userId, role: 'owner', perms: perms || ['Administrador'], status: 'ativo' });
  }

  async getWorkspaceByClinic(clinicId) {
    return this.state.dados_clinica.find((w) => w.clinic_id === clinicId) || null;
  }

  async getWorkspaceByEmail(email) {
    return this.state.dados_clinica.find((w) => normEmail(w.email) === email) || null;
  }

  async claimWorkspaceRow(email, clinicId) {
    const row = await this.getWorkspaceByEmail(email);
    if (row) row.clinic_id = clinicId;
  }

  async insertWorkspaceRow(email, clinicId, payload) {
    // Cópia por valor: round-trip JSON (o que o jsonb faria), sem transformar
    // campo algum — nada de normalizeData aqui.
    this.state.dados_clinica.push({ email, clinic_id: clinicId, payload: JSON.parse(JSON.stringify(payload)), version: 1 });
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Fonte: banco (usuarios_app + dados_clinica via PostgREST, service role)
// ─────────────────────────────────────────────────────────────────────────
async function loadFromDb(backend) {
  const s = await backend.loadSnapshot();
  const users = s.profiles.map((p) => {
    const email = normEmail(p.email);
    const row = s.workspaces.find((w) => normEmail(w.email) === email);
    return {
      email,
      exportedAt: '',
      profile: {
        name: p.name || '',
        clinic: p.clinic || '',
        perms: Array.isArray(p.perms) ? p.perms : ['Administrador'],
        clinic_id: p.clinic_id || null,
        user_id: p.user_id || null,
      },
      workspace: row ? row.payload : null,
      sourceFile: '(banco)',
    };
  });
  return { users, duplicates: [] };
}

// ─────────────────────────────────────────────────────────────────────────
// Plano + execução por usuário
// ─────────────────────────────────────────────────────────────────────────
function resolveClinicName(user) {
  const wsName = user.workspace && user.workspace.clinic && user.workspace.clinic.name;
  if (wsName && String(wsName).trim()) return { name: String(wsName).trim(), from: 'workspace.clinic.name' };
  if (user.profile.clinic && String(user.profile.clinic).trim()) return { name: String(user.profile.clinic).trim(), from: 'usuarios_app.clinic' };
  const fallback = (user.profile.name || '').trim();
  return { name: fallback ? `Clínica ${fallback}` : 'Clínica sem nome', from: 'fallback' };
}

async function processUser(user, backend, opts) {
  const rep = {
    email: user.email,
    clinicName: null,
    clinicNameFrom: null,
    hasWorkspace: !!user.workspace,
    counts: user.workspace ? workspaceCounts(user.workspace) : null,
    hash: user.workspace ? canonicalHash(user.workspace) : null,
    actions: [],
    skips: [],
    warnings: [],
    verification: null,
  };
  const mutate = opts.mutate;

  // 1) Conta Auth
  let authId = await backend.getAuthUserId(user.email);
  if (authId) {
    rep.skips.push('conta-auth: já existe');
  } else {
    rep.actions.push('criar-conta-auth (email_confirm=true, sem senha)');
    authId = await backend.createAuthUser(user, mutate);
  }

  const profile = await backend.getProfile(user.email);
  const profileUserId = (profile && profile.user_id) || user.profile.user_id || null;
  const profileClinicId = (profile && profile.clinic_id) || user.profile.clinic_id || null;

  // 2) Usuário sem workspace: conta + user_id apenas.
  if (!user.workspace) {
    rep.warnings.push('sem clínica — revisar');
    if (profileUserId && profileUserId === authId) {
      rep.skips.push('vincular-user-id: já gravado');
    } else {
      rep.actions.push('vincular-user-id em usuarios_app');
      await backend.setProfileLink(user, authId, profileClinicId, mutate);
    }
    return rep;
  }

  // 3) Clínica
  const { name: clinicName, from } = resolveClinicName(user);
  rep.clinicName = clinicName;
  rep.clinicNameFrom = from;
  if (from === 'fallback') rep.warnings.push('nome da clínica por fallback — revisar');

  let clinic = await backend.findClinic({ clinicId: profileClinicId, clinicName, userId: authId });
  if (clinic) {
    rep.skips.push(`criar-clinica: já existe "${clinic.nome}"`);
  } else {
    rep.actions.push(`criar-clinica "${clinicName}"`);
    clinic = await backend.createClinic(clinicName, authId, mutate);
  }
  const clinicId = clinic ? clinic.id : '(nova)';

  // 4) usuarios_app.user_id + clinic_id
  if (profileUserId === authId && authId && profileClinicId === clinicId) {
    rep.skips.push('vincular-user-id/clinic-id: já gravados');
  } else {
    rep.actions.push('gravar user_id + clinic_id em usuarios_app');
    await backend.setProfileLink(user, authId, clinic ? clinic.id : null, mutate);
  }

  // 5) clinic_members owner
  const member = clinic && authId ? await backend.getMember(clinic.id, authId) : null;
  if (member && member.role === 'owner' && member.status === 'ativo') {
    rep.skips.push('vinculo-owner: já existe');
  } else {
    rep.actions.push('criar-vinculo-owner em clinic_members');
    if (clinic && authId) await backend.addMember(clinic.id, authId, user.profile.perms, mutate);
  }

  // 6) Cópia do workspace para a linha da clínica + verificação (§1.4.5)
  const existing = clinic ? await backend.getWorkspaceByClinic(clinic.id) : null;
  if (existing) {
    rep.verification = verifyCopy(user.workspace, existing.payload, user.email);
    rep.skips.push('copiar-workspace: linha da clínica já existe (verificada)');
  } else {
    rep.actions.push('copiar-workspace para linha clinic_id (valor sem transformação)');
    const legacy = await backend.getWorkspaceByEmail(user.email);
    if (legacy && !legacy.clinic_id) {
      await backend.claimWorkspaceRow(user.email, clinic ? clinic.id : null, mutate);
    } else if (clinic) {
      await backend.insertWorkspaceRow(user.email, clinic.id, user.workspace, mutate);
    }
    if (mutate && clinic) {
      const copied = await backend.getWorkspaceByClinic(clinic.id);
      if (!copied) throw new AbortError(`Cópia do workspace de ${user.email} não encontrada após a escrita. ABORTANDO.`);
      rep.verification = verifyCopy(user.workspace, copied.payload, user.email);
    } else {
      // Dry-run sem simulação: confere a cópia planejada (round-trip JSON).
      rep.verification = verifyCopy(user.workspace, JSON.parse(JSON.stringify(user.workspace)), user.email);
    }
  }

  // 7) E-mail "defina sua senha" (só --execute --send-reset-emails)
  if (opts.sendResetEmails) {
    rep.actions.push('enviar-email-reset (defina sua senha)');
    if (mutate) await backend.sendResetEmail(user.email, opts.anonKey);
  }

  return rep;
}

// ─────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const mutateDb = args.execute;
  const simulate = args.simulate;

  let backend;
  let source;
  let duplicates = [];
  let users;

  if (simulate) {
    backend = new SimBackend(args.state);
    source = 'fixtures+simulate';
    ({ users, duplicates } = loadFixtures(args.fixtures));
  } else if (args.fixtures.length > 0) {
    source = 'fixtures';
    ({ users, duplicates } = loadFixtures(args.fixtures));
    if (args.execute) {
      const url = process.env.SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new Error('--execute exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.');
      backend = new DbBackend(url, key);
    } else {
      // Dry-run puro sobre fixtures: nenhum backend é tocado; o "estado
      // atual" é vazio (plano completo). Para provar idempotência, use
      // --simulate --state.
      backend = new SimBackend(null);
      backend.stateFile = null;
      backend.save = () => {};
    }
  } else {
    source = 'banco';
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Fonte banco exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.');
    backend = new DbBackend(url, key);
    ({ users, duplicates } = await loadFromDb(backend));
  }

  let anonKey = null;
  if (args.sendResetEmails) {
    anonKey = process.env.SUPABASE_ANON_KEY;
    if (!anonKey) throw new Error('--send-reset-emails exige SUPABASE_ANON_KEY no ambiente.');
  }

  const opts = { mutate: mutateDb || simulate, sendResetEmails: args.sendResetEmails, anonKey };
  const report = {
    generatedAt: new Date().toISOString(),
    mode: simulate ? 'simulate' : (args.execute ? 'execute' : 'dry-run'),
    source,
    stateFile: args.state || null,
    duplicates,
    users: [],
    summary: { users: 0, actionsPlanned: 0, skips: 0, warnings: 0 },
    aborted: false,
  };

  let abortError = null;
  for (const user of users) {
    try {
      const rep = await processUser(user, backend, opts);
      report.users.push(rep);
    } catch (e) {
      if (e instanceof AbortError) { abortError = e; break; }
      throw e;
    }
  }

  if (simulate && !abortError) backend.save();
  if (abortError) {
    report.aborted = true;
    report.abortReason = abortError.message;
  }

  report.summary.users = report.users.length;
  for (const u of report.users) {
    report.summary.actionsPlanned += u.actions.length;
    report.summary.skips += u.skips.length;
    report.summary.warnings += u.warnings.length;
  }

  // ── Relatório legível ──
  console.log('═'.repeat(72));
  console.log(`VetTooth Pro — Migração Fase 0 (Auth) — modo: ${report.mode} — fonte: ${report.source}`);
  console.log('═'.repeat(72));
  for (const d of duplicates) {
    console.log(`• E-mail repetido nas fixtures: ${d.email} — mantido exportedAt ${d.kept}, descartado ${d.discarded}.`);
  }
  for (const u of report.users) {
    console.log(`\nUsuário: ${u.email}`);
    console.log(`  Clínica: ${u.clinicName ? `"${u.clinicName}" (de ${u.clinicNameFrom})` : '—'}`);
    if (u.counts) console.log(`  Workspace: ${JSON.stringify(u.counts)} hash ${String(u.hash).slice(0, 12)}…`);
    for (const a of u.actions) console.log(`  [ação] ${a}`);
    for (const s of u.skips) console.log(`  [pula] ${s}`);
    for (const w of u.warnings) console.log(`  [AVISO] ${w}`);
    if (u.verification) console.log(`  [verificação] contagens + hash canônico batem (${u.verification.hash.slice(0, 12)}…)`);
  }
  console.log(`\nResumo: ${report.summary.users} usuário(s), ${report.summary.actionsPlanned} ação(ões), ${report.summary.skips} pulo(s), ${report.summary.warnings} aviso(s).`);
  if (report.aborted) console.log(`\n⛔ ABORTADO: ${report.abortReason}`);
  console.log('\n--- RELATÓRIO JSON ---');
  console.log(JSON.stringify(report, null, 2));

  process.exit(report.aborted ? 1 : 0);
}

main().catch((e) => {
  console.error(`Erro: ${e.message}`);
  process.exit(1);
});
