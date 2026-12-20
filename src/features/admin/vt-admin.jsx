/* ============================================================
   VetTooth Pro — Painel Admin (p42)
   "Um outro sistema dentro do sistema": quem tem role admin
   (o dono) ou developer (suporte) controla os usuários da
   plataforma. As REGRAS moram em VtStore (vt-auth.jsx) —
   adminListUsers/adminUpdateUser/adminSystemStatus e os
   helpers de role; aqui é só a tela.
   NENHUM dado é inventado: o que o servidor não tem aparece
   como estado honesto ("sem assinatura", "não consta no
   servidor", "—"). Pagamento mostra só a FORMA (Pix/cartão) —
   nunca número de cartão ou dado sigiloso.
   ============================================================ */
const { useState: aUseState, useEffect: aUseEffect } = React;

const VT_ROLE_LABEL = { admin: 'Admin', developer: 'Developer', user: 'User' };
const VT_ASSIN_LABEL = { trial: 'Em teste', ativa: 'Ativa', atrasada: 'Atrasada', cancelada: 'Cancelada', bloqueada: 'Bloqueada', gratis: 'Grátis', sem_assinatura: 'Sem assinatura' };

function vtAdminFmtData(v) {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR');
}
function vtAdminFmtDataHora(v) {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR');
}
function vtAdminFmtValor(v) {
  if (v === null || v === undefined || v === '') return '—';
  return 'R$ ' + Number(v).toFixed(2).replace('.', ',');
}
function vtAdminFmtForma(f) {
  if (f === 'pix') return 'Pix';
  if (f === 'cartao') return 'Cartão';
  return '—';
}
function vtAdminIniciais(name) {
  return (name ? String(name).split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('') : 'VT').toUpperCase();
}

function AdminPanel({ actor, onClose, onPreview, onSelfUpdated }) {
  const S = window.VtStore;
  const [loading, setLoading] = aUseState(true);
  const [erro, setErro] = aUseState('');
  const [users, setUsers] = aUseState([]);
  const [assinDisp, setAssinDisp] = aUseState(true);
  const [sysStatus, setSysStatus] = aUseState(null);
  const [busca, setBusca] = aUseState('');
  const [filtroRole, setFiltroRole] = aUseState('');
  const [editEmail, setEditEmail] = aUseState(null);
  const [form, setForm] = aUseState({});
  const [confirmando, setConfirmando] = aUseState(false);
  const [salvando, setSalvando] = aUseState(false);

  const actorRole = S && S.roleOf ? S.roleOf(actor) : 'user';
  const podeEditar = !!(S && S.canManageUsers && S.canManageUsers(actorRole));
  const previas = S && S.previewRolesFor ? S.previewRolesFor(actorRole) : [];
  const specialties = window.VtSpecialties || [];

  const carregar = async () => {
    if (!S || !S.adminListUsers) { setErro('O painel não está disponível nesta versão.'); setLoading(false); return; }
    setLoading(true);
    setErro('');
    const r = await S.adminListUsers();
    if (!r.ok) { setErro(r.error || 'Não foi possível carregar os usuários.'); setLoading(false); return; }
    setUsers(r.users || []);
    setAssinDisp(!!r.assinaturasDisponiveis);
    const st = await S.adminSystemStatus();
    if (st && st.ok) setSysStatus(st);
    setLoading(false);
  };
  aUseEffect(() => { carregar(); }, []);

  const abrirEdicao = (u) => {
    setEditEmail(u.email);
    setForm({ name: u.name || '', clinic: u.clinic || '', specialty: u.specialty || '', role: u.role || 'user', status: u.status || 'ativo' });
    setConfirmando(false);
  };
  const fecharEdicao = () => { setEditEmail(null); setConfirmando(false); };

  const salvar = async () => {
    if (!confirmando) { setConfirmando(true); return; }
    setSalvando(true);
    const alvo = editEmail;
    const r = await S.adminUpdateUser(alvo, form);
    setSalvando(false);
    if (!r.ok) { window.vtToast && window.vtToast(r.error, 'error'); return; }
    window.vtToast && window.vtToast('Usuário atualizado.', 'ok');
    fecharEdicao();
    if (onSelfUpdated && actor && alvo === actor.email) onSelfUpdated();
    carregar();
  };

  const termo = busca.trim().toLowerCase();
  const visiveis = users.filter((u) => {
    if (filtroRole && (u.role || 'user') !== filtroRole) return false;
    if (!termo) return true;
    return [u.name, u.email, u.clinic].some((v) => String(v || '').toLowerCase().indexOf(termo) >= 0);
  });

  const campo = (rotulo, valor) => (
    <div style={{ minWidth: 130, flex: '1 1 130px' }}>
      <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .4 }}>{rotulo}</div>
      <div style={{ fontSize: 13.5, fontWeight: 600, wordBreak: 'break-word' }}>{valor || '—'}</div>
    </div>
  );

  const selo = (texto, cor) => (
    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: cor + '1a', color: cor, border: '1px solid ' + cor + '33', whiteSpace: 'nowrap' }}>{texto}</span>
  );

  const blocoAssinatura = (u) => {
    const a = u.assinatura;
    if (!a) {
      return (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', background: 'var(--surface-2, #f6f8fa)', border: '1px dashed var(--line-2)', borderRadius: 10, padding: '8px 12px' }}>
          {campo('Assinatura', 'Sem assinatura registrada')}
          {campo('Plano', '—')}
          {campo('Valor', '—')}
          {campo('Pagamento', '—')}
          {campo('Vencimento', '—')}
        </div>
      );
    }
    const rotuloStatus = a.status === 'trial'
      ? 'Em teste' + (a.diasTrialRestantes !== null && a.diasTrialRestantes !== undefined ? ' — ' + a.diasTrialRestantes + (a.diasTrialRestantes === 1 ? ' dia restante' : ' dias restantes') : '')
      : (VT_ASSIN_LABEL[a.status] || a.status);
    return (
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', background: 'var(--surface-2, #f6f8fa)', border: '1px solid var(--line-2)', borderRadius: 10, padding: '8px 12px' }}>
        {campo('Assinatura', rotuloStatus)}
        {campo('Plano', a.planoId || '—')}
        {campo('Valor', vtAdminFmtValor(a.valor))}
        {campo('Pagamento', vtAdminFmtForma(a.formaPagamento))}
        {campo('Vencimento', vtAdminFmtData(a.vencimento))}
        {a.status === 'trial' && campo('Fim do teste', vtAdminFmtData(a.trialFim))}
      </div>
    );
  };

  const cardUsuario = (u) => {
    const casa = S && S.tempoDeCasa ? S.tempoDeCasa(u.createdAt) : { rotulo: '—' };
    const editando = editEmail === u.email;
    return (
      <div key={u.email} style={{ border: '1px solid var(--line-2)', borderRadius: 14, padding: 14, marginBottom: 12, background: 'var(--surface, #fff)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {u.avatar
            ? <img src={u.avatar} alt="" style={{ width: 38, height: 38, borderRadius: 99, objectFit: 'cover' }} />
            : <div className="vt-avatar" style={{ width: 38, height: 38, fontSize: 14 }}>{vtAdminIniciais(u.name)}</div>}
          <div style={{ flex: 1, minWidth: 160 }}>
            <b style={{ fontSize: 15 }}>{u.name || '—'}</b>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{u.email}</div>
          </div>
          {selo(VT_ROLE_LABEL[u.role] || 'User', u.role === 'admin' ? '#b45309' : u.role === 'developer' ? '#2563eb' : '#64748b')}
          {u.status === 'bloqueado' ? selo('Bloqueado', '#dc2626') : selo('Ativo', '#059669')}
          {podeEditar && !editando && <button onClick={() => abrirEdicao(u)} style={{ border: '1px solid var(--line-2)', background: 'var(--surface, #fff)', borderRadius: 8, padding: '6px 12px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>Editar</button>}
        </div>

        {!editando && (
          <div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '12px 0' }}>
              {campo('WhatsApp', u.phone)}
              {campo('Clínica', u.clinic)}
              {campo('Especialidade', u.specialty)}
              {campo('CRMV', u.crmv ? (u.crmv + (u.crmvUF ? '/' + u.crmvUF : '')) : '—')}
              {campo('Documento (CPF/CNPJ)', u.cpfCnpj ? u.cpfCnpj : 'não consta no servidor')}
              {campo('Tempo de casa', casa.rotulo + (u.createdAt ? ' (desde ' + vtAdminFmtData(u.createdAt) + ')' : ''))}
            </div>
            {blocoAssinatura(u)}
          </div>
        )}

        {editando && (
          <div style={{ marginTop: 12, borderTop: '1px solid var(--line-2)', paddingTop: 12 }}>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <label style={{ flex: '1 1 200px', fontSize: 12.5, fontWeight: 600 }}>Nome
                <input value={form.name} maxLength={80} onChange={(e) => { setForm({ ...form, name: e.target.value }); setConfirmando(false); }} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }} />
              </label>
              <label style={{ flex: '1 1 200px', fontSize: 12.5, fontWeight: 600 }}>Clínica
                <input value={form.clinic} maxLength={80} onChange={(e) => { setForm({ ...form, clinic: e.target.value }); setConfirmando(false); }} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }} />
              </label>
              <label style={{ flex: '1 1 200px', fontSize: 12.5, fontWeight: 600 }}>Especialidade
                <select value={form.specialty} onChange={(e) => { setForm({ ...form, specialty: e.target.value }); setConfirmando(false); }} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }}>
                  <option value="">—</option>
                  {form.specialty && specialties.indexOf(form.specialty) < 0 && <option value={form.specialty}>{form.specialty}</option>}
                  {specialties.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
                </select>
              </label>
              <label style={{ flex: '1 1 140px', fontSize: 12.5, fontWeight: 600 }}>Role
                <select value={form.role} onChange={(e) => { setForm({ ...form, role: e.target.value }); setConfirmando(false); }} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }}>
                  {(window.VtRoles || ['admin', 'developer', 'user']).map((r) => <option key={r} value={r}>{VT_ROLE_LABEL[r] || r}</option>)}
                </select>
              </label>
              <label style={{ flex: '1 1 140px', fontSize: 12.5, fontWeight: 600 }}>Status da conta
                <select value={form.status} onChange={(e) => { setForm({ ...form, status: e.target.value }); setConfirmando(false); }} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }}>
                  <option value="ativo">Ativo</option>
                  <option value="bloqueado">Bloqueado</option>
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={salvar} disabled={salvando} style={{ border: 0, background: confirmando ? '#dc2626' : 'var(--teal)', color: '#fff', borderRadius: 8, padding: '8px 16px', fontWeight: 700, cursor: 'pointer', fontSize: 13.5 }}>
                {salvando ? 'Salvando…' : confirmando ? 'Confirmar alteração' : 'Salvar'}
              </button>
              <button onClick={fecharEdicao} disabled={salvando} style={{ border: '1px solid var(--line-2)', background: 'var(--surface, #fff)', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13.5 }}>Cancelar</button>
              {confirmando && <span style={{ fontSize: 12.5, color: '#dc2626', fontWeight: 600 }}>Confira os dados e toque em "Confirmar alteração" para gravar no servidor.</span>}
            </div>
          </div>
        )}
      </div>
    );
  };

  const inc = sysStatus && (sysStatus.incidenteAberto || sysStatus.ultimoIncidente);

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 'min(1060px, 96vw)', maxHeight: '92vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <button className="fin-modal-x" onClick={onClose}>×</button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 4 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>🛡️ Painel Admin</h3>
          <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>Usuários da plataforma · você é <b>{VT_ROLE_LABEL[actorRole] || actorRole}</b>{podeEditar ? '' : ' · somente visualização (edição é só do admin)'}</span>
          <span style={{ flex: 1 }} />
          <button onClick={carregar} disabled={loading} style={{ border: '1px solid var(--line-2)', background: 'var(--surface, #fff)', borderRadius: 8, padding: '6px 12px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>↻ Atualizar</button>
        </div>

        {/* ── Status do sistema ─────────────────────────────── */}
        <div style={{ border: '1px solid var(--line-2)', borderRadius: 12, padding: '10px 14px', margin: '12px 0', background: 'var(--surface-2, #f6f8fa)' }}>
          <b style={{ fontSize: 13.5 }}>Status do sistema</b>
          {!sysStatus && <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Verificando…</div>}
          {sysStatus && (
            <div style={{ fontSize: 13.5, marginTop: 6, display: 'grid', gap: 4 }}>
              <div>🟢 <b>Aplicativo:</b> no ar (respondendo neste aparelho)</div>
              <div>{sysStatus.bancoOk ? '🟢' : '🔴'} <b>Banco de dados (Supabase):</b> {sysStatus.bancoOk ? 'respondendo' + (sysStatus.bancoMs !== null && sysStatus.bancoMs !== undefined ? ' em ' + sysStatus.bancoMs + ' ms' : '') : 'não respondeu' + (sysStatus.bancoErro ? ' — ' + sysStatus.bancoErro : '')}</div>
              <div>🕒 <b>Verificado em:</b> {vtAdminFmtDataHora(sysStatus.verificadoEm)}</div>
              <div>📋 <b>Incidentes</b> (registro {sysStatus.fonteIncidentes === 'servidor' ? 'do servidor' : 'local deste aparelho'}):
                {sysStatus.incidenteAberto
                  ? <span> queda em aberto desde {vtAdminFmtDataHora(sysStatus.incidenteAberto.inicio)}</span>
                  : inc
                    ? <span> último em {vtAdminFmtDataHora(inc.inicio)} — resolvido {vtAdminFmtDataHora(inc.fim)}</span>
                    : <span> nenhum registrado</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Verificação feita ao abrir o painel, neste aparelho — não é monitoramento contínuo: quedas com o app fechado não aparecem aqui.</div>
            </div>
          )}
        </div>

        {/* ── Prévia de roles ───────────────────────────────── */}
        {previas.length > 0 && onPreview && (
          <div style={{ border: '1px solid var(--line-2)', borderRadius: 12, padding: '10px 14px', margin: '12px 0' }}>
            <b style={{ fontSize: 13.5 }}>👁 Prévia de roles — passear entre as roles</b>
            <div style={{ fontSize: 13, color: 'var(--muted)', margin: '4px 0 8px' }}>Veja o aplicativo como cada role enxerga. A prévia muda só a sua visão: nada é gravado na conta de ninguém e suas ações continuam sendo da sua conta real.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {previas.map((r) => (
                <button key={r} onClick={() => onPreview(r)} style={{ border: '1px solid var(--teal)', color: 'var(--teal)', background: 'transparent', borderRadius: 8, padding: '7px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13.5 }}>
                  Visualizar como {VT_ROLE_LABEL[r] || r}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── Busca e filtro ────────────────────────────────── */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
          <input value={busca} maxLength={100} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail ou clínica…" style={{ flex: '1 1 240px', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }} />
          <select value={filtroRole} onChange={(e) => setFiltroRole(e.target.value)} style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14 }}>
            <option value="">Todas as roles</option>
            <option value="admin">Admin</option>
            <option value="developer">Developer</option>
            <option value="user">User</option>
          </select>
        </div>

        {!assinDisp && (
          <div style={{ fontSize: 12.5, color: '#92400e', background: '#fef3c7', border: '1px solid #f59e0b33', borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
            O módulo de assinaturas ainda não está ativo no servidor — por isso nenhum usuário mostra plano, valor ou vencimento. Nada foi inventado: quando a tabela existir, os dados aparecem aqui.
          </div>
        )}

        {/* ── Lista de usuários ─────────────────────────────── */}
        {loading && <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>Carregando usuários…</div>}
        {!loading && erro && <div style={{ padding: 16, color: '#dc2626', fontWeight: 600 }}>{erro}</div>}
        {!loading && !erro && visiveis.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>Nenhum usuário encontrado.</div>}
        {!loading && !erro && visiveis.map(cardUsuario)}
        {!loading && !erro && users.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>{visiveis.length} de {users.length} usuário(s)</div>
        )}
      </div>
    </div>
  );
}
window.AdminPanel = AdminPanel;
