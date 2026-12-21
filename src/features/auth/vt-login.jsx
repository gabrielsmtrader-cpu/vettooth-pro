/* ============================================================
   VetTooth Pro — Auth v2 (Login + Cadastro)
   Design premium, CRMV, força da senha, WhatsApp tutor
   Branch: gabriel
   p59 (E2E 20/12): o erro da senha do cadastro aparece SOB o
   campo (não se perde mais atrás do primeiro erro do
   formulário) e a tela de login ganhou o CTA visível
   "Criar conta grátis" logo abaixo do Entrar.
   ============================================================ */

/* força da senha */
function pwStrength(p) {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[A-Z]/.test(p)) s++;
  if (/[0-9]/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  return s; // 0-5
}
function PwBar({ pw }) {
  const s = pwStrength(pw);
  const color = s <= 1 ? '#ef4444' : s <= 2 ? '#f97316' : s <= 3 ? '#eab308' : '#22c55e';
  const label = ['', 'Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'][s] || '';
  if (!pw) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ height: 4, borderRadius: 99, background: '#e5e7eb', overflow: 'hidden' }}>
        <div style={{ width: `${(s / 5) * 100}%`, height: '100%', background: color, borderRadius: 99, transition: 'width .3s, background .3s' }} />
      </div>
      <span style={{ fontSize: 11, color, fontWeight: 600, marginTop: 2, display: 'block' }}>{label}</span>
    </div>
  );
}

/* ── Máscaras do cadastro (p40) ──────────────────────────────
   As máscaras oficiais vivem em vt-fields.jsx (window.maskPhone,
   maskCPF, maskCNPJ — carregado antes desta tela) e são as mesmas
   dos cadastros de clientes/pacientes. Os fallbacks abaixo só
   existem para a tela nunca quebrar se a ordem de carga mudar;
   a validação de verdade mora em VtStore.register(). */
const onlyDigitsBR = (v) => String(v == null ? '' : v).replace(/\D/g, '');
function maskPhoneBR(v) {
  if (typeof window !== 'undefined' && window.maskPhone) return window.maskPhone(v);
  const d = onlyDigitsBR(v).slice(0, 11);
  if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}
function maskDocBR(v) {
  const d = onlyDigitsBR(v).slice(0, 14);
  if (d.length <= 11) return (typeof window !== 'undefined' && window.maskCPF) ? window.maskCPF(d) : d;
  return (typeof window !== 'undefined' && window.maskCNPJ) ? window.maskCNPJ(d) : d;
}
function filterCRMV(v) { return onlyDigitsBR(v).slice(0, 6); }

/* campo genérico */
function AF({ label, type = 'text', value = '', onChange, placeholder, required, children, maxLength, inputMode, mask, disabled }) {
  const applyMask = (raw) => {
    if (mask === 'phone') return maskPhoneBR(raw);
    if (mask === 'doc') return maskDocBR(raw);
    if (mask === 'crmv') return filterCRMV(raw);
    return raw;
  };
  return (
    <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12, opacity: disabled ? 0.55 : 1 }}>
      <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>
        {label}{required && <i className="vtf-req" style={{ color: 'var(--teal)', marginLeft: 2, fontStyle: 'normal' }}>*</i>}
      </span>
      <input
        className="vtf-input"
        type={type}
        value={value}
        onChange={(e) => onChange(applyMask(e.target.value))}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        disabled={disabled}
        style={{ padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--line)', fontSize: 14, fontFamily: 'inherit', background: '#fff', transition: 'border .15s' }}
        onFocus={(e) => e.target.style.borderColor = 'var(--teal)'}
        onBlur={(e) => e.target.style.borderColor = 'var(--line)'}
      />
      {children}
    </label>
  );
}

function AuthScreen({ onAuthed }) {
  const V2 = !!(window.VtAuthV2On && window.VtAuthV2On());
  const [mode, setMode]     = vtUseState(V2 && /type=recovery/.test(window.location.hash || '') ? 'recovery' : 'login'); // 'login' | 'signup' | 'reset' | 'recovery'/'confirm' (v2)
  const [step, setStep]     = vtUseState(1);        // signup steps
  const [f, setF]           = vtUseState({});
  const [err, setErr]       = vtUseState('');
  const [pwErr, setPwErr]   = vtUseState(''); // p59: erro exibido SOB o campo de senha do cadastro
  const [loading, setLoad]  = vtUseState(false);
  const [showPw, setShowPw] = vtUseState(false);
  const [resetState, setRS] = vtUseState(null); // {email, code?, sentCode?}
  const [linkSent, setLinkSent] = vtUseState(false); // v2: link de redefinição enviado

  const s = (k) => (v) => { setF((p) => ({ ...p, [k]: v })); setErr(''); };

  /* p40: e-mail usa o VtEmailField (mesma lista de domínios dos
     cadastros de clientes/pacientes); docBad sinaliza CPF/CNPJ com
     tamanho completo mas dígito verificador errado. */
  const EmailFieldC = (typeof window !== 'undefined' && window.VtEmailField) || null;
  const docDigits = onlyDigitsBR(f.cpfcnpj || '');
  const docBad = (docDigits.length === 11 && typeof window !== 'undefined' && window.validCPF && !window.validCPF(docDigits))
    || (docDigits.length === 14 && typeof window !== 'undefined' && window.validCNPJ && !window.validCNPJ(docDigits));

  /* ── SUBMIT LOGIN ── */
  const doLogin = () => {
    if (!f.email || !f.password) return setErr('Preencha email e senha.');
    setLoad(true);
    setTimeout(async () => {
      const r = await window.VtStore.login({ email: f.email, password: f.password });
      setLoad(false);
      if (!r.ok) return setErr(r.error);
      if (f.remember) localStorage.setItem('vt-remember', f.email);
      onAuthed(r.user);
    }, 400);
  };

  /* ── LOGIN COM GOOGLE (v2) ── */
  const doGoogle = async () => {
    setLoad(true);
    const r = await window.VtStore.loginGoogle();
    setLoad(false);
    if (r && !r.ok) return setErr(r.error);
  };

  /* ── SUBMIT CADASTRO ── */
  const doSignup = () => {
    /* p40: o cadastro inteiro é validado pela MESMA função que o
       VtStore.register() usa (validateSignup) e o register grava
       todos os campos de uma vez — acabou o updateProfile posterior
       sem validação, que era quem salvava os dados profissionais. */
    const payload = {
      name: f.name || '', clinic: f.clinic || '', email: f.email || '',
      password: f.password || '', phone: f.phone || '',
      specialty: f.specialty || 'Odontologia Veterinária',
      crmv: f.crmv || '', crmvUF: f.crmvuf || 'SP',
      cpfCnpj: f.cpfcnpj || '', noCrmv: !!f.noCrmv,
    };
    const check = window.VtStore.validateSignup ? window.VtStore.validateSignup(payload) : { ok: true };
    if (!check.ok) {
      /* p59: se quem bloqueia é a senha, o erro vai para SOB o
         campo dela (e a tela volta ao passo 1, onde o campo está),
         em vez de ficar só no aviso geral do passo 2. */
      if (!payload.password || String(payload.password).length < 6) { setPwErr(check.error); setStep(1); }
      return setErr(check.error);
    }
    if (f.password !== f.password2 && f.password2) return setErr('As senhas não conferem.');
    if (!f.acceptTerms) return setErr('Aceite os termos de uso para continuar.');
    setLoad(true);
    setTimeout(async () => {
      const r = await window.VtStore.register(payload);
      if (!r.ok) { setLoad(false); return setErr(r.error); }
      if (V2 && r.needsConfirm) { setLoad(false); setMode('confirm'); return; }
      window.VtStore.migrate();
      setLoad(false);
      onAuthed(r.user);
    }, 600);
  };

  /* ── RESET DE SENHA ── */
  const doSendReset = async () => {
    const r = await window.VtStore.requestReset(resetState?.email || f.email || '');
    if (!r.ok) return setErr(r.error);
    if (V2) {
      setRS({ email: r.email });
      setLinkSent(true);
      window.vtToast && window.vtToast('Link de redefinição enviado para o seu e-mail.', 'ok');
      return;
    }
    setRS({ email: r.email, sentCode: r.code });
    window.vtToast && window.vtToast(`Código (simulado): ${r.code}`, 'ok');
  };
  const doConfirmReset = async () => {
    const r = await window.VtStore.confirmReset(resetState.email, f.resetCode || '', f.newPw || '');
    if (!r.ok) return setErr(r.error);
    window.vtToast && window.vtToast('Senha redefinida! Faça login.', 'ok');
    setMode('login'); setRS(null); setF({}); setErr('');
  };

  /* ── NOVA SENHA — retorno do link de recuperação (v2) ── */
  const doRecovery = async () => {
    if (!f.newPw || f.newPw.length < 6) return setErr('A nova senha deve ter ao menos 6 caracteres.');
    if (f.newPw2 && f.newPw !== f.newPw2) return setErr('As senhas não conferem.');
    setLoad(true);
    const r = await window.VtStore.updatePassword(f.newPw || '');
    setLoad(false);
    if (!r.ok) return setErr(r.error);
    window.vtToast && window.vtToast('Senha definida! Faça login.', 'ok');
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setMode('login'); setF({}); setErr('');
  };

  /* ── AUTO-FILL remember ── */
  vtUseEffect(() => {
    const saved = localStorage.getItem('vt-remember');
    if (saved) setF((p) => ({ ...p, email: saved, remember: true }));
  }, []);

  const onKey = (e) => { if (e.key === 'Enter') mode === 'login' ? doLogin() : null; };

  /* ──────────────────── PAINEL ESQUERDO ──────────────────── */
  const ArtPanel = () => (
    <div className="vt-auth-art" style={{ position: 'relative', overflow: 'hidden' }}>
      {/* decoração */}
      <div style={{ position: 'absolute', top: -80, right: -80, width: 340, height: 340, borderRadius: '50%', background: 'rgba(0,201,167,.07)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: -60, left: -60, width: 260, height: 260, borderRadius: '50%', background: 'rgba(0,201,167,.05)', pointerEvents: 'none' }} />

      <div className="vt-auth-brand">
        <VtLogoMark />
        <div className="vt-logo-text" style={{ color: '#fff' }}>VETTOOTH <span style={{ color: 'var(--teal)' }}>PRO</span></div>
      </div>

      <div style={{ margin: 'auto 0', paddingBottom: 24 }}>
        <h2 className="vt-auth-tag" style={{ lineHeight: 1.25 }}>
          O copiloto que a odontologia veterinária merecia.
        </h2>
        <p style={{ color: '#94adbf', fontSize: 15, lineHeight: 1.65, margin: '0 0 32px' }}>
          Do odontograma ao financeiro, da IA clínica ao WhatsApp com responsáveis — tudo num só sistema.
        </p>
        <ul className="vt-auth-list">
          <li><span>🦷</span> Odontograma equino, canino e felino</li>
          <li><span>🤖</span> VetIA Pro — diagnóstico, documentos e secretaria</li>
          <li><span>📋</span> Prontuário, agenda, estoque e financeiro</li>
          <li><span>📱</span> WhatsApp com responsáveis integrado</li>
          <li><span>🔒</span> Dados salvos e protegidos no seu navegador</li>
        </ul>
      </div>

      <div className="vt-auth-foot" style={{ color: '#4a6a82' }}>Dentalis Vet · VetTooth Pro · 2026</div>
    </div>
  );

  /* ──────────────────── TELA DE LOGIN ──────────────────── */
  if (mode === 'login') return (
    <div className="vt-auth">
      <ArtPanel />
      <div className="vt-auth-form-wrap">
        <div className="vt-auth-card">
          <div className="vt-auth-tabs">
            <button className="active">Entrar</button>
            <button onClick={() => { setMode('signup'); setErr(''); setStep(1); }}>Criar conta</button>
          </div>

          <h1 className="vt-auth-title">Bem-vindo de volta 👋</h1>
          <p className="vt-auth-sub">Acesse o painel da sua clínica.</p>

          {V2 && (
            <div className="vt-auth-codebox" style={{ marginBottom: 16 }}>
              Primeiro acesso na nova autenticação? Toque em <b>Esqueci a senha</b> para definir sua senha.
            </div>
          )}

          {EmailFieldC ? (
            <EmailFieldC label="Email profissional" value={f.email || ''} onChange={s('email')} required />
          ) : (
            <AF label="Email profissional" type="email" value={f.email || ''} onChange={s('email')} placeholder="seu@email.com" required />
          )}

          <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 4 }}>
            <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>Senha<i className="vtf-req" style={{ color: 'var(--teal)', marginLeft: 2, fontStyle: 'normal' }}>*</i></span>
            <span className="vtf-inputwrap" style={{ position: 'relative', display: 'flex' }}>
              <input className="vtf-input" type={showPw ? 'text' : 'password'} value={f.password || ''} maxLength={128}
                placeholder="••••••••" onChange={(e) => s('password')(e.target.value)} onKeyDown={onKey}
                style={{ flex: 1, padding: '11px 46px 11px 14px', borderRadius: 10, border: '1.5px solid var(--line)', fontSize: 14, fontFamily: 'inherit' }}
              />
              <button type="button" className="vtf-eye" onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', fontSize: 16, cursor: 'pointer' }}>{showPw ? '🙈' : '👁️'}</button>
            </span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!f.remember} onChange={(e) => s('remember')(e.target.checked)} style={{ accentColor: 'var(--teal)' }} />
              Lembrar-me
            </label>
            <button type="button" className="vt-auth-forgot" onClick={() => { setMode('reset'); setRS({ email: f.email || '' }); setErr(''); }}>Esqueci a senha</button>
          </div>

          {err && <div className="vt-auth-err" style={{ marginBottom: 12 }}>{err}</div>}

          <button className="vt-auth-submit" onClick={doLogin} disabled={loading} style={{ position: 'relative' }}>
            {loading ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span className="vt-spin" />Entrando...</span> : 'Entrar no painel →'}
          </button>

          {/* p59 (E2E 20/12): "Criar conta" era só a aba superior e
              um link discreto no rodapé — quem chegava novo não
              enxergava o caminho. Agora é um CTA visível logo
              abaixo do Entrar, no mesmo padrão do botão do Google. */}
          <button type="button" className="vt-auth-submit" onClick={() => { setMode('signup'); setErr(''); setStep(1); }} disabled={loading} style={{ marginTop: 10, background: '#fff', color: 'var(--teal-d, #0f766e)', border: '1.5px solid var(--teal, #14b8a6)', boxShadow: 'none' }}>
            Criar conta grátis
          </button>

          {V2 && (
            <button type="button" className="vt-auth-submit" onClick={doGoogle} disabled={loading} style={{ marginTop: 10, background: '#fff', color: 'var(--navy)', border: '1.5px solid var(--line)', boxShadow: 'none' }}>
              Entrar com Google
            </button>
          )}

          <div className="vt-auth-switch" style={{ marginTop: 20 }}>
            <span>Novo aqui? <button onClick={() => { setMode('signup'); setErr(''); setStep(1); }}>Crie sua conta grátis</button></span>
          </div>
        </div>
      </div>
    </div>
  );

  /* ──────────────────── TELA DE NOVA SENHA (recovery, v2) ──────────────────── */
  if (V2 && mode === 'recovery') return (
    <div className="vt-auth">
      <ArtPanel />
      <div className="vt-auth-form-wrap">
        <div className="vt-auth-card">
          <h1 className="vt-auth-title">Definir nova senha 🔐</h1>
          <p className="vt-auth-sub">Você chegou pelo link de recuperação enviado ao seu e-mail. Defina a nova senha da sua conta.</p>
          <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12 }}>
            <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>Nova senha<i className="vtf-req" style={{ color: 'var(--teal)', marginLeft: 2, fontStyle: 'normal' }}>*</i></span>
            <span style={{ position: 'relative', display: 'flex' }}>
              <input type={showPw ? 'text' : 'password'} value={f.newPw || ''} maxLength={128} onChange={(e) => s('newPw')(e.target.value)} placeholder="Mínimo 6 caracteres"
                style={{ flex: 1, padding: '11px 46px 11px 14px', borderRadius: 10, border: '1.5px solid var(--line)', fontSize: 14, fontFamily: 'inherit' }} />
              <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', fontSize: 16, cursor: 'pointer' }}>{showPw ? '🙈' : '👁️'}</button>
            </span>
            <PwBar pw={f.newPw} />
          </label>
          <AF label="Confirmar nova senha" type={showPw ? 'text' : 'password'} value={f.newPw2 || ''} onChange={s('newPw2')} placeholder="Repita a nova senha" required />
          {err && <div className="vt-auth-err">{err}</div>}
          <button className="vt-auth-submit" onClick={doRecovery} disabled={loading}>
            {loading ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span className="vt-spin" />Salvando...</span> : 'Salvar nova senha'}
          </button>
        </div>
      </div>
    </div>
  );

  /* ──────────────────── TELA DE CONFIRMAÇÃO DE E-MAIL (v2) ──────────────────── */
  if (V2 && mode === 'confirm') return (
    <div className="vt-auth">
      <ArtPanel />
      <div className="vt-auth-form-wrap">
        <div className="vt-auth-card">
          <h1 className="vt-auth-title">Confirme seu e-mail 📩</h1>
          <p className="vt-auth-sub">Enviamos um link de confirmação para <b>{f.email || ''}</b>. Toque no link para ativar sua conta e depois faça login.</p>
          <button className="vt-auth-submit" onClick={() => { setMode('login'); setErr(''); }}>Ir para o login</button>
        </div>
      </div>
    </div>
  );

  /* ──────────────────── TELA DE RESET ──────────────────── */
  if (mode === 'reset') return (
    <div className="vt-auth">
      <ArtPanel />
      <div className="vt-auth-form-wrap">
        <div className="vt-auth-card">
          <button type="button" onClick={() => { setMode('login'); setErr(''); }} style={{ border: 'none', background: 'none', color: 'var(--teal-d)', fontWeight: 700, fontSize: 13, cursor: 'pointer', marginBottom: 16, padding: 0 }}>← Voltar ao login</button>
          <h1 className="vt-auth-title">Recuperar senha 🔐</h1>

          {V2 ? (
            !linkSent ? (
              <>
                <p className="vt-auth-sub">Informe seu email para receber o link de redefinição.</p>
                {EmailFieldC ? (
                <EmailFieldC label="Email da conta" value={resetState?.email || ''} onChange={(v) => setRS((r) => ({ ...r, email: v }))} required />
              ) : (
                <AF label="Email da conta" type="email" value={resetState?.email || ''} onChange={(v) => setRS((r) => ({ ...r, email: v }))} placeholder="seu@email.com" required />
              )}
                {err && <div className="vt-auth-err">{err}</div>}
                <button className="vt-auth-submit" onClick={doSendReset}>Enviar link por e-mail</button>
              </>
            ) : (
              <>
                <div className="vt-auth-codebox" style={{ marginBottom: 16 }}>
                  Link enviado! Verifique seu e-mail e toque no link para definir a nova senha.
                </div>
                {err && <div className="vt-auth-err">{err}</div>}
                <button className="vt-auth-submit" onClick={() => { setMode('login'); setLinkSent(false); setErr(''); }}>Voltar ao login</button>
              </>
            )
          ) : !resetState?.sentCode ? (
            <>
              <p className="vt-auth-sub">Informe seu email para receber o código de redefinição.</p>
              {EmailFieldC ? (
                <EmailFieldC label="Email da conta" value={resetState?.email || ''} onChange={(v) => setRS((r) => ({ ...r, email: v }))} required />
              ) : (
                <AF label="Email da conta" type="email" value={resetState?.email || ''} onChange={(v) => setRS((r) => ({ ...r, email: v }))} placeholder="seu@email.com" required />
              )}
              {err && <div className="vt-auth-err">{err}</div>}
              <button className="vt-auth-submit" onClick={doSendReset}>Enviar código</button>
            </>
          ) : (
            <>
              <div className="vt-auth-codebox" style={{ marginBottom: 16 }}>
                Código de redefinição: <b style={{ fontSize: 20, letterSpacing: 4 }}>{resetState.sentCode}</b>
              </div>
              <AF label="Código recebido" value={f.resetCode || ''} onChange={s('resetCode')} placeholder="000000" required maxLength={6} inputMode="numeric" />
              <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12 }}>
                <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>Nova senha<i className="vtf-req" style={{ color: 'var(--teal)', marginLeft: 2, fontStyle: 'normal' }}>*</i></span>
                <span style={{ position: 'relative', display: 'flex' }}>
                  <input type={showPw ? 'text' : 'password'} value={f.newPw || ''} maxLength={128} onChange={(e) => s('newPw')(e.target.value)} placeholder="Mínimo 6 caracteres"
                    style={{ flex: 1, padding: '11px 46px 11px 14px', borderRadius: 10, border: '1.5px solid var(--line)', fontSize: 14, fontFamily: 'inherit' }} />
                  <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', fontSize: 16, cursor: 'pointer' }}>{showPw ? '🙈' : '👁️'}</button>
                </span>
                <PwBar pw={f.newPw} />
              </label>
              {err && <div className="vt-auth-err">{err}</div>}
              <button className="vt-auth-submit" onClick={doConfirmReset}>Redefinir senha</button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  /* ──────────────────── TELA DE CADASTRO (2 etapas) ──────────────────── */
  const specialties = (typeof window !== 'undefined' && window.VtSpecialties) || ['Odontologia Veterinária', 'Clínica Geral', 'Cirurgia', 'Diagnóstico por Imagem', 'Oncologia', 'Cardiologia', 'Dermatologia', 'Oftalmologia', 'Neurologia', 'Endocrinologia', 'Outro'];

  return (
    <div className="vt-auth">
      <ArtPanel />
      <div className="vt-auth-form-wrap">
        <div className="vt-auth-card" style={{ maxWidth: 440 }}>
          <div className="vt-auth-tabs">
            <button onClick={() => { setMode('login'); setErr(''); }}>Entrar</button>
            <button className="active">Criar conta</button>
          </div>

          {/* steps indicator */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
            {[1, 2].map((n) => (
              <div key={n} style={{ flex: 1, height: 4, borderRadius: 99, background: step >= n ? 'var(--teal)' : 'var(--line)', transition: 'background .3s' }} />
            ))}
          </div>

          <h1 className="vt-auth-title" style={{ fontSize: 20 }}>
            {step === 1 ? 'Crie sua conta 🐾' : 'Dados profissionais 🦷'}
          </h1>
          <p className="vt-auth-sub" style={{ marginBottom: 20 }}>
            {step === 1 ? 'Passo 1 de 2 — Informações básicas' : 'Passo 2 de 2 — Perfil veterinário'}
          </p>

          {step === 1 && (
            <>
              <AF label="Nome completo" value={f.name || ''} onChange={s('name')} placeholder="Dr(a). Nome Sobrenome" required maxLength={80} />
              <AF label="Nome da clínica" value={f.clinic || ''} onChange={s('clinic')} placeholder="Nome da sua clínica (opcional)" maxLength={80} />
              {EmailFieldC ? (
                <EmailFieldC label="Email profissional" value={f.email || ''} onChange={s('email')} required />
              ) : (
                <AF label="Email profissional" type="email" value={f.email || ''} onChange={s('email')} placeholder="seu@email.com" required />
              )}
              <AF label="WhatsApp / Celular" type="tel" mask="phone" inputMode="tel" value={f.phone || ''} onChange={s('phone')} placeholder="(11) 99999-9999" required />

              <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 4 }}>
                <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>Senha<i className="vtf-req" style={{ color: 'var(--teal)', marginLeft: 2, fontStyle: 'normal' }}>*</i></span>
                <span style={{ position: 'relative', display: 'flex' }}>
                  <input type={showPw ? 'text' : 'password'} value={f.password || ''} maxLength={128} onChange={(e) => { const v = e.target.value; s('password')(v); if (v.length >= 6) setPwErr(''); }} placeholder="Mínimo 6 caracteres"
                    style={{ flex: 1, padding: '11px 46px 11px 14px', borderRadius: 10, border: `1.5px solid ${pwErr ? '#dc2626' : 'var(--line)'}`, fontSize: 14, fontFamily: 'inherit' }} />
                  <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', fontSize: 16, cursor: 'pointer' }}>{showPw ? '🙈' : '👁️'}</button>
                </span>
                <PwBar pw={f.password} />
                {pwErr ? <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>{pwErr}</span> : null}
              </label>

              {err && <div className="vt-auth-err" style={{ marginBottom: 12 }}>{err}</div>}

              <button className="vt-auth-submit" style={{ marginTop: 16 }} onClick={() => {
                /* p59 (E2E 20/12): o erro da senha aparece SOB o
                   campo sempre que ela estiver inválida na tentativa
                   de avançar — antes ele se perdia atrás do primeiro
                   erro do formulário (ex.: o do e-mail) e a pessoa
                   via só o indicador "Muito fraca", sem saber que a
                   senha também bloqueava. Mensagens idênticas às do
                   validateSignup (a fonte única da p40). */
                setPwErr(!f.password ? 'Informe uma senha.' : (String(f.password).length < 6 ? 'A senha deve ter ao menos 6 caracteres.' : ''));
                const check1 = window.VtStore.validateSignup
                  ? window.VtStore.validateSignup({ name: f.name || '', clinic: f.clinic || '', email: f.email || '', phone: f.phone || '', password: f.password || '' }, 'passo1')
                  : { ok: true };
                if (!check1.ok) return setErr(check1.error);
                setErr(''); setStep(2);
              }}>Próximo →</button>

              <div className="vt-auth-switch" style={{ marginTop: 16 }}>
                <span>Já tem conta? <button onClick={() => { setMode('login'); setErr(''); }}>Entrar</button></span>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12 }}>
                <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>Especialidade<i className="vtf-req" style={{ color: 'var(--teal)', marginLeft: 2, fontStyle: 'normal' }}>*</i></span>
                <select value={f.specialty || 'Odontologia Veterinária'} onChange={(e) => s('specialty')(e.target.value)}
                  style={{ padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--line)', fontSize: 14, fontFamily: 'inherit', background: '#fff' }}>
                  {specialties.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
                </select>
              </label>

              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ flex: 2 }}>
                  <AF label="CRMV (só números)" mask="crmv" inputMode="numeric" value={f.crmv || ''} onChange={s('crmv')} placeholder="12345" required={!f.noCrmv} disabled={!!f.noCrmv} />
                </div>
                <div style={{ flex: 1 }}>
                  <label className="vtf" style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12, opacity: f.noCrmv ? 0.55 : 1 }}>
                    <span className="vtf-label" style={{ fontSize: 13, fontWeight: 700 }}>UF</span>
                    <select value={f.crmvuf || 'SP'} onChange={(e) => s('crmvuf')(e.target.value)} disabled={!!f.noCrmv}
                      style={{ padding: '11px 10px', borderRadius: 10, border: '1.5px solid var(--line)', fontSize: 14, fontFamily: 'inherit', background: '#fff' }}>
                      {['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'].map((uf) => <option key={uf}>{uf}</option>)}
                    </select>
                  </label>
                </div>
              </div>

              <label className="vt-check-inline" style={{ margin: '0 0 14px', display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer' }}>
                <input type="checkbox" checked={!!f.noCrmv} onChange={(e) => { s('noCrmv')(e.target.checked); if (e.target.checked) s('crmv')(''); }} style={{ accentColor: 'var(--teal)', marginTop: 2, flexShrink: 0 }} />
                <span style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Não tenho CRMV — <b style={{ color: 'var(--teal-d)' }}>cadastro de clínica</b> (o CPF/CNPJ continua obrigatório)
                </span>
              </label>

              <AF label="CPF ou CNPJ" mask="doc" inputMode="numeric" value={f.cpfcnpj || ''} onChange={s('cpfcnpj')} placeholder="000.000.000-00 ou 00.000.000/0000-00" required />
              {docBad && <div style={{ color: '#b23a28', fontSize: 12.5, fontWeight: 600, margin: '-6px 0 12px' }}>CPF/CNPJ inválido — confira os números digitados.</div>}

              <label className="vt-check-inline" style={{ margin: '0 0 16px', display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer' }}>
                <input type="checkbox" checked={!!f.acceptTerms} onChange={(e) => s('acceptTerms')(e.target.checked)} style={{ accentColor: 'var(--teal)', marginTop: 2, flexShrink: 0 }} />
                <span style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Li e aceito os <b style={{ color: 'var(--teal-d)' }}>Termos de Uso</b> e a <b style={{ color: 'var(--teal-d)' }}>Política de Privacidade</b>
                </span>
              </label>

              {err && <div className="vt-auth-err" style={{ marginBottom: 12 }}>{err}</div>}

              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={() => { setStep(1); setErr(''); }} style={{ flex: 1, padding: '13px', borderRadius: 11, border: '1.5px solid var(--line)', background: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', color: 'var(--muted)' }}>← Voltar</button>
                <button className="vt-auth-submit" style={{ flex: 2, margin: 0 }} onClick={doSignup} disabled={loading}>
                  {loading ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span className="vt-spin" />Criando conta...</span> : '✓ Criar conta e entrar'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { AuthScreen });
