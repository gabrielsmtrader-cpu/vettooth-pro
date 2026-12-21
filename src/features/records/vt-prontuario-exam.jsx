/* ============================================================
   VetTooth Pro — Prontuário · Em Atendimento
   Formulário VetFicha completo por especialidade — visual VetTooth
   ============================================================ */
const { useState: eUse } = React;

const PR_LOCAIS = ['Clínica própria', 'Clínica parceira', 'Hospital parceiro', 'Atendimento domiciliar', 'Propriedade rural'];
const CONSULT_COLORS = { geral: '#14a8a0', odonto: '#2563eb', derma: '#d97706', neuro: '#7c3aed', nutri: '#16a34a', orto: '#dc2626', anest: '#0f172a' };

const COMORBIDADES = ['Cardiopatia', 'DRC', 'Diabetes', 'Obesidade', 'Hepatopatia', 'Hipotireoidismo', 'Hipertireoidismo', 'Alergia', 'FeLV/FIV', 'Epilepsia', 'Neoplasia'];
const PROGNOSTICO_OPTS = [
  { v: 'Bom', color: '#16a34a' },
  { v: 'Favorável', color: '#0891b2' },
  { v: 'Reservado', color: '#d97706' },
  { v: 'Desfavorável', color: '#dc2626' },
];

/* ── Rodada 2 (item 3): preço padrão de exame ──────────────────────
   CAUSA RAIZ do "exame nasce R$ 0,00": a rodada 1 buscava SÓ em
   vtServiceCatalog('Exame'), mas o Catálogo de Serviços NÃO tem tipo
   'Exame' (SVC_TIPOS = Procedimento/Vacina/Medicamento/Curativo) —
   a busca voltava sempre vazia. Cadeia de resolução, sem inventar:
     1. catálogo tipo 'Exame', nome exato;
     2. catálogo INTEIRO (qualquer tipo — ex.: Hemograma cadastrado
        como 'Procedimento'), nome exato;
     3. catálogo inteiro, nome parcial (contém/contido), sem acento;
     4. consultTypes (vtConsults): label exata/parcial — ex.:
        'Radiografia' casa 'Radiografia Intraoral';
     5. 0 (sem preço conhecido — não inventa).
   O preço do catálogo pode estar em `preco` (campo da UI de Serviços)
   ou `valor` (legado); os dois são lidos via parseMoney único. */
function vtExNormNome(s) {
  const t = String(s || '').trim().toLowerCase();
  return t.normalize ? t.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : t;
}
function vtExParse(v) {
  if (window.vtFlow) return window.vtFlow.parseMoney(v);
  if (window.PR && window.PR.parseMoney) return window.PR.parseMoney(v) || 0;
  return Number(v) || 0;
}
function vtExValorPadrao(nome) {
  const alvo = vtExNormNome(nome);
  if (!alvo) return 0;
  const precoDe = (s) => vtExParse(s && (s.preco !== undefined && s.preco !== '' ? s.preco : s.valor));
  if (window.vtServiceCatalog) {
    const deExame = window.vtServiceCatalog('Exame') || [];
    const exatoTipo = deExame.find((s) => vtExNormNome(s.nome) === alvo);
    if (exatoTipo) return precoDe(exatoTipo);
    const todos = window.vtServiceCatalog() || [];
    const exato = todos.find((s) => vtExNormNome(s.nome) === alvo);
    if (exato) return precoDe(exato);
    const parcial = todos.find((s) => { const n = vtExNormNome(s.nome); return n && (n.includes(alvo) || alvo.includes(n)); });
    if (parcial) return precoDe(parcial);
  }
  if (window.vtConsults) {
    const cts = window.vtConsults() || [];
    const ct = cts.find((c) => vtExNormNome(c.label) === alvo)
      || cts.find((c) => { const n = vtExNormNome(c.label); return n && (n.includes(alvo) || alvo.includes(n)); });
    if (ct) return vtExParse(ct.price);
  }
  return 0;
}
/* Linhas exibidas no bloco "Exames solicitados": une at.exames
   (objetos e strings legadas) + nomes de at.examesComp, convertendo
   string em objeto de solicitação com o valor resolvido acima. */
function vtExLinhas(at) {
  const linhas = [];
  const vistos = new Set();
  (at.exames || []).forEach((e) => {
    const nome = typeof e === 'string' ? e : (e && e.nome);
    if (!nome || vistos.has(nome)) return;
    vistos.add(nome);
    linhas.push(typeof e === 'object' && e
      ? { nome, valor: e.valor !== undefined && e.valor !== '' ? e.valor : vtExValorPadrao(nome), status: e.status || 'solicitado', resultado: e.resultado || '' }
      : { nome, valor: vtExValorPadrao(nome), status: 'solicitado', resultado: '' });
  });
  (at.examesComp || []).forEach((nome) => {
    if (!nome || vistos.has(nome)) return;
    vistos.add(nome);
    linhas.push({ nome, valor: vtExValorPadrao(nome), status: 'solicitado', resultado: '' });
  });
  return linhas;
}
/* Grava um campo na solicitação: cria o objeto se o exame só existia
   como string (legado da aba Pedido de Exames) ou só em examesComp.
   Rodada Refinos: os campos 'valor'/'resultado' não são mais editados
   em nenhuma tela (o pedido é só requisição); o helper segue em uso
   pelo "Adicionar exame" da consulta genérica, com valor 0. */
function vtExPatchCampo(at, patch, nome, campo, valorCampo) {
  const exames = (at.exames || []).slice();
  const idx = exames.findIndex((e) => (typeof e === 'string' ? e : (e && e.nome)) === nome);
  if (idx >= 0) {
    const atual = exames[idx];
    exames[idx] = typeof atual === 'object' && atual
      ? { ...atual, [campo]: valorCampo }
      : { nome, valor: vtExValorPadrao(nome), status: 'solicitado', resultado: '', data: window.PR ? window.PR.todayBR() : '', [campo]: valorCampo };
  } else {
    exames.push({ nome, valor: vtExValorPadrao(nome), status: 'solicitado', resultado: '', data: window.PR ? window.PR.todayBR() : '', [campo]: valorCampo });
  }
  patch({ exames });
}
/* ── Rodada 3 (item 1): nome + normalização única de exame ─────────
   Formato único de at.exames: objeto
   { nome, valor, status, resultado, data }. Strings legadas viram
   esse objeto sem perder os demais itens. vtExNome extrai o nome de
   string ou objeto. vtExNormalizar NÃO sobrescreve valor já gravado
   (manual, > 0 ou texto cru como '180,00'): só resolve do catálogo
   (vtExValorPadrao) quando o valor está ausente/vazio ou é 0. */
function vtExNome(e) {
  return typeof e === 'string' ? e : ((e && e.nome) || '');
}
function vtExNormalizar(exameOuString, dataPadrao) {
  const data = dataPadrao !== undefined ? dataPadrao : (window.PR ? window.PR.todayBR() : '');
  const nome = vtExNome(exameOuString);
  if (!nome) return null;
  if (typeof exameOuString !== 'object' || !exameOuString) {
    return { nome, valor: vtExValorPadrao(nome), status: 'solicitado', resultado: '', data };
  }
  const e = exameOuString;
  const temValor = e.valor !== undefined && e.valor !== null && e.valor !== '' && vtExParse(e.valor) !== 0;
  return {
    ...e,
    nome,
    valor: temValor ? e.valor : vtExValorPadrao(nome),
    status: e.status || 'solicitado',
    resultado: e.resultado || '',
    data: e.data || data,
  };
}

/* ── Rodada Prontuários (2026-12-11) ─────────────────────────
   Ficha odontológica de papel do Dr. Gabriel: mapeamento dos
   exames da ficha p/ o catálogo de exames (PR_EXAM_CAT, vt-rx).
   cat vazio = sem item correspondente no catálogo → o rótulo da
   ficha entra como texto no pedido (fluxo de exame personalizado
   do PrExames). vtFichaToggleExame devolve o patch {exames,
   examesComp} no formato único de at.exames (objetos). */
const PR_FICHA_EXAMES = [
  { label: 'Hemograma completo', cat: ['Hemograma completo'] },
  { label: 'Bioquímico (F. renal — ureia e creatinina + F. hepática — ALT/FA + albumina)', cat: ['Perfil Renal 1 (ureia, creatinina)', 'Perfil Hepático (ALT, AST, FA, GGT, bilirrubinas)', 'Proteínas totais e albumina'] },
  { label: 'ECG', cat: ['Eletrocardiograma (ECG)'] },
  { label: 'Ecocardiograma', cat: ['Ecocardiograma (Ecodopplercardiograma)'] },
  { label: 'Glicemia', cat: ['Glicose / Glicemia'] },
  { label: 'Biópsia', cat: [] },
  { label: 'Citologia', cat: [] },
  { label: 'Histopatológico', cat: ['Histopatológico (biópsia)'] },
  { label: 'Raio-X', cat: ['Radiografia odontológica'] },
  { label: 'US abdominal', cat: ['Ultrassonografia abdominal'] },
  { label: 'Tomografia', cat: ['Tomografia (sem contraste)'] },
  { label: 'Ressonância', cat: ['Ressonância magnética'] },
];
window.PR_FICHA_EXAMES = PR_FICHA_EXAMES;
function vtFichaExameNomes(item) {
  return item.cat && item.cat.length ? item.cat : [item.label];
}
function vtFichaExameSel(at, item) {
  const presentes = new Set(vtExLinhas(at || {}).map((l) => l.nome));
  return vtFichaExameNomes(item).every((n) => presentes.has(n));
}
function vtFichaToggleExame(at, item) {
  const nomes = vtFichaExameNomes(item);
  const comp = (at.examesComp || []).slice();
  let exames = (at.exames || []).slice();
  const tem = (n) => exames.some((e) => vtExNome(e) === n) || comp.includes(n);
  if (nomes.every(tem)) {
    exames = exames.filter((e) => !nomes.includes(vtExNome(e)));
    return { exames, examesComp: comp.filter((n) => !nomes.includes(n)) };
  }
  nomes.forEach((n) => {
    if (!tem(n)) exames = [...exames, vtExNormalizar(n)];
  });
  return { exames, examesComp: comp };
}
function vtFichaSetOutros(at, texto) {
  const F = (at && at.fichaOdonto) || {};
  let exames = ((at && at.exames) || []).slice();
  if (F.examesOutrosSync) exames = exames.filter((e) => vtExNome(e) !== F.examesOutrosSync);
  const t = String(texto || '').trim();
  if (t && !exames.some((e) => vtExNome(e) === t)) exames = [...exames, vtExNormalizar(t)];
  return { exames, fichaOdonto: { ...F, examesOutros: texto, examesOutrosSync: t } };
}
/* Regra de ouro da personalização: seção desligada some de
   atendimentos novos, mas continua visível onde já há dados. */
function vtSectionOn(includeVal, hasData) {
  return includeVal !== false || !!hasData;
}
window.vtSectionOn = vtSectionOn;
/* Texto da referência de sinais vitais no atendimento: null quando
   não há medição (a referência some); senão "último registro em
   dd/mm/aaaa: TPC < 2s · …". */
function vtVitalsRefText(last) {
  if (!last || !last.values) return null;
  const labels = { temp: 'Temp', fc: 'FC', fr: 'FR', peso: 'Peso', tpc: 'TPC', mucosas: 'Mucosas', hidratacao: 'Hidratação', ecc: 'ECC', pulso: 'Pulso', dor: 'Dor', mental: 'Estado mental', locomocao: 'Locomoção' };
  const units = { temp: ' °C', fc: ' bpm', fr: ' mpm', peso: ' kg', tpc: ' s', ecc: '/9', dor: '/10' };
  const parts = Object.keys(labels)
    .filter((k) => last.values[k] !== undefined && last.values[k] !== null && last.values[k] !== '')
    .map((k) => `${labels[k]} ${last.values[k]}${units[k] || ''}`);
  if (!parts.length) return null;
  return `último registro em ${last.date || '—'}: ${parts.join(' · ')}`;
}
window.vtVitalsRefText = vtVitalsRefText;

/* ── Separador de seção estilo VetFicha ── */
function SLabel({ color, children, first }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: first ? 16 : 28, paddingBottom: 12, borderBottom: `2px solid ${color}30`, marginBottom: 18 }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
      <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1.6, textTransform: 'uppercase', color: 'var(--muted)' }}>{children}</span>
    </div>
  );
}

const taStyle = { width: '100%', fontFamily: 'inherit', fontSize: 13.5, color: 'var(--ink)', background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', resize: 'vertical', lineHeight: 1.5, boxSizing: 'border-box' };

/* ── Marcadores visuais de risco/alerta ── */
function RiskBanner({ at, patch }) {
  const alergias    = at.alergias    || '';
  const comorbidades = at.comorbidades || [];
  const medicacoes  = at.medicacoesUso || '';
  const temAlgo = alergias || comorbidades.length > 0 || medicacoes;
  const [edit, setEdit] = eUse(false);

  const badgeStyle = (bg, border) => ({
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '4px 11px', borderRadius: 20, fontSize: 12, fontWeight: 600,
    background: bg, border: `1px solid ${border}`, whiteSpace: 'nowrap',
  });

  return (
    <div style={{ margin: '0 0 16px', padding: '12px 16px', background: temAlgo ? '#fff8f0' : 'var(--surface-2)', border: `1.5px solid ${temAlgo ? '#fdba74' : 'var(--line)'}`, borderRadius: 11 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: temAlgo && !edit ? 8 : 0 }}>
        <span style={{ fontSize: 12, fontWeight: 800, color: temAlgo ? '#c2410c' : 'var(--ink-2)', letterSpacing: 0.5 }}>
          {temAlgo ? '⚠ ALERTAS CLÍNICOS' : '⚠ Alertas clínicos — sem registros'}
        </span>
        <button onClick={() => setEdit(e => !e)} style={{ fontSize: 11.5, color: 'var(--teal)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, padding: '2px 6px' }}>
          {edit ? 'Fechar' : 'Editar'}
        </button>
      </div>

      {!edit && temAlgo && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {alergias && alergias.split(',').map(a => a.trim()).filter(Boolean).map(a => (
            <span key={a} style={badgeStyle('#fee2e2', '#fca5a5')}><span style={{ color: '#dc2626' }}>🔴</span> {a}</span>
          ))}
          {comorbidades.map(c => (
            <span key={c} style={badgeStyle('#fef9c3', '#fde047')}><span style={{ color: '#ca8a04' }}>🟡</span> {c}</span>
          ))}
          {medicacoes && (
            <span style={badgeStyle('#dbeafe', '#93c5fd')}><span style={{ color: '#2563eb' }}>🔵</span> Medicações: {medicacoes.length > 40 ? medicacoes.substring(0,40)+'…' : medicacoes}</span>
          )}
        </div>
      )}

      {edit && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: '#dc2626', display: 'flex', flexDirection: 'column', gap: 3 }}>
            🔴 Alergias <span style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 11 }}>Separe por vírgula — ex: Penicilina, Dipirona, Látex</span>
            <input value={at.alergias || ''} onChange={e => patch({ alergias: e.target.value })}
              placeholder="Nenhuma alergia conhecida"
              style={{ fontFamily: 'inherit', fontSize: 13, border: '1.5px solid #fca5a5', borderRadius: 7, padding: '6px 10px', background: '#fff5f5' }} />
          </label>
          <label style={{ fontSize: 12, fontWeight: 700, color: '#ca8a04', display: 'flex', flexDirection: 'column', gap: 3 }}>
            🟡 Medicações em uso contínuo
            <textarea value={at.medicacoesUso || ''} onChange={e => patch({ medicacoesUso: e.target.value })}
              placeholder="Fármaco, dose e frequência…"
              style={{ fontFamily: 'inherit', fontSize: 13, border: '1.5px solid #fde047', borderRadius: 7, padding: '6px 10px', background: '#fefce8', resize: 'vertical', minHeight: 48 }} />
          </label>
        </div>
      )}
    </div>
  );
}

/* ── Agendamento de retorno ao final da consulta ── */
function AgendarRetorno({ at, patch, patient }) {
  const [aberto, setAberto] = eUse(false);
  const [agendado, setAgendado] = eUse(false);

  const agendar = () => {
    if (!at.retornoData) { window.vtToast('Informe a data do retorno.', 'err'); return; }
    const D = window.VtStore && window.VtStore.getData();
    if (!D) { window.vtToast('Erro ao acessar dados.', 'err'); return; }

    const novoId = 'AG' + Date.now().toString(36);
    const novoAt = {
      id: novoId,
      _agId: novoId,
      patientId: patient.id,
      patientName: patient.name,
      type: at.retornoTipo || 'Retorno',
      date: at.retornoData,
      time: at.retornoHora || '08:00',
      vet: at.vet || '',
      vetColor: at.vetColor || '#14a8a0',
      value: '',
      status: 'agendado',
    };
    const ats = [novoAt, ...(D.atendimentos || [])];
    window.VtStore.setData({ atendimentos: ats });
    window.vtToast(`Retorno agendado para ${at.retornoData} às ${at.retornoHora || '08:00'}.`, 'ok');
    setAgendado(true);
    setAberto(false);
  };

  const consults = window.vtConsults ? window.vtConsults() : [];

  return (
    <div style={{ marginTop: 20, padding: '14px 18px', background: 'var(--surface-2)', border: '1.5px solid var(--line)', borderRadius: 11 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>📅</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Agendar Retorno</span>
          {agendado && <span style={{ fontSize: 11.5, color: '#16a34a', fontWeight: 700, background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 12, padding: '2px 8px' }}>✓ Agendado</span>}
          {at.retornoData && !agendado && <span style={{ fontSize: 11.5, color: '#2563eb', fontWeight: 600 }}>{at.retornoData}</span>}
        </div>
        <button onClick={() => setAberto(a => !a)}
          style={{ fontSize: 12, color: 'var(--teal)', background: 'none', border: '1px solid var(--teal)', borderRadius: 7, padding: '4px 12px', cursor: 'pointer', fontWeight: 700 }}>
          {aberto ? 'Fechar' : (at.retornoData ? 'Editar' : '+ Agendar')}
        </button>
      </div>

      {aberto && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
              Data do retorno
              <input type="text" value={at.retornoData || ''} onChange={e => patch({ retornoData: e.target.value })}
                placeholder="DD/MM/AAAA"
                style={{ fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
              Horário
              <input type="text" value={at.retornoHora || ''} onChange={e => patch({ retornoHora: e.target.value })}
                placeholder="08:00"
                style={{ fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
              Tipo de consulta
              <select value={at.retornoTipo || ''} onChange={e => patch({ retornoTipo: e.target.value })}
                style={{ fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px', background: 'var(--bg)' }}>
                <option value="Retorno">Retorno</option>
                {consults.map(c => <option key={c.label} value={c.label}>{c.label}</option>)}
              </select>
            </label>
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
            Motivo / Observação
            <input value={at.retornoObs || ''} onChange={e => patch({ retornoObs: e.target.value })}
              placeholder="Ex.: Reavaliação pós-tratamento, retirada de pontos..."
              style={{ fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px' }} />
          </label>
          <button onClick={agendar}
            style={{ alignSelf: 'flex-start', padding: '8px 20px', background: 'var(--teal)', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            📅 Confirmar agendamento
          </button>
        </div>
      )}
    </div>
  );
}

/* ── Sinais vitais no atendimento ─────────────────────────────
   Referência somente-leitura ao último registro do paciente +
   registro OPCIONAL de nova medição. O histórico mora na ficha
   do paciente (patient.vitals — window.vtPatientVitals); a
   consulta nunca exige sinais vitais. ── */
function VitalsRef({ at, patient }) {
  const [open, setOpen] = eUse(false);
  const [form, setForm] = eUse({});
  const [tick, setTick] = eUse(0);
  if (!patient) return null;
  void tick;
  const entries = window.vtPatientVitals ? window.vtPatientVitals(patient) : [];
  const last = entries[0] || null;
  const refText = window.vtVitalsRefText ? window.vtVitalsRefText(last) : null;
  const params = window.vtExamCfg ? window.vtExamCfg() : (window.PR ? window.PR.examParams : []);
  const salvar = () => {
    const values = {};
    params.forEach((p) => { const v = String(form[p.k] || '').trim(); if (v) values[p.k] = v; });
    if (!Object.keys(values).length) { window.vtToast('Preencha ao menos um parâmetro.', 'err'); return; }
    const d = window.VtStore && window.VtStore.getData();
    if (!d) return;
    const list = (d.patients || []).slice();
    const idx = list.findIndex((x) => x.id === patient.id);
    if (idx < 0) { window.vtToast('Paciente não encontrado.', 'err'); return; }
    const entry = { id: 'VT' + Date.now().toString(36), date: window.PR ? window.PR.todayBR() : '', time: window.PR ? window.PR.nowHM() : '', atId: at ? at.id : null, autor: window.vtAutorAtual ? window.vtAutorAtual() : '', values };
    const p = { ...list[idx] };
    p.vitals = [...(p.vitals || []), entry];
    if (values.peso) p.weight = values.peso;
    list[idx] = p;
    window.VtStore.setData({ patients: list });
    window.vtToast('Sinais vitais registrados no histórico do paciente.', 'ok');
    setForm({}); setOpen(false); setTick((t) => t + 1);
  };
  return (
    <div style={{ margin: '2px 0 6px', padding: '10px 14px', background: 'var(--surface-2)', border: '1px dashed var(--line)', borderRadius: 11 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
          <b style={{ color: 'var(--ink)' }}>Sinais vitais</b>{refText ? <span> — {refText}</span> : <span style={{ color: 'var(--muted)' }}> — sem registros no histórico do paciente</span>}
        </span>
        <button onClick={() => setOpen((o) => !o)} style={{ fontSize: 11.5, color: 'var(--teal)', background: 'none', border: '1px solid var(--teal)', borderRadius: 7, padding: '3px 10px', cursor: 'pointer', fontWeight: 700 }}>
          {open ? 'Fechar' : '+ Registrar medição'}
        </button>
      </div>
      {open && (
        <div style={{ marginTop: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {params.map((p) => (
              <label key={p.k} style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700, color: 'var(--ink-2)' }}>
                {p.l}{p.u ? ` (${p.u})` : ''}
                <input value={form[p.k] || ''} onChange={(e) => setForm({ ...form, [p.k]: e.target.value })} placeholder={p.ph || ''}
                  style={{ width: 92, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '5px 8px', background: '#fff' }} />
              </label>
            ))}
          </div>
          <button onClick={salvar} style={{ marginTop: 10, padding: '6px 16px', background: 'var(--teal)', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>Salvar no histórico do paciente</button>
          <span style={{ marginLeft: 10, fontSize: 11.5, color: 'var(--muted)' }}>Opcional — a medição fica na ficha do paciente, com data e vínculo a este atendimento.</span>
        </div>
      )}
    </div>
  );
}

/* ── Botão quick-pick com cor da especialidade ── */
function QBtn({ active, color, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      padding: '5px 13px', borderRadius: 8, border: `1.5px solid ${active ? color : 'var(--line)'}`,
      background: active ? `${color}18` : 'var(--bg)', color: active ? color : 'var(--ink)',
      fontWeight: active ? 700 : 400, fontSize: 12.5, cursor: 'pointer', transition: 'all 0.15s',
    }}>{children}</button>
  );
}

/* ── Rodada Consulta Odonto (p33): ODONTOGRAMA ESTÁTICO ANOTÁVEL ──
   Na Consulta Odontológica, a seção de exame exibe a imagem ESTÁTICA
   do gráfico da boca da espécie (arte oficial em assets/) para o
   veterinário DESENHAR sobre ela durante a AVALIAÇÃO — qual dente
   falta, o que cada dente tem. É o registro da avaliação na consulta;
   o gráfico INTERATIVO (procedimento/cirurgia) é outro módulo e não
   é tocado aqui. A imagem anotada (arte + traços, achatada) é gravada
   em at.fichaOdonto.chartImg como JPEG com o cuidado de tamanho da
   p18 (lado maior ≤ 1600 px, qualidade 0,85, teto de 4 MB) e volta
   ao reabrir a consulta; Histórico clínico, card Consultas anteriores
   e PDF do prontuário exibem a imagem pelo campo odontoChartImg do
   evento (buildHistory) — fora do texto do relatório, que é texto. */
const ODONTO_CHART_ART = {
  caes:   { label: 'Cão',    imgs: ['assets/odontograma-canino.svg'] },
  gatos:  { label: 'Gato',   imgs: ['assets/odontograma-felino.svg'] },
  equino: { label: 'Cavalo', imgs: ['assets/odontograma-equino-frontal.svg', 'assets/odontograma-equino-esquerda.svg', 'assets/odontograma-equino-direita.svg'] },
};
/* Espécie do paciente → arte do chart. Reusa o mapa oficial do módulo
   do odontograma (window.OD_SPECIES e seus regex por espécie) quando
   carregado; sem ele, os mesmos regex inline. Sem arte para a
   espécie, retorna null e o bloco simplesmente não aparece. */
function odontoChartForSpecies(species) {
  if (!species) return null;
  if (window.OD_SPECIES) {
    const k = Object.keys(window.OD_SPECIES).find((key) => { try { return window.OD_SPECIES[key].match.test(species); } catch (e) { return false; } });
    if (k && ODONTO_CHART_ART[k]) return { key: k, label: ODONTO_CHART_ART[k].label, imgs: ODONTO_CHART_ART[k].imgs };
  }
  const s = String(species).toLowerCase();
  if (/cavalo|equ|égua|egua|potr|muar|asin/.test(s)) return { key: 'equino', label: 'Cavalo', imgs: ODONTO_CHART_ART.equino.imgs };
  if (/gato|felin/.test(s)) return { key: 'gatos', label: 'Gato', imgs: ODONTO_CHART_ART.gatos.imgs };
  if (/c[ãa]o|cachorr|canin/.test(s)) return { key: 'caes', label: 'Cão', imgs: ODONTO_CHART_ART.caes.imgs };
  return null;
}
/* Exporta o canvas como JPEG dentro do teto da p18 (4 MB): tenta
   q=0,85; se passar, q=0,70; se ainda passar, reduz a escala.
   Retorna null quando nem assim cabe (quem chamou avisa e não grava). */
function odontoChartExport(cv) {
  const LIM = 5600000; /* ~4 MB em bytes ≈ 5,6 M de caracteres base64 */
  let url = cv.toDataURL('image/jpeg', 0.85);
  if (url.length <= LIM) return url;
  url = cv.toDataURL('image/jpeg', 0.7);
  if (url.length <= LIM) return url;
  const tmp = document.createElement('canvas');
  const sc = Math.min(1, 1200 / Math.max(cv.width, cv.height));
  tmp.width = Math.max(1, Math.round(cv.width * sc));
  tmp.height = Math.max(1, Math.round(cv.height * sc));
  const tctx = tmp.getContext('2d');
  tctx.fillStyle = '#ffffff'; tctx.fillRect(0, 0, tmp.width, tmp.height);
  tctx.drawImage(cv, 0, 0, tmp.width, tmp.height);
  url = tmp.toDataURL('image/jpeg', 0.7);
  return url.length <= LIM ? url : null;
}

function OdontoChartAnot({ species, value, onSave, color }) {
  const cvRef = React.useRef(null);
  const drawRef = React.useRef(null);   /* ponto atual do traço em curso */
  const undoRef = React.useRef([]);     /* pilha de snapshots p/ Desfazer */
  const baseRef = React.useRef(null);   /* dataURL da arte LIMPA da sessão */
  const [ready, setReady] = eUse(false);
  const [erro, setErro] = eUse('');
  const [temTraco, setTemTraco] = eUse(false);
  const art = odontoChartForSpecies(species);
  const odC = color || '#2563eb';

  const loadImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });

  /* Pinta a base no canvas: a imagem já salva (arte + traços achatados)
     ou a arte limpa da espécie (painéis empilhados, largura ≤ 1600). */
  const paintBase = async (useSaved) => {
    const cv = cvRef.current; if (!cv || !art) return;
    try {
      let imgs;
      if (useSaved && value) { imgs = [await loadImg(value)]; }
      else { imgs = []; for (const src of art.imgs) imgs.push(await loadImg(src)); }
      const nat = (im) => ({ w: im.naturalWidth || 1000, h: im.naturalHeight || 700 });
      let W = Math.min(1600, Math.max(...imgs.map((im) => nat(im).w)));
      const hAt = (w) => imgs.reduce((acc, im) => acc + Math.round(w * (nat(im).h / nat(im).w)), 0);
      if (hAt(W) > 3200) W = Math.max(320, Math.floor(W * 3200 / hAt(W)));
      cv.width = W; cv.height = hAt(W);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
      let y = 0;
      imgs.forEach((im) => { const h = Math.round(W * (nat(im).h / nat(im).w)); ctx.drawImage(im, 0, y, W, h); y += h; });
      if (!useSaved) baseRef.current = odontoChartExport(cv);
      undoRef.current = [cv.toDataURL('image/jpeg', 0.85)];
      setTemTraco(!!(useSaved && value));
      setReady(true);
    } catch (e) { setErro('Não foi possível carregar o gráfico da espécie.'); }
  };
  React.useEffect(() => { setReady(false); setErro(''); baseRef.current = null; paintBase(true); }, [species]);

  if (!art) return null;
  if (erro) return <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>{erro}</p>;

  const ptPos = (e) => { const cv = cvRef.current; const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) }; };
  const strokeTo = (p) => {
    const cv = cvRef.current; const ctx = cv.getContext('2d'); const last = drawRef.current || p;
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = Math.max(3, Math.round(cv.width / 200)); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    drawRef.current = p;
  };
  const endStroke = () => {
    if (!drawRef.current) return;
    drawRef.current = null;
    const cv = cvRef.current;
    const st = undoRef.current; st.push(cv.toDataURL('image/jpeg', 0.85)); if (st.length > 16) st.splice(1, 1);
    const url = odontoChartExport(cv);
    if (!url) { window.vtToast('A anotação ficou grande demais para salvar (limite de 4 MB).', 'err'); return; }
    setTemTraco(true);
    onSave(url);
  };
  const undo = () => {
    const st = undoRef.current; if (st.length <= 1) return;
    st.pop();
    const top = st[st.length - 1];
    const im = new Image();
    im.onload = () => {
      const cv = cvRef.current; if (!cv) return;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(im, 0, 0, cv.width, cv.height);
      if (st.length === 1 && baseRef.current && top === baseRef.current) { setTemTraco(false); onSave(''); }
      else { const url = odontoChartExport(cv); if (url) onSave(url); }
    };
    im.src = top;
  };
  const limpar = async () => {
    if (!(await window.vtConfirm('Apagar as anotações desenhadas neste gráfico? A imagem volta ao gráfico limpo da espécie.', { title: 'Limpar anotações', confirmLabel: 'Apagar' }))) return;
    await paintBase(false);
    setTemTraco(false);
    onSave('');
    window.vtToast('Anotações apagadas.', 'ok');
  };
  const btnSt = { padding: '6px 12px', borderRadius: 8, border: '1.5px solid var(--line)', background: 'var(--bg)', color: 'var(--ink)', fontSize: 12, fontWeight: 700, cursor: 'pointer' };
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--ink)', flex: 1, minWidth: 220 }}>
          Odontograma da avaliação <span style={{ fontWeight: 400, color: 'var(--muted)' }}>({art.label}) — desenhe sobre o gráfico: risque o dente ausente e marque o que cada dente tem. Fica salvo nesta consulta.</span>
        </p>
        <button type="button" onClick={undo} disabled={!ready || undoRef.current.length <= 1} style={{ ...btnSt, opacity: (!ready || undoRef.current.length <= 1) ? 0.45 : 1 }}>↩ Desfazer</button>
        <button type="button" onClick={limpar} disabled={!ready || !temTraco} style={{ ...btnSt, opacity: (!ready || !temTraco) ? 0.45 : 1 }}>Limpar anotações</button>
      </div>
      <div style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden', background: '#fff' }}>
        <canvas ref={cvRef}
          onPointerDown={(e) => { if (!ready) return; e.preventDefault(); try { cvRef.current.setPointerCapture(e.pointerId); } catch (err) {} drawRef.current = ptPos(e); strokeTo(drawRef.current); }}
          onPointerMove={(e) => { if (drawRef.current) strokeTo(ptPos(e)); }}
          onPointerUp={endStroke} onPointerCancel={endStroke}
          style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none', cursor: 'crosshair', opacity: ready ? 1 : 0.35 }} />
      </div>
      {!ready && !erro && <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--muted)' }}>Carregando o gráfico…</p>}
    </div>
  );
}

/* ── Tela de seleção de especialidade em cards ── */
function SpecialtyPicker({ models, onSelect }) {
  const [hover, setHover] = eUse(null);
  return (
    <div style={{ padding: '32px 28px 40px', background: 'var(--card)', borderRadius: 14, border: '1px solid var(--line)', boxShadow: '0 2px 14px rgba(0,0,0,0.07)' }}>
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 800, color: 'var(--ink)' }}>Selecione a especialidade</h2>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>Escolha o tipo de consulta para abrir o formulário completo</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
        {models.map((m) => {
          const c = CONSULT_COLORS[m.id] || '#14a8a0';
          const isHover = hover === m.id;
          return (
            <button key={m.id} onClick={() => onSelect(m)}
              onMouseEnter={() => setHover(m.id)} onMouseLeave={() => setHover(null)}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12,
                padding: '22px 20px', borderRadius: 14,
                border: `2px solid ${isHover ? c : 'var(--line)'}`,
                background: isHover ? `${c}0c` : 'var(--bg)', cursor: 'pointer', textAlign: 'left',
                transition: 'all 0.18s', boxShadow: isHover ? `0 4px 20px ${c}22` : '0 1px 4px rgba(0,0,0,0.04)',
                transform: isHover ? 'translateY(-2px)' : 'none',
              }}>
              <span style={{ width: 48, height: 48, borderRadius: 12, background: isHover ? `${c}22` : `${c}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.18s' }}>
                <VtIcon name={m.icon} size={22} style={{ color: c }} />
              </span>
              <div>
                <p style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 800, color: isHover ? c : 'var(--ink)', transition: 'color 0.15s' }}>{m.label}</p>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.4 }}>{m.desc}</p>
              </div>
              <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: c }} />
                <span style={{ fontSize: 11.5, fontWeight: 700, color: c, letterSpacing: 0.3 }}>Abrir formulário</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   COMPONENTE PRINCIPAL — PrConsulta
   Tela 1: seleção de especialidade em cards
   Tela 2: formulário completo da especialidade selecionada
   ============================================================ */
function PrConsulta({ at, patch, go, integrated, setAnamnese, setExame, setSistemas, setDiag, patient, onPickOdonto }) {
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  const models  = (window.vtConsultModels ? window.vtConsultModels() : window.PR.consultModels);
  /* p84: especialidades LIGADAS (Configurações › Especialidades e
     Consultas). enabledIds84 = null quando o resolvedor não existe
     (aí vale o comportamento de hoje: todas aparecem). A lista
     COMPLETA (models) segue resolvendo o modelo ATIVO — atendimento
     em curso de especialidade recém-desligada continua abrindo e
     lendo normalmente; o filtro vale só para a ESCOLHA nova. */
  const enabledIds84 = window.vtEnabledSpecialtyIds ? window.vtEnabledSpecialtyIds() : null;
  const specModels84 = enabledIds84 ? models.filter((m) => m.id !== 'livre' && enabledIds84.indexOf(m.id) >= 0) : models.filter((m) => m.id !== 'livre');
  const pickModels84 = enabledIds84 ? models.filter((m) => m.id === 'livre' || enabledIds84.indexOf(m.id) >= 0) : models;
  /* Rodada Consulta Travada (p33): a view é local e renasce a cada
     montagem (trocar de módulo desmonta o PrConsulta) — por isso a
     trava do modelo é lida do REGISTRO: atendimento com o modelo já
     definido (at.consultModelLocked) abre direto no formulário, sem
     passar pelo seletor de especialidade. Sem a trava, a escolha
     continua livre (view inicial 'pick'), como sempre foi. */
  /* Rodada Atendimento & Prontuário (p36, Parte B): a restauração do
     modelo NÃO depende mais SÓ de consultModelLocked. O campo provou
     falhar em situações reais: (1) registros com modelo e consulta
     preenchida mas SEM a trava — criados antes da p33 ou por caminhos
     que gravam consultModel sem travar (a consulta do Flock, com
     queixa e ficha preenchidas, abria no SELETOR apesar de pronta);
     (2) a migração da p34 apaga a trava de registro recém-selecionado
     e ainda sem conteúdo quando roda de novo numa cópia dos dados sem
     a flag _migTravaConsultaP34 (cópias divergentes da sincronização);
     (3) a própria seleção. Agora o modelo está fixo quando: a trava
     está gravada (p33), OU a seleção foi feita (consultModelChosen —
     campo novo que a migração NÃO apaga), OU a consulta já tem
     conteúdo (só se preenche dentro do formulário, logo o modelo já
     foi escolhido). Atendimento novo, só com a sugestão da Agenda,
     segue abrindo no seletor livre (p34 preservada).
     NOTA p37 (Trava Definitiva): a regra de fixação acima foi
     substituída — a soma de sinais (trava OU escolha OU conteúdo)
     travava a Consulta em Clínica Geral sem seleção, porque o
     predicado disparava com conteúdo de fora da ficha (pedido de
     exame) e a autocura gravava a trava a partir do falso positivo.
     Da p37 em diante: a SELEÇÃO só faz reabrir no formulário (com
     troca livre enquanto a ficha está vazia) e a TRAVA é só o
     conteúdo real, pelo predicado auditado. Ver o bloco da decisão
     logo abaixo. */
  /* Rodada Consulta — Trava Definitiva (p37): a TRAVA não é mais a
     soma de sinais da p36 — trava é CONTEÚDO, e só conteúdo. O
     predicado auditado (vtConsultaIniciada, p37) responde "a ficha
     deste atendimento tem conteúdo real digitado?": pedido de exame
     (lançado fora da Consulta), texto-lixo e select isolado de outra
     ficha não contam mais. A SELEÇÃO (consultModelChosen) continua
     fazendo a Consulta reabrir direto no formulário do modelo
     (p36-B), mas, com o formulário completamente vazio, o Gabriel
     pode TROCAR de modelo pelo seletor — desfazer um toque errado
     não custa um atendimento novo. consultModelLocked vira só o
     registro gravado da trava (escrito pela autocura quando há
     conteúdo); sozinho, sem conteúdo, ele não fixa nada. */
  const consultaIniciadaB = window.vtConsultaIniciada ? window.vtConsultaIniciada(at)
    : !!((at.queixa && /[\p{L}\p{N}]/u.test(String(at.queixa))) || (at.diag && at.diag.principal));
  const conteudoReal = !!consultaIniciadaB;
  const escolhido = !!at.consultModelChosen;
  const travado = conteudoReal;
  const abreForm = !!(escolhido || conteudoReal);
  const [view, setView] = eUse(abreForm ? 'form' : 'pick');
  const [novoExame, setNovoExame] = eUse('');
  const activeId = at.consultModel || 'geral';
  const activeM  = models.find((m) => m.id === activeId) || models[0];
  const activeC  = CONSULT_COLORS[activeId] || 'var(--teal)';
  /* Nome do tipo resolvido (padrão p32 — vtTipoConsulta) exibido no
     selo de modelo fixo quando o atendimento está travado. */
  const tipoResolvido = window.vtTipoConsulta ? window.vtTipoConsulta(at, window.vtConsults ? window.vtConsults() : []) : activeM.label;
  /* Seções visíveis do modelo — Rodada A; default tudo ligado = comportamento atual. */
  const inc = window.vtConsultInclude ? window.vtConsultInclude(activeId) : { roteiro: true, exame: true, sistemas: true };
  const PR_VETS  = window.vtVets();
  const selVet   = PR_VETS.find((v) => at.vet.includes(v.name)) || PR_VETS[0];

  /* Autocura (p36, refeita na p37): converge o registro gravado à
     verdade do conteúdo, nos DOIS sentidos, uma vez por montagem.
     Com conteúdo real e sem a trava gravada: grava a trava (e a
     escolha) — a direção que a p36 já fazia. SEM conteúdo real e com
     a trava gravada: DESGRAVA a trava — é o autorreparo dos registros
     que a autocura antiga travou por falso positivo (pedido de exame,
     texto-lixo, select de outra ficha) e que a migração p37 não
     alcançou (ex.: cópia divergente da sincronização). Depois da
     gravação a condição se desfaz e não há laço. */
  React.useEffect(() => {
    if (conteudoReal && !at.consultModelLocked) patch({ consultModelLocked: true, consultModelChosen: true });
    else if (!conteudoReal && at.consultModelLocked) patch({ consultModelLocked: false });
    // eslint-disable-next-line
  }, []);

  const useModel = (m) => {
    /* Rodada Consulta Travada (p33) + Trava Definitiva (p37): a
       troca só é recusada quando a consulta já tem CONTEÚDO real —
       aí o modelo está definido neste atendimento e outra consulta
       (outro tipo) é um NOVO atendimento (outro serviço/
       profissional). Com o formulário ainda vazio, selecionar é
       livre e reversível: a seleção abaixo grava consultModelChosen
       (a Consulta reabre neste formulário), mas NÃO grava a trava —
       quem trava é o primeiro conteúdo digitado, via predicado e
       autocura. */
    if (travado) { window.vtToast('O modelo desta consulta já está definido neste atendimento. Para outra consulta, abra um novo atendimento.', 'err'); return; }
    /* B3: casa por MODELO (c.model === m.id), não por label — nenhum label de tipo do seed é igual ao label do modelo, então por label o preço nunca era aplicado. */
    const tipos = window.vtConsults ? window.vtConsults() : [];
    let ct = tipos.find((c) => c.model === m.id) || null;
    /* Rodada Clínica Geral (2026-12-10): se a lista de tipos do usuário
       não tem NENHUM tipo apontando para o modelo escolhido (caso real
       de produção: a lista tinha um único tipo, "Consulta Odontológica"
       — trocar para Clínica Geral não achava tipo, o toast saía sem
       valor, at.value não era gravado e a linha da consulta congelava
       no preço anterior), o preço vem do tipo padrão de fábrica daquele
       modelo — a mesma fonte do "Restaurar padrão" de Tipos de consulta
       (VT_CONSULT_DEFAULTS || VtData.consultTypes), normalizada como o
       vtConsults faz. Tipo do usuário, quando existe, sempre vence: o
       fallback só age na ausência total de tipo para o modelo. */
    if (!ct) {
      const defs = (window.VT_CONSULT_DEFAULTS || (window.VtData && window.VtData.consultTypes) || [])
        .map((t) => ({ ...t, price: window.vtConsultPrice ? window.vtConsultPrice(t.price) : (Number(t.price) || 0), model: t.model || (window.vtModelGuess ? window.vtModelGuess(t.label) : 'geral') }));
      ct = defs.find((c) => c.model === m.id) || null;
    }
    /* Rodada Precificação (p26): o preço é o da ESPÉCIE do paciente —
       vtConsultPriceFor resolve o serviço vinculado da espécie
       (cão/gato/equino), senão o serviço-base, senão o price do tipo
       (que, vindo de vtConsults ou dos padrões de fábrica, é o legado). */
    const precoResolvido = ct ? (window.vtConsultPriceFor ? window.vtConsultPriceFor(ct, patient ? patient.species : null) : ct.price) : null;
    const precoConsulta = precoResolvido ? precoResolvido : null;
    /* p37: na TROCA com o formulário vazio, o motivo herdado do
       rótulo do modelo anterior acompanha o novo modelo; um motivo
       personalizado (diferente do rótulo anterior) é preservado. E a
       seleção grava consultModelLocked: false — seleção não é trava. */
    const prevM = at.consultModel ? models.find((x) => x.id === at.consultModel) : null;
    const motivoSel = (!at.motivo || (prevM && at.motivo === prevM.label)) ? m.label : at.motivo;
    const patchObj = { type: m.label, motivo: motivoSel, consultModel: m.id, consultModelLocked: false, consultModelChosen: true, ...(precoConsulta ? { value: precoConsulta } : {}) };
    /* AB2 (B3): se a aba Finalizar já persistiu itens editados
       (at.itens + _itensEditados, sem fechamento), montarItens/
       buildChargeItems passam a ler os itens CONGELADOS e a linha da
       consulta ficaria com o preço ANTIGO — o toast e o at.value
       diriam o novo, a cobrança guardaria o antigo. Atualiza a linha
       da consulta dentro de at.itens no mesmo patch (preservando
       qtd/desconto da linha). */
    if (precoConsulta && at._itensEditados && Array.isArray(at.itens) && at.itens.length && !at.fechamento) {
      let trocou = false;
      const pm = (v) => window.vtFlow ? window.vtFlow.parseMoney(v) : (Number(v) || 0);
      const nextItens = at.itens.map((it) => {
        if (trocou || !(it.id === 'c0' || it.tipo === 'Consulta')) return it;
        trocou = true;
        const qtd = Number(it.qtd) || 1;
        const desconto = pm(it.desconto);
        return { ...it, nome: m.label, valorUnit: precoConsulta, valor: Math.round((precoConsulta * qtd - desconto) * 100) / 100 };
      });
      if (trocou) patchObj.itens = nextItens;
    }
    patch(patchObj);
    /* Rodada Fluxo de Consulta (2026-12-11): escolher a especialidade
       Odontologia mostra o FORMULÁRIO da consulta odontológica aqui
       mesmo. O desvio da AB2 (B2) — que chamava onPickOdonto e abria o
       odontograma ao escolher o modelo — foi removido a pedido do
       Gabriel: "Odontograma é diferente de consulta." O gráfico segue
       a um clique, na pílula Odontograma do cabeçalho do prontuário
       (onOpenOdonto); o prop onPickOdonto deixa de ser usado. */
    setView('form');
    window.vtToast(`Especialidade "${m.label}" selecionada.${precoConsulta ? ' Valor: ' + precoConsulta : ''}`, 'ok');
  };

  /* p84: com UMA só especialidade ligada, a consulta entra DIRETO
     nela — o mesmo caminho de tocar no cartão (useModel), uma vez,
     na abertura de um atendimento ainda sem escolha e sem conteúdo.
     Depois de escolhido, o "trocar especialidade" volta à escolha
     filtrada normalmente (este efeito não prende o usuário). */
  const autoPick84 = React.useRef(false);
  React.useEffect(() => {
    if (autoPick84.current) return;
    if (!enabledIds84 || view !== 'pick' || escolhido || conteudoReal) return;
    if (specModels84.length === 1) { autoPick84.current = true; useModel(specModels84[0]); }
    // eslint-disable-next-line
  }, []);

  /* tela de seleção */
  /* p84: a escolha mostra só as especialidades LIGADAS (+ Modelo
     Livre). O resolvedor vtEnabledSpecialtyIds SUBSUME o filtro do
     onboarding da p41: sem estado gravado, o conjunto ligado de
     quem passou pelo primeiro acesso É a seleção dele (a mesma
     lista que o vtOnboardingFilterModels devolvia); com a chave
     mexida em Configurações, vale o estado gravado — um filtro só,
     sem divergência. Sem NENHUMA ligada: estado vazio orientado
     (o seletor nunca trava o atendimento). */
  if (view === 'pick') {
    if (enabledIds84 && specModels84.length === 0) return (
      <div style={{ padding: '40px 28px', background: 'var(--card)', borderRadius: 14, border: '1px solid var(--line)', boxShadow: '0 2px 14px rgba(0,0,0,0.07)', textAlign: 'center' }}>
        <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 800, color: 'var(--ink)' }}>Nenhuma especialidade ligada</h2>
        <p style={{ margin: '0 auto', fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.55, maxWidth: 460 }}>Todas as especialidades estão desligadas para o atendimento, então não há formulário de consulta para abrir aqui. Ligue as que você atende em <b>Configurações › Especialidades e Consultas</b> — é só virar a chave da especialidade. Atendimentos já registrados não são afetados.</p>
      </div>
    );
    return <SpecialtyPicker models={pickModels84} onSelect={useModel} />;
  }

  /* ── MODELO LIVRE ── */
  if (activeId === 'livre') {
    const dData = at.diag || {};
    const setD = (k, v) => setDiag && setDiag(k, v);
    const livreC = '#64748b';
    return (
      <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', boxShadow: '0 2px 14px rgba(0,0,0,0.07)', background: 'var(--card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '17px 24px 15px', borderBottom: '1px solid var(--line)', background: `${livreC}08` }}>
          <span style={{ width: 44, height: 44, borderRadius: 11, background: `${livreC}1a`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <VtIcon name="pen" size={21} style={{ color: livreC }} />
          </span>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>Modelo Livre</h2>
            <p style={{ margin: '1px 0 0', fontSize: 12, color: 'var(--muted)' }}>Consulta personalizada sem estrutura pré-definida</p>
          </div>
          {travado ? (
            <span title="Modelo definido neste atendimento — para outra consulta, abra um novo atendimento" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${livreC}40`, background: `${livreC}10`, color: livreC, fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
              🔒 {tipoResolvido} · fixo neste atendimento
            </span>
          ) : (
            <button onClick={() => setView('pick')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${livreC}40`, background: `${livreC}10`, color: livreC, fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0 }}>
              <VtIcon name="chevron" size={12} style={{ transform: 'rotate(180deg)' }} /> Trocar especialidade
            </button>
          )}
          <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>{fmtDate(at.date)} · {at.time}</span>
        </div>
        <div style={{ padding: '4px 24px 40px' }}>
          <div style={{ paddingTop: 16 }}><RiskBanner at={at} patch={patch} /></div>
          <SLabel color={livreC} first>Dados da Consulta</SLabel>
          <div className="pr-fieldrow c3" style={{ marginBottom: 12 }}>
            <label className="pr-field"><span>Data</span>
              <VtField value={at.date} onChange={(v) => patch({ date: v })} mask="date" />
            </label>
            <label className="pr-field"><span>Hora</span>
              <input value={at.time} onChange={(e) => patch({ time: e.target.value })} placeholder="00:00" />
            </label>
            <label className="pr-field"><span>Veterinário responsável</span>
              <select value={(PR_VETS.find((v) => at.vet.includes(v.name)) || PR_VETS[0] || {}).name || ''} onChange={(e) => { const v = PR_VETS.find((x) => x.name === e.target.value); patch({ vet: 'M.V. ' + e.target.value, vetColor: v ? v.color : at.vetColor }); }}>
                {PR_VETS.map((v) => <option key={v.id}>{v.name}</option>)}
              </select>
            </label>
          </div>
          <div className="pr-fieldrow c3" style={{ marginBottom: 10 }}>
            <label className="pr-field"><span>Local do atendimento</span>
              {/* Rodada Custo Real: além dos locais genéricos, cada
                  clínica parceira cadastrada é uma opção própria
                  ('Parceira: <nome>') — escolher grava local +
                  parceiraId juntos, e é o parceiraId que faz o
                  aluguel da clínica entrar como custo no fechamento. */}
              <select value={at.local} onChange={(e) => { const v = e.target.value; const parc = (window.vtParceiras ? window.vtParceiras() : []).find((p) => ('Parceira: ' + p.nome) === v); patch({ local: v, parceiraId: parc ? parc.id : '' }); }}>
                {PR_LOCAIS.map((l) => <option key={l}>{l}</option>)}
                {(window.vtParceiras ? window.vtParceiras() : []).map((p) => <option key={p.id} value={'Parceira: ' + p.nome}>{'Parceira: ' + p.nome}</option>)}
              </select>
            </label>
            <label className="pr-field"><span>Motivo da consulta</span>
              <input value={at.motivo} onChange={(e) => patch({ motivo: e.target.value })} placeholder="Ex.: Avaliação de rotina" />
            </label>
            {/* Rodada Refinos (adição ao item 1): o campo "Peso atual"
                saiu daqui — na consulta o peso só é lançado no registro
                de Sinais Vitais (histórico datado, com autor). */}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>É retorno?</span>
            {['Sim', 'Não'].map((opt) => {
              const isYes = opt === 'Sim';
              const sel = at.isRetorno ? isYes : !isYes;
              return (
                <button key={opt} onClick={() => patch({ isRetorno: isYes })}
                  style={{ padding: '6px 20px', borderRadius: 9, border: `1.5px solid ${sel ? livreC : 'var(--line)'}`, background: sel ? `${livreC}18` : '#fff', color: sel ? livreC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.13s' }}>
                  {opt}
                </button>
              );
            })}
          </div>
          <SLabel color={livreC}>Queixa Principal</SLabel>
          <label className="pr-field"><span>Queixa principal (relato do responsável)</span>
            <textarea value={at.queixa || ''} onChange={(e) => patch({ queixa: e.target.value })} placeholder="Relato livre do responsável ou observações do atendimento..." style={{ ...taStyle, minHeight: 90 }} />
          </label>
          <SLabel color={livreC}>Evolução &amp; Observações</SLabel>
          <VtRichText value={at.exameObs || ''} onChange={(html) => patch({ exameObs: html })} placeholder="Evolução do quadro, achados clínicos relevantes, observações gerais..." minHeight={120} />
          <SLabel color={livreC}>Diagnóstico</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Diagnóstico<i style={{ color: 'var(--red)' }}> *</i></p>
              <VtRichText value={dData.principal || ''} onChange={(html) => setD('principal', html)} placeholder="Diagnóstico definitivo ou mais provável" minHeight={70} />
            </div>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Prognóstico</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {PROGNOSTICO_OPTS.map(({ v, color }) => {
                  const sel = dData.prognostico === v;
                  return (
                    <button key={v} onClick={() => setD('prognostico', sel ? '' : v)}
                      style={{ padding: '8px 22px', borderRadius: 9, border: `2px solid ${color}`, background: sel ? color : '#fff', color: sel ? '#fff' : color, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', transition: 'all 0.15s', boxShadow: sel ? `0 2px 8px ${color}44` : 'none' }}>{v}</button>
                  );
                })}
              </div>
            </div>
          </div>
          <SLabel color={livreC}>Tratamento</SLabel>
          <VtRichText value={at.tratamento || ''} onChange={(html) => patch({ tratamento: html })} placeholder="Tratamento instituído, condutas, medicações administradas na consulta..." minHeight={80} />
          <SLabel color={livreC}>Próximos Passos</SLabel>
          <VtRichText value={at.proximosPassos || ''} onChange={(html) => patch({ proximosPassos: html })} placeholder="Plano de alta, retorno previsto, orientações ao responsável..." minHeight={72} />
          <div style={{ marginTop: 28, padding: '16px 20px', background: '#fefce8', border: '1.5px solid #fcd34d', borderRadius: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>Observações Internas <span style={{ fontWeight: 400 }}>— nunca compartilhadas com o responsável nem incluídas no PDF</span></p>
            </div>
            <textarea value={at.obsInterna || ''} onChange={(e) => patch({ obsInterna: e.target.value })}
              placeholder="Notas clínicas privadas, suspeitas, observações de conduta interna..."
              style={{ ...taStyle, minHeight: 72, background: '#fff', borderColor: '#fcd34d' }} />
          </div>
          <AgendarRetorno at={at} patch={patch} patient={patient} />
        </div>
      </div>
    );
  }

  /* ── ODONTOLOGIA ── formulário clínico completo ── */
  if (activeId === 'odonto') {
    const odC = '#2563eb';
    /* Rodada Prontuários (2026-12-11): o modelo Odontologia passa a
       ser a ficha de papel do Dr. Gabriel. Dados da ficha em
       at.fichaOdonto; queixa principal e medicações reutilizam
       at.queixa / at.medicacoesUso (alertas e resumo). Sinais vitais
       NÃO fazem parte desta consulta — vivem no histórico da ficha
       do paciente (bloco VitalsRef). Campos do modelo anterior com
       dados continuam visíveis no bloco "Registros do modelo
       anterior" (somente leitura) — nada some de prontuário salvo. */
    const F = at.fichaOdonto || {};
    const setF = (k, v) => patch({ fichaOdonto: { ...F, [k]: v } });
    const FE = F.exame || {};
    const setFE = (k, v) => setF('exame', { ...FE, [k]: v });
    const hasFichaAnamnese = !!(at.queixa || F.histDental || F.histAnestesico || F.comorbidades || F.medicacoesSN || at.medicacoesUso || F.alimFrequencia || (F.alimTipos || []).length || F.ossosPetiscos || F.escovacao || F.aceitaManipular);
    /* p33: a anotação do odontograma estático (F.chartImg) também é
       dado da seção — com ela salva, a seção de exame reaparece mesmo
       se estiver desligada na configuração (regra do vtSectionOn). */
    const hasFichaExame = Object.keys(FE).some((k) => FE[k] === true || (FE[k] && String(FE[k]).trim() !== '')) || !!F.chartImg;
    const hasFichaDiag = !!(F.parecer || F.tratamentoRecomendado || F.medicacaoPreOp);
    const showF = (k, has) => vtSectionOn(inc[k], has);
    const toggleFichaExame = (item) => patch(vtFichaToggleExame(at, item));
    const setExamesOutros = (txt) => patch(vtFichaSetOutros(at, txt));
    /* Registros do modelo anterior (somente leitura) */
    const legacyRows = [];
    if (at.duracao) legacyRows.push(['Duração / evolução', at.duracao]);
    if ((at.comorbidades || []).length) legacyRows.push(['Comorbidades', at.comorbidades.join(', ')]);
    if (at.vacinaStatus) legacyRows.push(['Vacinação / vermifugação', at.vacinaStatus]);
    if (at.anamneseGeral) legacyRows.push(['Anamnese geral', at.anamneseGeral]);
    if (at.apetite) legacyRows.push(['Apetite', at.apetite]);
    if (at.hidrica) legacyRows.push(['Ingestão hídrica', at.hidrica]);
    if (at.miccao) legacyRows.push(['Micção', at.miccao]);
    if (at.evacuacao) legacyRows.push(['Evacuação', at.evacuacao]);
    if (at.emese) legacyRows.push(['Êmese / regurgitação', at.emese]);
    if ((at.checklistTriagem || []).length) legacyRows.push(['Checklist de triagem', at.checklistTriagem.join(', ')]);
    const legVit = [['Temperatura', at.tempC, '°C'], ['Freq. cardíaca', at.fc, 'bpm'], ['Freq. respiratória', at.fr, 'mpm'], ['TPC', at.tpc, ''], ['Mucosas', at.mucosas, ''], ['Hidratação', at.hidratacao, ''], ['Linfonodos', at.linfonodos, ''], ['Auscultação cardiopulmonar', at.ausculta, ''], ['Palpação abdominal', at.palpacao, ''], ['ECC', at.ecc, '/9']]
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([l, v, u]) => `${l}: ${v}${u ? ' ' + u : ''}`);
    if (legVit.length) legacyRows.push(['Exame físico (modelo anterior)', legVit.join(' · ')]);
    // Rodada Refinos (adição ao item 1): peso gravado pelo campo
    // "Peso atual" da anamnese (removido nesta rodada) continua
    // visível aqui — e segue no histórico de sinais vitais da ficha
    // via vtPatientVitals (que lê at.weight dos atendimentos).
    if (at.weight) legacyRows.push(['Peso registrado na consulta (campo antigo)', (window.vtPesoDisplay ? window.vtPesoDisplay(at.weight) : at.weight)]);
    if (at.diagDiferenciais) legacyRows.push(['Diagnósticos diferenciais', at.diagDiferenciais]);
    if (at.diagPresuntivo) legacyRows.push(['Diagnóstico presuntivo', at.diagPresuntivo]);
    if (at.conduta) legacyRows.push(['Conduta / tratamento', at.conduta]);
    if (at.prognostico) legacyRows.push(['Prognóstico', at.prognostico]);
    if (at.retorno) legacyRows.push(['Retorno / reavaliação', at.retorno]);
    if ((at.examesComp || []).length) legacyRows.push(['Exames complementares (modelo anterior)', at.examesComp.join(', ')]);
    // Solicitações de exame: objetos em at.exames (fluxo da aba
    // Exames) + nomes legados de at.examesComp, via vtExLinhas.
    // Rodada Refinos (item 2): valor e resultado NÃO são mais editados
    // aqui — o pedido de exames é só requisição; resultado legado
    // gravado em at.exames aparece somente-leitura na seção 5 abaixo.
    const exSol = vtExLinhas(at);

    return (
      <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', boxShadow: '0 2px 14px rgba(0,0,0,0.07)', background: 'var(--card)' }}>
        {/* ══ CABEÇALHO ══ */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '17px 24px 15px', borderBottom: '1px solid var(--line)', background: `${odC}08` }}>
          <span style={{ width: 44, height: 44, borderRadius: 11, background: `${odC}1a`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <VtIcon name="tooth" size={21} style={{ color: odC }} />
          </span>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>Odontologia</h2>
            <p style={{ margin: '1px 0 0', fontSize: 12, color: 'var(--muted)' }}>Avaliação periodontal, odontograma e protocolo dental</p>
          </div>
          {travado ? (
            <span title="Modelo definido neste atendimento — para outra consulta, abra um novo atendimento" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${odC}40`, background: `${odC}10`, color: odC, fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
              🔒 {tipoResolvido} · fixo neste atendimento
            </span>
          ) : (
            <button onClick={() => setView('pick')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${odC}40`, background: `${odC}10`, color: odC, fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0 }}>
              <VtIcon name="chevron" size={12} style={{ transform: 'rotate(180deg)' }} /> Trocar especialidade
            </button>
          )}
          <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>{fmtDate(at.date)} · {at.time}</span>
        </div>

        {/* ══ FORMULÁRIO ══ */}
        <div style={{ padding: '4px 24px 48px' }}>
          <div style={{ paddingTop: 16 }}><RiskBanner at={at} patch={patch} /></div>
          <VitalsRef at={at} patient={patient} />

          {/* ─── 1. ANAMNESE (ficha odontológica) ─── */}
          {showF('fichaAnamnese', hasFichaAnamnese) && (<>
          <SLabel color={odC} first>Anamnese</SLabel>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14, flexWrap: 'wrap' }}>
            {/* Rodada Refinos (adição ao item 1): o campo "Peso atual"
                que ficava aqui, no topo da Anamnese, SAIU — era o peso
                duplicado que o Gabriel apontou (dava para lançar aqui e
                em Sinais Vitais). Na consulta, peso só no registro de
                Sinais Vitais (VitalsRef, acima) ou pelo cabeçalho do
                atendimento; peso antigo gravado neste campo continua
                visível em "Registros do modelo anterior". */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>É retorno?</span>
              {['Sim', 'Não'].map((opt) => {
                const isYes = opt === 'Sim';
                const sel = at.isRetorno ? isYes : !isYes;
                return (
                  <button key={opt} onClick={() => patch({ isRetorno: isYes })}
                    style={{ padding: '6px 20px', borderRadius: 9, border: `1.5px solid ${sel ? odC : 'var(--line)'}`, background: sel ? `${odC}18` : '#fff', color: sel ? odC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.13s' }}>
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="pr-field"><span>Queixa principal</span>
              <textarea value={at.queixa || ''} onChange={(e) => patch({ queixa: e.target.value })} placeholder="Motivo da consulta relatado pelo responsável…" style={{ ...taStyle, minHeight: 72 }} />
            </label>
            <label className="pr-field"><span>Histórico dental</span>
              <textarea value={F.histDental || ''} onChange={(e) => setF('histDental', e.target.value)} placeholder="Tratamentos dentários anteriores, extrações, profilaxias…" style={{ ...taStyle, minHeight: 52 }} />
            </label>
            <label className="pr-field"><span>Histórico anestésico</span>
              <textarea value={F.histAnestesico || ''} onChange={(e) => setF('histAnestesico', e.target.value)} placeholder="Anestesias anteriores e intercorrências…" style={{ ...taStyle, minHeight: 52 }} />
            </label>
            <label className="pr-field"><span>Doenças pré-existentes / comorbidades</span>
              <textarea value={F.comorbidades || ''} onChange={(e) => setF('comorbidades', e.target.value)} placeholder="Doenças conhecidas do paciente…" style={{ ...taStyle, minHeight: 52 }} />
            </label>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Medicações em uso?</p>
              <div style={{ display: 'flex', gap: 6, marginBottom: F.medicacoesSN === 'sim' ? 10 : 0 }}>
                {[['nao', 'Não'], ['sim', 'Sim']].map(([v, l]) => (
                  <QBtn key={v} active={F.medicacoesSN === v} color={odC} onClick={() => setF('medicacoesSN', F.medicacoesSN === v ? '' : v)}>{l}</QBtn>
                ))}
              </div>
              {F.medicacoesSN === 'sim' && (
                <label className="pr-field"><span>Quais?</span>
                  <textarea value={at.medicacoesUso || ''} onChange={(e) => patch({ medicacoesUso: e.target.value })} placeholder="Fármaco, dose e frequência…" style={{ ...taStyle, minHeight: 52 }} />
                </label>
              )}
            </div>
            <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <label className="pr-field"><span>Alimentação — frequência</span>
                <input value={F.alimFrequencia || ''} onChange={(e) => setF('alimFrequencia', e.target.value)} placeholder="Ex.: 2x ao dia" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
              </label>
              <div>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Alimentação — tipo</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {['Ração seca', 'Ração úmida', 'Alimentação natural', 'Caseira'].map((o) => {
                    const sel = (F.alimTipos || []).includes(o);
                    return <QBtn key={o} active={sel} color={odC} onClick={() => setF('alimTipos', sel ? (F.alimTipos || []).filter((x) => x !== o) : [...(F.alimTipos || []), o])}>{o}</QBtn>;
                  })}
                </div>
              </div>
              <div>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Oferece ossos, petiscos ou brinquedos duros?</p>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[['nao', 'Não'], ['sim', 'Sim']].map(([v, l]) => (
                    <QBtn key={v} active={F.ossosPetiscos === v} color={odC} onClick={() => setF('ossosPetiscos', F.ossosPetiscos === v ? '' : v)}>{l}</QBtn>
                  ))}
                </div>
              </div>
              <div>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Higiene oral — frequência da escovação</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {[['diaria', 'Diária'], ['semana', '1x por semana'], ['esporadica', 'Esporádica'], ['nunca', 'Nunca']].map(([v, l]) => (
                    <QBtn key={v} active={F.escovacao === v} color={odC} onClick={() => setF('escovacao', F.escovacao === v ? '' : v)}>{l}</QBtn>
                  ))}
                </div>
              </div>
              <div>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Aceita manipular a boca?</p>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[['sim', 'Sim'], ['nao', 'Não']].map(([v, l]) => (
                    <QBtn key={v} active={F.aceitaManipular === v} color={odC} onClick={() => setF('aceitaManipular', F.aceitaManipular === v ? '' : v)}>{l}</QBtn>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </>)}

          {/* ─── 2. OBSERVAÇÕES (ficha) ─── */}
          {showF('fichaObs', !!F.observacoes) && (<>
          <SLabel color={odC}>Observações</SLabel>
          <textarea value={F.observacoes || ''} onChange={(e) => setF('observacoes', e.target.value)} placeholder="Observações da consulta…" style={{ ...taStyle, minHeight: 72 }} />
          </>)}

          {/* ─── 3. EXAME FÍSICO ORAL (ficha) ─── */}
          {showF('fichaExame', hasFichaExame) && (<>
          <SLabel color={odC}>Exame físico</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {[['assimetria', 'Assimetria de cabeça'], ['aumentoVolume', 'Aumento de volume'], ['fistula', 'Fístula']].map(([k, l]) => {
                const sel = !!FE[k];
                return (
                  <button key={k} onClick={() => setFE(k, !sel)}
                    style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 14px', borderRadius: 8, border: `1.5px solid ${sel ? odC : 'var(--line)'}`, background: sel ? `${odC}12` : 'var(--bg)', color: sel ? odC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.15s' }}>
                    <span style={{ width: 14, height: 14, borderRadius: 3, border: `1.5px solid ${sel ? odC : 'var(--muted)'}`, background: sel ? odC : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#fff', flexShrink: 0 }}>{sel ? '✓' : ''}</span>
                    {l}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[['Linfonodo', 'linfonodo'], ['Lábios', 'labios'], ['Saliva', 'saliva'], ['Mucosas', 'mucosas']].map(([label, key]) => (
                <label key={key} className="pr-field"><span>{label}</span>
                  <input value={FE[key] || ''} onChange={(e) => setFE(key, e.target.value)} placeholder="—" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
                </label>
              ))}
            </div>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Oclusão</p>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {[['normal', 'Normal'], ['outras', 'Outras']].map(([v, l]) => (
                  <QBtn key={v} active={FE.oclusao === v} color={odC} onClick={() => setFE('oclusao', FE.oclusao === v ? '' : v)}>{l}</QBtn>
                ))}
                {FE.oclusao === 'outras' && (
                  <input value={FE.oclusaoOutras || ''} onChange={(e) => setFE('oclusaoOutras', e.target.value)} placeholder="Descreva a oclusão…" style={{ flex: 1, minWidth: 180, fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 12px', background: '#fff' }} />
                )}
              </div>
            </div>
            <label className="pr-field"><span>Outros</span>
              <input value={FE.outros || ''} onChange={(e) => setFE('outros', e.target.value)} placeholder="Outros achados do exame…" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
            </label>
            {/* Rodada Consulta Odonto (p33): odontograma ESTÁTICO anotável
                da espécie, no fim da seção de exame — registro da
                avaliação (o gráfico interativo do procedimento é outro
                módulo, intocado). Só no ramo odontológico. */}
            <OdontoChartAnot species={patient ? patient.species : ''} value={F.chartImg || ''} onSave={(img) => setF('chartImg', img || '')} color={odC} />
          </div>
          </>)}

          {/* ─── 4. DIAGNÓSTICO (ficha) ─── */}
          {showF('fichaDiag', hasFichaDiag) && (<>
          <SLabel color={odC}>Diagnóstico</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <label className="pr-field"><span>Parecer clínico</span>
              <textarea value={F.parecer || ''} onChange={(e) => setF('parecer', e.target.value)} placeholder="Parecer clínico…" style={{ ...taStyle, minHeight: 60, background: '#fff' }} />
            </label>
            <label className="pr-field"><span>Tratamento recomendado</span>
              <textarea value={F.tratamentoRecomendado || ''} onChange={(e) => setF('tratamentoRecomendado', e.target.value)} placeholder="Tratamento recomendado…" style={{ ...taStyle, minHeight: 60, background: '#fff' }} />
            </label>
            <label className="pr-field"><span>Medicação pré-operatória</span>
              <textarea value={F.medicacaoPreOp || ''} onChange={(e) => setF('medicacaoPreOp', e.target.value)} placeholder="Medicação pré-operatória…" style={{ ...taStyle, minHeight: 52, background: '#fff' }} />
            </label>
          </div>
          </>)}

          {/* ─── 5. EXAMES SOLICITADOS (ficha → pedido de exames) ─── */}
          {showF('fichaExames', exSol.length > 0) && (<>
          <SLabel color={odC}>Exames solicitados</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '20px 22px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {PR_FICHA_EXAMES.map((item) => {
                const sel = vtFichaExameSel(at, item);
                return (
                  <button key={item.label} onClick={() => toggleFichaExame(item)}
                    style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 14px', borderRadius: 8, border: `1.5px solid ${sel ? odC : 'var(--line)'}`, background: sel ? `${odC}12` : 'var(--bg)', color: sel ? odC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.15s' }}>
                    <span style={{ width: 14, height: 14, borderRadius: 3, border: `1.5px solid ${sel ? odC : 'var(--muted)'}`, background: sel ? odC : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#fff', flexShrink: 0 }}>{sel ? '✓' : ''}</span>
                    {item.label}
                  </button>
                );
              })}
            </div>
            <label className="pr-field" style={{ marginTop: 14, display: 'block' }}><span>Outros exames</span>
              <input value={F.examesOutros || ''} onChange={(e) => setExamesOutros(e.target.value)} placeholder="Exames fora da lista…" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
            </label>
            {exSol.some((ex) => ex.resultado) && (
              <div style={{ marginTop: 14 }}>
                <p style={{ margin: '0 0 8px', fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>Resultados registrados (somente leitura)</p>
                {exSol.filter((ex) => ex.resultado).map((ex) => (
                  <p key={ex.nome} style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--ink-2)' }}><b style={{ color: 'var(--ink)' }}>{ex.nome}:</b> {ex.resultado}</p>
                ))}
                <p style={{ fontSize: 12, color: 'var(--muted)', margin: '4px 0 0' }}>Os exames marcados entram no pedido da aba Exames. Resultados novos são registrados na ficha do paciente, aba Exames.</p>
              </div>
            )}
          </div>
          </>)}

          {/* ─── Registros do modelo anterior (somente leitura) ─── */}
          {legacyRows.length > 0 && (<>
          <SLabel color={odC}>Registros do modelo anterior</SLabel>
          <div style={{ background: 'var(--surface-2)', border: '1px dashed var(--line)', borderRadius: 12, padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {legacyRows.map(([l, v]) => (
              <p key={l} style={{ margin: 0, fontSize: 13, color: 'var(--ink-2)' }}><b style={{ color: 'var(--ink)' }}>{l}:</b> {v}</p>
            ))}
            <p style={{ margin: '4px 0 0', fontSize: 11.5, color: 'var(--muted)' }}>Campos do formulário anterior, mantidos visíveis para não perder o que já foi registrado neste prontuário.</p>
          </div>
          </>)}

          {/* ─── 5. PRÓXIMOS PASSOS ─── */}
          <SLabel color={odC}>Próximos Passos</SLabel>
          <VtRichText value={at.proximosPassos || ''} onChange={(html) => patch({ proximosPassos: html })} placeholder="Orientações de alta: cuidados em casa, alimentação pós-procedimento, retorno, observações para o responsável..." minHeight={80} />

          {/* ─── 6. OBSERVAÇÕES INTERNAS ─── */}
          <div style={{ marginTop: 28, padding: '16px 20px', background: '#fefce8', border: '1.5px solid #fcd34d', borderRadius: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>Observações Internas <span style={{ fontWeight: 400 }}>— nunca compartilhadas com o responsável nem incluídas no PDF</span></p>
            </div>
            <textarea value={at.obsInterna || ''} onChange={(e) => patch({ obsInterna: e.target.value })}
              placeholder="Notas clínicas privadas, suspeitas, observações de conduta interna..."
              style={{ ...taStyle, minHeight: 72, background: '#fff', borderColor: '#fcd34d' }} />
          </div>
          <AgendarRetorno at={at} patch={patch} patient={patient} />

        </div>
      </div>
    );
  }

  /* helpers de dados */
  const aData = at.anamnese || {};
  const exData = at.exame   || {};
  const dData  = at.diag    || {};

  const setA  = (k, v) => setAnamnese && setAnamnese(k, v);
  const updEx = (k, prop, val) => setExame && setExame(k, { ...(exData[k] || {}), [prop]: val });
  const setD  = (k, v) => setDiag && setDiag(k, v);

  /* roteiro da especialidade */
  const roteiros   = (window.vtConsultRoteiros && window.vtConsultRoteiros()) || {};
  const roteiroData = roteiros[activeId] || roteiros.geral || { label: 'Clínica geral', items: [] };
  const roteiroResp = at.roteiro || {};
  const setR = (item, prop, val) => {
    const key = activeId + '::' + item;
    patch({ roteiro: { ...roteiroResp, [key]: { ...(roteiroResp[key] || {}), [prop]: val } } });
  };
  const rAlt = roteiroData.items.filter((it) => (roteiroResp[activeId + '::' + it] || {}).s === 'alterado').length;

  /* anamnese por especialidade */
  const anamneseItems = window.vtAnamneseFor ? window.vtAnamneseFor(activeId) : [];

  /* parâmetros de exame físico */
  const examParams = window.vtExamCfg ? window.vtExamCfg() : [];

  /* campos de diagnóstico */
  const diagFields = window.vtDiagCfg ? window.vtDiagCfg() : [];
  const hasExameData = examParams.some((p) => { const v = exData[p.k] || {}; return (v.v !== undefined && v.v !== '') || !!v.s; }) || !!at.exameObs;
  const hasRoteiroData = Object.keys(roteiroResp).some((k) => k.indexOf(activeId + '::') === 0 && (((roteiroResp[k] || {}).s) || (roteiroResp[k] || {}).obs));
  const hasSistemasData = Object.values(at.sistemas || {}).some((v) => v && (typeof v === 'object' ? (v.s || v.obs) : v));

  return (
    <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', boxShadow: '0 2px 14px rgba(0,0,0,0.07)', background: 'var(--card)' }}>

      {/* ══ CABEÇALHO DA ESPECIALIDADE ══ */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '17px 24px 15px', borderBottom: '1px solid var(--line)', background: `${activeC}08` }}>
        <span style={{ width: 44, height: 44, borderRadius: 11, background: `${activeC}1a`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <VtIcon name={activeM.icon} size={21} style={{ color: activeC }} />
        </span>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>{activeM.label}</h2>
          <p style={{ margin: '1px 0 0', fontSize: 12, color: 'var(--muted)' }}>{activeM.desc}</p>
        </div>
        {travado ? (
          <span title="Modelo definido neste atendimento — para outra consulta, abra um novo atendimento" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${activeC}40`, background: `${activeC}10`, color: activeC, fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
            🔒 {tipoResolvido} · fixo neste atendimento
          </span>
        ) : (
          <button onClick={() => setView('pick')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${activeC}40`, background: `${activeC}10`, color: activeC, fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0 }}>
            <VtIcon name="chevron" size={12} style={{ transform: 'rotate(180deg)' }} /> Trocar especialidade
          </button>
        )}
        <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>{at.date} · {at.time}</span>
      </div>

      {/* ══ FORMULÁRIO ══ */}
      <div style={{ padding: '4px 24px 40px' }}>
          <div style={{ paddingTop: 16 }}><RiskBanner at={at} patch={patch} /></div>
          <VitalsRef at={at} patient={patient} />

          {/* ─── 1. DADOS DA CONSULTA ─── */}
          <SLabel color={activeC} first>Dados da Consulta</SLabel>
          <div className="pr-fieldrow c3" style={{ marginBottom: 12 }}>
            <label className="pr-field"><span>Data</span>
              <VtField value={at.date} onChange={(v) => patch({ date: v })} mask="date" />
            </label>
            <label className="pr-field"><span>Hora</span>
              <input value={at.time} onChange={(e) => patch({ time: e.target.value })} placeholder="00:00" />
            </label>
            <label className="pr-field"><span>Veterinário responsável</span>
              <select value={selVet ? selVet.name : ''} onChange={(e) => { const v = PR_VETS.find((x) => x.name === e.target.value); patch({ vet: 'M.V. ' + e.target.value, vetColor: v ? v.color : at.vetColor }); }}>
                {PR_VETS.map((v) => <option key={v.id}>{v.name}</option>)}
              </select>
            </label>
          </div>
          <div className="pr-fieldrow c3" style={{ marginBottom: 10 }}>
            <label className="pr-field"><span>Local do atendimento</span>
              {/* Rodada Custo Real: idem ao outro formulário de
                  consulta — parceiras cadastradas viram opções
                  'Parceira: <nome>' e gravam parceiraId junto. */}
              <select value={at.local} onChange={(e) => { const v = e.target.value; const parc = (window.vtParceiras ? window.vtParceiras() : []).find((p) => ('Parceira: ' + p.nome) === v); patch({ local: v, parceiraId: parc ? parc.id : '' }); }}>
                {PR_LOCAIS.map((l) => <option key={l}>{l}</option>)}
                {(window.vtParceiras ? window.vtParceiras() : []).map((p) => <option key={p.id} value={'Parceira: ' + p.nome}>{'Parceira: ' + p.nome}</option>)}
              </select>
            </label>
            <label className="pr-field"><span>Motivo da consulta</span>
              <input value={at.motivo} onChange={(e) => patch({ motivo: e.target.value })} placeholder="Ex.: Avaliação odontológica de rotina" />
            </label>
            {/* Rodada Refinos (adição ao item 1): o campo "Peso atual"
                saiu daqui também — peso na consulta só em Sinais
                Vitais (histórico datado, com autor). */}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>É retorno?</span>
            {['Sim', 'Não'].map((opt) => {
              const isYes = opt === 'Sim';
              const sel = at.isRetorno ? isYes : !isYes;
              return (
                <button key={opt} onClick={() => patch({ isRetorno: isYes })}
                  style={{ padding: '6px 20px', borderRadius: 9, border: `1.5px solid ${sel ? activeC : 'var(--line)'}`, background: sel ? `${activeC}18` : '#fff', color: sel ? activeC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.13s' }}>
                  {opt}
                </button>
              );
            })}
          </div>

          {/* ─── 2. QUEIXA PRINCIPAL & HISTÓRICO ─── */}
          <SLabel color={activeC}>Queixa Principal & Histórico</SLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="pr-field"><span>Queixa principal (relato do responsável)</span>
              <textarea value={at.queixa || ''} onChange={(e) => patch({ queixa: e.target.value })} placeholder="Relato do responsável sobre o motivo do atendimento..." style={{ ...taStyle, minHeight: 68 }} />
            </label>
            <label className="pr-field"><span>Duração / evolução do problema</span>
              <input value={at.duracao || ''} onChange={(e) => patch({ duracao: e.target.value })} placeholder="Ex.: 3 dias, progressivo, piora à noite..." />
            </label>

            {/* Comorbidades */}
            <div>
              <p style={{ margin: '0 0 9px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Comorbidades existentes</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {COMORBIDADES.map((c) => {
                  const sel = (at.comorbidades || []).includes(c);
                  return (
                    <button key={c} onClick={() => { const cur = at.comorbidades || []; patch({ comorbidades: sel ? cur.filter((x) => x !== c) : [...cur, c] }); }}
                      style={{ padding: '5px 14px', borderRadius: 20, border: `1.5px solid ${sel ? activeC : 'var(--line)'}`, background: sel ? `${activeC}18` : 'var(--bg)', color: sel ? activeC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 12.5, cursor: 'pointer', transition: 'all 0.15s' }}>{c}</button>
                  );
                })}
              </div>
            </div>

            <label className="pr-field"><span>Medicações em uso</span>
              <textarea value={at.medicacoesUso || ''} onChange={(e) => patch({ medicacoesUso: e.target.value })} placeholder="Fármaco, dose e frequência..." style={{ ...taStyle, minHeight: 52 }} />
            </label>


          </div>

          {/* ─── 3. ANAMNESE POR ESPECIALIDADE ─── */}
          {anamneseItems.length > 0 && (
            <>
              <SLabel color={activeC}>Anamnese — {activeM.label}</SLabel>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
                {[0, 1].map((col) => (
                  <div key={col} style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {anamneseItems.filter((_, i) => i % 2 === col).map((item) => (
                      <div key={item.k}>
                        <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{item.q}</p>
                        {item.type === 'quick' ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {item.opts.map((o) => (
                              <QBtn key={o} active={aData[item.k] === o} color={activeC} onClick={() => setA(item.k, aData[item.k] === o ? '' : o)}>{o}</QBtn>
                            ))}
                          </div>
                        ) : (
                          <textarea style={{ ...taStyle, minHeight: 52, background: '#fff' }} value={aData[item.k] || ''} onChange={(e) => setA(item.k, e.target.value)} placeholder="Anotações..." />
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ─── 4. EXAME CLÍNICO POR ESPECIALIDADE ─── */}
          {(inc.roteiro !== false || hasRoteiroData) && roteiroData.items.length > 0 && (
            <>
              <SLabel color={activeC}>Exame Clínico — {activeM.label}{rAlt ? ` · ${rAlt} alterado(s)` : ''}</SLabel>
              <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
                {roteiroData.items.map((item, idx) => {
                  const key = activeId + '::' + item;
                  const cur = roteiroResp[key] || {};
                  return (
                    <div key={item} style={{ padding: '11px 18px', borderBottom: idx < roteiroData.items.length - 1 ? '1px solid var(--line)' : 'none' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <span style={{ flex: 1, minWidth: 150, fontSize: 13.5, color: 'var(--ink)', fontWeight: 500 }}>{item}</span>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          {[['normal', 'Normal', '#16a34a', '#dcfce7'], ['alterado', 'Alterado', '#f59e0b', '#fef3c7'], ['na', 'N/A', 'var(--muted)', 'var(--bg)']].map(([s, l, c, bg]) => {
                            const sel = cur.s === s;
                            return (
                              <button key={s} onClick={() => setR(item, 's', sel ? '' : s)} style={{ padding: '5px 13px', borderRadius: 7, border: `1.5px solid ${sel ? c : 'var(--line)'}`, background: sel ? bg : '#fff', color: sel ? c : 'var(--muted)', fontWeight: sel ? 700 : 400, fontSize: 12.5, cursor: 'pointer', transition: 'all 0.12s' }}>{l}</button>
                            );
                          })}
                        </div>
                      </div>
                      {cur.s === 'alterado' && (
                        <input value={cur.obs || ''} onChange={(e) => setR(item, 'obs', e.target.value)} placeholder="Descreva o achado alterado..." style={{ width: '100%', marginTop: 8, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 8, padding: '7px 11px', background: '#fff', boxSizing: 'border-box' }} />
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ─── 5. EXAME FÍSICO GERAL ─── */}
          {(inc.exame !== false || hasExameData) && (<>
          <SLabel color={activeC}>Exame Físico Geral</SLabel>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
            <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
              {examParams.map((p, idx) => {
                const val = exData[p.k] || {};
                // Rodada Refinos (adição ao item 1): a linha do PESO
                // nesta grade é somente-leitura — na consulta o peso
                // só é lançado no registro de Sinais Vitais (histórico
                // datado, com autor). Um peso legado em at.exame.peso
                // continua visível aqui e no histórico da ficha.
                if (p.k === 'peso') {
                  return (
                    <div key={p.k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 16px', borderBottom: idx < examParams.length - 1 ? '1px solid var(--line)' : 'none', flexWrap: 'wrap' }}>
                      <span style={{ flex: 1, minWidth: 100, fontSize: 13, color: 'var(--ink)', fontWeight: 500 }}>
                        {p.l}{p.u ? <i style={{ color: 'var(--muted)', fontStyle: 'normal', marginLeft: 4, fontSize: 11 }}>{p.u}</i> : null}
                      </span>
                      <b style={{ fontSize: 13, color: 'var(--ink)', minWidth: 68, textAlign: 'center' }}>{val.v || '—'}</b>
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>lançado em Sinais Vitais</span>
                    </div>
                  );
                }
                return (
                  <div key={p.k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 16px', borderBottom: idx < examParams.length - 1 ? '1px solid var(--line)' : 'none', flexWrap: 'wrap' }}>
                    <span style={{ flex: 1, minWidth: 100, fontSize: 13, color: 'var(--ink)', fontWeight: 500 }}>
                      {p.l}{p.u ? <i style={{ color: 'var(--muted)', fontStyle: 'normal', marginLeft: 4, fontSize: 11 }}>{p.u}</i> : null}
                    </span>
                    <input value={val.v || ''} onChange={(e) => updEx(p.k, 'v', e.target.value)} placeholder={p.ph}
                      style={{ width: 68, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '5px 8px', textAlign: 'center', background: '#fff' }} />
                    <div style={{ display: 'flex', gap: 5 }}>
                      {[['normal', 'Normal', '#16a34a', '#dcfce7'], ['alterado', 'Alterado', '#f59e0b', '#fef3c7'], ['na', 'N/A', 'var(--muted)', 'var(--bg)']].map(([s, l, c, bg]) => {
                        const sel = val.s === s;
                        return (
                          <button key={s} onClick={() => updEx(p.k, 's', sel ? '' : s)} style={{ padding: '4px 9px', borderRadius: 6, border: `1.5px solid ${sel ? c : 'var(--line)'}`, background: sel ? bg : '#fff', color: sel ? c : 'var(--muted)', fontWeight: sel ? 700 : 400, fontSize: 11, cursor: 'pointer', transition: 'all 0.12s' }}>{l}</button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '16px 18px' }}>
                <p style={{ margin: '0 0 10px', fontSize: 11, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.8, textTransform: 'uppercase' }}>Resumo</p>
                {[['Normais', '#16a34a', 'normal'], ['Alterados', '#f59e0b', 'alterado'], ['N/A', 'var(--muted)', 'na']].map(([l, c, s]) => (
                  <div key={s} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: s !== 'na' ? '1px solid var(--line)' : 'none' }}>
                    <span style={{ fontSize: 13, color: 'var(--ink)' }}>{l}</span>
                    <b style={{ color: c, fontSize: 15 }}>{examParams.filter((p) => (exData[p.k] || {}).s === s).length}</b>
                  </div>
                ))}
              </div>
              <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '16px 18px' }}>
                <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.8, textTransform: 'uppercase' }}>Observações</p>
                <VtRichText value={at.exameObs || ''} onChange={(html) => patch({ exameObs: html })} placeholder="Achados gerais, comportamento, observações relevantes..." minHeight={100} />
              </div>
            </div>
          </div>
          </>)}

          {/* ─── 5b. AVALIAÇÃO POR SISTEMAS (Rodada A2) ─── */}
          {(inc.sistemas !== false || hasSistemasData) && (<PrSistemas at={at} setSistemas={setSistemas} modelId={activeId} color={activeC} />)}

          {/* ─── 6. DIAGNÓSTICO & PROGNÓSTICO ─── */}
          <SLabel color={activeC}>Diagnóstico & Prognóstico</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {diagFields.map(({ k, label, ph }) => (
              <div key={k}>
                <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{label}{k === 'principal' ? <i style={{ color: 'var(--red)' }}> *</i> : null}</p>
                <VtRichText value={dData[k] || ''} onChange={(html) => setD(k, html)} placeholder={ph} minHeight={k === 'principal' ? 70 : 52} />
              </div>
            ))}
            <div>
              <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Prognóstico</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {PROGNOSTICO_OPTS.map(({ v, color }) => {
                  const sel = dData.prognostico === v;
                  return (
                    <button key={v} onClick={() => setD('prognostico', sel ? '' : v)}
                      style={{ padding: '8px 22px', borderRadius: 9, border: `2px solid ${color}`, background: sel ? color : '#fff', color: sel ? '#fff' : color, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', transition: 'all 0.15s', boxShadow: sel ? `0 2px 8px ${color}44` : 'none' }}>{v}</button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ─── 6b. EXAMES SOLICITADOS (rodada 2, item 3; Rodada Refinos, item 2) ───
              As linhas vêm de vtExLinhas (objetos + strings +
              examesComp). A Rodada Refinos TIROU os campos de valor e
              resultado daqui também: o pedido de exames é só requisição
              (decisão do Gabriel) — valor de exame cobrado entra por
              Orçamento/Procedimentos e resultado novo é registrado na
              ficha do paciente (aba Exames). Um resultado gravado em
              at.exames por versões anteriores aparece somente-leitura,
              sem perder o dado. Adicionar exame continua: cria a
              solicitação com valor 0 (não resolve mais preço de
              catálogo). */}
          <SLabel color={activeC}>Exames Solicitados</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '16px 18px' }}>
            {vtExLinhas(at).length === 0 && <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--muted)' }}>Nenhum exame solicitado neste atendimento.</p>}
            {vtExLinhas(at).map((ex) => (
              <div key={ex.nome} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 160px', fontSize: 13, fontWeight: 600 }}>{ex.nome} <span className="vt-tag teal" style={{ marginLeft: 6 }}>{ex.status || 'solicitado'}</span></span>
                {ex.resultado ? <span style={{ flex: '2 1 200px', fontSize: 12.5, color: 'var(--ink-2)' }}>Resultado registrado: {ex.resultado}</span> : null}
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <input value={novoExame} onChange={(e) => setNovoExame(e.target.value)} placeholder="Nome do exame (ex.: Hemograma)" style={{ flex: '1 1 220px', fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 8, padding: '8px 11px', background: '#fff', boxSizing: 'border-box' }} />
              <button onClick={() => { const nome = novoExame.trim(); if (!nome) return; vtExPatchCampo(at, patch, nome, 'valor', 0); if (!(at.examesComp || []).includes(nome)) patch({ examesComp: [...(at.examesComp || []), nome] }); setNovoExame(''); }}
                style={{ padding: '8px 16px', borderRadius: 8, border: `1.5px solid ${activeC}40`, background: `${activeC}10`, color: activeC, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Adicionar exame</button>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: '8px 0 0' }}>Os exames solicitados entram no pedido da aba Exames. Resultados são registrados na ficha do paciente, aba Exames.</p>
          </div>

          {/* ─── 7. TRATAMENTO ─── */}
          <SLabel color={activeC}>Tratamento</SLabel>
          <VtRichText value={at.tratamento || ''} onChange={(html) => patch({ tratamento: html })} placeholder="Descreva o tratamento instituído: procedimentos realizados, medicações administradas na consulta, condutas adotadas..." minHeight={90} />

          {/* ─── 8. PRÓXIMOS PASSOS ─── */}
          <SLabel color={activeC}>Próximos Passos</SLabel>
          <VtRichText value={at.proximosPassos || ''} onChange={(html) => patch({ proximosPassos: html })} placeholder="Plano de alta, retorno previsto, exames solicitados, orientações ao responsável sobre cuidados em casa..." minHeight={80} />

          {/* ─── 9. OBSERVAÇÕES INTERNAS ─── */}
          <div style={{ marginTop: 28, padding: '16px 20px', background: '#fefce8', border: '1.5px solid #fcd34d', borderRadius: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>Observações Internas <span style={{ fontWeight: 400 }}>— nunca compartilhadas com o responsável nem incluídas no PDF do prontuário</span></p>
            </div>
            <textarea value={at.obsInterna || ''} onChange={(e) => patch({ obsInterna: e.target.value })}
              placeholder="Notas clínicas privadas, suspeitas não confirmadas, observações de conduta interna, notas para a equipe..."
              style={{ ...taStyle, minHeight: 72, background: '#fff', borderColor: '#fcd34d' }} />
          </div>
          <AgendarRetorno at={at} patch={patch} patient={patient} />

        </div>
    </div>
  );
}

/* Stubs mantidos para compatibilidade */
function PrRoteiro() { return null; }
function PrAnamnese() { return null; }
function PrExame()    { return null; }
/* ── Rodada A2: Avaliação por Sistemas ──────────────────────────
   Lista de sistemas do modelo (vtSistemasForModel; fallback
   PR.systems). Grava via setSistemas(nome, { s, obs }) do shell
   (at.sistemas[nome], com autosave). String legada em
   at.sistemas[nome] é ignorada com segurança (tratada como {}). */
function PrSistemas({ at, setSistemas, modelId, color } = {}) {
  const sistemas = (window.vtSistemasForModel ? window.vtSistemasForModel(modelId) : (window.PR ? window.PR.systems : [])) || [];
  const dados = (at && at.sistemas) || {};
  const setS = (nome, prop, val) => { if (!setSistemas) return; const cur = (typeof dados[nome] === 'object' && dados[nome]) ? dados[nome] : {}; setSistemas(nome, { ...cur, [prop]: val }); };
  if (!sistemas.length) return null;
  return (
    <>
      <SLabel color={color}>Avaliação por Sistemas</SLabel>
      <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
        {sistemas.map((nome, idx) => {
          const raw = dados[nome];
          const cur = (typeof raw === 'object' && raw) ? raw : {};
          return (
            <div key={nome} style={{ padding: '11px 18px', borderBottom: idx < sistemas.length - 1 ? '1px solid var(--line)' : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ flex: 1, minWidth: 150, fontSize: 13.5, color: 'var(--ink)', fontWeight: 500 }}>{nome}</span>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  {[['normal', 'Normal', '#16a34a', '#dcfce7'], ['alterado', 'Alterado', '#f59e0b', '#fef3c7'], ['na', 'N/A', 'var(--muted)', 'var(--bg)']].map(([s, l, c, bg]) => {
                    const sel = cur.s === s;
                    return (
                      <button key={s} onClick={() => setS(nome, 's', sel ? '' : s)} style={{ padding: '5px 13px', borderRadius: 7, border: `1.5px solid ${sel ? c : 'var(--line)'}`, background: sel ? bg : '#fff', color: sel ? c : 'var(--muted)', fontWeight: sel ? 700 : 400, fontSize: 12.5, cursor: 'pointer', transition: 'all 0.12s' }}>{l}</button>
                    );
                  })}
                </div>
              </div>
              {cur.s === 'alterado' && (
                <input value={cur.obs || ''} onChange={(e) => setS(nome, 'obs', e.target.value)} placeholder="Descreva o achado alterado..." style={{ width: '100%', marginTop: 8, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 8, padding: '7px 11px', background: '#fff', boxSizing: 'border-box' }} />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

Object.assign(window, { PrConsulta, PrAnamnese, PrExame, PrSistemas, PrRoteiro, vtExNormNome, vtExParse, vtExValorPadrao, vtExLinhas, vtExPatchCampo, vtExNome, vtExNormalizar });
