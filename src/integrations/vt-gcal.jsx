/* ============================================================
   VetTooth Pro — Integração Google Calendar (login real)
   Google Identity Services (GIS) token flow + Calendar API v3 via fetch.
   Client ID  → localStorage 'vtGoogleClientId' (fallback: VtStore / window.GOOGLE_CLIENT_ID)
   Sessão     → localStorage 'vtGcalSession' {token, exp, email, consented, calColor, calName};
                a chave legada 'vtGcalToken' (só o access token) é migrada na
                leitura e continua atualizada em paralelo.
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

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function saveSession() {
    lsSet(LS_SESS, JSON.stringify({
      token: accessToken || '', exp: tokenExp || 0, email: userEmail || '',
      consented: !!consented, calColor: calColor || '', calName: calName || '',
    }));
    if (accessToken) lsSet(LS_TOK, accessToken); else lsDel(LS_TOK);
  }

  // restaura a sessão salva; migra o formato legado (só a string do token):
  // token legado entra com exp=0 (validade desconhecida) e consented=true —
  // no primeiro 401 ele é renovado em silêncio, não desconectado
  (function loadSession() {
    let s = null;
    try { s = JSON.parse(lsGet(LS_SESS) || 'null'); } catch (e) { s = null; }
    if (s && (s.token || s.consented)) {
      accessToken = s.token || null;
      tokenExp = s.exp || 0;
      userEmail = s.email || '';
      consented = !!s.consented;
      calColor = s.calColor || '';
      calName = s.calName || '';
    } else {
      const legacy = lsGet(LS_TOK);
      if (legacy) { accessToken = legacy; tokenExp = 0; consented = true; saveSession(); }
    }
  })();

  // Client ID: localStorage tem prioridade; depois window e VtStore (compatibilidade)
  function clientId() {
    try { const ls = localStorage.getItem(LS_CID); if (ls) return ls; } catch (e) {}
    if (window.GOOGLE_CLIENT_ID) return window.GOOGLE_CLIENT_ID;
    try { const d = (window.VtStore && window.VtStore.getData()) || {}; return (d.integrationsCfg && d.integrationsCfg.googleClientId) || ''; } catch (e) { return ''; }
  }

  function configured() { return !!clientId(); }
  function tokenValid() { return !!accessToken && (tokenExp === 0 || tokenExp - Date.now() > RENEW_MARGIN); }
  function isConnected() { return tokenValid(); }
  function hasConsent() { return !!consented; }
  function getEmail() { return userEmail; }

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
      let settled = false;
      const client = g.initTokenClient({
        client_id: cid,
        scope: SCOPE,
        callback: (resp) => {
          if (settled) return; settled = true;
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
    if (!configured()) return Promise.resolve(false);
    if (tokenValid()) return Promise.resolve(true);
    if (!consented) return Promise.resolve(false);
    return requestToken(true).then(() => true).catch(() => false);
  }

  // conexão por clique: com concessão prévia tenta o silencioso antes do
  // consentimento; sem concessão, vai direto ao consentimento (como antes)
  function connect() {
    const attempt = consented ? requestToken(true).catch(() => requestToken(false)) : requestToken(false);
    return attempt.then(() => fetchEmail());
  }

  // logout explícito do usuário: revoga o token e limpa tudo
  function disconnect() {
    const t = accessToken;
    accessToken = null; tokenExp = 0; userEmail = ''; consented = false;
    calColor = ''; calName = ''; calMetaLoaded = false;
    lsDel(LS_SESS); lsDel(LS_TOK);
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
  function listRange(startISO, endISO) {
    const timeMin = new Date(startISO + 'T00:00:00').toISOString();
    const end = new Date(endISO + 'T00:00:00'); end.setDate(end.getDate() + 1);
    const params = new URLSearchParams({ timeMin, timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '100', fields: 'items(id,summary,description,location,start,end,colorId)' });
    return fetchCalMeta()
      .then(() => apiJson(API + '/calendars/primary/events?' + params.toString()))
      .then((r) => (r.items || []).map(mapEvent).filter(Boolean));
  }

  // converte evento do Google para o formato interno da agenda, preservando
  // a cor: gcalColorId (bruto), gcalColor (hex cheio) e gcalColorBg (tom claro)
  function mapEvent(it) {
    const s = it.start && (it.start.dateTime || it.start.date);
    const e = it.end && (it.end.dateTime || it.end.date);
    if (!s) return null;
    const sd = new Date(s);
    const date = sd.toISOString().slice(0, 10);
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
    return apiJson(API + '/calendars/primary/events', { method: 'POST', body: JSON.stringify(eventBody(ev)) });
  }

  // atualiza um evento existente (ev.gcalId obrigatório; sem id, cria)
  function updateEvent(ev) {
    if (!ev.gcalId) return createEvent(ev);
    return apiJson(API + '/calendars/primary/events/' + encodeURIComponent(ev.gcalId), { method: 'PATCH', body: JSON.stringify(eventBody(ev)) });
  }

  // remove um evento do Google Calendar (410 = já removido, tolerado)
  function deleteEvent(gcalId) {
    if (!gcalId) return Promise.resolve();
    return rawFetch(API + '/calendars/primary/events/' + encodeURIComponent(gcalId), { method: 'DELETE' })
      .then((res) => { if (!res.ok && res.status !== 410) throw new Error('HTTP ' + res.status); return true; });
  }

  window.VtGCal = { configured, isConnected, hasConsent, ensureSession, connect, disconnect, listRange, createEvent, updateEvent, deleteEvent, getEmail, fetchEmail };
})();
