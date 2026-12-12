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

  function todayISO() { return new Date().toISOString().slice(0, 10); }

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
       - ticketMedioPago: faturamentoPago / nº de receitas pagas no mês
         (0 se nenhuma). ticketMedioGeral: total / nº de receitas no mês.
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
      ticketMedioPago: pagas.length ? round2(faturamentoPago / pagas.length) : 0,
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
      var porPaciente = {};
      fin.forEach(function (a) {
        if (a.patientId) porPaciente[a.patientId] = (porPaciente[a.patientId] || 0) + 1;
      });
      var comAt = Object.keys(porPaciente).length;
      var comRet = Object.keys(porPaciente).filter(function (k) { return porPaciente[k] > 1; }).length;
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
          custo: parseMoney(it.custo), insumos: it.insumos || [], status: it.status || 'realizado',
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
        custo: parseMoney(o.custo), insumos: o.insumos || [], status: o.status || 'realizado',
      });
    };

    // Consulta — sempre presente (valor pode ser 0); o financeiro ignora valor 0.
    add({ id: 'c0', tipo: 'Consulta', nome: at.type || 'Consulta', valorUnit: parseMoney(at.value), valor: parseMoney(at.value), custo: 0 });

    (at.procedimentos || []).forEach(function (p, i) {
      if (!p.nome) return;
      add({ id: 'p' + i, tipo: 'Procedimento', refId: p.svcId || p.refId || null, nome: p.nome,
        valorUnit: p.valor, valor: p.valor, custo: p.custo, insumos: p.insumos || [] });
    });
    (at.medicamentos || []).forEach(function (m, i) {
      if (!m.nome) return;
      var label = m.nome + (m.dose ? ' · ' + m.dose : '') + (m.via ? ' (' + m.via + ')' : '') + (m.qtd ? ' ×' + m.qtd : '');
      var qty = Number(m.qtd) || 1;
      add({ id: 'm' + i, tipo: 'Medicamento', refId: m.svcId || m.refId || null, nome: label,
        qtd: qty, valorUnit: m.valor, valor: round2(parseMoney(m.valor) * qty),
        custo: round2(parseMoney(m.custo) * qty), insumos: m.insumos || [] });
    });
    (at.cirurgias || []).forEach(function (c, i) {
      if (!c.procedimento) return;
      add({ id: 'cr' + i, tipo: 'Cirurgia', nome: c.procedimento + (c.anestesia ? ' · ' + c.anestesia : ''),
        valorUnit: c.valor, valor: c.valor, custo: c.custo, insumos: c.insumos || [] });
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
      var orcTotal = round2((orc.items || []).reduce(function (s, it) {
        return s + parseMoney(it.valor) * (Number(it.qtd) || 1);
      }, 0));
      var orcCusto = round2((orc.items || []).reduce(function (s, it) {
        return s + parseMoney(it.custo) * (Number(it.qtd) || 1);
      }, 0));
      if (orcTotal > 0) {
        add({ id: 'it-orc', tipo: 'Orçamento', nome: 'Orçamento aprovado',
          valorUnit: orcTotal, valor: orcTotal, custo: orcCusto, insumos: [] });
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
    })).map(function (it) {
      return Object.assign({}, it, {
        atId: at.id, patientId: at.patientId || it.patientId || null,
        valorUnit: parseMoney(it.valorUnit), valor: parseMoney(it.valor),
        desconto: parseMoney(it.desconto), custo: parseMoney(it.custo),
        qtd: Number(it.qtd) || 1, status: it.status || 'realizado',
      });
    });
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
    var descontoGlobal = parseMoney(opts.desconto !== undefined ? opts.desconto : (at.orcamento ? at.orcamento.desconto : 0));
    var total = Math.max(0, round2(items.reduce(function (s, it) { return s + parseMoney(it.valor); }, 0) - descontoGlobal));

    var forma = normalizarMethod(opts.forma !== undefined ? opts.forma : (at.formaPagamento || null));
    if (!forma && opts.formaPadrao) forma = normalizarMethod(opts.formaPadrao);
    var parcelas = Number(opts.parcelas) || 1;
    if (forma === 'credito' && parcelas > 1) forma = 'credito_parc';
    var pago = !!opts.pago;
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
    var modo = opts.modo === 'porItem' ? 'porItem' : 'agregado';
    var fin = data.fin || { tx: [] };
    var novosTx = [];
    var patientName = at.patientName || '';
    if (total > 0) {
      if (modo === 'porItem') {
        items.filter(function (it) { return parseMoney(it.valor) > 0; }).forEach(function (it) {
          novosTx.push({
            id: uid('T'), atId: at.id, itemIds: [it.id], kind: 'receita',
            cat: catDe(it.tipo), desc: (it.nome || it.tipo) + ' — ' + patientName,
            patient: patientName, value: parseMoney(it.valor), desconto: parseMoney(it.desconto),
            taxaMaquininha: 0, valorLiquido: parseMoney(it.valor),
            method: forma, parcelas: parcelas, date: hoje, status: status, paidAt: paidAt,
          });
        });
      } else {
        var catAgreg = 'Procedimento';
        var primeiro = items.filter(function (it) { return parseMoney(it.valor) > 0; })[0];
        if (primeiro) catAgreg = catDe(primeiro.tipo);
        novosTx.push({
          id: uid('T'), atId: at.id, itemIds: items.map(function (it) { return it.id; }),
          kind: 'receita', cat: catAgreg, desc: (at.type || 'Atendimento') + ' — ' + patientName,
          patient: patientName, value: total, desconto: descontoGlobal,
          taxaMaquininha: 0, valorLiquido: total,
          method: forma, parcelas: parcelas, date: hoje, status: status, paidAt: paidAt,
        });
      }
    }

    var fechamento = {
      atId: at.id, total: total, desconto: descontoGlobal, taxa: 0,
      forma: forma, parcelas: parcelas, pago: pago, pagoEm: paidAt,
      // Rodada 2 (item 2): valor ORIGINAL da consulta, gravado antes de
      // at.value ser sobrescrito pelo total — referência para auditoria
      // e para telas que precisem distinguir consulta de total.
      valorConsulta: parseMoney(at.value),
      // Rodada Deslocamento: custo de deslocamento deste fechamento
      // (0 quando o atendimento não tem deslocamento lançado).
      custoDeslocamento: custoDesl,
      lancamentoIds: novosTx.map(function (t) { return t.id; }), em: nowISO(),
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
    data.fin = Object.assign({}, fin, { tx: novosTx.concat(fin.tx || []) });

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
      custoDeslocamento: custoDesl,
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
  function atISOof(a) {
    var s = (a && (a.dataISO || a.date || '')) || '';
    var m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return String(s).slice(0, 10);
  }
  function calcularTotaisContrato(input) {
    input = input || {};
    var tx = input.tx || [];
    var ats = input.ats || [];
    var mes = input.ym || todayISO().slice(0, 7);
    var start = input.start || (mes + '-01');
    var end = input.end || todayISO();
    var rec = tx.filter(function (t) { return t && t.kind === 'receita'; });
    var recMes = rec.filter(function (t) { return txISOof(t).slice(0, 7) === mes; });
    var soma = function (arr) { return round2(arr.reduce(function (s, t) { return s + parseMoney(t.value); }, 0)); };
    var fatMesPago = soma(recMes.filter(function (t) { return t.status === 'pago' || t.status === 'recebido'; }));
    var fatMesPendente = soma(recMes.filter(function (t) { return t.status === 'pendente'; }));
    var fatMes = round2(fatMesPago + fatMesPendente);
    var custoMes = soma(tx.filter(function (t) { return t && t.kind === 'custo' && txISOof(t).slice(0, 7) === mes; }));
    var recPeriodo = rec.filter(function (t) { var iso = txISOof(t); return iso >= start && iso <= end; });
    var ticketN = recPeriodo.length;
    var ticket = ticketN ? round2(soma(recPeriodo) / ticketN) : 0;
    var recPeriodoPagos = recPeriodo.filter(function (t) { return t.status === 'pago' || t.status === 'recebido'; });
    var ticketPago = soma(recPeriodoPagos);
    var porPaciente = {};
    ats.filter(function (a) {
      return a && a.status !== 'arquivado' && a.status !== 'cancelado' &&
        (function () { var iso = atISOof(a); return iso >= start && iso <= end; })();
    }).forEach(function (a) { if (a.patientId) porPaciente[a.patientId] = (porPaciente[a.patientId] || 0) + 1; });
    var retornoDen = Object.keys(porPaciente).length;
    var retornoNum = Object.keys(porPaciente).filter(function (k) { return porPaciente[k] > 1; }).length;
    var taxaRetorno = retornoDen ? Math.round((retornoNum / retornoDen) * 100) : 0;
    var procMes = ats.filter(function (a) { return a && a.status === 'finalizado' && atISOof(a).slice(0, 7) === mes; }).length;
    return {
      fatMes: fatMes, fatMesPago: fatMesPago, fatMesPendente: fatMesPendente, custoMes: custoMes,
      ticket: ticket, ticketN: ticketN, taxaRetorno: taxaRetorno, retornoNum: retornoNum, retornoDen: retornoDen, procMes: procMes,
      // chaves legadas (compatibilidade com a forma calcularTotais(tx, opts))
      mes: mes, faturamentoTotal: fatMes, faturamentoPago: fatMesPago, faturamentoPendente: fatMesPendente,
      ticketMedioGeral: ticket, ticketMedioPago: recPeriodoPagos.length ? round2(ticketPago / recPeriodoPagos.length) : 0,
      pacientesComRetorno: retornoNum, pacientesComAtendimento: retornoDen, procedimentosMes: procMes,
    };
  }
  function calcularTotaisDispatch(a, b) {
    if (a && typeof a === 'object' && !Array.isArray(a) && ('tx' in a || 'ats' in a)) return calcularTotaisContrato(a);
    return calcularTotais(a, b);
  }

  global.vtFlow = {
    VERSION: VERSION,
    parseMoney: parseMoney,
    normalizarMethod: normalizarMethod,
    calcularTotais: calcularTotaisDispatch,
    montarItens: montarItens,
    viagemParams: viagemParams,
    custoDeslocamento: custoDeslocamento,
    VIAGEM_DEFAULTS: VIAGEM_DEFAULTS,
    baixarEstoque: baixarEstoque,
    finalizarAtendimento: finalizarAtendimento,
    jaFechado: jaFechado,
    fechamentoExistente: fechamentoExistente,
  };
  // Alias com V maiúsculo: as telas usam window.VtFlow.calcularTotais
  // e window.VtFlow.parseMoney (ver vt-app.jsx). Sem este alias o
  // caminho canônico nunca era encontrado e o fallback local assumia.
  global.VtFlow = global.vtFlow;
})(typeof window !== 'undefined' ? window : this);
