/* ============================================================
   VetTooth Pro — Integração entre módulos
   Atendimento → baixa de estoque (Insumos) + lançamento no
   Financeiro (receita / custo / lucro).
   ============================================================ */

/* baixa de estoque por nome do item; devolve custo total consumido */
window.vtConsumeStock = function (consumos) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const inv = (d.inventory || []).map((i) => ({ ...i }));
  let custo = 0; const baixados = [];
  (consumos || []).forEach((c) => {
    const item = inv.find((i) => (i.name || '').toLowerCase() === (c.nome || '').toLowerCase());
    if (!item) return;
    const cont = Number(String(item.conteudo || '').replace(',', '.'));
    const unitCost = window.PR.parseMoney(item.cost);
    if (c.usoQtd && cont) {
      // consumo fracionado (ex.: 0,5 mL de um frasco) — baixa proporcional
      const frac = c.usoQtd / cont;
      item.qty = Math.max(0, +(Number(item.qty) - frac).toFixed(3));
      custo += unitCost * frac;
    } else {
      const q = c.qtd || 1;
      item.qty = Math.max(0, Number(item.qty) - q);
      custo += unitCost * q;
    }
    baixados.push(c.nome);
  });
  if (baixados.length && window.VtStore) window.VtStore.setData({ inventory: inv });
  return { custo: +custo.toFixed(2), baixados };
};

/* lança transações no financeiro */
window.vtPostFinance = function (txs) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const fin = d.fin || { caixa: { open: false }, tx: [] };
  const today = new Date().toISOString().slice(0, 10);
  // Repassa atId/itemIds/method/status/paidAt/parcelas quando informados
  // (o Faturar usa isso para vincular custos ao atendimento); os padrões
  // antigos são mantidos quando nada é informado.
  const novas = (txs || []).filter((t) => t.value > 0).map((t) => ({
    id: 'T' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
    kind: t.kind, desc: t.desc, cat: t.cat, value: t.value, date: t.date || today,
    status: t.status || (t.kind === 'custo' ? 'pago' : 'pendente'),
    method: t.method !== undefined ? t.method : null,
    paidAt: t.paidAt !== undefined ? t.paidAt : (t.kind === 'custo' ? today : null),
    atId: t.atId || null, itemIds: t.itemIds || [], parcelas: t.parcelas || 1,
  }));
  if (novas.length && window.VtStore) window.VtStore.setData({ fin: { ...fin, tx: [...novas, ...(fin.tx || [])] } });
  return novas;
};

/* fatura o atendimento: estoque + financeiro.
   Caminho único (vt-flow.js, idempotente por atId): recusa faturar 2x
   quando já existe fechamento ou receita com esse atId (P0-1). Sem
   vt-flow.js carregado, usa o caminho legado abaixo, também guardado
   contra duplicata. O consumo por NOME (mesma aritmética do
   vtConsumeStock, sobre o snapshot) fica só para medicamentos/vendas
   avulsos sem vínculo de catálogo — a baixa por itemId é feita pelo
   núcleo, a partir dos insumos dos itens. */
window.vtFaturarAtendimento = function (at, patient) {
  const nome = patient.name;
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const F = window.vtFlow;

  if (F) {
    if (F.jaFechado(at, d)) return { duplicado: true, receita: 0, custo: 0, lucro: 0, baixados: [], nReceitas: 0 };
    // Orçamento só entra quando não há procedimentos (regra legada).
    const res = F.finalizarAtendimento(at, d, {
      modo: 'porItem', pago: false, forma: null,
      incluirOrcamento: !(at.procedimentos && at.procedimentos.length),
      orcamentoSomenteSemProcedimentos: true, incluirVendas: true,
    });
    // Consumo legado por nome (medicamentos/vendas sem itemId): mesma
    // aritmética do vtConsumeStock, mas SOBRE O SNAPSHOT d — nunca ler o
    // store no meio do fechamento (vtConsumeStock/vtPostFinance leem o
    // store e persistiriam por cima da baixa por itemId do núcleo,
    // perdendo-a). Se o nome não casar com o estoque, NÃO baixa nada,
    // silenciosamente (mesma limitação de antes; o caminho por itemId é
    // o do núcleo). Custo vira lançamento com atId.
    const consumos = [];
    (at.vendas || []).forEach((v) => {
      if ((v.insumos || []).length) return; // já baixado por itemId no núcleo
      const val = (Number(v.valor) || 0) * (Number(v.qtd) || 1);
      if (val) consumos.push({ nome: v.item, qtd: Number(v.qtd) || 1 });
    });
    (at.medicamentos || []).forEach((m) => {
      if ((m.insumos || []).length) return; // já baixado por itemId no núcleo
      /* Rodada Bloco 2 (p68): linha vinda do ESTOQUE (m.itemId) —
         o núcleo agora deriva o insumo dela em montarItens e baixa
         por itemId no fechamento; consumir aqui por nome debitaria
         a segunda vez (e pelo custo da embalagem inteira). */
      if (m.itemId) return; // já baixado por itemId no núcleo
      const usoQtd = parseFloat(String(m.qtd || '').replace(',', '.')) || 0;
      consumos.push({ nome: m.nome, usoQtd: /ml|mg/i.test(m.qtd || '') ? usoQtd : 0, qtd: usoQtd && !/ml|mg/i.test(m.qtd || '') ? usoQtd : 1 });
    });
    let custoExtra = 0; const baixadosNomes = [];
    const hojeISO = new Date().toISOString().slice(0, 10);
    const dataHoraBR = new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    consumos.forEach((c) => {
      const item = (d.inventory || []).find((i) => (i.name || '').toLowerCase() === (c.nome || '').toLowerCase());
      if (!item) return;
      const cont = Number(String(item.conteudo || '').replace(',', '.'));
      const unitCost = window.PR ? window.PR.parseMoney(item.cost) : 0;
      let deb = 0, qtdBaixada = 0;
      if (c.usoQtd && cont) {
        const frac = c.usoQtd / cont;
        item.qty = Math.max(0, +(Number(item.qty) - frac).toFixed(3));
        deb = unitCost * frac; qtdBaixada = +frac.toFixed(3);
      } else {
        const q = c.qtd || 1;
        item.qty = Math.max(0, Number(item.qty) - q);
        deb = unitCost * q; qtdBaixada = q;
      }
      custoExtra += deb;
      baixadosNomes.push(c.nome);
      (d.inventoryMoves = d.inventoryMoves || []).unshift({
        id: 'MV' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        atId: at.id, itemId: item.id, itemName: item.name, unit: item.unit,
        tipo: 'Saída', qty: qtdBaixada, delta: -qtdBaixada, custo: +deb.toFixed(2),
        data: dataHoraBR, ts: Date.now(), isoDate: hojeISO,
        responsavel: 'Equipe', obs: 'Insumos consumidos — ' + nome, motivo: 'Insumos consumidos — ' + nome,
      });
    });
    custoExtra = +custoExtra.toFixed(2);
    if (custoExtra > 0) {
      d.fin.tx.unshift({ id: 'T' + Date.now().toString(36) + Math.floor(Math.random() * 1000), kind: 'custo', desc: 'Insumos consumidos — ' + nome, cat: 'Insumos', value: custoExtra, date: hojeISO, status: 'pago', method: null, paidAt: hojeISO, atId: at.id, itemIds: [], parcelas: 1 });
    }
    if (window.VtStore) window.VtStore.setData({ atendimentos: d.atendimentos, fin: d.fin, inventory: d.inventory, inventoryMoves: d.inventoryMoves, orcamentos: d.orcamentos });
    const receita = res.fechamento.total;
    // Rodada Deslocamento: o custo de deslocamento (gravado pelo núcleo
    // em fechamento.custoDeslocamento) entra no custo do atendimento —
    // o lucro exibido é receita − (estoque + extras + deslocamento).
    const custo = +(res.custoEstoque + custoExtra + ((res.fechamento && res.fechamento.custoDeslocamento) || 0)).toFixed(2);
    return {
      duplicado: false, receita, custo, lucro: +(receita - custo).toFixed(2),
      baixados: baixadosNomes, nReceitas: res.lancamentos.length,
      at: res.at, fechamento: res.fechamento,
    };
  }

  // --- fallback legado (sem vt-flow.js): mesma lógica de antes, com guarda ---
  if ((at.fechamento && at.fechamento.atId === at.id) ||
      (((d.fin || {}).tx || []).some((tx) => tx.atId === at.id && tx.kind === 'receita'))) {
    return { duplicado: true, receita: 0, custo: 0, lucro: 0, baixados: [], nReceitas: 0 };
  }
  const receitas = [], custos = [], consumos = [];
  let totalReceita = 0, totalCusto = 0;

  (at.procedimentos || []).forEach((p) => {
    const v = Number(p.valor) || 0, c = Number(p.custo) || 0;
    if (v) { receitas.push({ kind: 'receita', desc: `${p.nome} — ${nome}`, cat: 'Procedimento', value: v, atId: at.id }); totalReceita += v; }
    if (c) { custos.push({ kind: 'custo', desc: `Materiais: ${p.nome} — ${nome}`, cat: 'Insumos', value: c, atId: at.id }); totalCusto += c; }
  });
  // orçamento aprovado (quando não há procedimentos lançados) entra como receita
  const orc = at.orcamento || { items: [] };
  if ((!at.procedimentos || !at.procedimentos.length) && orc.items && orc.items.length) {
    orc.items.forEach((it) => {
      const v = (Number(it.valor) || 0) * (Number(it.qtd) || 1);
      const c = (Number(it.custo) || 0) * (Number(it.qtd) || 1);
      if (v) { receitas.push({ kind: 'receita', desc: `${it.nome || it.tipo} — ${nome}`, cat: it.tipo === 'Exame' ? 'Exame' : 'Procedimento', value: v, atId: at.id }); totalReceita += v; }
      if (c) { custos.push({ kind: 'custo', desc: `Materiais: ${it.nome || it.tipo} — ${nome}`, cat: 'Insumos', value: c, atId: at.id }); totalCusto += c; }
    });
  }
  (at.vendas || []).forEach((v) => {
    const val = (Number(v.valor) || 0) * (Number(v.qtd) || 1);
    if (val) { receitas.push({ kind: 'receita', desc: `${v.item} — ${nome}`, cat: 'Venda', value: val, atId: at.id }); totalReceita += val; consumos.push({ nome: v.item, qtd: Number(v.qtd) || 1 }); }
  });
  (at.medicamentos || []).forEach((m) => {
    const usoQtd = parseFloat(String(m.qtd || '').replace(',', '.')) || 0;
    consumos.push({ nome: m.nome, usoQtd: /ml|mg/i.test(m.qtd || '') ? usoQtd : 0, qtd: usoQtd && !/ml|mg/i.test(m.qtd || '') ? usoQtd : 1 });
  });

  const stock = window.vtConsumeStock(consumos);
  if (stock.custo) { custos.push({ kind: 'custo', desc: `Insumos consumidos — ${nome}`, cat: 'Insumos', value: stock.custo, atId: at.id }); totalCusto += stock.custo; }
  // Rodada Deslocamento (fallback legado, sem vt-flow.js): mesma
  // fórmula do núcleo — (km ÷ consumo) × preço + pedágio + estacionamento,
  // parâmetros de d.veiculoCfg com os padrões 9 km/L · R$ 6,10 · R$ 7,00.
  if (at.deslocamento) {
    const vcfg = { consumoKmL: 9, precoCombustivel: 6.10, pedagioPadrao: 7.00, ...((d && d.veiculoCfg) || {}) };
    const pmLeg = (v) => (window.PR && window.PR.parseMoney) ? (window.PR.parseMoney(v) || 0) : (Number(String(v == null ? '' : v).replace(',', '.')) || 0);
    const consumoLeg = Number(String(vcfg.consumoKmL == null ? '' : vcfg.consumoKmL).replace(',', '.')) || 9;
    const kmLeg = Number(String(at.deslocamento.km == null ? '' : at.deslocamento.km).replace(',', '.')) || 0;
    const custoDeslLeg = +(((kmLeg / consumoLeg) * pmLeg(vcfg.precoCombustivel)) + pmLeg(at.deslocamento.pedagio) + pmLeg(at.deslocamento.estacionamento)).toFixed(2);
    if (custoDeslLeg > 0) totalCusto += custoDeslLeg;
  }
  window.vtPostFinance([...receitas, ...custos]);

  return {
    duplicado: false, receita: totalReceita, custo: +totalCusto.toFixed(2), lucro: +(totalReceita - totalCusto).toFixed(2),
    baixados: stock.baixados, nReceitas: receitas.length, at: at, fechamento: null,
  };
};
