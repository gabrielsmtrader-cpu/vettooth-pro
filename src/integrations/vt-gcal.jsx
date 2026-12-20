/* ============================================================
   VetTooth Pro — Integração Google Calendar (login real)
   Google Identity Services (GIS) token flow + Calendar API v3 via fetch.
   Client ID  → localStorage 'vtGoogleClientId' (fallback: VtStore / window.GOOGLE_CLIENT_ID)
   Sessão     → localStorage POR CONTA do app (p65): 'vtGcalSession:<e-mail>'
                {token, exp, email, consented, calColor, calName} e a chave
                paralela 'vtGcalToken:<e-mail>'. O estado em memória é
                revinculado à conta logada a cada chamada pública
                (bindAccount): conta sem conexão própria não carrega evento
                de ninguém, e trocar de conta descarta o estado da anterior.
                As chaves legadas SEM dono ('vtGcalSession'/'vtGcalToken',
                pré-p65) são reivindicadas uma única vez — pela conta dona
                do aparelho (regra da p49) ou pela conta cujo e-mail é o
                e-mail da conexão — e removidas ao migrar.
   Renovação  → o GIS não emite refresh token: o token é renovado em silêncio
                (requestAccessToken com prompt:'') enquanto a sessão do Google
                estiver viva no navegador e a concessão de pé. Um 401 descarta
                só o access token, renova e repete a chamada 1x — NUNCA revoga
                (revogar derrubava a concessão e forçava reconectar a cada acesso).
   Cores      → mapEvent preserva o colorId do evento e resolve o hex final
                (cor do evento > cor do calendário principal > azul padrão).
   Expõe window.VtGCal {
     configured, isConnected, hasConsent, ensureSession, connect, disconnect,
     listRange, createEvent, updateEvent, deleteEvent, getEmail, fetchEmail
   }
   ============================================================ */
(function () {
  const SCOPE = 'https://www.googleapis.com/auth/calendar';
  const API = 'https://www.googleapis.com/calendar/v3';
  const LS_CID = 'vtGoogleClientId';
  const LS_TOK = 'vtGcalToken';
  const LS_SESS = 'vtGcalSession';
  const RENEW_MARGIN = 60000; // renova quando faltar menos de 60s p/ expirar

  // paleta oficial de cores de evento do Google Calendar (colorId → hex)
  const GCAL_EVENT_COLORS = {
    '1': '#a4bdfc', '2': '#7ae7bf', '3': '#dbadff', '4': '#ff887c',
    '5': '#fbd75b', '6': '#ffb878', '7': '#46d6db', '8': '#e1e1e1',
    '9': '#5484ed', '10': '#51b749', '11': '#dc2127',
  };
  const GCAL_DEFAULT_COLOR = '#4285f4';
  // volta (app → Google): cor interna do agendamento → colorId mais próximo
  const GCAL_COLOR_ID_BY_NAME = {
    teal: '7', navy: '9', red: '11', amber: '6', green: '10',
    purple: '3', pink: '4', blue: '9', gray: '8', brown: '6',
  };

  let accessToken = null;
  let tokenExp = 0;      // epoch ms da expiração; 0 = desconhecida (token legado)
  let userEmail = '';
  let consented = false; // concessão já dada neste navegador
  let calColor = '';     // backgroundColor do calendário principal
  let calName = '';      // summary do calendário principal
  let calMetaLoaded = false;
  let boundEmail = null; // conta do app dona do estado em memória (null = nunca vinculado; '' = sem conta logada)

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  // p65: grava SOMENTE nas chaves escopadas da conta vinculada — sem
  // conta logada, nada é persistido (o estado fica só em memória)
  function saveSession() {
    if (!boundEmail) return;
    lsSet(LS_SESS + ':' + boundEmail, JSON.stringify({
      token: accessToken || '', exp: tokenExp || 0, email: userEmail || '',
      consented: !!consented, calColor: calColor || '', calName: calName || '',
    }));
    if (accessToken) lsSet(LS_TOK + ':' + boundEmail, accessToken); else lsDel(LS_TOK + ':' + boundEmail);
  }

  function normEmail(v) { return String(v || '').trim().toLowerCase(); }

  // e-mail da conta do app logada agora ('' = ninguém). A chave
  // 'vettooth:session' é a que o próprio login grava e a que o
  // VtStore.currentUser() lê; sem ela (auth v2), vale o currentUser.
  // O vt-gcal carrega ANTES do vt-auth no HTML, então o VtStore pode
  // ainda não existir nas primeiras chamadas — a chave resolve
  function currentAccountEmail() {
    const sk = normEmail(lsGet('vettooth:session'));
    if (sk) return sk;
    try {
      const u = (window.VtStore && window.VtStore.currentUser && window.VtStore.currentUser()) || null;
      if (u && u.email) return normEmail(u.email);
    } catch (e) {}
    return '';
  }

  // DONO DO APARELHO — a mesma regra auditada da p49
  // (vtOdontoDonoAparelho): a primeira conta estabelecida neste
  // navegador cujo espelho local (vettooth:db:v1) tem pacientes; sem
  // nenhuma com pacientes, a primeira conta estabelecida; sem espelho
  // legível, '' (ninguém — a migração falha fechada)
  function deviceOwnerEmail() {
    try {
      const raw = lsGet('vettooth:db:v1');
      if (!raw) return '';
      const db = JSON.parse(raw);
      if (!db || typeof db !== 'object' || Array.isArray(db)) return '';
      const data = (db.data && typeof db.data === 'object' && !Array.isArray(db.data)) ? db.data : {};
      const keys = Object.keys(data);
      for (let i = 0; i < keys.length; i++) {
        const ws = data[keys[i]];
        if (ws && Array.isArray(ws.patients) && ws.patients.length) return normEmail(keys[i]);
      }
      if (keys.length) return normEmail(keys[0]);
      const users = (db.users && typeof db.users === 'object' && !Array.isArray(db.users)) ? db.users : {};
      const ukeys = Object.keys(users);
      return ukeys.length ? normEmail(ukeys[0]) : '';
    } catch (e) { return ''; }
  }

  function applySession(s) {
    accessToken = s.token || null;
    tokenExp = s.exp || 0;
    userEmail = s.email || '';
    consented = !!s.consented;
    calColor = s.calColor || '';
    calName = s.calName || '';
    calMetaLoaded = false;
  }

  // carrega a sessão DA CONTA indicada: primeiro as chaves escopadas
  // dela (a paralela só com o token entra com exp=0 e consented=true,
  // como o legado da p19 — no primeiro 401 renova em silêncio); sem
  // sessão própria, tenta reivindicar o legado sem dono (pré-p65):
  // só o dono do aparelho ou a conta cujo e-mail é o e-mail da
  // conexão podem — é a migração que mantém a agenda de quem já tinha
  // conectado funcionando sem reconectar, sem entregar a conexão a
  // outra conta. Ao reivindicar, o legado é REMOVIDO das chaves sem
  // dono; para quem não pode reivindicar, ele fica estacionado e
  // invisível
  function loadSessionFor(email) {
    let s = null;
    try { s = JSON.parse(lsGet(LS_SESS + ':' + email) || 'null'); } catch (e) { s = null; }
    if (s && (s.token || s.consented)) { applySession(s); return; }
    const scopedTok = lsGet(LS_TOK + ':' + email);
    if (scopedTok) { accessToken = scopedTok; tokenExp = 0; consented = true; saveSession(); return; }
    let leg = null;
    try { leg = JSON.parse(lsGet(LS_SESS) || 'null'); } catch (e) { leg = null; }
    const legTok = lsGet(LS_TOK);
    const hasLeg = !!((leg && (leg.token || leg.consented)) || legTok);
    if (!hasLeg) return;
    const claimByEmail = !!(leg && leg.email && normEmail(leg.email) === email);
    if (!claimByEmail && deviceOwnerEmail() !== email) return;
    if (leg && (leg.token || leg.consented)) applySession(leg);
    else { accessToken = legTok; tokenExp = 0; consented = true; }
    saveSession();               // grava nas chaves escopadas da conta
    lsDel(LS_SESS); lsDel(LS_TOK); // e o legado sem dono deixa de existir
  }

  // (re)vincula o estado em memória à conta logada: troca de conta (ou
  // logout) DESCARTA token/e-mail/concessão/cores da anterior antes de
  // carregar a sessão da nova — nada da conta anterior fica acessível
  // à próxima, nem em memória. Roda no carregamento do módulo e no
  // início de cada função pública: a conta pode trocar sem a página
  // recarregar
  function bindAccount() {
    const email = currentAccountEmail();
    if (email === boundEmail) return;
    accessToken = null; tokenExp = 0; userEmail = ''; consented = false;
    calColor = ''; calName = ''; calMetaLoaded = false;
    boundEmail = email;
    if (email) loadSessionFor(email);
  }

  bindAccount();

  // Client ID: localStorage tem prioridade; depois window e VtStore (compatibilidade)
  function clientId() {
    try { const ls = localStorage.getItem(LS_CID); if (ls) return ls; } catch (e) {}
    if (window.GOOGLE_CLIENT_ID) return window.GOOGLE_CLIENT_ID;
    try { const d = (window.VtStore && window.VtStore.getData()) || {}; return (d.integrationsCfg && d.integrationsCfg.googleClientId) || ''; } catch (e) { return ''; }
  }

  function configured() { return !!clientId(); }
  function tokenValid() { return !!accessToken && (tokenExp === 0 || tokenExp - Date.now() > RENEW_MARGIN); }
  function isConnected() { bindAccount(); return tokenValid(); }
  function hasConsent() { bindAccount(); return !!consented; }
  function getEmail() { bindAccount(); return userEmail; }

  function gis() { return (window.google && window.google.accounts && window.google.accounts.oauth2) || null; }

  // pede um token ao GIS. silent=true → prompt:'' (sem interface: só funciona
  // com a sessão do Google viva no navegador e a concessão de pé);
  // silent=false → prompt:'consent' (fluxo completo, por clique)
  function requestToken(silent) {
    return new Promise((resolve, reject) => {
      const cid = clientId();
      if (!cid) { reject(new Error('NO_CLIENT_ID')); return; }
      const g = gis();
      if (!g) { reject(new Error('Google Identity Services não carregado.')); return; }
      // p65: o token é pedido PARA a conta vinculada neste instante;
      // se a conta do app trocar antes da resposta do GIS, o token
      // NÃO é gravado para ninguém (nem para a conta nova)
      const forEmail = boundEmail;
      let settled = false;
      const client = g.initTokenClient({
        client_id: cid,
        scope: SCOPE,
        callback: (resp) => {
          if (settled) return; settled = true;
          if (currentAccountEmail() !== forEmail) { reject(new Error('A conta do aplicativo mudou durante a conexão com o Google.')); return; }
          if (resp && resp.access_token) {
            accessToken = resp.access_token;
            tokenExp = Date.now() + ((Number(resp.expires_in) || 3600) * 1000);
            consented = true;
            saveSession();
            resolve(resp);
          } else { reject(new Error((resp && resp.error) || 'Autorização negada.')); }
        },
        error_callback: (err) => { if (settled) return; settled = true; reject(err || new Error('Falha no login Google.')); },
      });
      const opts = silent ? { prompt: '' } : { prompt: 'consent' };
      if (silent && userEmail) opts.hint = userEmail;
      try { client.requestAccessToken(opts); } catch (e) { if (!settled) { settled = true; reject(e); } }
    });
  }

  // restaura a sessão sem clique: token válido → true; expirado com
  // concessão → renovação silenciosa. Falha NÃO apaga o estado (a interface
  // oferece "Reconectar" com um clique). Nunca revoga.
  function ensureSession() {
    bindAccount();
    if (!configured()) return Promise.resolve(false);
    if (tokenValid()) return Promise.resolve(true);
    if (!consented) return Promise.resolve(false);
    return requestToken(true).then(() => true).catch(() => false);
  }

  // conexão por clique: com concessão prévia tenta o silencioso antes do
  // consentimento; sem concessão, vai direto ao consentimento (como antes)
  function connect() {
    bindAccount();
    const attempt = consented ? requestToken(true).catch(() => requestToken(false)) : requestToken(false);
    return attempt.then(() => fetchEmail());
  }

  // logout explícito do usuário: revoga o token e limpa tudo
  function disconnect() {
    bindAccount();
    const t = accessToken;
    const email = boundEmail;
    accessToken = null; tokenExp = 0; userEmail = ''; consented = false;
    calColor = ''; calName = ''; calMetaLoaded = false;
    if (email) { lsDel(LS_SESS + ':' + email); lsDel(LS_TOK + ':' + email); }
    const g = gis();
    if (t && g) { try { g.revoke(t, () => {}); } catch (e) {} }
  }

  // descarta só o access token (401): mantém concessão e e-mail para a
  // renovação silenciosa poder agir — NUNCA revoga
  function dropToken() {
    accessToken = null; tokenExp = 0;
    saveSession();
  }

  function authHeaders() { return { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' }; }

  function needsConnectError() {
    const e = new Error('Sessão Google expirada. Toque em Reconectar Google Agenda.');
    e.code = 'NEEDS_CONNECT';
    return e;
  }

  // fetch autenticado: no 401, descarta o token, renova em silêncio UMA vez e
  // repete a chamada; sem renovação possível → NEEDS_CONNECT, com o estado da
  // integração intacto (nada de desconectar/revogar como antes)
  function rawFetch(url, opts, retried) {
    return fetch(url, { ...(opts || {}), headers: authHeaders() }).then((res) => {
      if (res.status !== 401) return res;
      if (retried) throw needsConnectError();
      dropToken();
      if (!consented) throw needsConnectError();
      return requestToken(true)
        .then(() => rawFetch(url, opts, true))
        .catch(() => { throw needsConnectError(); });
    });
  }

  // trata respostas JSON: erros não-401 → mensagem da API (como antes)
  function apiJson(url, opts) {
    return rawFetch(url, opts).then((res) => {
      if (!res.ok) return res.json().catch(() => ({})).then((e) => { throw new Error((e.error && e.error.message) || ('HTTP ' + res.status)); });
      return res.json();
    });
  }

  // e-mail da conta conectada (o id do calendário 'primary' é o e-mail) +
  // metadados do calendário principal: a mesma resposta já traz
  // backgroundColor (cor do calendário) e summary (nome) — guardados para
  // resolver a cor dos eventos importados. Falha devolve '' sem derrubar
  // a sessão (a renovação é responsabilidade do rawFetch/ensureSession)
  function fetchEmail() {
    bindAccount();
    if (!accessToken) return Promise.resolve('');
    return apiJson(API + '/calendars/primary').then((r) => {
      if (r) {
        userEmail = r.id || r.summary || userEmail;
        if (r.backgroundColor) calColor = r.backgroundColor;
        if (r.summary) calName = r.summary;
        calMetaLoaded = true;
        saveSession();
      }
      return userEmail;
    }).catch(() => '');
  }

  // garante os metadados do calendário antes de mapear eventos (best-effort:
  // sem eles, valem a cor persistida da sessão ou o azul padrão)
  function fetchCalMeta() {
    if (calMetaLoaded || !accessToken) return Promise.resolve();
    return fetchEmail().then(() => undefined);
  }

  // tom claro derivado de um hex (mistura com branco) p/ fundo legível
  function tint(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#e6eeff';
    const n = parseInt(m[1], 16);
    const mix = (c) => Math.round(c + (255 - c) * 0.85);
    const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // precedência da cor: evento (colorId) > calendário principal > padrão
  function resolveColor(colorId) { return GCAL_EVENT_COLORS[colorId] || calColor || GCAL_DEFAULT_COLOR; }

  // lista eventos entre dois ISO (YYYY-MM-DD), inclusivo
  // p69 (Bloco 5): PAGINA além da primeira página. Antes era
  // maxResults=100 sem pageToken: numa janela longa (a Agenda pede
  // 62 dias) com a agenda real cheia, todo evento depois do 100º
  // sumia em silêncio da visão Mês. Agora segue o nextPageToken
  // (páginas de 250; teto de segurança de 20 páginas = 5.000
  // eventos). O escopo por conta da p65 (bindAccount/sessão) não
  // muda: a paginação acontece dentro da mesma leitura.
  function listRange(startISO, endISO) {
    bindAccount();
    const timeMin = new Date(startISO + 'T00:00:00').toISOString();
    const end = new Date(endISO + 'T00:00:00'); end.setDate(end.getDate() + 1);
    const base = { timeMin, timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', fields: 'nextPageToken,items(id,summary,description,location,start,end,colorId)' };
    const coletar = (pageToken, acc, pagina) => {
      const params = new URLSearchParams(base);
      if (pageToken) params.set('pageToken', pageToken);
      return apiJson(API + '/calendars/primary/events?' + params.toString())
        .then((r) => {
          const itens = acc.concat(r.items || []);
          if (r.nextPageToken && pagina < 20) return coletar(r.nextPageToken, itens, pagina + 1);
          return itens;
        });
    };
    return fetchCalMeta()
      .then(() => coletar('', [], 0))
      .then((items) => items.map(mapEvent).filter(Boolean));
  }

  // converte evento do Google para o formato interno da agenda, preservando
  // a cor: gcalColorId (bruto), gcalColor (hex cheio) e gcalColorBg (tom claro)
  function mapEvent(it) {
    const s = it.start && (it.start.dateTime || it.start.date);
    const e = it.end && (it.end.dateTime || it.end.date);
    if (!s) return null;
    const sd = new Date(s);
    /* p69 (Bloco 5): a DATA sai dos getters LOCAIS, na mesma base da
       HORA (getHours, logo abaixo). Antes a data era
       sd.toISOString() (UTC): um evento às 22h de sábado em São
       Paulo (UTC-3) virava 01h de domingo em UTC e caía no dia
       seguinte na agenda. Evento de dia inteiro (start.date, sem
       hora) usa a string como veio — new Date('2026-12-25') é
       meia-noite UTC e os getters locais voltariam um dia. */
    let date;
    if (it.start.dateTime) { const p2 = (n) => String(n).padStart(2, '0'); date = sd.getFullYear() + '-' + p2(sd.getMonth() + 1) + '-' + p2(sd.getDate()); }
    else date = String(it.start.date).slice(0, 10);
    const startH = it.start.dateTime ? sd.getHours() + sd.getMinutes() / 60 : 9;
    let dur = 1;
    if (it.start.dateTime && e) { const ed = new Date(e); dur = Math.max(0.5, (ed - sd) / 3600000); }
    const gcalColor = resolveColor(it.colorId || null);
    return { id: 'GC-' + it.id, gcalId: it.id, _gcal: true, patient: it.summary || '(sem título)', kind: 'GCal', vet: '', date, start: startH, dur, status: 'GCal', local: it.location || '', endereco: it.location || '', obs: it.description || '', gcalColorId: it.colorId || null, calendarId: 'primary', calendarName: calName || '', gcalColor, gcalColorBg: tint(gcalColor) };
  }

  // monta o corpo do evento (compartilhado por create/update); a cor interna
  // do agendamento (ev.color) é traduzida p/ o colorId mais próximo (Parte C
  // da spec de cores) — sem cor interna, o campo é omitido (padrão do Google)
  function eventBody(ev) {
    const pad = (n) => String(n).padStart(2, '0');
    const sh = Math.floor(ev.start), sm = Math.round((ev.start - sh) * 60);
    const e0 = ev.start + (ev.dur || 1), eh = Math.floor(e0), em = Math.round((e0 - eh) * 60);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
    return {
      summary: `${ev.kind || 'Atendimento'} — ${ev.patient}`,
      description: `Veterinário: ${ev.vet || '—'}\n${ev.obs || ''}`.trim(),
      location: ev.endereco || (ev.local && ev.local !== 'Clínica própria' ? ev.local : ''),
      start: { dateTime: `${ev.date}T${pad(sh)}:${pad(sm)}:00`, timeZone: tz },
      end: { dateTime: `${ev.date}T${pad(eh)}:${pad(em)}:00`, timeZone: tz },
      colorId: GCAL_COLOR_ID_BY_NAME[ev.color] || undefined,
    };
  }

  // cria evento no Google Calendar a partir de um agendamento interno
  function createEvent(ev) {
    bindAccount();
    return apiJson(API + '/calendars/primary/events', { method: 'POST', body: JSON.stringify(eventBody(ev)) });
  }

  // atualiza um evento existente (ev.gcalId obrigatório; sem id, cria)
  function updateEvent(ev) {
    bindAccount();
    if (!ev.gcalId) return createEvent(ev);
    return apiJson(API + '/calendars/primary/events/' + encodeURIComponent(ev.gcalId), { method: 'PATCH', body: JSON.stringify(eventBody(ev)) });
  }

  // remove um evento do Google Calendar (410 = já removido, tolerado)
  function deleteEvent(gcalId) {
    bindAccount();
    if (!gcalId) return Promise.resolve();
    return rawFetch(API + '/calendars/primary/events/' + encodeURIComponent(gcalId), { method: 'DELETE' })
      .then((res) => { if (!res.ok && res.status !== 410) throw new Error('HTTP ' + res.status); return true; });
  }

  window.VtGCal = { configured, isConnected, hasConsent, ensureSession, connect, disconnect, listRange, createEvent, updateEvent, deleteEvent, getEmail, fetchEmail };
})();
