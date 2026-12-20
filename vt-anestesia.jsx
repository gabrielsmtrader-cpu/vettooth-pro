/* ============================================================
   VetTooth Pro — Ficha Anestésica + Checklist Pré/Pós-Op
   ============================================================ */

/* ---- Checklist padrão ---- */
const ANE_PRE_DEFAULT = [
  'Jejum alimentar confirmado (mínimo 6h)',
  'Jejum hídrico confirmado (mínimo 2h)',
  'Exame físico pré-anestésico realizado',
  'FC, FR, Temp, SpO2 registrados',
  'Peso atualizado',
  'Acesso venoso estabelecido',
  'Pré-medicação anestésica administrada',
  'Material de emergência disponível',
  'Monitor multiparamétrico ligado',
  'Consentimento informado assinado',
];
const ANE_POS_DEFAULT = [
  'Extubação realizada com segurança',
  'Reflexo de deglutição presente',
  'Temperatura corporal monitorada',
  'Dor pós-operatória avaliada',
  'Analgesia pós-op administrada',
  'Responsável orientado sobre cuidados em casa',
  'Prescrição entregue ao responsável',
  'Retorno agendado',
];

/* ---- Componente de checklist ---- */
function AneChecklist({ items, checked, onChange, title, color }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 14, color, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
        {title}
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginLeft: 'auto' }}>
          {checked.filter(Boolean).length}/{items.length}
        </span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((item, i) => (
          <label key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', padding: '8px 12px', borderRadius: 10, background: checked[i] ? (color === 'var(--green)' ? 'var(--green-t)' : 'var(--teal-t)') : 'var(--bg)', border: `1px solid ${checked[i] ? color + '40' : 'var(--line)'}`, transition: 'all .12s' }}>
            <input type="checkbox" checked={!!checked[i]} onChange={e => onChange(i, e.target.checked)}
              style={{ width: 16, height: 16, accentColor: color, flexShrink: 0, marginTop: 1 }} />
            <span style={{ fontSize: 13.5, color: checked[i] ? 'var(--ink)' : 'var(--muted)', fontWeight: checked[i] ? 600 : 400, textDecoration: checked[i] ? 'none' : 'none' }}>
              {item}
            </span>
            {checked[i] && <span style={{ marginLeft: 'auto', color, fontSize: 16, flexShrink: 0 }}>✓</span>}
          </label>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   FichaAnestesica — componente principal
   Usado dentro do prontuário como aba extra
   ============================================================ */
function FichaAnestesica({ atendimentoId, patientId, patient, readOnly, initial, onSave }) {
  const storeKey = `anestesia_${atendimentoId || patientId || 'new'}`;

  /* Rodada Integridade (p72): a ficha vive DENTRO do atendimento
     (at.anestesia) — o prontuário passa `initial` (a ficha salva) e
     `onSave` (o patch/autosave do atendimento). A chave solta
     `anestesia_<atId>` é o LEGADO: lida como reserva na abertura e
     aposentada (gravada como null) no primeiro salvamento integrado,
     para a ficha não órfã ao excluir o atendimento nem ficar fora do
     prontuário do paciente. Sem onSave (uso avulso), o comportamento
     é o legado de sempre. */
  const load = () => {
    if (initial && typeof initial === 'object') return initial;
    try {
      const d = window.VtStore && window.VtStore.getData();
      return (d && d[storeKey]) || null;
    } catch { return null; }
  };

  const [data, setData] = vtUseState(() => load() || {
    // identificação
    data: new Date().toISOString().slice(0, 10),
    anestesista: '',
    cirurgiao: '',
    procedimento: '',
    duracao: '',
    // pré-anestésico
    preChecked: new Array(ANE_PRE_DEFAULT.length).fill(false),
    // parâmetros vitais intraop (array de linhas)
    vitais: [{ t: '0', fc: '', fr: '', temp: '', spo2: '', pa: '', obs: '' }],
    // fármacos utilizados
    farmacos: [{ nome: '', dose: '', via: '', horario: '', obs: '' }],
    // pós-operatório
    posChecked: new Array(ANE_POS_DEFAULT.length).fill(false),
    // observações gerais
    obsGeral: '',
    // classificação ASA
    asa: 'ASA I',
    // tipo anestesia
    tipoAne: 'Geral inalatória',
    // intercorrências
    intercorrencias: '',
    // assinaturas
    assinado: false,
    // p72: ASA nasce do ASA do paciente (fonte única — ver setAsa) e
    // pesoKg fica vazio = usa o peso atual da ficha do paciente.
    asa: (patient && patient.asa) || 'ASA I',
    pesoKg: '',
  });

  const persist = (next) => {
    setData(next);
    if (onSave) {
      // Integrado: salva dentro do atendimento (autosave do
      // prontuário) e aposenta a chave solta legada, se existir.
      onSave(next);
      try {
        const d = window.VtStore && window.VtStore.getData();
        if (d && d[storeKey]) window.VtStore.setData({ [storeKey]: null });
      } catch { /* a ficha já está no atendimento; a limpeza é extra */ }
    } else if (window.VtStore) {
      window.VtStore.setData({ [storeKey]: next });
    }
  };

  const s = k => v => persist({ ...data, [k]: v });

  /* p72: ASA é UMA fonte só — mudar o ASA na ficha atualiza o ASA da
     ficha do paciente (e vice-versa na abertura de ficha nova). */
  const setAsa = (v) => {
    persist({ ...data, asa: v });
    try {
      const pid = patientId || (patient && patient.id);
      const d = window.VtStore && window.VtStore.getData();
      if (d && pid && Array.isArray(d.patients)) {
        const idx = d.patients.findIndex((x) => x.id === pid);
        if (idx >= 0 && d.patients[idx].asa !== v) {
          const list = d.patients.slice();
          list[idx] = { ...list[idx], asa: v };
          window.VtStore.setData({ patients: list });
        }
      }
    } catch { /* o ASA fica gravado na ficha mesmo assim */ }
  };

  /* p72: dose por peso como no Receituário — peso usado é o pesoKg
     da ficha quando preenchido; senão, o peso ATUAL do paciente
     (window.rxKg, a mesma leitura do Receituário). */
  const kgPaciente = (typeof window !== 'undefined' && window.rxKg && patient) ? window.rxKg(patient) : 0;
  const kgUsado = (() => { const p = parseFloat(String(data.pesoKg == null ? '' : data.pesoKg).replace(',', '.')); return p > 0 ? p : kgPaciente; })();
  const doseCalc = (doseTxt) => (typeof window !== 'undefined' && window.rxDoseCalc && kgUsado > 0) ? window.rxDoseCalc(doseTxt, kgUsado) : null;

  const setPreCheck = (i, v) => {
    const arr = [...data.preChecked];
    arr[i] = v;
    persist({ ...data, preChecked: arr });
  };
  const setPosCheck = (i, v) => {
    const arr = [...data.posChecked];
    arr[i] = v;
    persist({ ...data, posChecked: arr });
  };

  const addVital = () => persist({ ...data, vitais: [...data.vitais, { t: '', fc: '', fr: '', temp: '', spo2: '', pa: '', obs: '' }] });
  const setVital = (i, k, v) => {
    const arr = data.vitais.map((row, j) => j === i ? { ...row, [k]: v } : row);
    persist({ ...data, vitais: arr });
  };

  const addFarmaco = () => persist({ ...data, farmacos: [...data.farmacos, { nome: '', dose: '', via: '', horario: '', obs: '', itemId: '', doseMl: '' }] });
  const setFarmaco = (i, k, v) => {
    const arr = data.farmacos.map((row, j) => j === i ? { ...row, [k]: v } : row);
    persist({ ...data, farmacos: arr });
  };
  /* Rodada Custo Real — vínculo do fármaco com o ESTOQUE (padrão da
     vacina, p20): selecionar o item grava itemId + nome; a dose em mL
     (doseMl) é a quantidade consumida. No FECHAMENTO do atendimento,
     o núcleo (vt-flow) baixa doseMl do estoque uma única vez e o
     custo (dose × custo por unidade de uso) entra na decomposição do
     procedimento como 'medicação'. Sem vínculo, o fármaco é só
     registro clínico — nenhum custo é inventado. */
  const medEstoque = (() => { const d = window.VtStore && window.VtStore.getData(); return ((d && d.inventory) || []).filter((x) => x.categoria === 'Medicamento' || x.categoria === 'Vacina'); })();
  const pickFarmacoEstoque = (i, itemId) => {
    const it = medEstoque.find((x) => x.id === itemId);
    const arr = data.farmacos.map((row, j) => j === i ? { ...row, itemId: itemId || '', nome: it ? it.name : row.nome } : row);
    persist({ ...data, farmacos: arr });
  };
  const delFarmaco = (i) => persist({ ...data, farmacos: data.farmacos.filter((_, j) => j !== i) });

  const TIPOS = ['Geral inalatória', 'Geral TIVA', 'Loco-regional', 'Sedação', 'Local'];
  const ASAS = ['ASA I', 'ASA II', 'ASA III', 'ASA IV', 'ASA V'];
  const VIAS = ['IV', 'IM', 'SC', 'EV', 'PO', 'Epidural', 'Intratecal', 'Inalatória'];

  const sedProtocols = (typeof window !== 'undefined' && window.vtSedProtocols) ? (window.vtSedProtocols() || []) : [];
  const [protoSel, setProtoSel] = vtUseState('');
  const aplicarProtocolo = () => {
    const p = sedProtocols.find((x) => x.id === protoSel);
    if (!p) return;
    const viaOk = VIAS.includes(p.via) ? p.via : '';
    const obs = viaOk ? (p.obs || '') : [p.via ? ('Via: ' + p.via) : '', p.obs || ''].filter(Boolean).join(' — ');
    const row = { nome: p.nome || '', dose: p.dose || '', via: viaOk, horario: '', obs };
    const cur = data.farmacos || [];
    const soVazia = cur.length === 1 && !cur[0].nome && !cur[0].dose && !cur[0].via && !cur[0].obs;
    persist({ ...data, farmacos: soVazia ? [row] : [...cur, row] });
    setProtoSel('');
    if (window.vtToast) window.vtToast('Protocolo "' + p.nome + '" aplicado aos fármacos.', 'ok');
  };

  const preOk = data.preChecked.filter(Boolean).length;
  const posOk = data.posChecked.filter(Boolean).length;

  const inputStyle = { padding: '6px 10px', border: '1px solid var(--line)', borderRadius: 8, fontFamily: 'inherit', fontSize: 13, width: '100%', background: readOnly ? 'var(--bg)' : 'var(--card)', color: 'var(--ink)' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Cabeçalho */}
      <div style={{ background: 'var(--navy)', borderRadius: 14, padding: '16px 20px', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span style={{ fontSize: 22 }}>🩺</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>Ficha Anestésica</div>
            <div style={{ fontSize: 12.5, opacity: .75 }}>{patient ? patient.name : 'Paciente'} · {patient ? patient.species : ''}</div>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontSize: 12, opacity: .7 }}>Pré-op</div>
            <div style={{ fontWeight: 800, color: preOk === ANE_PRE_DEFAULT.length ? '#4ade80' : '#fbbf24' }}>{preOk}/{ANE_PRE_DEFAULT.length}</div>
          </div>
          <div style={{ textAlign: 'right', marginLeft: 16 }}>
            <div style={{ fontSize: 12, opacity: .7 }}>Pós-op</div>
            <div style={{ fontWeight: 800, color: posOk === ANE_POS_DEFAULT.length ? '#4ade80' : '#fbbf24' }}>{posOk}/{ANE_POS_DEFAULT.length}</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px,1fr))', gap: 10 }}>
          {[
            { label: 'Data', value: data.data, key: 'data', type: 'date' },
            { label: 'Anestesista', value: data.anestesista, key: 'anestesista' },
            { label: 'Cirurgião/Responsável', value: data.cirurgiao, key: 'cirurgiao' },
            { label: 'Procedimento', value: data.procedimento, key: 'procedimento' },
          ].map(f => (
            <div key={f.key}>
              <div style={{ fontSize: 11, opacity: .7, marginBottom: 3 }}>{f.label}</div>
              <input type={f.type || 'text'} value={f.value} onChange={e => s(f.key)(e.target.value)} readOnly={readOnly}
                style={{ ...inputStyle, background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.25)' }} />
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginTop: 10 }}>
          <div>
            <div style={{ fontSize: 11, opacity: .7, marginBottom: 3 }}>Tipo de anestesia</div>
            <select value={data.tipoAne} onChange={e => s('tipoAne')(e.target.value)} disabled={readOnly}
              style={{ ...inputStyle, background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.25)' }}>
              {TIPOS.map(t => <option key={t} style={{ color: 'var(--ink)' }}>{t}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 11, opacity: .7, marginBottom: 3 }}>Classificação ASA</div>
            <select value={data.asa} onChange={e => setAsa(e.target.value)} disabled={readOnly}
              style={{ ...inputStyle, background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.25)' }}>
              {ASAS.map(a => <option key={a} style={{ color: 'var(--ink)' }}>{a}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 11, opacity: .7, marginBottom: 3 }}>Peso p/ dose (kg)</div>
            <input value={data.pesoKg || ''} onChange={e => s('pesoKg')(e.target.value)} readOnly={readOnly}
              placeholder={kgPaciente > 0 ? (String(kgPaciente).replace('.', ',') + ' — da ficha do paciente') : 'Peso em kg'}
              title="Peso usado no cálculo de dose (mg/kg). Vazio = peso atual da ficha do paciente."
              style={{ ...inputStyle, background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.25)' }} />
          </div>
          <div>
            <div style={{ fontSize: 11, opacity: .7, marginBottom: 3 }}>Duração estimada</div>
            <input value={data.duracao} maxLength={20} onChange={e => s('duracao')(e.target.value)} readOnly={readOnly} placeholder="Ex.: 1h30min"
              style={{ ...inputStyle, background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.25)' }} />
          </div>
        </div>
      </div>

      {/* Checklists */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="vt-card" style={{ padding: '16px 18px' }}>
          <AneChecklist
            title="Checklist Pré-Operatório"
            items={ANE_PRE_DEFAULT}
            checked={data.preChecked}
            onChange={setPreCheck}
            color="var(--teal-d)"
          />
        </div>
        <div className="vt-card" style={{ padding: '16px 18px' }}>
          <AneChecklist
            title="Checklist Pós-Operatório"
            items={ANE_POS_DEFAULT}
            checked={data.posChecked}
            onChange={setPosCheck}
            color="var(--green)"
          />
        </div>
      </div>

      {/* Fármacos utilizados */}
      <div className="vt-card" style={{ padding: '16px 18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <b style={{ fontSize: 14 }}>💉 Fármacos Utilizados</b>
          {!readOnly && (
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {sedProtocols.length > 0 && (
                <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select value={protoSel} onChange={e => setProtoSel(e.target.value)} style={{ ...inputStyle, width: 'auto', maxWidth: 280 }}>
                    <option value="">Protocolo de sedação…</option>
                    {sedProtocols.map(p => (
                      <option key={p.id} value={p.id}>{[p.nome, p.especie, p.dose].filter(Boolean).join(' · ')}</option>
                    ))}
                  </select>
                  <button className="vt-btn-primary" style={{ padding: '5px 12px', fontSize: 12, opacity: protoSel ? 1 : .5 }} onClick={aplicarProtocolo} disabled={!protoSel}>Aplicar</button>
                </span>
              )}
              <button className="vt-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={addFarmaco}>+ Adicionar</button>
            </span>
          )}
        </div>
        <p style={{ fontSize: 12, color: 'var(--muted)', margin: '0 0 10px' }}>Vincule o fármaco ao <b>estoque</b> e informe a dose em <b>mL</b> para a baixa e o custo entrarem automaticamente no fechamento do atendimento (sedação entra na decomposição de custos do procedimento).</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--bg)' }}>
                {['Fármaco', 'Dose', 'Via', 'Horário', 'Observação', ''].map(h => (
                  <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: 'var(--muted)', fontSize: 12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.farmacos.map((f, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--line-2)' }}>
                  <td style={{ padding: '6px 6px' }}>
                    <input value={f.nome} maxLength={60} onChange={e => setFarmaco(i, 'nome', e.target.value)} readOnly={readOnly} placeholder="Ex.: Propofol" style={{ ...inputStyle, width: 140 }} />
                    {!readOnly && medEstoque.length > 0 && (
                      <span style={{ display: 'flex', gap: 4, marginTop: 4, alignItems: 'center' }}>
                        <select value={f.itemId || ''} onChange={e => pickFarmacoEstoque(i, e.target.value)} title="Vincular ao estoque — a baixa e o custo entram no fechamento" style={{ ...inputStyle, width: 140, fontSize: 11.5 }}>
                          <option value="">Estoque: sem vínculo</option>
                          {medEstoque.map(it => <option key={it.id} value={it.id}>{it.name}</option>)}
                        </select>
                        <input value={f.doseMl || ''} onChange={e => setFarmaco(i, 'doseMl', e.target.value)} placeholder="mL" title="Dose consumida em mL (unidade de uso do estoque)" style={{ ...inputStyle, width: 54 }} />
                      </span>
                    )}
                    {f.itemId && <span style={{ fontSize: 10.5, color: 'var(--teal)', display: 'block', marginTop: 2 }}>✓ estoque{(f.doseMl !== '' && f.doseMl != null && String(f.doseMl).trim()) ? ' · ' + f.doseMl + ' mL baixam no fechamento' : ' · informe a dose em mL'}</span>}
                  </td>
                  <td style={{ padding: '6px 6px' }}>
                    <input value={f.dose} maxLength={40} onChange={e => setFarmaco(i, 'dose', e.target.value)} readOnly={readOnly} placeholder="Ex.: 4 mg/kg" style={{ ...inputStyle, width: 100 }} />
                    {(() => { const c = doseCalc(f.dose); return c ? <span style={{ fontSize: 10.5, color: 'var(--teal)', display: 'block', marginTop: 2 }}>Dose p/ {String(kgUsado).replace('.', ',')} kg: {String(c.total).replace('.', ',')} {c.unit}</span> : null; })()}
                  </td>
                  <td style={{ padding: '6px 6px' }}>
                    <select value={f.via} onChange={e => setFarmaco(i, 'via', e.target.value)} disabled={readOnly} style={{ ...inputStyle, width: 90 }}>
                      <option value="">—</option>
                      {VIAS.map(v => <option key={v}>{v}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: '6px 6px' }}><input value={f.horario} onChange={e => setFarmaco(i, 'horario', e.target.value)} readOnly={readOnly} placeholder="HH:MM" style={{ ...inputStyle, width: 80 }} /></td>
                  <td style={{ padding: '6px 6px' }}><input value={f.obs} onChange={e => setFarmaco(i, 'obs', e.target.value)} readOnly={readOnly} placeholder="Observação" style={{ ...inputStyle, width: 160 }} /></td>
                  <td style={{ padding: '6px 6px' }}>
                    {!readOnly && data.farmacos.length > 1 && (
                      <button onClick={() => delFarmaco(i)} style={{ color: 'var(--red)', fontSize: 16, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--red)', background: 'var(--red-t)', cursor: 'pointer' }}>×</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monitoração intraoperatória */}
      <div className="vt-card" style={{ padding: '16px 18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <b style={{ fontSize: 14 }}>📊 Monitoração Intraoperatória</b>
          {!readOnly && <button className="vt-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={addVital}>+ Linha</button>}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--bg)' }}>
                {['T (min)', 'FC (bpm)', 'FR (rpm)', 'Temp (°C)', 'SpO₂ (%)', 'PA (mmHg)', 'Obs'].map(h => (
                  <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: 'var(--muted)', fontSize: 12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.vitais.map((v, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--line-2)' }}>
                  {['t', 'fc', 'fr', 'temp', 'spo2', 'pa', 'obs'].map(k => (
                    <td key={k} style={{ padding: '6px 6px' }}>
                      <input value={v[k]} onChange={e => setVital(i, k, e.target.value)} readOnly={readOnly}
                        style={{ ...inputStyle, width: k === 'obs' ? 160 : 70 }} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Intercorrências + Observações */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="vt-card" style={{ padding: '16px 18px' }}>
          <b style={{ fontSize: 14, display: 'block', marginBottom: 10 }}>⚠️ Intercorrências</b>
          <textarea value={data.intercorrencias} onChange={e => s('intercorrencias')(e.target.value)} readOnly={readOnly}
            placeholder="Registre qualquer intercorrência durante o procedimento..."
            style={{ ...inputStyle, height: 100, resize: 'vertical' }} />
        </div>
        <div className="vt-card" style={{ padding: '16px 18px' }}>
          <b style={{ fontSize: 14, display: 'block', marginBottom: 10 }}>📝 Observações Gerais</b>
          <textarea value={data.obsGeral} onChange={e => s('obsGeral')(e.target.value)} readOnly={readOnly}
            placeholder="Observações adicionais sobre o procedimento..."
            style={{ ...inputStyle, height: 100, resize: 'vertical' }} />
        </div>
      </div>

      {/* Assinatura */}
      {!readOnly && (
        <div className="vt-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!data.assinado} onChange={e => s('assinado')(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--teal)' }} />
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>
              Ficha anestésica revisada e assinada digitalmente pelo responsável
            </span>
          </label>
          {data.assinado && <span style={{ marginLeft: 'auto', color: 'var(--green)', fontWeight: 700, fontSize: 13 }}>✓ Assinada</span>}
        </div>
      )}
    </div>
  );
}

/* Expor globalmente para uso no prontuário */
window.FichaAnestesica = FichaAnestesica;
