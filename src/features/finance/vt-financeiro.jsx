/* ============================================================
   VetTooth Pro — Financeiro completo
   Caixa · A Receber · Receita · Custos · Relatórios
   Persistência por usuário via VtStore.
   ============================================================ */
const FIN_METHODS = [
  { id: 'dinheiro', label: 'Dinheiro', icon: '💵', bg: 'var(--green-t)' },
  { id: 'cartao', label: 'Cartão', icon: '💳', bg: '#e6edf4' },
  { id: 'pix', label: 'PIX', icon: '⚡', bg: 'var(--teal-t)' },
  { id: 'boleto', label: 'Boleto', icon: '🧾', bg: 'var(--amber-t)' },
];
// Retorna só os métodos ativos conforme Configurações → Financeiro
window.vtActiveFINMethods = function () {
  const pags = window.vtFinanceiroCfg ? (window.vtFinanceiroCfg().pagamentos || {}) : {};
  const hasCfg = Object.keys(pags).length > 0;
  if (!hasCfg) return FIN_METHODS;
  return FIN_METHODS.filter((m) => {
    if (m.id === 'dinheiro')    return pags.dinheiro    !== false;
    if (m.id === 'pix')         return pags.pix         !== false;
    if (m.id === 'boleto')      return pags.boleto      !== false;
    if (m.id === 'cartao')      return pags.credito !== false || pags.debito !== false;
    return true;
  });
};
const FIN_REV_CATS = ['Consulta', 'Procedimento', 'Exame', 'Odontograma', 'Venda', 'Cirurgia'];
const FIN_COST_CATS = ['Insumos', 'Folha de pagamento', 'Aluguel', 'Luz', 'Água', 'Imposto', 'Manutenção', 'Investimento', 'Outros'];
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/* ---- formas de pagamento + taxas (maquininha) + split de terceirizados ---- */
window.VT_PAY_DEFAULT = {
  methods: [
    { id: 'dinheiro', label: 'Dinheiro', icon: '💵', fee: 0 },
    { id: 'pix', label: 'PIX', icon: '⚡', fee: 0 },
    { id: 'debito', label: 'Cartão de débito', icon: '💳', fee: 1.5 },
    { id: 'credito', label: 'Cartão de crédito', icon: '💳', fee: 3.2 },
    { id: 'credito_parc', label: 'Crédito parcelado', icon: '💳', fee: 5.5, feeByParcelas: { '1': 3.2, '10': 12 } },
    { id: 'boleto', label: 'Boleto', icon: '🧾', fee: 0 },
  ],
  splits: [],
};
window.vtPayCfg = function () {
  const d = window.VtStore && window.VtStore.getData(); const c = (d && d.payCfg) || {};
  const methods = c.methods || window.VT_PAY_DEFAULT.methods;
  // configs antigas sem a tabela por parcelas herdam o default (10x = 12%)
  const norm = methods.map((m) => (m.id === 'credito_parc' && !m.feeByParcelas ? { ...m, feeByParcelas: { '1': 3.2, '10': 12 } } : m));
  return { methods: norm, splits: c.splits || window.VT_PAY_DEFAULT.splits };
};
window.vtSavePayCfg = function (c) { if (window.VtStore) window.VtStore.setData({ payCfg: c }); };
window.vtPayMethod = function (id) { return window.vtPayCfg().methods.find((m) => m.id === id); };
/* Taxa de maquininha por nº de parcelas (P1): a taxa base do método
   continua valendo quando a parcela não tem valor na tabela; 10x = 12%
   é o custo real do Gabriel. Editável em Configurações › Financeiro
   (PagamentosTab). A taxa NUNCA é embutida no valor da consulta: ela
   vira custo separado na baixa (vtDarBaixaFin). */
window.vtPayFee = function (methodId, parcelas) {
  const m = window.vtPayMethod(methodId);
  if (!m) return 0;
  const n = Number(parcelas) || 0;
  if (m.feeByParcelas && n > 0 && m.feeByParcelas[String(n)] != null) return Number(m.feeByParcelas[String(n)]) || 0;
  return parseFloat(String(m.fee).replace(',', '.')) || 0;
};
/* method sempre ID ('pix', 'credito_parc', ...): normaliza rótulos
   antigos vindos do atendimento ('Pix', 'Cartão de crédito') na leitura,
   para a conciliação e a baixa enxergarem esses lançamentos. */
window.vtNormalizeMethod = function (raw) {
  if (raw == null || raw === '') return null;
  const k = String(raw).trim().toLowerCase();
  const map = {
    'pix': 'pix', 'dinheiro': 'dinheiro', 'boleto': 'boleto',
    'cartao': 'cartao', 'cartão': 'cartao',
    'debito': 'debito', 'débito': 'debito', 'cartão de débito': 'debito', 'cartao de debito': 'debito',
    'credito': 'credito', 'crédito': 'credito', 'cartão de crédito': 'credito', 'cartao de credito': 'credito',
    'credito_parc': 'credito_parc', 'credito parc': 'credito_parc', 'crédito parcelado': 'credito_parc', 'cartão de crédito parcelado': 'credito_parc',
  };
  if (map[k]) return map[k];
  const known = (window.vtPayCfg().methods || []).map((m) => m.id);
  if (known.indexOf(k) >= 0) return k;
  return String(raw);
};
window.vtTxMethod = function (t) { return window.vtNormalizeMethod(t && (t.method != null ? t.method : t.forma)); };
/* Baixa compartilhada (v1 ReceberTab e v4 AReceberV4): marca o lançamento
   como pago, lança a taxa de maquininha como CUSTO SEPARADO (nunca
   embutida no valor) e os splits configurados. Respeita pago/pendente:
   se o lançamento já está pago, não lança nada de novo. */
window.vtDarBaixaFin = function (fin, save, id, method, parcelas, paidDate, conta) {
  const tx = (fin.tx || []).find((t) => t.id === id);
  if (!tx) return { ok: false, error: 'Lançamento não encontrado.' };
  if (tx.status === 'pago' || tx.status === 'recebido') return { ok: false, error: 'Lançamento já está baixado.' };
  const dataPg = paidDate || finToday();
  const mId = window.vtNormalizeMethod(method) || window.vtTxMethod(tx);
  const feeN = window.vtPayFee(mId, parcelas);
  const feeVal = feeN > 0 ? +(Number(tx.value || 0) * feeN / 100).toFixed(2) : 0;
  const extra = [];
  if (feeVal > 0) {
    extra.push({ id: finUID(), kind: 'custo', desc: `Taxa ${((window.vtPayMethod(mId) || {}).label || mId)} (${feeN}%${parcelas ? ' · ' + parcelas + 'x' : ''}) — ${tx.desc}`, cat: 'Taxas de cartão', value: feeVal, date: dataPg, status: 'pago', method: mId, conta: conta || null, paidAt: dataPg, origemBaixaId: id });
  }
  (window.vtPayCfg().splits || []).forEach((sp) => {
    const pctN = parseFloat(String(sp.pct).replace(',', '.')) || 0;
    if (pctN > 0) {
      const val = +(Number(tx.value || 0) * pctN / 100).toFixed(2);
      extra.push({ id: finUID(), kind: 'custo', desc: `Split ${sp.nome} (${pctN}%) — ${tx.desc}`, cat: 'Split terceirizados', value: val, date: dataPg, status: 'pago', method: mId, conta: conta || null, paidAt: dataPg, origemBaixaId: id });
    }
  });
  const next = { ...fin, tx: [...extra, ...fin.tx.map((t) => t.id === id ? { ...t, status: 'pago', method: mId, parcelas: parcelas || t.parcelas || null, taxaMaquininha: feeVal, conta: conta || t.conta || null, paidAt: dataPg } : t)] };
  save(next);
  return { ok: true, taxa: feeVal, fee: feeN };
};
/* Estorno de recebimento (Rodada Bloco 1, p67): reverte um
   lançamento PAGO de volta a pendente — status, forma, parcelas e
   paidAt saem (pendente não tem forma: regra da mesma rodada) — e
   remove os custos que a baixa criou (taxa de maquininha e
   splits), deixando RASTRO no próprio lançamento (estornos[]:
   quando, motivo, taxa removida e quais custos saíram). Os custos
   da baixa são achados pelo vínculo origemBaixaId (baixas novas)
   ou, nas baixas antigas sem vínculo, pela assinatura exata da
   época: mesma descrição ("Taxa … — <desc>" / "Split … — <desc>"),
   mesmo paidAt e, na taxa, o mesmo valor gravado em
   taxaMaquininha; a taxa nascida no FECHAMENTO casa por atId +
   origem 'fechamento'. O que não casa NÃO é removido — fica no
   caixa e o rastro registra só o que saiu. */
window.vtEstornarFin = function (fin, save, id, motivo) {
  const txs = (fin && fin.tx) || [];
  const tx = txs.find((t) => t.id === id);
  if (!tx) return { ok: false, error: 'Lançamento não encontrado.' };
  if (tx.kind !== 'receita') return { ok: false, error: 'Estorno vale para lançamentos de receita.' };
  if (!(tx.status === 'pago' || tx.status === 'recebido')) return { ok: false, error: 'Só lançamento pago pode ser estornado.' };
  const sufixo = ' — ' + (tx.desc || '');
  const taxaTx = Number(tx.taxaMaquininha) || 0;
  const ehExtra = (t) => {
    if (!t || t.id === id || t.kind !== 'custo') return false;
    if (t.origemBaixaId === id) return true;
    if (t.origemBaixaId) return false;
    if (!(t.status === 'pago' || t.status === 'recebido')) return false;
    if (!t.atId && t.paidAt && t.paidAt === tx.paidAt && String(t.desc || '').endsWith(sufixo)) {
      if (t.cat === 'Taxas de cartão') return taxaTx > 0 && Number(t.value) === taxaTx;
      if (t.cat === 'Split terceirizados') return true;
    }
    if (t.atId && tx.atId && t.atId === tx.atId && t.origem === 'fechamento' && t.cat === 'Taxas de cartão') {
      return taxaTx > 0 && Number(t.value) === taxaTx;
    }
    return false;
  };
  const removidos = txs.filter(ehExtra);
  const taxaRemovida = removidos.filter((t) => t.cat === 'Taxas de cartão').reduce((s, t) => s + (Number(t.value) || 0), 0);
  const rastro = { em: finToday(), motivo: motivo || '', valor: Number(tx.value) || 0, taxa: taxaRemovida, custosRemovidos: removidos.map((t) => ({ id: t.id, desc: t.desc, value: Number(t.value) || 0 })) };
  const novo = { ...tx, status: 'pendente', paidAt: null, method: null, parcelas: null, taxaMaquininha: 0, valorLiquido: Number(tx.value) || 0, estornos: [...(Array.isArray(tx.estornos) ? tx.estornos : []), rastro] };
  const idsFora = {};
  removidos.forEach((t) => { idsFora[t.id] = 1; });
  save({ ...fin, tx: txs.filter((t) => !idsFora[t.id]).map((t) => (t.id === id ? novo : t)) });
  return { ok: true, taxa: taxaRemovida, removidos: removidos.length };
};
/* Recibo interno simples (P1): imprimível a partir de fin.tx. NÃO é
   nota fiscal: NFSe precisa de provedor + certificado (decisão do
   Gabriel) — ver CHANGES.md; nada aqui promete isso. */
window.vtPrintRecibo = function (t) {
  if (!t) return;
  const clinic = window.vtClinic ? window.vtClinic() : {};
  const methodLabel = ((window.vtPayCfg().methods || []).find((m) => m.id === window.vtTxMethod(t)) || {}).label || t.method || '—';
  const itens = (t.itens && t.itens.length ? t.itens : [{ desc: t.desc, value: t.value }]);
  const rows = itens.map((it) => `<tr><td>${String(it.desc || it.nome || '—')}</td><td style="text-align:right">${window.vtMoney(Number(it.value || it.valor || 0))}</td></tr>`).join('');
  const w = window.open('', '_blank', 'width=640,height=760');
  if (!w) { window.vtToast && window.vtToast('Permita pop-ups para imprimir o recibo.', 'err'); return; }
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Recibo</title><style>body{font-family:serif;padding:40px;color:#111}h1{font-size:18px;text-align:center}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border-bottom:1px solid #ddd;padding:8px 4px;font-size:14px}.tot{font-weight:800;font-size:16px}.muted{color:#666;font-size:12px}</style></head><body>'
    + '<h1>RECIBO</h1>'
    + `<p style="text-align:center">${clinic.name || 'VetTooth Pro'}${clinic.phone ? ' · Tel: ' + clinic.phone : ''}</p>`
    + `<p>Paciente: <b>${t.patient || '—'}</b><br>Data: ${fmtBR(t.paidAt || t.date)}${t.paidAt ? ' (pagamento)' : ''}<br>Forma: ${methodLabel}${t.parcelas ? ' · ' + t.parcelas + 'x' : ''}<br>Status: ${t.status === 'pago' ? 'Pago' : 'Pendente'}</p>`
    + `<table><thead><tr><th style="text-align:left">Item</th><th style="text-align:right">Valor</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p class="tot">Total: ${window.vtMoney(Number(t.value || 0))}</p>`
    + (t.taxaMaquininha ? `<p class="muted">Taxa de maquininha: ${window.vtMoney(Number(t.taxaMaquininha))} (lançada como custo, não embutida no valor).</p>` : '')
    + '<p class="muted">Recibo interno da clínica — não é nota fiscal (NFSe). Para nota fiscal é necessário provedor e certificado.</p>'
    + '<p style="margin-top:48px">___________________________________<br>Assinatura</p>'
    + '</body></html>');
  w.document.close(); w.focus();
  setTimeout(() => { w.print(); }, 500);
};

/* p76 (defeito 4): era new Date().toISOString() (UTC) — a baixa
   feita entre 21h e 23h59 de Brasília era gravada com a data de
   AMANHÃ e sumia do "Recebido hoje" (e caía no dia errado nos
   relatórios). Agora é a data LOCAL, como o restante do app
   (vtLocalISO). finDaysAgo idem, para não misturar fusos. */
const finToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const finBRL = (n) => window.vtMoney(n);
function finUID() { return 'T' + Date.now().toString(36) + Math.floor(Math.random() * 1000); }
function finDaysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
/* Parse de valor ÚNICO (rodada 2, item 7): delega ao núcleo
   (window.vtFlow.parseMoney / window.vtParseMoney), que trata
   '180,00', 'R$ 180,00', '1.234,56' e '180.00' como número em reais.
   O parse local antigo removia o ponto ('180.00' virava 18000) e era
   uma segunda fonte de divergência. Fallback = mesma regra do núcleo,
   nunca remover a vírgula nem tratar o valor como centavos. */
function finParseMoney(v) {
  try {
    const core = (window.vtFlow && window.vtFlow.parseMoney) || window.vtParseMoney;
    if (core) return Number(core(v)) || 0;
  } catch (e) {}
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v).trim().replace(/[^0-9.,-]/g, '');
  if (!s) return 0;
  const neg = s.charAt(0) === '-'; s = s.replace(/-/g, '');
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.indexOf(',') >= 0) s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? (neg ? -n : n) : 0;
}

/* Parser LOCAL de data (rodada 3, item 4): aceita 'aaaa-mm-dd' (com ou
   sem hora) e 'dd/mm/aaaa', interpretando os componentes localmente —
   NUNCA passa string ambígua ao Date (engines divergem: 'dd/mm/aaaa'
   pode ser lido como mm/dd ou virar Invalid Date, e o lançamento cai
   no mês errado do gráfico). Retorna {ano, mes} com mes 0–11, ou null
   para vazio/inválido. Mesmo espírito do isoTx de vtKpiLocalFin. */
function finParseLocalDate(s) {
  if (s === null || s === undefined) return null;
  const str = String(s).trim();
  if (!str) return null;
  let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const ano = Number(m[1]), mes = Number(m[2]) - 1, dia = Number(m[3]);
    if (mes < 0 || mes > 11 || dia < 1 || dia > 31) return null;
    return { ano: ano, mes: mes };
  }
  m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    const dia = Number(m[1]), mes = Number(m[2]) - 1, ano = Number(m[3]);
    if (mes < 0 || mes > 11 || dia < 1 || dia > 31) return null;
    return { ano: ano, mes: mes };
  }
  return null;
}

function finSeed() {
  return {
    caixa: { open: false, openedAt: null, float: 0 },
    tx: [
      { id: finUID(), kind: 'receita', desc: 'Profilaxia — Luna', cat: 'Procedimento', value: 350, date: finToday(), status: 'pago', method: 'pix', paidAt: finToday() },
      { id: finUID(), kind: 'receita', desc: 'Consulta — Fred', cat: 'Consulta', value: 180, date: finToday(), status: 'pago', method: 'dinheiro', paidAt: finToday() },
      { id: finUID(), kind: 'receita', desc: 'Extração — Thor', cat: 'Cirurgia', value: 620, date: finToday(), status: 'pago', method: 'cartao', paidAt: finToday() },
      { id: finUID(), kind: 'receita', desc: 'Odontograma — Bella', cat: 'Odontograma', value: 250, date: finToday(), status: 'pendente', method: null, paidAt: null },
      { id: finUID(), kind: 'receita', desc: 'Cirurgia — Max', cat: 'Cirurgia', value: 800, date: finToday(), status: 'pendente', method: null, paidAt: null },
      { id: finUID(), kind: 'receita', desc: 'Venda ração dental', cat: 'Venda', value: 95, date: finDaysAgo(3), status: 'pago', method: 'dinheiro', paidAt: finDaysAgo(3) },
      { id: finUID(), kind: 'receita', desc: 'Exame radiográfico', cat: 'Exame', value: 220, date: finDaysAgo(5), status: 'pago', method: 'pix', paidAt: finDaysAgo(5) },
      { id: finUID(), kind: 'receita', desc: 'Procedimento — Rex', cat: 'Procedimento', value: 480, date: finDaysAgo(20), status: 'pago', method: 'cartao', paidAt: finDaysAgo(20) },
      { id: finUID(), kind: 'receita', desc: 'Consultas (mês anterior)', cat: 'Consulta', value: 3200, date: finDaysAgo(45), status: 'pago', method: 'cartao', paidAt: finDaysAgo(45) },
      { id: finUID(), kind: 'receita', desc: 'Procedimentos (trimestre)', cat: 'Procedimento', value: 5400, date: finDaysAgo(80), status: 'pago', method: 'pix', paidAt: finDaysAgo(80) },
      { id: finUID(), kind: 'custo', desc: 'Reposição de brocas', cat: 'Insumos', value: 280, date: finToday(), status: 'pago', method: 'pix', paidAt: finToday() },
      { id: finUID(), kind: 'custo', desc: 'Conta de luz', cat: 'Luz', value: 640, date: finDaysAgo(2), status: 'pago', method: 'boleto', paidAt: finDaysAgo(2) },
      { id: finUID(), kind: 'custo', desc: 'Água', cat: 'Água', value: 180, date: finDaysAgo(2), status: 'pago', method: 'boleto', paidAt: finDaysAgo(2) },
      { id: finUID(), kind: 'custo', desc: 'Aluguel da clínica', cat: 'Aluguel', value: 4200, date: finDaysAgo(7), status: 'pago', method: 'boleto', paidAt: finDaysAgo(7) },
      { id: finUID(), kind: 'custo', desc: 'Folha de pagamento', cat: 'Folha de pagamento', value: 9800, date: finDaysAgo(7), status: 'pago', method: 'cartao', paidAt: finDaysAgo(7) },
      { id: finUID(), kind: 'custo', desc: 'Anestésicos', cat: 'Insumos', value: 310, date: finDaysAgo(4), status: 'pago', method: 'pix', paidAt: finDaysAgo(4) },
      { id: finUID(), kind: 'custo', desc: 'Manutenção autoclave', cat: 'Manutenção', value: 450, date: finDaysAgo(30), status: 'pendente', method: null, paidAt: null },
      { id: finUID(), kind: 'custo', desc: 'Imposto (DAS)', cat: 'Imposto', value: 1200, date: finDaysAgo(50), status: 'pago', method: 'boleto', paidAt: finDaysAgo(50) },
    ],
  };
}

function useFin() {
  const [fin, setFin] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.fin) || finSeed();
  });
  const save = (next) => { setFin(next); if (window.VtStore) window.VtStore.setData({ fin: next }); };
  return [fin, save];
}

/* períodos */
function inPeriod(dateStr, period) {
  const d = new Date(dateStr + 'T00:00:00');
  const now = new Date(); now.setHours(0, 0, 0, 0);
  if (period === 'dia') return dateStr === finToday();
  if (period === 'semana') { const diff = (now - d) / 864e5; return diff >= 0 && diff < 7; }
  if (period === 'mes') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  if (period === 'ano') return d.getFullYear() === now.getFullYear();
  return true;
}

function PeriodPicker({ value, onChange }) {
  return (
    <div className="fin-period">
      {[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']].map(([id, l]) => (
        <button key={id} className={value === id ? 'active' : ''} onClick={() => onChange(id)}>{l}</button>
      ))}
    </div>
  );
}

/* ---------------- Caixa ---------------- */
function CaixaTab({ fin, save }) {
  const todayPaid = fin.tx.filter((t) => t.kind === 'receita' && t.status === 'pago' && t.paidAt === finToday());
  const byMethod = (m) => todayPaid.filter((t) => t.method === m).reduce((s, t) => s + t.value, 0);
  const total = todayPaid.reduce((s, t) => s + t.value, 0);
  const toggleCaixa = () => {
    if (fin.caixa.open) save({ ...fin, caixa: { ...fin.caixa, open: false, closedAt: finToday() } });
    else save({ ...fin, caixa: { open: true, openedAt: finToday(), float: fin.caixa.float || 0 } });
  };
  return (
    <div>
      <div className="fin-caixa-head">
        <span className="fin-caixa-status">
          <span className={`pulse ${fin.caixa.open ? 'on' : 'off'}`} />
          Caixa {fin.caixa.open ? 'aberto' : 'fechado'}
          {fin.caixa.open && fin.caixa.openedAt === finToday() && <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 13 }}>· hoje</span>}
        </span>
        <button className={fin.caixa.open ? 'vt-btn-ghost' : 'vt-btn-primary'} onClick={toggleCaixa}>
          {fin.caixa.open ? 'Fechar caixa' : 'Abrir caixa'}
        </button>
      </div>
      <div className="fin-method-grid">
        {FIN_METHODS.slice(0, 3).map((m) => (
          <div key={m.id} className="fin-method">
            <span className="fin-method-ic" style={{ background: m.bg }}>{m.icon}</span>
            <div><div className="m-lbl">{m.label} hoje</div><div className="m-val">{finBRL(byMethod(m.id))}</div></div>
          </div>
        ))}
      </div>
      <div className="vt-card vt-sec">
        <div className="fin-toolbar">
          <h3 className="vt-sec-title" style={{ margin: 0 }}>Recebido hoje · {finBRL(total)}</h3>
          <span className="vt-muted" style={{ fontSize: 13 }}>{todayPaid.length} lançamento(s) · zera automaticamente à meia-noite</span>
        </div>
        <div className="fin-list">
          {todayPaid.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>Nenhum recebimento hoje ainda.</p>}
          {todayPaid.map((t) => {
            const m = FIN_METHODS.find((x) => x.id === t.method);
            return (
              <div key={t.id} className="fin-item">
                <span className="desc"><b>{t.desc}</b><i>{t.cat}</i></span>
                <span />
                <span className={`fin-tagm ${t.method}`}>{m ? m.label : '—'}</span>
                <span className="fin-amt up">{finBRL(t.value)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------- A Receber ---------------- */
function ReceberTab({ fin, save }) {
  const [modal, setModal] = vtUseState(null);
  const [paidDate, setPaidDate] = vtUseState(finToday());
  const [parcelas, setParcelas] = vtUseState(1);
  const pend = fin.tx.filter((t) => t.kind === 'receita' && t.status === 'pendente');
  const total = pend.reduce((s, t) => s + t.value, 0);
  // A Receber por paciente (P1): nome, itens, total, forma e parcelas.
  const pendByPatient = {};
  pend.forEach((t) => {
    const fromDesc = ((t.desc || '').split('—')[1] || '').trim();
    const pac = t.patient || fromDesc || 'Sem paciente';
    (pendByPatient[pac] = pendByPatient[pac] || []).push(t);
  });
  const openModal = (t) => { setPaidDate(finToday()); setParcelas(Number(t.parcelas) || 1); setModal(t); };
  const darBaixa = (id, method) => {
    const res = window.vtDarBaixaFin(fin, save, id, method, method === 'credito_parc' ? parcelas : null, paidDate);
    setModal(null);
    if (!res.ok) { window.vtToast(res.error || 'Não foi possível dar baixa.', 'err'); return; }
    if (res.taxa > 0) window.vtToast('Baixa registrada · taxa de maquininha lançada como custo.', 'ok');
    else window.vtToast('Baixa registrada.', 'ok');
  };
  return (
    <div>
      <div className="fin-row3">
        <div className="fin-kpi"><div className="lbl">Total a receber</div><div className="val down">{finBRL(total)}</div><div className="sub">{pend.length} pendência(s)</div></div>
        <div className="fin-kpi"><div className="lbl">Recebido hoje</div><div className="val up">{finBRL(fin.tx.filter((t) => t.status === 'pago' && t.paidAt === finToday() && t.kind === 'receita').reduce((s, t) => s + t.value, 0))}</div></div>
        <div className="fin-kpi"><div className="lbl">Caixa</div><div className="val">{fin.caixa.open ? 'Aberto' : 'Fechado'}</div></div>
      </div>
      <div className="vt-card vt-sec">
        <h3 className="vt-sec-title">Contas a receber · por paciente</h3>
        <div className="fin-list">
          {pend.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>Nenhuma conta pendente. 🎉</p>}
          {Object.entries(pendByPatient).map(([pac, items]) => (
            <div key={pac} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '8px 2px 4px', borderBottom: '1px solid var(--line)' }}>
                <b style={{ fontSize: 14 }}>{pac}</b>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{finBRL(items.reduce((s, t) => s + Number(t.value || 0), 0))} · {items.length} {items.length === 1 ? 'item' : 'itens'}</span>
              </div>
              {items.map((t) => (
                <div key={t.id} className="fin-item">
                  <span className="desc"><b>{t.desc}</b><i>{t.cat} · lançado {fmtBR(t.date)}{t.parcelas ? ` · ${t.parcelas}x` : ''}{t.method ? ` · ${(window.vtPayCfg().methods.find((m) => m.id === window.vtTxMethod(t)) || {}).label || t.method}` : ''}</i></span>
                  <span className="fin-tagm pend">Pendente</span>
                  <span className="fin-amt down">{finBRL(t.value)}</span>
                  <button className="fin-baixa" onClick={() => openModal(t)}>Dar baixa</button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {modal && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Dar baixa · {finBRL(modal.value)}</h3>
            <p>{modal.desc}</p>
            <label className="vtf" style={{ width: '100%', marginBottom: 14 }}>
              <span className="vtf-label">Data do pagamento</span>
              <span className="vtf-inputwrap"><input className="vtf-input" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} /></span>
            </label>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--muted)' }}>Escolha a forma de pagamento recebida:</p>
            <label className="vtf" style={{ width: '100%', marginBottom: 12 }}>
              <span className="vtf-label">Parcelas (só vale p/ crédito parcelado — 10x = 12% de taxa)</span>
              <span className="vtf-inputwrap"><select className="vtf-input" value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n}x{window.vtPayFee('credito_parc', n) ? ` · taxa ${window.vtPayFee('credito_parc', n)}%` : ''}</option>)}</select></span>
            </label>
            <div className="fin-method-pick">
              {window.vtPayCfg().methods.map((m) => (
                <button key={m.id} className="fin-method-opt" onClick={() => darBaixa(modal.id, m.id)}>
                  <span style={{ fontSize: 20 }}>{m.icon}</span> {m.label}{m.id === 'credito_parc' ? <i style={{ fontStyle: 'normal', color: 'var(--faint)', fontSize: 11, display: 'block' }}>taxa {window.vtPayFee('credito_parc', parcelas)}% em {parcelas}x</i> : (m.fee > 0 ? <i style={{ fontStyle: 'normal', color: 'var(--faint)', fontSize: 11, display: 'block' }}>taxa {m.fee}%</i> : null)}
                </button>
              ))}
            </div>
            <div className="fin-modal-actions"><button className="vt-btn-ghost" onClick={() => setModal(null)}>Cancelar</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
function fmtBR(iso) { if (!iso) return ''; if (window.vtFormatDate) return window.vtFormatDate(iso); const m = (iso || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : iso; }

/* ---------------- Receita ---------------- */
function ReceitaTab({ fin, save }) {
  const [period, setPeriod] = vtUseState('mes');
  const [form, setForm] = vtUseState({ cat: FIN_REV_CATS[0] });
  const list = fin.tx.filter((t) => t.kind === 'receita' && t.status === 'pago' && inPeriod(t.paidAt || t.date, period));
  const total = list.reduce((s, t) => s + t.value, 0);
  const add = () => {
    if (!form.desc || !form.value) return;
    const tx = { id: finUID(), kind: 'receita', desc: form.desc, cat: form.cat, value: finParseMoney(form.value), date: finToday(), status: 'pago', method: form.method || 'dinheiro', paidAt: finToday() };
    save({ ...fin, tx: [tx, ...fin.tx] }); setForm({ cat: FIN_REV_CATS[0] });
  };
  const del = (id) => save({ ...fin, tx: fin.tx.filter((t) => t.id !== id) });
  return (
    <div>
      <div className="fin-toolbar"><h3 className="vt-sec-title" style={{ margin: 0 }}>Receita recebida · {finBRL(total)} <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: 14 }}>({list.length} no período · só pagos)</span></h3><PeriodPicker value={period} onChange={setPeriod} /></div>
      <div className="fin-addbar">
        <label className="vtf"><span className="vtf-label">Descrição</span><input className="vtf-input" value={form.desc || ''} maxLength={120} placeholder="Ex.: Consulta — Luna" onChange={(e) => setForm({ ...form, desc: e.target.value })} /></label>
        <label className="vtf"><span className="vtf-label">Categoria</span><select className="vtf-input" value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}>{FIN_REV_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="vtf"><span className="vtf-label">Forma</span><select className="vtf-input" value={form.method || 'dinheiro'} onChange={(e) => setForm({ ...form, method: e.target.value })}>{window.vtActiveFINMethods().map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <label className="vtf"><span className="vtf-label">Valor</span><input className="vtf-input" value={form.value || ''} placeholder="R$ 0,00" onChange={(e) => setForm({ ...form, value: window.maskMoney(e.target.value) })} /></label>
        <button className="fin-add-btn" onClick={add}>+ Entrada</button>
      </div>
      <div className="vt-card vt-sec">
        <div className="fin-list">
          {list.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>Sem receitas neste período.</p>}
          {list.map((t) => {
            const m = FIN_METHODS.find((x) => x.id === t.method);
            return (
              <div key={t.id} className="fin-item">
                <span className="desc"><b>{t.desc}</b><i>{t.cat} · {fmtBR(t.paidAt || t.date)}</i></span>
                <span className={`fin-tagm ${t.method}`}>{m ? m.label : '—'}</span>
                <span className="fin-amt up">{finBRL(t.value)}</span>
                <button className="fin-del" onClick={() => del(t.id)} title="Excluir">×</button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Custos ---------------- */
function CustosTab({ fin, save }) {
  const [period, setPeriod] = vtUseState('mes');
  const [form, setForm] = vtUseState({ cat: FIN_COST_CATS[0] });
  const list = fin.tx.filter((t) => t.kind === 'custo' && inPeriod(t.date, period));
  const total = list.reduce((s, t) => s + t.value, 0);
  // Split pago × a pagar (rodada 2, item 6): esta lista mistura os dois,
  // então o cabeçalho mostra as duas parcelas em vez de um total seco.
  const totalPago = list.filter((t) => t.status === 'pago').reduce((s, t) => s + t.value, 0);
  const totalPend = list.filter((t) => t.status !== 'pago').reduce((s, t) => s + t.value, 0);
  const periodDays = { dia: 1, semana: 7, mes: 30, ano: 365 }[period];
  const media = total / periodDays;
  const add = () => {
    if (!form.desc || !form.value) return;
    const tx = { id: finUID(), kind: 'custo', desc: form.desc, cat: form.cat, value: finParseMoney(form.value), date: finToday(), status: 'pago', method: form.method || 'boleto', paidAt: finToday() };
    save({ ...fin, tx: [tx, ...fin.tx] }); setForm({ cat: FIN_COST_CATS[0] });
  };
  const del = (id) => save({ ...fin, tx: fin.tx.filter((t) => t.id !== id) });
  return (
    <div>
      <div className="fin-toolbar"><h3 className="vt-sec-title" style={{ margin: 0 }}>Custos · {finBRL(total)} <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: 14 }}>· pago {finBRL(totalPago)} · a pagar {finBRL(totalPend)} · média {finBRL(media)}/dia</span></h3><PeriodPicker value={period} onChange={setPeriod} /></div>
      <div className="fin-addbar">
        <label className="vtf"><span className="vtf-label">Descrição</span><input className="vtf-input" value={form.desc || ''} maxLength={120} placeholder="Ex.: Conta de luz" onChange={(e) => setForm({ ...form, desc: e.target.value })} /></label>
        <label className="vtf"><span className="vtf-label">Categoria</span><select className="vtf-input" value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}>{FIN_COST_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="vtf"><span className="vtf-label">Forma</span><select className="vtf-input" value={form.method || 'boleto'} onChange={(e) => setForm({ ...form, method: e.target.value })}>{window.vtActiveFINMethods().map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <label className="vtf"><span className="vtf-label">Valor</span><input className="vtf-input" value={form.value || ''} placeholder="R$ 0,00" onChange={(e) => setForm({ ...form, value: window.maskMoney(e.target.value) })} /></label>
        <button className="fin-add-btn" onClick={add}>+ Custo</button>
      </div>
      <div className="vt-card vt-sec">
        <div className="fin-list">
          {list.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>Sem custos neste período.</p>}
          {list.map((t) => (
            <div key={t.id} className="fin-item">
              <span className="desc"><b>{t.desc}</b><i>{t.cat} · {fmtBR(t.date)}{t.status === 'pendente' ? ' · a pagar' : ''}</i></span>
              <span className={`fin-tagm ${t.status === 'pendente' ? 'pend' : t.method}`}>{t.status === 'pendente' ? 'A pagar' : (FIN_METHODS.find((m) => m.id === t.method) || {}).label}</span>
              <span className="fin-amt down">{finBRL(t.value)}</span>
              <button className="fin-del" onClick={() => del(t.id)} title="Excluir">×</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Relatórios ---------------- */
function RelatoriosFin({ fin }) {
  // receita x custo por mês (ano corrente)
  const year = new Date().getFullYear();
  const rev = Array(12).fill(0), cost = Array(12).fill(0);
  fin.tx.forEach((t) => {
    if (t.status !== 'pago') return;
    // Rodada 3 (item 4): bucket pela DATA DO LANÇAMENTO (t.date; paidAt
    // só como fallback) com o parser local — sem Date em string BR/ISO
    // ambígua, que jogava lançamentos para o mês errado.
    const p = finParseLocalDate(t.date) || finParseLocalDate(t.paidAt);
    if (!p || p.ano !== year) return;
    if (t.kind === 'receita') rev[p.mes] += t.value; else cost[p.mes] += t.value;
  });
  const max = Math.max(1, ...rev, ...cost);
  const totRev = rev.reduce((a, b) => a + b, 0), totCost = cost.reduce((a, b) => a + b, 0);
  const lucro = totRev - totCost;
  const bestMonth = rev.indexOf(Math.max(...rev));
  // custos por categoria
  const catTotals = {};
  fin.tx.filter((t) => t.kind === 'custo' && t.status === 'pago').forEach((t) => { catTotals[t.cat] = (catTotals[t.cat] || 0) + t.value; });
  const cats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const catMax = Math.max(1, ...cats.map((c) => c[1]));
  // melhores categorias de receita
  const revCat = {};
  fin.tx.filter((t) => t.kind === 'receita' && t.status === 'pago').forEach((t) => { revCat[t.cat] = (revCat[t.cat] || 0) + t.value; });
  const revCats = Object.entries(revCat).sort((a, b) => b[1] - a[1]);
  const revMax = Math.max(1, ...revCats.map((c) => c[1]));
  return (
    <div>
      <div className="fin-row4">
        <div className="fin-kpi"><div className="lbl">Receita recebida ({year})</div><div className="val up">{finBRL(totRev)}</div><div className="sub">só pagos · pendente fica no A Receber</div></div>
        <div className="fin-kpi"><div className="lbl">Custos pagos ({year})</div><div className="val down">{finBRL(totCost)}</div></div>
        <div className="fin-kpi"><div className="lbl">Lucro (sobre o recebido)</div><div className={`val ${lucro >= 0 ? 'up' : 'down'}`}>{finBRL(lucro)}</div><div className="sub">{lucro >= 0 ? 'resultado positivo' : 'prejuízo'}</div></div>
        <div className="fin-kpi"><div className="lbl">Melhor mês</div><div className="val">{MES[bestMonth]}</div><div className="sub">recebido {finBRL(rev[bestMonth])}</div></div>
      </div>
      <div className="vt-grid" style={{ gridTemplateColumns: '1.5fr 1fr', alignItems: 'start', marginBottom: 16 }}>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Receita × Custos por mês (recebido/pago)</h3>
          <div className="fin-bars2">
            {MES.map((m, i) => (
              <div key={m} className="fin-bg2">
                <div className="fin-bpair">
                  <div className="fin-bar2 r" style={{ height: `${(rev[i] / max) * 100}%` }} title={`Receita recebida ${finBRL(rev[i])}`} />
                  <div className="fin-bar2 c" style={{ height: `${(cost[i] / max) * 100}%` }} title={`Custo pago ${finBRL(cost[i])}`} />
                </div>
                <span className="fin-blbl">{m}</span>
              </div>
            ))}
          </div>
          <div className="vt-chart-legend" style={{ marginTop: 10 }}><span><i style={{ background: 'var(--teal)' }} /> Receita recebida</span><span><i style={{ background: '#cdd6df' }} /> Custos pagos</span></div>
        </div>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Melhores receitas (recebido)</h3>
          <div className="fin-cat-list">
            {revCats.map(([c, v]) => (
              <div key={c} className="fin-cat-row"><span style={{ width: 92 }}>{c}</span><span className="fin-cat-bar"><span className="fin-cat-fill" style={{ width: `${(v / revMax) * 100}%`, background: 'var(--teal)' }} /></span><span className="fin-cat-val">{finBRL(v)}</span></div>
            ))}
          </div>
        </div>
      </div>
      <div className="vt-card vt-sec">
        <h3 className="vt-sec-title">Custos por categoria (pago)</h3>
        <div className="fin-cat-list">
          {cats.map(([c, v]) => (
            <div key={c} className="fin-cat-row"><span style={{ width: 130 }}>{c}</span><span className="fin-cat-bar"><span className="fin-cat-fill" style={{ width: `${(v / catMax) * 100}%`, background: 'var(--amber)' }} /></span><span className="fin-cat-val">{finBRL(v)}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Pagamentos: formas, taxas e split ---------------- */
function PagamentosTab() {
  const [cfg, setCfg] = vtUseState(() => window.vtPayCfg());
  const persist = (c) => { setCfg(c); window.vtSavePayCfg(c); };
  const updM = (i, k, v) => persist({ ...cfg, methods: cfg.methods.map((m, j) => j === i ? { ...m, [k]: v } : m) });
  const delM = (i) => persist({ ...cfg, methods: cfg.methods.filter((_, j) => j !== i) });
  const addM = () => persist({ ...cfg, methods: [...cfg.methods, { id: 'm' + Date.now().toString(36), label: 'Nova forma', icon: '💳', fee: 0 }] });
  const updS = (i, k, v) => persist({ ...cfg, splits: cfg.splits.map((s, j) => j === i ? { ...s, [k]: v } : s) });
  const delS = (i) => persist({ ...cfg, splits: cfg.splits.filter((_, j) => j !== i) });
  const addS = () => persist({ ...cfg, splits: [...(cfg.splits || []), { id: 's' + Date.now().toString(36), nome: '', pct: 0 }] });
  return (
    <div>
      <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
        <div className="vt-head-row" style={{ marginBottom: 8 }}>
          <div><h3 className="vt-sec-title" style={{ margin: 0 }}>Formas de pagamento & taxas de maquininha</h3><p className="vt-muted" style={{ margin: '4px 0 0', fontSize: 13 }}>A taxa (%) é lançada como custo automaticamente ao dar baixa, refletindo nos relatórios e no fluxo de caixa.</p></div>
          <button className="vt-btn-primary" onClick={addM}><VtIcon name="plus" size={15} /> Nova forma</button>
        </div>
        <table className="pr-dtable">
          <thead><tr><th style={{ width: 60 }}>Ícone</th><th>Forma de pagamento</th><th style={{ width: 150 }}>Taxa (%)</th><th style={{ width: 44 }}></th></tr></thead>
          <tbody>
            {cfg.methods.map((m, i) => (
              <tr key={m.id}>
                <td><input value={m.icon} maxLength={4} onChange={(e) => updM(i, 'icon', e.target.value)} style={{ width: 44, textAlign: 'center' }} /></td>
                <td><input value={m.label} maxLength={60} onChange={(e) => updM(i, 'label', e.target.value)} /></td>
                <td><input className="num" value={m.fee} onChange={(e) => updM(i, 'fee', e.target.value)} placeholder="0" /></td>
                <td><button className="pr-del-btn" onClick={() => delM(i)}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
        <div className="vt-head-row" style={{ marginBottom: 8 }}>
          <div><h3 className="vt-sec-title" style={{ margin: 0 }}>Taxa por número de parcelas (crédito parcelado)</h3><p className="vt-muted" style={{ margin: '4px 0 0', fontSize: 13 }}>A taxa é lançada como custo separado ao dar baixa. 10x = 12% é o custo real em 10x sem juros. Parcelas sem valor na tabela usam a taxa base do método (5,5%).</p></div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => {
            const parcMethod = cfg.methods.find((m) => m.id === 'credito_parc') || {};
            const tbl = parcMethod.feeByParcelas || {};
            const cur = tbl[String(n)] != null ? tbl[String(n)] : '';
            return (
              <label key={n} className="vtf" style={{ width: 110 }}>
                <span className="vtf-label">{n}x (%)</span>
                <span className="vtf-inputwrap"><input className="vtf-input num" value={cur} placeholder="—" onChange={(e) => {
                  const v = e.target.value.replace(',', '.');
                  const next = cfg.methods.map((m) => {
                    if (m.id !== 'credito_parc') return m;
                    const t2 = { ...(m.feeByParcelas || {}) };
                    if (v === '' || v == null) delete t2[String(n)]; else t2[String(n)] = Number(v) || 0;
                    return { ...m, feeByParcelas: t2 };
                  });
                  persist({ ...cfg, methods: next });
                }} /></span>
              </label>
            );
          })}
        </div>
      </div>
      <div className="vt-card vt-sec">
        <div className="vt-head-row" style={{ marginBottom: 8 }}>
          <div><h3 className="vt-sec-title" style={{ margin: 0 }}>Split / repasse a terceirizados</h3><p className="vt-muted" style={{ margin: '4px 0 0', fontSize: 13 }}>Percentual repassado a parceiros (ex.: veterinário volante, laboratório). Lançado como custo ao receber.</p></div>
          <button className="vt-btn-primary" onClick={addS}><VtIcon name="plus" size={15} /> Novo split</button>
        </div>
        {(!cfg.splits || cfg.splits.length === 0) ? <p className="pr-empty">Nenhum split configurado.</p> : (
          <table className="pr-dtable">
            <thead><tr><th>Parceiro / terceirizado</th><th style={{ width: 150 }}>Repasse (%)</th><th style={{ width: 44 }}></th></tr></thead>
            <tbody>
              {cfg.splits.map((s, i) => (
                <tr key={s.id}>
                  <td><input value={s.nome} maxLength={80} onChange={(e) => updS(i, 'nome', e.target.value)} placeholder="Ex.: Dr. Volante / Laboratório X" /></td>
                  <td><input className="num" value={s.pct} onChange={(e) => updS(i, 'pct', e.target.value)} placeholder="0" /></td>
                  <td><button className="pr-del-btn" onClick={() => delS(i)}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ---------------- Visão Geral (dashboard financeiro) ---------------- */
/* Shim do helper unificado de KPIs (P0-2): delega p/ window.vtKpiResolve
   (vt-app.jsx; canônico em window.VtFlow.calcularTotais) com fallback
   local de fórmulas IDÊNTICAS — ver CHANGES.md. */
function vtKpiLocalFin(input) {
  if (window.vtKpiResolve) return window.vtKpiResolve(input);
  const tx = input.tx || [], atsL = input.ats || [];
  const isoTx = (t) => { const s2 = t.date || t.paidAt || ''; const mm = s2.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return mm ? `${mm[3]}-${mm[2]}-${mm[1]}` : s2.slice(0, 10); };
  const isoAt = (a) => { const s2 = a.dataISO || a.date || ''; const mm = s2.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return mm ? `${mm[3]}-${mm[2]}-${mm[1]}` : s2.slice(0, 10); };
  const isRecL = (t) => t.kind === 'receita' || t.type === 'entrada';
  const isCusL = (t) => t.kind === 'custo' || t.type === 'saida';
  const valL = (t) => Number(t.value || t.val || 0);
  const ymL = input.ym, startL = input.start, endL = input.end;
  const recMesL = tx.filter((t) => isRecL(t) && isoTx(t).slice(0, 7) === ymL);
  const fatMesL = recMesL.reduce((s2, t) => s2 + valL(t), 0);
  /* Rodada Financeiro Real (p35): fatMesPago = recebido do mês em
     CAIXA (pagamento no mês) e custoMes = custos pagos com
     pagamento no mês — idêntico ao canônico (vt-flow.js). */
  const isoPagoTx = (t) => { const s2 = t.paidAt || t.date || ''; const mm = s2.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return mm ? `${mm[3]}-${mm[2]}-${mm[1]}` : s2.slice(0, 10); };
  const fatMesPagoL = tx.filter((t) => isRecL(t) && (t.status === 'pago' || t.status === 'recebido') && isoPagoTx(t).slice(0, 7) === ymL).reduce((s2, t) => s2 + valL(t), 0);
  const fatMesPendenteL = recMesL.filter((t) => t.status === 'pendente').reduce((s2, t) => s2 + valL(t), 0);
  const custoMesL = tx.filter((t) => isCusL(t) && (t.status === 'pago' || t.status === 'recebido') && isoPagoTx(t).slice(0, 7) === ymL).reduce((s2, t) => s2 + valL(t), 0);
  const recPeriodoL = tx.filter((t) => isRecL(t) && isoTx(t) >= startL && isoTx(t) <= endL);
  /* Rodada Bloco 1 (p67): ticket ÚNICO (espelho do canônico
     VtFlow.ticketMedioInfo): só receitas pagas ÷ atendimentos
     pagos distintos por atId (sem atId conta 1). */
  const pagasPeriodoL = recPeriodoL.filter((t) => t.status === 'pago' || t.status === 'recebido');
  const atsPagosL = {}; let avulsosL = 0;
  pagasPeriodoL.forEach((t) => { if (t.atId) atsPagosL[t.atId] = 1; else avulsosL++; });
  const ticketNL = Object.keys(atsPagosL).length + avulsosL;
  const ticketL = ticketNL ? Math.round((pagasPeriodoL.reduce((s2, t) => s2 + valL(t), 0) / ticketNL) * 100) / 100 : 0;
  const cancelL = (st) => st === 'arquivado' || st === 'cancelado';
  const atsPeriodoL = atsL.filter((a) => !cancelL(a.status) && isoAt(a) >= startL && isoAt(a) <= endL);
  const porPacL = {};
  atsPeriodoL.forEach((a) => { if (a.patientId) porPacL[a.patientId] = (porPacL[a.patientId] || 0) + 1; });
  const retornoDenL = Object.keys(porPacL).length;
  const retornoNumL = Object.keys(porPacL).filter((id) => porPacL[id] > 1).length;
  const taxaRetornoL = retornoDenL ? Math.round((retornoNumL / retornoDenL) * 100) : 0;
  const procMesL = atsL.filter((a) => a.status === 'finalizado' && isoAt(a).slice(0, 7) === ymL).length;
  return { fatMes: fatMesL, fatMesPago: fatMesPagoL, fatMesPendente: fatMesPendenteL, custoMes: custoMesL, ticket: ticketL, ticketN: ticketNL, taxaRetorno: taxaRetornoL, retornoNum: retornoNumL, retornoDen: retornoDenL, procMes: procMesL };
}
function VisaoGeralTab({ fin, save }) {
  // Item 4: alertas da antiga aba "IA Financeira" e o painel ABC
  // vivem agora na Visão Geral (componentes em vt-financeiro3.jsx).
  const IAAlertasCards = window.IAAlertasCards, FinAbcPanel = window.FinAbcPanel;
  const now = new Date();
  const year = now.getFullYear();
  const ymNow = year + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const sameMonth = (s) => { const p = finParseLocalDate(s); return !!p && p.mes === now.getMonth() && p.ano === year; };
  // KPIs unificados (P0-2): faturamento do mês e ticket médio vêm do
  // helper; o lucro, a margem e a meta continuam sobre o REALIZADO
  // (pago) — o pendente entra no faturamento total, mas não no lucro.
  const storeD = (window.VtStore && window.VtStore.getData()) || {};
  const kpiFin = vtKpiLocalFin({ tx: fin.tx, ats: storeD.atendimentos || [], patients: storeD.patients || [], ym: ymNow, start: ymNow + '-01', end: finToday() });
  /* Rodada Financeiro Real (p35): "pago no mês" tem UMA definição
     só — a da fonte única (vt-flow.js): status 'pago'/'recebido' e
     DATA DE PAGAMENTO (paidAt || date) no mês. Antes esta tela
     filtrava só status 'pago' aqui, enquanto o card ao lado usava o
     KPI por data de lançamento: a mesma Visão Geral mostrava dois
     "recebido do mês" diferentes, e a baixa de um pendente antigo
     não batia com o card. Fallback local = mesma regra. */
  const txPagoVG = (t) => (window.vtFlow && window.vtFlow.txPago) ? window.vtFlow.txPago(t) : (t.status === 'pago' || t.status === 'recebido');
  const txDataPagVG = (t) => (window.vtFlow && window.vtFlow.txDataPagamento) ? window.vtFlow.txDataPagamento(t) : String(t.paidAt || t.date || '').slice(0, 10);
  const paidMonth = fin.tx.filter((t) => txPagoVG(t) && sameMonth(txDataPagVG(t)));
  const receitaMesPago = paidMonth.filter((t) => t.kind === 'receita').reduce((s, t) => s + t.value, 0);
  const receitaMes = kpiFin.fatMes;
  const despesaMes = paidMonth.filter((t) => t.kind === 'custo').reduce((s, t) => s + t.value, 0);
  const lucro = receitaMesPago - despesaMes;
  const atend = kpiFin.ticketN;
  const ticket = kpiFin.ticket;
  const margem = receitaMesPago ? (lucro / receitaMesPago) * 100 : 0;

  // receita × despesa por mês (ano corrente) — Rodada Financeiro
  // Real (p35): o gráfico é "(recebido/pago)", então agrupa pela
  // DATA DE PAGAMENTO (fonte única), não pela de lançamento: antes
  // a baixa de dezembro de um pendente de julho engordava a barra
  // de julho e a de dezembro ficava sem o dinheiro que entrou.
  const rev = Array(12).fill(0), cost = Array(12).fill(0);
  fin.tx.forEach((t) => { if (!txPagoVG(t)) return; const p = finParseLocalDate(txDataPagVG(t)); if (!p || p.ano !== year) return; if (t.kind === 'receita') rev[p.mes] += t.value; else cost[p.mes] += t.value; });
  const max = Math.max(1, ...rev, ...cost);

  // top 5 procedimentos (receita paga, exceto vendas) agrupados por categoria
  const procMap = {};
  fin.tx.filter((t) => t.kind === 'receita' && t.status === 'pago' && t.cat !== 'Venda').forEach((t) => { const k = t.cat || 'Outros'; (procMap[k] = procMap[k] || { v: 0, n: 0 }); procMap[k].v += t.value; procMap[k].n++; });
  const topProc = Object.entries(procMap).sort((a, b) => b[1].v - a[1].v).slice(0, 5);
  const procMax = Math.max(1, ...topProc.map((x) => x[1].v));

  // top 5 produtos (saídas de estoque); fallback p/ vendas registradas como receita
  const moves = ((window.VtStore && window.VtStore.getData()) || {}).inventoryMoves || [];
  const prodMap = {};
  moves.filter((m) => m.tipo === 'Saída').forEach((m) => { prodMap[m.itemName] = (prodMap[m.itemName] || 0) + Math.abs(m.delta || m.qty || 0); });
  const prodIsMoney = Object.keys(prodMap).length === 0;
  let topProd;
  if (prodIsMoney) {
    const vmap = {};
    fin.tx.filter((t) => t.kind === 'receita' && t.cat === 'Venda' && t.status === 'pago').forEach((t) => { vmap[t.desc] = (vmap[t.desc] || 0) + t.value; });
    topProd = Object.entries(vmap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  } else {
    topProd = Object.entries(prodMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }
  const prodMax = Math.max(1, ...topProd.map((x) => x[1]));

  // mês anterior (comparativo)
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevM = prevDate.getMonth(); const prevY = prevDate.getFullYear();
  const isPrevMonth = (s) => { const p = finParseLocalDate(s); return !!p && p.mes === prevM && p.ano === prevY; };
  const prevPaid = fin.tx.filter((t) => txPagoVG(t) && isPrevMonth(txDataPagVG(t)));
  const receitaPrev = prevPaid.filter((t) => t.kind === 'receita').reduce((s, t) => s + t.value, 0);
  const despesaPrev = prevPaid.filter((t) => t.kind === 'custo').reduce((s, t) => s + t.value, 0);
  const lucroPrev = receitaPrev - despesaPrev;
  const pctChange = (cur, prev) => prev === 0 ? null : Math.round(((cur - prev) / prev) * 100);

  // receita por veterinário (mês atual)
  const vetRevMap = {};
  paidMonth.filter((t) => t.kind === 'receita').forEach((t) => { const k = t.vet || 'Sem veterinário'; vetRevMap[k] = (vetRevMap[k] || 0) + t.value; });
  const vetRevList = Object.entries(vetRevMap).sort((a, b) => b[1] - a[1]);
  const vetRevMax = Math.max(1, ...vetRevList.map((x) => x[1]));

  // meta do mês — progresso sobre o RECEBIDO (pago), igual ao lucro e à
  // margem (rodada 2, item 6). Antes a barra usava receitaMes (pago +
  // pendente), então a meta podia aparecer "batida" com dinheiro que
  // ainda não entrou. O total do mês continua visível no rodapé da meta.
  const meta = fin.metaMes || 20000;
  const metaPct = Math.min(100, meta ? (receitaMesPago / meta) * 100 : 0);
  const editMeta = () => { const v = prompt('Meta de receita do mês (R$):', String(meta)); if (v == null) return; const n = finParseMoney(v); if (n > 0) { save({ ...fin, metaMes: n }); window.vtToast('Meta atualizada.', 'ok'); } };

  const toneIc = { up: ['var(--green-t)', 'var(--green)'], down: ['var(--red-t)', 'var(--red)'], neutral: ['var(--teal-t)', 'var(--teal-d)'] };
  const fmtPct = (p) => p == null ? '' : (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '% vs mês ant.';
  const kpis = [
    { l: 'Receita do mês', v: finBRL(receitaMes), ic: 'dollar', tone: 'up', sub: `Pago ${finBRL(receitaMesPago)} · Pendente ${finBRL(kpiFin.fatMesPendente)}` },
    { l: 'Despesas do mês', v: finBRL(despesaMes), ic: 'receipt', tone: 'down', sub: fmtPct(pctChange(despesaMes, despesaPrev)) || (MES[now.getMonth()] + '/' + year) },
    { l: 'Lucro líquido', v: finBRL(lucro), ic: 'chart', tone: lucro >= 0 ? 'up' : 'down', sub: ((fmtPct(pctChange(lucro, lucroPrev)) ? fmtPct(pctChange(lucro, lucroPrev)) + ' · ' : '') + 'recebido − despesas pagas') },
    { l: 'Ticket médio (atend. pago)', v: finBRL(ticket), ic: 'spark', tone: 'neutral', sub: atend + ' atendimento(s) pago(s) no mês' },
    { l: 'Margem de lucro', v: margem.toFixed(1) + '%', ic: 'check', tone: margem >= 0 ? 'up' : 'down', sub: 'sobre o recebido (pago)' },
  ];

  return (
    <div>
      <div className="fin-ov-kpis">
        {kpis.map((k, i) => { const [bg, c] = toneIc[k.tone]; return (
          <div key={i} className={`fin-ov-card ${k.tone}`}>
            <span className="fin-ov-ic" style={{ background: bg, color: c }}><VtIcon name={k.ic} size={20} /></span>
            <div className="fin-ov-l">{k.l}</div>
            <div className={`fin-ov-v ${k.tone === 'neutral' ? '' : k.tone}`}>{k.v}</div>
            <div className="fin-ov-sub">{k.sub}</div>
          </div>
        ); })}
      </div>

      <div className="vt-card vt-sec fin-prem" style={{ marginBottom: 16 }}>
        <div className="fin-toolbar"><h3 className="vt-sec-title" style={{ margin: 0 }}>Receita × Despesa por mês · {year} (recebido/pago)</h3><div className="vt-chart-legend" style={{ margin: 0 }}><span><i style={{ background: 'var(--teal)' }} /> Receita recebida</span><span><i style={{ background: '#cdd6df' }} /> Despesa paga</span></div></div>
        <div className="fin-bars2" style={{ marginTop: 12 }}>
          {MES.map((m, i) => (
            <div key={m} className={`fin-bg2${i === now.getMonth() ? ' on' : ''}`}>
              <div className="fin-bpair">
                <div className="fin-bar2 r" style={{ height: `${(rev[i] / max) * 100}%` }} title={`Receita recebida ${finBRL(rev[i])}`} />
                <div className="fin-bar2 c" style={{ height: `${(cost[i] / max) * 100}%` }} title={`Despesa paga ${finBRL(cost[i])}`} />
              </div>
              <span className="fin-blbl">{m}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="fin-ov-grid2">
        <div className="vt-card vt-sec fin-prem">
          <h3 className="vt-sec-title">Top 5 procedimentos</h3>
          <div className="fin-top">
            {topProc.length === 0 && <p className="vt-empty" style={{ padding: '10px 0' }}>Sem receitas de procedimentos ainda.</p>}
            {topProc.map(([name, o], i) => (
              <div key={name} className="fin-top-row">
                <span className="fin-top-rank">{i + 1}</span>
                <div className="fin-top-body">
                  <div className="fin-top-name"><span>{name} <i style={{ color: 'var(--faint)', fontWeight: 600, fontStyle: 'normal' }}>· {o.n}x</i></span><span>{finBRL(o.v)}</span></div>
                  <div className="fin-top-bar"><span className="fin-top-fill" style={{ width: `${(o.v / procMax) * 100}%` }} /></div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="vt-card vt-sec fin-prem">
          <h3 className="vt-sec-title">Top 5 produtos {prodIsMoney ? '' : '(saídas)'}</h3>
          <div className="fin-top">
            {topProd.length === 0 && <p className="vt-empty" style={{ padding: '10px 0' }}>Registre saídas no Estoque ou vendas para ver os produtos.</p>}
            {topProd.map(([name, v], i) => (
              <div key={name} className="fin-top-row">
                <span className="fin-top-rank">{i + 1}</span>
                <div className="fin-top-body">
                  <div className="fin-top-name"><span>{name}</span><span>{prodIsMoney ? finBRL(v) : v + ' un'}</span></div>
                  <div className="fin-top-bar"><span className="fin-top-fill" style={{ width: `${(v / prodMax) * 100}%`, background: 'var(--navy)' }} /></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {vetRevList.length > 0 && (
        <div className="vt-card vt-sec fin-prem" style={{ marginBottom: 16 }}>
          <h3 className="vt-sec-title">Receita por veterinário (recebido) · {MES[now.getMonth()]}/{year}</h3>
          <div className="fin-top">
            {vetRevList.map(([vet, v], i) => (
              <div key={vet} className="fin-top-row">
                <span className="fin-top-rank">{i + 1}</span>
                <div className="fin-top-body">
                  <div className="fin-top-name"><span>{vet.replace('M.V. ', '')}</span><span>{finBRL(v)} <i style={{ color: 'var(--faint)', fontWeight: 600, fontStyle: 'normal' }}>· {receitaMesPago ? Math.round(v / receitaMesPago * 100) : 0}% do recebido</i></span></div>
                  <div className="fin-top-bar"><span className="fin-top-fill" style={{ width: `${(v / vetRevMax) * 100}%`, background: 'var(--teal)' }} /></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="vt-card fin-prem fin-meta">
        <div className="fin-meta-head">
          <div className="fin-meta-title">Meta do mês · {MES[now.getMonth()]}</div>
          <button className="fin-meta-edit" onClick={editMeta}><VtIcon name="pen" size={14} /> Editar meta</button>
        </div>
        <div className="fin-meta-bar"><div className="fin-meta-fill" style={{ width: metaPct + '%' }} /></div>
        <div className="fin-meta-foot">
          <span className="vt-muted">{finBRL(receitaMesPago)} recebido de {finBRL(meta)} · total do mês {finBRL(receitaMes)} (pago + pendente)</span>
          <b style={{ color: metaPct >= 100 ? 'var(--green)' : 'var(--teal-d)' }}>{metaPct.toFixed(0)}%{metaPct >= 100 ? ' · meta batida 🎉' : ''}</b>
        </div>
      </div>

      {IAAlertasCards && <IAAlertasCards fin={fin} />}
      {FinAbcPanel && <FinAbcPanel />}
    </div>
  );
}

function FinEmBreve({ title, desc }) {
  return (
    <div className="vt-card fin-prem fin-placeholder">
      <div className="vt-placeholder-ic" style={{ margin: '0 auto 16px' }}><VtIcon name="gear" size={28} /></div>
      <h2 style={{ fontSize: 19, fontWeight: 800, margin: '0 0 6px' }}>{title}</h2>
      <p className="vt-muted" style={{ maxWidth: 460, margin: '0 auto', fontSize: 14, lineHeight: 1.55 }}>{desc}</p>
      <span className="vt-badge-soon">Próxima etapa</span>
    </div>
  );
}

/* Item 4 — aba "Lançamentos": Receitas + Despesas numa tela só, com
   alternância interna de tipo. Reaproveita ReceitasTab/DespesasTab
   sem reescrevê-las; em "Todos" as duas listas aparecem em sequência. */
function LancamentosTab({ fin, save }) {
  const [tipo, setTipo] = vtUseState('todos');
  const ReceitasTab = window.ReceitasTab, DespesasTab = window.DespesasTab;
  return (
    <div>
      <div className="fin-toolbar">
        <div className="vt-segmented">
          {[['todos', 'Todos'], ['receitas', 'Receitas'], ['despesas', 'Despesas']].map(([id, l]) => (
            <button key={id} className={tipo === id ? 'active' : ''} onClick={() => setTipo(id)}>{l}</button>
          ))}
        </div>
      </div>
      {(tipo === 'todos' || tipo === 'receitas') && ReceitasTab && <ReceitasTab fin={fin} save={save} />}
      {(tipo === 'todos' || tipo === 'despesas') && DespesasTab && <DespesasTab fin={fin} save={save} />}
    </div>
  );
}

/* ---------------- Módulo ---------------- */
function FinancasModule({ hideTabs, initialTab } = {}) {
  const [fin, save] = useFin();
  // Item 4: aba salva/desconhecida (ids antigos das 17 abas) cai para
  // a Visão Geral em vez de renderizar tela vazia.
  const FIN_VALID_TABS = ['visao', 'fluxo', 'lancamentos', 'receitas', 'despesas', 'orcamentos', 'precificacao', 'comissoes', 'assinaturas', 'pagamentos', 'projecoes', 'ia'];
  const [tab, setTab] = vtUseState(FIN_VALID_TABS.includes(initialTab) ? initialTab : 'visao');
  const FluxoCaixaTab = window.FluxoCaixaTab, ReceitasTab = window.ReceitasTab, DespesasTab = window.DespesasTab, OrcamentosFinTab = window.OrcamentosFinTab, PrecificacaoTab = window.PrecificacaoTab;
  const AssinaturasTab = window.AssinaturasTab, ProjecoesTab = window.ProjecoesTab, IAFinanceiraTab = window.IAFinanceiraTab;
  const tabs = [
    ['visao', 'Visão Geral'], ['fluxo', 'Fluxo de Caixa'], ['receitas', 'Receitas'], ['despesas', 'Despesas'],
    ['orcamentos', 'Orçamentos'], ['precificacao', 'Precificação'], ['comissoes', 'Comissões'],
    ['assinaturas', 'Assinaturas'], ['pagamentos', 'Pagamentos'], ['projecoes', 'Projeções'], ['ia', 'IA Financeira'],
  ];
  return (
    <div>
      {!hideTabs && <div className="vt-page-head"><h1>Financeiro</h1><p>Visão geral, fluxo de caixa, receitas, despesas, precificação e projeções</p></div>}
      {!hideTabs && <div className="fin-tabs">{tabs.map(([id, l]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>}
      {tab === 'visao' && <VisaoGeralTab fin={fin} save={save} />}
      {tab === 'fluxo' && <FluxoCaixaTab fin={fin} save={save} />}
      {tab === 'lancamentos' && <LancamentosTab fin={fin} save={save} />}
      {tab === 'receitas' && <ReceitasTab fin={fin} save={save} />}
      {tab === 'despesas' && <DespesasTab fin={fin} save={save} />}
      {tab === 'orcamentos' && <OrcamentosFinTab />}
      {tab === 'precificacao' && <PrecificacaoTab />}
      {tab === 'comissoes' && <SplitTab />}
      {tab === 'assinaturas' && (AssinaturasTab ? <AssinaturasTab /> : <FinEmBreve title="Assinaturas & Planos" desc="Planos recorrentes (mensal/trimestral/anual) com serviços incluídos, clientes assinantes e status de pagamento recorrente. Próxima etapa." />)}
      {tab === 'pagamentos' && <PagamentosTab />}
      {tab === 'projecoes' && (ProjecoesTab ? <ProjecoesTab fin={fin} save={save} /> : <FinEmBreve title="Projeções" desc="Projeção de receita para os próximos meses e meta mensal. Próxima etapa." />)}
      {tab === 'ia' && (IAFinanceiraTab ? <IAFinanceiraTab fin={fin} /> : <FinEmBreve title="IA Financeira" desc="Alertas inteligentes e análise financeira automática. Próxima etapa." />)}
    </div>
  );
}

Object.assign(window, { FinancasModule, PagamentosTab, LancamentosTab });
