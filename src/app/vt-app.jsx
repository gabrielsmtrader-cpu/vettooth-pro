/* ============================================================
   VetTooth Pro — app (shell + dashboard + navegação)
   ============================================================ */
const { useState, useEffect } = React;

/* p69 (Bloco 5 — Tempo): "hoje" no fuso LOCAL do aparelho.
   new Date().toISOString() é UTC: em São Paulo (UTC-3) o dia vira
   às 21h, e Dashboard/Agenda/KPIs passavam a viver no dia seguinte
   entre 21h e 23h59. vtLocalISO monta YYYY-MM-DD pelos getters
   locais — mesma base do PR.todayBR (que já era local). */
function vtLocalISO(d) {
  const dt = d || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
}

function vtApptTimeValue(appt) {
  const raw = appt && (appt.time ?? appt.start);
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const text = String(raw ?? '').trim();
  const clock = text.match(/^(\d{1,2}):(\d{2})/);
  if (clock) return Number(clock[1]) + Number(clock[2]) / 60;
  const numeric = Number(text.replace(',', '.'));
  return Number.isFinite(numeric) ? numeric : Number.POSITIVE_INFINITY;
}

function vtCompareAppointments(a, b) {
  return vtApptTimeValue(a) - vtApptTimeValue(b);
}

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'pacientes', label: 'Pacientes', icon: 'paw' },
  { id: 'clientes', label: 'Responsáveis', icon: 'users' },
  { id: 'agenda', label: 'Agenda', icon: 'calendar' },
  { id: 'odontograma', label: 'Odontograma', icon: 'tooth' },
  { id: 'atendimentos', label: 'Atendimentos', icon: 'stethoscope' },
  { id: 'insumos', label: 'Estoque', icon: 'box' },
  { id: 'financas', label: 'Finanças', icon: 'dollar' },
  { id: 'relatorios', label: 'Relatórios', icon: 'chart' },
  { id: 'config', label: 'Configurações', icon: 'gear' },
  { id: 'ia', label: 'IA Assistente', icon: 'spark' },
];

function Sidebar({ active, setActive }) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const today = vtLocalISO();
  /* p76 (defeito 4 da verificação ao vivo): o selo contava só os
     eventos da agenda, enquanto o "Hoje" do Dashboard conta a
     lista unificada (eventos + atendimentos do dia, sem duplicar
     espelhados) — os dois números batiam de frente na mesma tela
     ("Agenda 4" × "Hoje 6"). O selo usa a MESMA vtHojeList do
     Dashboard (declarada neste arquivo). */
  const agToday = vtHojeList(d.agendaAppts || [], d.atendimentos || [], d.patients || [], today).length;
  const lowStock = (d.inventory || []).filter((i) => !vtIsDespesaEstoque(i) && !vtIsSoCustoEstoque(i) && Number(i.qty != null ? i.qty : i.stock) <= Number(i.min || 0)).length;
  const badges = { agenda: agToday, insumos: lowStock };
  return (
    <aside className="vt-sidebar">
      <div className="vt-logo">
        <VtLogoMark />
        <div className="vt-logo-text">VETTOOTH <span className="pro">PRO</span></div>
      </div>
      <nav className="vt-nav">
        {NAV.map((n) => (
          <button key={n.id} className={`vt-nav-item${active === n.id ? ' active' : ''}`} onClick={() => setActive(n.id)}>
            <VtIcon name={n.icon} />
            <span>{n.label}</span>
            {badges[n.id] > 0 ? <span className={`vt-nav-badge${n.id === 'insumos' ? ' red' : ''}`}>{badges[n.id]}</span> : null}
          </button>
        ))}
      </nav>
      <div className="vt-nav-foot">VetTooth Pro · v1.0</div>
    </aside>
  );
}

function GlobalSearch({ nav }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const inputRef = React.useRef(null);
  const boxRef = React.useRef(null);

  // atalho de teclado: Ctrl/Cmd+K ou "/" foca a busca
  React.useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        inputRef.current && inputRef.current.focus();
        setOpen(true);
      }
      if (e.key === 'Escape') { setOpen(false); inputRef.current && inputRef.current.blur(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  React.useEffect(() => {
    const onDoc = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const term = q.trim().toLowerCase();
  const results = (() => {
    if (!term) return [];
    const d = (window.VtStore && window.VtStore.getData()) || {};
    const pats = d.patients || [];
    const ats = d.atendimentos || [];
    const out = [];
    // pacientes — nome, espécie, raça, id (PAC/equivalente), microchip, tutor
    pats.forEach((p) => {
      const code = window.vtPacienteCode ? window.vtPacienteCode(p) : '';
      const hay = [p.name, p.species, p.breed, p.id, code, p.chip, p.owner].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(term)) out.push({ kind: 'paciente', icon: 'paw', id: p.id, title: p.name, sub: `${p.species || ''}${p.breed ? ' · ' + p.breed : ''} · ${p.owner || 'sem responsável'}`, data: p });
    });
    // responsáveis — nome, telefone, email (owners + tutores derivados de pacientes)
    const ownersSeen = new Set();
    const ownersList = (d.owners || []).slice();
    pats.forEach((p) => { if (p.owner && !ownersList.some((o) => o.name === p.owner)) ownersList.push({ id: 'auto-' + p.id, name: p.owner, phone: p.phone, phone2: p.phone2, whats: p.whats, email: p.email }); });
    ownersList.forEach((o) => {
      if (ownersSeen.has(o.name)) return;
      const code = window.vtClienteCode ? window.vtClienteCode(o) : '';
      const hay = [o.name, code, o.phone, o.phone2, o.whats, o.email, o.cpf].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(term)) { ownersSeen.add(o.name); out.push({ kind: 'responsavel', icon: 'users', id: o.id, title: o.name, sub: [code, o.whats || o.phone, o.email].filter((x) => x && x !== '—').join(' · ') || 'responsável', data: o }); }
    });
    // atendimentos — data, tipo, paciente, procedimento
    ats.forEach((a) => {
      const hay = [a.patientName, a.type, a.date, a.procedure, a.vet].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(term)) out.push({ kind: 'atendimento', icon: 'stethoscope', id: a.id, title: `${a.type || 'Atendimento'} · ${a.patientName || ''}`, sub: [a.date, (a.vet || '').replace('M.V. ', '')].filter(Boolean).join(' · '), data: a });
    });
    return out.slice(0, 12);
  })();

  const groups = [
    { kind: 'paciente', label: 'Pacientes', items: results.filter((r) => r.kind === 'paciente') },
    { kind: 'responsavel', label: 'Responsáveis', items: results.filter((r) => r.kind === 'responsavel') },
    { kind: 'atendimento', label: 'Atendimentos', items: results.filter((r) => r.kind === 'atendimento') },
  ].filter((g) => g.items.length);

  const choose = (r) => {
    setOpen(false); setQ('');
    if (r.kind === 'paciente') nav.patient(r.id);
    else if (r.kind === 'responsavel') nav.owner(r.title);
    else if (r.kind === 'atendimento') nav.atendimento(r.data.patientId, r.id);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && results[hi]) { e.preventDefault(); choose(results[hi]); }
  };

  React.useEffect(() => { setHi(0); }, [q]);
  let flatIdx = -1;

  return (
    <div className="vt-search" ref={boxRef}>
      <VtIcon name="search" size={18} />
      <input ref={inputRef} placeholder="Buscar paciente, responsável, ID…   (Ctrl+K)" value={q} maxLength={100}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown} />
      {q && <button className="vt-search-clear" onMouseDown={(e) => { e.preventDefault(); setQ(''); inputRef.current && inputRef.current.focus(); }}>×</button>}
      {open && term && (
        <div className="vt-search-pop">
          {results.length === 0 ? (
            <div className="vt-search-empty">Nenhum resultado para “{q}”.</div>
          ) : groups.map((g) => (
            <div key={g.kind} className="vt-search-group">
              <div className="vt-search-glabel">{g.label}</div>
              {g.items.map((r) => { flatIdx++; const idx = flatIdx; return (
                <button key={r.kind + r.id} className={`vt-search-item${idx === hi ? ' on' : ''}`}
                  onMouseEnter={() => setHi(idx)} onMouseDown={(e) => { e.preventDefault(); choose(r); }}>
                  <span className={`vt-search-ic ${r.kind}`}><VtIcon name={r.icon} size={15} /></span>
                  <span className="vt-search-tx"><b>{r.title}</b><i>{r.sub}</i></span>
                  <VtIcon name="chevron" size={15} />
                </button>
              ); })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SyncIndicator() {
  const [online, setOnline] = useState(navigator.onLine);
  const [status, setStatus] = useState('ok'); // 'ok' | 'syncing' | 'offline' | 'error'

  React.useEffect(() => {
    const onOnline  = () => setOnline(true);
    const onOffline = () => { setOnline(false); setStatus('offline'); };
    const onSync    = (e) => setStatus(e.detail.status);
    window.addEventListener('online',  onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('vtSyncStatus', onSync);
    return () => {
      window.removeEventListener('online',  onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('vtSyncStatus', onSync);
    };
  }, []);

  if (online && status === 'ok') return null; // não mostra nada quando tudo OK

  const cfg = online
    ? status === 'syncing'
      ? { color: '#2563eb', bg: 'rgba(37,99,235,.08)', icon: '↑', label: 'Sincronizando…' }
      : status === 'error'
      ? { color: '#dc2626', bg: 'rgba(220,38,38,.08)', icon: '⚠', label: 'Erro ao sincronizar' }
      : { color: '#14a8a0', bg: 'rgba(20,168,160,.08)', icon: '✓', label: 'Online' }
    : { color: '#d97706', bg: 'rgba(217,119,6,.10)', icon: '⚡', label: 'Offline — dados salvos localmente' };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 99,
      background: cfg.bg, color: cfg.color, fontSize: 12, fontWeight: 600, marginRight: 8,
      border: `1px solid ${cfg.color}22`, whiteSpace: 'nowrap' }}>
      <span>{cfg.icon}</span>
      <span>{cfg.label}</span>
    </div>
  );
}

function TopBar({ user, onLogout, onAvatar, onProfileUpdate, nav, onLock, canAdmin, onAdmin }) {
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(null); // 'perfil' | 'atalhos' | 'novidades' | 'ajuda'
  const [dark, setDark] = useState(() => document.body.classList.contains('vt-dark'));
  const [pf, setPf] = useState({});
  const initials = (user && user.name ? user.name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('') : 'VT').toUpperCase();

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    document.body.classList.toggle('vt-dark', next);
    if (window.VtStore) window.VtStore.setData({ darkMode: next });
  };

  const openModal = (m) => { setMenu(false); if (m === 'perfil') setPf({ name: user && user.name || '', email: user && user.email || '', phone: user && user.phone || '', cargo: user && user.cargo || '', especialidade: user && user.especialidade || '', crmv: user && user.crmv || '', crmvUF: user && user.crmvUF || '', newPass: '', confPass: '' }); setModal(m); };

  const savePerfil = () => {
    const { newPass, confPass, curPass, ...profileFields } = pf;
    if (newPass || confPass) {
      if (newPass !== confPass) { window.vtToast && window.vtToast('As senhas não coincidem.', 'error'); return; }
      if (newPass.length < 6) { window.vtToast && window.vtToast('Nova senha precisa de 6+ caracteres.', 'error'); return; }
      if (!curPass) { window.vtToast && window.vtToast('Informe a senha atual para alterá-la.', 'error'); return; }
      const r = window.VtStore && window.VtStore.changePassword && window.VtStore.changePassword(curPass, newPass);
      if (r && !r.ok) { window.vtToast && window.vtToast(r.error, 'error'); return; }
    }
    if (window.VtStore && window.VtStore.updateProfile) window.VtStore.updateProfile(profileFields);
    if (onProfileUpdate) onProfileUpdate(profileFields);
    window.vtToast && window.vtToast('Perfil atualizado com sucesso!', 'ok');
    setModal(null);
  };

  const closeMenu = () => setMenu(false);

  React.useEffect(() => {
    const saved = window.VtStore && window.VtStore.getData && window.VtStore.getData();
    if (saved && saved.darkMode) { setDark(true); document.body.classList.add('vt-dark'); }
    const handler = (e) => { if (!e.target.closest('.vt-user')) setMenu(false); };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  const SHORTCUTS = [
    { key: 'Ctrl + K', label: 'Busca global' }, { key: 'Ctrl + N', label: 'Novo paciente' },
    { key: 'Ctrl + A', label: 'Nova consulta' }, { key: 'Ctrl + F', label: 'Ir para Finanças' },
    { key: 'Ctrl + E', label: 'Ir para Estoque' }, { key: 'Esc', label: 'Fechar modal / menu' },
    { key: 'Alt + 1', label: 'Dashboard' }, { key: 'Alt + 2', label: 'Pacientes' },
    { key: 'Alt + 3', label: 'Agenda' }, { key: 'Alt + 4', label: 'Atendimentos' },
  ];

  const NEWS = [
    { ver: 'v2.4', data: 'Jul/2026', titulo: 'Ficha do Responsável completa', desc: 'KPIs financeiros, classificação automática (VIP/Frequente), status de pagamento e gráfico de gastos mensais.' },
    { ver: 'v2.3', data: 'Jun/2026', titulo: 'Ficha Anestésica + Estoque v3', desc: 'Novo módulo de anestesia com checklists pré/pós e monitoração intraoperatória. Estoque com código de barras, markup e fornecedores.' },
    { ver: 'v2.2', data: 'Mai/2026', titulo: 'Financeiro v4 e multi-contas', desc: 'Múltiplas contas bancárias, DRE por regime (caixa/competência), fluxo de caixa previsto vs. real.' },
  ];

  const menuItem = (icon, label, onClick, color, badge) => (
    <button className="vt-umi" style={{ color: color || 'var(--ink)' }} onClick={onClick}>
      <span className="vt-umi-ic">{icon}</span>
      <span style={{ flex: 1 }}>{label}</span>
      {badge && <span style={{ fontSize: 10, background: 'var(--teal)', color: '#fff', padding: '1px 7px', borderRadius: 99, fontWeight: 700 }}>{badge}</span>}
    </button>
  );

  return (
    <header className="vt-topbar">
      <GlobalSearch nav={nav} />
      <div className="vt-topbar-spacer" />
      <div className="vt-topbar-actions">
        <SyncIndicator />
        {canAdmin && onAdmin && <button className="vt-bell" title="Área Admin — usuários, assinaturas e sistema da plataforma" onClick={onAdmin} style={{ width: 'auto', padding: '0 12px', fontSize: 13, fontWeight: 700, gap: 6, color: 'var(--teal)' }}>🛡️ Admin</button>}
        {onLock && <button className="vt-bell" title="Bloquear tela (PIN)" onClick={onLock} style={{ fontSize: 16 }}>🔒</button>}
        <button className="vt-bell" onClick={() => window.vtToast && window.vtToast('Sem notificações novas.', 'ok')}><VtIcon name="bell" size={20} /><span className="dot" /></button>
        <div className="vt-user" style={{ position: 'relative' }} onClick={() => setMenu(!menu)}>
          {user && user.avatar ? <img className="vt-avatar" src={user.avatar} alt="" style={{ objectFit: 'cover' }} /> : <div className="vt-avatar">{initials}</div>}
          <div className="vt-user-name">{user ? user.name.split(' ')[0] : 'Usuário'}</div>
          <VtIcon name="chevron" size={16} />
          {menu && (
            <div className="vt-user-menu" onClick={(e) => e.stopPropagation()} style={{ width: 260 }}>
              <div className="vt-user-menu-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  {user && user.avatar ? <img className="vt-avatar" src={user.avatar} alt="" style={{ objectFit: 'cover', width: 40, height: 40, fontSize: 16 }} /> : <div className="vt-avatar" style={{ width: 40, height: 40, fontSize: 16, flex: 'none' }}>{initials}</div>}
                  <div><b style={{ fontSize: 14 }}>{user ? user.name : ''}</b><i style={{ display: 'block', fontSize: 12, color: 'var(--muted)', fontStyle: 'normal' }}>{user ? user.email : ''}</i></div>
                </div>
                {user && user.clinic && <span>{user.clinic}</span>}
              </div>
              <div style={{ padding: '6px 4px' }}>
                {menuItem('👤', 'Meu perfil', () => openModal('perfil'))}
                <label className="vt-umi" style={{ color: 'var(--ink)', cursor: 'pointer' }}>
                  <span className="vt-umi-ic">📷</span>
                  <span style={{ flex: 1 }}>Trocar foto / avatar</span>
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { window.VtStore.updateProfile && window.VtStore.updateProfile({ avatar: r.result }); if (onAvatar) onAvatar(r.result); }; r.readAsDataURL(f); closeMenu(); }} />
                </label>
                <div className="vt-umi" style={{ color: 'var(--ink)', cursor: 'pointer' }} onClick={toggleDark}>
                  <span className="vt-umi-ic">{dark ? '☀️' : '🌙'}</span>
                  <span style={{ flex: 1 }}>{dark ? 'Modo claro' : 'Modo escuro'}</span>
                  <span style={{ width: 36, height: 20, background: dark ? 'var(--teal)' : '#d1d5db', borderRadius: 99, display: 'flex', alignItems: 'center', padding: '0 3px', transition: 'background 0.2s' }}>
                    <span style={{ width: 14, height: 14, borderRadius: 99, background: '#fff', transform: dark ? 'translateX(16px)' : 'translateX(0)', transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)' }} />
                  </span>
                </div>
                <div style={{ borderTop: '1px solid var(--line-2)', margin: '6px 0' }} />
                {menuItem('⌨️', 'Atalhos de teclado', () => openModal('atalhos'))}
                {menuItem('🆕', 'Novidades', () => openModal('novidades'), null, 'v2.4')}
                {menuItem('❓', 'Ajuda & Suporte', () => openModal('ajuda'))}
                <div style={{ borderTop: '1px solid var(--line-2)', margin: '6px 0' }} />
                {menuItem('🚪', 'Sair da conta', onLogout, 'var(--red)')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Meu Perfil */}
      {modal === 'perfil' && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
            <button className="fin-modal-x" onClick={() => setModal(null)}>×</button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              {user && user.avatar ? <img className="vt-avatar" src={user.avatar} alt="" style={{ width: 56, height: 56, objectFit: 'cover' }} /> : <div className="vt-avatar" style={{ width: 56, height: 56, fontSize: 20 }}>{initials}</div>}
              <div><h3 style={{ margin: 0 }}>Meu Perfil</h3><p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>Dados do usuário logado</p></div>
            </div>
            <div className="vt-form-row">
              <VtField label="Nome completo" value={pf.name} onChange={(v) => setPf({ ...pf, name: v })} width="100%" required />
            </div>
            <div className="vt-form-row">
              <VtField label="E-mail" value={pf.email} onChange={(v) => setPf({ ...pf, email: v })} width="60%" />
              <VtField label="Telefone / WhatsApp" value={pf.phone} onChange={(v) => setPf({ ...pf, phone: v })} width="38%" />
            </div>
            <div className="vt-form-row">
              <VtField label="Cargo / Função" value={pf.cargo} onChange={(v) => setPf({ ...pf, cargo: v })} placeholder="Ex: Médico-veterinário" width="48%" />
              <VtField label="Especialidade" value={pf.especialidade} onChange={(v) => setPf({ ...pf, especialidade: v })} placeholder="Ex: Odontologia veterinária" width="48%" />
            </div>
            <div className="vt-form-row">
              <VtField label="CRMV" value={pf.crmv} onChange={(v) => setPf({ ...pf, crmv: v })} placeholder="Ex: 12345" width="35%" />
              <VtField label="UF do CRMV" value={pf.crmvUF} onChange={(v) => setPf({ ...pf, crmvUF: v })} placeholder="Ex: SP" width="20%" />
              <div style={{ flex: 1 }} />
            </div>
            <div style={{ borderTop: '1px solid var(--line-2)', paddingTop: 16, marginTop: 8 }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', marginBottom: 10 }}>ALTERAR SENHA <span style={{ fontWeight: 400 }}>(deixe em branco para manter a atual)</span></p>
              <div className="vt-form-row">
                <VtField label="Senha atual" value={pf.curPass} onChange={(v) => setPf({ ...pf, curPass: v })} type="password" width="31%" />
                <VtField label="Nova senha" value={pf.newPass} onChange={(v) => setPf({ ...pf, newPass: v })} type="password" width="31%" />
                <VtField label="Confirmar nova senha" value={pf.confPass} onChange={(v) => setPf({ ...pf, confPass: v })} type="password" width="31%" />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <button className="vt-btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
              <button className="vt-btn-primary" onClick={savePerfil}>Salvar alterações</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Atalhos de Teclado */}
      {modal === 'atalhos' && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" style={{ width: 420 }} onClick={(e) => e.stopPropagation()}>
            <button className="fin-modal-x" onClick={() => setModal(null)}>×</button>
            <h3 style={{ marginTop: 0 }}>⌨️ Atalhos de Teclado</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {SHORTCUTS.map((s) => (
                <div key={s.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderRadius: 9, background: 'var(--bg)' }}>
                  <span style={{ fontSize: 14 }}>{s.label}</span>
                  <kbd style={{ background: 'var(--card)', border: '1.5px solid var(--line)', borderRadius: 7, padding: '3px 10px', fontSize: 12, fontWeight: 700, fontFamily: 'monospace', color: 'var(--navy)', boxShadow: '0 1px 0 var(--line)' }}>{s.key}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Novidades */}
      {modal === 'novidades' && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
            <button className="fin-modal-x" onClick={() => setModal(null)}>×</button>
            <h3 style={{ marginTop: 0 }}>🆕 Novidades do VetTooth Pro</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {NEWS.map((n) => (
                <div key={n.ver} style={{ background: 'var(--bg)', borderRadius: 12, padding: '14px 16px', borderLeft: '4px solid var(--teal)' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ background: 'var(--teal)', color: '#fff', fontWeight: 800, fontSize: 12, padding: '2px 9px', borderRadius: 99 }}>{n.ver}</span>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{n.data}</span>
                  </div>
                  <b style={{ fontSize: 14 }}>{n.titulo}</b>
                  <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>{n.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Ajuda */}
      {modal === 'ajuda' && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" style={{ width: 420 }} onClick={(e) => e.stopPropagation()}>
            <button className="fin-modal-x" onClick={() => setModal(null)}>×</button>
            <h3 style={{ marginTop: 0 }}>❓ Ajuda & Suporte</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                { icon: '📖', label: 'Central de Ajuda', desc: 'Tutoriais e documentação do sistema', action: () => window.vtToast && window.vtToast('Documentação em construção.', 'ok') },
                { icon: '💬', label: 'Falar com Suporte', desc: 'Chat com a equipe técnica', action: () => window.vtToast && window.vtToast('Suporte via WhatsApp em breve.', 'ok') },
                { icon: '🐞', label: 'Reportar um problema', desc: 'Enviar bug ou sugestão', action: () => window.vtToast && window.vtToast('Obrigado! Feedback registrado.', 'ok') },
                { icon: '📹', label: 'Vídeos tutoriais', desc: 'Aprenda a usar o sistema', action: () => window.vtToast && window.vtToast('Vídeos em construção.', 'ok') },
              ].map((item) => (
                <button key={item.label} onClick={item.action} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'var(--bg)', textAlign: 'left', width: '100%', border: 'none', cursor: 'pointer' }}>
                  <span style={{ fontSize: 24 }}>{item.icon}</span>
                  <div><b style={{ fontSize: 14 }}>{item.label}</b><p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>{item.desc}</p></div>
                </button>
              ))}
            </div>
            <div style={{ marginTop: 16, padding: '12px 14px', background: 'var(--teal-t)', borderRadius: 12 }}>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--teal-d)', fontWeight: 600 }}>VetTooth Pro · Dentalis Vet</p>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>Sistema de gestão veterinária para odontologia. Versão 2.4</p>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

/* ----------------------- Dashboard ----------------------- */

function vtTxISO(t) {
  // suporta DD/MM/YYYY e YYYY-MM-DD
  const s = t.date || t.paidAt || '';
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s.slice(0, 10);
}
/* Rodada Financeiro Real (p35): data de PAGAMENTO (caixa) da
   transação — paidAt || date, normalizada. É a metade local da
   fonte única de vt-flow.js (vtFlow.txDataPagamento); o Dashboard
   usa esta para tudo que é "recebido/pago em <período>". Antes o
   "Recebido hoje" usava vtTxISO (data de LANÇAMENTO), então a
   baixa de um pendente antigo nunca aparecia como recebida. */
function vtTxPagoISO(t) {
  const s = (t && (t.paidAt || t.date)) || '';
  /* p76: a regex era ANCORADA (^...$) e divergia da canônica de
     vt-flow.js (txISOData, sem âncora): um paidAt BR com sufixo
     (ex.: "20/12/2026 14:32") caía no slice(0,10) cru e sumia do
     "Recebido hoje" aqui, mas contava nas Finanças. Mesma
     normalização nas duas pontas agora. */
  const m = String(s).match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(s).slice(0, 10);
}
function vtIsReceita(t) { return t.kind === 'receita' || t.type === 'entrada'; }
function vtIsCusto(t)   { return t.kind === 'custo'   || t.type === 'saida'; }
function vtTxVal(t)     { return Number(t.value || t.val || 0); }
function vtStockQty(i)  { return Number(i.qty != null ? i.qty : i.stock); }
/* Item de estoque tipo Despesa (regra idêntica à de vt-estoque3.jsx,
   stqTipo/stqIsDespesa): tipo gravado vale; legado sem tipo com nome
   /aluguel/i é Despesa (a migração que grava o tipo só roda ao abrir a
   tela de Estoque, então o Dashboard precisa da mesma detecção).
   Despesa NÃO entra em alertas/contagens de estoque. */
function vtIsDespesaEstoque(i) {
  if (!i) return false;
  if (i.tipo) return i.tipo === 'Despesa';
  return /aluguel/i.test(i.name || '');
}
/* Item só de custo (Rodada Estoque — Itens só de Custo): não é
   estoque físico, então fica fora dos alertas/contagens de estoque
   baixo, como Despesa. A marca é a propriedade gravada no registro
   (soCusto, ver vt-estoque3.jsx) — sem detecção por nome aqui. */
function vtIsSoCustoEstoque(i) {
  return !!(i && i.soCusto);
}
function vtIsCancel(s)  { return s === 'arquivado' || s === 'cancelado'; }

/* ============================================================
   KPIs unificados (auditoria §3/§12 P0-2) — FONTE ÚNICA
   Contrato (o mesmo que src/core/vt-flow.js deve implementar em
   window.VtFlow.calcularTotais; quando ele existe, ele é canônico):
     entrada:  { tx, ats, patients, ym, start, end }
       tx: fin.tx[] · ats: atendimentos[] · patients: patients[]
       ym: 'YYYY-MM' (mês de referência p/ faturamento e procedimentos)
       start/end: 'YYYY-MM-DD' (período p/ ticket médio e taxa de retorno)
     saída: { fatMes, fatMesPago, fatMesPendente, custoMes,
              ticket, ticketN, taxaRetorno, retornoNum, retornoDen, procMes }
   Definições (iguais no Dashboard, em Finanças e em Relatórios):
     - faturamento do mês = receitas com date no mês (pago + pendente);
       pago e pendente são sempre mostrados separados, nunca somados
       sem rótulo. (p35) fatMesPago é o RECEBIDO do mês em caixa —
       receitas pagas com data de PAGAMENTO (paidAt || date) no mês,
       lançadas quando forem; custoMes = custos pagos com pagamento
       no mês. Faturado/pendente seguem por competência (date).
     - ticket médio = ticket ÚNICO da p67: Σ receitas PAGAS do
       período (start..end) ÷ nº de ATENDIMENTOS PAGOS distintos
       (por atId; sem atId conta 1); pendente/cancelado fora.
     - taxa de retorno = pacientes com >1 atendimento no período /
       pacientes com atendimento no período (numerador e denominador
       no MESMO período; cancelado/arquivado não contam).
     - procedimentos/mês = só atendimentos FINALIZADOS no mês
       (nunca agendados, nunca em andamento).
   Fallback local abaixo: fórmulas IDÊNTICAS às do contrato; usado só
   quando window.VtFlow.calcularTotais não está disponível.
   ============================================================ */
function vtAtISO(a) {
  const s = (a && (a.dataISO || a.date || '')) || '';
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s.slice(0, 10);
}
window.vtParseMoney = function (v) {
  if (window.VtFlow && typeof window.VtFlow.parseMoney === 'function') { try { return window.VtFlow.parseMoney(v); } catch (e) {} }
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  return Number(String(v == null ? '' : v).replace(/[^\d,]/g, '').replace(',', '.')) || 0;
};
window.vtKpiCalc = function (input) {
  const tx = (input && input.tx) || [];
  const ats = (input && input.ats) || [];
  const today = vtLocalISO();
  const ym = (input && input.ym) || today.slice(0, 7);
  const start = (input && input.start) || (ym + '-01');
  const end = (input && input.end) || today;
  const rec = tx.filter(vtIsReceita);
  const recMes = rec.filter((t) => vtTxISO(t).slice(0, 7) === ym);
  const fatMes = recMes.reduce((s, t) => s + vtTxVal(t), 0);
  /* Rodada Financeiro Real (p35): fatMesPago = RECEBIDO no mês
     (caixa: data de pagamento no mês, qualquer que seja a data de
     lançamento) e custoMes = custos PAGOS com pagamento no mês —
     mesmas definições do adaptador canônico (vt-flow.js). */
  const fatMesPago = rec.filter((t) => (t.status === 'pago' || t.status === 'recebido') && vtTxPagoISO(t).slice(0, 7) === ym).reduce((s, t) => s + vtTxVal(t), 0);
  const fatMesPendente = recMes.filter((t) => t.status === 'pendente').reduce((s, t) => s + vtTxVal(t), 0);
  const custoMes = tx.filter((t) => vtIsCusto(t) && (t.status === 'pago' || t.status === 'recebido') && vtTxPagoISO(t).slice(0, 7) === ym).reduce((s, t) => s + vtTxVal(t), 0);
  const recPeriodo = rec.filter((t) => { const iso = vtTxISO(t); return iso >= start && iso <= end; });
  /* Rodada Bloco 1 (p67): ticket ÚNICO — mesma fórmula do canônico
     (VtFlow.ticketMedioInfo): só receitas pagas ÷ atendimentos
     pagos distintos por atId (sem atId conta 1). */
  const pagasPeriodo = recPeriodo.filter((t) => t.status === 'pago' || t.status === 'recebido');
  const atsPagosK = {}; let avulsosK = 0;
  pagasPeriodo.forEach((t) => { if (t.atId) atsPagosK[t.atId] = 1; else avulsosK++; });
  const ticketN = Object.keys(atsPagosK).length + avulsosK;
  const ticket = ticketN ? Math.round((pagasPeriodo.reduce((s, t) => s + vtTxVal(t), 0) / ticketN) * 100) / 100 : 0;
  /* p69 (Bloco 5): taxa de retorno — só atendimento FINALIZADO
     conta (antes entrava agendado/em andamento) e retorno = 2+
     datas DISTINTAS do mesmo paciente (dois no mesmo dia não são
     dois retornos). Mesma regra do canônico em vt-flow.js. */
  const atsPeriodo = ats.filter((a) => a.status === 'finalizado' && (() => { const iso = vtAtISO(a); return iso >= start && iso <= end; })());
  const porPaciente = {};
  atsPeriodo.forEach((a) => { if (!a.patientId) return; (porPaciente[a.patientId] = porPaciente[a.patientId] || new Set()).add(vtAtISO(a)); });
  const retornoDen = Object.keys(porPaciente).length;
  const retornoNum = Object.keys(porPaciente).filter((id) => porPaciente[id].size > 1).length;
  const taxaRetorno = retornoDen ? Math.round((retornoNum / retornoDen) * 100) : 0;
  const procMes = ats.filter((a) => a.status === 'finalizado' && vtAtISO(a).slice(0, 7) === ym).length;
  return { fatMes, fatMesPago, fatMesPendente, custoMes, ticket, ticketN, taxaRetorno, retornoNum, retornoDen, procMes };
};
window.vtKpiResolve = function (input) {
  if (window.VtFlow && typeof window.VtFlow.calcularTotais === 'function') {
    try { const r = window.VtFlow.calcularTotais(input); if (r && typeof r === 'object' && typeof r.fatMes === 'number') return r; } catch (e) { /* cai no fallback local */ }
  }
  return window.vtKpiCalc(input);
};
/* "Hoje" (P0-2): agenda do dia + atendimentos do dia, sem duplicar o
   atendimento já espelhado na agenda (_mirroredAtId) e sem
   cancelado/arquivado em nenhuma das duas fontes. O atendimento vira
   item de agenda normalizado p/ a lista existente. */
function vtHojeList(appts, ats, patients, today) {
  /* p69: 'Faltou' também é encerrado — não entra na Agenda de Hoje. */
  const isAgCancel = (st) => { const x = (st || '').toLowerCase(); return x === 'cancelado' || x === 'faltou'; };
  const list = (appts || []).filter((a) => (a.date || '') === today && !isAgCancel(a.status)).map((a) => ({ ...a, _fromAt: false }));
  const mirrored = new Set(list.map((a) => a._mirroredAtId).filter(Boolean));
  /* p60: o atendimento ligado a um evento da agenda DE HOJE
     (at._agId — ex.: o iniciado pelo "Iniciar Atendimento" da
     Agenda) não entra como segundo item: a linha do dia é a do
     EVENTO, que o fechamento marca 'Realizado' (vt-flow). Sem isto
     o paciente aparecia duas vezes no Dashboard — "Realizado"
     (atendimento) e "Aguardando" (evento ainda pendente). */
  const agIdsHoje = new Set(list.map((a) => a.id).filter(Boolean));
  (ats || []).forEach((a) => {
    if (vtIsCancel(a.status)) return;
    if (a.id && mirrored.has(a.id)) return;
    if (a._agId && agIdsHoje.has(a._agId)) return;
    if (vtAtISO(a) !== today) return;
    const p = (patients || []).find((pt) => pt.id === a.patientId);
    list.push({
      date: today, time: a.time || a.hora || '', start: a.time || a.hora || '',
      patient: a.patientName || (p && p.name) || 'Paciente',
      type: a.type || 'Consulta', kind: a.type || 'Consulta',
      vet: a.vet || '', status: a.status || 'agendado',
      _fromAt: true, _atId: a.id,
    });
  });
  return list.sort(vtCompareAppointments);
}

function LineChart() {
  const [hover, setHover] = useState(null);
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const tx = (d.fin && d.fin.tx) || [];
  const days = [];
  for (let i = 29; i >= 0; i--) { const dt = new Date(); dt.setDate(dt.getDate() - i); days.push(vtLocalISO(dt)); }
  let receita = days.map((iso) => tx.filter((t) => vtIsReceita(t) && vtTxISO(t) === iso).reduce((s, t) => s + vtTxVal(t), 0));
  let custos = days.map((iso) => tx.filter((t) => vtIsCusto(t) && vtTxISO(t) === iso).reduce((s, t) => s + vtTxVal(t), 0));
  const peak = Math.max(1, ...receita, ...custos);
  const max = peak * 1.15;
  const empty = receita.every((v) => v === 0) && custos.every((v) => v === 0);
  const W = 520, H = 150, pad = 8;
  const xAt = (i) => pad + (i * (W - pad * 2)) / (days.length - 1);
  const pt = (arr, i) => [xAt(i), H - pad - (arr[i] / max) * (H - pad * 2)];
  const line = (arr) => arr.map((_, i) => `${i ? 'L' : 'M'}${pt(arr, i).join(' ')}`).join(' ');
  const area = (arr) => `${line(arr)} L${pt(arr, arr.length - 1)[0]} ${H} L${pad} ${H} Z`;
  const money = (n) => window.vtMoney(n, 0);
  if (empty) return <p className="vt-muted" style={{ fontSize: 13, padding: '24px 0', textAlign: 'center' }}>Sem movimentações financeiras nos últimos 30 dias. Finalize atendimentos para ver o gráfico.</p>;
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - r.left) / r.width * W;
    let idx = Math.round((rel - pad) / (W - pad * 2) * (days.length - 1));
    idx = Math.max(0, Math.min(days.length - 1, idx));
    setHover(idx);
  };
  return (
    <div className="vt-chart-wrap" style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="170" preserveAspectRatio="none" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#14a8a0" stopOpacity="0.22" /><stop offset="1" stopColor="#14a8a0" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area(receita)} fill="url(#gr)" />
        <path d={line(receita)} fill="none" stroke="#14a8a0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d={line(custos)} fill="none" stroke="#9fc6c3" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {hover != null && <line x1={xAt(hover)} y1="0" x2={xAt(hover)} y2={H} stroke="#cfd6dd" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        {hover != null && <circle cx={pt(receita, hover)[0]} cy={pt(receita, hover)[1]} r="3.5" fill="#14a8a0" vectorEffect="non-scaling-stroke" />}
        {hover != null && <circle cx={pt(custos, hover)[0]} cy={pt(custos, hover)[1]} r="3.5" fill="#9fc6c3" vectorEffect="non-scaling-stroke" />}
      </svg>
      {hover != null && (
        <div className="vt-chart-tip" style={{ left: `${xAt(hover) / W * 100}%` }}>
          <b>{(days[hover] || '').slice(8, 10)}/{(days[hover] || '').slice(5, 7)}</b>
          <span><i style={{ background: '#14a8a0' }} /> {money(receita[hover])}</span>
          <span><i style={{ background: '#9fc6c3' }} /> {money(custos[hover])}</span>
        </div>
      )}
    </div>
  );
}

function Dashboard({ setActive }) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const patients = d.patients || [];
  const ats = d.atendimentos || [];
  const fin = d.fin || { tx: [] };
  const inv = d.inventory || [];
  const today = vtLocalISO();
  const appts = d.agendaAppts || [];
  const money = (n) => window.vtMoney(n, 0);
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  const mPrefix = today.slice(0, 7);
  const brToYM = (br) => { const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}` : (br || '').slice(0, 7); };

  // financeiro — KPIs unificados (P0-2): um só helper p/ Dashboard,
  // Finanças e Relatórios (window.vtKpiResolve acima; canônico em
  // window.VtFlow.calcularTotais quando disponível).
  const txAll = fin.tx || [];
  const kpi = window.vtKpiResolve({ tx: txAll, ats, patients, ym: mPrefix, start: mPrefix + '-01', end: today });
  const fatMes = kpi.fatMes, custoMes = kpi.custoMes;
  const fatMesPago = kpi.fatMesPago, fatMesPendente = kpi.fatMesPendente;
  /* p76 (defeito 4): "Recebido hoje" lê a data de pagamento pela
     função CANÔNICA (VtFlow.txDataPagamento — a mesma das
     Finanças/Relatórios), com a cópia local só como reserva; e o
     "pendente" do Dashboard é a MESMA partição que a tela A
     Receber mostra na visão corrente (vtSplitReceber: pendentes
     do mês corrente e futuros; mês virado vai para o Histórico e
     para o alerta de dívidas) — antes somava pendentes de TODAS
     as datas e divergia do card de Faturamento e da própria tela
     A Receber na mesma sessão. */
  const txPagoISO = (t) => (window.VtFlow && window.VtFlow.txDataPagamento) ? window.VtFlow.txDataPagamento(t) : vtTxPagoISO(t);
  const recebHoje = txAll.filter((t) => vtIsReceita(t) && txPagoISO(t) === today && (t.status === 'pago' || t.status === 'recebido')).reduce((s, t) => s + vtTxVal(t), 0);
  const pendentesAll = txAll.filter((t) => vtIsReceita(t) && t.status === 'pendente');
  const aReceber = (window.vtSplitReceber ? window.vtSplitReceber(pendentesAll, today).atuais : pendentesAll).reduce((s, t) => s + vtTxVal(t), 0);
  const ticket = kpi.ticket;

  // dívidas em aberto (Rodada Financeiro Anual, Parte B):
  // pendentes que viraram o mês sem baixa. window.vtDividasAbertas
  // (vt-financeiro4.jsx) lê a MESMA partição do A Receber
  // (f4SplitReceber) — o alerta não tem lista própria.
  const dividas = window.vtDividasAbertas ? window.vtDividasAbertas(txAll, today) : { qtd: 0, total: 0, maisAntiga: null, idadeDias: null };
  const dividaPagador = dividas.maisAntiga ? (dividas.maisAntiga.patient || ((dividas.maisAntiga.desc || '').split('—')[1] || '').trim() || 'Sem pagador') : '';

  // estoque — suporta {stock} e {qty}; itens tipo Despesa (ex.:
  // "Aluguel consultório") ficam fora dos alertas, como na tela de
  // Estoque (vt-estoque3.jsx) — Rodada 2, item 9.
  const lowStock = inv.filter((i) => !vtIsDespesaEstoque(i) && !vtIsSoCustoEstoque(i) && vtStockQty(i) <= Number(i.min || 0));
  const itensCrit = inv.filter((i) => !vtIsDespesaEstoque(i) && !vtIsSoCustoEstoque(i) && vtStockQty(i) === 0);

  // agenda
  const weekStart = (() => { const dt = new Date(); dt.setDate(dt.getDate() - dt.getDay()); return vtLocalISO(dt); })();
  const weekEnd   = (() => { const dt = new Date(); dt.setDate(dt.getDate() - dt.getDay() + 7); return vtLocalISO(dt); })();
  /* p69: contadores da agenda sem encerrados (Cancelado/Faltou). */
  const aptsWeek = appts.filter((a) => (a.date || '') >= weekStart && (a.date || '') < weekEnd && !/cancelado|faltou/i.test(a.status || '')).length;
  const aptsHoje = vtHojeList(appts, ats, patients, today);
  const proximos = appts.filter((a) => (a.date || '') > today && !/cancelado|faltou/i.test(a.status || '')).sort((a, b) => (a.date || '').localeCompare(b.date || '') || vtCompareAppointments(a, b)).slice(0, 4);

  // vacinas vencidas e vencendo em 30 dias (P0-2): lê
  // vaccines[patientId] — onde a aba Vacinar grava — ANTES de
  // a.vacinas (legado, que a aba Vacinar nunca preenche); a segunda
  // fonte só soma o que a primeira não tem.
  // p69 (Bloco 5): a próxima dose é GRAVADA em DD/MM/AAAA (vFmt do
  // prontuário) e a leitura antiga comparava essa string BR com
  // datas ISO — como texto, '05/01/2027' < '2026-12-20', então TUDO
  // era descartado e o cartão nunca aparecia; e dose vencida era
  // filtrada fora (prox < today). Agora a leitura normaliza BR e
  // ISO para ISO antes de comparar, e VENCIDA entra no alerta —
  // é justamente o caso que precisa de ação.
  const vacAlert = (() => {
    const limit = new Date(); limit.setDate(limit.getDate() + 30);
    const limitISO = vtLocalISO(limit);
    const vacISO = (prox) => {
      const s = String(prox || '').trim();
      const mb = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (mb) return mb[3] + '-' + mb[2] + '-' + mb[1];
      const mi = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      return mi ? mi[0] : '';
    };
    const res = [];
    const pushVac = (patientId, v) => {
      const iso = vacISO(v && (v.proxima || v.nextDate || v.proximaDose));
      if (!iso || iso > limitISO) return;
      const p = patients.find((pt) => pt.id === patientId);
      if (!p) return;
      res.push({ patient: p.name, tipo: v.tipo || v.nome || 'Vacina', proxima: iso, vencida: iso < today });
    };
    const vacMap = d.vaccines || {};
    Object.keys(vacMap).forEach((pid) => (vacMap[pid] || []).forEach((v) => pushVac(pid, v)));
    const seen = new Set(res.map((r) => r.patient + '|' + r.tipo + '|' + r.proxima));
    ats.forEach((a) => {
      (a.vacinas || []).forEach((v) => {
        const key = ((patients.find((pt) => pt.id === a.patientId) || {}).name || '') + '|' + (v.tipo || 'Vacina') + '|' + vacISO(v.proxima || v.nextDate || v.proximaDose);
        if (!seen.has(key)) pushVac(a.patientId, v);
      });
    });
    return res.sort((a, b) => a.proxima.localeCompare(b.proxima)).slice(0, 8);
  })();

  // atendimentos (KPIs unificados — P0-2; ver helper acima)
  const procMes = kpi.procMes;
  const comRetorno = kpi.retornoNum;
  const retornoDen = kpi.retornoDen;
  const taxaRetorno = kpi.taxaRetorno;
  const recent = ats.slice().sort((a, b) => { const da = (b.date || '').split('/').reverse().join('-'); const db = (a.date || '').split('/').reverse().join('-'); return da.localeCompare(db) || (b.id || '').localeCompare(a.id || ''); }).slice(0, 5);
  const patName = (id) => (patients.find((p) => p.id === id) || {}).name || '';

  const kpis = [
    { icon: 'calendar', label: 'Hoje', value: String(aptsHoje.length), sub: `${aptsWeek} esta semana · ${appts.length} total`, go: 'agenda' },
    { icon: 'paw', label: 'Pacientes ativos', value: String(patients.filter((p) => !/óbito|inativo|arquivado/i.test(p.status || '')).length), sub: `${patients.length} cadastrados`, go: 'pacientes' },
    { icon: 'dollar', label: 'Faturamento do mês', value: money(fatMes), sub: `Custos: ${money(custoMes)} · Pago: ${money(fatMesPago)} · Pendente: ${money(fatMesPendente)}`, go: 'financas' },
    { icon: 'dollar', label: 'Recebido hoje', value: money(recebHoje), sub: aReceber > 0 ? `${money(aReceber)} pendente` : 'Sem pendências', go: 'financas' },
    { icon: 'receipt', label: 'Ticket médio', value: money(ticket), sub: `${kpi.ticketN} atendimento(s) pago(s) no mês`, go: 'financas' },
    { icon: 'tooth', label: 'Procedimentos/mês', value: String(procMes), sub: `${procMes} finalizados no mês`, go: 'atendimentos' },
    { icon: 'chart', label: 'Taxa de retorno', value: taxaRetorno + '%', sub: `${comRetorno} de ${retornoDen} ${retornoDen === 1 ? 'paciente' : 'pacientes'} no mês`, go: 'relatorios' },
    { icon: 'box', label: 'Estoque crítico', value: String(lowStock.length), sub: itensCrit.length > 0 ? `${itensCrit.length} zerado(s)` : 'Verifique itens', go: 'insumos' },
  ];

  const statusColor = (s) => { const k = (s || '').toLowerCase(); return k === 'confirmado' || k === 'finalizado' || k === 'realizado' ? '#27a871' : k === 'cancelado' ? '#e0533c' : k === 'em_andamento' || k === 'em andamento' ? '#14a8a0' : '#e09c3c'; };
  const statusLabel = (s) => { const k = (s || '').toLowerCase(); return k === 'confirmado' ? 'Confirmado' : k === 'cancelado' ? 'Cancelado' : k === 'finalizado' || k === 'realizado' ? 'Realizado' : k === 'em_andamento' || k === 'em andamento' ? 'Em andamento' : 'Aguardando'; };

  return (
    <div>
      <div className="vt-page-head">
        <h1>Dashboard</h1>
        <p>Visão geral {(() => { const t = window.vtSysCfg && window.vtSysCfg().tipo; return t === 'hospital' ? 'do hospital' : t === 'volante' ? 'do atendimento' : 'da clínica'; })()} — dados em tempo real</p>
      </div>

      <div className="vt-grid vt-kpis vt-anim" style={{ marginBottom: 18 }}>
        {kpis.map((k, i) => (
          <button key={k.label} className="vt-card vt-kpi vt-kpi-btn" style={{ animationDelay: (i * 0.05) + 's' }} onClick={() => k.go && setActive(k.go)}>
            <div className="vt-kpi-ic"><VtIcon name={k.icon} size={24} /></div>
            <div>
              <div className="vt-kpi-label">{k.label}</div>
              <div className="vt-kpi-value">{k.value}</div>
              <div className="vt-kpi-delta up"><span>{k.sub}</span></div>
            </div>
          </button>
        ))}
      </div>

      {dividas.qtd > 0 && (
        <div className="vt-card vt-sec" style={{ marginBottom: 18, borderLeft: '3px solid var(--red)', cursor: 'pointer' }} onClick={() => { window.vtFinGoto = 'a_receber'; window.vtFinFoco = 'historico'; setActive('financas'); }}>
          <h3 className="vt-sec-title" style={{ color: 'var(--red)' }}>🚨 Contas a receber vencidas — {dividas.qtd} {dividas.qtd === 1 ? 'item' : 'itens'} de meses passados sem baixa</h3>
          <p style={{ fontSize: 13, margin: '4px 0 0' }}>
            <b>{money(dividas.total)}</b> em aberto — atendimento feito e não recebido.
            {dividas.maisAntiga && <> Mais antiga: <b>{dividaPagador}</b> · lançado {fmtDate((dividas.maisAntiga.date || '').slice(0, 10))}{dividas.idadeDias != null ? ` (há ${dividas.idadeDias} dias)` : ''}.</>}
          </p>
          <button className="vt-btn-ghost" style={{ marginTop: 10 }}>Ver quem não pagou →</button>
        </div>
      )}

      {/* Agenda de Hoje */}
      <div className="vt-card vt-sec" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <h3 className="vt-sec-title" style={{ margin: 0 }}>Agenda de Hoje — {fmtDate(today)}</h3>
          <button className="vt-btn-ghost" style={{ fontSize: 12 }} onClick={() => setActive('agenda')}>Ver tudo</button>
        </div>
        {aptsHoje.length === 0 ? (
          <p className="vt-muted" style={{ fontSize: 13 }}>Nenhum agendamento para hoje.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 8 }}>
            {aptsHoje.map((n, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg)', borderRadius: 8, padding: '8px 12px', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--teal)', minWidth: 40 }}>{n.time || n.start || '--'}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.patient}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{n.type || n.kind || 'Consulta'} · {n.vet ? n.vet.replace('Dr. ','').replace('Dra. ','') : ''}</div>
                </div>
                <span style={{ fontSize: 10, fontWeight: 600, color: statusColor(n.status), background: statusColor(n.status)+'18', borderRadius: 4, padding: '2px 6px', whiteSpace: 'nowrap' }}>{statusLabel(n.status)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {vacAlert.length > 0 && (
        <div className="vt-card vt-sec" style={{ marginBottom: 18, borderLeft: '3px solid #e09c3c' }}>
          <h3 className="vt-sec-title" style={{ color: '#c97b10' }}>💉 {vacAlert.some((v) => v.vencida) ? 'Vacinas vencidas e vencendo nos próximos 30 dias' : 'Vacinas vencendo nos próximos 30 dias'} ({vacAlert.length})</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 8 }}>
            {vacAlert.map((v, i) => {
              const parts = v.proxima.split('-');
              const dateStr = parts[2] + '/' + parts[1] + '/' + parts[0];
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg)', borderRadius: 8, padding: '7px 12px', border: v.vencida ? '1px solid #e0533c55' : '1px solid #fbbf2440' }}>
                  <span style={{ fontSize: 20 }}>💉</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{v.patient}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{v.tipo} · {v.vencida ? <span style={{ color: 'var(--red)', fontWeight: 700 }}>vencida em {dateStr}</span> : <>vence {dateStr}</>}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <button className="vt-btn-ghost" style={{ marginTop: 10 }} onClick={() => setActive('atendimentos')}>Ver atendimentos</button>
        </div>
      )}

      <div className="vt-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 18 }}>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Próximos dias</h3>
          {proximos.length === 0 ? <p className="vt-muted" style={{ fontSize: 13 }}>Sem agendamentos futuros.</p> : proximos.map((n, i) => (
            <div key={i} className="vt-list-row">
              <span className="name">{n.patient}</span>
              <span className="meta">{n.type || n.kind || ''}</span>
              <span className="time">{fmtDate(n.date)} {n.time || ''}</span>
            </div>
          ))}
          <button className="vt-btn-ghost" style={{ marginTop: 10 }} onClick={() => setActive('agenda')}>Ver agenda</button>
        </div>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Alertas de estoque</h3>
          {lowStock.length === 0
            ? <p className="vt-muted" style={{ fontSize: 13 }}>Estoque em dia ✓</p>
            : lowStock.slice(0, 6).map((a, i) => (
              <div key={i} className="vt-alert-row">
                <span className="vt-alert-dot" style={{ background: vtStockQty(a) === 0 ? 'var(--red)' : 'var(--amber)' }} />
                <div><span className="k">{vtStockQty(a) === 0 ? 'Zerado:' : 'Baixo:'}</span> {a.name} ({vtStockQty(a)} {a.unit})</div>
              </div>
            ))
          }
          <button className="vt-btn-ghost" style={{ marginTop: 10 }} onClick={() => setActive('insumos')}>Ver estoque</button>
        </div>
      </div>

      <div className="vt-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Ações rápidas</h3>
          <div className="vt-qa-grid">
            <button className="vt-qa navy" onClick={() => setActive('pacientes')}><VtIcon name="plus" /> Novo paciente</button>
            <button className="vt-qa navy" onClick={() => setActive('atendimentos')}><VtIcon name="stethoscope" /> Atendimentos</button>
            <button className="vt-qa teal" onClick={() => setActive('agenda')}><VtIcon name="calendar" /> Agendar</button>
            <button className="vt-qa teal" onClick={() => setActive('financas')}><VtIcon name="dollar" /> Financeiro</button>
            <button className="vt-qa" style={{ background: 'linear-gradient(135deg,#6c3fc0,#14a8a0)', color: '#fff' }} onClick={() => window.vtOpenIA && window.vtOpenIA('Olá! Como posso ajudar hoje?')}><VtIcon name="spark" /> VetIA Pro</button>
            <button className="vt-qa" style={{ background: 'var(--bg)', border: '1.5px solid var(--border)' }} onClick={() => setActive('relatorios')}><VtIcon name="chart" /> Relatórios</button>
          </div>
        </div>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Receita x Custos <span style={{ color: 'var(--faint)', fontWeight: 600, fontSize: 13 }}>(últimos 30 dias)</span></h3>
          <div className="vt-chart-legend">
            <span><i style={{ background: '#14a8a0' }} /> Receita</span>
            <span><i style={{ background: '#9fc6c3' }} /> Custos</span>
          </div>
          <LineChart />
        </div>
      </div>

      <div className="vt-card vt-sec" style={{ marginTop: 18 }}>
        <h3 className="vt-sec-title">Atividade recente</h3>
        {recent.length === 0 ? <p className="vt-muted" style={{ fontSize: 13 }}>Nenhuma atividade ainda.</p> : (
          <div className="vt-activity">
            {recent.map((a, i) => (
              <button key={a.id || i} className="vt-act-row" onClick={() => setActive('atendimentos')}>
                <span className="vt-act-ic" style={{ background: a.vetColor || 'var(--teal)' }}><VtIcon name="stethoscope" size={15} /></span>
                <div className="vt-act-body">
                  <b>{a.patientName || patName(a.patientId) || 'Paciente'}</b>
                  <i>{a.type || 'Atendimento'}{a.procedure ? ' · ' + a.procedure : ''}</i>
                </div>
                <span className="vt-act-meta">{fmtDate(a.date)}{a.status ? <em className={`vt-act-st ${a.status}`}>{window.vtAtStatusLabel ? window.vtAtStatusLabel(a.status) : (a.status === 'finalizado' ? 'Finalizado' : a.status === 'arquivado' ? 'Arquivado' : 'Em andamento')}</em> : null}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------- Odontograma (módulo nativo OdontogramaModule) ----------------------- */
function Odontograma({ patientId, examId, initialData, onClose }) {
  if (!window.OdontogramaWizard) return (
    <div className="vt-frame-wrap" style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:12, color:'var(--muted)' }}>
      <div style={{ width:32, height:32, border:'3px solid var(--line)', borderTopColor:'var(--teal)', borderRadius:'50%', animation:'vtspin .7s linear infinite' }} />
      Carregando odontograma…
    </div>
  );
  return (
    <div className="vt-frame-wrap od-embed" style={{ padding:0, overflow:'hidden' }}>
      <window.OdontogramaWizard onClose={onClose} initialData={initialData} examId={examId} initialPatientId={patientId} />
    </div>
  );
}

/* ----------------------- Placeholder ----------------------- */
function Placeholder({ nav }) {
  return (
    <div>
      <div className="vt-page-head"><h1>{nav.label}</h1><p>Módulo do VetTooth Pro</p></div>
      <div className="vt-placeholder">
        <div className="vt-card vt-placeholder-card">
          <div className="vt-placeholder-ic"><VtIcon name={nav.icon} size={30} /></div>
          <h2>{nav.label}</h2>
          <p>Esta tela faz parte do VetTooth Pro e será construída na sequência, seguindo o design das telas que você enviou.</p>
          <div className="vt-badge-soon">Em construção</div>
        </div>
      </div>
    </div>
  );
}

/* ----------------------- App ----------------------- */
/* ---- PIN com hash (Rodada Integridade, p72) ----
   O PIN de Segurança NÃO é mais gravado em texto claro: o que vai
   para o workspace (e portanto para o sync e para o arquivo de
   backup) é 'v1$<salt>$<hash>' — hash iterado com salt aleatório
   por PIN. É uma trava de TELA de um app local-first; o hash
   elimina a leitura direta do PIN no backup/banco, que era o
   vazamento real apontado na auditoria. Migração: o PIN legado em
   texto claro (securityCfg.pin) continua destravando UMA vez e é
   regravado com hash nesse desbloqueio (ver PinLockScreen). */
function vtPinHashStr(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
function vtPinHash(pin) {
  let salt = '';
  for (let i = 0; i < 4; i++) salt += Math.floor(Math.random() * 65536).toString(16).padStart(4, '0');
  let x = salt + ':' + String(pin);
  for (let i = 0; i < 2000; i++) x = vtPinHashStr(x + ':' + salt + ':' + i);
  return 'v1$' + salt + '$' + x;
}
function vtPinVerifyHash(pin, stored) {
  const m = String(stored || '').match(/^v1\$([0-9a-f]+)\$([0-9a-f]+)$/);
  if (!m) return false;
  let x = m[1] + ':' + String(pin);
  for (let i = 0; i < 2000; i++) x = vtPinHashStr(x + ':' + m[1] + ':' + i);
  return x === m[2];
}
/* verifyCfg(cfg, pin) → { ok, legado }: legado=true quando o PIN
   casou com o texto claro antigo — quem chama regrava com hash. */
function vtPinVerifyCfg(cfg, pin) {
  if (!cfg) return { ok: false, legado: false };
  if (cfg.pinHash) return { ok: vtPinVerifyHash(pin, cfg.pinHash), legado: false };
  if (cfg.pin) return { ok: String(pin) === String(cfg.pin), legado: true };
  return { ok: false, legado: false };
}
function vtPinTemPin(cfg) { return !!(cfg && (cfg.pinHash || cfg.pin)); }
window.vtPinCrypto = { hash: vtPinHash, verifyHash: vtPinVerifyHash, verifyCfg: vtPinVerifyCfg, temPin: vtPinTemPin };

/* ---- PIN lock screen ---- */
function PinLockScreen({ user, onUnlock, onLogout }) {
  const [digits, setDigits] = useState('');
  const [err, setErr] = useState(false);
  const [espera, setEspera] = useState(0);
  /* p72: limite de tentativas com espera, PERSISTIDO no navegador
     (localStorage) — recarregar a página (F5) não zera a contagem
     nem a espera. 5 erros → espera de 30s, que cresce a cada erro
     (60s, 90s… até 5 min). Acerto limpa a guarda. */
  const GUARD_KEY = 'vtPinGuardV1';
  const lerGuarda = () => { try { return JSON.parse(localStorage.getItem(GUARD_KEY) || '{}') || {}; } catch { return {}; } };
  const esperaRestante = () => { const g = lerGuarda(); return Math.max(0, Math.ceil(((g.waitUntil || 0) - Date.now()) / 1000)); };
  useEffect(() => {
    setEspera(esperaRestante());
    const iv = setInterval(() => setEspera(esperaRestante()), 500);
    return () => clearInterval(iv);
  }, []);
  const enter = (d) => {
    if (esperaRestante() > 0) return;
    const next = (digits + d).slice(0, 4);
    setDigits(next);
    setErr(false);
    if (next.length === 4) {
      const d2 = window.VtStore && window.VtStore.getData();
      const cfg = (d2 && d2.securityCfg) || {};
      const r = window.vtPinCrypto.verifyCfg(cfg, next);
      if (r.ok) {
        try { localStorage.removeItem(GUARD_KEY); } catch { /* guarda é extra */ }
        // Migração na leitura: PIN legado em claro destrava uma vez
        // e é regravado com hash (o campo pin é limpo).
        if (r.legado) {
          try { window.VtStore.setData({ securityCfg: { ...cfg, pin: '', pinHash: window.vtPinCrypto.hash(next) } }); } catch { /* segue destravado; a próxima trava migra */ }
        }
        onUnlock();
      } else {
        const g = lerGuarda();
        const fails = (g.fails || 0) + 1;
        const guarda = { fails };
        if (fails >= 5) guarda.waitUntil = Date.now() + Math.min(300, 30 * (fails - 4)) * 1000;
        try { localStorage.setItem(GUARD_KEY, JSON.stringify(guarda)); } catch { /* sem persistência, a espera vale só nesta tela */ }
        setEspera(esperaRestante());
        setErr(true);
        setTimeout(() => setDigits(''), 500);
      }
    }
  };
  const del = () => setDigits((p) => p.slice(0, -1));
  const dots = Array.from({ length: 4 }, (_, i) => digits.length > i);
  const bloqueado = espera > 0;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'var(--ink, #0e2c4d)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
      <div style={{ color: '#fff', fontSize: 32, marginBottom: 4 }}>🔒</div>
      <div style={{ color: '#fff', fontWeight: 700, fontSize: 18 }}>{user.name || 'VetTooth Pro'}</div>
      <div style={{ color: 'rgba(255,255,255,.55)', fontSize: 13 }}>{bloqueado ? `Muitas tentativas erradas — aguarde ${espera}s para tentar de novo` : 'Digite o PIN para desbloquear'}</div>
      <div style={{ display: 'flex', gap: 14, margin: '8px 0' }}>
        {dots.map((filled, i) => <div key={i} style={{ width: 16, height: 16, borderRadius: '50%', background: err ? '#f87171' : filled ? '#fff' : 'transparent', border: '2px solid ' + (err ? '#f87171' : 'rgba(255,255,255,.5)'), transition: 'background .15s' }} />)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 72px)', gap: 12 }}>
        {[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map((k, i) => k === '' ? <div key={i} /> : (
          <button key={i} disabled={bloqueado} onClick={() => k === '⌫' ? del() : enter(String(k))}
            style={{ width: 72, height: 72, borderRadius: 16, border: '1.5px solid rgba(255,255,255,.2)', background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: k === '⌫' ? 22 : 26, fontWeight: 600, cursor: bloqueado ? 'not-allowed' : 'pointer', opacity: bloqueado ? .35 : 1, transition: 'background .1s' }}
            onMouseEnter={(e) => { if (!bloqueado) e.currentTarget.style.background = 'rgba(255,255,255,.18)'; }}
            onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,.08)'}>
            {k}
          </button>
        ))}
      </div>
      <button onClick={onLogout} style={{ marginTop: 8, background: 'none', border: 'none', color: 'rgba(255,255,255,.4)', fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>Sair da conta</button>
    </div>
  );
}

/* ITEM1-NAV-BEGIN — Item 1 (voltar contextual): lógica PURA de origem/retorno.
   Sem efeitos colaterais: só normaliza a origem registrada na abertura e
   resolve o destino do "voltar". O harness (item1/tools/harness.js)
   extrai e exercita exatamente este bloco. */
/* Origem aceita: { module:'pacientes'|'atendimentos'|'agenda'|'dashboard',
   patientId?, atendimentoId?, via?:'list'|'prontuario', backTo?, tab? }.
   Sem origem válida, o destino é 'atendimentos' (comportamento atual). */
function vtNavNormalizeReturn(from, patientIdFallback) {
  if (!from || typeof from !== 'object') { const out0 = { module: 'atendimentos' }; if (patientIdFallback) out0.patientId = patientIdFallback; return out0; }
  const mod = ['pacientes', 'atendimentos', 'agenda', 'dashboard'].indexOf(from.module) >= 0 ? from.module : 'atendimentos';
  const out = { module: mod };
  const pid = from.patientId || patientIdFallback || null;
  if (pid) out.patientId = pid;
  if (from.atendimentoId) out.atendimentoId = from.atendimentoId;
  if (from.via) out.via = from.via;
  if (from.backTo) out.backTo = from.backTo;
  if (from.tab) out.tab = from.tab;
  return out;
}
/* Destino do onClose do odontograma a partir da origem registrada:
   - ficha do paciente (module 'pacientes') -> reabrir a ficha;
   - prontuário (module 'atendimentos' + via 'prontuario') -> reabrir o
     prontuário daquele atendimento, mantendo o backTo dele;
   - lista de atendimentos / sem origem -> módulo Atendimentos (atual);
   - agenda/dashboard -> voltar àquele módulo. */
function vtNavResolveOdontoClose(navReturn) {
  const r = vtNavNormalizeReturn(navReturn);
  if (r.module === 'pacientes' && r.patientId) return { action: 'openPatient', module: 'pacientes', patientId: r.patientId };
  if (r.module === 'atendimentos' && r.via === 'prontuario' && r.atendimentoId) return { action: 'reopenProntuario', module: 'atendimentos', patientId: r.patientId || null, atendimentoId: r.atendimentoId, backTo: r.backTo || 'list' };
  if (r.module === 'agenda') return { action: 'setActive', module: 'agenda' };
  if (r.module === 'dashboard') return { action: 'setActive', module: 'dashboard' };
  return { action: 'setActive', module: 'atendimentos' };
}
/* backTo do prontuário a partir do foco/origem de abertura:
   'ficha:<patientId>' quando aberto a partir da ficha do paciente
   (focus.from.module === 'pacientes', focus.fromFicha ou focus.backTo
   explícito); 'list' em qualquer outro caso. */
function vtNavProntBackTo(focus, patientId) {
  if (!focus || typeof focus !== 'object') return 'list';
  if (typeof focus.backTo === 'string' && focus.backTo) return focus.backTo;
  const fromPac = !!focus.fromFicha || focus.from === 'pacientes' || (focus.from && focus.from.module === 'pacientes');
  const pid = patientId || focus.patientId || (focus.from && focus.from.patientId) || null;
  return (fromPac && pid) ? 'ficha:' + pid : 'list';
}
/* Rótulo do botão voltar do prontuário (PrHeader): dinâmico, sem mudar
   ícone/cor/layout — só o texto. */
function vtNavProntBackLabel(backTo, patientName) {
  if (typeof backTo === 'string' && backTo.indexOf('ficha:') === 0) return 'Ficha de ' + (patientName || 'paciente');
  return 'Atendimentos';
}
/* Destino efetivo do voltar do prontuário para um dado backTo. */
function vtNavResolveProntBack(backTo) {
  if (typeof backTo === 'string' && backTo.indexOf('ficha:') === 0) {
    const pid = backTo.slice('ficha:'.length);
    if (pid) return { action: 'openPatient', patientId: pid };
  }
  return { action: 'list' };
}
window.vtNav = { normalizeReturn: vtNavNormalizeReturn, resolveOdontoClose: vtNavResolveOdontoClose, prontBackTo: vtNavProntBackTo, prontBackLabel: vtNavProntBackLabel, resolveProntBack: vtNavResolveProntBack };
/* ITEM1-NAV-END */

function App() {
  const [user, setUser] = useState(() => { const u = window.VtStore.currentUser(); if (u) { window.VtStore.migrate(); const cfg = window.vtSysCfg && window.vtSysCfg(); if (cfg && cfg.cor) document.documentElement.style.setProperty('--teal', cfg.cor); } return u; });
  const [active, setActive] = useState('dashboard');
  const [focusPatient, setFocusPatient] = useState(null);
  const [focusAtend, setFocusAtend] = useState(null);
  const [focusOwner, setFocusOwner] = useState(null);
  const [focusAgenda, setFocusAgenda] = useState(null);
  const [odontoPatient, setOdontoPatient] = useState(null);
  const [navReturn, setNavReturn] = useState(null); // Item 1: origem registrada ao abrir o odontograma (ver vtNav*)
  const [odontoEdit, setOdontoEdit] = useState(null); // { examId, initialData }
  const [focusIA, setFocusIA] = useState(null);
  const [dataVer, setDataVer] = useState(0);
  /* p72: com PIN configurado, o app ABRE bloqueado quando a sessão
     é restaurada na montagem (F5/recarregar não entra direto). O
     login recém-feito NÃO trava: neste initializer `user` é o da
     montagem; depois do login o estado já existe e segue livre. */
  const [pinLocked, setPinLocked] = useState(() => {
    try {
      if (!user) return false;
      const d = window.VtStore && window.VtStore.getData();
      return !!(window.vtPinCrypto && window.vtPinCrypto.temPin(d && d.securityCfg));
    } catch { return false; }
  });
  /* p41: assistente de primeiro acesso — abre sobre o dashboard
     quando o workspace traz a marca de onboarding pendente
     (contas novas; contas antigas nunca têm a marca). */
  const [obShow, setObShow] = useState(false);
  useEffect(() => { if (user && window.vtOnboardingPending && window.vtOnboardingPending()) setObShow(true); }, [user ? user.email : null]);
  const [adminOpen, setAdminOpen] = useState(false);
  const [rolePreview, setRolePreview] = useState(null); // p42: prévia de roles — só visão
  const flush = active === 'odontograma';
  const inactivityTimer = React.useRef(null);

  // Escuta restauração de dados do Supabase → força re-render de todos os módulos
  useEffect(() => {
    const handler = () => setDataVer((v) => v + 1);
    document.addEventListener('vtDataRestored', handler);
    window.addEventListener('vtCfgChanged', handler);
    window.vtForceRefresh = handler;
    return () => { document.removeEventListener('vtDataRestored', handler); window.removeEventListener('vtCfgChanged', handler); delete window.vtForceRefresh; };
  }, []);

  // Inactivity PIN lock
  useEffect(() => {
    if (!user) return;
    const getTimeoutMs = () => {
      const d = window.VtStore && window.VtStore.getData();
      const cfg = d && d.securityCfg;
      const pin = cfg && (cfg.pinHash || cfg.pin);
      if (!pin) return 0;
      const t = (cfg && cfg.timeout) || '30';
      if (t === 'never') return 0;
      return parseInt(t, 10) * 60 * 1000;
    };
    const reset = () => {
      clearTimeout(inactivityTimer.current);
      const ms = getTimeoutMs();
      if (ms > 0) inactivityTimer.current = setTimeout(() => setPinLocked(true), ms);
    };
    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    events.forEach((ev) => document.addEventListener(ev, reset, { passive: true }));
    reset();
    window.vtLockScreen = () => setPinLocked(true);
    return () => { events.forEach((ev) => document.removeEventListener(ev, reset)); clearTimeout(inactivityTimer.current); delete window.vtLockScreen; };
  }, [user]);

  // p48: ao abrir o app (sessão restaurada ou login recém-feito),
  // relê role/status do SERVIDOR e funde no estado. A sessão
  // restaurada usa só o registro local — se ele é anterior à role
  // (ou a uma mudança no painel), o botão Admin não aparecia
  // mesmo com o servidor certo. Conta bloqueada no servidor
  // derruba a sessão, como no login.
  React.useEffect(() => {
    if (!user) return;
    let vivo = true;
    const store = window.VtStore;
    if (store && store.refreshSessionRole) {
      store.refreshSessionRole().then((r) => {
        if (!vivo || !r) return;
        if (r.blocked) { store.logout(); setRolePreview(null); setAdminOpen(false); setUser(null); return; }
        if (r.user) setUser(r.user);
      }).catch(() => {});
    }
    return () => { vivo = false; };
  }, [user && user.email]);

  if (!user) return <AuthScreen onAuthed={(u) => { setUser(u); setActive('dashboard'); }} />;

  if (pinLocked) return <PinLockScreen user={user} onUnlock={() => setPinLocked(false)} onLogout={() => { window.VtStore.logout(); setUser(null); setPinLocked(false); }} />;

  // expõe setActive e openIA para launchers globais
  window._vtSetActive = setActive;
  window._vtOpenIA = (prompt, patientId) => { setFocusIA({ prompt: prompt || '', patientId: patientId || null }); setActive('ia'); };

  const logout = () => { window.VtStore.logout(); setRolePreview(null); setAdminOpen(false); setUser(null); };
  // Item 1: openPatient aceita a origem (from) por simetria com as demais
  // aberturas; o voltar da ficha continua sendo a lista de pacientes
  // (breadcrumb atual, considerado aceitável na auditoria §1).
  const openPatient = (id, from) => { setFocusPatient(id); setActive('pacientes'); };
  const openIA = (prompt, patientId) => { setFocusIA({ prompt: prompt || '', patientId: patientId || null }); setActive('ia'); };
  const openOwner = (name) => { setFocusOwner(name); setActive('clientes'); };
  // Item 1: openAtendimento aceita a origem; vindo da ficha do paciente,
  // o foco carrega backTo='ficha:<patientId>' para o prontuário saber
  // para onde voltar (e com que rótulo).
  const openAtendimento = (patientId, atendimentoId, from) => { const f = { patientId, atendimentoId: atendimentoId || null }; if (from) f.from = from; f.backTo = vtNavProntBackTo(f, patientId); setFocusAtend(f); setActive('atendimentos'); };
  // Item 1: openOdonto registra a origem (from) em navReturn; o onClose
  // do módulo resolve o destino a partir dela (padrão: Atendimentos).
  const openOdonto = (pid, from) => { setOdontoEdit(null); setOdontoPatient(pid || null); setNavReturn(vtNavNormalizeReturn(from, pid)); setActive('odontograma'); };
  // Item 1: a única chamada de _vtOpenOdontoEdit é a ficha do paciente
  // (OdoHistModal, vt-pacientes.jsx) — origem registrada como ficha.
  window._vtOpenOdontoEdit = (pid, examId, data) => { setOdontoEdit({ examId, initialData: data }); setOdontoPatient(pid || null); setNavReturn(vtNavNormalizeReturn({ module: 'pacientes', patientId: pid }, pid)); setActive('odontograma'); };
  const openAgendaNew = (patientName) => { setFocusAgenda(patientName || ''); setActive('agenda'); };
  const iniciarAtendimentoFromAgenda = (appt) => { setFocusAtend({ fromAgenda: appt }); setActive('atendimentos'); };
  const navSearch = { patient: openPatient, owner: openOwner, atendimento: openAtendimento, setActive };
  // adicionar novo animal a partir da ficha do responsável/propriedade
  window.vtAddAnimalFor = (owner, propertyName) => { setFocusPatient({ newFor: { owner: owner || '', property: propertyName || '' } }); setActive('pacientes'); };

  // Item 1: fechar o odontograma volta para a origem registrada em
  // navReturn (ficha, prontuário de origem ou, no padrão, Atendimentos).
  // Nada é descartado aqui: o wizard persiste por paciente e o prontuário
  // grava por autosave/commit — só muda o destino da navegação.
  const closeOdonto = () => {
    const dest = vtNavResolveOdontoClose(navReturn);
    setOdontoEdit(null);
    setNavReturn(null);
    if (dest.action === 'openPatient') { openPatient(dest.patientId); return; }
    if (dest.action === 'reopenProntuario') { setFocusAtend({ patientId: dest.patientId, atendimentoId: dest.atendimentoId, backTo: dest.backTo, returnToPront: true }); setActive('atendimentos'); return; }
    setActive(dest.module || 'atendimentos');
  };

  // p42: roles da plataforma — a REAL é a da conta (dado do
  // registro, via VtStore); a EFETIVA considera a prévia
  // ("passear entre as roles"), que muda só a visão e não
  // grava nada. O botão Admin segue a role EFETIVA (na prévia
  // como user ele some, como um user de verdade vê); abrir o
  // painel exige a role REAL de admin/developer.
  const realRole = (window.VtStore && window.VtStore.roleOf) ? window.VtStore.roleOf(user) : 'user';
  const effRole = (window.VtStore && window.VtStore.effectiveRole) ? window.VtStore.effectiveRole(realRole, rolePreview) : realRole;
  const canAdminEff = !!(window.VtStore && window.VtStore.canAccessAdmin && window.VtStore.canAccessAdmin(effRole));
  const entrarPrevia = (r) => { setRolePreview(r); setAdminOpen(false); };
  const abrirAdmin = () => { if (window.VtStore && window.VtStore.canAccessAdmin && window.VtStore.canAccessAdmin(realRole)) setAdminOpen(true); };

  const isOdonto = active === 'odontograma';

  // p52: a Área Admin toma o site inteiro (menu esquerdo e
  // seções) — não é mais uma janela sobre o app. Quem entra é
  // a role REAL (abrirAdmin já conferiu); "Voltar ao app" é
  // setAdminOpen(false), sem logout; a prévia de roles sai da
  // área para esta interface normal, com a faixa da p42.
  if (adminOpen && !isOdonto && typeof AdminPanel !== 'undefined') {
    return <AdminPanel actor={user} onClose={() => setAdminOpen(false)} onPreview={entrarPrevia} onSelfUpdated={() => { const u = window.VtStore.currentUser(); if (u) setUser(u); }} />;
  }

  return (
    <div className="vt-app">
      {!isOdonto && <Sidebar active={active} setActive={setActive} />}
      <div className="vt-main">
        {!isOdonto && <TopBar user={user} onLogout={logout} onAvatar={(a) => setUser((u) => ({ ...u, avatar: a }))} onProfileUpdate={(p) => setUser((u) => ({ ...u, ...p }))} nav={navSearch} onLock={() => { const d = window.VtStore && window.VtStore.getData(); if (d && d.securityCfg && (d.securityCfg.pinHash || d.securityCfg.pin)) setPinLocked(true); else window.vtToast('Configure um PIN em Configurações → Segurança para usar o bloqueio.', 'err'); }} canAdmin={canAdminEff} onAdmin={abrirAdmin} />}
        {!isOdonto && rolePreview && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#fef3c7', color: '#92400e', borderBottom: '1px solid #f59e0b55', padding: '8px 16px', fontSize: 13.5, fontWeight: 600 }}>
            <span>👁 Você está visualizando como: {String(effRole).toUpperCase()} — prévia apenas visual; suas ações continuam na sua conta real{user && user.name ? ' (' + user.name.split(' ')[0] + ')' : ''}.</span>
            <span style={{ flex: 1 }} />
            <button onClick={() => setRolePreview(null)} style={{ border: '1px solid #92400e', color: '#92400e', background: 'transparent', borderRadius: 8, padding: '5px 12px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>Sair da prévia</button>
          </div>
        )}
        <main className={`vt-content${(flush || isOdonto) ? ' flush' : ''}`}>
          {active === 'dashboard' && <Dashboard key={'dash-'+dataVer} setActive={setActive} user={user} />}
          {active === 'pacientes' && <PacientesModule key={'pac-'+dataVer} openOdonto={openOdonto} goAgenda={() => setActive('agenda')} openAgendaNew={openAgendaNew} openAtendimento={openAtendimento} focusPatientId={focusPatient} clearFocus={() => setFocusPatient(null)} />}
          {active === 'clientes' && <ClientesModule key={'cli-'+dataVer} openPatient={openPatient} openAtendimento={openAtendimento} focusOwnerName={focusOwner} clearFocus={() => setFocusOwner(null)} />}
          {active === 'agenda' && <AgendaModule key={'ag-'+dataVer} focusNewPatient={focusAgenda} clearAgendaFocus={() => setFocusAgenda(null)} onIniciarAtendimento={iniciarAtendimentoFromAgenda} />}
          {active === 'odontograma' && <Odontograma patientId={odontoPatient} examId={odontoEdit?.examId} initialData={odontoEdit?.initialData} onClose={closeOdonto} />}
          {active === 'atendimentos' && <AtendimentosModule key={'at-'+dataVer} openPatient={openPatient} openOdonto={openOdonto} focus={focusAtend} clearFocus={() => setFocusAtend(null)} />}
          {active === 'insumos' && <EstoqueModule3 key={'est-'+dataVer} />}
          {active === 'financas' && <FinancasModuleV4 key={'fin-'+dataVer} />}
          {active === 'relatorios' && <RelatoriosModule />}
          {active === 'config' && <ConfigModule />}
          {active === 'ia' && <IAModule key={'ia-'+(focusIA?.patientId||'x')+'-'+dataVer} initialPrompt={focusIA?.prompt} contextPatientId={focusIA?.patientId} />}
        </main>
        {obShow && window.VtOnboardingOverlay ? <window.VtOnboardingOverlay onDone={() => setObShow(false)} /> : null}
      </div>
    </div>
  );
}

class VtAppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('[VetTooth] Falha ao montar o sistema:', error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#eef1f5', fontFamily: "'Hanken Grotesk', system-ui, sans-serif" }}>
        <div style={{ width: 'min(520px, 100%)', background: '#fff', border: '1px solid #dce3ea', borderRadius: 18, padding: 28, boxShadow: '0 18px 50px rgba(14,44,77,.10)' }}>
          <div style={{ color: '#0e2c4d', fontSize: 21, fontWeight: 800, marginBottom: 8 }}>Não foi possível abrir o painel</div>
          <p style={{ color: '#657489', lineHeight: 1.55, margin: '0 0 20px' }}>Seus dados continuam salvos. Recarregue o sistema para concluir a atualização do formato da conta.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={() => { try { window.VtStore && window.VtStore.repairData && window.VtStore.repairData(); } finally { window.location.reload(); } }} style={{ border: 0, borderRadius: 10, padding: '11px 17px', background: '#0e8f88', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>Reparar e recarregar</button>
            <button onClick={() => { window.VtStore && window.VtStore.logout(); window.location.reload(); }} style={{ border: '1px solid #d5dde5', borderRadius: 10, padding: '11px 17px', background: '#fff', color: '#34465a', fontWeight: 700, cursor: 'pointer' }}>Voltar ao login</button>
          </div>
        </div>
      </div>
    );
  }
}

if (!window.__vtMounted) { window.__vtMounted = true; ReactDOM.createRoot(document.getElementById('root')).render(<VtAppErrorBoundary><App /></VtAppErrorBoundary>); }
