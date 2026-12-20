/* ============================================================
   VetTooth Pro — Vacinação
   Registro de vacinas + controle de aplicadas e agendadas.
   Protocolos vacinais (cães, gatos, equinos, bovinos):
     - Filhotes: série inicial com reforços a cada 21–30 dias
     - Reforços anuais (rotina) e semestrais (algumas)
   Referências de prática clínica (WSAVA p/ pequenos animais;
   calendários de equinos/bovinos).
   ============================================================ */
const { useState: vUse, useRef: vRef } = React;

/* ---- mapeia espécie do paciente p/ grupo de protocolo ---- */
function vacSpeciesGroup(species) {
  const s = (species || '').toLowerCase();
  if (/gato|felin/.test(s)) return 'gato';
  if (/cavalo|equ|égua|egua|potr/.test(s)) return 'equino';
  if (/boi|vaca|bovin|bezerr|novilh/.test(s)) return 'bovino';
  return 'cao';
}

/* ---- intervalos de protocolo (em dias) ---- */
const VAC_INTERVALS = [
  { id: 'dose_unica', label: 'Dose única', days: 0 },
  { id: 'serie_30', label: 'Série filhote — reforço 21–30 dias', days: 28 },
  { id: 'semestral', label: 'Semestral (6 meses)', days: 182 },
  { id: 'anual', label: 'Anual (12 meses)', days: 365 },
];

/* ---- catálogo de vacinas por espécie ---- */
const VAC_CATALOG = {
  cao: [
    { nome: 'V10 / V8 (Polivalente)', proto: 'serie_30', doses: 'Cinomose, parvovirose, hepatite, parainfluenza, lepto', obs: 'Filhotes: 3–4 doses a partir de 6–8 sem, reforço a cada 21–30 dias até 16 sem. Adulto: anual.' },
    { nome: 'Antirrábica', proto: 'anual', doses: 'Raiva', obs: 'A partir de 12 sem. Reforço anual.' },
    { nome: 'Tosse dos canis (Bordetella)', proto: 'anual', doses: 'Bordetella / parainfluenza', obs: 'Anual; semestral em alto risco (creches, hotéis).' },
    { nome: 'Giárdia', proto: 'serie_30', doses: 'Giardia lamblia', obs: '2 doses com 21 dias; reforço anual.' },
    { nome: 'Leishmaniose', proto: 'serie_30', doses: 'Leishmania', obs: '3 doses com 21 dias; reforço anual. Teste prévio.' },
    { nome: 'Gripe canina (Influenza)', proto: 'serie_30', doses: 'Influenza H3N2/H3N8', obs: '2 doses com 21 dias; reforço anual.' },
  ],
  gato: [
    { nome: 'Quíntupla felina (V5)', proto: 'serie_30', doses: 'Rinotraqueíte, calicivirose, panleucopenia, clamidiose, FeLV', obs: 'A partir de 8 sem, reforço a cada 21–30 dias até 16 sem. Anual.' },
    { nome: 'Tríplice felina (V3)', proto: 'serie_30', doses: 'Rinotraqueíte, calicivirose, panleucopenia', obs: 'Série inicial filhote; reforço anual.' },
    { nome: 'Antirrábica', proto: 'anual', doses: 'Raiva', obs: 'A partir de 12 sem. Reforço anual.' },
    { nome: 'Leucemia felina (FeLV)', proto: 'serie_30', doses: 'FeLV', obs: '2 doses com 21 dias; teste FeLV prévio. Anual.' },
  ],
  equino: [
    { nome: 'Influenza equina', proto: 'semestral', doses: 'Influenza A/equi', obs: 'Série inicial 2 doses (21–30 dias); reforço semestral.' },
    { nome: 'Tétano', proto: 'anual', doses: 'Clostridium tetani', obs: 'Série inicial 2 doses; reforço anual.' },
    { nome: 'Encefalomielite (EEE/WEE)', proto: 'anual', doses: 'Encefalomielites', obs: 'Anual; semestral em região endêmica.' },
    { nome: 'Raiva', proto: 'anual', doses: 'Raiva', obs: 'Reforço anual.' },
    { nome: 'Rinopneumonite (EHV-1/4)', proto: 'semestral', doses: 'Herpesvírus equino', obs: 'Éguas gestantes: 5º, 7º e 9º mês. Demais: semestral.' },
  ],
  bovino: [
    { nome: 'Febre aftosa', proto: 'semestral', doses: 'Vírus da febre aftosa', obs: 'Conforme campanha oficial (semestral).' },
    { nome: 'Brucelose (B19/RB51)', proto: 'dose_unica', doses: 'Brucella abortus', obs: 'Fêmeas de 3 a 8 meses, dose única (obrigatória).' },
    { nome: 'Raiva', proto: 'anual', doses: 'Raiva', obs: 'Reforço anual; área de morcego hematófago.' },
    { nome: 'Clostridioses (Polivalente)', proto: 'serie_30', doses: 'Carbúnculo, gangrena, enterotoxemia', obs: '2 doses iniciais (30 dias); reforço anual.' },
    { nome: 'IBR / BVD', proto: 'serie_30', doses: 'Rinotraqueíte / diarreia viral bovina', obs: '2 doses (30 dias); reforço anual.' },
  ],
};

/* ---- datas (DD/MM/AAAA) ---- */
function vParse(d) { const m = (d || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; }
function vFmt(date) { return date.toLocaleDateString('pt-BR'); }
function vAddDays(d, days) { const x = new Date(d); x.setDate(x.getDate() + days); return x; }
function vToday() { return new Date(new Date().toDateString()); }
function vStatus(prox) {
  const d = vParse(prox); if (!d) return null;
  const diff = Math.round((d - vToday()) / 864e5);
  if (diff < 0) return { cls: 'red', label: 'Atrasada', txt: `há ${Math.abs(diff)} dia(s)` };
  if (diff <= 30) return { cls: 'amber', label: 'Próxima', txt: `em ${diff} dia(s)` };
  return { cls: 'teal', label: 'Agendada', txt: vFmt(d) };
}
function vReminder(prox) { const d = vParse(prox); return d ? vFmt(vAddDays(d, -3)) : ''; }
/* registra a próxima dose na agenda da clínica/MV (mock de integração) */
window.vtScheduleVaccine = function (patient, vac) {
  if (!vac || !vac.proxima || !window.VtStore) return;
  const d = window.VtStore.getData() || {};
  const list = Array.isArray(d.vacAgenda) ? d.vacAgenda : [];
  window.VtStore.setData({ vacAgenda: [...list, { id: 'VA' + Date.now().toString(36), patientId: patient.id, patientName: patient.name, tipo: vac.tipo, date: vac.proxima, vet: vac.vet || '', reminder: vReminder(vac.proxima), confirmado: false }] });
};

/* ================================================================
   Rodada Vacinação (2026-12-12) — vacina DO ESTOQUE (§8 da spec).
   Helpers puros (sem window): recebem o snapshot `data` e devolvem
   dados — a tela chama com VtStore.getData() e o harness testa aqui.
   ================================================================ */
/* parse de dinheiro local (espelha vtFlow.parseMoney no essencial:
   número, 'R$ 1.234,56', '80,00', '80.00') */
function vacParseMoney(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
function vacRound2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
/* Validade do estoque é MM/AAAA (vt-estoque3); a da vacina é
   DD/MM/AAAA. Convenção: MM/AAAA vale até o ÚLTIMO dia do mês.
   Data completa passa direto; qualquer outro formato → ''. */
function vacExpToVencimento(exp) {
  const s = String(exp || '').trim();
  const full = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (full) return s;
  const mm = s.match(/^(\d{2})\/(\d{4})$/);
  if (mm) {
    const mes = Number(mm[1]); const ano = Number(mm[2]);
    if (mes < 1 || mes > 12) return '';
    const ultimo = new Date(ano, mes, 0).getDate();
    return String(ultimo).padStart(2, '0') + '/' + mm[1] + '/' + mm[2];
  }
  return '';
}
/* Opções de vacina DO ESTOQUE: união (dedup por id) de itens do
   inventário que (a) têm categoria 'Vacina', (b) têm "vacin" no
   nome, (c) têm o nome de uma vacina do protocolo (VAC_CATALOG), ou
   (d) são insumo de um serviço do Catálogo tipo 'Vacina' E têm
   categoria 'Vacina' ou 'Medicamento' (insumo de kit — seringa,
   álcool — é 'Insumo' e fica de fora: a opção é a DOSE, não o kit).
   Cada opção: { item, svc, saldo, disponivel }. svc = serviço
   'Vacina' vinculado (pelo insumo; senão por nome exato com o item).
   disponivel = saldo > 0 — sem saldo a opção é exibida desabilitada
   ("sem estoque"), nunca oferecida como aplicável. */
function vacStockOptions(data) {
  const d = data || {};
  const inv = Array.isArray(d.inventory) ? d.inventory : [];
  const svcs = (Array.isArray(d.serviceCatalog) ? d.serviceCatalog : []).filter((s) => s && s.tipo === 'Vacina');
  const svcPorInsumo = {};
  svcs.forEach((s) => (s.insumos || []).forEach((ins) => { if (ins && ins.itemId && !svcPorInsumo[ins.itemId]) svcPorInsumo[ins.itemId] = s; }));
  const protoNomes = {};
  Object.keys(VAC_CATALOG).forEach((g) => VAC_CATALOG[g].forEach((c) => { protoNomes[c.nome.trim().toLowerCase()] = 1; }));
  const out = []; const seen = {};
  inv.forEach((item) => {
    if (!item || !item.id || seen[item.id]) return;
    const nomeLow = (item.name || '').trim().toLowerCase();
    const ehVacina = item.categoria === 'Vacina' || /vacin/i.test(item.name || '') || !!protoNomes[nomeLow]
      || (!!svcPorInsumo[item.id] && (item.categoria === 'Vacina' || item.categoria === 'Medicamento'));
    if (!ehVacina) return;
    seen[item.id] = 1;
    const svc = svcPorInsumo[item.id] || svcs.find((s) => (s.nome || '').trim().toLowerCase() === (item.name || '').trim().toLowerCase()) || null;
    const saldo = Number(item.qty) || 0;
    out.push({ item, svc, saldo, disponivel: saldo > 0 });
  });
  out.sort((a, b) => (b.disponivel - a.disponivel) || String(a.item.name || '').localeCompare(String(b.item.name || '')));
  return out;
}
/* Dados puxados ao selecionar a vacina do estoque: nome, marca,
   lote e validade vêm do item; valor vem do serviço vinculado ou do
   preco_venda do item (só quando > 0 — sem preço configurado, o
   campo fica para digitar, regra da Rodada Orçamento); custo é o
   custo por unidade de uso do item (embalagem ÷ conteúdo). */
function vacFromStockItem(item, svc) {
  if (!item) return {};
  const nome = item.name || '';
  const proto = [];
  Object.keys(VAC_CATALOG).forEach((g) => VAC_CATALOG[g].forEach((c) => proto.push(c.nome)));
  const ehProto = proto.some((n) => n.trim().toLowerCase() === nome.trim().toLowerCase());
  const cont = Number(item.conteudo) > 0 ? Number(item.conteudo) : 1;
  const out = {
    itemId: item.id,
    tipo: ehProto ? nome : 'Outra',
    marca: item.marca || '',
    lote: item.lot || '',
    vencimento: vacExpToVencimento(item.exp),
    custo: vacRound2(vacParseMoney(item.cost) / cont),
    svcId: svc ? svc.id : undefined,
  };
  out.tipoCustom = ehProto ? '' : nome;
  const precoSvc = svc ? vacParseMoney(svc.preco) : 0;
  const precoItem = vacParseMoney(item.preco_venda);
  const valor = precoSvc > 0 ? precoSvc : precoItem;
  if (valor > 0) out.valor = valor;
  return out;
}
/* Rodada Ficha Limpa (2026-12-12): evidência mínima de APLICAÇÃO.
   Um registro novo de vacina só nasce com marca OU lote OU foto da
   etiqueta — alguma evidência de que a vacina foi aplicada de
   verdade. Sem a guarda, o formulário (que abre pré-preenchido com o
   primeiro item do protocolo sugerido e a data de hoje) salvava um
   registro "aplicado" completo sem nada digitado: foi assim que
   nasceu, em 06/12/2026, a "Influenza equina" fantasma do paciente
   P-1490 — formulário intocado salvo em paciente de teste. Vacina
   puxada do estoque preenche marca/lote do item e passa; a foto da
   etiqueta (fluxo da p20) também. Função pura — o harness testa aqui. */
function vacEvidenciaOk(f) {
  if (!f) return false;
  return !!(String(f.marca || '').trim() || String(f.lote || '').trim() || String(f.foto || '').trim());
}

/* Vínculo de estoque de um registro de vacina: quais itens a baixa
   do FECHAMENTO deve debitar e o que versões anteriores já baixaram
   na aplicação (estoqueBaixado). A baixa é ÚNICA, no fechamento
   (mecanismo do vt-flow) — a aplicação não baixa mais nada. */
function vacLinkEstoque(rec) {
  const r = rec || {};
  const baixados = Array.isArray(r.estoqueBaixado) ? r.estoqueBaixado : [];
  const ids = [];
  (r.insumos || []).forEach((ins) => { if (ins && ins.itemId && ids.indexOf(ins.itemId) < 0) ids.push(ins.itemId); });
  if (r.itemId && ids.indexOf(r.itemId) < 0) ids.push(r.itemId);
  const pendentes = ids.filter((id) => baixados.indexOf(id) < 0);
  return { temEstoque: ids.length > 0, baixados, pendentes };
}

/* Próximas doses de um paciente, em ordem — UMA fonte só: a aba
   Vacinação e o cartão de vacinas do Resumo (PrResumo) leem daqui.
   (Antes o Resumo tinha um cartão FIXO "V10 / Antirrábica — Em dia"
   para qualquer paciente, sem ler vacina nenhuma.) */
function vacAgendadas(vaccines) {
  return (vaccines || []).filter((v) => v.proxima).map((v) => ({ ...v, st: vStatus(v.proxima) }))
    .filter((v) => v.st).sort((a, b) => (vParse(a.proxima) || 0) - (vParse(b.proxima) || 0));
}
/* Lembrete de próxima dose pelo caminho que o app já usa nos outros
   envios manuais (WaTemplatesModal e as ações rápidas do Resumo):
   monta o link wa.me com o texto pronto para o usuário DISPARAR —
   nada é "enviado" automaticamente por aqui. Sem telefone do
   responsável, devolve null e a tela avisa em vez de fingir envio. */
function vacWaLembrete(patient, vac) {
  const phone = (patient && (patient.whats || patient.phone)) || '';
  if (!String(phone).replace(/\D/g, '')) return null;
  const msg = `Olá ${patient.owner || ''}! Lembrete: a próxima dose da vacina ${vac.tipo} de ${patient.name} está prevista para ${vac.proxima}. Agende com antecedência! 🐾`;
  const link = (typeof window !== 'undefined' && window.vtWaLink)
    ? window.vtWaLink(phone, msg)
    : ('https://wa.me/' + String(phone).replace(/\D/g, '') + '?text=' + encodeURIComponent(msg));
  return link ? { phone, msg, link } : null;
}

/* ---------- Aba Vacinação ---------- */
function VacinaTab({ p, vaccines, onSave, vet, atId }) {
  const [modal, setModal] = vUse(false);
  const list = [...vaccines].sort((a, b) => (vParse(b.aplicacao) || 0) - (vParse(a.aplicacao) || 0));
  const agendadas = vacAgendadas(vaccines);
  const atrasadas = agendadas.filter((v) => v.st.cls === 'red').length;
  const proximas = agendadas.filter((v) => v.st.cls === 'amber').length;

  const save = (entry) => {
    const isNew = !entry.id;
    // Carimba o atendimento de origem: só vacinas com atId entram na
    // cobrança DESTE atendimento (buildChargeItems/vt-flow) e em at.vacinas
    // (alerta do Dashboard). Sem atId, a vacina é do paciente, não do
    // atendimento — e nunca é cobrada de novo em outro atendimento.
    const saved = isNew
      ? { ...entry, id: 'VC' + Date.now().toString(36), atId: atId || entry.atId || undefined }
      : { ...entry, atId: entry.atId || atId || undefined };
    // Rodada Vacinação (2026-12-12): a baixa de estoque é ÚNICA e
    // acontece no FECHAMENTO do atendimento, pelo mecanismo do
    // vt-flow (montarItens → finalizarAtendimento → baixarEstoque),
    // como os itens do orçamento convertido (p17). Versões anteriores
    // baixavam TAMBÉM na aplicação (P0-4) e o fechamento baixava de
    // novo — vacina de catálogo era debitada 2×. A aplicação agora
    // não baixa nada: só registra o vínculo. `estoqueBaixado`
    // preserva o que versões anteriores já baixaram (a montagem dos
    // itens suprime esses itemIds — ver vt-flow.montarItens), e
    // `baixaPendente` marca o que o fechamento ainda vai debitar.
    // Sem vínculo com o estoque, a vacina é registrada mesmo assim
    // (semEstoque: true) — NÃO inventar estoque.
    const link = vacLinkEstoque(saved);
    saved.estoqueBaixado = link.baixados;
    saved.semEstoque = !link.temEstoque;
    saved.baixaPendente = link.pendentes.length > 0;
    if (entry.id) onSave(vaccines.map((v) => v.id === entry.id ? saved : v));
    else onSave([saved, ...vaccines]);
    setModal(false);
    if (saved.proxima) {
      window.vtScheduleVaccine(p, saved);
      window.vtToast(`Vacina registrada. Próxima dose agendada (${saved.proxima}) · lembrete ao responsável em ${vReminder(saved.proxima)}.${link.pendentes.length ? ' A baixa do estoque acontece na finalização do atendimento.' : ''}`, 'ok');
    } else if (link.pendentes.length) {
      window.vtToast('Vacina registrada — a baixa do estoque acontece na finalização do atendimento.', 'ok');
    } else {
      window.vtToast('Vacina registrada.', 'ok');
    }
  };
  // p29: excluir registro de vacina é ação clínica destrutiva — passa
  // pela confirmação padrão do app (vtConfirm, desde a p7), com a mesma
  // mensagem/estilo das demais exclusões. Cancelar não apaga nada;
  // confirmar apaga uma única vez. (Antes o ✕ apagava na hora.)
  const remove = async (v) => {
    if (window.vtConfirm) {
      const ok = await window.vtConfirm(`Excluir o registro da vacina ${v.tipo || ''}${v.aplicacao ? ` (aplicada em ${v.aplicacao})` : ''}? Esta ação não pode ser desfeita.`, { title: 'Excluir vacina', confirmLabel: 'Excluir' });
      if (!ok) return;
    }
    onSave(vaccines.filter((x) => x.id !== v.id));
  };

  return (
    <div>
      <div className="pr-sec-head">
        <div><h2 className="pr-h">Vacinação</h2><p className="pr-h-sub">Carteira de vacinas, protocolos e próximas doses de {p.name}</p></div>
        <button className="pr-qbtn primary" onClick={() => setModal({})}><VtIcon name="plus" size={16} /> Registrar vacina</button>
      </div>

      <div className="pr-4col pr-block">
        <div className="vt-card pr-tile"><span className="pr-tile-l">Aplicadas</span><span className="pr-tile-v">{vaccines.length}</span></div>
        <div className="vt-card pr-tile"><span className="pr-tile-l">Próximas (30 dias)</span><span className="pr-tile-v" style={{ color: proximas ? 'var(--amber)' : 'var(--ink)' }}>{proximas}</span></div>
        <div className="vt-card pr-tile"><span className="pr-tile-l">Atrasadas</span><span className="pr-tile-v" style={{ color: atrasadas ? 'var(--red)' : 'var(--ink)' }}>{atrasadas}</span></div>
        <div className="vt-card pr-tile"><span className="pr-tile-l">Próxima dose</span><span className="pr-tile-v" style={{ fontSize: 15 }}>{agendadas[0] ? agendadas[0].proxima : '—'}</span></div>
      </div>

      <div className="pr-block">
        <p className="pr-block-title"><VtIcon name="calendar" size={15} /> Próximas doses & agendadas</p>
        {agendadas.length === 0 ? <p className="pr-empty">Nenhuma dose agendada. Ao registrar uma vacina, a próxima dose é calculada pelo protocolo.</p> : (
          <div className="vac-sched">
            {agendadas.map((v) => (
              <div key={v.id} className={`vac-sched-row ${v.st.cls}`}>
                <span className="vac-dot" />
                <div style={{ flex: 1 }}><b>{v.tipo}</b><i>{(VAC_INTERVALS.find((x) => x.id === v.protocolo) || {}).label || v.protocolo} · 📅 na agenda · lembrete ao responsável em {vReminder(v.proxima)}</i></div>
                <span className="vac-due">{v.proxima}</span>
                <span className={`vt-tag ${v.st.cls === 'red' ? 'red' : v.st.cls === 'amber' ? 'amber' : 'teal'}`}>{v.st.label} · {v.st.txt}</span>
                <button className="pr-qbtn" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => { const r = vacWaLembrete(p, v); if (!r) { window.vtToast('Responsável sem número de WhatsApp cadastrado.', 'err'); return; } window.open(r.link, '_blank', 'noopener'); }}>💬 Avisar no WhatsApp</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pr-block">
        <p className="pr-block-title"><VtIcon name="receipt" size={15} /> Vacinas aplicadas</p>
        <div className="vt-card vt-sec" style={{ padding: 0, overflow: 'hidden' }}>
          {list.length === 0 ? <p className="pr-empty">Nenhuma vacina registrada.</p> : (
            <table className="pr-dtable vac-table">
              <thead><tr><th>Vacina</th><th>Aplicação</th><th>Marca · Lote</th><th>Validade</th><th>Próxima</th><th>Etiqueta</th><th></th></tr></thead>
              <tbody>
                {list.map((v) => (
                  <tr key={v.id} className="vac-applied">
                    <td><b style={{ fontWeight: 700 }}>{v.tipo}</b></td>
                    <td className="vt-muted">{v.aplicacao}<br /><span style={{ fontSize: 11.5 }}>{v.vet}</span></td>
                    <td>{v.marca || '—'}<br /><span className="vt-muted" style={{ fontSize: 11.5 }}>Lote {v.lote || '—'}</span></td>
                    <td className="vt-muted">{v.vencimento || '—'}</td>
                    <td>{v.proxima ? <span className="vt-tag teal">{v.proxima}</span> : '—'}</td>
                    <td>{v.foto ? <img src={v.foto} alt="etiqueta" className="vac-thumb" onClick={() => window.open(v.foto, '_blank')} /> : <span className="vt-muted" style={{ fontSize: 11.5 }}>—</span>}</td>
                    <td><button className="pr-del-btn" onClick={() => remove(v)}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modal && <VacinaModal p={p} vet={vet} entry={modal.id ? modal : null} onClose={() => setModal(false)} onSave={save} />}
    </div>
  );
}

/* ---------- Modal de registro de vacina ---------- */
function VacinaModal({ p, vet, entry, onClose, onSave }) {
  const group = vacSpeciesGroup(p.species);
  const catalog = VAC_CATALOG[group] || VAC_CATALOG.cao;
  const [f, setF] = vUse(() => {
    if (entry) return entry;
    const proto = catalog[0].proto;
    const interval = VAC_INTERVALS.find((x) => x.id === proto);
    const today = window.PR.todayBR();
    const base = vParse(today);
    const proxima = (interval && interval.days > 0 && base) ? vFmt(vAddDays(base, interval.days)) : '';
    return {
      tipo: catalog[0].nome, protocolo: proto, marca: '', lote: '',
      fabricacao: '', vencimento: '', aplicacao: today, vet: vet || '',
      proxima, foto: '', obs: '', itemId: '',
    };
  });
  const s = (k) => (val) => setF((p2) => ({ ...p2, [k]: val }));
  const inp = vRef(null);
  const cat = catalog.find((c) => c.nome === f.tipo);

  /* Rodada Vacinação: vacinas DO ESTOQUE (item com saldo puxa nome,
     marca, lote, validade, valor e custo — o usuário só confere e
     sobe a foto da etiqueta). Sem seleção, o fluxo é o manual de
     sempre. As opções vêm do snapshot atual da store. */
  const stockOpts = vacStockOptions(window.VtStore ? window.VtStore.getData() : null);
  const selOpt = stockOpts.find((o) => o.item.id === f.itemId) || null;
  const applyStock = (itemId) => {
    const opt = stockOpts.find((o) => o.item.id === itemId);
    if (!opt) return;
    const pulled = vacFromStockItem(opt.item, opt.svc);
    setF((p2) => {
      const next = { ...p2, ...pulled };
      const c = catalog.find((x) => x.nome === next.tipo);
      if (c) next.protocolo = c.proto;
      return recalc(next);
    });
  };
  const clearStock = () => setF((p2) => ({ ...p2, itemId: '', svcId: undefined }));

  // ao mudar tipo/protocolo/aplicação → recalcula próxima dose
  const recalc = (next) => {
    const interval = VAC_INTERVALS.find((x) => x.id === next.protocolo);
    const base = vParse(next.aplicacao);
    if (interval && interval.days > 0 && base) next.proxima = vFmt(vAddDays(base, interval.days));
    else next.proxima = '';
    return next;
  };
  const setTipo = (nome) => { const c = catalog.find((x) => x.nome === nome); setF((p2) => recalc({ ...p2, tipo: nome, protocolo: c ? c.proto : p2.protocolo })); };
  const setProto = (id) => setF((p2) => recalc({ ...p2, protocolo: id }));
  const setAplic = (d) => setF((p2) => recalc({ ...p2, aplicacao: d }));

  const onFile = (e) => {
    const file = e.target.files[0]; if (!file) return;
    e.target.value = '';
    // Rodada Vacinação: a foto da etiqueta passa pelo preparo de
    // anexos da p18 (reduz foto grande de celular/iPad p/ JPEG,
    // teto de 4 MB, HEIC→JPEG onde o navegador decodifica; recusa
    // sempre com mensagem — falha nunca é silenciosa). Sem o helper
    // (ordem de carga), vale a leitura direta de antes.
    if (window.vtPrepAnexoFile) {
      window.vtPrepAnexoFile(file, (arq, erro) => {
        if (erro) { window.vtToast(erro, 'err'); return; }
        if (arq && arq.preview) s('foto')(arq.preview);
      });
      return;
    }
    const r = new FileReader(); r.onload = () => s('foto')(r.result); r.readAsDataURL(file);
  };
  const submit = () => {
    if (!f.tipo) { window.vtToast('Selecione o tipo de vacina.', 'err'); return; }
    // Rodada Ficha Limpa: registro NOVO exige evidência mínima de
    // aplicação (marca, lote ou foto da etiqueta) — sem ela, o
    // formulário default criaria uma vacina "aplicada" que nunca
    // existiu. Edição de registro existente não é bloqueada.
    if (!entry && !vacEvidenciaOk(f)) { window.vtToast('Para registrar uma vacina APLICADA, informe ao menos a marca, o lote ou a foto da etiqueta. Sem essa evidência o registro não é salvo.', 'err'); return; }
    // Serviço do Catálogo: com vacina do estoque selecionada, o
    // vínculo é pelo ITEM (serviço cujos insumos contêm o itemId);
    // sem seleção, casamento por NOME EXATO com o tipo (nunca
    // substring: 'V10' casava com qualquer coisa que contivesse
    // V10 — auditoria §4). Sem serviço, svcId fica vazio: a baixa,
    // quando há, é pelo itemId direto — sempre no fechamento.
    const svcList = window.vtServiceCatalog ? window.vtServiceCatalog('Vacina') : [];
    const svcMatch = (f.itemId ? svcList.find((sv) => (sv.insumos || []).some((ins) => ins && ins.itemId === f.itemId)) : null)
      || svcList.find((sv) => (sv.nome || '').trim().toLowerCase() === f.tipo.trim().toLowerCase())
      || (f.itemId && selOpt ? selOpt.svc : null);
    const parseV = (v) => window.vtFlow ? window.vtFlow.parseMoney(v) : (Number(v) || 0);
    const toSave = { ...f, valor: f.valor !== undefined ? f.valor : (svcMatch ? parseV(svcMatch.preco) : 0), custo: f.custo !== undefined ? f.custo : (svcMatch ? parseV(svcMatch.custo) : 0), svcId: svcMatch ? svcMatch.id : undefined,
      itemId: f.itemId || undefined,
      // Insumos do serviço (por itemId): a baixa é no FECHAMENTO,
      // pelo montarItens/finalizarAtendimento — nunca na aplicação.
      insumos: (svcMatch && svcMatch.insumos) ? svcMatch.insumos.map((ins) => ({ itemId: ins.itemId, qty: ins.qty || 1 })) : [] };
    onSave(toSave);
  };

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 620, maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <h3>{entry ? 'Editar vacina' : 'Registrar vacina'} · {p.name}</h3>
        <p>Espécie identificada: <b>{p.species}</b> — protocolos sugeridos automaticamente.</p>

        {/* Rodada Vacinação: vacina DO ESTOQUE puxa os dados do item
            (nome, marca, lote, validade, valor, custo). Sem saldo, a
            opção aparece desabilitada ("sem estoque"). Sem seleção,
            o registro é manual, como sempre foi. */}
        <label className="pr-field" style={{ marginBottom: 14 }}><span>Vacina do estoque <i style={{ color: 'var(--teal-d)', fontStyle: 'normal', fontSize: 11 }}>— opcional; puxa os dados do item</i></span>
          <select value={f.itemId || ''} onChange={(e) => { const v = e.target.value; if (v) applyStock(v); else clearStock(); }}>
            <option value="">— Manual / fora do estoque —</option>
            {f.itemId && !selOpt && <option value={f.itemId}>{f.tipoCustom || f.tipo} (registro atual)</option>}
            {stockOpts.map((o) => (
              <option key={o.item.id} value={o.item.id} disabled={!o.disponivel}>
                {o.item.name} · saldo {o.saldo} {o.item.unit || 'un'}{o.item.lot ? ' · lote ' + o.item.lot : ''}{o.disponivel ? '' : ' · sem estoque'}
              </option>
            ))}
          </select>
        </label>
        {selOpt ? (
          <p className="vt-ai-note" style={{ marginBottom: 14 }}><VtIcon name="check" size={15} /> Do estoque: <b>{selOpt.item.name}</b> · saldo {selOpt.saldo} {selOpt.item.unit || 'un'} — confira os dados puxados abaixo e suba a foto da etiqueta. A baixa do estoque acontece na finalização do atendimento. <button type="button" className="pr-qbtn" style={{ padding: '3px 9px', fontSize: 11.5, marginLeft: 6 }} onClick={clearStock}>desvincular</button></p>
        ) : (stockOpts.length === 0 && (
          <p className="vt-muted" style={{ fontSize: 12, margin: '-6px 0 14px' }}>Nenhuma vacina em estoque — registre manualmente abaixo, ou cadastre o produto no Estoque com a categoria Vacina.</p>
        ))}

        <div className="pr-fieldrow c2">
          <label className="pr-field"><span>Tipo de vacina</span>
            <select value={f.tipo} onChange={(e) => setTipo(e.target.value)}>
              {catalog.map((c) => <option key={c.nome}>{c.nome}</option>)}
              <option>Outra</option>
            </select>
          </label>
          <label className="pr-field"><span>Protocolo vacinal</span>
            <select value={f.protocolo} onChange={(e) => setProto(e.target.value)}>
              {VAC_INTERVALS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
            </select>
          </label>
        </div>
        {f.tipo === 'Outra' && <label className="pr-field" style={{ marginBottom: 14 }}><span>Nome da vacina</span><input value={f.tipoCustom || ''} maxLength={80} onChange={(e) => setF((p2) => ({ ...p2, tipoCustom: e.target.value, tipo: e.target.value || 'Outra' }))} placeholder="Nome da vacina" /></label>}
        {cat && cat.obs && <p className="vt-ai-note" style={{ marginBottom: 14 }}><VtIcon name="spark" size={15} /> {cat.doses}. {cat.obs}</p>}

        <div className="pr-fieldrow c2">
          <label className="pr-field"><span>Marca / fabricante</span><input value={f.marca} maxLength={40} onChange={(e) => s('marca')(e.target.value)} placeholder="Ex.: Zoetis, MSD, Ceva" /></label>
          <label className="pr-field"><span>Lote</span><input value={f.lote} maxLength={30} onChange={(e) => s('lote')(e.target.value)} placeholder="Ex.: ABC1234" /></label>
        </div>
        <div className="pr-fieldrow c3">
          <label className="pr-field"><span>Fabricação</span><VtField value={f.fabricacao} onChange={s('fabricacao')} mask="date" placeholder="DD/MM/AAAA" /></label>
          <label className="pr-field"><span>Vencimento</span><VtField value={f.vencimento} onChange={s('vencimento')} mask="date" placeholder="DD/MM/AAAA" /></label>
          <label className="pr-field"><span>Data de aplicação</span><VtField value={f.aplicacao} onChange={setAplic} mask="date" placeholder="DD/MM/AAAA" /></label>
        </div>
        <div className="pr-fieldrow c2">
          <label className="pr-field"><span>Veterinário</span><input value={f.vet} maxLength={80} onChange={(e) => s('vet')(e.target.value)} placeholder="Responsável pela aplicação" /></label>
          <label className="pr-field"><span>Próxima dose <i style={{ color: 'var(--teal-d)', fontStyle: 'normal' }}>(auto)</i></span><VtField value={f.proxima} onChange={s('proxima')} mask="date" placeholder="—" /></label>
        </div>

        <label className="pr-field" style={{ marginBottom: 14 }}><span>Foto da etiqueta da vacina</span>
          <div className="vac-photo" onClick={() => inp.current && inp.current.click()}>
            {f.foto ? <img src={f.foto} alt="etiqueta" /> : <span><VtIcon name="plus" size={20} /> Enviar foto da etiqueta</span>}
            <input ref={inp} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
          </div>
        </label>

        <div className="pr-fieldrow c2" style={{ marginBottom: 8 }}>
          <label className="pr-field"><span>Valor cobrado (R$) <i style={{ color: 'var(--teal-d)', fontStyle: 'normal', fontSize: 11 }}>— preenche automaticamente pelo catálogo</i></span><input className="num" value={f.valor || ''} onChange={(e) => s('valor')(parseFloat(e.target.value.replace(',', '.')) || 0)} placeholder="0,00" /></label>
          <label className="pr-field"><span>Custo (R$)</span><input className="num" value={f.custo || ''} onChange={(e) => s('custo')(parseFloat(e.target.value.replace(',', '.')) || 0)} placeholder="0,00" /></label>
        </div>

        <label className="pr-field" style={{ marginBottom: 4 }}><span>Observações</span><textarea value={f.obs} onChange={(e) => s('obs')(e.target.value)} placeholder="Reações, local de aplicação, observações..." /></label>

        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={submit}>Salvar vacina</button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { VacinaTab, VacinaModal, vacSpeciesGroup, VAC_CATALOG, VAC_INTERVALS, vacStockOptions, vacFromStockItem, vacLinkEstoque, vacExpToVencimento, vacEvidenciaOk });
