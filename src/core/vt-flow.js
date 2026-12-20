/* ============================================================
   VetTooth Pro — Núcleo do fluxo Atendimento → Financeiro → Estoque
   src/core/vt-flow.js — JS puro, sem React.
   ----------------------------------------------------------------
   ÚNICO lugar do app que decide dinheiro e baixa de estoque no
   fechamento de um atendimento (auditoria de fluxos 09/12/2026,
   §12 P0-1 / P0-4 / P1-5 / P1-6 / P1-7 e §13b):
     - parseMoney único (número, nunca string 'R$ ...')
     - normalizarMethod único (rótulo -> ID de método)
     - calcularTotais único (faturamento/ticket/retorno/procedimentos)
     - montarItens único (atendimento.itens[] no modelo §13b)
     - finalizarAtendimento IDEMPOTENTE por atId
     - baixarEstoque por itemId (nunca por nome)
   As telas de finalização (prontuário, atendimentos, Faturar) apenas
   chamam estas funções; nenhuma outra tela soma dinheiro no fechamento.
   ----------------------------------------------------------------
   CARREGAMENTO: incluir este arquivo no entrypoint (VetTooth Pro.html)
   ANTES de vt-integra.jsx, vt-atendimentos.jsx e vt-prontuario.jsx,
   para que window.vtFlow já exista quando eles forem avaliados.
   Todas as funções degradam com guarda (window.vtFlow ?) nos
   chamadores, mas sem este arquivo o Faturar usa o caminho legado
   guardado contra duplicata (ver vt-integra.jsx).
   ----------------------------------------------------------------
   PREÇO SEMPRE NÚMERO no código; formatação ('R$ ...') só na tela,
   via window.vtMoney. Nenhum provedor de NFSe, PAdES ou integração
   nova é criado aqui.
   ============================================================ */
(function (global) {
  'use strict';

  var VERSION = '1.0.0-fluxo';
  var uidCounter = 0;

  function uid(prefix) {
    uidCounter += 1;
    return (prefix || 'id') + Date.now().toString(36) + uidCounter.toString(36) +
      Math.floor(Math.random() * 1296).toString(36);
  }

  /* p69 (Bloco 5 — Tempo): "hoje" é o dia LOCAL do aparelho, não o
     dia UTC. toISOString() vira o dia às 21h em São Paulo (UTC-3):
     entre 21h e 23h59 o app inteiro (Dashboard, recebido hoje,
     carimbo de baixa/pagamento) passava a viver no dia seguinte.
     localISO monta a data pelos getters locais — mesma base do
     todayBR() abaixo, que já era local. */
  function localISO(d) {
    d = d || new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function todayISO() { return localISO(new Date()); }

  function todayBR() {
    if (global.PR && global.PR.todayBR) return global.PR.todayBR();
    return new Date().toLocaleDateString('pt-BR');
  }

  function nowISO() { return new Date().toISOString(); }

  function moneyFmt(n) {
    if (global.vtMoney) return global.vtMoney(n);
    return 'R$ ' + (Number(n) || 0).toFixed(2).replace('.', ',');
  }

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  /* ---------- parseMoney único ----------
     Aceita número, 'R$ 200,00', '200,00', '200.00', '1.234,56' e '200'.
     Retorna SEMPRE número (0 quando não há valor). Nunca retorna string. */
  function parseMoney(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return Number.isFinite(v) ? round2(v) : 0;
    var s = String(v).trim();
    if (!s) return 0;
    s = s.replace(/[^0-9.,-]/g, '');
    if (!s || s === '-' || s === '.' || s === ',') return 0;
    var neg = s.charAt(0) === '-';
    s = s.replace(/-/g, '');
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
      // '1.234,56': ponto = milhar, vírgula = decimal
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.indexOf(',') >= 0) {
      // '200,00': vírgula = decimal (NUNCA remover a vírgula:
      // '180,00' sem ela viraria 18000 — bug da rodada de testes)
      s = s.replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      // Rodada 2: só pontos em grupos de 3 = milhar BR ('1.234' -> 1234,
      // '180.000' -> 180000). Ponto decimal isolado ('200.00', '38.5')
      // continua decimal, pois não casa o padrão de grupos de 3.
      s = s.replace(/\./g, '');
    }
    var n = parseFloat(s);
    if (!Number.isFinite(n)) return 0;
    return round2(neg ? -n : n);
  }

  /* ---------- quantidades e unidades de uso (Rodada Unidades, 2026-12-11) ----------
     O saldo do estoque vive na UNIDADE DE USO (un, mL, par...); o custo
     cadastrado do produto é o da EMBALAGEM de compra. conteudoOf =
     quantas unidades de uso há em 1 embalagem (legado sem o campo = 1,
     comportamento idêntico ao anterior). parseQty é o parseMoney sem
     arredondar para centavos e sem símbolo: aceita "9,5" e "9.5" como
     9.5 (o parse antigo via onlyD transformava "9,5" em 95). */
  function parseQty(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0;
    var s = String(v).trim().replace(/[^\d.,-]/g, '');
    if (!s || s === '-' || s === '.' || s === ',') return 0;
    var neg = s.charAt(0) === '-';
    s = s.replace(/-/g, '');
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.indexOf(',') >= 0) {
      s = s.replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
    var n = parseFloat(s);
    if (!Number.isFinite(n)) return 0;
    return Math.round((neg ? -n : n) * 1000) / 1000;
  }
  function conteudoOf(item) {
    if (!item) return 1;
    var c = parseQty(item.conteudo);
    return c > 0 ? c : 1;
  }
  /* custo por unidade de uso = custo da embalagem ÷ conteúdo */
  function unitCostOf(item) {
    if (!item) return 0;
    return parseMoney(item.cost) / conteudoOf(item);
  }

  /* ---------- normalizarMethod único ----------
     Rótulo de tela ('Pix', 'Cartão de crédito', ...) ou ID ('pix',
     'credito_parc', ...) -> ID canônico: 'pix' | 'credito' |
     'credito_parc' | 'debito' | 'dinheiro' | 'boleto' | 'convenio'.
     Entrada nula/vazia/desconhecida -> null (nunca inventa 'pix':
     o default 'pix' só acontece quando o chamador passa
     explicitamente { formaPadrao: 'pix' } — ver finalizarAtendimento).
     A conciliação de cartões do Financeiro filtra por ID, por isso
     o rótulo nunca pode ser gravado em fin.tx[].method. */
  function normalizarMethod(m) {
    if (m === null || m === undefined) return null;
    var s = String(m).trim().toLowerCase();
    if (!s) return null;
    // remove acentos para comparar rótulos ('cartão' == 'cartao')
    s = s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
    if (s === 'pix') return 'pix';
    if (s === 'dinheiro') return 'dinheiro';
    if (s === 'boleto') return 'boleto';
    if (s === 'convenio') return 'convenio';
    if (s === 'debito' || s === 'cartao de debito') return 'debito';
    if (s === 'credito' || s === 'cartao de credito' || s === 'cartao') return 'credito';
    if (s === 'credito_parc' || s === 'credito parc' || s === 'cartao de credito parcelado' ||
        s === 'credito parcelado' || s === 'cartao parcelado') return 'credito_parc';
    // 'Cartão de crédito 10x' / 'crédito 3x' -> parcelado
    if (/credito/.test(s) && (/\d+\s*x/.test(s) || /parcel/.test(s))) return 'credito_parc';
    if (/debito/.test(s)) return 'debito';
    if (/credito/.test(s)) return 'credito';
    if (/pix/.test(s)) return 'pix';
    if (/dinheiro/.test(s)) return 'dinheiro';
    if (/boleto/.test(s)) return 'boleto';
    if (/convenio/.test(s)) return 'convenio';
    return null;
  }

  /* ---------- catálogo financeiro por tipo de item ---------- */
  var CAT_POR_TIPO = {
    'Consulta': 'Consulta', 'Procedimento': 'Procedimento', 'Vacina': 'Procedimento',
    'Vacina aplicada': 'Procedimento', 'Exame': 'Exame', 'Medicamento': 'Procedimento',
    'Curativo': 'Procedimento', 'Cirurgia': 'Cirurgia', 'Internação': 'Procedimento',
    'Venda': 'Venda', 'Orçamento': 'Procedimento',
  };
  function catDe(tipo) { return CAT_POR_TIPO[tipo] || 'Procedimento'; }

  function brToYM(br) {
    var m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? (m[3] + '-' + m[2]) : '';
  }

  function txMes(tx, mes) {
    // tx.date é ISO 'YYYY-MM-DD' (ou BR legado 'DD/MM/AAAA')
    if (!tx || !tx.date) return false;
    if (/^\d{4}-\d{2}/.test(tx.date)) return tx.date.slice(0, 7) === mes;
    return brToYM(tx.date) === mes;
  }

  /* ---------- calcularTotais único ----------
     Definições explícitas (as 3 telas divergiam — auditoria §3):
       - faturamentoPago: soma de receitas kind='receita' com
         status='pago' e date no mês (opts.mes 'YYYY-MM', default mês atual).
       - faturamentoPendente: idem, status='pendente'.
       - faturamentoTotal: pago + pendente do mês.
       - ticketMedioPago: ticket ÚNICO da p67 (ticketMedioInfo):
         faturamentoPago / nº de ATENDIMENTOS pagos distintos no mês
         (por atId; sem atId conta 1). ticketMedioGeral: total / nº
         de receitas no mês (legado, mantido p/ compatibilidade).
       - taxaRetorno: pacientes com MAIS DE 1 atendimento FINALIZADO /
         pacientes com PELO MENOS 1 atendimento finalizado, no período
         de opts (opts.atendimentos + opts.pacientes; sem eles, null).
         Não usa total de pacientes cadastrados como denominador.
       - procedimentosMes: nº de atendimentos com status='finalizado'
         no mês — SÓ finalizados (agendados NÃO contam).
     tx[]: lançamentos fin.tx[]. opts: { mes, atendimentos, pacientes }. */
  function calcularTotais(tx, opts) {
    opts = opts || {};
    var mes = opts.mes || todayISO().slice(0, 7);
    var lista = (tx || []).filter(function (t) { return t && t.kind === 'receita'; });
    var doMes = lista.filter(function (t) { return txMes(t, mes); });
    var pagas = doMes.filter(function (t) { return t.status === 'pago' || t.status === 'recebido'; });
    var pendentes = doMes.filter(function (t) { return t.status === 'pendente'; });
    var soma = function (arr) {
      return round2(arr.reduce(function (s, t) { return s + parseMoney(t.value); }, 0));
    };
    var faturamentoPago = soma(pagas);
    var faturamentoPendente = soma(pendentes);
    var faturamentoTotal = round2(faturamentoPago + faturamentoPendente);
    var out = {
      mes: mes,
      faturamentoPago: faturamentoPago,
      faturamentoPendente: faturamentoPendente,
      faturamentoTotal: faturamentoTotal,
      qtdReceitasPagas: pagas.length,
      qtdReceitasPendentes: pendentes.length,
      ticketMedioPago: ticketMedioInfo(doMes).ticket,
      ticketMedioGeral: doMes.length ? round2(faturamentoTotal / doMes.length) : 0,
      taxaRetorno: null, pacientesComRetorno: null, pacientesComAtendimento: null,
      procedimentosMes: null,
    };
    var ats = opts.atendimentos;
    if (Array.isArray(ats)) {
      var fin = ats.filter(function (a) { return a && a.status === 'finalizado'; });
      out.procedimentosMes = fin.filter(function (a) {
        return (a.date && brToYM(a.date) === mes) ||
          (a.dataISO && String(a.dataISO).slice(0, 7) === mes);
      }).length;
      /* p69 (Bloco 5): retorno = mesmo paciente finalizado em 2+
         datas DISTINTAS. Antes contava atendimentos (2 no mesmo dia
         — ex.: procedimento + retorno no mesmo dia — inflavam a
         taxa como se fossem dois retornos). */
      var porPaciente = {};
      fin.forEach(function (a) {
        if (!a.patientId) return;
        porPaciente[a.patientId] = porPaciente[a.patientId] || {};
        porPaciente[a.patientId][atISOof(a)] = true;
      });
      var comAt = Object.keys(porPaciente).length;
      var comRet = Object.keys(porPaciente).filter(function (k) { return Object.keys(porPaciente[k]).length > 1; }).length;
      out.pacientesComAtendimento = comAt;
      out.pacientesComRetorno = comRet;
      out.taxaRetorno = comAt ? Math.round((comRet / comAt) * 100) : 0;
    }
    return out;
  }

  /* ---------- montarItens ----------
     Monta atendimento.itens[] no modelo §13b a partir do atendimento.
     Fontes (as mesmas do antigo buildChargeItems, agora com vínculo):
       consulta (at.value) · procedimentos · medicamentos · cirurgias ·
       internações · exames (sempre R$ 0 — Rodada Refinos: o pedido de
       exames é só requisição e não carrega valor) ·
       vacinas DESTE atendimento (ver abaixo) · vendas (só com
       opts.incluirVendas) · orçamento aprovado (1 item agregado, só 1).
     VACINA: entram SÓ as vacinas com v.atId === at.id. Vacinas
     antigas sem atId NÃO entram (é o que impedia cobrar a mesma
     vacina em dois atendimentos — auditoria §3). A aba Vacinar
     carimba atId ao salvar (vt-prontuario-vacina.jsx).
     EXAME: cobra R$ 0 sempre (Rodada Refinos) — o objeto de
     solicitação {nome, valor, status, resultado, data} pode trazer um
     `valor` gravado por versões anteriores, mas ele é ignorado em
     fechamentos novos; o dado gravado não é apagado e os itens
     congelados de fechamentos antigos seguem valendo. Não inventar
     preço de exame.
     ORÇAMENTO: 1 item agregado com o total aprovado. Só entra quando
     at.orcamento.aprovado e opts.incluirOrcamento !== false; com
     opts.orcamentoSomenteSemProcedimentos, só quando não há
     procedimentos (regra legada do Faturar). */
  /* Rodada Ficha Completa (Parte F): total do ORÇAMENTO em fonte
     única — bruto (Σ itens), taxa, desconto e LÍQUIDO, na mesma
     fórmula do módulo Orçamento (PrOrcamento) e do texto do documento
     (vtDocOrcamentoTotal): líquido = max(0, subtotal + taxa − desconto).
     O desconto do orçamento pertence AO ORÇAMENTO: reduz só o item
     agregado dele no fechamento — nunca vira desconto global (ver
     finalizarAtendimento). */
  function orcamentoLiquido(orc) {
    orc = orc || {};
    var itens = orc.items || [];
    var subtotal = round2(itens.reduce(function (s, it) { return s + parseMoney(it && it.valor) * (Number(it && it.qtd) || 1); }, 0));
    var custo = round2(itens.reduce(function (s, it) { return s + parseMoney(it && it.custo) * (Number(it && it.qtd) || 1); }, 0));
    var taxa = parseMoney(orc.taxa);
    var desconto = parseMoney(orc.desconto);
    return { bruto: subtotal, taxa: taxa, desconto: desconto, custo: custo, liquido: Math.max(0, round2(subtotal + taxa - desconto)) };
  }

  function montarItens(at, opts) {
    opts = opts || {};
    at = at || {};
    /* Rodada 2 (itens 1 e 2 do teste): se o atendimento JÁ tem itens
       gravados, eles são a fonte — nunca recomputar das fontes.
       - Com fechamento: são os itens ORIGINAIS do fechamento. Antes,
         a reabertura relia at.value, que finalizarAtendimento
         sobrescreve com o TOTAL ('R$ 900,00'): a consulta renascia
         valendo o total e o total inflava (900 + 400 = 1.300).
       - Sem fechamento, com _itensEditados: são as edições feitas na
         aba Finalizar e persistidas em at.itens via patch (antes a
         edição vivia só no estado local do modal e se perdia ao
         trocar de aba, voltando a R$ 0,00). */
    if (Array.isArray(at.itens) && at.itens.length &&
        ((at.fechamento && at.fechamento.atId === at.id) || at._itensEditados)) {
      return at.itens.map(function (it, i) {
        return {
          id: it.id || ('it' + i), atId: at.id || null, patientId: it.patientId || at.patientId || null,
          tipo: it.tipo || 'Procedimento', refId: it.refId || null, nome: it.nome || it.tipo || '',
          qtd: Number(it.qtd) || 1, valorUnit: parseMoney(it.valorUnit !== undefined ? it.valorUnit : it.valor),
          desconto: parseMoney(it.desconto), valor: parseMoney(it.valor),
          custo: parseMoney(it.custo), terceiros: parseMoney(it.terceiros),
          insumos: it.insumos || [], status: it.status || 'realizado',
        };
      });
    }
    var itens = [];
    var pid = at.patientId || null;
    var add = function (o) {
      var valorUnit = parseMoney(o.valorUnit !== undefined ? o.valorUnit : o.valor);
      var qtd = Number(o.qtd) || 1;
      var desconto = parseMoney(o.desconto);
      var valor = o.valor !== undefined ? parseMoney(o.valor) : round2(valorUnit * qtd - desconto);
      itens.push({
        id: o.id || uid('it-'), atId: at.id || null, patientId: pid,
        tipo: o.tipo, refId: o.refId || null, nome: o.nome || o.tipo || '',
        qtd: qtd, valorUnit: valorUnit, desconto: desconto, valor: valor,
        custo: parseMoney(o.custo), terceiros: parseMoney(o.terceiros),
        insumos: o.insumos || [], status: o.status || 'realizado',
      });
    };

    // Consulta — sempre presente (valor pode ser 0); o financeiro ignora valor 0.
    add({ id: 'c0', tipo: 'Consulta', nome: at.type || 'Consulta', valorUnit: parseMoney(at.value), valor: parseMoney(at.value), custo: 0 });

    (at.procedimentos || []).forEach(function (p, i) {
      if (!p.nome) return;
      add({ id: 'p' + i, tipo: 'Procedimento', refId: p.svcId || p.refId || null, nome: p.nome,
        valorUnit: p.valor, valor: p.valor, custo: p.custo, terceiros: p.terceiros, insumos: p.insumos || [] });
    });
    (at.medicamentos || []).forEach(function (m, i) {
      if (!m.nome) return;
      var label = m.nome + (m.dose ? ' · ' + m.dose : '') + (m.via ? ' (' + m.via + ')' : '') + (m.qtd ? ' ×' + m.qtd : '');
      var qty = Number(m.qtd) || 1;
      /* Rodada Bloco 2 (p68): o medicamento alimenta o núcleo como
         qualquer insumo — a baixa é UMA, no fechamento. Fontes, nesta
         ordem: (1) o snapshot gravado na linha (m.insumos — linhas
         novas do módulo já nascem com o kit do serviço); (2) a linha
         vinda do ESTOQUE (m.itemId): 1 unidade de uso por unidade da
         linha — o fechamento multiplica pela qtd da linha; (3) linhas
         legadas do CATÁLOGO (m.svcId, sem snapshot): o kit vigente do
         serviço, via opts.serviceCatalog (o chamador passa o do
         snapshot). Antes o item nascia com insumos: [] e NADA baixava
         no fechamento — a única baixa era o botão manual do módulo,
         que baixava na hora e podia ser clicado várias vezes. */
      var medInsumos = m.insumos || [];
      if (!medInsumos.length && m.itemId) {
        medInsumos = [{ itemId: m.itemId, qty: 1 }];
      }
      if (!medInsumos.length && m.svcId && opts.serviceCatalog) {
        var svcMed = (opts.serviceCatalog || []).find(function (s) { return s && s.id === m.svcId; });
        if (svcMed && (svcMed.insumos || []).length) medInsumos = svcMed.insumos;
      }
      add({ id: 'm' + i, tipo: 'Medicamento', refId: m.svcId || m.refId || null, nome: label,
        qtd: qty, valorUnit: m.valor, valor: round2(parseMoney(m.valor) * qty),
        custo: round2(parseMoney(m.custo) * qty), insumos: medInsumos });
    });
    (at.cirurgias || []).forEach(function (c, i) {
      if (!c.procedimento) return;
      add({ id: 'cr' + i, tipo: 'Cirurgia', nome: c.procedimento + (c.anestesia ? ' · ' + c.anestesia : ''),
        valorUnit: c.valor, valor: c.valor, custo: c.custo, terceiros: c.terceiros, insumos: c.insumos || [] });
    });
    (at.internacoes || []).forEach(function (n, i) {
      var nome = (n.motivo || 'Internação') + (n.totalDias ? ' · ' + n.totalDias + ' dia(s)' : '');
      add({ id: 'in' + i, tipo: 'Internação', nome: nome,
        valorUnit: n.valor, valor: n.valor, custo: n.custo, insumos: n.insumos || [] });
    });
    (at.exames || []).forEach(function (e, i) {
      var nome = typeof e === 'string' ? e : e.nome;
      if (!nome) return;
      // Rodada Refinos (2026-12-11): exame NUNCA entra com valor vindo do
      // pedido — o Pedido de Exames é só requisição (decisão do Gabriel).
      // O item continua listado a R$ 0 (como já era o exame em string);
      // valor de exame cobrado entra por Orçamento/Procedimentos.
      // Um `valor` gravado em at.exames por versões anteriores é ignorado
      // aqui; fechamentos antigos não passam por este caminho (itens
      // congelados em at.itens são a fonte — ver o retorno antecipado).
      add({ id: 'ex' + i, tipo: 'Exame', refId: (e && e.refId) || null, nome: nome,
        valorUnit: 0, valor: 0, custo: 0 });
    });
    // Vacinas: SÓ as aplicadas NESTE atendimento (v.atId === at.id).
    var vacinas = opts.vaccines || at.vacinas || [];
    (vacinas || []).forEach(function (v, i) {
      if (!v || !v.tipo) return;
      if (v.atId !== at.id) return;
      var nome = (v.tipoCustom || v.tipo) + (v.lote ? ' · lote ' + v.lote : '');
      // Rodada Vacinação (2026-12-12): a baixa é ÚNICA, neste
      // fechamento. Versões anteriores baixavam também na APLICAÇÃO
      // (P0-4) e gravavam os itemIds em v.estoqueBaixado — esses são
      // SUPRIMIDOS aqui para o fechamento não debitar de novo.
      // Registros novos não têm estoqueBaixado: os insumos (do
      // serviço) ou o itemId direto (vacina escolhida do estoque)
      // fluem inteiros e baixam uma única vez, aqui.
      var jaBaixados = v.estoqueBaixado || [];
      var insumos = (v.insumos || (v.itemId ? [{ itemId: v.itemId, qty: 1 }] : []))
        .filter(function (ins) { return !ins || !ins.itemId || jaBaixados.indexOf(ins.itemId) < 0; });
      add({ id: 'vx' + i, tipo: 'Vacina', refId: v.svcId || null, nome: nome,
        valorUnit: v.valor, valor: v.valor, custo: v.custo, insumos: insumos });
    });
    if (opts.incluirVendas) {
      (at.vendas || []).forEach(function (v, i) {
        var val = round2(parseMoney(v.valor) * (Number(v.qtd) || 1));
        if (!val) return;
        add({ id: 'vd' + i, tipo: 'Venda', nome: v.item || 'Venda',
          qtd: Number(v.qtd) || 1, valorUnit: v.valor, valor: val, custo: 0, insumos: v.insumos || [] });
      });
    }
    // Orçamento aprovado: 1 item agregado, somado ao total — e só 1.
    // Rodada Orçamento (2026-12-11): orçamento CONVERTIDO não gera o
    // agregado — as linhas dele já viraram linhas de at.procedimentos
    // (com insumos) na conversão e entram pelo bloco de procedimentos;
    // somar o agregado também cobraria tudo em dobro.
    var orc = at.orcamento || {};
    var temProc = (at.procedimentos || []).length > 0;
    if (opts.incluirOrcamento !== false && orc.aprovado && !orc.convertido && (orc.items || []).length &&
        !(opts.orcamentoSomenteSemProcedimentos && temProc)) {
      var orcLiq = orcamentoLiquido(orc);
      if (orcLiq.liquido > 0) {
        // Rodada Ficha Completa (Parte F): o agregado entra pelo
        // LÍQUIDO do orçamento (subtotal + taxa − desconto dele);
        // bruto e desconto ficam registrados no item p/ auditoria.
        /* Rodada Bloco 2 (p68): o agregado carrega a UNIÃO dos
           insumos das linhas (kit do serviço ou item do estoque),
           escalados pela qtd de cada linha — a baixa acontece no
           fechamento, como nas demais linhas. Antes nascia com
           insumos: [] e um orçamento aprovado sem converter não
           baixava NADA, embora o custo do kit já entrasse no item. */
        var orcInsumos = [];
        (orc.items || []).forEach(function (oi) {
          if (!oi) return;
          var qLinha = Number(oi.qtd) || 1;
          var insLinha = (oi.insumos && oi.insumos.length) ? oi.insumos
            : (oi.itemId ? [{ itemId: oi.itemId, qty: 1 }] : []);
          insLinha.forEach(function (x) {
            if (x && x.itemId) orcInsumos.push({ itemId: x.itemId, qty: (parseQty(x.qty) || 1) * qLinha });
          });
        });
        add({ id: 'it-orc', tipo: 'Orçamento', nome: 'Orçamento aprovado',
          valorUnit: round2(orcLiq.bruto + orcLiq.taxa), desconto: orcLiq.desconto,
          valor: orcLiq.liquido, custo: orcLiq.custo, insumos: orcInsumos });
      }
    }
    return itens;
  }

  /* ---------- Deslocamento (Rodada Deslocamento, 2026-12-11) ----------
     Parâmetros do veículo em data.veiculoCfg (Configurações › Veículo &
     Deslocamento — vtVeiculoCfg/vtSaveVeiculoCfg em vt-modules.jsx),
     com os padrões de fábrica do Gabriel: consumo 9 km/L, combustível
     R$ 6,10/L, pedágio padrão R$ 7,00. Workspace legado sem veiculoCfg
     usa os padrões (fusão na leitura, sem migração).
     O atendimento guarda at.deslocamento = { km, pedagio,
     estacionamento } (números; a tela pré-preenche o pedágio com o
     padrão e o estacionamento com 0). Custo = (km ÷ consumo) × preço
     do combustível + pedágio + estacionamento. É CUSTO do atendimento:
     entra no fechamento como item sintético de valor 0 (ver
     finalizarAtendimento) e em fechamento.custoDeslocamento — o PREÇO
     cobrado do cliente nunca muda. */
  var VIAGEM_DEFAULTS = { consumoKmL: 9, precoCombustivel: 6.10, pedagioPadrao: 7.00 };
  function viagemParams(data) {
    var src = (data && data.veiculoCfg) || null;
    if (!src && global.VtStore && global.VtStore.getData) {
      try { src = (global.VtStore.getData() || {}).veiculoCfg || null; } catch (e) { src = null; }
    }
    var p = Object.assign({}, VIAGEM_DEFAULTS, src || {});
    var consumo = parseQty(p.consumoKmL);
    return {
      consumoKmL: consumo > 0 ? consumo : VIAGEM_DEFAULTS.consumoKmL,
      precoCombustivel: parseMoney(p.precoCombustivel),
      pedagioPadrao: parseMoney(p.pedagioPadrao),
    };
  }
  function custoDeslocamento(at, data) {
    var d = (at && at.deslocamento) || null;
    if (!d) return 0;
    var p = viagemParams(data);
    var km = parseQty(d.km);
    var combustivel = (km / p.consumoKmL) * p.precoCombustivel;
    return round2(combustivel + parseMoney(d.pedagio) + parseMoney(d.estacionamento));
  }

  /* ---------- Aluguel de clínica parceira (Rodada Custo Real, 2026-12-12) ----------
     O atendimento em clínica parceira carrega o ALUGUEL como custo —
     nunca preço ao cliente. A parceira vem de at.parceiraId (gravado
     na Agenda, p25, e no select de Local do prontuário) ou, em
     atendimentos legados, do nome em at.local ('Parceira: <nome>').
     Os valores vivem no cadastro data.parceiras[] (p24): aluguelCons,
     aluguelConsRetorno, ccModo ('fixo'|'hora'|'periodo'), ccValor,
     cc1h/cc1h30/cc2h — normalizados aqui com a MESMA semântica de
     window.vtParcValores (vt-modules.jsx): modo sem valor = null.
       - Sem procedimento/cirurgia/orçamento: consultório —
         aluguelConsRetorno quando at.isRetorno (fallback p/
         aluguelCons), senão aluguelCons.
       - Com procedimento: centro cirúrgico pelo modo — fixo =
         ccValor; período = ccValor UMA vez por dia por clínica (o
         primeiro fechamento do dia carrega; os demais recebem a
         linha com custo 0 e periodoReferencia); hora = faixa pela
         duração (≤60 → cc1h; ≤90 → cc1h30; >90 → cc2h).
       - Consulta E procedimento no mesmo atendimento: só o centro
         cirúrgico (o procedimento ocupa a clínica; cobrar os dois
         duplicaria o uso do espaço).
     Duração do procedimento: at.duracaoMin → evento da agenda
     (at._agId, dur em horas) → maior tempoMin dos serviços dos itens
     → 60 min. Domicílio/clínica própria/sem parceira: null (sem
     linha). No fechamento vira item sintético tipo 'Aluguel', de
     VALOR 0, recomposto como o Deslocamento. */
  function parceiraValores(p) {
    var r = p || {};
    var modo = (r.ccModo === 'fixo' || r.ccModo === 'hora' || r.ccModo === 'periodo') ? r.ccModo : null;
    var num = function (v) { var n = parseMoney(v); return n > 0 ? n : null; };
    var out = {
      aluguelCons: num(r.aluguelCons),
      aluguelConsRetorno: num(r.aluguelConsRetorno),
      ccModo: modo,
      ccValor: (modo === 'fixo' || modo === 'periodo') ? num(r.ccValor) : null,
      cc1h: modo === 'hora' ? num(r.cc1h) : null,
      cc1h30: modo === 'hora' ? num(r.cc1h30) : null,
      cc2h: modo === 'hora' ? num(r.cc2h) : null,
    };
    var temCC = out.ccModo === 'hora'
      ? (out.cc1h != null || out.cc1h30 != null || out.cc2h != null)
      : (out.ccValor != null);
    if (!temCC) { out.ccModo = null; out.ccValor = null; out.cc1h = null; out.cc1h30 = null; out.cc2h = null; }
    return out;
  }
  function resolverParceira(at, data) {
    var d = data || (global.VtStore && global.VtStore.getData ? (global.VtStore.getData() || {}) : {});
    var lista = d.parceiras || [];
    if (at && at.parceiraId) {
      var byId = lista.find(function (p) { return p && p.id === at.parceiraId; });
      if (byId) return byId;
    }
    var local = (at && at.local) || '';
    if (local.indexOf('Parceira: ') === 0) {
      var nome = local.slice('Parceira: '.length).trim().toLowerCase();
      return lista.find(function (p) {
        return p && (p.nome || '').trim().toLowerCase() === nome;
      }) || null;
    }
    return null;
  }
  function duracaoProcedimentoMin(at, data, items) {
    var dm = Number(at && at.duracaoMin) || 0;
    if (dm > 0) return dm;
    var d = data || {};
    if (at && at._agId) {
      var ev = (d.agendaAppts || []).find(function (e) { return e && e.id === at._agId; });
      var durH = ev ? (Number(ev.dur) || 0) : 0;
      if (durH > 0) return Math.round(durH * 60);
    }
    var cat = d.serviceCatalog || [];
    var maior = 0;
    (items || []).forEach(function (it) {
      if (!it || !it.refId) return;
      var svc = cat.find(function (s) { return s && s.id === it.refId; });
      var t = svc ? (Number(svc.tempoMin) || 0) : 0;
      if (t > maior) maior = t;
    });
    return maior > 0 ? maior : 60;
  }
  function custoAluguel(at, data, opts) {
    opts = opts || {};
    if (!at) return null;
    var d = data || (global.VtStore && global.VtStore.getData ? (global.VtStore.getData() || {}) : {});
    var parc = resolverParceira(at, d);
    if (!parc) return null;
    var v = parceiraValores(parc);
    var nomeClinica = parc.nome || 'Clínica parceira';
    var temProc = opts.temProcedimento;
    if (temProc === undefined) {
      temProc = ((at.procedimentos || []).some(function (p) { return p && p.nome; })
        || (at.cirurgias || []).some(function (c) { return c && c.procedimento; })
        || (at.itens || []).some(function (i) { return i && (i.tipo === 'Procedimento' || i.tipo === 'Cirurgia' || i.tipo === 'Orçamento'); }));
    }
    if (temProc) {
      if (!v.ccModo) return null;
      if (v.ccModo === 'fixo') {
        return { valor: v.ccValor, tipo: 'cc', rotulo: 'centro cirúrgico', nome: 'Aluguel de centro cirúrgico — ' + nomeClinica, parceiraId: parc.id || null, parceiraNome: nomeClinica, referencia: false };
      }
      if (v.ccModo === 'periodo') {
        var jaCobrado = (d.atendimentos || []).some(function (a) {
          if (!a || a.id === at.id || !a.fechamento) return false;
          if ((a.date || '') !== (at.date || '')) return false;
          return (a.itens || []).some(function (i) {
            return i && i.tipo === 'Aluguel' && i.aluguelTipo === 'cc' && i.parceiraId === parc.id && parseMoney(i.custo) > 0;
          });
        });
        return { valor: jaCobrado ? 0 : v.ccValor, tipo: 'cc', rotulo: 'centro cirúrgico', nome: 'Aluguel de centro cirúrgico — ' + nomeClinica + (jaCobrado ? ' (período já lançado hoje)' : ''), parceiraId: parc.id || null, parceiraNome: nomeClinica, referencia: jaCobrado };
      }
      // hora: faixa pela duração
      var dur = duracaoProcedimentoMin(at, d, opts.items);
      var faixa = dur <= 60 ? v.cc1h : (dur <= 90 ? v.cc1h30 : v.cc2h);
      if (faixa == null) faixa = v.cc2h != null ? v.cc2h : (v.cc1h30 != null ? v.cc1h30 : v.cc1h);
      if (faixa == null) return null;
      return { valor: faixa, tipo: 'cc', rotulo: 'centro cirúrgico', nome: 'Aluguel de centro cirúrgico — ' + nomeClinica, parceiraId: parc.id || null, parceiraNome: nomeClinica, referencia: false, duracaoMin: dur };
    }
    var cons = at.isRetorno ? (v.aluguelConsRetorno != null ? v.aluguelConsRetorno : v.aluguelCons) : v.aluguelCons;
    if (cons == null) return null;
    return { valor: cons, tipo: at.isRetorno ? 'retorno' : 'consultorio', rotulo: 'consultório', nome: 'Aluguel de consultório — ' + nomeClinica, parceiraId: parc.id || null, parceiraNome: nomeClinica, referencia: false };
  }

  /* ---------- Medicação da sedação (Rodada Custo Real, 2026-12-12) ----------
     Os fármacos da Ficha Anestésica vivem DENTRO do atendimento
     (at.anestesia — Rodada Integridade p72); a chave solta
     data['anestesia_<atId>'] é o legado, lido como reserva para
     fichas ainda não migradas (a migração acontece ao salvar a ficha
     pelo prontuário). Fármaco com itemId (selecionado do estoque,
     padrão p20) e doseMl > 0 entra no fechamento como insumo de um
     item sintético 'Medicação': custo = dose × custo por unidade de
     uso (p10 — frasco de 10 mL, uso em mL) e a baixa sai do mecanismo
     único do fechamento (§9), uma única vez. Fármaco manual (sem
     itemId) não gera custo automático. As sedRows do wizard do
     odontograma NÃO passam por aqui: vivem em localStorage, fora do
     snapshot (fork documentado na auditoria da rodada). */
  function farmacosSedacao(at, data) {
    if (!at || !at.id) return [];
    var d = data || (global.VtStore && global.VtStore.getData ? (global.VtStore.getData() || {}) : {});
    // p72: fonte primária = a ficha dentro do atendimento; a chave
    // solta é só o legado de fichas ainda não migradas.
    var rec = (at.anestesia && typeof at.anestesia === 'object') ? at.anestesia : (d['anestesia_' + at.id] || null);
    var farms = (rec && rec.farmacos) || [];
    var out = [];
    farms.forEach(function (f) {
      if (!f || !f.itemId) return;
      var dose = parseQty(f.doseMl);
      if (dose <= 0) return;
      out.push({ nome: f.nome || '', itemId: f.itemId, doseMl: dose });
    });
    return out;
  }
  function custoSedacao(at, data) {
    var d = data || (global.VtStore && global.VtStore.getData ? (global.VtStore.getData() || {}) : {});
    var inv = d.inventory || [];
    var insumos = []; var custo = 0; var nomes = [];
    farmacosSedacao(at, d).forEach(function (f) {
      var item = inv.find(function (x) { return x && x.id === f.itemId; });
      var c = item ? round2(unitCostOf(item) * f.doseMl) : 0;
      custo = round2(custo + c);
      insumos.push({ itemId: f.itemId, qty: f.doseMl });
      nomes.push(f.nome || (item ? item.name : 'Medicação'));
    });
    return { custo: custo, insumos: insumos, nomes: nomes };
  }

  /* ---------- Custo de terceiros no fechamento (Rodada Custo Real) ----------
     O serviço pode carregar `terceirosValor` na composição da
     Precificação (p26 + esta rodada): o valor PAGO a um prestador
     (ex.: anestesista — cobra 600, paga 450, margem 150). Ao realizar,
     o terceiros SOMA ao custo do item UMA vez e fica guardado em
     item.terceiros (separado, para a decomposição da Parte 5). Fonte:
     o snapshot da linha (p.terceiros, gravado ao escolher o serviço
     no prontuário) ou o serviço por refId no snapshot. Itens de
     Medicamento/Vacina ficam FORA: o custo deles já nasce do serviço
     composto ou do estoque — injetar duplicaria. */
  function aplicarTerceiros(items, at, data) {
    var cat = (data && data.serviceCatalog) || [];
    var svcTerc = function (id) {
      var s = id ? cat.find(function (x) { return x && x.id === id; }) : null;
      return s ? parseMoney(s.terceirosValor) : 0;
    };
    (items || []).forEach(function (it) {
      if (!it) return;
      if (it.tipo !== 'Procedimento' && it.tipo !== 'Cirurgia' && it.tipo !== 'Orçamento') return;
      if (it.terceirosSomado) return;
      var terc = parseMoney(it.terceiros);
      if (terc <= 0) {
        if (it.tipo === 'Orçamento' && at && at.orcamento) {
          (at.orcamento.items || []).forEach(function (oi) {
            terc = round2(terc + svcTerc(oi && oi.svcId) * (Number(oi && oi.qtd) || 1));
          });
        } else {
          terc = round2(svcTerc(it.refId) * (Number(it.qtd) || 1));
        }
      }
      if (terc > 0) {
        it.terceiros = terc;
        it.custo = round2(parseMoney(it.custo) + terc);
      }
      it.terceirosSomado = true;
    });
    return items;
  }

  /* ---------- Decomposição do fechamento (Rodada Custo Real, Parte 5) ----------
     receita − (insumos + medicação + deslocamento + aluguel +
     terceiros) = resultado antes da taxa; − taxa da maquininha =
     sobra líquida. A taxa é a REAL (Σ taxaMaquininha dos lançamentos
     do atendimento) quando já houve baixa/recebimento; sem ela, a
     taxa gravada no fechamento (forma+parcelas do fechamento). A
     configuração de taxas é a ÚNICA do app (vtPayFee, vt-financeiro)
     — nada é recalculado por uma segunda tabela. */
  function decomposicaoDeItens(items, total) {
    var insumos = 0, medicacao = 0, deslocamento = 0, aluguel = 0, terceiros = 0;
    (items || []).forEach(function (it) {
      if (!it) return;
      var c = parseMoney(it.custo);
      var t = parseMoney(it.terceiros);
      terceiros = round2(terceiros + t);
      if (it.tipo === 'Deslocamento') deslocamento = round2(deslocamento + c);
      else if (it.tipo === 'Aluguel') aluguel = round2(aluguel + c);
      else if (it.tipo === 'Medicamento' || it.sintetico === 'sedacao') medicacao = round2(medicacao + c);
      else insumos = round2(insumos + (c - t));
    });
    var receita = parseMoney(total);
    var resultado = round2(receita - insumos - medicacao - deslocamento - aluguel - terceiros);
    return { receita: receita, insumos: insumos, medicacao: medicacao, deslocamento: deslocamento, aluguel: aluguel, terceiros: terceiros, resultadoAntesTaxa: resultado };
  }
  function decomposicaoFechamento(at, data) {
    if (!at) return null;
    var d = data || (global.VtStore && global.VtStore.getData ? (global.VtStore.getData() || {}) : {});
    var stored = (d.atendimentos || []).find(function (a) { return a && a.id === at.id; }) || at;
    var fec = stored.fechamento || at.fechamento || null;
    var total = fec ? parseMoney(fec.total) : (stored.itens || []).reduce(function (s, i) { return s + parseMoney(i.valor); }, 0);
    var dec = decomposicaoDeItens(stored.itens || [], total);
    var txs = ((d.fin || {}).tx || []).filter(function (t) { return t && t.atId === stored.id && t.kind === 'receita'; });
    var taxaReal = round2(txs.reduce(function (s, t) { return s + parseMoney(t.taxaMaquininha); }, 0));
    var taxa = taxaReal > 0 ? taxaReal : (fec ? parseMoney(fec.taxa) : 0);
    dec.forma = fec ? (fec.forma || null) : null;
    dec.parcelas = fec ? (fec.parcelas || 1) : 1;
    dec.taxa = taxa;
    dec.taxaReal = taxaReal > 0;
    dec.sobraLiquida = round2(dec.resultadoAntesTaxa - taxa);
    return dec;
  }

  /* ---------- baixarEstoque ----------
     Baixa por itemId (NUNCA por nome) e registra inventoryMoves[] no
     modelo §13b: {id, atId, itemId, qty, custo, motivo} (+ campos
     legados que a tela de Estoque já lê: itemName, unit, tipo, delta,
     responsavel, obs, date, ts, isoDate).
     - Com `data` (snapshot que o chamador já leu do VtStore): debita
       DIRETO no objeto, SEM persistir e SEM chamar vtBaixarInsumos —
       o chamador persiste tudo de uma vez (evita sobrescrever o
       estoque com um snapshot anterior à baixa).
     - Sem `data` (chamada avulsa, ex.: aba Vacinar): lê o VtStore e,
       se window.vtBaixarInsumos existir, usa-o para o débito (ele
       persiste) e depois enriquece os movimentos que ele criou com
       atId/itemId/custo/motivo; senão faz a baixa direta e persiste.
     Retorna { custo, baixados: [itemId...], faltantes: [{itemId, qty,
     motivo}], moves: [movimentos criados] }. Item sem correspondência
     no estoque entra em `faltantes` e NÃO é inventado. */
  function baixarEstoque(data, itens, opts) {
    opts = opts || {};
    var lista = (itens || []).filter(function (i) { return i && i.itemId; });
    var motivo = opts.motivo || 'Atendimento';
    var vet = opts.vet || (global.vtCurrentVet ? global.vtCurrentVet() : 'Equipe');
    var now = new Date();
    var dateStr = now.toLocaleDateString('pt-BR') + ' ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    // Caminho avulso com vtBaixarInsumos disponível: delega o débito.
    if (!data && global.vtBaixarInsumos && global.VtStore) {
      var antes = now.getTime();
      var res = global.vtBaixarInsumos(
        lista.map(function (i) { return { itemId: i.itemId, itemName: i.itemName, qty: i.qty, unit: i.unit }; }),
        motivo, vet);
      // Enriquece os movimentos recém-criados com os campos §13b que
      // o vtBaixarInsumos não grava (atId/itemId/custo/motivo).
      var d2 = global.VtStore.getData() || {};
      var moves = (d2.inventoryMoves || []).slice();
      var alvo = moves.filter(function (m) { return (m.ts || 0) >= antes && m.obs === motivo; });
      var custoTotal = parseMoney(res && res.custo);
      alvo.forEach(function (m, idx) {
        var src = lista[idx] || {};
        var item = (d2.inventory || []).find(function (x) { return x.id === src.itemId; });
        var cUnit = item ? unitCostOf(item) : 0;
        m.atId = opts.atId || null;
        m.itemId = src.itemId || m.itemId || null;
        m.custo = round2(cUnit * (Number(m.qty) || 0));
        m.motivo = motivo;
      });
      if (alvo.length) global.VtStore.setData({ inventoryMoves: moves });
      var falt = lista.filter(function (i) {
        return !(d2.inventory || []).some(function (x) { return x.id === i.itemId; });
      }).map(function (i) { return { itemId: i.itemId, qty: Number(i.qty) || 0, motivo: 'item não encontrado no estoque' }; });
      return { custo: custoTotal, baixados: alvo.map(function (m) { return m.itemId; }).filter(Boolean),
        faltantes: falt, moves: alvo };
    }

    // Baixa direta (no snapshot `data`, ou no VtStore quando não há vtBaixarInsumos).
    var store = data || (global.VtStore ? (global.VtStore.getData() || {}) : {});
    var inv = store.inventory || [];
    var movesArr = store.inventoryMoves || [];
    var custo = 0; var baixados = []; var faltantes = []; var novos = [];
    lista.forEach(function (i) {
      var qty = parseQty(i.qty);
      if (qty <= 0) return;
      var idx = -1;
      for (var k = 0; k < inv.length; k++) { if (inv[k].id === i.itemId) { idx = k; break; } }
      if (idx < 0) {
        faltantes.push({ itemId: i.itemId, qty: qty, motivo: 'item não encontrado no estoque' });
        return;
      }
      var item = inv[idx];
      var cUnit = unitCostOf(item);
      var cItem = round2(cUnit * qty);
      custo = round2(custo + cItem);
      /* Item só de custo (item.soCusto — Rodada Estoque): o custo e o
         movimento entram exatamente como nos demais itens, mas o
         saldo NÃO é controlado — a baixa não debita a quantidade
         (não há estoque físico; o saldo cadastrado era nominal). */
      if (!item.soCusto) {
        inv[idx] = Object.assign({}, item, { qty: Math.max(0, (Number(item.qty) || 0) - qty) });
      }
      var mv = {
        id: uid('MV'), atId: opts.atId || null, itemId: item.id, itemName: item.name,
        unit: item.unit, tipo: 'Saída', qty: qty, delta: -qty, custo: cItem,
        data: dateStr, ts: now.getTime(), isoDate: todayISO(),
        responsavel: vet, obs: motivo, motivo: motivo,
      };
      novos.push(mv);
      baixados.push(item.id);
    });
    if (novos.length) {
      store.inventory = inv;
      store.inventoryMoves = novos.concat(movesArr);
      if (!data && global.VtStore) global.VtStore.setData({ inventory: inv, inventoryMoves: store.inventoryMoves });
    }
    return { custo: round2(custo), baixados: baixados, faltantes: faltantes, moves: novos };
  }

  /* ---------- estornarMovimentoEstoque (Rodada Bloco 2, p68) ----------
     Desfaz UM movimento de estoque COM RASTRO: cria o movimento
     inverso (tipo 'Estorno', delta oposto, custo oposto, estornoDe =
     id do original) e marca o original com estornado: true +
     estornadoPor. O saldo volta pelo delta inverso (piso 0); item
     soCusto não tem saldo controlado — só o rastro nasce, como na
     baixa. NÃO persiste: muta o snapshot `data` (inventory +
     inventoryMoves) e o chamador persiste uma vez, no mesmo padrão
     do baixarEstoque com snapshot.
     Guardas: movimento inexistente, já estornado ou sendo ele mesmo
     um estorno → { ok: false, motivo } sem tocar em nada (estorno
     é de uso único, como a baixa).
     Fronteira: estornar o movimento NÃO desfaz o fechamento
     financeiro do atendimento (receita/custo do fechamento são do
     estorno de atendimento — Bloco 1). Serve para corrigir baixa
     errada pontual (baixa manual, compra, outra saída, consumo
     lançado a mais) mantendo o histórico auditável. */
  function estornarMovimentoEstoque(data, moveId, opts) {
    opts = opts || {};
    if (!data) return { ok: false, motivo: 'snapshot data obrigatório' };
    var moves = (data.inventoryMoves || []).slice();
    var orig = null;
    for (var i = 0; i < moves.length; i++) { if (moves[i] && moves[i].id === moveId) { orig = moves[i]; break; } }
    if (!orig) return { ok: false, motivo: 'movimento não encontrado' };
    if (orig.estornado) return { ok: false, motivo: 'movimento já estornado' };
    if (orig.estornoDe || orig.tipo === 'Estorno') return { ok: false, motivo: 'um estorno não pode ser estornado' };
    var delta = Number(orig.delta) || 0;
    if (!delta) return { ok: false, motivo: 'movimento sem delta' };
    var vet = opts.vet || (global.vtCurrentVet ? global.vtCurrentVet() : 'Equipe');
    var now = new Date();
    var dateStr = now.toLocaleDateString('pt-BR') + ' ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    var inv = (data.inventory || []).slice();
    var idx = -1;
    for (var k = 0; k < inv.length; k++) { if (inv[k].id === orig.itemId) { idx = k; break; } }
    if (idx >= 0 && !inv[idx].soCusto) {
      inv[idx] = Object.assign({}, inv[idx], { qty: Math.max(0, (Number(inv[idx].qty) || 0) - delta) });
      data.inventory = inv;
    }
    var est = {
      id: uid('MV'), atId: orig.atId || null, itemId: orig.itemId || null, itemName: orig.itemName,
      unit: orig.unit, tipo: 'Estorno', qty: Number(orig.qty) || Math.abs(delta), delta: -delta,
      custo: orig.custo !== undefined && orig.custo !== null ? -parseMoney(orig.custo) : 0,
      data: dateStr, ts: now.getTime(), isoDate: todayISO(),
      responsavel: vet, obs: 'Estorno de movimento — ' + (orig.obs || orig.motivo || orig.tipo || ''),
      motivo: 'Estorno', estornoDe: orig.id,
    };
    var marcados = moves.map(function (m) {
      return (m && m.id === orig.id) ? Object.assign({}, m, { estornado: true, estornadoPor: est.id }) : m;
    });
    data.inventoryMoves = [est].concat(marcados);
    return { ok: true, estorno: est, original: Object.assign({}, orig, { estornado: true, estornadoPor: est.id }) };
  }

  /* ---------- jaFechado ----------
     Verdadeiro quando o atendimento já tem fechamento (no objeto ou
     no snapshot) ou já existe lançamento de receita com esse atId. */
  function jaFechado(at, data) {
    if (!at || !at.id) return false;
    if (at.fechamento && at.fechamento.atId === at.id) return true;
    var d = data || {};
    var stored = (d.atendimentos || []).find(function (a) { return a.id === at.id; });
    if (stored && stored.fechamento && stored.fechamento.atId === at.id) return true;
    var txs = ((d.fin || {}).tx || []);
    for (var i = 0; i < txs.length; i++) {
      if (txs[i].atId === at.id && txs[i].kind === 'receita') return true;
    }
    return false;
  }

  function fechamentoExistente(at, data) {
    var d = data || {};
    if (at.fechamento && at.fechamento.atId === at.id) return at.fechamento;
    var stored = (d.atendimentos || []).find(function (a) { return a.id === at.id; });
    if (stored && stored.fechamento) return stored.fechamento;
    var txs = (((d.fin || {}).tx) || []).filter(function (t) { return t.atId === at.id && t.kind === 'receita'; });
    if (txs.length) {
      return {
        atId: at.id, total: round2(txs.reduce(function (s, t) { return s + parseMoney(t.value); }, 0)),
        desconto: 0, taxa: 0, forma: txs[0].method || null, parcelas: txs[0].parcelas || 1,
        pago: txs.every(function (t) { return t.status === 'pago'; }),
        lancamentoIds: txs.map(function (t) { return t.id; }), em: txs[0].date || null,
      };
    }
    return null;
  }

  /* ---------- finalizarAtendimento IDEMPOTENTE ----------
     at: atendimento (objeto). data: snapshot do VtStore (obrigatório;
     é MUTADO: atendimentos, fin.tx, inventory, inventoryMoves,
     orcamentos — o chamador persiste com UM setData).
     opts: { items?, vaccines?, pago?, forma?, formaPadrao?,
             parcelas?, modo?: 'agregado'|'porItem',
             incluirOrcamento?, orcamentoSomenteSemProcedimentos?,
             incluirVendas?, vet? }
     - Se já existir fechamento com o mesmo atId (ou receita com
       atId), retorna { duplicado: true, fechamento } SEM criar nada.
     - Monta atendimento.itens[] (§13b), baixa o estoque dos insumos
       dos itens, cria 1 lançamento agregado (padrão) OU 1 por item
       em fin.tx[], sempre com atId + itemIds, method = ID,
       status pago/pendente conforme opts.pago, paidAt quando pago.
     - Grava atendimento.fechamento {atId, total, desconto, taxa,
       forma, parcelas, pago, lancamentoIds, em}.
     - Orçamento aprovado vira 1 item agregado dentro do fechamento
       (só 1) e 1 registro em d.orcamentos[] (dedup por atId).
     Retorna { duplicado, at, fechamento, lancamentos, custoEstoque,
     faltantesEstoque }. Não persiste sozinho. */
  function finalizarAtendimento(at, data, opts) {
    opts = opts || {};
    if (!at || !at.id) throw new Error('finalizarAtendimento: atendimento sem id');
    if (!data) throw new Error('finalizarAtendimento: snapshot data obrigatório');
    if (jaFechado(at, data)) {
      var ex = fechamentoExistente(at, data);
      var stored = (data.atendimentos || []).find(function (a) { return a.id === at.id; });
      return { duplicado: true, at: stored || at, fechamento: ex, lancamentos: [], custoEstoque: 0, faltantesEstoque: [] };
    }

    var items = (opts.items || montarItens(at, {
      vaccines: opts.vaccines, incluirOrcamento: opts.incluirOrcamento,
      orcamentoSomenteSemProcedimentos: opts.orcamentoSomenteSemProcedimentos,
      incluirVendas: opts.incluirVendas,
      // Rodada Bloco 2 (p68): catálogo do snapshot p/ resolver o kit
      // de medicamentos legados do catálogo (svcId sem snapshot).
      serviceCatalog: data.serviceCatalog || [],
    })).map(function (it) {
      return Object.assign({}, it, {
        atId: at.id, patientId: at.patientId || it.patientId || null,
        valorUnit: parseMoney(it.valorUnit), valor: parseMoney(it.valor),
        desconto: parseMoney(it.desconto), custo: parseMoney(it.custo),
        qtd: Number(it.qtd) || 1, status: it.status || 'realizado',
      });
    });
    // Custo de terceiros (Rodada Custo Real): soma ao custo dos itens
    // de Procedimento/Cirurgia/Orçamento UMA vez (snapshot da linha ou
    // serviço por refId) e fica separado em item.terceiros para a
    // decomposição. Não muda nenhum valor cobrado.
    aplicarTerceiros(items, at, data);
    // Deslocamento (Rodada Deslocamento): recalculado aqui, dos campos
    // do atendimento + parâmetros vigentes no snapshot — nunca do
    // `custo` que a tela gravou. Entra como item sintético de VALOR 0:
    // soma em todo Σ itens.custo (resumo do atendimento, lucro, painel
    // ABC) sem tocar o total cobrado (o total abaixo só soma `valor`,
    // e o modo porItem ignora itens de valor 0). A linha é RECOMPOSTA
    // a cada fechamento (remove a anterior) para nunca duplicar.
    var custoDesl = custoDeslocamento(at, data);
    items = items.filter(function (it) { return it.tipo !== 'Deslocamento'; });
    if (custoDesl > 0) {
      items.push({
        id: 'desl', atId: at.id, patientId: at.patientId || null, tipo: 'Deslocamento', refId: null,
        nome: 'Deslocamento', qtd: 1, valorUnit: 0, desconto: 0, valor: 0,
        custo: custoDesl, insumos: [], status: 'realizado',
      });
    }
    // Aluguel de clínica parceira (Rodada Custo Real): mesmo desenho
    // do Deslocamento — item sintético de VALOR 0 com o custo do
    // aluguel (consultório/retorno ou centro cirúrgico pelo modelo
    // da clínica), recomposto a cada fechamento para nunca duplicar.
    // O período (Espaço Vet) cobra uma vez por dia por clínica: a
    // linha dos demais fechamentos do dia nasce com custo 0 e a
    // referência no nome.
    var temProcFech = items.some(function (i) { return i.tipo === 'Procedimento' || i.tipo === 'Cirurgia' || i.tipo === 'Orçamento'; });
    var alu = custoAluguel(at, data, { temProcedimento: temProcFech, items: items });
    items = items.filter(function (it) { return it.tipo !== 'Aluguel'; });
    if (alu) {
      items.push({
        id: 'alu', atId: at.id, patientId: at.patientId || null, tipo: 'Aluguel', refId: null,
        nome: alu.nome, qtd: 1, valorUnit: 0, desconto: 0, valor: 0,
        custo: alu.valor, insumos: [], status: 'realizado',
        parceiraId: alu.parceiraId, aluguelTipo: alu.tipo, periodoReferencia: !!alu.referencia,
      });
    }
    // Medicação da sedação (Rodada Custo Real): fármacos da Ficha
    // Anestésica vinculados ao estoque viram UM item sintético de
    // VALOR 0 com os insumos (itemId × dose em mL) — a baixa sai do
    // mecanismo único abaixo, uma única vez, e o custo (dose × custo
    // por unidade de uso) entra na decomposição como 'medicação'.
    var sed = custoSedacao(at, data);
    items = items.filter(function (it) { return it.sintetico !== 'sedacao'; });
    if (sed.insumos.length) {
      items.push({
        id: 'sed', atId: at.id, patientId: at.patientId || null, tipo: 'Medicamento', refId: null,
        nome: 'Sedação — ' + sed.nomes.join(', '), qtd: 1, valorUnit: 0, desconto: 0, valor: 0,
        custo: sed.custo, insumos: sed.insumos, status: 'realizado', sintetico: 'sedacao',
      });
    }
    /* Rodada Ficha Completa (Parte F — causa raiz): o desconto global
       do fechamento é SÓ o desconto explícito do fechamento
       (opts.desconto). A versão anterior caía para
       `at.orcamento.desconto` quando o chamador não passava desconto —
       e nenhum chamador passa: o desconto de um orçamento NÃO aprovado
       (ex.: abatimento combinado p/ o procedimento futuro) zerava o
       total de uma consulta paga e NENHUM lançamento nascia
       (caso Flock, 12/12/2026: itens 380 − desconto 380 = 0).
       O desconto do orçamento reduz apenas o item agregado do próprio
       orçamento (montarItens/orcamentoLiquido). */
    var descontoGlobal = parseMoney(opts.desconto !== undefined ? opts.desconto : 0);
    var total = Math.max(0, round2(items.reduce(function (s, it) { return s + parseMoney(it.valor); }, 0) - descontoGlobal));

    var forma = normalizarMethod(opts.forma !== undefined ? opts.forma : (at.formaPagamento || null));
    if (!forma && opts.formaPadrao) forma = normalizarMethod(opts.formaPadrao);
    var parcelas = Number(opts.parcelas) || 1;
    if (forma === 'credito' && parcelas > 1) forma = 'credito_parc';
    var pago = !!opts.pago;
    // Taxa de maquininha (Rodada Custo Real, Parte 5): calculada pela
    // configuração ÚNICA de taxas do app (window.vtPayFee —
    // vt-financeiro.jsx: método × parcelas; crédito parcelado 10x =
    // 12%). Sem a função carregada, taxa 0 (comportamento anterior).
    // A taxa NUNCA é embutida no valor cobrado: com recebimento no
    // fechamento (pago), ela nasce em taxaMaquininha/valorLiquido de
    // cada lançamento e como custo separado em fin.tx (mesmo desenho
    // da baixa manual, vtDarBaixaFin); pendente, fica só a previsão
    // em fechamento.taxa — a baixa futura segue dona da taxa real.
    var taxaPct = (global.vtPayFee && forma) ? (Number(global.vtPayFee(forma, parcelas)) || 0) : 0;
    var taxaVal = (taxaPct > 0 && total > 0) ? round2(total * taxaPct / 100) : 0;
    var hoje = todayISO();
    var status = pago ? 'pago' : 'pendente';
    // Rodada 2 (item 5): data do recebimento informada na Finalizar
    // ("Pagamento já recebido" + forma + data). Sem ela, hoje.
    var paidAt = pago ? (opts.paidAt || hoje) : null;

    // Baixa de estoque dos insumos dos itens (por itemId).
    var insumos = [];
    items.forEach(function (it) {
      (it.insumos || []).forEach(function (ins) {
        if (ins && ins.itemId) insumos.push({ itemId: ins.itemId, qty: (parseQty(ins.qty) || 1) * (Number(it.qtd) || 1) });
      });
    });
    var baixa = baixarEstoque(data, insumos, {
      atId: at.id, motivo: 'Atendimento — ' + (at.patientName || at.id), vet: opts.vet || at.vet,
    });

    // Lançamentos financeiros (sempre com atId + itemIds, method = ID).
    // Rodada Bloco 1 (p67): o lançamento grava o VETERINÁRIO do
    // atendimento (vet) — sem ele, o painel "Receita por
    // veterinário" era 100% "Sem veterinário". E forma/parcelas só
    // existem COM pagamento: pendente nasce com method/parcelas
    // null (a previsão segue em fechamento.forma/parcelas; quem
    // grava a forma real é a baixa, vtDarBaixaFin) — fim do
    // "1x · PIX" exibido antes de o cliente pagar.
    var modo = opts.modo === 'porItem' ? 'porItem' : 'agregado';
    var fin = data.fin || { tx: [] };
    var novosTx = [];
    var patientName = at.patientName || '';
    if (total > 0) {
      if (modo === 'porItem') {
        var txItens = items.filter(function (it) { return parseMoney(it.valor) > 0; });
        var taxaDistribuida = 0;
        txItens.forEach(function (it, ix) {
          var vIt = parseMoney(it.valor);
          var taxaIt = 0;
          if (pago && taxaVal > 0) {
            taxaIt = ix === txItens.length - 1 ? round2(taxaVal - taxaDistribuida) : round2(taxaVal * vIt / total);
            taxaDistribuida = round2(taxaDistribuida + taxaIt);
          }
          novosTx.push({
            id: uid('T'), atId: at.id, patientId: at.patientId || null, itemIds: [it.id], kind: 'receita',
            cat: catDe(it.tipo), desc: (it.nome || it.tipo) + ' — ' + patientName,
            patient: patientName, value: vIt, desconto: parseMoney(it.desconto),
            taxaMaquininha: taxaIt, valorLiquido: round2(vIt - taxaIt),
            vet: opts.vet || at.vet || null,
            method: pago ? forma : null, parcelas: pago ? parcelas : null, date: hoje, status: status, paidAt: paidAt,
          });
        });
      } else {
        var catAgreg = 'Procedimento';
        var primeiro = items.filter(function (it) { return parseMoney(it.valor) > 0; })[0];
        if (primeiro) catAgreg = catDe(primeiro.tipo);
        novosTx.push({
          id: uid('T'), atId: at.id, patientId: at.patientId || null, itemIds: items.map(function (it) { return it.id; }),
          kind: 'receita', cat: catAgreg, desc: (at.type || 'Atendimento') + ' — ' + patientName,
          patient: patientName, value: total, desconto: descontoGlobal,
          taxaMaquininha: pago ? taxaVal : 0, valorLiquido: round2(total - (pago ? taxaVal : 0)),
          vet: opts.vet || at.vet || null,
          method: pago ? forma : null, parcelas: pago ? parcelas : null, date: hoje, status: status, paidAt: paidAt,
        });
      }
    }

    // Decomposição do fechamento (Rodada Custo Real, Parte 5):
    // receita − insumos − medicação − deslocamento − aluguel −
    // terceiros = resultado antes da taxa; − taxa = sobra líquida.
    var decFech = decomposicaoDeItens(items, total);
    var fechamento = {
      atId: at.id, total: total, desconto: descontoGlobal, taxa: taxaVal,
      forma: forma, parcelas: parcelas, pago: pago, pagoEm: paidAt,
      // Rodada 2 (item 2): valor ORIGINAL da consulta, gravado antes de
      // at.value ser sobrescrito pelo total — referência para auditoria
      // e para telas que precisem distinguir consulta de total.
      valorConsulta: parseMoney(at.value),
      // Rodada Deslocamento: custo de deslocamento deste fechamento
      // (0 quando o atendimento não tem deslocamento lançado).
      custoDeslocamento: custoDesl,
      // Rodada Custo Real: custo de aluguel da parceira e o retrato da
      // decomposição no fechamento (a leitura viva é
      // decomposicaoFechamento, que prefere a taxa real da baixa).
      custoAluguel: alu ? alu.valor : 0,
      custos: { insumos: decFech.insumos, medicacao: decFech.medicacao, deslocamento: decFech.deslocamento, aluguel: decFech.aluguel, terceiros: decFech.terceiros },
      resultadoAntesTaxa: decFech.resultadoAntesTaxa,
      sobraLiquida: round2(decFech.resultadoAntesTaxa - taxaVal),
      lancamentoIds: novosTx.map(function (t) { return t.id; }), em: nowISO(),
      // Rodada Integridade (p72): IDs dos movimentos de estoque DESTE
      // fechamento — a reabertura (reabrirAtendimento) estorna
      // exatamente estes movimentos, sem adivinhar por data/atId.
      estoqueMovIds: (baixa.moves || []).map(function (m) { return m && m.id; }).filter(Boolean),
    };

    var updatedAt = Object.assign({}, at, {
      status: 'finalizado', itens: items, fechamento: fechamento,
      value: moneyFmt(total), formaPagamento: forma,
    });
    // Grava o custo calculado junto dos campos lançados (exibição e
    // auditoria; o núcleo sempre recalcula a partir de km/pedágio/
    // estacionamento + parâmetros, nunca deste valor).
    if (at.deslocamento) {
      updatedAt.deslocamento = Object.assign({}, at.deslocamento, { custo: custoDesl });
    }
    var lista = (data.atendimentos || []).slice();
    var idx = -1;
    for (var i = 0; i < lista.length; i++) { if (lista[i].id === at.id) { idx = i; break; } }
    if (idx >= 0) lista[idx] = updatedAt; else lista.unshift(updatedAt);
    data.atendimentos = lista;
    /* Rodada Preço/Fluxo (p60): o agendamento ligado ao atendimento
       (at._agId — gravado nas conversões da Agenda) vira 'Realizado'
       no MESMO fechamento. Antes só o caminho "Baixa completa" da
       lista de Atendimentos marcava o evento, num bloco local; a
       finalização pelo prontuário (aba Finalizar), a rápida e o
       "Cobrar" deixavam o evento 'Pendente' para sempre — e o
       paciente aparecia duplicado no Dashboard (atendimento
       "Realizado" + evento "Aguardando"). Quem persiste é o
       chamador, junto das demais chaves do snapshot. */
    if (at._agId && Array.isArray(data.agendaAppts)) {
      data.agendaAppts = data.agendaAppts.map(function (ev) {
        return (ev && ev.id === at._agId && ev.status !== 'Realizado')
          ? Object.assign({}, ev, { status: 'Realizado' }) : ev;
      });
    }
    // Taxa recebida no fechamento: custo separado em fin.tx, com atId
    // (a baixa manual lança a dela sem atId; aqui o vínculo fica
    // explícito). Só com pago — pendente, a baixa futura lança a real.
    var txFinais = novosTx.slice();
    if (pago && taxaVal > 0 && novosTx.length) {
      var rotuloMetodo = forma;
      try { if (global.vtPayMethod) { var mm = global.vtPayMethod(forma); if (mm && mm.label) rotuloMetodo = mm.label; } } catch (e) { /* rótulo = id */ }
      txFinais.unshift({
        id: uid('T'), atId: at.id, itemIds: [], kind: 'custo',
        cat: 'Taxas de cartão',
        desc: 'Taxa ' + rotuloMetodo + ' (' + taxaPct + '%' + (parcelas > 1 ? ' · ' + parcelas + 'x' : '') + ') — ' + (at.type || 'Atendimento') + ' — ' + patientName,
        patient: patientName, value: taxaVal, desconto: 0,
        taxaMaquininha: 0, valorLiquido: taxaVal,
        method: forma, parcelas: parcelas, date: hoje, status: 'pago', paidAt: paidAt,
        origem: 'fechamento',
      });
    }
    // p72: o fechamento passa a conhecer TODOS os lançamentos que
    // criou (receitas + a taxa de cartão, quando houve) — é a lista
    // que a reabertura remove. lancamentoIds segue só com as receitas
    // (consumidores antigos leem assim).
    fechamento.txIds = txFinais.map(function (t) { return t.id; });
    data.fin = Object.assign({}, fin, { tx: txFinais.concat(fin.tx || []) });

    // Orçamento aprovado: 1 registro em d.orcamentos[] (dedup por atId).
    var orc = at.orcamento || {};
    if (orc.aprovado && (orc.items || []).length) {
      var orcs = (data.orcamentos || []).slice();
      var jaTem = orcs.some(function (o) { return o.atId === at.id; });
      if (!jaTem) {
        var orcTotal = round2((orc.items || []).reduce(function (s, it) {
          return s + parseMoney(it.valor) * (Number(it.qtd) || 1);
        }, 0));
        orcs.unshift({
          id: uid('OR'), atId: at.id, patientId: at.patientId || null,
          patientName: patientName, vet: at.vet || '', date: todayBR(),
          items: orc.items, total: orcTotal, status: 'aprovado',
        });
        data.orcamentos = orcs;
      }
    }

    return {
      duplicado: false, at: updatedAt, fechamento: fechamento,
      lancamentos: novosTx, custoEstoque: baixa.custo, faltantesEstoque: baixa.faltantes,
      custoDeslocamento: custoDesl, custoAluguel: alu ? alu.valor : 0,
      decomposicao: decomposicaoFechamento(updatedAt, data),
    };
  }

  /* ---------- reabrirAtendimento (Rodada Integridade, p72) ----------
     O caminho NOMEADO para corrigir um atendimento já finalizado:
     reverte TODOS os efeitos do fechamento, de forma rastreável, e
     devolve o atendimento ao estado editável — fechar de novo depois
     refaz os efeitos pelo finalizarAtendimento (idempotente).
     Muta o snapshot `data` no mesmo contrato do fechamento
     (atendimentos, fin.tx, inventory, inventoryMoves, orcamentos,
     agendaAppts); quem chama persiste com UM setData.
     Reversões:
       - Financeiro: os lançamentos do fechamento (fechamento.txIds;
         legado: lancamentoIds + a taxa com origem 'fechamento') são
         REMOVIDOS. Recusa se QUALQUER receita vinculada já estiver
         paga/recebida — dinheiro baixado não se desfaz por aqui
         (o caminho é o estorno/ajuste no Financeiro).
       - Estoque: cada movimento da baixa (fechamento.estoqueMovIds;
         legado: movimentos 'Saída' com este atId na janela do
         fechamento, ainda não estornados) ganha um CONTRAMOVIMENTO
         'Entrada' com estornoDe=<id original> e o original é marcado
         estornado:true — nada é apagado do histórico de movimentos.
         Saldo volta só de item que não é soCusto (a baixa dele
         também não debitou).
       - Orçamentos: o registro criado pelo fechamento (dedup por
         atId) é removido.
       - Agenda: o evento ligado (at._agId) marcado 'Realizado' pelo
         fechamento volta a 'Pendente'.
       - Atendimento: status volta a 'em_andamento', value volta ao
         valor da consulta (fechamento.valorConsulta), itens ficam
         (seguem editáveis e são a fonte do próximo fechamento) e o
         histórico da reabertura fica em at.reaberturas[].
     Retorna { erro } em caso de recusa, ou
     { at, fechamentoAnterior, txRemovidas, estoqueEstornado }. */
  function reabrirAtendimento(at, data, opts) {
    opts = opts || {};
    if (!at || !at.id) return { erro: 'Atendimento sem identificação — nada foi alterado.' };
    if (!data) return { erro: 'Snapshot obrigatório — nada foi alterado.' };
    var stored = (data.atendimentos || []).find(function (a) { return a.id === at.id; }) || at;
    var fech = (stored.fechamento && stored.fechamento.atId === stored.id) ? stored.fechamento : null;
    if (!fech) return { erro: 'Este atendimento não tem fechamento registrado — nada há para reabrir.' };

    // 1) Lançamentos vinculados ao fechamento.
    var fin = data.fin || {};
    var txs = (fin.tx || []).slice();
    var idsFech = (fech.txIds && fech.txIds.length) ? fech.txIds : (fech.lancamentoIds || []);
    var vinculadas = txs.filter(function (t) {
      if (!t) return false;
      if (idsFech.indexOf(t.id) >= 0) return true;
      // Legado (fechamento sem txIds): a taxa do fechamento não está
      // em lancamentoIds — entra pelo vínculo atId+origem.
      return t.atId === at.id && t.kind === 'custo' && t.origem === 'fechamento';
    });
    // Receita com este atId fora da lista do fechamento também é
    // efeito financeiro deste atendimento fechado: entra na conta.
    txs.forEach(function (t) {
      if (t && t.atId === at.id && t.kind === 'receita' && vinculadas.indexOf(t) < 0) vinculadas.push(t);
    });
    var receitaPaga = vinculadas.filter(function (t) { return t.kind === 'receita' && txPago(t); });
    if (receitaPaga.length) {
      return { erro: 'Este fechamento já foi recebido (pago) no Financeiro — a reabertura não desfaz dinheiro baixado. Para corrigir, use o estorno/ajuste no Financeiro.' };
    }

    // 2) Movimentos de estoque da baixa.
    var moves = (data.inventoryMoves || []).slice();
    var inv = (data.inventory || []).slice();
    var alvoIds = (fech.estoqueMovIds && fech.estoqueMovIds.length) ? fech.estoqueMovIds : null;
    var emMs = fech.em ? Date.parse(fech.em) : NaN;
    var alvo = moves.filter(function (m) {
      if (!m || m.estornado) return false;
      if (alvoIds) return alvoIds.indexOf(m.id) >= 0;
      // Legado: baixa do fechamento = 'Saída' com este atId, criada
      // na mesma operação (janela de 10 min antes do carimbo do
      // fechamento até 1 min depois — a baixa precede o carimbo).
      if (m.atId !== at.id || m.tipo !== 'Saída') return false;
      if (isNaN(emMs)) return false;
      return (m.ts || 0) >= emMs - 10 * 60 * 1000 && (m.ts || 0) <= emMs + 60 * 1000;
    });
    var vet = opts.vet || (global.vtCurrentVet ? global.vtCurrentVet() : 'Equipe');
    var now = new Date();
    var dateStr = now.toLocaleDateString('pt-BR') + ' ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    var contras = [];
    alvo.forEach(function (m) {
      var qty = Number(m.qty) || Math.abs(Number(m.delta) || 0);
      if (qty <= 0) return;
      var idx = -1;
      for (var k = 0; k < inv.length; k++) { if (inv[k].id === m.itemId) { idx = k; break; } }
      if (idx >= 0 && !inv[idx].soCusto) {
        inv[idx] = Object.assign({}, inv[idx], { qty: (Number(inv[idx].qty) || 0) + qty });
      }
      m.estornado = true;
      m.estornadoEm = nowISO();
      contras.push({
        id: uid('MV'), atId: at.id, itemId: m.itemId, itemName: m.itemName,
        unit: m.unit, tipo: 'Entrada', qty: qty, delta: qty, custo: m.custo || 0,
        data: dateStr, ts: now.getTime(), isoDate: todayISO(),
        responsavel: vet, obs: 'Reabertura de atendimento — estorno da baixa do fechamento',
        motivo: 'Reabertura', estornoDe: m.id,
      });
    });

    // 3) Aplica as remoções no snapshot.
    data.fin = Object.assign({}, fin, { tx: txs.filter(function (t) { return vinculadas.indexOf(t) < 0; }) });
    data.inventory = inv;
    data.inventoryMoves = contras.concat(moves);
    if (Array.isArray(data.orcamentos)) {
      data.orcamentos = data.orcamentos.filter(function (o) { return !o || o.atId !== at.id; });
    }
    if (stored._agId && Array.isArray(data.agendaAppts)) {
      data.agendaAppts = data.agendaAppts.map(function (ev) {
        return (ev && ev.id === stored._agId && ev.status === 'Realizado')
          ? Object.assign({}, ev, { status: 'Pendente' }) : ev;
      });
    }

    // 4) O atendimento reaberto.
    var reaberto = Object.assign({}, stored);
    delete reaberto.fechamento;
    reaberto.status = 'em_andamento';
    /* Os itens do fechamento viram a fonte editável: montarItens/
       buildChargeItems só leem at.itens sem fechamento quando
       _itensEditados está marcado — sem a marca, a reabertura
       perderia os itens (e os insumos) e o refechamento não
       baixaria o estoque de novo. */
    reaberto._itensEditados = true;
    if (fech.valorConsulta != null) reaberto.value = fech.valorConsulta;
    reaberto.reaberturas = (stored.reaberturas || []).concat([{
      em: nowISO(), por: vet, totalAnterior: fech.total,
      formaAnterior: fech.forma || null,
      lancamentosRemovidos: vinculadas.map(function (t) { return t.id; }),
      estoqueEstornado: alvo.map(function (m) { return m.id; }),
    }]);
    data.atendimentos = (data.atendimentos || []).map(function (a) { return a.id === at.id ? reaberto : a; });
    if (!data.atendimentos.some(function (a) { return a.id === at.id; })) data.atendimentos.unshift(reaberto);

    return {
      at: reaberto, fechamentoAnterior: fech,
      txRemovidas: vinculadas.map(function (t) { return t.id; }),
      estoqueEstornado: alvo.map(function (m) { return m.id; }),
    };
  }

  /* ---------- calcularTotais: contrato das telas (P0-2, integração) ----------
     As telas (Dashboard, Finanças, Relatórios) chamam
     window.VtFlow.calcularTotais({ tx, ats, patients, ym, start, end })
     e esperam { fatMes, fatMesPago, fatMesPendente, custoMes, ticket,
     ticketN, taxaRetorno, retornoNum, retornoDen, procMes } — ver
     vt-app.jsx (vtKpiCalc/vtKpiResolve). Este adaptador implementa
     EXATAMENTE esse contrato (mesmas definições do fallback local das
     telas) e devolve também as chaves legadas, para qualquer chamador
     funcionar. A forma legada calcularTotais(tx, opts) continua
     existindo para os chamadores internos. Sem este adaptador o
     caminho canônico nunca era usado: as telas chamavam com um objeto
     (não um array) e esperavam a chave fatMes — o fallback local
     assumia sempre. */
  function txISOof(t) {
    var d = (t && (t.date || t.paidAt || '')) || '';
    if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
    var m = String(d).match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? (m[3] + '-' + m[2] + '-' + m[1]) : '';
  }
  /* ---------- Rodada Financeiro Real (p35): FONTE ÚNICA de
     "lançamento pago e sua data" ----------
     Antes cada tela escolhia a própria base: o KPI canônico e o
     Dashboard agrupavam o RECEBIDO pelo date (lançamento), a Visão
     Geral misturava date e paidAt na mesma tela, e o Fluxo usava
     paidAt mas só aceitava status 'pago'. Resultado: a baixa de um
     pendente antigo não aparecia como recebida em nenhuma tela de
     resumo (o dinheiro "sumia" no mês em que entrou).
     Definições únicas a partir daqui, consumidas por TODAS as
     visões (Dashboard, Visão Geral, Fluxo, DRE):
       - txPago(t): status 'pago' OU 'recebido' (as duas grafias
         que o app grava/aceita — baixa manual grava 'pago');
       - txDataPagamento(t): paidAt || date, normalizada p/ ISO
         (aceita legado dd/mm/aaaa) — a data do CAIXA;
       - txDataLancamento(t): date || paidAt, normalizada — a data
         de COMPETÊNCIA (faturamento continua por ela). */
  function txISOData(s) {
    if (!s) return '';
    var str = String(s);
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    var m = str.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? (m[3] + '-' + m[2] + '-' + m[1]) : '';
  }
  function txPago(t) { return !!t && (t.status === 'pago' || t.status === 'recebido'); }
  function txDataPagamento(t) { return t ? txISOData(t.paidAt || t.date || '') : ''; }
  function txDataLancamento(t) { return t ? txISOData(t.date || t.paidAt || '') : ''; }
  function atISOof(a) {
    var s = (a && (a.dataISO || a.date || '')) || '';
    var m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return String(s).slice(0, 10);
  }
  /* ---------- Rodada Bloco 1 (p67): TICKET MÉDIO ÚNICO ----------
     Definição única, consumida pelo contrato de KPIs (Visão Geral
     e Dashboard), pelas Projeções e espelhada na ficha do
     responsável: ticket médio = Σ receitas PAGAS (status
     pago/recebido) ÷ nº de ATENDIMENTOS PAGOS distintos —
     distintos por atId; lançamento sem atId conta como 1
     atendimento. Pendentes e cancelados NUNCA entram (nem no
     valor, nem na contagem): é dinheiro RECEBIDO por visita
     realizada e paga. Quem chama recorta o período (a função não
     filtra data). */
  function ticketMedioInfo(txs) {
    var pagas = (txs || []).filter(function (t) { return t && (t.kind === 'receita' || t.type === 'entrada') && txPago(t); });
    var total = round2(pagas.reduce(function (s, t) { return s + parseMoney(t.value); }, 0));
    var vistos = {};
    var visitas = 0;
    pagas.forEach(function (t) {
      if (t.atId) { if (!vistos[t.atId]) { vistos[t.atId] = 1; visitas += 1; } }
      else visitas += 1;
    });
    return { ticket: visitas ? round2(total / visitas) : 0, visitas: visitas, totalRecebido: total };
  }
  function calcularTotaisContrato(input) {
    input = input || {};
    var tx = input.tx || [];
    var ats = input.ats || [];
    var mes = input.ym || todayISO().slice(0, 7);
    var start = input.start || (mes + '-01');
    var end = input.end || todayISO();
    var rec = tx.filter(function (t) { return t && t.kind === 'receita'; });
    var recMes = rec.filter(function (t) { return txDataLancamento(t).slice(0, 7) === mes; });
    var soma = function (arr) { return round2(arr.reduce(function (s, t) { return s + parseMoney(t.value); }, 0)); };
    /* Rodada Financeiro Real (p35): fatMes/fatMesPendente seguem
       por COMPETÊNCIA (lançados no mês — é o faturamento), mas
       fatMesPago é o RECEBIDO DO MÊS em regime de CAIXA: receitas
       pagas cuja DATA DE PAGAMENTO (txDataPagamento) cai no mês,
       tenham sido lançadas quando forem. É o mesmo número da DRE
       em regime de caixa e do "recebido" da Visão Geral — antes
       este campo agrupava pela data de lançamento, então a baixa
       de um pendente de outro mês não aparecia no mês em que o
       dinheiro entrou. custoMes segue a mesma base de caixa:
       custos PAGOS com pagamento no mês (a "Despesas do mês" da
       Visão Geral e os Custos de caixa da DRE). */
    var fatMesPago = soma(rec.filter(function (t) { return txPago(t) && txDataPagamento(t).slice(0, 7) === mes; }));
    var fatMesPendente = soma(recMes.filter(function (t) { return t.status === 'pendente'; }));
    var fatMes = round2(soma(recMes.filter(function (t) { return txPago(t); })) + fatMesPendente);
    var custoMes = soma(tx.filter(function (t) { return t && t.kind === 'custo' && txPago(t) && txDataPagamento(t).slice(0, 7) === mes; }));
    var recPeriodo = rec.filter(function (t) { var iso = txISOof(t); return iso >= start && iso <= end; });
    /* Rodada Bloco 1 (p67): ticket ÚNICO (ticketMedioInfo) — só
       receitas PAGAS do período ÷ atendimentos pagos distintos.
       Antes: Σ de TODAS as receitas (pago+pendente+cancelado) ÷ nº
       de lançamentos — o "ticket" incluía dinheiro nunca recebido
       e cancelamentos, e um atendimento porItem com 3 lançamentos
       contava como 3 visitas. */
    var ticketInfo = ticketMedioInfo(recPeriodo);
    var ticketN = ticketInfo.visitas;
    var ticket = ticketInfo.ticket;
    /* p69 (Bloco 5): taxa de retorno — só atendimento FINALIZADO
       conta (antes entrava todo não-cancelado: agendado e em
       andamento inflavam numerador e denominador), e retorno =
       2+ datas DISTINTAS do mesmo paciente no período (dois
       atendimentos no mesmo dia não são dois retornos). */
    var porPaciente = {};
    ats.filter(function (a) {
      return a && a.status === 'finalizado' &&
        (function () { var iso = atISOof(a); return iso >= start && iso <= end; })();
    }).forEach(function (a) {
      if (!a.patientId) return;
      porPaciente[a.patientId] = porPaciente[a.patientId] || {};
      porPaciente[a.patientId][atISOof(a)] = true;
    });
    var retornoDen = Object.keys(porPaciente).length;
    var retornoNum = Object.keys(porPaciente).filter(function (k) { return Object.keys(porPaciente[k]).length > 1; }).length;
    var taxaRetorno = retornoDen ? Math.round((retornoNum / retornoDen) * 100) : 0;
    var procMes = ats.filter(function (a) { return a && a.status === 'finalizado' && atISOof(a).slice(0, 7) === mes; }).length;
    return {
      fatMes: fatMes, fatMesPago: fatMesPago, fatMesPendente: fatMesPendente, custoMes: custoMes,
      ticket: ticket, ticketN: ticketN, taxaRetorno: taxaRetorno, retornoNum: retornoNum, retornoDen: retornoDen, procMes: procMes,
      // chaves legadas (compatibilidade com a forma calcularTotais(tx, opts))
      mes: mes, faturamentoTotal: fatMes, faturamentoPago: fatMesPago, faturamentoPendente: fatMesPendente,
      ticketMedioGeral: ticket, ticketMedioPago: ticket,
      pacientesComRetorno: retornoNum, pacientesComAtendimento: retornoDen, procedimentosMes: procMes,
    };
  }
  function calcularTotaisDispatch(a, b) {
    if (a && typeof a === 'object' && !Array.isArray(a) && ('tx' in a || 'ats' in a)) return calcularTotaisContrato(a);
    return calcularTotais(a, b);
  }

  global.vtFlow = {
    VERSION: VERSION,
    localISO: localISO,
    todayISO: todayISO,
    parseMoney: parseMoney,
    normalizarMethod: normalizarMethod,
    txPago: txPago,
    txDataPagamento: txDataPagamento,
    txDataLancamento: txDataLancamento,
    calcularTotais: calcularTotaisDispatch,
    ticketMedioInfo: ticketMedioInfo,
    montarItens: montarItens,
    orcamentoLiquido: orcamentoLiquido,
    viagemParams: viagemParams,
    custoDeslocamento: custoDeslocamento,
    custoAluguel: custoAluguel,
    resolverParceira: resolverParceira,
    custoSedacao: custoSedacao,
    farmacosSedacao: farmacosSedacao,
    decomposicaoFechamento: decomposicaoFechamento,
    VIAGEM_DEFAULTS: VIAGEM_DEFAULTS,
    baixarEstoque: baixarEstoque,
    estornarMovimentoEstoque: estornarMovimentoEstoque,
    finalizarAtendimento: finalizarAtendimento,
    reabrirAtendimento: reabrirAtendimento,
    jaFechado: jaFechado,
    fechamentoExistente: fechamentoExistente,
  };
  // Alias com V maiúsculo: as telas usam window.VtFlow.calcularTotais
  // e window.VtFlow.parseMoney (ver vt-app.jsx). Sem este alias o
  // caminho canônico nunca era encontrado e o fallback local assumia.
  global.VtFlow = global.vtFlow;
})(typeof window !== 'undefined' ? window : this);
