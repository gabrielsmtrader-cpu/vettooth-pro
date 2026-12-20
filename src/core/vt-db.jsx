/* ============================================================
   VetTooth Pro — Supabase Database Layer + Sync Bridge
   - Inicializa o cliente Supabase
   - Patcha VtStore.setData para push automático ao Supabase
   - Pull do Supabase na inicialização (restore de dados)
   - Expõe helpers por tabela: window.dbPacientes, etc.
   ============================================================ */
(function () {
  const SB_URL = 'https://rqdxybuxjtzzzpjqzojk.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJxZHh5YnV4anR6enpwanF6b2prIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMzNjcwOTIsImV4cCI6MjA5ODk0MzA5Mn0.5-lMvhedwmXNYI6n_GbjBu4jlvNAJVTZl-RAz3fSQTU';

  /* ── INIT SUPABASE ─────────────────────────────────────────── */
  function initClient() {
    if (typeof supabase === 'undefined' || !supabase.createClient) {
      setTimeout(initClient, 200);
      return;
    }
    window.vtDB = supabase.createClient(SB_URL, SB_KEY);
    window.vtDBReady = true;
    document.dispatchEvent(new Event('vtDBReady'));
    console.log('[VetTooth] Supabase conectado ✓');
    _setupSync();
  }
  initClient();

  /* ── SYNC BRIDGE ───────────────────────────────────────────── */
  // Salva/restaura todo o VtStore como JSONB na tabela dados_clinica.
  // Isso mantém 100% de compatibilidade com os módulos existentes.

  let _pushTimer = null;
  let _syncing = false;
  let _pendingPush = false;  // marcado quando offline impede o push

  /* ── Estado online/offline ──────────────────────────────────── */
  function _setOnlineStatus(online) {
    document.dispatchEvent(new CustomEvent('vtOnlineStatus', { detail: { online } }));
    if (online) {
      console.log('[vtSync] Online detectado — sincronizando dados pendentes…');
      _flushPending();
    }
  }
  window.addEventListener('online',  () => _setOnlineStatus(true));
  window.addEventListener('offline', () => _setOnlineStatus(false));

  // Registra push pendente no localStorage para sobreviver recargas
  const PENDING_KEY = 'vettooth:sync:pending';
  function _markPending()  { try { localStorage.setItem(PENDING_KEY, '1'); } catch {} }
  function _clearPending() { try { localStorage.removeItem(PENDING_KEY); } catch {} }
  function _hasPending()   { try { return !!localStorage.getItem(PENDING_KEY); } catch { return false; } }

  // Marcador da última sincronização confirmada (updated_at do servidor) e
  // carimbo da última edição local — base da regra de adoção por tempo:
  // o pull adota o remoto quando ele é mais novo que o marcador e o local
  // não está sujo. Comparações sempre via Date.parse (formatos ISO variam).
  const REMOTEAT_KEY = 'vettooth:sync:remoteAt';
  const LOCALAT_KEY  = 'vettooth:sync:localAt';
  function _getRemoteAt()    { try { return localStorage.getItem(REMOTEAT_KEY); } catch { return null; } }
  function _setRemoteAt(ts)  { try { if (ts) localStorage.setItem(REMOTEAT_KEY, ts); } catch {} }
  function _markLocalEdit()  { try { localStorage.setItem(LOCALAT_KEY, new Date().toISOString()); } catch {} }
  function _clearLocalEdit() { try { localStorage.removeItem(LOCALAT_KEY); } catch {} }
  function _ts(s) { const t = Date.parse(s || ''); return isNaN(t) ? null : t; }
  // Local "sujo": push pendente (falha/offline) ou edição local posterior ao
  // último push confirmado — nesses casos o pull NÃO adota o remoto, para
  // não perder a edição local (o push dela sobe e vence no servidor).
  function _isLocalDirty() {
    if (_hasPending()) return true;
    try {
      const localAt = _ts(localStorage.getItem(LOCALAT_KEY));
      if (localAt === null) return false;
      const remoteAt = _ts(_getRemoteAt());
      if (remoteAt === null) return true;
      return localAt > remoteAt;
    } catch { return false; }
  }

  /* ── Blindagem de gravação local (p79) ────────────────────────
     Falha ao gravar o workspace local NUNCA é engolida: as gravações
     cruas (_setDataRaw/_setDataRawClinic) reportam a falha aqui. Fica
     um estado consultável (window.vtLocalWriteGuard) + marcador
     persistido, o usuário é avisado na tela (vtSyncStatus 'error',
     que o SyncIndicator mostra, + vtToast) e TODO push fica travado
     até uma gravação crua voltar a persistir. Sem isso, a adoção que
     falhava por cota abria a conta vazia e o push seguinte subia o
     local vazio por cima da cópia boa do servidor (provado na p78,
     suítes s-descida3/s-descida4). A trava só libera com adoção
     persistida — um setData comum NÃO libera, porque o local continua
     sem os dados do servidor. */
  const WRITEGUARD_KEY = 'vettooth:sync:writeGuard';
  let _writeGuard = null; // { at, reason } da falha vigente nesta sessão
  let _writeGuardToastAt = 0;
  function _readWriteGuard() {
    try { const s = localStorage.getItem(WRITEGUARD_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
  }
  function _writeGuardActive() { return !!(_writeGuard || _readWriteGuard()); }
  function _raiseWriteGuard(reason) {
    _writeGuard = { at: new Date().toISOString(), reason: String(reason || 'erro de gravação local') };
    try { localStorage.setItem(WRITEGUARD_KEY, JSON.stringify(_writeGuard)); } catch {}
    document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'error' } }));
    const agora = Date.now();
    if (agora - _writeGuardToastAt > 10000 && typeof window.vtToast === 'function') {
      _writeGuardToastAt = agora;
      window.vtToast('Não foi possível gravar os dados neste aparelho: o armazenamento local está cheio. A sincronização foi pausada para proteger os dados da nuvem — libere espaço (ou remova anexos grandes) e recarregue o app.', 'err');
    }
    console.warn('[vtSync] Push travado: gravação local falhou —', _writeGuard.reason);
  }
  function _clearWriteGuard() {
    if (!_writeGuard && !_readWriteGuard()) return;
    _writeGuard = null;
    try { localStorage.removeItem(WRITEGUARD_KEY); } catch {}
  }
  // Estado consultável da blindagem: null = gravando normal.
  window.vtLocalWriteGuard = function () { return _writeGuard || _readWriteGuard(); };

  function _getEmail() {
    try { return localStorage.getItem('vettooth:session') || null; } catch { return null; }
  }

  async function _push() {
    const email = _getEmail();
    if (!email || !window.vtDB || !window.VtStore) return;
    const db = window.VtStore._loadDB ? window.VtStore._loadDB() : null;
    if (!db || !db.data || !db.data[email]) return;

    // Blindagem (p79): com a gravação local em falha, NUNCA subir o
    // workspace — o que está em disco pode estar vazio/incompleto e
    // apagaria a cópia boa do servidor. Fica pendente e o flush só
    // acontece depois que uma adoção voltar a persistir (o que limpa
    // a trava em _setDataRaw).
    if (_writeGuardActive()) {
      _markPending();
      document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'error' } }));
      console.warn('[vtSync] Push travado pela blindagem de gravação local (p79)');
      return;
    }

    if (!navigator.onLine) {
      _markPending();
      document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'offline' } }));
      console.log('[vtSync] Offline — push enfileirado');
      return;
    }

    document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'syncing' } }));

    // Remove fotos (base64 pesado) antes de enviar
    const raw = window.VtStore._normalizeData
      ? window.VtStore._normalizeData(db.data[email])
      : db.data[email];
    const payload = JSON.parse(JSON.stringify(raw));
    if (payload.patients) {
      payload.patients = payload.patients.map((p) => {
        const c = { ...p };
        if (c.photo && c.photo.startsWith && c.photo.startsWith('data:')) c.photo = '';
        return c;
      });
    }

    try {
      const sentAt = new Date().toISOString();
      const { error } = await window.vtDB.from('dados_clinica')
        .upsert({ email, payload, updated_at: sentAt });
      if (error) {
        console.warn('[vtSync] push error:', error.message);
        _markPending();
        document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'error' } }));
      } else {
        _clearPending();
        _setRemoteAt(sentAt);
        console.log('[vtSync] Dados salvos no Supabase ✓');
        document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'ok' } }));
      }
    } catch (e) {
      console.warn('[vtSync] push falhou:', e.message);
      _markPending();
      document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'offline' } }));
    }
  }

  // Descarrega push pendente quando online
  async function _flushPending() {
    if (!_hasPending()) return;
    await _push();
  }

  function _schedulePush() {
    clearTimeout(_pushTimer);
    _pushTimer = setTimeout(_push, 2000);
  }

  async function _pull(email) {
    if (!window.vtDB || !email) return false;
    try {
      const { data, error } = await window.vtDB.from('dados_clinica')
        .select('payload, updated_at').eq('email', email).maybeSingle();
      if (error) { console.warn('[vtSync] pull error:', error.message); return false; }
      if (!data || !data.payload) {
        // Sem dados no Supabase → push o que existe localmente
        setTimeout(_push, 500);
        return false;
      }
      const remotePayload = window.VtStore && window.VtStore._normalizeData
        ? window.VtStore._normalizeData(data.payload)
        : data.payload;
      // Adoção do remoto: bootstrap (local vazio) ou remoto mais novo que a
      // última sincronização confirmada, com o local limpo — nunca por
      // contagem de pacientes (edições/exclusões/itens não mudam a contagem).
      if (window.VtStore && window.VtStore._loadDB && window.VtStore.setData) {
        const localDb = window.VtStore._loadDB();
        const localRaw = (localDb.data && localDb.data[email]) || {};
        const local = window.VtStore._normalizeData
          ? window.VtStore._normalizeData(localRaw)
          : localRaw;
        // Corrige automaticamente backups antigos que ficaram duplamente
        // serializados como texto dentro do JSONB.
        if (typeof data.payload === 'string') {
          // Blindagem (p79): adoção só vale se a gravação persistiu.
          if (!window.VtStore._setDataRaw(email, remotePayload)) return false;
          _setRemoteAt(data.updated_at);
          _clearLocalEdit();
          setTimeout(_push, 500);
          console.log('[vtSync] Formato legado do workspace corrigido ✓');
          return true;
        }
        const remoteAt = data.updated_at || null;
        // Bootstrap: navegador vazio (local sem pacientes) adota o remoto,
        // como sempre foi — é o caminho do primeiro acesso/restauração.
        const sbPats = (remotePayload.patients || []).length;
        const localPats = (local.patients || []).length;
        if (localPats === 0 && sbPats > 0) {
          // Blindagem (p79): adoção só vale se a gravação persistiu.
          if (!window.VtStore._setDataRaw(email, remotePayload)) return false;
          _setRemoteAt(remoteAt);
          _clearLocalEdit();
          console.log('[vtSync] Dados restaurados do Supabase ✓', sbPats, 'pacientes');
          return true;
        }
        // Regra por carimbo de tempo: adota o remoto quando ele é MAIS NOVO
        // que a última sincronização confirmada e o local não está sujo.
        const remoteTs = _ts(remoteAt);
        const markerTs = _ts(_getRemoteAt());
        if (remoteTs !== null && (markerTs === null || remoteTs > markerTs) && !_isLocalDirty()) {
          // Blindagem (p79): adoção só vale se a gravação persistiu.
          if (!window.VtStore._setDataRaw(email, remotePayload)) return false;
          _setRemoteAt(remoteAt);
          _clearLocalEdit();
          console.log('[vtSync] Dados atualizados do Supabase ✓ (remoto mais novo)');
          return true;
        }
      }
    } catch (e) { console.warn('[vtSync] pull falhou:', e.message); }
    return false;
  }

  /* ── SYNC V2 — workspace por clínica (Fase 0, p38) ───────────
     Ativo somente com a flag authV2 ligada (ver _setupSync). O sync
     legado (_push/_pull acima) NÃO é alterado: aqui o push é via RPC
     push_workspace com versão otimista e o pull compara version +
     push pendente local (AUDITORIA.md §2.4). */
  let _pushTimerClinic = null;
  let _pushingClinic = false;

  function _getClinicId() {
    try { return window.VtAuth2 ? window.VtAuth2.activeClinicId() : null; } catch { return null; }
  }

  function _schedulePushClinic() {
    clearTimeout(_pushTimerClinic);
    _pushTimerClinic = setTimeout(_pushClinic, 2000);
  }

  // Remove fotos base64 de pacientes antes de enviar (mesma regra do legado)
  function _clinicPayloadForPush(ws) {
    const raw = window.VtStore._normalizeData
      ? window.VtStore._normalizeData(ws)
      : ws;
    const payload = JSON.parse(JSON.stringify(raw));
    if (payload.patients) {
      payload.patients = payload.patients.map((p) => {
        const c = { ...p };
        if (c.photo && c.photo.startsWith && c.photo.startsWith('data:')) c.photo = '';
        return c;
      });
    }
    return payload;
  }

  function _markClinicConflict(detail) {
    try {
      const meta = window.VtAuth2.getSyncMeta();
      window.VtAuth2.setSyncMeta({ ...meta, pending: true, conflict: true });
    } catch {}
    document.dispatchEvent(new CustomEvent('vtSyncConflict', { detail: detail || {} }));
    document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'conflict' } }));
  }

  async function _pushClinic() {
    const clinicId = _getClinicId();
    if (!clinicId || !window.vtDB || !window.VtStore || !window.VtAuth2) return;
    if (_pushingClinic) { _schedulePushClinic(); return; }
    const ws = window.VtAuth2.getWorkspace();
    if (!ws) return;

    // Blindagem (p79): com a gravação local em falha, o push da clínica
    // também fica travado — nunca subir um workspace que não persistiu.
    if (_writeGuardActive()) {
      const metaG = window.VtAuth2.getSyncMeta();
      window.VtAuth2.setSyncMeta({ ...metaG, pending: true });
      document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'error' } }));
      console.warn('[vtSync] Push da clínica travado pela blindagem de gravação local (p79)');
      return;
    }

    if (!navigator.onLine) {
      const metaOff = window.VtAuth2.getSyncMeta();
      window.VtAuth2.setSyncMeta({ ...metaOff, pending: true });
      document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'offline' } }));
      console.log('[vtSync] Offline — push da clínica enfileirado');
      return;
    }

    _pushingClinic = true;
    document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'syncing' } }));
    const meta = window.VtAuth2.getSyncMeta();
    const payload = _clinicPayloadForPush(ws);
    try {
      const { data, error } = await window.vtDB.rpc('push_workspace', {
        p_clinic_id: clinicId,
        p_payload: payload,
        p_base_version: meta.version || 0,
      });
      if (error) {
        console.warn('[vtSync] push_workspace error:', error.message);
        if (/version|conflit|conflict/i.test(error.message || '')) {
          // Conflito de versão: mantém o local, marca syncMeta e avisa
          // por evento (sem UI nova nesta rodada).
          _markClinicConflict({ clinicId, message: error.message });
        } else {
          window.VtAuth2.setSyncMeta({ ...meta, pending: true });
          document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'error' } }));
        }
      } else {
        let newVersion = (meta.version || 0) + 1;
        let updatedAt = new Date().toISOString();
        if (typeof data === 'number') newVersion = data;
        else if (data && typeof data === 'object') {
          if (typeof data.version === 'number') newVersion = data.version;
          if (data.updated_at) updatedAt = data.updated_at;
          else if (data.updatedAt) updatedAt = data.updatedAt;
        }
        window.VtAuth2.setSyncMeta({ version: newVersion, updatedAt, pending: false, conflict: false });
        console.log('[vtSync] Workspace da clínica salvo no Supabase ✓');
        document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'ok' } }));
      }
    } catch (e) {
      console.warn('[vtSync] push da clínica falhou:', e.message);
      const metaErr = window.VtAuth2.getSyncMeta();
      window.VtAuth2.setSyncMeta({ ...metaErr, pending: true });
      document.dispatchEvent(new CustomEvent('vtSyncStatus', { detail: { status: 'offline' } }));
    } finally {
      _pushingClinic = false;
    }
  }

  async function _pullClinic() {
    const clinicId = _getClinicId();
    if (!window.vtDB || !clinicId || !window.VtStore || !window.VtAuth2) return false;
    try {
      const { data, error } = await window.vtDB.from('dados_clinica')
        .select('payload, version, updated_at').eq('clinic_id', clinicId).maybeSingle();
      if (error) { console.warn('[vtSync] pull da clínica error:', error.message); return false; }
      if (!data || !data.payload) {
        // Sem linha no Supabase → agenda push do que existe localmente
        setTimeout(_pushClinic, 500);
        return false;
      }
      const remotePayload = window.VtStore._normalizeData
        ? window.VtStore._normalizeData(data.payload)
        : data.payload;
      const meta = window.VtAuth2.getSyncMeta();
      const remoteVersion = typeof data.version === 'number' ? data.version : 0;
      if (remoteVersion > (meta.version || 0)) {
        if (meta.pending) {
          // Local com push pendente + remoto mais novo: mantém o local
          // e marca conflito — nunca sobrescreve em silêncio (§1.3.2).
          _markClinicConflict({ clinicId, remoteVersion });
          return false;
        }
        // Blindagem (p79): a versão remota só vira a versão local se a
        // gravação persistiu — senão o próximo push subiria o workspace
        // velho/vazio por cima dela com a versão "certa".
        if (!window.VtStore._setDataRawClinic(clinicId, remotePayload)) return false;
        window.VtAuth2.setSyncMeta({ version: remoteVersion, updatedAt: data.updated_at || null, pending: false, conflict: false });
        console.log('[vtSync] Workspace da clínica atualizado do Supabase ✓ (versão ' + remoteVersion + ')');
        return true;
      }
    } catch (e) { console.warn('[vtSync] pull da clínica falhou:', e.message); }
    return false;
  }

  function _setupSyncV2() {
    if (!window.VtStore || !window.VtAuth2) {
      setTimeout(_setupSyncV2, 300);
      return;
    }

    // Expõe _setDataRawClinic: grava o workspace no namespace v2 da
    // clínica com merge raso + normalizeData (espelho do _setDataRaw
    // legado, que grava no v1 por e-mail).
    if (!window.VtStore._setDataRawClinic) {
      window.VtStore._setDataRawClinic = function (clinicId, payload) {
        try {
          const key = 'vettooth:db:v2:' + clinicId;
          let entry = null;
          try { entry = JSON.parse(localStorage.getItem(key)); } catch {}
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            entry = { workspace: null, syncMeta: null };
          }
          const current = window.VtStore._normalizeData
            ? window.VtStore._normalizeData(entry.workspace)
            : (entry.workspace || {});
          const incoming = window.VtStore._normalizeData
            ? window.VtStore._normalizeData(payload)
            : payload;
          entry.workspace = window.VtStore._normalizeData
            ? window.VtStore._normalizeData({ ...current, ...incoming })
            : { ...current, ...incoming };
          const str = JSON.stringify(entry);
          localStorage.setItem(key, str);
          // Blindagem (p79): mesmo padrão do legado — confirma relendo
          // e reporta a falha em vez de engolir.
          if (localStorage.getItem(key) !== str) {
            throw new Error('gravação local não confirmada na releitura');
          }
          _clearWriteGuard();
          return true;
        } catch (e) {
          console.warn('[vtSync] _setDataRawClinic error:', e.message);
          _raiseWriteGuard('_setDataRawClinic: ' + ((e && e.message) || e));
          return false;
        }
      };
    }

    // Patcha setData (uma vez): o original já roteia para o workspace
    // v2 via VtStore; aqui só marcamos a edição local no syncMeta e
    // agendamos o push (debounce 2 s, como o legado).
    if (!window.VtStore._v2SetDataPatched) {
      window.VtStore._v2SetDataPatched = true;
      const origSetDataV2 = window.VtStore.setData;
      window.VtStore.setData = function (patch) {
        const result = origSetDataV2.call(this, patch);
        if (result !== false && window.VtAuth2.activeClinicId()) {
          const meta = window.VtAuth2.getSyncMeta();
          window.VtAuth2.setSyncMeta({ ...meta, pending: true });
          _schedulePushClinic();
        }
        return result;
      };
    }

    // Patcha login (uma vez): após ok, pull da clínica; se adotou,
    // notifica o app como o legado faz.
    if (!window.VtStore._v2LoginPatched) {
      window.VtStore._v2LoginPatched = true;
      const origLoginV2 = window.VtStore.login;
      window.VtStore.login = async function (creds) {
        const result = await origLoginV2.call(this, creds);
        if (result && result.ok) {
          const restored = await _pullClinic();
          if (restored) {
            setTimeout(() => {
              document.dispatchEvent(new CustomEvent('vtDataRestored'));
              if (window.vtForceRefresh) window.vtForceRefresh();
            }, 100);
          } else {
            const meta = window.VtAuth2.getSyncMeta();
            if (meta.pending && navigator.onLine) _pushClinic();
          }
        }
        return result;
      };
    }

    // Online de novo: descarrega push pendente da clínica
    window.addEventListener('online', () => {
      try {
        const meta = window.VtAuth2.getSyncMeta();
        if (meta.pending) _pushClinic();
      } catch {}
    });

    // Ouve mensagens do Service Worker (push solicitado pelo SW)
    if (navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'VT_DO_PUSH') _pushClinic();
      });
    }

    // Reaponta o sync manual para o ramo v2 (com a flag desligada,
    // vtSyncNow/vtSyncPull continuam nas funções legadas, no fim
    // deste arquivo).
    window.vtSyncNow = _pushClinic;
    window.vtSyncPull = _pullClinic;

    // Na carga: pull da clínica ativa + flush de pendente
    const _initialPull = () => {
      _pullClinic().then((restored) => {
        if (restored) {
          document.dispatchEvent(new CustomEvent('vtDataRestored'));
          if (window.vtForceRefresh) window.vtForceRefresh();
        }
        const meta = window.VtAuth2.getSyncMeta();
        if (meta.pending && navigator.onLine) _pushClinic();
      });
    };
    if (window.VtAuth2.activeClinicId()) {
      _initialPull();
    } else {
      // A sessão Auth pode terminar de restaurar depois desta carga
      // (restoreSession do vt-auth2 é assíncrono): tenta uma vez mais.
      setTimeout(() => { if (window.VtAuth2.activeClinicId()) _initialPull(); }, 2000);
    }
  }

  function _setupSync() {
    if (!window.VtStore) {
      setTimeout(_setupSync, 300);
      return;
    }

    // Fase 0 (p38): com a flag authV2 ligada, o sync é por clínica.
    // O caminho legado abaixo permanece byte-idêntico.
    if (window.VtAuthV2On && window.VtAuthV2On()) { _setupSyncV2(); return; }

    // Expõe _setDataRaw para poder restaurar sem loop
    if (!window.VtStore._setDataRaw) {
      const origSetData = window.VtStore.setData;
      window.VtStore._setDataRaw = function (email, payload) {
        try {
          const db = window.VtStore._loadDB();
          const current = window.VtStore._normalizeData
            ? window.VtStore._normalizeData(db.data[email])
            : (db.data[email] || {});
          const incoming = window.VtStore._normalizeData
            ? window.VtStore._normalizeData(payload)
            : payload;
          db.data[email] = window.VtStore._normalizeData
            ? window.VtStore._normalizeData({ ...current, ...incoming })
            : { ...current, ...incoming };
          const str = JSON.stringify(db);
          localStorage.setItem('vettooth:db:v1', str);
          // Blindagem (p79): confirma a gravação relendo a chave — um
          // setItem que não persiste (cota/modo restrito) sem lançar
          // não pode contar como adoção.
          if (localStorage.getItem('vettooth:db:v1') !== str) {
            throw new Error('gravação local não confirmada na releitura');
          }
          _clearWriteGuard();
          return true;
        } catch (e) {
          console.warn('[vtSync] _setDataRaw error:', e.message);
          _raiseWriteGuard('_setDataRaw: ' + ((e && e.message) || e));
          return false;
        }
      };

      // Patcha setData para push automático
      window.VtStore.setData = function (patch) {
        origSetData.call(this, patch);
        _markLocalEdit();
        _schedulePush();
      };
    }

    // Patcha login para pull do Supabase na autenticação
    if (!window.VtStore._origLogin) {
      window.VtStore._origLogin = window.VtStore.login;
      window.VtStore.login = async function (creds) {
        const result = await window.VtStore._origLogin.call(this, creds);
        if (result && result.ok) {
          const email = (creds.email || '').trim().toLowerCase();
          const restored = await _pull(email);
          if (restored) {
            // Notifica o app para recarregar os dados
            setTimeout(() => {
              document.dispatchEvent(new CustomEvent('vtDataRestored'));
              // Força reload leve para componentes pegarem os dados novos
              if (window.vtForceRefresh) window.vtForceRefresh();
            }, 100);
          }
        }
        return result;
      };
    }

    // Ouve mensagens do Service Worker (push solicitado pelo SW)
    if (navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'VT_DO_PUSH') _push();
      });
    }

    // Se já está logado: tenta pull imediato e descarrega pending
    const email = _getEmail();
    if (email) {
      _pull(email).then((restored) => {
        if (restored) {
          document.dispatchEvent(new CustomEvent('vtDataRestored'));
          if (window.vtForceRefresh) window.vtForceRefresh();
        }
        // Se havia push pendente (feito offline), sobe agora
        if (_hasPending() && navigator.onLine) _push();
      });
    }
  }

  /* ── UTILITÁRIO ────────────────────────────────────────────── */
  const q = async (table, fn) => {
    if (!window.vtDB) return null;
    try {
      const { data, error } = await fn(window.vtDB.from(table));
      if (error) throw error;
      return data;
    } catch (e) {
      console.warn('[vtDB] ' + table + ':', e.message);
      return null;
    }
  };

  /* ── PACIENTES ─────────────────────────────────────────────── */
  window.dbPacientes = {
    getAll:   ()       => q('pacientes', t => t.select('*').order('nome')),
    get:      (id)     => q('pacientes', t => t.select('*').eq('id', id).maybeSingle()),
    search:   (s)      => q('pacientes', t => t.select('*').ilike('nome', `%${s}%`).limit(30)),
    create:   (d)      => q('pacientes', t => t.insert(d).select().single()),
    update:   (id, d)  => q('pacientes', t => t.update(d).eq('id', id).select().single()),
    delete:   (id)     => q('pacientes', t => t.delete().eq('id', id)),
  };

  /* ── TUTORES ───────────────────────────────────────────────── */
  window.dbTutores = {
    getAll:  ()       => q('tutores', t => t.select('*').order('nome')),
    get:     (id)     => q('tutores', t => t.select('*').eq('id', id).maybeSingle()),
    search:  (s)      => q('tutores', t => t.select('*').ilike('nome', `%${s}%`).limit(20)),
    create:  (d)      => q('tutores', t => t.insert(d).select().single()),
    update:  (id, d)  => q('tutores', t => t.update(d).eq('id', id).select().single()),
  };

  /* ── ATENDIMENTOS ──────────────────────────────────────────── */
  window.dbAtendimentos = {
    getAll:        ()       => q('atendimentos', t => t.select('*,pacientes(nome,especie,raca,sexo,peso)').order('data', { ascending: false })),
    getHoje:       ()       => { const d = new Date().toISOString().split('T')[0]; return q('atendimentos', t => t.select('*,pacientes(nome,especie,raca,sexo,peso,alergias)').gte('data', d + 'T00:00:00').lte('data', d + 'T23:59:59')); },
    getByPaciente: (id)     => q('atendimentos', t => t.select('*').eq('paciente_id', id).order('data', { ascending: false })),
    create:        (d)      => q('atendimentos', t => t.insert(d).select().single()),
    update:        (id, d)  => q('atendimentos', t => t.update(d).eq('id', id).select().single()),
    delete:        (id)     => q('atendimentos', t => t.delete().eq('id', id)),
  };

  /* ── AGENDA ────────────────────────────────────────────────── */
  window.dbAgenda = {
    getAll:   ()       => q('agenda', t => t.select('*').order('data').order('hora')),
    getHoje:  ()       => { const d = new Date().toISOString().split('T')[0]; return q('agenda', t => t.select('*').eq('data', d)); },
    create:   (d)      => q('agenda', t => t.insert(d).select().single()),
    update:   (id, d)  => q('agenda', t => t.update(d).eq('id', id).select().single()),
    delete:   (id)     => q('agenda', t => t.delete().eq('id', id)),
  };

  /* ── FINANCEIRO ────────────────────────────────────────────── */
  window.dbFinanceiro = {
    getAll:    ()            => q('financeiro', t => t.select('*,pacientes(nome)').order('data', { ascending: false })),
    getByMes:  (ano, mes)    => { const s = `${ano}-${String(mes).padStart(2, '0')}-01`; const lastDay = new Date(ano, mes, 0).getDate(); const e = `${ano}-${String(mes).padStart(2, '0')}-${lastDay}`; return q('financeiro', t => t.select('*').gte('data', s).lte('data', e)); },
    create:    (d)           => q('financeiro', t => t.insert(d).select().single()),
    update:    (id, d)       => q('financeiro', t => t.update(d).eq('id', id).select().single()),
    delete:    (id)          => q('financeiro', t => t.delete().eq('id', id)),
  };

  /* ── ASSINATURAS ───────────────────────────────────────────── */
  window.dbAssinaturas = {
    getAll:  ()       => q('assinaturas', t => t.select('*,pacientes(nome)').order('created_at', { ascending: false })),
    create:  (d)      => q('assinaturas', t => t.insert(d).select().single()),
    update:  (id, d)  => q('assinaturas', t => t.update(d).eq('id', id).select().single()),
    delete:  (id)     => q('assinaturas', t => t.delete().eq('id', id)),
  };

  /* ── ODONTOGRAMAS ──────────────────────────────────────────── */
  window.dbOdontogramas = {
    getByPaciente: (id)     => q('odontogramas', t => t.select('*').eq('paciente_id', id).order('created_at', { ascending: false })),
    create:        (d)      => q('odontogramas', t => t.insert(d).select().single()),
    update:        (id, d)  => q('odontogramas', t => t.update(d).eq('id', id).select().single()),
  };

  /* ── PROCEDIMENTOS ─────────────────────────────────────────── */
  window.dbProcedimentos = {
    getByAtendimento: (id)  => q('procedimentos', t => t.select('*').eq('atendimento_id', id)),
    getByPaciente:    (id)  => q('procedimentos', t => t.select('*').eq('paciente_id', id).order('data', { ascending: false })),
    create:           (d)   => q('procedimentos', t => t.insert(d).select().single()),
  };

  /* ── VACINAS ───────────────────────────────────────────────── */
  window.dbVacinas = {
    getByPaciente: (id)  => q('vacinas', t => t.select('*').eq('paciente_id', id).order('data_aplicacao', { ascending: false })),
    create:        (d)   => q('vacinas', t => t.insert(d).select().single()),
  };

  /* ── EXAMES ────────────────────────────────────────────────── */
  window.dbExames = {
    getByPaciente: (id)     => q('exames', t => t.select('*').eq('paciente_id', id).order('data_solicitacao', { ascending: false })),
    create:        (d)      => q('exames', t => t.insert(d).select().single()),
    update:        (id, d)  => q('exames', t => t.update(d).eq('id', id).select().single()),
  };

  /* ── DADOS CLÍNICA (cloud backup) ─────────────────────────── */
  window.dbClinica = {
    pull:  (email)   => q('dados_clinica', t => t.select('payload').eq('email', email).maybeSingle()),
    push:  (email, payload) => q('dados_clinica', t => t.upsert({ email, payload, updated_at: new Date().toISOString() })),
  };

  /* ── HELPER localStorage fallback ─────────────────────────── */
  window.vtStore = {
    get:    (key)          => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } },
    set:    (key, val)     => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} },
    push:   (key, item)    => { const arr = window.vtStore.get(key) || []; arr.push(item); window.vtStore.set(key, arr); return arr; },
    update: (key, id, p)   => { const arr = (window.vtStore.get(key) || []).map(x => x.id === id ? Object.assign({}, x, p) : x); window.vtStore.set(key, arr); return arr; },
    remove: (key, id)      => { const arr = (window.vtStore.get(key) || []).filter(x => x.id !== id); window.vtStore.set(key, arr); return arr; },
  };

  /* ── EXPORT forçar sync manual ─────────────────────────────── */
  window.vtSyncNow = _push;
  window.vtSyncPull = _pull;

})();
