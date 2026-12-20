/* ============================================================
   VetTooth Pro — Financeiro (parte 2)
   Abas: Fluxo de Caixa · Receitas · Despesas · Orçamentos · Precificação
   Usa os helpers globais de vt-financeiro.jsx (finBRL, finToday, MES,
   FIN_METHODS, finParseMoney, finUID, fmtBR...).
   ============================================================ */

/* ---- utilidades ---- */
function finDownloadCSV(filename, rows) {
  const csv = rows.map((r) => r.map((c) => { const s = String(c == null ? '' : c); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const FIN_WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const FIN_FIXO_CATS = ['Aluguel', 'Funcionários', 'Folha de pagamento', 'Marketing', 'Luz', 'Água', 'Impostos', 'Imposto', 'Internet/Telefone', 'Software/Sistemas', 'Contador'];
const DESP_CATS = ['Aluguel', 'Funcionários', 'Insumos', 'Marketing', 'Luz', 'Água', 'Impostos', 'Manutenção', 'Investimento', 'Outros'];
function finDespesaTipo(t) { return t.tipo || (FIN_FIXO_CATS.includes(t.cat) ? 'fixo' : 'variavel'); }
function finDespesaRecorr(t) { return t.recorrencia || (finDespesaTipo(t) === 'fixo' ? 'mensal' : 'pontual'); }
function finStatusBadge(st) {
  const map = { pago: ['Pago', 'var(--green)', 'var(--green-t)'], pendente: ['Pendente', 'var(--amber)', 'var(--amber-t)'], cancelado: ['Cancelado', 'var(--red)', 'var(--red-t)'] };
  const [l, c, bg] = map[st] || map.pendente;
  return <span className="vt-pill" style={{ color: c, background: bg }}>{l}</span>;
}
function f2num(v) { return Number(String(v == null ? '' : v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.')) || 0; }

/* ============ Fluxo de Caixa ============ */
function FluxoCaixaTab({ fin }) {
  // Item 4: "Fluxo Previsto" deixou de ser aba — vira a alternância
  // Previsto/Realizado aqui dentro. Nenhum cálculo dos dois muda:
  // "Previsto" renderiza o FluxoCaixaPrevistoReal (vt-financeiro4.jsx).
  const [modo, setModo] = vtUseState('realizado');
  const [period, setPeriod] = vtUseState('mes');
  const [from, setFrom] = vtUseState(finDaysAgo(30));
  const [to, setTo] = vtUseState(finToday());
  const today = new Date(); today.setHours(0, 0, 0, 0);
  /* Rodada Financeiro Real (p35): o Fluxo lê a MESMA fonte única
     das outras visões (vt-flow.js) — "pago" = status 'pago' OU
     'recebido' e o dia do movimento é a DATA DE PAGAMENTO
     normalizada (paidAt || date, aceita legado dd/mm/aaaa). Antes
     o filtro era só status 'pago' (lançamento 'recebido' sumia do
     período E do acumulado) e uma data fora do ISO quebrava o
     teste de período (Invalid Date) mas continuava entrando na
     comparação de string do acumulado — período vazio com
     acumulado cheio. Fallback local = mesma regra. */
  const dayOf = (t) => (window.vtFlow && window.vtFlow.txDataPagamento) ? window.vtFlow.txDataPagamento(t) : String(t.paidAt || t.date || '').slice(0, 10);
  const inRange = (iso) => {
    if (!iso) return false;
    if (period === 'mes') { const d = new Date(iso + 'T00:00:00'); return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear(); }
    if (period === '30d') { const d = new Date(iso + 'T00:00:00'); const diff = (today - d) / 864e5; return diff >= -1 && diff < 30; }
    return iso >= from && iso <= to;
  };
  const paid = fin.tx.filter((t) => (window.vtFlow && window.vtFlow.txPago) ? window.vtFlow.txPago(t) : (t.status === 'pago' || t.status === 'recebido'));
  const map = {};
  paid.forEach((t) => { const d = dayOf(t); if (!inRange(d)) return; (map[d] = map[d] || { in: 0, out: 0 }); if (t.kind === 'receita') map[d].in += t.value; else map[d].out += t.value; });
  const days = Object.keys(map).sort();
  const allByDay = {};
  paid.forEach((t) => { const d = dayOf(t); (allByDay[d] = allByDay[d] || 0); allByDay[d] += t.kind === 'receita' ? t.value : -t.value; });
  const allDays = Object.keys(allByDay).sort();
  const accUpTo = (day) => allDays.filter((d) => d <= day).reduce((s, d) => s + allByDay[d], 0);
  const totalIn = days.reduce((s, d) => s + map[d].in, 0);
  const totalOut = days.reduce((s, d) => s + map[d].out, 0);
  const saldoPeriodo = totalIn - totalOut;
  const saldoAcum = accUpTo(period === 'custom' ? to : finToday());
  const exportCSV = () => {
    const rows = [['Data', 'Entradas', 'Saidas', 'Saldo do dia', 'Saldo acumulado']];
    days.forEach((d) => { rows.push([fmtBR(d), map[d].in.toFixed(2).replace('.', ','), map[d].out.toFixed(2).replace('.', ','), (map[d].in - map[d].out).toFixed(2).replace('.', ','), accUpTo(d).toFixed(2).replace('.', ',')]); });
    finDownloadCSV('fluxo-caixa.csv', rows); window.vtToast('CSV exportado.', 'ok');
  };
  const modoToggle = (
    <div className="fin-toolbar">
      <div className="vt-segmented">
        {[['realizado', 'Realizado'], ['previsto', 'Previsto']].map(([id, l]) => (
          <button key={id} className={modo === id ? 'active' : ''} onClick={() => setModo(id)}>{l}</button>
        ))}
      </div>
    </div>
  );
  if (modo === 'previsto') {
    const PrevistoReal = window.FluxoCaixaPrevistoReal;
    return (
      <div>
        {modoToggle}
        {PrevistoReal ? <PrevistoReal fin={fin} /> : <p className="vt-empty" style={{ padding: '14px 0' }}>Fluxo previsto indisponível.</p>}
      </div>
    );
  }
  return (
    <div>
      {modoToggle}
      <div className="fin-row4" style={{ marginBottom: 16 }}>
        <div className="fin-kpi"><div className="lbl">Entradas (período)</div><div className="val up">{finBRL(totalIn)}</div></div>
        <div className="fin-kpi"><div className="lbl">Saídas (período)</div><div className="val down">{finBRL(totalOut)}</div></div>
        <div className="fin-kpi"><div className="lbl">Saldo do período</div><div className={`val ${saldoPeriodo >= 0 ? 'up' : 'down'}`}>{finBRL(saldoPeriodo)}</div></div>
        <div className="fin-kpi"><div className="lbl">Saldo acumulado</div><div className="val">{finBRL(saldoAcum)}</div><div className="sub">até {fmtBR(period === 'custom' ? to : finToday())}</div></div>
      </div>
      <div className="fin-toolbar">
        <div className="fin-period">
          {[['mes', 'Este mês'], ['30d', 'Últimos 30d'], ['custom', 'Personalizado']].map(([id, l]) => (<button key={id} className={period === id ? 'active' : ''} onClick={() => setPeriod(id)}>{l}</button>))}
        </div>
        {period === 'custom' && <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="date" className="vtf-input" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} /><span className="vt-muted">até</span><input type="date" className="vtf-input" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} /></span>}
        <button className="vt-btn-ghost" style={{ marginLeft: 'auto' }} onClick={exportCSV}><VtIcon name="receipt" size={15} /> Exportar CSV</button>
      </div>
      <div className="vt-card vt-sec">
        {days.length === 0 ? <p className="vt-empty" style={{ padding: '14px 0' }}>Sem movimentações no período.</p> : (
          <div className="fin-flow">
            <div className="fin-flow-row" style={{ borderBottom: '2px solid var(--line)', color: 'var(--faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}>
              <span>Dia</span><span>Entradas</span><span>Saídas</span><span>Saldo do dia</span><span style={{ textAlign: 'right' }}>Acumulado</span>
            </div>
            {[...days].reverse().map((d) => { const o = map[d]; const saldo = o.in - o.out; const dt = new Date(d + 'T00:00:00'); return (
              <div key={d} className="fin-flow-row">
                <span className="fin-flow-day"><b>{fmtBR(d)}</b><i>{FIN_WD[dt.getDay()]}</i></span>
                <span className="fin-flow-amt up">{o.in ? '+' + finBRL(o.in) : '—'}</span>
                <span className="fin-flow-amt down">{o.out ? '−' + finBRL(o.out) : '—'}</span>
                <span className={`fin-flow-saldo ${saldo >= 0 ? 'up' : 'down'}`}>{finBRL(saldo)}</span>
                <span className="fin-flow-acc">{finBRL(accUpTo(d))}</span>
              </div>
            ); })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============ Receitas ============ */
function ReceitasTab({ fin, save }) {
  const [period, setPeriod] = vtUseState('mes');
  const [fMethod, setFMethod] = vtUseState('todas');
  const [fStatus, setFStatus] = vtUseState('todos');
  const [modal, setModal] = vtUseState(null);
  const [estornoTx, setEstornoTx] = vtUseState(null);
  const list = fin.tx.filter((t) => t.kind === 'receita')
    .filter((t) => inPeriod(t.paidAt || t.date, period))
    .filter((t) => fMethod === 'todas' || t.method === fMethod)
    .filter((t) => fStatus === 'todos' || (t.status || 'pendente') === fStatus)
    .sort((a, b) => (b.paidAt || b.date || '').localeCompare(a.paidAt || a.date || ''));
  const total = list.filter((t) => t.status !== 'cancelado').reduce((s, t) => s + t.value, 0);
  const saveTx = (tx) => {
    const exists = tx.id && fin.tx.some((t) => t.id === tx.id);
    /* Rodada Bloco 1 (p67): editar PRESERVA os vínculos do
       lançamento ({ ...t, ...tx }): o modal só conhece os campos
       do formulário e a versão anterior substituía o objeto
       inteiro — atId, patientId, itemIds, taxaMaquininha,
       valorLiquido e vet sumiam da ficha e dos relatórios. */
    save({ ...fin, tx: exists ? fin.tx.map((t) => t.id === tx.id ? { ...t, ...tx } : t) : [tx, ...fin.tx] });
    setModal(null); window.vtToast('Receita salva.', 'ok');
  };
  /* Rodada Bloco 1 (p67): excluir lançamento pede confirmação
     (vtConfirm, mesmo padrão do A Receber) — um clique no ✕ não
     apaga mais dinheiro sem perguntar. */
  const del = async (t) => {
    if (window.vtConfirm && !(await window.vtConfirm('Excluir o lançamento "' + (t.desc || 'sem descrição') + '" (' + finBRL(t.value || 0) + ')? Esta ação não pode ser desfeita. Para desfazer um RECEBIMENTO, use Estornar: ele volta o lançamento a pendente e mantém o rastro.', { title: 'Excluir lançamento', confirmLabel: 'Excluir' }))) return;
    save({ ...fin, tx: fin.tx.filter((x) => x.id !== t.id) });
  };
  /* Estorno (p67): reverte o recebimento com rastro
     (window.vtEstornarFin, em vt-financeiro.jsx).
     p76 (defeito 2 da verificação ao vivo): o motivo era pedido com
     window.prompt() — o clique parecia MORTO (o diálogo nativo é
     facilmente dispensado/bloqueado e cancelar saía em silêncio,
     sem modal, sem toast, sem mudança). Agora é um modal do
     próprio app (EstornoModal, abaixo), no mesmo padrão visual
     dos demais modais da aba; o núcleo vtEstornarFin é o mesmo. */
  const estornar = (t) => { setEstornoTx(t); };
  const confirmarEstorno = (t, motivo) => {
    setEstornoTx(null);
    if (!window.vtEstornarFin) { window.vtToast && window.vtToast('Módulo financeiro v1 não carregado.', 'err'); return; }
    const res = window.vtEstornarFin(fin, save, t.id, motivo);
    window.vtToast && window.vtToast(res.ok ? 'Recebimento estornado: o lançamento voltou a pendente.' : (res.error || 'Não foi possível estornar.'), res.ok ? 'ok' : 'err');
  };
  const grid = '1fr 1.3fr 1.6fr 1fr 1fr 1fr 0.6fr';
  return (
    <div>
      <div className="fin-toolbar">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="fin-period">{[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano'], ['tudo', 'Tudo']].map(([id, l]) => <button key={id} className={period === id ? 'active' : ''} onClick={() => setPeriod(id)}>{l}</button>)}</div>
          <select className="vtf-input" style={{ width: 150 }} value={fMethod} onChange={(e) => setFMethod(e.target.value)}><option value="todas">Todas as formas</option>{FIN_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
          <select className="vtf-input" style={{ width: 140 }} value={fStatus} onChange={(e) => setFStatus(e.target.value)}><option value="todos">Todos os status</option><option value="pago">Pago</option><option value="pendente">Pendente</option><option value="cancelado">Cancelado</option></select>
        </div>
        <button className="vt-btn-primary" onClick={() => setModal({ date: finToday(), cat: FIN_REV_CATS[0], method: 'pix', status: 'pago' })}><VtIcon name="plus" size={16} /> Nova Receita</button>
      </div>
      <div className="vt-card vt-table-card">
        <div className="vt-table">
          <div className="vt-tr vt-th" style={{ gridTemplateColumns: grid }}><span>Data</span><span>Paciente / Cliente</span><span>Serviço / Produto</span><span>Forma</span><span>Valor</span><span>Status</span><span></span></div>
          {list.map((t) => { const m = FIN_METHODS.find((x) => x.id === t.method); return (
            <div key={t.id} className="vt-tr" style={{ gridTemplateColumns: grid, alignItems: 'center' }}>
              <span className="vt-muted">{fmtBR(t.paidAt || t.date)}</span>
              <span><b style={{ fontWeight: 700 }}>{t.patient || '—'}</b></span>
              <span>{t.desc}<span className="vt-id" style={{ display: 'block' }}>{t.cat}</span></span>
              <span><span className={`fin-tagm ${t.method || 'dinheiro'}`}>{m ? m.label : '—'}</span></span>
              <span style={{ fontWeight: 700 }}>{finBRL(t.value)}</span>
              <span>{finStatusBadge(t.status || 'pendente')}</span>
              <span className="vt-row-actions">{(t.status === 'pago' || t.status === 'recebido') && <button className="vt-link" onClick={() => estornar(t)}>Estornar</button>}<button className="vt-link" onClick={() => setModal(t)}>Editar</button><button className="pr-del-btn" onClick={() => del(t)}>✕</button></span>
            </div>
          ); })}
          {list.length === 0 && <div className="vt-empty-row">Nenhuma receita no filtro. Clique em "Nova Receita".</div>}
          {list.length > 0 && <div className="fin-foot"><span className="vt-muted">{list.length} lançamento(s) no período</span><b>Total: {finBRL(total)}</b></div>}
        </div>
      </div>
      {modal && <ReceitaModal data={modal} onClose={() => setModal(null)} onSave={saveTx} />}
      {estornoTx && <EstornoModal tx={estornoTx} onClose={() => setEstornoTx(null)} onConfirm={(motivo) => confirmarEstorno(estornoTx, motivo)} />}
    </div>
  );
}
/* p76: modal do estorno (substitui o window.prompt que fazia o
   botão parecer morto). Motivo opcional, registrado no histórico
   do lançamento pelo núcleo vtEstornarFin. */
function EstornoModal({ tx, onClose, onConfirm }) {
  const [motivo, setMotivo] = vtUseState('');
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 8px' }}>Estornar recebimento</h3>
        <p style={{ margin: '0 0 6px' }}><b>{tx.desc || 'Lançamento'}</b> · {finBRL(tx.value || 0)}{tx.patient ? ' · ' + tx.patient : ''}</p>
        <p className="vt-muted" style={{ margin: '0 0 12px', fontSize: 13 }}>O lançamento volta a <b>PENDENTE</b> e a taxa/splits da baixa são removidos, com o motivo registrado no histórico do lançamento.</p>
        <label className="vtf"><span className="vtf-label">Motivo do estorno (opcional)</span>
          <span className="vtf-inputwrap"><input className="vtf-input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: recebimento lançado em duplicidade" maxLength={200} autoFocus /></span>
        </label>
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => onConfirm(motivo.trim())}>Estornar recebimento</button>
        </div>
      </div>
    </div>
  );
}
function ReceitaModal({ data, onClose, onSave }) {
  const owners = ((window.VtStore && window.VtStore.getData()) || {}).owners || [];
  const patients = ((window.VtStore && window.VtStore.getData()) || {}).patients || [];
  const nomes = Array.from(new Set([...patients.map((p) => p.name), ...owners.map((o) => o.name)])).filter(Boolean);
  const [f, setF] = vtUseState({ ...data, value: data.value != null ? (typeof data.value === 'number' ? window.maskMoney(data.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : data.value) : '' });
  const s = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const submit = () => {
    if (!f.desc || !f.desc.trim()) { window.vtToast('Informe o serviço/produto.', 'err'); return; }
    const value = finParseMoney(String(f.value));
    if (!value) { window.vtToast('Informe o valor.', 'err'); return; }
    const status = f.status || 'pendente';
    /* Rodada Bloco 1 (p67): forma/parcelas só com status pago —
       pendente nasce (e continua) sem forma, como no fechamento. */
    onSave({ id: f.id || finUID(), kind: 'receita', desc: f.desc.trim(), patient: f.patient || '', cat: f.cat || FIN_REV_CATS[0], value, date: f.date || finToday(), method: status === 'pago' ? (f.method || 'pix') : null, parcelas: status === 'pago' ? (f.parcelas || null) : null, status, paidAt: status === 'pago' ? (f.paidAt || f.date || finToday()) : null });
  };
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
        <h3>{f.id ? 'Editar receita' : 'Nova receita'}</h3>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '34%' }}><span className="vtf-label">Data</span><span className="vtf-inputwrap"><input type="date" className="vtf-input" value={f.date || ''} onChange={(e) => s('date')(e.target.value)} /></span></label>
          <label className="vtf" style={{ width: '62%' }}><span className="vtf-label">Paciente / Cliente</span><span className="vtf-inputwrap"><input className="vtf-input" list="fin-nomes" value={f.patient || ''} maxLength={80} onChange={(e) => s('patient')(e.target.value)} placeholder="Nome do paciente ou responsável" /></span></label>
          <datalist id="fin-nomes">{nomes.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <div className="vt-form-row">
          <VtField label="Serviço / Produto" value={f.desc} onChange={s('desc')} placeholder="Ex.: Profilaxia dentária" width="62%" limit={80} />
          <label className="vtf" style={{ width: '34%' }}><span className="vtf-label">Categoria</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.cat} onChange={(e) => s('cat')(e.target.value)}>{FIN_REV_CATS.map((c) => <option key={c}>{c}</option>)}</select></span></label>
        </div>
        <div className="vt-form-row">
          <VtField label="Valor" value={f.value} onChange={(v) => s('value')(window.maskMoney(v))} placeholder="R$ 0,00" width="32%" />
          <label className="vtf" style={{ width: '32%' }}><span className="vtf-label">Forma de pagamento</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.method} onChange={(e) => s('method')(e.target.value)}>{(window.vtActiveFINMethods ? window.vtActiveFINMethods() : FIN_METHODS).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></span></label>
          <label className="vtf" style={{ width: '30%' }}><span className="vtf-label">Status</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.status} onChange={(e) => s('status')(e.target.value)}><option value="pago">Pago</option><option value="pendente">Pendente</option><option value="cancelado">Cancelado</option></select></span></label>
        </div>
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={submit}>Salvar receita</button>
        </div>
      </div>
    </div>
  );
}

/* ============ Despesas ============ */
function DespesasTab({ fin, save }) {
  const [fTipo, setFTipo] = vtUseState('Todos');
  const [modal, setModal] = vtUseState(null);
  const now = new Date();
  const custos = fin.tx.filter((t) => t.kind === 'custo');
  const mesCustos = custos.filter((t) => { const d = new Date((t.paidAt || t.date) + 'T00:00:00'); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
  const totalFixo = mesCustos.filter((t) => finDespesaTipo(t) === 'fixo').reduce((s, t) => s + t.value, 0);
  const totalVar = mesCustos.filter((t) => finDespesaTipo(t) === 'variavel').reduce((s, t) => s + t.value, 0);
  const totalGeral = totalFixo + totalVar;
  const list = custos.filter((t) => fTipo === 'Todos' || finDespesaTipo(t) === (fTipo === 'Fixo' ? 'fixo' : 'variavel')).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const saveTx = (tx) => { const exists = tx.id && fin.tx.some((t) => t.id === tx.id); save({ ...fin, tx: exists ? fin.tx.map((t) => t.id === tx.id ? { ...t, ...tx } : t) : [tx, ...fin.tx] }); setModal(null); window.vtToast('Despesa salva.', 'ok'); };
  /* Rodada Bloco 1 (p67): excluir despesa também pede confirmação. */
  const del = async (t) => {
    if (window.vtConfirm && !(await window.vtConfirm('Excluir a despesa "' + (t.desc || 'sem descrição') + '" (' + finBRL(t.value || 0) + ')? Esta ação não pode ser desfeita.', { title: 'Excluir despesa', confirmLabel: 'Excluir' }))) return;
    save({ ...fin, tx: fin.tx.filter((x) => x.id !== t.id) });
  };
  const grid = '1fr 1.8fr 1.1fr 0.8fr 0.9fr 1fr 0.5fr';
  return (
    <div>
      <div className="fin-row3" style={{ marginBottom: 16 }}>
        <div className="fin-ov-card neutral"><span className="fin-ov-ic" style={{ background: 'var(--teal-t)', color: 'var(--teal-d)' }}><VtIcon name="box" size={20} /></span><div className="fin-ov-l">Total fixo (mês)</div><div className="fin-ov-v">{finBRL(totalFixo)}</div></div>
        <div className="fin-ov-card down"><span className="fin-ov-ic" style={{ background: 'var(--amber-t)', color: 'var(--amber)' }}><VtIcon name="chart" size={20} /></span><div className="fin-ov-l">Total variável (mês)</div><div className="fin-ov-v">{finBRL(totalVar)}</div></div>
        <div className="fin-ov-card"><span className="fin-ov-ic" style={{ background: 'var(--red-t)', color: 'var(--red)' }}><VtIcon name="receipt" size={20} /></span><div className="fin-ov-l">Total geral (mês)</div><div className="fin-ov-v down">{finBRL(totalGeral)}</div></div>
      </div>
      <div className="fin-toolbar">
        <div className="vt-segmented">{['Todos', 'Fixo', 'Variável'].map((c) => <button key={c} className={fTipo === c ? 'active' : ''} onClick={() => setFTipo(c)}>{c}</button>)}</div>
        <button className="vt-btn-primary" onClick={() => setModal({ date: finToday(), cat: DESP_CATS[0], tipo: 'fixo', recorrencia: 'mensal' })}><VtIcon name="plus" size={16} /> Nova Despesa</button>
      </div>
      <div className="vt-card vt-table-card">
        <div className="vt-table">
          <div className="vt-tr vt-th" style={{ gridTemplateColumns: grid }}><span>Data</span><span>Descrição</span><span>Categoria</span><span>Tipo</span><span>Recorrência</span><span>Valor</span><span></span></div>
          {list.map((t) => { const tipo = finDespesaTipo(t); return (
            <div key={t.id} className="vt-tr" style={{ gridTemplateColumns: grid, alignItems: 'center' }}>
              <span className="vt-muted">{fmtBR(t.date)}</span>
              <span><b style={{ fontWeight: 700 }}>{t.desc}</b></span>
              <span className="vt-muted">{t.cat}</span>
              <span><span className="vt-pill" style={tipo === 'fixo' ? { color: 'var(--navy)', background: '#e6edf4' } : { color: 'var(--amber)', background: 'var(--amber-t)' }}>{tipo === 'fixo' ? 'Fixo' : 'Variável'}</span></span>
              <span className="vt-muted">{finDespesaRecorr(t) === 'mensal' ? 'Mensal' : 'Pontual'}</span>
              <span style={{ fontWeight: 700, color: 'var(--red)' }}>{finBRL(t.value)}</span>
              <span className="vt-row-actions"><button className="vt-link" onClick={() => setModal(t)}>Editar</button><button className="pr-del-btn" onClick={() => del(t)}>✕</button></span>
            </div>
          ); })}
          {list.length === 0 && <div className="vt-empty-row">Nenhuma despesa {fTipo !== 'Todos' ? fTipo.toLowerCase() : ''}. Clique em "Nova Despesa".</div>}
        </div>
      </div>
      {modal && <DespesaModal data={modal} onClose={() => setModal(null)} onSave={saveTx} />}
    </div>
  );
}
function DespesaModal({ data, onClose, onSave }) {
  const [f, setF] = vtUseState({ ...data, value: data.value != null && typeof data.value === 'number' ? window.maskMoney(data.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : (data.value || '') });
  const s = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const submit = () => {
    if (!f.desc || !f.desc.trim()) { window.vtToast('Informe a descrição.', 'err'); return; }
    const value = finParseMoney(String(f.value));
    if (!value) { window.vtToast('Informe o valor.', 'err'); return; }
    /* Rodada Bloco 1 (p67): editar despesa NÃO a promove a paga —
       preserva status/paidAt gravados; despesa NOVA segue nascendo
       paga (comportamento de sempre desta tela). */
    const stDesp = f.id && f.status ? f.status : 'pago';
    onSave({ id: f.id || finUID(), kind: 'custo', desc: f.desc.trim(), cat: f.cat || DESP_CATS[0], tipo: f.tipo || 'fixo', recorrencia: f.recorrencia || 'mensal', value, date: f.date || finToday(), status: stDesp, method: f.method || 'boleto', paidAt: stDesp === 'pago' ? (f.paidAt || f.date || finToday()) : (f.paidAt || null) });
  };
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
        <h3>{f.id ? 'Editar despesa' : 'Nova despesa'}</h3>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '34%' }}><span className="vtf-label">Data</span><span className="vtf-inputwrap"><input type="date" className="vtf-input" value={f.date || ''} onChange={(e) => s('date')(e.target.value)} /></span></label>
          <VtField label="Descrição" value={f.desc} onChange={s('desc')} placeholder="Ex.: Aluguel da clínica" width="62%" limit={120} />
        </div>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '38%' }}><span className="vtf-label">Categoria</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.cat} onChange={(e) => s('cat')(e.target.value)}>{DESP_CATS.map((c) => <option key={c}>{c}</option>)}</select></span></label>
          <label className="vtf" style={{ width: '28%' }}><span className="vtf-label">Tipo</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.tipo} onChange={(e) => s('tipo')(e.target.value)}><option value="fixo">Fixo</option><option value="variavel">Variável</option></select></span></label>
          <label className="vtf" style={{ width: '28%' }}><span className="vtf-label">Recorrência</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.recorrencia} onChange={(e) => s('recorrencia')(e.target.value)}><option value="mensal">Mensal</option><option value="pontual">Pontual</option></select></span></label>
        </div>
        <div className="vt-form-row">
          <VtField label="Valor" value={f.value} onChange={(v) => s('value')(window.maskMoney(v))} placeholder="R$ 0,00" width="40%" />
        </div>
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={submit}>Salvar despesa</button>
        </div>
      </div>
    </div>
  );
}

/* ============ Orçamentos ============ */
const ORC_STATUS = { rascunho: ['Rascunho', 'var(--muted)', '#eef1f5'], enviado: ['Enviado', 'var(--blue, #2563eb)', '#e6eeff'], aprovado: ['Aprovado', 'var(--green)', 'var(--green-t)'], recusado: ['Recusado', 'var(--red)', 'var(--red-t)'] };
function orcBadge(st) { const [l, c, bg] = ORC_STATUS[st] || ORC_STATUS.rascunho; return <span className="vt-pill" style={{ color: c, background: bg }}>{l}</span>; }
function OrcamentosFinTab() {
  const [list, setList] = vtUseState(() => ((window.VtStore.getData() || {}).orcamentos) || []);
  const [filtro, setFiltro] = vtUseState('Todos');
  const [modal, setModal] = vtUseState(null);
  const persist = (l) => { setList(l); window.VtStore.setData({ orcamentos: l }); };
  const norm = (o) => ({ status: o.status === 'pendente' ? 'enviado' : (o.status || 'rascunho'), cliente: o.cliente || o.patientName || '—', numero: o.numero || ('ORC-' + (o.id || '').toString().slice(-4)), date: o.date || '', validade: o.validade || '', total: o.total || 0, ...o, status0: o.status });
  const rows = list.map(norm);
  const fl = filtro === 'Todos' ? rows : rows.filter((o) => o.status === filtro.toLowerCase());
  const nextNum = () => 'ORC-' + String(list.reduce((m, o) => Math.max(m, parseInt(String(o.numero || '').replace(/\D/g, '')) || 0), 0) + 1).padStart(4, '0');
  const setStatus = (id, status) => persist(list.map((o) => o.id === id ? { ...o, status } : o));
  const del = (id) => persist(list.filter((o) => o.id !== id));
  const saveOrc = (o) => { const exists = o.id && list.some((x) => x.id === o.id); persist(exists ? list.map((x) => x.id === o.id ? o : x) : [{ ...o, id: o.id || ('ORC' + Date.now().toString(36)) }, ...list]); setModal(null); window.vtToast('Orçamento salvo.', 'ok'); };
  const converter = (o) => {
    const d = window.VtStore.getData(); const fin = d.fin || { tx: [] };
    const tx = { id: finUID(), kind: 'receita', desc: `Orçamento ${o.numero} — ${o.cliente}`, patient: o.cliente, cat: 'Procedimento', value: o.total || 0, date: finToday(), status: 'pendente', method: null, paidAt: null };
    window.VtStore.setData({ fin: { ...fin, tx: [tx, ...(fin.tx || [])] } });
    setStatus(o.id, 'aprovado');
    window.vtToast('Convertido em cobrança (lançado em Receitas como pendente).', 'ok');
  };
  const totApr = rows.filter((o) => o.status === 'aprovado').reduce((s, o) => s + (o.total || 0), 0);
  const totPend = rows.filter((o) => o.status === 'enviado' || o.status === 'rascunho').reduce((s, o) => s + (o.total || 0), 0);
  const grid = '0.9fr 1.4fr 1fr 1fr 1fr 1fr 1.4fr';
  return (
    <div>
      <div className="fin-row3" style={{ marginBottom: 16 }}>
        <div className="fin-kpi"><div className="lbl">Orçamentos</div><div className="val">{list.length}</div></div>
        <div className="fin-kpi"><div className="lbl">Aprovados</div><div className="val up">{finBRL(totApr)}</div></div>
        <div className="fin-kpi"><div className="lbl">Em aberto</div><div className="val" style={{ color: 'var(--amber)' }}>{finBRL(totPend)}</div></div>
      </div>
      <div className="fin-toolbar">
        <div className="vt-chip-row" style={{ display: 'flex', gap: 7 }}>{['Todos', 'Rascunho', 'Enviado', 'Aprovado', 'Recusado'].map((c) => <button key={c} onClick={() => setFiltro(c)} style={prChipStyle(filtro === c)}>{c}</button>)}</div>
        <button className="vt-btn-primary" onClick={() => setModal({ numero: nextNum(), cliente: '', date: finToday(), validade: finToday(), items: [], desconto: '', status: 'rascunho' })}><VtIcon name="plus" size={16} /> Novo Orçamento</button>
      </div>
      <div className="vt-card vt-table-card">
        <div className="vt-table">
          <div className="vt-tr vt-th" style={{ gridTemplateColumns: grid }}><span>Número</span><span>Cliente</span><span>Data</span><span>Validade</span><span>Total</span><span>Status</span><span></span></div>
          {fl.map((o) => (
            <div key={o.id} className="vt-tr" style={{ gridTemplateColumns: grid, alignItems: 'center' }}>
              <span style={{ fontWeight: 700 }}>{o.numero}</span>
              <span><b style={{ fontWeight: 700 }}>{o.cliente}</b><span className="vt-id" style={{ display: 'block' }}>{(o.items || []).length} item(ns)</span></span>
              <span className="vt-muted">{fmtBR(o.date) || '—'}</span>
              <span className="vt-muted">{fmtBR(o.validade) || '—'}</span>
              <span style={{ fontWeight: 700 }}>{finBRL(o.total)}</span>
              <span>{orcBadge(o.status)}</span>
              <span className="vt-row-actions" style={{ gap: 4 }}>
                {o.status !== 'aprovado' && <button className="vt-link" onClick={() => converter(o)} title="Converter em cobrança">Cobrar</button>}
                <button className="vt-link" onClick={() => setModal(o)}>Editar</button>
                <button className="pr-del-btn" onClick={() => del(o.id)}>✕</button>
              </span>
            </div>
          ))}
          {fl.length === 0 && <div className="vt-empty-row">Nenhum orçamento {filtro !== 'Todos' ? filtro.toLowerCase() : ''}. Clique em "Novo Orçamento".</div>}
        </div>
      </div>
      {modal && <OrcamentoModal data={modal} onClose={() => setModal(null)} onSave={saveOrc} onConverter={converter} />}
    </div>
  );
}
function OrcamentoModal({ data, onClose, onSave, onConverter }) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const owners = d.owners || [];
  const inventory = d.inventory || [];
  const consults = window.vtConsults ? window.vtConsults() : [];
  const [f, setF] = vtUseState({ ...data, items: (data.items || []).map((it) => ({ ...it })) });
  const [pick, setPick] = vtUseState('');
  const s = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const setItem = (i, k, v) => setF((p) => ({ ...p, items: p.items.map((it, j) => j === i ? { ...it, [k]: v } : it) }));
  const addItem = (it) => setF((p) => ({ ...p, items: [...p.items, it || { desc: '', qty: 1, price: '' }] }));
  const delItem = (i) => setF((p) => ({ ...p, items: p.items.filter((_, j) => j !== i) }));
  const onPick = (v) => {
    if (!v) return;
    if (v.indexOf('proc:') === 0) { const c = consults.find((x) => x.id === v.slice(5)); if (c) addItem({ desc: c.label, qty: 1, price: window.PR.parseMoney(String(c.price)) || 0 }); }
    else if (v.indexOf('prod:') === 0) { const it = inventory.find((x) => x.id === v.slice(5)); if (it) addItem({ desc: it.name, qty: 1, price: window.PR.parseMoney(String(it.cost)) || 0 }); }
    setPick('');
  };
  const subtotal = f.items.reduce((s2, it) => s2 + (f2num(it.qty) * f2num(it.price)), 0);
  const desconto = finParseMoney(String(f.desconto || ''));
  const total = Math.max(0, subtotal - desconto);
  const submit = (convert) => {
    if (!f.cliente || !f.cliente.trim()) { window.vtToast('Informe o cliente.', 'err'); return; }
    const o = { ...f, cliente: f.cliente.trim(), items: f.items.map((it) => ({ desc: it.desc, qty: f2num(it.qty), price: f2num(it.price) })), desconto, total };
    onSave(o);
    if (convert) setTimeout(() => onConverter({ ...o, id: o.id || 'tmp' }), 50);
  };
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 620, maxHeight: '92vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <h3>{data.id ? 'Editar orçamento' : 'Novo orçamento'} · {f.numero}</h3>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '44%' }}><span className="vtf-label">Cliente</span><span className="vtf-inputwrap"><input className="vtf-input" list="orc-owners" value={f.cliente || ''} maxLength={80} onChange={(e) => s('cliente')(e.target.value)} placeholder="Nome do cliente / responsável" /></span></label>
          <datalist id="orc-owners">{owners.map((o) => <option key={o.id} value={o.name} />)}</datalist>
          <label className="vtf" style={{ width: '26%' }}><span className="vtf-label">Data</span><span className="vtf-inputwrap"><input type="date" className="vtf-input" value={f.date || ''} onChange={(e) => s('date')(e.target.value)} /></span></label>
          <label className="vtf" style={{ width: '26%' }}><span className="vtf-label">Validade</span><span className="vtf-inputwrap"><input type="date" className="vtf-input" value={f.validade || ''} onChange={(e) => s('validade')(e.target.value)} /></span></label>
        </div>
        <div className="vt-form-sec" style={{ marginTop: 4 }}>Itens (procedimentos & produtos)</div>
        <table className="orc-items">
          <thead><tr><th>Descrição</th><th style={{ width: 70 }}>Qtd</th><th style={{ width: 110 }}>Preço un.</th><th style={{ width: 100 }}>Subtotal</th><th style={{ width: 30 }}></th></tr></thead>
          <tbody>
            {f.items.map((it, i) => (
              <tr key={i}>
                <td><input value={it.desc} maxLength={80} onChange={(e) => setItem(i, 'desc', e.target.value)} placeholder="Item" /></td>
                <td><input className="num" value={it.qty} onChange={(e) => setItem(i, 'qty', e.target.value.replace(/[^\d]/g, ''))} /></td>
                <td><input className="num" value={it.price} onChange={(e) => setItem(i, 'price', e.target.value)} placeholder="0,00" /></td>
                <td style={{ textAlign: 'right', fontWeight: 700, fontSize: 13 }}>{finBRL(f2num(it.qty) * f2num(it.price))}</td>
                <td><button className="pr-del-btn" onClick={() => delItem(i)}>✕</button></td>
              </tr>
            ))}
            {f.items.length === 0 && <tr><td colSpan={5} className="vt-muted" style={{ fontSize: 13, padding: 8 }}>Nenhum item. Adicione abaixo.</td></tr>}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' }}>
          <select className="vtf-input" style={{ flex: 1 }} value={pick} onChange={(e) => onPick(e.target.value)}>
            <option value="">+ Adicionar do catálogo…</option>
            <optgroup label="Procedimentos">{consults.map((c) => <option key={c.id} value={'proc:' + c.id}>{c.label}</option>)}</optgroup>
            <optgroup label="Produtos / estoque">{inventory.map((it) => <option key={it.id} value={'prod:' + it.id}>{it.name}</option>)}</optgroup>
          </select>
          <button className="vt-btn-ghost" onClick={() => addItem()}><VtIcon name="plus" size={14} /> Item em branco</button>
        </div>
        <div style={{ maxWidth: 300, marginLeft: 'auto', marginTop: 8 }}>
          <div className="orc-total-row"><span className="vt-muted">Subtotal</span><b>{finBRL(subtotal)}</b></div>
          <div className="orc-total-row"><span className="vt-muted">Desconto (R$)</span><input className="vtf-input" style={{ width: 120, textAlign: 'right' }} value={f.desconto || ''} onChange={(e) => s('desconto')(window.maskMoney(e.target.value))} placeholder="R$ 0,00" /></div>
          <div className="orc-total-row grand"><span>Total</span><span style={{ color: 'var(--teal-d)' }}>{finBRL(total)}</span></div>
        </div>
        <div className="vt-form-row" style={{ marginTop: 8 }}>
          <label className="vtf" style={{ width: '40%' }}><span className="vtf-label">Status</span><span className="vtf-inputwrap"><select className="vtf-input" value={f.status} onChange={(e) => s('status')(e.target.value)}><option value="rascunho">Rascunho</option><option value="enviado">Enviado</option><option value="aprovado">Aprovado</option><option value="recusado">Recusado</option></select></span></label>
        </div>
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-ghost" style={{ color: 'var(--teal-d)' }} onClick={() => submit(true)}>Salvar & Converter em cobrança</button>
          <button className="vt-btn-primary" onClick={() => submit(false)}>Salvar orçamento</button>
        </div>
      </div>
    </div>
  );
}

/* ============ Precificação ============ */
/* Rodada Precificação (p26) — a Precificação é a ÚNICA tela que edita
   custo e preço. Para cada serviço do Catálogo, a composição é:
     custo por tempo (tempoMin do serviço × valor-hora global)
   + insumos (o kit do serviço, custo ao vivo do estoque)
   + deslocamento (componente opcional de FORMAÇÃO de preço — o
     lançamento do deslocamento real no fechamento, p12, não muda)
   + terceiros (Rodada Custo Real: valor pago a um prestador pelo
     serviço — ex.: anestesista; cai na decomposição do fechamento)
   = custo total → preço cobrado → markup resultante.
   Ao salvar, o serviço grava `custo` = custo total CALCULADO (retrato
   coerente para todos os consumidores) — some o eco do custo digitado
   à mão no Catálogo e nesta tela. A aba Consultas é SOMENTE LEITURA:
   mostra o valor final que cada tipo resolve por espécie a partir dos
   vínculos (Configurações › Especialidades e Consultas). */
window.vtPricingCfg = function () {
  const d = window.VtStore && window.VtStore.getData();
  return (d && d.pricingCfg) || {};
};
window.vtSavePricingCfg = function (cfg) {
  if (window.VtStore) window.VtStore.setData({ pricingCfg: cfg });
};
function pricRound2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
/* Custo dos insumos de um serviço, ao vivo do estoque — a MESMA conta
   de window.vtServiceCusto (vt-modules.jsx): custo por unidade de uso
   (vtUnitCost, embalagem ÷ conteúdo) × qty (vtQty, decimal pt-BR). */
function pricCustoInsumos(item, inv) {
  return ((item && item.insumos) || []).reduce((s, ins) => {
    const invItem = (inv || []).find((x) => x.id === ins.itemId);
    const cu = invItem ? (window.vtUnitCost ? window.vtUnitCost(invItem) : 0) : (Number(ins.custoUnit) || 0);
    const q = window.vtQty ? (window.vtQty(ins.qty) || 1) : (Number(ins.qty) || 1);
    return s + cu * q;
  }, 0);
}
window.vtPricComposicao = function (item, inv, valorHora) {
  const it = item || {};
  const insumos = pricRound2(pricCustoInsumos(it, inv));
  const tempo = pricRound2(((Number(it.tempoMin) || 0) / 60) * (Number(valorHora) || 0));
  const deslocamento = pricRound2(it.deslocamentoValor);
  // Rodada Custo Real: custo de TERCEIROS — o valor PAGO a um
  // prestador por este serviço (ex.: anestesista: cobra 600, paga
  // 450 → a margem real do item é 150). Entra no custo total e no
  // markup aqui, e no fechamento cai na decomposição do atendimento.
  const terceiros = pricRound2(it.terceirosValor);
  const total = pricRound2(tempo + insumos + deslocamento + terceiros);
  const preco = pricRound2(it.preco);
  const markup = total > 0 ? ((preco / total) - 1) * 100 : null;
  return { tempo, insumos, deslocamento, terceiros, total, preco, markup };
};

function PricInsumoRow({ ins, idx, inv, onUpd, onDel, onPick }) {
  const [q, setQ] = vtUseState('');
  const filtered = q ? inv.filter((x) => x.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const invItem = inv.find((x) => x.id === ins.itemId);
  const cu = invItem && window.vtUnitCost ? window.vtUnitCost(invItem) : (Number(ins.custoUnit) || 0);
  const qty = window.vtQty ? (window.vtQty(ins.qty) || 1) : (Number(ins.qty) || 1);
  return (
    <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', position: 'relative' }}>
      <div style={{ flex: 2, minWidth: 190, position: 'relative' }}>
        <input value={ins.nome || q} maxLength={80} onChange={(e) => { setQ(e.target.value); onUpd(idx, 'nome', e.target.value); }} placeholder="Buscar insumo do estoque…" style={{ width: '100%', padding: '5px 9px', border: '1px solid var(--border)', borderRadius: 7, fontSize: 13 }} />
        {filtered.length > 0 && (
          <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 9, zIndex: 20, boxShadow: '0 4px 16px rgba(0,0,0,.12)' }}>
            {filtered.map((x) => <button key={x.id} onClick={() => { onPick(idx, x); setQ(''); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 13px', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', borderBottom: '1px solid var(--line)' }}>{x.name} ({x.qty} {x.unit})</button>)}
          </div>
        )}
      </div>
      <input className="num" value={ins.qty} onChange={(e) => onUpd(idx, 'qty', e.target.value)} placeholder="Qtd" style={{ width: 58, padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 7, fontSize: 13 }} />
      <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 28 }}>{ins.unit || 'un'}</span>
      {cu > 0 && <span style={{ fontSize: 12, color: 'var(--muted)' }}>≈ {finBRL(cu * qty)}</span>}
      <button className="pr-del-btn" onClick={() => onDel(idx)}>✕</button>
    </div>
  );
}

function PrecificacaoTab() {
  const [cat, setCat] = vtUseState('consultas');
  const inv = (() => { const d = window.VtStore && window.VtStore.getData(); return (d && d.inventory) || []; })();

  /* ── Valor da hora global (custo por tempo) ── */
  const [valorHoraTxt, setValorHoraTxt] = vtUseState(() => { const v = window.vtPricingCfg().valorHora; return v ? String(v).replace('.', ',') : ''; });
  const valorHora = f2num(valorHoraTxt);
  const salvarValorHora = () => { window.vtSavePricingCfg({ ...window.vtPricingCfg(), valorHora }); window.vtToast('Valor da hora salvo.', 'ok'); };

  /* ── Consultas — SOMENTE LEITURA (a edição é em Configurações › Especialidades e Consultas) ── */
  const consultas = window.vtConsults ? window.vtConsults() : [];

  /* ── Catálogo de serviços — composição de custo e preço ── */
  const [svcItems, setSvcItems] = vtUseState(() => window.vtServiceCatalog ? window.vtServiceCatalog() : []);
  const reloadSvc = () => setSvcItems(window.vtServiceCatalog ? window.vtServiceCatalog() : []);
  const [form, setForm] = vtUseState(null);
  const [mkAlvo, setMkAlvo] = vtUseState('');
  const svcTipoItems = svcItems.filter((s) => {
    if (cat === 'procedimentos') return s.tipo === 'Procedimento';
    if (cat === 'vacinas') return s.tipo === 'Vacina';
    if (cat === 'medicamentos') return s.tipo === 'Medicamento';
    if (cat === 'curativos') return s.tipo === 'Curativo';
    return false;
  });
  const openPric = (it) => { setForm({ ...it, insumos: (it.insumos || []).map((x) => ({ ...x })) }); setMkAlvo(''); };
  const updF = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const addInsumo = () => setForm((p) => ({ ...p, insumos: [...(p.insumos || []), { itemId: '', nome: '', qty: 1, unit: 'un', custoUnit: 0 }] }));
  const updInsumo = (i, k, v) => setForm((p) => { const ins = p.insumos.map((x, j) => j === i ? { ...x, [k]: v } : x); return { ...p, insumos: ins }; });
  const delInsumo = (i) => setForm((p) => ({ ...p, insumos: p.insumos.filter((_, j) => j !== i) }));
  const pickInsumo = (i, invItem) => {
    const cu = window.vtUnitCost ? window.vtUnitCost(invItem) : 0;
    setForm((p) => { const ins = p.insumos.map((x, j) => j === i ? { ...x, itemId: invItem.id, nome: invItem.name, unit: invItem.unit, custoUnit: cu } : x); return { ...p, insumos: ins }; });
  };
  const comp = form ? window.vtPricComposicao({ ...form, preco: f2num(form.preco) }, inv, valorHora) : null;
  const aplicarMarkup = () => {
    if (!form || !comp || comp.total <= 0) { window.vtToast('Defina a composição (custo total) antes de aplicar o markup.', 'err'); return; }
    const m = f2num(mkAlvo);
    updF('preco', String(pricRound2(comp.total * (1 + m / 100))).replace('.', ','));
  };
  const savePric = () => {
    if (!form) return;
    const c = window.vtPricComposicao({ ...form, preco: f2num(form.preco) }, inv, valorHora);
    const toSave = {
      ...form,
      preco: f2num(form.preco),
      tempoMin: Number(String(form.tempoMin || '').replace(/\D/g, '')) || 0,
      deslocamentoValor: f2num(form.deslocamentoValor),
      terceirosValor: f2num(form.terceirosValor),
      custo: c.total,
      insumos: (form.insumos || []).map((ins) => ({ ...ins, qty: (window.vtQty ? window.vtQty(ins.qty) : Number(ins.qty)) || 1 })),
    };
    window.vtSaveServiceItem && window.vtSaveServiceItem(toSave);
    reloadSvc(); setForm(null);
    window.vtToast('Precificação salva — custo total recalculado da composição.', 'ok');
  };

  const TABS = [['consultas', 'Consultas'], ['procedimentos', 'Procedimentos'], ['vacinas', 'Vacinas'], ['medicamentos', 'Medicamentos'], ['curativos', 'Curativos']];

  return (
    <div>

      {/* Valor da hora — base do custo por tempo de todas as composições */}
      <div className="vt-card vt-sec" style={{ display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 14 }}>
        <label className="vtf" style={{ minWidth: 210 }}><span className="vtf-label">Valor da hora (R$/h) — custo por tempo</span><span className="vtf-inputwrap"><input className="vtf-input" value={valorHoraTxt} onChange={(e) => setValorHoraTxt(e.target.value)} placeholder="0,00" /></span></label>
        <button className="vt-btn-primary" onClick={salvarValorHora}><VtIcon name="check" size={15} /> Salvar valor da hora</button>
        <span style={{ fontSize: 12.5, color: 'var(--muted)', maxWidth: 430 }}>Entra na composição de cada serviço: <b>tempo do item (min) × valor da hora</b>. Sem valor da hora, o custo por tempo fica zero.</span>
      </div>

      <div className="fin-toolbar">
        <div className="vt-segmented" style={{ flexWrap: 'wrap' }}>{TABS.map(([id, l]) => <button key={id} className={cat === id ? 'active' : ''} onClick={() => { setCat(id); setForm(null); }}>{l}</button>)}</div>
        {cat !== 'consultas' && <span style={{ fontSize: 12, color: 'var(--muted)', alignSelf: 'center' }}>Cadastre itens novos em <b>Configurações › Catálogo de Serviços</b></span>}
      </div>

      {/* ── Consultas — somente leitura ── */}
      {cat === 'consultas' && (
        <div className="vt-card vt-sec">
          <p className="vt-muted" style={{ fontSize: 13, marginBottom: 12 }}>O valor cobrado é o preço final do tipo de consulta — no geral e por espécie. Para mudar um valor, vá em <b>Configurações › Especialidades e Consultas</b>: tipo, valor e modelo se configuram lá, num lugar só (o preço continua guardado no serviço do Catálogo vinculado ao tipo). Ao abrir o atendimento, o sistema lança automaticamente o valor da espécie do paciente.</p>
          <table className="pr-dtable">
            <thead><tr><th>Tipo de consulta</th><th style={{ width: 110 }}>Duração</th><th style={{ width: 130 }}>Base</th><th style={{ width: 130 }}>Cão</th><th style={{ width: 130 }}>Gato</th><th style={{ width: 130 }}>Equino</th></tr></thead>
            <tbody>
              {consultas.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.label}</b></td>
                  <td>{r.dur || 0} min</td>
                  <td style={{ fontWeight: 700 }}>{finBRL(window.vtConsultPriceFor ? window.vtConsultPriceFor(r, null) : (r.price || 0))}</td>
                  <td>{finBRL(window.vtConsultPriceFor ? window.vtConsultPriceFor(r, 'Cão') : (r.price || 0))}</td>
                  <td>{finBRL(window.vtConsultPriceFor ? window.vtConsultPriceFor(r, 'Gato') : (r.price || 0))}</td>
                  <td>{finBRL(window.vtConsultPriceFor ? window.vtConsultPriceFor(r, 'Cavalo') : (r.price || 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Serviços — lista com a composição resumida ── */}
      {cat !== 'consultas' && !form && (
        <div className="vt-card vt-sec">
          {svcTipoItems.length === 0 ? (
            <p className="pr-empty">Nenhum item cadastrado nesta categoria. Vá em <b>Configurações › Catálogo de Serviços</b> para cadastrar.</p>
          ) : (
            <table className="pr-dtable">
              <thead><tr><th>Nome</th><th>Unidade</th><th style={{ width: 130 }}>Custo total</th><th style={{ width: 130 }}>Preço</th><th style={{ width: 100 }}>Markup</th><th style={{ width: 110 }}></th></tr></thead>
              <tbody>
                {svcTipoItems.map((it) => {
                  const c = window.vtPricComposicao(it, inv, valorHora);
                  return (
                    <tr key={it.id}>
                      <td><b>{it.nome}</b>{it.descricao && <i style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{it.descricao}</i>}</td>
                      <td>{it.unidade}</td>
                      <td style={{ color: 'var(--red)' }}>{finBRL(c.total)}</td>
                      <td style={{ color: 'var(--green)', fontWeight: 700 }}>{finBRL(c.preco)}</td>
                      <td style={{ fontWeight: 600, color: c.markup != null && c.markup < 0 ? 'var(--red)' : 'var(--teal-d)' }}>{c.markup != null ? c.markup.toFixed(0) + '%' : '—'}</td>
                      <td><button className="vt-link" onClick={() => openPric(it)}>Precificar</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── Serviços — editor da composição ── */}
      {cat !== 'consultas' && form && (
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Precificar · {form.nome}</h3>
          <div style={{ margin: '6px 0 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Insumos consumidos (kit) <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--muted)' }}>— custo ao vivo do estoque; serão deduzidos ao usar no atendimento</span></h4>
            <button className="pr-addrow" onClick={addInsumo}><VtIcon name="plus" size={13} /> Adicionar insumo</button>
          </div>
          {(form.insumos || []).length === 0 && <p className="vt-muted" style={{ fontSize: 12.5, marginBottom: 8 }}>Nenhum insumo vinculado.</p>}
          {(form.insumos || []).map((ins, i) => (
            <PricInsumoRow key={i} ins={ins} idx={i} inv={inv} onUpd={updInsumo} onDel={delInsumo} onPick={pickInsumo} />
          ))}
          <div className="pr-fieldrow c2" style={{ marginTop: 14 }}>
            <label className="pr-field"><span>Tempo do item (min) — custo por tempo</span><input className="num" value={form.tempoMin || ''} onChange={(e) => updF('tempoMin', e.target.value.replace(/\D/g, ''))} placeholder="0" /></label>
            <label className="pr-field"><span>Deslocamento na composição (R$, opcional)</span><input className="num" value={form.deslocamentoValor || ''} onChange={(e) => updF('deslocamentoValor', e.target.value)} placeholder="0,00" /></label>
          </div>
          <p className="vt-muted" style={{ fontSize: 12, margin: '2px 0 10px' }}>O deslocamento aqui é só componente de <b>formação do preço</b> — o custo real de deslocamento de cada atendimento continua lançado no fechamento, como hoje.</p>
          <div className="pr-fieldrow c2">
            <label className="pr-field"><span>Custo de terceiros (R$, opcional)</span><input className="num" value={form.terceirosValor || ''} onChange={(e) => updF('terceirosValor', e.target.value)} placeholder="0,00" /></label>
            <span style={{ fontSize: 12, color: 'var(--muted)', alignSelf: 'end', paddingBottom: 8 }}>O que você <b>paga</b> a um prestador por este serviço — ex.: anestesia cobra R$ 600 e paga R$ 450 ao anestesista. Entra no custo total aqui e na decomposição de custos de cada atendimento realizado.</span>
          </div>
          <div style={{ padding: '10px 16px', background: 'var(--bg)', borderRadius: 10, display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'center' }}>
            <span>Custo por tempo: <b>{finBRL(comp.tempo)}</b></span>
            <span>Insumos: <b>{finBRL(comp.insumos)}</b></span>
            <span>Deslocamento: <b>{finBRL(comp.deslocamento)}</b></span>
            <span>Terceiros: <b>{finBRL(comp.terceiros)}</b></span>
            <span style={{ fontSize: 15 }}>Custo total: <b style={{ color: 'var(--red)' }}>{finBRL(comp.total)}</b></span>
          </div>
          <div className="pr-fieldrow c2" style={{ marginTop: 14 }}>
            <label className="pr-field"><span>Preço cobrado (R$)</span><input className="num" value={form.preco} onChange={(e) => updF('preco', e.target.value)} placeholder="0,00" style={{ fontWeight: 700 }} /></label>
            <label className="pr-field"><span>Markup sobre o custo total</span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <b style={{ fontSize: 15, color: comp.markup != null && comp.markup < 0 ? 'var(--red)' : 'var(--teal-d)' }}>{comp.markup != null ? comp.markup.toFixed(1).replace('.', ',') + '%' : '—'}</b>
                <input className="num" value={mkAlvo} onChange={(e) => setMkAlvo(e.target.value)} placeholder="alvo %" style={{ width: 90 }} />
                <button className="vt-link" onClick={aplicarMarkup}>Aplicar ao preço</button>
              </span>
            </label>
          </div>
          <div className="fin-modal-actions" style={{ marginTop: 16 }}>
            <button className="vt-btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
            <button className="vt-btn-primary" onClick={savePric}>Salvar precificação</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* Rodada Precificação (p26): removidos VT_PRECOS_SEED / vtPrecos /
   vtSavePrecos — uma terceira tabela de preços FICTÍCIOS (data.precos)
   sem nenhum consumidor no app (verificado por busca no repositório).
   Preço e custo vivem no Catálogo de Serviços, editados na
   Precificação acima. */

Object.assign(window, { FluxoCaixaTab, ReceitasTab, DespesasTab, OrcamentosFinTab, PrecificacaoTab });
