/* ============================================================
   VetTooth Pro — Prontuário · plano & desfecho
   Odontologia · Diagnósticos · Exames · Prescrições ·
   Procedimentos · Orçamento · Anexos · Finalização
   ============================================================ */
const { useState: lUse, useRef: lRef, useEffect: lEff } = React;
const taStyle = { width: '100%', fontFamily: 'inherit', fontSize: 14, color: 'var(--ink)', background: '#fff', border: '1px solid var(--line)', borderRadius: 9, padding: '8px 11px', minHeight: 48, resize: 'vertical', lineHeight: 1.5, marginTop: 6 };

/* ---------- Odontologia ---------- */
function PrOdonto({ at, patch, patient }) {
  const { useState: useS, useEffect: useE } = React;
  const flags = at.odonto.flags;
  const toggle = (f) => patch({ odonto: { ...at.odonto, flags: { ...flags, [f]: !flags[f] } } });
  const setField = (k, v) => patch({ odonto: { ...at.odonto, [k]: v } });
  const active = Object.keys(flags).filter((f) => flags[f]);

  const [wizExams, setWizExams] = useS(() => {
    if (!patient || !patient.id) return [];
    try { return JSON.parse(localStorage.getItem(`vt-odonto-hist:${patient.id}`) || '[]'); } catch(e) { return []; }
  });

  useE(() => {
    const refresh = () => {
      if (!patient || !patient.id) return;
      try { setWizExams(JSON.parse(localStorage.getItem(`vt-odonto-hist:${patient.id}`) || '[]')); } catch(e) {}
    };
    window.addEventListener('vt-odonto-saved', refresh);
    return () => window.removeEventListener('vt-odonto-saved', refresh);
  }, [patient && patient.id]);

  const openNew = () => {
    if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(patient.id, null, null);
    else if (window._vtSetActive) window._vtSetActive('odontograma');
  };

  const openEdit = (exam) => {
    if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(patient.id, exam.id, exam);
    else if (window._vtSetActive) window._vtSetActive('odontograma');
  };

  const latestTreatments = wizExams.length > 0 ? (wizExams[0].treatments || []) : [];

  return (
    <div>
      <div className="pr-sec-head">
        <div><h2 className="pr-h">Odontograma</h2><p className="pr-h-sub">Odontogramas realizados por este paciente · clique em um para editar</p></div>
        <button className="pr-qbtn primary" onClick={openNew}><VtIcon name="tooth" size={16} /> Novo odontograma</button>
      </div>

      <div className="pr-block">
        <div className="pr-charts">
          <button className="pr-chart-new" onClick={openNew}>
            <span className="ic"><VtIcon name="plus" size={22} /></span>
            Novo odontograma
          </button>
          {wizExams.map((exam) => {
            const numLabel = exam.examNum ? `#${String(exam.examNum).padStart(3,'0')}` : exam.id;
            const treatCount = (exam.treatments || []).length || Object.values(exam.findings||{}).filter(f=>f.checked).length;
            return (
              <div key={exam.id} className="pr-chart-card" style={{ cursor: 'default', position: 'relative' }}>
                <span className="pr-chart-thumb"><VtIcon name="tooth" size={36} /></span>
                <span className="pr-chart-meta">
                  <b>{numLabel} · {exam.date}</b>
                  <i>{exam.vet || 'Equipe'}{treatCount ? ` · ${treatCount} tratamento(s)` : ''}</i>
                </span>
                <div style={{ position: 'absolute', top: 6, right: 6, display: 'flex', gap: 6 }}>
                  <button onClick={() => { openEdit(exam); setTimeout(() => { window.vtPrintOdontoPDF && window.vtPrintOdontoPDF(); }, 800); }}
                    style={{ fontSize: 11, padding: '3px 10px', borderRadius: 10, border: '1px solid #888', background: 'transparent', color: '#555', cursor: 'pointer', fontWeight: 700 }}>
                    🖨 PDF
                  </button>
                  <button onClick={() => openEdit(exam)}
                    style={{ fontSize: 11, padding: '3px 10px', borderRadius: 10, border: '1px solid var(--teal)', background: 'transparent', color: 'var(--teal)', cursor: 'pointer', fontWeight: 700 }}>
                    Editar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {wizExams.length === 0 && <p className="pr-empty" style={{ paddingTop: 4 }}>Nenhum odontograma registrado ainda.</p>}
      </div>

      {latestTreatments.length > 0 && (
        <div className="pr-block">
          <p className="pr-block-title"><VtIcon name="tooth" size={15} /> Tratamentos realizados (último exame)</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {latestTreatments.map((t, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: i < latestTreatments.length - 1 ? '1px solid var(--line)' : 'none', fontSize: 13 }}>
                <span style={{ flex: 1 }}>{t.name}</span>
                {t.note && <span style={{ color: 'var(--muted)', fontSize: 12 }}>{t.note}</span>}
                {t.price > 0 && <span style={{ fontWeight: 700, color: 'var(--teal)' }}>R$ {parseFloat(t.price).toFixed(2)}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pr-block">
        <p className="pr-block-title"><VtIcon name="tooth" size={15} /> Achados clínicos {active.length ? `(${active.length})` : ''}</p>
        <div className="pr-checks">
          {window.PR.odontoFlags.map((f) => (
            <button key={f} className={`pr-check${flags[f] ? ' on' : ''}`} onClick={() => toggle(f)}>
              <span className="pr-check-box">{flags[f] ? '✓' : ''}</span>{f}
            </button>
          ))}
        </div>
      </div>

      <div className="pr-2col" style={{ alignItems: 'start' }}>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Observações odontológicas</h3>
          <textarea style={{ ...taStyle, marginTop: 0, minHeight: 120 }} value={at.odonto.obs} onChange={(e) => setField('obs', e.target.value)} placeholder="Descrição detalhada dos achados, dentes envolvidos, estágios..." />
        </div>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Plano odontológico · procedimentos indicados</h3>
          <textarea style={{ ...taStyle, marginTop: 0, minHeight: 120 }} value={at.odonto.plano} onChange={(e) => setField('plano', e.target.value)} placeholder="Ex.: Profilaxia, exodontia do elemento 108, controle em 6 meses..." />
        </div>
      </div>
    </div>
  );
}

/* ---------- Diagnósticos ---------- */
const PROGNOSTICO_OPTS = [
  { v: 'Bom', color: '#16a34a' },
  { v: 'Favorável', color: '#0891b2' },
  { v: 'Reservado', color: '#d97706' },
  { v: 'Desfavorável', color: '#dc2626' },
];
function PrDiagnosticos({ at, set }) {
  const d = at.diag;
  const F = (window.vtDiagCfg ? window.vtDiagCfg() : (window.PR_DIAG_DEFAULT || [])).map((x) => [x.k, x.label, x.ph]);
  return (
    <div>
      <div className="pr-sec-head"><div><h2 className="pr-h">Diagnósticos</h2><p className="pr-h-sub">Conclusão clínica do atendimento</p></div></div>
      <div className="vt-card vt-sec" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {F.map(([k, label, ph]) => (
          <div key={k} className="pr-field">
            <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{label}{k === 'principal' ? <i style={{ color: 'var(--red)' }}> *</i> : null}</span>
            <VtRichText value={d[k] || ''} onChange={(html) => set(k, html)} placeholder={ph} minHeight={k === 'principal' ? 70 : 52} />
          </div>
        ))}
        <div>
          <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Prognóstico</p>
          <div className="pr-quickpick">
            {PROGNOSTICO_OPTS.map(({ v, color }) => {
              const sel = d.prognostico === v;
              return (
                <button key={v} className={sel ? 'on' : ''} onClick={() => set('prognostico', sel ? '' : v)}
                  style={sel ? { background: color, borderColor: color, color: '#fff' } : { borderColor: color, color: color }}>
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Exames solicitados ---------- */
function PrExames({ at, patch, patient }) {
  const [custom, setCustom] = lUse('');
  /* Rodada 3 (item 1): at.exames no formato único de objetos
     { nome, valor, status, resultado, data } (helpers globais de
     vt-prontuario-exam.jsx, carregado antes deste arquivo).
     Strings legadas são normalizadas na leitura (selObjs/selNomes)
     e migram para objeto no primeiro toggle/edição, sem perder os
     demais itens. examObs segue indexado pelo NOME do exame. */
  const exNome = window.vtExNome || ((e) => (typeof e === 'string' ? e : ((e && e.nome) || '')));
  const exNormalizar = window.vtExNormalizar || ((e, dataPadrao) => {
    const nome = exNome(e);
    if (!nome) return null;
    const data = dataPadrao !== undefined ? dataPadrao : (window.PR ? window.PR.todayBR() : '');
    if (typeof e !== 'object' || !e) return { nome, valor: window.vtExValorPadrao ? window.vtExValorPadrao(nome) : 0, status: 'solicitado', resultado: '', data };
    const temValor = e.valor !== undefined && e.valor !== null && e.valor !== '' && Number(e.valor) !== 0;
    return { ...e, nome, valor: temValor ? e.valor : (window.vtExValorPadrao ? window.vtExValorPadrao(nome) : (e.valor || 0)), status: e.status || 'solicitado', resultado: e.resultado || '', data: e.data || data };
  });
  const selObjs = (at.exames || []).map((e) => exNormalizar(e)).filter(Boolean);
  const selNomes = selObjs.map((o) => o.nome);
  const sel = selNomes;
  const examObs = at.exameObs || {};       // { [nomeExame]: 'observação' }
  const motivos = at.exameMotivos || [''];  // array de strings
  const instrucoes = at.exameInstrucoes || '';

  const toggle = (n) => patch({ exames: selNomes.includes(n) ? selObjs.filter((o) => o.nome !== n) : [...selObjs, exNormalizar(n)] });
  const setExameObs = (nome, val) => patch({ exameObs: { ...examObs, [nome]: val } });
  const setMotivo = (i, val) => { const m = [...motivos]; m[i] = val; patch({ exameMotivos: m }); };
  const addMotivo = () => patch({ exameMotivos: [...motivos, ''] });
  const delMotivo = (i) => patch({ exameMotivos: motivos.filter((_, j) => j !== i) });

  const addCustom = () => { const n = custom.trim(); if (n && !selNomes.includes(n)) { patch({ exames: [...selObjs, exNormalizar(n)] }); setCustom(''); } };
  const presets = window.vtExamPresets();
  const applyPreset = (p) => { const novos = (p.itens || []).filter((n) => !selNomes.includes(n)).map((n) => exNormalizar(n)); patch({ exames: [...selObjs, ...novos] }); window.vtToast(`Perfil "${p.nome}" adicionado.`, 'ok'); };
  const [editor, setEditor] = lUse(false);
  /* Rodada P0 (item 3): o "Salvar" do editor agora emite de verdade —
     o texto final vai para at.documentos[] no mesmo formato dos
     atestados/termos ({id, tipo, date, body}) e aparece em Atestados e
     Termos › Documentos emitidos, de onde reabre e reimprime como foi
     emitido. Antes o onSave só fechava o modal e a edição se perdia. */
  const saveDocEmitido = (body) => {
    patch({ documentos: [{ id: 'DC' + Date.now().toString(36), tipo: 'Solicitação de exames', date: window.PR.todayBR(), body }, ...(at.documentos || [])] });
    setEditor(false);
  };

  const examText = () => {
    const idade = (window.vtAgeText ? window.vtAgeText(patient) : '') || patient.idade || (window.ageFrom ? window.ageFrom(patient.birth) : '') || '—';
    let s = `SOLICITAÇÃO DE EXAMES\n${'─'.repeat(38)}\n`;
    s += `Paciente: ${patient.name}   Espécie: ${patient.species}   Raça: ${patient.breed || '—'}\n`;
    s += `Sexo: ${patient.sex || '—'}   Peso: ${patient.weight || '—'}   Idade: ${idade}\n`;
    s += `Cor/pelagem: ${patient.color || '—'}   Microchip: ${patient.chip || '—'}\n`;
    s += `Responsável: ${patient.owner}${patient.cpf ? '   CPF: ' + patient.cpf : ''}\n${'─'.repeat(38)}\n\n`;
    const mots = motivos.filter(Boolean);
    if (mots.length) s += `Suspeita(s) clínica(s): ${mots.join(' · ')}\n\n`;
    else if (at.exameSuspeita) s += `Suspeita clínica: ${at.exameSuspeita}\n\n`;
    s += `Exames solicitados:\n`;
    (selObjs.length ? selObjs : [null]).forEach((e, i) => {
      if (!e) { s += `  ${i + 1}) ___________\n`; return; }
      s += `  ${i + 1}) ${e.nome}\n`;
      const ob = examObs[e.nome];
      if (ob) s += `      Obs: ${ob}\n`;
      if (e.resultado) s += `      Resultado: ${e.resultado}\n`;
    });
    if (instrucoes) s += `\nInstruções / Observações gerais:\n${instrucoes}\n`;
    s += `\nData: ${window.PR.todayBR()}`;
    return s;
  };

  const inputStyle = { fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 8, padding: '7px 11px', width: '100%', boxSizing: 'border-box', background: '#fff' };

  return (
    <div>
      <div className="pr-sec-head">
        <div><h2 className="pr-h">Exames solicitados</h2><p className="pr-h-sub">Selecione os exames para gerar a solicitação</p></div>
        <button className="pr-qbtn primary" disabled={!sel.length} style={!sel.length ? { opacity: .5 } : null} onClick={() => setEditor(true)}><VtIcon name="receipt" size={16} /> Pré-visualizar / PDF</button>
      </div>
      <div className="rx-split">
        <div className="rx-build">
          {/* Motivos / Suspeitas clínicas */}
          <div className="pr-block">
            <p className="pr-block-title">Motivos / Suspeitas clínicas</p>
            {motivos.map((m, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                <input style={{ ...inputStyle, flex: 1 }} value={m} onChange={(e) => setMotivo(i, e.target.value)} placeholder={`Suspeita ${i + 1} — Ex.: DRC a esclarecer`} />
                {motivos.length > 1 && <button className="pr-del-btn" onClick={() => delMotivo(i)}>✕</button>}
              </div>
            ))}
            <button className="pr-addrow" style={{ marginTop: 4 }} onClick={addMotivo}><VtIcon name="plus" size={14} /> Adicionar suspeita</button>
          </div>
          {/* Perfis rápidos */}
          <div className="pr-block">
            <p className="pr-block-title">Perfis de exames</p>
            <div className="vt-chip-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {presets.map((p) => <button key={p.id} className="pr-quickpick-btn" style={prChipStyle(false)} onClick={() => applyPreset(p)}>+ {p.nome}</button>)}
              <span className="vt-muted" style={{ fontSize: 12, alignSelf: 'center' }}>· personalize em Configurações › Exames</span>
            </div>
          </div>
          {/* Catálogo por categoria */}
          {(window.PR_EXAM_CAT || []).map((g) => (
            <div className="pr-block" key={g.grupo}>
              <p className="pr-block-title">{g.grupo}</p>
              <div className="pr-examgrid">
                {g.itens.map((n) => (
                  <button key={n} className={`pr-exam${sel.includes(n) ? ' on' : ''}`} onClick={() => toggle(n)}>
                    <span className="pr-check-box" style={sel.includes(n) ? { background: 'var(--navy)', borderColor: 'var(--navy)' } : null}>{sel.includes(n) ? '✓' : ''}</span>
                    {n}
                  </button>
                ))}
              </div>
              {/* Observações inline dos exames selecionados neste grupo */}
              {g.itens.filter((n) => sel.includes(n)).map((n) => (
                <div key={n + '-obs'} style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--teal-d)', minWidth: 6, fontWeight: 700 }}>↳</span>
                  <span style={{ fontSize: 12, color: 'var(--ink)', flex: '0 0 auto', maxWidth: '40%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n}:</span>
                  <input style={{ ...inputStyle, fontSize: 12, padding: '4px 9px' }} value={examObs[n] || ''} onChange={(e) => setExameObs(n, e.target.value)} placeholder="Obs. opcional" />
                </div>
              ))}
            </div>
          ))}
          {/* Exame personalizado */}
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Exame personalizado {sel.length ? <span className="vt-count-badge">{sel.length} selecionado(s)</span> : null}</h3>
            <div style={{ display: 'flex', gap: 10 }}>
              <input style={{ ...taStyle, minHeight: 0, marginTop: 0, flex: 1 }} value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustom()} placeholder="Nome do exame..." />
              <button className="vt-btn-ghost" onClick={addCustom}><VtIcon name="plus" size={15} /> Adicionar</button>
            </div>
            {sel.length > 0 && <div className="vt-chip-row" style={{ marginTop: 14 }}>{sel.map((s) => <span key={s} className="vt-tag teal" style={{ cursor: 'pointer' }} onClick={() => toggle(s)}>{s} ✕</span>)}</div>}
          </div>
          {/* Rodada Refinos (item 2): a área "Selecionados — valor e
              resultado" SAIU — o Pedido de Exames é só a requisição
              (decisão do Gabriel, 2026-12-11): valor de exame cobrado
              entra por Orçamento/Procedimentos e resultado novo é
              registrado na ficha do paciente (aba Exames). Resultados
              digitados em versões anteriores NÃO são apagados: seguem
              visíveis no prontuário (Histórico clínico) e na ficha, e
              aparecem aqui somente-leitura enquanto estiverem no
              atendimento. */}
          {selObjs.some((ex) => ex.resultado) && (
            <div className="pr-block" style={{ marginTop: 12 }}>
              <p className="pr-block-title">Resultados registrados (somente leitura)</p>
              {selObjs.filter((ex) => ex.resultado).map((ex) => (
                <p key={ex.nome} style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--ink-2)' }}><b style={{ color: 'var(--ink)' }}>{ex.nome}:</b> {ex.resultado}</p>
              ))}
              <p className="vt-muted" style={{ fontSize: 12, margin: '4px 0 0' }}>Resultados novos são registrados na ficha do paciente, aba Exames.</p>
            </div>
          )}
          {/* Instruções / Observações gerais */}
          <div className="pr-block" style={{ marginTop: 12 }}>
            <p className="pr-block-title">Instruções / Observações gerais da solicitação <span className="vt-muted">(opcional)</span></p>
            <textarea className="rx-instrucoes" rows={3} value={instrucoes} onChange={(e) => patch({ exameInstrucoes: e.target.value })} placeholder="Ex.: Jejum de 8h. Entregar resultado no retorno em 15 dias..." />
          </div>
        </div>
        <div className="rx-preview-col">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="pr-block-title" style={{ margin: 0 }}>Prévia com design</span>
            <button className="vt-btn-primary" style={{ fontSize: 12, padding: '5px 14px' }} disabled={!sel.length} onClick={() => setEditor(true)}><VtIcon name="print" size={14} /> Emitir PDF</button>
          </div>
          {(() => { const c = window.vtClinic ? window.vtClinic() : {}; const vet = window.vtVetSignature ? window.vtVetSignature(at.vet) : {}; const DP = window.DocPage; return DP ? <DP tipo="Solicitação de exames" patient={patient} at={at} body="" accent={c.docColor||'#14a8a0'} layout={c.docLayout||'classico'} c={c} vet={vet} signed={false} onToggleSigned={null} /> : null; })()}
        </div>
      </div>
      {editor && <DocEditor tipo="Solicitação de exames" patient={patient} at={at} initialBody={examText()} onClose={() => setEditor(false)} onSave={saveDocEmitido} />}
    </div>
  );
}

/* ---------- Prescrições ---------- */
function PrPrescricoes({ at, patch, patient }) {
  const rows = at.prescricoes;
  const tipo = at.prescricaoTipo || 'comum';
  const [editor, setEditor] = lUse(false);
  const [busca, setBusca] = lUse('');
  const kg = window.rxKg(patient);
  const isManip = tipo === 'manipulado';
  const setRows = (r) => patch({ prescricoes: r });
  const upd = (i, patchRow) => setRows(rows.map((r, j) => j === i ? { ...r, ...patchRow } : r));
  const del = (i) => setRows(rows.filter((_, j) => j !== i));
  const tipoInfo = window.PR_RX_TYPES.find((t) => t.id === tipo) || window.PR_RX_TYPES[0];
  /* Rodada P0 (item 3): idem PrExames — salvar a emissão do receituário
     em at.documentos[] (formato dos termos), em vez de descartar o
     texto editado ao fechar o modal.
     p61: o tipo gravado é só o label de PR_RX_TYPES ("Receituário
     Simples") — o prefixo "Receituário " + label duplicava o título
     no modal, na prévia embutida e no documento emitido. */
  const saveDocEmitido = (body) => {
    patch({ documentos: [{ id: 'DC' + Date.now().toString(36), tipo: tipoInfo.label, date: window.PR.todayBR(), body }, ...(at.documentos || [])] });
    setEditor(false);
  };
  const presets = window.vtRxPresets();
  const applyPreset = (p) => { patch({ prescricaoTipo: p.tipo, prescricoes: [...rows, ...p.itens.map((it) => ({ ...it, pos: {} }))] }); window.vtToast(`Modelo "${p.nome}" aplicado.`, 'ok'); };

  const addMed = (m) => {
    if (m && m.controlado && tipo === 'comum') patch({ prescricaoTipo: 'controlada' });
    setRows([...rows, m
      ? { nome: m.nome, ativo: m.ativo, dose: m.dose, apresentacao: '', conc: '', qtdProd: '1', pos: { viaFull: 'Oral' }, obs: '' }
      : { nome: '', dose: '', apresentacao: '', conc: '', qtdProd: '1', pos: { viaFull: 'Oral' }, obs: '' }]);
    setBusca('');
  };
  const addManip = () => setRows([...rows, { forma: 'Suspensão', qsp: '', farmacia: 'Veterinária', qtdProd: '1', componentes: [{ ativo: '', conc: '', unidade: 'mg' }], pos: { viaFull: 'Oral' }, posologia: '' }]);

  const bulario = busca.trim() ? window.PR_MEDS.filter((m) => (m.nome + ' ' + m.ativo).toLowerCase().includes(busca.toLowerCase())).slice(0, 8) : [];

  return (
    <div>
      <div className="pr-sec-head">
        <div><h2 className="pr-h">Prescrições</h2><p className="pr-h-sub">Dose calculada para o peso de {patient.name} ({patient.weight || '—'})</p></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {at.rxNumero && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-2)', background: 'var(--surface-2)', padding: '3px 10px', borderRadius: 6, letterSpacing: '0.04em' }}>Nº {at.rxNumero}</span>}
          <button className="pr-qbtn primary" disabled={!rows.length} style={!rows.length ? { opacity: .5 } : null} onClick={() => { window.rxGetNumero(at, patch); setEditor(true); }}><VtIcon name="receipt" size={16} /> Pré-visualizar / PDF</button>
        </div>
      </div>

      <div className="pr-block">
        <p className="pr-block-title">Tipo de prescrição</p>
        <div className="vt-chip-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 10 }}>
          {window.PR_RX_TYPES.map((t) => <button key={t.id} onClick={() => patch({ prescricaoTipo: t.id })} style={prChipStyle(tipo === t.id)}>{t.label}</button>)}
        </div>
        <p className="vt-ai-note"><VtIcon name="spark" size={15} /> {tipoInfo.nota}</p>
        {(() => {
          const isCtrl   = tipo === 'controlada';
          const isAntim  = tipo === 'antimicrobiano';
          if (!isCtrl && !isAntim) return null;
          const bg     = isCtrl ? '#fff3cd' : '#eff6ff';
          const border = isCtrl ? '#f5c842' : '#93c5fd';
          const color  = isCtrl ? '#7a5a00' : '#1e40af';
          const icon   = isCtrl ? '⚠' : '💊';
          return (
            <div style={{ marginTop: 10, padding: '12px 14px', background: bg, borderRadius: 8, border: `1px solid ${border}`, fontSize: 13, color, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span><b>{icon} {tipoInfo.label}</b>{tipoInfo.validade ? ` — Válido por ${tipoInfo.validade} dias · ${tipoInfo.vias} vias` : ''}</span>
              <span style={{ fontSize: 12 }}>
                🔏 <b>{tipoInfo.assinaturaLabel}</b> — {tipoInfo.assinaturaNota}
              </span>
            </div>
          );
        })()}
      </div>

      <div className="rx-split">
        <div className="rx-build">
          {!isManip && (
            <div className="pr-block">
              <p className="pr-block-title">Bulário · buscar medicamento</p>
              <div className="vt-search inline" style={{ marginBottom: 8 }}><VtIcon name="search" size={16} /><input placeholder="Princípio ativo ou nome comercial..." value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
              {bulario.length > 0 && (
                <div className="rx-bul-list">
                  {bulario.map((m) => (
                    <button key={m.nome} className="rx-bul-item" onClick={() => addMed(m)}>
                      <span><b>{m.nome}</b> {m.controlado && <span className="vt-tag red" style={{ fontSize: 9.5 }}>controlado</span>}<i>{m.ativo} · {m.dose} · {m.cat}</i></span>
                      <VtIcon name="plus" size={15} />
                    </button>
                  ))}
                </div>
              )}
              {!isManip && presets.length > 0 && (
                <div className="vt-chip-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
                  {presets.map((p) => <button key={p.id} className="pr-quickpick-btn" style={prChipStyle(false)} onClick={() => applyPreset(p)}>+ {p.nome}</button>)}
                </div>
              )}
            </div>
          )}

          {rows.length === 0 ? <p className="pr-empty">{isManip ? 'Adicione uma fórmula manipulada.' : 'Busque no bulário, use um modelo ou adicione manualmente.'}</p>
            : rows.map((r, i) => isManip
              ? <RxManipCard key={i} r={r} idx={i} onChange={(p) => upd(i, p)} onDel={() => del(i)} />
              : <RxMedCard key={i} r={r} idx={i} kg={kg} onChange={(p) => upd(i, p)} onDel={() => del(i)} />)}

          <button className="pr-addrow" onClick={() => isManip ? addManip() : addMed(null)}><VtIcon name="plus" size={14} /> {isManip ? 'Adicionar fórmula manipulada' : 'Adicionar medicamento manual'}</button>
        </div>

        <div className="rx-preview-col">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="pr-block-title" style={{ margin: 0 }}>Prévia com design</span>
            <button className="vt-btn-primary" style={{ fontSize: 12, padding: '5px 14px' }} disabled={!rows.length} onClick={() => { window.rxGetNumero(at, patch); setEditor(true); }}><VtIcon name="print" size={14} /> Emitir PDF</button>
          </div>
          {(() => { const c = window.vtClinic ? window.vtClinic() : {}; const vet = window.vtVetSignature ? window.vtVetSignature(at.vet) : {}; const DP = window.DocPage; return DP ? <DP tipo={tipoInfo.label} patient={patient} at={at} body="" accent={c.docColor||'#14a8a0'} layout={c.docLayout||'classico'} c={c} vet={vet} signed={false} onToggleSigned={null} /> : null; })()}
        </div>
      </div>

      <div className="pr-block" style={{ marginTop: 12 }}>
        <p className="pr-block-title">Instruções gerais do tratamento <span className="vt-muted" style={{ fontWeight: 400, fontSize: 12 }}>(opcional)</span></p>
        <textarea
          className="rx-instrucoes"
          rows={3}
          value={at.prescricaoInstrucoes || ''}
          onChange={(e) => patch({ prescricaoInstrucoes: e.target.value })}
          placeholder="Ex: Alimentação pastosa por 7 dias. Uso de colar elizabetano. Retorno em 10 dias para retirada de pontos."
        />
      </div>

      <RxMedDatalist />
      {editor && <DocEditor tipo={tipoInfo.label} patient={patient} at={at} initialBody={window.rxToText(at, patient)} onClose={() => setEditor(false)} onSave={saveDocEmitido} />}
    </div>
  );
}

/* construtor de posologia estruturada reutilizável */
function RxPosBuilder({ pos, onChange }) {
  const p = pos || {};
  const set = (k) => (v) => onChange({ ...p, [k]: v });
  const auto = window.rxPosologiaAuto(p);
  const modoAuto = !p.modoLivre;
  const setModo = (livre) => onChange({ ...p, modoLivre: livre });
  return (
    <div className="rx-pos">
      <div className="rx-pos-toggle-bar">
        <span className="rx-pos-label">Posologia</span>
        <div className="rx-pos-toggle">
          <button className={`rx-pos-tab${modoAuto ? ' active' : ''}`} onClick={() => setModo(false)}>Automática</button>
          <button className={`rx-pos-tab${!modoAuto ? ' active' : ''}`} onClick={() => setModo(true)}>Texto livre</button>
        </div>
      </div>
      {modoAuto ? (
        <>
          <div className="rx-pos-grid">
            <label><span>Dosagem</span><select value={p.dosagem || ''} onChange={(e) => set('dosagem')(e.target.value)}><option value="">—</option>{window.PR_RX_DOSAGENS.map((d) => <option key={d}>{d}</option>)}</select></label>
            <label><span>Medida</span><select value={p.medida || ''} onChange={(e) => set('medida')(e.target.value)}><option value="">—</option>{window.PR_RX_MEDIDAS.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label><span>A cada</span><input value={p.freqNum || ''} onChange={(e) => set('freqNum')(e.target.value)} placeholder="8" /></label>
            <label><span>Período</span><select value={p.freqUni || ''} onChange={(e) => set('freqUni')(e.target.value)}><option value="">—</option>{window.PR_RX_PERIODOS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label><span>Durante</span><input value={p.durNum || ''} disabled={p.durCont} onChange={(e) => set('durNum')(e.target.value)} placeholder="7" /></label>
            <label><span>Período</span><select value={p.durUni || ''} disabled={p.durCont} onChange={(e) => set('durUni')(e.target.value)}><option value="">—</option>{window.PR_RX_PERIODOS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label><span>Via</span><select value={p.viaFull || 'Oral'} onChange={(e) => set('viaFull')(e.target.value)}>{window.PR_RX_VIAS_FULL.map((v) => <option key={v}>{v}</option>)}</select></label>
            <label style={{ alignSelf: 'end' }}><span style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}><input type="checkbox" checked={!!p.durCont} onChange={(e) => set('durCont')(e.target.checked)} /> Contínuo</span></label>
          </div>
          <div className="rx-pos-auto">{auto || 'Preencha os campos acima para gerar a posologia automaticamente.'}</div>
        </>
      ) : (
        <textarea className="rx-pos-textarea" rows={3} value={p.livre || ''} onChange={(e) => set('livre')(e.target.value)} placeholder="Ex: Administrar 1 comprimido a cada 12 horas por 7 dias, após alimentação." />
      )}
    </div>
  );
}

function RxMedCard({ r, idx, kg, onChange, onDel }) {
  const calc = window.rxDoseCalc(r.dose, kg);
  const ctrl = window.rxIsControlled(r.nome);
  const setPos = (pos) => onChange({ pos, posologia: pos.livre || window.rxPosologiaAuto(pos) });
  return (
    <div className="rx-card">
      <div className="rx-card-head">
        <span className="rx-card-num">{idx + 1}</span>
        <input className="rx-card-name" value={r.nome} onChange={(e) => onChange({ nome: e.target.value })} list="rx-medlist" placeholder="Medicamento" />
        {ctrl && <span className="vt-tag red" style={{ fontSize: 10 }}>Controlado</span>}
        <button className="pr-del-btn" onClick={onDel}>✕</button>
      </div>
      <div className="rx-card-row">
        <label><span>Apresentação</span><input value={r.apresentacao || ''} onChange={(e) => onChange({ apresentacao: e.target.value })} placeholder="Comprimido, suspensão..." /></label>
        <label><span>Concentração</span><input value={r.conc || ''} onChange={(e) => onChange({ conc: e.target.value })} placeholder="50 mg" /></label>
        <label><span>Dose/kg</span><input value={r.dose || ''} onChange={(e) => onChange({ dose: e.target.value })} placeholder="mg/kg" /></label>
        <label><span>Dose p/ {kg || '?'} kg</span><div className="rx-calc">{calc ? `${calc.total} ${calc.unit}` : '—'}</div></label>
        <label><span>Qtd</span><select value={r.qtdProd || '1'} onChange={(e) => onChange({ qtdProd: e.target.value })}>{Array.from({ length: 60 }, (_, i) => i + 1).map((n) => <option key={n} value={String(n)}>{n} {n === 1 ? 'unidade' : 'unidades'}</option>)}</select></label>
        <label><span>Via</span><select value={(r.pos || {}).viaFull || 'Oral'} onChange={(e) => setPos({ ...(r.pos || {}), viaFull: e.target.value })}>{window.PR_RX_VIAS_FULL.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label><span>Farmácia</span><select value={r.farmacia || 'Veterinária'} onChange={(e) => onChange({ farmacia: e.target.value })}>{window.PR_RX_FARMACIA.map((f) => <option key={f}>{f}</option>)}</select></label>
      </div>
      <RxPosBuilder pos={r.pos} onChange={setPos} />
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--ink-2)', fontWeight: 600 }}>Observação (opcional)</span>
        <input value={r.obs || ''} onChange={(e) => onChange({ obs: e.target.value })} placeholder="Ex.: administrar após alimentação, não partir o comprimido..." style={{ fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px' }} />
      </label>
    </div>
  );
}

function RxManipCard({ r, idx, onChange, onDel }) {
  const comps = r.componentes || [{ ativo: '', conc: '', unidade: 'mg' }];
  const setComp = (j, k, v) => onChange({ componentes: comps.map((c, m) => m === j ? { ...c, [k]: v } : c) });
  const addComp = () => onChange({ componentes: [...comps, { ativo: '', conc: '', unidade: 'mg' }] });
  const delComp = (j) => onChange({ componentes: comps.filter((_, m) => m !== j) });
  const setPos = (pos) => onChange({ pos, posologia: pos.livre || window.rxPosologiaAuto(pos) });
  return (
    <div className="rx-card">
      <div className="rx-card-head">
        <span className="rx-card-num">{idx + 1}</span>
        <b style={{ flex: 1, fontSize: 14 }}>Fórmula manipulada</b>
        <button className="pr-del-btn" onClick={onDel}>✕</button>
      </div>
      <p className="rx-sub">Composição</p>
      {comps.map((c, j) => (
        <div key={j} className="rx-comp-row">
          <input value={c.ativo} onChange={(e) => setComp(j, 'ativo', e.target.value)} placeholder="Componente / princípio ativo" style={{ flex: 2 }} />
          <input value={c.conc} onChange={(e) => setComp(j, 'conc', e.target.value)} placeholder="Dosagem" style={{ flex: 1 }} />
          <select value={c.unidade} onChange={(e) => setComp(j, 'unidade', e.target.value)}>{window.PR_RX_UNITS.map((u) => <option key={u}>{u}</option>)}</select>
          <button className="pr-del-btn" onClick={() => delComp(j)}>✕</button>
        </div>
      ))}
      <button className="pr-addrow" style={{ marginBottom: 10 }} onClick={addComp}><VtIcon name="plus" size={13} /> Adicionar componente</button>
      <div className="rx-card-row">
        <label><span>Forma farmacêutica</span><select value={r.forma || ''} onChange={(e) => onChange({ forma: e.target.value })}>{window.PR_RX_FORMAS.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label><span>q.s.p.</span><input value={r.qsp || ''} onChange={(e) => onChange({ qsp: e.target.value })} placeholder="30 mL / 30 doses" /></label>
        <label><span>Farmácia</span><select value={r.farmacia || 'Veterinária'} onChange={(e) => onChange({ farmacia: e.target.value })}>{window.PR_RX_FARMACIA.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label><span>Quantidade</span><select value={r.qtdProd || '1'} onChange={(e) => onChange({ qtdProd: e.target.value })}>{Array.from({ length: 240 }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select></label>
      </div>
      <RxPosBuilder pos={r.pos} onChange={setPos} />
    </div>
  );
}
window.RxMedCard = RxMedCard; window.RxManipCard = RxManipCard; window.RxPosBuilder = RxPosBuilder;

/* ---------- Procedimentos ---------- */
function PrProcedimentos({ at, patch }) {
  const rows = at.procedimentos;
  const setRows = (r) => patch({ procedimentos: r });
  const add = (tpl) => setRows([...rows, tpl || { nome: '', valor: 0, custo: 0, tempo: '' }]);
  const upd = (i, k, v) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const del = (i) => setRows(rows.filter((_, j) => j !== i));
  const totalV = rows.reduce((s, r) => s + (Number(r.valor) || 0), 0);
  const totalC = rows.reduce((s, r) => s + (Number(r.custo) || 0), 0);
  const [protoSearch, setProtoSearch] = lUse('');
  const protocols = window.vtProcProtocols ? window.vtProcProtocols() : [];
  const filteredProtos = protocols.filter((p) =>
    !protoSearch || p.name.toLowerCase().includes(protoSearch.toLowerCase()) || (p.categoria || '').toLowerCase().includes(protoSearch.toLowerCase())
  );

  const applyProtocol = (p) => {
    /* Rodada Bloco 2 (p68): aplicar o protocolo NÃO baixa mais o
       estoque na hora — a linha nasce com o snapshot dos insumos e a
       baixa acontece UMA vez, no fechamento (finalizarAtendimento).
       Remover a linha antes de fechar = nada baixado. O custo da
       linha é só CALCULADO (vtServiceCusto, leitura viva), sem
       débito — antes o custo vinha do próprio débito imediato. */
    const custo = window.vtServiceCusto ? window.vtServiceCusto({ insumos: p.insumos || [] }) : 0;
    const row = { nome: p.name, valor: Number(p.preco) || 0, custo: Math.round(custo), tempo: p.tempo || '', protocoloId: p.id,
      insumos: (p.insumos || []).map((ins) => ({ itemId: ins.itemId, nome: ins.itemName || ins.nome || '', qty: Number(ins.qty) || 1, unit: ins.unit || 'un' })) };
    setRows([...rows, row]);
    if ((p.insumos || []).length) window.vtToast(`"${p.name}" aplicado — ${p.insumos.length} insumo(s) serão baixados no fechamento.`, 'ok');
    else window.vtToast(`"${p.name}" adicionado.`, 'ok');
    setProtoSearch('');
  };

  const toOrc = () => {
    const items = rows.map((r) => ({ tipo: 'Procedimento', nome: r.nome, qtd: 1, valor: Number(r.valor) || 0, custo: Number(r.custo) || 0 }));
    patch({ procedimentos: rows, orcamento: { ...at.orcamento, items: [...at.orcamento.items, ...items] } });
    window.vtToast('Procedimentos adicionados ao orçamento.', 'ok');
  };
  return (
    <div>
      <div className="pr-sec-head">
        <div><h2 className="pr-h">Procedimentos</h2><p className="pr-h-sub">Realizados no atendimento · consomem estoque e lançam no financeiro</p></div>
        {rows.length > 0 && <button className="pr-qbtn" onClick={toOrc}><VtIcon name="dollar" size={14} /> Enviar ao orçamento</button>}
      </div>
      <div className="vt-card vt-sec">
        {rows.length === 0 ? <p className="pr-empty">Nenhum procedimento registrado. Selecione do catálogo ou adicione linha em branco.</p> : (
          <table className="pr-dtable">
            <thead><tr><th style={{ width: '40%' }}>Procedimento</th><th>Tempo</th><th className="num">Custo</th><th className="num">Valor</th><th className="num">Lucro</th><th></th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.nome} onChange={(e) => upd(i, 'nome', e.target.value)} placeholder="Procedimento" /></td>
                  <td><input value={r.tempo} onChange={(e) => upd(i, 'tempo', e.target.value)} placeholder="60 min" /></td>
                  <td><input className="num" value={r.custo} onChange={(e) => upd(i, 'custo', e.target.value.replace(/\D/g, ''))} placeholder="0" /></td>
                  <td><input className="num" value={r.valor} onChange={(e) => upd(i, 'valor', e.target.value.replace(/\D/g, ''))} placeholder="0" /></td>
                  <td className="num" style={{ fontWeight: 700, color: 'var(--green)' }}>{window.PR.money((Number(r.valor) || 0) - (Number(r.custo) || 0))}</td>
                  <td><button className="pr-del-btn" onClick={() => del(i)}>✕</button></td>
                </tr>
              ))}
              <tr><td colSpan="2" style={{ fontWeight: 700 }}>Total</td><td className="num" style={{ fontWeight: 700 }}>{window.PR.money(totalC)}</td><td className="num" style={{ fontWeight: 700 }}>{window.PR.money(totalV)}</td><td className="num" style={{ fontWeight: 800, color: 'var(--green)' }}>{window.PR.money(totalV - totalC)}</td><td></td></tr>
            </tbody>
          </table>
        )}

        <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          {/* ── Catálogo de Serviços (Procedimentos + Curativos) ── */}
          {(() => {
            const svcItems = window.vtServiceCatalog ? [...window.vtServiceCatalog('Procedimento'), ...window.vtServiceCatalog('Curativo')] : [];
            if (svcItems.length > 0) return (
              <div style={{ marginBottom: 12 }}>
                <span style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, display: 'block' }}>Catálogo de serviços:</span>
                <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                  {svcItems.map((sv) => (
                    <button key={sv.id} className="pr-quickpick-btn" style={{ ...prChipStyle(false), borderColor: sv.tipo === 'Curativo' ? '#d97706' : undefined }} onClick={() => {
                      const custoCalc = window.vtServiceCusto ? window.vtServiceCusto(sv) : (sv.custo || 0);
                      // Rodada Custo Real: a linha guarda svcId +
                      // snapshot do custo de terceiros do serviço
                      // (Precificação) — é ele que o fechamento soma
                      // ao custo e decompõe como 'terceiros'.
                      // Rodada Bloco 2 (p68): a linha guarda TAMBÉM o
                      // snapshot dos insumos do kit — a baixa é do
                      // fechamento (finalizarAtendimento), uma única
                      // vez. Antes o chip debitava na hora via
                      // vtBaixarInsumos e a linha nascia SEM insumos:
                      // aplicar e apagar a linha deixava o estoque
                      // debitado, e salvar de novo não re-debitava.
                      add({ nome: sv.nome, valor: sv.preco || 0, custo: Math.round(custoCalc), tempo: '', svcId: sv.id || null, terceiros: Number(sv.terceirosValor) || 0,
                        insumos: (sv.insumos || []).map((ins) => ({ itemId: ins.itemId, nome: ins.nome || ins.itemName || '', qty: Number(ins.qty) || 1, unit: ins.unit || 'un' })) });
                      window.vtToast(`"${sv.nome}" adicionado${sv.insumos && sv.insumos.length ? ' — estoque será baixado no fechamento' : ''}.`, 'ok');
                    }} title={`Preço: R$ ${(sv.preco||0).toFixed(2)}${sv.tipo === 'Curativo' ? ' · Curativo' : ''}`}>
                      + {sv.nome} <span style={{ opacity: .7, fontSize: 11 }}>({window.PR.money(sv.preco || 0)})</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          {/* ── Protocolos complexos ── */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>Protocolos:</span>
            <input value={protoSearch} onChange={(e) => setProtoSearch(e.target.value)} placeholder="Buscar protocolo…" style={{ flex: 1, minWidth: 180, padding: '5px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13 }} />
          </div>
          {protocols.length === 0 ? (
            <p className="vt-muted" style={{ fontSize: 12.5, margin: 0 }}>Nenhum protocolo cadastrado. Vá em <b>Configurações › Protocolos</b> para criar.</p>
          ) : (
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {(protoSearch ? filteredProtos : protocols).slice(0, 12).map((p) => (
                <button key={p.id} className="pr-quickpick-btn" style={prChipStyle(false)} onClick={() => applyProtocol(p)} title={p.insumos && p.insumos.length ? 'Insumos: ' + p.insumos.map((i) => i.itemName + ' ' + i.qty + i.unit).join(', ') : 'Sem insumos configurados'}>
                  + {p.name}{p.insumos && p.insumos.length ? <span style={{ marginLeft: 4, opacity: .65, fontSize: 11 }}>({p.insumos.length} insumos)</span> : null}
                </button>
              ))}
              {protoSearch && filteredProtos.length === 0 && <span className="vt-muted" style={{ fontSize: 12 }}>Nenhum protocolo encontrado.</span>}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="pr-addrow" onClick={() => add()}><VtIcon name="plus" size={14} /> Linha em branco</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Orçamento ---------- */
const ORC_TIPOS = ['Procedimento', 'Exame', 'Medicamento', 'Vacina', 'Curativo', 'Material', 'Taxa'];
/* Rodada Orçamento (2026-12-11) — montar o orçamento SELECIONANDO o
   que já está configurado (Catálogo de Serviços e Estoque) e converter
   de verdade em procedimento. Helpers PUROS (sem window/React) para a
   lógica poder ser testada fora da tela:
   - orcLinhaServico: linha do orçamento a partir de um serviço do
     catálogo — valor = preço configurado; custo = custo do kit
     calculado por quem chama (vtServiceCusto) ou o custo gravado;
     a linha guarda svcId + snapshot dos insumos do kit.
   - orcLinhaEstoque: linha a partir de um item do estoque — tipo pela
     categoria (Medicamento/Vacina viram o tipo; o resto é Material);
     custo = custo por unidade de uso calculado por quem chama
     (custo da embalagem ÷ conteúdo); valor nasce 0: o estoque NÃO tem
     preço de venda configurado, e pré-preencher com o custo exporia
     custo como preço no documento do cliente.
   - orcLinhasParaProcedimentos: a conversão — cada linha do orçamento
     vira UMA linha de at.procedimentos com valor/custo TOTAIS
     (unitário × qtd, que é o formato das linhas de procedimentos) e os
     insumos escalados pela qtd. A linha NÃO baixa estoque aqui: quem
     baixa é o finalizarAtendimento, a partir dos insumos da linha —
     uma única vez, no fechamento (mesmo mecanismo dos itens do
     atendimento). Linhas livres legadas (sem svcId/itemId) viram
     linhas de dinheiro, sem insumos. */
function orcRound2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function orcLinhaServico(sv, custoKit) {
  return {
    tipo: sv.tipo || 'Procedimento', nome: sv.nome || '', qtd: 1,
    valor: Number(sv.preco) || 0,
    custo: orcRound2(custoKit !== undefined && custoKit !== null ? custoKit : (Number(sv.custo) || 0)),
    svcId: sv.id || null,
    insumos: (sv.insumos || []).map((ins) => ({ itemId: ins.itemId, nome: ins.nome || ins.itemName || '', qty: Number(ins.qty) || 1, unit: ins.unit || 'un' })),
  };
}
function orcLinhaEstoque(item, custoUnit) {
  const tipo = item.categoria === 'Medicamento' ? 'Medicamento' : (item.categoria === 'Vacina' ? 'Vacina' : 'Material');
  return {
    tipo, nome: item.name || '', qtd: 1, valor: 0,
    custo: orcRound2(custoUnit),
    itemId: item.id || null,
    insumos: [{ itemId: item.id, nome: item.name || '', qty: 1, unit: item.unit || 'un' }],
  };
}
function orcLinhasParaProcedimentos(items, convId) {
  return (items || []).filter((r) => (r.nome || '').trim() || r.svcId || r.itemId).map((r) => {
    const qtd = Number(r.qtd) || 1;
    return {
      nome: r.nome || r.tipo || 'Item do orçamento',
      valor: orcRound2((Number(r.valor) || 0) * qtd),
      custo: orcRound2((Number(r.custo) || 0) * qtd),
      tempo: '',
      svcId: r.svcId || null,
      deOrcamento: convId,
      insumos: (r.insumos || []).map((ins) => ({ itemId: ins.itemId, nome: ins.nome || '', qty: (Number(ins.qty) || 1) * qtd, unit: ins.unit || 'un' })),
    };
  });
}
function PrOrcamento({ at, patch, patient }) {
  const o = at.orcamento;
  const setOrc = (patchO) => patch({ orcamento: { ...o, ...patchO } });
  const items = o.items;
  const add = () => setOrc({ items: [...items, { tipo: 'Procedimento', nome: '', qtd: 1, valor: 0, custo: 0 }] });
  const upd = (i, k, v) => setOrc({ items: items.map((r, j) => j === i ? { ...r, [k]: v } : r) });
  const del = (i) => setOrc({ items: items.filter((_, j) => j !== i) });
  const subtotal = items.reduce((s, r) => s + (Number(r.valor) || 0) * (Number(r.qtd) || 1), 0);
  const custo = items.reduce((s, r) => s + (Number(r.custo) || 0) * (Number(r.qtd) || 1), 0);
  const total = Math.max(0, subtotal + (Number(o.taxa) || 0) - (Number(o.desconto) || 0));
  const lucro = total - custo;
  const margem = total > 0 ? (lucro / total) * 100 : 0;
  /* Rodada Orçamento — seletores do que já está configurado e a
     conversão REAL em procedimento (o botão era um toast falso).
     Convertido, o orçamento vira snapshot: as linhas travam aqui e
     passam a viver em at.procedimentos (com insumos); a baixa do
     estoque acontece no fechamento, pelo finalizarAtendimento. */
  const convertido = !!o.convertido;
  const jaFechado = !!(at.fechamento && at.fechamento.atId === at.id);
  const [estQ, setEstQ] = lUse('');
  const svcAll = window.vtServiceCatalog ? window.vtServiceCatalog() : [];
  const invAll = (() => { const d = window.VtStore && window.VtStore.getData(); return (d && d.inventory) || []; })();
  const custoUnitEstoque = (item) => {
    const cont = Number(String((item && item.conteudo) || '').replace(',', '.'));
    const base = window.PR && window.PR.parseMoney ? window.PR.parseMoney(item.cost) : (Number(item.cost) || 0);
    return base / (cont > 0 ? cont : 1);
  };
  const addServico = (sv) => {
    const cKit = window.vtServiceCusto ? window.vtServiceCusto(sv) : 0;
    setOrc({ items: [...items, orcLinhaServico(sv, cKit || Number(sv.custo) || 0)] });
    window.vtToast(`"${sv.nome}" adicionado do catálogo.`, 'ok');
  };
  const addEstoque = (item) => {
    setOrc({ items: [...items, orcLinhaEstoque(item, custoUnitEstoque(item))] });
    setEstQ('');
    window.vtToast(`"${item.name}" adicionado do estoque — defina o valor da linha.`, 'ok');
  };
  const estResultados = estQ.trim() ? invAll.filter((x) => (x.name || '').toLowerCase().includes(estQ.trim().toLowerCase())).slice(0, 8) : [];
  const converter = () => {
    if (!items.length) { window.vtToast('Adicione itens ao orçamento.', 'err'); return; }
    if (convertido || jaFechado) return;
    const convId = 'OC' + Date.now().toString(36);
    const rows = orcLinhasParaProcedimentos(items, convId);
    if (!rows.length) { window.vtToast('Dê nome a pelo menos um item antes de converter.', 'err'); return; }
    patch({
      procedimentos: [...(at.procedimentos || []), ...rows],
      orcamento: { ...o, convertido: true, convertidoEm: window.PR.todayBR(), convId, aprovado: true },
    });
    persistOrc('aprovado');
    window.vtToast(`Orçamento convertido: ${rows.length} item(ns) em Procedimentos. A baixa do estoque ocorre na finalização.`, 'ok');
  };
  const desfazerConversao = () => {
    if (!convertido || jaFechado) return;
    patch({
      procedimentos: (at.procedimentos || []).filter((r) => r.deOrcamento !== o.convId),
      orcamento: { ...o, convertido: false, convertidoEm: null, convId: null },
    });
    window.vtToast('Conversão desfeita — os itens saíram de Procedimentos e o orçamento voltou a ser editável.', 'ok');
  };
  const persistOrc = (status) => {
    if (!items.length) { window.vtToast('Adicione itens ao orçamento.', 'err'); return; }
    const d = window.VtStore.getData() || {};
    const list = (d.orcamentos || []).slice();
    const oid = o.savedId || 'OR' + Date.now().toString(36);
    const entry = { id: oid, atId: at.id, patientId: (patient && patient.id) || at.patientId, patientName: (patient && patient.name) || at.patientName, vet: at.vet, date: window.PR.todayBR(), items, total, custo, lucro, status: status || (o.aprovado ? 'aprovado' : 'pendente') };
    const idx = list.findIndex((x) => x.id === oid);
    if (idx >= 0) list[idx] = entry; else list.unshift(entry);
    window.VtStore.setData({ orcamentos: list });
    setOrc({ savedId: oid });
  };
  /* Rodada P0 (item 1): o orçamento virou documento de verdade.
     "Gerar PDF" abre o DocEditor do documento Orçamento (modelo
     editável em Configurações › Modelos, DocPage imprimível, sem
     precisar finalizar o atendimento) e o "Salvar" dele emite o
     documento em at.documentos[] (item 3, formato dos termos). */
  const [docEditor, setDocEditor] = lUse(false);
  const openDocEditor = () => {
    if (!items.length) { window.vtToast('Adicione itens ao orçamento.', 'err'); return; }
    setDocEditor(true);
  };
  const saveOrcDoc = (body) => {
    patch({ documentos: [{ id: 'DC' + Date.now().toString(36), tipo: 'Orçamento', date: window.PR.todayBR(), body }, ...(at.documentos || [])] });
    setDocEditor(false);
  };
  /* Rodada Ficha Completa (Parte D): com orçamento SALVO (savedId) ou
     documento já EMITIDO, o módulo expõe "Ver PDF do orçamento" —
     abre o documento emitido como foi emitido (savedDoc) ou o editor
     do orçamento salvo. Antes, salvo o orçamento, não havia caminho
     do atendimento p/ o PDF dele (só o "Gerar PDF" de um orçamento
     em edição). */
  const [docSalvo, setDocSalvo] = lUse(false);
  const orcDocEmitido = (at.documentos || []).find((dc) => /orçamento/i.test(dc.tipo || '')) || null;
  const saveOrcDocSalvo = (body) => {
    if (orcDocEmitido) patch({ documentos: (at.documentos || []).map((dc) => dc.id === orcDocEmitido.id ? { ...dc, body } : dc) });
    else patch({ documentos: [{ id: 'DC' + Date.now().toString(36), tipo: 'Orçamento', date: window.PR.todayBR(), body }, ...(at.documentos || [])] });
    setDocSalvo(false);
  };
  /* "Enviar por WhatsApp" REAL, no padrão dos envios manuais do app
     (vtWaLink + window.open, como no modal de WhatsApp do prontuário):
     abre o wa.me com o resumo do orçamento (itens e total, sem custos
     internos) para o usuário enviar do próprio WhatsApp. Sem telefone
     do tutor, avisa de verdade — nada é fingido. */
  const sendWa = () => {
    if (!items.length) { window.vtToast('Adicione itens ao orçamento.', 'err'); return; }
    const phone = (patient && (patient.whats || patient.phone)) || '';
    if (!phone) { window.vtToast('Responsável sem telefone cadastrado — não é possível abrir o WhatsApp.', 'err'); return; }
    const money = window.PR.money;
    const linhas = items.map((r, i) => `${i + 1}. ${r.nome || r.tipo || 'Item'} — ${(Number(r.qtd) || 1)} x ${money(Number(r.valor) || 0)} = ${money((Number(r.valor) || 0) * (Number(r.qtd) || 1))}`);
    const msg = `Olá ${patient.owner || ''}! Segue o orçamento do atendimento de ${patient.name}:\n\n${linhas.join('\n')}\n\nTotal: ${money(total)}\n\nQualquer dúvida estou à disposição. 🐾`;
    const link = window.vtWaLink ? window.vtWaLink(phone, msg) : ('https://wa.me/?text=' + encodeURIComponent(msg));
    if (!link) { window.vtToast('Responsável sem telefone cadastrado — não é possível abrir o WhatsApp.', 'err'); return; }
    window.open(link, '_blank', 'noopener');
  };
  return (
    <div>
      <div className="pr-sec-head">
        <div><h2 className="pr-h">Orçamento</h2><p className="pr-h-sub">Montado sem sair do atendimento</p></div>
        {o.aprovado && <span className="pr-status-pill finalizado" style={{ alignSelf: 'center' }}>Aprovado</span>}
        {convertido && <span className="pr-status-pill" style={{ alignSelf: 'center', background: '#e0f2f1', color: 'var(--teal-d)' }}>Convertido em procedimento</span>}
      </div>
      <div className="pr-2col" style={{ gridTemplateColumns: '1.7fr 1fr', alignItems: 'start' }}>
        <div className="vt-card vt-sec">
          {items.length === 0 ? <p className="pr-empty">Orçamento vazio. Adicione itens ou envie procedimentos da aba anterior.</p> : (
            <table className="pr-dtable">
              <thead><tr><th style={{ width: 130 }}>Tipo</th><th>Item</th><th style={{ width: 56 }}>Qtd</th><th className="num" style={{ width: 100 }}>Valor un.</th><th className="num" style={{ width: 110 }}>Subtotal</th><th></th></tr></thead>
              <tbody>
                {items.map((r, i) => (
                  <tr key={i}>
                    <td><select value={r.tipo} disabled={convertido} onChange={(e) => upd(i, 'tipo', e.target.value)}>{ORC_TIPOS.map((t) => <option key={t}>{t}</option>)}</select></td>
                    <td><input value={r.nome} disabled={convertido} onChange={(e) => upd(i, 'nome', e.target.value)} placeholder="Descrição" /></td>
                    <td><input className="num" value={r.qtd} disabled={convertido} onChange={(e) => upd(i, 'qtd', e.target.value.replace(/\D/g, ''))} /></td>
                    <td><input className="num" value={r.valor} disabled={convertido} onChange={(e) => upd(i, 'valor', e.target.value.replace(/\D/g, ''))} /></td>
                    <td className="num" style={{ fontWeight: 700 }}>{window.PR.money((Number(r.valor) || 0) * (Number(r.qtd) || 1))}</td>
                    <td>{!convertido && <button className="pr-del-btn" onClick={() => del(i)}>✕</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!convertido && <button className="pr-addrow" onClick={add}><VtIcon name="plus" size={14} /> Adicionar item</button>}
          {convertido ? (
            <p className="vt-muted" style={{ fontSize: 12.5, margin: '12px 0 0' }}>Orçamento convertido em {o.convertidoEm || ''} — os itens estão em <b>Procedimentos</b> e este orçamento virou um retrato do que foi convertido. Para alterar os itens, desfaça a conversão (o atendimento ainda não foi finalizado).</p>
          ) : (
            <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              {svcAll.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <span style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, display: 'block' }}>Catálogo de serviços:</span>
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                    {svcAll.map((sv) => (
                      <button key={sv.id} className="pr-quickpick-btn" style={prChipStyle(false)} onClick={() => addServico(sv)} title={`Tipo: ${sv.tipo} · Preço: R$ ${(Number(sv.preco) || 0).toFixed(2)}${sv.insumos && sv.insumos.length ? ' · Kit: ' + sv.insumos.length + ' insumo(s) (baixa na finalização)' : ''}`}>
                        + {sv.nome} <span style={{ opacity: .7, fontSize: 11 }}>({window.PR.money(sv.preco || 0)})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <span style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, display: 'block' }}>Estoque (insumos e medicamentos):</span>
                <div style={{ position: 'relative', maxWidth: 430 }}>
                  <input value={estQ} onChange={(e) => setEstQ(e.target.value)} placeholder="Buscar no estoque…" style={{ width: '100%', padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 7, fontSize: 13 }} />
                  {estResultados.length > 0 && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 9, zIndex: 20, boxShadow: '0 4px 16px rgba(0,0,0,.12)' }}>
                      {estResultados.map((x) => <button key={x.id} onClick={() => addEstoque(x)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 13px', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', borderBottom: '1px solid var(--line)' }}>{x.name} <span style={{ opacity: .65 }}>({x.soCusto ? 'custo por uso' : `${x.qty} ${x.unit}`}{x.categoria ? ' · ' + x.categoria : ''})</span></button>)}
                    </div>
                  )}
                </div>
                <p className="vt-muted" style={{ fontSize: 12, margin: '6px 0 0' }}>Item do estoque entra com o <b>custo</b> configurado e o <b>valor em branco</b> — defina o preço na linha. Ao converter e finalizar, a quantidade baixa do estoque.</p>
              </div>
            </div>
          )}
        </div>
        <div className="vt-stack">
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Totais</h3>
            <div className="pr-totals">
              <div className="pr-total-row"><span>Subtotal</span><b>{window.PR.money(subtotal)}</b></div>
              <div className="pr-total-row"><span>Taxas</span><input className="pr-param-input" style={{ width: 110 }} value={o.taxa || ''} onChange={(e) => setOrc({ taxa: e.target.value.replace(/\D/g, '') })} placeholder="0" /></div>
              <div className="pr-total-row"><span>Desconto</span><input className="pr-param-input" style={{ width: 110 }} value={o.desconto || ''} onChange={(e) => setOrc({ desconto: e.target.value.replace(/\D/g, '') })} placeholder="0" /></div>
              <div className="pr-total-row grand"><span>Total</span><b>{window.PR.money(total)}</b></div>
              {/* Rodada Precificação (p26): custo e lucro NÃO aparecem
                  no módulo de Orçamento (peça montada para o cliente —
                  só valores). Custo/lucro do orçamento seguem gravados
                  no registro e visíveis em Finanças › Orçamentos. */}
            </div>
          </div>
          <div className="vt-card vt-sec" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <button className="vt-btn-primary" onClick={() => { persistOrc(); window.vtToast('Orçamento salvo em Finanças › Orçamentos.', 'ok'); }}><VtIcon name="plus" size={15} /> Salvar orçamento</button>
            <button className={o.aprovado ? 'vt-btn-ghost' : 'vt-btn-primary'} style={{ background: o.aprovado ? '' : 'var(--green)' }} onClick={() => { const na = !o.aprovado; setOrc({ aprovado: na }); persistOrc(na ? 'aprovado' : 'pendente'); window.vtToast(na ? 'Orçamento aprovado.' : 'Aprovação removida.', 'ok'); }}>{o.aprovado ? 'Cancelar aprovação' : '✓ Aprovar'}</button>
            {!convertido
              ? <button className="vt-btn-ghost" onClick={converter}><VtIcon name="tooth" size={15} /> Converter em procedimento</button>
              : (!jaFechado && <button className="vt-btn-ghost" onClick={desfazerConversao}><VtIcon name="tooth" size={15} /> Desfazer conversão</button>)}
            <button className="vt-btn-ghost" onClick={sendWa}>💬 Enviar por WhatsApp</button>
            <button className="vt-btn-ghost" onClick={openDocEditor}><VtIcon name="receipt" size={15} /> Gerar PDF</button>
            {(o.savedId || orcDocEmitido) && <button className="vt-btn-ghost" onClick={() => setDocSalvo(true)}><VtIcon name="receipt" size={15} /> Ver PDF do orçamento</button>}
          </div>
        </div>
      </div>
      {docEditor && <DocEditor tipo="Orçamento" patient={patient} at={at} onClose={() => setDocEditor(false)} onSave={saveOrcDoc} />}
      {docSalvo && <DocEditor tipo="Orçamento" patient={patient} at={at} initialBody={orcDocEmitido ? orcDocEmitido.body : undefined} savedDoc={!!orcDocEmitido} onClose={() => setDocSalvo(false)} onSave={saveOrcDocSalvo} />}
    </div>
  );
}

/* ---------- Anexos ---------- */
const FILE_KINDS = { pdf: ['#e0533c', 'PDF'], img: ['#14a8a0', 'IMG'], doc: ['#2f6fed', 'DOC'], other: ['#67788c', 'FILE'] };
/* Rodada P0 (item 2): o anexo agora guarda o CONTEÚDO do arquivo (data
   URL em `preview`, o mesmo padrão que as imagens já usavam) — antes,
   arquivos não-imagem salvavam só nome/tamanho e o conteúdo era
   DESCARTADO, apesar de a tela prometer vínculo permanente. Como tudo
   vive num JSON único sincronizado (localStorage + Supabase) e o
   base64 infla o arquivo em ~33%, há um teto honesto por arquivo:
   4 MB (≈5,5 MB gravados). Acima disso o arquivo é recusado com
   aviso, em vez de entrar e estourar a sincronização em silêncio.
   A solução estrutural (Supabase Storage) fica registrada no resumo
   da rodada P0 — não há bucket/políticas verificáveis no código. */
const ANEXO_MAX_BYTES = 4 * 1024 * 1024;
/* Rodada Atendimento & Prontuário (p36, Parte C): teto do
   ARMAZENAMENTO TOTAL. O limite de 4 MB é POR ARQUIVO, mas o banco
   inteiro vive numa chave só do localStorage (limite prático de
   ~5 MB por origem) e um arquivo de ~3,9 MB vira ~5,3 MB em base64:
   somado ao workspace atual (~2,7 MB), TODA gravação passava a
   falhar com QuotaExceededError — era o "não consigo finalizar" do
   Gabriel (a falha era silenciosa; a p36 também corrigiu o saveDB
   para avisar). A decisão de caber/não caber é desta função pura:
   tamanho atual estimado do workspace + tamanho codificado do
   arquivo novo <= teto seguro de 4,5 MB. Acima disso, o arquivo é
   recusado AQUI, nomeado, antes de entrar e travar o app. */
const VT_STORAGE_BUDGET = Math.floor(4.5 * 1024 * 1024);
function vtAnexoCabeNoStorage(tamanhoAtual, tamanhoCodificadoNovo) {
  return (Number(tamanhoAtual) || 0) + (Number(tamanhoCodificadoNovo) || 0) <= VT_STORAGE_BUDGET;
}
window.vtAnexoCabeNoStorage = vtAnexoCabeNoStorage;
const vtTamanhoWorkspace = () => { try { return JSON.stringify((window.VtStore && window.VtStore.getData()) || {}).length; } catch (e) { return 0; } };
function PrAnexos({ at, patch }) {
  const [drag, setDrag] = lUse(false);
  const inp = lRef(null);
  const files = at.anexos || [];
  const kindOf = (name, type) => {
    if (/pdf/i.test(type) || /\.pdf$/i.test(name)) return 'pdf';
    if (/image/i.test(type)) return 'img';
    if (/\.(docx?|txt|rtf)$/i.test(name)) return 'doc';
    return 'other';
  };
  const fmtSize = (bytes) => bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  const addFiles = (fileList) => {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    /* Rodada Atendimento & Prontuário (p36, Parte C): a preparação
       passa pelo helper único da p18 (window.vtPrepAnexoFile):
       foto grande é REDUZIDA para caber no teto em vez de recusada,
       e qualquer recusa volta nomeando o arquivo. Antes, este módulo
       lia o arquivo CRU via FileReader — uma foto de celular de
       4 MB+ entrava como data URL de ~5,5 MB, estourava a cota do
       localStorage em toda gravação e derrubava a finalização em
       silêncio. Além do teto por arquivo, cada arquivo preparado
       passa pela checagem de ORÇAMENTO TOTAL do armazenamento
       (vtAnexoCabeNoStorage): se não couber, é recusado aqui,
       nomeado, e o atendimento continua íntegro e finalizável. */
    const novos = [];
    let pendentes = arr.length;
    let base = vtTamanhoWorkspace();
    const concluir = () => { if (--pendentes === 0 && novos.length) patch({ anexos: [...(at.anexos || []), ...novos] }); };
    const aceitar = (file, prep) => {
      const codificado = (prep.preview || '').length;
      if (!vtAnexoCabeNoStorage(base, codificado)) {
        window.vtToast(`"${file.name}" não cabe no armazenamento local do app, que está quase cheio — não foi anexado. Remova anexos antigos ou envie um arquivo menor.`, 'err');
        concluir();
        return;
      }
      base += codificado;
      novos.push(prep);
      concluir();
    };
    arr.forEach((file) => {
      if (window.vtPrepAnexoFile) {
        window.vtPrepAnexoFile(file, (prep, erro) => {
          if (erro) { window.vtToast(erro, 'err'); concluir(); return; }
          aceitar(file, prep);
        });
      } else if (file.size > ANEXO_MAX_BYTES) {
        window.vtToast(`"${file.name}" tem ${fmtSize(file.size)} e passa do limite de 4 MB por arquivo — não foi anexado.`, 'err');
        concluir();
      } else {
        const r = new FileReader();
        r.onload = () => aceitar(file, { nome: file.name, kind: kindOf(file.name, file.type), size: fmtSize(file.size), preview: r.result });
        r.onerror = () => { window.vtToast(`Não foi possível ler "${file.name}".`, 'err'); concluir(); };
        r.readAsDataURL(file);
      }
    });
  };
  /* Abre o arquivo de verdade numa nova aba (blob a partir do data URL
     salvo): o PDF cai no visualizador do navegador — dá para ler e
     baixar — e a imagem abre em tamanho real (ampliar). Anexos antigos,
     salvos sem conteúdo (preview vazio), avisam isso com honestidade. */
  const openAnexo = (f) => {
    if (!f.preview) { window.vtToast('Este anexo é de antes da correção: só o nome ficou salvo, sem o conteúdo do arquivo. Exclua e envie o arquivo novamente.', 'err'); return; }
    try {
      const partes = String(f.preview).split(',');
      const mime = ((partes[0] || '').match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
      const bin = atob(partes.slice(1).join(','));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      window.vtToast('Não foi possível abrir este anexo.', 'err');
    }
  };
  const del = (i) => patch({ anexos: files.filter((_, j) => j !== i) });
  return (
    <div>
      <div className="pr-sec-head"><div><h2 className="pr-h">Anexos</h2><p className="pr-h-sub">PDFs, fotos, radiografias e exames — o arquivo fica salvo neste atendimento (até 4 MB por arquivo)</p></div></div>
      <div className={`pr-drop${drag ? ' drag' : ''}`} onClick={() => inp.current && inp.current.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}>
        <div className="pr-drop-ic"><VtIcon name="plus" size={24} /></div>
        <b style={{ fontSize: 15, color: 'var(--ink)' }}>Arraste arquivos ou clique para enviar</b>
        <p style={{ margin: '4px 0 0', fontSize: 13 }}>PDF · Fotos · Vídeos · Radiografias · Tomografias · Exames laboratoriais — até 4 MB por arquivo</p>
        <input ref={inp} type="file" multiple style={{ display: 'none' }} onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </div>
      {files.length > 0 && (
        <div className="pr-files">
          {files.map((f, i) => (
            <div key={i} className="pr-file" style={f.preview ? { cursor: 'pointer' } : null} onClick={() => openAnexo(f)} title={f.preview ? 'Clique para abrir o arquivo' : undefined}>
              {f.kind === 'img' && f.preview ? <img className="pr-file-img" src={f.preview} alt="" /> : <span className="pr-file-ic" style={{ background: (FILE_KINDS[f.kind] || FILE_KINDS.other)[0] }}>{(FILE_KINDS[f.kind] || FILE_KINDS.other)[1]}</span>}
              <div style={{ flex: 1, minWidth: 0 }}><b>{f.nome}</b><i>{f.size}{f.preview ? ' · clique para abrir' : ' · sem conteúdo salvo'}</i></div>
              <button className="pr-del-btn" onClick={(e) => { e.stopPropagation(); del(i); }}>✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Assinatura ---------- */
function SignaturePad({ value, onChange, label }) {
  const cv = lRef(null);
  const drawing = lRef(false);
  lEff(() => {
    const c = cv.current; if (!c) return;
    const ctx = c.getContext('2d');
    if (value) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height); img.src = value; }
  }, []);
  const pos = (e) => {
    const r = cv.current.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return { x: (t.clientX - r.left) * (cv.current.width / r.width), y: (t.clientY - r.top) * (cv.current.height / r.height) };
  };
  const start = (e) => { e.preventDefault(); drawing.current = true; const ctx = cv.current.getContext('2d'); const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const move = (e) => { if (!drawing.current) return; e.preventDefault(); const ctx = cv.current.getContext('2d'); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.strokeStyle = '#15293d'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke(); };
  const end = () => { if (!drawing.current) return; drawing.current = false; onChange(cv.current.toDataURL()); };
  const clear = () => { const c = cv.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); onChange(''); };
  return (
    <div className="pr-sign">
      <canvas ref={cv} className="pr-sign-pad" width="440" height="150"
        onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
        onTouchStart={start} onTouchMove={move} onTouchEnd={end} />
      <div className="pr-sign-foot"><span>{label}{value ? ' · assinado ✓' : ''}</span><button className="pr-sign-clear" onClick={clear}>Limpar</button></div>
    </div>
  );
}

/* ---------- Finalização ---------- */
function PrFinal({ at, patch, patient, onCommit }) {
  const f = at.final;
  const setF = (k, v) => patch({ final: { ...f, [k]: v } });
  const done = at.status === 'finalizado';
  const steps = [
    ['Salvar todos os dados', 'Anamnese, exame, diagnósticos e plano'],
    ['Atualizar linha do tempo', 'Histórico clínico do paciente'],
    ['Gerar PDF completo', 'Documento do atendimento'],
    ['Enviar resumo por WhatsApp', 'Para o responsável ' + patient.owner],
    ['Enviar PDF por e-mail', f.email || 'E-mail não informado'],
    ['Registrar auditoria', 'Usuário, data, hora, IP e alterações'],
  ];
  const finalize = () => {
    if (!at.diag.principal) { window.vtToast('Informe ao menos o diagnóstico principal.', 'err'); return; }
    const r = window.vtFaturarAtendimento ? window.vtFaturarAtendimento(at, patient) : { receita: 0, custo: 0, lucro: 0, nReceitas: 0, baixados: [] };
    const finalAt = { ...at, status: 'finalizado', faturado: true, final: { ...f, auditoria: true } };
    patch({ status: 'finalizado', faturado: true, final: { ...f, auditoria: true } });
    setTimeout(() => { onCommit(finalAt); }, 0);
    if (r.nReceitas || r.baixados.length) {
      window.vtToast(`Atendimento finalizado · ${window.PR.money(r.receita)} lançado no caixa (lucro ${window.PR.money(r.lucro)}).`, 'ok');
    } else {
      window.vtToast('Atendimento finalizado e arquivado com segurança.', 'ok');
    }
  };
  return (
    <div>
      <div className="pr-sec-head"><div><h2 className="pr-h">Finalização do atendimento</h2><p className="pr-h-sub">Revise, assine e finalize — o registro é mantido íntegro</p></div></div>
      <div className="pr-2col" style={{ alignItems: 'start' }}>
        <div className="vt-stack">
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Ao finalizar, o sistema irá</h3>
            {steps.map(([t, s], i) => (
              <div key={i} className="pr-final-check"><span className="ic">✓</span><div><b>{t}</b><p>{s}</p></div></div>
            ))}
          </div>
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Retorno & envio</h3>
            <div className="pr-fieldrow c2" style={{ marginBottom: 0 }}>
              <label className="pr-field"><span>Retorno automático</span><VtField value={f.retorno} onChange={(v) => setF('retorno', v)} mask="date" placeholder="DD/MM/AAAA" /></label>
              <VtEmailField label="E-mail do responsável" value={f.email} onChange={(v) => setF('email', v)} />
            </div>
          </div>
        </div>
        <div className="vt-stack">
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Assinatura do veterinário</h3>
            <SignaturePad value={f.vetSign} onChange={(v) => setF('vetSign', v)} label={at.vet} />
          </div>
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Assinatura do responsável</h3>
            <SignaturePad value={f.tutorSign} onChange={(v) => setF('tutorSign', v)} label={patient.owner} />
          </div>
        </div>
      </div>
      <div className="pr-final-bar">
        <div>
          {(() => {
            const totalProc = (at.procedimentos || []).reduce((s, p) => s + (Number(p.valor) || 0), 0);
            const totalVend = (at.vendas || []).reduce((s, v) => s + (Number(v.valor) || 0) * (Number(v.qtd) || 1), 0);
            const totalOrc = (!at.procedimentos || !at.procedimentos.length) ? ((at.orcamento && at.orcamento.items) || []).reduce((s, it) => s + (Number(it.valor) || 0) * (Number(it.qtd) || 1), 0) : 0;
            const total = totalProc + totalVend + totalOrc;
            return total > 0
              ? <span style={{ fontSize: 13.5 }}><b style={{ fontSize: 17, color: 'var(--teal-d)' }}>{window.PR.money(total)}</b> <span className="vt-muted">a cobrar — será lançado no caixa</span></span>
              : <span className="vt-muted" style={{ fontSize: 13 }}>Sem valores a cobrar — registre procedimentos, vendas ou orçamento.</span>;
          })()}
        </div>
        <div className="spacer" />
        <button className="vt-btn-ghost" onClick={() => window.print()}><VtIcon name="print" size={15} /> Imprimir</button>
        <button className={`pr-finalize${done ? ' done' : ''}`} onClick={finalize}>{done ? '✓ Finalizado · lançado no caixa' : 'Finalizar e lançar no caixa'}</button>
      </div>
    </div>
  );
}

Object.assign(window, { PrOdonto, PrDiagnosticos, PrExames, PrPrescricoes, PrProcedimentos, PrOrcamento, PrAnexos, PrFinal, SignaturePad });
