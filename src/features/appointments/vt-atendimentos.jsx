/* ============================================================
   VetTooth Pro — Atendimentos (lista + prontuário eletrônico)
   ============================================================ */

/* Lista de histórico de atendimentos de um paciente */
function AtendimentoHistory({ list, onOpen }) {
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  if (!list || list.length === 0) return <p className="vt-empty" style={{ padding: '8px 0' }}>Nenhum atendimento registrado ainda.</p>;
  /* Rodada Ficha Completa (Parte B): cada atendimento mostra o valor
     TOTAL e o status de pagamento — antes exibia a.value cru (o valor
     original da consulta, sem formato: "310") e nenhum status. Valor
     pela MESMA regra do Resumo do prontuário (fechamento.total →
     Σ itens → value); pagamento pelas tx de receita vinculadas por
     atId (a leitura do Financeiro), com fallback p/ fechamento.pago
     em fechamentos sem lançamento. Tipo resolvido como na ficha. */
  const dH = (window.VtStore && window.VtStore.getData()) || {};
  const txsH = (dH.fin && dH.fin.tx) || [];
  const pmH = (v) => (window.vtFlow && window.vtFlow.parseMoney) ? window.vtFlow.parseMoney(v) : (Number(String(v == null ? '' : v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')) || 0);
  const valorTotalH = (a) => {
    if (a.fechamento && a.fechamento.total !== null && a.fechamento.total !== undefined && a.fechamento.total !== '') return pmH(a.fechamento.total);
    if (Array.isArray(a.itens) && a.itens.length) return a.itens.reduce((s, it) => s + pmH(it && (it.valor !== null && it.valor !== undefined ? it.valor : it.valorUnit)), 0);
    return pmH(a.value);
  };
  const pagtoH = (a) => {
    const txs = txsH.filter((t) => t && t.atId === a.id && t.kind === 'receita');
    if (txs.length) return txs.some((t) => t.status === 'pendente') ? 'pendente' : 'pago';
    if (a.fechamento) return a.fechamento.pago ? 'pago' : 'pendente';
    return null;
  };
  return (
    <div className="vt-at-timeline">
      {list.map((a) => {
        const vTot = valorTotalH(a);
        const pg = pagtoH(a);
        return (
        <div key={a.id} className={`vt-at-item${onOpen ? ' clickable' : ''}`} onClick={onOpen ? () => onOpen(a) : undefined}>
          <span className="vt-at-line"><span className="vt-at-bullet" style={{ background: a.vetColor || '#14a8a0' }} /></span>
          <div className="vt-at-body">
            <div className="vt-at-top">
              <span className="vt-at-type">{window.vtTipoConsulta ? window.vtTipoConsulta(a, dH.consultTypes || []) : a.type}</span>
              <span className="vt-at-date">{fmtDate(a.date)}{onOpen ? <VtIcon name="chevron" size={14} /> : null}</span>
            </div>
            <div className="vt-at-proc">{a.procedure}</div>
            <div className="vt-at-meta">
              <span style={{ color: a.vetColor }}>● {a.vet}</span>
              {a.weight && a.weight !== '—' && <span>· {a.weight}</span>}
              {vTot > 0 && <span className="vt-at-val">{window.vtMoney ? window.vtMoney(vTot) : ('R$ ' + vTot.toFixed(2).replace('.', ','))}</span>}
              {pg === 'pago' && <span className="pf-proc-ok">Pago</span>}
              {pg === 'pendente' && <span className="pf-proc-pend">Pendente</span>}
            </div>
            {a.notes && <div className="vt-at-notes">{a.notes}</div>}
          </div>
        </div>
        );
      })}
    </div>
  );
}

/* Rodada Ficha Limpa (2026-12-12): o PR_SAMPLES saiu — era um
   "exemplo clínico pré-preenchido" (anamnese, exame físico, prescrições
   e procedimentos de demonstração) mesclado sobre o atendimento ao
   abri-lo, para "fazer um atendimento parecer real". Prontuário de
   demonstração injetado sobre registro de verdade é exatamente a
   classe de informação fantasma que esta rodada elimina: abrir um
   atendimento agora mostra SÓ o que foi registrado nele. */

/* ---------- helpers de mês (fechamento / histórico) ---------- */
const VT_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function vtMesLabel(d) { return VT_MESES[d.getMonth()] + '/' + d.getFullYear(); }
function vtMesFromBR(br) { const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? (VT_MESES[+m[2] - 1] + '/' + m[3]) : ''; }
const vtIsCancel = (s) => s === 'arquivado' || s === 'cancelado';
const vtIsAgendado = (s) => ['agendado', 'confirmado', 'aguardando', 'em_andamento'].includes(s);
const vtIsRealizado = (a) => !vtIsCancel(a.status) && !vtIsAgendado(a.status);
/* TELA DO DIA — "não finalizado" é a família "agendado" (agendado, confirmado,
   aguardando, em_andamento): é quem aparece na lista principal da tela de
   Atendimentos e recebe a marcação vermelha. */
const vtEhNaoFinalizado = (a) => !!a && vtIsAgendado(a.status);

/* ==== ITEM2-BEGIN: classificação Hoje/Pendentes/Histórico + proteção de exclusão (funções puras) ====
   Regra "realizado sem baixa": o atendimento é vtIsRealizado E existe ao
   menos um lançamento de receita (fin.tx, kind 'receita', atId = at.id)
   com status 'pendente'. Atendimento realizado SEM nenhum lançamento NÃO
   entra em Pendentes (não há cobrança em aberto registrada — ex.: valor
   zero, cortesia ou finalização antiga sem financeiro); realizado com
   todos os lançamentos 'pago'/'recebido' também não entra.
   Proteção de exclusão: com qualquer lançamento PAGO ('pago'/'recebido')
   vinculado, a exclusão é BLOQUEADA; com lançamentos apenas pendentes,
   a exclusão é permitida e remove os pendentes junto. */
function vtItem2TimeMin(t) { const m = (t || '').match(/(\d{1,2}):(\d{2})/); return m ? (+m[1] * 60 + +m[2]) : 0; }
function vtTxReceitaDoAt(txs, atId) { return (txs || []).filter((t) => t && t.atId === atId && t.kind === 'receita'); }
function vtTxPagasDoAt(txs, atId) { return vtTxReceitaDoAt(txs, atId).filter((t) => t.status === 'pago' || t.status === 'recebido'); }
function vtTxPendentesDoAt(txs, atId) { return vtTxReceitaDoAt(txs, atId).filter((t) => t.status === 'pendente'); }
function vtRealizadoSemBaixa(a, txs) { return vtIsRealizado(a) && vtTxPendentesDoAt(txs, a.id).length > 0; }
function vtProtecaoExclusao(txs, atId) {
  const pagas = vtTxPagasDoAt(txs, atId);
  const pendentes = vtTxPendentesDoAt(txs, atId);
  return { bloqueado: pagas.length > 0, pagas, pendentes };
}
function vtClassificaAtendimentos(atendList, agendaExtraList, txs, hojeBR, mesAtualLabel) {
  const ats = atendList || [], extra = agendaExtraList || [];
  const hojeTs = parseBR(hojeBR);
  const porDataHora = (a, b) => (parseBR(a.date) - parseBR(b.date)) || (vtItem2TimeMin(a.time) - vtItem2TimeMin(b.time));
  // Hoje: SOMENTE date == hoje (Tela do Dia — spec do Gabriel, 2026-12-11).
  // Futuros NÃO entram mais aqui: ficam na Agenda. O desvio da rodada p8
  // (futuros no fim da aba Hoje) está REVOGADO.
  const hoje = [...ats.filter((a) => vtIsAgendado(a.status) && hojeTs > 0 && parseBR(a.date) === hojeTs),
                ...extra.filter((a) => hojeTs > 0 && parseBR(a.date) === hojeTs)].sort(porDataHora);
  const atrasados = [...ats.filter((a) => vtIsAgendado(a.status) && parseBR(a.date) > 0 && hojeTs > 0 && parseBR(a.date) < hojeTs),
                     ...extra.filter((a) => parseBR(a.date) > 0 && hojeTs > 0 && parseBR(a.date) < hojeTs)].sort(porDataHora);
  const semBaixa = ats.filter((a) => vtRealizadoSemBaixa(a, txs)).sort((a, b) => parseBR(b.date) - parseBR(a.date));
  const realizadosMes = ats.filter((a) => vtIsRealizado(a) && vtMesFromBR(a.date) === mesAtualLabel && !a.arquivadoEm)
    .sort((a, b) => parseBR(b.date) - parseBR(a.date));
  // Histórico AUTOMÁTICO: realizado de mês anterior entra pelo próprio mês
  // (vtMesFromBR), sem depender de arquivadoEm/"Fechar Mês"; realizado do
  // mês atual só entra se arquivado explicitamente (arquivadoEm).
  const historico = {};
  ats.forEach((a) => {
    let key = null;
    const mesA = vtMesFromBR(a.date);
    if (vtIsRealizado(a) && mesA && mesA !== mesAtualLabel) key = mesA;
    else if (a.arquivadoEm) key = a.arquivadoEm;
    else if (vtIsRealizado(a) && mesA !== mesAtualLabel) key = 'Sem data';
    if (key) (historico[key] = historico[key] || []).push(a);
  });
  Object.keys(historico).forEach((k) => historico[k].sort((a, b) => parseBR(b.date) - parseBR(a.date)));
  // Tela do Dia: a lista principal = atrasados não finalizados (do mais
  // antigo ao mais recente) seguidos dos agendados de hoje, por hora. Só
  // NÃO finalizados entram: finalizado sai da lista ao ser finalizado e
  // continua acessível em Realizados/Histórico e na ficha do paciente.
  const dia = [...atrasados, ...hoje];
  return { hoje, atrasados, dia, semBaixa, pendentesTotal: atrasados.length + semBaixa.length, realizadosMes, historico };
}
/* ==== ITEM2-END ==== */

/* ==== p60: herança de preço do agendamento ====
   O atendimento que nasce de um agendamento carrega o valor DELE:
   1º o valor lançado no evento (se > 0 — foi o combinado na
   marcação); 2º o preço do tipo para a espécie do paciente
   (vtConsultPriceFor — serviço da espécie → serviço-base → preço
   legado do tipo; a mesma fonte do Novo Atendimento, p26). Antes as
   conversões da Agenda nasciam com value vazio e a aba Finalizar
   abria zerada quando ninguém abria a aba Consulta para escolher a
   especialidade (caso Mimi do teste E2E de 20/12: agendamento de
   R$ 180 finalizado em R$ 0,00). Se o usuário editar o valor no
   atendimento, o editado vale — nada aqui sobrescreve atendimento
   existente nem atendimento sem agendamento (walk-in). */
function vtValorHerdadoDoAgendamento(valorEvento, typeLabel, species) {
  const atual = (window.vtFlow && window.vtFlow.parseMoney) ? window.vtFlow.parseMoney(valorEvento) : 0;
  if (atual > 0) return valorEvento;
  const cts = window.vtConsults ? window.vtConsults() : [];
  const ct = cts.find((c) => c && c.label === typeLabel);
  if (ct && window.vtConsultPriceFor) {
    const v = window.vtConsultPriceFor(ct, species || null);
    if (v > 0) return v;
  }
  return valorEvento || '';
}
window.vtValorHerdadoDoAgendamento = vtValorHerdadoDoAgendamento;

/* ============================================================
   BLOCO 4 — Finalizar Atendimento (fechamento clínico da consulta)
   ============================================================ */
const VT_PROC_SUGEST = ['Extração dentária', 'Limpeza dental', 'Radiografia', 'Profilaxia odontológica', 'Sutura', 'Aplicação de medicação', 'Curativo', 'Nivelamento odontológico'];
const VT_MED_SUGEST = ['Meloxicam 0,2%', 'Amoxicilina + Clavulanato', 'Dipirona', 'Gabapentina', 'Tramadol', 'Clorexidina 0,12%'];

function FinalizarConsultaModal({ at, patient, defaultWhats, onClose, onConfirm }) {
  const vets = window.vtVets();
  const money = (n) => window.vtMoney(n);
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  // Fallback (sem vt-flow.js) com a MESMA semântica BR do núcleo:
  // vírgula é decimal ('180,00' = 180); ponto+vírgula = milhar+decimal.
  const parseMoney = (s) => {
    if (window.vtFlow) return window.vtFlow.parseMoney(s);
    if (typeof s === 'number') return s || 0;
    let t = String(s == null ? '' : s).replace(/[^\d.,-]/g, '');
    if (t.indexOf(',') >= 0 && t.indexOf('.') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    else if (t.indexOf(',') >= 0) t = t.replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return Number(t) || 0;
  };
  const [data, setData] = vtUseState(at.date || (window.PR ? window.PR.todayBR() : ''));
  const [hora, setHora] = vtUseState(at.time || (window.PR && window.PR.nowHM ? window.PR.nowHM() : '09:00'));
  const [prof, setProf] = vtUseState((at.vet || '').replace('M.V. ', '') || (vets[0] ? vets[0].name : ''));
  const [consultaOn, setConsultaOn] = vtUseState(true);
  /* Rodada 2 (item 2): reabrir a Finalizar de atendimento JÁ finalizado
     mostra os itens ORIGINAIS do fechamento (at.itens), nunca
     parseMoney(at.value) — após o fechamento, at.value guarda o TOTAL
     e a consulta renascia valendo o total (900 -> total 1.300). */
  const itensFech = (at.fechamento && at.fechamento.atId === at.id && Array.isArray(at.itens)) ? at.itens : null;
  const itemConsultaFech = itensFech ? itensFech.find((i) => i.tipo === 'Consulta') : null;
  const [consultaValor, setConsultaValor] = vtUseState(() => {
    if (itemConsultaFech) return money(parseMoney(itemConsultaFech.valor));
    /* p60: sem valor no atendimento, a consulta nasce em R$ 0,00 —
       o fallback antigo inventava 'R$ 180,00' (preço fantasma, que
       podia ser cobrado sem ninguém ter lançado valor nenhum). */
    const v = parseMoney(at.value); return money(v);
  });
  /* p76 (defeito 3 da verificação ao vivo): o modal NÃO pré-carregava
     os procedimentos/medicamentos JÁ registrados no atendimento —
     abria com as listas vazias e o que estava no prontuário sumia
     do fechamento (o medicamento nem virava item). Agora as linhas
     nascem do atendimento (ou dos itens do fechamento, na
     reabertura), carregando os insumos/vínculos da linha para a
     baixa de estoque do núcleo enxergar. */
  const [procs, setProcs] = vtUseState(() => itensFech
    ? itensFech.filter((i) => i.tipo === 'Procedimento').map((i) => ({ nome: i.nome || '', valor: money(parseMoney(i.valor)), insumos: i.insumos || [], svcId: i.refId || null }))
    : (at.procedimentos || []).filter((p) => p && p.nome).map((p) => ({ nome: p.nome, valor: money(parseMoney(p.valor)), insumos: p.insumos || [], svcId: p.svcId || p.refId || null })));
  const [meds, setMeds] = vtUseState(() => itensFech
    ? itensFech.filter((i) => i.tipo === 'Medicamento').map((i) => ({ nome: i.nome || '', qtd: Number(i.qtd) || 1, unit: money(parseMoney(i.valor) / (Number(i.qtd) || 1)), insumos: i.insumos || [], itemId: null, svcId: i.refId || null }))
    : (at.medicamentos || []).filter((m) => m && m.nome).map((m) => ({ nome: m.nome, qtd: Number(m.qtd) || 1, unit: money(parseMoney(m.valor)), insumos: m.insumos || [], itemId: m.itemId || null, svcId: m.svcId || m.refId || null })));
  // Rodada 2 (item 5): data do recebimento, junto do checkbox e da forma.
  const [dataPagto, setDataPagto] = vtUseState(() => window.PR ? window.PR.todayBR() : '');
  const [forma, setForma] = vtUseState('Pix');
  const [pago, setPago] = vtUseState(false);
  const [whats, setWhats] = vtUseState(true);
  /* Rodada Deslocamento — custo de deslocamento deste atendimento.
     Pedágio pré-preenchido com o padrão de Configurações › Veículo &
     Deslocamento quando o atendimento ainda não tem deslocamento;
     estacionamento nasce vazio (0) — a consulta já inclui R$ 17,50 de
     estacionamento no kit do serviço. O custo calculado entra só no
     CUSTO do atendimento (núcleo vt-flow), nunca no TOTAL cobrado. */
  const veiculoCfg = window.vtVeiculoCfg ? window.vtVeiculoCfg() : { consumoKmL: 9, precoCombustivel: 6.10, pedagioPadrao: 7 };
  const desl0 = at.deslocamento || {};
  const deslTem = (k) => desl0[k] !== undefined && desl0[k] !== null && desl0[k] !== '';
  const [deslKm, setDeslKm] = vtUseState(deslTem('km') ? String(desl0.km) : '');
  const [deslPed, setDeslPed] = vtUseState(deslTem('pedagio') ? String(desl0.pedagio) : String(veiculoCfg.pedagioPadrao || 0));
  const [deslEst, setDeslEst] = vtUseState(deslTem('estacionamento') ? String(desl0.estacionamento) : '');
  const deslObj = { km: parseMoney(deslKm), pedagio: parseMoney(deslPed), estacionamento: parseMoney(deslEst) };
  const custoDesl = (window.vtFlow && window.vtFlow.custoDeslocamento) ? window.vtFlow.custoDeslocamento({ deslocamento: deslObj }) : 0;
  const FORMAS = ['Pix', 'Cartão de débito', 'Cartão de crédito', 'Dinheiro', 'Convênio'];

  const addProc = () => setProcs((p) => [...p, { nome: '', valor: '' }]);
  const setProcAt = (i, k, v) => setProcs((p) => p.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const delProc = (i) => setProcs((p) => p.filter((_, j) => j !== i));
  const addMed = () => setMeds((m) => [...m, { nome: '', qtd: 1, unit: '' }]);
  const setMedAt = (i, k, v) => setMeds((m) => m.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const delMed = (i) => setMeds((m) => m.filter((_, j) => j !== i));

  const subConsulta = consultaOn ? parseMoney(consultaValor) : 0;
  const subProc = procs.reduce((s, p) => s + parseMoney(p.valor), 0);
  const subMed = meds.reduce((s, m) => s + (Number(m.qtd) || 0) * parseMoney(m.unit), 0);
  const total = subConsulta + subProc + subMed;
  const whatsNum = defaultWhats || '';

  const confirm = () => {
    if (total <= 0) { window.vtToast('Informe ao menos um valor para o atendimento.', 'err'); return; }
    const mPag = String(dataPagto || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    const paidAt = pago && mPag ? (mPag[3] + '-' + mPag[2] + '-' + mPag[1]) : null;
    onConfirm({
      data, hora, prof, forma, pago, paidAt, enviarWhats: whats, whatsNum,
      consulta: { on: consultaOn, valor: subConsulta },
      /* p76: as linhas carregam os insumos/vínculos (insumos,
         itemId, svcId) e o medicamento sai no formato que o núcleo
         lê (valor = preço UNITÁRIO; antes saía {unit,total} e o
         montarItens lia m.valor = undefined → item de R$ 0 e sem
         baixa). */
      procedimentos: procs.filter((p) => (p.nome || '').trim()).map((p) => ({ nome: p.nome.trim(), valor: parseMoney(p.valor), insumos: p.insumos || [], svcId: p.svcId || null })),
      medicamentos: meds.filter((m) => (m.nome || '').trim()).map((m) => ({ nome: m.nome.trim(), qtd: Number(m.qtd) || 0, unit: parseMoney(m.unit), total: (Number(m.qtd) || 0) * parseMoney(m.unit), valor: parseMoney(m.unit), insumos: m.insumos || [], itemId: m.itemId || null, svcId: m.svcId || null })),
      deslocamento: { ...deslObj, custo: custoDesl },
      subConsulta, subProc, subMed, total,
    });
  };

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal vt-fz-modal" onClick={(e) => e.stopPropagation()}>
        <button className="fin-modal-x" onClick={onClose}>×</button>
        <h3>Finalizar atendimento</h3>
        <p>{at.type || 'Consulta'} · {at.patientName}</p>

        {/* SEÇÃO A — Confirmação */}
        <div className="vt-fz-sec">A · Confirmação</div>
        <div className="vt-fz-pat">
          <PetAvatar p={patient || { name: at.patientName }} />
          <span><b>{at.patientName}</b><i>{patient ? [patient.species, patient.owner].filter(Boolean).join(' · ') : ''}</i></span>
        </div>
        <div className="vt-form-row">
          <VtField label="Data de realização" value={data} onChange={(v) => setData(window.maskDate ? window.maskDate(v) : v)} placeholder="DD/MM/AAAA" width="30%" />
          <VtField label="Hora" value={hora} onChange={setHora} placeholder="09:00" width="22%" />
          <label className="vtf" style={{ width: '44%' }}><span className="vtf-label">Profissional responsável</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={prof} onChange={(e) => setProf(e.target.value)}>{vets.map((v) => <option key={v.id}>{v.name}</option>)}</select></span></label>
        </div>

        {/* SEÇÃO B — O que foi realizado */}
        <div className="vt-fz-sec">B · O que foi realizado</div>
        <div className="vt-fz-line">
          <label className="vt-check-inline" style={{ flex: 1 }}><input type="checkbox" checked={consultaOn} onChange={(e) => setConsultaOn(e.target.checked)} /> Consulta</label>
          <input className="vt-fz-val" value={consultaValor} disabled={!consultaOn} onChange={(e) => setConsultaValor(e.target.value)} placeholder="R$ 0,00" />
        </div>
        {procs.map((p, i) => (
          <div key={'p' + i} className="vt-fz-line">
            <input className="vt-fz-name" list="vt-proc-sugest" value={p.nome} maxLength={80} onChange={(e) => setProcAt(i, 'nome', e.target.value)} placeholder="Procedimento" />
            <input className="vt-fz-val" value={p.valor} onChange={(e) => setProcAt(i, 'valor', e.target.value)} placeholder="R$ 0,00" />
            <button className="vt-fz-del" onClick={() => delProc(i)} title="Remover">×</button>
          </div>
        ))}
        <datalist id="vt-proc-sugest">{VT_PROC_SUGEST.map((s) => <option key={s} value={s} />)}</datalist>
        <button className="vt-fz-add" onClick={addProc}><VtIcon name="plus" size={14} /> Adicionar procedimento</button>

        {meds.map((m, i) => (
          <div key={'m' + i} className="vt-fz-medline">
            <input className="vt-fz-name" list="vt-med-sugest" value={m.nome} maxLength={80} onChange={(e) => setMedAt(i, 'nome', e.target.value)} placeholder="Medicamento" />
            <input className="vt-fz-qtd" type="number" min="1" value={m.qtd} onChange={(e) => setMedAt(i, 'qtd', e.target.value)} placeholder="Qtd" />
            <input className="vt-fz-val" value={m.unit} maxLength={12} onChange={(e) => setMedAt(i, 'unit', e.target.value)} placeholder="Unit." />
            <span className="vt-fz-medtot">{money((Number(m.qtd) || 0) * parseMoney(m.unit))}</span>
            <button className="vt-fz-del" onClick={() => delMed(i)} title="Remover">×</button>
          </div>
        ))}
        <datalist id="vt-med-sugest">{VT_MED_SUGEST.map((s) => <option key={s} value={s} />)}</datalist>
        <button className="vt-fz-add" onClick={addMed}><VtIcon name="plus" size={14} /> Adicionar medicamento</button>

        {/* SEÇÃO C — Resumo financeiro */}
        <div className="vt-fz-sec">C · Resumo financeiro</div>
        <div className="vt-fz-resumo">
          <div><span>Subtotal consulta</span><b>{money(subConsulta)}</b></div>
          <div><span>Subtotal procedimentos</span><b>{money(subProc)}</b></div>
          <div><span>Subtotal medicamentos</span><b>{money(subMed)}</b></div>
          <div className="vt-fz-total"><span>TOTAL</span><b>{money(total)}</b></div>
        </div>

        {/* Rodada Deslocamento — custo, fora do TOTAL cobrado */}
        <div className="vt-fz-sec" style={{ marginTop: 14 }}>Deslocamento (custo do atendimento)</div>
        <div className="vt-form-row">
          <VtField label="Distância (km, ida e volta)" value={deslKm} onChange={setDeslKm} placeholder="0" width="30%" />
          <VtField label="Pedágio (R$)" value={deslPed} onChange={setDeslPed} placeholder="0,00" width="30%" />
          <VtField label="Estacionamento (R$)" value={deslEst} onChange={setDeslEst} placeholder="0,00" width="36%" />
        </div>
        <p style={{ fontSize: 12, color: 'var(--muted)', margin: '2px 0 0' }}>
          Custo de deslocamento: <b style={{ color: custoDesl > 0 ? 'var(--red)' : 'inherit' }}>{money(custoDesl)}</b> — entra no custo e no lucro do atendimento, <b>não</b> no total cobrado.
          Estacionamento: preencha só quando não estiver no kit do serviço (a consulta já inclui R$ 17,50 no kit).
        </p>

        {/* SEÇÃO D — Envio para cobrança */}
        <div className="vt-fz-sec">D · Envio para cobrança</div>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '100%' }}><span className="vtf-label">Forma de pagamento</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={forma} onChange={(e) => setForma(e.target.value)}>{FORMAS.map((m) => <option key={m}>{m}</option>)}</select></span></label>
        </div>
        <label className="vt-check-inline" style={{ margin: '2px 0 4px' }}><input type="checkbox" checked={pago} onChange={(e) => setPago(e.target.checked)} /> Pagamento já recebido (lança como Pago; senão, Pendente)</label>
        {pago && (
          <div className="vt-form-row">
            <VtField label="Data do recebimento" value={dataPagto} onChange={(v) => setDataPagto(window.maskDate ? window.maskDate(v) : v)} placeholder="DD/MM/AAAA" width="30%" />
          </div>
        )}
        <label className="vt-check-inline" style={{ margin: '2px 0 4px' }}><input type="checkbox" checked={whats} onChange={(e) => setWhats(e.target.checked)} /> Enviar resumo por WhatsApp ao responsável {whatsNum ? <b style={{ marginLeft: 4 }}>({whatsNum})</b> : <i style={{ color: 'var(--muted)' }}>(sem número cadastrado)</i>}</label>
        <div className="fin-modal-actions" style={{ marginTop: 12 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" style={{ background: 'var(--green)' }} onClick={confirm}><VtIcon name="check" size={16} /> Finalizar e Enviar para Cobrança</button>
        </div>
      </div>
    </div>
  );
}

/* Modal de cancelamento com motivo */
function CancelarAtendimentoModal({ at, onClose, onConfirm }) {
  const [motivo, setMotivo] = vtUseState('');
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 440 }} onClick={(e) => e.stopPropagation()}>
        <button className="fin-modal-x" onClick={onClose}>×</button>
        <h3>Cancelar atendimento</h3>
        <p>{at.type || 'Atendimento'} · {at.patientName}</p>
        <label className="vtf" style={{ width: '100%' }}><span className="vtf-label">Motivo do cancelamento</span>
          <span className="vtf-inputwrap"><textarea className="vtf-input" style={{ minHeight: 70, resize: 'vertical', fontFamily: 'inherit' }} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: responsável remarcou, ausência, etc." /></span></label>
        <div className="fin-modal-actions" style={{ marginTop: 12 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Voltar</button>
          <button className="vt-btn-primary" style={{ background: 'var(--red)' }} onClick={() => onConfirm(motivo)}>Confirmar cancelamento</button>
        </div>
      </div>
    </div>
  );
}

/* Modal de criação rápida de atendimento (status Agendado) */
function NovoAtendimentoModal({ patients, initial, onClose, onSave }) {
  const consults = window.vtConsults();
  const vets = window.vtVets();
  const [pid, setPid] = vtUseState(initial ? initial.patientId : '');
  const [pq, setPq] = vtUseState('');
  const [type, setType] = vtUseState(initial ? initial.type : (consults[0] ? consults[0].label : ''));
  const [date, setDate] = vtUseState(initial ? initial.date : window.PR.todayBR());
  const [time, setTime] = vtUseState(initial ? (initial.time || '09:00') : (window.PR.nowHM ? window.PR.nowHM() : '09:00'));
  const [vet, setVet] = vtUseState(initial ? (initial.vet || '').replace('M.V. ', '') : (vets[0] ? vets[0].name : ''));
  const [value, setValue] = vtUseState(initial ? initial.value : (consults[0] ? consults[0].price : ''));
  const picked = patients.find((p) => p.id === pid);
  /* Rodada Precificação (p26): o valor nasce do preço POR ESPÉCIE do
     tipo (vtConsultPriceFor — serviço vinculado da espécie do paciente,
     senão o serviço-base, senão o legado). Recalcula ao trocar o tipo
     (com o paciente já escolhido) e, na CRIAÇÃO, ao escolher o
     paciente (com o tipo vigente). Na edição (initial), o valor
     gravado é preservado até o tipo ser trocado. */
  const priceFor = (label, pat) => { const c = consults.find((x) => x.label === label); if (!c) return null; return window.vtConsultPriceFor ? window.vtConsultPriceFor(c, pat ? pat.species : null) : c.price; };
  const onType = (label) => { setType(label); const v = priceFor(label, picked); if (v != null) setValue(v); };
  const onPick = (p) => { setPid(p.id); if (!initial) { const v = priceFor(type, p); if (v != null) setValue(v); } };
  // p50: a lista de escolha exclui TODOS os não-ativos (óbito, arquivado
  // e inativo) — antes só o óbito ficava de fora.
  const list = patients.filter((p) => (!window.vtPatientBlocked || !window.vtPatientBlocked(p)) && (p.name.toLowerCase().includes(pq.toLowerCase()) || (p.owner || '').toLowerCase().includes(pq.toLowerCase())));
  const save = () => {
    if (!pid) { window.vtToast('Selecione o paciente.', 'err'); return; }
    onSave({ id: initial ? initial.id : undefined, patientId: pid, type, date, time, vet, value });
  };
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 540 }} onClick={(e) => e.stopPropagation()}>
        <button className="fin-modal-x" onClick={onClose}>×</button>
        <h3>{initial ? 'Editar atendimento' : 'Agendar atendimento'}</h3>
        <p>{initial ? 'Atualize os dados do agendamento.' : <>Agende um atendimento — entra na lista como <b>Agendado</b>.</>}</p>
        {picked ? (
          <div className="pr-pick-row" style={{ cursor: 'default', background: 'var(--bg)', borderRadius: 10, padding: 10 }}>
            <PetAvatar p={picked} />
            <span style={{ flex: 1 }}><b>{picked.name}</b><i>{picked.species} · {picked.breed} · {picked.owner}</i></span>
            <button className="vt-link" onClick={() => setPid('')}>Trocar</button>
          </div>
        ) : (
          <>
            <div className="vt-search inline" style={{ margin: '4px 0 8px' }}><VtIcon name="search" size={16} /><input autoFocus placeholder="Buscar paciente..." value={pq} maxLength={100} onChange={(e) => setPq(e.target.value)} /></div>
            <div className="pr-pick" style={{ maxHeight: 180 }}>
              {list.slice(0, 30).map((p) => (
                <button key={p.id} className="pr-pick-row" onClick={() => onPick(p)}>
                  <PetAvatar p={p} />
                  <span style={{ flex: 1 }}><b>{p.name}</b><i>{p.species} · {p.breed} · {p.owner}</i></span>
                  <VtIcon name="chevron" size={16} />
                </button>
              ))}
              {list.length === 0 && <p className="pr-empty">Nenhum paciente encontrado.</p>}
            </div>
          </>
        )}
        <div className="vt-form-row" style={{ marginTop: 10 }}>
          <label className="vtf" style={{ width: '100%' }}><span className="vtf-label">Tipo de atendimento</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={type} onChange={(e) => onType(e.target.value)}>{consults.map((c) => <option key={c.id}>{c.label}</option>)}</select></span></label>
        </div>
        <div className="vt-form-row">
          <VtField label="Data" value={date} onChange={(v) => setDate(window.maskDate ? window.maskDate(v) : v)} placeholder="DD/MM/AAAA" width="32%" />
          <VtField label="Hora" value={time} onChange={setTime} placeholder="09:00" width="22%" />
          <label className="vtf" style={{ width: '42%' }}><span className="vtf-label">Veterinário</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={vet} onChange={(e) => setVet(e.target.value)}>{vets.map((v) => <option key={v.id}>{v.name}</option>)}</select></span></label>
        </div>
        <div className="vt-form-row">
          <VtField label="Valor estimado" value={value} onChange={setValue} placeholder="R$ 0,00" width="40%" />
        </div>
        <div className="fin-modal-actions" style={{ marginTop: 12 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={save}><VtIcon name={initial ? 'check' : 'plus'} size={16} /> {initial ? 'Salvar alterações' : 'Agendar atendimento'}</button>
        </div>
      </div>
    </div>
  );
}

/* Modal de finalização: valor final, pagamento, observações → cria receita no Financeiro */
function FinalizarAtendimentoModal({ at, onClose, onConfirm }) {
  /* p76: o "Valor final" nasce do TOTAL DOS ITENS do atendimento
     (montarItens do núcleo: consulta + procedimentos +
     medicamentos registrados), não só de at.value (que é o preço
     da consulta) — senão o modal já abria cobrando a menos e o
     delta da reconciliação zerava o medicamento no fechamento. */
  const totalItens = (() => {
    const F = window.vtFlow;
    if (!F || !F.montarItens) return null;
    try {
      const d = (window.VtStore && window.VtStore.getData()) || {};
      return F.montarItens(at, { serviceCatalog: d.serviceCatalog || [] }).reduce((s, it) => s + (Number(it.valor) || 0), 0);
    } catch (e) { return null; }
  })();
  const [value, setValue] = vtUseState(totalItens != null && totalItens > 0 ? window.vtMoney(totalItens) : (at.value || ''));
  const [method, setMethod] = vtUseState('Pix');
  const [pago, setPago] = vtUseState(true);
  // Rodada 2 (item 5): data do recebimento junto do checkbox + forma.
  const [dataPagto, setDataPagto] = vtUseState(() => window.PR ? window.PR.todayBR() : '');
  const [obs, setObs] = vtUseState('');
  const METHODS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Boleto', 'Convênio'];
  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
        <button className="fin-modal-x" onClick={onClose}>×</button>
        <h3>Finalizar atendimento</h3>
        <p>{at.type} · {at.patientName}</p>
        <div className="vt-form-row">
          <VtField label="Valor final" value={value} onChange={setValue} placeholder="R$ 0,00" width="48%" />
          <label className="vtf" style={{ width: '48%' }}><span className="vtf-label">Forma de pagamento</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></span></label>
        </div>
        <label className="vt-check-inline" style={{ margin: '2px 0 4px' }}><input type="checkbox" checked={pago} onChange={(e) => setPago(e.target.checked)} /> Pagamento já recebido (lança como Pago; senão, Pendente)</label>
        {pago && (
          <div className="vt-form-row">
            <VtField label="Data do recebimento" value={dataPagto} onChange={(v) => setDataPagto(window.maskDate ? window.maskDate(v) : v)} placeholder="DD/MM/AAAA" width="48%" />
          </div>
        )}
        <label className="vtf" style={{ width: '100%' }}><span className="vtf-label">Observações</span>
          <span className="vtf-inputwrap"><textarea className="vtf-input" style={{ minHeight: 60, resize: 'vertical', fontFamily: 'inherit' }} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Observações do encerramento…" /></span></label>
        <div className="fin-modal-actions" style={{ marginTop: 12 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" style={{ background: 'var(--green)' }} onClick={() => { const mPag = String(dataPagto || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); onConfirm({ value, method, pago, paidAt: pago && mPag ? (mPag[3] + '-' + mPag[2] + '-' + mPag[1]) : null, obs }); }}><VtIcon name="check" size={16} /> Concluir e lançar</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Rodada Trava Correção (p34) — migração única da trava de modelo
   A p33 travava o modelo de consulta no NASCIMENTO do atendimento
   (prBlank com base explícita e conversões da Agenda com tipo
   específico): tudo abria já travado em Odontologia, sem o Gabriel
   ter escolhido nada. A regra dele: o seletor de tipo abre livre e a
   trava engata SÓ na seleção dentro do módulo Consulta (useModel).
   Esta migração desfaz as travas de nascimento gravadas pela p33:
   atendimento com consultModelLocked e consulta NÃO iniciada volta a
   destravado; com conteúdo de consulta, a trava fica (houve consulta
   real sob aquele modelo). Roda UMA vez por workspace — o chamador
   (inicializador de `atend`) confere e grava a flag
   _migTravaConsultaP34 no JSON; com a flag, nunca roda de novo, então
   uma seleção legítima feita já na p34 (trava nova, consulta ainda
   vazia) jamais é desfeita. Como função pura é idempotente: aplicar
   2× na mesma lista muda o mesmo que aplicar 1×.
   ============================================================ */
/* "Preenchido" p/ fins de conteúdo: texto com conteúdo após remover
   tags HTML (campo rico vazio grava '<p></p>') e espaços; array com
   itens; objeto com algum valor preenchido (recursivo); número ≠ 0;
   booleano true. Rodada Consulta — Trava Definitiva (p37): texto só
   conta se tiver LETRA ou DÍGITO — lixo de pontuação (' /', '—', '/')
   não é conteúdo de consulta (era um dos disparos do falso positivo
   que travava a Consulta em Clínica Geral). */
function vtTravaTemValor(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') return /[\p{L}\p{N}]/u.test(v.replace(/<[^>]*>/g, ''));
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.some(vtTravaTemValor);
  if (typeof v === 'object') return Object.keys(v).some((k) => vtTravaTemValor(v[k]));
  return false;
}
/* Consulta INICIADA = algum campo de conteúdo da ficha de consulta
   preenchido. Ficam FORA de propósito: motivo (a seleção grava
   motivo=label e a Agenda pode sugerir), type/value/consultModel
   (derivados no nascimento), weight (o prBlank copia o peso do
   paciente), alergias (dado do paciente, editável fora da consulta)
   e os campos de agenda/retorno. A queixa SÓ é editável dentro do
   módulo Consulta — preenchida, é consulta digitada por ele. */
function vtConsultaIniciada(at) {
  if (!at || typeof at !== 'object') return false;
  /* Rodada Consulta — Trava Definitiva (p37): 'exames'/'examesComp'
     SAÍRAM da lista. Pedido de exame é lançado no módulo Pedido de
     Exames (vt-prontuario-plan.jsx), separado da Consulta, e contava
     como "consulta iniciada" sem o Gabriel abrir a ficha — com o
     modelo default 'geral' gravado no registro, a Consulta abria
     travada em Clínica Geral e a autocura da p36 eternizava a trava.
     Para o HISTÓRICO (p36-D), o pedido de exame segue valendo como
     registro da visita: quem lê é prAtTemConsulta (vt-prontuario.jsx),
     com critério próprio e mais largo, declarado lá. */
  const campos = ['queixa', 'anamnese', 'exame', 'roteiro', 'sistemas',
    'tratamento', 'proximosPassos', 'obsInterna', 'medicacoesUso', 'duracao',
    'anamneseGeral', 'apetite', 'hidrica', 'miccao', 'evacuacao', 'emese',
    'vacinaStatus', 'comorbidades', 'checklistTriagem',
    'tempC', 'fc', 'fr', 'tpc', 'mucosas', 'hidratacao', 'linfonodos', 'ausculta',
    'palpacao', 'ecc', 'diagPresuntivo', 'diagDiferenciais', 'conduta',
    'prognostico', 'retorno'];
  for (let i = 0; i < campos.length; i++) { if (vtTravaTemValor(at[campos[i]])) return true; }
  /* exameObs: na ficha da consulta é TEXTO (observações do exame
     físico); no Pedido de Exames o mesmo campo é usado como mapa por
     nome de exame. Só a forma de texto é conteúdo da consulta. */
  if (typeof at.exameObs === 'string' && vtTravaTemValor(at.exameObs)) return true;
  const dg = at.diag || {};
  if (['principal', 'secundarios', 'diferencial', 'suspeitas', 'obs'].some((k) => vtTravaTemValor(dg[k]))) return true;
  const F = at.fichaOdonto || {};
  /* fichaOdonto (p37): contam os campos SUBSTANTIVOS da ficha — os
     textos da anamnese (histDental, histAnestesico, comorbidades,
     alimFrequencia), o exame com item marcado/preenchido, a anotação
     do odontograma estático (chartImg, p33), parecer/conduta
     (parecer, tratamentoRecomendado, medicacaoPreOp, observacoes,
     examesOutros) e os tipos de alimentação marcados. Os selects
     rápidos Sim/Não e de escovação (medicacoesSN, ossosPetiscos,
     escovacao, aceitaManipular) NÃO contam sozinhos: um toque isolado
     neles — inclusive num registro de outro modelo — não é consulta
     realizada. examesOutrosSync segue fora (é só o carimbo de
     sincronização do campo de texto ao lado). */
  const fTextos = ['histDental', 'histAnestesico', 'comorbidades', 'alimFrequencia',
    'parecer', 'tratamentoRecomendado', 'medicacaoPreOp', 'observacoes', 'examesOutros'];
  for (let i = 0; i < fTextos.length; i++) { if (vtTravaTemValor(F[fTextos[i]])) return true; }
  if (vtTravaTemValor(F.chartImg)) return true;
  if (Array.isArray(F.alimTipos) && F.alimTipos.length) return true;
  const FE = F.exame || {};
  if (Object.keys(FE).some((k) => vtTravaTemValor(FE[k]))) return true;
  return false;
}
function vtMigraTravaConsulta(lista) {
  return (lista || []).map((at) => (
    at && at.consultModelLocked && !vtConsultaIniciada(at)
      ? { ...at, consultModelLocked: false }
      : at
  ));
}
/* Rodada Consulta — Trava Definitiva (p37): reparo dos registros que a
   autocura da p36 travou SEM seleção e SEM consulta de verdade — o
   falso positivo do predicado antigo (pedido de exame lançado fora da
   Consulta, texto-lixo na queixa, select isolado de outra ficha)
   virava consultModelLocked + consultModelChosen gravados. Registro
   SEM conteúdo real (predicado auditado acima) com a trava e/ou a
   "escolha" gravadas volta a destravado E não-escolhido: a Consulta
   reabre no seletor livre. Com conteúdo real, NADA muda — a consulta
   segue travada no modelo dela (ex.: a do Flock, em Odontologia).
   Idempotente como função (aplicar 2× muda o mesmo que 1×); o
   chamador roda uma vez por workspace (flag _migTravaConsultaP37). */
function vtMigraTravaConsultaP37(lista) {
  return (lista || []).map((at) => (
    at && (at.consultModelLocked || at.consultModelChosen) && !vtConsultaIniciada(at)
      ? { ...at, consultModelLocked: false, consultModelChosen: false }
      : at
  ));
}
window.vtConsultaIniciada = vtConsultaIniciada;
window.vtMigraTravaConsulta = vtMigraTravaConsulta;
window.vtMigraTravaConsultaP37 = vtMigraTravaConsultaP37;

/* Módulo global Atendimentos — lista + prontuário eletrônico completo */
function AtendimentosModule({ openPatient, openOdonto, focus, clearFocus }) {
  const store = window.VtStore;
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  const [patients, setPatients] = vtUseState(() => { const d = store && store.getData(); return (d && d.patients) || []; });
  const [atend, setAtend] = vtUseState(() => {
    const d = store && store.getData();
    const lista = (d && d.atendimentos) || [];
    /* Rodada Trava Correção (p34): migração ÚNICA das travas de
       nascimento da p33 (vtMigraTravaConsulta, acima) — no padrão da
       migração de itens só de custo da p22, que roda no inicializador
       da tela dona dos dados. A flag _migTravaConsultaP34 no JSON do
       workspace marca que já rodou: sem ela, migra e persiste na hora
       (lista corrigida + flag, no mesmo setData); com ela, nunca mais
       roda — seleção legítima da p34 em diante está a salvo. */
    /* Rodada Consulta — Trava Definitiva (p37): o reparo das travas
       forjadas pela autocura da p36 (vtMigraTravaConsultaP37, acima)
       entra na MESMA passagem e com a sua própria flag
       (_migTravaConsultaP37): qualquer flag pendente roda a sua
       migração e persiste lista + flags juntas; com as duas gravadas,
       nenhuma roda de novo — a seleção que o Gabriel fizer da p37 em
       diante está a salvo. */
    if (d && store && (!d._migTravaConsultaP34 || !d._migTravaConsultaP37)) {
      let migrados = lista;
      const flags = {};
      if (!d._migTravaConsultaP34) { migrados = vtMigraTravaConsulta(migrados); flags._migTravaConsultaP34 = true; }
      if (!d._migTravaConsultaP37) { migrados = vtMigraTravaConsultaP37(migrados); flags._migTravaConsultaP37 = true; }
      store.setData({ atendimentos: migrados, ...flags });
      return migrados;
    }
    return lista;
  });
  const [agenda, setAgenda] = vtUseState(() => { const d = store && store.getData(); return (d && d.agendaAppts) || []; });
  const [weights, setWeights] = vtUseState(() => { const d = store && store.getData(); return (d && d.weights) || {}; });
  const [vaccines, setVaccines] = vtUseState(() => { const d = store && store.getData(); return (d && d.vaccines) || {}; });
  const [view, setView] = vtUseState({ mode: 'list' });
  const [novo, setNovo] = vtUseState(false);
  const [editAt, setEditAt] = vtUseState(null);
  const [finalizar, setFinalizar] = vtUseState(null);
  const [darBaixa, setDarBaixa] = vtUseState(null);
  const [cancelar, setCancelar] = vtUseState(null);
  const [fecharMesOpen, setFecharMesOpen] = vtUseState(false);
  const [tab, setTab] = vtUseState('hoje');
  const [histSearch, setHistSearch] = vtUseState('');
  const [expMes, setExpMes] = vtUseState(null);
  const [q, setQ] = vtUseState('');
  const [filterType, setFilterType] = vtUseState('Todos');
  const [layout, setLayout] = vtUseState('cards');
  const [filterVet, setFilterVet] = vtUseState('Todos');
  const [heroQ, setHeroQ] = vtUseState('');

  const findPatient = (id) => patients.find((p) => p.id === id);
  const persistAgenda = (next) => { setAgenda(next); if (store) store.setData({ agendaAppts: next }); };
  // PACOTE A — helpers de conversão Agenda ↔ Atendimentos
  const fmtHL = (h) => { if (h == null || h === '') return ''; const hh = Math.floor(h); const mm = Math.round((h - hh) * 60); return String(hh).padStart(2, '0') + ':' + (mm ? String(mm).padStart(2, '0') : '00'); };
  const isoToBR = (iso) => { const m = (iso || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
  const parseTimeMin = (t) => { const m = (t || '').match(/(\d{1,2}):(\d{2})/); return m ? (+m[1] * 60 + +m[2]) : 0; };
  const agVetColor = (ev) => { const n = (ev.vet || '').replace('M.V. ', ''); const v = window.vtVets().find((x) => x.name === n); return (v && v.color) || '#2f6fed'; };
  const agIsAgendado = (s) => !s || s === 'Pendente' || s === 'Confirmado';
  // materializa um card vindo da Agenda num registro real de atendimento (status agendado) e marca o evento espelhado
  const mirrorAgenda = (card) => {
    const p = card.patientId ? findPatient(card.patientId) : null;
    const base = {
      id: 'A' + Date.now().toString(36) + Math.floor(Math.random() * 900 + 100),
      patientId: card.patientId || null, patientName: card.patientName,
      type: card.type, date: card.date, time: card.time,
      vet: card.vet || '', vetColor: card.vetColor || '#2f6fed',
      value: vtValorHerdadoDoAgendamento(card.value, card.type, p ? p.species : null), status: 'agendado', _agId: card._agId,
      // Rodada Custo Real: local/parceiraId/endereço do evento viram o
      // local do atendimento (prBlank deixa a base vencer o default
      // 'Clínica própria'); a duração agendada (dur em horas) vira
      // duracaoMin — é ela que escolhe a faixa do centro cirúrgico
      // cobrado por hora no fechamento. Só entram quando existem:
      // undefined na base apagaria o default do prBlank no assign.
      ...(card.local ? { local: card.local } : {}),
      parceiraId: card.parceiraId || '', endereco: card.endereco || '',
      ...(card.dur ? { duracaoMin: Math.round((Number(card.dur) || 0) * 60) || 0 } : {}),
    };
    /* Rodada Trava Correção (p34): a conversão NÃO trava mais o
       modelo — a p33 travava aqui quando o tipo agendado resolvia
       para modelo específico, e o atendimento já abria travado sem o
       Gabriel escolher nada. O consultModel segue derivado do tipo
       (prBlank, abaixo) como SUGESTÃO; o módulo Consulta abre no
       seletor e a trava engata só na seleção dele (useModel). */
    // AB2 (B2): prBlank(p, base) — com a base, o consultModel é calculado
    // do tipo REAL do card (vtModelForType(base.type)). Antes era
    // prBlank(p) sem base: o modelo nascia 'geral' (tipo default) e o
    // assign posterior trocava o type mas não o modelo; o iniciarAt, que
    // confia no consultModel, abria o prontuário clínico para
    // atendimento odonto vindo da Agenda (regressão do B2).
    const rec = p ? window.prEnsure(window.prBlank(p, base), p) : base;
    const nextAt = [rec, ...atend];
    const nextAgenda = agenda.map((x) => x.id === card._agId ? { ...x, _mirroredAtId: rec.id } : x);
    setAtend(nextAt); setAgenda(nextAgenda);
    if (store) store.setData({ atendimentos: nextAt, agendaAppts: nextAgenda });
    return rec;
  };
  const removeAgendaAppt = async (agId) => {
    if (!window.vtIsAdmin || !window.vtIsAdmin()) { window.vtToast('Apenas administrador pode excluir.', 'err'); return; }
    if (!(await window.vtConfirm('Excluir este agendamento? Esta ação não pode ser desfeita.', { title: 'Excluir agendamento', confirmLabel: 'Excluir' }))) return;
    persistAgenda(agenda.filter((x) => x.id !== agId));
    window.vtToast('Agendamento excluído.', 'ok');
  };
  const weightsFor = (id) => {
    const w = weights[id];
    if (w && w.length) return w;
    const p = findPatient(id);
    return p && p.weight ? [{ date: (p.lastVisit && p.lastVisit !== 'Novo') ? p.lastVisit : window.PR.todayBR(), weight: p.weight, score: 5, obs: 'Registro inicial' }] : [];
  };

  const openExisting = (at, opts) => {
    opts = opts || {};
    // Item 1: backTo da visão do prontuário ('list' ou 'ficha:<patientId>')
    const backTo = opts.backTo || 'list';
    const p = findPatient(at.patientId); if (!p) return;
    // Rodada Fluxo de Consulta (2026-12-11): abrir um atendimento —
    // ativo ou concluído, de qualquer modelo — cai SEMPRE no
    // prontuário. O desvio da AB2 (B2), que mandava atendimento ativo
    // de modelo odonto direto para o odontograma, foi removido a
    // pedido do Gabriel: "Odontograma é diferente de consulta." O
    // gráfico é acessado pela pílula Odontograma do prontuário.
    const merged = window.prEnsure(Object.assign({}, at), p);
    setView({ mode: 'pront', patient: p, at: merged, backTo });
  };
  // Rodada Fluxo de Consulta (2026-12-11): openNew NÃO pergunta mais o
  // modelo na criação — os chips de modelo do walk-in (Item 3) foram
  // removidos a pedido do Gabriel ("deixa só a seleção interna da ficha
  // do paciente"). O atendimento nasce pelo prBlank padrão, sem modelo
  // travado, e abre o prontuário; o modelo é escolhido na aba Consulta.
  // O 2º argumento é só o backTo (string 'list' | 'ficha:<id>', vindo do
  // foco do Item 1; objeto com backTo segue tolerado). Também saiu o
  // desvio que abria o odontograma ao criar atendimento odonto.
  const openNew = (p, arg) => {
    // p50: paciente não-ativo não inicia atendimento novo — bloqueio
    // no ponto único por onde passam ficha, lista e demais chamadores.
    if (window.vtPatientBlockMsg) { const bm = window.vtPatientBlockMsg(p); if (bm) { window.vtToast(bm, 'err'); return; } }
    let backTo = 'list';
    if (typeof arg === 'string') backTo = arg;
    else if (arg && typeof arg === 'object' && arg.backTo) backTo = arg.backTo;
    const ensured = window.prEnsure(window.prBlank(p), p);
    setView({ mode: 'pront', patient: p, at: ensured, backTo });
  };
  // Item 1: reabrir o prontuário DIRETO (sem o desvio para o odontograma
  // de openExisting) — usado quando o odontograma fecha de volta para o
  // prontuário de onde foi chamado (foco com returnToPront).
  const openProntDirect = (at, backTo) => {
    const p = findPatient(at.patientId); if (!p) return;
    const merged = window.prEnsure(Object.assign({}, at), p);
    setView({ mode: 'pront', patient: p, at: merged, backTo: backTo || 'list' });
  };

  // foco vindo de outro módulo (ex.: perfil do paciente → novo/abrir atendimento)
  vtUseEffect(() => {
    if (!focus) return;
    if (focus.atendimentoId) {
      const at = atend.find((a) => a.id === focus.atendimentoId);
      // Item 1: backTo vem do foco (ex.: 'ficha:<id>' quando aberto pela ficha)
      const bt = window.vtNav ? window.vtNav.prontBackTo(focus, focus.patientId || (at && at.patientId)) : 'list';
      if (at && focus.returnToPront) openProntDirect(at, bt);
      else if (at) openExisting(at, { backTo: bt });
    } else if (focus.fromAgenda) {
      const appt = focus.fromAgenda;
      const allPats = ((window.VtStore.getData() || {}).patients) || [];
      const p = allPats.find((pt) => pt.name === appt.patient) || (focus.patientId ? findPatient(focus.patientId) : null);
      if (p && window.vtPatientBlockMsg && window.vtPatientBlockMsg(p)) {
        // p50: iniciar atendimento a partir do evento para paciente
        // não-ativo é bloqueado — nenhum prontuário novo é criado.
        window.vtToast(window.vtPatientBlockMsg(p), 'err');
      } else if (p) {
        const base = {};
        if (appt.kind) base.type = appt.kind;
        if (appt.vet) base.vet = appt.vet;
        // Rodada Custo Real: local/parceiraId do evento da Agenda
        // acompanham o atendimento criado pelo foco (custo de aluguel).
        if (appt.local) base.local = appt.local;
        if (appt.parceiraId) base.parceiraId = appt.parceiraId;
        if (appt.endereco) base.endereco = appt.endereco;
        if (appt.dur) { const dm = Math.round((Number(appt.dur) || 0) * 60); if (dm > 0) base.duracaoMin = dm; }
        if (appt.date) { const parts = appt.date.split('-'); base.date = parts[2] + '/' + parts[1] + '/' + parts[0]; }
        /* p60: o atendimento nasce carregando o que o agendamento já
           sabe — o VÍNCULO com o evento (base._agId: é ele que faz o
           fechamento marcar o evento como Realizado e o Dashboard
           não duplicar o paciente), a HORA agendada (antes nascia
           com a hora da abertura do prontuário — o "00:22" do
           Dashboard no E2E) e o VALOR (o lançado no evento; sem ele,
           o preço do tipo para a espécie do paciente). */
        if (appt.id) base._agId = appt.id;
        if (appt.start != null && appt.start !== '') { const hhFoco = fmtHL(appt.start); if (hhFoco) base.time = hhFoco; }
        const vHerdadoFoco = vtValorHerdadoDoAgendamento(appt.value, appt.kind, p.species);
        if (vHerdadoFoco) base.value = vHerdadoFoco;
        /* Rodada Trava Correção (p34): o foco da Agenda também NÃO
           trava mais o modelo (a p33 travava quando o tipo do evento
           resolvia para modelo específico). O tipo entra na base como
           sugestão (o prBlank deriva o consultModel dele); a trava é
           só da seleção no módulo Consulta. */
        const newAt = window.prBlank ? window.prBlank(p, base) : {};
        const ensured = window.prEnsure ? window.prEnsure(newAt, p) : newAt;
        // Rodada Fluxo de Consulta (2026-12-11): "Iniciar Atendimento"
        // vindo da Agenda abre SEMPRE o prontuário, qualquer que seja o
        // modelo — saiu o desvio da AB2 (B2) que abria o odontograma
        // para modelo odonto. Quem grava o atendimento é o autosave do
        // shell (commit inclui registro novo na lista).
        setView({ mode: 'pront', patient: p, at: ensured, backTo: 'list' });
      } else {
        window.vtToast('Paciente "' + (appt.patient || '') + '" não encontrado no cadastro.', 'err');
      }
    } else if (focus.patientId) {
      const p = findPatient(focus.patientId);
      if (p) openNew(p, window.vtNav ? window.vtNav.prontBackTo(focus, focus.patientId) : 'list');
    }
    if (clearFocus) clearFocus();
  }, [focus]);

  const removeAt = async (id) => {
    if (!window.vtIsAdmin || !window.vtIsAdmin()) { window.vtToast('Apenas administrador pode excluir.', 'err'); return; }
    const at = atend.find((a) => a.id === id);
    if (!at) return;
    // ITEM2 — proteção financeira (vale para TODOS os cartões que chamam removeAt):
    // lançamento PAGO vinculado bloqueia; lançamentos PENDENTES são avisados
    // na confirmação e removidos junto com o atendimento.
    const d = (store && store.getData()) || {};
    const txs = ((d.fin || {}).tx) || [];
    const prot = vtProtecaoExclusao(txs, id);
    if (prot.bloqueado) {
      window.vtToast('Exclusão bloqueada: este atendimento tem lançamento já pago no Financeiro. Cancele ou arquive o atendimento em vez de excluir.', 'err');
      return;
    }
    const msg = prot.pendentes.length
      ? `Excluir este atendimento? Ele tem ${prot.pendentes.length} lançamento(s) pendente(s) no Financeiro, que serão removidos junto. Esta ação não pode ser desfeita.`
      : 'Excluir este atendimento? Esta ação não pode ser desfeita.';
    if (!(await window.vtConfirm(msg, { title: 'Excluir atendimento', confirmLabel: 'Excluir' }))) return;
    const nextAt = atend.filter((a) => a.id !== id);
    // ITEM2 — exclusão cruzada: remove também o evento espelhado da Agenda
    // (agendaAppts com _mirroredAtId === id, ou o evento de at._agId) e o
    // evento do Google Calendar, espelhando o que AgendaModule.del faz
    // (VtGCal.deleteEvent quando há gcalId e o GCal está conectado).
    const agId = at._agId || (agenda.find((ev) => ev._mirroredAtId === id) || {}).id || null;
    const agEv = agId ? agenda.find((ev) => ev.id === agId) : null;
    const nextAg = agId ? agenda.filter((ev) => ev.id !== agId) : agenda;
    const patch = { atendimentos: nextAt };
    if (agId) { setAgenda(nextAg); patch.agendaAppts = nextAg; }
    if (prot.pendentes.length) {
      patch.fin = { ...(d.fin || {}), tx: txs.filter((t) => !(t.atId === id && t.kind === 'receita' && t.status === 'pendente')) };
    }
    setAtend(nextAt);
    if (store) store.setData(patch);
    if (agEv && agEv.gcalId && window.VtGCal && window.VtGCal.isConnected && window.VtGCal.isConnected()) {
      window.VtGCal.deleteEvent(agEv.gcalId).then(() => window.vtToast('Evento removido do Google Calendar.', 'ok')).catch(() => {});
    }
    window.vtToast('Atendimento excluído.', 'ok');
  };

  const commit = (at) => {
    const exists = atend.some((a) => a.id === at.id);
    const nextAt = exists ? atend.map((a) => a.id === at.id ? at : a) : [at, ...atend];
    setAtend(nextAt);
    const exPeso = (at.exame && at.exame.peso && at.exame.peso.v) ? at.exame.peso.v : null;
    const nextPatients = patients.map((p) => p.id === at.patientId ? { ...p, lastVisit: at.date, weight: at.weight || exPeso || p.weight } : p);
    setPatients(nextPatients);
    if (store) store.setData({ atendimentos: nextAt, patients: nextPatients });
    setView((v) => v.mode === 'pront' ? { ...v, at } : v);
  };
  const addWeight = (patient, w) => {
    const base = (weights[patient.id] || weightsFor(patient.id)).filter((x) => x.obs !== 'Registro inicial');
    const next = { ...weights, [patient.id]: [w, ...base] };
    setWeights(next);
    const nextPatients = patients.map((p) => p.id === patient.id ? { ...p, weight: w.weight, lastVisit: w.date } : p);
    setPatients(nextPatients);
    setView((v) => (v.mode === 'pront' && v.patient.id === patient.id) ? { ...v, patient: { ...v.patient, weight: w.weight } } : v);
    if (store) store.setData({ weights: next, patients: nextPatients });
    window.vtToast('Peso registrado.', 'ok');
  };
  const vaccinesFor = (id) => vaccines[id] || [];
  // Fonte da vacina: vaccines[patientId]. Espelha em at.vacinas os tipos
  // aplicados neste atendimento (atId) — é o que o alerta de vencimento
  // do Dashboard lê (auditoria §2). O Prontuario também espelha no `at`
  // local (autosave -> onCommit); aqui o espelho vai para o estado
  // `atend` + store quando o atId é informado.
  const saveVaccines = (patient, list, atId) => {
    const next = { ...vaccines, [patient.id]: list };
    setVaccines(next);
    const patch = { vaccines: next };
    if (atId) {
      const desteAt = (list || []).filter((v) => v.atId === atId)
        .map((v) => ({ id: v.id, tipo: v.tipo, tipoCustom: v.tipoCustom, aplicacao: v.aplicacao, proxima: v.proxima, vet: v.vet, atId: v.atId }));
      const nextAt = atend.map((a) => a.id === atId ? { ...a, vacinas: desteAt } : a);
      setAtend(nextAt);
      patch.atendimentos = nextAt;
    }
    if (store) store.setData(patch);
  };

  if (view.mode === 'pront') {
    // Item 1: voltar contextual do prontuário — ficha do paciente quando
    // aberto a partir dela (reabre via openPatient/focusPatientId, o mesmo
    // mecanismo de foco já usado para abrir a ficha), senão a lista.
    const prontBackTo = view.backTo || 'list';
    const prontBackDest = window.vtNav ? window.vtNav.resolveProntBack(prontBackTo) : { action: 'list' };
    const prontBackLabel = window.vtNav ? window.vtNav.prontBackLabel(prontBackTo, view.patient.name) : (prontBackTo.indexOf('ficha:') === 0 ? 'Ficha de ' + view.patient.name : 'Atendimentos');
    return <Prontuario patient={view.patient} atendimento={view.at} weights={weightsFor(view.patient.id)} vaccines={vaccinesFor(view.patient.id)} backLabel={prontBackLabel}
      onBack={() => { if (prontBackDest.action === 'openPatient' && openPatient) openPatient(prontBackDest.patientId); else setView({ mode: 'list' }); }} onCommit={commit}
      onAddWeight={(w) => addWeight(view.patient, w)} onSaveVaccines={(list) => saveVaccines(view.patient, list, view.at.id)}
      onOpenPatient={(pid) => { window.vtReturnToAtendimento = { patientId: pid, atendimentoId: view.at.id }; if (openPatient) openPatient(pid); }}
      onFinalizar={(at, info) => {
        if (info) {
          // Caminho único de finalização (vt-flow.js, idempotente por atId):
          // 1 lançamento por item, com atId + itemIds, pendente (forma e
          // data do recebimento são definidas em Finanças › A Receber).
          // O orçamento aprovado já vem somado em info.items (P1-5).
          const F = window.vtFlow;
          const money = (n) => window.vtMoney(n);
          if (!F) { window.vtToast('vt-flow.js não carregado — finalização abortada para não duplicar.', 'err'); return false; }
          const d = (store && store.getData()) || {};
          // Rodada 2 (item 5): respeita o "Pagamento já recebido" da aba
          // Finalizar do prontuário (antes era fixo pago:false/forma:null
          // e o lançamento nascia sempre pendente, sem método).
          const res = F.finalizarAtendimento(at, d, { items: info.items, pago: !!info.pago, forma: info.forma || null, parcelas: info.parcelas || 1, paidAt: info.paidAt || null, modo: 'porItem' });
          if (res.duplicado) {
            window.vtToast('Este atendimento já foi finalizado — nenhum lançamento duplicado.', 'err');
            setView({ mode: 'list' });
            setTab('realizados');
            return false;
          }
          if (store) store.setData({ atendimentos: d.atendimentos, fin: d.fin, inventory: d.inventory, inventoryMoves: d.inventoryMoves, orcamentos: d.orcamentos, agendaAppts: d.agendaAppts });
          /* Rodada Atendimento & Prontuário (p36, Parte C): conferir a
             PERSISTÊNCIA antes de comemorar. Se a gravação falhou
             (armazenamento cheio — ex.: anexo grande no atendimento),
             o fechamento NÃO está no banco: avisar nomeando o maior
             anexo e FICAR nesta tela para corrigir e tentar de novo,
             em vez de sair comemorando uma finalização que não existe
             (era o "não consigo finalizar" silencioso do Gabriel). */
          const conf = (store && store.getData()) || {};
          const atSalvo = (conf.atendimentos || []).find((a) => a.id === at.id);
          if (!atSalvo || !atSalvo.fechamento || atSalvo.fechamento.atId !== at.id) {
            const maior = (at.anexos || []).filter((f) => f && f.preview).sort((x, y) => String(y.preview).length - String(x.preview).length)[0];
            window.vtToast('A finalização NÃO foi salva' + (maior ? ' — o armazenamento local está cheio; o anexo "' + maior.nome + '" é o maior deste atendimento' : ' — o armazenamento local está cheio') + '. Remova ou reduza o anexo e finalize de novo.', 'err');
            return false;
          }
          if (Array.isArray(d.agendaAppts)) setAgenda(d.agendaAppts);
          commit(res.at);
          setView({ mode: 'list' });
          setTab('realizados');
          /* p60: o toast diz o destino do dinheiro — antes pago e
             não pago recebiam a mesma frase ("enviado para
             Finanças"), sem deixar claro se foi recebido ou ficou
             pendente (achado do E2E de 20/12). */
          window.vtToast(info.pago
            ? 'Atendimento finalizado! ' + money(res.fechamento.total) + ' recebido — lançado no Financeiro.'
            : 'Atendimento finalizado! ' + money(res.fechamento.total) + ' lançado como a receber no Financeiro.', 'ok');
          return true;
        } else {
          commit(at); setDarBaixa(at);
        }
      }}
      onOpenOdonto={() => { if (openOdonto) openOdonto(view.patient.id, { module: 'atendimentos', via: 'prontuario', patientId: view.patient.id, atendimentoId: view.at.id, backTo: prontBackTo }); }} />;
  }

  const types = ['Todos', ...window.vtConsults().map((t) => t.label)];
  const sorted = [...atend].sort((a, b) => parseBR(b.date) - parseBR(a.date));
  const list = sorted.filter((a) =>
    (filterType === 'Todos' || a.type === filterType) &&
    (filterVet === 'Todos' || (a.vet || '').replace('M.V. ', '') === filterVet) &&
    (a.patientName.toLowerCase().includes(q.toLowerCase()) || (a.procedure || '').toLowerCase().includes(q.toLowerCase())));
  const statusPill = (s) => s === 'agendado'
    ? <span className="pr-status-pill agendado">Agendado</span>
    : s === 'em_andamento' ? <span className="pr-status-pill andamento">Em andamento</span>
    : s === 'arquivado' ? <span className="pr-status-pill arquivado">Cancelado</span>
    : <span className="pr-status-pill finalizado">Concluído</span>;
  const statusCard = (s) => s === 'agendado'
    ? <span className="pr-status-pill agendado">Agendado</span>
    : s === 'confirmado' ? <span className="pr-status-pill confirmado">Confirmado</span>
    : s === 'aguardando' ? <span className="pr-status-pill aguardando">Aguardando</span>
    : s === 'em_andamento' ? <span className="pr-status-pill andamento">Em andamento</span>
    : s === 'arquivado' ? <span className="pr-status-pill cancelado">Cancelado</span>
    : <span className="pr-status-pill finalizado">Concluído</span>;
  // "Cobrar" é só um atalho para o mesmo núcleo de finalização (P0-1):
  // nunca cria lançamento próprio; se já houver fechamento, recusa.
  const cobrarAt = (a) => {
    const F = window.vtFlow;
    if (!F) { window.vtToast('vt-flow.js não carregado — cobrança abortada para não duplicar.', 'err'); return; }
    const d = (window.VtStore && window.VtStore.getData()) || {};
    if (F.jaFechado(a, d)) { window.vtToast('Este atendimento já foi cobrado/finalizado.', 'err'); return; }
    const items = F.montarItens(a, {});
    const total = items.reduce((s, it) => s + (Number(it.valor) || 0), 0);
    if (!total) { window.vtToast('Atendimento sem valor para cobrar.', 'err'); return; }
    const res = F.finalizarAtendimento(a, d, { items, pago: false, forma: null, modo: 'agregado' });
    if (window.VtStore) window.VtStore.setData({ atendimentos: d.atendimentos, fin: d.fin, inventory: d.inventory, inventoryMoves: d.inventoryMoves, orcamentos: d.orcamentos, agendaAppts: d.agendaAppts });
    if (Array.isArray(d.agendaAppts)) setAgenda(d.agendaAppts);
    setAtend(atend.map((x) => x.id === a.id ? res.at : x));
    window.vtToast('Cobrança lançada em Financeiro › Receitas.', 'ok');
  };
  // criar novo atendimento (status Agendado) a partir do formulário rápido — ou editar um existente
  const createNovo = (data) => {
    const p = findPatient(data.patientId); if (!p) { window.vtToast('Selecione um paciente.', 'err'); return; }
    const vetObj = window.vtVets().find((v) => v.name === data.vet) || {};
    if (data.id && atend.some((a) => a.id === data.id)) {
      const nextAt = atend.map((x) => x.id === data.id ? { ...x, type: data.type, date: data.date, time: data.time, vet: data.vet ? 'M.V. ' + data.vet : '', vetColor: vetObj.color || x.vetColor, value: data.value } : x);
      setAtend(nextAt); if (store) store.setData({ atendimentos: nextAt });
      setEditAt(null); window.vtToast('Atendimento atualizado.', 'ok');
      return;
    }
    // p50: defesa na criação — atendimento novo para paciente
    // não-ativo não nasce (a edição de um existente já retornou acima).
    if (window.vtPatientBlockMsg) { const bm = window.vtPatientBlockMsg(p); if (bm) { window.vtToast(bm, 'err'); return; } }
    const at = window.prEnsure(Object.assign(window.prBlank(p), {
      id: 'A' + Date.now().toString(36),
      type: data.type, date: data.date, time: data.time,
      vet: data.vet ? 'M.V. ' + data.vet : '', vetColor: vetObj.color || '#2f6fed',
      value: data.value, status: 'agendado',
    }), p);
    commit(at);
    setNovo(false);
    window.vtToast('Atendimento agendado para ' + p.name + '.', 'ok');
  };
  // BLOCO 4 — finaliza um atendimento agendado (fechamento clínico completo)
  const finalizarConsulta = (info) => {
    const a = darBaixa; if (!a) return;
    const F = window.vtFlow;
    const money = (n) => window.vtMoney(n);
    if (!F) { window.vtToast('vt-flow.js não carregado — finalização abortada para não duplicar.', 'err'); return; }
    const vetObj = window.vtVets().find((v) => v.name === info.prof) || {};
    const procList = [];
    /* p76 (defeito 3): a consulta NÃO entra mais como linha de
       procedimento — o núcleo (montarItens) já monta o item de
       Consulta a partir de at.value, e a linha sintética antiga
       cobrava a consulta DUAS vezes (fechamento de R$ 360 numa
       consulta de R$ 180, provado no harness). O valor da consulta
       do modal vai em atComInfo.value (abaixo). */
    // Item 4 — custo real na baixa completa: o modal só informa
    // nome+valor dos procedimentos (texto livre, sem id), então o
    // custo é buscado no Catálogo de Serviços (window.vtServiceCatalog,
    // store.serviceCatalog) casando por nome normalizado (trim/caixa/
    // espaços), preferindo itens do tipo 'Procedimento'. É o campo
    // `custo` do item de catálogo — o mesmo que o prontuário grava em
    // at.procedimentos[].custo e que vtFlow.montarItens copia para
    // at.itens[].custo. O svcId vai junto e vira refId do item
    // (identidade p/ a curva ABC). Sem casamento no catálogo, o custo
    // segue 0 (não inventa custo). A consulta continua com custo 0:
    // o catálogo de serviços não tem custo cadastrado para ela
    // (preço de consulta vive em vtConsults, sem campo de custo).
    // p76: os INSUMOS agora são copiados (da linha registrada ou,
    // na falta, do kit do serviço do catálogo) — a decisão antiga
    // de "este caminho nunca baixou estoque" é justamente o
    // defeito 3: os dois caminhos de finalização executam o MESMO
    // núcleo, com os insumos dos itens.
    const normNomeSvc = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const catalogoSvc = (window.vtServiceCatalog ? window.vtServiceCatalog() : []) || [];
    const svcDoNome = (nome) => {
      const alvo = normNomeSvc(nome); if (!alvo) return null;
      return catalogoSvc.find((c) => c && normNomeSvc(c.nome) === alvo && c.tipo === 'Procedimento')
        || catalogoSvc.find((c) => c && normNomeSvc(c.nome) === alvo)
        || null;
    };
    info.procedimentos.forEach((p) => {
      const svc = svcDoNome(p.nome);
      const svcId = p.svcId || (svc ? (svc.id || null) : null);
      const svcKit = svc || catalogoSvc.find((c) => c && c.id === svcId);
      const insumos = (p.insumos && p.insumos.length) ? p.insumos : (svcKit && Array.isArray(svcKit.insumos) ? svcKit.insumos : []);
      procList.push({ nome: p.nome, valor: p.valor, custo: svc ? (Number(svc.custo) || 0) : 0, tempo: '', svcId, insumos });
    });
    // O modal informa procedimentos/medicamentos; o núcleo (vt-flow.js)
    // monta os itens, baixa o estoque e cria o lançamento — respeitando
    // pago/forma (antes marcava sempre pendente mesmo com forma escolhida).
    const atComInfo = {
      ...a, date: info.data, time: info.hora,
      /* p76: o valor da consulta confirmado no modal substitui
         at.value — é dele que o núcleo monta o item de Consulta
         (uma vez só). Consulta desmarcada → 0 (o financeiro
         ignora item de valor 0). */
      value: info.consulta && info.consulta.on ? info.consulta.valor : 0,
      vet: info.prof ? 'M.V. ' + info.prof : a.vet, vetColor: vetObj.color || a.vetColor,
      procedimentos: procList, medicamentos: info.medicamentos,
      // Rodada Deslocamento: campos lançados no modal vão para o
      // atendimento; o núcleo recalcula o custo no fechamento.
      deslocamento: info.deslocamento || a.deslocamento || null,
    };
    const d = (store && store.getData()) || {};
    const res = F.finalizarAtendimento(atComInfo, d, {
      pago: !!info.pago, forma: info.forma, paidAt: info.paidAt || null, modo: 'agregado', vet: info.prof,
    });
    if (res.duplicado) {
      window.vtToast('Este atendimento já foi finalizado — nenhum lançamento duplicado.', 'err');
      setDarBaixa(null);
      return;
    }
    // Compat: subtotais do modal seguem no fechamento (leitura legada).
    res.at.fechamento = { ...res.at.fechamento, subConsulta: info.subConsulta, subProc: info.subProc, subMed: info.subMed };
    const nextAt = atend.map((x) => x.id === a.id ? res.at : x);
    setAtend(nextAt);
    const nextPatients = patients.map((pp) => pp.id === a.patientId ? { ...pp, lastVisit: info.data } : pp);
    setPatients(nextPatients);
    if (store) store.setData({ atendimentos: nextAt, fin: d.fin, inventory: d.inventory, inventoryMoves: d.inventoryMoves, orcamentos: d.orcamentos, patients: nextPatients });
    // PACOTE A — se veio da Agenda, marca o evento original como Realizado
    if (a._agId) { const nextAg = agenda.map((x) => x.id === a._agId ? { ...x, status: 'Realizado' } : x); setAgenda(nextAg); if (store) store.setData({ agendaAppts: nextAg }); }
    // WhatsApp ao tutor com resumo pré-formatado (usa o modelo 3 de Configurações › Integrações)
    if (info.enviarWhats && info.whatsNum) {
      const vcfg = window.vtConfig ? window.vtConfig() : {};
      const clinica = (window.vtClinic && window.vtClinic().name) || 'nossa clínica';
      const header = vcfg.waTplPos
        ? window.vtFillTemplate(vcfg.waTplPos, { paciente: a.patientName, tutor: a.patientName && (findPatient(a.patientId) || {}).owner || '', data: info.data, hora: info.hora, clinica, total: money(res.fechamento.total) })
        : ('*Resumo do atendimento — ' + a.patientName + '*');
      const lines = [header, '', (a.type || 'Consulta') + ' · ' + info.data + ' ' + info.hora, ''];
      if (info.consulta.on) lines.push('• Consulta: ' + money(info.consulta.valor));
      info.procedimentos.forEach((p) => lines.push('• ' + p.nome + ': ' + money(p.valor)));
      info.medicamentos.forEach((m) => lines.push('• ' + m.nome + ' (' + m.qtd + 'x): ' + money(m.total)));
      lines.push('', '*TOTAL: ' + money(res.fechamento.total) + '*', 'Forma de pagamento: ' + info.forma);
      const link = window.vtWaLink(info.whatsNum, lines.join('\n'));
      if (link) window.open(link, '_blank', 'noopener');
    }
    setDarBaixa(null);
    setView({ mode: 'list' });
    setTab('realizados');
    /* p60: mesmo acerto do onFinalizar — o toast diferencia
       recebido de a receber (antes era a frase única "enviado para
       Finanças" nos dois casos). */
    window.vtToast(info.pago
      ? 'Atendimento finalizado! Valor: ' + money(res.fechamento.total) + ' recebido — lançado no Financeiro.'
      : 'Atendimento finalizado! Valor: ' + money(res.fechamento.total) + ' lançado como a receber no Financeiro.', 'ok');
  };
  // PACOTE A — confirmar agendamento (atualiza status no atendimento e/ou no agendaAppts → 'Confirmado')
  const confirmarAt = (a) => {
    if (a._fromAgenda) {
      const nextAg = agenda.map((x) => x.id === a._agId ? { ...x, status: 'Confirmado' } : x);
      persistAgenda(nextAg);
      window.vtToast('Agendamento confirmado.', 'ok');
      return;
    }
    const nextAt = atend.map((x) => x.id === a.id ? { ...x, status: 'confirmado' } : x);
    setAtend(nextAt);
    let nextAg = agenda;
    if (a._agId) { nextAg = agenda.map((x) => x.id === a._agId ? { ...x, status: 'Confirmado' } : x); setAgenda(nextAg); }
    if (store) store.setData(a._agId ? { atendimentos: nextAt, agendaAppts: nextAg } : { atendimentos: nextAt });
    window.vtToast('Atendimento confirmado.', 'ok');
  };
  // BLOCO 3 — cancelar com motivo
  const cancelarComMotivo = (motivo) => {
    const a = cancelar; if (!a) return;
    const nextAt = atend.map((x) => x.id === a.id ? { ...x, status: 'arquivado', motivoCancelamento: motivo || '' } : x);
    setAtend(nextAt);
    let nextAg = agenda;
    if (a._agId) { nextAg = agenda.map((x) => x.id === a._agId ? { ...x, status: 'Cancelado', motivo: motivo || '' } : x); setAgenda(nextAg); }
    if (store) store.setData(a._agId ? { atendimentos: nextAt, agendaAppts: nextAg } : { atendimentos: nextAt });
    setCancelar(null); window.vtToast('Atendimento cancelado.', 'ok');
  };
  // BLOCO 3 — fechar o mês: arquiva os realizados do mês atual
  const mesAtualLabel = vtMesLabel(new Date());
  const realizadosDoMes = atend.filter((a) => vtIsRealizado(a) && vtMesFromBR(a.date) === mesAtualLabel && !a.arquivadoEm);
  const fecharMes = () => {
    const ids = new Set(realizadosDoMes.map((a) => a.id));
    if (!ids.size) { window.vtToast('Nenhum atendimento realizado em ' + mesAtualLabel + ' para arquivar.', 'err'); return; }
    const nextAt = atend.map((a) => ids.has(a.id) ? { ...a, arquivadoEm: mesAtualLabel } : a);
    setAtend(nextAt); if (store) store.setData({ atendimentos: nextAt });
    setFecharMesOpen(false); setTab('historico');
    window.vtToast(mesAtualLabel + ' arquivado com sucesso!', 'ok');
  };
  // iniciar: Agendado → Em andamento + abre o PRONTUÁRIO CLÍNICO —
  // para TODOS os modelos. Rodada Fluxo de Consulta (2026-12-11):
  // saiu a exceção da AB2 que mandava o modelo 'odonto' para o
  // odontograma (e gravava o consultModel derivado no registro): o
  // Gabriel separou as coisas — "Odontograma é diferente de
  // consulta" — e o modelo passa a ser escolhido só dentro da ficha.
  const iniciarAt = (a) => {
    const next = { ...a, status: 'em_andamento' };
    const nextAt = atend.map((x) => x.id === a.id ? next : x);
    setAtend(nextAt); if (store) store.setData({ atendimentos: nextAt });
    window.vtToast('Atendimento iniciado. Abrindo prontuário clínico…', 'ok');
    openExisting(next);
  };
  // finalizar: Em andamento → Concluído + cria lançamento no Financeiro
  // finalizar: Em andamento → Concluído + cria lançamento no Financeiro
  // (mesmo núcleo idempotente; respeita pago/forma do modal).
  const finalizarAt = (a, info) => {
    const F = window.vtFlow;
    if (!F) { window.vtToast('vt-flow.js não carregado — finalização abortada para não duplicar.', 'err'); return; }
    const val = F.parseMoney(info.value);
    const d = (store && store.getData()) || {};
    const atObs = { ...a, notes: info.obs ? ((a.notes ? a.notes + ' · ' : '') + info.obs) : a.notes };
    /* p76 (defeito 3 da verificação ao vivo): este caminho montava
       UM item sintético com insumos: [] e jogava fora tudo o que
       estava registrado no atendimento — finalizar pela lista não
       baixava estoque e o medicamento sumia do fechamento. Agora
       os itens são os do NÚCLEO (F.montarItens, os mesmos do
       fechamento por dentro do atendimento: itens gravados/
       editados, procedimentos e medicamentos com seus insumos) e
       o valor final editado neste modal é reconciliado como
       DELTA sobre os itens (primeiro no item de Consulta, depois
       nos maiores), sem tocar nos insumos de nenhum item. */
    let items = [];
    try { items = F.montarItens(atObs, { serviceCatalog: d.serviceCatalog || [] }) || []; } catch (e) { items = []; }
    if (!items.length) {
      items = [{ id: 'it-' + Date.now().toString(36), atId: a.id, patientId: a.patientId, tipo: a.type || 'Consulta', refId: null, nome: a.type || 'Atendimento', qtd: 1, valorUnit: val, desconto: 0, valor: val, custo: 0, insumos: [], status: 'realizado' }];
    } else {
      const soma = items.reduce((s, it) => s + (Number(it.valor) || 0), 0);
      let delta = Math.round((val - soma) * 100) / 100;
      if (delta !== 0) {
        const ordem = items.slice().sort((x, y) => ((y.tipo === 'Consulta' ? 1 : 0) - (x.tipo === 'Consulta' ? 1 : 0)) || ((Number(y.valor) || 0) - (Number(x.valor) || 0)));
        for (const it of ordem) {
          if (delta === 0) break;
          const atual = Number(it.valor) || 0;
          const novo = Math.max(0, Math.round((atual + delta) * 100) / 100);
          delta = Math.round((delta - (novo - atual)) * 100) / 100;
          it.valor = novo;
          it.valorUnit = it.qtd ? Math.round((novo / it.qtd) * 100) / 100 : novo;
        }
      }
    }
    const res = F.finalizarAtendimento(atObs, d, { items, pago: !!info.pago, forma: info.method, paidAt: info.paidAt || null, modo: 'agregado' });
    const paid = !!info.pago;
    if (res.duplicado) {
      window.vtToast('Este atendimento já foi finalizado — nenhum lançamento duplicado.', 'err');
      setFinalizar(null);
      return;
    }
    const nextAt = atend.map((x) => x.id === a.id ? res.at : x);
    setAtend(nextAt);
    if (Array.isArray(d.agendaAppts)) setAgenda(d.agendaAppts);
    if (store) store.setData({ atendimentos: nextAt, fin: d.fin, inventory: d.inventory, inventoryMoves: d.inventoryMoves, orcamentos: d.orcamentos, agendaAppts: d.agendaAppts });
    setFinalizar(null);
    window.vtToast(val ? `Atendimento concluído. Receita ${paid ? 'paga' : 'pendente'} lançada no Financeiro.` : 'Atendimento concluído.', 'ok');
  };
  const cancelarAt = async (a) => {
    if (!(await window.vtConfirm('Cancelar este atendimento?', { title: 'Cancelar atendimento', confirmLabel: 'Confirmar cancelamento' }))) return;
    const nextAt = atend.map((x) => x.id === a.id ? { ...x, status: 'arquivado' } : x);
    setAtend(nextAt);
    // ITEM2 — consistência com cancelarComMotivo: o evento espelhado da
    // Agenda (at._agId) também é marcado como Cancelado.
    let nextAg = agenda;
    if (a._agId) { nextAg = agenda.map((x) => x.id === a._agId ? { ...x, status: 'Cancelado' } : x); setAgenda(nextAg); }
    if (store) store.setData(a._agId ? { atendimentos: nextAt, agendaAppts: nextAg } : { atendimentos: nextAt });
    window.vtToast('Atendimento cancelado.', 'ok');
  };
  const retornoAt = (a) => { window.vtToast('Abra a Agenda para marcar o retorno de ' + a.patientName + '.', 'ok'); };
  // Rodada Fluxo de Consulta: os chips de modelo do walk-in (Item 3)
  // foram removidos — "Atender agora" cria o atendimento direto, sem
  // perguntar o modelo; a escolha é só dentro da ficha (PrConsulta).
  const heroResults = patients.filter((p) => p.status !== 'Óbito' && (p.name.toLowerCase().includes(heroQ.toLowerCase()) || (p.owner || '').toLowerCase().includes(heroQ.toLowerCase())));

  // ----- listas por aba (Bloco 3) -----
  const fSearch = (a) => (a.patientName || '').toLowerCase().includes(q.toLowerCase()) || (a.type || '').toLowerCase().includes(q.toLowerCase());
  const fFilters = (a) => (filterType === 'Todos' || a.type === filterType) && (filterVet === 'Todos' || (a.vet || '').replace('M.V. ', '') === filterVet);
  // PACOTE A — entradas vindas da Agenda (vtAgenda → store.agendaAppts) que ainda não viraram atendimento
  const atendKeys = new Set(atend.map((a) => (a.patientName || '').toLowerCase().trim() + '|' + (a.date || '') + '|' + (a.time || '')));
  const agendaExtra = agenda
    .filter((ev) => ev.patient && agIsAgendado(ev.status) && !ev._mirroredAtId)
    .map((ev) => {
      const p = patients.find((x) => (ev.patientId && x.id === ev.patientId) || x.name === ev.patient) || {}; // p70: ID primeiro (o evento passou a gravar patientId)
      return {
        id: 'AG:' + ev.id, _fromAgenda: true, _agId: ev.id,
        patientName: ev.patient, patientId: p.id || null,
        type: ev.kind || 'Consulta', date: isoToBR(ev.date), time: fmtHL(ev.start),
        vet: ev.vet || '', vetColor: agVetColor(ev), value: ev.value || '',
        // Rodada Custo Real: o LOCAL do evento (p25: 'Parceira: <nome>'
        // + parceiraId + endereco) e a duração agendada atravessam a
        // conversão — sem eles o atendimento nascia sempre 'Clínica
        // própria' e o aluguel da parceira nunca entrava no custo.
        local: ev.local || '', parceiraId: ev.parceiraId || '', endereco: ev.endereco || '',
        dur: ev.dur,
        status: ev.status === 'Confirmado' ? 'confirmado' : 'agendado',
      };
    })
    .filter((c) => !atendKeys.has((c.patientName || '').toLowerCase().trim() + '|' + c.date + '|' + c.time));
  // ITEM2 — classificação Hoje / Pendentes / Realizados / Histórico
  // (funções puras vtClassificaAtendimentos, no topo do arquivo). A baixa
  // financeira é lida fresca do store (fin.tx), como em cobrarAt.
  const hojeBR = window.PR ? window.PR.todayBR() : '';
  const finTxs = (((store && store.getData()) || {}).fin || {}).tx || [];
  const cls = vtClassificaAtendimentos(atend, agendaExtra, finTxs, hojeBR, mesAtualLabel);
  const hojeList = cls.hoje.filter(fSearch).filter(fFilters);
  const pendAtrasados = cls.atrasados.filter(fSearch).filter(fFilters);
  const pendSemBaixa = cls.semBaixa.filter(fSearch).filter(fFilters);
  // TELA DO DIA — a lista principal (aba "Hoje") é o cls.dia já filtrado:
  // atrasados não finalizados primeiro, depois os agendados de hoje.
  const diaList = [...pendAtrasados, ...hojeList];
  // Aba Pendentes agora é só financeira (realizados sem baixa).
  const pendentesCount = pendSemBaixa.length;
  const realizadosMes = cls.realizadosMes.filter(fSearch).filter(fFilters);
  const mesesMap = cls.historico;
  const mesesList = Object.keys(mesesMap).sort((x, y) => parseBR(mesesMap[y][0].date) - parseBR(mesesMap[x][0].date));
  const diasAtraso = (a) => Math.max(1, Math.round((parseBR(hojeBR) - parseBR(a.date)) / 86400000));
  const histMatch = (a) => { const t = histSearch.trim(); return !t || (a.date || '').includes(t); };
  const whatsFor = (a) => { const p = findPatient(a.patientId) || {}; const d = (store && store.getData()) || {}; const ow = ((d.owners) || []).find((o) => o.name === p.owner) || {}; return p.whats || ow.whats || (ow.phone && ow.phone !== '—' ? ow.phone : '') || p.phone || ''; };

  // ITEM2 — cartões da Tela do Dia (agendados, sempre NÃO finalizados) e de
  // Realizados/Pendentes (realizados), com as mesmas classes já existentes.
  const renderAgCard = (a) => { const p = findPatient(a.patientId) || { name: a.patientName }; const owner = p.owner || '';
  // TELA DO DIA — todo cartão desta lista é de atendimento NÃO finalizado:
  // marcação vermelha (borda + etiqueta). Dias anteriores ganham o atraso.
  const naoFin = vtEhNaoFinalizado(a);
  const diasAtr = naoFin && parseBR(a.date) > 0 && parseBR(hojeBR) > 0 && parseBR(a.date) < parseBR(hojeBR) ? diasAtraso(a) : 0;
  return (
    <div key={a.id} className={`vt-at-card${naoFin ? ' vt-at-nao-finalizado' : ''}`}>
      <div className="vt-at-card-top vt-at-clk" onClick={() => a.patientId ? openExisting(a._fromAgenda ? mirrorAgenda(a) : a) : window.vtToast('Paciente não cadastrado — cadastre-o para abrir o prontuário.', 'err')} title="Ver prontuário">
        <PetAvatar p={p} />
        <span className="vt-at-c-name"><b>{a.patientName}</b><i>{[p.species, owner].filter(Boolean).join(' · ') || '—'}</i></span>
        {a._fromAgenda ? <span className="vt-at-origin" title="Criado na Agenda">📅 Agenda</span> : <span className="vt-at-origin sistema" title="Criado no Sistema">🏥 Sistema</span>}
        {statusCard(a.status)}
        {naoFin && <span className="vt-at-naofin">Não finalizado{diasAtr ? ` · há ${diasAtr} dia${diasAtr > 1 ? 's' : ''}` : ''}</span>}
      </div>
      <div className="vt-at-card-meta">
        <div><span>Data</span><b>{a.date || '—'}</b></div>
        <div><span>Hora</span><b>{a.time || '—'}</b></div>
        <div><span>Procedimento</span><b>{a.type || '—'}</b></div>
        <div><span>Profissional</span><b style={{ color: a.vetColor }}>{(a.vet || '—').replace('M.V. ', '')}</b></div>
      </div>
      <div className="vt-at-card-actions">
        {a.status === 'em_andamento' ? (
          <>
            <button className="vt-at-cbtn finish" onClick={() => setFinalizar(a._fromAgenda ? mirrorAgenda(a) : a)}><VtIcon name="check" size={14} /> Finalizar</button>
            <button className="vt-at-cbtn primary" onClick={() => setDarBaixa(a._fromAgenda ? mirrorAgenda(a) : a)}><VtIcon name="stethoscope" size={13} /> Baixa completa</button>
          </>
        ) : (
          <>
            {a.status !== 'confirmado' && <button className="vt-at-cbtn confirm" onClick={() => confirmarAt(a)}><VtIcon name="check" size={13} /> Confirmar</button>}
            <button className="vt-at-cbtn" style={{ background: 'var(--primary)', color: '#fff', borderColor: 'var(--primary)' }} onClick={() => iniciarAt(a._fromAgenda ? mirrorAgenda(a) : a)}>▶ Iniciar</button>
            <button className="vt-at-cbtn finish" onClick={() => setDarBaixa(a._fromAgenda ? mirrorAgenda(a) : a)}><VtIcon name="check" size={14} /> Dar baixa</button>
          </>
        )}
        <button className="vt-at-cbtn" onClick={() => setEditAt(a._fromAgenda ? mirrorAgenda(a) : a)}><VtIcon name="pen" size={13} /> Editar</button>
        <button className="vt-at-cbtn danger" onClick={() => setCancelar(a._fromAgenda ? mirrorAgenda(a) : a)}>✗ Cancelar</button>
        <button className="vt-at-cbtn danger" onClick={() => a._fromAgenda ? removeAgendaAppt(a._agId) : removeAt(a.id)}>🗑 Excluir</button>
      </div>
    </div>
  ); };
  const renderRealCard = (a) => { const p = findPatient(a.patientId) || { name: a.patientName }; const owner = p.owner || ''; return (
    <div key={a.id} className="vt-at-card">
      <div className="vt-at-card-top vt-at-clk" onClick={() => openExisting(a)} title="Ver prontuário">
        <PetAvatar p={p} />
        <span className="vt-at-c-name"><b>{a.patientName}</b><i>{[p.species, owner].filter(Boolean).join(' · ') || '—'}</i></span>
        {statusCard(a.status)}
      </div>
      <div className="vt-at-card-meta">
        <div><span>Data</span><b>{a.date || '—'}</b></div>
        <div><span>Hora</span><b>{a.time || '—'}</b></div>
        <div><span>Procedimento</span><b>{a.type || '—'}</b></div>
        <div><span>Valor total</span><b style={{ color: 'var(--green)' }}>{a.value || '—'}</b></div>
      </div>
      <div className="vt-at-card-actions">
        <button className="vt-at-cbtn primary" onClick={() => openExisting(a)}><VtIcon name="stethoscope" size={14} /> Ver prontuário</button>
        <button className="vt-at-cbtn danger" onClick={() => removeAt(a.id)}>🗑 Excluir</button>
      </div>
    </div>
  ); };

  return (
    <div>
      <div className="vt-page-head vt-head-row">
        <div><h1>Atendimentos</h1><p>{atend.length} atendimentos · prontuário eletrônico</p></div>
        <button className="vt-btn-primary" onClick={() => setNovo(true)}><VtIcon name="plus" size={17} /> Agendar atendimento</button>
      </div>

      {/* Central de Atendimento — busca grande para iniciar o atendimento */}
      <div className="vt-at-central">
        <div className="vt-at-central-search">
          <VtIcon name="search" size={22} />
          <input placeholder="Busque um paciente para iniciar o atendimento…" value={heroQ} maxLength={100} onChange={(e) => setHeroQ(e.target.value)} />
          {heroQ && <button className="vt-at-central-x" onClick={() => setHeroQ('')}>×</button>}
        </div>
        <div className="vt-at-central-meta">
          <span className="vt-at-central-stat"><b>{diaList.length}</b> na fila</span>
          <span className="vt-at-central-dot" />
          <span className="vt-at-central-stat"><b>{realizadosMes.length}</b> finalizados ({mesAtualLabel})</span>
        </div>
        {heroQ.trim() && (
          <div className="vt-at-central-results">
            {heroResults.slice(0, 8).map((p) => (
              <div key={p.id} className="pr-pick-row" style={{ cursor: 'default' }}>
                <PetAvatar p={p} />
                <span style={{ flex: 1 }}><b>{p.name}</b><i>{[p.species, p.breed, p.owner].filter(Boolean).join(' · ')}</i></span>
                <button className="vt-btn-primary" onClick={() => { setHeroQ(''); openNew(p); }}>Atender agora</button>
                <button className="vt-btn-ghost" onClick={() => openPatient && openPatient(p.id)}>Ver ficha</button>
              </div>
            ))}
            {heroResults.length === 0 && <p className="pr-empty" style={{ padding: '10px 4px' }}>Nenhum paciente encontrado para “{heroQ}”.</p>}
          </div>
        )}
      </div>
      <div className="pf-tabs" style={{ marginBottom: 18 }}>
        <button className={`pf-tab${tab === 'hoje' ? ' on' : ''}`} onClick={() => setTab('hoje')}>📅 Hoje <span className="vt-count-badge">{diaList.length}</span></button>
        <button className={`pf-tab${tab === 'pendentes' ? ' on' : ''}`} onClick={() => setTab('pendentes')}>Pendentes <span className="vt-count-badge">{pendentesCount}</span></button>
        <button className={`pf-tab${tab === 'realizados' ? ' on' : ''}`} onClick={() => setTab('realizados')}>✅ Realizados ({mesAtualLabel})</button>
        <button className={`pf-tab${tab === 'historico' ? ' on' : ''}`} onClick={() => setTab('historico')}>📁 Histórico {mesesList.length ? <span className="vt-count-badge">{mesesList.length}</span> : null}</button>
      </div>

      {tab !== 'historico' && (
        <div className="vt-toolbar-row">
          <div className="vt-search inline"><VtIcon name="search" size={17} /><input placeholder="Buscar por paciente ou procedimento..." value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} /></div>
          <label className="vtf" style={{ flex: 'none', width: 190 }}>
            <span className="vtf-inputwrap"><select className="vtf-input" value={filterType} onChange={(e) => setFilterType(e.target.value)}>{types.map((t) => <option key={t}>{t}</option>)}</select></span>
          </label>
          <label className="vtf" style={{ flex: 'none', width: 180 }}>
            <span className="vtf-inputwrap"><select className="vtf-input" value={filterVet} onChange={(e) => setFilterVet(e.target.value)}>{['Todos', ...window.vtVets().map((v) => v.name)].map((t) => <option key={t}>{t}</option>)}</select></span>
          </label>
          {tab === 'realizados' && <button className="vt-btn-ghost" style={{ marginLeft: 'auto' }} onClick={() => setFecharMesOpen(true)}>📁 Fechar Mês de {mesAtualLabel}</button>}
        </div>
      )}

      {/* ABA 1 — Tela do Dia: atrasados NÃO finalizados (vermelho) + agendados de hoje.
          Futuros e finalizados NÃO aparecem aqui (spec do Gabriel, 2026-12-11). */}
      {tab === 'hoje' && (
        diaList.length === 0
          ? <div className="vt-card"><div className="vt-empty-row">Nenhum atendimento para hoje.</div></div>
          : <div>
              {pendAtrasados.length > 0 && (
                <div>
                  <p style={{ margin: '4px 0 10px', fontWeight: 700, color: 'var(--red)' }}>Não finalizados — dias anteriores</p>
                  {[...new Set(pendAtrasados.map((a) => a.date))].map((dt) => (
                    <div key={dt}>
                      <p style={{ margin: '10px 0 8px', color: 'var(--red)' }}><b>{fmtDate(dt)}</b> — há {diasAtraso({ date: dt })} dia{diasAtraso({ date: dt }) > 1 ? 's' : ''} de atraso</p>
                      <div className="vt-at-cards">
                        {pendAtrasados.filter((a) => a.date === dt).map((a) => renderAgCard(a))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {hojeList.length > 0 && (
                <div>
                  {pendAtrasados.length > 0 && <p style={{ margin: '16px 0 10px', fontWeight: 700 }}>Hoje — {hojeBR}</p>}
                  <div className="vt-at-cards">
                    {hojeList.map((a) => renderAgCard(a))}
                  </div>
                </div>
              )}
            </div>
      )}

      {/* ABA 2 — Pendentes: só pendências financeiras (realizados sem baixa).
          Os atrasados não finalizados moram na Tela do Dia (aba Hoje). */}
      {tab === 'pendentes' && (
        pendentesCount === 0
          ? <div className="vt-card"><div className="vt-empty-row">Nenhuma pendência financeira. Tudo em dia.</div></div>
          : <div>
              <p style={{ margin: '4px 0 10px', fontWeight: 700 }}>Realizados sem baixa financeira</p>
              <div className="vt-at-cards">
                {pendSemBaixa.map((a) => renderRealCard(a))}
              </div>
            </div>
      )}

      {/* ABA 3 — Realizados (mês atual) */}
      {tab === 'realizados' && (
        realizadosMes.length === 0
          ? <div className="vt-card"><div className="vt-empty-row">Nenhum atendimento realizado em {mesAtualLabel}.</div></div>
          : <div className="vt-at-cards">
              {realizadosMes.map((a) => renderRealCard(a))}
            </div>
      )}

      {/* ABA 4 — Histórico (meses anteriores automáticos + arquivados) */}
      {tab === 'historico' && (
        <div>
          <div className="vt-toolbar-row">
            <div className="vt-search inline"><VtIcon name="search" size={17} /><input placeholder="Buscar por data (dia/mês/ano)…" value={histSearch} maxLength={100} onChange={(e) => setHistSearch(e.target.value)} /></div>
          </div>
          {mesesList.length === 0
            ? <div className="vt-card"><div className="vt-empty-row">Nenhum atendimento em meses anteriores ainda. Atendimentos realizados de meses anteriores aparecem aqui automaticamente.</div></div>
            : mesesList.map((mes) => {
                const items = mesesMap[mes].filter(histMatch).sort((a, b) => parseBR(b.date) - parseBR(a.date));
                const open = expMes === mes || (histSearch.trim() && items.length);
                return (
                  <div key={mes} className="vt-card vt-hist-mes">
                    <button className="vt-hist-head" onClick={() => setExpMes(expMes === mes ? null : mes)}>
                      <span><b>{mes}</b> — {mesesMap[mes].length} atendimento{mesesMap[mes].length > 1 ? 's' : ''}</span>
                      <span className={`vt-hist-chev${open ? ' open' : ''}`}><VtIcon name="chevron" size={16} /></span>
                    </button>
                    {open && (
                      <div className="vt-hist-body">
                        {items.length === 0
                          ? <p className="pr-empty" style={{ padding: '6px 2px' }}>Nenhum atendimento nesta data.</p>
                          : items.map((a) => (
                            <div key={a.id} style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                              <button className="vt-hist-row" style={{ flex: 1 }} onClick={() => openExisting(a)}>
                                <span className="vt-hist-date">{fmtDate(a.date)}{a.time ? ' · ' + a.time : ''}</span>
                                <span className="vt-hist-pat"><b>{a.patientName}</b><i>{a.type}</i></span>
                                <span className="vt-hist-val">{a.value || '—'}</span>
                                <VtIcon name="chevron" size={15} />
                              </button>
                              <button className="vt-at-cbtn danger" onClick={() => removeAt(a.id)}>🗑 Excluir</button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
        </div>
      )}

      {novo && <NovoAtendimentoModal patients={patients} onClose={() => setNovo(false)} onSave={createNovo} />}
      {editAt && <NovoAtendimentoModal patients={patients} initial={editAt} onClose={() => setEditAt(null)} onSave={createNovo} />}
      {finalizar && <FinalizarAtendimentoModal at={finalizar} onClose={() => setFinalizar(null)} onConfirm={(info) => finalizarAt(finalizar, info)} />}
      {darBaixa && <FinalizarConsultaModal at={darBaixa} patient={findPatient(darBaixa.patientId)} defaultWhats={whatsFor(darBaixa)} onClose={() => setDarBaixa(null)} onConfirm={finalizarConsulta} />}
      {cancelar && <CancelarAtendimentoModal at={cancelar} onClose={() => setCancelar(null)} onConfirm={cancelarComMotivo} />}
      {fecharMesOpen && (
        <div className="fin-modal-bg" onClick={() => setFecharMesOpen(false)}>
          <div className="fin-modal" style={{ width: 420 }} onClick={(e) => e.stopPropagation()}>
            <button className="fin-modal-x" onClick={() => setFecharMesOpen(false)}>×</button>
            <h3>Fechar mês</h3>
            <p>Arquivar <b>{realizadosDoMes.length}</b> atendimento{realizadosDoMes.length !== 1 ? 's' : ''} de <b>{mesAtualLabel}</b>? Eles sairão da aba Realizados e irão para o Histórico.</p>
            <div className="fin-modal-actions" style={{ marginTop: 12 }}>
              <button className="vt-btn-ghost" onClick={() => setFecharMesOpen(false)}>Cancelar</button>
              <button className="vt-btn-primary" onClick={fecharMes}><VtIcon name="box" size={16} /> Arquivar mês</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function parseBR(d) { const m = (d || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : 0; }

Object.assign(window, { AtendimentoHistory, AtendimentosModule });
