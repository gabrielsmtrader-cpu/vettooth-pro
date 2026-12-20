/* ============================================================
   VetTooth Pro — Financeiro v4
   Múltiplas contas · Conciliação de cartões · DRE por competência
   Fluxo de caixa previsto vs real · Contas a pagar melhorado
   ============================================================ */

/* ---------- helpers ---------- */
const f4Money = (n) => window.vtMoney(n);
const f4Today = () => new Date().toISOString().slice(0, 10);
const f4Fmt = (iso) => { if (!iso) return '—'; if (window.vtFormatDate) return window.vtFormatDate(iso); const [y,m,d] = iso.split('-'); return `${d}/${m}/${y}`; };
function f4UID() { return 'F4' + Date.now().toString(36) + Math.random().toString(36).slice(2,5); }
/* Parse de valor ÚNICO (rodada 2, item 7): delega ao núcleo
   (window.vtFlow.parseMoney / window.vtParseMoney). O parse local
   antigo removia o ponto, então '180.00' virava 18000. Fallback =
   mesma regra do núcleo, nunca remover a vírgula nem tratar o
   valor como centavos. */
function f4ParseMoney(v) {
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
const f4Months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

/* ---- Contas bancárias helpers ---- */
window.vtContas4 = function() {
  const d = window.VtStore && window.VtStore.getData();
  if (d && d.contas4 && d.contas4.length) return d.contas4;
  return [
    { id: 'cx1', nome: 'Caixa da Clínica', tipo: 'Espécie', saldo: 0, ativo: true },
    { id: 'cx2', nome: 'Conta Corrente', tipo: 'Conta corrente', saldo: 0, ativo: true },
  ];
};
window.vtSaveContas4 = function(list) {
  if (window.VtStore) window.VtStore.setData({ contas4: list });
};

/* ============================================================
   Modal: Conta bancária
   ============================================================ */
function ContaBancariaModal({ data, onClose, onSave }) {
  const blank = { nome: '', tipo: 'Espécie', banco: '', agencia: '', conta: '', saldo: '', ativo: true };
  const [f, setF] = vtUseState({ ...blank, ...data });
  const s = k => v => setF(p => ({ ...p, [k]: v }));
  const TIPOS = ['Espécie', 'Conta corrente', 'Conta poupança', 'Investimento', 'Recebimentos (Maquininha)', 'PIX'];
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 480 }} onClick={e => e.stopPropagation()}>
        <h3>{data.id ? 'Editar conta' : 'Nova conta'}</h3>
        <div className="vt-form-row">
          <VtField label="Nome da conta *" value={f.nome} onChange={s('nome')} width="56%" placeholder="Ex.: Caixa principal" limit={80} />
          <label className="vtf" style={{ width: '40%' }}>
            <span className="vtf-label">Tipo</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.tipo} onChange={e => s('tipo')(e.target.value)}>
                {TIPOS.map(t => <option key={t}>{t}</option>)}
              </select>
            </span>
          </label>
        </div>
        <div className="vt-form-row">
          <VtField label="Banco" value={f.banco} onChange={s('banco')} width="44%" placeholder="Ex.: Itaú, Nubank" />
          <VtField label="Agência" value={f.agencia} onChange={s('agencia')} width="24%" />
          <VtField label="Conta" value={f.conta} onChange={s('conta')} width="28%" />
        </div>
        <VtField label="Saldo inicial" value={String(f.saldo || '')} onChange={v => s('saldo')(window.maskMoney ? window.maskMoney(v) : v)} placeholder="R$ 0,00" width="50%" />
        <div className="fin-modal-actions" style={{ marginTop: 16 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => {
            if (!f.nome.trim()) { window.vtToast && window.vtToast('Informe o nome da conta.', 'err'); return; }
            onSave({ ...f });
          }}>Salvar conta</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Aba: Contas e Cartões
   ============================================================ */
function ContasCartoes({ fin }) {
  const [contas, setContas] = vtUseState(() => window.vtContas4());
  const [modal, setModal] = vtUseState(null);

  const saveContas = (next) => { setContas(next); window.vtSaveContas4(next); };

  const saldoConta = (conta) => {
    const tx = (fin && fin.tx) || [];
    const movimento = tx.filter(t => t.conta === conta.id && t.status === 'pago').reduce((s, t) => {
      const v = Number(t.value || t.val || 0);
      return s + ((t.kind === 'receita' || t.type === 'entrada') ? v : -v);
    }, 0);
    return (f4ParseMoney(conta.saldo) || 0) + movimento;
  };

  const saveConta = (f) => {
    if (f.id) saveContas(contas.map(c => c.id === f.id ? f : c));
    else saveContas([{ ...f, id: f4UID() }, ...contas]);
    setModal(null);
    window.vtToast && window.vtToast('Conta salva.', 'ok');
  };

  const TYPE_ICON = { 'Espécie': '💵', 'Conta corrente': '🏦', 'Conta poupança': '🏦', 'Investimento': '📈', 'Recebimentos (Maquininha)': '💳', 'PIX': '⚡' };

  const total = contas.filter(c => c.ativo !== false && c.tipo !== 'Recebimentos (Maquininha)').reduce((s, c) => s + saldoConta(c), 0);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <span style={{ fontSize: 14, color: 'var(--muted)' }}>Saldo consolidado (caixas + contas)</span>
          <div style={{ fontSize: 28, fontWeight: 800, color: total >= 0 ? 'var(--green)' : 'var(--red)' }}>{f4Money(total)}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Saldo inicial de cada conta + os recebimentos baixados com a conta indicada. Lançamento sem conta não move estes saldos.</div>
        </div>
        <button className="vt-btn-primary" onClick={() => setModal({})}><VtIcon name="plus" size={16} /> Nova conta</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12, marginBottom: 20 }}>
        {contas.map(c => {
          const saldo = saldoConta(c);
          return (
            <div key={c.id} style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 14, padding: '16px 18px', boxShadow: 'var(--shadow)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ fontSize: 22 }}>{TYPE_ICON[c.tipo] || '🏦'}</div>
                <button style={{ fontSize: 12, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg)', cursor: 'pointer', color: 'var(--muted)' }} onClick={() => setModal(c)}>✏️</button>
              </div>
              <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8 }}>{c.nome}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>{c.tipo}{c.banco ? ` · ${c.banco}` : ''}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: saldo >= 0 ? 'var(--green)' : 'var(--red)' }}>{f4Money(saldo)}</div>
              {c.ativo === false && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Inativa</div>}
            </div>
          );
        })}
      </div>

      <div className="vt-card vt-table-card">
        <div className="vt-table">
          <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 120px 80px', gap: 8, padding: '10px 16px' }}>
            <span>Conta</span><span>Tipo</span><span>Banco</span><span>Saldo atual</span><span>Status</span>
          </div>
          {contas.map(c => {
            const saldo = saldoConta(c);
            return (
              <div key={c.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 120px 80px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)', alignItems: 'center' }}>
                <span><b style={{ fontSize: 13.5 }}>{c.nome}</b></span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>{c.tipo}</span>
                <span style={{ fontSize: 13 }}>{c.banco || '—'}</span>
                <span style={{ fontWeight: 800, color: saldo >= 0 ? 'var(--green)' : 'var(--red)' }}>{f4Money(saldo)}</span>
                <span>
                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 20, background: c.ativo !== false ? 'var(--green-t)' : '#eef1f5', color: c.ativo !== false ? 'var(--green)' : 'var(--muted)', fontWeight: 700 }}>
                    {c.ativo !== false ? 'Ativa' : 'Inativa'}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {modal !== null && <ContaBancariaModal data={modal} onClose={() => setModal(null)} onSave={saveConta} />}
    </div>
  );
}

/* ============================================================
   Aba: Conciliação de Cartões
   ============================================================ */
function ConciliacaoCartoes({ fin }) {
  const [mes, setMes] = vtUseState(f4Today().slice(0, 7));
  const tx = (fin && fin.tx) || [];

  const recebCartao = tx.filter(t => {
    const iso = (t.paidAt || t.date || '').slice(0, 10);
    // method normalizado: rótulos legados ('Cartão de crédito') passam a contar
    const m = window.vtNormalizeMethod ? window.vtNormalizeMethod(t.method) : t.method;
    return iso.slice(0, 7) === mes && (t.status === 'pago' || t.status === 'recebido') && ['cartao','debito','credito','credito_parc'].includes(m);
  });

  const [conciliados, setConciliados] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.conciliados) || [];
  });

  const toggleConciliar = (id) => {
    const next = conciliados.includes(id) ? conciliados.filter(x => x !== id) : [...conciliados, id];
    setConciliados(next);
    if (window.VtStore) window.VtStore.setData({ conciliados: next });
  };

  const totalReceb = recebCartao.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const totalConc = recebCartao.filter(t => conciliados.includes(t.id)).reduce((s, t) => s + Number(t.value || t.val || 0), 0);

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontWeight: 600, fontSize: 14 }}>Mês de referência:</label>
        <input type="month" value={mes} onChange={e => setMes(e.target.value)}
          style={{ padding: '7px 12px', border: '1px solid var(--line)', borderRadius: 9, fontFamily: 'inherit', fontSize: 14 }} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Total no mês', value: f4Money(totalReceb), color: 'var(--teal-d)', bg: 'var(--teal-t)' },
          { label: 'Conciliados', value: f4Money(totalConc), color: 'var(--green)', bg: 'var(--green-t)' },
          { label: 'Pendentes', value: f4Money(totalReceb - totalConc), color: totalReceb - totalConc > 0 ? 'var(--amber)' : 'var(--muted)', bg: totalReceb - totalConc > 0 ? 'var(--amber-t)' : '#eef1f5' },
        ].map(c => (
          <div key={c.label} style={{ background: c.bg, border: `1px solid ${c.color}30`, borderRadius: 12, padding: '14px 16px' }}>
            <div style={{ fontSize: 12.5, color: c.color, fontWeight: 600 }}>{c.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: c.color, marginTop: 4 }}>{c.value}</div>
          </div>
        ))}
      </div>

      <div className="vt-card vt-table-card">
        <div className="vt-table">
          <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '100px 2fr 1fr 100px 90px', gap: 8, padding: '10px 16px' }}>
            <span>Data</span><span>Descrição</span><span>Forma de pagamento</span><span>Valor</span><span>Status</span>
          </div>
          {recebCartao.length === 0 && (
            <div className="vt-empty-row">Nenhuma transação por cartão neste mês.</div>
          )}
          {recebCartao.map(t => {
            const conc = conciliados.includes(t.id);
            const labels = { cartao: 'Cartão', debito: 'Débito', credito: 'Crédito', credito_parc: 'Crédito Parc.' };
            const mNorm = window.vtNormalizeMethod ? window.vtNormalizeMethod(t.method) : t.method;
            return (
              <div key={t.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '100px 2fr 1fr 100px 90px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)', alignItems: 'center', background: conc ? 'var(--green-t)' : 'transparent' }}>
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>{f4Fmt((t.paidAt || t.date || '').slice(0,10))}</span>
                <span><b style={{ fontSize: 13.5 }}>{t.desc || '—'}</b>{t.patient ? <span style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)' }}>{t.patient}</span> : null}</span>
                <span style={{ fontSize: 13 }}>{labels[mNorm] || t.method || '—'}</span>
                <span style={{ fontWeight: 800, color: 'var(--green)' }}>{f4Money(t.value || t.val || 0)}</span>
                <span>
                  <button onClick={() => toggleConciliar(t.id)}
                    style={{ fontSize: 12, padding: '4px 10px', borderRadius: 8, border: `1px solid ${conc ? 'var(--green)' : 'var(--line)'}`, background: conc ? 'var(--green)' : 'var(--card)', color: conc ? '#fff' : 'var(--muted)', cursor: 'pointer', fontWeight: 700 }}>
                    {conc ? '✓ OK' : 'Conferir'}
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Aba: Contas a Pagar (melhorada)
   ============================================================ */
function ContasPagarV4() {
  const [contas, setContas] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.contasPagar) || [];
  });
  const [modal, setModal] = vtUseState(null);
  const [filtro, setFiltro] = vtUseState('todos');
  const today = f4Today();

  const saveContas = (next) => { setContas(next); if (window.VtStore) window.VtStore.setData({ contasPagar: next }); };

  const statusConta = (c) => {
    if (c.pago) return 'pago';
    if (c.vencimento && c.vencimento < today) return 'vencido';
    if (c.vencimento) {
      const dias = Math.round((new Date(c.vencimento+'T00:00:00') - new Date()) / 86400000);
      if (dias <= 7) return 'avencer';
    }
    return 'aberto';
  };

  const ST_STYLE = {
    pago:    { label: 'Pago',     color: 'var(--green)', bg: 'var(--green-t)' },
    vencido: { label: 'Vencido',  color: 'var(--red)',   bg: 'var(--red-t)' },
    avencer: { label: 'A vencer', color: 'var(--amber)', bg: 'var(--amber-t)' },
    aberto:  { label: 'Aberto',   color: 'var(--muted)', bg: '#eef1f5' },
  };

  const filtered = contas.filter(c => {
    if (filtro === 'todos') return true;
    if (filtro === 'nao_pago') return !c.pago;
    return statusConta(c) === filtro;
  });

  const vals = {
    total: contas.reduce((s, c) => s + f4ParseMoney(c.valor), 0),
    pago: contas.filter(c => c.pago).reduce((s, c) => s + f4ParseMoney(c.valor), 0),
    vencido: contas.filter(c => statusConta(c) === 'vencido').reduce((s, c) => s + f4ParseMoney(c.valor), 0),
    avencer: contas.filter(c => ['avencer','aberto'].includes(statusConta(c)) && !c.pago).reduce((s, c) => s + f4ParseMoney(c.valor), 0),
  };

  const baixar = (id) => {
    const conta = contas.find(c => c.id === id);
    if (!conta || conta.pago) return;
    /* Rodada Bloco 2 (p68): pagar LANÇA O CUSTO em fin.tx — antes a
       baixa só marcava pago:true e o caixa/DRE nunca viam a despesa
       (o fin.tx real do Gabriel tem ZERO custos). O lançamento nasce
       vinculado (contaPagarId) e o id dele fica na conta (custoTxId):
       pagar de novo não duplica — se já existir lançamento desta
       conta (ex.: custo já lançado por outro caminho), a baixa só
       marca o pagamento e adota o vínculo existente. */
    let custoTxId = conta.custoTxId || null;
    const d = (window.VtStore && window.VtStore.getData()) || {};
    const fin = d.fin || { tx: [] };
    const txs = (fin.tx || []).slice();
    if (custoTxId && !txs.some(t => t && t.id === custoTxId)) custoTxId = null;
    if (!custoTxId) {
      const existente = txs.find(t => t && t.kind === 'custo' && t.contaPagarId === conta.id);
      if (existente) custoTxId = existente.id;
    }
    let lancou = false;
    if (!custoTxId) {
      const fornecedores = window.vtFornecedores ? window.vtFornecedores() : [];
      const fo = fornecedores.find(f => f.id === conta.fornecedor);
      const foNome = fo ? fo.name : (conta.fornecedorNome || '');
      const tx = {
        id: f4UID(), kind: 'custo',
        desc: (conta.descricao || 'Conta a pagar') + (foNome ? ' — ' + foNome : ''),
        cat: conta.categoria || 'Outro',
        value: f4ParseMoney(conta.valor), date: today, status: 'pago',
        method: null, paidAt: today,
        contaPagarId: conta.id, origem: 'contas_pagar',
      };
      if (tx.value > 0) {
        txs.unshift(tx);
        if (window.VtStore) window.VtStore.setData({ fin: { ...fin, tx: txs } });
        custoTxId = tx.id;
        lancou = true;
      }
    }
    saveContas(contas.map(c => c.id === id ? { ...c, pago: true, pgtoData: today, custoTxId: custoTxId || c.custoTxId || null } : c));
    window.vtToast && window.vtToast(lancou ? 'Conta paga · custo lançado no Financeiro.' : 'Conta baixada como paga.', 'ok');
  };

  /* Rodada Financeiro Real (p35): excluir conta a pagar — a aba
     só tinha Pagar e Editar, e um item de teste antigo ficou sem
     como sair daqui (pedido do Gabriel). Confirmação via vtConfirm. */
  const delConta = async (c) => {
    if (window.vtConfirm && !(await window.vtConfirm('Excluir a conta "' + (c.descricao || 'sem descrição') + '" (' + f4Money(f4ParseMoney(c.valor)) + ')? Esta ação não pode ser desfeita.', { title: 'Excluir conta a pagar', confirmLabel: 'Excluir' }))) return;
    saveContas(contas.filter((x) => x.id !== c.id));
    window.vtToast && window.vtToast('Conta excluída.', 'ok');
  };

  const CATS = ['Aluguel', 'Folha de pagamento', 'Insumos', 'Fornecedores', 'Luz', 'Água', 'Internet', 'Imposto', 'Manutenção', 'Software', 'Contador', 'Marketing', 'Empréstimo', 'Outro'];

  const saveConta = (f) => {
    if (f.id) saveContas(contas.map(c => c.id === f.id ? f : c));
    else saveContas([{ ...f, id: f4UID() }, ...contas]);
    setModal(null);
    window.vtToast && window.vtToast('Conta salva.', 'ok');
  };

  return (
    <div>
      {/* Cards de resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 18 }}>
        {[
          { label: 'Total', value: vals.total, color: 'var(--navy)', bg: '#e6edf4', filtro: 'todos' },
          { label: 'Vencidos', value: vals.vencido, color: 'var(--red)', bg: 'var(--red-t)', filtro: 'vencido' },
          { label: 'A vencer', value: vals.avencer, color: 'var(--amber)', bg: 'var(--amber-t)', filtro: 'avencer' },
          { label: 'Pagos', value: vals.pago, color: 'var(--green)', bg: 'var(--green-t)', filtro: 'pago' },
        ].map(c => (
          <button key={c.label} onClick={() => setFiltro(c.filtro)}
            style={{ background: filtro === c.filtro ? c.bg : 'var(--card)', border: filtro === c.filtro ? `2px solid ${c.color}` : '1px solid var(--line)', borderRadius: 12, padding: '14px 16px', textAlign: 'left', cursor: 'pointer', boxShadow: 'var(--shadow)', transition: 'all .14s' }}>
            <div style={{ fontSize: 13, color: c.color, fontWeight: 600 }}>{c.label}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: c.color, marginTop: 4 }}>{f4Money(c.value)}</div>
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {[['todos','Todos'],['nao_pago','Não pagos'],['vencido','Vencidos'],['avencer','A vencer'],['pago','Pagos']].map(([id, label]) => (
            <button key={id} onClick={() => setFiltro(id)}
              style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--line)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', background: filtro === id ? 'var(--navy)' : 'var(--card)', color: filtro === id ? '#fff' : 'var(--muted)' }}>
              {label}
            </button>
          ))}
        </div>
        <button className="vt-btn-primary" onClick={() => setModal({ recorrencia: 'mensal', categoria: 'Outro' })}>
          <VtIcon name="plus" size={16} /> Nova conta
        </button>
      </div>

      <div className="vt-card vt-table-card">
        <div className="vt-table">
          <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '100px 2fr 1fr 1fr 100px 100px 80px', gap: 8, padding: '10px 16px' }}>
            <span>Vencimento</span><span>Descrição</span><span>Categoria</span><span>Fornecedor</span><span>Valor</span><span>Status</span><span></span>
          </div>
          {filtered.length === 0 && <div className="vt-empty-row">Nenhuma conta encontrada.</div>}
          {filtered.map(c => {
            const st = statusConta(c);
            const ss = ST_STYLE[st] || {};
            const fornecedores = window.vtFornecedores ? window.vtFornecedores() : [];
            const fo = fornecedores.find(f => f.id === c.fornecedor);
            return (
              <div key={c.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '100px 2fr 1fr 1fr 100px 100px 80px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)', alignItems: 'center' }}>
                <span style={{ color: st === 'vencido' ? 'var(--red)' : 'var(--muted)', fontSize: 13, fontWeight: st === 'vencido' ? 700 : 400 }}>{f4Fmt(c.vencimento)}</span>
                <span><b style={{ fontSize: 13.5 }}>{c.descricao || '—'}</b>{c.recorrencia && <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{c.recorrencia}</span>}</span>
                <span style={{ fontSize: 13 }}>{c.categoria || '—'}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>{fo ? fo.name : c.fornecedorNome || '—'}</span>
                <span style={{ fontWeight: 800 }}>{f4Money(f4ParseMoney(c.valor))}</span>
                <span><span style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: ss.bg, color: ss.color }}>{ss.label}</span></span>
                <span style={{ display: 'flex', gap: 4 }}>
                  {!c.pago && <button style={{ fontSize: 11, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--green)', color: 'var(--green)', background: 'var(--green-t)', cursor: 'pointer', fontWeight: 700 }} onClick={() => baixar(c.id)}>Pagar</button>}
                  <button style={{ fontSize: 11, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--line)', color: 'var(--muted)', background: 'var(--card)', cursor: 'pointer' }} onClick={() => setModal(c)}>✏️</button>
                  <button style={{ fontSize: 11, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--line)', color: 'var(--red)', background: 'var(--card)', cursor: 'pointer' }} onClick={() => delConta(c)} title="Excluir conta">🗑️</button>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {modal && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" style={{ width: 520 }} onClick={e => e.stopPropagation()}>
            <h3>{modal.id ? 'Editar conta' : 'Nova conta a pagar'}</h3>
            <ContasPagarForm data={modal} cats={CATS} onClose={() => setModal(null)} onSave={saveConta} />
          </div>
        </div>
      )}
    </div>
  );
}

function ContasPagarForm({ data, cats, onClose, onSave }) {
  const [f, setF] = vtUseState({ ...data });
  const s = k => v => setF(p => ({ ...p, [k]: v }));
  const fornecedores = window.vtFornecedores ? window.vtFornecedores() : [];
  const RECS = ['Única', 'Mensal', 'Trimestral', 'Semestral', 'Anual'];
  return (
    <>
      <div className="vt-form-row">
        <VtField label="Descrição *" value={f.descricao || ''} onChange={s('descricao')} width="62%" limit={120} />
        <VtField label="Valor" value={f.valor || ''} onChange={v => s('valor')(window.maskMoney ? window.maskMoney(v) : v)} width="34%" placeholder="R$ 0,00" />
      </div>
      <div className="vt-form-row">
        <VtField label="Vencimento" value={f.vencimento || ''} onChange={s('vencimento')} type="date" width="32%" />
        <label className="vtf" style={{ width: '32%' }}>
          <span className="vtf-label">Categoria</span>
          <span className="vtf-inputwrap">
            <select className="vtf-input" value={f.categoria || ''} onChange={e => s('categoria')(e.target.value)}>
              {cats.map(c => <option key={c}>{c}</option>)}
            </select>
          </span>
        </label>
        <label className="vtf" style={{ width: '32%' }}>
          <span className="vtf-label">Recorrência</span>
          <span className="vtf-inputwrap">
            <select className="vtf-input" value={f.recorrencia || 'Única'} onChange={e => s('recorrencia')(e.target.value)}>
              {RECS.map(r => <option key={r}>{r}</option>)}
            </select>
          </span>
        </label>
      </div>
      <label className="vtf">
        <span className="vtf-label">Fornecedor (opcional)</span>
        <span className="vtf-inputwrap">
          <select className="vtf-input" value={f.fornecedor || ''} onChange={e => s('fornecedor')(e.target.value)}>
            <option value="">Selecione...</option>
            {fornecedores.map(fo => <option key={fo.id} value={fo.id}>{fo.name}</option>)}
          </select>
        </span>
      </label>
      <label className="vtf"><span className="vtf-label">Observação</span><span className="vtf-inputwrap"><input className="vtf-input" value={f.obs || ''} onChange={e => s('obs')(e.target.value)} /></span></label>
      <div className="fin-modal-actions" style={{ marginTop: 16 }}>
        <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="vt-btn-primary" onClick={() => {
          if (!f.descricao) { window.vtToast && window.vtToast('Informe a descrição.', 'err'); return; }
          onSave({ ...f });
        }}>Salvar</button>
      </div>
    </>
  );
}

/* ============================================================
   Aba: DRE · Visão anual (mês a mês)
   Rodada Financeiro Anual (p31): a visão anual que já morava
   nesta aba ganha as linhas que faltavam — Faturado (lançado)
   separado de Recebido (baixado) e Investimento — SEM uma
   segunda contabilidade: TODAS as linhas saem da função pura
   f4AnoLinhas, nas bases que as outras telas já usam:
   - Faturado  = receitas com date no mês, SEM cancelados (p67:
     = VtFlow.calcularTotais.fatMes do mês, pagos + pendentes);
   - Recebido  = receitas pago/recebido (competência: bucket
     por date; caixa: bucket paidAt||date — que a Rodada
     Financeiro Real (p35) unificou com o fatMesPago do KPI:
     "recebido do mês" é caixa em todas as telas);
   - Custos    = competência: custos com date no mês, todos os
     status (= custoMes); caixa: só pagos, bucket paidAt||date
     (a "Despesas" desta DRE no regime de caixa);
   - Investimento = parte dos Custos com categoria Investimento
     (linha-memo: está DENTRO dos custos, não soma de novo);
   - Lucro     = competência: Faturado − Custos; caixa:
     Recebido − Custos — o "Resultado líquido" que esta DRE
     sempre mostrou, nos dois regimes.
   ============================================================ */
function f4R2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function f4IsReceita(t) { return !!(t && (t.kind === 'receita' || t.type === 'entrada')); }
function f4IsCusto(t) { return !!(t && (t.kind === 'custo' || t.type === 'saida')); }
function f4MesBucket(t, caixa) {
  /* Rodada Bloco 1 (p67): normaliza a data ANTES de fatiar — data
     legada em formato BR ('15/07/2026') não casava o regex ISO e o
     lançamento SUMIA da DRE (bucket ''). Mesmo espírito do
     txISOData do núcleo: ISO passa, dd/mm/aaaa vira aaaa-mm. */
  const raw = String((caixa ? (t.paidAt || t.date || '') : (t.date || t.paidAt || '')) || '');
  const iso = raw.slice(0, 10);
  if (/^\d{4}-\d{2}/.test(iso)) return iso.slice(0, 7);
  const m = raw.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? (m[3] + '-' + m[2]) : '';
}
function f4EhInvestimento(t) {
  const c = String((t && t.cat) || '').trim().toLowerCase();
  return c === 'investimento' || c === 'investimentos';
}
function f4AnoLinhas(tx, ano, regime) {
  const caixa = regime === 'caixa';
  const linhas = [];
  for (let m = 0; m < 12; m++) {
    const mk = String(ano) + '-' + String(m + 1).padStart(2, '0');
    let faturado = 0, recebido = 0, custo = 0, investimento = 0;
    (tx || []).forEach((t) => {
      if (!t) return;
      const v = Number(t.value || t.val || 0);
      if (f4IsReceita(t)) {
        /* Rodada Bloco 1 (p67): cancelado FORA do Faturado — a DRE
           somava "todos os status" e divergia do KPI do app
           (calcularTotais: fatMes = pagos + pendentes). */
        if (t.status === 'cancelado') return;
        if (f4MesBucket(t, false) === mk) {
          faturado += v;
          if ((t.status === 'pago' || t.status === 'recebido') && f4MesBucket(t, caixa) === mk) recebido += v;
        } else if (caixa && (t.status === 'pago' || t.status === 'recebido') && f4MesBucket(t, true) === mk) {
          recebido += v;
        }
      } else if (f4IsCusto(t)) {
        if (t.status === 'cancelado') return;
        const pago = t.status === 'pago' || t.status === 'recebido';
        const entra = caixa ? (pago && f4MesBucket(t, true) === mk) : (f4MesBucket(t, false) === mk);
        if (entra) { custo += v; if (f4EhInvestimento(t)) investimento += v; }
      }
    });
    linhas.push({
      mes: m, faturado: f4R2(faturado), recebido: f4R2(recebido),
      custo: f4R2(custo), investimento: f4R2(investimento),
      lucro: f4R2((caixa ? recebido : faturado) - custo),
    });
  }
  return linhas;
}
window.vtAnoLinhas = f4AnoLinhas;

function DRECompetencia({ fin }) {
  const [regime, setRegime] = vtUseState('caixa');
  const [ano, setAno] = vtUseState(new Date().getFullYear());
  const tx = (fin && fin.tx) || [];
  const anoLinhas = f4AnoLinhas(tx, ano, regime);

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {[['caixa','Regime de Caixa'],['competencia','Regime de Competência']].map(([id, label]) => (
            <button key={id} onClick={() => setRegime(id)}
              style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid var(--line)', fontWeight: 600, fontSize: 13, cursor: 'pointer', background: regime === id ? 'var(--navy)' : 'var(--card)', color: regime === id ? '#fff' : 'var(--muted)' }}>
              {label}
            </button>
          ))}
        </div>
        <select value={ano} onChange={e => setAno(Number(e.target.value))}
          style={{ padding: '7px 12px', border: '1px solid var(--line)', borderRadius: 9, fontFamily: 'inherit', fontSize: 14 }}>
          {[new Date().getFullYear()-1, new Date().getFullYear(), new Date().getFullYear()+1].map(y => <option key={y}>{y}</option>)}
        </select>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: 'var(--navy)', color: '#fff' }}>
              <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, position: 'sticky', left: 0, background: 'var(--navy)' }}>Indicador</th>
              {f4Months.map((m, i) => <th key={m} style={{ padding: '10px 10px', textAlign: 'right', fontWeight: 600, minWidth: 80 }}>{m}/{String(ano).slice(2)}</th>)}
              <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700 }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {[
              { label: 'Faturado (lançado no mês)', key: 'faturado', isTotal: false, color: 'var(--green)' },
              { label: 'Recebido (baixado)', key: 'recebido', isTotal: false, color: '#059669' },
              { label: 'Custos', key: 'custo', isTotal: false, color: 'var(--red)', negate: true },
              { label: '↳ Investimento (dentro dos custos)', key: 'investimento', isTotal: false, color: '#7c5cd6', negate: true, memo: true },
              { label: 'Lucro', key: 'lucro', isTotal: true, color: 'var(--navy)' },
            ].map((row, ri) => {
              const vals = anoLinhas.map((l) => row.negate ? -l[row.key] : l[row.key]);
              const total = f4R2(vals.reduce((s, v) => s + v, 0));
              return (
                <tr key={row.label} style={{ background: row.isTotal ? 'var(--teal-t)' : (ri % 2 === 0 ? 'var(--card)' : 'var(--bg)'), borderBottom: '1px solid var(--line-2)' }}>
                  <td style={{ padding: '10px 14px', fontWeight: row.isTotal ? 800 : 600, color: row.isTotal ? 'var(--teal-d)' : 'var(--ink)', position: 'sticky', left: 0, background: row.isTotal ? 'var(--teal-t)' : (ri % 2 === 0 ? 'var(--card)' : 'var(--bg)') }}>
                    {row.label}
                  </td>
                  {vals.map((v, i) => (
                    <td key={i} style={{ padding: '10px 10px', textAlign: 'right', color: v < 0 ? 'var(--red)' : v > 0 ? row.color || 'var(--ink)' : 'var(--faint)', fontWeight: row.isTotal ? 800 : 400 }}>
                      {v !== 0 ? f4Money(Math.abs(v)) : '—'}
                    </td>
                  ))}
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: total < 0 ? 'var(--red)' : 'var(--green)' }}>
                    {f4Money(Math.abs(total))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 12 }}>
        {regime === 'caixa'
          ? '💡 Regime de caixa: Recebido e Custos contam só o que foi efetivamente recebido/pago no mês (pela data do pagamento); o Faturado mostra tudo o que foi lançado no mês. Lucro = Recebido − Custos. Investimento é a parte dos custos lançada na categoria Investimento — já está dentro dos Custos, não é somado de novo.'
          : '💡 Regime de competência: Faturado, Recebido e Custos são agrupados pela data de lançamento do mês, independente do pagamento. Lucro = Faturado − Custos. Investimento é a parte dos custos lançada na categoria Investimento — já está dentro dos Custos, não é somado de novo.'}
      </p>
    </div>
  );
}

/* ============================================================
   Aba: Fluxo de Caixa (previsto vs real)
   ============================================================ */
function FluxoCaixaPrevistoReal({ fin }) {
  const [period, setP] = vtUseState('mes');
  const today = f4Today();
  const mStart = today.slice(0, 7) + '-01';
  const mEnd = today.slice(0, 7) + '-31';
  const tx = (fin && fin.tx) || [];
  const appts = ((window.VtStore && window.VtStore.getData()) || {}).agendaAppts || [];

  // Receitas reais (pagas)
  const reais = tx.filter(t => (t.kind === 'receita' || t.type === 'entrada') && t.status === 'pago' && (t.paidAt || t.date || '').slice(0, 7) === today.slice(0, 7));

  // Receitas previstas (pendentes + agendamentos futuros estimados)
  const previstas = tx.filter(t => (t.kind === 'receita' || t.type === 'entrada') && t.status === 'pendente' && (t.date || '').slice(0, 7) === today.slice(0, 7));

  // Despesas reais
  const despReais = tx.filter(t => (t.kind === 'custo' || t.type === 'saida') && t.status === 'pago' && (t.paidAt || t.date || '').slice(0, 7) === today.slice(0, 7));

  // Contas a pagar previstas
  const contasPagar = ((window.VtStore && window.VtStore.getData()) || {}).contasPagar || [];
  const despPrev = contasPagar.filter(c => !c.pago && (c.vencimento || '').slice(0, 7) === today.slice(0, 7));

  const totalRecReal = reais.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const totalRecPrev = previstas.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const totalDespReal = despReais.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const totalDespPrev = despPrev.reduce((s, c) => s + f4ParseMoney(c.valor), 0);

  const saldoReal = totalRecReal - totalDespReal;
  const saldoPrevisto = (totalRecReal + totalRecPrev) - (totalDespReal + totalDespPrev);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px,1fr))', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Receitas recebidas', value: totalRecReal, color: 'var(--green)', bg: 'var(--green-t)' },
          { label: 'Receitas previstas', value: totalRecPrev, color: '#059669', bg: '#d1fae5' },
          { label: 'Despesas pagas', value: totalDespReal, color: 'var(--red)', bg: 'var(--red-t)' },
          { label: 'Despesas previstas', value: totalDespPrev, color: '#dc2626', bg: '#fee2e2' },
          { label: 'Saldo real', value: saldoReal, color: saldoReal >= 0 ? 'var(--green)' : 'var(--red)', bg: saldoReal >= 0 ? 'var(--green-t)' : 'var(--red-t)' },
          { label: 'Saldo previsto', value: saldoPrevisto, color: saldoPrevisto >= 0 ? 'var(--teal-d)' : 'var(--red)', bg: saldoPrevisto >= 0 ? 'var(--teal-t)' : 'var(--red-t)' },
        ].map(c => (
          <div key={c.label} style={{ background: c.bg, border: `1px solid ${c.color}30`, borderRadius: 12, padding: '14px 16px' }}>
            <div style={{ fontSize: 12.5, color: c.color, fontWeight: 600 }}>{c.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: c.color, marginTop: 4 }}>{f4Money(c.value)}</div>
          </div>
        ))}
      </div>

      <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
        <h3 className="vt-sec-title" style={{ marginBottom: 12 }}>Receitas pendentes (a receber este mês)</h3>
        {previstas.length === 0 ? <p style={{ color: 'var(--muted)', fontSize: 13 }}>Sem receitas pendentes.</p> : previstas.map(t => (
          <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line-2)' }}>
            <div>
              <b style={{ fontSize: 13.5 }}>{t.desc || '—'}</b>
              <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 8 }}>{t.patient || ''}</span>
            </div>
            <span style={{ fontWeight: 800, color: 'var(--green)' }}>{f4Money(t.value || t.val || 0)}</span>
          </div>
        ))}
      </div>

      <div className="vt-card vt-sec">
        <h3 className="vt-sec-title" style={{ marginBottom: 12 }}>Despesas previstas (a vencer este mês)</h3>
        {despPrev.length === 0 ? <p style={{ color: 'var(--muted)', fontSize: 13 }}>Sem despesas pendentes para este mês.</p> : despPrev.map(c => (
          <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line-2)' }}>
            <div>
              <b style={{ fontSize: 13.5 }}>{c.descricao || '—'}</b>
              <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 8 }}>{c.categoria} · vence {f4Fmt(c.vencimento)}</span>
            </div>
            <span style={{ fontWeight: 800, color: 'var(--red)' }}>{f4Money(f4ParseMoney(c.valor))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Rodada Ponte Volante (Parte C): partição do A Receber por mês.
   A visão corrente mostra os pendentes do mês corrente (e futuros);
   o que virou o mês em aberto vai para o Histórico de meses
   passados — continua baixável, só muda de lugar. A data é a do
   lançamento (t.date, a mesma exibida na linha: "lançado …");
   lançamento de receita não tem campo de vencimento. Sem data
   válida, o item fica na visão corrente (nada some). */
function f4SplitReceber(pend, hojeISO) {
  const mkAtual = String(hojeISO || f4Today()).slice(0, 7);
  const atuais = [], historico = [];
  (pend || []).forEach((t) => {
    const mk = (t && t.date ? String(t.date) : '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(mk) && mk < mkAtual) historico.push(t); else atuais.push(t);
  });
  return { atuais, historico };
}
window.vtSplitReceber = f4SplitReceber;

/* Rodada Financeiro Anual (Parte B): DÍVIDAS em aberto = pendentes
   de receita que viraram o mês sem baixa. É a MESMA partição do
   A Receber (f4SplitReceber): dívida é o "historico" dela — o
   alerta do Dashboard lê esta função, nunca uma segunda lista.
   Pendente do mês corrente é fluxo normal e NÃO entra; baixado
   não é pendente, logo também não entra. */
function f4DividasAbertas(tx, hojeISO) {
  const pend = (tx || []).filter((t) => f4IsReceita(t) && t.status === 'pendente');
  const itens = f4SplitReceber(pend, hojeISO).historico;
  const hoje = String(hojeISO || f4Today()).slice(0, 10);
  let total = 0, maisAntiga = null;
  itens.forEach((t) => {
    total += Number(t.value || t.val || 0);
    if (!maisAntiga || String(t.date || '') < String(maisAntiga.date || '')) maisAntiga = t;
  });
  let idadeDias = null;
  if (maisAntiga && /^\d{4}-\d{2}-\d{2}/.test(String(maisAntiga.date || '')) && /^\d{4}-\d{2}-\d{2}/.test(hoje)) {
    idadeDias = Math.max(0, Math.round((new Date(hoje + 'T00:00:00') - new Date(String(maisAntiga.date).slice(0, 10) + 'T00:00:00')) / 86400000));
  }
  return { itens, qtd: itens.length, total: f4R2(total), maisAntiga, idadeDias };
}
window.vtDividasAbertas = f4DividasAbertas;

/* Rodada Financeiro Anual (Parte C): tipo do PAGADOR de um
   lançamento a receber — 'clinica' (a clínica parceira é a
   "cliente clínica" de quem faz volante) ou 'paciente' (tutor).
   Critério, nesta ordem: (1) os campos que a ponte do volante
   (p30) grava — origem 'volante' ou parceiraId; (2) o nome do
   pagador igual ao nome de uma clínica de data.parceiras
   (cobre lançamento manual antigo em nome da clínica);
   (3) qualquer outro pagador é paciente. */
function f4NormNome(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }
function f4PagadorTipo(t, parceiras) {
  if (!t) return 'paciente';
  if (t.origem === 'volante' || t.parceiraId) return 'clinica';
  const nome = f4NormNome(t.patient || '');
  if (nome && (parceiras || []).some((p) => p && f4NormNome(p.nome) === nome)) return 'clinica';
  return 'paciente';
}
window.vtPagadorTipo = f4PagadorTipo;

/* ============================================================
   Aba: A Receber (recepção/caixa — P1)
   Pendentes agrupados por paciente (nome, itens, total, forma,
   parcelas), dar baixa com taxa de maquininha por parcelas e recibo
   interno imprimível dos recebidos. A baixa usa window.vtDarBaixaFin
   (vt-financeiro.jsx) — a mesma da aba A Receber v1.
   ============================================================ */
function AReceberV4() {
  const [fin, setFin] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    /* Rodada Ponte Volante (Parte B): ao abrir o A Receber,
       reconcilia a ponte dos exames volantes — exame volante salvo
       com valor (inclusive os salvos antes da ponte existir) ganha
       o lançamento a receber com a clínica como pagadora, sem
       duplicar. Idempotente: sem nada a reconciliar, nada muda. */
    if (d && window.vtVolanteReceberReconciliar) {
      const rec = window.vtVolanteReceberReconciliar(d);
      if (rec) { if (window.VtStore) window.VtStore.setData({ fin: rec }); return rec; }
    }
    return (d && d.fin) || { tx: [] };
  });
  const [modal, setModal] = vtUseState(null);
  const [paidDate, setPaidDate] = vtUseState(f4Today());
  const [parcelas, setParcelas] = vtUseState(1);
  const [contaBaixa, setContaBaixa] = vtUseState('');
  /* Rodada Financeiro Anual (Parte C): filtro por tipo de pagador
     (todos | paciente | clinica) — vale para a visão corrente E
     para o Histórico. */
  const [filtroPag, setFiltroPag] = vtUseState('todos');
  const saveFin = (next) => { setFin(next); if (window.VtStore) window.VtStore.setData({ fin: next }); };
  /* Alerta do Dashboard (Parte B) chega com foco no Histórico:
     rola até o card das dívidas de meses passados. */
  vtUseEffect(() => {
    if (window.vtFinFoco === 'historico') {
      window.vtFinFoco = null;
      const el = typeof document !== 'undefined' && document.getElementById('f4-areceber-historico');
      if (el) setTimeout(() => { try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }, 80);
    }
  }, []);

  const tx = (fin && fin.tx) || [];
  const pend = tx.filter((t) => (t.kind === 'receita' || t.type === 'entrada') && t.status === 'pendente');
  /* Rodada Ponte Volante (Parte C): visão corrente = mês corrente;
     meses passados em aberto vão para o Histórico. Os totais da
     visão corrente somam só o mês corrente. */
  const splitReceber = f4SplitReceber(pend, f4Today());
  const pendAtual = splitReceber.atuais;
  const pendHist = splitReceber.historico;
  const totalPend = pendAtual.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const totalHist = pendHist.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const recebidoHoje = tx.filter((t) => (t.kind === 'receita' || t.type === 'entrada') && (t.status === 'pago' || t.status === 'recebido') && (t.paidAt || '').slice(0, 10) === f4Today()).reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const patientOf = (t) => t.patient || (((t.desc || '').split('—')[1] || '').trim()) || 'Sem paciente';
  const groupPend = (items) => { const g = {}; items.forEach((t) => { const k = patientOf(t); (g[k] = g[k] || []).push(t); }); return g; };
  /* Rodada Financeiro Anual (Parte C): classificação do pagador e
     listas filtradas. Sem filtro ('todos'), groups/groupsHist são
     EXATAMENTE os da p30. */
  const parceiras = window.vtParceiras ? window.vtParceiras() : [];
  const tipoDe = (t) => f4PagadorTipo(t, parceiras);
  const pendAtualF = filtroPag === 'todos' ? pendAtual : pendAtual.filter((t) => tipoDe(t) === filtroPag);
  const pendHistF = filtroPag === 'todos' ? pendHist : pendHist.filter((t) => tipoDe(t) === filtroPag);
  const groups = groupPend(pendAtualF);
  const groupsHist = groupPend(pendHistF);
  const totalAtualF = pendAtualF.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const totalHistF = pendHistF.reduce((s, t) => s + Number(t.value || t.val || 0), 0);
  const qtdTipo = (tipo) => pendAtual.concat(pendHist).filter((t) => tipoDe(t) === tipo).length;
  const qtdPagadoresAtual = Object.keys(groupPend(pendAtual)).length;
  /* Lista agrupada por pagador — a MESMA para a visão corrente e
     para o Histórico (a baixa é o mesmo openModal/vtDarBaixaFin). */
  const renderGroups = (groupsMap) => Object.entries(groupsMap).map(([pac, items]) => (
    <div key={pac} style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '8px 2px 4px', borderBottom: '1px solid var(--line)' }}>
        <b style={{ fontSize: 14 }}>{pac}{tipoDe(items[0]) === 'clinica' && <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--teal-d)', background: 'var(--teal-t)', borderRadius: 20, padding: '2px 8px', marginLeft: 8 }}>🏥 clínica parceira</span>}</b>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{f4Money(items.reduce((s, t) => s + Number(t.value || t.val || 0), 0))} · {items.length} {items.length === 1 ? 'item' : 'itens'}</span>
      </div>
      {items.map((t) => (
        <div key={t.id} className="fin-item">
          <span className="desc"><b>{t.desc}</b><i>{t.cat} · lançado {f4Fmt((t.date || '').slice(0, 10))}{(t.status === 'pago' || t.status === 'recebido') && t.parcelas ? ` · ${t.parcelas}x` : ''}{(t.status === 'pago' || t.status === 'recebido') && t.method ? ` · ${methodLabel(t)}` : ''}</i></span>
          <span className="fin-tagm pend">Pendente</span>
          <span className="fin-amt down">{f4Money(t.value || t.val || 0)}</span>
          <button className="fin-baixa" onClick={() => openModal(t)}>Dar baixa</button>
          <button className="fin-del" onClick={() => excluirTx(t)} title="Excluir lançamento">×</button>
        </div>
      ))}
    </div>
  ));
  const methodLabel = (t) => {
    const m = window.vtNormalizeMethod ? window.vtNormalizeMethod(t.method) : t.method;
    const found = (window.vtPayCfg ? window.vtPayCfg().methods : []).find((x) => x.id === m);
    return found ? found.label : (t.method || '—');
  };
  const openModal = (t) => { setPaidDate(f4Today()); setParcelas(Number(t.parcelas) || 1); const cs = (window.vtContas4 ? window.vtContas4() : []).filter((c) => c.ativo !== false); setContaBaixa(t.conta || (cs[0] && cs[0].id) || ''); setModal(t); };
  /* Rodada Financeiro Real (p35): excluir lançamento pendente
     (pedido do Gabriel: itens antigos/teste sem botão de excluir).
     Vale para a visão corrente E para o Histórico — os dois usam
     este mesmo renderGroups. Só pendentes têm o botão (recebido
     não se apaga daqui); confirmação sempre via vtConfirm. */
  const excluirTx = async (t) => {
    if (window.vtConfirm && !(await window.vtConfirm('Excluir o lançamento "' + (t.desc || 'sem descrição') + '" (' + f4Money(t.value || t.val || 0) + ')? Esta ação não pode ser desfeita.', { title: 'Excluir lançamento', confirmLabel: 'Excluir' }))) return;
    saveFin({ ...fin, tx: tx.filter((x) => x.id !== t.id) });
    window.vtToast && window.vtToast('Lançamento excluído.', 'ok');
  };
  const doBaixa = (method) => {
    if (!window.vtDarBaixaFin) { window.vtToast && window.vtToast('Módulo financeiro v1 não carregado.', 'err'); return; }
    const res = window.vtDarBaixaFin(fin, saveFin, modal.id, method, method === 'credito_parc' ? parcelas : null, paidDate, contaBaixa || null);
    if (!res.ok) { window.vtToast(res.error || 'Não foi possível dar baixa.', 'err'); return; }
    setModal(null);
    window.vtToast(res.taxa > 0 ? 'Baixa registrada · taxa de maquininha lançada como custo.' : 'Baixa registrada.', 'ok');
  };
  // recebidos recentes (p/ recibo): pagos nos últimos 30 dias, máx. 10
  const cutoff = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); })();
  const recebidos = tx.filter((t) => (t.kind === 'receita' || t.type === 'entrada') && (t.status === 'pago' || t.status === 'recebido') && (t.paidAt || t.date || '') >= cutoff).slice(0, 10);

  return (
    <div>
      <div className="fin-row3">
        <div className="fin-kpi"><div className="lbl">Total a receber</div><div className="val down">{f4Money(totalPend)}</div><div className="sub">{pendAtual.length} pendência(s) · {qtdPagadoresAtual} pagador(es){pendHist.length ? ` · +${pendHist.length} no histórico` : ''}</div></div>
        <div className="fin-kpi"><div className="lbl">Recebido hoje</div><div className="val up">{f4Money(recebidoHoje)}</div></div>
        <div className="fin-kpi"><div className="lbl">Caixa</div><div className="val">{(fin.caixa && fin.caixa.open) ? 'Aberto' : 'Fechado'}</div></div>
      </div>
      {/* Rodada Financeiro Anual (Parte C): filtro por tipo de
          pagador — paciente (tutor) × clínica parceira. */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        {[['todos', 'Todos'], ['paciente', 'Pacientes'], ['clinica', 'Clínicas 🏥']].map(([id, label]) => (
          <button key={id} onClick={() => setFiltroPag(id)}
            style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--line)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', background: filtroPag === id ? 'var(--navy)' : 'var(--card)', color: filtroPag === id ? '#fff' : 'var(--muted)' }}>
            {label}{id !== 'todos' ? ` (${qtdTipo(id)})` : ''}
          </button>
        ))}
        {filtroPag !== 'todos' && (
          <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            {filtroPag === 'clinica' ? 'Clínicas' : 'Pacientes'}: <b>{f4Money(totalAtualF + totalHistF)}</b> em aberto ({pendAtualF.length + pendHistF.length} {pendAtualF.length + pendHistF.length === 1 ? 'item' : 'itens'} · mês corrente {f4Money(totalAtualF)} · histórico {f4Money(totalHistF)})
          </span>
        )}
      </div>
      <div className="vt-card vt-sec">
        <h3 className="vt-sec-title">A receber · por pagador</h3>
        <div className="fin-list">
          {pendAtualF.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>{pendAtual.length > 0 ? `Nenhuma pendência de ${filtroPag === 'clinica' ? 'clínicas' : 'pacientes'} neste mês.` : (pendHist.length ? 'Nenhuma conta pendente neste mês — as de meses passados estão no Histórico abaixo.' : 'Nenhuma conta pendente. 🎉')}</p>}
          {renderGroups(groups)}
        </div>
      </div>
      {pendHist.length > 0 && (
        <div className="vt-card vt-sec" id="f4-areceber-historico">
          <h3 className="vt-sec-title">Histórico · meses passados</h3>
          <p className="vt-muted" style={{ fontSize: 12, marginTop: -6 }}>Pendências lançadas em meses anteriores e ainda não recebidas — continuam aqui até a baixa, que é feita pelo mesmo botão. {filtroPag === 'todos' ? <>Total: {f4Money(totalHist)} · {pendHist.length} pendência(s).</> : <>Mostrando só {filtroPag === 'clinica' ? 'clínicas' : 'pacientes'}: {f4Money(totalHistF)} · {pendHistF.length} pendência(s) — o histórico completo tem {f4Money(totalHist)} em {pendHist.length}.</>}</p>
          <div className="fin-list">
            {pendHistF.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>Nenhuma pendência de {filtroPag === 'clinica' ? 'clínicas' : 'pacientes'} no histórico.</p>}
            {renderGroups(groupsHist)}
          </div>
        </div>
      )}
      <div className="vt-card vt-sec">
        <h3 className="vt-sec-title">Recebidos recentes · recibo interno</h3>
        <p className="vt-muted" style={{ fontSize: 12, marginTop: -6 }}>Recibo interno da clínica — não é nota fiscal (NFSe). Para nota fiscal é necessário provedor e certificado.</p>
        <div className="fin-list">
          {recebidos.length === 0 && <p className="vt-empty" style={{ padding: '14px 0' }}>Nenhum recebimento nos últimos 30 dias.</p>}
          {recebidos.map((t) => (
            <div key={t.id} className="fin-item">
              <span className="desc"><b>{t.desc}</b><i>{t.patient || ''} · {f4Fmt((t.paidAt || t.date || '').slice(0, 10))} · {methodLabel(t)}{t.parcelas ? ` · ${t.parcelas}x` : ''}</i></span>
              <span className="fin-amt up">{f4Money(t.value || t.val || 0)}</span>
              <button className="fin-baixa" onClick={() => window.vtPrintRecibo && window.vtPrintRecibo(t)}>Recibo</button>
            </div>
          ))}
        </div>
      </div>
      {modal && (
        <div className="fin-modal-bg" onClick={() => setModal(null)}>
          <div className="fin-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Dar baixa · {f4Money(modal.value || modal.val || 0)}</h3>
            <p>{modal.desc}</p>
            {/* Rodada Custo Real (Parte 5): quando o lançamento é de um
                atendimento finalizado, o caixa vê o RESULTADO do
                procedimento — receita, custos decompostos e a sobra —
                antes de escolher a forma (a taxa da forma escolhida
                entra na baixa, como sempre). */}
            {(() => {
              if (!modal.atId || !window.vtFlow || !window.vtFlow.decomposicaoFechamento) return null;
              const d = (window.VtStore && window.VtStore.getData()) || {};
              const a = (d.atendimentos || []).find((x) => x.id === modal.atId);
              if (!a || !a.fechamento) return null;
              const dec = window.vtFlow.decomposicaoFechamento(a, d);
              if (!dec) return null;
              const linha = (l, v) => v > 0 ? <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}><span style={{ color: 'var(--muted)' }}>{l}</span><b style={{ color: 'var(--red)' }}>{f4Money(v)}</b></div> : null;
              return (
                <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>Resultado do atendimento</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}><span style={{ color: 'var(--muted)' }}>Receita do atendimento</span><b>{f4Money(dec.receita)}</b></div>
                  {linha('Insumos', dec.insumos)}
                  {linha('Medicação', dec.medicacao)}
                  {linha('Deslocamento', dec.deslocamento)}
                  {linha('Aluguel da clínica', dec.aluguel)}
                  {linha('Terceiros', dec.terceiros)}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, borderTop: '1px solid var(--line)', marginTop: 6, paddingTop: 6 }}><span>Resultado antes da taxa</span><b>{f4Money(dec.resultadoAntesTaxa)}</b></div>
                  {dec.taxa > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}><span style={{ color: 'var(--muted)' }}>Taxa de maquininha{dec.taxaReal ? '' : ' (prevista no fechamento)'}</span><b style={{ color: 'var(--red)' }}>{f4Money(dec.taxa)}</b></div>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, marginTop: 4 }}><span><b>Sobra do procedimento</b></span><b style={{ color: dec.sobraLiquida >= 0 ? 'var(--green)' : 'var(--red)' }}>{f4Money(dec.sobraLiquida)}</b></div>
                </div>
              );
            })()}
            <label className="vtf" style={{ width: '100%', marginBottom: 14 }}>
              <span className="vtf-label">Data do pagamento</span>
              <span className="vtf-inputwrap"><input className="vtf-input" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} /></span>
            </label>
            <label className="vtf" style={{ width: '100%', marginBottom: 14 }}>
              <span className="vtf-label">Conta que recebe</span>
              <span className="vtf-inputwrap"><select className="vtf-input" value={contaBaixa} onChange={(e) => setContaBaixa(e.target.value)}>{(window.vtContas4 ? window.vtContas4() : []).filter((c) => c.ativo !== false).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></span>
            </label>
            <label className="vtf" style={{ width: '100%', marginBottom: 12 }}>
              <span className="vtf-label">Parcelas (só vale p/ crédito parcelado — 10x = 12% de taxa)</span>
              <span className="vtf-inputwrap"><select className="vtf-input" value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n}x{window.vtPayFee ? (window.vtPayFee('credito_parc', n) ? ` · taxa ${window.vtPayFee('credito_parc', n)}%` : '') : ''}</option>)}</select></span>
            </label>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--muted)' }}>Escolha a forma de pagamento recebida:</p>
            <div className="fin-method-pick">
              {(window.vtPayCfg ? window.vtPayCfg().methods : [{ id: 'dinheiro', label: 'Dinheiro', icon: '💵' }, { id: 'pix', label: 'PIX', icon: '⚡' }]).map((m) => (
                <button key={m.id} className="fin-method-opt" onClick={() => doBaixa(m.id)}>
                  <span style={{ fontSize: 20 }}>{m.icon}</span> {m.label}{m.id === 'credito_parc' && window.vtPayFee ? <i style={{ fontStyle: 'normal', color: 'var(--faint)', fontSize: 11, display: 'block' }}>taxa {window.vtPayFee('credito_parc', parcelas)}% em {parcelas}x</i> : (m.fee > 0 ? <i style={{ fontStyle: 'normal', color: 'var(--faint)', fontSize: 11, display: 'block' }}>taxa {m.fee}%</i> : null)}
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

/* ============================================================
   FinancasModuleV4 — wrapper que extende o módulo existente
   ============================================================ */
function FinancasModuleV4() {
  const FinancasModule = window.FinancasModule;
  /* Rodada Financeiro Anual (Parte B): deep-link do alerta de
     dívidas do Dashboard — window.vtFinGoto = 'a_receber' abre o
     Financeiro direto na aba A Receber (consumido uma vez). */
  const [tab, setTab] = vtUseState(() => {
    const g = window.vtFinGoto; window.vtFinGoto = null;
    return g === 'a_receber' ? 'a_receber' : 'visao';
  });
  const [det, setDet] = vtUseState('dre');
  /* Rodada Financeiro Real (p35): o `fin` das abas de Detalhes
     (DRE, Contas e Cartões, Conciliação) NÃO é mais um estado
     congelado na montagem do módulo — era um useState lido uma
     única vez, então a baixa feita no A Receber na mesma sessão
     não aparecia na DRE ("Detalhes sem os valores verdadeiros").
     Agora é leitura FRESCA do store a cada render: trocar de aba
     (que é o que acontece depois de uma baixa) já mostra o dado
     atual, sem estado próprio para dessincronizar. */
  const fin = ((window.VtStore && window.VtStore.getData()) || {}).fin || { tx: [] };

  /* Item 4 — barra enxuta: 17 abas → 6.
     - "A Pagar" é a atual Contas a Pagar (ContasPagarV4), só o rótulo muda.
     - "Lançamentos" = Receitas + Despesas (LancamentosTab, vt-financeiro.jsx).
     - "Fluxo Previsto" virou alternância dentro do Fluxo de Caixa.
     - Precificação/Pagamentos/Comissões foram para Configurações.
     - "IA Financeira" virou cartões na Visão Geral.
     - O resto vive no menu "Detalhes ▾" (sub-barra, mesma classe fin-tabs). */
  const TABS = [
    { id: 'visao',        label: 'Visão Geral' },
    { id: 'fluxo',        label: 'Fluxo de Caixa' },
    { id: 'a_receber',    label: 'A Receber' },
    { id: 'contas_pagar', label: 'A Pagar' },
    { id: 'lancamentos',  label: 'Lançamentos' },
    { id: 'detalhes',     label: 'Detalhes ▾' },
  ];
  const DETALHES = [
    { id: 'dre',          label: 'DRE · Visão anual' },
    { id: 'conciliacao',  label: 'Conciliação' },
    { id: 'contas_banco', label: 'Contas e Cartões' },
    { id: 'projecoes',    label: 'Projeções' },
    { id: 'orcamentos',   label: 'Orçamentos' },
    { id: 'assinaturas',  label: 'Assinaturas' },
  ];
  const DET_IDS = DETALHES.map((d) => d.id);
  // Ids das 17 abas antigas que apontavam para o segundo nível.
  const LEGACY_DET = ['dre', 'conciliacao', 'contas_banco', 'projecoes', 'orcamentos', 'assinaturas'];
  // Navegação tolerante a estado antigo: qualquer id fora das 6 abas
  // cai para a Visão Geral; id de segundo nível abre Detalhes nele.
  const goTab = (id) => {
    if (DET_IDS.includes(id) || LEGACY_DET.includes(id)) { setDet(id); setTab('detalhes'); return; }
    if (id === 'fluxo_prev') { setTab('fluxo'); return; }
    if (id === 'receitas' || id === 'despesas') { setTab('lancamentos'); return; }
    setTab(TABS.some((t) => t.id === id) ? id : 'visao');
  };

  // Abas cujo conteúdo vive no FinancasModule original
  const OLD_TABS = ['visao', 'fluxo', 'lancamentos'];
  const OLD_DET = ['projecoes', 'orcamentos', 'assinaturas'];

  return (
    <div>
      <div className="vt-page-head">
        <h1>Financeiro</h1>
        <p>Gestão financeira completa da clínica</p>
      </div>

      {/* Único tab bar unificado — 6 abas */}
      <div className="fin-tabs">
        {TABS.map(t => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => goTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Sub-barra do menu "Detalhes ▾" */}
      {tab === 'detalhes' && (
        <div className="fin-tabs">
          {DETALHES.map(d => (
            <button key={d.id} className={det === d.id ? 'active' : ''} onClick={() => setDet(d.id)}>
              {d.label}
            </button>
          ))}
        </div>
      )}

      {/* Conteúdo das abas originais — hideTabs suprime o header/tabs interno */}
      {OLD_TABS.includes(tab) && <FinancasModule key={tab} hideTabs={true} initialTab={tab} />}
      {tab === 'detalhes' && OLD_DET.includes(det) && <FinancasModule key={'det-' + det} hideTabs={true} initialTab={det} />}

      {/* Conteúdo das abas novas v4 */}
      {tab === 'a_receber'    && <AReceberV4 key="ar" />}
      {tab === 'contas_pagar' && <ContasPagarV4 />}
      {tab === 'detalhes' && det === 'contas_banco' && <ContasCartoes fin={fin} />}
      {tab === 'detalhes' && det === 'conciliacao'  && <ConciliacaoCartoes fin={fin} />}
      {tab === 'detalhes' && det === 'dre'          && <DRECompetencia fin={fin} />}
    </div>
  );
}
