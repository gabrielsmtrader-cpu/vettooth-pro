/* ============================================================
   VetTooth Pro — Odontograma · Passo 5 (Tratamento) e Passo 6 (Finalizar)
   Gauges interativos, painel de achados, sedação, relatório, ações
   ============================================================ */
const { useRef: ogUseRef, useState: ogUseState } = React;

/* ---- info da clínica (lê override de Configurações › Clínica, com fallback) ---- */
window.vtClinicInfo = function () {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const c = d.clinic || {};
  return {
    name: c.name || 'VetTooth Pro',
    vet: c.vet || c.responsavel || 'Dr. Gabriel Martinez',
    crmv: c.crmv || 'CRMV 62214',
    address: c.address || c.endereco || 'Rua Serra Morena, 418, Mairporã-SP',
    phone: c.phone || c.telefone || '(11) 94772-13335',
    email: c.email || 'vet.martinez@equinedentalr.com',
    instagram: c.instagram || '@martinez.vetodonto',
  };
};
const ogToast = (m, t) => { try { window.vtToast && window.vtToast(m, t || 'ok'); } catch (e) {} };
const ogMoney = (v) => Number((v || '').toString().replace(/[^\d,.-]/g, '').replace('.', '').replace(',', '.')) || 0;
const ogBRL = (n) => window.vtMoney(n);
const ogPatient = (chart) => { const d = (window.VtStore && window.VtStore.getData()) || {}; return (d.patients || []).find((p) => p.name === chart.patientName) || {}; };
const ogOwnerData = (name) => { const d = (window.VtStore && window.VtStore.getData()) || {}; return (d.owners || []).find((o) => o.name === name) || {}; };

/* ============================================================
   Gauge circular interativo (arco 270°)
   ============================================================ */
function OdGauge({ value = 0, onChange, label, unit = '%', segments, size = 104, readOnly = false, color = '#14a8a0', small = false }) {
  const ref = ogUseRef(null);
  const sz = small ? 78 : size;
  const r = (sz / 2) - (small ? 9 : 12);
  const cx = sz / 2, cy = sz / 2;
  const A0 = 135, SPAN = 270;
  const polar = (ang) => { const a = ang * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const arcPath = (t) => {
    const end = A0 + SPAN * t;
    const [x0, y0] = polar(A0), [x1, y1] = polar(end);
    const large = (SPAN * t) > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  };
  const t = Math.max(0, Math.min(1, (value || 0) / 100));
  const setFromEvent = (e) => {
    if (readOnly || !onChange || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const cxp = (e.clientX != null ? e.clientX : (e.touches && e.touches[0].clientX)) - rect.left;
    const cyp = (e.clientY != null ? e.clientY : (e.touches && e.touches[0].clientY)) - rect.top;
    const sx = cxp * (sz / rect.width), sy = cyp * (sz / rect.height);
    let ang = Math.atan2(sy - cy, sx - cx) * 180 / Math.PI;
    if (ang < A0 - 1) ang += 360;
    let nt = (ang - A0) / SPAN;
    nt = Math.max(0, Math.min(1, nt));
    onChange(Math.round(nt * 100));
  };
  const onDown = (e) => {
    if (readOnly) return;
    e.preventDefault(); setFromEvent(e);
    const mv = (ev) => setFromEvent(ev);
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const [hx, hy] = polar(A0 + SPAN * t);
  const segIdx = segments ? Math.min(segments.length - 1, Math.max(0, Math.floor(t * segments.length - 1e-9))) : 0;
  return (
    <div className={`og-gauge${small ? ' sm' : ''}`}>
      <svg ref={ref} className="og-gauge-svg" width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`} onPointerDown={onDown} style={{ cursor: readOnly ? 'default' : 'pointer', touchAction: 'none' }}>
        <path d={arcPath(1)} stroke="#e7ebf0" strokeWidth={small ? 7 : 9} fill="none" strokeLinecap="round" />
        <path d={arcPath(t || 0.0001)} stroke={color} strokeWidth={small ? 7 : 9} fill="none" strokeLinecap="round" />
        {!readOnly && <circle cx={hx} cy={hy} r={small ? 5 : 7} fill="#fff" stroke={color} strokeWidth="3" />}
        {segments
          ? <text x={cx} y={cy + 4} textAnchor="middle" className="og-gauge-seg" style={small ? { fontSize: 10 } : null}>{segments[segIdx]}</text>
          : <text x={cx} y={cy + (small ? 5 : 6)} textAnchor="middle" className="og-gauge-num" style={small ? { fontSize: 18 } : null}>{Math.round(value || 0)}<tspan className="og-gauge-unit">{unit}</tspan></text>}
      </svg>
      <div className="og-gauge-label">{label}</div>
    </div>
  );
}

const OG_GAUGES = [
  { key: 'oclusao', label: '% Oclusão', unit: '%', def: 80 },
  { key: 'molar', label: 'Ângulo Molares', segments: ['Steep', 'Normal', 'Un-Restr.'], def: 50 },
  { key: 'excursao', label: 'Excursão Lateral', segments: ['Reduzida', 'Normal', 'Ampla'], def: 50 },
  { key: 'rostral', label: 'Mov. Rostral/Caudal', segments: ['Reduzido', 'Normal', 'Amplo'], def: 50 },
  { key: 'incisor', label: 'Ângulo Incisivos', segments: ['Steep', 'Normal', 'Un-Restr.'], def: 50 },
];

function OdExamSide({ title, data, onChange, readOnly }) {
  const dd = data || {};
  return (
    <div className="og-side-card">
      <div className="og-side-title">{title}</div>
      <div className="og-gauges">
        {OG_GAUGES.map((g) => (
          <OdGauge key={g.key} label={g.label} unit={g.unit || ''} segments={g.segments}
            value={dd[g.key] != null ? dd[g.key] : g.def} readOnly={readOnly}
            onChange={readOnly ? undefined : (v) => onChange(g.key, v)} />
        ))}
      </div>
    </div>
  );
}

function OdExamGauges({ exam, onChange, readOnly }) {
  const ex = exam || {};
  return (
    <div className="og-exam-grid">
      <OdExamSide title="Lado Direito" data={ex.right || {}} onChange={(k, v) => onChange('right', k, v)} readOnly={readOnly} />
      <OdExamSide title="Lado Esquerdo" data={ex.left || {}} onChange={(k, v) => onChange('left', k, v)} readOnly={readOnly} />
    </div>
  );
}

/* grupos de achados (checkboxes) */
const OG_FIND = {
  'Incisivos': ['Tártaro', 'Diastema', 'Gancho', 'Ausente', 'Desgaste', 'Fratura'],
  'Caninos': ['Ausente', 'Gancho', 'PEED', 'CARs'],
  'Dente de Lobo': ['Presente Sup. Dir.', 'Presente Sup. Esq.', 'Presente Inf. Dir.', 'Presente Inf. Esq.'],
  'Pré-molares e Molares': ['PEED', 'Gancho', 'CARs', 'Arcada Desequilibrada', 'Ulceração Vestibular', 'Rampas', 'Ondulações'],
};

Object.assign(window, { OdGauge, OdExamGauges, OG_GAUGES, OG_FIND });
/* ============================================================
   EXAME DE OCLUSÃO PRÉ/PÓS — seleção por ícones (referência de
   Gabriel, 2026-12-14; arte em exam-icons.js / OG_EXAM_ICONS)
   Modelo novo: { inc, ros, right:{exc,mol,oc}, left:{exc,mol,oc} }
   O modelo antigo (gauges numéricos por lado) é convertido na
   leitura, sem perder os gráficos já salvos.
   ============================================================ */
const OG_EXAM_ANG = ['Normal', 'Steep', 'Reverse', 'Flat'];
const OG_EXAM_ROS = ['Un-Restricted', 'Restricted', 'None'];
const OG_EXAM_EXC = ['None', 'Restricted', 'Un-Restricted'];
const OG_EXAM_DEF = { inc: 'Normal', ros: 'Un-Restricted', right: { exc: 'Un-Restricted', mol: 'Normal', oc: 100 }, left: { exc: 'Un-Restricted', mol: 'Normal', oc: 100 } };

function ogExamNormalize(exam) {
  if (!exam || typeof exam !== 'object') return null;
  if (exam.inc != null || exam.ros != null || (exam.right && exam.right.exc != null) || (exam.left && exam.left.exc != null)) {
    const side = (s, d) => ({ exc: (s && s.exc) || d.exc, mol: (s && s.mol) || d.mol, oc: s && s.oc != null ? s.oc : d.oc });
    return { inc: exam.inc || OG_EXAM_DEF.inc, ros: exam.ros || OG_EXAM_DEF.ros, right: side(exam.right, OG_EXAM_DEF.right), left: side(exam.left, OG_EXAM_DEF.left) };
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
}

/* O exame só entra no documento se foi realmente feito: a flag nasce
   quando o usuário mexe em qualquer campo do painel. Gráficos antigos
   sem flag: formato legado (medidores) conta como feito; no formato novo,
   vale o padrão de fábrica apenas se algo difere dele. */
function ogExamDone(chart, which) {
  if (!chart) return false;
  const flag = chart[which + 'Done'];
  if (typeof flag === 'boolean') return flag;
  const exam = chart[which];
  if (!exam || typeof exam !== 'object') return false;
  const isNew = exam.inc != null || exam.ros != null || (exam.right && exam.right.exc != null) || (exam.left && exam.left.exc != null);
  if (!isNew) return true;
  const n = ogExamNormalize(exam); const d = OG_EXAM_DEF;
  return !(n.inc === d.inc && n.ros === d.ros && n.right.exc === d.right.exc && n.right.mol === d.right.mol && n.right.oc === d.right.oc && n.left.exc === d.left.exc && n.left.mol === d.left.mol && n.left.oc === d.left.oc);
}

function ogExamSet(exam, field, value) {
  const ex = ogExamNormalize(exam) || JSON.parse(JSON.stringify(OG_EXAM_DEF));
  const next = { inc: ex.inc, ros: ex.ros, right: { ...ex.right }, left: { ...ex.left } };
  if (field === 'inc') next.inc = value;
  else if (field === 'ros') next.ros = value;
  else if (field === 'excR') next.right.exc = value;
  else if (field === 'excL') next.left.exc = value;
  else if (field === 'molR') next.right.mol = value;
  else if (field === 'molL') next.left.mol = value;
  else if (field === 'ocR') next.right.oc = value;
  else if (field === 'ocL') next.left.oc = value;
  return next;
}

const ogIconKey = (prefix, v) => prefix + '-' + String(v).toLowerCase().replace(/-/g, '');

function OdExamPanel({ exam, onChange }) {
  const ex = ogExamNormalize(exam) || OG_EXAM_DEF;
  const icons = window.OG_EXAM_ICONS || {};
  const cur = (field) => field === 'inc' ? ex.inc : field === 'ros' ? ex.ros : field === 'excR' ? ex.right.exc : field === 'excL' ? ex.left.exc : field === 'molR' ? ex.right.mol : ex.left.mol;
  const opt = (field, value, icon, withLabel) => (
    <button key={field + value} className={`oe-opt${cur(field) === value ? ' sel' : ''}`} onClick={() => onChange(field, value)}>
      <img src={icons[icon]} alt={value} />
      {withLabel ? <span>{value}</span> : null}
    </button>
  );
  const angRow = (field, prefix) => <div className="oe-opts">{OG_EXAM_ANG.map((v) => opt(field, v, ogIconKey(prefix, v), false))}</div>;
  const excRow = (field) => <div className="oe-opts">{OG_EXAM_EXC.map((v) => opt(field, v, ogIconKey('exc', v), false))}</div>;
  const ocSlider = (field, val) => (
    <div>
      <div className="oe-pct"><input type="range" min="0" max="100" step="1" value={val} onChange={(e) => onChange(field, Number(e.target.value))} /></div>
      <div className="oe-pctscale"><span>0%</span><span className="v">{val}%</span><span>100%</span></div>
    </div>
  );
  return (
    <div className="oe-panel">
      <div className="oe-sec"><h3>ÂNGULO DOS INCISIVOS</h3>{angRow('inc', 'inc')}</div>
      <div className="oe-sec"><h3>MOVIMENTO ROSTRAL / CAUDAL</h3><div className="oe-opts">{OG_EXAM_ROS.map((v) => opt('ros', v, ogIconKey('ros', v), false))}</div></div>
      <div className="oe-sec"><h3>EXCURSÃO LATERAL</h3>
        <div className="oe-sides">
          <div className="oe-side">{excRow('excR')}<div className="oe-sidelab">LADO DIREITO</div></div>
          <div className="oe-side">{excRow('excL')}<div className="oe-sidelab">LADO ESQUERDO</div></div>
        </div>
      </div>
      <div className="oe-sec"><h3>ÂNGULO DOS MOLARES</h3>
        <div className="oe-sides">
          <div className="oe-side">{angRow('molR', 'mol')}<div className="oe-sidelab">LADO DIREITO</div></div>
          <div className="oe-side">{angRow('molL', 'mol')}<div className="oe-sidelab">LADO ESQUERDO</div></div>
        </div>
      </div>
      <div className="oe-sec"><h3>PORCENTAGEM DE OCLUSÃO</h3>
        <div className="oe-sides">
          <div className="oe-side">{ocSlider('ocR', ex.right.oc)}<div className="oe-sidelab">LADO DIREITO</div></div>
          <div className="oe-side">{ocSlider('ocL', ex.left.oc)}<div className="oe-sidelab">LADO ESQUERDO</div></div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   DOCUMENTO DO ODONTOGRAMA — "Notas e Prévia" (modelo aprovado
   por Gabriel em 2026-12-14): página 1 com exames pré/pós e
   cobranças, página 2 com achados e anotações, páginas de anexos.
   ============================================================ */
function OgDocHead({ clinic, dateBR }) {
  return (
    <div className="odoc-head">
      <div className="odoc-logo"><span className="odoc-logo-ic">🦷</span><span className="odoc-logo-tx">DENTALIS VET<small>Odontologia Veterinária</small></span></div>
      <div className="odoc-head-r">
        <div>Rua Serra Morena, 418, Mairiporã - SP</div>
        <div>Tel: (11) 94772-13335 · contato@dentalisvet.com</div>
        <div>@martinez.vetodonto · www.dentalisvet.com</div>
        <div className="odoc-head-date">{dateBR}</div>
      </div>
    </div>
  );
}

function OgDocGauges({ exam, bare }) {
  const icons = window.OG_EXAM_ICONS || {};
  if (!exam) return <p className="odoc-empty">Exame não registrado.</p>;
  const cell = (icon, label, value) => (
    <div className="odoc-gauge"><span>{label}</span>{icon ? <img src={icons[icon]} alt="" /> : null}<b>{value}</b></div>
  );
  const pct = (label, value) => {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    const r = 24, c = 2 * Math.PI * r, off = c * (1 - v / 100);
    return (
      <div className="odoc-gauge"><span>{label}</span>
        <svg className="odoc-ring" width="52" height="52" viewBox="0 0 52 52">
          <circle cx="26" cy="26" r={r} fill="none" stroke="#dbe3ea" strokeWidth="4" />
          <circle cx="26" cy="26" r={r} fill="none" stroke="#2f5f8f" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 26 26)" />
          <text x="26" y="30.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#2f5f8f">{v}%</text>
        </svg>
      </div>
    );
  };
  return (
    <div className="odoc-gauges" style={bare ? { border: 'none', padding: '8px 6px 6px', marginTop: 0 } : undefined}>
      {pct('Porcentagem de Oclusão', exam.right.oc)}
      {cell(ogIconKey('mol', exam.right.mol) + '-i', 'Ângulo dos Molares', exam.right.mol)}
      {cell(ogIconKey('exc', exam.right.exc) + '-i', 'Excursão Lateral', exam.right.exc)}
      {cell(ogIconKey('ros', exam.ros) + '-i', 'Movimento Rostral / Caudal', exam.ros)}
      {cell(ogIconKey('inc', exam.inc) + '-i', 'Ângulo dos Incisivos', exam.inc)}
      {cell(ogIconKey('exc', exam.left.exc) + '-i', 'Excursão Lateral', exam.left.exc)}
      {cell(ogIconKey('mol', exam.left.mol) + '-i', 'Ângulo dos Molares', exam.left.mol)}
      {pct('Porcentagem de Oclusão', exam.left.oc)}
    </div>
  );
}

function OgDocumento({ chart }) {
  const clinic = window.vtClinicInfo();
  const pData = ogPatient(chart);
  const ownerName = pData.owner || chart.clientName || '—';
  const owner = ogOwnerData(ownerName);
  const A = chart.anamnese || {};
  const dateBR = (chart.examDate || '').split('-').reverse().join('/') || new Date().toLocaleDateString('pt-BR');
  const sedRows2 = (A.sedRows || []).filter((r) => r.tempo || r.med || r.qtd);
  const sedLegacy = (chart.sedationLog || []).filter((r) => r.hora || r.med || r.dose);
  const sedRows = sedRows2.length
    ? sedRows2.map((r) => ({ h: r.tempo, m: r.med, q: r.qtd }))
    : sedLegacy.map((r) => ({ h: r.hora, m: r.med, q: r.dose + (r.obs ? ' · ' + r.obs : '') }));
  const escore = A.cgeral === 'na' ? 'n/a' : (A.cgeral != null ? A.cgeral + '/10' : '—');
  const trat = A.tratIdx != null ? (OC_TRAT[A.tratIdx] || '—') : '—';
  const pre = ogExamNormalize(chart.preExam);
  const post = ogExamNormalize(chart.postExam);
  const notas = chart.notasPrev || {};
  const temNotas = !!(notas.incisivos || notas.caninos || notas.premolares || chart.seeOverleaf);
  const f5 = chart.findings5 || {};
  const findByGroup = {};
  Object.keys(f5).forEach((k) => { const parts = k.split('::'); (findByGroup[parts[0]] = findByGroup[parts[0]] || []).push(parts[1]); });
  const toothFindings = [];
  Object.entries(chart.marks || {}).forEach(([id, arr]) => (arr || []).forEach((m) => { if (m !== 'normal') toothFindings.push(id + ' ' + (window.markMeta ? window.markMeta(m).label : m)); }));
  const items = chart.billing || [];
  const totalBill = items.reduce((s, it) => s + ogMoney(it.price), 0);
  const charge = chart.charge || {};
  const findingsCount = Object.keys(f5).length + toothFindings.length;
  const treatVal = charge.treatment != null ? charge.treatment : totalBill;
  const callVal = charge.callback != null ? charge.callback : findingsCount * 70;
  const taxVal = chart.imposto ? (treatVal + callVal) * OG_IMPOSTO : 0;
  const grand = treatVal + callVal + taxVal;
  const retIdx = charge.returnIdx || 0;
  let proxTxt = '';
  if (chart.nextAppt && chart.nextAppt.date) proxTxt = 'Retorno agendado — ' + chart.nextAppt.date.split('-').reverse().join('/');
  else if (retIdx > 0 && chart.examDate) { const d = new Date(chart.examDate + 'T12:00:00'); d.setDate(d.getDate() + OG_RETURN_DAYS[retIdx]); proxTxt = 'Próxima Consulta: ' + OG_RETURN[retIdx] + ' — ' + d.toLocaleDateString('pt-BR'); }
  let chartImg = chart.chartSnapshot || null;
  if (!chartImg) { try { chartImg = gxLoadStore(chart.patientName || '').current; } catch (e) { chartImg = null; } }
  if (!chartImg) chartImg = chart.drawing || null;
  const photos = chart.photos || [];
  const verse = <div className="odoc-verse">Lembrem-se do SENHOR, seu Deus. É ele que lhes dá força para serem bem-sucedidos, a fim de confirmar a aliança solene que fez com seus antepassados, como hoje se vê. Deuteronômio 8:18</div>;
  const notaSec = (titulo, texto) => texto ? (
    <div className="odoc-nota-sec"><h5>{titulo}</h5>{String(texto).split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>• {l.replace(/^•\s*/, '')}</p>)}</div>
  ) : null;
  return (
    <div className="og-doc">
      {/* ---------- PÁGINA 1 ---------- */}
      <div className="odoc-page">
        <OgDocHead clinic={clinic} dateBR={dateBR} />
        <div className="odoc-grid">
          <div><span>Cliente</span><b>{ownerName}</b></div>
          <div><span>Celular</span><b>{owner.phone || '—'}</b></div>
          <div><span>Telefone</span><b>{owner.phone2 || owner.tel || '—'}</b></div>
          <div><span>Endereço</span><b>{owner.address || '—'}</b></div>
          <div><span>Cavalo</span><b>{chart.patientName || '—'}</b></div>
          <div><span>Sexo</span><b>{pData.sex || '—'}</b></div>
          <div><span>Raça</span><b>{pData.breed || '—'}</b></div>
          <div><span>Idade</span><b>{pData.age || '—'}</b></div>
          <div><span>Ano Nasc.</span><b>{pData.birthYear || '—'}</b></div>
          <div><span>Cor</span><b>{pData.color || '—'}</b></div>
        </div>
        <div className="odoc-vetline"><span>Veterinário: <b>{clinic.vet} · CRMV/SP 62214</b></span><span>Clínica: <b>{clinic.name}</b></span></div>
        <div className="odoc-sec-t">Sedação</div>
        {sedRows.length ? (
          <table className="odoc-table">
            <thead><tr><th>Horário</th><th>Sedação</th><th>Quantidade</th></tr></thead>
            <tbody>{sedRows.map((r, i) => <tr key={i}><td>{r.h || '—'}</td><td>{r.m || '—'}</td><td>{r.q || '—'}</td></tr>)}</tbody>
          </table>
        ) : <p className="odoc-empty">Sem registro de sedação.</p>}
        <div className="odoc-sedmeta">
          <span>{A.sedNotas ? 'Observações da sedação: ' + A.sedNotas : 'Observações da sedação: —'}</span>
          <span>Escore de condição <b>{escore}</b></span>
        </div>
        <div className="odoc-duo">
          <div className="odoc-box grow"><div className="odoc-sec-t">Anotações Clínicas</div><p>{A.notas || '—'}</p></div>
          <div className="odoc-box"><div className="odoc-sec-t">Último Tratamento</div><p className="odoc-center"><b>{trat}</b></p></div>
        </div>
        {ogExamDone(chart, 'preExam') && <OgDocGauges exam={pre} />}
        {chartImg
          ? <img className="odoc-chart" src={chartImg} alt="Odontograma" />
          : <p className="odoc-empty">Gráfico ainda não salvo — use “Adicionar/Salvar” no Passo 3 para incluir o desenho aqui.</p>}
        {ogExamDone(chart, 'postExam') && (
          <div className="odoc-poswrap">
            <div className="odoc-posbar"><span>Lado Direito</span><b>Avaliação Pós-Atendimento</b><span>Lado Esquerdo</span></div>
            <OgDocGauges exam={post} bare />
          </div>
        )}
        <div className="odoc-bottom">
          <div className="odoc-blank"></div>
          <div className="odoc-side">
            <div className="odoc-box"><div className="odoc-sec-t">Anotações</div><p>{temNotas ? 'Veja no verso' : '—'}</p></div>
            <div className="odoc-box"><div className="odoc-sec-t">Anexos</div><p>{photos.length ? '✓ ' + photos.length + ' foto(s)' : '—'}</p></div>
            <div className="odoc-bill">
              <div><span>Cobranças</span><b>{ogBRL(treatVal)}</b></div>
              <div><span>Deslocamento</span><b>{ogBRL(callVal)}</b></div>
              <div><span>Imposto</span><b>{ogBRL(taxVal)}</b></div>
              <div className="tot"><span>Total</span><b>{ogBRL(grand)}</b></div>
            </div>
            <div className="odoc-next">{proxTxt ? <span>{proxTxt}</span> : <span>Próxima Consulta: —</span>}{charge.paid ? <span className="odoc-paid">✓ Pago</span> : null}</div>
          </div>
        </div>
        <div className="odoc-sign"><div className="odoc-sign-line"></div><div>{clinic.vet}</div><div className="odoc-sign-crmv">CRMV/SP 62214</div></div>
        {verse}
      </div>
      {/* ---------- PÁGINA 2 ---------- */}
      <div className="odoc-page">
        <OgDocHead clinic={clinic} dateBR={dateBR} />
        <div className="odoc-cols">
          <div className="odoc-col">
            <div className="odoc-sec-t">Achados</div>
            {Object.keys(OG_FIND).map((g) => (
              <div key={g} className="odoc-find">
                <div className="odoc-find-h">{g}</div>
                {(findByGroup[g] || []).length
                  ? (findByGroup[g] || []).map((it, i) => <p key={i}>{String(it).toUpperCase()}</p>)
                  : <p className="odoc-dash">—</p>}
              </div>
            ))}
            <div className="odoc-find">
              <div className="odoc-find-h">Other</div>
              {chart.findingsOther ? <p>{chart.findingsOther}</p> : <p className="odoc-dash">—</p>}
              {toothFindings.length ? <p>{toothFindings.join(' · ')}</p> : null}
            </div>
          </div>
          <div className="odoc-col">
            <div className="odoc-sec-t">ANOTAÇÕES</div>
            {notaSec('INCISIVOS', notas.incisivos)}
            {notaSec('CANINOS', notas.caninos)}
            {notaSec('PRÉ-MOLARES E MOLARES', notas.premolares)}
            {chart.seeOverleaf ? notaSec('GERAIS', chart.seeOverleaf) : null}
            {!temNotas ? <p className="odoc-empty">Sem anotações.</p> : null}
          </div>
        </div>
        {verse}
      </div>
      {/* ---------- ANEXOS ---------- */}
      {photos.length > 0 && (
        <div className="odoc-page">
          <OgDocHead clinic={clinic} dateBR={dateBR} />
          <div className="odoc-sec-t">ATTACHMENTS</div>
          <div className="odoc-photos">
            {photos.map((p) => (
              <figure key={p.id} className="odoc-photo"><img src={p.url} alt={p.name || 'Foto'} /><figcaption>{p.name || 'Foto'}</figcaption></figure>
            ))}
          </div>
          {verse}
        </div>
      )}
    </div>
  );
}


/* ============================================================
   PASSO 5 — TRATAMENTO
   ============================================================ */
const P5_FIELDS = [
  { key: 'anamnese', label: 'Anamnese', ph: 'Histórico, queixa principal, evolução…' },
  { key: 'achadosOral', label: 'Achados do Exame Oral', ph: 'O que foi observado no exame clínico oral…' },
  { key: 'tratamento', label: 'Tratamento Realizado', ph: 'Procedimentos executados na sessão…' },
  { key: 'medicacoes', label: 'Medicações / Sedação', ph: 'Fármacos, doses e protocolo de sedação…' },
  { key: 'recomendacoes', label: 'Recomendações Pós-Atendimento', ph: 'Cuidados, dieta, retorno…' },
  { key: 'observacoes', label: 'Observações Gerais', ph: 'Outras observações relevantes…' },
];

const OG_NOTA_SECTIONS = [
  { key: 'incisivos', label: 'INCISIVOS', ph: 'Anotações dos incisivos…' },
  { key: 'caninos', label: 'CANINOS', ph: 'Anotações dos caninos…' },
  { key: 'premolares', label: 'PRÉ-MOLARES E MOLARES', ph: 'Anotações de pré-molares e molares…' },
];

function OdTratamentoStep({ chart, setChart, commit, go }) {
  const [openMeasures, setOpenMeasures] = ogUseState(false);
  const set = (k, v) => setChart((c) => ({ ...c, [k]: v }));
  const laudo = chart.laudo || {};
  const setLaudo = (k, v) => setChart((c) => ({ ...c, laudo: { ...(c.laudo || {}), [k]: v } }));
  const setExam = (side, k, v) => setChart((c) => { const ex = { ...(c.preExam || { right: {}, left: {} }) }; ex[side] = { ...(ex[side] || {}), [k]: v }; return { ...c, preExam: ex, preExamDone: true }; });
  const setExamField = (field, v) => setChart((c) => ({ ...c, preExam: ogExamSet(c.preExam, field, v), preExamDone: true }));
  const setNotaPrev = (k, v) => setChart((c) => ({ ...c, notasPrev: { ...(c.notasPrev || {}), [k]: v } }));
  const loadPrevNotas = () => { try { const d = (window.VtStore && window.VtStore.getData()) || {}; const h = (d.odontoHistory || {})[chart.patientName] || []; const prev = h[0] && h[0].data; if (prev && prev.notasPrev && (prev.notasPrev.incisivos || prev.notasPrev.caninos || prev.notasPrev.premolares)) { setChart((c) => ({ ...c, notasPrev: { ...prev.notasPrev } })); ogToast('Anotações do gráfico anterior carregadas.', 'ok'); } else ogToast('Nenhuma anotação anterior deste paciente.', 'err'); } catch (e) { ogToast('Nenhuma anotação anterior deste paciente.', 'err'); } };
  const f5 = chart.findings5 || {};
  const toggleF = (grp, item) => { const key = grp + '::' + item; setChart((c) => { const n = { ...(c.findings5 || {}) }; if (n[key]) delete n[key]; else n[key] = true; return { ...c, findings5: n }; }); };
  const sed = chart.sedationLog || [];
  const setSed = (i, k, v) => setChart((c) => ({ ...c, sedationLog: (c.sedationLog || []).map((r, j) => j === i ? { ...r, [k]: v } : r) }));
  const addSed = () => setChart((c) => ({ ...c, sedationLog: [...(c.sedationLog || []), { hora: '', med: '', dose: '', obs: '' }] }));
  const delSed = (i) => setChart((c) => ({ ...c, sedationLog: (c.sedationLog || []).filter((_, j) => j !== i) }));
  const fileRef = ogUseRef(null);
  const onFiles = (e) => {
    const files = [...e.target.files];
    files.forEach((file) => { const rd = new FileReader(); rd.onload = () => setChart((c) => ({ ...c, photos: [...(c.photos || []), { id: 'PH' + Date.now() + Math.random().toString(36).slice(2, 6), name: file.name, url: rd.result }] })); rd.readAsDataURL(file); });
    e.target.value = '';
  };
  const removePhoto = (id) => setChart((c) => ({ ...c, photos: (c.photos || []).filter((p) => p.id !== id) }));
  const items = chart.billing || [];
  const total = items.reduce((s, it) => s + ogMoney(it.price), 0);

  // dados para a prévia do laudo
  const clinic = window.vtClinicInfo();
  const pData = ogPatient(chart);
  const owner = pData.owner || chart.clientName || '—';
  const dateBR = (chart.examDate || '').split('-').reverse().join('/') || new Date().toLocaleDateString('pt-BR');
  const doPrint = () => { ogToast('Gerando PDF do laudo…'); setTimeout(() => window.print(), 300); };

  return (
    <div className="od-step-pane p5-pane">
      <h2>Tratamento <span className="od-badge">Passo 5</span></h2>
      <p>Achados clínicos à esquerda — a prévia do laudo PDF à direita atualiza em tempo real.</p>

      <div className="p5-grid">
        {/* ---------------- PAINEL ESQUERDO ---------------- */}
        <div className="p5-left">

          {/* Anotações por seção — alimentam a página 2 do documento (Notas e Prévia) */}
          <div className="od-card">
            <div className="og-block-head"><h3>Anotações</h3><button className="od-add-item" onClick={loadPrevNotas}>+ LOAD PREVIOUS</button></div>
            {OG_NOTA_SECTIONS.map((s) => (
              <label key={s.key} className="p5-field" style={{ display: 'block', marginBottom: 10 }}>
                <span>{s.label}</span>
                <textarea className="od-note" style={{ minHeight: 64, width: '100%' }} placeholder={s.ph} value={(chart.notasPrev || {})[s.key] || ''} onChange={(e) => setNotaPrev(s.key, e.target.value)} />
              </label>
            ))}
          </div>
          {/* Medidas Clínicas (colapsável) — preserva gauges, achados, sedação, cobrança */}
          <div className="od-card p5-collapse">
            <button className={`p5-collapse-head${openMeasures ? ' open' : ''}`} onClick={() => setOpenMeasures((v) => !v)}>
              <span><b>Medidas Clínicas</b><i>Gauges, achados por grupo, sedação e cobrança</i></span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            {openMeasures && (
              <div className="p5-collapse-body">
                <div className="og-block">
                  <div className="og-block-head"><h3>Examinação Pré-Atendimento</h3><span className="og-hint">Arraste para ajustar</span></div>
                  <OdExamPanel exam={chart.preExam} onChange={setExamField} />
                </div>
                <div className="og-block">
                  <div className="og-block-head"><h3>Achados por Grupo</h3></div>
                  <div className="og-find-groups">
                    {Object.entries(OG_FIND).map(([grp, list]) => (
                      <div key={grp} className="og-find-group">
                        <div className="og-find-title">{grp}</div>
                        <div className="og-find-chips">
                          {list.map((item) => { const on = !!f5[grp + '::' + item]; return (
                            <button key={item} className={`og-find-chip${on ? ' on' : ''}`} onClick={() => toggleF(grp, item)}>
                              <span className="og-find-box">{on ? '✓' : ''}</span>{item}
                            </button>
                          ); })}
                        </div>
                      </div>
                    ))}
                    <div className="og-find-group">
                      <div className="og-find-title">Outros</div>
                      <textarea className="od-note" style={{ minHeight: 60 }} placeholder="Outros achados (campo livre)..." value={chart.findingsOther || ''} onChange={(e) => set('findingsOther', e.target.value)} />
                      <div className="og-photos">
                        {(chart.photos || []).map((p) => (
                          <div key={p.id} className="og-photo"><img src={p.url} alt={p.name} /><button className="og-photo-x" onClick={() => removePhoto(p.id)}>×</button></div>
                        ))}
                        <button className="og-photo-add" onClick={() => fileRef.current && fileRef.current.click()}>
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
                          <span>Adicionar Foto</span>
                        </button>
                        <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={onFiles} />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="og-block">
                  <div className="og-block-head"><h3>Notas de Sedação</h3><button className="od-add-item" onClick={addSed}>+ Adicionar linha</button></div>
                  <div className="og-sed">
                    <div className="og-sed-row og-sed-head"><span>Hora</span><span>Medicamento</span><span>Dose</span><span>Observação</span><span></span></div>
                    {sed.map((r, i) => (
                      <div key={i} className="og-sed-row">
                        <input value={r.hora} placeholder="00:00" onChange={(e) => setSed(i, 'hora', e.target.value)} />
                        <input value={r.med} placeholder="Ex.: Detomidina" onChange={(e) => setSed(i, 'med', e.target.value)} />
                        <input value={r.dose} placeholder="mg / mL" onChange={(e) => setSed(i, 'dose', e.target.value)} />
                        <input value={r.obs} placeholder="Observação" onChange={(e) => setSed(i, 'obs', e.target.value)} />
                        <button className="og-sed-x" onClick={() => delSed(i)}>×</button>
                      </div>
                    ))}
                    {sed.length === 0 && <p className="od-bottom-empty" style={{ padding: '10px 2px' }}>Nenhum medicamento registrado.</p>}
                  </div>
                </div>
                <div className="og-block">
                  <div className="og-block-head"><h3>Tratamento &amp; Cobrança</h3></div>
                  {items.map((it, i) => (
                    <div key={i} className="od-bill-row">
                      <input value={it.desc} placeholder="Procedimento" onChange={(e) => commit((c) => ({ ...c, billing: c.billing.map((x, k) => k === i ? { ...x, desc: e.target.value } : x) }))} />
                      <input className="od-bill-price" value={it.price} placeholder="R$ 0,00" onChange={(e) => commit((c) => ({ ...c, billing: c.billing.map((x, k) => k === i ? { ...x, price: window.maskMoney ? window.maskMoney(e.target.value) : e.target.value } : x) }))} />
                    </div>
                  ))}
                  <button className="od-add-item" onClick={() => commit((c) => ({ ...c, billing: [...(c.billing || []), { desc: '', price: '' }] }))}>+ Adicionar item</button>
                  <div className="od-bill-total"><span>Total</span><strong>{ogBRL(total)}</strong></div>
                </div>
              </div>
            )}
          </div>

          {/* Achados Clínicos (campos de texto do laudo) */}
          <div className="od-card">
            <div className="og-block-head"><h3>Achados Clínicos</h3></div>
            <div className="p5-fields">
              {P5_FIELDS.map((f) => (
                <label key={f.key} className="p5-field">
                  <span>{f.label}</span>
                  <textarea value={laudo[f.key] || ''} placeholder={f.ph} onChange={(e) => setLaudo(f.key, e.target.value)} />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* ---------------- PAINEL DIREITO — PRÉVIA DO LAUDO ---------------- */}
        <div className="p5-right">
          <div className="p5-right-head laudo-noprint">
            <span>Prévia do Laudo PDF</span>
            <button className="og-act pdf" onClick={doPrint}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M8 11l4 4 4-4M5 21h14" /></svg> Exportar PDF</button>
          </div>
          <div className="p5-paper-scroll"><OgDocumento chart={chart} /></div>
        </div>
      </div>

      <div className="od-step-actions laudo-noprint"><button className="od-back-btn" onClick={() => go('achados')}>← Anterior</button><button className="od-next" onClick={() => go('finalizar')}>Próximo →</button></div>
    </div>
  );
}

/* ============================================================
   PASSO 6 — COBRANÇA E NOTIFICAÇÕES DE LIGAR DE VOLTA
   (layout Pimbury Dental · cards de cobrança + ações laterais)
   ============================================================ */
const OG_IMPOSTO = 0.06; // 6% adicionado ao total quando "Imposto (NF)" está marcado
const OG_RETURN = ['Nenhum', '1 Semana', '2 Meses', '3 Meses', '6 Meses', '9 Meses', '1 Ano', '18 Meses', '24 Meses'];
const OG_RETURN_DAYS = [0, 7, 60, 90, 180, 270, 365, 547, 730];

function OdFinalizarStep({ chart, setChart, go, onSave }) {
  const [waOpen, setWaOpen] = ogUseState(false);
  const [previewOpen, setPreviewOpen] = ogUseState(false);
  const [apptOpen, setApptOpen] = ogUseState(false);
  const set = (k, v) => setChart((c) => ({ ...c, [k]: v }));
  const setExam = (side, k, v) => setChart((c) => { const ex = { ...(c.postExam || { right: {}, left: {} }) }; ex[side] = { ...(ex[side] || {}), [k]: v }; return { ...c, postExam: ex, postExamDone: true }; });
  const setExamField = (field, v) => setChart((c) => ({ ...c, postExam: ogExamSet(c.postExam, field, v), postExamDone: true }));
  const clinic = window.vtClinicInfo();
  const pData = ogPatient(chart);
  const owner = pData.owner || chart.clientName || '—';
  const ownerData = ogOwnerData(owner);
  const phone = ownerData.phone || '';
  const items = chart.billing || [];
  const total = items.reduce((s, it) => s + ogMoney(it.price), 0);
  const sed = (chart.sedationLog || []).filter((r) => r.med || r.dose || r.hora);
  const f5 = chart.findings5 || {};
  const findByGroup = {};
  Object.keys(f5).forEach((k) => { const [g, item] = k.split('::'); (findByGroup[g] = findByGroup[g] || []).push(item); });
  // achados do odontograma (dentes marcados)
  const toothFindings = [];
  Object.entries(chart.marks || {}).forEach(([id, arr]) => arr.forEach((m) => { if (m !== 'normal') toothFindings.push({ id, label: (window.markMeta ? window.markMeta(m).label : m) }); }));
  const dateBR = (chart.examDate || '').split('-').reverse().join('/');

  const doExport = () => { ogToast('Gerando PDF do relatório…'); setTimeout(() => window.print(), 300); };
  const fileRef = ogUseRef(null);
  const onFiles = (e) => { const files = [...e.target.files]; files.forEach((file) => { const rd = new FileReader(); rd.onload = () => setChart((c) => ({ ...c, photos: [...(c.photos || []), { id: 'PH' + Date.now() + Math.random().toString(36).slice(2, 6), name: file.name, url: rd.result }] })); rd.readAsDataURL(file); }); e.target.value = ''; };
  const removePhoto = (id) => setChart((c) => ({ ...c, photos: (c.photos || []).filter((p) => p.id !== id) }));

  const cobranca = () => {
    if (!total) { ogToast('Adicione itens de cobrança no Passo 5.', 'err'); return; }
    if (!window.VtStore) { ogToast('Financeiro indisponível.', 'err'); return; }
    const d = window.VtStore.getData() || {}; const fin = d.fin || { tx: [] };
    const tx = { id: 'T' + Date.now().toString(36), kind: 'receita', desc: 'Odontograma — ' + (chart.patientName || 'paciente'), patient: chart.patientName || '', cat: 'Odontograma', value: total, date: chart.examDate || new Date().toISOString().slice(0, 10), status: 'pendente', method: null, paidAt: null, nf: !!chart.imposto };
    window.VtStore.setData({ fin: { ...fin, tx: [tx, ...(fin.tx || [])] } });
    ogToast('Cobrança lançada em Financeiro › Receitas.');
  };
  const waText = `Olá, ${owner}! Aqui é da ${clinic.name} (${clinic.vet}). Segue a cobrança do atendimento odontológico de ${chart.patientName || 'seu animal'}${dateBR ? ' realizado em ' + dateBR : ''}: total de ${ogBRL(total)}. Qualquer dúvida estou à disposição. Obrigado!`;
  const openWa = () => { const digits = (phone || '').replace(/\D/g, ''); const url = 'https://wa.me/' + (digits ? '55' + digits : '') + '?text=' + encodeURIComponent(waText); window.open(url, '_blank'); };

  const metricLabel = (g) => { const seg = g.segments; return (val) => seg ? seg[Math.min(seg.length - 1, Math.max(0, Math.floor((val / 100) * seg.length - 1e-9)))] : Math.round(val) + (g.unit || ''); };

  /* ---- cobranças ---- */
  const charge = chart.charge || {};
  const setCharge = (k, v) => setChart((c) => ({ ...c, charge: { ...(c.charge || {}), [k]: v } }));
  const findingsCount = Object.keys(f5).length + toothFindings.length;
  const autoCallback = findingsCount * 70; // valor sugerido a partir dos achados do Passo 5
  const treatVal = charge.treatment != null ? charge.treatment : total;
  const callVal = charge.callback != null ? charge.callback : autoCallback;
  const taxVal = chart.imposto ? (treatVal + callVal) * OG_IMPOSTO : 0;
  const grand = treatVal + callVal + taxVal;
  const refreshTreat = () => { setCharge('treatment', total); ogToast('Cobrança de tratamento recalculada.'); };
  const refreshCall = () => { setCharge('callback', autoCallback); ogToast('Chamar cobrança recalculada dos achados.'); };

  const togglePaid = (on) => {
    setCharge('paid', on);
    if (on && grand && window.VtStore) {
      const d = window.VtStore.getData() || {}; const fin = d.fin || { tx: [] };
      const tx = { id: 'T' + Date.now().toString(36), kind: 'receita', desc: 'Odontograma — ' + (chart.patientName || 'paciente'), patient: chart.patientName || '', cat: 'Odontograma', value: grand, date: chart.examDate || new Date().toISOString().slice(0, 10), status: 'pago', method: charge.paidCode ? 'Ref. ' + charge.paidCode : 'À vista', paidAt: new Date().toISOString().slice(0, 10), nf: !!chart.imposto };
      window.VtStore.setData({ fin: { ...fin, tx: [tx, ...(fin.tx || [])] } });
      ogToast('Pagamento de ' + ogBRL(grand) + ' registrado em Financeiro.');
    }
  };

  const setReturn = (idx) => {
    setCharge('returnIdx', idx);
    if (window.VtStore && chart.patientName) {
      const d = window.VtStore.getData() || {}; const prefs = { ...(d.callbackPrefs || {}) };
      const days = OG_RETURN_DAYS[idx];
      prefs[chart.patientName] = idx > 0 ? { label: OG_RETURN[idx], due: new Date(Date.now() + days * 864e5).toISOString().slice(0, 10) } : null;
      window.VtStore.setData({ callbackPrefs: prefs });
    }
  };

  const saveDraft = () => { if (onSave) onSave(); ogToast('Rascunho salvo.'); };
  const saveChart = () => { if (onSave) onSave(); ogToast('Gráfico salvo no histórico do paciente.'); };

  const sendMsg = () => {
    const idx = charge.returnIdx || 0;
    const ret = idx > 0 ? ` Recomendamos retorno em ${OG_RETURN[idx]}.` : '';
    const pago = charge.paid ? ' Pagamento confirmado, obrigado!' : '';
    const msg = `Olá ${owner}, o atendimento de ${chart.patientName || 'seu animal'} foi concluído. Total: ${ogBRL(grand)}.${ret}${pago} — ${clinic.name}`;
    const digits = (phone || '').replace(/\D/g, '');
    window.open('https://wa.me/' + (digits ? '55' + digits : '') + '?text=' + encodeURIComponent(msg), '_blank');
    if (!charge.paid) cobranca();
  };

  return (
    <div className="od-step-pane p6-pane">
      <h2>Cobrança e Notificações de Ligar de Volta <span className="od-badge">Passo 6</span></h2>
      <p>Defina as cobranças, registre o pagamento e agende o retorno do paciente.</p>

      <div className="p6-grid">
        <div className="p6-main">
          {/* 1. Cobranças de Tratamento */}
          <div className="od-card p6-card">
            <div className="p6-card-label">Cobranças de Tratamento</div>
            <div className="p6-card-sub">Cobrança total dos tratamentos no gráfico. Digite o valor a descontar.</div>
            <div className="p6-money">
              <span className="p6-cur">R$</span>
              <input type="number" step="0.01" min="0" value={Number.isFinite(treatVal) ? treatVal : 0} onChange={(e) => setCharge('treatment', parseFloat(e.target.value) || 0)} />
              <button className="p6-refresh" onClick={refreshTreat} title="Recalcular do gráfico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5" /></svg></button>
            </div>
          </div>

          {/* 2. Chamar Cobrança */}
          <div className="od-card p6-card">
            <div className="p6-card-label">Chamar Cobrança</div>
            <div className="p6-card-sub">Se taxa normal é definida, este será exibido. Digite o valor a descontar.</div>
            <div className="p6-money">
              <span className="p6-cur">R$</span>
              <input type="number" step="0.01" min="0" value={Number.isFinite(callVal) ? callVal : 0} onChange={(e) => setCharge('callback', parseFloat(e.target.value) || 0)} />
              <button className="p6-refresh" onClick={refreshCall} title="Recalcular dos achados"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5" /></svg></button>
            </div>
          </div>

          {/* 3. Total */}
          <div className="od-card p6-card p6-total-card">
            <div className="p6-card-label strong">Total</div>
            <div className="p6-card-sub">Total cobrado ao cliente. Imposto será adicionado automaticamente se selecionado.</div>
            <div className="p6-total-val">{ogBRL(grand)}{taxVal ? <span className="p6-tax">inclui {ogBRL(taxVal)} de imposto</span> : null}</div>
            <div className="p6-paid-row">
              <span className={`p6-paid-check${charge.paid ? ' on' : ''}`}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg></span>
              <span className="p6-paid-label">Pago?</span>
              <input className="p6-paid-code" placeholder="Nº / código" value={charge.paidCode || ''} onChange={(e) => setCharge('paidCode', e.target.value)} />
              <button className={`p6-toggle${charge.paid ? ' on' : ''}`} role="switch" aria-checked={!!charge.paid} onClick={() => togglePaid(!charge.paid)}><span className="p6-toggle-dot" /></button>
            </div>
          </div>

          {/* 4. Notificação de ligar de volta */}
          <div className="od-card p6-card">
            <div className="p6-card-label">Notificação de ligar de volta</div>
            <div className="p6-card-sub">Quando avisar o responsável para retornar ao consultório.</div>
            <input className="p6-slider" type="range" min="0" max={OG_RETURN.length - 1} step="1" value={charge.returnIdx || 0} style={{ '--fill': ((charge.returnIdx || 0) / (OG_RETURN.length - 1) * 100) + '%' }} onChange={(e) => setReturn(parseInt(e.target.value, 10))} />
            <div className="p6-slider-ticks">
              {OG_RETURN.map((r, i) => <span key={r} className={(charge.returnIdx || 0) === i ? 'on' : ''}>{r}</span>)}
            </div>
          </div>
        </div>

        {/* ---------------- PAINEL LATERAL DIREITO ---------------- */}
        <div className="p6-side">
          <button className="p6-sbtn outline" onClick={() => setPreviewOpen(true)}>Visualização do Gráfico</button>
          <button className="p6-sbtn outline" onClick={() => setApptOpen(true)}>Marcar Consulta</button>
          <button className="p6-sbtn navy" onClick={saveDraft}>Save Draft</button>
          <button className="p6-sbtn navy" onClick={saveChart}>Gráfico Salvar</button>
          <button className="p6-sbtn send" onClick={sendMsg}><svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.4A10 10 0 1 0 12 2zm-2.7 6c.2 0 .4 0 .5.4l.7 1.7c0 .2 0 .3 0 .5-.1.2-.1.3-.2.5l-.4.5c-.1.2-.3.3-.1.6.7.9 1.4 1.2 2.1 1.5.2.1.4.1.5-.1l.6-.8c.2-.2.4-.2.6-.1l1.6.8c.3.1.5.2.5.3.1.1.1.6-.1 1.2-.2.6-1.2 1.1-1.7 1.2-.5.1-1 .2-3.2-.6-2.7-1-4.4-3.7-4.5-3.9-.1-.1-1-1.3-1-2.6 0-1.2.7-1.7.9-2.1.2-.4.5-.4.7-.4z" /></svg> Enviar</button>
        </div>
      </div>

      {/* ===== Modal "Visualização do Gráfico": pós-atendimento + relatório completo (preservados) ===== */}
      {previewOpen && (
      <div className="og-modal-bg og-noprint" onClick={() => setPreviewOpen(false)}>
      <div className="p6-preview" onClick={(e) => e.stopPropagation()}>
      <div className="og-modal-head"><h3>Visualização do Gráfico</h3><button className="od-panel-x" onClick={() => setPreviewOpen(false)}>×</button></div>

      {/* Pós-atendimento */}
      <div className="od-card og-block">
        <div className="og-block-head"><h3>Examinação Pós-Atendimento</h3><span className="og-hint">Após o procedimento — para comparação antes × depois</span></div>
        <OdExamPanel exam={chart.postExam} onChange={setExamField} />
      </div>

      {/* RELATÓRIO */}
      <OgDocumento chart={chart} />

        {/* See overleaf */}
        <div className="og-rep-sec">Notas Adicionais (See overleaf)</div>
        <textarea className="od-note" style={{ minHeight: 70 }} placeholder="Anotações adicionais para o verso do relatório..." value={chart.seeOverleaf || ''} onChange={(e) => set('seeOverleaf', e.target.value)} />

        {/* Attachments */}
        <div className="og-rep-sec">Attachments — Fotos do Procedimento</div>
        <div className="og-photos">
          {(chart.photos || []).map((p) => <div key={p.id} className="og-photo"><img src={p.url} alt={p.name} /><button className="og-photo-x og-noprint" onClick={() => removePhoto(p.id)}>×</button></div>)}
          {(chart.photos || []).length === 0 && <p className="og-rep-empty">Nenhuma foto anexada.</p>}
        </div>

        <div className="og-rep-total"><span>Total do atendimento</span><strong>{ogBRL(grand)}</strong></div>
      {/* ações dentro da visualização */}
      <div className="og-actions og-noprint">
        <button className="og-act pdf" onClick={doExport}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M8 11l4 4 4-4M5 21h14" /></svg> Exportar PDF</button>
        <button className="og-act anexo" onClick={() => fileRef.current && fileRef.current.click()}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8" /></svg> Anexo</button>
        <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={onFiles} />
        <label className="og-act imposto"><input type="checkbox" checked={!!chart.imposto} onChange={(e) => set('imposto', e.target.checked)} /><span className="og-imp-box">{chart.imposto ? '✓' : ''}</span> Imposto (NF)</label>
      </div>
      </div>{/* /p6-preview */}
      </div>
      )}

      {/* ===== Modal "Marcar Consulta" ===== */}
      {apptOpen && (
        <div className="og-modal-bg og-noprint" onClick={() => setApptOpen(false)}>
          <div className="og-modal" onClick={(e) => e.stopPropagation()}>
            <div className="og-modal-head"><h3>Marcar Consulta</h3><button className="od-panel-x" onClick={() => setApptOpen(false)}>×</button></div>
            <p className="og-modal-sub">Agendar retorno de <b>{chart.patientName || 'paciente'}</b> com {clinic.vet}.</p>
            <div className="p6-appt-row">
              <label className="p6-appt-f"><span>Data</span><input type="date" value={(chart.nextAppt || {}).date || ''} onChange={(e) => set('nextAppt', { ...(chart.nextAppt || {}), date: e.target.value })} /></label>
              <label className="p6-appt-f"><span>Hora</span><input type="time" value={(chart.nextAppt || {}).time || ''} onChange={(e) => set('nextAppt', { ...(chart.nextAppt || {}), time: e.target.value })} /></label>
            </div>
            <div className="og-modal-actions">
              <button className="od-back-btn" onClick={() => setApptOpen(false)}>Cancelar</button>
              <button className="og-act cobranca" onClick={() => { setApptOpen(false); ogToast('Consulta de retorno agendada para ' + (((chart.nextAppt || {}).date || '').split('-').reverse().join('/') || 'data definida') + '.'); }}>Agendar</button>
            </div>
          </div>
        </div>
      )}

      <div className="od-step-actions laudo-noprint"><button className="od-back-btn" onClick={() => go('tratamento')}>← Anterior</button><button className="od-back-btn" onClick={() => go('odontograma')}>Voltar ao odontograma</button></div>

      {waOpen && (
        <div className="og-modal-bg og-noprint" onClick={() => setWaOpen(false)}>
          <div className="og-modal" onClick={(e) => e.stopPropagation()}>
            <div className="og-modal-head"><h3>Chamar cobrança via WhatsApp</h3><button className="od-panel-x" onClick={() => setWaOpen(false)}>×</button></div>
            <p className="og-modal-sub">Para: <b>{owner}</b>{phone ? ' · ' + phone : ' · (sem telefone cadastrado)'}</p>
            <textarea className="od-note" style={{ minHeight: 130 }} defaultValue={waText} id="og-wa-text" />
            <div className="og-modal-actions">
              <button className="od-back-btn" onClick={() => setWaOpen(false)}>Cancelar</button>
              <button className="og-act whats" onClick={openWa}>Abrir WhatsApp</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   PASSO 2 — CONDIÇÕES E REGISTRO DE SEDAÇÃO  (OdCondicoesStep)
   Referência de Gabriel (2026-12-14): Escore de Condição em slider
   1–10 + n/a · Último Tratamento em slider por categorias ·
   Anamnese (270) com LOAD PREVIOUS · Sedação com toggle:
   Veterinário Presente (Clínica + Nome do Veterinário),
   4 linhas fixas Horário · Sedação (+) · Quantidade e Anotações.
   ============================================================ */
const OC_SED_MEDS = ['DETOMIDINA', 'BUTORFANOL', 'ROMIFIDINA', 'ACEPROMAZINA', 'XILAZINA', 'MIDAZOLAM', 'KETAMINA', 'PROPOFOL'];
const OC_COND = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'n/a'];
const OC_TRAT = ['1 Semana', '1 Mês', '3 Meses', '6 Meses', '9 Meses', '12 Meses', 'Nunca', 'Desconhecido', 'n/a'];

function OdCondicoesStep({ chart, setChart, go }) {
  const A = chart.anamnese || {};
  const sA = (k) => (v) => setChart((c) => ({ ...c, anamnese: { ...(c.anamnese || {}), [k]: v } }));

  /* Escore de Condição: slider único 1–10 + n/a (n/a é a última posição) */
  const condIdx = (A.cgeral == null || A.cgeral === 'na') ? OC_COND.length - 1
    : Math.max(0, Math.min(9, Number(A.cgeral) - 1));
  const setCondIdx = (i) => sA('cgeral')(i === OC_COND.length - 1 ? 'na' : i + 1);

  /* Último Tratamento: slider por categorias (índice gravado, como antes) */
  const tratIdx = A.tratIdx == null ? OC_TRAT.length - 1 : A.tratIdx;

  /* Anamnese */
  const notas = A.notas || '';
  const carregarAnterior = () => {
    try {
      const d = (window.VtStore && window.VtStore.getData()) || {};
      const h = (d.odontoHistory || {})[chart.patientName] || [];
      const prev = h[0] && h[0].data;
      const txt = prev && (prev.clinicalNotes || (prev.anamnese && prev.anamnese.notas) || prev.notas);
      if (txt) { sA('notas')(String(txt).slice(0, 270)); ogToast('Anamnese do último atendimento carregada.', 'ok'); }
      else ogToast('Nenhuma anamnese anterior para este paciente.', 'err');
    } catch (e) { ogToast('Nenhuma anamnese anterior para este paciente.', 'err'); }
  };

  /* ---- sedação ---- */
  const sed = !!A.sedacao;
  const vet = A.sedVet || { local: '', nome: '' };
  const setVet = (k, v) => setChart((c) => ({ ...c, anamnese: { ...(c.anamnese || {}), sedVet: { local: '', nome: '', ...(c.anamnese && c.anamnese.sedVet || {}), [k]: v } } }));
  const [extraMeds, setExtraMeds] = ogUseState([]);
  const baseRows = A.sedRows || [];
  const rows = [0, 1, 2, 3].map((i) => baseRows[i] || { tempo: '', med: '', qtd: '' });
  const setRow = (i, k, v) => {
    const next = rows.map((r, j) => j === i ? { ...r, [k]: v } : r);
    sA('sedRows')(next);
  };
  const medOptionsFor = (r) => {
    const list = [...OC_SED_MEDS, ...extraMeds];
    if (r.med && !list.includes(r.med)) list.push(r.med);
    return list;
  };
  const addMed = (i) => {
    const name = prompt('Nome da nova sedação para adicionar à lista:');
    if (!name || !name.trim()) return;
    const nm = name.trim();
    if (!OC_SED_MEDS.includes(nm) && !extraMeds.includes(nm)) setExtraMeds([...extraMeds, nm]);
    setRow(i, 'med', nm);
  };
  const sedNotas = A.sedNotas || '';

  return (
    <div className="od-step-pane">
      <h2>Condições e Registro de Sedação <span className="od-badge">Passo 2</span></h2>

      {/* Escore de Condição + Último Tratamento */}
      <div className="od-card">
        <div className="od-slider-block">
          <h4 className="od-slider-title">Escore de Condição</h4>
          <div className="od-slider-scale">{OC_COND.map((v, i) => <span key={i} className={i === condIdx ? 'on' : ''} onClick={() => setCondIdx(i)}>{v}</span>)}</div>
          <input type="range" className="od-range" min="0" max={OC_COND.length - 1} value={condIdx} onChange={(e) => setCondIdx(Number(e.target.value))} />
        </div>
        <div className="od-slider-block" style={{ marginTop: 22 }}>
          <h4 className="od-slider-title">Último Tratamento</h4>
          <div className="od-slider-scale">{OC_TRAT.map((v, i) => <span key={i} className={i === tratIdx ? 'on' : ''} onClick={() => sA('tratIdx')(i)}>{v}</span>)}</div>
          <input type="range" className="od-range" min="0" max={OC_TRAT.length - 1} value={tratIdx} onChange={(e) => sA('tratIdx')(Number(e.target.value))} />
        </div>
      </div>

      {/* Anamnese */}
      <div className="od-card" style={{ marginTop: 14 }}>
        <div className="oc-hist-head">
          <span className="oc-hist-title">Anamnese</span>
          <span className="oc-hist-right">
            <span className="oc-hist-count2">({notas.length}/270)</span>
            <button className="oc-load-prev" onClick={carregarAnterior}>+ LOAD PREVIOUS</button>
          </span>
        </div>
        <textarea className="oc-hist-ta" rows="4" maxLength={270} value={notas}
          onChange={(e) => sA('notas')(e.target.value)} />
      </div>

      {/* Sedação */}
      <div className="oc-sed-card">
        <div className="oc-sed-top">
          <h4>Sedação</h4>
          <button className={`oc-sed-toggle${sed ? ' on' : ''}`} role="switch" aria-checked={sed} onClick={() => sA('sedacao')(!sed)}><i /></button>
        </div>
        {sed && (
          <div className="oc-sed-body">
            <div>
              <div className="oc-vet-presente">Veterinário Presente</div>
              <div className="oc-vet-row">
                <label className="oc-vet-f">
                  <input value={vet.local} placeholder="Clínica" onChange={(e) => setVet('local', e.target.value)} />
                </label>
                <label className="oc-vet-f">
                  <input value={vet.nome} placeholder="Nome do Veterinário" onChange={(e) => setVet('nome', e.target.value)} />
                </label>
              </div>
            </div>
            <div className="oc-sed-table">
              {rows.map((r, i) => (
                <div key={i} className="oc-sed-trow">
                  <input value={r.tempo} placeholder="Horário" onChange={(e) => setRow(i, 'tempo', e.target.value)} />
                  <div className="oc-sed-med">
                    <select value={r.med} onChange={(e) => setRow(i, 'med', e.target.value)}>
                      <option value="">Sedação</option>
                      {medOptionsFor(r).map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <button className="oc-sed-plus" onClick={() => addMed(i)} title="Adicionar nova sedação à lista">+</button>
                  </div>
                  <input value={r.qtd} placeholder="Quantidade" onChange={(e) => setRow(i, 'qtd', e.target.value)} />
                </div>
              ))}
            </div>
            <input className="oc-sed-notas" value={sedNotas} placeholder="Anotações" onChange={(e) => sA('sedNotas')(e.target.value)} />
          </div>
        )}
      </div>

      <div className="od-step-actions"><button className="od-back-btn" onClick={() => go('paciente')}>← Anterior</button><button className="od-next" onClick={() => go('odontograma')}>Próximo →</button></div>
    </div>
  );
}

/* ============================================================
   PASSO 3 — GRÁFICO VISUAL  (OdGraficoStep)
   SpeciesArch (cão/gato) ou BaseSvgChart (equino) como fundo +
   camada <canvas> para desenho livre, formas, marcadores e símbolos.
   ============================================================ */
const GX_TOOLS = [
  { id: 'pencil', g: '✎', label: 'Lápis' },
  { id: 'eraser', g: '◇', label: 'Borracha' },
  { id: 'tooth-fill', g: '▰', label: 'Pintar dente inteiro' },
  { id: 'fcircle', g: '●', label: 'Preenchimento livre' },
  { id: 'circle', g: '○', label: 'Círculo' },
  { id: 'line', g: '╱', label: 'Linha' },
  { id: 'arrow', g: '↗', label: 'Seta' },
];
const GX_MARKERS = [
  { id: 'mk-atr', g: '◣', label: 'ATR / ETR' },
  { id: 'mk-sharp', g: '∠', label: 'Bordas afiadas' },
  { id: 'mk-ramp', g: '▲', label: 'Rampas' },
  { id: 'mk-hook', g: '◥', label: 'Ganchos' },
  { id: 'mk-protub', g: '≡', label: 'Altura do dente / ausência' },
  { id: 'mk-wave', g: '≈', label: 'Ondulações' },
  { id: 'mk-incis', g: '⊕', label: 'Incisivos' },
  { id: 'mk-move', g: '✛', label: 'Mover / rotacionar' },
  { id: 'mk-frac', g: '⚡', label: 'Fratura' },
];
const GX_STATUS = [
  { id: 'st-diastema', g: '‖', label: 'Diastema' },
  { id: 'st-wolf', g: '⊙', label: 'Dente de lobo' },
  { id: 'st-caps', g: 'C', label: 'Capas' },
  { id: 'st-ulcer', g: 'U', label: 'Ulceração' },
  { id: 'st-tartar', g: 'T', label: 'Tártaro' },
];
const GX_GLYPH = {};
[...GX_MARKERS, ...GX_STATUS].forEach((s) => { GX_GLYPH[s.id] = s.g; });
const GX_COLORS = ['#111111', '#ef4444', '#2a6fdb', '#1f8a5b', '#e8852b'];
const gxIsStamp = (t) => t && (t.startsWith('mk-') || t.startsWith('st-'));
const GX_CLINICAL = { 'mk-atr':'atr', 'mk-sharp':'sharp', 'mk-ramp':'ramp', 'mk-hook':'hook', 'mk-wave':'wave', 'mk-frac':'fracture' };
// Ciclos observados nos recursos e seletores do Pimbury Dental:
// ATR/ETR = 3 estados; rampa e gancho = 6; borda afiada = 4;
// onda = 5 padrões por lado (superior + inferior juntos) e o 6º toque
// volta ao normal — conferido nos prints de referência (2026-12-15).
// Os booleanos continuam sendo gravados para abrir prontuários anteriores.
const GX_CLINICAL_CYCLES = {
  'mk-atr': ['atr', 3],
  'mk-sharp': ['sharp', 4],
  'mk-ramp': ['ramp', 6],
  'mk-hook': ['hook', 6],
  'mk-wave': ['wave', 5],
};
function gxClinicalEdit(previous, tool, color) {
  const next = { ...previous, color };
  if (tool === 'mk-frac-cycle') {
    next.fractureStage = ((previous.fractureMode === 'cycle' ? Number(previous.fractureStage) || 0 : 0) + 1) % 5;
    next.fractureMode = 'cycle';
    next.fracture = next.fractureStage !== 0;
  } else if (tool === 'mk-protub') {
    // Observed in the live reference: normal -> increased -> reduced -> absent.
    // Preserve the existing boolean fields so saved charts need no migration.
    next.missing = false; next.growth = false; next.reduced = false;
    if (previous.missing) { /* Return to normal. */ }
    else if (previous.reduced) next.missing = true;
    else if (previous.growth) next.reduced = true;
    else next.growth = true;
  } else if (GX_CLINICAL_CYCLES[tool]) {
    const [finding, maxStage] = GX_CLINICAL_CYCLES[tool];
    const stageKey = finding + 'Stage';
    const legacyStage = previous[finding] ? 1 : 0;
    const current = Number.isFinite(Number(previous[stageKey])) ? Number(previous[stageKey]) : legacyStage;
    next[stageKey] = (Math.max(0, Math.min(maxStage, current)) + 1) % (maxStage + 1);
    next[finding] = next[stageKey] !== 0;
  } else if (GX_CLINICAL[tool]) next[GX_CLINICAL[tool]] = !previous[GX_CLINICAL[tool]];
  return next;
}
function gxWaveSideToothIds(toothId) {
  const quadrant = String(toothId || '')[0];
  const quadrants = quadrant === '1' || quadrant === '4' ? ['1','4'] : quadrant === '2' || quadrant === '3' ? ['2','3'] : [];
  return quadrants.flatMap(q => [6,7,8,9,10,11].map(position => q + String(position).padStart(2, '0')));
}
function gxClinicalTargetIds(toothId, tool) {
  const id = String(toothId || '');
  const quadrant = id[0];
  const position = Number(id.slice(1));
  if (['mk-atr','mk-sharp','mk-ramp','mk-hook','mk-wave'].includes(tool) && (position < 6 || position > 11)) return [];
  if (tool === 'mk-hook' && position !== 6 && position !== 11) return [];
  if (tool === 'mk-wave') return gxWaveSideToothIds(id);
  if (tool === 'mk-sharp') return [6,7,8,9,10,11].map(value => quadrant + String(value).padStart(2, '0'));
  return [id];
}

// Arquivos fornecidos pelo usuário: o tratamento monocromático acontece apenas
// na apresentação. Os originais permanecem intactos para rastreabilidade.
const GX_REFERENCE_ICONS = {
  'mk-atr': ['atr-etr', 44, 0, 0],
  'mk-protub': ['protuberancia', 52, 0, 0],
  'mk-incis': ['incisivos', 54, 0, 0],
  'mk-hook': ['gancho', 52, 0, 0],
  'st-diastema': ['diastema', 52, 0, 0],
  'st-wolf': ['dente-lobo', 46, 0, 0],
  'st-tartar': ['tartaro', 44, 0, 0],
};
const gxIconData = {};
function GxToolIcon({ id }) {
  const reference = GX_REFERENCE_ICONS[id];
  const uid = React.useId().replace(/:/g, '');
  const [imageData, setImageData] = React.useState(null);
  React.useEffect(() => {
    let active = true;
    if (!reference) return;
    const name = reference[0];
    if (!gxIconData[name]) gxIconData[name] = fetch(`assets/toolbar-reference/${name}.jpeg`).then(r => { if (!r.ok) throw Error('Ícone'); return r.blob(); }).then(blob => new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); }));
    gxIconData[name].then(data => { if (active) setImageData(data); }).catch(() => {});
    return () => { active = false; };
  }, [id]);
  if (reference && imageData) return <svg className="gx-tool-icon" width="27" height="27" viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <filter id={`threshold-${uid}`} colorInterpolationFilters="sRGB"><feComponentTransfer>
        {['R','G','B'].map(channel => React.createElement(`feFunc${channel}`, { key:channel, type:'discrete', tableValues:'0 0 0 0 0 0 0 0 1' }))}
      </feComponentTransfer></filter>
      <mask id={`symbol-${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24" style={{ maskType:'luminance' }}>
        <image href={imageData} x={(24-reference[1])/2} y={(24-reference[1])/2} width={reference[1]} height={reference[1]} preserveAspectRatio="xMidYMid meet" filter={`url(#threshold-${uid})`} />
      </mask>
    </defs>
    <rect width="24" height="24" fill="currentColor" mask={`url(#symbol-${uid})`} />
  </svg>;
  const strokeProps = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
  let icon = null;
  switch (id) {
    case 'pencil': icon = <><path d="M5 19l1.2-4.2L16.8 4.2l3 3L9.2 17.8 5 19Z" /><path d="m14.8 6.2 3 3M6.2 14.8l3 3" /></>; break;
    case 'eraser': icon = <><path d="m5 15 8.7-10 5.3 4.6-8.1 9.3H7.7L5 16.5Z" /><path d="m10.8 8.4 5.2 4.5M10.9 18.9H20" /></>; break;
    case 'tooth-fill': icon = <><path d="m7 5 9 9-5.7 5.7a2.1 2.1 0 0 1-3 0l-3-3a2.1 2.1 0 0 1 0-3L12 6" /><path d="M4.8 13.4h10.8" /><path d="M18.7 14.8c0 0-2.1 2.5-2.1 3.8a2.1 2.1 0 1 0 4.2 0c0-1.3-2.1-3.8-2.1-3.8Z" fill="currentColor" stroke="none" /></>; break;
    case 'fcircle': icon = <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none" /></>; break;
    case 'circle': icon = <circle cx="12" cy="12" r="8" />; break;
    case 'line': icon = <path d="M5 19 19 5" />; break;
    case 'arrow': icon = <><path d="M5 19 19 5" /><path d="M12 5h7v7" /></>; break;
    case 'mk-atr': icon = <path d="M4 16h4v-5l3 2 3-2v5h6v3H4Z" fill="currentColor" stroke="none" />; break;
    case 'mk-sharp': icon = <path d="m5 18 4.2-9 3.1 5 2.4-7 4.3 11Z" fill="currentColor" stroke="none" />; break;
    case 'mk-ramp': icon = <path d="M5 18V8l14 10Z" fill="currentColor" stroke="none" />; break;
    case 'mk-hook': icon = <path d="M5 8c1.2 6.3 5 10 14 10H5Z" fill="currentColor" stroke="none" />; break;
    case 'mk-protub': icon = <><path d="M5 9h14v5H5Z" fill="currentColor" stroke="none" /><path d="M9 20v-4m0 4-2-2m2 2 2-2M15 20v-4m0 4-2-2m2 2 2-2" /></>; break;
    case 'mk-wave': icon = <><path d="M3 9c2.2-2.5 4.5-2.5 6.7 0s4.5 2.5 6.7 0 3.8-2.2 5.6-.6" /><path d="M3 14c2.2-2.5 4.5-2.5 6.7 0s4.5 2.5 6.7 0 3.8-2.2 5.6-.6" /></>; break;
    case 'mk-incis': icon = <><path d="M5 8c0 3 2 5 4.5 5S14 11 14 8" /><path d="M10 16c0-3 2-5 4.5-5S19 13 19 16" /></>; break;
    case 'mk-move': icon = <><path d="M12 3v18M3 12h18" /><path d="m12 3-3 3m3-3 3 3m6 6-3-3m3 3-3 3m-6 6-3-3m3 3 3-3M3 12l3-3m-3 3 3 3" /></>; break;
    case 'mk-frac': icon = <path d="m14 3-9 11h6l-1 7 9-11h-6Z" fill="currentColor" stroke="none" />; break;
    case 'st-diastema': icon = <><path d="M8 4v16M14 4v16M5 7h3M5 12h3M14 7h4M14 12h4" /><path d="M11 4v16" strokeDasharray="1.5 2.5" /></>; break;
    case 'st-wolf': icon = <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none" /></>; break;
    case 'st-caps': icon = <><circle cx="12" cy="12" r="8" fill="currentColor" stroke="none" /><text x="12" y="15.3" textAnchor="middle" fontSize="10" fontWeight="900" fill="var(--gx-icon-cutout,#101112)" stroke="none">C</text></>; break;
    case 'st-ulcer': icon = <><circle cx="12" cy="12" r="8" fill="currentColor" stroke="none" /><text x="12" y="15.3" textAnchor="middle" fontSize="10" fontWeight="900" fill="var(--gx-icon-cutout,#101112)" stroke="none">U</text></>; break;
    case 'st-tartar': icon = <><path d="M4 14c1.5-5 14.5-5 16 0l-2 5H6Z" fill="currentColor" stroke="none" /><text x="12" y="17" textAnchor="middle" fontSize="9" fontWeight="900" fill="var(--gx-icon-cutout,#101112)" stroke="none">T</text></>; break;
    default: icon = <circle cx="12" cy="12" r="7" />;
  }
  return <svg className="gx-tool-icon" width="27" height="27" viewBox="0 0 24 24" aria-hidden="true" {...strokeProps}>{icon}</svg>;
}

/* ─── Rodada Cota do Exame (p78) ────────────────────────────
   A imagem composta do gráfico (PNG de ~171–308 mil caracteres)
   NÃO é o exame: o conteúdo clínico vive nos dados estruturados
   (marks/status/gmarks/toothFills/clinicalByTooth/viewEdits) e na
   camada de desenho à mão (drawing). A imagem é só PRÉVIA —
   para a miniatura, para o documento e para a tela — e prévia
   não precisa de PNG em tamanho cheio: JPEG de até 880px de
   largura (q0.8) mede 60–81 mil caracteres na captura real
   (contra 293.878 do PNG) com números e marcações legíveis
   (calibração no harness da rodada). gxPreviewDe converte;
   qualquer falha devolve a imagem original — salvar nunca
   depende da conversão. */
function gxPreviewDe(url) {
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

/* O drawing (camada à mão livre) é a ÚNICA parte do gráfico que
   não se remonta dos dados — fica em PNG com transparência.
   Duas podas seguras: (1) camada VAZIA (nenhum traço — o PNG de
   um canvas transparente de 1390×511 mede ~59 mil caracteres)
   vira null; (2) só quando ele é enorme (>120 mil caracteres) a
   cópia GRAVADA é reduzida à metade (a tela continua desenhando
   ela esticada no mesmo tamanho; traço de anotação tolera a
   redução, número e marcação NÃO passam por aqui). */
function gxDrawingParaGravar(drawing) {
  return new Promise((resolve) => {
    try {
      if (!drawing || typeof drawing !== 'string') { resolve(null); return; }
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

/* p78 — a leitura aceita os dois formatos do arquivo de
   gráficos: o legado (current/currentData + list) e o novo (só
   list — current e currentData ERAM a mesma imagem e os mesmos
   dados da primeira entrada da lista, gravados duas vezes:
   ~353 mil caracteres de duplicata por paciente). */
function gxLoadStore(name) {
  try {
    const d = (window.VtStore && window.VtStore.getData()) || {};
    const s = ((d.odontoGraficos || {})[name]) || null;
    if (!s) return { current: null, currentData: null, list: [] };
    const list = Array.isArray(s.list) ? s.list : [];
    const first = list[0] || {};
    return {
      current: s.current || first.url || null,
      currentData: s.currentData || first.data || null,
      list,
    };
  } catch (e) { return { current: null, currentData: null, list: [] }; }
}
function gxSaveStore(name, url, data) {
  try {
    if (!window.VtStore || !name) return false;
    const d = window.VtStore.getData();
    if (!d) return false;
    const all = { ...(d.odontoGraficos || {}) };
    const prev = gxLoadStore(name);
    const entry = { date: new Date().toLocaleDateString('pt-BR'), url, data };
    /* p78 — grava UMA cópia: a entrada no topo da lista. O
       current/currentData duplicados não são mais gravados
       (gxLoadStore os deriva da lista). */
    all[name] = { list: [entry, ...(prev.list || [])].slice(0, 12) };
    window.VtStore.setData({ odontoGraficos: all });
    return (gxLoadStore(name).current === url);
  } catch (e) { return false; }
}

function OdGraficoStep({ chart, setChart, species, useSpeciesArch, isEquine, BaseSvgChart, selectedId, onToothClick, selectedTooth, setStatus, toggleFinding, setNote, setSeverity, onClosePanel, layers, setLayers, go }) {
  const archSize = useSpeciesArch && window.SpeciesArchSize ? window.SpeciesArchSize(species) : null;
  const CW = archSize ? archSize.width : (useSpeciesArch ? 880 : 1390);
  const CH = archSize ? archSize.height : (useSpeciesArch ? 560 : 511);
  const canvasRef = React.useRef(null);
  const ctxRef = React.useRef(null);
  const undoRef = React.useRef([]);
  const actionsRef = React.useRef([]);
  const draftRef = React.useRef(null);
  const pendingRef = React.useRef(null);
  const drawingRef = React.useRef(undefined);
  const [tool, setTool] = React.useState('select');
  const [color, setColor] = React.useState('#ef4444');
  const [size, setSize] = React.useState(3);
  const [canUndo, setCanUndo] = React.useState(false);
  const [showIncisor, setShowIncisor] = React.useState(false);
  const [showIncisMenu, setShowIncisMenu] = React.useState(false);
  const [showAttach, setShowAttach] = React.useState(false);
  const [lastCapture, setLastCapture] = React.useState(null);
  const [prevOpen, setPrevOpen] = React.useState(false);
  const [examTab, setExamTab] = React.useState(null);
  const [activeView, setActiveView] = React.useState(null);
  const name = chart.patientName || '';
  const dateBR = (chart.examDate || '').split('-').reverse().join('/') || new Date().toLocaleDateString('pt-BR');

  React.useEffect(() => {
    const c = canvasRef.current; if (!c) return;
    c.width = CW; c.height = CH;
    ctxRef.current = c.getContext('2d');
    drawingRef.current = undefined;
    undoRef.current = []; setCanUndo(false);
  }, [CW, CH]);

  // O canvas também faz parte do prontuário: não apenas da tela montada.
  React.useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    if (drawingRef.current === chart.drawing) return;
    drawingRef.current = chart.drawing;
    let active = true;
    if (!chart.drawing) ctx.clearRect(0, 0, CW, CH);
    else {
      const img = new Image();
      img.onload = () => { if (active) { ctx.clearRect(0, 0, CW, CH); ctx.drawImage(img, 0, 0, CW, CH); } };
      img.src = chart.drawing;
    }
    return () => { active = false; };
  }, [CW, CH, chart.drawing]);
  const persistDrawing = () => {
    const drawing = canvasRef.current.toDataURL('image/png');
    drawingRef.current = drawing;
    setChart((c) => ({ ...c, drawing }));
  };

  const getPos = (e) => {
    const c = canvasRef.current; const rect = c.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (c.width / rect.width), y: (e.clientY - rect.top) * (c.height / rect.height) };
  };
  const snapshot = () => ctxRef.current.getImageData(0, 0, CW, CH);
  const restore = (img) => ctxRef.current.putImageData(img, 0, 0);
  const pushUndo = () => { try { undoRef.current.push(snapshot()); if (undoRef.current.length > 20) undoRef.current.shift(); setCanUndo(true); } catch (e) {} };
  const pushDraw = () => { pushUndo(); actionsRef.current.push({ t: 'draw' }); };
  const doUndo = () => {
    const a = actionsRef.current.pop();
    if (!a) { const s = undoRef.current.pop(); if (s) { restore(s); persistDrawing(); } setCanUndo(false); return; }
    if (a.t === 'mark') { removeMark(a.id); }
    else if (a.t === 'fill') { restoreToothFill(a.toothId, a.previous); }
    else if (a.t === 'remove-mark') { setChart((c) => ({ ...c, gmarks: [...(c.gmarks || []), a.mark] })); }
    else if (a.t === 'clinical') setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [a.toothId]:a.previous } }));
    else if (a.t === 'clinical-batch') setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), ...a.previousByTooth } }));
    else if (a.t === 'position') setChart(c => ({ ...c, viewEdits:{ ...(c.viewEdits || {}), [a.viewKey]:a.previous } }));
    else if (a.t === 'clear') {
      const s = undoRef.current.pop(); if (s) restore(s);
      setChart((c) => ({ ...c, gmarks: a.gmarks, toothFills: a.toothFills, clinicalByTooth:a.clinicalByTooth || {}, viewEdits:a.viewEdits || {} }));
    }
    else { const s = undoRef.current.pop(); if (s) restore(s); }
    persistDrawing();
    setCanUndo(actionsRef.current.length > 0);
  };
  const drawDataURL = (url, undo) => { const img = new Image(); img.onload = () => { const ctx = ctxRef.current; if (undo) pushDraw(); ctx.clearRect(0, 0, CW, CH); ctx.drawImage(img, 0, 0, CW, CH); persistDrawing(); }; img.src = url; };

  /* ---- marcações por dente (camada SVG removível) ---- */
  const addMark = (m) => { actionsRef.current.push({ t: 'mark', id: m.id }); setCanUndo(true); setChart((c) => ({ ...c, gmarks: [...(c.gmarks || []), m] })); };
  const removeMark = (id) => { actionsRef.current = actionsRef.current.filter((a) => a.id !== id); setChart((c) => ({ ...c, gmarks: (c.gmarks || []).filter((m) => m.id !== id) })); };
  const eraseMark = (mark) => {
    actionsRef.current.push({ t: 'remove-mark', mark });
    setChart((c) => ({ ...c, gmarks: (c.gmarks || []).filter((m) => m.id !== mark.id) }));
    setCanUndo(true);
  };
  const toothAtPoint = (clientX, clientY) => {
    const canvas = canvasRef.current;
    const previousEvents = canvas.style.pointerEvents;
    try {
      // O canvas cobre a arte: retire-o SOMENTE do hit-test, sem alterar o desenho.
      canvas.style.pointerEvents = 'none';
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const g = el.closest && el.closest('[data-tooth]');
        if (g && canvas.parentElement.contains(g)) { const r = el.getBoundingClientRect(); return { toothId: g.getAttribute('data-tooth'), viewKey:g.getAttribute('data-view'), cx: r.left + r.width / 2, cy: r.top + r.height / 2, rect:{ left:r.left, top:r.top, width:r.width, height:r.height } }; }
      }
      // Nunca atribua um clique vazio ao número mais próximo: isso pode
      // registrar uma alteração no dente errado.
    } catch (e) {} finally { canvas.style.pointerEvents = previousEvents; }
    return null;
  };
  const restoreToothFill = (toothId, value) => setChart((c) => {
    const toothFills = { ...(c.toothFills || {}) };
    if (value) toothFills[toothId] = value; else delete toothFills[toothId];
    return { ...c, toothFills };
  });
  const paintTooth = (toothId) => {
    const previous = (chart.toothFills || {})[toothId] || null;
    const next = previous === color ? null : color;
    actionsRef.current.push({ t: 'fill', toothId, previous });
    setCanUndo(true);
    restoreToothFill(toothId, next);
    const numericId = Number(toothId);
    const tooth = (window.SpeciesTeeth && window.SpeciesTeeth[toothId]) || window.EquiData.makeTooth(Math.floor(numericId / 100), numericId % 100);
    onToothClick(tooth);
  };
  const applyClinical = (toothId, viewKey) => {
    const cycleFracture = isEquine && tool === 'mk-frac';
    if (cycleFracture && !/^equine-(0|2)-(40|50|54|57|61|65|69|71|73|75|77|79)$/.test(viewKey || '')) {
      ogToast('A fratura é aplicada na vista oclusal dos dentes posteriores.', 'err'); return;
    }
    const previous = { ...((chart.clinicalByTooth || {})[toothId] || {}) };
    const targetIds = isEquine ? gxClinicalTargetIds(toothId, tool) : [toothId];
    if (!targetIds.length) {
      ogToast(tool === 'mk-hook' ? 'O gancho é aplicado apenas nos dentes posteriores terminais.' : 'Esta ferramenta é aplicada nos dentes posteriores.', 'err');
      return;
    }
    if (isEquine && targetIds.length > 1) {
      const finding = GX_CLINICAL[tool];
      const toothIds = targetIds;
      const previousByTooth = Object.fromEntries(toothIds.map(id => [id, { ...((chart.clinicalByTooth || {})[id] || {}) }]));
      const anchor = gxClinicalEdit(previous, tool, color);
      actionsRef.current.push({ t:'clinical-batch', previousByTooth }); setCanUndo(true);
      setChart(c => {
        const clinicalByTooth = { ...(c.clinicalByTooth || {}) };
        toothIds.forEach(id => { clinicalByTooth[id] = { ...previousByTooth[id], color, [finding + 'Stage']:anchor[finding + 'Stage'], [finding]:anchor[finding] }; });
        return { ...c, clinicalByTooth };
      });
      const id = Number(toothId);
      onToothClick(window.EquiData.makeTooth(Math.floor(id / 100), id % 100));
      return;
    }
    actionsRef.current.push({ t:'clinical', toothId, previous }); setCanUndo(true);
    setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [toothId]:gxClinicalEdit(previous, cycleFracture ? 'mk-frac-cycle' : tool, color) } }));
    const id = Number(toothId);
    onToothClick((window.SpeciesTeeth && window.SpeciesTeeth[toothId]) || window.EquiData.makeTooth(Math.floor(id / 100), id % 100));
  };
  const configureFracture = patch => {
    if (!selectedId) return;
    const previous = { ...((chart.clinicalByTooth || {})[selectedId] || {}) };
    actionsRef.current.push({ t:'clinical', toothId:selectedId, previous }); setCanUndo(true);
    setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [selectedId]:{ ...previous, fracture:true, ...patch } } }));
  };
  const adjustFragment = (field, delta) => {
    if (!selectedId) return;
    const previous = { ...((chart.clinicalByTooth || {})[selectedId] || {}) };
    actionsRef.current.push({ t:'clinical', toothId:selectedId, previous }); setCanUndo(true);
    const value = field === 'reset' ? null : (previous[field] || 0) + delta;
    const next = field === 'reset'
      ? { ...previous, fragmentX:0, fragmentY:0, fragmentAngle:0 }
      : { ...previous, [field]:value };
    setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [selectedId]:next } }));
  };
  const activateTooth = (tooth, viewKey) => {
    if (viewKey) setActiveView(viewKey);
    if (tool === 'tooth-fill') paintTooth(String(tooth.triadan || tooth.id));
    else if (GX_CLINICAL[tool] || tool === 'mk-protub') applyClinical(String(tooth.triadan || tooth.id), viewKey);
    else if (tool === 'mk-move') { setActiveView(viewKey); onToothClick(tooth); }
    else onToothClick(tooth);
  };
  const adjustIncisor = (axis, delta) => {
    if (!activeView || !/^equine-1-/.test(activeView) || !/^[1-4]0[1-3]$/.test(String(selectedId))) return;
    const previous = { ...((chart.viewEdits || {})[activeView] || {}) };
    actionsRef.current.push({ t:'position', viewKey:activeView, previous }); setCanUndo(true);
    const next = axis === 'reset' ? {} : { ...previous, [axis]:(previous[axis] || 0)+delta };
    setChart(c => ({ ...c, viewEdits:{ ...(c.viewEdits || {}), [activeView]:next } }));
  };

  const stamp = (ctx, t, x, y) => {
    ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${Math.max(20, size * 8)}px 'Hanken Grotesk', sans-serif`;
    ctx.fillText(GX_GLYPH[t] || '?', x, y); ctx.restore();
  };
  const drawLine = (ctx, x0, y0, x1, y1, arrow) => {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (arrow) { const a = Math.atan2(y1 - y0, x1 - x0); const h = Math.max(11, ctx.lineWidth * 3.2);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - h * Math.cos(a - 0.42), y1 - h * Math.sin(a - 0.42));
      ctx.moveTo(x1, y1); ctx.lineTo(x1 - h * Math.cos(a + 0.42), y1 - h * Math.sin(a + 0.42)); ctx.stroke(); }
  };

  const onDown = (e) => {
    if (tool === 'select') return;
    e.preventDefault();
    const { x, y } = getPos(e); const ctx = ctxRef.current;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = size; ctx.globalCompositeOperation = 'source-over';
    if (tool === 'mk-incis') { setShowIncisMenu(true); return; }
    if (tool === 'mk-frac' && !isEquine) {
      const hit = toothAtPoint(e.clientX, e.clientY);
      if (!hit || !hit.rect || !hit.rect.width || !hit.rect.height) { ogToast('Arraste a linha diretamente sobre o dente.', 'err'); return; }
      setActiveView(hit.viewKey || null);
      const previous = { ...((chart.clinicalByTooth || {})[hit.toothId] || {}) };
      actionsRef.current.push({ t:'clinical', toothId:hit.toothId, previous }); setCanUndo(true);
      const point = [
        Math.max(0,Math.min(1,(e.clientX-hit.rect.left)/hit.rect.width)),
        Math.max(0,Math.min(1,(e.clientY-hit.rect.top)/hit.rect.height)),
      ];
      draftRef.current = { mode:'fracture-free', toothId:hit.toothId, rect:hit.rect, points:[point] };
      setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [hit.toothId]:{ ...previous, fracture:true, fractureMode:'line', fracturePath:[point], color } } }));
      const id = Number(hit.toothId);
      onToothClick((window.SpeciesTeeth && window.SpeciesTeeth[hit.toothId]) || window.EquiData.makeTooth(Math.floor(id/100),id%100));
      try { canvasRef.current.setPointerCapture(e.pointerId); } catch (_) {}
      return;
    }
    if (tool === 'mk-move' || GX_CLINICAL[tool] || tool === 'mk-protub') {
      const hit = toothAtPoint(e.clientX, e.clientY);
      if (!hit) { ogToast('Clique diretamente no contorno do dente.', 'err'); return; }
      setActiveView(hit.viewKey || null);
      if (tool === 'mk-move') {
        if (!hit.viewKey) return;
        const previous = { ...((chart.viewEdits || {})[hit.viewKey] || {}) };
        setActiveView(hit.viewKey);
        actionsRef.current.push({ t:'position', viewKey:hit.viewKey, previous }); setCanUndo(true);
        draftRef.current = { mode:'move-tooth', viewKey:hit.viewKey, previous, sx:x, sy:y };
        try { canvasRef.current.setPointerCapture(e.pointerId); } catch (_) {}
      } else {
        applyClinical(hit.toothId, hit.viewKey);
      }
      return;
    }
    if (tool === 'tooth-fill') {
      const hit = toothAtPoint(e.clientX, e.clientY);
      if (hit) { setActiveView(hit.viewKey || null); paintTooth(hit.toothId); } else ogToast('Clique diretamente sobre um dente para pintá-lo.', 'err');
      return;
    }
    if (tool === 'eraser') {
      const hit = toothAtPoint(e.clientX, e.clientY);
      if (hit && (chart.toothFills || {})[hit.toothId]) {
        actionsRef.current.push({ t: 'fill', toothId: hit.toothId, previous: chart.toothFills[hit.toothId] });
        setCanUndo(true);
        restoreToothFill(hit.toothId, null);
        return;
      }
    }
    if (gxIsStamp(tool)) {
      const hit = toothAtPoint(e.clientX, e.clientY);
      const cr = canvasRef.current.getBoundingClientRect();
      let mx, my, toothId = null;
      if (hit) { toothId = hit.toothId; mx = (hit.cx - cr.left) * (CW / cr.width); my = (hit.cy - cr.top) * (CH / cr.height); }
      else { const p = getPos(e); mx = p.x; my = p.y; }
      addMark({ id: 'GM' + Date.now() + Math.random().toString(36).slice(2, 5), toothId, x: mx, y: my, toolId:tool, glyph: GX_GLYPH[tool] || '?', color, fs: 18 + size * 2, kind: tool.slice(0, 2) === 'st' ? 'status' : 'marker' });
      return;
    }
    if (tool === 'pencil' || tool === 'eraser') {
      pushDraw();
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      ctx.lineWidth = tool === 'eraser' ? size * 6 : size;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y + 0.01); ctx.stroke();
      draftRef.current = { mode: 'free' };
      try { canvasRef.current.setPointerCapture(e.pointerId); } catch (er) {}
      return;
    }
    if (tool === 'circle' || tool === 'fcircle') {
      pushDraw();
      draftRef.current = { mode: 'shape', snap: snapshot(), sx: x, sy: y };
      try { canvasRef.current.setPointerCapture(e.pointerId); } catch (er) {}
      return;
    }
    if (tool === 'line' || tool === 'arrow') {
      if (!pendingRef.current) { pendingRef.current = { sx: x, sy: y, snap: snapshot() }; }
      else { const p = pendingRef.current; restore(p.snap); pushDraw(); drawLine(ctx, p.sx, p.sy, x, y, tool === 'arrow'); pendingRef.current = null; persistDrawing(); }
    }
  };
  const onMove = (e) => {
    const ctx = ctxRef.current; if (!ctx) return; const d = draftRef.current;
    if (d && d.mode === 'fracture-free') {
      const point = [
        Math.max(0,Math.min(1,(e.clientX-d.rect.left)/d.rect.width)),
        Math.max(0,Math.min(1,(e.clientY-d.rect.top)/d.rect.height)),
      ];
      const last = d.points[d.points.length-1];
      if (Math.hypot(point[0]-last[0],point[1]-last[1]) > .035) {
        d.points.push(point);
        setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [d.toothId]:{ ...((c.clinicalByTooth || {})[d.toothId] || {}), fracture:true, fractureMode:'line', fracturePath:[...d.points] } } }));
      }
      return;
    }
    if (d && d.mode === 'move-tooth') {
      const p = getPos(e);
      setChart(c => ({ ...c, viewEdits:{ ...(c.viewEdits || {}), [d.viewKey]:{ ...d.previous, x:(d.previous.x || 0)+p.x-d.sx, y:(d.previous.y || 0)+p.y-d.sy } } }));
      return;
    }
    if (d && d.mode === 'free') { const { x, y } = getPos(e); ctx.lineTo(x, y); ctx.stroke(); return; }
    if (d && d.mode === 'shape') { const { x, y } = getPos(e); restore(d.snap); const r = Math.hypot(x - d.sx, y - d.sy); ctx.beginPath(); ctx.arc(d.sx, d.sy, r, 0, Math.PI * 2); if (tool === 'fcircle') ctx.fill(); else ctx.stroke(); return; }
    if (pendingRef.current) { const { x, y } = getPos(e); const p = pendingRef.current; restore(p.snap); drawLine(ctx, p.sx, p.sy, x, y, tool === 'arrow'); }
  };
  const onUp = () => {
    const ctx = ctxRef.current; if (ctx) ctx.globalCompositeOperation = 'source-over';
    const draft = draftRef.current;
    if (draft && draft.mode === 'fracture-free' && draft.points.length < 2) {
      setChart(c => ({ ...c, clinicalByTooth:{ ...(c.clinicalByTooth || {}), [draft.toothId]:{ ...((c.clinicalByTooth || {})[draft.toothId] || {}), fracturePath:null } } }));
    } else if (draft && draft.mode !== 'move-tooth' && draft.mode !== 'fracture-free') persistDrawing();
    draftRef.current = null;
  };
  React.useEffect(() => {
    if (pendingRef.current) { restore(pendingRef.current.snap); pendingRef.current = null; }
  }, [tool]);

  const clearAll = () => { if (window.confirm('Limpar todo o gráfico? Esta ação pode ser desfeita com Desfazer.')) { pushUndo(); actionsRef.current.push({ t: 'clear', gmarks: [...(chart.gmarks || [])], toothFills: { ...(chart.toothFills || {}) }, clinicalByTooth:{ ...(chart.clinicalByTooth || {}) }, viewEdits:{ ...(chart.viewEdits || {}) } }); ctxRef.current.clearRect(0, 0, CW, CH); setChart((c) => ({ ...c, gmarks: [], toothFills: {}, drawing: null, clinicalByTooth:{}, viewEdits:{} })); setCanUndo(true); ogToast('Gráfico limpo.'); } };
  const saveChart = async () => {
    const base = canvasRef.current;
    try {
      const url = window.vtEquiChartCapture && await window.vtEquiChartCapture();
      if (!url) throw Error('Captura indisponível');
      /* p76 (defeito 1 da verificação ao vivo): o payload arquivado
         NÃO levava marks/status — o conteúdo clínico do gráfico
         (ex.: Cárie no 203) — então "Gráficos Anteriores" listava o
         exame mas o recarregava VAZIO. Agora as marcações por dente
         viajam junto e o loadEntry as restaura. */
      /* p78 — o que vai para o ARQUIVO (gx) é a PRÉVIA (JPEG
         880px) e o drawing já podado (camada vazia vira null —
         o PNG do canvas em branco media ~59 mil caracteres por
         entrada): antes o gx gravava o PNG cheio (~294 mil) E o
         drawing incondicional. A imagem cheia segue viva na
         sessão (chartSnapshot/lastCapture) para a tela e o PDF
         do momento; o arquivo fica com a prévia. */
      const prev = await gxPreviewDe(url);
      const drawing = await gxDrawingParaGravar(base ? base.toDataURL('image/png') : (chart.drawing || null));
      const saved = gxSaveStore(name, prev, { drawing, toothFills: { ...(chart.toothFills || {}) }, gmarks: [...(chart.gmarks || [])], clinicalByTooth:{ ...(chart.clinicalByTooth || {}) }, viewEdits:{ ...(chart.viewEdits || {}) }, marks: JSON.parse(JSON.stringify(chart.marks || {})), status: { ...(chart.status || {}) } });
      setLastCapture(url); setShowAttach(true); setChart((c) => ({ ...c, chartSnapshot: url }));
      /* p62 (achado 1 do E2E 20/12) — "Adicionar/Salvar" agora salva
         O EXAME, não só o desenho: dentro do wizard, avisa o pai por
         postMessage com o gráfico atual e o wizard grava o exame no
         histórico do paciente pela mesma persistência do passo
         Faturamento (antes o botão só arquivava a imagem e o exame
         se perdia ao sair). Fora do wizard (app avulso), segue só o
         arquivamento do gráfico, como sempre. */
      const embedded = window.parent !== window;
      if (embedded) {
        try { window.parent.postMessage({ type: 'vettooth:equichart-save-exam', chart: { ...chart, chartSnapshot: url } }, location.origin); } catch (e) {}
      }
      ogToast(saved ? (embedded ? 'Gráfico arquivado — salvando o exame no histórico do paciente…' : 'Gráfico salvo no histórico do paciente.') : 'Prévia gerada. Entre na sua conta para salvar no histórico.', saved ? undefined : 'err');
    } catch (error) {
      ogToast('Não foi possível gerar a imagem do odontograma. Suas edições continuam na tela; tente novamente.', 'err');
    }
  };
  const loadEntry = (entry) => {
    if (!entry.data) { drawDataURL(entry.url, true); return; }
    pushUndo();
    actionsRef.current.push({ t: 'clear', gmarks: [...(chart.gmarks || [])], toothFills: { ...(chart.toothFills || {}) }, clinicalByTooth:{ ...(chart.clinicalByTooth || {}) }, viewEdits:{ ...(chart.viewEdits || {}) } });
    setCanUndo(true);
    setChart((c) => ({ ...c, drawing: entry.data.drawing || null, toothFills: { ...(entry.data.toothFills || {}) }, gmarks: [...(entry.data.gmarks || [])], clinicalByTooth:{ ...(entry.data.clinicalByTooth || {}) }, viewEdits:{ ...(entry.data.viewEdits || {}) }, marks: JSON.parse(JSON.stringify(entry.data.marks || {})), status: { ...(entry.data.status || {}) } }));
  };
  const loadPrevious = () => { const s = gxLoadStore(name); if (s.current) { loadEntry({ url: s.current, data: s.currentData }); ogToast('Gráfico anterior carregado.'); } else ogToast('Nenhum gráfico salvo para este paciente.', 'err'); };
  const setPreExam = (field, v) => setChart((c) => ({ ...c, preExam: ogExamSet(c.preExam, field, v), preExamDone: true }));
  const setPostExam = (field, v) => setChart((c) => ({ ...c, postExam: ogExamSet(c.postExam, field, v), postExamDone: true }));;

  /* anexos */
  const fileRef = React.useRef(null);
  const onFiles = (e) => { const files = [...e.target.files]; files.forEach((file) => { const rd = new FileReader(); rd.onload = () => setChart((c) => ({ ...c, photos: [...(c.photos || []), { id: 'PH' + Date.now() + Math.random().toString(36).slice(2, 6), name: file.name, url: rd.result }] })); rd.readAsDataURL(file); }); e.target.value = ''; };
  const removePhoto = (id) => setChart((c) => ({ ...c, photos: (c.photos || []).filter((p) => p.id !== id) }));

  const store = gxLoadStore(name);
  const D = window.EquiData;

  return (
    <div className="gx-pane">
      <div className="gx-editor">
        {/* header navy */}
        <div className="gx-head">
          <div className="gx-head-title">Gráfico Visual <span className="gx-help" title="Desenhe sobre o arco dentário: ferramentas livres, marcadores e símbolos clínicos.">?</span></div>
          <div className="gx-head-step">3</div>
          <div className="gx-head-btns">
            <button className="gx-hbtn danger" onClick={clearAll}><span>✕</span> Limpar Gráfico</button>
            <button className="gx-hbtn" onClick={doUndo} disabled={!canUndo} style={!canUndo ? { opacity: .5 } : null}><span>↩</span> Desfazer</button>
            <span className="gx-hbtn" style={{ cursor: 'default' }}><span>📅</span> {dateBR}</span>
            <button className="gx-hbtn" onClick={() => setPrevOpen(true)}><span>📋</span> Gráficos Anteriores</button>
            <button className="gx-hbtn" onClick={saveChart}><span>📸</span> Adicionar/Salvar</button>
            <button className="gx-hbtn" onClick={() => go('anamnese')}><span>✕</span> Fechar</button>
          </div>
        </div>

        {/* sub-header */}
        {isEquine && (
          <div className="gx-sub">
            <button className="gx-pill teal" onClick={() => setShowIncisor((v) => !v)}>+ INCISOR VIEW</button>
          </div>
        )}

        {/* área do gráfico (flex 1) */}
        <div className="gx-chart">
          <div className="gx-stage" style={{ aspectRatio: `${CW} / ${CH}` }}>
            {useSpeciesArch
              ? <window.SpeciesArch species={species} marksByTooth={(layers && layers.achados) ? chart.marks : {}} fillsByTooth={chart.toothFills || {}} clinicalByTooth={chart.clinicalByTooth || {}} viewEdits={chart.viewEdits || {}} selectedId={selectedId} onToothClick={activateTooth} />
              : (BaseSvgChart ? <BaseSvgChart marksByTooth={(layers && layers.achados) ? chart.marks : {}} fillsByTooth={chart.toothFills || {}} clinicalByTooth={chart.clinicalByTooth || {}} viewEdits={chart.viewEdits || {}} selectedId={selectedId} onToothClick={activateTooth} incisPattern={chart.incisPattern || 0} /> : null)}
            <canvas ref={canvasRef} className="gx-canvas" style={{ pointerEvents: tool === 'select' || tool === 'tooth-fill' ? 'none' : 'auto', cursor: tool === 'select' ? 'default' : 'crosshair', touchAction: 'none' }}
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} />
            <svg className="gx-marks" viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="xMidYMid meet" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
              {(chart.gmarks || []).map((m) => (
                <g key={m.id} className="gx-mark" style={{ pointerEvents: tool === 'select' ? 'auto' : 'none', cursor: 'pointer' }} onClick={() => eraseMark(m)}>
                  <title>{tool === 'select' ? 'Clique para remover' : (m.toothId ? 'Dente ' + m.toothId : 'Marcação')}</title>
                  {m.toolId ? <g transform={`translate(${m.x-(m.fs || 22)/2} ${m.y-(m.fs || 22)/2}) scale(${(m.fs || 22)/27})`} style={{ color:m.color, '--gx-icon-cutout':'#fff' }}><GxToolIcon id={m.toolId} /></g>
                    : <text x={m.x} y={m.y} textAnchor="middle" dominantBaseline="central" fontSize={m.fs || 22} fontWeight="800" fill={m.color} stroke="#fff" strokeWidth="0.7" style={{ paintOrder: 'stroke' }}>{m.glyph}</text>}
                </g>
              ))}
            </svg>
          </div>
          {tool === 'select' && selectedTooth && window.ToothPanel && (
            <div className="gx-toothpanel">
              <window.ToothPanel
                tooth={selectedTooth}
                marks={chart.marks[selectedTooth.id] || []}
                status={chart.status ? chart.status[selectedTooth.id] : undefined}
                note={(chart.notes && chart.notes[selectedTooth.id]) || ''}
                severity={(chart.severity || {})[selectedTooth.id] || 0}
                onClose={onClosePanel}
                onStatus={(s) => setStatus(selectedTooth.id, s)}
                onToggleFinding={(f) => toggleFinding(selectedTooth.id, f)}
                onNote={(t) => setNote(selectedTooth.id, t)}
                onSeverity={(n) => setSeverity(selectedTooth.id, n)}
              />
            </div>
          )}
        </div>

        {/* toolbar — 3 módulos escuros */}
        <div className="gx-toolbar">
          <div className="gx-mod">
            {GX_TOOLS.map((t) => <button key={t.id} className={`gx-tbtn${tool === t.id ? ' on' : ''}`} title={t.label} aria-label={t.label} aria-pressed={tool === t.id} onClick={() => setTool(t.id)}><GxToolIcon id={t.id} /></button>)}
          </div>
          <div className="gx-mod">
            {GX_MARKERS.filter(t => isEquine || ['mk-protub','mk-move','mk-frac'].includes(t.id)).map((t) => <button key={t.id} className={`gx-tbtn${tool === t.id ? ' on' : ''}`} title={t.label} aria-label={t.label} aria-pressed={tool === t.id} onClick={() => { setTool(t.id); if (t.id === 'mk-incis') setShowIncisMenu(true); }}><GxToolIcon id={t.id} /></button>)}
          </div>
          <div className="gx-mod">
            {GX_STATUS.filter(t => isEquine || !['st-wolf','st-caps'].includes(t.id)).map((t) => <button key={t.id} className={`gx-tbtn${tool === t.id ? ' on' : ''}`} title={t.label} aria-label={t.label} aria-pressed={tool === t.id} onClick={() => setTool(t.id)}><GxToolIcon id={t.id} /></button>)}
          </div>
        </div>

        {/* cor + espessura + selecionar dente */}
        <div className="gx-controls">
          {tool === 'mk-frac' && isEquine && <div role="status">Fratura oclusal: clique para alternar entre quatro configurações e restaurar o dente.</div>}
          {tool === 'mk-frac' && !isEquine && selectedId && <div role="group" aria-label={`Fratura do dente ${selectedId}`}>
            <b>Dente {selectedId} · </b>
            <button className="gx-pill" aria-pressed={((chart.clinicalByTooth || {})[selectedId] || {}).fractureMode !== 'cut'} onClick={() => configureFracture({ fractureMode:'line' })}>Marcar fratura</button>
            <button className="gx-pill" aria-pressed={((chart.clinicalByTooth || {})[selectedId] || {}).fractureMode === 'cut'} onClick={() => configureFracture({ fractureMode:'cut' })}>Remover fragmento</button>
            <button className="gx-pill" onClick={() => configureFracture({ fracturePath:null })}>Usar corte padrão</button>
            {[.25,.5,.75].map(depth => <button key={depth} className="gx-pill" aria-label={`Profundidade da fratura ${depth*100}%`} aria-pressed={(((chart.clinicalByTooth || {})[selectedId] || {}).fractureDepth || .5) === depth} onClick={() => configureFracture({ fractureDepth:depth })}>{depth*100}%</button>)}
            {((chart.clinicalByTooth || {})[selectedId] || {}).fractureMode === 'cut' && <>
              <button className="gx-pill" aria-pressed={!!((chart.clinicalByTooth || {})[selectedId] || {}).fragmentVisible} onClick={() => configureFracture({ fragmentVisible:!((chart.clinicalByTooth || {})[selectedId] || {}).fragmentVisible })}>Fragmento separado</button>
              {!!((chart.clinicalByTooth || {})[selectedId] || {}).fragmentVisible && <>
                <button className="gx-pill" aria-label="Mover fragmento à esquerda" onClick={() => adjustFragment('fragmentX',-3)}>←</button>
                <button className="gx-pill" aria-label="Mover fragmento à direita" onClick={() => adjustFragment('fragmentX',3)}>→</button>
                <button className="gx-pill" aria-label="Subir fragmento" onClick={() => adjustFragment('fragmentY',-3)}>↑</button>
                <button className="gx-pill" aria-label="Descer fragmento" onClick={() => adjustFragment('fragmentY',3)}>↓</button>
                <button className="gx-pill" aria-label="Girar fragmento à esquerda" onClick={() => adjustFragment('fragmentAngle',-8)}>↶</button>
                <button className="gx-pill" aria-label="Girar fragmento à direita" onClick={() => adjustFragment('fragmentAngle',8)}>↷</button>
                <button className="gx-pill" onClick={() => adjustFragment('reset',0)}>Zerar fragmento</button>
              </>}
            </>}
          </div>}
          {tool === 'mk-move' && activeView && <div role="group" aria-label="Rotação do dente">
            {[-15,15].map(delta => <button key={delta} className="gx-pill" onClick={() => {
              const previous = { ...((chart.viewEdits || {})[activeView] || {}) };
              actionsRef.current.push({ t:'position', viewKey:activeView, previous }); setCanUndo(true);
              setChart(c => ({ ...c, viewEdits:{ ...(c.viewEdits || {}), [activeView]:{ ...previous, angle:(previous.angle || 0)+delta } } }));
            }}>{delta < 0 ? '↶' : '↷'} 15°</button>)}
          </div>}
          <button className={`gx-cursor${tool === 'select' ? ' on' : ''}`} onClick={() => setTool('select')}><span>↖</span> Selecionar Dente</button>
          <button className="gx-pill blue" onClick={loadPrevious}>+ LOAD PREVIOUS</button>
          <div className="gx-colors">
            {GX_COLORS.map((c) => <button key={c} className={`gx-color${color === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
          </div>
          <div className="gx-espessura"><span>Espessura · {size}px</span><input type="range" min="1" max="8" step="1" value={size} onChange={(e) => setSize(Number(e.target.value))} /></div>
          <span className="gx-tip" role="status">{tool === 'tooth-fill' ? 'Pintar dente: escolha a cor e clique no contorno. Clique novamente para remover a mesma cor.'
            : tool === 'mk-move' ? 'Arraste o dente para reposicionar. Selecione uma peça para usar os controles de rotação.'
            : tool === 'mk-protub' ? 'Clique no dente: aumentado → reduzido → ausente → normal. Desfazer restaura a etapa anterior.'
            : tool === 'mk-frac' ? (isEquine ? 'Fratura: clique na vista oclusal. Borda superior → faixa central → duas bordas → borda inferior → normal.' : 'Fratura: arraste sobre o dente para desenhar a linha livre; depois escolha marcar, remover ou separar o fragmento.')
            : GX_CLINICAL[tool] ? 'Clique no dente para aplicar a alteração; clique novamente para removê-la.'
            : tool === 'select' ? 'Clique diretamente no dente para ver condições e anotações.'
            : tool === 'mk-incis' ? 'Escolha o padrão no painel: o desenho aparece só na vista frontal dos incisivos, no centro do gráfico.'
            : gxIsStamp(tool) ? 'Clique para aplicar o símbolo. Selecione ou apague o símbolo para removê-lo.'
            : 'Desenhe sobre o odontograma. Use Desfazer para restaurar a última alteração.'}</span>
        </div>
      </div>

      {/* Painel de padroes dos incisivos (botao mk-incis) */}
      {isEquine && showIncisMenu && (
        <div style={{ position:'fixed', inset:0, background:'rgba(10,20,30,.45)', zIndex:1200, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }} onClick={() => setShowIncisMenu(false)}>
          <div style={{ background:'#fff', borderRadius:18, padding:'16px 16px 10px', width:'min(430px, 94vw)', boxShadow:'0 18px 50px rgba(0,0,0,.35)' }} onClick={(ev) => ev.stopPropagation()}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
              <b style={{ fontSize:15 }}>Incisivos — escolha o padrão</b>
              <button className="od-link" onClick={() => setShowIncisMenu(false)}>Fechar</button>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
              {[1, 2, 3].map((n) => (
                <button key={n} onClick={() => { setChart((c) => ({ ...c, incisPattern:n })); setShowIncisMenu(false); }} style={{ border:(chart.incisPattern || 0) === n ? '2.5px solid #0f8f88' : '1.5px solid #d5dce4', borderRadius:12, background:'#fff', padding:6, cursor:'pointer' }}>
                  <div style={{ height:118, overflow:'hidden', pointerEvents:'none' }}>
                    {BaseSvgChart && <BaseSvgChart focus="incisors" incisPattern={n} onToothClick={() => {}} />}
                  </div>
                  <div style={{ fontSize:12, fontWeight:700, marginTop:4 }}>Opção {n}</div>
                </button>
              ))}
              <div style={{ border:'1.5px dashed #c3ccd6', borderRadius:12, padding:6, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:118, color:'#8a97a5' }}>
                <div style={{ fontSize:13, fontWeight:700 }}>Opção 4</div>
                <div style={{ fontSize:11, textAlign:'center', padding:'0 8px' }}>aguardando a sua imagem</div>
              </div>
            </div>
            <button onClick={() => { setChart((c) => ({ ...c, incisPattern:0 })); setShowIncisMenu(false); }} style={{ display:'block', margin:'12px auto 4px', background:'none', border:'none', color:'#2563eb', fontSize:14, cursor:'pointer', padding:6 }}>Remover</button>
          </div>
        </div>
      )}

      {/* INCISOR VIEW + anexos (abaixo do editor) */}
      {isEquine && showIncisor && (
        <div className="gx-incisor">
          <div className="gx-incisor-head"><b>Vista Oclusal — Incisivos</b><button className="od-link" onClick={() => setShowIncisor(false)}>Fechar</button></div>
          <p>Vista ampliada dos incisivos originais. Selecione a peça para pintar; as alterações são compartilhadas com o odontograma.</p>
          <div className="gx-controls" role="group" aria-label="Ajustes dos incisivos">
            <button className="gx-pill" onClick={() => setTool('select')}>Selecionar incisivo</button>
            <button className="gx-pill" onClick={() => setTool('tooth-fill')}>Pintar incisivo</button>
            <span>{selectedId ? `Dente ${selectedId}` : 'Selecione um incisivo na vista abaixo'}</span>
            {[
              ['x',-2,'←','Mover incisivo à esquerda'], ['x',2,'→','Mover incisivo à direita'],
              ['y',-2,'↑','Subir incisivo'], ['y',2,'↓','Descer incisivo'],
              ['angle',-5,'↶ 5°','Girar incisivo à esquerda'], ['angle',5,'↷ 5°','Girar incisivo à direita'],
              ['reset',0,'Restaurar posição','Restaurar posição do incisivo'],
            ].map(([axis,delta,label,title]) => <button key={title} className="gx-pill" aria-label={title} disabled={!activeView || !/^equine-1-/.test(activeView) || !/^[1-4]0[1-3]$/.test(String(selectedId))} onClick={() => adjustIncisor(axis,delta)}>{label}</button>)}
          </div>
          <div style={{ position:'relative', height:360 }}>
            {BaseSvgChart && <BaseSvgChart focus="incisors" marksByTooth={chart.marks || {}} fillsByTooth={chart.toothFills || {}} clinicalByTooth={chart.clinicalByTooth || {}} viewEdits={chart.viewEdits || {}} selectedId={selectedId} onToothClick={activateTooth} incisPattern={chart.incisPattern || 0} />}
          </div>
        </div>
      )}

      {showAttach && (
        <div className="gx-attach">
          <div className="gx-incisor-head"><b>Anexos — Fotos do Procedimento</b><button className="od-link" onClick={() => setShowAttach(false)}>Ocultar</button></div>
          {lastCapture && <img src={lastCapture} alt="Prévia do odontograma sem ferramentas" style={{ width:'100%', maxHeight:360, objectFit:'contain', background:'#fff' }} />}
          <div className="og-photos">
            {(chart.photos || []).map((p) => <div key={p.id} className="og-photo"><img src={p.url} alt={p.name} /><button className="og-photo-x" onClick={() => removePhoto(p.id)}>×</button></div>)}
            <button className="og-photo-add" onClick={() => fileRef.current && fileRef.current.click()}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
              <span>Adicionar Foto</span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={onFiles} />
          </div>
        </div>
      )}

      {/* painéis inferiores preservados */}
      <div className="gx-bottom">
        {window.FindingsSummary && <window.FindingsSummary marksByTooth={chart.marks} notes={chart.notes} />}
        <div className="gx-bottom-col">
          {window.LayersCard && <window.LayersCard layers={layers} setLayers={setLayers} />}
          {window.LegendCard && <window.LegendCard />}
        </div>
      </div>

      {/* modal gráficos anteriores */}
      {prevOpen && (
        <div className="og-modal-bg og-noprint" onClick={() => setPrevOpen(false)}>
          <div className="og-modal" onClick={(e) => e.stopPropagation()} style={{ width: 560, maxWidth: '94vw' }}>
            <div className="og-modal-head"><h3>Gráficos Anteriores {name ? `· ${name}` : ''}</h3><button className="od-panel-x" onClick={() => setPrevOpen(false)}>×</button></div>
            {store.list.length === 0
              ? <p className="og-modal-sub">Nenhum gráfico salvo ainda. Use <b>Adicionar/Salvar</b> para arquivar o gráfico atual.</p>
              : <div className="gx-prev-list">
                  {store.list.map((it, i) => (
                    <button key={i} className="gx-prev-item" onClick={() => { loadEntry(it); setPrevOpen(false); ogToast('Gráfico de ' + it.date + ' carregado.'); }}>
                      <img src={it.url} alt={'Gráfico ' + it.date} />
                      <span>{it.date}</span>
                    </button>
                  ))}
                </div>}
          </div>
        </div>
      )}


      {/* Exame de oclusão Pré/Pós — painéis sobre o gráfico (referência de Gabriel) */}
      <button className="gx-exam-tab pre" onClick={() => setExamTab('pre')}>Exame Pré-Atendimento »</button>
      <button className="gx-exam-tab post" onClick={() => setExamTab('post')}>« Exame Pós-Atendimento</button>
      {examTab && (
        <div className={`gx-exam-drawer ${examTab}`}>
          <div className="gx-exam-head"><span>{examTab === 'pre' ? 'Exame Pré-Atendimento' : 'Exame Pós-Atendimento'}</span><button className="od-panel-x" onClick={() => setExamTab(null)}>×</button></div>
          <OdExamPanel exam={examTab === 'pre' ? chart.preExam : chart.postExam} onChange={examTab === 'pre' ? setPreExam : setPostExam} />
        </div>
      )}
      <div className="od-step-actions"><button className="od-back-btn" onClick={() => go('anamnese')}>← Anterior</button><button className="od-next" onClick={() => go('achados')}>Próximo →</button></div>
    </div>
  );
}

Object.assign(window, { OdTratamentoStep, OdFinalizarStep, OdCondicoesStep, OdGraficoStep });
