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
/* Grava valor/resultado na solicitação: cria o objeto se o exame só
   existia como string (legado da aba Pedido de Exames) ou só em
   examesComp — é isso que faz o resultado SALVAR e reaparecer. */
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
  const [view, setView] = eUse('pick');
  const [novoExame, setNovoExame] = eUse('');
  const activeId = at.consultModel || 'geral';
  const activeM  = models.find((m) => m.id === activeId) || models[0];
  const activeC  = CONSULT_COLORS[activeId] || 'var(--teal)';
  /* Seções visíveis do modelo — Rodada A; default tudo ligado = comportamento atual. */
  const inc = window.vtConsultInclude ? window.vtConsultInclude(activeId) : { roteiro: true, exame: true, sistemas: true };
  const PR_VETS  = window.vtVets();
  const selVet   = PR_VETS.find((v) => at.vet.includes(v.name)) || PR_VETS[0];

  const useModel = (m) => {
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
    const precoConsulta = ct && ct.price ? ct.price : null;
    const patchObj = { type: m.label, motivo: at.motivo || m.label, consultModel: m.id, ...(precoConsulta ? { value: precoConsulta } : {}) };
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
    /* AB2 (B2): escolher a especialidade Odontologia num atendimento
       ATIVO abre o odontograma — o modelo odonto é definido aqui
       dentro do shell (era o caminho do reteste, que caía no
       formulário clínico). Atendimento concluído (com fechamento) ou
       shell sem o callback: comportamento atual (formulário). */
    const ativo = !at.fechamento && ['agendado', 'confirmado', 'aguardando', 'em_andamento'].includes(at.status || 'em_andamento');
    if (m.id === 'odonto' && onPickOdonto && ativo) {
      window.vtToast(`Especialidade "${m.label}" selecionada.${precoConsulta ? ' Valor: ' + precoConsulta : ''} Abrindo odontograma…`, 'ok');
      onPickOdonto({ ...at, ...patchObj });
      return;
    }
    setView('form');
    window.vtToast(`Especialidade "${m.label}" selecionada.${precoConsulta ? ' Valor: ' + precoConsulta : ''}`, 'ok');
  };

  /* tela de seleção */
  if (view === 'pick') return <SpecialtyPicker models={models} onSelect={useModel} />;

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
          <button onClick={() => setView('pick')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${livreC}40`, background: `${livreC}10`, color: livreC, fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0 }}>
            <VtIcon name="chevron" size={12} style={{ transform: 'rotate(180deg)' }} /> Trocar especialidade
          </button>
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
              <select value={at.local} onChange={(e) => patch({ local: e.target.value })}>
                {PR_LOCAIS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="pr-field"><span>Motivo da consulta</span>
              <input value={at.motivo} onChange={(e) => patch({ motivo: e.target.value })} placeholder="Ex.: Avaliação de rotina" />
            </label>
            <label className="pr-field"><span>Peso atual</span>
              <input value={at.weight || ''} onChange={(e) => patch({ weight: e.target.value })} placeholder="0,0 kg" />
            </label>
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
          <label className="pr-field"><span>Queixa principal (relato do tutor)</span>
            <textarea value={at.queixa || ''} onChange={(e) => patch({ queixa: e.target.value })} placeholder="Relato livre do tutor ou observações do atendimento..." style={{ ...taStyle, minHeight: 90 }} />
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
          <VtRichText value={at.proximosPassos || ''} onChange={(html) => patch({ proximosPassos: html })} placeholder="Plano de alta, retorno previsto, orientações ao tutor..." minHeight={72} />
          <div style={{ marginTop: 28, padding: '16px 20px', background: '#fefce8', border: '1.5px solid #fcd34d', borderRadius: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>Observações Internas <span style={{ fontWeight: 400 }}>— nunca compartilhadas com o tutor nem incluídas no PDF</span></p>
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
    const CHECKLIST_TRIAGEM = ['Acesso à rua', 'Contato com outros animais', 'Mudança recente de dieta', 'Viagens recentes', 'Episódios anteriores', 'Contactantes doentes'];
    const EXAMES_COMP       = ['Hemograma', 'Bioquímico', 'Urinálise', 'US abdominal', 'Radiografia', 'ECG', 'PIF/sorologia'];
    const ck  = at.checklistTriagem || [];
    const exC = at.examesComp || [];
    // Solicitações de exame (P1-6): {nome, valor, status:'solicitado',
    // resultado:null, data}. O checkbox mantém examesComp (legado, só
    // nomes) e espelha a solicitação em at.exames — é ela que entra no
    // fechamento (buildChargeItems/vt-flow). Valor padrão do catálogo de
    // serviços ('Exame', nome exato), editável; sem catálogo, R$ 0.
    // Não há tela de laudo — só o campo resultado editável.
    const toggleCk = (item) => patch({ checklistTriagem: ck.includes(item) ? ck.filter((x) => x !== item) : [...ck, item] });
    // Rodada 2 (item 3): linhas do bloco = objetos + strings legadas +
    // nomes de examesComp (vtExLinhas); preço via vtExValorPadrao
    // (cadeia catálogo→consultTypes→0 no topo do arquivo).
    const exSol = vtExLinhas(at);
    const exValorPadrao = vtExValorPadrao;
    const toggleEx = (item) => {
      const nomes = exC.includes(item) ? exC.filter((x) => x !== item) : [...exC, item];
      let exames = (at.exames || []).slice();
      if (exC.includes(item)) {
        exames = exames.filter((e) => (typeof e === 'string' ? e : e.nome) !== item);
      } else {
        const ja = exames.find((e) => (typeof e === 'string' ? e : e.nome) === item);
        if (!ja) exames = [...exames, { nome: item, valor: exValorPadrao(item), status: 'solicitado', resultado: null, data: window.PR ? window.PR.todayBR() : '' }];
        else if (typeof ja === 'string') exames = exames.map((e) => e === item ? { nome: item, valor: exValorPadrao(item), status: 'solicitado', resultado: null, data: window.PR ? window.PR.todayBR() : '' } : e);
      }
      patch({ examesComp: nomes, exames });
    };
    // Valor guarda o TEXTO cru digitado (item 7: parsear a cada tecla
    // destruía a vírgula — '180,00' virava 18000); quem lê
    // (montarItens/buildChargeItems) usa o parseMoney único.
    // vtExPatchCampo cria o objeto de solicitação quando o exame só
    // existia como string/em examesComp — sem isso, valor e resultado
    // editados não salvavam (map não encontrava objeto com esse nome).
    const setExameValor = (nome, valor) => vtExPatchCampo(at, patch, nome, 'valor', valor);
    const setExameResultado = (nome, resultado) => vtExPatchCampo(at, patch, nome, 'resultado', resultado);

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
          <button onClick={() => setView('pick')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${odC}40`, background: `${odC}10`, color: odC, fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0 }}>
            <VtIcon name="chevron" size={12} style={{ transform: 'rotate(180deg)' }} /> Trocar especialidade
          </button>
          <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>{fmtDate(at.date)} · {at.time}</span>
        </div>

        {/* ══ FORMULÁRIO ══ */}
        <div style={{ padding: '4px 24px 48px' }}>
          <div style={{ paddingTop: 16 }}><RiskBanner at={at} patch={patch} /></div>

          {/* ─── 1. QUEIXA PRINCIPAL & HISTÓRICO ─── */}
          <SLabel color={odC} first>Queixa principal &amp; histórico</SLabel>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14, flexWrap: 'wrap' }}>
            <label className="pr-field" style={{ flex: '0 0 160px' }}><span>Peso atual</span>
              <input value={at.weight || ''} onChange={(e) => patch({ weight: e.target.value })} placeholder="0,0 kg" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', width: '100%', boxSizing: 'border-box' }} />
            </label>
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
              <textarea value={at.queixa || ''} onChange={(e) => patch({ queixa: e.target.value })} placeholder="Motivo da consulta relatado pelo tutor…" style={{ ...taStyle, minHeight: 72 }} />
            </label>
            <label className="pr-field"><span>Duração / evolução</span>
              <input value={at.duracao || ''} onChange={(e) => patch({ duracao: e.target.value })} placeholder="Ex.: há 5 dias, progressivo" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', width: '100%', boxSizing: 'border-box' }} />
            </label>
            <div>
              <p style={{ margin: '0 0 9px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Comorbidades existentes</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {COMORBIDADES.map((c) => {
                  const sel = (at.comorbidades || []).includes(c);
                  return (
                    <button key={c} onClick={() => { const cur = at.comorbidades || []; patch({ comorbidades: sel ? cur.filter((x) => x !== c) : [...cur, c] }); }}
                      style={{ padding: '5px 14px', borderRadius: 20, border: `1.5px solid ${sel ? odC : 'var(--line)'}`, background: sel ? `${odC}18` : 'var(--bg)', color: sel ? odC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 12.5, cursor: 'pointer', transition: 'all 0.15s' }}>{c}</button>
                  );
                })}
              </div>
            </div>
            <label className="pr-field"><span>Medicações em uso</span>
              <textarea value={at.medicacoesUso || ''} onChange={(e) => patch({ medicacoesUso: e.target.value })} placeholder="Fármaco, dose e frequência…" style={{ ...taStyle, minHeight: 52 }} />
            </label>
            <label className="pr-field"><span>Vacinação / vermifugação</span>
              <input value={at.vacinaStatus || ''} onChange={(e) => patch({ vacinaStatus: e.target.value })} placeholder="Status e datas" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', width: '100%', boxSizing: 'border-box' }} />
            </label>
          </div>

          {/* ─── 2. ANAMNESE GERAL ─── */}
          <SLabel color={odC}>Anamnese geral</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <label className="pr-field"><span>Anamnese</span>
              <textarea value={at.anamneseGeral || ''} onChange={(e) => patch({ anamneseGeral: e.target.value })} placeholder="Histórico, ambiente, alimentação, evolução…" style={{ ...taStyle, minHeight: 72, background: '#fff' }} />
            </label>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Apetite</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {['Normal', 'Aumentado', 'Diminuído', 'Anorexia'].map((o) => (
                  <QBtn key={o} active={at.apetite === o} color={odC} onClick={() => patch({ apetite: at.apetite === o ? '' : o })}>{o}</QBtn>
                ))}
              </div>
            </div>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Ingestão hídrica</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {['Normal', 'Polidipsia', 'Oligodipsia'].map((o) => (
                  <QBtn key={o} active={at.hidrica === o} color={odC} onClick={() => patch({ hidrica: at.hidrica === o ? '' : o })}>{o}</QBtn>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
              <label className="pr-field"><span>Micção</span>
                <input value={at.miccao || ''} onChange={(e) => patch({ miccao: e.target.value })} placeholder="—" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
              </label>
              <label className="pr-field"><span>Evacuação</span>
                <input value={at.evacuacao || ''} onChange={(e) => patch({ evacuacao: e.target.value })} placeholder="—" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
              </label>
              <label className="pr-field"><span>Êmese / regurgitação</span>
                <input value={at.emese || ''} onChange={(e) => patch({ emese: e.target.value })} placeholder="Frequência e aspecto" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
              </label>
            </div>
            <div>
              <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Perguntas dirigidas — Checklist de triagem</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {CHECKLIST_TRIAGEM.map((item) => {
                  const sel = ck.includes(item);
                  return (
                    <button key={item} onClick={() => toggleCk(item)}
                      style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 14px', borderRadius: 8, border: `1.5px solid ${sel ? odC : 'var(--line)'}`, background: sel ? `${odC}12` : 'var(--bg)', color: sel ? odC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.15s' }}>
                      <span style={{ width: 14, height: 14, borderRadius: 3, border: `1.5px solid ${sel ? odC : 'var(--muted)'}`, background: sel ? odC : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#fff', flexShrink: 0 }}>{sel ? '✓' : ''}</span>
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ─── 3. EXAME FÍSICO GERAL ─── */}
          {inc.exame !== false && (<>
          <SLabel color={odC}>Exame físico geral</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
              {[['Temperatura', 'tempC', '°C', '38,5'], ['Freq. cardíaca', 'fc', 'bpm', '120'], ['Freq. respiratória', 'fr', 'mpm', '24']].map(([label, key, unit, ph]) => (
                <div key={key}>
                  <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{label} <span style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 11 }}>{unit}</span></p>
                  <input type="number" step={key === 'tempC' ? '0.1' : '1'} value={at[key] || ''} onChange={(e) => patch({ [key]: e.target.value })} placeholder={ph}
                    style={{ width: '100%', fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 8, padding: '9px 12px', background: '#fff', boxSizing: 'border-box' }} />
                </div>
              ))}
            </div>
            {[
              { label: 'TPC',        key: 'tpc',        opts: ['< 2s', '2s', '> 2s'] },
              { label: 'Mucosas',    key: 'mucosas',    opts: ['Normocoradas', 'Pálidas', 'Ictéricas', 'Cianóticas', 'Hiperêmicas'] },
              { label: 'Hidratação', key: 'hidratacao', opts: ['Normal', '5–6%', '7–8%', '> 10%'] },
            ].map(({ label, key, opts }) => (
              <div key={key}>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{label}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {opts.map((o) => <QBtn key={o} active={at[key] === o} color={odC} onClick={() => patch({ [key]: at[key] === o ? '' : o })}>{o}</QBtn>)}
                </div>
              </div>
            ))}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[['Linfonodos', 'linfonodos', 'Tamanho / consistência'], ['Auscultação cardiopulmonar', 'ausculta', 'Auscultação cardiopulmonar'], ['Palpação abdominal', 'palpacao', 'Palpação abdominal']].map(([label, key, ph]) => (
                <label key={key} className="pr-field"><span>{label}</span>
                  <input value={at[key] || ''} onChange={(e) => patch({ [key]: e.target.value })} placeholder={ph}
                    style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
                </label>
              ))}
            </div>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Escore de condição corporal (1–9)</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[1,2,3,4,5,6,7,8,9].map((n) => {
                  const sel = at.ecc === n;
                  const c = n <= 3 ? '#f59e0b' : n <= 6 ? '#16a34a' : '#dc2626';
                  return (
                    <button key={n} onClick={() => patch({ ecc: sel ? null : n })}
                      style={{ width: 40, height: 40, borderRadius: 8, border: `2px solid ${sel ? c : 'var(--line)'}`, background: sel ? c : 'var(--bg)', color: sel ? '#fff' : 'var(--ink)', fontWeight: 700, fontSize: 14, cursor: 'pointer', transition: 'all 0.12s' }}>{n}</button>
                  );
                })}
              </div>
            </div>
          </div>
          </>)}

          {/* ─── 4. DIAGNÓSTICO & CONDUTA ─── */}
          <SLabel color={odC}>Diagnóstico &amp; conduta</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <label className="pr-field"><span>Diagnósticos diferenciais</span>
              <textarea value={at.diagDiferenciais || ''} onChange={(e) => patch({ diagDiferenciais: e.target.value })} placeholder="Diagnósticos diferenciais" style={{ ...taStyle, minHeight: 60, background: '#fff' }} />
            </label>
            <div>
              <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Exames complementares</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {EXAMES_COMP.map((item) => {
                  const sel = exC.includes(item);
                  return (
                    <button key={item} onClick={() => toggleEx(item)}
                      style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 14px', borderRadius: 8, border: `1.5px solid ${sel ? odC : 'var(--line)'}`, background: sel ? `${odC}12` : 'var(--bg)', color: sel ? odC : 'var(--ink)', fontWeight: sel ? 700 : 400, fontSize: 13, cursor: 'pointer', transition: 'all 0.15s' }}>
                      <span style={{ width: 14, height: 14, borderRadius: 3, border: `1.5px solid ${sel ? odC : 'var(--muted)'}`, background: sel ? odC : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#fff', flexShrink: 0 }}>{sel ? '✓' : ''}</span>
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
            {exSol.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <p style={{ margin: '0 0 8px', fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>Exames solicitados — valor e resultado</p>
                {exSol.map((ex) => (
                  <div key={ex.nome} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                    <span style={{ flex: '1 1 160px', fontSize: 13, fontWeight: 600 }}>{ex.nome} <span className="vt-tag teal" style={{ marginLeft: 6 }}>{ex.status || 'solicitado'}</span></span>
                    <label style={{ fontSize: 12, color: 'var(--muted)' }}>Valor R$ <input className="num" style={{ width: 90 }} value={ex.valor === null || ex.valor === undefined ? '' : ex.valor} onChange={(e) => setExameValor(ex.nome, e.target.value)} placeholder="0,00" /></label>
                    <label style={{ flex: '2 1 200px', fontSize: 12, color: 'var(--muted)' }}>Resultado <input style={{ width: '100%' }} value={ex.resultado || ''} onChange={(e) => setExameResultado(ex.nome, e.target.value)} placeholder="Resultado (editável — não há tela de laudo)" /></label>
                  </div>
                ))}
                <p style={{ fontSize: 12, color: 'var(--muted)', margin: '4px 0 0' }}>O valor entra no fechamento do atendimento; o resultado fica registrado no prontuário.</p>
              </div>
            )}
            <label className="pr-field"><span>Diagnóstico presuntivo</span>
              <textarea value={at.diagPresuntivo || ''} onChange={(e) => patch({ diagPresuntivo: e.target.value })} placeholder="Diagnóstico presuntivo" style={{ ...taStyle, minHeight: 60, background: '#fff' }} />
            </label>
            <label className="pr-field"><span>Conduta / tratamento</span>
              <textarea value={at.conduta || ''} onChange={(e) => patch({ conduta: e.target.value })} placeholder="Conduta / tratamento" style={{ ...taStyle, minHeight: 60, background: '#fff' }} />
            </label>
            <div>
              <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Prognóstico</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {PROGNOSTICO_OPTS.map(({ v, color }) => {
                  const sel = at.prognostico === v;
                  return (
                    <button key={v} onClick={() => patch({ prognostico: sel ? '' : v })}
                      style={{ padding: '8px 22px', borderRadius: 9, border: `2px solid ${color}`, background: sel ? color : '#fff', color: sel ? '#fff' : color, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', transition: 'all 0.15s', boxShadow: sel ? `0 2px 8px ${color}44` : 'none' }}>{v}</button>
                  );
                })}
              </div>
            </div>
            <label className="pr-field"><span>Retorno / reavaliação</span>
              <input value={at.retorno || ''} onChange={(e) => patch({ retorno: e.target.value })} placeholder="Data ou prazo estimado" style={{ fontFamily: 'inherit', fontSize: 13.5, border: '1px solid var(--line)', borderRadius: 9, padding: '9px 12px', background: '#fff', width: '100%', boxSizing: 'border-box' }} />
            </label>
          </div>

          {/* ─── 5. PRÓXIMOS PASSOS ─── */}
          <SLabel color={odC}>Próximos Passos</SLabel>
          <VtRichText value={at.proximosPassos || ''} onChange={(html) => patch({ proximosPassos: html })} placeholder="Orientações de alta: cuidados em casa, alimentação pós-procedimento, retorno, observações para o tutor..." minHeight={80} />

          {/* ─── 6. OBSERVAÇÕES INTERNAS ─── */}
          <div style={{ marginTop: 28, padding: '16px 20px', background: '#fefce8', border: '1.5px solid #fcd34d', borderRadius: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>Observações Internas <span style={{ fontWeight: 400 }}>— nunca compartilhadas com o tutor nem incluídas no PDF</span></p>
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
        <button onClick={() => setView('pick')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: `1.5px solid ${activeC}40`, background: `${activeC}10`, color: activeC, fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0 }}>
          <VtIcon name="chevron" size={12} style={{ transform: 'rotate(180deg)' }} /> Trocar especialidade
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>{at.date} · {at.time}</span>
      </div>

      {/* ══ FORMULÁRIO ══ */}
      <div style={{ padding: '4px 24px 40px' }}>
          <div style={{ paddingTop: 16 }}><RiskBanner at={at} patch={patch} /></div>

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
              <select value={at.local} onChange={(e) => patch({ local: e.target.value })}>
                {PR_LOCAIS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="pr-field"><span>Motivo da consulta</span>
              <input value={at.motivo} onChange={(e) => patch({ motivo: e.target.value })} placeholder="Ex.: Avaliação odontológica de rotina" />
            </label>
            <label className="pr-field"><span>Peso atual</span>
              <input value={at.weight || ''} onChange={(e) => patch({ weight: e.target.value })} placeholder="0,0 kg" />
            </label>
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
            <label className="pr-field"><span>Queixa principal (relato do tutor)</span>
              <textarea value={at.queixa || ''} onChange={(e) => patch({ queixa: e.target.value })} placeholder="Relato do tutor sobre o motivo do atendimento..." style={{ ...taStyle, minHeight: 68 }} />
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
          {inc.roteiro !== false && roteiroData.items.length > 0 && (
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
          {inc.exame !== false && (<>
          <SLabel color={activeC}>Exame Físico Geral</SLabel>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
            <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
              {examParams.map((p, idx) => {
                const val = exData[p.k] || {};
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
          {inc.sistemas !== false && (<PrSistemas at={at} setSistemas={setSistemas} modelId={activeId} color={activeC} />)}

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

          {/* ─── 6b. EXAMES SOLICITADOS — valor e resultado (rodada 2, item 3) ───
              Antes este bloco só existia no formulário de Odontologia:
              nas demais especialidades (Clínica Geral, Cardiologia…)
              não havia campo de resultado em lugar nenhum e exame
              pedido como string nascia R$ 0,00. As linhas vêm de
              vtExLinhas (objetos + strings + examesComp); editar valor
              ou resultado cria/atualiza o objeto de solicitação via
              patch (autosave) — salva e reaparece ao reabrir. */}
          <SLabel color={activeC}>Exames Solicitados — Valor e Resultado</SLabel>
          <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, padding: '16px 18px' }}>
            {vtExLinhas(at).length === 0 && <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--muted)' }}>Nenhum exame solicitado neste atendimento.</p>}
            {vtExLinhas(at).map((ex) => (
              <div key={ex.nome} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 160px', fontSize: 13, fontWeight: 600 }}>{ex.nome} <span className="vt-tag teal" style={{ marginLeft: 6 }}>{ex.status || 'solicitado'}</span></span>
                <label style={{ fontSize: 12, color: 'var(--muted)' }}>Valor R$ <input className="num" style={{ width: 90 }} value={ex.valor === null || ex.valor === undefined ? '' : ex.valor} onChange={(e) => vtExPatchCampo(at, patch, ex.nome, 'valor', e.target.value)} placeholder="0,00" /></label>
                <label style={{ flex: '2 1 200px', fontSize: 12, color: 'var(--muted)' }}>Resultado <input style={{ width: '100%' }} value={ex.resultado || ''} onChange={(e) => vtExPatchCampo(at, patch, ex.nome, 'resultado', e.target.value)} placeholder="Resultado (editável — não há tela de laudo)" /></label>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <input value={novoExame} onChange={(e) => setNovoExame(e.target.value)} placeholder="Nome do exame (ex.: Hemograma)" style={{ flex: '1 1 220px', fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 8, padding: '8px 11px', background: '#fff', boxSizing: 'border-box' }} />
              <button onClick={() => { const nome = novoExame.trim(); if (!nome) return; vtExPatchCampo(at, patch, nome, 'valor', vtExValorPadrao(nome)); if (!(at.examesComp || []).includes(nome)) patch({ examesComp: [...(at.examesComp || []), nome] }); setNovoExame(''); }}
                style={{ padding: '8px 16px', borderRadius: 8, border: `1.5px solid ${activeC}40`, background: `${activeC}10`, color: activeC, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Adicionar exame</button>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: '8px 0 0' }}>O valor entra no fechamento do atendimento; o resultado fica registrado no prontuário.</p>
          </div>

          {/* ─── 7. TRATAMENTO ─── */}
          <SLabel color={activeC}>Tratamento</SLabel>
          <VtRichText value={at.tratamento || ''} onChange={(html) => patch({ tratamento: html })} placeholder="Descreva o tratamento instituído: procedimentos realizados, medicações administradas na consulta, condutas adotadas..." minHeight={90} />

          {/* ─── 8. PRÓXIMOS PASSOS ─── */}
          <SLabel color={activeC}>Próximos Passos</SLabel>
          <VtRichText value={at.proximosPassos || ''} onChange={(html) => patch({ proximosPassos: html })} placeholder="Plano de alta, retorno previsto, exames solicitados, orientações ao tutor sobre cuidados em casa..." minHeight={80} />

          {/* ─── 9. OBSERVAÇÕES INTERNAS ─── */}
          <div style={{ marginTop: 28, padding: '16px 20px', background: '#fefce8', border: '1.5px solid #fcd34d', borderRadius: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>Observações Internas <span style={{ fontWeight: 400 }}>— nunca compartilhadas com o tutor nem incluídas no PDF do prontuário</span></p>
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
