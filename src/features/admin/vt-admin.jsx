/* ============================================================
   VetTooth Pro — Área Admin (p52; evolução do painel da p42)
   Ao tocar em 🛡️ Admin, o site INTEIRO muda para a área do
   admin: menu esquerdo e páginas próprias (Visão geral,
   Usuários, Assinaturas, Faturamento, Planos, Sistema) — não
   é mais uma janela sobre o app. "Voltar ao app" sai da área
   sem logout; a prévia de roles (p42) continua no cabeçalho
   da área e devolve para a interface normal com a faixa.
   As REGRAS moram em VtStore (vt-auth.jsx) —
   adminListUsers/adminListAssinaturas/adminUpdateUser/
   adminSystemStatus/adminResumoPlataforma/adminFaturamento e
   os helpers de role; aqui é só a tela.
   FONTES (trava de segurança da rodada): esta área lê SOMENTE
   dados da PLATAFORMA — usuarios_app (contas), saas_assinaturas
   (assinatura do SaaS) e saas_incidentes — pela API do store.
   NUNCA lê dados_clinica (o workspace de cada clínica:
   pacientes, prontuários, financeiro interno) nem o campo
   `assinaturas` de dentro do workspace (plano de saúde de pet,
   vt-financeiro3.jsx): plano de pet não é assinatura do app e
   não entra em nenhum número daqui.
   NENHUM dado é inventado: o que o servidor não tem aparece
   como estado honesto ("sem assinatura", "não consta no
   servidor", "—"). Pagamento mostra só a FORMA (Pix/cartão) —
   nunca número de cartão ou dado sigiloso.
   ============================================================ */
const { useState: aUseState, useEffect: aUseEffect } = React;

const VT_ROLE_LABEL = { admin: 'Admin', developer: 'Developer', user: 'User' };
const VT_ASSIN_LABEL = { trial: 'Em teste', ativa: 'Ativa', atrasada: 'Atrasada', cancelada: 'Cancelada', bloqueada: 'Bloqueada', gratis: 'Grátis', sem_assinatura: 'Sem assinatura' };
const VT_ASSIN_COR = { trial: '#2563eb', ativa: '#059669', atrasada: '#d97706', cancelada: '#64748b', bloqueada: '#dc2626', gratis: '#7c3aed', sem_assinatura: '#64748b' };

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
function vtAdmSelo(texto, cor) {
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: cor + '1a', color: cor, border: '1px solid ' + cor + '33', whiteSpace: 'nowrap' }}>{texto}</span>
  );
}
function vtAdmCampo(rotulo, valor) {
  return (
    <div style={{ minWidth: 130, flex: '1 1 130px' }}>
      <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .4 }}>{rotulo}</div>
      <div style={{ fontSize: 13.5, fontWeight: 600, wordBreak: 'break-word' }}>{valor || '—'}</div>
    </div>
  );
}
function vtAdmCartao(titulo, valor, sub) {
  return (
    <div className="vt-admin-card">
      <div className="t">{titulo}</div>
      <div className="v">{valor}</div>
      {sub ? <div className="s">{sub}</div> : null}
    </div>
  );
}
function vtAdmAvisoSemAssinaturas() {
  return (
    <div style={{ fontSize: 12.5, color: '#92400e', background: '#fef3c7', border: '1px solid #f59e0b33', borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
      O módulo de assinaturas ainda não está ativo no servidor — por isso nenhum usuário mostra plano, valor ou vencimento. Nada foi inventado: quando a tabela existir, os dados aparecem aqui.
    </div>
  );
}

/* Bloco de assinatura do cartão de usuário (o mesmo da p42). */
function vtAdmBlocoAssinatura(u) {
  const a = u.assinatura;
  if (!a) {
    return (
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', background: 'var(--surface-2, #f6f8fa)', border: '1px dashed var(--line-2)', borderRadius: 10, padding: '8px 12px' }}>
        {vtAdmCampo('Assinatura', 'Sem assinatura registrada')}
        {vtAdmCampo('Plano', '—')}
        {vtAdmCampo('Valor', '—')}
        {vtAdmCampo('Pagamento', '—')}
        {vtAdmCampo('Vencimento', '—')}
      </div>
    );
  }
  const rotuloStatus = a.status === 'trial'
    ? 'Em teste' + (a.diasTrialRestantes !== null && a.diasTrialRestantes !== undefined ? ' — ' + a.diasTrialRestantes + (a.diasTrialRestantes === 1 ? ' dia restante' : ' dias restantes') : '')
    : (VT_ASSIN_LABEL[a.status] || a.status);
  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', background: 'var(--surface-2, #f6f8fa)', border: '1px solid var(--line-2)', borderRadius: 10, padding: '8px 12px' }}>
      {vtAdmCampo('Assinatura', rotuloStatus)}
      {vtAdmCampo('Plano', a.planoId || '—')}
      {vtAdmCampo('Valor', vtAdminFmtValor(a.valor))}
      {vtAdmCampo('Pagamento', vtAdminFmtForma(a.formaPagamento))}
      {vtAdmCampo('Vencimento', vtAdminFmtData(a.vencimento))}
      {a.status === 'trial' && vtAdmCampo('Fim do teste', vtAdminFmtData(a.trialFim))}
    </div>
  );
}

/* ── Seção: Visão geral ──────────────────────────────────────
   Só contagens calculadas das tabelas da plataforma (via
   VtStore.adminResumoPlataforma sobre a lista de usuários com
   a assinatura vigente de cada um). Sem dado, zero honesto. */
function AdmVisaoGeral({ S, users, sysStatus, assinDisp }) {
  const r = S && S.adminResumoPlataforma ? S.adminResumoPlataforma(users) : null;
  if (!r) return <div className="vt-admin-msg">Resumo indisponível nesta versão.</div>;
  const inc = sysStatus && (sysStatus.incidenteAberto || sysStatus.ultimoIncidente);
  return (
    <div>
      {!assinDisp && vtAdmAvisoSemAssinaturas()}
      <div className="vt-admin-cards">
        {vtAdmCartao('Usuários', r.total, r.ativos + ' ativos · ' + r.bloqueados + ' bloqueados')}
        {vtAdmCartao('Admin', r.porRole.admin, 'contas com papel de admin')}
        {vtAdmCartao('Developer', r.porRole.developer, 'contas de suporte')}
        {vtAdmCartao('User', r.porRole.user, 'contas de assinantes')}
        {vtAdmCartao('Em teste (trial)', r.porStatusAssin.trial || 0, 'assinaturas em período de teste')}
        {vtAdmCartao('Assinaturas ativas', r.porStatusAssin.ativa || 0, 'assinaturas pagantes vigentes')}
        {vtAdmCartao('Trials vencendo', r.trialsVencendo3d, 'testes terminando em até 3 dias')}
        {vtAdmCartao('Cadastros novos', r.novos7d, 'últimos 7 dias · ' + r.novos30d + ' em 30 dias')}
      </div>

      <div className="vt-admin-panel">
        <b style={{ fontSize: 14 }}>Assinaturas por status</b>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {Object.keys(VT_ASSIN_LABEL).map((st) => (
            <span key={st} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, border: '1px solid var(--line)', borderRadius: 99, padding: '5px 12px', fontSize: 13, fontWeight: 600 }}>
              {vtAdmSelo(VT_ASSIN_LABEL[st], VT_ASSIN_COR[st] || '#64748b')}
              <b>{r.porStatusAssin[st] || 0}</b>
            </span>
          ))}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 10 }}>
          {r.comAssinatura} conta(s) com assinatura registrada · {r.semAssinatura} sem assinatura. A contagem usa a assinatura vigente de cada usuário (a mais recente dele).
        </div>
      </div>

      <div className="vt-admin-panel">
        <b style={{ fontSize: 14 }}>Status do sistema</b>
        {!sysStatus && <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Verificando…</div>}
        {sysStatus && (
          <div style={{ fontSize: 13.5, marginTop: 6, display: 'grid', gap: 4 }}>
            <div>🟢 <b>Aplicativo:</b> no ar (respondendo neste aparelho)</div>
            <div>{sysStatus.bancoOk ? '🟢' : '🔴'} <b>Banco de dados (Supabase):</b> {sysStatus.bancoOk ? 'respondendo' + (sysStatus.bancoMs !== null && sysStatus.bancoMs !== undefined ? ' em ' + sysStatus.bancoMs + ' ms' : '') : 'não respondeu'}</div>
            <div>🕒 <b>Verificado em:</b> {vtAdminFmtDataHora(sysStatus.verificadoEm)}</div>
            <div>📋 <b>Incidentes:</b> {sysStatus.incidenteAberto
              ? <span>queda em aberto desde {vtAdminFmtDataHora(sysStatus.incidenteAberto.inicio)}</span>
              : inc
                ? <span>último em {vtAdminFmtDataHora(inc.inicio)} — resolvido {vtAdminFmtDataHora(inc.fim)}</span>
                : <span>nenhum registrado</span>}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Detalhes e o registro completo ficam na seção Sistema.</div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Seção: Usuários ─────────────────────────────────────────
   A lista da p42 em página cheia: busca, filtros de role e de
   status, edição só do admin com confirmação em dois passos e
   as proteções (anti-bloqueio) aplicadas no store. */
function AdmUsuarios({ S, users, actor, podeEditar, assinDisp, onRecarregar, onSelfUpdated }) {
  const [busca, setBusca] = aUseState('');
  const [filtroRole, setFiltroRole] = aUseState('');
  const [filtroStatus, setFiltroStatus] = aUseState('');
  const [editEmail, setEditEmail] = aUseState(null);
  const [form, setForm] = aUseState({});
  const [confirmando, setConfirmando] = aUseState(false);
  const [salvando, setSalvando] = aUseState(false);
  const specialties = window.VtSpecialties || [];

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
    if (onRecarregar) onRecarregar();
  };

  const termo = busca.trim().toLowerCase();
  const visiveis = (users || []).filter((u) => {
    if (filtroRole && (u.role || 'user') !== filtroRole) return false;
    if (filtroStatus && (u.status || 'ativo') !== filtroStatus) return false;
    if (!termo) return true;
    return [u.name, u.email, u.clinic].some((v) => String(v || '').toLowerCase().indexOf(termo) >= 0);
  });

  const cardUsuario = (u) => {
    const casa = S && S.tempoDeCasa ? S.tempoDeCasa(u.createdAt) : { rotulo: '—' };
    const editando = editEmail === u.email;
    return (
      <div key={u.email} style={{ border: '1px solid var(--line-2)', borderRadius: 14, padding: 14, marginBottom: 12, background: 'var(--card, #fff)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {u.avatar
            ? <img src={u.avatar} alt="" style={{ width: 38, height: 38, borderRadius: 99, objectFit: 'cover' }} />
            : <div className="vt-avatar" style={{ width: 38, height: 38, fontSize: 14 }}>{vtAdminIniciais(u.name)}</div>}
          <div style={{ flex: 1, minWidth: 160 }}>
            <b style={{ fontSize: 15 }}>{u.name || '—'}</b>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{u.email}</div>
          </div>
          {vtAdmSelo(VT_ROLE_LABEL[u.role] || 'User', u.role === 'admin' ? '#b45309' : u.role === 'developer' ? '#2563eb' : '#64748b')}
          {u.status === 'bloqueado' ? vtAdmSelo('Bloqueado', '#dc2626') : vtAdmSelo('Ativo', '#059669')}
          {podeEditar && !editando && <button onClick={() => abrirEdicao(u)} style={{ border: '1px solid var(--line-2)', background: 'var(--card, #fff)', borderRadius: 8, padding: '6px 12px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>Editar</button>}
        </div>

        {!editando && (
          <div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '12px 0' }}>
              {vtAdmCampo('WhatsApp', u.phone)}
              {vtAdmCampo('Clínica', u.clinic)}
              {vtAdmCampo('Especialidade', u.specialty)}
              {vtAdmCampo('CRMV', u.crmv ? (u.crmv + (u.crmvUF ? '/' + u.crmvUF : '')) : '—')}
              {vtAdmCampo('Documento (CPF/CNPJ)', u.cpfCnpj ? u.cpfCnpj : 'não consta no servidor')}
              {vtAdmCampo('Tempo de casa', casa.rotulo + (u.createdAt ? ' (desde ' + vtAdminFmtData(u.createdAt) + ')' : ''))}
            </div>
            {vtAdmBlocoAssinatura(u)}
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
              <button onClick={fecharEdicao} disabled={salvando} style={{ border: '1px solid var(--line-2)', background: 'var(--card, #fff)', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13.5 }}>Cancelar</button>
              {confirmando && <span style={{ fontSize: 12.5, color: '#dc2626', fontWeight: 600 }}>Confira os dados e toque em "Confirmar alteração" para gravar no servidor.</span>}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 12px' }}>
        <input value={busca} maxLength={100} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail ou clínica…" style={{ flex: '1 1 240px', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14, boxSizing: 'border-box' }} />
        <select value={filtroRole} onChange={(e) => setFiltroRole(e.target.value)} style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14 }}>
          <option value="">Todas as roles</option>
          <option value="admin">Admin</option>
          <option value="developer">Developer</option>
          <option value="user">User</option>
        </select>
        <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14 }}>
          <option value="">Todos os status</option>
          <option value="ativo">Ativos</option>
          <option value="bloqueado">Bloqueados</option>
        </select>
      </div>

      {!assinDisp && vtAdmAvisoSemAssinaturas()}

      {visiveis.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>Nenhum usuário encontrado.</div>}
      {visiveis.map(cardUsuario)}
      {users.length > 0 && (
        <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>{visiveis.length} de {users.length} usuário(s)</div>
      )}
    </div>
  );
}

/* ── Seção: Assinaturas ──────────────────────────────────────
   O registro de saas_assinaturas (assinatura do APP, da
   plataforma — nunca o plano de saúde de pet do workspace):
   usuário, plano, status, trial, vencimento, valor e forma de
   pagamento, com filtro por status. */
function AdmAssinaturas({ assinaturas, assinDisp, users }) {
  const [filtroStatus, setFiltroStatus] = aUseState('');
  const nomePorEmail = {};
  (users || []).forEach((u) => { nomePorEmail[String(u.email || '').toLowerCase()] = u.name || ''; });
  if (!assinDisp) return vtAdmAvisoSemAssinaturas();
  const lista = Array.isArray(assinaturas) ? assinaturas : [];
  const visiveis = lista.filter((a) => !filtroStatus || a.status === filtroStatus);
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 12px', alignItems: 'center' }}>
        <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--line-2)', fontSize: 14 }}>
          <option value="">Todos os status</option>
          {Object.keys(VT_ASSIN_LABEL).filter((st) => st !== 'sem_assinatura').map((st) => <option key={st} value={st}>{VT_ASSIN_LABEL[st]}</option>)}
        </select>
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{visiveis.length} de {lista.length} assinatura(s) registrada(s)</span>
      </div>

      {lista.length === 0 && (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
          Nenhuma assinatura registrada ainda. Quando um usuário escolher plano e entrar em teste ou assinar, o registro aparece aqui.
        </div>
      )}
      {lista.length > 0 && visiveis.length === 0 && (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>Nenhuma assinatura com esse status.</div>
      )}
      {visiveis.map((a, i) => (
        <div key={a.id || (a.usuarioEmail + ':' + i)} style={{ border: '1px solid var(--line-2)', borderRadius: 14, padding: 14, marginBottom: 12, background: 'var(--card, #fff)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <b style={{ fontSize: 14.5 }}>{nomePorEmail[String(a.usuarioEmail || '').toLowerCase()] || '—'}</b>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{a.usuarioEmail || '—'}</div>
            </div>
            {vtAdmSelo(VT_ASSIN_LABEL[a.status] || a.status, VT_ASSIN_COR[a.status] || '#64748b')}
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12 }}>
            {vtAdmCampo('Plano', a.planoId || '—')}
            {vtAdmCampo('Valor', vtAdminFmtValor(a.valor))}
            {vtAdmCampo('Pagamento', vtAdminFmtForma(a.formaPagamento))}
            {vtAdmCampo('Vencimento', vtAdminFmtData(a.vencimento))}
            {a.status === 'trial' && vtAdmCampo('Início do teste', vtAdminFmtData(a.trialInicio))}
            {a.status === 'trial' && vtAdmCampo('Fim do teste', vtAdminFmtData(a.trialFim))}
            {a.status === 'trial' && vtAdmCampo('Dias restantes', (a.diasTrialRestantes === null || a.diasTrialRestantes === undefined) ? '—' : String(a.diasTrialRestantes))}
            {vtAdmCampo('Registrada em', vtAdminFmtData(a.criadoEm))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Seção: Faturamento ──────────────────────────────────────
   Visão dos valores REGISTRADOS nas assinaturas do SaaS
   (saas_assinaturas, assinatura vigente de cada usuário, via
   VtStore.adminFaturamento). NÃO é recebimento: a cobrança
   real é do provedor de pagamento da Fase 1. */
function AdmFaturamento({ S, users, assinDisp }) {
  const f = S && S.adminFaturamento ? S.adminFaturamento(users) : null;
  if (!f) return <div className="vt-admin-msg">Faturamento indisponível nesta versão.</div>;
  const temAssinatura = Object.keys(f.porStatus).length > 0;
  const planos = Object.keys(f.porPlano).map((k) => ({ plano: k, qtd: f.porPlano[k].qtd, valor: f.porPlano[k].valor })).sort((a, b) => b.valor - a.valor);
  const linha = (cells, key, head) => (
    <div key={key} style={{ display: 'flex', gap: 12, padding: head ? '0 0 8px' : '8px 0', borderBottom: '1px solid var(--line-2)', fontSize: 13.5, fontWeight: head ? 700 : 400, color: head ? 'var(--muted)' : 'inherit' }}>
      {cells.map((c, i) => <div key={i} style={{ flex: i === 0 ? '2 1 160px' : '1 1 100px', textAlign: i === 0 ? 'left' : 'right' }}>{c}</div>)}
    </div>
  );
  return (
    <div>
      <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12 }}>
        Visão das <b>assinaturas registradas</b> no sistema (valores que cada usuário fechou). A cobrança real — Pix ou cartão — é feita pelo provedor de pagamento da Fase 1: os números abaixo são os valores registrados nas assinaturas, não recebimentos confirmados.
      </div>
      {!assinDisp && vtAdmAvisoSemAssinaturas()}
      <div className="vt-admin-cards">
        {vtAdmCartao('Valor mensal esperado', vtAdminFmtValor(f.mensalAtivas), 'soma dos valores das assinaturas ativas')}
        {vtAdmCartao('Pagantes', f.pagantes, 'assinaturas com status ativa')}
        {vtAdmCartao('Em teste (trial)', f.trials, 'ainda não pagam — convertem ao fim do teste')}
      </div>

      {!temAssinatura && (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
          Nenhuma assinatura registrada — quando os usuários assinarem, os valores aparecem aqui.
        </div>
      )}

      {temAssinatura && (
        <div>
          <div className="vt-admin-panel">
            <b style={{ fontSize: 14 }}>Por plano</b>
            <div style={{ marginTop: 10 }}>
              {linha(['Plano', 'Assinaturas', 'Soma dos valores'], 'h-plano', true)}
              {planos.map((p) => linha([p.plano, String(p.qtd), vtAdminFmtValor(p.valor)], 'plano-' + p.plano, false))}
            </div>
          </div>
          <div className="vt-admin-panel">
            <b style={{ fontSize: 14 }}>Por status</b>
            <div style={{ marginTop: 10 }}>
              {linha(['Status', 'Assinaturas', 'Soma dos valores'], 'h-status', true)}
              {Object.keys(VT_ASSIN_LABEL).filter((st) => f.porStatus[st]).map((st) => linha([VT_ASSIN_LABEL[st], String(f.porStatus[st].qtd), vtAdminFmtValor(f.porStatus[st].valor)], 'status-' + st, false))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Seção: Planos ───────────────────────────────────────────
   SOMENTE LEITURA: a configuração vigente de planos
   (window.VT_SAAS_PLANOS, a mesma que o passo 5 do onboarding
   lê) e a duração do teste (window.vtSaasConfig). Os planos
   ainda não foram definidos pelo Gabriel — sem configuração,
   estado vazio honesto, sem valor inventado. */
function AdmPlanos() {
  const brutos = Array.isArray(window.VT_SAAS_PLANOS) ? window.VT_SAAS_PLANOS.slice() : [];
  brutos.sort((a, b) => (Number(a && a.ordem) || 0) - (Number(b && b.ordem) || 0));
  const cfg = window.vtSaasConfig ? window.vtSaasConfig() : { trialDias: 7 };
  return (
    <div>
      <div className="vt-admin-cards">
        {vtAdmCartao('Teste grátis', cfg.trialDias + ' dias', 'com forma de pagamento cadastrada antes; cancelou dentro do teste, não cobra; não cancelou, cobra o 1º mês ao fim do teste')}
        {vtAdmCartao('Planos configurados', brutos.length, brutos.length ? 'na configuração vigente do sistema' : 'nenhum plano definido ainda')}
      </div>

      {brutos.length === 0 && (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
          Nenhum plano configurado ainda. Os planos e valores serão definidos pelo Gabriel — quando existirem na configuração, aparecem aqui. Nada foi inventado.
        </div>
      )}
      {brutos.map((p, i) => (
        <div key={(p && p.id) || i} style={{ border: '1px solid var(--line-2)', borderRadius: 14, padding: 14, marginBottom: 12, background: 'var(--card, #fff)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 15, flex: 1, minWidth: 140 }}>{(p && p.nome) || '—'}</b>
            {p && p.ativo === false ? vtAdmSelo('Inativo', '#64748b') : vtAdmSelo('Ativo', '#059669')}
          </div>
          {p && p.descricao ? <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>{p.descricao}</div> : null}
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12 }}>
            {vtAdmCampo('Mensal', vtAdminFmtValor(p && p.preco_mensal != null ? Number(p.preco_mensal) : null))}
            {vtAdmCampo('Anual', vtAdminFmtValor(p && p.preco_anual != null ? Number(p.preco_anual) : null))}
          </div>
        </div>
      ))}
      <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
        Somente leitura: a edição de planos entra quando os planos forem definidos. Esta página mostra a configuração vigente — a mesma que o assistente de primeiro acesso oferece ao usuário novo.
      </div>
    </div>
  );
}

/* ── Seção: Sistema ──────────────────────────────────────────
   O status do sistema da p42 em página cheia: verificação
   viva ao abrir/atualizar + o registro de incidentes
   (saas_incidentes no servidor, quando a tabela existe; senão
   o registro local deste aparelho). NÃO é monitoramento
   contínuo — limite avisado na própria página. */
function AdmSistema({ sysStatus, onAtualizar }) {
  const inc = sysStatus && (sysStatus.incidenteAberto || sysStatus.ultimoIncidente);
  const lista = sysStatus && Array.isArray(sysStatus.incidentes) ? sysStatus.incidentes : null;
  return (
    <div>
      <div className="vt-admin-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <b style={{ fontSize: 14 }}>Status do sistema</b>
          <span style={{ flex: 1 }} />
          {onAtualizar && <button onClick={onAtualizar} style={{ border: '1px solid var(--line-2)', background: 'var(--card, #fff)', borderRadius: 8, padding: '6px 12px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>↻ Verificar de novo</button>}
        </div>
        {!sysStatus && <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>Verificando…</div>}
        {sysStatus && (
          <div style={{ fontSize: 13.5, marginTop: 8, display: 'grid', gap: 4 }}>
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
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Verificação feita ao abrir a área, neste aparelho — não é monitoramento contínuo: quedas com o app fechado não aparecem aqui.</div>
          </div>
        )}
      </div>

      <div className="vt-admin-panel">
        <b style={{ fontSize: 14 }}>Registro de incidentes</b>
        {!sysStatus && <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>Verificando…</div>}
        {sysStatus && lista && lista.length === 0 && (
          <div style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 8 }}>Nenhum incidente registrado.</div>
        )}
        {sysStatus && lista && lista.map((it, i) => (
          <div key={it.id || i} style={{ display: 'flex', gap: 14, flexWrap: 'wrap', borderTop: i === 0 ? 'none' : '1px solid var(--line-2)', padding: '10px 0 2px', marginTop: i === 0 ? 6 : 4 }}>
            {vtAdmCampo('Início', vtAdminFmtDataHora(it.inicio))}
            {vtAdmCampo('Fim', it.fim ? vtAdminFmtDataHora(it.fim) : 'em aberto')}
            {vtAdmCampo('Origem', it.origem || '—')}
            {vtAdmCampo('Descrição', it.descricao || '—')}
          </div>
        ))}
        {sysStatus && !lista && (
          <div style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 8 }}>
            {inc ? 'Último registro: ' + vtAdminFmtDataHora(inc.inicio) + (inc.fim ? ' — resolvido ' + vtAdminFmtDataHora(inc.fim) : ' — em aberto') + '.' : 'Nenhum incidente registrado.'}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── A Área Admin (casco) ────────────────────────────────────
   Substitui o site inteiro: menu esquerdo com as seções,
   cabeçalho com a seção atual, a prévia de roles e o
   "Voltar ao app" sempre visível. Os dados vêm de UMA carga
   (usuários + assinaturas + status) pelas funções do store —
   só tabelas da plataforma. */
const VT_ADM_SECOES = [
  { id: 'geral', icon: '📊', label: 'Visão geral' },
  { id: 'usuarios', icon: '👥', label: 'Usuários' },
  { id: 'assinaturas', icon: '📝', label: 'Assinaturas' },
  { id: 'faturamento', icon: '💰', label: 'Faturamento' },
  { id: 'planos', icon: '📦', label: 'Planos' },
  { id: 'sistema', icon: '⚙️', label: 'Sistema' },
];

const VT_ADMIN_CSS = [
  '.vt-admin-area{display:flex;min-height:100vh;background:var(--bg);color:var(--ink)}',
  '.vt-admin-menu{flex:0 0 218px;background:var(--navy);color:#d7e5f2;display:flex;flex-direction:column;gap:6px;padding:18px 12px;position:sticky;top:0;height:100vh;box-sizing:border-box;z-index:5}',
  '.vt-admin-brand{font-size:17px;font-weight:800;color:#fff;padding:2px 8px 8px}',
  '.vt-admin-voltar{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;border-radius:9px;padding:8px 10px;font-weight:700;cursor:pointer;font-size:13.5px;text-align:left;width:100%}',
  '.vt-admin-nav{display:flex;flex-direction:column;gap:4px;margin-top:10px}',
  '.vt-admin-item{display:flex;align-items:center;gap:10px;border:0;background:transparent;color:#d7e5f2;border-radius:9px;padding:10px;font-size:14.5px;font-weight:600;cursor:pointer;text-align:left;width:100%}',
  '.vt-admin-item:hover{background:rgba(255,255,255,.08)}',
  '.vt-admin-item.active{background:var(--teal);color:#fff}',
  '.vt-admin-foot{margin-top:auto;font-size:12px;color:#9db8cf;padding:8px;line-height:1.5}',
  '.vt-admin-main{flex:1;min-width:0;padding:20px 22px 40px;box-sizing:border-box}',
  '.vt-admin-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px}',
  '.vt-admin-head h2{margin:0;font-size:21px}',
  '.vt-admin-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:12px;margin-bottom:16px}',
  '.vt-admin-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;box-shadow:var(--shadow)}',
  '.vt-admin-card .t{font-size:11.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.4px;font-weight:700}',
  '.vt-admin-card .v{font-size:24px;font-weight:800;margin-top:4px}',
  '.vt-admin-card .s{font-size:12.5px;color:var(--muted);margin-top:2px}',
  '.vt-admin-panel{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:16px;box-shadow:var(--shadow)}',
  '.vt-admin-msg{padding:28px;text-align:center;color:var(--muted)}',
  '.vt-admin-erro{padding:16px;color:#dc2626;font-weight:600}',
  '.vt-admin-btn{border:1px solid var(--line);background:var(--card);border-radius:8px;padding:7px 13px;font-weight:700;cursor:pointer;font-size:13.5px}',
  '.vt-admin-previa{border:1px solid var(--teal);color:var(--teal);background:transparent;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer;font-size:13px}',
  '@media (max-width:760px){.vt-admin-area{flex-direction:column}.vt-admin-menu{flex:0 0 auto;height:auto;position:static;flex-direction:row;flex-wrap:wrap;align-items:center}.vt-admin-nav{flex-direction:row;flex-wrap:wrap;margin-top:0}.vt-admin-foot{display:none}.vt-admin-main{padding:14px 12px 32px}}',
].join('\n');

function AdminArea({ actor, onClose, onPreview, onSelfUpdated }) {
  const S = window.VtStore;
  const [secao, setSecao] = aUseState('geral');
  const [loading, setLoading] = aUseState(true);
  const [erro, setErro] = aUseState('');
  const [users, setUsers] = aUseState([]);
  const [assinDisp, setAssinDisp] = aUseState(true);
  const [assinaturas, setAssinaturas] = aUseState([]);
  const [sysStatus, setSysStatus] = aUseState(null);

  const actorRole = S && S.roleOf ? S.roleOf(actor) : 'user';
  const podeEditar = !!(S && S.canManageUsers && S.canManageUsers(actorRole));
  const previas = S && S.previewRolesFor ? S.previewRolesFor(actorRole) : [];

  const carregar = async () => {
    if (!S || !S.adminListUsers) { setErro('A área admin não está disponível nesta versão.'); setLoading(false); return; }
    setLoading(true);
    setErro('');
    const r = await S.adminListUsers();
    if (!r.ok) { setErro(r.error || 'Não foi possível carregar os usuários.'); setLoading(false); return; }
    setUsers(r.users || []);
    let disp = !!r.assinaturasDisponiveis;
    if (S.adminListAssinaturas) {
      const ra = await S.adminListAssinaturas();
      if (ra && ra.ok) {
        setAssinaturas(ra.assinaturas || []);
        if (!ra.disponiveis) disp = false;
      }
    }
    setAssinDisp(disp);
    const st = await S.adminSystemStatus();
    if (st && st.ok) setSysStatus(st);
    setLoading(false);
  };
  aUseEffect(() => { carregar(); }, []);

  const secaoAtual = VT_ADM_SECOES.filter((s) => s.id === secao)[0] || VT_ADM_SECOES[0];

  return (
    <div className="vt-admin-area">
      <style>{VT_ADMIN_CSS}</style>
      <aside className="vt-admin-menu">
        <div className="vt-admin-brand">🛡️ Área Admin</div>
        <button className="vt-admin-voltar" onClick={onClose}>← Voltar ao app</button>
        <nav className="vt-admin-nav">
          {VT_ADM_SECOES.map((s) => (
            <button key={s.id} className={'vt-admin-item' + (secao === s.id ? ' active' : '')} onClick={() => setSecao(s.id)}>
              <span>{s.icon}</span><span>{s.label}</span>
            </button>
          ))}
        </nav>
        <div className="vt-admin-foot">
          Você é <b style={{ color: '#fff' }}>{VT_ROLE_LABEL[actorRole] || actorRole}</b>
          {podeEditar ? '' : <span><br />Somente visualização — edição é só do admin.</span>}
        </div>
      </aside>

      <div className="vt-admin-main">
        <div className="vt-admin-head">
          <h2>{secaoAtual.icon} {secaoAtual.label}</h2>
          <span style={{ flex: 1 }} />
          {previas.length > 0 && onPreview && (
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 600 }}>👁 Prévia de roles:</span>
              {previas.map((r) => (
                <button key={r} className="vt-admin-previa" onClick={() => onPreview(r)}>Visualizar como {VT_ROLE_LABEL[r] || r}</button>
              ))}
            </span>
          )}
          <button className="vt-admin-btn" onClick={carregar} disabled={loading}>↻ Atualizar</button>
          <button className="vt-admin-btn" onClick={onClose}>← Voltar ao app</button>
        </div>

        {loading && <div className="vt-admin-msg">Carregando dados da plataforma…</div>}
        {!loading && erro && <div className="vt-admin-erro">{erro}</div>}
        {!loading && !erro && secao === 'geral' && <AdmVisaoGeral S={S} users={users} sysStatus={sysStatus} assinDisp={assinDisp} />}
        {!loading && !erro && secao === 'usuarios' && <AdmUsuarios S={S} users={users} actor={actor} podeEditar={podeEditar} assinDisp={assinDisp} onRecarregar={carregar} onSelfUpdated={onSelfUpdated} />}
        {!loading && !erro && secao === 'assinaturas' && <AdmAssinaturas assinaturas={assinaturas} assinDisp={assinDisp} users={users} />}
        {!loading && !erro && secao === 'faturamento' && <AdmFaturamento S={S} users={users} assinDisp={assinDisp} />}
        {!loading && !erro && secao === 'planos' && <AdmPlanos />}
        {!loading && !erro && secao === 'sistema' && <AdmSistema sysStatus={sysStatus} onAtualizar={carregar} />}
      </div>
    </div>
  );
}
window.AdminPanel = AdminArea;
window.AdminArea = AdminArea;
