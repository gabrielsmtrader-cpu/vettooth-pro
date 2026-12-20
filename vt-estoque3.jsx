/* ============================================================
   VetTooth Pro — Estoque v3
   Situação automática · Análise · Compras · Inventário
   Outras Saídas · Fornecedores · Markup / Preço de venda
   ============================================================ */

/* ---------- helpers ---------- */
const stqMoney = (n) => window.vtMoney(n);
const stqToday = () => new Date().toISOString().slice(0, 10);
const stqFmt = (iso) => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
function stqUID() { return 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/* ---------- Unidades de uso (Rodada Unidades, 2026-12-11) ----------
   Semântica adotada: o saldo gravado (item.qty) é SEMPRE na unidade de
   uso (item.unit: un, mL, par...). O custo cadastrado (item.cost) é o
   da EMBALAGEM de compra; item.conteudo = quantas unidades de uso há
   em 1 embalagem (ex.: luva cx c/ 100 → conteudo 100, saldo 200 un ao
   entrar 2 cx). Custo por unidade de uso = custo ÷ conteúdo. Item
   legado sem conteudo: conteúdo 1 — nada muda. Entradas por embalagem:
   formulário do produto (campo Qtd. vira "embalagens" quando
   conteúdo > 1) e aba Compras convertem embalagens × conteúdo;
   Movimentações/Inventário/Outras Saídas operam na unidade de uso. */
const stqParseQty = (v) => (window.vtParseQty ? window.vtParseQty(v) : (Number(String(v == null ? '' : v).replace(',', '.')) || 0));
const stqMaskQty = (v) => (window.vtMaskQty ? window.vtMaskQty(v) : v);
const stqConteudo = (item) => (window.vtConteudo ? window.vtConteudo(item) : 1);
const stqUnitCost = (item) => { const c = window.PR ? window.PR.parseMoney(item.cost) : 0; return c / stqConteudo(item); };
const stqRound3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
const stqFmtQty = (n) => String(stqRound3(n)).replace('.', ',');
function stqDaysAgo(iso) {
  if (!iso) return 9999;
  const d = new Date(iso + 'T00:00:00'); const now = new Date(); now.setHours(0,0,0,0);
  return Math.round((now - d) / 86400000);
}
function stqExpDaysLeft(exp) {
  if (!exp) return null;
  let iso = exp;
  const m = exp.match(/^(\d{2})\/(\d{4})$/);
  if (m) iso = `${m[2]}-${m[1]}-01`;
  const d = new Date(iso + 'T00:00:00'); const now = new Date(); now.setHours(0,0,0,0);
  return Math.round((d - now) / 86400000);
}

/* Situação automática (estilo Simples Vet) */
function stqSituacao(item, moves) {
  if (stqIsDespesa(item)) return 'Despesa';
  if (stqSoCusto(item)) return 'Só custo';
  const qty = Number(item.qty) || 0;
  const min = Number(item.min) || 0;
  const max = Number(item.max) || 0;
  // Verificar se é "novo" (cadastrado há menos de 30 dias)
  if (item.createdAt && stqDaysAgo(item.createdAt) < 30) return 'Novo';
  // Verificar última saída (parado = sem saídas em 90+ dias)
  const saidas = (moves || []).filter(m => m.itemId === item.id && m.tipo === 'Saída');
  const lastSaida = saidas.length ? saidas.reduce((a, b) => (a.isoDate || '') > (b.isoDate || '') ? a : b) : null;
  const diasSemSaida = lastSaida ? stqDaysAgo(lastSaida.isoDate) : (item.createdAt ? stqDaysAgo(item.createdAt) : 9999);
  if (qty <= min) return 'Repor';
  if (max > 0 && qty > max) return 'Excesso';
  if (diasSemSaida >= 90 && qty > 0) return 'Parado';
  return 'Adequado';
}

const STQ_SIT_STYLE = {
  Adequado: { color: 'var(--green)', bg: 'var(--green-t)' },
  Repor:    { color: 'var(--red)',   bg: 'var(--red-t)' },
  Excesso:  { color: 'var(--amber)', bg: 'var(--amber-t)' },
  Parado:   { color: 'var(--muted)', bg: '#eef1f5' },
  Novo:     { color: '#8b5cf6',      bg: '#ede9fe' },
  Despesa:  { color: 'var(--muted)', bg: '#eef1f5' },
  'Só custo': { color: 'var(--teal-d)', bg: 'var(--teal-t)' },
};

/* Tipo de item (P1-7): 'Produto' | 'Serviço' | 'Despesa'. Itens legados
   sem tipo são 'Produto', exceto despesa conhecida pelo nome
   (ex.: 'Aluguel consultório'), migrada para 'Despesa' sem apagar a
   linha. Itens Despesa NÃO entram em alertas, contagens nem no valor
   total de estoque — despesa vai para Finanças › Contas a Pagar. */
function stqTipo(item) {
  if (item.tipo) return item.tipo;
  if (/aluguel/i.test(item.name || '')) return 'Despesa';
  return 'Produto';
}
const stqIsDespesa = (item) => stqTipo(item) === 'Despesa';

/* ---------- Itens só de custo (Rodada Estoque — Itens só de Custo) ----------
   Item com `soCusto: true` NÃO é estoque físico: é custo por uso
   (papelaria, estacionamento, broca amortizada...). Ele continua
   compondo o custo dos kits e das baixas pelo custo por uso, mas:
   - fica FORA do valor total e das contagens/alertas do estoque;
   - o saldo NÃO é controlado: a baixa registra custo e movimento
     sem debitar quantidade, e a lista mostra o custo por uso em
     vez de um saldo (que era fictício: 9999 un nominais inflavam o
     valor total para ~R$ 667 mil, sendo o real ~R$ 2.276,77).
   Migração: os 9 itens criados na reconstrução do catálogo
   (2026-12-11) são marcados por NOME EXATO, só onde a propriedade
   ainda é undefined — idempotente e reversível (se o usuário
   desmarcar a chave no formulário, soCusto:false fica gravado e a
   migração não remarca). Persistida no próximo save de inventário,
   como a migração de tipo P1-7. */
const STQ_SOCUSTO_NOMES = [
  'Papelaria — procedimento', 'Papelaria — consulta', 'Limpeza de equipamentos',
  'Higiene do paciente', 'Álcool', 'Periovet', 'Broca — uso amortizado',
  'Estacionamento — consulta', 'Consultório — retorno',
];
const stqSoCusto = (item) => !!(item && item.soCusto);
function stqMigraSoCusto(lista) {
  return (lista || []).map((i) => (
    i && i.soCusto === undefined && STQ_SOCUSTO_NOMES.indexOf(i.name) >= 0
      ? { ...i, soCusto: true }
      : i
  ));
}

/* ---------- Fornecedor helpers ---------- */
window.vtFornecedores = function() {
  const d = window.VtStore && window.VtStore.getData();
  return (d && d.fornecedores) || [];
};
window.vtSaveFornecedores = function(list) {
  if (window.VtStore) window.VtStore.setData({ fornecedores: list });
};

/* ---------- Compras helpers ---------- */
window.vtCompras = function() {
  const d = window.VtStore && window.VtStore.getData();
  return (d && d.compras) || [];
};
window.vtSaveCompras = function(list) {
  if (window.VtStore) window.VtStore.setData({ compras: list });
};

/* ============================================================
   Modal: Cadastro / Edição de Produto
   ============================================================ */
function EstoqueProdutoModal({ data, fornecedores, onClose, onSave }) {
  const blank = {
    tipo: 'Produto', soCusto: false,
    categoria: 'Medicamento', name: '', barcode: '', grupo: '', marca: '',
    lot: '', exp: '', supplier: '', supplierName: '',
    qty: 0, min: 0, max: 0, unit: 'fr', conteudo: '', unidConteudo: 'mL', embalagem: '',
    cost: '', markup: '', preco_venda: '', area: '',
    obs: '', createdAt: stqToday(),
  };
  const [f, setF] = vtUseState({ ...blank, ...data });
  const s = (k) => (v) => setF(p => ({ ...p, [k]: v }));
  /* Qtd. do formulário: texto livre (decimal pt-BR). Com conteúdo > 1 o
     campo é em EMBALAGENS e o saldo gravado é embalagens × conteúdo
     (unidade de uso); sem conteúdo, é a própria unidade de uso. */
  const cont = stqParseQty(f.conteudo) > 0 ? stqParseQty(f.conteudo) : 1;
  const [qtyTxt, setQtyTxt] = vtUseState(() => {
    const c0 = stqConteudo(data || {});
    const q0 = Number((data || {}).qty) || 0;
    return stqFmtQty(c0 > 1 ? q0 / c0 : q0);
  });

  // Auto-calcular preço de venda quando custo ou markup mudar
  const recalcPreco = (cost, markup) => {
    const c = window.PR ? window.PR.parseMoney(cost) : Number(String(cost).replace(/[^\d,]/g,'').replace(',','.')) || 0;
    const m = Number(String(markup).replace(',','.')) || 0;
    if (c > 0 && m > 0) return stqMoney(c * (1 + m / 100));
    return '';
  };

  const setCost = (v) => {
    const masked = window.maskMoney ? window.maskMoney(v) : v;
    setF(p => ({ ...p, cost: masked, preco_venda: recalcPreco(masked, p.markup) }));
  };
  const setMarkup = (v) => {
    const clean = v.replace(/[^\d.,]/g,'');
    setF(p => ({ ...p, markup: clean, preco_venda: recalcPreco(p.cost, clean) }));
  };

  /* Rodada Varredura (p25): categorias/unidades vêm da FONTE ÚNICA
     compartilhada com Configurações › Estoque (window.vtEstoqueListas,
     em vt-modules.jsx) — antes eram listas fixas locais, divergentes das
     da configuração item a item. Os arrays abaixo são só o fallback para
     o caso (teórico) de o helper não estar carregado. Valor já gravado
     fora da lista (legado) entra como opção extra p/ não ser perdido. */
  const stqListas = (window.vtEstoqueListas ? window.vtEstoqueListas() : null) || { categorias: ['Insumo', 'Medicamento', 'Vacina', 'Material Cirúrgico', 'Produto Odontológico', 'Ração / Dieta'], unidades: ['fr', 'cx', 'amp', 'un', 'kg', 'g', 'L', 'mL', 'dose', 'rolo', 'par', 'pc'] };
  const CATS = stqListas.categorias.includes(f.categoria) || !f.categoria ? stqListas.categorias : [...stqListas.categorias, f.categoria];
  const UNITS = stqListas.unidades.includes(f.unit) || !f.unit ? stqListas.unidades : [...stqListas.unidades, f.unit];
  const AREAS = ['', 'Odontologia', 'Cirurgia', 'Diagnóstico', 'Internação', 'Vacinação', 'Geral'];

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      {/* Rodada 2, item 11 (correção mínima): largura fluida — nunca
          maior que a janela; altura limitada à viewport com rolagem
          interna, p/ os botões de ação não ficarem fora da tela. */}
      <div className="fin-modal" style={{ width: '100%', maxWidth: 'min(580px, 100vw)', boxSizing: 'border-box', maxHeight: '100dvh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 18 }}>{data.id ? 'Editar produto' : 'Novo produto'}</h3>

        <div className="vt-form-sec">Identificação</div>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '28%' }}>
            <span className="vtf-label">Categoria</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.categoria} onChange={e => s('categoria')(e.target.value)}>
                {CATS.map(c => <option key={c}>{c}</option>)}
              </select>
            </span>
          </label>
          <label className="vtf" style={{ width: '20%' }}>
            <span className="vtf-label">Tipo</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.tipo || 'Produto'} onChange={e => s('tipo')(e.target.value)}>
                {['Produto', 'Serviço', 'Despesa'].map(t => <option key={t}>{t}</option>)}
              </select>
            </span>
          </label>
          <VtField label="Nome do produto *" value={f.name} onChange={s('name')} width="48%" limit={80} />
        </div>
        <div className="vt-form-row">
          <VtField label="Código de barras / SKU" value={f.barcode} onChange={s('barcode')} width="32%" placeholder="EAN-13 / interno" limit={30} />
          <VtField label="Grupo / Tipo" value={f.grupo} onChange={s('grupo')} width="32%" placeholder="Ex.: Anestésico" limit={40} />
          <VtField label="Marca" value={f.marca} onChange={s('marca')} width="32%" placeholder="Ex.: Zoetis" limit={40} />
        </div>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '36%' }}>
            <span className="vtf-label">Área de uso</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.area} onChange={e => s('area')(e.target.value)}>
                {AREAS.map(a => <option key={a} value={a}>{a || 'Todas'}</option>)}
              </select>
            </span>
          </label>
          <label className="vtf" style={{ width: '32%' }}>
            <span className="vtf-label">Fornecedor</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.supplier} onChange={e => s('supplier')(e.target.value)}>
                <option value="">Selecione...</option>
                {fornecedores.map(fo => <option key={fo.id} value={fo.id}>{fo.name}</option>)}
              </select>
            </span>
          </label>
          <VtField label="Validade (MM/AAAA)" value={f.exp} onChange={s('exp')} placeholder="Ex.: 12/2026" width="28%" limit={7} />
        </div>

        <div className="vt-form-sec" style={{ marginTop: 10 }}>Custo e preço</div>
        <div className="vt-form-row">
          <VtField label="Custo de aquisição" value={f.cost} onChange={setCost} width="28%" placeholder="R$ 0,00" />
          <VtField label="Markup %" value={f.markup} onChange={setMarkup} width="22%" placeholder="Ex.: 150" />
          <div style={{ width: '28%' }}>
            <div className="vtf-label" style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 6 }}>Preço de venda</div>
            <div style={{ background: 'var(--green-t)', color: 'var(--green)', border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', fontWeight: 800, fontSize: 14 }}>
              {f.preco_venda || '—'}
            </div>
          </div>
          <label className="vtf" style={{ width: '18%' }}>
            <span className="vtf-label">Unid.</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.unit} onChange={e => s('unit')(e.target.value)}>
                {UNITS.map(u => <option key={u}>{u}</option>)}
              </select>
            </span>
          </label>
        </div>

        <div className="vt-form-row" style={{ marginTop: 10 }}>
          <label className="vtf" style={{ width: '28%' }}>
            <span className="vtf-label">Embalagem de compra</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.embalagem || ''} onChange={e => s('embalagem')(e.target.value)}>
                <option value="">— (já é unidade de uso)</option>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </span>
          </label>
          <VtField label={`Conteúdo por embalagem (em ${f.unit})`} value={String(f.conteudo == null ? '' : f.conteudo)} onChange={v => s('conteudo')(stqMaskQty(v))} width="30%" placeholder="Ex.: 100 un · 10 mL" />
          <div style={{ width: '38%', fontSize: 12, color: 'var(--muted)', alignSelf: 'center' }}>
            {cont > 1
              ? <>Custo por {f.unit}: <b>{stqMoney(stqUnitCost({ cost: f.cost, conteudo: f.conteudo }))}</b> — saldo, kits e alertas usam a unidade de uso ({f.unit}).</>
              : 'Vazio ou 1: o custo cadastrado já é por unidade de uso.'}
          </div>
        </div>

        <div className="vt-form-sec" style={{ marginTop: 10 }}>Estoque</div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 600, margin: '2px 0 10px', cursor: 'pointer' }}>
          <input type="checkbox" checked={!!f.soCusto} onChange={e => s('soCusto')(e.target.checked)} />
          Item só de custo — não controlar saldo
        </label>
        {f.soCusto && (
          <p style={{ fontSize: 12.5, color: 'var(--teal-d)', margin: '0 0 10px' }}>
            Item só de custo: não é estoque físico. Fica fora do valor total, das contagens e dos alertas do estoque; o custo por uso continua entrando no custo dos kits e das baixas normalmente, sem depender de saldo.
          </p>
        )}
        <div className="vt-form-row">
          <VtField label="Lote" value={f.lot} onChange={s('lot')} width="28%" limit={30} />
          {!f.soCusto && <VtField label={cont > 1 ? `Qtd. (em ${f.embalagem || 'embalagens'})` : 'Qtd. em estoque'} value={qtyTxt} onChange={v => setQtyTxt(stqMaskQty(v))} width="22%" />}
          {!f.soCusto && <VtField label={`Estoque mínimo (${f.unit})`} value={String(f.min)} onChange={v => s('min')(stqMaskQty(v))} width="22%" />}
          {!f.soCusto && <VtField label={`Estoque máximo (${f.unit})`} value={String(f.max || '')} onChange={v => s('max')(stqMaskQty(v))} placeholder="0 = sem limite" width="24%" />}
        </div>
        {cont > 1 && !f.soCusto && (
          <p style={{ fontSize: 12.5, color: 'var(--teal-d)', marginTop: 2 }}>
            Saldo que será gravado: <b>{stqFmtQty(stqParseQty(qtyTxt) * cont)} {f.unit}</b> ({qtyTxt || '0'} {f.embalagem || 'emb.'} × {stqFmtQty(cont)} {f.unit})
          </p>
        )}

        <div className="fin-modal-actions" style={{ marginTop: 16 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => {
            if (!f.name || !f.name.trim()) { window.vtToast && window.vtToast('Informe o nome do produto.', 'err'); return; }
            if ((f.tipo || 'Produto') === 'Despesa' && !data.id) { window.vtToast && window.vtToast('Despesa não entra no estoque — lance em Finanças › Contas a Pagar.', 'err'); return; }
            onSave({ ...f, tipo: f.tipo || 'Produto', qty: stqRound3(stqParseQty(qtyTxt) * cont), min: stqParseQty(f.min), max: stqParseQty(f.max), conteudo: stqParseQty(f.conteudo) > 0 ? stqParseQty(f.conteudo) : '' });
          }}>Salvar produto</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Modal: Compra (entrada de NF)
   ============================================================ */
function CompraModal({ inv, fornecedores, onClose, onSave }) {
  const [f, setF] = vtUseState({
    data: stqToday(), fornecedor: '', nf: '', valorTotal: '', vencimento: '',
    itens: [{ itemId: '', qty: '', custo: '' }],
  });
  const s = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const addItem = () => setF(p => ({ ...p, itens: [...p.itens, { itemId: '', qty: '', custo: '' }] }));
  const setItem = (idx, k, v) => setF(p => { const itens = [...p.itens]; itens[idx] = { ...itens[idx], [k]: v }; return { ...p, itens }; });
  const removeItem = (idx) => setF(p => ({ ...p, itens: p.itens.filter((_, i) => i !== idx) }));

  const total = f.itens.reduce((s, it) => {
    const c = window.PR ? window.PR.parseMoney(it.custo) : Number(String(it.custo || '').replace(/[^\d,]/g,'').replace(',','.')) || 0;
    return s + (c * stqParseQty(it.qty));
  }, 0);

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 620, maxHeight: '92vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <h3>Registrar compra</h3>
        <div className="vt-form-row">
          <VtField label="Data de entrada" value={f.data} onChange={s('data')} type="date" width="28%" />
          <label className="vtf" style={{ width: '38%' }}>
            <span className="vtf-label">Fornecedor</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.fornecedor} onChange={e => s('fornecedor')(e.target.value)}>
                <option value="">Selecione...</option>
                {fornecedores.map(fo => <option key={fo.id} value={fo.id}>{fo.name}</option>)}
              </select>
            </span>
          </label>
          <VtField label="N.º da NF" value={f.nf} onChange={s('nf')} width="30%" placeholder="Ex.: 10234" limit={20} />
        </div>
        <div className="vt-form-row">
          {/* Rodada Bloco 2 (p68): vencimento da conta a pagar que a
              compra gera no Financeiro (opcional — sem ele, a conta
              vence na data de entrada). */}
          <VtField label="Vencimento da conta (opcional)" value={f.vencimento} onChange={s('vencimento')} type="date" width="28%" />
          <span style={{ fontSize: 12, color: 'var(--muted)', alignSelf: 'flex-end', paddingBottom: 6 }}>A compra gera a conta em Finanças › A Pagar.</span>
        </div>

        <div className="vt-form-sec" style={{ marginTop: 10 }}>Itens comprados</div>
        {f.itens.map((it, idx) => (
          <div key={idx} className="vt-form-row" style={{ alignItems: 'flex-end' }}>
            <label className="vtf" style={{ width: '44%' }}>
              <span className="vtf-label">Produto</span>
              <span className="vtf-inputwrap">
                <select className="vtf-input" value={it.itemId} onChange={e => setItem(idx, 'itemId', e.target.value)}>
                  <option value="">Selecione...</option>
                  {inv.filter(i => !stqSoCusto(i)).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </span>
            </label>
            <VtField label={(() => { const p = inv.find(x => x.id === it.itemId); return p && stqConteudo(p) > 1 ? `Qtd. (${p.embalagem || 'emb.'})` : 'Qtd.'; })()} value={it.qty} onChange={v => setItem(idx, 'qty', stqMaskQty(v))} width="18%" />
            <VtField label="Custo unit." value={it.custo} onChange={v => setItem(idx, 'custo', window.maskMoney ? window.maskMoney(v) : v)} width="24%" placeholder="R$ 0,00" />
            {(() => { const p = inv.find(x => x.id === it.itemId); const c = p ? stqConteudo(p) : 1; return c > 1 ? <span style={{ fontSize: 12, color: 'var(--teal-d)', marginBottom: 4 }}>= {stqFmtQty(stqParseQty(it.qty) * c)} {p.unit}</span> : null; })()}
            {f.itens.length > 1 && <button style={{ marginBottom: 2, color: 'var(--red)', fontSize: 18, padding: '0 4px' }} onClick={() => removeItem(idx)}>✕</button>}
          </div>
        ))}
        <button className="vt-btn-ghost" style={{ marginBottom: 12 }} onClick={addItem}>+ Adicionar item</button>

        <div style={{ background: 'var(--teal-t)', borderRadius: 10, padding: '10px 14px', fontWeight: 700, color: 'var(--teal-d)', marginBottom: 16 }}>
          Total calculado: {stqMoney(total)}
        </div>

        <div className="fin-modal-actions">
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => {
            const valid = f.itens.some(it => it.itemId && stqParseQty(it.qty) > 0);
            if (!valid) { window.vtToast && window.vtToast('Adicione pelo menos um item com quantidade.', 'err'); return; }
            onSave({ ...f, totalCalc: total });
          }}>Registrar compra</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Modal: Inventário (contagem física)
   ============================================================ */
function InventarioModal({ inv, onClose, onSave }) {
  const team = (window.vtTeam && window.vtTeam()) || [];
  const [resp, setResp] = vtUseState(window.vtCurrentVet ? window.vtCurrentVet() : ((team[0] || {}).name || ''));
  const [contagens, setContagens] = vtUseState(() => inv.filter(i => !stqSoCusto(i)).map(i => ({ id: i.id, name: i.name, sist: Number(i.qty) || 0, fisico: '' })));

  const setFisico = (id, v) => setContagens(c => c.map(x => x.id === id ? { ...x, fisico: v } : x));
  const divergentes = contagens.filter(c => c.fisico !== '' && stqParseQty(c.fisico) !== c.sist);

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 600, maxHeight: '92vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <h3>Inventário físico</h3>
        <label className="vtf" style={{ marginBottom: 14, display: 'block' }}>
          <span className="vtf-label">Responsável pelo inventário</span>
          <span className="vtf-inputwrap">
            <select className="vtf-input" style={{ maxWidth: 260 }} value={resp} onChange={e => setResp(e.target.value)}>
              {team.map(m => <option key={m.id}>{m.name}</option>)}
              {(!team.some(m => m.name === resp) && resp) && <option>{resp}</option>}
            </select>
          </span>
        </label>

        <div style={{ background: 'var(--amber-t)', borderRadius: 10, padding: '8px 14px', fontSize: 13, color: 'var(--amber)', marginBottom: 12 }}>
          Preencha a quantidade física encontrada. Deixe em branco para não alterar o item.
        </div>

        <div className="vt-table" style={{ marginBottom: 12 }}>
          <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '1fr 90px 110px 80px', gap: 8, padding: '8px 12px' }}>
            <span>Produto</span><span>Sistema</span><span>Físico</span><span>Dif.</span>
          </div>
          {contagens.map(c => {
            const dif = c.fisico !== '' ? stqParseQty(c.fisico) - c.sist : null;
            return (
              <div key={c.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '1fr 90px 110px 80px', gap: 8, padding: '8px 12px', alignItems: 'center', borderBottom: '1px solid var(--line-2)', background: dif !== null && dif !== 0 ? (dif < 0 ? 'var(--red-t)' : 'var(--green-t)') : 'transparent' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</span>
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>{c.sist}</span>
                <span>
                  <input style={{ width: 80, padding: '5px 8px', border: '1px solid var(--line)', borderRadius: 7, fontFamily: 'inherit', fontSize: 13 }}
                    placeholder="—" value={c.fisico} onChange={e => setFisico(c.id, stqMaskQty(e.target.value))} />
                </span>
                <span style={{ fontWeight: 700, color: dif === null ? 'var(--faint)' : dif > 0 ? 'var(--green)' : dif < 0 ? 'var(--red)' : 'var(--muted)', fontSize: 13 }}>
                  {dif === null ? '—' : dif > 0 ? `+${dif}` : String(dif)}
                </span>
              </div>
            );
          })}
        </div>

        {divergentes.length > 0 && (
          <div style={{ background: 'var(--amber-t)', borderRadius: 10, padding: '10px 14px', fontSize: 13, color: 'var(--amber)', marginBottom: 12 }}>
            <b>{divergentes.length}</b> item(ns) com divergência · Sistema será ajustado automaticamente.
          </div>
        )}

        <div className="fin-modal-actions">
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => {
            const ajustes = contagens.filter(c => c.fisico !== '');
            if (!ajustes.length) { window.vtToast && window.vtToast('Nenhuma contagem inserida.', 'err'); return; }
            onSave({ resp, contagens: ajustes, data: stqToday() });
          }}>Confirmar inventário ({divergentes.length} dif.)</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Modal: Outra Saída
   ============================================================ */
function OutraSaidaModal({ inv, onClose, onSave }) {
  const [f, setF] = vtUseState({ itemId: '', qty: '', motivo: 'Uso interno', obs: '', data: stqToday() });
  const s = k => v => setF(p => ({ ...p, [k]: v }));
  const MOTIVOS = ['Uso interno', 'Perda / Avaria', 'Vencimento', 'Doação', 'Devolução', 'Outro'];
  const item = inv.find(i => i.id === f.itemId);

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 460 }} onClick={e => e.stopPropagation()}>
        <h3>Outra saída de estoque</h3>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '55%' }}>
            <span className="vtf-label">Produto</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.itemId} onChange={e => s('itemId')(e.target.value)}>
                <option value="">Selecione...</option>
                {inv.filter(i => !stqSoCusto(i)).map(i => <option key={i.id} value={i.id}>{i.name} ({Number(i.qty)||0})</option>)}
              </select>
            </span>
          </label>
          <VtField label="Quantidade" value={f.qty} onChange={v => s('qty')(stqMaskQty(v))} width="22%" />
          <VtField label="Data" value={f.data} onChange={s('data')} type="date" width="20%" />
        </div>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '48%' }}>
            <span className="vtf-label">Motivo</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={f.motivo} onChange={e => s('motivo')(e.target.value)}>
                {MOTIVOS.map(m => <option key={m}>{m}</option>)}
              </select>
            </span>
          </label>
          <VtField label="Observação" value={f.obs} onChange={s('obs')} width="48%" placeholder="Opcional" />
        </div>
        {item && <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Estoque atual: <b>{stqFmtQty(item.qty)} {item.unit}</b> → após saída: <b style={{ color: stqParseQty(f.qty) > (Number(item.qty)||0) ? 'var(--red)' : 'var(--green)' }}>{stqFmtQty(Math.max(0,(Number(item.qty)||0) - stqParseQty(f.qty)))} {item.unit}</b></p>}
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => {
            if (!f.itemId || !f.qty) { window.vtToast && window.vtToast('Informe o produto e a quantidade.', 'err'); return; }
            onSave(f);
          }}>Registrar saída</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Modal: Fornecedor
   ============================================================ */
function FornecedorModal({ data, onClose, onSave }) {
  const blank = { name: '', cnpj: '', contato: '', email: '', telefone: '', cidade: '', obs: '' };
  const [f, setF] = vtUseState({ ...blank, ...data });
  const s = k => v => setF(p => ({ ...p, [k]: v }));
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 500 }} onClick={e => e.stopPropagation()}>
        <h3>{data.id ? 'Editar fornecedor' : 'Novo fornecedor'}</h3>
        <div className="vt-form-row">
          <VtField label="Nome / Razão social *" value={f.name} onChange={s('name')} width="62%" limit={120} />
          <VtField label="CNPJ" value={f.cnpj} onChange={(v) => s('cnpj')(window.maskDoc ? window.maskDoc(v) : v)} width="34%" placeholder="00.000.000/0001-00" />
        </div>
        <div className="vt-form-row">
          <VtField label="Contato" value={f.contato} onChange={s('contato')} width="46%" placeholder="Nome do representante" limit={80} />
          <VtField label="Telefone / WhatsApp" value={f.telefone} onChange={(v) => s('telefone')(window.maskPhone ? window.maskPhone(v) : v)} width="50%" />
        </div>
        <div className="vt-form-row">
          <VtEmailField label="E-mail" value={f.email} onChange={s('email')} width="58%" />
          <VtField label="Cidade / Estado" value={f.cidade} onChange={s('cidade')} width="38%" limit={60} />
        </div>
        <label className="vtf"><span className="vtf-label">Observações</span><span className="vtf-inputwrap"><textarea className="vtf-input" style={{ minHeight: 52 }} value={f.obs} onChange={e => s('obs')(e.target.value)} /></span></label>
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => {
            if (!f.name.trim()) { window.vtToast && window.vtToast('Informe o nome do fornecedor.', 'err'); return; }
            onSave({ ...f, name: f.name.trim() });
          }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Modal: Movimentação (entrada/saída/ajuste)
   ============================================================ */
function MovModalV3({ item, tipo, onClose, onSave }) {
  const team = (window.vtTeam && window.vtTeam()) || [];
  const [amount, setAmount] = vtUseState(tipo === 'Ajuste' ? String(item.qty || 0) : '');
  const [resp, setResp] = vtUseState(window.vtCurrentVet ? window.vtCurrentVet() : ((team[0] || {}).name || ''));
  const [obs, setObs] = vtUseState('');
  const cur = Number(item.qty) || 0;
  const amt = stqParseQty(amount);
  const novo = tipo === 'Entrada' ? cur + amt : tipo === 'Saída' ? Math.max(0, cur - amt) : amt;
  const tone = tipo === 'Entrada' ? 'var(--green)' : tipo === 'Saída' ? 'var(--red)' : 'var(--navy)';
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 440 }} onClick={e => e.stopPropagation()}>
        <h3 style={{ color: tone }}>{tipo} de estoque</h3>
        <p style={{ marginBottom: 14, fontSize: 13 }}>{item.name} · estoque atual <b>{stqFmtQty(cur)} {item.unit}</b></p>
        <div className="vt-form-row">
          <VtField label={tipo === 'Ajuste' ? 'Nova quantidade' : 'Quantidade'} value={amount} onChange={v => setAmount(stqMaskQty(v))} placeholder="0" width="46%" />
          <label className="vtf" style={{ width: '50%' }}>
            <span className="vtf-label">Responsável</span>
            <span className="vtf-inputwrap">
              <select className="vtf-input" value={resp} onChange={e => setResp(e.target.value)}>
                {team.map(m => <option key={m.id}>{m.name}</option>)}
                {(!team.some(m => m.name === resp) && resp) && <option>{resp}</option>}
              </select>
            </span>
          </label>
        </div>
        <label className="vtf"><span className="vtf-label">Observação (opcional)</span><span className="vtf-inputwrap"><input className="vtf-input" value={obs} onChange={e => setObs(e.target.value)} placeholder={tipo === 'Saída' ? 'Ex.: uso em cirurgia' : 'Ex.: compra NF 1234'} /></span></label>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>Estoque após {tipo.toLowerCase()}: <b style={{ color: tone }}>{stqFmtQty(novo)} {item.unit}</b></p>
        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={() => onSave(item, tipo, amount, resp, obs)}>Confirmar</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   EstoqueModule3 — componente principal
   ============================================================ */
function EstoqueModule3() {
  const [inv, setInv] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    // Migração P1-7: itens legados ganham tipo ('Produto' por padrão;
    // 'Aluguel consultório' e afins viram 'Despesa', sem apagar a linha).
    // O tipo é persistido no próximo save de inventário.
    // Migração Itens só de Custo: os 9 itens de custo por uso ganham
    // soCusto:true por nome exato (stqMigraSoCusto), persistido junto.
    return stqMigraSoCusto(((d && d.inventory) || []).map((i) => ({ ...i, tipo: stqTipo(i) })));
  });
  const [moves, setMoves] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.inventoryMoves) || [];
  });
  const [compras, setCompras] = vtUseState(() => window.vtCompras());
  const [fornecedores, setFornecedores] = vtUseState(() => window.vtFornecedores());
  const [inventarios, setInventarios] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.inventarios) || [];
  });
  const [outrasSaidas, setOutrasSaidas] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.outrasSaidas) || [];
  });

  const [tab, setTab] = vtUseState('produtos');
  const [filtroSit, setFiltroSit] = vtUseState('Todos');
  const [busca, setBusca] = vtUseState('');
  const [modal, setModal] = vtUseState(null);       // produto
  const [moveModal, setMoveModal] = vtUseState(null);
  const [compraModal, setCompraModal] = vtUseState(false);
  const [invModal, setInvModal] = vtUseState(false);
  const [saidaModal, setSaidaModal] = vtUseState(false);
  const [fornModal, setFornModal] = vtUseState(null);

  /* persistência */
  const saveInv = (next) => { setInv(next); if (window.VtStore) window.VtStore.setData({ inventory: next }); };
  const saveMoves = (next) => { setMoves(next); if (window.VtStore) window.VtStore.setData({ inventoryMoves: next }); };
  const saveCompras = (next) => { setCompras(next); window.vtSaveCompras(next); };
  const saveForn = (next) => { setFornecedores(next); window.vtSaveFornecedores(next); };
  const saveInventarios = (next) => { setInventarios(next); if (window.VtStore) window.VtStore.setData({ inventarios: next }); };
  const saveOutras = (next) => { setOutrasSaidas(next); if (window.VtStore) window.VtStore.setData({ outrasSaidas: next }); };

  /* situação de cada item */
  const sit = (item) => stqSituacao(item, moves);

  /* análise geral */
  // Itens Despesa fora das contagens e do valor total de estoque (P1-7).
  // Itens só de custo (soCusto) também ficam fora: não são estoque físico.
  const counts = { Todos: inv.filter((i) => !stqIsDespesa(i) && !stqSoCusto(i)).length, Repor: 0, Excesso: 0, Parado: 0, Adequado: 0, Novo: 0 };
  inv.forEach(i => { const s = sit(i); if (counts[s] !== undefined) counts[s]++; });
  const totalValue = inv.filter((i) => !stqIsDespesa(i) && !stqSoCusto(i)).reduce((s, i) => {
    return s + stqUnitCost(i) * (Number(i.qty) || 0);
  }, 0);

  /* filtros */
  const list = inv.filter(i => {
    if (filtroSit !== 'Todos' && sit(i) !== filtroSit) return false;
    if (busca && !i.name.toLowerCase().includes(busca.toLowerCase()) && !(i.barcode || '').includes(busca)) return false;
    return true;
  });

  /* expiração */
  const expAlert = inv.filter(i => { const d = stqExpDaysLeft(i.exp); return !stqIsDespesa(i) && !stqSoCusto(i) && d !== null && d <= 60 && d >= 0; });
  const expVenc  = inv.filter(i => { const d = stqExpDaysLeft(i.exp); return !stqIsDespesa(i) && !stqSoCusto(i) && d !== null && d < 0; });

  /* salvar produto */
  const saveProduto = (f) => {
    // Defesa em profundidade: novo item Despesa não entra no estoque.
    if ((f.tipo || 'Produto') === 'Despesa' && !f.id) { window.vtToast && window.vtToast('Despesa não entra no estoque — lance em Finanças › Contas a Pagar.', 'err'); return; }
    const item = { ...f, tipo: f.tipo || 'Produto', qty: stqParseQty(f.qty), min: stqParseQty(f.min), max: stqParseQty(f.max) };
    if (f.id) saveInv(inv.map(x => x.id === f.id ? item : x));
    else saveInv([{ ...item, id: stqUID(), createdAt: stqToday() }, ...inv]);
    setModal(null);
    window.vtToast && window.vtToast(`"${item.name}" salvo.`, 'ok');
  };

  /* movimentação */
  const applyMove = (item, tipo, amount, resp, obs) => {
    const amt = stqParseQty(amount);
    if (amt <= 0) { window.vtToast && window.vtToast('Informe uma quantidade válida.', 'err'); return; }
    let q = Number(item.qty) || 0, delta = 0;
    if (tipo === 'Entrada') { delta = amt; q += amt; }
    else if (tipo === 'Saída') { delta = -Math.min(amt, q); q = Math.max(0, q - amt); }
    else { delta = amt - q; q = amt; }
    saveInv(inv.map(x => x.id === item.id ? { ...x, qty: q } : x));
    const now = new Date();
    const mv = {
      id: stqUID(), ts: now.getTime(), isoDate: stqToday(),
      date: now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      itemId: item.id, itemName: item.name, unit: item.unit,
      tipo, qty: amt, delta, responsavel: resp || 'Equipe', obs: obs || '',
    };
    saveMoves([mv, ...moves]);
    setMoveModal(null);
    window.vtToast && window.vtToast(`${tipo} registrada: ${item.name} (${delta > 0 ? '+' : ''}${stqFmtQty(delta)} ${item.unit}).`, 'ok');
  };

  /* registrar compra */
  const registrarCompra = (f) => {
    const c = { ...f, id: stqUID(), criadoEm: stqToday() };
    saveCompras([c, ...compras]);
    /* Rodada Bloco 2 (p68): os movimentos da compra carimbam a DATA
       DE ENTRADA do formulário (f.data), não o dia do registro —
       compra lançada hoje com entrada na semana passada entra na
       semana passada (criadoEm continua sendo o dia do registro).
       Sem data válida no formulário, cai para hoje. */
    const dataEntrada = /^\d{4}-\d{2}-\d{2}$/.test(f.data || '') ? f.data : stqToday();
    const dataEntradaBR = dataEntrada.split('-').reverse().join('/');
    // dar entrada em estoque para cada item
    const novoInv = [...inv];
    const novosMoves = [];
    f.itens.forEach(it => {
      if (!it.itemId || !stqParseQty(it.qty)) return;
      const idx = novoInv.findIndex(x => x.id === it.itemId);
      if (idx >= 0) {
        /* Compra é em EMBALAGENS: entra no saldo convertida p/ a
           unidade de uso (embalagens × conteúdo). Sem conteúdo (>1),
           entra como hoje. */
        const cont = stqConteudo(novoInv[idx]);
        const qUso = stqRound3(stqParseQty(it.qty) * cont);
        const novaQty = (Number(novoInv[idx].qty) || 0) + qUso;
        novoInv[idx] = { ...novoInv[idx], qty: novaQty };
        novosMoves.push({
          id: stqUID(), ts: Date.now(), isoDate: dataEntrada,
          date: dataEntradaBR,
          itemId: it.itemId, itemName: novoInv[idx].name, unit: novoInv[idx].unit,
          tipo: 'Entrada', qty: qUso, delta: qUso,
          responsavel: 'Compra NF ' + (f.nf || c.id),
          obs: 'Compra registrada' + (cont > 1 ? ` (${stqFmtQty(stqParseQty(it.qty))} ${novoInv[idx].embalagem || 'emb.'} × ${stqFmtQty(cont)})` : ''),
        });
      }
    });
    saveInv(novoInv);
    saveMoves([...novosMoves, ...moves]);
    /* Rodada Bloco 2 (p68): a compra nasce ligada ao Financeiro —
       UMA conta a pagar por compra (chave compraId), com fornecedor,
       valor total e vencimento (o do formulário; sem ele, a data de
       entrada). Antes a compra não aparecia em NENHUM lugar do
       Financeiro: o custo da compra nunca existia para o caixa.
       Pagar essa conta lança o custo em fin.tx (ContasPagarV4). */
    const totalCompra = Number(f.totalCalc) || 0;
    let contaGerada = false;
    if (totalCompra > 0 && window.VtStore) {
      const d = window.VtStore.getData() || {};
      const cps = (d.contasPagar || []).slice();
      if (!cps.some(x => x && x.compraId === c.id)) {
        const fo = (fornecedores || []).find(x => x.id === f.fornecedor);
        const foNome = fo ? fo.name : '';
        cps.unshift({
          id: stqUID(),
          descricao: 'Compra de estoque' + (f.nf ? ' — NF ' + f.nf : '') + (foNome ? ' — ' + foNome : ''),
          valor: Math.round(totalCompra * 100) / 100,
          vencimento: /^\d{4}-\d{2}-\d{2}$/.test(f.vencimento || '') ? f.vencimento : dataEntrada,
          categoria: 'Insumos', recorrencia: 'Única',
          fornecedor: f.fornecedor || '', fornecedorNome: foNome,
          obs: 'Gerada pela compra de estoque' + (f.nf ? ' (NF ' + f.nf + ')' : '') + '.',
          compraId: c.id, origem: 'compra_estoque', pago: false,
        });
        window.VtStore.setData({ contasPagar: cps });
        contaGerada = true;
      }
    }
    setCompraModal(false);
    window.vtToast && window.vtToast('Compra registrada e estoque atualizado.' + (contaGerada ? ' Conta a pagar gerada no Financeiro.' : ''), 'ok');
  };

  /* estorno de movimento (Rodada Bloco 2, p68): desfaz a baixa/entrada
     COM rastro — o núcleo (vtFlow.estornarMovimentoEstoque) cria o
     movimento inverso e marca o original; aqui só persistimos e
     refletimos no estado local. Estorno de movimento NÃO desfaz o
     fechamento financeiro de um atendimento (isso é o estorno do
     atendimento, Bloco 1). */
  const estornarMovimento = async (m) => {
    if (!window.vtFlow || !window.vtFlow.estornarMovimentoEstoque) { window.vtToast && window.vtToast('Estorno indisponível (núcleo não carregado).', 'err'); return; }
    if (window.vtConfirm && !(await window.vtConfirm('Estornar o movimento "' + (m.tipo || '') + ' · ' + (m.itemName || '') + '" (' + ((m.delta || 0) > 0 ? '+' : '') + stqFmtQty(m.delta || 0) + ' ' + (m.unit || '') + ')? O saldo volta e o estorno fica registrado no histórico.', { title: 'Estornar movimento', confirmLabel: 'Estornar' }))) return;
    const d = (window.VtStore && window.VtStore.getData()) || {};
    const res = window.vtFlow.estornarMovimentoEstoque(d, m.id, {});
    if (!res.ok) { window.vtToast && window.vtToast('Não foi possível estornar: ' + res.motivo + '.', 'err'); return; }
    if (window.VtStore) window.VtStore.setData({ inventory: d.inventory, inventoryMoves: d.inventoryMoves });
    setInv(d.inventory || []);
    setMoves(d.inventoryMoves || []);
    window.vtToast && window.vtToast('Movimento estornado — saldo e histórico atualizados.', 'ok');
  };

  /* inventário físico */
  const registrarInventario = ({ resp, contagens, data }) => {
    const novoInv = [...inv];
    const ajustes = [];
    const novosMoves = [];
    contagens.forEach(c => {
      const fisico = stqParseQty(c.fisico);
      const idx = novoInv.findIndex(x => x.id === c.id);
      if (idx < 0) return;
      const delta = fisico - (Number(novoInv[idx].qty) || 0);
      if (delta !== 0) {
        ajustes.push({ id: c.id, name: c.name, sist: novoInv[idx].qty, fisico, delta });
        novoInv[idx] = { ...novoInv[idx], qty: fisico };
        novosMoves.push({
          id: stqUID(), ts: Date.now(), isoDate: data, date: stqFmt(data),
          itemId: c.id, itemName: c.name, unit: novoInv[idx].unit,
          tipo: 'Ajuste', qty: fisico, delta,
          responsavel: resp, obs: 'Inventário físico',
        });
      }
    });
    saveInv(novoInv);
    saveMoves([...novosMoves, ...moves]);
    const inv2 = { id: stqUID(), data, resp, total: contagens.length, correto: contagens.length - ajustes.length, corrigido: ajustes.length, ajustes };
    saveInventarios([inv2, ...inventarios]);
    setInvModal(false);
    window.vtToast && window.vtToast(`Inventário concluído. ${ajustes.length} item(ns) corrigido(s).`, 'ok');
  };

  /* outra saída */
  const registrarOutraSaida = (f) => {
    const item = inv.find(i => i.id === f.itemId);
    if (!item) return;
    const qty = stqParseQty(f.qty);
    saveInv(inv.map(x => x.id === f.itemId ? { ...x, qty: Math.max(0, (Number(x.qty)||0) - qty) } : x));
    const mv = {
      id: stqUID(), ts: Date.now(), isoDate: f.data, date: stqFmt(f.data),
      itemId: f.itemId, itemName: item.name, unit: item.unit,
      tipo: 'Saída', qty, delta: -qty, responsavel: 'Sistema', obs: `${f.motivo}${f.obs ? ' — ' + f.obs : ''}`,
    };
    saveMoves([mv, ...moves]);
    const os = { ...f, id: stqUID(), itemName: item.name, unit: item.unit, criadoEm: stqToday() };
    saveOutras([os, ...outrasSaidas]);
    setSaidaModal(false);
    window.vtToast && window.vtToast(`Saída de ${qty} ${item.unit} de "${item.name}" registrada.`, 'ok');
  };

  /* fornecedor */
  const saveFornecedor = (f) => {
    if (f.id) saveForn(fornecedores.map(x => x.id === f.id ? f : x));
    else saveForn([{ ...f, id: stqUID() }, ...fornecedores]);
    setFornModal(null);
    window.vtToast && window.vtToast(`Fornecedor "${f.name}" salvo.`, 'ok');
  };
  const delFornecedor = async (id) => { if (await window.vtConfirm('Excluir fornecedor?', { title: 'Excluir fornecedor', confirmLabel: 'Excluir' })) { saveForn(fornecedores.filter(x => x.id !== id)); } };

  /* TABS */
  const TABS = [
    { id: 'produtos', label: 'Produtos', count: inv.length },
    { id: 'analise', label: 'Análise' },
    { id: 'compras', label: 'Compras', count: compras.length },
    { id: 'inventario', label: 'Inventário', count: inventarios.length },
    { id: 'outras', label: 'Outras Saídas', count: outrasSaidas.length },
    { id: 'movimentacoes', label: 'Movimentações', count: moves.length },
    { id: 'fornecedores', label: 'Fornecedores', count: fornecedores.length },
  ];

  const SIT_FILTERS = ['Todos', 'Repor', 'Adequado', 'Excesso', 'Parado', 'Novo'];

  return (
    <div>
      <div className="vt-page-head vt-head-row">
        <div>
          <h1>Estoque</h1>
          <p>{counts.Todos} produtos · valor total {stqMoney(totalValue)}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {tab === 'compras' && <button className="vt-btn-primary" onClick={() => setCompraModal(true)}><VtIcon name="plus" size={16} /> Nova compra</button>}
          {tab === 'inventario' && <button className="vt-btn-primary" onClick={() => setInvModal(true)}><VtIcon name="check" size={16} /> Novo inventário</button>}
          {tab === 'outras' && <button className="vt-btn-primary" onClick={() => setSaidaModal(true)}><VtIcon name="minus" size={16} /> Registrar saída</button>}
          {tab === 'fornecedores' && <button className="vt-btn-primary" onClick={() => setFornModal({})}><VtIcon name="plus" size={16} /> Novo fornecedor</button>}
          {tab === 'produtos' && <button className="vt-btn-primary" onClick={() => setModal({ categoria: 'Medicamento', qty: 0, min: 0, max: 0, createdAt: stqToday() })}><VtIcon name="plus" size={16} /> Novo produto</button>}
        </div>
      </div>

      {/* Alertas de validade */}
      {(expAlert.length > 0 || expVenc.length > 0) && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          {expVenc.length > 0 && (
            <div style={{ background: 'var(--red-t)', border: '1px solid var(--red)', borderRadius: 10, padding: '8px 14px', fontSize: 13, color: 'var(--red)', flex: 1, minWidth: 200 }}>
              <b>⚠️ {expVenc.length} produto(s) vencido(s)</b> — {expVenc.slice(0,3).map(i=>i.name).join(', ')}{expVenc.length > 3 ? '...' : ''}
            </div>
          )}
          {expAlert.length > 0 && (
            <div style={{ background: 'var(--amber-t)', border: '1px solid var(--amber)', borderRadius: 10, padding: '8px 14px', fontSize: 13, color: 'var(--amber)', flex: 1, minWidth: 200 }}>
              <b>📅 {expAlert.length} produto(s) vencendo em 60 dias</b> — {expAlert.slice(0,3).map(i=>i.name).join(', ')}{expAlert.length > 3 ? '...' : ''}
            </div>
          )}
        </div>
      )}

      {/* Cards de situação */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px,1fr))', gap: 10, marginBottom: 16 }}>
        {[
          { sit: 'Todos',    icon: 'box',   label: 'Total',    extra: stqMoney(totalValue) },
          { sit: 'Repor',    icon: 'alert', label: 'Repor',    extra: counts.Repor + ' itens' },
          { sit: 'Excesso',  icon: 'box',   label: 'Excesso',  extra: counts.Excesso + ' itens' },
          { sit: 'Parado',   icon: 'clock', label: 'Parado',   extra: counts.Parado + ' itens' },
          { sit: 'Adequado', icon: 'check', label: 'Adequado', extra: counts.Adequado + ' itens' },
          { sit: 'Novo',     icon: 'spark', label: 'Novos',    extra: counts.Novo + ' itens' },
        ].map(c => {
          const ss = c.sit === 'Todos' ? { color: 'var(--teal-d)', bg: 'var(--teal-t)' } : STQ_SIT_STYLE[c.sit];
          const ativo = filtroSit === c.sit && tab === 'produtos';
          return (
            <button key={c.sit} onClick={() => { setTab('produtos'); setFiltroSit(c.sit); }}
              style={{ background: ativo ? ss.bg : 'var(--card)', border: ativo ? `2px solid ${ss.color}` : '1px solid var(--line)', borderRadius: 12, padding: '12px 14px', textAlign: 'left', cursor: 'pointer', boxShadow: 'var(--shadow)', transition: 'all .14s' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: ss.color }}>{counts[c.sit]}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: ss.color, marginTop: 2 }}>{c.label}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{c.extra}</div>
            </button>
          );
        })}
      </div>

      {/* Abas */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--line)', marginBottom: 16, overflowX: 'auto', paddingBottom: 0 }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding: '8px 16px', fontWeight: 700, fontSize: 13.5, border: 'none', background: 'none', cursor: 'pointer', color: tab === t.id ? 'var(--teal-d)' : 'var(--muted)', borderBottom: tab === t.id ? '2px solid var(--teal)' : '2px solid transparent', whiteSpace: 'nowrap' }}>
            {t.label}{t.count !== undefined ? ` (${t.count})` : ''}
          </button>
        ))}
      </div>

      {/* ---- TAB: Produtos ---- */}
      {tab === 'produtos' && (
        <div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 340 }}>
              <input placeholder="Buscar por nome ou código de barras..." value={busca} maxLength={100} onChange={e => setBusca(e.target.value)}
                style={{ width: '100%', padding: '9px 12px 9px 36px', border: '1px solid var(--line)', borderRadius: 10, fontFamily: 'inherit', fontSize: 13.5 }} />
              <VtIcon name="search" size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--faint)' }} />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {SIT_FILTERS.map(s => (
                <button key={s} onClick={() => setFiltroSit(s)}
                  style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--line)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', background: filtroSit === s ? (STQ_SIT_STYLE[s] || { bg: 'var(--teal-t)' }).bg : 'var(--card)', color: filtroSit === s ? (STQ_SIT_STYLE[s] || { color: 'var(--teal-d)' }).color : 'var(--muted)' }}>
                  {s} ({counts[s]})
                </button>
              ))}
            </div>
          </div>

          <div className="vt-card vt-table-card">
            <div className="vt-table">
              <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 90px 80px 90px 90px 100px 120px', gap: 8, padding: '10px 16px', fontSize: 11 }}>
                <span>Produto</span><span>Grupo / Marca</span><span>Situação</span><span>Qtd</span><span>Custo</span><span>Preço venda</span><span>Validade</span><span style={{ textAlign: 'right' }}>Ações</span>
              </div>
              {list.length === 0 && <div className="vt-empty-row">Nenhum produto encontrado.</div>}
              {list.map(i => {
                const s = sit(i);
                const ss = STQ_SIT_STYLE[s] || {};
                const dias = stqExpDaysLeft(i.exp);
                const expColor = dias === null ? 'var(--muted)' : dias < 0 ? 'var(--red)' : dias < 60 ? 'var(--amber)' : 'var(--muted)';
                const custo = window.PR ? window.PR.parseMoney(i.cost) : 0;
                return (
                  <div key={i.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 90px 80px 90px 90px 100px 120px', gap: 8, padding: '10px 16px', alignItems: 'center', borderBottom: '1px solid var(--line-2)' }}>
                    <span>
                      <b style={{ fontSize: 13.5, display: 'block' }}>{i.name}</b>
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {i.barcode ? `🔢 ${i.barcode} · ` : ''}{i.categoria || 'Insumo'}{i.area ? ` · ${i.area}` : ''}{stqIsDespesa(i) ? ' · Despesa — lançar em Contas a Pagar' : ''}{stqSoCusto(i) ? ' · Só custo — sem controle de saldo' : ''}
                      </span>
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{[i.grupo, i.marca].filter(Boolean).join(' / ') || '—'}</span>
                    <span><span style={{ fontSize: 12, fontWeight: 700, color: ss.color, background: ss.bg, padding: '3px 8px', borderRadius: 20, whiteSpace: 'nowrap' }}>{s}</span></span>
                    {stqSoCusto(i)
                      ? <span style={{ fontWeight: 700 }}>{stqMoney(stqUnitCost(i))}<span style={{ display: 'block', fontWeight: 400, fontSize: 11, color: 'var(--muted)' }}>custo por {i.unit}</span></span>
                      : <span style={{ fontWeight: 700, color: Number(i.qty) <= Number(i.min || 0) ? 'var(--red)' : 'var(--ink)' }}>{stqFmtQty(i.qty)} {i.unit}{stqConteudo(i) > 1 && <span style={{ display: 'block', fontWeight: 400, fontSize: 11, color: 'var(--muted)' }}>= {stqFmtQty((Number(i.qty) || 0) / stqConteudo(i))} {i.embalagem || 'emb.'}</span>}</span>}
                    <span style={{ fontSize: 13 }}>{custo > 0 ? stqMoney(custo) : '—'}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--green)' }}>{i.preco_venda || '—'}</span>
                    <span style={{ fontSize: 12, color: expColor }}>{i.exp || '—'}{dias !== null && dias < 60 ? ` (${dias < 0 ? 'Vencido' : dias + 'd'})` : ''}</span>
                    <span style={{ display: 'flex', gap: 4, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      {!stqSoCusto(i) && <button style={{ fontSize: 11.5, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--green)', color: 'var(--green)', background: 'var(--green-t)', cursor: 'pointer', fontWeight: 700 }} onClick={() => setMoveModal({ item: i, tipo: 'Entrada' })}>+</button>}
                      {!stqSoCusto(i) && <button style={{ fontSize: 11.5, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--red)', color: 'var(--red)', background: 'var(--red-t)', cursor: 'pointer', fontWeight: 700 }} onClick={() => setMoveModal({ item: i, tipo: 'Saída' })}>−</button>}
                      <button style={{ fontSize: 11.5, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--line)', color: 'var(--muted)', background: 'var(--card)', cursor: 'pointer' }} onClick={() => setModal(i)}>✏️</button>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ---- TAB: Análise ---- */}
      {tab === 'analise' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px,1fr))', gap: 14, marginBottom: 20 }}>
            {[
              { label: 'Valor total em estoque', value: stqMoney(totalValue), color: 'var(--teal-d)', bg: 'var(--teal-t)', icon: 'box' },
              { label: 'Itens para repor', value: counts.Repor, color: 'var(--red)', bg: 'var(--red-t)', icon: 'alert' },
              { label: 'Itens em excesso', value: counts.Excesso, color: 'var(--amber)', bg: 'var(--amber-t)', icon: 'box' },
              { label: 'Itens parados (+90 dias)', value: counts.Parado, color: 'var(--muted)', bg: '#eef1f5', icon: 'clock' },
              { label: 'Itens adequados', value: counts.Adequado, color: 'var(--green)', bg: 'var(--green-t)', icon: 'check' },
              { label: 'Vencendo em 60 dias', value: expAlert.length, color: '#c97b10', bg: 'var(--amber-t)', icon: 'alert' },
            ].map(c => (
              <div key={c.label} style={{ background: c.bg, border: `1px solid ${c.color}30`, borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ fontSize: 13, color: c.color, fontWeight: 600 }}>{c.label}</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: c.color, marginTop: 6 }}>{c.value}</div>
              </div>
            ))}
          </div>

          <div className="vt-card vt-table-card">
            <div className="vt-sec-title" style={{ padding: '16px 18px 0', fontSize: 15 }}>Itens que precisam de atenção</div>
            <div className="vt-table">
              <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '2fr 100px 80px 80px 80px', gap: 8, padding: '10px 16px' }}>
                <span>Produto</span><span>Situação</span><span>Qtd atual</span><span>Mínimo</span><span>Máximo</span>
              </div>
              {inv.filter(i => ['Repor','Excesso','Parado'].includes(sit(i))).map(i => {
                const s = sit(i); const ss = STQ_SIT_STYLE[s] || {};
                return (
                  <div key={i.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '2fr 100px 80px 80px 80px', gap: 8, padding: '10px 16px', alignItems: 'center', borderBottom: '1px solid var(--line-2)' }}>
                    <span><b style={{ fontSize: 13.5 }}>{i.name}</b><span style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)' }}>{i.categoria}</span></span>
                    <span><span style={{ fontSize: 12, fontWeight: 700, color: ss.color, background: ss.bg, padding: '3px 8px', borderRadius: 20 }}>{s}</span></span>
                    <span style={{ fontWeight: 700 }}>{stqFmtQty(i.qty)} {i.unit}</span>
                    <span style={{ color: 'var(--muted)' }}>{stqFmtQty(i.min)}</span>
                    <span style={{ color: 'var(--muted)' }}>{Number(i.max) || '—'}</span>
                  </div>
                );
              })}
              {inv.filter(i => ['Repor','Excesso','Parado'].includes(sit(i))).length === 0 && (
                <div className="vt-empty-row" style={{ color: 'var(--green)' }}>✓ Todos os itens estão em situação adequada.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---- TAB: Compras ---- */}
      {tab === 'compras' && (
        <div className="vt-card vt-table-card">
          {compras.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
              <VtIcon name="box" size={36} />
              <p style={{ marginTop: 12 }}>Nenhuma compra registrada. Clique em "Nova compra" para registrar uma entrada de NF.</p>
            </div>
          ) : (
            <div className="vt-table">
              <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '110px 1fr 100px 100px 100px', gap: 8, padding: '10px 16px' }}>
                <span>Data</span><span>Fornecedor</span><span>N.º NF</span><span>Itens</span><span>Total</span>
              </div>
              {compras.map(c => {
                const fo = fornecedores.find(f => f.id === c.fornecedor);
                return (
                  <div key={c.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '110px 1fr 100px 100px 100px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)' }}>
                    <span style={{ color: 'var(--muted)', fontSize: 13 }}>{stqFmt(c.data)}</span>
                    <span><b style={{ fontSize: 13.5 }}>{fo ? fo.name : c.fornecedor || '—'}</b></span>
                    <span style={{ fontSize: 13 }}>{c.nf || '—'}</span>
                    <span style={{ fontSize: 13 }}>{(c.itens || []).length} produto(s)</span>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{stqMoney(c.totalCalc || 0)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---- TAB: Inventário ---- */}
      {tab === 'inventario' && (
        <div className="vt-card vt-table-card">
          {inventarios.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
              <VtIcon name="check" size={36} />
              <p style={{ marginTop: 12 }}>Nenhum inventário realizado. Clique em "Novo inventário" para iniciar uma contagem física.</p>
            </div>
          ) : (
            <div className="vt-table">
              <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '110px 1fr 90px 90px 90px', gap: 8, padding: '10px 16px' }}>
                <span>Data</span><span>Responsável</span><span>Total</span><span>Correto</span><span>Corrigido</span>
              </div>
              {inventarios.map(inv2 => (
                <div key={inv2.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '110px 1fr 90px 90px 90px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)' }}>
                  <span style={{ color: 'var(--muted)', fontSize: 13 }}>{stqFmt(inv2.data)}</span>
                  <span><b style={{ fontSize: 13.5 }}>{inv2.resp}</b></span>
                  <span style={{ fontSize: 13 }}>{inv2.total}</span>
                  <span style={{ fontSize: 13, color: 'var(--green)', fontWeight: 700 }}>{inv2.correto}</span>
                  <span style={{ fontSize: 13, color: inv2.corrigido > 0 ? 'var(--amber)' : 'var(--muted)', fontWeight: 700 }}>{inv2.corrigido}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---- TAB: Outras Saídas ---- */}
      {tab === 'outras' && (
        <div className="vt-card vt-table-card">
          {outrasSaidas.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
              <p>Nenhuma outra saída registrada.</p>
            </div>
          ) : (
            <div className="vt-table">
              <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '110px 2fr 90px 100px 1fr', gap: 8, padding: '10px 16px' }}>
                <span>Data</span><span>Produto</span><span>Qtd</span><span>Motivo</span><span>Obs.</span>
              </div>
              {outrasSaidas.map(os => (
                <div key={os.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '110px 2fr 90px 100px 1fr', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)' }}>
                  <span style={{ color: 'var(--muted)', fontSize: 13 }}>{stqFmt(os.data)}</span>
                  <span><b style={{ fontSize: 13.5 }}>{os.itemName}</b></span>
                  <span style={{ fontSize: 13, color: 'var(--red)', fontWeight: 700 }}>-{os.qty} {os.unit}</span>
                  <span><span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 20, background: 'var(--amber-t)', color: 'var(--amber)', fontWeight: 600 }}>{os.motivo}</span></span>
                  <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{os.obs || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---- TAB: Movimentações ---- */}
      {tab === 'movimentacoes' && (
        <div className="vt-card vt-table-card">
          <div className="vt-table">
            <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '130px 2fr 90px 80px 1fr 90px', gap: 8, padding: '10px 16px' }}>
              <span>Data / hora</span><span>Produto</span><span>Tipo</span><span>Qtd</span><span>Responsável</span><span></span>
            </div>
            {moves.length === 0 && <div className="vt-empty-row">Nenhuma movimentação registrada.</div>}
            {moves.map(m => (
              <div key={m.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '130px 2fr 90px 80px 1fr 90px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)', alignItems: 'center', opacity: m.estornado ? .55 : 1 }}>
                <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>{m.date}</span>
                <span><b style={{ fontSize: 13.5 }}>{m.itemName}</b>{m.obs ? <span style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)' }}>{m.obs}</span> : null}{m.estornado ? <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--red)' }}>estornado</span> : null}</span>
                <span>
                  <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: m.tipo === 'Entrada' ? 'var(--green-t)' : m.tipo === 'Saída' ? 'var(--red-t)' : '#e6edf4', color: m.tipo === 'Entrada' ? 'var(--green)' : m.tipo === 'Saída' ? 'var(--red)' : 'var(--navy)' }}>
                    {m.tipo}
                  </span>
                </span>
                <span style={{ fontWeight: 700, color: (m.delta || 0) >= 0 ? 'var(--green)' : 'var(--red)' }}>
                  {(m.delta || 0) > 0 ? '+' : ''}{stqFmtQty(m.delta || 0)} {m.unit}
                </span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>{m.responsavel}</span>
                <span>
                  {/* Rodada Bloco 2 (p68): estorno com rastro — some
                      quando o movimento já foi estornado ou é ele
                      mesmo um estorno (uso único, como a baixa). */}
                  {!m.estornado && !m.estornoDe && m.tipo !== 'Estorno' && (m.delta || 0) !== 0 && (
                    <button style={{ fontSize: 11, padding: '3px 7px', borderRadius: 6, border: '1px solid var(--amber)', color: 'var(--amber)', background: 'var(--card)', cursor: 'pointer', fontWeight: 700 }} onClick={() => estornarMovimento(m)}>Estornar</button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---- TAB: Fornecedores ---- */}
      {tab === 'fornecedores' && (
        <div className="vt-card vt-table-card">
          {fornecedores.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
              <VtIcon name="users" size={36} />
              <p style={{ marginTop: 12 }}>Nenhum fornecedor cadastrado. Clique em "Novo fornecedor" para começar.</p>
            </div>
          ) : (
            <div className="vt-table">
              <div className="vt-tr vt-th" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 120px 80px', gap: 8, padding: '10px 16px' }}>
                <span>Nome / Razão social</span><span>CNPJ</span><span>Contato</span><span>Telefone</span><span style={{ textAlign: 'right' }}>Ações</span>
              </div>
              {fornecedores.map(fo => (
                <div key={fo.id} className="vt-tr" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 120px 80px', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line-2)', alignItems: 'center' }}>
                  <span><b style={{ fontSize: 13.5 }}>{fo.name}</b>{fo.cidade ? <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{fo.cidade}</span> : null}</span>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>{fo.cnpj || '—'}</span>
                  <span style={{ fontSize: 13 }}>{fo.contato || '—'}</span>
                  <span style={{ fontSize: 13 }}>{fo.telefone || '—'}</span>
                  <span style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                    <button style={{ fontSize: 12, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--card)', cursor: 'pointer' }} onClick={() => setFornModal(fo)}>✏️</button>
                    <button style={{ fontSize: 12, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--red)', color: 'var(--red)', background: 'var(--red-t)', cursor: 'pointer' }} onClick={() => delFornecedor(fo.id)}>✕</button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modais */}
      {modal && <EstoqueProdutoModal data={modal} fornecedores={fornecedores} onClose={() => setModal(null)} onSave={saveProduto} />}
      {moveModal && <MovModalV3 item={moveModal.item} tipo={moveModal.tipo} onClose={() => setMoveModal(null)} onSave={applyMove} />}
      {compraModal && <CompraModal inv={inv} fornecedores={fornecedores} onClose={() => setCompraModal(false)} onSave={registrarCompra} />}
      {invModal && <InventarioModal inv={inv} onClose={() => setInvModal(false)} onSave={registrarInventario} />}
      {saidaModal && <OutraSaidaModal inv={inv} onClose={() => setSaidaModal(false)} onSave={registrarOutraSaida} />}
      {fornModal && <FornecedorModal data={fornModal} onClose={() => setFornModal(null)} onSave={saveFornecedor} />}
    </div>
  );
}
