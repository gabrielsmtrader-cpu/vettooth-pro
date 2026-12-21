/* ============================================================
   VetTooth Pro — Odontograma Wizard (6 Passos — estilo Pimbury Dental)
   Exposto como window.OdontogramaWizard
   ============================================================ */
(function () {
  const { useState, useEffect, useMemo, useRef } = React;

  /* ─── Passos ─────────────────────────────────────────── */
  const STEPS = [
    { n: 1, label: 'Paciente',          icon: '🐾' },
    { n: 2, label: 'Avaliação Inicial', icon: '📋' },
    { n: 3, label: 'Odontograma',       icon: '🦷' },
    { n: 4, label: 'Tratamentos',       icon: '✅' },
    { n: 5, label: 'Notas & Prévia',    icon: '📝' },
    { n: 6, label: 'Faturamento',       icon: '💰' },
  ];

  const PAID_TYPES = ['Dinheiro', 'Débito', 'Crédito', 'PIX', 'Boleto', 'Cortesia'];

  /* ─── Categorias de imagem ─────────────────────────────── */
  const IMG_CATS = [
    { id: 'pac-rosto',   label: 'Paciente · Rosto',           group: 'Paciente' },
    { id: 'pac-corpo',   label: 'Paciente · Corpo inteiro',   group: 'Paciente' },
    { id: 'arc-100-400', label: 'Arcada 100 & 400',           group: 'Dentes' },
    { id: 'arc-200-300', label: 'Arcada 200 & 300',           group: 'Dentes' },
    { id: 'incisivos',   label: 'Incisivos',                  group: 'Dentes' },
    { id: 'achados',     label: 'Achados',                    group: 'Dentes' },
    { id: 'rx-inc',      label: 'Rx · Incisivos',             group: 'Radiografias' },
    { id: 'rx-can',      label: 'Rx · Caninos',               group: 'Radiografias' },
    { id: 'rx-pm100',    label: 'Rx · Pré-mol. 100',          group: 'Radiografias' },
    { id: 'rx-pm200',    label: 'Rx · Pré-mol. 200',          group: 'Radiografias' },
    { id: 'rx-pm300',    label: 'Rx · Pré-mol. 300',          group: 'Radiografias' },
    { id: 'rx-pm400',    label: 'Rx · Pré-mol. 400',          group: 'Radiografias' },
    { id: 'rx-mol100',   label: 'Rx · Molares 100',           group: 'Radiografias' },
    { id: 'rx-mol200',   label: 'Rx · Molares 200',           group: 'Radiografias' },
    { id: 'rx-mol300',   label: 'Rx · Molares 300',           group: 'Radiografias' },
    { id: 'rx-mol400',   label: 'Rx · Molares 400',           group: 'Radiografias' },
    { id: 'rx-achados',  label: 'Achados Radiográficos',      group: 'Radiografias' },
  ];

  /* ─── Modal de imagens ─────────────────────────────────── */
  function ImageModal({ images, onUpdate, onClose }) {
    const [activeCat, setActiveCat] = useState(IMG_CATS[0].id);
    const [annotating, setAnnotating] = useState(null); // índice da imagem sendo anotada
    const fileRef = useRef(null);

    const catImages = images.filter(img => img.category === activeCat);
    const allCount = images.length;

    /* ── Upload de arquivo ── */
    const handleFiles = (e) => {
      const files = Array.from(e.target.files);
      if (!files.length) return;
      Promise.all(files.map(f => new Promise(res => {
        const r = new FileReader();
        r.onload = ev => res({ url: ev.target.result, label: f.name.replace(/\.[^.]+$/, ''), description: '', category: activeCat, markers: [] });
        r.readAsDataURL(f);
      }))).then(newImgs => { onUpdate([...images, ...newImgs]); });
      e.target.value = '';
    };

    /* ── Remover imagem ── */
    const removeImg = (globalIdx) => onUpdate(images.filter((_, i) => i !== globalIdx));

    /* ── Atualizar campo de uma imagem ── */
    const updateImg = (globalIdx, patch) => {
      const next = images.map((img, i) => i === globalIdx ? { ...img, ...patch } : img);
      onUpdate(next);
    };

    /* ── Adicionar marcador clicando na imagem ── */
    const addMarker = (globalIdx, e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width * 100).toFixed(1);
      const y = ((e.clientY - rect.top) / rect.height * 100).toFixed(1);
      const img = images[globalIdx];
      const letter = String.fromCharCode(65 + (img.markers || []).length); // A, B, C…
      updateImg(globalIdx, { markers: [...(img.markers || []), { x: parseFloat(x), y: parseFloat(y), letter, note: '' }] });
    };

    /* ── Remover marcador ── */
    const removeMarker = (globalIdx, mIdx) => {
      const img = images[globalIdx];
      updateImg(globalIdx, { markers: img.markers.filter((_, i) => i !== mIdx) });
    };

    const groups = [...new Set(IMG_CATS.map(c => c.group))];

    return (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 9000, display: 'flex', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', width: '100%', height: '100%', background: 'var(--bg)' }}>

          {/* ── Sidebar de categorias ── */}
          <div style={{ width: 200, flexShrink: 0, background: 'var(--navy, #16395f)', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: '#fff', fontWeight: 700, fontSize: 13 }}>📷 Imagens</span>
              <span style={{ background: '#e74c3c', color: '#fff', borderRadius: 10, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>{allCount}</span>
            </div>
            {groups.map(grp => (
              <div key={grp}>
                <div style={{ padding: '8px 16px 4px', fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color: 'rgba(255,255,255,.4)' }}>{grp}</div>
                {IMG_CATS.filter(c => c.group === grp).map(cat => {
                  const cnt = images.filter(img => img.category === cat.id).length;
                  const active = activeCat === cat.id;
                  return (
                    <button key={cat.id} onClick={() => { setActiveCat(cat.id); setAnnotating(null); }}
                      style={{ width: '100%', textAlign: 'left', padding: '7px 16px', border: 'none', cursor: 'pointer', fontSize: 11,
                        background: active ? 'rgba(255,255,255,.15)' : 'transparent',
                        color: active ? '#fff' : 'rgba(255,255,255,.65)',
                        borderLeft: active ? '3px solid var(--teal, #14a8a0)' : '3px solid transparent',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{cat.label}</span>
                      {cnt > 0 && <span style={{ background: 'var(--teal, #14a8a0)', color: '#fff', borderRadius: 8, padding: '0 5px', fontSize: 10, fontWeight: 700 }}>{cnt}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* ── Área principal ── */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Topo */}
            <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--card)', flexShrink: 0 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{IMG_CATS.find(c => c.id === activeCat)?.label}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Clique em uma imagem para adicionar marcadores de letra. Sem limite de fotos.</div>
              </div>
              <button onClick={() => fileRef.current && fileRef.current.click()}
                style={{ background: 'var(--teal, #14a8a0)', border: 'none', color: '#fff', borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
                + Adicionar fotos
              </button>
              <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleFiles} />
              <button onClick={onClose}
                style={{ background: 'none', border: '1.5px solid var(--line)', color: 'var(--muted)', borderRadius: 8, padding: '7px 14px', cursor: 'pointer', fontSize: 13 }}>
                ✕ Fechar
              </button>
            </div>

            {/* Grid de imagens */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
              {catImages.length === 0 && (
                <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--muted)' }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>📷</div>
                  <div style={{ fontSize: 14, marginBottom: 8 }}>Nenhuma imagem nesta categoria</div>
                  <button onClick={() => fileRef.current && fileRef.current.click()}
                    style={{ background: 'var(--teal, #14a8a0)', border: 'none', color: '#fff', borderRadius: 8, padding: '8px 18px', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
                    + Adicionar fotos
                  </button>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                {catImages.map((img) => {
                  const globalIdx = images.indexOf(img);
                  const isAnnotating = annotating === globalIdx;
                  return (
                    <div key={globalIdx} style={{ background: 'var(--card)', border: '1.5px solid var(--line)', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,.06)' }}>
                      {/* Imagem com marcadores */}
                      <div style={{ position: 'relative', background: '#000', cursor: isAnnotating ? 'crosshair' : 'default' }}
                        onClick={isAnnotating ? (e) => addMarker(globalIdx, e) : undefined}>
                        <img src={img.url} alt={img.label}
                          style={{ width: '100%', display: 'block', maxHeight: 220, objectFit: 'contain', userSelect: 'none', pointerEvents: 'none' }} />
                        {/* Marcadores */}
                        {(img.markers || []).map((m, mIdx) => (
                          <div key={mIdx}
                            style={{ position: 'absolute', left: m.x + '%', top: m.y + '%', transform: 'translate(-50%, -50%)',
                              width: 22, height: 22, borderRadius: '50%', background: '#e74c3c', color: '#fff',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 11, fontWeight: 900, border: '2px solid #fff',
                              boxShadow: '0 1px 4px rgba(0,0,0,.5)', cursor: 'pointer', zIndex: 10 }}
                            onClick={(e) => { e.stopPropagation(); removeMarker(globalIdx, mIdx); }}>
                            {m.letter}
                          </div>
                        ))}
                        {/* Overlay de modo anotação */}
                        {isAnnotating && (
                          <div style={{ position: 'absolute', inset: 0, background: 'rgba(20,168,160,.15)', border: '2px dashed #14a8a0', display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end', padding: 6 }}>
                            <span style={{ background: '#14a8a0', color: '#fff', fontSize: 10, fontWeight: 700, borderRadius: 6, padding: '2px 7px' }}>Clique para marcar</span>
                          </div>
                        )}
                      </div>

                      {/* Controles */}
                      <div style={{ padding: '10px 12px' }}>
                        {/* Label editável */}
                        <input value={img.label} maxLength={80} onChange={e => updateImg(globalIdx, { label: e.target.value })}
                          style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 6, padding: '5px 8px', fontSize: 12, fontFamily: 'inherit', marginBottom: 8, outline: 'none', background: 'var(--bg)', color: 'var(--text)' }}
                          placeholder="Nome/título da imagem" />

                        {/* Descrição */}
                        <textarea value={img.description || ''} onChange={e => updateImg(globalIdx, { description: e.target.value })}
                          rows={2} placeholder="Descrição da imagem…"
                          style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 6, padding: '5px 8px', fontSize: 11, fontFamily: 'inherit', resize: 'none', outline: 'none', background: 'var(--bg)', color: 'var(--text)', marginBottom: 8 }} />

                        {/* Legenda dos marcadores */}
                        {(img.markers || []).length > 0 && (
                          <div style={{ marginBottom: 8 }}>
                            {img.markers.map((m, mIdx) => (
                              <div key={mIdx} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                <span style={{ width: 18, height: 18, borderRadius: '50%', background: '#e74c3c', color: '#fff', fontSize: 9, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{m.letter}</span>
                                <input value={m.note} maxLength={120} onChange={e => {
                                  const newMarkers = img.markers.map((mk, i) => i === mIdx ? { ...mk, note: e.target.value } : mk);
                                  updateImg(globalIdx, { markers: newMarkers });
                                }} placeholder={`Achado ${m.letter}…`}
                                  style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 5, padding: '3px 7px', fontSize: 11, fontFamily: 'inherit', outline: 'none', background: 'var(--bg)', color: 'var(--text)' }} />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Botões */}
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => setAnnotating(isAnnotating ? null : globalIdx)}
                            style={{ flex: 1, padding: '5px 0', borderRadius: 6, border: `1.5px solid ${isAnnotating ? 'var(--teal)' : 'var(--line)'}`,
                              background: isAnnotating ? 'var(--teal)' : 'transparent', color: isAnnotating ? '#fff' : 'var(--muted)',
                              fontSize: 11, cursor: 'pointer', fontWeight: 600 }}>
                            {isAnnotating ? '✔ Marcar' : '✎ Anotar'}
                          </button>
                          <button onClick={() => removeImg(globalIdx)}
                            style={{ padding: '5px 10px', borderRadius: 6, border: '1.5px solid #e74c3c', background: 'transparent', color: '#e74c3c', fontSize: 11, cursor: 'pointer' }}>
                            ✕
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ─── Cabeçalho do Wizard ─────────────────────────────── */
  const STEP_PAGE_TITLES = {
    1: 'Seleção de Paciente',
    2: 'Avaliação Inicial',
    3: 'Odontograma',
    4: 'Tratamentos e Anormalidades',
    5: 'Notas & Prévia',
    6: 'Faturamento',
  };

  function WizHeader({ step, onClose, date, setDate, images, onOpenModal, onGoStep, patientSelected, patientName, ownerName }) {
    const totalImgs = (images || []).length;
    /* p62 (achado 4 do E2E 20/12) — o exame tem UM nome só:
       Odontograma (é assim nas fichas, nas abas e no histórico).
       O cabeçalho abria no passo 2 anunciando "Avaliação Inicial"
       como se fosse o nome do exame; agora o título é o nome do
       exame e o título da etapa vira qualificador (some quando a
       etapa já é o próprio Odontograma). */
    const stepTitle = STEP_PAGE_TITLES[step] || 'Odontograma';
    const pageTitle = stepTitle === 'Odontograma' ? 'Odontograma' : `Odontograma · ${stepTitle}`;
    return (
      <div style={{ flexShrink: 0 }}>
        {/* Linha 1 — Header navy */}
        <div style={{ background: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>{pageTitle}</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,.55)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {patientName
                ? <><span style={{ fontWeight: 600, color: 'rgba(255,255,255,.85)' }}>{patientName}</span>{ownerName ? <span> · {ownerName}</span> : null}</>
                : 'Novo exame dental — selecione o paciente'}
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'rgba(255,255,255,.7)', flexShrink: 0 }}>
            📅 <input type="date" value={date} onChange={e => setDate(e.target.value)}
              style={{ background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.25)', borderRadius: 6,
                color: '#fff', padding: '4px 8px', fontSize: 12, width: 130, outline: 'none', fontFamily: 'inherit' }} />
          </label>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button onClick={step >= 2 ? onOpenModal : undefined} disabled={step < 2}
              title={step < 2 ? 'Selecione o paciente primeiro' : 'Adicionar fotos e radiografias'}
              style={{ fontSize: 12, padding: '6px 14px', border: '1.5px solid rgba(255,255,255,.35)', borderRadius: 7,
                background: 'rgba(255,255,255,.12)', color: '#fff', cursor: step < 2 ? 'not-allowed' : 'pointer',
                fontWeight: 600, opacity: step < 2 ? .4 : 1, fontFamily: 'inherit' }}>
              📷 Fotos
            </button>
            {totalImgs > 0 && (
              <span style={{ position: 'absolute', top: -5, right: -5, background: '#e74c3c', color: '#fff', borderRadius: '50%', width: 17, height: 17, fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {totalImgs}
              </span>
            )}
          </div>
          <button onClick={onClose}
            style={{ fontSize: 12, padding: '6px 14px', border: '1.5px solid rgba(255,255,255,.25)', borderRadius: 7,
              background: 'transparent', color: 'rgba(255,255,255,.7)', cursor: 'pointer', fontWeight: 500, fontFamily: 'inherit', flexShrink: 0 }}>
            ← Voltar
          </button>
        </div>
        {/* Linha 2 — Tabs pill largura total */}
        <div style={{ display: 'flex', alignItems: 'center', background: 'var(--card)', borderBottom: '1px solid var(--line)', padding: '6px 8px' }}>
          {STEPS.map((s) => {
            const isActive = step === s.n;
            const isDone = step > s.n;
            const canGo = s.n === 1 || patientSelected;
            return (
              <button key={s.n} onClick={() => canGo && onGoStep(s.n)}
                title={!canGo ? 'Selecione o paciente primeiro' : s.label}
                style={{ flex: 1, height: 36, padding: '0 4px', border: 'none', borderRadius: 18,
                  cursor: canGo ? 'pointer' : 'not-allowed',
                  background: isActive ? 'var(--teal)' : 'transparent',
                  fontSize: 13, fontWeight: isActive ? 700 : 400,
                  color: isActive ? '#fff' : isDone ? 'var(--ink)' : 'var(--muted)',
                  opacity: canGo ? 1 : .45, transition: 'background .15s, color .15s',
                  whiteSpace: 'nowrap', textAlign: 'center' }}>
                {s.icon} {s.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ─── PASSO 1: Seleção de Paciente ─────────────────────── */
  /* ─── Atendimento volante (p29) ─────────────────────────────
     Paciente de clínica parceira, sem cadastro prévio: o passo 1
     coleta o mínimo (clínica + nome, espécie, peso, idade, raça;
     tutor e telefone opcionais) e cria um registro de paciente
     MARCADO como volante, vinculado à clínica. Com patientId
     válido, o wizard inteiro (histórico, laudo, faturamento)
     funciona pelo caminho normal — nenhum fluxo paralelo. */
  const WIZ_VOL_ESPECIES = [
    { value: 'Cão',    wiz: 'Cão' },
    { value: 'Gato',   wiz: 'Gato' },
    { value: 'Cavalo', wiz: 'Equino' },
  ];

  /* Endereço da parceira no mesmo formato da Agenda (agParceiraAddr):
     addr estruturado unido por ', ', com fallback p/ a string legada. */
  function wizParceiraAddr(p) {
    if (!p) return '';
    if (p.addr) { const parts = [p.addr.street, p.addr.num, p.addr.district, p.addr.city, p.addr.state].filter(Boolean); if (parts.length) return parts.join(', '); }
    return (p.endereco && String(p.endereco).trim()) || '';
  }

  /* Obrigatórios do volante: clínica + nome, espécie, peso, idade e
     raça. Tutor e telefone são opcionais e NUNCA bloqueiam o avanço. */
  function wizVolanteErros(f) {
    const e = {};
    const blank = (v) => !v || !String(v).trim();
    if (!f || blank(f.parceiraId)) e.parceiraId = 'Selecione a clínica parceira.';
    if (!f || blank(f.nome)) e.nome = 'Informe o nome do paciente.';
    if (!f || blank(f.especie)) e.especie = 'Selecione a espécie.';
    if (!f || blank(f.peso)) e.peso = 'Informe o peso.';
    if (!f || blank(f.idade)) e.idade = 'Informe a idade.';
    if (!f || blank(f.raca)) e.raca = 'Informe a raça.';
    return e;
  }

  /* Rótulo de espécie que o passo 3 (gráfico) consome — o MESMO que
     speciesLabel() produz para um paciente cadastrado. */
  function wizVolanteSpeciesWiz(especie) {
    const hit = WIZ_VOL_ESPECIES.find((s) => s.value === especie);
    return hit ? hit.wiz : (especie || 'Cão');
  }

  /* Monta o registro de paciente volante na mesma forma do
     NewPatientForm, com a marcação e o vínculo com a clínica. */
  function wizVolanteBuildPatient(f, parc, endereco, existingId, existingIds, existingPatients) {
    let id = existingId || null;
    let code = '';
    if (!id) {
      // p51 — paciente volante novo entra na sequência da PRÓPRIA conta
      const basePats = (existingPatients && existingPatients.length)
        ? existingPatients
        : (existingIds || []).map((x) => ({ id: x }));
      const novoPac = window.vtNextPacienteId ? window.vtNextPacienteId(basePats) : null;
      if (novoPac) { id = novoPac.id; code = novoPac.code; }
      else {
        let base = Date.now();
        id = 'P-' + String(base).slice(-6);
        let guard = 0;
        while ((existingIds || []).indexOf(id) >= 0 && guard < 50) { base += 1; id = 'P-' + String(base).slice(-6); guard += 1; }
      }
    }
    if (!code) {
      // reconfirmação (existingId): preserva o code do registro existente;
      // sem registro, deriva do id no padrão PAC- + mínimo 3 dígitos
      const existente = (existingPatients || []).find((p) => p.id === id);
      if (existente && window.vtPacienteCode) code = window.vtPacienteCode(existente);
      else { const digits = String(id).replace(/\D/g, ''); code = 'PAC-' + digits.padStart(3, '0'); }
    }
    const tutor = (f.tutor || '').trim();
    const fone = (f.telefone || '').trim();
    return {
      id, code,
      name: (f.nome || '').trim(), species: f.especie, breed: (f.raca || '').trim(),
      sex: '', neutered: false, birth: '', idade: (f.idade || '').trim(), age: (f.idade || '').trim(),
      weight: String(f.peso || '').trim(), color: '', chip: '', size: '—', rga: '',
      obs: 'Atendimento volante — paciente da clínica parceira ' + (parc ? parc.nome : '') + '.',
      obsInterna: '', asa: 'ASA I', risk: 'Baixo', status: 'Ativo', photo: '#14a8a0',
      owner: tutor || (parc ? parc.nome : ''), ownerBirth: '', origemLead: '',
      allergies: [], diseases: [], meds: [],
      lastVisit: 'Novo', plan: '—', planNum: '', planExp: '', card: '',
      cpf: '', phone: fone, phone2: '', email: '', whats: fone,
      address: { cep: '', street: '', district: '', num: '', complement: '', city: '', state: '' },
      odontograma: false, property: null,
      /* marcação volante — nunca um paciente comum sem selo */
      volante: true,
      parceiraId: parc ? parc.id : '', parceiraNome: parc ? parc.nome : '', parceiraEndereco: endereco || '',
      volanteTutorNome: tutor, volanteTutorTelefone: fone,
      volanteEm: new Date().toISOString().slice(0, 10),
    };
  }

  /* ─── Ponte Volante → Contas a Receber (p30) ─────────────────
     O exame volante salvo tem valor a cobrar DA CLÍNICA parceira,
     mas o wizard gravava o exame só no histórico local — nada
     chegava a fin.tx. As funções abaixo são PURAS sobre
     (data, paciente, exame): devolvem o NOVO fin ou null (nada a
     fazer). Idempotência pela chave volanteExamId = id do exame:
     salvar/abrir de novo ATUALIZA o mesmo lançamento, nunca
     duplica; depois de baixado (status 'pago'), o lançamento é do
     Financeiro e a ponte não toca mais nele. */
  function wizExamTotal(entry) {
    if (!entry) return 0;
    const b = entry.billing || {};
    const charges = entry.charges !== undefined && entry.charges !== null ? entry.charges : b.charges;
    const findings = Number(entry.findingsTotal) || 0;
    const treat = (charges !== '' && charges !== undefined && charges !== null) ? (Number(charges) || 0) : findings;
    const callout = Number(entry.callout !== undefined && entry.callout !== null ? entry.callout : b.callout) || 0;
    const tax = Number(entry.taxRate !== undefined && entry.taxRate !== null ? entry.taxRate : b.taxRate) || 0;
    const subtotal = treat + callout;
    return Math.round((subtotal + subtotal * tax / 100) * 100) / 100;
  }

  /* p62 (achado 3 do E2E 20/12) — valor HERDADO da consulta: o
     Faturamento do exame abria em R$ 0,00 quando não havia
     tratamentos do passo 4 nem valor digitado, mesmo com a consulta
     odontológica configurada para a espécie do paciente. A fonte
     única do preço é o Catálogo, pela mesma régua do atendimento
     (window.vtConsultPriceFor sobre o tipo do modelo 'odonto':
     serviço da espécie → serviço-base → price legado do tipo). */
  function vtWizValorConsultaHerdado(w) {
    try {
      if (!w || !window.vtConsults || !window.vtConsultPriceFor) return 0;
      const types = window.vtConsults() || [];
      const ct = types.find((x) => x && x.model === 'odonto');
      if (!ct) return 0;
      return Number(window.vtConsultPriceFor(ct, w.species)) || 0;
    } catch (e) { return 0; }
  }
  /* Base das "Cobranças de Tratamento" — UMA conta só para o passo 5
     (laudo), o passo 6 (Faturamento) e o exame salvo: valor digitado
     vence; tratamentos do passo 4 em seguida; sem nenhum dos dois,
     o valor configurado da consulta para a espécie — nunca R$ 0,00
     silencioso havendo preço configurado (princípio do Finalizar). */
  function vtWizBaseCobranca(w) {
    const findingsTotal = Object.values((w && w.findings) || {}).filter((f) => f.checked).reduce((s, f) => s + (parseFloat(f.price) || 0), 0);
    if (w && w.charges !== '' && w.charges !== undefined && w.charges !== null) return { total: Number(w.charges) || 0, origem: 'digitado', findingsTotal };
    if (findingsTotal > 0) return { total: findingsTotal, origem: 'tratamentos', findingsTotal };
    const herdado = vtWizValorConsultaHerdado(w);
    return { total: herdado, origem: herdado > 0 ? 'consulta' : 'zero', findingsTotal };
  }

  function vtVolanteReceberSync(data, patient, entry) {
    if (!data || !patient || !entry || !entry.id || !entry.volante) return null;
    const fin = data.fin || { tx: [] };
    const txs = fin.tx || [];
    const payer = entry.parceiraNome || patient.parceiraNome || patient.owner || '';
    const total = wizExamTotal(entry);
    const idx = txs.findIndex((t) => t && t.volanteExamId === entry.id);
    const atual = idx >= 0 ? txs[idx] : null;
    if (atual && atual.status === 'pago') return null; // baixado: é do Financeiro
    if (!(total > 0)) {
      // sem valor: não cria; se a ponte tinha criado e ainda está
      // pendente, retira o lançamento dela (nunca um baixado).
      if (atual) { const nt = txs.slice(); nt.splice(idx, 1); return { ...fin, tx: nt }; }
      return null;
    }
    const dateISO = /^\d{4}-\d{2}-\d{2}/.test(entry.date || '') ? String(entry.date).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const desc = 'Odontograma — ' + (entry.patientName || patient.name || '') + ' (volante · ' + payer + ')';
    if (atual) {
      if (Number(atual.value) === total && atual.desc === desc && atual.date === dateISO && atual.patient === payer) return null;
      const nt = txs.slice();
      nt[idx] = { ...atual, value: total, desc, date: dateISO, patient: payer, patientId: patient.id };
      return { ...fin, tx: nt };
    }
    const novo = {
      id: 'TV-' + entry.id, kind: 'receita', cat: 'Procedimento',
      desc, patient: payer, patientId: patient.id,
      value: total, date: dateISO, status: 'pendente', paidAt: null,
      origem: 'volante', volanteExamId: entry.id,
      parceiraId: entry.parceiraId || patient.parceiraId || '',
    };
    return { ...fin, tx: [novo, ...txs] };
  }

  function vtVolanteReceberReconciliar(data) {
    if (!data) return null;
    let fin = null;
    (data.patients || []).filter((p) => p && p.volante).forEach((p) => {
      /* p77 — leitura pela fonte única (workspace + legado). */
      const hist = vtOdontoReadHist(p.id);
      hist.forEach((entry) => {
        const r = vtVolanteReceberSync(fin ? { ...data, fin } : data, p, entry);
        if (r) fin = r;
      });
    });
    return fin;
  }

  /* Aplica a ponte na store (salvar/abrir exame no wizard e
     reconciliação do Financeiro). Devolve true se algo mudou. */
  function vtVolanteReceberAplicar(patientId, entry) {
    if (!window.VtStore || !patientId || !entry) return false;
    const d = window.VtStore.getData() || {};
    const patient = (d.patients || []).find((p) => p.id === patientId);
    if (!patient) return false;
    const fin = vtVolanteReceberSync(d, patient, entry);
    if (!fin) return false;
    window.VtStore.setData({ fin });
    return true;
  }

  function Step1Patient({ wiz, setW, onNext }) {
    const [selectedOwner, setSelectedOwner] = useState(wiz.ownerName || null);
    const [ownerQuery, setOwnerQuery] = useState('');
    const [patientQuery, setPatientQuery] = useState('');

    /* ── Modo do passo 1 (p29): 'cadastrados' (fluxo atual) × 'volante' ── */
    const [modo, setModo] = useState(wiz.volante ? 'volante' : 'cadastrados');
    const [vf, setVf] = useState(() => ({
      parceiraId: wiz.parceiraId || '',
      nome: wiz.volante ? (wiz.patientName || '') : '',
      especie: wiz.volante ? ((WIZ_VOL_ESPECIES.find((s) => s.wiz === wiz.species) || {}).value || '') : '',
      peso: wiz.volante ? (wiz.weight || '') : '',
      idade: wiz.volante ? (wiz.age || '') : '',
      raca: wiz.volante ? (wiz.breed || '') : '',
      tutor: wiz.volante ? (wiz.ownerName && wiz.ownerName !== wiz.parceiraNome ? wiz.ownerName : '') : '',
      telefone: wiz.volante ? (wiz.ownerPhone || '') : '',
    }));
    const [vfErrs, setVfErrs] = useState({});
    const parceiras = useMemo(() => (window.vtParceiras ? window.vtParceiras() : (((window.VtStore && window.VtStore.getData()) || {}).parceiras || [])), []);
    const parcSel = parceiras.find((p) => p.id === vf.parceiraId) || null;
    const setVfField = (k) => (e) => {
      let v = e && e.target ? e.target.value : e;
      /* p45: telefone do volante sai na máscara BR padrão */
      if (k === 'telefone' && window.maskPhone) v = window.maskPhone(v);
      setVf((p) => ({ ...p, [k]: v }));
      if (vfErrs[k]) setVfErrs((p) => ({ ...p, [k]: null }));
    };

    /* Confirma o volante: valida, cria/atualiza o paciente marcado e
       segue para o passo 2 com o MESMO estado que um cadastrado gera
       (a espécie vai no mesmo campo que alimenta o passo 3). */
    const confirmarVolante = () => {
      const errs = wizVolanteErros(vf);
      if (Object.keys(errs).length) {
        setVfErrs(errs);
        window.vtToast && window.vtToast('Preencha os campos obrigatórios do atendimento volante.', 'err');
        return;
      }
      const parc = parceiras.find((p) => p.id === vf.parceiraId);
      const endereco = wizParceiraAddr(parc);
      const d = (window.VtStore && window.VtStore.getData()) || {};
      const patients = d.patients || [];
      const existingId = wiz.volante && wiz.patientId ? wiz.patientId : null;
      const rec = wizVolanteBuildPatient(vf, parc, endereco, existingId, patients.map((p) => p.id), patients);
      if (window.VtStore) {
        if (existingId && patients.some((p) => p.id === existingId)) {
          window.VtStore.setData({ patients: patients.map((p) => (p.id === existingId ? { ...p, ...rec, id: existingId, status: p.status || 'Ativo' } : p)) }); // p50: rebuild preserva o status de quem já existe
        } else {
          window.VtStore.setData({ patients: [rec, ...patients] });
        }
      }
      setW({
        patientId: rec.id, volante: true,
        parceiraId: rec.parceiraId, parceiraNome: rec.parceiraNome, parceiraEndereco: rec.parceiraEndereco,
        patientName: rec.name, ownerName: rec.owner,
        species: wizVolanteSpeciesWiz(rec.species),
        breed: rec.breed, age: rec.idade, sex: '', color: '', weight: rec.weight,
        ownerPhone: rec.volanteTutorTelefone, ownerEmail: '', ownerAddress: rec.parceiraEndereco,
        /* laudo do volante nasce SEM valores (a clínica recebe sem
           preço); ele pode ligar no passo 5. Re-confirmar preserva. */
        laudoValores: wiz.volante ? (wiz.laudoValores !== false) : false,
      });
      onNext();
    };

    const allPatients = useMemo(() => {
      const d = window.VtStore && window.VtStore.getData();
      return (d && d.patients) || [];
    }, []);

    const speciesLabel = (p) => {
      const s = (p.species || '').toLowerCase();
      if (/cavalo|equ|égua|egua|muar/i.test(s)) return { emoji: '🐴', label: 'Equino' };
      if (/gato|felin/i.test(s)) return { emoji: '🐱', label: 'Gato' };
      return { emoji: '🐶', label: 'Cão' };
    };

    const ownerMap = useMemo(() => {
      const map = {};
      allPatients.forEach(p => {
        const owner = p.owner || 'Sem responsável';
        if (!map[owner]) map[owner] = [];
        map[owner].push(p);
      });
      return map;
    }, [allPatients]);

    const recentOwners = useMemo(() => {
      const seen = new Set();
      const result = [];
      allPatients.forEach(p => {
        if (!p.owner || seen.has(p.owner)) return;
        const hist = vtOdontoReadHist(p.id);
        if (hist.length > 0) { seen.add(p.owner); result.push(p.owner); }
      });
      return result.slice(0, 5);
    }, [allPatients]);

    const allOwners = useMemo(() => Object.keys(ownerMap).sort(), [ownerMap]);

    const filteredOwners = useMemo(() => {
      const q = ownerQuery.toLowerCase();
      if (!q) return allOwners;
      return allOwners.filter(o => o.toLowerCase().includes(q));
    }, [ownerQuery, allOwners]);

    const ownerPatients = useMemo(() => {
      if (!selectedOwner) return [];
      const patients = ownerMap[selectedOwner] || [];
      const q = patientQuery.toLowerCase();
      if (!q) return patients;
      return patients.filter(p => p.name.toLowerCase().includes(q));
    }, [selectedOwner, ownerMap, patientQuery]);

    const getLastVisit = (patientId) => {
      const hist = vtOdontoReadHist(patientId);
      if (!hist.length) return null;
      hist.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return hist[0].date || null;
    };

    const formatDate = (d) => {
      if (!d) return null;
      if (d.includes('/')) return d; // already dd/mm/yyyy
      const [y, m, day] = d.split('-');
      if (!y || !m || !day) return d;
      return day + '/' + m + '/' + y;
    };

    const select = (p) => {
      // p50: paciente não-ativo não inicia exame novo — a seleção é
      // bloqueada com a mensagem; ver o histórico dele continua livre.
      if (window.vtPatientBlockMsg) { const bm = window.vtPatientBlockMsg(p); if (bm) { window.vtToast(bm, 'err'); return; } }
      const sp = speciesLabel(p);
      const d2 = window.VtStore && window.VtStore.getData();
      const ow = ((d2 && d2.owners) || []).find(o => o.name === p.owner) || {};
      const addr = ow.address ? [ow.address.street, ow.address.num, ow.address.city, ow.address.state].filter(Boolean).join(', ') : (ow.city || '');
      setW({
        patientId: p.id, patientName: p.name, ownerName: p.owner || '',
        species: sp.label, breed: p.breed || '', age: (window.vtAgeText ? window.vtAgeText(p) : '') || p.age || p.idade || '', sex: p.sex || '', color: p.color || '', weight: p.weight || '',
        ownerPhone: p.volante ? (p.volanteTutorTelefone || '') : (ow.phone || ow.whats || ''),
        ownerEmail: ow.email || '',
        ownerAddress: p.volante ? (p.parceiraEndereco || addr) : addr,
        /* p29: selecionar um volante pela lista restaura a marcação
           (e o laudo sem valores); um cadastrado comum zera o volante. */
        volante: !!p.volante,
        parceiraId: p.parceiraId || '', parceiraNome: p.parceiraNome || '', parceiraEndereco: p.parceiraEndereco || '',
        laudoValores: p.volante ? false : true,
      });
      onNext();
    };

    /* ── Gera cor de avatar a partir do nome ── */
    const avatarColor = (name) => {
      const colors = ['#1f8a5b','#0e7490','#7c3aed','#b45309','#be185d','#0f766e','#1d4ed8','#9333ea'];
      let h = 0; for (let i = 0; i < (name||'').length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffff;
      return colors[h % colors.length];
    };

    const renderOwnerCard = (owner) => {
      const isSelected = selectedOwner === owner;
      const count = (ownerMap[owner] || []).length;
      const initial = (owner || '?')[0].toUpperCase();
      const color = avatarColor(owner);
      return (
        <button key={owner} onClick={() => { setSelectedOwner(owner); setPatientQuery(''); }}
          style={{ textAlign: 'left', background: 'var(--card)', border: isSelected ? '2px solid var(--teal)' : '1.5px solid var(--line)',
            borderRadius: 12, padding: '12px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
            boxShadow: isSelected ? '0 0 0 3px rgba(31,138,91,.12)' : '0 1px 3px rgba(0,0,0,.05)',
            transition: 'border-color .15s, box-shadow .15s' }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: color, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 800, fontSize: 16, flexShrink: 0 }}>{initial}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: isSelected ? 'var(--teal)' : 'var(--ink)',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{owner}</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              {count} {count === 1 ? 'animal' : 'animais'}
            </div>
          </div>
          {isSelected && <span style={{ color: 'var(--teal)', fontSize: 16, fontWeight: 700, flexShrink: 0 }}>✓</span>}
        </button>
      );
    };

    const modoBtnStyle = (active) => ({
      padding: '9px 16px', borderRadius: 20, cursor: 'pointer', fontFamily: 'inherit',
      fontSize: 13, fontWeight: 700,
      border: active ? '2px solid var(--teal)' : '1.5px solid var(--line)',
      background: active ? 'var(--teal)' : 'var(--card)', color: active ? '#fff' : 'var(--ink)',
    });
    const vfLabel = { display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 5 };
    const vfErr = { display: 'block', fontSize: 11.5, color: '#c0392b', fontWeight: 600, marginTop: 4 };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'var(--bg)' }}>
        {/* Escolha do modo — p29 */}
        <div style={{ display: 'flex', gap: 8, padding: '12px 16px', borderBottom: '1px solid var(--line)', background: 'var(--card)', flexShrink: 0, flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={() => setModo('cadastrados')} style={modoBtnStyle(modo === 'cadastrados')}>👥 Pacientes cadastrados</button>
          <button onClick={() => setModo('volante')} style={modoBtnStyle(modo === 'volante')}>🏥 Atendimento volante</button>
          {modo === 'volante' && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Paciente da clínica parceira, sem cadastro prévio — os dados básicos alimentam o odontograma e o laudo.</span>}
        </div>

        {modo === 'volante' ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px' }}>
          <div style={{ maxWidth: 640, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>Atendimento volante</div>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>Campos com * são obrigatórios. Nome do responsável e telefone são opcionais — não travam o atendimento.</div>
            </div>

            <div>
              <span style={vfLabel}>Clínica parceira *</span>
              <select className="vt-input" value={vf.parceiraId} onChange={setVfField('parceiraId')} style={{ width: '100%', fontSize: 13 }}>
                <option value="">Selecione a clínica onde você está…</option>
                {parceiras.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
              {parcSel && <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>📍 {wizParceiraAddr(parcSel) || 'Endereço não cadastrado'}</span>}
              {vfErrs.parceiraId && <span style={vfErr}>{vfErrs.parceiraId}</span>}
            </div>

            <div>
              <span style={vfLabel}>Nome do paciente *</span>
              <input className="vt-input" placeholder="Ex.: Mel" value={vf.nome} maxLength={60} onChange={setVfField('nome')} style={{ width: '100%', fontSize: 13 }} />
              {vfErrs.nome && <span style={vfErr}>{vfErrs.nome}</span>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <span style={vfLabel}>Espécie *</span>
                <select className="vt-input" value={vf.especie} onChange={setVfField('especie')} style={{ width: '100%', fontSize: 13 }}>
                  <option value="">Selecione…</option>
                  {WIZ_VOL_ESPECIES.map((s) => <option key={s.value} value={s.value}>{s.value}</option>)}
                </select>
                {vfErrs.especie && <span style={vfErr}>{vfErrs.especie}</span>}
              </div>
              <div>
                <span style={vfLabel}>Peso (kg) *</span>
                <input className="vt-input" placeholder="Ex.: 4,2" value={vf.peso} onChange={setVfField('peso')} style={{ width: '100%', fontSize: 13 }} />
                {vfErrs.peso && <span style={vfErr}>{vfErrs.peso}</span>}
              </div>
              <div>
                <span style={vfLabel}>Idade *</span>
                <input className="vt-input" placeholder="Ex.: 6 anos" value={vf.idade} maxLength={20} onChange={setVfField('idade')} style={{ width: '100%', fontSize: 13 }} />
                {vfErrs.idade && <span style={vfErr}>{vfErrs.idade}</span>}
              </div>
              <div>
                <span style={vfLabel}>Raça *</span>
                <input className="vt-input" placeholder="Ex.: SRD" value={vf.raca} maxLength={50} onChange={setVfField('raca')} style={{ width: '100%', fontSize: 13 }} />
                {vfErrs.raca && <span style={vfErr}>{vfErrs.raca}</span>}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <span style={vfLabel}>Nome do responsável (opcional)</span>
                <input className="vt-input" placeholder="Responsável, se souber" value={vf.tutor} maxLength={80} onChange={setVfField('tutor')} style={{ width: '100%', fontSize: 13 }} />
              </div>
              <div>
                <span style={vfLabel}>Telefone (opcional)</span>
                <input className="vt-input" placeholder="(00) 00000-0000" value={vf.telefone} onChange={setVfField('telefone')} style={{ width: '100%', fontSize: 13 }} />
              </div>
            </div>

            <button onClick={confirmarVolante} className="vt-btn-primary" style={{ padding: '12px', fontSize: 14, fontWeight: 700, marginTop: 4 }}>
              Iniciar atendimento volante →
            </button>
          </div>
        </div>
        ) : (
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Coluna Esquerda – Tutores */}
        <div style={{ width: '42%', minWidth: 220, borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px 10px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, background: 'var(--card)' }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>Responsáveis</span>
            <span style={{ fontSize: 11, color: 'var(--muted)', background: 'var(--bg)', borderRadius: 20, padding: '2px 8px' }}>{filteredOwners.length}</span>
          </div>
          <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--line)', flexShrink: 0, background: 'var(--card)' }}>
            <input className="vt-input" placeholder="🔍 Buscar responsável…" value={ownerQuery} maxLength={100} onChange={e => setOwnerQuery(e.target.value)}
              style={{ width: '100%', fontSize: 13 }} />
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 12px' }}>
            {recentOwners.length > 0 && !ownerQuery && (
              <>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Recentes</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                  {recentOwners.filter(o => allOwners.includes(o)).map(renderOwnerCard)}
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Todos os Responsáveis</div>
              </>
            )}
            {filteredOwners.length === 0
              ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Nenhum responsável encontrado.</div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{filteredOwners.map(renderOwnerCard)}</div>
            }
          </div>
        </div>

        {/* Coluna Direita – Pacientes */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px 10px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, background: 'var(--card)' }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>
              {selectedOwner ? `Pacientes de ${selectedOwner}` : 'Paciente'}
            </span>
            {selectedOwner && <span style={{ fontSize: 11, color: 'var(--muted)', background: 'var(--bg)', borderRadius: 20, padding: '2px 8px' }}>{ownerPatients.length}</span>}
          </div>
          <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--line)', flexShrink: 0, background: 'var(--card)' }}>
            <input className="vt-input" placeholder="🔍 Buscar animal…" value={patientQuery} maxLength={100} onChange={e => setPatientQuery(e.target.value)}
              style={{ width: '100%', fontSize: 13 }} disabled={!selectedOwner} />
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
            {!selectedOwner
              ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', padding: 32 }}>
                  <div style={{ textAlign: 'center', color: 'var(--muted)' }}>
                    <div style={{ fontSize: 40, marginBottom: 12 }}>🐾</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>Selecione um responsável</div>
                    <div style={{ fontSize: 13 }}>Os pacientes aparecerão aqui</div>
                  </div>
                </div>
              : ownerPatients.length === 0
                ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Nenhum animal encontrado.</div>
                : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
                    {ownerPatients.map(p => {
                      const sp = speciesLabel(p);
                      const isSelected = wiz.patientId === p.id;
                      const lastVisit = getLastVisit(p.id);
                      const initial = (p.name || '?')[0].toUpperCase();
                      const color = avatarColor(p.name);
                      const status = (p.status || 'Ativo');
                      return (
                        <button key={p.id} onClick={() => select(p)}
                          style={{ textAlign: 'left', background: 'var(--card)', cursor: 'pointer',
                            border: isSelected ? '2px solid var(--teal)' : '1.5px solid var(--line)',
                            borderRadius: 14, padding: 0, overflow: 'hidden',
                            boxShadow: isSelected ? '0 0 0 3px rgba(31,138,91,.12)' : '0 1px 4px rgba(0,0,0,.06)',
                            transition: 'border-color .15s, box-shadow .15s' }}>
                          {/* Topo colorido */}
                          <div style={{ background: color, padding: '14px 14px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,.25)',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 20, fontWeight: 900, color: '#fff', flexShrink: 0 }}>{initial}</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 800, fontSize: 15, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                              <div style={{ fontSize: 11, color: 'rgba(255,255,255,.8)', marginTop: 1 }}>{sp.emoji} {sp.label}{p.breed ? ' · ' + p.breed : ''}</div>
                            </div>
                            <span style={{ fontSize: 10, fontWeight: 700, background: status === 'Óbito' ? '#e74c3c' : 'rgba(255,255,255,.25)',
                              color: '#fff', borderRadius: 20, padding: '2px 7px', flexShrink: 0 }}>{status}</span>
                          </div>
                          {/* Corpo */}
                          <div style={{ padding: '10px 14px 12px' }}>
                            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700, letterSpacing: 0.3, marginBottom: 6 }}>{p.id || ''}</div>
                            {p.volante && <div style={{ fontSize: 11, fontWeight: 700, color: '#b45309', marginBottom: 6 }}>🏥 VOLANTE · {p.parceiraNome || 'Clínica parceira'}</div>}
                            <div style={{ fontSize: 12, color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                              {p.age && <span style={{ color: 'var(--muted)' }}>🗓 {p.age}</span>}
                              {p.sex && <span style={{ color: 'var(--muted)' }}>⚥ {p.sex}</span>}
                              {lastVisit
                                ? <span>📅 Últ. visita: <b style={{ color: '#e74c3c' }}>{formatDate(lastVisit)}</b></span>
                                : <span style={{ color: 'var(--muted)' }}>📅 Sem atendimentos</span>}
                            </div>
                          </div>
                          {isSelected && (
                            <div style={{ background: 'var(--teal)', color: '#fff', fontSize: 11, fontWeight: 700,
                              textAlign: 'center', padding: '6px', letterSpacing: 0.3 }}>
                              ✓ SELECIONADO
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
            }
          </div>
        </div>
        </div>
        )}
      </div>
    );
  }

  /* ─── PASSO 2: Avaliação Inicial ─────────────────────────── */
  function Step2Avaliacao({ wiz, setW }) {
    const FARMACOS = (window.vtOdontoCfg && window.vtOdontoCfg().farmacos) || ['Detomidina','Butorfanol','Iombina','Dexmedetomidina','Acepromazina','Midazolam','Propofol','Ketamina','Xilazina','Morfina','Tramadol','Outro'];
    const sedAtiva = wiz.sedAtiva || false;
    const sedRows  = wiz.sedRows || [
      { tempo:'', tipo:'', quantidade:'' }, { tempo:'', tipo:'', quantidade:'' },
      { tempo:'', tipo:'', quantidade:'' }, { tempo:'', tipo:'', quantidade:'' },
    ];

    /* Condition Score: 1-10 + n/a (stored as null) → slider 1-11 */
    const COND_LABELS = ['1','2','3','4','5','6','7','8','9','10','n/a'];
    const condSlider  = (wiz.condScore == null || wiz.condScore > 10) ? 11 : (wiz.condScore || 11);
    const setCondScore = v => setW({ condScore: v >= 11 ? null : v });

    /* Last Treatment: categorical slots */
    const LT_SLOTS = ['1 Semana','1 Mês','3 Meses','6 Meses','9 Meses','12 Meses','Nunca','Desconhecido','n/a'];
    const ltIdx = (() => { const i = LT_SLOTS.indexOf(wiz.lastTreatment); return i >= 0 ? i : LT_SLOTS.length - 1; })();

    const updateSedRow = (i, field, val) => {
      const rows = sedRows.map((r, idx) => idx === i ? { ...r, [field]: val } : r);
      setW({ sedRows: rows, sedTipo: rows.filter(r => r.tipo).map(r => r.tipo).join(', ') });
    };
    const loadPrevNotes = () => {
      const hist = vtOdontoReadHist(wiz.patientId);
      if (!hist.length) return;
      hist.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (hist[0].clinicalNotes) setW({ clinicalNotes: hist[0].clinicalNotes });
    };

    /* Slider CSS injected once */
    const S2_CSS = `
      .vt-s2-range{-webkit-appearance:none;appearance:none;width:100%;height:28px;background:linear-gradient(to right,#148f88 0%,#148f88 var(--filled,0%),#e1e7ec var(--filled,0%),#e1e7ec 100%) left 13px center/calc(100% - 26px) 12px no-repeat;cursor:pointer}
      .vt-s2-range:focus-visible{outline:3px solid #173e68;outline-offset:2px}
      .vt-s2-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:8px;background:#fff;border:2px solid #148f88;box-shadow:0 1px 5px rgba(16,42,60,.35);cursor:grab}
      .vt-s2-range::-moz-range-thumb{width:24px;height:24px;border-radius:8px;background:#fff;border:2px solid #148f88;box-shadow:0 1px 5px rgba(16,42,60,.35);cursor:grab}
      .vt-s2-range::-webkit-slider-runnable-track{height:28px;background:transparent}
      .vt-s2-range::-moz-range-track{height:28px;background:transparent}
    `;

    return (
      <div style={{ flex:1, overflowY:'auto', background:'#f0f2f5' }}>
        <style>{S2_CSS}</style>

        {/* ── Condition Score ── */}
        <div style={{ background:'#fff', padding:'28px 32px 36px' }}>
          <div style={{ fontWeight:700, fontSize:19, color:'#111', marginBottom:28 }}>Score de Condição</div>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:14, userSelect:'none' }}>
            {COND_LABELS.map((l, i) => (
              <span key={i} onClick={() => setCondScore(i + 1)} style={{ flex:1, minWidth:0, textAlign:'center', fontSize:13, cursor:'pointer', color: (condSlider === i+1) ? '#3a7fc1' : '#888',
                fontWeight: (condSlider === i+1) ? 700 : 400 }}>{l}</span>
            ))}
          </div>
          <input type="range" min={1} max={11} step={1} value={condSlider} aria-label="Score de Condição" aria-valuetext={condSlider === 11 ? 'Não avaliado' : `${condSlider} de 10`} style={{ '--filled': `${condSlider === 11 ? 100 : (condSlider - 1) * 10}%` }}
            onChange={e => setCondScore(Number(e.target.value))}
            className="vt-s2-range" />
        </div>

        {/* ── Last Treatment ── */}
        <div style={{ background:'#fff', padding:'28px 32px 36px', borderTop:'1px solid #e8ecf0' }}>
          <div style={{ fontWeight:700, fontSize:19, color:'#111', marginBottom:28 }}>Último Tratamento</div>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:14, userSelect:'none' }}>
            {LT_SLOTS.map((l, i) => (
              <span key={i} onClick={() => setW({ lastTreatment: LT_SLOTS[i] })} style={{ flex:1, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', textAlign:'center', fontSize:11.5, cursor:'pointer', color: ltIdx === i ? '#3a7fc1' : '#888',
                fontWeight: ltIdx === i ? 700 : 400, whiteSpace:'nowrap' }}>{l}</span>
            ))}
          </div>
          <input type="range" min={0} max={LT_SLOTS.length - 1} step={1} value={ltIdx} aria-label="Último Tratamento" aria-valuetext={LT_SLOTS[ltIdx]} style={{ '--filled': `${ltIdx === LT_SLOTS.length - 1 ? 100 : (ltIdx / (LT_SLOTS.length - 1)) * 100}%` }}
            onChange={e => setW({ lastTreatment: LT_SLOTS[Number(e.target.value)] })}
            className="vt-s2-range" />
        </div>

        <details style={{ background:'#fff', padding:'20px 32px', borderTop:'1px solid #e8ecf0' }} open>
          <summary style={{ fontWeight:700, fontSize:19, cursor:'pointer' }}>Informações</summary>
          <label style={{ display:'block', marginTop:16 }}>
            <span>Informações adicionais da avaliação inicial</span>
            <textarea value={wiz.initialInformation || ''} onChange={e => setW({ initialInformation:e.target.value })} rows={4} maxLength={4000} style={{ width:'100%', marginTop:8, padding:12, border:'1px solid #cbd5df', borderRadius:8, fontFamily:'inherit', resize:'vertical' }} placeholder="Queixa principal, informações do responsável e observações adicionais…" />
          </label>
        </details>

        {/* ── Clinical History Notes ── */}
        <div style={{ height:1, background:'#dde1e8' }} />
        <div style={{ background:'#fff', padding:'28px 32px 32px' }}>
          <div style={{ display:'flex', alignItems:'center', marginBottom:16 }}>
            <span style={{ fontWeight:700, fontSize:19, color:'#111', flex:1 }}>Notas de Histórico Clínico</span>
            <button onClick={loadPrevNotes}
              style={{ fontSize:12, padding:'5px 12px', border:'1.5px solid #3a7fc1', borderRadius:20, background:'transparent',
                color:'#3a7fc1', cursor:'pointer', fontWeight:600 }}>+ Carregar Anterior</button>
          </div>
          <textarea placeholder="Adicione notas pré-tratamento, observações clínicas relevantes…"
            value={wiz.clinicalNotes || ''} onChange={e => setW({ clinicalNotes: e.target.value })}
            style={{ width:'100%', border:'none', outline:'none', resize:'none', fontFamily:'inherit',
              fontSize:14, color:'#333', lineHeight:1.6, minHeight:110, background:'transparent' }} />
        </div>

        {/* ── Sedation pill ── */}
        <div style={{ height:1, background:'#dde1e8' }} />
        <div style={{ background:'#fff', padding:'20px 32px 28px' }}>
          <div onClick={() => setW({ sedAtiva: !sedAtiva })}
            style={{ background:'#8a9fb8', borderRadius:50, padding:'18px 24px', display:'flex',
              alignItems:'center', cursor:'pointer', userSelect:'none',
              boxShadow:'0 2px 10px rgba(0,0,0,.08)' }}>
            <span style={{ fontWeight:700, fontSize:18, color:'#fff', flex:1 }}>Sedação</span>
            {/* iOS toggle */}
            <div style={{ width:52, height:30, borderRadius:15, position:'relative', flexShrink:0,
              background: sedAtiva ? '#fff' : 'rgba(255,255,255,.35)', transition:'background .2s' }}>
              <div style={{ position:'absolute', top:3, width:24, height:24, borderRadius:'50%', background:'#fff',
                left: sedAtiva ? 25 : 3, transition:'left .2s',
                boxShadow:'0 1px 4px rgba(0,0,0,.25)',
                background: sedAtiva ? '#3a7fc1' : '#d0d8e2' }} />
            </div>
          </div>

          {/* Sedation expanded */}
          {sedAtiva && (
            <div style={{ marginTop:20 }}>
              {/* Veterinário */}
              <div style={{ background:'#f8f9fb', border:'1px solid #e0e4ec', borderRadius:10, padding:'14px 18px', marginBottom:16 }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#8a9ab0', textTransform:'uppercase', letterSpacing:.6, marginBottom:12 }}>Veterinário Presente</div>
                <div className="vt-form-row">
                  <label className="vtf" style={{ flex:1 }}>
                    <span className="vtf-label">Consultório</span>
                    <span className="vtf-inputwrap">
                      <input className="vtf-input" placeholder="Nome do consultório" list="vt-consult-list"
                        value={wiz.sedVetConsultorio || ''} maxLength={80} onChange={e => setW({ sedVetConsultorio: e.target.value })} />
                      <datalist id="vt-consult-list">{((window.vtOdontoCfg && window.vtOdontoCfg().consultorios)||[]).map((c,i)=><option key={i} value={c}/>)}</datalist>
                    </span>
                  </label>
                  <label className="vtf" style={{ flex:1 }}>
                    <span className="vtf-label">Nome do Veterinário</span>
                    <span className="vtf-inputwrap">
                      <input className="vtf-input" placeholder="Dr(a)." list="vt-vet-list"
                        value={wiz.sedVetNome || ''} maxLength={80} onChange={e => setW({ sedVetNome: e.target.value, sedVet: e.target.value })} />
                      <datalist id="vt-vet-list">{((window.vtOdontoCfg && window.vtOdontoCfg().veterinarios)||[]).map((v,i)=><option key={i} value={v}/>)}</datalist>
                    </span>
                  </label>
                </div>
              </div>

              {/* Protocolo */}
              <div style={{ background:'#f8f9fb', border:'1px solid #e0e4ec', borderRadius:10, padding:'14px 18px' }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#8a9ab0', textTransform:'uppercase', letterSpacing:.6, marginBottom:10 }}>Protocolo de Sedação</div>
                <div style={{ display:'grid', gridTemplateColumns:'100px 1fr 110px', gap:6, marginBottom:6, padding:'0 2px' }}>
                  {['Tempo','Fármaco','Qtd.'].map(h => (
                    <span key={h} style={{ fontSize:11, color:'#8a9ab0', fontWeight:600 }}>{h}</span>
                  ))}
                </div>
                {sedRows.map((row, i) => (
                  <div key={i} style={{ display:'grid', gridTemplateColumns:'100px 1fr 110px', gap:6, marginBottom:6 }}>
                    <input type="time" className="vtf-input" value={row.tempo} onChange={e => updateSedRow(i,'tempo',e.target.value)} style={{ width:'100%' }} />
                    <select className="vtf-input" value={row.tipo} onChange={e => updateSedRow(i,'tipo',e.target.value)} style={{ width:'100%' }}>
                      <option value="">— Fármaco —</option>
                      {FARMACOS.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <input className="vtf-input" placeholder="Ex: 5 mg" value={row.quantidade} maxLength={40} onChange={e => updateSedRow(i,'quantidade',e.target.value)} style={{ width:'100%' }} />
                  </div>
                ))}
                <button className="vt-btn-ghost" onClick={() => setW({ sedRows:[...sedRows,{tempo:'',tipo:'',quantidade:''}] })}
                  style={{ fontSize:12, padding:'5px 12px', marginTop:6 }}>+ Adicionar linha</button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ─── PASSO 3: Gráfico Visual (estilo Pimbury) ─────────────── */
  const DRAW_TOOLS = [
    { id: 'pencil', icon: '✎',  label: 'Lápis' },
    { id: 'erase',  icon: '⌫',  label: 'Borracha' },
    { id: 'circle', icon: '◉',  label: 'Círculo preenchido' },
    { id: 'circle', icon: '○',  label: 'Círculo vazio' },
    { id: 'line',   icon: '╱',  label: 'Linha' },
    { id: 'arrow',  icon: '↗',  label: 'Seta' },
  ];
  const COND_TOOLS = [
    { cond: 'normal',       icon: '▬', label: 'Normal',       color: '#14a8a0' },
    { cond: 'ausente',      icon: '▲', label: 'Ausente',      color: '#14a8a0' },
    { cond: 'abrasao',      icon: '◣', label: 'Abrasão',      color: '#14a8a0' },
    { cond: 'atricao',      icon: '◢', label: 'Atrição',      color: '#14a8a0' },
    { cond: 'gengivite',    icon: '↕', label: 'Gengivite',    color: '#14a8a0' },
    { cond: 'periodontite', icon: '≈', label: 'Periodontite', color: '#14a8a0' },
    { cond: 'massa',        icon: '✦', label: 'Massa',        color: '#14a8a0' },
    { cond: 'reabsorcao',   icon: '⚡', label: 'Reabsorção',  color: '#14a8a0' },
    { cond: 'carie',        icon: '●', label: 'Cárie',        color: '#14a8a0' },
  ];
  const BADGE_TOOLS = [
    { key: 'div',     icon: '|', label: 'Divisor' },
    { key: 'normal',  icon: 'V', label: 'Normal / verificado', cond: 'normal' },
    { key: 'carie',   icon: 'C', label: 'Cárie',  cond: 'carie' },
    { key: 'reab',    icon: 'U', label: 'Reabsorção', cond: 'reabsorcao' },
    { key: 'treated', icon: 'T', label: 'Tratado' },
  ];

  function Step3Odontograma({ wiz, date, setW, onNavigate }) {
    const odoRef = useRef(null);
    const equiFrameRef = useRef(null);
    const initialChartRef = useRef(wiz.equiChart || {});
    const [activeTool, setActiveTool] = useState('pencil');
    const [histPanelOpen, setHistPanelOpen] = useState(false);
    const [histList, setHistList] = useState([]);
    const equiSrc = useMemo(() => {
      const q = new URLSearchParams({
        patient: wiz.patientName || '', owner: wiz.ownerName || '', species: wiz.species || 'Cão',
        date: date || '', embed: 'wizard', step: 'odontograma', v: '20261006a',
      });
      return 'EquiChart.html?' + q.toString();
    }, [wiz.patientName, wiz.ownerName, wiz.species, date]);

    useEffect(() => {
      const receive = (event) => {
        if (event.origin !== location.origin || event.source !== (equiFrameRef.current && equiFrameRef.current.contentWindow)) return;
        if (event.data?.type === 'vettooth:equichart-ready') {
          event.source.postMessage({ type:'vettooth:equichart-init', chart:initialChartRef.current }, location.origin);
          return;
        }
        if (event.data && event.data.type === 'vettooth:equichart-navigate') {
          if (onNavigate && [2, 4].includes(event.data.step)) onNavigate(event.data.step);
          return;
        }
        if (!event.data || event.data.type !== 'vettooth:equichart-change') return;
        setW({ equiChart: event.data.chart || {} });
      };
      window.addEventListener('message', receive);
      return () => window.removeEventListener('message', receive);
    }, [onNavigate]);

    return (
      <div style={{ flex: 1, minHeight: 0, background: 'var(--bg)' }}>
        <iframe
          ref={equiFrameRef}
          data-equi-chart="true"
          title={`Odontograma ${wiz.species || 'veterinário'} de ${wiz.patientName || 'paciente'}`}
          src={equiSrc}
          style={{ display: 'block', width: '100%', height: '100%', border: 0, background: '#eef1f5' }}
        />
      </div>
    );


    if (!window.OdontogramaModule) return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, color: 'var(--muted)' }}>
        <div style={{ width: 32, height: 32, border: '3px solid var(--line)', borderTopColor: 'var(--teal)', borderRadius: '50%', animation: 'vtspin .7s linear infinite' }} />
        Carregando odontograma…
      </div>
    );

    const ctrl = () => odoRef.current;

    const handleTool = (id) => {
      setActiveTool(id);
      if (id === 'erase') { ctrl() && ctrl().clearShapes(); }
      else { ctrl() && ctrl().setTool(id); }
    };

    const handleCond = (condId) => {
      ctrl() && ctrl().applyCondToSelected(condId);
    };

    const handleBadge = (b) => {
      if (b.key === 'treated') { ctrl() && ctrl().markTreated(); }
      else if (b.cond) { ctrl() && ctrl().applyCondToSelected(b.cond); }
    };

    const handleLoadPrev = () => {
      const h = ctrl() ? ctrl().getHistory() : [];
      setHistList(h);
      setHistPanelOpen(true);
    };

    const formatDate = (d) => {
      if (!d) return '';
      const parts = d.split('-');
      if (parts.length !== 3) return d;
      const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
      return `${parts[2]} ${months[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
    };

    /* ── botão do toolbar ── */
    const TbBtn = ({ label, icon, onClick }) => (
      <button onClick={onClick} title={label} className="vt-btn-ghost"
        style={{ fontSize: 12, padding: '5px 11px', gap: 6 }}>
        <span style={{ fontSize: 14 }}>{icon}</span>{label}
      </button>
    );

    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg)' }}>

        {/* ── Header do Gráfico ── */}
        <div style={{ background: 'var(--card)', borderBottom: '1px solid var(--line)', padding: '9px 18px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)', marginRight: 4 }}>🦷 Gráfico Odontológico</span>
          <div style={{ flex: 1 }} />
          {wiz.chartImage && (
            <span style={{ fontSize: 11, color: 'var(--teal)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--teal)', display: 'inline-block' }} />✓ Capturado para PDF
            </span>
          )}
          <button onClick={handleLoadPrev} className="vt-btn-ghost" style={{ fontSize: 12, padding: '5px 11px' }}>📋 Histórico</button>
          <button onClick={() => ctrl() && ctrl().undoShape()} className="vt-btn-ghost" style={{ fontSize: 12, padding: '5px 11px' }}>↩ Desfazer</button>
          <button onClick={() => ctrl() && ctrl().clearAll()}
            style={{ fontSize: 12, padding: '5px 11px', border: '1.5px solid #fcd0d0', borderRadius: 7, background: 'transparent', color: '#c0392b', cursor: 'pointer', fontWeight: 600 }}>
            ✕ Limpar
          </button>
          <button onClick={() => ctrl() && ctrl().novoExame()} className="vt-btn-primary" style={{ fontSize: 12, padding: '5px 12px' }}>➕ Adicionar</button>
        </div>

        {/* ── Ações rápidas ── */}
        <div style={{ padding: '8px 18px', display: 'flex', gap: 8, flexShrink: 0, background: 'var(--bg)', borderBottom: '1px solid var(--line)' }}>
          <button onClick={handleLoadPrev} className="vt-btn-primary" style={{ fontSize: 12 }}>
            ＋ Carregar Anterior
          </button>
          <button onClick={() => window.vtToast && window.vtToast('Visão incisal em breve.', 'ok')} className="vt-btn-ghost" style={{ fontSize: 12 }}>
            ＋ Visão Incisal
          </button>
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', alignItems: 'center' }}>
            📅 {formatDate(date)}
          </span>
        </div>

        {/* ── Chart ── */}
        <div style={{ flex: 1, overflow: 'auto', padding: '0 20px' }}>
          <div style={{ background: 'var(--card)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', overflow: 'hidden', minHeight: 300 }}>
            <window.OdontogramaModule
              initialPatientId={wiz.patientId}
              slim={true}
              moduleRef={odoRef}
            />
          </div>
        </div>

        {/* ── Bottom Tool Palette ── */}
        <div style={{ flexShrink: 0, background: 'var(--card)', borderTop: '1px solid var(--line)', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto' }}>

          {/* Label: ferramentas */}
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.07em', color: 'var(--muted)', textTransform: 'uppercase', whiteSpace: 'nowrap', flexShrink: 0 }}>Ferramenta</span>

          {/* Grupo 1: ferramentas de desenho */}
          <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
            {DRAW_TOOLS.map((t, i) => (
              <button key={i} onClick={() => handleTool(t.id)} title={t.label}
                style={{ height: 32, minWidth: 32, padding: '0 8px', borderRadius: 7, cursor: 'pointer', fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: activeTool === t.id ? 'none' : '1.5px solid var(--line)',
                  background: activeTool === t.id ? 'var(--navy-3)' : 'transparent',
                  color: activeTool === t.id ? '#fff' : 'var(--ink)' }}>
                {t.icon}
              </button>
            ))}
          </div>

          {/* Divider */}
          <div style={{ width: 1, height: 28, background: 'var(--line)', flexShrink: 0 }} />

          {/* Label: condições */}
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.07em', color: 'var(--muted)', textTransform: 'uppercase', whiteSpace: 'nowrap', flexShrink: 0 }}>Condição</span>

          {/* Grupo 2: condições com label curto */}
          <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
            {COND_TOOLS.map((t, i) => (
              <button key={i} onClick={() => handleCond(t.cond)} title={t.label}
                style={{ height: 28, padding: '0 9px', borderRadius: 14, border: '1.5px solid var(--line)',
                  cursor: 'pointer', fontSize: 10.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4,
                  background: 'transparent', color: 'var(--ink)', whiteSpace: 'nowrap' }}>
                <span style={{ fontSize: 13 }}>{t.icon}</span>
                <span style={{ fontSize: 10 }}>{t.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>

          {/* Divider */}
          <div style={{ width: 1, height: 28, background: 'var(--line)', flexShrink: 0 }} />

          {/* Grupo 3: badges de status */}
          <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
            {BADGE_TOOLS.map((t, i) => (
              <button key={i} onClick={() => handleBadge(t)} title={t.label}
                style={{ height: 28, padding: '0 10px', borderRadius: 14, border: 'none', cursor: 'pointer',
                  fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5,
                  background: 'var(--navy-3)', color: '#fff', whiteSpace: 'nowrap' }}>
                <span>{t.icon}</span>
                <span style={{ fontSize: 10, fontWeight: 700 }}>{t.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ── Painel de histórico (load previous) ── */}
        {histPanelOpen && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={() => setHistPanelOpen(false)}>
            <div style={{ background: 'var(--card)', borderRadius: 'var(--radius)', padding: 24, minWidth: 360, maxWidth: 480, maxHeight: '80vh', overflowY: 'auto', boxShadow: 'var(--shadow)' }}
              onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, color: 'var(--navy-3)' }}>📋 Gráficos Anteriores</h3>
                <button onClick={() => setHistPanelOpen(false)} style={{ border: 'none', background: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--faint)' }}>✕</button>
              </div>
              {histList.length === 0
                ? <p style={{ color: 'var(--faint)', fontSize: 13 }}>Nenhum gráfico anterior registrado para este paciente.</p>
                : histList.map((h, i) => (
                  <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '12px 14px', marginBottom: 8, cursor: 'pointer' }}
                    onClick={() => { ctrl() && ctrl().loadExam(h); setHistPanelOpen(false); }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--navy-3)' }}>{h.date} — {h.speciesLabel}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>{h.summary}</div>
                    <div style={{ fontSize: 11, color: 'var(--faint)', marginTop: 2 }}>{h.anorm} anormal · {h.tratados} tratados · Vet: {h.vet}</div>
                  </div>
                ))
              }
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ─── PASSO 4: Achados & Tratamentos (layout two-column) ─── */
  function Step4Tratamentos({ wiz, setW }) {
    const isHorse = /equi|caval/i.test(wiz.species || '');
    const isGato  = /gato|felin/i.test(wiz.species || '');
    const speciesKey = isHorse ? 'equino' : isGato ? 'gatos' : 'caes';

    const dxCfg = useMemo(() => window.vtOdontoDxCfg ? window.vtOdontoDxCfg() : {}, []);
    const speciesData = dxCfg[speciesKey] || {};

    const CAT_LABELS = {
      incisivos:'Incisivos', caninos:'Caninos', denteslobo:'Dente de Lobo',
      premolares:'Pré-molares e Molares', molares:'Molares', outros:'Outros',
    };
    const catOrder = isHorse
      ? ['incisivos','caninos','denteslobo','premolares','molares','outros']
      : ['incisivos','caninos','premolares','molares','outros'];

    const availCats = catOrder.filter(c => (speciesData[c] || []).length > 0);
    const [activeCat, setActiveCat] = useState(() => availCats[0] || 'incisivos');
    const [openNotes, setOpenNotes] = useState({});

    const findings = wiz.findings || {};
    const key = (cat, id) => `${cat}:${id}`;
    const getF = (cat, item) => findings[key(cat, item.id)] || { checked: false, price: item.price || 0, note: '' };

    const toggle = (cat, item) => {
      const k = key(cat, item.id); const cur = getF(cat, item);
      setW({ findings: { ...findings, [k]: { ...cur, checked: !cur.checked, price: cur.price !== undefined ? cur.price : (item.price || 0) } } });
    };
    const setPrice = (cat, item, val) => {
      const k = key(cat, item.id); const cur = getF(cat, item);
      setW({ findings: { ...findings, [k]: { ...cur, price: val } } });
    };
    const setNote = (cat, item, note) => {
      const k = key(cat, item.id); const cur = getF(cat, item);
      setW({ findings: { ...findings, [k]: { ...cur, note } } });
    };

    const checkedItems = Object.entries(findings).filter(([,v]) => v.checked);
    const total = checkedItems.reduce((s,[,v]) => s + (parseFloat(v.price)||0), 0);
    const catCheckedCount = (cat) => (speciesData[cat] || []).filter(item => (findings[key(cat, item.id)] || {}).checked).length;
    const activeItems = speciesData[activeCat] || [];

    if (Object.keys(speciesData).length === 0) return (
      <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', padding:32 }}>
        <div className="vt-ai-note" style={{ maxWidth:480 }}>
          Nenhum achado configurado para esta espécie. Acesse <b>Configurações → Odontograma → Achados por Espécie</b> para adicionar.
        </div>
      </div>
    );

    return (
      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>

        {/* ── Sidebar esquerda escura ── */}
        <div style={{ width:220, flexShrink:0, background:'#1e2b3c', overflowY:'auto', display:'flex', flexDirection:'column' }}>
          {availCats.map(cat => {
            const isActive = cat === activeCat;
            const cnt = catCheckedCount(cat);
            return (
              <button key={cat} onClick={() => setActiveCat(cat)}
                style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between',
                  padding:'22px 22px', border:'none', cursor:'pointer', textAlign:'left',
                  background: isActive ? 'rgba(255,255,255,.07)' : 'transparent',
                  borderLeft: isActive ? '3px solid #4a9fd4' : '3px solid transparent',
                  fontSize: 16, fontWeight: isActive ? 600 : 400,
                  color: isActive ? '#fff' : 'rgba(255,255,255,.65)',
                  transition:'all .12s' }}>
                <span>{CAT_LABELS[cat] || cat}</span>
                {cnt > 0 && (
                  <span style={{ background:'#4a9fd4', color:'#fff', borderRadius:12, padding:'2px 9px', fontSize:12, fontWeight:700, flexShrink:0 }}>{cnt}</span>
                )}
              </button>
            );
          })}
          <button onClick={() => setActiveCat('__obs__')}
            style={{ width:'100%', padding:'22px 22px', border:'none', borderTop:'1px solid rgba(255,255,255,.08)',
              cursor:'pointer', textAlign:'left',
              background: activeCat === '__obs__' ? 'rgba(255,255,255,.07)' : 'transparent',
              borderLeft: activeCat === '__obs__' ? '3px solid #4a9fd4' : '3px solid transparent',
              fontSize:16, fontWeight: activeCat === '__obs__' ? 600 : 400,
              color: activeCat === '__obs__' ? '#fff' : 'rgba(255,255,255,.5)', marginTop:'auto' }}>
            Observações
          </button>
        </div>

        {/* ── Painel direito ── */}
        <div style={{ flex:1, overflowY:'auto', background:'#f4f6f8' }}>

          {/* Barra de total flutuante */}
          {checkedItems.length > 0 && (
            <div style={{ position:'sticky', top:0, zIndex:10, background:'#fff', borderBottom:'1px solid #e0e4ea',
              padding:'8px 24px', display:'flex', alignItems:'center', gap:10 }}>
              <span style={{ fontSize:13, color:'#4a9fd4', fontWeight:600 }}>{checkedItems.length} selecionado(s)</span>
              {total > 0 && (
                <span style={{ marginLeft:'auto', background:'#4a9fd4', color:'#fff', borderRadius:14, padding:'4px 14px', fontSize:13, fontWeight:700 }}>
                  Total: R$ {total.toLocaleString('pt-BR',{minimumFractionDigits:2})}
                </span>
              )}
            </div>
          )}

          {activeCat === '__obs__' ? (
            <div style={{ padding:24 }}>
              <div style={{ background:'#fff', borderRadius:12, padding:20, boxShadow:'0 1px 4px rgba(0,0,0,.06)' }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#8a9ab0', textTransform:'uppercase', letterSpacing:'.07em', marginBottom:12 }}>Observações Gerais</div>
                <textarea className="vt-input" rows={6} placeholder="Notas gerais sobre tratamentos realizados…"
                  value={wiz.anomaliasObs || ''} onChange={e => setW({ anomaliasObs: e.target.value })}
                  style={{ width:'100%', resize:'vertical', fontFamily:'inherit', fontSize:13 }} />
              </div>
            </div>
          ) : (
            <div style={{ background:'#fff' }}>
              {activeItems.map((item, idx) => {
                const f = getF(activeCat, item);
                const nk = key(activeCat, item.id);
                const noteOpen = openNotes[nk];
                const isLast = idx === activeItems.length - 1;
                return (
                  <div key={item.id} style={{ borderBottom: isLast ? 'none' : '1px solid #e8edf2' }}>
                    {/* Linha principal */}
                    <div style={{ display:'flex', alignItems:'center', gap:0, padding:'16px 20px 16px 20px', minHeight:64 }}>

                      {/* Checkbox circular */}
                      <button onClick={() => toggle(activeCat, item)}
                        style={{ width:36, height:36, borderRadius:'50%', flexShrink:0, cursor:'pointer',
                          border: f.checked ? 'none' : '2px solid #c8d0dc',
                          background: f.checked ? '#4a9fd4' : '#fff',
                          display:'flex', alignItems:'center', justifyContent:'center',
                          boxShadow: f.checked ? '0 2px 6px rgba(74,159,212,.35)' : '0 1px 3px rgba(0,0,0,.08)',
                          transition:'all .15s', marginRight:18 }}>
                        {f.checked && (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <polyline points="3,8 6.5,12 13,4" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        )}
                      </button>

                      {/* Nome + nota inline */}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:15, color:'#1a2e42', fontWeight:400, lineHeight:1.3 }}>{item.name}</div>
                        {f.checked && f.note && !noteOpen && (
                          <div style={{ fontSize:12.5, color:'#6b7a8d', marginTop:3 }}>{f.note}</div>
                        )}
                      </div>

                      {/* R$ + input cinza pill */}
                      <span style={{ fontSize:16, color:'#8a9ab0', fontWeight:300, marginRight:8, flexShrink:0 }}>R$</span>
                      <div style={{ background:'#eaecf0', borderRadius:8, padding:'7px 12px', minWidth:90, flexShrink:0, marginRight:16 }}>
                        <input type="number" min="0" step="0.01" value={f.price !== undefined ? f.price : 0}
                          onChange={e => setPrice(activeCat, item, parseFloat(e.target.value)||0)}
                          style={{ border:'none', outline:'none', background:'transparent', width:'100%',
                            fontSize:15, textAlign:'right', color: f.checked ? '#1a2e42' : '#9aa3af',
                            fontFamily:'inherit', cursor: f.checked ? 'text' : 'default' }}
                          disabled={!f.checked} />
                      </div>

                      {/* ⊕ Add Note */}
                      <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:2, flexShrink:0, cursor:'pointer', minWidth:52 }}
                        onClick={() => {
                          if (!f.checked) toggle(activeCat, item);
                          setOpenNotes(n => ({ ...n, [nk]: !n[nk] }));
                        }}>
                        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                          <circle cx="14" cy="14" r="12.5" stroke={noteOpen ? '#4a9fd4' : '#b0bac8'} strokeWidth="1.5" fill="none"/>
                          <line x1="14" y1="8" x2="14" y2="20" stroke={noteOpen ? '#4a9fd4' : '#b0bac8'} strokeWidth="1.5" strokeLinecap="round"/>
                          <line x1="8" y1="14" x2="20" y2="14" stroke={noteOpen ? '#4a9fd4' : '#b0bac8'} strokeWidth="1.5" strokeLinecap="round"/>
                        </svg>
                        <span style={{ fontSize:10, color: noteOpen ? '#4a9fd4' : '#9aa8b5', fontWeight:500, lineHeight:1, whiteSpace:'nowrap' }}>
                          {noteOpen ? 'Fechar' : 'Add Note'}
                        </span>
                      </div>
                    </div>

                    {/* Nota expandida */}
                    {noteOpen && (
                      <div style={{ padding:'0 20px 14px 74px', background:'#f9fafb' }}>
                        <textarea rows={2} placeholder={`Anotação sobre ${item.name}…`} value={f.note}
                          onChange={e => setNote(activeCat, item, e.target.value)}
                          style={{ width:'100%', border:'1.5px solid #d0d7e3', borderRadius:8, padding:'8px 12px',
                            fontSize:13, resize:'vertical', fontFamily:'inherit', outline:'none',
                            background:'#fff', color:'#1a2e42' }} />
                      </div>
                    )}
                  </div>
                );
              })}
              {activeItems.length === 0 && (
                <div style={{ padding:48, textAlign:'center', color:'#9aa8b5', fontSize:13 }}>
                  Nenhum item nesta categoria.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ─── helper compartilhado de impressão ─────────────────── */
  function printPDF() {
    const el = document.querySelector('.vt-pdf-preview');
    if (!el) { window.print(); return; }
    // Move o elemento para filho direto de body para que o CSS de print funcione
    const placeholder = document.createElement('div');
    placeholder.id = 'vt-print-placeholder';
    el.parentNode.insertBefore(placeholder, el);
    document.body.appendChild(el);
    const style = document.createElement('style');
    style.id = 'vt-print-override';
    style.innerHTML = `@media print{
      *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;box-sizing:border-box}
      body>*:not(.vt-pdf-preview){display:none!important}
      .vt-pdf-preview{display:block!important;position:static!important;overflow:visible!important;background:white!important;padding:0!important;margin:0!important;width:100%!important;flex:none!important;height:auto!important}
    }`;
    document.head.appendChild(style);
    window.print();
    setTimeout(() => {
      const s = document.getElementById('vt-print-override');
      if (s) s.remove();
      const ph = document.getElementById('vt-print-placeholder');
      if (ph) { ph.parentNode.insertBefore(el, ph); ph.remove(); }
    }, 2000);
  }
  window.vtPrintOdontoPDF = printPDF;

  /* ─── PASSO 5: Notas & Prévia PDF multi-página ──────────── */
  function Step5Notas({ wiz, setW }) {
    const sigRef = useRef(null);
    const [isSigning, setIsSigning] = useState(false);
    const startSign = (e) => {
      setIsSigning(true);
      const canvas = sigRef.current; if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d');
      const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      const cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
      ctx.beginPath(); ctx.moveTo(cx, cy);
    };
    const drawSign = (e) => {
      if (!isSigning) return;
      const canvas = sigRef.current; if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d');
      const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      const cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
      ctx.strokeStyle = '#0e2c4d'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.lineTo(cx, cy); ctx.stroke();
    };
    const endSign = () => {
      setIsSigning(false);
      const canvas = sigRef.current; if (!canvas) return;
      setW({ signatureData: canvas.toDataURL() });
    };
    const clearSig = () => {
      const canvas = sigRef.current; if (!canvas) return;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      setW({ signatureData: '' });
    };
    // printPDF defined at module level
    /* p29: laudo do volante sai SEM valores por padrão (é o laudo que
       a clínica parceira recebe); a chave no painel liga os valores. */
    const semValores = wiz.laudoValores === false;
    /* p76 (defeito 1 da verificação ao vivo): o laudo montava os
       achados SÓ dos passos de checklist (findings/anomalias) e
       ignorava o que foi marcado no GRÁFICO (passo 3) — o exame
       salvo com "Cárie no 203" reabria com "Nenhum achado
       registrado", embora a marcação estivesse gravada em
       equiChart.marks. Agora os achados do gráfico entram na
       lista, por dente, com o nome do catálogo do gráfico
       (OD_CONDS + complementos dos ids que só o gráfico tem). */
    const chartAchados = (() => {
      const ec = wiz.equiChart || {};
      const extra = { extraido: 'Extraído', restauracao: 'Restauração', bolsa: 'Bolsa periodontal', outros: 'Outros' };
      const label = (fid) => (window.OD_COND_MAP && window.OD_COND_MAP[fid] && window.OD_COND_MAP[fid].label) || extra[fid] || fid;
      const out = []; const seen = new Set();
      const push = (tooth, fid) => {
        if (!fid || fid === 'normal') return;
        const name = label(fid) + ' — dente ' + tooth;
        if (seen.has(name)) return; seen.add(name);
        out.push([name, { checked: true, note: (ec.notes && ec.notes[tooth]) || '' }]);
      };
      Object.entries(ec.marks || {}).forEach(([tooth, fids]) => (fids || []).forEach((fid) => push(tooth, fid)));
      Object.entries(ec.status || {}).forEach(([tooth, st]) => { if (st && !((ec.marks || {})[tooth] || []).includes(st)) push(tooth, st); });
      return out;
    })();
    const checkedAnomalias = [
      ...chartAchados,
      ...Object.entries(wiz.findings || {}).filter(([,v]) => v && v.checked).map(([k,v]) => {
        const [cat, id] = k.split(':');
        const dxCfg = window.vtOdontoDxCfg ? window.vtOdontoDxCfg() : {};
        const isHorse = /equi|caval/i.test(wiz.species||'');
        const isGato = /gato|felin/i.test(wiz.species||'');
        const spKey = isHorse?'equino':isGato?'gatos':'caes';
        const items = (dxCfg[spKey]||{})[cat]||[];
        const item = items.find(i=>i.id===id);
        const name = item ? item.name : id;
        const note = v.note || (!semValores && v.price > 0 ? `R$ ${parseFloat(v.price).toFixed(2)}` : '');
        return [name, { checked:true, note }];
      }),
      ...Object.entries(wiz.anomalias || {}).filter(([, v]) => v && v.checked),
    ];
    const clinic = window.vtClinic ? window.vtClinic() : {};
    const _cu    = (window.VtStore && window.VtStore.currentUser && window.VtStore.currentUser()) || {};
    const clinicName  = clinic.name     || _cu.clinic || 'Dentalis Vet';
    const _addr       = clinic.addr || {};
    const clinicAddr  = clinic.address || [_addr.street, _addr.num, _addr.district, _addr.city, _addr.state].filter(Boolean).join(', ') || '';
    const clinicPhone = clinic.phone || clinic.tel || '';
    const clinicEmail = clinic.email    || '';
    const clinicInsta = clinic.instagram || clinic.social || '';
    const clinicSite  = clinic.site || clinic.website || '';
    const clinicLogo  = clinic.logo     || '';
    const clinicVet   = clinic.vetName  || wiz.sedVet || 'M.V. Veterinário';
    const clinicCrmv  = clinic.crmv || (_cu.crmv ? `CRMV-${_cu.crmvUF || 'SP'} ${_cu.crmv}` : '');
    const images = wiz.images || [];
    const chartImg = wiz.chartImage || (wiz.equiChart && wiz.equiChart.chartSnapshot) || '';
    /* Exame de oclusão real (Passo 3, vindo do gráfico): nada de estimar
       valores a partir do score — o documento mostra o exame registrado. */
    const normExam5 = (exam) => {
      if (!exam || typeof exam !== 'object') return null;
      if (exam.inc != null || exam.ros != null || (exam.right && exam.right.exc != null) || (exam.left && exam.left.exc != null)) {
        const side = (sd, d) => ({ exc: (sd && sd.exc) || d.exc, mol: (sd && sd.mol) || d.mol, oc: sd && sd.oc != null ? sd.oc : d.oc });
        return { inc: exam.inc || 'Normal', ros: exam.ros || 'Un-Restricted', right: side(exam.right, { exc: 'Un-Restricted', mol: 'Normal', oc: 80 }), left: side(exam.left, { exc: 'Un-Restricted', mol: 'Normal', oc: 80 }) };
      }
      const seg = (segs, v) => segs[Math.min(segs.length - 1, Math.max(0, Math.floor(((v == null ? 50 : v) / 100) * segs.length - 1e-9)))];
      const r = exam.right || {}; const l = exam.left || {};
      const molMap = (v) => (seg(['Steep', 'Normal', 'Un-Restr.'], v) === 'Steep' ? 'Steep' : 'Normal');
      const excMap = (v) => (seg(['Reduzida', 'Normal', 'Ampla'], v) === 'Reduzida' ? 'Restricted' : 'Un-Restricted');
      return {
        inc: seg(['Steep', 'Normal', 'Un-Restr.'], r.incisor != null ? r.incisor : l.incisor) === 'Steep' ? 'Steep' : 'Normal',
        ros: seg(['Reduzido', 'Normal', 'Amplo'], r.rostral != null ? r.rostral : l.rostral) === 'Reduzido' ? 'Restricted' : 'Un-Restricted',
        right: { exc: excMap(r.excursao), mol: molMap(r.molar), oc: r.oclusao != null ? r.oclusao : 80 },
        left: { exc: excMap(l.excursao), mol: molMap(l.molar), oc: l.oclusao != null ? l.oclusao : 80 },
      };
    };
    const examDone5 = (raw, flag) => {
      if (typeof flag === 'boolean') return flag;
      if (!raw || typeof raw !== 'object') return false;
      const isNew = raw.inc != null || raw.ros != null || (raw.right && raw.right.exc != null) || (raw.left && raw.left.exc != null);
      if (!isNew) return true; /* formato legado: registrado pelos medidores antigos */
      const n = normExam5(raw); if (!n) return false;
      return !(n.inc === 'Normal' && n.ros === 'Un-Restricted' && n.right.exc === 'Un-Restricted' && n.right.mol === 'Normal' && n.right.oc === 100 && n.left.exc === 'Un-Restricted' && n.left.mol === 'Normal' && n.left.oc === 100);
    };
    const preExam5 = examDone5(wiz.equiChart && wiz.equiChart.preExam, wiz.equiChart && wiz.equiChart.preExamDone) ? normExam5(wiz.equiChart && wiz.equiChart.preExam) : null;
    const postExam5 = examDone5(wiz.equiChart && wiz.equiChart.postExam, wiz.equiChart && wiz.equiChart.postExamDone) ? normExam5(wiz.equiChart && wiz.equiChart.postExam) : null;

    const loadPrev = () => {
      if (!wiz.patientId) return;
      const hist = vtOdontoReadHist(wiz.patientId);
      if (!hist.length) { window.vtToast && window.vtToast('Nenhum exame anterior encontrado.', 'err'); return; }
      setW({ chartNotes: hist[0].chartNotes || wiz.chartNotes });
      window.vtToast && window.vtToast('Anotações do exame anterior carregadas.', 'ok');
    };

    const MESES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const fmtDatePimbury = (iso) => {
      if (!iso) return '';
      const [y, m, d] = iso.split('-');
      return `${parseInt(d, 10)} ${MESES[parseInt(m,10)-1]} ${y}`;
    };
    const fmtDateBR = (iso) => {
      if (!iso) return '';
      const [y, m, d] = iso.split('-');
      return `${d}/${m}/${y}`;
    };

    const histNum = (() => {
      if (wiz.examNum) return String(wiz.examNum).padStart(3, '0');
      const cfg2 = window.vtOdontoCfg ? window.vtOdontoCfg() : {};
      return String(cfg2.odonto_num_next || cfg2.odonto_num_start || 1).padStart(3, '0');
    })();

    const CB_SLOTS_LOCAL = ['Nenhum', '1 Semana', '2 Meses', '3 Meses', '6 Meses', '9 Meses', '1 Ano', '18 Meses', '24 Meses'];
    const isHorse = (wiz.species || '').toLowerCase().includes('equi') || (wiz.species || '').toLowerCase().includes('caval');

    /* ── Componentes visuais do PDF ── */
    const Gauge = ({ pct = 0, label = '', size = 52 }) => {
      const r = (size - 6) / 2;
      const circ = 2 * Math.PI * r;
      const offset = circ * (1 - pct / 100);
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#e0e0e0" strokeWidth={4} />
            <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#14a8a0" strokeWidth={4}
              strokeDasharray={circ} strokeDashoffset={offset}
              strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`} />
            <text x={size/2} y={size/2 + 4} textAnchor="middle" fontSize={10} fontWeight="700" fill="#333">{Math.round(pct)}%</text>
          </svg>
          {label && <span style={{ fontSize: 9, color: '#555', textAlign: 'center', maxWidth: 64 }}>{label}</span>}
        </div>
      );
    };
    const condPct = wiz.condScore ? (wiz.condScore / 10) * 100 : 0;
    const ogIc5 = (prefix, v) => prefix + '-' + String(v).toLowerCase().replace(/-/g, '') + '-i';
    const ExamRow5 = ({ title, exam }) => {
      const icons = window.OG_EXAM_ICONS || {};
      const cell = (iconKey, label, value) => (
        <div style={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
          {icons[iconKey]
            ? <img src={icons[iconKey]} alt={value} style={{ height: 44, maxWidth: '100%', objectFit: 'contain', display: 'block', margin: '0 auto 2px' }} />
            : null}
          <div style={{ fontSize: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: .5, color: '#999' }}>{label}</div>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#16395f' }}>{value}</div>
        </div>
      );
      const pctCell = (label, v) => (
        <div style={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
          <Gauge pct={v} size={44} />
          <div style={{ fontSize: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: .5, color: '#999' }}>{label}</div>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#16395f' }}>{v}%</div>
        </div>
      );
      return (
        <div style={{ border: '1px solid #ddd', borderRadius: 4, padding: '8px 12px', marginBottom: 8, background: '#fafafa' }}>
          <div style={{ textAlign: 'center', fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#555', marginBottom: 8 }}>{title}</div>
          <div style={{ display: 'flex', gap: 4, alignItems: 'flex-start' }}>
            {cell(ogIc5('mol', exam.right.mol), 'Ângulo Molares', exam.right.mol)}
            {cell(ogIc5('exc', exam.right.exc), 'Excursão Lateral', exam.right.exc)}
            {pctCell('Oclusão', exam.right.oc)}
            {cell(ogIc5('ros', exam.ros), 'Rostral/Caudal', exam.ros)}
            {cell(ogIc5('inc', exam.inc), 'Ângulo Incisivos', exam.inc)}
            {pctCell('Oclusão', exam.left.oc)}
            {cell(ogIc5('exc', exam.left.exc), 'Excursão Lateral', exam.left.exc)}
            {cell(ogIc5('mol', exam.left.mol), 'Ângulo Molares', exam.left.mol)}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 8, color: '#aaa', marginTop: 4 }}>
            <span>◀ LADO DIREITO</span><span>LADO ESQUERDO ▶</span>
          </div>
        </div>
      );
    };

    const SecDiv = ({ label }) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0 6px' }}>
        <div style={{ flex: 1, height: 1, background: '#d0d0d0' }} />
        <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1.5, color: '#888', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{label}</span>
        <div style={{ flex: 1, height: 1, background: '#d0d0d0' }} />
      </div>
    );

    const PCell = ({ label, value, span = false }) => (
      <div style={{ gridColumn: span ? '1/-1' : undefined, padding: '3px 0', borderBottom: '1px solid #eee', fontSize: 10 }}>
        <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: .8, color: '#999', display: 'block' }}>{label}</span>
        <span style={{ fontSize: 11, color: '#222', fontWeight: 500 }}>{value || '—'}</span>
      </div>
    );

    /* ── Cabeçalho reutilizável para cada página A4 ── */
    const PdfHeader = ({ pageNum }) => (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, paddingBottom: 12, borderBottom: '2px solid #14a8a0', marginBottom: 12 }}>
        <div style={{ flexShrink: 0, width: 60, height: 60 }}>
          {clinicLogo
            ? <img src={clinicLogo} alt="logo" style={{ width: 60, height: 60, objectFit: 'contain', borderRadius: 6 }} />
            : <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#14a8a0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#fff' }}>🦷</div>
          }
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 900, fontSize: 14, letterSpacing: .3, textTransform: 'uppercase', color: '#16395f', marginBottom: 2 }}>{clinicName}</div>
          {clinicAddr  && <div style={{ fontSize: 9, color: '#555' }}>{clinicAddr}</div>}
          <div style={{ fontSize: 9, color: '#555' }}>
            {clinicPhone && <span>Tel: {clinicPhone}  </span>}
            {clinicEmail && <span>{clinicEmail}  </span>}
            {clinicInsta && <span>@{clinicInsta.replace('@', '')}  </span>}
            {clinicSite  && <span>{clinicSite}</span>}
          </div>
        </div>
        <div style={{ flexShrink: 0, textAlign: 'right' }}>
          <div style={{ fontSize: 10, color: '#666' }}>
            <span style={{ fontWeight: 700, color: '#16395f', fontSize: 11 }}>#{histNum}</span>
            {'  '}<span style={{ fontSize: 9 }}>{fmtDatePimbury(wiz.date)}</span>
          </div>
          <div style={{ marginTop: 6, fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: 11, color: '#444', lineHeight: 1.2 }}>
            {clinicVet}<br />
            <span style={{ fontSize: 9, fontStyle: 'normal', color: '#888' }}>{clinicCrmv || 'Odontologia Veterinária'}</span>
          </div>
          {pageNum > 1 && <div style={{ fontSize: 9, color: '#aaa', marginTop: 4 }}>Página {pageNum}</div>}
        </div>
      </div>
    );

    /* ── Rodapé reutilizável ── */
    const PdfFooter = () => (
      <div style={{ borderTop: '1px solid #ddd', marginTop: 16, paddingTop: 7, display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#aaa' }}>
        <span>{clinicName} · {clinicPhone}</span>
        <span>Laudo {histNum} · {fmtDateBR(wiz.date)} · VetTooth Pro</span>
      </div>
    );

    /* ── Estilo da "folha A4" ── */
    const pageStyle = {
      background: '#fff',
      maxWidth: 794,
      margin: '0 auto 24px',
      padding: '28px 32px',
      fontFamily: 'Arial, sans-serif',
      color: '#111',
      fontSize: 11,
      boxShadow: '0 2px 20px rgba(0,0,0,.25)',
      lineHeight: 1.4,
      minHeight: 1000,
    };

    /* ── Imagens por categoria para páginas 3+ ── */
    const imgsByGroup = (() => {
      const groups = [];
      const CATS_ORDER = ['pac-rosto','pac-corpo','arc-100-400','arc-200-300','incisivos','achados','rx-inc','rx-can','rx-pm100','rx-pm200','rx-pm300','rx-pm400','rx-mol100','rx-mol200','rx-mol300','rx-mol400','rx-achados'];
      let currentGroup = null;
      let currentCatId = null;
      CATS_ORDER.forEach(catId => {
        const catImgs = images.filter(img => img.category === catId);
        if (!catImgs.length) return;
        const catDef = IMG_CATS.find(c => c.id === catId);
        if (!currentGroup || catDef.group !== currentCatId) {
          currentGroup = { groupLabel: catDef.group, cats: [] };
          groups.push(currentGroup);
          currentCatId = catDef.group;
        }
        currentGroup.cats.push({ catId, catLabel: catDef.label, imgs: catImgs });
      });
      return groups;
    })();

    /* Achados do Passo 4 agrupados por categoria para exibir no painel esquerdo */
    const dxCfg = window.vtOdontoDxCfg ? window.vtOdontoDxCfg() : {};
    const isHorse5 = /equi|caval/i.test(wiz.species||'');
    const isGato5  = /gato|felin/i.test(wiz.species||'');
    const spKey5   = isHorse5?'equino':isGato5?'gatos':'caes';
    const CAT_LABELS5 = { incisivos:'Incisivos', caninos:'Caninos', denteslobo:'Dente de Lobo', premolares:'Pré-molares', molares:'Molares', outros:'Outros' };
    const findingsByCat = (() => {
      const map = {};
      Object.entries(wiz.findings||{}).forEach(([k,v]) => {
        if (!v || !v.checked) return;
        const [cat, id] = k.split(':');
        const items = ((dxCfg[spKey5]||{})[cat])||[];
        const item  = items.find(i=>i.id===id);
        if (!map[cat]) map[cat] = [];
        map[cat].push({ name: item?item.name:id, note: v.note||'', price: v.price||0 });
      });
      return map;
    })();
    const catOrder5 = isHorse5
      ? ['incisivos','caninos','denteslobo','premolares','molares','outros']
      : ['incisivos','caninos','premolares','molares','outros'];

    return (
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* ── Coluna esquerda: Anotações ── */}
        <div style={{ width: 300, minWidth: 220, flexShrink: 0, display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--line)', background: 'var(--card)', overflow: 'hidden' }}>

          {/* Header do painel */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px 10px', borderBottom: '1px solid var(--line)', flexShrink: 0 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>Anotações</span>
            <button onClick={loadPrev}
              style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, padding:'6px 14px',
                border:'2px solid var(--teal)', borderRadius:20, background:'transparent',
                color:'var(--teal)', cursor:'pointer', fontWeight:700, fontFamily:'inherit' }}>
              + Carregar anterior
            </button>
          </div>

          {/* Achados por categoria */}
          <div style={{ flex:1, overflowY:'auto', padding:'14px 18px' }}>
            {catOrder5.filter(c => findingsByCat[c]).map(cat => (
              <div key={cat} style={{ marginBottom:16 }}>
                <div style={{ fontWeight:800, fontSize:13, color:'var(--ink)', textTransform:'uppercase', letterSpacing:'.04em', marginBottom:6 }}>
                  {CAT_LABELS5[cat]||cat}
                </div>
                {findingsByCat[cat].map((f,i) => (
                  <div key={i} style={{ display:'flex', gap:6, fontSize:13, color:'var(--ink)', lineHeight:1.6, paddingLeft:4, marginBottom:2 }}>
                    <span style={{ flexShrink:0, color:'var(--muted)' }}>•</span>
                    <span>
                      {f.name}{f.price>0 && !semValores ? <span style={{ color:'var(--teal)', fontWeight:600 }}> — R$ {parseFloat(f.price).toFixed(2)}</span> : ''}{f.note ? <span style={{ color:'var(--muted)' }}>; {f.note}</span> : ''}
                    </span>
                  </div>
                ))}
              </div>
            ))}

            {/* Divisor só se houver achados */}
            {Object.keys(findingsByCat).length > 0 && (
              <div style={{ borderTop:'2px solid var(--line)', margin:'8px 0 14px', opacity:.5 }} />
            )}

            {/* Atendimento volante — clínica + chave de valores do laudo (p29) */}
            {wiz.volante && (
              <div style={{ border: '1.5px solid var(--line)', borderRadius: 10, padding: '10px 12px', marginBottom: 14, background: 'var(--bg)' }}>
                <div style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--ink)' }}>🏥 Atendimento volante</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{wiz.parceiraNome || 'Clínica parceira'}{wiz.parceiraEndereco ? ' · ' + wiz.parceiraEndereco : ''}</div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 12.5, color: 'var(--ink)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={wiz.laudoValores !== false} onChange={(e) => setW({ laudoValores: e.target.checked })} />
                  Incluir valores no laudo
                </label>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Padrão do volante: laudo SEM valores (o que a clínica recebe). Marque para gerar a versão com valores, para fechar com a clínica.</div>
              </div>
            )}

            {/* Anotações livres */}
            <textarea
              value={wiz.chartNotes}
              onChange={e => setW({ chartNotes: e.target.value })}
              placeholder="Observações adicionais, recomendações pós-procedimento…"
              className="vt-input"
              style={{ width:'100%', minHeight:120, resize:'vertical', fontSize:13, lineHeight:1.7, fontFamily:'inherit' }}
            />

            {/* Assinatura Digital */}
            <div style={{ marginTop: 14, borderTop: '1px solid var(--line)', paddingTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>Assinatura Digital</div>
              <canvas ref={sigRef} width={240} height={70}
                style={{ border: '1.5px solid var(--line)', borderRadius: 6, width: '100%', maxWidth: 240, cursor: 'crosshair', background: '#fff', touchAction: 'none', display: 'block' }}
                onMouseDown={startSign} onMouseMove={drawSign} onMouseUp={endSign} onMouseLeave={endSign}
                onTouchStart={startSign} onTouchMove={drawSign} onTouchEnd={endSign}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                <button onClick={clearSig} style={{ fontSize: 11, padding: '3px 10px', borderRadius: 8, border: '1px solid var(--line)', background: 'transparent', cursor: 'pointer', color: 'var(--muted)' }}>Limpar</button>
                {wiz.signatureData && <span style={{ fontSize: 11, color: 'var(--teal)', alignSelf: 'center' }}>✓ Capturada</span>}
              </div>
            </div>

            {/* Miniaturas de imagens */}
            {images.length > 0 && (
              <div style={{ marginTop:12 }}>
                <div style={{ fontSize:10, fontWeight:700, color:'var(--muted)', marginBottom:6, textTransform:'uppercase', letterSpacing:1 }}>{images.length} imagens</div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:5 }}>
                  {images.slice(0,12).map((img,i)=>(
                    <img key={i} src={img.url} alt={img.label} title={img.label}
                      style={{ width:44, height:44, objectFit:'cover', borderRadius:6, border:'1.5px solid var(--line)' }} />
                  ))}
                  {images.length>12 && <div style={{ width:44, height:44, borderRadius:6, background:'var(--line)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, color:'var(--muted)', fontWeight:700 }}>+{images.length-12}</div>}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Coluna direita: Prévia PDF multi-página ── */}
        <div className="vt-pdf-preview" style={{ flex: 1, overflowY: 'auto', background: '#c0c0c0', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
            <button onClick={printPDF}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 20, border: 'none', background: '#0e2c4d', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              🖨️ Imprimir / Salvar PDF
            </button>
          </div>

          {/* ════════════════════════════════════════
              FOLHA 1 — Paciente · Avaliação · Odontograma · Faturamento
              ════════════════════════════════════════ */}
          <div style={pageStyle}>
            <PdfHeader pageNum={1} />

            {/* Dados do Paciente */}
            <SecDiv label="Dados do Paciente" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px', marginBottom: 8 }}>
              {/* Esquerda: paciente */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 10px' }}>
                <PCell label="Paciente" value={wiz.patientName} />
                <PCell label="Espécie" value={wiz.species} />
                {wiz.breed && <PCell label="Raça" value={wiz.breed} />}
                {wiz.age   && <PCell label="Idade" value={wiz.age} />}
                {wiz.sex   && <PCell label="Sexo" value={wiz.sex} />}
                {wiz.color && <PCell label="Cor / Pelagem" value={wiz.color} />}
                {wiz.weight && <PCell label="Peso" value={wiz.weight + ' kg'} />}
                {wiz.height && <PCell label="Altura" value={wiz.height} />}
              </div>
              {/* Direita: tutor */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 10px', borderLeft: '1px solid #eee', paddingLeft: 12 }}>
                <SecDiv label="Responsável" />
                <PCell label="Nome" value={wiz.ownerName} span />
                {wiz.ownerPhone   && <PCell label="Telefone" value={wiz.ownerPhone} />}
                {wiz.ownerEmail   && <PCell label="E-mail" value={wiz.ownerEmail} />}
                {wiz.ownerAddress && <PCell label="Endereço" value={wiz.ownerAddress} span />}
              </div>
            </div>

            {/* Atendimento volante — clínica parceira (p29) */}
            {wiz.volante && (
              <>
                <SecDiv label="Atendimento Volante — Clínica Parceira" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 10px', marginBottom: 8 }}>
                  <PCell label="Clínica" value={wiz.parceiraNome} />
                  <PCell label="Endereço" value={wiz.parceiraEndereco} />
                </div>
              </>
            )}

            {/* Propriedade (equinos) */}
            {isHorse && (wiz.propertyName || wiz.propertyCity || wiz.propertyPhone) && (
              <>
                <SecDiv label="Propriedade / Haras" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '2px 10px', marginBottom: 8 }}>
                  {wiz.propertyName  && <PCell label="Nome da Propriedade" value={wiz.propertyName} />}
                  {wiz.propertyCity  && <PCell label="Cidade" value={wiz.propertyCity} />}
                  {wiz.propertyPhone && <PCell label="Telefone" value={wiz.propertyPhone} />}
                </div>
              </>
            )}

            {/* Passo 2 — Avaliação e Sedação */}
            <SecDiv label="Avaliação Clínica — Passo 2" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px', marginBottom: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 10px' }}>
                <PCell label="Veterinário Responsável" value={clinicVet + (clinicCrmv ? ' · ' + clinicCrmv : '')} span />
                <PCell label="Data do Exame" value={fmtDateBR(wiz.date)} />
                {wiz.condScore !== null && wiz.condScore !== undefined && <PCell label="Score Condição Dentária" value={`${wiz.condScore}/10`} />}
                {wiz.lastTreatment && <PCell label="Último Tratamento" value={wiz.lastTreatment} />}
                {wiz.initialInformation && <PCell label="Informações" value={wiz.initialInformation} span />}
                {wiz.clinicalNotes && <PCell label="Notas Clínicas" value={wiz.clinicalNotes} span />}
              </div>
              <div style={{ borderLeft: '1px solid #eee', paddingLeft: 12 }}>
                <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: .8, color: '#999', marginBottom: 4 }}>Sedação</div>
                {(() => {
                  const rows = (wiz.sedRows || []).filter(r => r && (r.tipo || r.tempo || r.quantidade));
                  if (!rows.length && !wiz.sedTipo) return <div style={{ fontSize: 10, color: '#aaa' }}>Não informada</div>;
                  return (
                    <div style={{ fontSize: 10, lineHeight: 1.7 }}>
                      {(wiz.sedVetConsultorio || wiz.sedVetNome) && (
                        <div style={{ marginBottom: 4 }}><b>Veterinário presente:</b> {[wiz.sedVetConsultorio, wiz.sedVetNome].filter(Boolean).join(' — ')}</div>
                      )}
                      {rows.length > 0 && (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
                          <thead>
                            <tr>
                              <th style={{ textAlign: 'left', borderBottom: '1px solid #ddd', padding: '2px 4px', color: '#888', fontSize: 9, textTransform: 'uppercase' }}>Horário</th>
                              <th style={{ textAlign: 'left', borderBottom: '1px solid #ddd', padding: '2px 4px', color: '#888', fontSize: 9, textTransform: 'uppercase' }}>Sedação</th>
                              <th style={{ textAlign: 'left', borderBottom: '1px solid #ddd', padding: '2px 4px', color: '#888', fontSize: 9, textTransform: 'uppercase' }}>Quantidade</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r, i) => (
                              <tr key={i}>
                                <td style={{ borderBottom: '1px solid #f0f0f0', padding: '2px 4px' }}>{r.tempo || '—'}</td>
                                <td style={{ borderBottom: '1px solid #f0f0f0', padding: '2px 4px' }}>{r.tipo || '—'}</td>
                                <td style={{ borderBottom: '1px solid #f0f0f0', padding: '2px 4px' }}>{r.quantidade || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {!rows.length && wiz.sedTipo && <div><b>Tipo:</b> {wiz.sedTipo}</div>}
                      {wiz.sedVia  && <div><b>Via:</b> {wiz.sedVia}</div>}
                      {wiz.sedDose && <div><b>Dose:</b> {wiz.sedDose}</div>}
                      {wiz.sedObs  && <div style={{ color: '#777', fontStyle: 'italic', marginTop: 3 }}>{wiz.sedObs}</div>}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Exame de oclusão real registrado no Passo 3 (Pré e Pós) */}
            {preExam5 && <ExamRow5 title="Avaliação Pré-Atendimento" exam={preExam5} />}

            {/* Passo 3 — Gráfico Odontológico */}
            <SecDiv label="Gráfico Odontológico" />
            {chartImg
              ? <img src={chartImg} alt="Gráfico odontológico" style={{ width:'100%', maxHeight:220, objectFit:'contain', border:'1px solid #eee', borderRadius:4, marginBottom:8 }} />
              : <div style={{ border:'1px dashed #ccc', borderRadius:4, padding:'14px 12px', marginBottom:8, background:'#f9f9f9', textAlign:'center', color:'#bbb', fontSize:11, minHeight:80 }}>
                  [ Gráfico será incluído automaticamente ao passar pelo Passo 3 ]
                </div>
            }

            {postExam5 && <ExamRow5 title="Avaliação Pós-Atendimento" exam={postExam5} />}

            {/* Faturamento e Próximo Retorno — sempre visível (no laudo
                volante sem valores, o bloco financeiro some — p29) */}
            <SecDiv label={semValores ? 'Próximo Retorno' : 'Faturamento e Próximo Retorno'} />
            {(() => {
              const findingsTotal = Object.values(wiz.findings||{}).filter(f=>f.checked).reduce((s,f)=>s+(parseFloat(f.price)||0),0);
              /* Mesma conta do Passo 6 (vtWizBaseCobranca, p62):
                 digitado > tratamentos > valor da consulta da
                 espécie; imposto sobre o subtotal. */
              const treatCharge = vtWizBaseCobranca(wiz).total;
              const callout = Number(wiz.callout) || 0;
              const tax = Number(wiz.taxRate) || 0;
              const subtotal = treatCharge + callout;
              const taxAmt = subtotal * tax / 100;
              const total = subtotal + taxAmt;
              return (
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 20px', marginBottom:8 }}>
                  {semValores ? (
                    <div style={{ fontSize:10, color:'#888', fontStyle:'italic' }}>Valores omitidos deste laudo (atendimento volante).</div>
                  ) : (
                  <div style={{ fontSize:10 }}>
                    {treatCharge > 0 && <div style={{ marginBottom:3 }}><b>Tratamentos:</b> R$ {treatCharge.toFixed(2)}</div>}
                    {callout > 0 && <div style={{ marginBottom:3 }}><b>Chamada / Visita:</b> R$ {callout.toFixed(2)}</div>}
                    {taxAmt > 0 && <div style={{ marginBottom:3 }}><b>Imposto ({tax}%):</b> R$ {taxAmt.toFixed(2)}</div>}
                    {(treatCharge > 0 || callout > 0) && (
                      <div style={{ borderTop:'1px solid #eee', paddingTop:4, marginTop:4, fontWeight:700, fontSize:12 }}>
                        Total: R$ {total.toFixed(2)}
                      </div>
                    )}
                    {!(treatCharge > 0 || callout > 0) && <div style={{ color:'#aaa', fontStyle:'italic' }}>A preencher no Passo 6.</div>}
                    {wiz.paid && <div style={{ color:'#14a8a0', fontWeight:700, marginTop:4 }}>✔ PAGO — {wiz.paidType}</div>}
                    {wiz.refNum && <div style={{ color:'#888', fontSize:9 }}>Ref: {wiz.refNum}</div>}
                  </div>
                  )}
                  <div style={{ borderLeft:'1px solid #eee', paddingLeft:12, fontSize:10 }}>
                    <div style={{ fontSize:9, fontWeight:700, textTransform:'uppercase', letterSpacing:.8, color:'#999', marginBottom:4 }}>Próximo Retorno</div>
                    <div style={{ fontSize:14, fontWeight:700, color:'#16395f' }}>{CB_SLOTS_LOCAL[wiz.callbackDays] || 'Nenhum'}</div>
                    {wiz.callbackObs && <div style={{ fontSize:10, color:'#777', marginTop:4 }}>{wiz.callbackObs}</div>}
                  </div>
                </div>
              );
            })()}

            <PdfFooter />
          </div>

          {/* ════════════════════════════════════════
              FOLHA 2 — Achados (esq.) · Anotações (dir.)
              ════════════════════════════════════════ */}
          <div style={pageStyle}>
            <PdfHeader pageNum={2} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr', gap: '0 20px', flex: 1 }}>

              {/* Esquerda: Achados/Anomalias */}
              <div>
                <SecDiv label="Achados e Tratamentos" />
                {checkedAnomalias.length === 0
                  ? <div style={{ fontSize: 10, color: '#aaa', fontStyle: 'italic' }}>Nenhum achado registrado.</div>
                  : (
                    <ul style={{ margin: 0, paddingLeft: 14, fontSize: 10, lineHeight: 2 }}>
                      {checkedAnomalias.map(([f, v]) => (
                        <li key={f}>
                          <b>{f}</b>
                          {v.note ? <span style={{ color: '#555' }}>: {v.note}</span> : ''}
                        </li>
                      ))}
                    </ul>
                  )
                }
                {wiz.anomaliasObs && (
                  <div style={{ marginTop: 10, padding: '6px 10px', background: '#f9f9f9', border: '1px solid #eee', borderRadius: 4, fontSize: 10, color: '#555', fontStyle: 'italic' }}>
                    {wiz.anomaliasObs}
                  </div>
                )}
              </div>

              {/* Divisor */}
              <div style={{ background: '#ddd' }} />

              {/* Direita: Anotações */}
              <div>
                <SecDiv label="Anotações" />
                {wiz.chartNotes
                  ? <div style={{ fontSize: 10, lineHeight: 1.9, whiteSpace: 'pre-wrap', color: '#222' }}>{wiz.chartNotes}</div>
                  : <div style={{ fontSize: 10, color: '#aaa', fontStyle: 'italic' }}>Nenhuma anotação registrada.</div>
                }
              </div>
            </div>
            {/* Assinatura no PDF */}
            {wiz.signatureData && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}>
                <div style={{ textAlign: 'center', width: 200 }}>
                  <img src={wiz.signatureData} alt="Assinatura" style={{ height: 50, maxWidth: 200, objectFit: 'contain' }} />
                  <div style={{ borderTop: '1px solid #333', paddingTop: 4, marginTop: 4, fontSize: 9, color: '#555' }}>
                    {clinicVet}{clinicCrmv ? ` · ${clinicCrmv}` : ''}
                  </div>
                </div>
              </div>
            )}
            <PdfFooter />
          </div>

          {/* ════════════════════════════════════════
              FOLHAS 3+ — Imagens por categoria
              ════════════════════════════════════════ */}
          {imgsByGroup.map((grp, gIdx) => (
            <div key={gIdx} style={pageStyle}>
              <PdfHeader pageNum={3 + gIdx} />
              <SecDiv label={grp.groupLabel} />
              {grp.cats.map((cat) => (
                <div key={cat.catId} style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#16395f', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, paddingBottom: 4, borderBottom: '1px solid #eee' }}>
                    {cat.catLabel}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                    {cat.imgs.map((img, iIdx) => (
                      <div key={iIdx} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ position: 'relative', background: '#000', borderRadius: 6, overflow: 'hidden' }}>
                          <img src={img.url} alt={img.label}
                            style={{ width: '100%', height: 130, objectFit: 'contain', display: 'block' }} />
                          {/* Marcadores sobre a imagem */}
                          {(img.markers || []).map((m, mIdx) => (
                            <div key={mIdx} style={{
                              position: 'absolute', left: m.x + '%', top: m.y + '%',
                              transform: 'translate(-50%, -50%)',
                              width: 18, height: 18, borderRadius: '50%',
                              background: '#e74c3c', color: '#fff',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 9, fontWeight: 900, border: '1.5px solid #fff',
                              boxShadow: '0 1px 3px rgba(0,0,0,.5)'
                            }}>{m.letter}</div>
                          ))}
                        </div>
                        {img.description && <div style={{ fontSize: 9, color: '#444', lineHeight: 1.5, marginTop: 3 }}>{img.description}</div>}
                        {(img.markers || []).length > 0 && (
                          <div style={{ fontSize: 9 }}>
                            {img.markers.map((m, mIdx) => (
                              <div key={mIdx} style={{ display: 'flex', gap: 4, lineHeight: 1.6 }}>
                                <span style={{ fontWeight: 900, color: '#e74c3c', flexShrink: 0 }}>{m.letter}.</span>
                                <span style={{ color: '#555' }}>{m.note || '—'}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <PdfFooter />
            </div>
          ))}

          {/* Mensagem quando não há imagens */}
          {images.length === 0 && (
            <div style={{ ...pageStyle, minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 10, color: '#bbb' }}>
              <div style={{ fontSize: 32 }}>📷</div>
              <div style={{ fontSize: 12 }}>As páginas de imagens aparecerão aqui conforme você adiciona fotos pelo botão <b>📷 Adicionar</b> no topo</div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ─── PASSO 6: Cobrança & Notificações ────────────────────── */
  const CB_SLOTS = ['Nenhum', '1 Semana', '2 Meses', '3 Meses', '6 Meses', '9 Meses', '1 Ano', '18 Meses', '24 Meses'];

  function Step6Faturamento({ wiz, setW, onSave, onClose, onPrev, onPreview }) {
    const baseCob = vtWizBaseCobranca(wiz);
    const findingsTotal = baseCob.findingsTotal;
    /* Treatment Charges (p62, achado 3): digitado > tratamentos do
       passo 4 > valor da consulta configurado p/ a espécie. */
    const treatCharge = baseCob.total;
    const callout     = Number(wiz.callout) || 0;
    const tax         = Number(wiz.taxRate) || 0;
    const subtotal    = treatCharge + callout;
    const taxAmt      = subtotal * tax / 100;
    const total       = subtotal + taxAmt;
    const sliderIdx   = typeof wiz.callbackDays === 'number' ? wiz.callbackDays : 0;

    const MoneyField = ({ label, desc, fieldKey, placeholder }) => (
      <div style={{ display: 'flex', alignItems: 'center', padding: '20px 28px', borderBottom: '1px solid var(--line)', gap: 16, background: 'var(--bg)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginBottom: 3 }}>{label}</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.4 }}>{desc}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <span style={{ fontSize: 18, color: 'var(--muted)', fontWeight: 300 }}>R$</span>
          <div style={{ background: '#fff', border: '1.5px solid var(--line)', borderRadius: 40, padding: '9px 18px', boxShadow: '0 2px 8px rgba(0,0,0,.07)', minWidth: 130 }}>
            <input type="number" min="0" step="0.01"
              placeholder={placeholder !== undefined ? String(placeholder) : '0.00'}
              value={wiz[fieldKey] !== undefined ? wiz[fieldKey] : ''}
              onChange={e => setW({ [fieldKey]: e.target.value })}
              style={{ border: 'none', outline: 'none', width: '100%', fontSize: 20, textAlign: 'right', background: 'transparent', fontFamily: 'inherit' }} />
          </div>
          <button onClick={() => setW({ [fieldKey]: '' })} title="Restaurar"
            style={{ width: 36, height: 36, borderRadius: '50%', border: '1.5px solid var(--line)', background: 'transparent', cursor: 'pointer', fontSize: 18, color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, lineHeight: 1 }}>↺</button>
        </div>
      </div>
    );

    return (
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* ── coluna esquerda ── */}
        <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg)' }}>

          <MoneyField
            label="Cobranças de Tratamento"
            desc={baseCob.origem === 'consulta' ? `Valor da consulta odontológica configurado para esta espécie (R$ ${treatCharge.toFixed(2)}). Digite para substituir.` : findingsTotal > 0 ? `Total dos tratamentos registrados (R$ ${findingsTotal.toFixed(2)}). Digite para substituir.` : 'Total dos tratamentos registrados. Digite um valor para substituir.'}
            fieldKey="charges"
            placeholder={treatCharge > 0 ? treatCharge.toFixed(2) : '0.00'} />

          <MoneyField
            label="Chamada / Visita"
            desc="Se taxa padrão estiver definida, será exibida. Digite para substituir."
            fieldKey="callout"
            placeholder="0.00" />

          {/* Tax row */}
          <div style={{ display: 'flex', alignItems: 'center', padding: '20px 28px', borderBottom: '1px solid var(--line)', gap: 16, background: 'var(--bg)' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginBottom: 3 }}>Imposto</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Percentual sobre o subtotal. Digite para substituir.</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              <div style={{ background: '#fff', border: '1.5px solid var(--line)', borderRadius: 40, padding: '9px 14px', boxShadow: '0 2px 8px rgba(0,0,0,.07)', display: 'flex', alignItems: 'center', gap: 4, minWidth: 100 }}>
                <input type="number" min="0" max="100" step="0.1" placeholder="0" value={wiz.taxRate}
                  onChange={e => setW({ taxRate: e.target.value })}
                  style={{ border: 'none', outline: 'none', width: 52, fontSize: 20, textAlign: 'right', background: 'transparent', fontFamily: 'inherit' }} />
                <span style={{ fontSize: 18, color: 'var(--muted)', fontWeight: 300 }}>%</span>
              </div>
              <span style={{ fontSize: 18, color: 'var(--muted)', fontWeight: 300 }}>R$</span>
              <span style={{ fontSize: 20, minWidth: 80, textAlign: 'right', color: 'var(--ink)' }}>{taxAmt.toFixed(2)}</span>
            </div>
          </div>

          {/* Total box */}
          <div style={{ margin: '0', background: '#b8c4d0', padding: '22px 28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17, color: '#1a2e42', marginBottom: 4 }}>Total</div>
                <div style={{ fontSize: 11.5, color: '#3a506a', maxWidth: 320, lineHeight: 1.4 }}>Total cobrança ao cliente. Imposto será adicionado automaticamente se selecionado.</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <span style={{ fontSize: 20, color: '#3a506a', fontWeight: 300 }}>R$</span>
                <span style={{ fontWeight: 800, fontSize: 28, color: '#1a2e42' }}>{total.toFixed(2)}</span>
              </div>
            </div>
            {/* Paid row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: 15, color: '#1a2e42' }}>Pago?</span>
              <button onClick={() => setW({ paid: !wiz.paid, refNum: !wiz.paid ? Date.now().toString().slice(-11) : '' })}
                style={{ width: 38, height: 38, borderRadius: '50%', border: '2.5px solid rgba(255,255,255,.9)', background: wiz.paid ? '#fff' : 'rgba(255,255,255,.3)',
                  cursor: 'pointer', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: wiz.paid ? '#16a085' : 'transparent', fontWeight: 700, boxShadow: '0 2px 6px rgba(0,0,0,.15)', flexShrink: 0 }}>✓</button>
              {PAID_TYPES.map(t => (
                <button key={t} onClick={() => setW({ paidType: t })}
                  style={{ padding: '7px 18px', borderRadius: 24, border: '2px solid rgba(255,255,255,.8)',
                    background: wiz.paidType === t ? '#fff' : 'rgba(255,255,255,.25)',
                    color: wiz.paidType === t ? '#1a2e42' : '#1a2e42',
                    cursor: 'pointer', fontSize: 13, fontWeight: wiz.paidType === t ? 700 : 500 }}>{t}</button>
              ))}
            </div>
          </div>

          {/* Callback slider */}
          <div style={{ padding: '22px 28px', background: 'var(--bg)' }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginBottom: 18 }}>Notificação de Retorno</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              {CB_SLOTS.map((l, i) => (
                <span key={i} style={{ fontSize: 9.5, color: i === sliderIdx ? 'var(--teal)' : 'var(--muted)',
                  fontWeight: i === sliderIdx ? 700 : 400, flex: 1, textAlign: 'center',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l}</span>
              ))}
            </div>
            <input type="range" min="0" max={CB_SLOTS.length - 1} step="1" value={sliderIdx}
              onChange={e => setW({ callbackDays: Number(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--teal)', cursor: 'pointer', height: 6 }} />
            <input className="vt-input" placeholder="Ex: retornar para avaliação de cicatrização"
              value={wiz.callbackObs} maxLength={120} onChange={e => setW({ callbackObs: e.target.value })}
              style={{ marginTop: 16, fontSize: 13 }} />
          </div>
        </div>

        {/* ── sidebar direita escura ── */}
        <div style={{ width: 200, flexShrink: 0, background: '#2c3e50', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
          {[
            {
              label: 'Preview do Exame',
              icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,
              action: onPreview,
            },
            {
              label: 'Agendar Retorno',
              icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
              action: () => { window._vtSetActive && window._vtSetActive('agenda'); onClose && onClose(); },
            },
            {
              label: 'Salvar Exame',
              icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
              action: onSave,
            },
            {
              label: 'Enviar',
              icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
              action: () => window.vtToast && window.vtToast('Função de envio em breve.', 'ok'),
            },
            {
              label: 'Imprimir',
              icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>,
              action: () => { onPreview(); setTimeout(printPDF, 400); },
            },
          ].map((item, i) => (
            <button key={i} onClick={item.action}
              style={{ padding: '22px 12px', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(255,255,255,.08)',
                color: '#ecf0f1', cursor: 'pointer', textAlign: 'center', fontSize: 14, fontWeight: 500,
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
                transition: 'background .15s' }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,.07)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              {item.icon}
              {item.label}
            </button>
          ))}
          <div style={{ flex: 1 }} />
          <button onClick={onPrev}
            style={{ padding: '16px 12px', background: 'transparent', border: 'none', borderTop: '1px solid rgba(255,255,255,.08)',
              color: 'rgba(255,255,255,.45)', cursor: 'pointer', fontSize: 13, textAlign: 'center' }}>
            ← Voltar
          </button>
        </div>
      </div>
    );
  }

  /* ─── Componente Principal ────────────────────────────────── */
  const WIZ_DEFAULTS = {
    patientId: null, patientName: '', ownerName: '', species: 'Cão',
    breed: '', age: '', sex: '', color: '', weight: '', height: '',
    ownerPhone: '', ownerEmail: '', ownerAddress: '',
    propertyName: '', propertyCity: '', propertyPhone: '',
    condScore: 5, lastTreatment: '', clinicalNotes: '', initialInformation: '',
    sedVet: '', sedTipo: '', sedDose: '', sedVia: '', sedObs: '',
    sedAtiva: false, sedVetConsultorio: '', sedVetNome: '',
    sedRows: [{ tempo: '', tipo: '', quantidade: '' }, { tempo: '', tipo: '', quantidade: '' }, { tempo: '', tipo: '', quantidade: '' }, { tempo: '', tipo: '', quantidade: '' }],
    anomalias: {}, anomaliasObs: '', chartNotes: '', chartImage: '', equiChart: {},
    findings: {}, signatureData: '', examNum: null, examId: null,
    charges: '', callout: '', taxRate: '', paid: false, paidType: 'Dinheiro', refNum: '',
    callbackDays: 0, callbackObs: '', images: [],
    /* p29 — atendimento volante: marcação, clínica vinculada e a
       escolha de valores do laudo (true = comportamento atual). */
    volante: false, parceiraId: '', parceiraNome: '', parceiraEndereco: '', laudoValores: true,
  };

  function patientSeed(patientId) {
    if (!patientId || !window.VtStore) return {};
    const d = window.VtStore.getData() || {};
    const p = (d.patients || []).find(item => item.id === patientId);
    if (!p) return {};
    const ow = (d.owners || []).find(item => item.name === p.owner) || {};
    const s = (p.species || '').toLowerCase();
    const species = /cavalo|equi|égua|egua|potr|muar/.test(s) ? 'Equino' : /gato|felin/.test(s) ? 'Gato' : 'Cão';
    const address = ow.address ? [ow.address.street, ow.address.num, ow.address.city, ow.address.state].filter(Boolean).join(', ') : (ow.city || '');
    return {
      patientId: p.id, patientName: p.name || '', ownerName: p.owner || '', species,
      breed: p.breed || '', age: (window.vtAgeText ? window.vtAgeText(p) : '') || p.age || p.idade || '', sex: p.sex || '', color: p.color || '', weight: p.weight || '',
      ownerPhone: p.volante ? (p.volanteTutorTelefone || '') : (ow.phone || ow.whats || ''), ownerEmail: ow.email || '',
      ownerAddress: p.volante ? (p.parceiraEndereco || address) : address,
      /* p39 — o seed (abertura pelo atendimento/ficha) NÃO restaurava a
         identidade volante: wiz.volante nascia false, o exame salvo
         perdia a marcação (a ponte p30 do A Receber era pulada e o
         selo do histórico sumia) e, se o passo 1 fosse reconfirmado
         como volante, confirmarVolante criava um paciente NOVO com
         outro id — o exame ia para a chave do registro duplicado e a
         ficha do registro original lia uma chave vazia. Espelha o
         select() do passo 1, que já restaurava a marcação. */
      volante: !!p.volante,
      parceiraId: p.parceiraId || '', parceiraNome: p.parceiraNome || '', parceiraEndereco: p.parceiraEndereco || '',
      laudoValores: p.volante ? false : true,
    };
  }

  function OdontogramaWizard({ onClose, initialData, examId, initialPatientId }) {
    /* p62 — "salvo" agora é a assinatura do conteúdo no último
       salvamento (savedSigRef), não um booleano; wizRef dá ao
       ouvinte de mensagens do gráfico acesso ao estado atual. */
    const savedSigRef = useRef(null);
    const wizRef = useRef(null);
    const today = new Date().toISOString().slice(0, 10);
    const [step, setStep] = useState(initialData ? 5 : initialPatientId ? 2 : 1);
    const [date, setDate] = useState(initialData ? (initialData.date || today) : today);
    const [showImgModal, setShowImgModal] = useState(false);
    const [wiz, setWizRaw] = useState(() => {
      /* p39 — reabrir um exame salvo: o entry NÃO guarda patientId
         (ele vive só na chave), então o estado nascia com
         patientId=null: salvar de novo era bloqueado ('Selecione um
         paciente') e a leitura do histórico do passo 5 voltava vazia.
         A identidade vem do initialPatientId (quem chamou sabe de
         qual paciente é o exame) e do seed do registro — inclusive a
         marcação volante, para a ponte p30 reconciliar no re-save. */
      if (initialData) {
        const base = { ...WIZ_DEFAULTS, ...patientSeed(initialPatientId), ...initialData, examId: examId || initialData.id || null, patientId: initialPatientId || initialData.patientId || null };
        /* p77 — o exame gravado não guarda mais o chartSnapshot
           dentro do equiChart (é a mesma imagem do chartImage,
           duplicada): a reabertura reidrata o snapshot a partir
           do chartImage, e os consumidores do estado (passos 3
           e 5) leem exatamente como antes. */
        if (base.equiChart && !base.equiChart.chartSnapshot && base.chartImage) base.equiChart = { ...base.equiChart, chartSnapshot: base.chartImage };
        return base;
      }
      return { ...WIZ_DEFAULTS, ...patientSeed(initialPatientId) };
    });
    const setW = (patch) => setWizRaw(p => ({ ...p, ...patch }));
    const wizWithDate = { ...wiz, date };
    wizRef.current = wizWithDate;

    /* p30 — reabrir um exame volante já salvo reconcilia o
       lançamento a receber dele: exames salvos antes da ponte
       (o primeiro uso real) ganham o recebimento ao abrir, sem
       refazer nada. Idempotente — abrir de novo não duplica. */
    useEffect(() => {
      if (initialData && initialData.volante) vtVolanteReceberAplicar(initialPatientId || wiz.patientId, initialData);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const captureStep3 = async () => {
      const equiFrame = document.querySelector('iframe[data-equi-chart="true"]');
      if (equiFrame && equiFrame.contentWindow) {
        const equiChart = equiFrame.contentWindow.vtEquiChartSnapshot
          ? equiFrame.contentWindow.vtEquiChartSnapshot() : (wiz.equiChart || {});
        setW({ equiChart });
        try {
          const url = equiFrame.contentWindow.vtEquiChartCapture
            ? await equiFrame.contentWindow.vtEquiChartCapture()
            : null;
          /* p78 — o estado guarda a PRÉVIA (JPEG ≤880px): é ela
             que o persistExam grava no registro. A imagem cheia
             só existiu no instante da captura. */
          if (url) { setW({ chartImage: await vtOdontoPreviewDe(url) }); return; }
          throw new Error('Captura indisponível');
        } catch (e) {
          /* Reserva: a imagem gerada ao salvar dentro do próprio gráfico
             (chartSnapshot) e, em último caso, a imagem já capturada antes —
             a prévia nunca perde o gráfico por uma captura falhar. */
          if (equiChart && equiChart.chartSnapshot) { setW({ chartImage: await vtOdontoPreviewDe(equiChart.chartSnapshot) }); return; }
          console.warn('[VetTooth] Não foi possível capturar o odontograma.', e);
          if (!wiz.chartImage) window.vtToast && window.vtToast('Edições preservadas, mas a imagem da prévia falhou. Volte ao odontograma e tente novamente.', 'err');
          return;
        }
      }
      const svg = document.querySelector('.odm-svg, [class*="odm-wrap"] svg, .odm-chart svg');
      if (!svg) return;
      try {
        const clone = svg.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const s = new XMLSerializer().serializeToString(clone);
        const url = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(s)));
        setW({ chartImage: url });
      } catch(e) {}
    };

    const goNext = async () => { if (step === 3) await captureStep3(); setStep(s => Math.min(s + 1, 6)); };
    const goPrev = async () => { if (step === 3) await captureStep3(); setStep(s => Math.max(s - 1, 1)); };
    const goStep = async (n) => { if (n !== 3 && step === 3) await captureStep3(); if (n === 1 || wiz.patientId) setStep(n); };

    /* p62 (achado 1 do E2E 20/12) — persistência ÚNICA do exame: a
       mesma gravação que o passo Faturamento sempre usou, agora
       chamada também pelo botão "Adicionar/Salvar" do gráfico.
       Recebe o estado a gravar, devolve o entry salvo (ou null:
       sem paciente / armazenamento cheio) e NÃO fecha o wizard —
       quem chama decide (o Faturamento fecha; o gráfico, não). */
    const persistExam = (state, opts) => {
      const w = state || wizWithDate;
      /* p81 — opts.finalizar: concluir pelo passo Faturamento
         (saveExam) FINALIZA o exame (vira documento PDF na ficha);
         salvar pelo gráfico (Adicionar/Salvar) nunca finaliza. */
      const finalizar = !!(opts && opts.finalizar);
      if (!w.patientId) { window.vtToast && window.vtToast('Selecione um paciente antes de salvar.', 'err'); return null; }
      const odontoCfg = window.vtOdontoCfg ? window.vtOdontoCfg() : {};
      const examNum = w.examNum || odontoCfg.odonto_num_next || odontoCfg.odonto_num_start || 1;
      const checkedFlags = Object.entries(w.anomalias).filter(([, v]) => v.checked).map(([k, v]) => ({ flag: k, note: v.note }));
      const findingsTotal = Object.values(w.findings||{}).filter(f=>f.checked).reduce((s,f)=>s+(parseFloat(f.price)||0),0);
      const treatments = Object.entries(w.findings||{}).filter(([,v])=>v.checked).map(([k,v]) => {
        const [cat, id] = k.split(':');
        const dxCfg = window.vtOdontoDxCfg ? window.vtOdontoDxCfg() : {};
        const isHorse = /equi|caval/i.test(w.species||''); const isGato = /gato|felin/i.test(w.species||'');
        const spKey = isHorse?'equino':isGato?'gatos':'caes';
        const item = ((dxCfg[spKey]||{})[cat]||[]).find(i=>i.id===id);
        return { name: item?item.name:id, price: v.price||0, note: v.note||'' };
      });
      const entry = {
        id: w.examId || ('WZ-' + Date.now().toString(36)),
        examNum,
        date: w.date,
        vet: w.sedVetNome || (window.vtCurrentVet ? window.vtCurrentVet() : 'Equipe'),
        species: w.species,
        patientName: w.patientName,
        ownerName: w.ownerName,
        ownerPhone: w.ownerPhone, ownerEmail: w.ownerEmail, ownerAddress: w.ownerAddress,
        breed: w.breed, age: w.age, sex: w.sex, color: w.color, weight: w.weight,
        condScore: w.condScore,
        lastTreatment: w.lastTreatment,
        clinicalNotes: w.clinicalNotes,
        initialInformation: w.initialInformation || '',
        sedacao: { vet: w.sedVet, tipo: w.sedTipo, dose: w.sedDose, via: w.sedVia, obs: w.sedObs, consultorio: w.sedVetConsultorio, rows: w.sedRows },
        anomalias: checkedFlags,
        findings: w.findings,
        treatments,
        findingsTotal,
        anomaliasObs: w.anomaliasObs,
        chartNotes: w.chartNotes,
        chartImage: w.chartImage,
        /* p77 — sem a cópia duplicada da imagem dentro do
           equiChart (chartSnapshot): a imagem mora uma vez só,
           no chartImage acima. Ver vtOdontoEqParaGravar. */
        equiChart: vtOdontoEqParaGravar(w.equiChart),
        signatureData: w.signatureData || '',
        images: w.images || [],
        billing: { charges: w.charges, callout: w.callout, taxRate: w.taxRate, paid: w.paid, paidType: w.paidType, refNum: w.refNum },
        callback: { period: CB_SLOTS[w.callbackDays] || 'Nenhum', obs: w.callbackObs },
        sedAtiva: w.sedAtiva, sedVetConsultorio: w.sedVetConsultorio, sedVetNome: w.sedVetNome, sedRows: w.sedRows,
        callbackDays: w.callbackDays, callbackObs: w.callbackObs,
        charges: w.charges, callout: w.callout, taxRate: w.taxRate, paid: w.paid, paidType: w.paidType, refNum: w.refNum,
        anomaliasObs: w.anomaliasObs,
        /* p39 — o exame carrega o id real do paciente (a chave
           continua sendo a fonte; o campo facilita a recuperação
           de órfãos e a conferência do vínculo). */
        patientId: w.patientId,
        /* p43 — carimbo da CONTA logada que salvou o exame (NÃO é o
           ownerEmail do entry, que é o e-mail do tutor): a varredura
           de órfãos só mostra exame carimbado para a própria conta. */
        accountEmail: vtOdontoContaEmail(),
        /* p29 — identidade do volante gravada no exame: reabrir o
           laudo restaura a clínica e a escolha de valores. */
        volante: !!w.volante,
        parceiraId: w.parceiraId || '', parceiraNome: w.parceiraNome || '', parceiraEndereco: w.parceiraEndereco || '',
        laudoValores: w.laudoValores !== false,
        source: 'wizard',
      };
      /* p62 (achado 3) — sem valor digitado e sem tratamentos do
         passo 4, o exame grava o valor HERDADO da consulta
         configurada para a espécie: o total do exame salvo nunca
         nasce R$ 0,00 havendo preço configurado, e o valor fica
         congelado no registro (não muda se o Catálogo mudar). */
      if (entry.charges === '' || entry.charges === undefined || entry.charges === null) {
        const baseCob = vtWizBaseCobranca(w);
        if (baseCob.origem === 'consulta') { entry.charges = baseCob.total; entry.billing = { ...entry.billing, charges: baseCob.total }; }
      }
      /* p77 — a lista de partida é a da FONTE ÚNICA
         (vtOdontoReadHist: workspace + legado não migrado) e a
         gravação é a da fonte única (vtOdontoWriteHist: workspace
         sincronizado; a chave legada deste paciente é aposentada
         ao gravar). */
      const hist = vtOdontoReadHist(w.patientId);
      /* p81 — carimbo de FINALIZADO (o exame vira documento):
         - finalizar (passo Faturamento): finalizado=true,
           finalizadoEm=agora, pdfVersao = versão anterior + 1
           (re-finalizar REGENERA o documento do MESMO exame —
           o histórico não duplica, a versão sobe);
         - salvar (gráfico) um exame aberto pelo EDITAR a partir
           de um finalizado (initialData.finalizado): o exame
           volta a RASCUNHO (finalizado=false,
           editadoAposFinalizar=true) — o documento só renasce
           na próxima finalização;
         - qualquer outro salvamento preserva o estado anterior.
         O PDF em si NÃO é gravado: ele é gerado sob demanda do
         payload (vtOdontoGerarPdf) — o custo de armazenamento
         do carimbo é < 60 caracteres por exame (a p78 pôs o
         workspace de dieta; um blob de PDF por exame o
         re-inflaria em ~150–200 mil caracteres). */
      const prevEntry = w.examId ? hist.find(h => h.id === w.examId) : null;
      if (finalizar) {
        entry.finalizado = true;
        entry.finalizadoEm = new Date().toISOString();
        entry.pdfVersao = ((prevEntry && prevEntry.pdfVersao) || 0) + 1;
      } else if (prevEntry && prevEntry.finalizado && initialData && initialData.finalizado) {
        entry.finalizado = false;
        entry.pdfVersao = prevEntry.pdfVersao || 0;
        if (prevEntry.finalizadoEm) entry.finalizadoEm = prevEntry.finalizadoEm;
        entry.editadoAposFinalizar = true;
      } else if (prevEntry) {
        entry.finalizado = !!prevEntry.finalizado;
        entry.pdfVersao = prevEntry.pdfVersao || 0;
        if (prevEntry.finalizadoEm) entry.finalizadoEm = prevEntry.finalizadoEm;
        if (prevEntry.editadoAposFinalizar && !entry.finalizado) entry.editadoAposFinalizar = true;
      }
      if (w.examId) {
        const idx = hist.findIndex(h => h.id === w.examId);
        if (idx >= 0) hist[idx] = entry; else hist.unshift(entry);
      } else {
        hist.unshift(entry);
        if (window.vtSaveOdontoCfg) {
          window.vtSaveOdontoCfg({ ...odontoCfg, odonto_num_next: examNum + 1 });
        }
      }
      /* p39 — gravação protegida: se NENHUMA fonte gravar (cota),
         o exame NÃO foi salvo — avisar e NÃO fechar, em vez de
         confirmar um salvamento que não aconteceu. */
      if (!vtOdontoWriteHist(w.patientId, hist)) { window.vtToast && window.vtToast('Não foi possível salvar o exame neste aparelho (armazenamento cheio). O exame continua aberto — nada foi fechado.', 'err'); return null; }
      savedSigRef.current = vtWizSignature(w);
      /* p30 — ponte volante: o valor do exame volante vira Contas a
         Receber com a clínica parceira como pagadora (idempotente
         por exame; ver vtVolanteReceberSync). */
      if (entry.volante) vtVolanteReceberAplicar(w.patientId, entry);
      window.dispatchEvent(new CustomEvent('vt-odonto-saved', { detail: { patientId: w.patientId } }));
      window.vtToast && window.vtToast(finalizar ? 'Exame finalizado! O documento PDF está na ficha do paciente, na aba Odontogramas.' : 'Exame salvo com sucesso!', 'ok');
      return entry;
    };


    /* Salvar do passo Faturamento (comportamento de sempre):
       grava e fecha. p81 — é ESTE o ato de finalizar: o exame
       passa a existir como documento PDF na ficha (ver o carimbo
       em persistExam). */
    const saveExam = () => {
      const entry = persistExam(wizWithDate, { finalizar: true });
      if (entry) { onClose && onClose(); }
    };

    /* p62 (achado 1) — salvar A PEDIDO DO GRÁFICO: o botão
       "Adicionar/Salvar" do passo 3 (iframe do EquiChart) avisa por
       postMessage e o exame é gravado AQUI, pela mesma persistExam
       do Faturamento — entra no histórico do paciente na hora, SEM
       fechar o wizard. O gráfico mais recente vem na própria
       mensagem (com o snapshot); sem ele, é puxado do iframe pelo
       mesmo caminho do captureStep3. examId/examNum voltam ao
       estado: salvar de novo (aqui ou no Faturamento) ATUALIZA o
       mesmo exame — nunca duplica. */
    const saveExamFromChart = async (payload) => {
      const base = wizRef.current || wizWithDate;
      let state = { ...base };
      if (payload && typeof payload === 'object') {
        state = { ...state, equiChart: payload, chartImage: payload.chartSnapshot || state.chartImage };
      } else {
        const frame = document.querySelector('iframe[data-equi-chart="true"]');
        if (frame && frame.contentWindow) {
          let snap = null;
          try { snap = frame.contentWindow.vtEquiChartSnapshot ? frame.contentWindow.vtEquiChartSnapshot() : null; } catch (e) { snap = null; }
          if (snap) state = { ...state, equiChart: snap };
          try {
            const url = frame.contentWindow.vtEquiChartCapture ? await frame.contentWindow.vtEquiChartCapture() : null;
            if (url) state = { ...state, chartImage: url };
            else if (snap && snap.chartSnapshot) state = { ...state, chartImage: snap.chartSnapshot };
          } catch (e) {
            if (snap && snap.chartSnapshot) state = { ...state, chartImage: snap.chartSnapshot };
          }
        }
      }
      /* p78 — qualquer imagem que chegue ao estado por este
         caminho vira PRÉVIA antes de o persistExam gravar: o
         payload do gráfico traz o chartSnapshot em PNG cheio. */
      if (state.chartImage) state = { ...state, chartImage: await vtOdontoPreviewDe(state.chartImage) };
      const entry = persistExam(state);
      if (entry) setW({ examId: entry.id, examNum: entry.examNum, equiChart: state.equiChart || {}, chartImage: state.chartImage || '' });
      return entry;
    };

    useEffect(() => {
      const receive = (event) => {
        if (event.origin !== location.origin) return;
        const frame = document.querySelector('iframe[data-equi-chart="true"]');
        if (!frame || event.source !== frame.contentWindow) return;
        if (!event.data || event.data.type !== 'vettooth:equichart-save-exam') return;
        saveExamFromChart(event.data.chart);
      };
      window.addEventListener('message', receive);
      return () => window.removeEventListener('message', receive);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* p62 — exame REABERTO já nasce "salvo": a assinatura inicial é
       a do conteúdo carregado; abrir e fechar sem editar não pede
       confirmação, e salvar de novo atualiza o mesmo exame. */
    useEffect(() => {
      if (initialData && savedSigRef.current === null) savedSigRef.current = vtWizSignature(wizRef.current || wizWithDate);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* p78 — exame reaberto com a imagem no formato antigo (PNG
       cheio, pré-p78): converte para a prévia UMA vez, na
       abertura, e a assinatura de "salvo" acompanha a conversão
       (abrir e fechar sem editar continua saindo sem modal —
       a conversão não é edição do usuário). */
    useEffect(() => {
      const img = (wizRef.current || {}).chartImage || '';
      if (!img || img.indexOf('data:image/png') !== 0 || img.length <= 90000) return;
      let vivo = true;
      vtOdontoPreviewDe(img).then((prev) => {
        if (!vivo || !prev || prev === img) return;
        const base = wizRef.current || {};
        const eqNovo = { ...(base.equiChart || {}), chartSnapshot: prev };
        setW({ chartImage: prev, equiChart: eqNovo });
        savedSigRef.current = vtWizSignature({ ...base, chartImage: prev, equiChart: eqNovo });
      });
      return () => { vivo = false; };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* p39 — sair do wizard com conteúdo NÃO salvo descartava o exame
       em silêncio (o estado vive só na memória até salvar). A saída
       pede confirmação explícita; p62: "não salvo" agora é medido
       pela ASSINATURA — conteúdo idêntico ao do último salvamento
       (ou ao exame reaberto) sai direto, sem modal. */
    const closeWizardGuard = async () => {
      if (wiz.patientId && vtWizTemConteudo(wizWithDate) && vtWizSignature(wizWithDate) !== savedSigRef.current) {
        if (window.vtConfirm) {
          const ok = await window.vtConfirm('Este odontograma ainda NÃO foi salvo. Sair agora descarta as alterações — elas não ficam em nenhum histórico. Para salvar, use o botão Adicionar/Salvar no gráfico ou conclua no passo Faturamento.', { title: 'Exame não salvo', confirmLabel: 'Sair sem salvar' });
          if (!ok) return;
        } else {
          window.vtToast && window.vtToast('Exame ainda não salvo — salve pelo botão Adicionar/Salvar do gráfico ou conclua no passo Faturamento.', 'err');
          return;
        }
      }
      onClose && onClose();
    };

    const handleNext = () => {
      if (step === 1 && !wiz.patientId) { window.vtToast && window.vtToast('Selecione um paciente para continuar.', 'err'); return; }
      if (step === 6) { saveExam(); return; }
      goNext();
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg)', overflow: 'hidden' }}>
        {showImgModal && (
          <ImageModal
            images={wiz.images || []}
            onUpdate={(imgs) => setW({ images: imgs })}
            onClose={() => setShowImgModal(false)} />
        )}
        <WizHeader step={step} onClose={closeWizardGuard} date={date} setDate={setDate}
          images={wiz.images} onOpenModal={() => setShowImgModal(true)}
          onGoStep={goStep} patientSelected={!!wiz.patientId}
          patientName={wiz.patientName} ownerName={wiz.ownerName} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {step === 1 && <Step1Patient wiz={wizWithDate} setW={setW} onNext={goNext} />}
          {step === 2 && <Step2Avaliacao wiz={wizWithDate} setW={setW} />}
          {step === 3 && <Step3Odontograma wiz={wizWithDate} date={date} setW={setW} onNavigate={goStep} />}
          {step === 4 && <Step4Tratamentos wiz={wizWithDate} setW={setW} />}
          {step === 5 && <Step5Notas wiz={wizWithDate} setW={setW} />}
          {step === 6 && <Step6Faturamento wiz={wizWithDate} setW={setW} onSave={saveExam} onClose={closeWizardGuard} onPrev={goPrev} onPreview={() => goStep(5)} />}
        </div>
      </div>
    );
  }

  /* ─── Rodada Odontograma Perdido (p39) ───────────────────────
     Fonte única da chave do exame + recuperação de órfãos.
     Os exames vivem em localStorage 'vt-odonto-hist:<patientId>'
     (FORA do workspace JSON — não sincronizam entre aparelhos).
     [p77: a fonte passou a ser o WORKSPACE (odontoExams) — a
     chave legada é só o passado a migrar e o fallback de cota;
     ver a seção "Rodada Exame Durável (p77)" em vtOdontoReadHist.]
     Salvar e ler é SEMPRE pelo id real do registro do paciente.
     Exame cuja chave não casa com nenhum paciente do workspace é
     ÓRFÃO (ex.: gravado sob '_avulso', sob id de registro duplicado
     ou de paciente excluído): ele NUNCA é apagado automaticamente —
     a ficha/lista mostra um aviso acionável para VINCULAR o exame
     ao paciente certo (mover, sem duplicar). */
  function vtOdontoHistKey(patientId) { return 'vt-odonto-hist:' + patientId; }

  /* ─── Rodada Exame Durável (p77) ─────────────────────────
     Investigação (harness com o app montado, conta de teste):
     a cota do localStorage (~5,18 milhões de caracteres nesta
     origem) estourava no 5º exame de um paciente. Cada exame
     gravado ocupava ~618 mil caracteres — 99,6% disso era a
     MESMA imagem do gráfico gravada DUAS vezes no registro
     (chartImage + equiChart.chartSnapshot, ~308 mil cada) — e
     o histórico vivia numa chave lateral do aparelho, fora do
     workspace: não sincronizava, não entrava no backup e um
     aparelho cheio perdia o exame em silêncio até a p62/p76
     passarem a avisar.
     Correção, em três partes:
     1. O histórico passa a viver no WORKSPACE da conta, campo
        odontoExams ({ [patientId]: [exames] }) — a fonte que
        sincroniza com o Supabase e entra no backup.
     2. O registro gravado NÃO carrega mais a imagem duplicada:
        ela mora uma vez só, no chartImage (a cópia canônica
        que o laudo/PDF leem); a reabertura reidrata o
        chartSnapshot do estado a partir dele.
     3. Migração na leitura do que já existe: a leitura MESCLA
        workspace + chave legada (nada some antes de migrar) e
        a varredura vtOdontoMigrarLegado move os exames de
        pacientes existentes para o workspace, aposentando a
        chave legada de cada um. Exame ÓRFÃO (sem paciente no
        workspace) NÃO é migrado: fica na chave legada, onde a
        varredura de órfãos (p39/p43/p49) sempre o achou. */

  /* Leitura CRUA da chave legada (pré-p77), sem mescla. */
  function vtOdontoLegacyHist(patientId) {
    if (!patientId) return [];
    try { const h = JSON.parse(localStorage.getItem(vtOdontoHistKey(patientId)) || '[]'); return Array.isArray(h) ? h : []; }
    catch (e) { return []; }
  }

  /* Exames do paciente NO WORKSPACE (a fonte durável). */
  function vtOdontoWsHist(patientId) {
    if (!patientId || !window.VtStore || !window.VtStore.getData) return [];
    try {
      const d = window.VtStore.getData() || {};
      const all = (d.odontoExams && typeof d.odontoExams === 'object' && !Array.isArray(d.odontoExams)) ? d.odontoExams : {};
      const h = all[patientId];
      return Array.isArray(h) ? h : [];
    } catch (e) { return []; }
  }

  /* Data comparável do exame: ISO 'AAAA-MM-DD…' (wizard) ou BR
     'DD/MM/AAAA' (módulo avulso). '' quando não dá para ler —
     serve só para ordenar a mescla, nunca para decidir dono. */
  function vtOdontoDataKey(e) {
    const s = String((e && e.date) || '');
    const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (br) return br[3] + '-' + br[2] + '-' + br[1];
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
    return '';
  }

  /* FONTE ÚNICA de leitura do histórico: workspace + o que
     ainda existir na chave legada deste paciente (pré-migração
     ou fallback de cota), sem duplicar exame. Em conflito de id,
     manda a versão da chave legada: ela só sobrevive quando é a
     lista completa mais recente (a gravação no workspace a
     aposenta; a gravação que cai no fallback escreve a lista
     inteira nela). Mais recente primeiro. */
  function vtOdontoReadHist(patientId) {
    if (!patientId) return [];
    const ws = vtOdontoWsHist(patientId);
    const leg = vtOdontoLegacyHist(patientId);
    if (!leg.length) return ws.slice();
    if (!ws.length) return leg.slice();
    const legIds = {};
    leg.forEach((e) => { if (e && e.id) legIds[e.id] = 1; });
    const merged = leg.concat(ws.filter((e) => !(e && e.id && legIds[e.id])));
    merged.sort((a, b) => vtOdontoDataKey(b).localeCompare(vtOdontoDataKey(a)));
    return merged;
  }

  /* O equiChart como vai para o registro gravado: SEM o
     chartSnapshot (a mesma imagem do chartImage, duplicada —
     ~308 mil caracteres por exame, medidos na investigação). */
  function vtOdontoEqParaGravar(eq) {
    if (!eq || typeof eq !== 'object') return {};
    if (!eq.chartSnapshot) return eq;
    const c = { ...eq };
    delete c.chartSnapshot;
    return c;
  }

  /* Registro enxuto para (re)gravar: se o exame tem a imagem
     duplicada (legado), ela passa a morar só no chartImage. */
  function vtOdontoSlimEntry(e) {
    if (!e || typeof e !== 'object') return e;
    const eq = e.equiChart;
    if (!eq || !eq.chartSnapshot) return e;
    const c = { ...e };
    if (!c.chartImage) c.chartImage = eq.chartSnapshot;
    c.equiChart = vtOdontoEqParaGravar(eq);
    return c;
  }

  /* ─── Rodada Cota do Exame (p78) ───────────────────────────
     Investigação (harness com o app montado sob pressão real,
     workspace dele do backup de 09/12 na mesma origem):
     - a cota da origem é ~5,24 milhões de caracteres NESTE
       Chrome de mesa; no Safari do iPhone o teto prático é
       menor e a origem dele já nasce com o workspace inteiro
       (2,63 milhões de caracteres no servidor, 26 pacientes).
     - TODA gravação do app reescreve o JSON ÚNICO com TODAS as
       contas do aparelho (vettooth:db:v1): salvar um exame de
       ~2 mil caracteres de conteúdo clínico exigia ~650 mil de
       folga (o registro de 295.925 — 99,3% imagem PNG — mais a
       entrada do arquivo de gráficos, ~353 mil).
     - com ~145 mil de folga o salvamento falha com o toast de
       armazenamento cheio (reproduzido), e a descida do
       workspace no login falha EM SILÊNCIO na mesma cota (a
       gravação da adoção, dentro de _setDataRaw no vt-db.jsx,
       estoura e o erro é engolido — ver RESUMO da rodada).
     Correção na causa, sem tocar o desenho do gráfico:
     1. A imagem composta (PNG) vira PRÉVIA JPEG (≤880px, q0.8)
        em tudo que é GRAVADO: registro do exame e arquivo de
        gráficos. O conteúdo clínico nunca dependeu dela (vive
        nos dados estruturados + drawing); a prévia mede
        60–81 mil caracteres na captura real (contra 293.878)
        com números e marcações legíveis (calibrado no harness).
        Na sessão, a imagem cheia segue viva para tela/PDF.
     2. O arquivo de gráficos para de duplicar current/
        currentData (a leitura deriva da lista — vt-odonto-steps).
     3. Dieta (vtOdontoDieta): migração que aplica a prévia ao
        que já está gravado (exames do workspace E das chaves
        legadas, arquivo de gráficos), apaga drawing em branco,
        some com a duplicata current/currentData e recomprime
        as imagens gigantes de vitrine (logo da clínica, foto e
        assinatura da equipe — 826 mil + 491 mil caracteres
        medidos no workspace real dele) para no máximo 640px,
        só trocando quando a nova é ≥30% menor. */

  /* PNG de gráfico → prévia JPEG (≤880px, q0.8, fundo branco).
     Devolve a URL original em qualquer falha ou quando ela já
     é pequena/não é PNG — salvar nunca depende da conversão. */
  function vtOdontoPreviewDe(url) {
    return new Promise((resolve) => {
      try {
        if (!url || typeof url !== 'string' || url.indexOf('data:image/png') !== 0 || url.length <= 90000) { resolve(url); return; }
        const img = new Image();
        img.onload = () => {
          try {
            const W = 880;
            const sc = Math.min(1, W / (img.naturalWidth || W));
            const c = document.createElement('canvas');
            c.width = Math.round((img.naturalWidth || W) * sc);
            c.height = Math.round((img.naturalHeight || W) * sc);
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            const out = c.toDataURL('image/jpeg', 0.8);
            resolve(out && out.indexOf('data:image/jpeg') === 0 && out.length < url.length ? out : url);
          } catch (e) { resolve(url); }
        };
        img.onerror = () => resolve(url);
        img.src = url;
      } catch (e) { resolve(url); }
    });
  }

  /* Drawing (camada à mão livre, PNG com transparência): camada
     VAZIA vira null (o PNG do canvas em branco mede ~59 mil) e
     drawing enorme (>120 mil) é gravado à metade do tamanho. */
  function vtOdontoDrawingPodado(drawing) {
    return new Promise((resolve) => {
      try {
        if (!drawing || typeof drawing !== 'string' || drawing.indexOf('data:image/png') !== 0) { resolve(drawing || null); return; }
        const img = new Image();
        img.onload = () => {
          try {
            const probe = document.createElement('canvas');
            const pw = Math.min(64, img.naturalWidth || 64);
            probe.width = pw; probe.height = Math.max(1, Math.round(pw * (img.naturalHeight || 1) / (img.naturalWidth || 1)));
            const pctx = probe.getContext('2d');
            pctx.drawImage(img, 0, 0, probe.width, probe.height);
            const px = pctx.getImageData(0, 0, probe.width, probe.height).data;
            let temTraco = false;
            for (let i = 3; i < px.length; i += 4) { if (px[i] > 0) { temTraco = true; break; } }
            if (!temTraco) { resolve(null); return; }
            if (drawing.length <= 120000) { resolve(drawing); return; }
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round((img.naturalWidth || 2) / 2));
            c.height = Math.max(1, Math.round((img.naturalHeight || 2) / 2));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            const out = c.toDataURL('image/png');
            resolve(out && out.length < drawing.length ? out : drawing);
          } catch (e) { resolve(drawing); }
        };
        img.onerror = () => resolve(drawing);
        img.src = drawing;
      } catch (e) { resolve(drawing || null); }
    });
  }

  /* Imagem de vitrine (logo/foto/assinatura) gigante: reduz para
     no máximo maxDim px no lado maior — JPEG quando opaca, PNG
     quando tem transparência — e só devolve a nova se ela for
     pelo menos 30% menor. null = manter a original. */
  function vtOdontoRecomprimirFoto(url, maxDim) {
    return new Promise((resolve) => {
      try {
        if (!url || typeof url !== 'string' || url.indexOf('data:image/') !== 0 || url.length <= 150000) { resolve(null); return; }
        const img = new Image();
        img.onload = () => {
          try {
            const maior = Math.max(img.naturalWidth || 0, img.naturalHeight || 0);
            if (!maior) { resolve(null); return; }
            const sc = Math.min(1, (maxDim || 640) / maior);
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round((img.naturalWidth || 1) * sc));
            c.height = Math.max(1, Math.round((img.naturalHeight || 1) * sc));
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, c.width, c.height);
            let temAlpha = false;
            try {
              const px = ctx.getImageData(0, 0, c.width, c.height).data;
              for (let i = 3; i < px.length; i += 16) { if (px[i] < 250) { temAlpha = true; break; } }
            } catch (e) { temAlpha = false; }
            let out;
            if (temAlpha) { out = c.toDataURL('image/png'); }
            else {
              ctx.globalCompositeOperation = 'destination-over';
              ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
              out = c.toDataURL('image/jpeg', 0.82);
            }
            resolve(out && out.length < url.length * 0.7 ? out : null);
          } catch (e) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      } catch (e) { resolve(null); }
    });
  }

  /* Versão enxuta (p78) de um exame JÁ gravado, para a dieta:
     prévia no lugar do PNG cheio, drawing podado, sem snapshot
     duplicado. Devolve null quando nada muda. */
  async function vtOdontoDietaEntry(e) {
    if (!e || typeof e !== 'object') return null;
    let out = vtOdontoSlimEntry(e);
    let mudou = out !== e;
    if (typeof out.chartImage === 'string' && out.chartImage.indexOf('data:image/png') === 0 && out.chartImage.length > 90000) {
      const prev = await vtOdontoPreviewDe(out.chartImage);
      if (prev && prev !== out.chartImage) { if (!mudou) { out = { ...out }; } out.chartImage = prev; mudou = true; }
    }
    const eq = out.equiChart;
    if (eq && typeof eq.drawing === 'string' && eq.drawing.indexOf('data:image/png') === 0 && eq.drawing.length > 4000) {
      const pod = await vtOdontoDrawingPodado(eq.drawing);
      if (pod !== eq.drawing) { if (!mudou) { out = { ...out }; } out.equiChart = { ...eq, drawing: pod }; mudou = true; }
    }
    return mudou ? out : null;
  }

  let vtDietaRodando78 = false;
  /* Dieta de armazenamento (p78): aplica a forma enxuta ao que
     já está gravado NESTE aparelho e neste workspace. Idempotente
     (só escreve quando algo encolhe — e escrever menor nunca
     estoura a cota que o valor maior já ocupava). O workspace é
     podado no máximo 1× a cada 30 dias por conta (marcador em
     odontoCfg.dieta78); as chaves legadas de exames são podadas
     sempre que tiverem imagem grande (são locais, por aparelho).
     Devolve um resumo { exames, graficos, vitrine, chavesLegadas }. */
  async function vtOdontoDieta() {
    if (vtDietaRodando78) return null;
    if (!window.VtStore || !window.VtStore.getData || !window.VtStore.setData) return null;
    vtDietaRodando78 = true;
    const resumo = { exames: 0, graficos: 0, vitrine: 0, chavesLegadas: 0 };
    try {
      /* 1) chaves legadas de exames (por aparelho, inclui órfãs) */
      try {
        const chaves = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf('vt-odonto-hist:') === 0) chaves.push(k);
        }
        for (const k of chaves) {
          const leg = vtOdontoLegacyHist(k.slice('vt-odonto-hist:'.length));
          if (!leg.length) continue;
          let mudou = false;
          const nova = [];
          for (const e of leg) { const d = await vtOdontoDietaEntry(e); nova.push(d || e); if (d) mudou = true; }
          if (mudou) { try { localStorage.setItem(k, JSON.stringify(nova)); resumo.chavesLegadas++; } catch (err) {} }
        }
      } catch (e) {}

      const d = window.VtStore.getData() || {};
      const cfg = (d.odontoCfg && typeof d.odontoCfg === 'object') ? d.odontoCfg : {};
      const ultima = Number(cfg.dieta78 || 0);
      if (Date.now() - ultima < 30 * 24 * 3600 * 1000) return resumo;

      /* 2) exames do workspace */
      const allEx = (d.odontoExams && typeof d.odontoExams === 'object' && !Array.isArray(d.odontoExams)) ? d.odontoExams : {};
      const novoEx = {}; let exMudou = false;
      for (const pid of Object.keys(allEx)) {
        const lista = Array.isArray(allEx[pid]) ? allEx[pid] : [];
        const nova = [];
        for (const e of lista) { const dd = await vtOdontoDietaEntry(e); nova.push(dd || e); if (dd) { resumo.exames++; exMudou = true; } }
        novoEx[pid] = nova;
      }
      if (exMudou) window.VtStore.setData({ odontoExams: novoEx });

      /* 3) arquivo de gráficos: prévia nas entradas, drawing
         podado e fim da duplicata current/currentData */
      const allGx = (d.odontoGraficos && typeof d.odontoGraficos === 'object' && !Array.isArray(d.odontoGraficos)) ? d.odontoGraficos : {};
      const novoGx = {}; let gxMudou = false;
      for (const nome of Object.keys(allGx)) {
        const s = allGx[nome] || {};
        const lista = Array.isArray(s.list) ? s.list : [];
        const novaLista = [];
        for (const it of lista) {
          if (!it || typeof it !== 'object') { novaLista.push(it); continue; }
          let ni = it; let m = false;
          if (typeof it.url === 'string' && it.url.indexOf('data:image/png') === 0 && it.url.length > 90000) {
            const prev = await vtOdontoPreviewDe(it.url);
            if (prev && prev !== it.url) { ni = { ...ni, url: prev }; m = true; }
          }
          if (ni.data && typeof ni.data.drawing === 'string' && ni.data.drawing.indexOf('data:image/png') === 0 && ni.data.drawing.length > 4000) {
            const pod = await vtOdontoDrawingPodado(ni.data.drawing);
            if (pod !== ni.data.drawing) { ni = { ...ni, data: { ...ni.data, drawing: pod } }; m = true; }
          }
          if (m) resumo.graficos++;
          novaLista.push(ni);
        }
        if (s.current !== undefined || s.currentData !== undefined) gxMudou = true;
        novoGx[nome] = { list: novaLista };
        if (novaLista.length !== lista.length) gxMudou = true;
      }
      if (gxMudou || resumo.graficos > 0) window.VtStore.setData({ odontoGraficos: novoGx });

      /* 4) vitrine: logo da clínica, foto e assinatura da equipe */
      const patch = {};
      if (d.clinic && typeof d.clinic === 'object' && typeof d.clinic.logo === 'string') {
        const nl = await vtOdontoRecomprimirFoto(d.clinic.logo, 640);
        if (nl) { patch.clinic = { ...d.clinic, logo: nl }; resumo.vitrine++; }
      }
      if (Array.isArray(d.team)) {
        let teamMudou = false;
        const novaTeam = [];
        for (const m of d.team) {
          if (!m || typeof m !== 'object') { novaTeam.push(m); continue; }
          let nm = m;
          for (const campo of ['photo', 'sign']) {
            if (typeof nm[campo] === 'string') {
              const nv = await vtOdontoRecomprimirFoto(nm[campo], 640);
              if (nv) { nm = { ...nm, [campo]: nv }; teamMudou = true; resumo.vitrine++; }
            }
          }
          novaTeam.push(nm);
        }
        if (teamMudou) patch.team = novaTeam;
      }
      if (Object.keys(patch).length) window.VtStore.setData(patch);

      /* marcador (junto com qualquer patch pendente, numa
         gravação só quando dá) */
      try { window.VtStore.setData({ odontoCfg: { ...cfg, dieta78: Date.now() } }); } catch (e) {}
      if (resumo.exames || resumo.graficos || resumo.vitrine || resumo.chavesLegadas) {
        try { console.log('[VetTooth] Dieta de armazenamento (p78):', JSON.stringify(resumo)); } catch (e) {}
      }
      return resumo;
    } catch (e) { return resumo; }
    finally { vtDietaRodando78 = false; }
  }


  /* Grava a lista COMPLETA do paciente na fonte durável.
     1) Workspace (VtStore.setData): gravou → aposenta a chave
        legada deste paciente (o conteúdo dela já está na lista
        mesclada que quem chama montou via vtOdontoReadHist) e
        devolve true. A confirmação é por RELER o workspace —
        NÃO pelo retorno do setData: a ponte de sincronização
        (vt-db.jsx) envolve o setData e devolve undefined mesmo
        quando grava, então quem confia no retorno cai no
        fallback à toa e duplica a gravação (provado no harness
        da p77, primeira versão desta função).
     2) Workspace recusou (cota do aparelho): cai para a chave
        legada, o comportamento de antes da p77, e devolve o
        resultado dela — o exame fica neste aparelho e a
        próxima gravação/migração o leva ao workspace.
     Devolve false só quando NENHUMA das duas fontes grava. */
  function vtOdontoWriteHist(patientId, hist) {
    if (!patientId || !Array.isArray(hist)) return false;
    if (window.VtStore && window.VtStore.getData && window.VtStore.setData) {
      try {
        const d = window.VtStore.getData() || {};
        const all = { ...((d.odontoExams && typeof d.odontoExams === 'object' && !Array.isArray(d.odontoExams)) ? d.odontoExams : {}) };
        all[patientId] = hist;
        window.VtStore.setData({ odontoExams: all });
        const d2 = window.VtStore.getData() || {};
        const all2 = (d2.odontoExams && typeof d2.odontoExams === 'object' && !Array.isArray(d2.odontoExams)) ? d2.odontoExams : {};
        const cur = all2[patientId];
        const gravou = Array.isArray(cur) && cur.length === hist.length
          && cur.every((e, i) => ((e && e.id) || null) === ((hist[i] && hist[i].id) || null));
        if (gravou) {
          try { localStorage.removeItem(vtOdontoHistKey(patientId)); } catch (e) {}
          return true;
        }
      } catch (e) { /* cai para a chave legada */ }
    }
    try { localStorage.setItem(vtOdontoHistKey(patientId), JSON.stringify(hist)); return true; }
    catch (e) { return false; }
  }

  /* Migração p77: move para o workspace os exames das chaves
     legadas cujos pacientes EXISTEM neste workspace (mescla
     sem duplicar, registro já enxuto; a chave só é aposentada
     quando a gravação no workspace confirma). Chave sem
     paciente correspondente é ÓRFÃ — fica onde está, para a
     varredura de órfãos continuar achando e vinculando como
     sempre. Idempotente: migrado, não há mais chave para
     migrar. Devolve quantos exames migraram. */
  function vtOdontoMigrarLegado() {
    if (!window.VtStore || !window.VtStore.getData) return 0;
    let d = null;
    try { d = window.VtStore.getData(); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.patients)) return 0;
    const ids = {};
    d.patients.forEach((p) => { if (p && p.id) ids[p.id] = 1; });
    let migrados = 0;
    try {
      const chaves = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('vt-odonto-hist:') === 0) chaves.push(k.slice('vt-odonto-hist:'.length));
      }
      chaves.forEach((pid) => {
        if (!ids[pid]) return; /* órfã: não toca */
        const leg = vtOdontoLegacyHist(pid);
        if (!leg.length) return;
        if (vtOdontoWriteHist(pid, vtOdontoReadHist(pid).map(vtOdontoSlimEntry))) migrados += leg.length;
      });
    } catch (e) { /* localStorage indisponível: o próximo gatilho tenta de novo */ }
    return migrados;
  }

  /* O wizard tem conteúdo que se perderia ao sair sem salvar?
     (achados/anomalias marcados, gráfico, imagem, fotos, notas) */
  function vtWizTemConteudo(w) {
    if (!w) return false;
    const algum = (o) => !!o && Object.keys(o).some((k) => { const v = o[k]; return v && (v.checked || (typeof v === 'object' && Object.keys(v).length)); });
    if (algum(w.findings) || algum(w.anomalias)) return true;
    const eq = w.equiChart || {};
    if (Object.keys(eq.marks || {}).length || Object.keys(eq.status || {}).length || (eq.gmarks || []).length || eq.chartSnapshot) return true;
    if (w.chartImage || (w.images || []).length) return true;
    if ((w.clinicalNotes || '').trim() || (w.chartNotes || '').trim() || (w.initialInformation || '').trim()) return true;
    return false;
  }

  /* p62 (achado 1 do E2E 20/12) — ASSINATURA do conteúdo que o
     salvamento grava. Comparar a assinatura atual com a do último
     salvamento diz se existe algo NÃO salvo: exame salvo e intocado
     sai sem modal; editar depois de salvar muda a assinatura e o
     aviso de descarte volta (o booleano antigo não distinguia os
     dois casos). Do gráfico, entram só os campos canônicos (os que
     a mensagem equichart-change carrega): o snapshot completo do
     iframe tem campos a mais e a mesma assinatura precisa valer
     para as duas formas do estado. */
  function vtWizSignature(w) {
    if (!w) return '';
    const eq = w.equiChart || {};
    const pick = {
      findings: w.findings || {}, anomalias: w.anomalias || {},
      eqMarks: eq.marks || {}, eqStatus: eq.status || {}, eqNotes: eq.notes || {},
      eqSeverity: eq.severity || {}, eqFills: eq.toothFills || {}, eqGmarks: eq.gmarks || [],
      eqDrawing: eq.drawing || null, eqClinical: eq.clinicalByTooth || {}, eqViewEdits: eq.viewEdits || {},
      eqPhotos: eq.photos || [],
      chartImage: w.chartImage || '', images: w.images || [],
      clinicalNotes: w.clinicalNotes || '', chartNotes: w.chartNotes || '', initialInformation: w.initialInformation || '',
      condScore: w.condScore == null ? null : w.condScore, lastTreatment: w.lastTreatment || '',
      sedAtiva: !!w.sedAtiva, sedRows: w.sedRows || [], sedVet: w.sedVet || '', sedTipo: w.sedTipo || '',
      sedDose: w.sedDose || '', sedVia: w.sedVia || '', sedObs: w.sedObs || '',
      charges: w.charges == null ? '' : String(w.charges), callout: w.callout == null ? '' : String(w.callout),
      taxRate: w.taxRate == null ? '' : String(w.taxRate),
      paid: !!w.paid, paidType: w.paidType || '', callbackDays: w.callbackDays || 0, callbackObs: w.callbackObs || '',
      signatureData: w.signatureData || '', date: w.date || '',
    };
    try { return JSON.stringify(pick); } catch (e) { return ''; }
  }

  /* ─── Rodada Aviso de Órfãos — Escopo por Conta (p43) ─────
     A varredura da p39 comparava as chaves do NAVEGADOR com os
     pacientes da conta logada, sem saber de quem era o exame:
     num navegador já usado por outra conta/testes, o exame alheio
     virava "órfão" da conta nova (foto de 19/12: usuária nova, zero
     pacientes, recebida pelo aviso de um exame de teste que não era
     dela — sem paciente para vincular e sem como dispensar).
     Correções:
     1. Todo exame novo nasce com o carimbo da conta (accountEmail
        — o e-mail da SESSÃO; não confundir com o ownerEmail do
        exame, que é o e-mail do tutor). Exame carimbado de OUTRA
        conta nunca aparece como órfão para esta.
     2. Exame LEGADO sem carimbo (ex.: o do Alfajor, salvo antes
        da p43) só aparece se o workspace tiver ao menos 1 paciente
        — contexto plausível de ser do mesmo usuário. Conta nova/
        vazia não vê aviso de exame sem carimbo.
     3. Dispensa por exame ("Ignorar este aviso"): some da lista
        SEM apagar o exame; a dispensa é por conta + chave + id do
        exame, guardando a assinatura do conteúdo — se o exame for
        regravado/editado, o aviso pode voltar.

     ─── Rodada Órfãos Legados — Só o Dono do Aparelho (p49) ───
     A regra 2 da p43 ainda deixava um vão: exame legado sem
     carimbo aparecia para QUALQUER conta com pacientes que
     entrasse naquele aparelho — outra conta no celular do Gabriel
     veria o órfão do Alfajor antes de ele vincular. Ordem dele
     (19/12, 23:36): o exame dele só pode aparecer PARA ELE.
     4. Legado sem carimbo agora só aparece para a conta DONA DO
        APARELHO (vtOdontoDonoAparelho) e com pacientes no
        workspace. Qualquer outra conta — nova ou com pacientes —
        vê ZERO exame legado. Sem espelho local legível, a regra
        falha FECHADA (não mostra). Exame carimbado segue a
        regra 1, sem mudança. */

  /* E-mail da conta logada (sessão), normalizado. '' se não houver. */
  function vtOdontoContaEmail() {
    try {
      const u = (window.VtStore && window.VtStore.currentUser && window.VtStore.currentUser()) || null;
      return String((u && u.email) || '').trim().toLowerCase();
    } catch (e) { return ''; }
  }

  function vtOdontoNormEmail(v) { return String(v || '').trim().toLowerCase(); }

  /* p49 — DONO DO APARELHO: a conta "dona" dos dados locais
     deste navegador. Sinal auditado (o mais forte que o app
     grava): o espelho local vettooth:db:v1 (gravado por
     vt-auth.jsx e pela sincronização de vt-db.jsx) guarda
     { users, data } chaveados por e-mail NA ORDEM em que as
     contas foram estabelecidas no aparelho — entrar de novo
     NÃO muda a posição da chave (atribuição em chave existente)
     e conta nova entra no fim da fila. Já a "última conta que
     entrou" (vettooth:session) é sempre a conta atual na hora
     da varredura — não distingue nada. Dono = primeira chave
     de data cujo workspace tem paciente(s); se nenhum workspace
     local tem pacientes, a primeira chave (a exigência de
     workspace com pacientes, na varredura, barra o resto).
     Sem espelho legível → '' (o legado falha fechado). */
  function vtOdontoDonoAparelho() {
    try {
      const raw = localStorage.getItem('vettooth:db:v1');
      if (!raw) return '';
      const db = JSON.parse(raw);
      if (!db || typeof db !== 'object' || Array.isArray(db)) return '';
      const data = (db.data && typeof db.data === 'object' && !Array.isArray(db.data)) ? db.data : {};
      const keys = Object.keys(data);
      for (let i = 0; i < keys.length; i++) {
        const ws = data[keys[i]];
        if (ws && Array.isArray(ws.patients) && ws.patients.length) return vtOdontoNormEmail(keys[i]);
      }
      if (keys.length) return vtOdontoNormEmail(keys[0]);
      const users = (db.users && typeof db.users === 'object' && !Array.isArray(db.users)) ? db.users : {};
      const ukeys = Object.keys(users);
      return ukeys.length ? vtOdontoNormEmail(ukeys[0]) : '';
    } catch (e) { return ''; }
  }

  /* Assinatura barata do conteúdo do exame (tamanho + hash do JSON):
     muda quando o exame é regravado ou editado. */
  function vtOdontoEntrySig(entry) {
    try {
      const s = JSON.stringify(entry || {});
      let h = 0;
      for (let i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
      return s.length + ':' + (h >>> 0).toString(36);
    } catch (e) { return ''; }
  }

  /* Dispensas DESTA conta: { '<keyId>|<entryId>': '<sig>' } no
     localStorage, em chave própria por conta (os exames também são
     locais ao aparelho — a dispensa acompanha o mesmo escopo e
     nunca vaza para outra conta do mesmo navegador). */
  function vtOdontoIgnoradosKey(conta) { return 'vt-odonto-ignorados:' + (conta || ''); }
  function vtOdontoIgnorados(conta) {
    try {
      const o = JSON.parse(localStorage.getItem(vtOdontoIgnoradosKey(conta)) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch (e) { return {}; }
  }

  /* "Ignorar este aviso" para UM exame órfão: grava a dispensa
     (conta + chave + id + assinatura atual do exame) e devolve
     true se gravou. O exame NÃO é apagado nem movido. */
  function vtOdontoIgnorarOrfao(keyId, entry, contaEmail) {
    if (!keyId || !entry) return false;
    const conta = contaEmail !== undefined && contaEmail !== null ? vtOdontoNormEmail(contaEmail) : vtOdontoContaEmail();
    const map = vtOdontoIgnorados(conta);
    map[keyId + '|' + (entry.id || '')] = vtOdontoEntrySig(entry);
    try { localStorage.setItem(vtOdontoIgnoradosKey(conta), JSON.stringify(map)); return true; }
    catch (e) { return false; }
  }

  /* Varredura de órfãos com escopo de conta: [{ keyId, entries }] —
     só chaves sem paciente correspondente no workspace, e dentro
     delas só os exames VISÍVEIS para a conta logada:
     - com carimbo (accountEmail): só os da própria conta;
     - sem carimbo (legado): só para a conta DONA DO APARELHO
       (p49) e só se o workspace tiver paciente(s);
     - dispensados e inalterados: fora da lista. */
  function vtOdontoOrfaos(patients, contaEmail) {
    const conta = contaEmail !== undefined && contaEmail !== null ? vtOdontoNormEmail(contaEmail) : vtOdontoContaEmail();
    const lista = patients || [];
    const donoAparelho = vtOdontoDonoAparelho();
    const ids = {};
    lista.forEach((p) => { if (p && p.id) ids[p.id] = 1; });
    const ignorados = vtOdontoIgnorados(conta);
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('vt-odonto-hist:') !== 0) continue;
        const keyId = k.slice('vt-odonto-hist:'.length);
        if (ids[keyId]) continue;
        const entries = vtOdontoReadHist(keyId).filter((e) => {
          if (!e) return false;
          const dono = vtOdontoNormEmail(e.accountEmail);
          if (dono) { if (!conta || dono !== conta) return false; }
          /* p49 — legado sem carimbo: SÓ a conta dona do aparelho
             (e com pacientes no workspace). Outra conta com
             pacientes neste mesmo aparelho NÃO vê o exame legado. */
          else if (!lista.length || !conta || conta !== donoAparelho) return false;
          const ig = ignorados[keyId + '|' + (e.id || '')];
          if (ig !== undefined && ig === vtOdontoEntrySig(e)) return false;
          return true;
        });
        if (entries.length) out.push({ keyId, entries });
      }
    } catch (e) { /* localStorage indisponível */ }
    /* p77 — órfãos que já vivem no WORKSPACE (o paciente foi
       excluído DEPOIS da migração): sem esta passada, o exame
       some da vista sem sumir dos dados — a varredura antiga só
       enxergava a chave do aparelho. O workspace é da CONTA
       (não do aparelho): exame sem carimbo aqui é da conta
       logada (não se aplica a regra do dono do aparelho, que
       existe para a chave compartilhada do aparelho); com
       carimbo, vale a mesma regra 1 das chaves legadas. */
    try {
      const d = (window.VtStore && window.VtStore.getData && window.VtStore.getData()) || {};
      const all = (d.odontoExams && typeof d.odontoExams === 'object' && !Array.isArray(d.odontoExams)) ? d.odontoExams : {};
      Object.keys(all).forEach((keyId) => {
        if (ids[keyId]) return;
        if (out.some((o) => o.keyId === keyId)) return; /* já veio da chave legada (a leitura é mesclada) */
        const entries = (Array.isArray(all[keyId]) ? all[keyId] : []).filter((e) => {
          if (!e) return false;
          const dono = vtOdontoNormEmail(e.accountEmail);
          if (dono) { if (!conta || dono !== conta) return false; }
          else if (!lista.length) return false;
          const ig = ignorados[keyId + '|' + (e.id || '')];
          if (ig !== undefined && ig === vtOdontoEntrySig(e)) return false;
          return true;
        });
        if (entries.length) out.push({ keyId, entries });
      });
    } catch (e) { /* workspace indisponível */ }
    return out;
  }

  /* Sugestão de paciente para um exame órfão: nome do paciente
     gravado no exame casa (sem acento/caixa) com um registro. */
  function vtOdontoSugerePaciente(entry, patients) {
    const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const alvo = norm(entry && entry.patientName);
    if (!alvo) return null;
    return (patients || []).find((p) => p && norm(p.name) === alvo) || null;
  }

  /* Vincular: MOVE os exames (entryIds, ou todos) da chave órfã
     para a chave do paciente certo. Dedup por id do exame; a fonte
     só perde o que foi movido (chave vazia é removida); exame sem
     destino válido não se move. Devolve { moved, remaining }. */
  function vtOdontoVincularOrfao(fromKeyId, targetPatientId, entryIds) {
    if (!fromKeyId || !targetPatientId || fromKeyId === targetPatientId) return { moved: 0, remaining: 0 };
    const src = vtOdontoReadHist(fromKeyId);
    if (!src.length) return { moved: 0, remaining: 0 };
    const sel = entryIds && entryIds.length ? src.filter((e) => e && entryIds.indexOf(e.id) >= 0) : src.slice();
    if (!sel.length) return { moved: 0, remaining: src.length };
    const dst = vtOdontoReadHist(targetPatientId);
    const dstIds = {};
    dst.forEach((e) => { if (e && e.id) dstIds[e.id] = 1; });
    const merged = dst.slice();
    let moved = 0;
    /* p43 — o exame vinculado passa a ser DESTA conta: regrava o
       carimbo para a conta logada (se um dia o paciente for
       excluído, o exame volta como órfão da conta certa). */
    const contaVinculo = vtOdontoContaEmail();
    sel.forEach((e) => { if (e && e.id && dstIds[e.id]) return; if (e && contaVinculo) e.accountEmail = contaVinculo; merged.unshift(e); moved += 1; });
    const selIds = {};
    sel.forEach((e) => { if (e && e.id) selIds[e.id] = 1; });
    const rest = src.filter((e) => !(e && selIds[e.id]));
    /* p77 — destino E fonte gravam pela fonte única: o destino
       recebe os exames (já enxutos) no workspace; a fonte fica
       só com o que não foi movido — no workspace ou na chave
       legada, conforme a gravação confirmar (a varredura de
       órfãos enxerga as duas fontes). */
    if (!vtOdontoWriteHist(targetPatientId, merged.map(vtOdontoSlimEntry))) return { moved: 0, remaining: src.length };
    if (!vtOdontoWriteHist(fromKeyId, rest)) return { moved: 0, remaining: src.length };
    if (moved) { try { window.dispatchEvent(new CustomEvent('vt-odonto-saved', { detail: { patientId: targetPatientId } })); } catch (e) {} }
    return { moved, remaining: rest.length };
  }

  window.OdontogramaWizard = OdontogramaWizard;
  /* ─── Rodada Odontograma → PDF (p81) ──────────────────────
     Modelo Pimbury: exame FINALIZADO (carimbo de persistExam)
     existe na ficha como DOCUMENTO — prévia rolável + download
     do PDF real. O arquivo NÃO é armazenado em lugar nenhum:
     ele é GERADO SOB DEMANDA, deterministicamente, do payload
     gravado (chartImage + achados + identificação), pela
     biblioteca que o app já carrega (jsPDF, o mesmo CDN dos
     documentos da p61). Custo de armazenamento por exame =
     zero além do carimbo (< 60 caracteres) — decisão tomada
     por causa da cota medida na p78: um blob base64 do PDF
     (~90–120 KB binários ≈ 120–160 mil caracteres) por exame
     re-inflaria o workspace e reabriria a ferida da cota.
     A prévia usa a URL do blob gerado na hora (visualizador
     de PDF do próprio navegador: rola, amplia e baixa). */

  /* Achados de um exame GRAVADO, nas mesmas linhas do laudo do
     passo 5 (p76): os do gráfico (equiChart.marks/status, com o
     nome do catálogo OD_CONDS + complementos), os tratamentos
     (já resolvidos com nome na gravação) e as anomalias
     assinaladas. Fonte única para o PDF — o laudo em tela do
     wizard deriva do estado vivo (wiz), o documento deriva do
     registro (entry); as duas derivações produzem as mesmas
     linhas para o mesmo exame. */
  function vtOdontoAchadosDoExame(entry) {
    const e = entry || {};
    const ec = e.equiChart || {};
    const extra = { extraido: 'Extraído', restauracao: 'Restauração', bolsa: 'Bolsa periodontal', outros: 'Outros' };
    const label = (fid) => (window.OD_COND_MAP && window.OD_COND_MAP[fid] && window.OD_COND_MAP[fid].label) || extra[fid] || fid;
    const out = []; const seen = {};
    const push = (name) => { if (!name || seen[name]) return; seen[name] = 1; out.push(name); };
    const pushTooth = (tooth, fid) => {
      if (!fid || fid === 'normal') return;
      const note = (ec.notes || {})[tooth];
      push(label(fid) + ' — dente ' + tooth + (note ? ' — ' + note : ''));
    };
    Object.entries(ec.marks || {}).forEach(([tooth, fids]) => (fids || []).forEach((fid) => pushTooth(tooth, fid)));
    Object.entries(ec.status || {}).forEach(([tooth, st]) => { if (st && !((ec.marks || {})[tooth] || []).includes(st)) pushTooth(tooth, st); });
    (e.anomalias || []).forEach((a) => { if (a && a.flag) push(a.flag + (a.note ? ' — ' + a.note : '')); });
    if (!out.length && e.summary) push(e.summary);
    return out;
  }

  /* jsPDF (fontes padrão) escreve em CP1252: acentos do pt-BR
     passam; sinais fora da tabela viram equivalentes simples. */
  function vtPdfTxt(s) {
    return String(s == null ? '' : s)
      .replace(/—/g, '-').replace(/–/g, '-').replace(/•/g, '-')
      .replace(/✓/g, '').replace(/🦷/g, '').replace(/🐾/g, '')
      .replace(/📋/g, '').replace(/✅/g, '').replace(/💰/g, '')
      .replace(/📝/g, '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
  }
  function vtPdfDataFmt(iso) {
    const s = String(iso || '');
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    return s;
  }
  function vtOdontoPdfNomeArquivo(entry, patient) {
    const e = entry || {};
    const nome = String((patient && patient.name) || e.patientName || 'paciente')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'paciente';
    const data = String(e.date || '').slice(0, 10) || 'sem-data';
    const num = String(e.examNum || 0).padStart(3, '0');
    return 'odontograma-' + nome + '-' + data + '-laudo' + num + '.pdf';
  }
  function vtPdfImgSize(dataUrl) {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 0, h: img.naturalHeight || 0 });
        img.onerror = () => resolve({ w: 0, h: 0 });
        img.src = dataUrl;
      } catch (e) { resolve({ w: 0, h: 0 }); }
    });
  }

  /* Gera o documento do exame (jsPDF, A4). Devolve a Promise do
     doc (ou null se a biblioteca não estiver disponível).
     patient: o registro do paciente (identificação cai para os
     campos congelados no próprio exame quando ele falta). */
  async function vtOdontoGerarPdf(entry, patient) {
    const e = entry || {};
    const JsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!JsPDFCtor) return null;
    const clinic = window.vtClinic ? window.vtClinic() : {};
    const cu = (window.VtStore && window.VtStore.currentUser && window.VtStore.currentUser()) || {};
    const clinicName = clinic.name || cu.clinic || 'Dentalis Vet';
    const vetNome = clinic.vetName || e.vet || cu.name || 'M.V. Veterinário';
    const crmv = clinic.crmv || (cu.crmv ? 'CRMV-' + (cu.crmvUF || 'SP') + ' ' + cu.crmv : '');
    const fone = clinic.phone || clinic.tel || '';
    const num = String(e.examNum || 0).padStart(3, '0');
    const semValores = e.laudoValores === false;
    const doc = new JsPDFCtor({ unit: 'mm', format: 'a4' });
    const ML = 15, MW = 180; let y = 16;
    const novaPaginaSe = (precisa) => { if (y + precisa > 282) { doc.addPage(); y = 16; } };
    const titulo = (t) => {
      novaPaginaSe(12);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(22, 57, 95);
      doc.text(vtPdfTxt(t.toUpperCase()), ML, y); y += 2;
      doc.setDrawColor(20, 168, 160); doc.setLineWidth(0.5); doc.line(ML, y, ML + MW, y); y += 5.5;
      doc.setTextColor(30, 30, 30);
    };
    const linha = (rotulo, valor) => {
      if (valor === undefined || valor === null || String(valor).trim() === '') return;
      novaPaginaSe(6);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
      doc.text(vtPdfTxt(rotulo + ':'), ML, y);
      doc.setFont('helvetica', 'normal');
      doc.splitTextToSize(vtPdfTxt(valor), MW - 34).forEach((ln, i) => { doc.text(ln, ML + 34, y + i * 4.6); });
      y += 4.6 * Math.max(1, doc.splitTextToSize(vtPdfTxt(valor), MW - 34).length) + 0.8;
    };
    const paragrafo = (txt) => {
      if (!txt) return;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const linhas = doc.splitTextToSize(vtPdfTxt(txt), MW);
      linhas.forEach((ln) => { novaPaginaSe(5.4); doc.text(ln, ML, y); y += 4.6; });
      y += 1.2;
    };

    /* cabeçalho */
    doc.setFillColor(20, 168, 160); doc.rect(0, 0, 210, 3.2, 'F');
    if (clinic.logo) { try { doc.addImage(clinic.logo, undefined, ML, y - 4, 16, 16); } catch (err) {} }
    const hx = clinic.logo ? ML + 20 : ML;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(22, 57, 95);
    doc.text(vtPdfTxt(clinicName), hx, y + 2);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(100, 100, 100);
    doc.text(vtPdfTxt([vetNome, crmv].filter(Boolean).join(' · ')), hx, y + 7.5);
    if (fone) doc.text(vtPdfTxt('Tel: ' + fone), hx, y + 12);
    y += 19;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(22, 57, 95);
    doc.text(vtPdfTxt('LAUDO ODONTOLÓGICO — ODONTOGRAMA'), ML, y); y += 5.5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(90, 90, 90);
    const meta = ['Laudo n. ' + num, vtPdfDataFmt(e.date), 'Documento v' + (e.pdfVersao || 1)];
    if (e.finalizadoEm) meta.push('Finalizado em ' + vtPdfDataFmt(e.finalizadoEm) + ' ' + String(e.finalizadoEm).slice(11, 16));
    doc.text(vtPdfTxt(meta.join('  ·  ')), ML, y); y += 4;
    doc.setDrawColor(210, 210, 210); doc.setLineWidth(0.3); doc.line(ML, y, ML + MW, y); y += 7;
    doc.setTextColor(30, 30, 30);

    /* identificação */
    titulo('Identificação');
    const p = patient || {};
    linha('Paciente', e.patientName || p.name);
    linha('Espécie', e.species || p.species);
    linha('Raça', e.breed || p.breed);
    linha('Sexo', e.sex || p.sex);
    linha('Idade', e.age || p.age || p.idade);
    linha('Peso', (e.weight || p.weight) ? String(e.weight || p.weight) + ' kg' : '');
    linha('Responsável', e.ownerName || p.owner);
    linha('Telefone', e.ownerPhone || p.phone || p.whats);
    linha('E-mail', e.ownerEmail || p.email);
    linha('Endereço', e.ownerAddress);
    if (e.volante && e.parceiraNome) linha('Clínica parceira', e.parceiraNome + (e.parceiraEndereco ? ' - ' + e.parceiraEndereco : ''));
    linha('Veterinário', e.vet);
    linha('Data do exame', vtPdfDataFmt(e.date));
    y += 2;

    /* gráfico */
    if (e.chartImage) {
      const sz = await vtPdfImgSize(e.chartImage);
      let wImg = MW, hImg = sz.w > 0 ? MW * (sz.h / sz.w) : MW * 0.42;
      if (hImg > 100) { hImg = 100; wImg = sz.w > 0 ? 100 * (sz.w / sz.h) : MW; }
      novaPaginaSe(hImg + 12);
      titulo('Odontograma');
      try { doc.addImage(e.chartImage, undefined, ML + (MW - wImg) / 2, y, wImg, hImg); y += hImg + 4; } catch (err) { y += 2; }
    }

    /* achados e tratamentos */
    titulo('Achados');
    const achados = vtOdontoAchadosDoExame(e);
    if (!achados.length) paragrafo('Nenhum achado registrado.');
    achados.forEach((a) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const linhas = doc.splitTextToSize(vtPdfTxt('- ' + a), MW);
      linhas.forEach((ln) => { novaPaginaSe(5.4); doc.text(ln, ML, y); y += 4.6; });
    });
    y += 1.5;
    const trat = (e.treatments || []).filter((t) => t && t.name);
    if (trat.length) {
      titulo('Tratamentos');
      trat.forEach((t) => {
        let s = t.name;
        if (t.note) s += ' - ' + t.note;
        if (!semValores && parseFloat(t.price) > 0) s += ' - R$ ' + parseFloat(t.price).toFixed(2);
        paragrafo(s);
      });
    }
    if (e.clinicalNotes) { titulo('Notas clínicas'); paragrafo(e.clinicalNotes); }
    if (e.chartNotes) { titulo('Observações'); paragrafo(e.chartNotes); }
    const sed = e.sedacao || {};
    const sedRows = (sed.rows || []).filter((r) => r && (r.tipo || r.tempo || r.quantidade));
    if (sedRows.length || sed.tipo) {
      titulo('Sedação');
      sedRows.forEach((r) => paragrafo([r.tempo, r.tipo, r.quantidade].filter(Boolean).join(' - ')));
      if (!sedRows.length && sed.tipo) paragrafo('Tipo: ' + sed.tipo + (sed.via ? ' · Via: ' + sed.via : '') + (sed.dose ? ' · Dose: ' + sed.dose : ''));
      if (sed.obs) paragrafo(sed.obs);
    }
    if (!semValores) {
      const total = parseFloat(e.charges !== '' && e.charges != null ? e.charges : (e.findingsTotal || 0)) || 0;
      if (total > 0) {
        titulo('Faturamento');
        linha('Total', 'R$ ' + total.toFixed(2));
        linha('Pagamento', e.paid ? 'Pago' + (e.paidType ? ' - ' + e.paidType : '') : 'Pendente');
      }
    }

    /* assinatura */
    if (e.signatureData) {
      novaPaginaSe(30); y += 6;
      try { doc.addImage(e.signatureData, undefined, ML, y, 46, 13); } catch (err) {}
      y += 15;
      doc.setDrawColor(120, 120, 120); doc.line(ML, y, ML + 62, y); y += 4.5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90, 90, 90);
      doc.text(vtPdfTxt(vetNome + (crmv ? ' · ' + crmv : '')), ML, y);
    }

    /* rodapé em todas as páginas */
    const totalPag = doc.getNumberOfPages();
    for (let i = 1; i <= totalPag; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(150, 150, 150);
      doc.text(vtPdfTxt(clinicName + ' · Laudo ' + num + ' · VetTooth Pro'), ML, 291);
      doc.text(vtPdfTxt('Página ' + i + ' de ' + totalPag), ML + MW, 291, { align: 'right' });
    }
    return doc;
  }

  /* Download do PDF real (o arquivo baixa — nada de toast
     fingindo nem link morto). */
  async function vtOdontoBaixarPdf(entry, patient) {
    const doc = await vtOdontoGerarPdf(entry, patient);
    if (!doc) { window.vtToast && window.vtToast('Não foi possível gerar o PDF neste aparelho.', 'err'); return false; }
    doc.save(vtOdontoPdfNomeArquivo(entry, patient));
    return true;
  }

  /* URL de objeto do PDF gerado — a prévia embutida na ficha
     (iframe rolável do visualizador do navegador). Quem chama
     revoga a URL ao fechar. */
  async function vtOdontoPdfObjectUrl(entry, patient) {
    const doc = await vtOdontoGerarPdf(entry, patient);
    if (!doc) return '';
    try { return URL.createObjectURL(doc.output('blob')); } catch (e) { return ''; }
  }

  Object.assign(window, { vtWizVolanteErros: wizVolanteErros, vtWizVolantePatient: wizVolanteBuildPatient, vtWizParceiraAddr: wizParceiraAddr, vtWizVolanteSpeciesWiz: wizVolanteSpeciesWiz, vtWizExamTotal: wizExamTotal, vtVolanteReceberSync: vtVolanteReceberSync, vtVolanteReceberReconciliar: vtVolanteReceberReconciliar, vtVolanteReceberAplicar: vtVolanteReceberAplicar, vtOdontoHistKey: vtOdontoHistKey, vtOdontoReadHist: vtOdontoReadHist, vtOdontoWriteHist: vtOdontoWriteHist, vtOdontoMigrarLegado: vtOdontoMigrarLegado, vtOdontoDieta: vtOdontoDieta, vtOdontoPreviewDe: vtOdontoPreviewDe, vtWizTemConteudo: vtWizTemConteudo, vtOdontoOrfaos: vtOdontoOrfaos, vtOdontoSugerePaciente: vtOdontoSugerePaciente, vtOdontoVincularOrfao: vtOdontoVincularOrfao, vtOdontoContaEmail: vtOdontoContaEmail, vtOdontoIgnorarOrfao: vtOdontoIgnorarOrfao, vtOdontoDonoAparelho: vtOdontoDonoAparelho, vtOdontoAchadosDoExame: vtOdontoAchadosDoExame, vtOdontoGerarPdf: vtOdontoGerarPdf, vtOdontoBaixarPdf: vtOdontoBaixarPdf, vtOdontoPdfObjectUrl: vtOdontoPdfObjectUrl });

  /* Gatilhos da migração p77 (idempotente — sem chave legada
     de paciente existente, a varredura não faz nada):
     1) quando o app restaura dados de outro aparelho
        (vtDataRestored, o mesmo evento que a p30 ouve);
     2) uma vez, segundos após a carga do app — cobre abrir o
        app já logado, sem restauração.
     Toda gravação de exame (persistExam/vincular) também
     aposenta a chave legada do paciente gravado. */
  try {
    document.addEventListener('vtDataRestored', () => { vtOdontoMigrarLegado(); vtOdontoDieta(); });
    setTimeout(() => { vtOdontoMigrarLegado(); }, 4000);
    /* p78 — a dieta roda um pouco depois da migração (a migração
       traz os exames legados para o workspace; a dieta enxuga o
       que estiver grande, onde estiver). */
    setTimeout(() => { vtOdontoDieta(); }, 9000);
  } catch (e) {}
})();
