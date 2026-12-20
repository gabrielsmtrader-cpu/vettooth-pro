/* ============================================================
   VetTooth Pro — Prontuário Eletrônico (Módulo de Atendimento)
   Shell + cabeçalho + autosave + navegação por abas
   Abas: Resumo · Histórico (aqui) · demais em arquivos -exam / -plan
   ============================================================ */
const { useState: pUse, useRef: pRef, useEffect: pEff, useMemo: pMemo } = React;

/* ---------- Dados / catálogos compartilhados ---------- */
window.PR = (function () {
  const money = (n) => window.vtMoney(n);
  const parseMoney = (s) => Number(String(s || '').replace(/[^\d,]/g, '').replace(',', '.')) || 0;
  const todayBR = () => new Date().toLocaleDateString('pt-BR');
  const nowHM = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const consultModels = [
    { id: 'geral',  label: 'Clínica Geral',  icon: 'stethoscope', desc: 'Avaliação clínica integral e triagem do paciente' },
    { id: 'odonto', label: 'Odontologia',    icon: 'tooth',       desc: 'Avaliação periodontal, odontograma e protocolo dental' },
    { id: 'derma',  label: 'Dermatologia',   icon: 'receipt',     desc: 'Pele, pelos, anexos e protocolo de alergias' },
    { id: 'neuro',  label: 'Neurologia',     icon: 'spark',       desc: 'Exame neurológico, neurolocalização e diagnóstico' },
    { id: 'nutri',  label: 'Nutrição',       icon: 'chart',       desc: 'Avaliação nutricional, ECC, RER/DER e plano alimentar' },
    { id: 'orto',   label: 'Ortopedia',      icon: 'chart',       desc: 'Aparelho locomotor, testes ortopédicos e neurológicos' },
    { id: 'livre',  label: 'Modelo Livre',   icon: 'pen',         desc: 'Consulta personalizada sem estrutura pré-definida', color: '#64748b' },
  ];

  const anamnese = [
    { k: 'inicio', q: 'Início dos sintomas', type: 'quick', opts: ['Hoje', 'Há 2–3 dias', 'Há 1 semana', '+ de 1 mês'] },
    { k: 'evolucao', q: 'Tempo / evolução', type: 'quick', opts: ['Agudo', 'Progressivo', 'Crônico', 'Intermitente'] },
    { k: 'medicacoes', q: 'Medicamentos em uso', type: 'text' },
    { k: 'tratamentos', q: 'Tratamentos anteriores', type: 'text' },
    { k: 'cirurgias', q: 'Cirurgias anteriores', type: 'text' },
    { k: 'doencas', q: 'Doenças anteriores', type: 'text' },
    { k: 'alimentacao', q: 'Alimentação', type: 'quick', opts: ['Ração seca', 'Ração úmida', 'Natural', 'Mista', 'Pasto/feno'] },
    { k: 'hidrica', q: 'Ingestão hídrica', type: 'quick', opts: ['Normal', 'Aumentada', 'Reduzida'] },
    { k: 'urina', q: 'Urina', type: 'quick', opts: ['Normal', 'Aumentada', 'Reduzida', 'Com sangue'] },
    { k: 'fezes', q: 'Fezes', type: 'quick', opts: ['Normais', 'Diarreia', 'Ressecadas', 'Com sangue'] },
    { k: 'contato', q: 'Contato com outros animais', type: 'quick', opts: ['Sim', 'Não'] },
    { k: 'vacinacao', q: 'Vacinação', type: 'quick', opts: ['Em dia', 'Atrasada', 'Não vacinado'] },
    { k: 'vermifugacao', q: 'Vermifugação', type: 'quick', opts: ['Em dia', 'Atrasada', 'Nunca'] },
    { k: 'ectoparasita', q: 'Controle ectoparasitário', type: 'quick', opts: ['Em dia', 'Atrasado', 'Nenhum'] },
    { k: 'odonto', q: 'Histórico odontológico', type: 'text' },
    { k: 'reprodutivo', q: 'Histórico reprodutivo', type: 'text' },
    { k: 'obsTutor', q: 'Observações do responsável', type: 'text' },
  ];

  const examParams = [
    { k: 'temp', l: 'Temperatura', u: '°C', ph: '38,5' },
    { k: 'fc', l: 'Freq. cardíaca', u: 'bpm', ph: '90' },
    { k: 'fr', l: 'Freq. respiratória', u: 'mpm', ph: '24' },
    { k: 'peso', l: 'Peso', u: 'kg', ph: '0,0' },
    { k: 'ecc', l: 'Escore corporal (ECC)', u: '/9', ph: '5' },
    { k: 'mucosas', l: 'Mucosas', u: '', ph: 'Róseas' },
    { k: 'tpc', l: 'TPC', u: 's', ph: '< 2' },
    { k: 'hidratacao', l: 'Hidratação', u: '', ph: 'Normal' },
    { k: 'pulso', l: 'Pulso', u: '', ph: 'Forte' },
    { k: 'dor', l: 'Dor', u: '/10', ph: '0' },
    { k: 'mental', l: 'Estado mental', u: '', ph: 'Alerta' },
    { k: 'locomocao', l: 'Locomoção', u: '', ph: 'Normal' },
  ];

  const systems = [
    'Cardiovascular', 'Respiratório', 'Digestório', 'Urinário', 'Locomotor',
    'Neurológico', 'Tegumentar', 'Reprodutivo', 'Oftálmico', 'Auditivo', 'Oral',
  ];

  const odontoFlags = [
    'Placa', 'Cálculo', 'Gengivite', 'Periodontite', 'Mobilidade', 'Furca',
    'Fraturas', 'Ausências dentárias', 'Persistência decídua', 'Lesões',
    'Reabsorções', 'Maloclusões', 'Diastemas',
  ];

  const examCatalog = [
    { n: 'Hemograma completo', ic: 'receipt' }, { n: 'Perfil bioquímico', ic: 'receipt' },
    { n: 'Radiografia', ic: 'chart' }, { n: 'Ultrassonografia', ic: 'chart' },
    { n: 'Tomografia', ic: 'chart' }, { n: 'Ressonância magnética', ic: 'chart' },
    { n: 'Citologia', ic: 'receipt' }, { n: 'Histopatologia', ic: 'receipt' },
    { n: 'Urinálise', ic: 'receipt' }, { n: 'Radiografia odontológica', ic: 'tooth' },
  ];

  const medTemplates = [
    { nome: 'Meloxicam 0,2%', dose: '0,1 mg/kg', via: 'VO', freq: '1x ao dia', tempo: '5 dias' },
    { nome: 'Amoxicilina + Clav.', dose: '20 mg/kg', via: 'VO', freq: '12/12h', tempo: '10 dias' },
    { nome: 'Dipirona', dose: '25 mg/kg', via: 'VO', freq: '8/8h', tempo: '3 dias' },
    { nome: 'Gabapentina', dose: '10 mg/kg', via: 'VO', freq: '12/12h', tempo: 'Contínuo' },
    { nome: 'Clorexidina 0,12%', dose: 'Tópico', via: 'Tópica', freq: '12/12h', tempo: '14 dias' },
  ];

  const procCatalog = [
    { nome: 'Profilaxia odontológica', valor: 350, custo: 95, tempo: '90 min' },
    { nome: 'Exodontia simples', valor: 320, custo: 80, tempo: '45 min' },
    { nome: 'Exodontia cirúrgica', valor: 620, custo: 180, tempo: '120 min' },
    { nome: 'Tratamento periodontal', valor: 480, custo: 130, tempo: '90 min' },
    { nome: 'Sedação / anestesia', valor: 300, custo: 110, tempo: '60 min' },
    { nome: 'Sutura', valor: 180, custo: 45, tempo: '30 min' },
    { nome: 'Nivelamento odontológico (equino)', valor: 450, custo: 90, tempo: '60 min' },
  ];

  return { money, parseMoney, todayBR, nowHM, consultModels, anamnese, examParams, systems, odontoFlags, examCatalog, medTemplates, procCatalog };
})();

/* ---------- Esqueleto de um atendimento completo ---------- */
function prBlank(patient, base) {
  const D = window.VtData;
  /* ITEM 3 (walk-in "Atender agora"): a base pode trazer a escolha
     explícita de modelo dos chips de vt-atendimentos.jsx —
     { type: <label do modelo>, consultModel: <id do modelo> }. Com
     consultModel na base, o modelo da base VENCE a derivação por label
     (vtModelForType('Modelo Livre') cairia em 'geral' pelo palpite) e
     type/value derivam como na troca de especialidade do prontuário
     (useModel, vt-prontuario-exam.jsx): type = label do modelo (quando
     a base não traz type) e value = preço do primeiro tipo do USUÁRIO
     com aquele modelo; sem tipo do usuário para o modelo, vale o tipo
     padrão de fábrica (rodada Clínica Geral: VT_CONSULT_DEFAULTS ||
     VtData.consultTypes, normalizado como o vtConsults faz); modelo
     sem nenhum tipo (ex.: Modelo Livre) nasce sem valor, como hoje.
     Sem base — ou só com type, como mirrorAgenda e o focus da Agenda —
     o comportamento é exatamente o anterior a esta rodada. */
  const modelId = (base && base.consultModel)
    || ((base && base.type && window.vtModelForType) ? window.vtModelForType(base.type) : 'geral');
  let walkType = null, walkValue = null;
  if (base && base.consultModel) {
    if (!base.type) {
      const models = (window.vtConsultModels ? window.vtConsultModels() : (window.PR ? window.PR.consultModels : [])) || [];
      const m = models.find((x) => x.id === base.consultModel);
      if (m) walkType = m.label;
    }
    if (base.value == null || base.value === '') {
      const tipos = window.vtConsults ? window.vtConsults() : [];
      let ct = tipos.find((c) => c.model === base.consultModel) || null;
      if (!ct) {
        const defs = ((window.VT_CONSULT_DEFAULTS || (window.VtData && window.VtData.consultTypes) || []))
          .map((t) => ({ ...t, price: window.vtConsultPrice ? window.vtConsultPrice(t.price) : (Number(t.price) || 0), model: t.model || (window.vtModelGuess ? window.vtModelGuess(t.label) : 'geral') }));
        ct = defs.find((c) => c.model === base.consultModel) || null;
      }
      /* Rodada Precificação (p26): o valor é o preço POR ESPÉCIE do
         paciente (vtConsultPriceFor: serviço da espécie → base →
         legado); sem resolução, comportamento anterior (ct.price). */
      if (ct && ct.price) walkValue = window.vtConsultPriceFor ? (window.vtConsultPriceFor(ct, patient ? patient.species : null) || ct.price) : ct.price;
    }
  }
  const novoAt = Object.assign({
    id: 'A' + Date.now().toString(36),
    patientId: patient.id,
    patientName: patient.name,
    status: 'em_andamento',
    date: window.PR.todayBR(),
    time: window.PR.nowHM(),
    type: walkType || 'Consulta – Clínica Geral',
    vet: 'M.V. ' + (window.vtCurrentVet ? window.vtCurrentVet() : 'Veterinário'),
    vetColor: (window.vtVets ? (window.vtVets()[0] || {}).color : null) || '#14a8a0',
    local: 'Clínica própria',
    motivo: '', queixa: '',
    alergias: '',
    comorbidades: [], medicacoesUso: '', vacinacao: '', vermifugacao: '',
    consultModel: modelId,
    /* Rodada Trava Correção (p34): atendimento NUNCA nasce travado.
       A p33 travava aqui quando a base trazia consultModel explícito —
       cedo demais: o Gabriel abre a consulta e quer ver PRIMEIRO o
       seletor de tipo, livre; a trava engata só na seleção que ELE faz
       dentro do módulo Consulta (useModel, vt-prontuario-exam.jsx).
       O consultModel derivado da base continua valendo como sugestão
       (tipo/valor nascem como antes) — só a trava saiu do nascimento. */
    consultModelLocked: false,
    weight: patient.weight || '',
    isRetorno: false,
    anamnese: {}, exame: {}, exameObs: '', roteiro: {},
    sistemas: {}, odonto: { flags: {}, obs: '', plano: '', charts: [] },
    diag: { principal: '', secundarios: '', diferencial: '', suspeitas: '', obs: '' },
    tratamento: '', proximosPassos: '', obsInterna: '',
    retornoData: '', retornoHora: '', retornoTipo: '', retornoObs: '',
    rxNumero: '',
    exames: [], prescricoes: [], procedimentos: [],
    orcamento: { items: [], desconto: 0, taxa: 0, aprovado: false },
    anexos: [],
    agendamentos: [], retornos: [], documentos: [], medicamentos: [], cirurgias: [], internacoes: [], vendas: [],
    vacinas: [],
    final: { vetSign: '', tutorSign: '', retorno: '', email: '', auditoria: false },
    value: walkValue != null ? walkValue : '',
  }, base || {});
  /* Rodada Trava Correção (p34): defesa do nascimento — mesmo que uma
     base antiga/desatualizada ainda traga consultModelLocked, ela NÃO
     vence: a única trava válida é a da seleção no PrConsulta. */
  novoAt.consultModelLocked = false;
  /* Rodada Atendimento & Prontuário (p36, Parte B): a seleção também
     nasce limpa — consultModelChosen só é gravado na seleção que o
     Gabriel faz no PrConsulta (e na autocura de registro antigo). */
  novoAt.consultModelChosen = false;
  /* Rodada Consulta — Trava Definitiva (p37): atendimento novo NUNCA
     nasce com conteúdo de consulta. O Object.assign acima importa a
     base inteira — se uma conversão/template um dia copiar um campo
     da ficha para a base (ex.: a queixa da ficha do evento da
     Agenda), o predicado de conteúdo (vtConsultaIniciada) dispararia
     já no nascimento e a Consulta abriria travada num modelo que o
     Gabriel não escolheu. Os campos de conteúdo renascem limpos
     aqui, qualquer que seja a base. Quem tem conteúdo de verdade é o
     registro EXISTENTE — e ele não passa por este reset: o prEnsure
     atribui o registro por cima do esqueleto. */
  novoAt.queixa = '';
  novoAt.anamnese = {}; novoAt.exame = {}; novoAt.exameObs = '';
  novoAt.roteiro = {}; novoAt.sistemas = {};
  novoAt.diag = { principal: '', secundarios: '', diferencial: '', suspeitas: '', obs: '' };
  delete novoAt.fichaOdonto;
  novoAt.tratamento = ''; novoAt.proximosPassos = ''; novoAt.obsInterna = '';
  novoAt.medicacoesUso = ''; novoAt.comorbidades = [];
  novoAt.exames = [];
  delete novoAt.duracao; delete novoAt.examesComp;
  delete novoAt.anamneseGeral; delete novoAt.apetite; delete novoAt.hidrica;
  delete novoAt.miccao; delete novoAt.evacuacao; delete novoAt.emese;
  delete novoAt.vacinaStatus; delete novoAt.checklistTriagem;
  delete novoAt.tempC; delete novoAt.fc; delete novoAt.fr; delete novoAt.tpc;
  delete novoAt.mucosas; delete novoAt.hidratacao; delete novoAt.linfonodos;
  delete novoAt.ausculta; delete novoAt.palpacao; delete novoAt.ecc;
  delete novoAt.diagPresuntivo; delete novoAt.diagDiferenciais;
  delete novoAt.conduta; delete novoAt.prognostico; delete novoAt.retorno;
  return novoAt;
}

/* Garante que um atendimento legado (seed) tenha todos os campos */
function prEnsure(at, patient) {
  const odonto = Object.assign({ flags: {}, obs: '', plano: '', charts: [] }, at.odonto || {});
  // Rodada Ficha Limpa (2026-12-12): a SEMENTE de odontograma saiu.
  // Ela fabricava um chart {id 'OG'+atId, date, vet, summary} para
  // todo atendimento de modelo 'odonto' sem charts — um registro de
  // odontograma que nunca foi realizado, persistido pelo autosave.
  // Nenhum código lê at.odonto.charts (o odontograma real vive em
  // localStorage 'vt-odonto-hist:<patientId>', lido por PrOdonto,
  // OdoHistModal e vt-odonto.jsx): atendimento odonto agora nasce
  // com charts vazio até o wizard salvar um odontograma de verdade.
  // Charts reais já gravados são preservados pelo assign acima.
  return Object.assign(prBlank(patient), at, {
    anamnese: at.anamnese || {}, exame: at.exame || {}, sistemas: at.sistemas || {}, roteiro: at.roteiro || {},
    odonto: odonto,
    diag: at.diag || { principal: '', secundarios: '', diferencial: '', suspeitas: '', obs: '' },
    alergias: at.alergias || '',
    tratamento: at.tratamento || '', proximosPassos: at.proximosPassos || '', obsInterna: at.obsInterna || '',
    retornoData: at.retornoData || '', retornoHora: at.retornoHora || '', retornoTipo: at.retornoTipo || '', retornoObs: at.retornoObs || '',
    isRetorno: at.isRetorno || false,
    rxNumero: at.rxNumero || '',
    exames: at.exames || [], prescricoes: at.prescricoes || [], procedimentos: at.procedimentos || [],
    orcamento: at.orcamento || { items: [], desconto: 0, taxa: 0, aprovado: false },
    anexos: at.anexos || [], final: at.final || { vetSign: '', tutorSign: '', retorno: '', email: '', auditoria: false },
    agendamentos: at.agendamentos || [], retornos: at.retornos || [], documentos: at.documentos || [],
    medicamentos: at.medicamentos || [], cirurgias: at.cirurgias || [], internacoes: at.internacoes || [], vendas: at.vendas || [],
    vacinas: at.vacinas || [], itens: at.itens || [],
    status: at.status || 'finalizado',
  });
}

/* ---------- Cards de fluxo do atendimento ---------- */
const PR_FLOW_CARDS = [
  { id: 'consulta',       label: 'Consulta',               icon: 'stethoscope', color: '#2563eb', bg: '#dbeafe' },
  { id: 'odonto-flow',    label: 'Odontograma',            icon: 'tooth',       color: '#14a8a0', bg: '#e2f4f3', external: true },
  { id: 'procedimentos',  label: 'Procedimentos e Medic.', icon: 'syringe',     color: '#7c3aed', bg: '#ede9fe' },
  { id: 'exames',         label: 'Pedido de Exames',       icon: 'chart',       color: '#059669', bg: '#d1fae5' },
  { id: 'prescricao',     label: 'Receituários',           icon: 'receipt',     color: '#d97706', bg: '#fef3c7' },
  { id: 'orcamento',      label: 'Orçamentos',             icon: 'dollar',      color: '#ea580c', bg: '#ffedd5' },
  { id: 'cirurgias',      label: 'Cirurgias / Intern.',    icon: 'alert',       color: '#dc2626', bg: '#fee2e2' },
  { id: 'anestesia',      label: 'Ficha Anestésica',       icon: 'spark',       color: '#0f766e', bg: '#ccfbf1' },
  { id: 'atestados',      label: 'Termos e Docs',          icon: 'pen',         color: '#475569', bg: '#f1f5f9' },
  { id: 'anexos',         label: 'Anexos',                 icon: 'box',         color: '#64748b', bg: '#f8fafc' },
];

/* Sub-cards da tela de Procedimentos e Medicações */
const PR_PROC_SUBS = [
  { id: 'vacina',       label: 'Vacinar',           icon: 'syringe',     color: '#7c3aed', bg: '#ede9fe', desc: 'Registro e aplicação de vacinas' },
  { id: 'medicamentos', label: 'Medicar',            icon: 'box',         color: '#0891b2', bg: '#e0f2fe', desc: 'Aplicação de medicamentos' },
  { id: 'proc-outros',  label: 'Curativo / Outros',  icon: 'receipt',     color: '#6366f1', bg: '#eef2ff', desc: 'Curativos e outros procedimentos' },
];

/* Sub-cards da tela de Cirurgias e Internações */
const PR_CIR_SUBS = [
  { id: 'cirurgia',   label: 'Cirurgia',    icon: 'stethoscope', color: '#dc2626', bg: '#fee2e2', desc: 'Registro de procedimentos cirúrgicos' },
  { id: 'internacao', label: 'Internação',  icon: 'calendar',    color: '#b45309', bg: '#fef3c7', desc: 'Internações e hospitalização' },
];
const PR_TABS = [];

/* ---------- Peso pelo cabeçalho (Rodada Refinos, item 1) ----------
   Grava o peso editado no cabeçalho DIRETO na ficha do paciente:
   atualiza patient.weight e lança a medição no histórico de sinais
   vitais (patient.vitals) com data, hora, autor (usuário logado via
   window.vtAutorAtual) e origem 'atendimento' — mesmo lar e formato
   das medições do VitalsRef (vt-prontuario-exam.jsx). Devolve o
   lançamento criado, ou null se nada foi gravado. */
function prSalvarPesoPaciente(patientId, atId, valor) {
  const v = String(valor || '').trim();
  if (!v || !patientId) return null;
  const d = window.VtStore && window.VtStore.getData();
  if (!d) return null;
  const list = (d.patients || []).slice();
  const idx = list.findIndex((x) => x.id === patientId);
  if (idx < 0) return null;
  const entry = {
    id: 'VT' + Date.now().toString(36),
    date: window.PR ? window.PR.todayBR() : '',
    time: window.PR ? window.PR.nowHM() : '',
    atId: atId || null, origem: 'atendimento',
    autor: window.vtAutorAtual ? window.vtAutorAtual() : '',
    values: { peso: v },
  };
  const np = { ...list[idx] };
  np.vitals = [...(np.vitals || []), entry];
  np.weight = v;
  list[idx] = np;
  window.VtStore.setData({ patients: list });
  return entry;
}

/* ---------- Cabeçalho ---------- */
function PrHeader({ at, patient, saving, onBack, onAction, go, tab, backLabel, onEditPeso, onOpenFicha }) {
  const [metaExpanded, setMetaExpanded] = pUse(false);
  const [pesoEdit, setPesoEdit] = pUse(null);
  const p = patient;
  const alerts = [];
  if (p.allergies && p.allergies.length) alerts.push(['red', 'Alergia: ' + p.allergies.join(', ')]);
  if (p.diseases && p.diseases.length) alerts.push(['amber', 'Doença crônica: ' + p.diseases.join(', ')]);
  if (p.meds && p.meds.length) alerts.push(['teal', 'Uso contínuo: ' + p.meds.join(', ')]);
  if (p.risk && p.risk !== 'Baixo') alerts.push(['amber', 'Risco anestésico ' + p.risk.toLowerCase() + ' · ' + ((window.vtAsaCurto && window.vtAsaCurto(p.asa)) || p.asa || '')]);
  if (p.aggressive) alerts.push(['red', 'Paciente agressivo']);
  if (p.status === 'Óbito') alerts.push(['muted', 'Óbito registrado']);

  // PACOTE — chips de identificação rápida (espécie · raça · sexo)
  const idChips = [p.species, p.breed, p.sex + (p.neutered ? ' · castrado' : '')].filter(Boolean);
  const pesoAtual = at.weight || p.weight || '';
  // Rodada Refinos (item 1) + Rodada Documentos (Parte 3): o peso tem
  // UM ponto só de exibição/edição — a célula "Peso atual" da grade,
  // onde o editor inline abre. A pílula ao lado do nome saiu. Salvar
  // grava no atendimento e na ficha do paciente, com histórico datado
  // e autor (onEditPeso), como na p16.
  const abrirPeso = () => { if (onEditPeso) setPesoEdit(pesoAtual || ''); };
  const salvarPeso = () => {
    const v = String(pesoEdit || '').trim();
    if (v && onEditPeso) onEditPeso(v);
    setPesoEdit(null);
  };

  // Dados do responsável
  /* Rodada Atendimento & Prontuário (p36, Parte A): os dados do
     responsável moram TAMBÉM no cadastro do paciente (cpf, e-mail,
     whats, telefones e endereço embutidos no registro do paciente) —
     a leitura antiga olhava SÓ o cadastro de responsáveis
     (data.owners, casado por nome) e, para tutores que só existem
     via paciente (ex.: o Celso, tutor do Flock, sem registro em
     owners), telefone/CPF/endereço apareciam VAZIOS no cabeçalho
     apesar de estarem no cadastro. Agora as duas fontes se
     completam: o que está no paciente vence; o cadastro de
     responsáveis cobre o que faltar. */
  const ownerData = (() => {
    const d = window.VtStore && window.VtStore.getData();
    return ((d && d.owners) || []).find((o) => o.name === p.owner) || {};
  })();
  const naoVazio = (v) => (v && v !== '—') ? v : '';
  const ownerPhone = naoVazio(p.whats) || naoVazio(p.phone) || naoVazio(ownerData.whats) || naoVazio(ownerData.phone) || '';
  const ownerPhone2 = naoVazio(p.phone2) || naoVazio(ownerData.phone2) || '';
  const ownerCpf = naoVazio(p.cpf) || naoVazio(ownerData.doc) || naoVazio(ownerData.cpf) || '';
  const ownerEmail = naoVazio(p.email) || naoVazio(ownerData.email) || '';
  const addrObj = (p.address && (p.address.street || p.address.cep || p.address.city)) ? p.address : null;
  const ownerAddr = addrObj
    ? [addrObj.street, addrObj.num, addrObj.complement, addrObj.district, addrObj.city && addrObj.state ? addrObj.city + '/' + addrObj.state : (addrObj.city || addrObj.state), addrObj.cep ? 'CEP ' + addrObj.cep : ''].filter(Boolean).join(', ')
    : [ownerData.address || ownerData.logradouro, ownerData.city, ownerData.state].filter(Boolean).join(', ');

  const meta = [
    ['Espécie', p.species], ['Raça', p.breed], ['Sexo', p.sex + (p.neutered ? ' · castrado' : '')],
    ['Idade', window.vtAgeText ? (window.vtAgeText(p) || '—') : ageFrom(p.birth)], ['Nascimento', p.birth || '—'], ['Peso atual', (window.vtPesoDisplay ? (window.vtPesoDisplay(at.weight) || window.vtPesoDisplay(p.weight)) : (at.weight || p.weight)) || '—'],
    ['Responsável', p.owner], (p.property && p.property.name ? ['Propriedade', p.property.name] : ['Convênio', p.plan || '—']),
    ['Veterinário', at.vet.replace('M.V. ', '')], ['Data', at.date + ' · ' + at.time],
    ...(ownerPhone ? [['Tel. responsável', ownerPhone]] : []),
    ...(ownerPhone2 ? [['Outro telefone', ownerPhone2]] : []),
    ...(ownerCpf   ? [['CPF/CNPJ', ownerCpf]]         : []),
    ...(ownerEmail ? [['E-mail do responsável', ownerEmail]] : []),
    ...(ownerAddr  ? [['Endereço', ownerAddr]]          : []),
  ];
  const statusCls = at.status === 'finalizado' ? 'finalizado' : at.status === 'arquivado' ? 'arquivado' : at.status === 'agendado' ? 'agendado' : 'andamento';
  const statusLbl = window.vtAtStatusLabel ? window.vtAtStatusLabel(at.status) : (at.status === 'finalizado' ? 'Finalizado' : at.status === 'arquivado' ? 'Arquivado' : 'Em andamento');

  // Rodada Documentos (Parte 3): saíram os botões "Salvar" (redundante
  // com o autosave com debounce — a ação chamava o mesmo onCommit que
  // o efeito de autosave já executa em ≤650 ms) e "Imprimir" (do PDF
  // se imprime). Ficam "Gerar PDF" (documento do prontuário) e WhatsApp.
  const QUICK = [
    ['pdf', 'Gerar PDF', 'receipt', ''], ['whats', 'WhatsApp', '', 'wa'],
  ];
  return (
    <div className="pr-head">
      <button className="pr-back" onClick={onBack}><VtIcon name="chevron" size={15} /> {backLabel || 'Atendimentos'}</button>
      <div className="pr-head-top">
        <span onClick={onOpenFicha || undefined} title={onOpenFicha ? 'Abrir a ficha completa do paciente' : undefined} style={onOpenFicha ? { cursor: 'pointer', flex: 'none' } : { flex: 'none' }}><PetAvatar p={p} lg /></span>
        <div className="pr-id">
          <div className="pr-name"><span onClick={onOpenFicha || undefined} title={onOpenFicha ? 'Abrir a ficha completa do paciente' : undefined} style={onOpenFicha ? { cursor: 'pointer', textDecoration: 'underline dotted' } : null}>{p.name}</span> <StatusPill status={p.status} /> <span className="pr-prot">Prontuário {p.id}</span></div>
          <div className="pr-idchips">{idChips.map((c, i) => <span key={i} className="pr-idchip">{c}</span>)}</div>
          <div className="pr-metarow" style={metaExpanded ? {} : { maxHeight: '2.4em', overflow: 'hidden', maskImage: 'linear-gradient(to right, black 70%, transparent 100%)' }}>
            {meta.map(([l, v], i) => l === 'Peso atual'
              ? <span key={i} className="pr-meta"><i>{l}</i>{pesoEdit !== null ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <input autoFocus value={pesoEdit} onChange={(e) => setPesoEdit(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') salvarPeso(); if (e.key === 'Escape') setPesoEdit(null); }}
                      placeholder="0,0 kg" style={{ width: 76, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--teal)', borderRadius: 7, padding: '3px 8px' }} />
                    <button onClick={salvarPeso} title="Salvar peso na ficha do paciente" style={{ border: 'none', background: 'var(--teal)', color: '#fff', borderRadius: 7, padding: '3px 9px', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>✓</button>
                    <button onClick={() => setPesoEdit(null)} title="Cancelar" style={{ border: '1px solid var(--line)', background: '#fff', color: 'var(--ink-2)', borderRadius: 7, padding: '3px 9px', cursor: 'pointer', fontSize: 13 }}>✕</button>
                  </span>
                ) : (
                  <b onClick={abrirPeso} title="Clique para atualizar o peso" style={onEditPeso ? { cursor: 'pointer', textDecoration: 'underline dotted' } : null}>{v || '—'}</b>
                )}</span>
              : <span key={i} className="pr-meta"><i>{l}</i><b>{v || '—'}</b></span>)}
          </div>
          <button onClick={() => setMetaExpanded((o) => !o)} style={{ fontSize: 11, color: 'var(--teal-d)', background: 'none', border: 'none', cursor: 'pointer', padding: '1px 0 0', fontWeight: 600, textDecoration: 'underline' }}>
            {metaExpanded ? '▲ menos' : '▼ ver detalhes do paciente'}
          </button>
        </div>
        <div className="pr-head-right">
          <span className={`pr-autosave${saving ? ' saving' : ''}`}><span className="dot" />{saving ? 'Salvando…' : 'Salvo automaticamente'}</span>
          <span className={`pr-status-pill ${statusCls}`}>{statusLbl}</span>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="pr-alerts">
          {alerts.map(([c, t], i) => <span key={i} className={`pr-alert ${c}`}>{t}</span>)}
        </div>
      )}

      <div className="pr-quick">
        {QUICK.map(([id, label, icon, cls]) => (
          <button key={id} className={`pr-qbtn ${cls}`} onClick={() => onAction(id)}>
            {id === 'whats' ? '💬' : <VtIcon name={icon} size={15} />} {label}
          </button>
        ))}
        <button className="pr-qbtn" style={{ background: 'linear-gradient(135deg,#6d28d9,#4f46e5)', color: '#fff', border: 'none' }}
          onClick={() => window.vtOpenIA && window.vtOpenIA(
            `Paciente: ${p.name} (${p.species}, ${p.breed}, ${p.sex}, ${(window.vtPesoDisplay ? (window.vtPesoDisplay(at.weight) || window.vtPesoDisplay(p.weight)) : '') || at.weight || p.weight || '?'}). Motivo da consulta: ${at.motivo || 'não informado'}. Queixa: ${at.queixa || 'não informada'}. Diagnóstico: ${(at.diag && at.diag.principal) || 'em avaliação'}. Sugira plano terapêutico e orientações pós-procedimento.`,
            p.id
          )}>
          <VtIcon name="spark" size={15} /> VetIA
        </button>
        <span className="pr-secdiv" />
        <button className={`pr-secbtn${tab === 'resumo' ? ' on' : ''}`} onClick={() => go('resumo')}>Visão Geral</button>
        <button className={`pr-secbtn${tab === 'historico' ? ' on' : ''}`} onClick={() => go('historico')}>Histórico clínico</button>
      </div>
    </div>
  );
}

/* legado — mantido apenas para referência interna, não renderizado */
const PR_ACTIONBAR = [];

/* ---------- Aba Resumo ---------- */
function PrResumo({ at, patient, history, weights, go, vaccines }) {
  const last = (cats) => history.find((h) => cats.includes(h.cat));
  const lastWeight = weights[0];
  // Rodada 3 (item 3): soma SOMENTE eventos de atendimento finalizados,
  // pelo valor total da regra (fechamento/itens/value) marcado em
  // buildHistory — atendimento em andamento NÃO entra mais (antes, abrir
  // um atendimento já somava o valor da consulta). A contagem do tile
  // acompanha a mesma regra. Os demais tiles seguem no history completo.
  const atsFinalizados = history.filter((h) => h.isAtendimento && h.finalizado);
  const totalGasto = atsFinalizados.reduce((s, h) => s + (Number(h.valorTotal) || 0), 0);
  const tiles = [
    ['Último atendimento', history[0] ? history[0].date : '—', history[0] ? history[0].title : 'Nenhum'],
    ['Último peso', (window.vtPesoDisplay ? window.vtPesoDisplay(lastWeight ? lastWeight.weight : patient.weight) : (lastWeight ? lastWeight.weight : patient.weight)) || '—', lastWeight ? 'ECC ' + lastWeight.score + '/9' : ''],
    ['Última vacina', (last(['Vacinas']) || {}).date || '—', (last(['Vacinas']) || {}).title || 'Sem registro'],
    ['Último exame', (last(['Exames']) || {}).date || '—', (last(['Exames']) || {}).title || 'Sem registro'],
    ['Último procedimento', (last(['Procedimentos']) || {}).date || '—', (last(['Procedimentos']) || {}).title || 'Sem registro'],
    ['Última cirurgia', (last(['Cirurgias']) || {}).date || '—', (last(['Cirurgias']) || {}).title || 'Sem registro'],
    ['Último orçamento', (last(['Financeiro']) || {}).date || '—', (last(['Financeiro']) || {}).value || '—'],
    ['Total gasto pelo responsável', window.PR.money(totalGasto), `${atsFinalizados.length} atendimento(s) finalizado(s)`],
  ];
  return (
    <div>
      <div className="pr-sec-head"><div><h2 className="pr-h">Resumo do paciente</h2><p className="pr-h-sub">Visão geral consolidada do histórico clínico</p></div></div>
      <div className="pr-tiles pr-block">
        {tiles.map(([l, v, s], i) => (
          <div key={i} className="vt-card pr-tile"><span className="pr-tile-l">{l}</span><span className="pr-tile-v">{v}</span>{s ? <span className="pr-tile-s">{s}</span> : null}</div>
        ))}
      </div>
      {/* Rodada Ficha Completa (Parte C): consultas anteriores do
          paciente consultáveis de DENTRO deste atendimento (inclusive
          um atendimento novo recém-aberto) — os relatórios compostos
          pelo buildHistory, sem abrir a ficha. */}
      {(() => {
        const anteriores = history.filter((h) => h.isAtendimento && h.atId !== at.id && h.relatorio);
        if (!anteriores.length) return null;
        return (
          <div className="vt-card vt-sec pr-block">
            <h3 className="vt-sec-title">Consultas anteriores</h3>
            {anteriores.slice(0, 5).map((h, i) => (
              <details key={h.atId || i} style={{ borderTop: i ? '1px solid var(--line)' : 'none', padding: '8px 0' }}>
                <summary style={{ cursor: 'pointer', fontSize: 13.5 }}><b>{h.tipoResolvido || h.title}</b> <span style={{ color: 'var(--muted)' }}>· {h.date}{h.vet ? ' · ' + h.vet : ''}{h.consultaEmAndamento ? ' · em andamento' : ''}</span></summary>
                <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, color: 'var(--ink-2)', marginTop: 6 }}>{h.relatorio}</div>
                {h.odontoChartImg && <img src={h.odontoChartImg} alt="Odontograma anotado na consulta" style={{ maxWidth: '100%', border: '1px solid var(--line)', borderRadius: 8, background: '#fff', marginTop: 8 }} />}
              </details>
            ))}
          </div>
        );
      })()}
      <div className="pr-2col">
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Alertas clínicos</h3>
          <div className="vt-clin-rows">
            <div className="vt-clin-row"><span>Doenças pré-existentes</span><Chips items={patient.diseases} empty="Nenhuma" tone="amber" /></div>
            <div className="vt-clin-row"><span>Alergias</span><Chips items={patient.allergies} empty="Nenhuma" tone="red" /></div>
            <div className="vt-clin-row"><span>Medicamentos contínuos</span><Chips items={patient.meds} empty="Nenhum" tone="teal" /></div>
            <div className="vt-clin-row"><span>Risco anestésico</span><span className="vt-tag amber">{(window.vtAsaCurto && window.vtAsaCurto(patient.asa)) || patient.asa} · {patient.risk}</span></div>
          </div>
        </div>
        <div className="vt-stack">
          <div className="vt-card vt-sec pr-quickpanel">
            <h3 className="vt-sec-title">Ações rápidas</h3>
            <button className="pr-qp-btn primary" onClick={() => go('consulta')}><VtIcon name="stethoscope" size={16} /> Nova Consulta / Procedimento</button>
            <button className="pr-qp-btn" onClick={() => window.print()}><VtIcon name="receipt" size={16} /> Imprimir Prontuário</button>
            <button className="pr-qp-btn wa" onClick={() => {
              const num = patient.whats || patient.phone || '';
              const link = window.vtWaLink && window.vtWaLink(num, 'Olá! Sobre o atendimento de ' + patient.name + ' na clínica.');
              if (link) window.open(link, '_blank', 'noopener');
              else window.vtToast('Responsável sem número de WhatsApp cadastrado.', 'err');
            }}>💬 Enviar ao Responsável</button>
          </div>
          <div className="vt-card vt-sec pr-alertcard">
            <h3 className="vt-sec-title">Alertas</h3>
            {(patient.allergies && patient.allergies.length)
              ? <div className="pr-alertlist">{patient.allergies.map((a, i) => <span key={i} className="pr-alert red"><VtIcon name="alert" size={14} /> {a}</span>)}</div>
              : <p className="vt-ai-note" style={{ color: 'var(--muted)' }}>Nenhuma alergia registrada para {patient.name}.</p>}
            {patient.aggressive && <span className="pr-alert red" style={{ marginTop: 8 }}><VtIcon name="alert" size={14} /> Paciente agressivo</span>}
          </div>
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Próximo retorno</h3>
            <p className="vt-ai-note"><VtIcon name="calendar" size={15} /> {at.final && at.final.retorno ? `Retorno previsto para ${at.final.retorno}.` : 'Nenhum retorno agendado para este atendimento.'}</p>
            <button className="vt-btn-ghost" style={{ marginTop: 12 }} onClick={() => go('final')}><VtIcon name="calendar" size={15} /> Definir retorno</button>
          </div>
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">Vacinas — próximas doses</h3>
            {(() => {
              const ag = vacAgendadas(vaccines);
              if (!(vaccines || []).length) return <p className="vt-ai-note" style={{ color: 'var(--muted)' }}>Nenhuma vacina registrada para {patient.name}.</p>;
              if (!ag.length) return <p className="vt-ai-note" style={{ color: 'var(--muted)' }}>Nenhuma próxima dose agendada para {patient.name}.</p>;
              return (
                <div className="vt-clin-rows">
                  {ag.slice(0, 5).map((v) => (
                    <div key={v.id} className="vt-clin-row"><span>{v.tipo} · {v.proxima}</span><span className={`vt-tag ${v.st.cls === 'red' ? 'red' : v.st.cls === 'amber' ? 'amber' : 'teal'}`}>{v.st.label}</span></div>
                  ))}
                  {ag.length > 5 && <div className="vt-clin-row" style={{ borderBottom: 'none' }}><span>+ {ag.length - 5} dose(s) na aba Vacinação</span></div>}
                </div>
              );
            })()}
          </div>
          <div className="vt-card vt-sec">
            <h3 className="vt-sec-title">IA · assistente</h3>
            <p className="vt-ai-note"><VtIcon name="spark" size={15} /> Peso, alergias e risco anestésico de <b>{patient.name}</b> foram pré-carregados do histórico ao abrir este atendimento.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Aba Histórico ---------- */
const PR_HIST_CATS = ['Tudo', 'Consultas', 'Pesagens', 'Procedimentos', 'Exames', 'Vacinas', 'Internações', 'Cirurgias', 'Financeiro', 'Documentos'];
function PrHistorico({ history }) {
  const [cat, setCat] = pUse('Tudo');
  const [di, setDi] = pUse(''); const [df, setDf] = pUse('');
  const inRange = (d) => {
    const t = parseBR(d); if (!t) return true;
    if (di && t < parseBR(di)) return false;
    if (df && t > parseBR(df)) return false;
    return true;
  };
  const list = history.filter((e) => (cat === 'Tudo' || e.cat === cat) && inRange(e.date));
  return (
    <div>
      <div className="pr-sec-head"><div><h2 className="pr-h">Histórico clínico</h2><p className="pr-h-sub">Linha do tempo completa do paciente</p></div></div>
      <div className="vt-toolbar-row" style={{ flexWrap: 'wrap' }}>
        <label className="pr-field" style={{ flex: 'none' }}><span>De</span><VtField value={di} onChange={setDi} mask="date" placeholder="DD/MM/AAAA" width="150px" /></label>
        <label className="pr-field" style={{ flex: 'none' }}><span>Até</span><VtField value={df} onChange={setDf} mask="date" placeholder="DD/MM/AAAA" width="150px" /></label>
      </div>
      <div className="fc-hist-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 16 }}>
        {PR_HIST_CATS.map((c) => <button key={c} className={`pr-quickpick-btn${cat === c ? ' on' : ''}`} onClick={() => setCat(c)} style={prChipStyle(cat === c)}>{c}</button>)}
      </div>
      <div className="vt-card vt-sec">
        {list.length === 0 ? <p className="pr-empty">Nenhum evento neste filtro.</p> : (
          <div className="vt-at-timeline">
            {list.map((e, i) => (
              <div key={i} className="vt-at-item">
                <span className="vt-at-line"><span className="vt-at-bullet" style={{ background: e.color || '#14a8a0' }} /></span>
                <div className="vt-at-body">
                  <div className="vt-at-top"><span className="vt-at-type">{e.title}</span><span className="vt-at-date">{e.date}</span></div>
                  <div className="vt-at-proc">{e.desc}</div>
                  <div className="vt-at-meta">
                    <span className="vt-tag">{e.cat}</span>
                    {e.vet && <span style={{ color: e.color }}>● {e.vet}</span>}
                    {e.valorTotal > 0 ? <span className="vt-at-val">{window.PR.money(e.valorTotal)}</span> : (e.value ? <span className="vt-at-val">{e.value}</span> : null)}
                  </div>
                  {e.notes && <div className="vt-at-notes">{e.notes}</div>}
                  {e.relatorio && (
                    <details style={{ marginTop: 6 }}>
                      <summary className="vt-link" style={{ cursor: 'pointer', padding: 0 }}>Relatório da consulta{e.consultaEmAndamento ? ' (em andamento)' : ''}</summary>
                      <div className="vt-at-notes" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{e.relatorio}</div>
                    </details>
                  )}
                  {e.odontoChartImg && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', marginBottom: 4 }}>Odontograma da avaliação (consulta)</div>
                      <img src={e.odontoChartImg} alt="Odontograma anotado na consulta" style={{ maxWidth: '100%', border: '1px solid var(--line)', borderRadius: 8, background: '#fff' }} />
                    </div>
                  )}
                  {e.odontoRef && e.odontoRef.source === 'wizard' && (
                    <button className="vt-link" style={{ marginTop: 4, padding: 0 }} onClick={() => {
                      let entry = null;
                      /* p77 — busca o exame pela fonte única (workspace + legado). */
                      try { entry = ((window.vtOdontoReadHist ? window.vtOdontoReadHist(e.odontoRef.patientId) : []) || []).find((h) => h.id === e.odontoRef.entryId) || null; } catch (err) { entry = null; }
                      if (entry && window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(e.odontoRef.patientId, entry.id, entry);
                      else window.vtToast('Não foi possível abrir o laudo deste odontograma.', 'err');
                    }}>Ver laudo</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
function prChipStyle(on) {
  return { fontSize: 13, fontWeight: 700, padding: '7px 14px', borderRadius: 999,
    border: '1px solid ' + (on ? 'var(--teal)' : 'var(--line)'), background: on ? 'var(--teal)' : '#fff',
    color: on ? '#fff' : 'var(--muted)' };
}

/* ---------- Tela de Finalizar Atendimento ---------- */
const FIN_TIPO_COLOR ={ 'Consulta': '#2563eb', 'Procedimento': '#7c3aed', 'Medicamento': '#0891b2', 'Vacina': '#d97706', 'Cirurgia': '#dc2626', 'Internação': '#b45309', 'Exame': '#059669', 'Vacina aplicada': '#d97706' };

/* Itens de cobrança da aba Finalizar, no modelo §13b
   ({id, atId, patientId, tipo, refId, nome, qtd, valorUnit, desconto,
   valor, custo, insumos, status}).
   Delega para o núcleo único vt-flow.js (montarItens) quando carregado;
   o fallback local tem a mesma lógica. Regras (auditoria §3):
   - cobra SÓ as vacinas aplicadas NESTE atendimento (v.atId === at.id);
     vacinas antigas sem atId não entram — antes, TODAS as vacinas do
     paciente eram cobradas a cada finalização (duplicata);
   - exame cobra R$ 0 sempre (Rodada Refinos): o pedido de exames é só
     requisição; um `valor` gravado na solicitação por versões anteriores
     é ignorado em fechamentos novos (itens congelados não passam aqui);
   - preço sempre número; formatação só na tela. */
function buildChargeItems(at, vaccines) {
  if (window.vtFlow && window.vtFlow.montarItens) {
    return window.vtFlow.montarItens(at, { vaccines: vaccines, incluirOrcamento: false, incluirVendas: false });
  }
  const pm = (v) => window.PR.parseMoney(v) || 0;
  // Rodada 2 (itens 1/2): fallback com a mesma regra do núcleo — itens
  // já gravados (fechamento ou edição persistida da aba Finalizar) são
  // a fonte; nunca recomputar a partir de at.value (que, após o
  // fechamento, guarda o TOTAL e inflava a reabertura).
  if (Array.isArray(at.itens) && at.itens.length && ((at.fechamento && at.fechamento.atId === at.id) || at._itensEditados)) {
    return at.itens.map((it, i) => ({ id: it.id || ('it' + i), atId: at.id || null, patientId: it.patientId || at.patientId || null, tipo: it.tipo || 'Procedimento', refId: it.refId || null, nome: it.nome || it.tipo || '', qtd: Number(it.qtd) || 1, valorUnit: pm(it.valorUnit !== undefined ? it.valorUnit : it.valor), desconto: pm(it.desconto), valor: pm(it.valor), custo: pm(it.custo), terceiros: pm(it.terceiros), insumos: it.insumos || [], status: it.status || 'realizado' }));
  }
  const items = [];
  const add = (o) => items.push({ id: o.id, atId: at.id || null, patientId: at.patientId || null, tipo: o.tipo, refId: o.refId || null, nome: o.nome, qtd: o.qtd || 1, valorUnit: pm(o.valor), desconto: 0, valor: pm(o.valor), custo: pm(o.custo), terceiros: pm(o.terceiros), insumos: o.insumos || [], status: 'realizado' });
  add({ id: 'c0', tipo: 'Consulta', nome: at.type || 'Consulta', valor: pm(at.value), custo: 0 });
  (at.procedimentos || []).forEach((p, i) => {
    if (!p.nome) return;
    add({ id: 'p' + i, tipo: 'Procedimento', refId: p.svcId || p.refId || null, nome: p.nome, valor: pm(p.valor), custo: pm(p.custo), terceiros: pm(p.terceiros), insumos: p.insumos || [] });
  });
  (at.medicamentos || []).forEach((m, i) => {
    if (!m.nome) return;
    const label = m.nome + (m.dose ? ' · ' + m.dose : '') + (m.via ? ' (' + m.via + ')' : '') + (m.qtd ? ' ×' + m.qtd : '');
    const qty = Number(m.qtd) || 1;
    add({ id: 'm' + i, tipo: 'Medicamento', nome: label, qtd: qty, valor: pm(m.valor) * qty, custo: pm(m.custo) * qty, insumos: m.insumos || [] });
  });
  (at.cirurgias || []).forEach((c, i) => {
    if (!c.procedimento) return;
    add({ id: 'cr' + i, tipo: 'Cirurgia', nome: c.procedimento + (c.anestesia ? ' · ' + c.anestesia : ''), valor: pm(c.valor), custo: pm(c.custo), terceiros: pm(c.terceiros), insumos: c.insumos || [] });
  });
  (at.internacoes || []).forEach((n, i) => {
    const nome = (n.motivo || 'Internação') + (n.totalDias ? ' · ' + n.totalDias + ' dia(s)' : '');
    add({ id: 'in' + i, tipo: 'Internação', nome, valor: pm(n.valor), custo: pm(n.custo), insumos: n.insumos || [] });
  });
  (at.exames || []).forEach((e, i) => {
    const nome = typeof e === 'string' ? e : e.nome;
    if (!nome) return;
    // Rodada Refinos: exame sempre R$ 0 neste fallback também — mesma
    // regra do núcleo (vt-flow.montarItens). Valor gravado em at.exames
    // por versões anteriores é ignorado em fechamentos novos.
    add({ id: 'ex' + i, tipo: 'Exame', refId: (e && e.refId) || null, nome, valor: 0, custo: 0 });
  });
  (vaccines || []).forEach((v, i) => {
    if (!v.tipo || v.atId !== at.id) return;
    const nome = (v.tipoCustom || v.tipo) + (v.lote ? ' · lote ' + v.lote : '');
    // Rodada Vacinação: mesma reconciliação do núcleo (vt-flow) —
    // insumos já baixados na aplicação por versões anteriores
    // (v.estoqueBaixado) não entram de novo no fechamento.
    const jaBaixados = v.estoqueBaixado || [];
    const insumos = (v.insumos || (v.itemId ? [{ itemId: v.itemId, qty: 1 }] : []))
      .filter((ins) => !ins || !ins.itemId || jaBaixados.indexOf(ins.itemId) < 0);
    add({ id: 'vx' + i, tipo: 'Vacina', refId: v.svcId || null, nome, valor: pm(v.valor), custo: pm(v.custo), insumos });
  });
  return items;
}

function PrFinalizar({ at, patch, patient, vaccines, onFinalizar, onCommit }) {
  const money = window.PR.money;
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  // Parse ÚNICO (rodada 2, item 7): vtFlow.parseMoney — '180,00' = 180,
  // '1.234,56' = 1234.56. Nunca parseFloat/replace local aqui.
  const pmVal = (v) => window.vtFlow ? window.vtFlow.parseMoney(v) : (window.PR ? window.PR.parseMoney(v) : (Number(v) || 0));
  // Rodada Deslocamento: a linha sintética 'Deslocamento' (valor 0,
  // custo) que o núcleo injeta em at.itens[] no fechamento NÃO entra
  // na tabela editável — o deslocamento é lançado no cartão próprio
  // abaixo e o núcleo o recompõe no fechamento.
  // Rodada Custo Real: idem as linhas sintéticas 'Aluguel' (clínica
  // parceira) e a da sedação (sintetico: 'sedacao') — custo puro,
  // recompostas pelo núcleo no fechamento; aqui elas aparecem só nas
  // prévias do Resumo e na decomposição do atendimento finalizado.
  const [items, setItems] = pUse(() => buildChargeItems(at, vaccines).filter((i) => i.tipo !== 'Deslocamento' && i.tipo !== 'Aluguel' && !i.sintetico));
  const [obs, setObs] = pUse('');
  const [sent, setSent] = pUse(false);
  // Rodada 2 (item 5): "Pagamento já recebido" NESTA tela também —
  // checkbox + forma + data, sempre visíveis. Antes só existia nos
  // modais de vt-atendimentos.jsx e esta aba lançava sempre pendente.
  const [pago, setPago] = pUse(false);
  const [formaPag, setFormaPag] = pUse('Pix');
  const [parcelas, setParcelas] = pUse(1);
  const [dataPag, setDataPag] = pUse(() => window.PR.todayBR());
  const FORMAS_PAG = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Boleto', 'Convênio'];
  const jaFinalizado = !!(at.fechamento && at.fechamento.atId === at.id);

  /* Rodada 2 (item 1): TODA edição nesta aba é PERSISTIDA no
     atendimento via patch (mesmo mecanismo de autosave das outras
     abas): grava at.itens normalizados + _itensEditados, e
     buildChargeItems/montarItens passam a ler at.itens — o valor
     sobrevive à troca de aba e à reabertura. Antes a edição vivia só
     no useState local e voltava a R$ 0,00.
     O estado local guarda o TEXTO cru digitado (item 7): parsear a
     cada tecla destruía a vírgula no meio da digitação
     ('180,' -> 180 -> '1800' -> R$ 18.000). O parse acontece só no
     total exibido, na persistência e na confirmação. */
  const persistItems = (next) => {
    if (!patch) return;
    /* Rodada Integridade (p72): atendimento FINALIZADO não edita em
       silêncio — persistir itens sem desfazer o fechamento deixaria
       at.itens divergente do Financeiro/estoque. A correção passa
       pelo botão "Reabrir atendimento" (reabrirAtendimento). */
    if (jaFinalizado) return;
    const norm = next.map((x) => ({ ...x, valorUnit: pmVal(x.valorUnit !== undefined ? x.valorUnit : x.valor), valor: pmVal(x.valor), custo: pmVal(x.custo), desconto: pmVal(x.desconto) }));
    patch({ itens: norm, _itensEditados: true });
  };
  const updItem = (id, val) => setItems((prev) => { const next = prev.map((x) => x.id === id ? { ...x, valor: val } : x); persistItems(next); return next; });
  const delItem = (id) => setItems((prev) => { const next = prev.filter((x) => x.id !== id); persistItems(next); return next; });
  const addLine = () => setItems((prev) => { const next = [...prev, { id: 'ex' + Date.now(), tipo: 'Procedimento', nome: '', valor: 0, custo: 0 }]; persistItems(next); return next; });
  const updNome = (id, v) => setItems((prev) => { const next = prev.map((x) => x.id === id ? { ...x, nome: v } : x); persistItems(next); return next; });

  /* Rodada Deslocamento — campos do cartão Deslocamento. Estado local
     em TEXTO cru (mesma regra dos itens: parse só na exibição, na
     persistência e na confirmação). Persiste em at.deslocamento via
     patch (autosave, como as outras abas). Pedágio nasce pré-preenchido
     com o padrão das Configurações (Veículo & Deslocamento) quando o
     atendimento ainda não tem deslocamento; estacionamento nasce 0 —
     a consulta já inclui R$ 17,50 de estacionamento no kit do serviço,
     então este campo é só para estacionamento FORA do kit. */
  const veiculoCfg = window.vtVeiculoCfg ? window.vtVeiculoCfg() : { consumoKmL: 9, precoCombustivel: 6.10, pedagioPadrao: 7 };
  const [desl, setDesl] = pUse(() => {
    const d0 = at.deslocamento || {};
    const tem = (k) => d0[k] !== undefined && d0[k] !== null && d0[k] !== '';
    return {
      km: tem('km') ? String(d0.km) : '',
      pedagio: tem('pedagio') ? String(d0.pedagio) : String(veiculoCfg.pedagioPadrao || 0),
      estacionamento: tem('estacionamento') ? String(d0.estacionamento) : '',
    };
  });
  const deslNum = { km: pmVal(desl.km), pedagio: pmVal(desl.pedagio), estacionamento: pmVal(desl.estacionamento) };
  const custoDesl = (window.vtFlow && window.vtFlow.custoDeslocamento) ? window.vtFlow.custoDeslocamento({ deslocamento: deslNum }) : 0;
  const persistDesl = (next) => {
    setDesl(next);
    if (!patch || jaFinalizado) return;
    const n = { km: pmVal(next.km), pedagio: pmVal(next.pedagio), estacionamento: pmVal(next.estacionamento) };
    const c = (window.vtFlow && window.vtFlow.custoDeslocamento) ? window.vtFlow.custoDeslocamento({ deslocamento: n }) : 0;
    patch({ deslocamento: { ...n, custo: c } });
  };
  const setDeslK = (k, v) => persistDesl({ ...desl, [k]: v });

  const total = items.reduce((s, i) => s + pmVal(i.valor), 0);
  const custo = items.reduce((s, i) => s + pmVal(i.custo), 0);
  const lucro = total - custo;

  // Rodada Orçamento: orçamento CONVERTIDO não soma o agregado aqui —
  // as linhas dele já estão nos itens via at.procedimentos (com
  // insumos); somar o agregado cobraria em dobro.
  const orcAprovado = at.orcamento && at.orcamento.aprovado && !at.orcamento.convertido && (at.orcamento.items || []).length > 0;
  /* Rodada Ficha Completa (Parte F): o agregado do orçamento entra
     pelo LÍQUIDO dele (subtotal + taxa − desconto do próprio
     orçamento) — mesma fonte do núcleo (vtFlow.orcamentoLiquido) e do
     documento (vtDocOrcamentoTotal). Antes era o BRUTO, e o desconto
     vazava como desconto global do fechamento no núcleo, zerando
     consultas pagas com orçamento não aprovado. */
  const orcTotal = orcAprovado ? (window.vtDocOrcamentoTotal ? window.vtDocOrcamentoTotal(at) : Math.max(0, (at.orcamento.items || []).reduce((s, i) => s + (Number(i.valor) || 0) * (Number(i.qtd) || 1), 0) + (Number(at.orcamento.taxa) || 0) - (Number(at.orcamento.desconto) || 0))) : 0;
  const orcCusto = orcAprovado ? (at.orcamento.items || []).reduce((s, i) => s + (Number(i.custo) || 0) * (Number(i.qtd) || 1), 0) : 0;
  // Orçamento aprovado é SOMADO ao total e cobrado neste fechamento, como
  // 1 item agregado (só 1 lançamento — P1-5). Antes, orcTotal era calculado
  // e NÃO somado, e o orçamento ia só para d.orcamentos[].
  const totalCobrar = total + orcTotal;
  // Rodada Custo Real — prévias de custo que o núcleo injeta no
  // fechamento (o fechamento recalcula dos dados; aqui é a prévia da
  // tela): aluguel da clínica parceira do local do atendimento e
  // medicação da sedação vinculada ao estoque (Ficha Anestésica).
  const aluPrev = !jaFinalizado && window.vtFlow && window.vtFlow.custoAluguel ? window.vtFlow.custoAluguel(at) : null;
  const sedPrev = !jaFinalizado && window.vtFlow && window.vtFlow.custoSedacao ? window.vtFlow.custoSedacao(at) : { custo: 0 };
  // Rodada Deslocamento: o custo de deslocamento soma ao CUSTO (lucro
  // cai), nunca ao total cobrado do cliente. Idem aluguel e sedação.
  const custoCobrar = custo + orcCusto + custoDesl + (aluPrev ? aluPrev.valor : 0) + (sedPrev.custo || 0);
  const lucroCobrar = totalCobrar - custoCobrar;
  // Rodada Custo Real (Parte 5) — taxa de maquininha e SOBRA: a taxa
  // sai da configuração única do app (window.vtPayFee: método ×
  // parcelas; crédito parcelado em 10x = 12%), a mesma da baixa do
  // Financeiro. Prévia ao vivo conforme forma/parcelas escolhidas.
  const ehCredito = /cr[eé]dito/i.test(formaPag);
  const metIdPrev = window.vtNormalizeMethod ? window.vtNormalizeMethod(formaPag) : null;
  const metFeePrev = (metIdPrev === 'credito' && parcelas > 1) ? 'credito_parc' : metIdPrev;
  const taxaPctPrev = (pago && window.vtPayFee && metFeePrev) ? (Number(window.vtPayFee(metFeePrev, parcelas)) || 0) : 0;
  const taxaPrev = taxaPctPrev > 0 ? Math.round(totalCobrar * taxaPctPrev) / 100 : 0;
  const sobraPrev = lucroCobrar - taxaPrev;
  // Decomposição oficial de um atendimento JÁ finalizado (núcleo).
  const decFinal = jaFinalizado && window.vtFlow && window.vtFlow.decomposicaoFechamento ? window.vtFlow.decomposicaoFechamento(at) : null;

  /* Rodada Integridade (p72): REABRIR ATENDIMENTO — o caminho
     nomeado para corrigir um atendimento finalizado. O núcleo
     (vtFlow.reabrirAtendimento) desfaz os efeitos do fechamento no
     snapshot: remove os lançamentos pendentes do Financeiro, estorna
     a baixa de estoque com contramovimentos (nada é apagado do
     histórico) e devolve o evento da agenda a Pendente; o histórico
     da reabertura fica em at.reaberturas[]. Fechamento já RECEBIDO
     (pago) é recusado pelo núcleo — dinheiro baixado se corrige no
     Financeiro. Depois de reabrir, os itens voltam a ser editáveis
     e finalizar de novo refaz os efeitos. */
  const [reabrindo, setReabrindo] = pUse(false);
  const reabrir = async () => {
    const F = window.vtFlow;
    if (!F || !F.reabrirAtendimento) { window.vtToast('Reabertura indisponível: núcleo do app não carregado.', 'err'); return; }
    const store = window.VtStore;
    if (!store || !store.getData) { window.vtToast('Reabertura indisponível: armazenamento não carregado.', 'err'); return; }
    if (window.vtConfirm) {
      const ok = await window.vtConfirm('Reabrir desfaz os efeitos deste fechamento: os lançamentos pendentes saem do Financeiro, o estoque baixado volta (com contramovimento registrado no histórico) e o evento da agenda volta a Pendente. Depois você corrige os itens e finaliza de novo — o fechamento é refeito. Se o pagamento já foi recebido, a reabertura é recusada.', { title: 'Reabrir atendimento', confirmLabel: 'Reabrir atendimento' });
      if (!ok) return;
    }
    setReabrindo(true);
    try {
      const d = store.getData();
      const res = F.reabrirAtendimento(at, d, {});
      if (res.erro) { window.vtToast(res.erro, 'err'); return; }
      const gravou = store.setData({ atendimentos: d.atendimentos, fin: d.fin, inventory: d.inventory, inventoryMoves: d.inventoryMoves, orcamentos: d.orcamentos, agendaAppts: d.agendaAppts });
      if (gravou === false) { window.vtToast('Não foi possível salvar a reabertura — nada foi alterado na tela.', 'err'); return; }
      // Espelha o atendimento reaberto no estado local: tirar o
      // fechamento muda a chave do componente (F→A) e ele remonta
      // com os itens editáveis.
      patch({ fechamento: undefined, status: res.at.status, value: res.at.value, reaberturas: res.at.reaberturas });
      window.vtToast('Atendimento reaberto: lançamentos removidos do Financeiro e estoque estornado. Corrija os itens e finalize de novo.', 'ok');
    } finally { setReabrindo(false); }
  };

  const confirmar = () => {
    // Rodada 2 (item 2): reabertura de atendimento já finalizado é só
    // leitura dos itens do fechamento — confirmar de novo não relança
    // (o núcleo também bloqueia por duplicata, defesa em profundidade).
    if (jaFinalizado) { window.vtToast('Este atendimento já foi finalizado — os itens exibidos são os do fechamento original. Para corrigir, use "Reabrir atendimento".', 'err'); return; }
    if (totalCobrar <= 0) { window.vtToast('Informe o valor de pelo menos um item antes de finalizar.', 'err'); return; }
    // Normaliza o texto cru dos valores para número ANTES de fechar.
    const itemsNorm = items.map((x) => ({ ...x, valorUnit: pmVal(x.valorUnit !== undefined ? x.valorUnit : x.valor), valor: pmVal(x.valor), custo: pmVal(x.custo), desconto: pmVal(x.desconto) }));
    const itemsFin = orcAprovado
      ? [...itemsNorm, { id: 'it-orc', atId: at.id, patientId: at.patientId, tipo: 'Orçamento', refId: null, nome: 'Orçamento aprovado', qtd: 1, valorUnit: Math.round(((Number(at.orcamento.taxa) || 0) + (at.orcamento.items || []).reduce((s, i) => s + (Number(i.valor) || 0) * (Number(i.qtd) || 1), 0)) * 100) / 100, desconto: Number(at.orcamento.desconto) || 0, valor: orcTotal, custo: orcCusto, insumos: [], status: 'realizado' }]
      : itemsNorm;
    const mPag = String(dataPag || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    const paidAtISO = mPag ? (mPag[3] + '-' + mPag[2] + '-' + mPag[1]) : null;
    const info = { items: itemsFin, total: totalCobrar, custo: custoCobrar, lucro: lucroCobrar, custoDeslocamento: custoDesl, obs, data: window.PR.todayBR(), orcTotal, orcamentoIncluido: orcAprovado, desconto: 0, pago, forma: formaPag, parcelas: ehCredito ? parcelas : 1, paidAt: pago ? paidAtISO : null };
    // O fechamento (fechamento + lançamentos, idempotente por atId) é feito
    // pelo núcleo vt-flow.js dentro de onFinalizar — não gravar fechamento
    // aqui, senão o núcleo o leria como "já finalizado".
    const finalAt = { ...at, status: 'finalizado', value: money(totalCobrar) };
    /* Rodada Atendimento & Prontuário (p36, Parte C): se o onFinalizar
       devolver false, a finalização NÃO foi salva (ex.: armazenamento
       cheio por anexo grande) — a tela de sucesso NÃO pode aparecer:
       o erro já foi avisado por lá (nomeando o anexo) e o Gabriel
       corrige e tenta de novo nesta mesma tela. */
    if (onFinalizar) { if (onFinalizar(finalAt, info) === false) return; }
    else onCommit(finalAt);
    setSent(true);
  };

  if (sent) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 24px' }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>✓</div>
        <h2 style={{ color: 'var(--green)', marginBottom: 8 }}>Atendimento finalizado!</h2>
        <p className="vt-muted">{pago ? <>{money(totalCobrar)} lançado em Finanças como <b>pago</b> via {formaPag}.</> : <>{money(totalCobrar)} enviado para Finanças › A Receber, pendente de pagamento.</>}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="pr-sec-head" style={{ marginBottom: 20 }}>
        <div>
          <h2 className="pr-h">Finalizar Atendimento</h2>
          <p className="pr-h-sub">{patient.name} · {at.type || 'Consulta'} · {fmtDate(at.date)}</p>
        </div>
      </div>

      {jaFinalizado && (
        <div className="vt-ai-note" style={{ marginBottom: 16, background: '#ecfdf5', borderColor: '#6ee7b7' }}>
          <VtIcon name="check" size={15} /> Atendimento já finalizado em {fmtDate(String(at.fechamento.em || '').slice(0, 10))} — os itens e o total abaixo são os do fechamento original ({money(at.fechamento.total)}). Nada será lançado novamente.
          {/* p72: os itens ficam SOMENTE LEITURA; corrigir exige a
              reabertura nomeada, que desfaz Financeiro e estoque. */}
          <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="vt-btn-ghost" style={{ padding: '6px 14px', fontSize: 12.5 }} disabled={reabrindo} onClick={reabrir}>
              {reabrindo ? 'Reabrindo…' : 'Reabrir atendimento'}
            </button>
            <span style={{ fontSize: 12 }}>Precisa corrigir itens ou valores? Reabra: os lançamentos pendentes saem do Financeiro e o estoque volta — depois finalize de novo. Fechamento já recebido (pago) não reabre por aqui.</span>
          </div>
          {(at.reaberturas || []).length > 0 && (
            <div style={{ marginTop: 8, fontSize: 12 }}>
              Reaberto {at.reaberturas.length}x — última em {fmtDate(String(at.reaberturas[at.reaberturas.length - 1].em || '').slice(0, 10))} por {at.reaberturas[at.reaberturas.length - 1].por || 'Equipe'} (fechamento anterior de {money(at.reaberturas[at.reaberturas.length - 1].totalAnterior)}).
            </div>
          )}
        </div>
      )}

      {/* Rodada Custo Real (Parte 5): decomposição do fechamento —
          para onde foi o dinheiro do procedimento e quanto sobrou. */}
      {decFinal && (
        <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
          <h3 className="vt-sec-title">Resultado do procedimento</h3>
          <div className="pr-totals">
            <div className="pr-total-row"><span>Receita</span><b>{money(decFinal.receita)}</b></div>
            {decFinal.insumos > 0 && <div className="pr-total-row"><span>Custo de insumos</span><b style={{ color: 'var(--red)' }}>{money(decFinal.insumos)}</b></div>}
            {decFinal.medicacao > 0 && <div className="pr-total-row"><span>Medicação (sedação e aplicadas)</span><b style={{ color: 'var(--red)' }}>{money(decFinal.medicacao)}</b></div>}
            {decFinal.deslocamento > 0 && <div className="pr-total-row"><span>Deslocamento</span><b style={{ color: 'var(--red)' }}>{money(decFinal.deslocamento)}</b></div>}
            {decFinal.aluguel > 0 && <div className="pr-total-row"><span>Aluguel da clínica parceira</span><b style={{ color: 'var(--red)' }}>{money(decFinal.aluguel)}</b></div>}
            {decFinal.terceiros > 0 && <div className="pr-total-row"><span>Terceiros (prestadores)</span><b style={{ color: 'var(--red)' }}>{money(decFinal.terceiros)}</b></div>}
            <div className="pr-total-row"><span>Resultado antes da taxa</span><b>{money(decFinal.resultadoAntesTaxa)}</b></div>
            {decFinal.taxa > 0 && <div className="pr-total-row"><span>Taxa de maquininha{decFinal.parcelas > 1 ? ' · ' + decFinal.parcelas + 'x' : ''}{decFinal.taxaReal ? '' : ' (prevista)'}</span><b style={{ color: 'var(--red)' }}>{money(decFinal.taxa)}</b></div>}
            <div className="pr-total-row profit"><span>Sobrou</span><b style={{ fontSize: 17 }}>{money(decFinal.sobraLiquida)}</b></div>
          </div>
        </div>
      )}

      {/* Itens do atendimento */}
      <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
        <h3 className="vt-sec-title" style={{ marginBottom: 12 }}>Serviços realizados</h3>
        <table className="pr-dtable">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Tipo</th>
              <th>Descrição</th>
              <th className="num" style={{ width: 130 }}>Valor (R$)</th>
              <th style={{ width: 36 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 10, fontSize: 11.5, fontWeight: 600, background: (FIN_TIPO_COLOR[item.tipo] || '#64748b') + '22', color: FIN_TIPO_COLOR[item.tipo] || '#64748b' }}>
                    {item.tipo}
                  </span>
                </td>
                <td><input value={item.nome} maxLength={80} disabled={jaFinalizado} onChange={(e) => updNome(item.id, e.target.value)} placeholder="Descrição" style={{ width: '100%' }} /></td>
                <td>
                  <input className="num" value={item.valor === null || item.valor === undefined ? '' : item.valor} disabled={jaFinalizado} onChange={(e) => updItem(item.id, e.target.value)} placeholder="0,00" style={{ fontWeight: 700 }} />
                </td>
                <td>{!jaFinalizado && <button className="pr-del-btn" onClick={() => delItem(item.id)}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!jaFinalizado && <button className="pr-addrow" style={{ marginTop: 10 }} onClick={addLine}><VtIcon name="plus" size={14} /> Adicionar item</button>}
        {jaFinalizado && <p className="vt-muted" style={{ fontSize: 12, marginTop: 10 }}>Itens do fechamento — somente leitura. Para alterar, use <b>Reabrir atendimento</b> acima.</p>}
      </div>

      {/* Rodada Deslocamento — custo de deslocamento do atendimento */}
      <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
        <h3 className="vt-sec-title" style={{ marginBottom: 6 }}>Deslocamento</h3>
        <p className="vt-muted" style={{ fontSize: 12.5, margin: '0 0 12px' }}>
          Custo da ida ao atendimento — entra no <b>custo</b> e no lucro, <b>nunca</b> no valor cobrado do cliente.
          Parâmetros do veículo em Configurações › Veículo & Deslocamento ({veiculoCfg.consumoKmL} km/L · R$ {Number(veiculoCfg.precoCombustivel || 0).toFixed(2).replace('.', ',')}/L).
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="pr-field" style={{ flex: '1 1 150px' }}>
            <span>Distância (km, ida e volta)</span>
            <input value={desl.km} disabled={jaFinalizado} onChange={(e) => setDeslK('km', e.target.value)} placeholder="0" inputMode="decimal" />
          </label>
          <label className="pr-field" style={{ flex: '1 1 150px' }}>
            <span>Pedágio (R$)</span>
            <input value={desl.pedagio} disabled={jaFinalizado} onChange={(e) => setDeslK('pedagio', e.target.value)} placeholder="0,00" inputMode="decimal" />
          </label>
          <label className="pr-field" style={{ flex: '1 1 200px' }}>
            <span>Estacionamento deste atendimento (R$)</span>
            <input value={desl.estacionamento} disabled={jaFinalizado} onChange={(e) => setDeslK('estacionamento', e.target.value)} placeholder="0,00" inputMode="decimal" />
          </label>
          <div style={{ flex: '1 1 180px', paddingBottom: 2 }}>
            <span style={{ fontSize: 12, color: 'var(--muted)', display: 'block' }}>Custo de deslocamento</span>
            <b style={{ fontSize: 17, color: custoDesl > 0 ? 'var(--red)' : 'var(--ink)' }}>{money(custoDesl)}</b>
          </div>
        </div>
        <p className="vt-muted" style={{ fontSize: 12, margin: '10px 0 0' }}>
          Estacionamento: preencha só quando <b>não</b> estiver no kit do serviço — a consulta já inclui R$ 17,50 de estacionamento no kit.
        </p>
      </div>

      {/* Totais */}
      <div className="pr-2col" style={{ gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Resumo financeiro</h3>
          <div className="pr-totals">
            <div className="pr-total-row"><span>Total a cobrar</span><b style={{ fontSize: 20, color: 'var(--ink)' }}>{money(totalCobrar)}</b></div>
            {(custo + orcCusto) > 0 && <div className="pr-total-row"><span>Custo de insumos</span><b style={{ color: 'var(--red)' }}>{money(custo + orcCusto)}</b></div>}
            {(sedPrev.custo || 0) > 0 && <div className="pr-total-row"><span>Custo de medicação (sedação)</span><b style={{ color: 'var(--red)' }}>{money(sedPrev.custo)}</b></div>}
            {custoDesl > 0 && <div className="pr-total-row"><span>Custo de deslocamento</span><b style={{ color: 'var(--red)' }}>{money(custoDesl)}</b></div>}
            {aluPrev && <div className="pr-total-row"><span>{aluPrev.nome}</span><b style={{ color: 'var(--red)' }}>{money(aluPrev.valor)}</b></div>}
            {custoCobrar > 0 && <div className="pr-total-row profit"><span>Lucro estimado</span><b>{money(lucroCobrar)}</b></div>}
            {pago && taxaPrev > 0 && <div className="pr-total-row"><span>Taxa de maquininha ({taxaPctPrev}%{ehCredito && parcelas > 1 ? ' · ' + parcelas + 'x' : ''})</span><b style={{ color: 'var(--red)' }}>{money(taxaPrev)}</b></div>}
            {pago && <div className="pr-total-row profit"><span>Sobra líquida estimada</span><b>{money(sobraPrev)}</b></div>}
          </div>
        </div>
        <div className="vt-card vt-sec">
          <h3 className="vt-sec-title">Observações</h3>
          <label className="pr-field">
            <span>Observações (opcional)</span>
            <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: desconto combinado, condição especial…" />
          </label>
          <p className="vt-muted" style={{ fontSize: 12.5, marginTop: 10 }}>A forma de pagamento e a data do recebimento são definidas em <b>Finanças › A Receber</b> ao dar entrada.</p>
        </div>
      </div>

      {/* Rodada 2 (item 5): Pagamento já recebido — sempre visível */}
      <div className="vt-card vt-sec" style={{ marginBottom: 16 }}>
        <h3 className="vt-sec-title" style={{ marginBottom: 10 }}>Pagamento</h3>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600, marginBottom: pago ? 12 : 0 }}>
          <input type="checkbox" checked={pago} disabled={jaFinalizado} onChange={(e) => setPago(e.target.checked)} />
          Pagamento já recebido
          <span className="vt-muted" style={{ fontWeight: 400, fontSize: 12.5 }}>(marcado: lança como Pago; desmarcado: Pendente em Finanças › A Receber)</span>
        </label>
        {pago && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <label className="pr-field" style={{ flex: '1 1 200px' }}>
              <span>Forma de pagamento</span>
              <select value={formaPag} onChange={(e) => setFormaPag(e.target.value)} style={{ width: '100%' }}>
                {FORMAS_PAG.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
            {ehCredito && (
              <label className="pr-field" style={{ flex: '1 1 130px' }}>
                <span>Parcelas</span>
                <select value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} style={{ width: '100%' }}>
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n}x{(window.vtPayFee && window.vtPayFee(n > 1 ? 'credito_parc' : 'credito', n)) ? ' · taxa ' + window.vtPayFee(n > 1 ? 'credito_parc' : 'credito', n) + '%' : ''}</option>)}
                </select>
              </label>
            )}
            <label className="pr-field" style={{ flex: '1 1 160px' }}>
              <span>Data do recebimento</span>
              <input value={dataPag} onChange={(e) => setDataPag(window.maskDate ? window.maskDate(e.target.value) : e.target.value)} placeholder="DD/MM/AAAA" />
            </label>
          </div>
        )}
        {pago && taxaPrev > 0 && (
          <p className="vt-muted" style={{ fontSize: 12.5, marginTop: 10 }}>Taxa de maquininha de <b>{money(taxaPrev)}</b> ({taxaPctPrev}%{ehCredito && parcelas > 1 ? ' em ' + parcelas + 'x' : ''}) — lançada como custo no fechamento, nunca embutida no valor. <b>Sobra líquida estimada: {money(sobraPrev)}</b></p>
        )}
      </div>

      {/* Orçamento aprovado — aviso */}
      {orcAprovado && (
        <div className="vt-ai-note" style={{ marginBottom: 16, background: '#fef3c7', borderColor: '#fbbf24' }}>
          <VtIcon name="dollar" size={15} /> Orçamento aprovado de {money(orcTotal)} será somado ao total e cobrado neste fechamento (1 lançamento pendente).
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button className="vt-btn-primary" style={{ background: 'var(--green)', fontSize: 15, padding: '10px 24px' }} onClick={confirmar} disabled={jaFinalizado}>
          <VtIcon name="check" size={17} /> {jaFinalizado ? 'Atendimento já finalizado' : (pago ? 'Confirmar, lançar como pago' : 'Confirmar e enviar para Finanças')}
        </button>
        <span className="vt-muted" style={{ fontSize: 13 }}>{pago ? 'O atendimento será finalizado e o valor lançado em Finanças como pago.' : 'O atendimento será finalizado e o valor enviado para Finanças › A Receber, pendente de pagamento.'}</span>
      </div>
    </div>
  );
}

/* ---------- Modal WhatsApp Templates ---------- */
function WaTemplatesModal({ at, patient, vaccines, onClose }) {
  const cfg = window.vtIntegCfg ? window.vtIntegCfg() : {};
  const fill = window.vtFillTemplate || ((t, v) => t);
  const vars = {
    tutor: patient.owner || '',
    paciente: patient.name || '',
    especie: patient.species || '',
    data: at.date || '',
    hora: at.time || '',
    vet: (at.vet || '').replace('M.V. ', ''),
    diag: (at.diag && at.diag.principal) || '',
    retorno: (at.final && at.final.retorno) || '',
    vacina: (vaccines && vaccines[0] && vaccines[0].tipo) || '',
  };
  const nextVac = vaccines && vaccines.find((v) => v.proxima);
  const templates = [
    { id: 'confirm', label: '📅 Confirmação de Consulta', body: cfg.waTplConfirm || 'Olá {tutor}! Confirmando a consulta de {paciente} em {data} às {hora}. Qualquer dúvida estamos à disposição. 🐾' },
    { id: 'pos', label: '✅ Pós-consulta / Resumo', body: cfg.waTplPos || 'Olá {tutor}! Obrigado pela visita de {paciente}. {diag ? "Diagnóstico: " + diag + ". " : ""}Qualquer dúvida não hesite em entrar em contato. 🐾' },
    { id: 'vac', label: '💉 Vacina — lembrete de retorno', body: nextVac ? 'Olá {tutor}! O retorno de {paciente} para a vacina {vacina} está previsto para ' + (nextVac.proxima || '{retorno}').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') + '. Agende com antecedência! 🐾' : 'Olá {tutor}! Lembre-se de agendar a próxima vacina de {paciente}. 🐾' },
    { id: 'cir', label: '🩺 Pós-cirúrgico', body: 'Olá {tutor}! Passando para saber como {paciente} está se recuperando. Lembre-se dos cuidados: repouso, não molhar a incisão, e retorno em {retorno}. Qualquer sinal de alerta, entre em contato imediatamente. 🐾' },
  ];
  const [sel, setSel] = pUse(templates[0].id);
  const [msg, setMsg] = pUse(() => fill(templates[0].body, vars));
  const phone = patient.whats || patient.phone || '';
  const selectTpl = (tpl) => { setSel(tpl.id); setMsg(fill(tpl.body, vars)); };
  const send = () => {
    if (!phone) { window.vtToast('Responsável sem número cadastrado.', 'err'); return; }
    const link = window.vtWaLink ? window.vtWaLink(phone, msg) : ('https://wa.me/?text=' + encodeURIComponent(msg));
    window.open(link, '_blank', 'noopener');
    onClose();
  };
  return (
    <div className="vt-modal-overlay" onClick={onClose}>
      <div className="vt-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="vt-modal-head"><h3>💬 Mensagem ao Responsável via WhatsApp</h3><button className="vt-modal-x" onClick={onClose}>✕</button></div>
        <div style={{ padding: '0 20px 20px' }}>
          <p style={{ marginBottom: 12, color: 'var(--muted)', fontSize: 13 }}>Responsável: <b>{patient.owner || '—'}</b> · Fone: <b>{phone || 'não cadastrado'}</b></p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            {templates.map((t) => (
              <button key={t.id} className={sel === t.id ? 'vt-btn-primary' : 'vt-btn-ghost'} style={{ fontSize: 12.5, padding: '5px 12px' }} onClick={() => selectTpl(t)}>{t.label}</button>
            ))}
          </div>
          <label className="pr-field" style={{ marginBottom: 14 }}>
            <span>Mensagem</span>
            <textarea rows={5} style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', fontSize: 13, padding: 10, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)' }} value={msg} onChange={(e) => setMsg(e.target.value)} />
          </label>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
            <button className="vt-btn-primary" style={{ background: '#25D366', borderColor: '#25D366' }} onClick={send}>Abrir WhatsApp</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Shell do prontuário ---------- */
function Prontuario({ patient, atendimento, weights, vaccines, onBack, onCommit, onAddWeight, onSaveVaccines, onFinalizar, onOpenOdonto, backLabel, onOpenPatient }) {
  const [at, setAt] = pUse(() => prEnsure(atendimento, patient));
  const [tab, setTab] = pUse('resumo');
  const [procSub, setProcSub] = pUse(null); // sub-seleção dentro de Procedimentos
  const [cirSub, setCirSub] = pUse(null);   // sub-seleção dentro de Cirurgias/Internações
  const [pesoModal, setPesoModal] = pUse(false);
  const [odontoModal, setOdontoModal] = pUse(false);
  const [waModal, setWaModal] = pUse(false);
  const [saving, setSaving] = pUse(false);
  const first = pRef(true);
  const tabRef = pRef(null);

  // autosave (debounced)
  pEff(() => {
    if (first.current) { first.current = false; return; }
    setSaving(true);
    const t = setTimeout(() => { onCommit(at); setSaving(false); }, 650);
    return () => clearTimeout(t);
  }, [at]);

  const patch = (obj) => setAt((p) => ({ ...p, ...obj }));
  // Rodada Refinos (item 1): peso editado no cabeçalho — atualiza o
  // peso DESTE atendimento (patch/autosave) e o da ficha do paciente,
  // com lançamento no histórico de sinais vitais (data/hora/autor).
  const handleEditPeso = (novoPeso) => {
    patch({ weight: novoPeso });
    if (prSalvarPesoPaciente(patient.id, at.id, novoPeso)) window.vtToast('Peso atualizado na ficha do paciente.', 'ok');
  };
  // Vacinas: vaccines[patientId] continua sendo a fonte; espelha em
  // at.vacinas SÓ os tipos aplicados NESTE atendimento (o alerta de
  // vencimento do Dashboard lê a.vacinas — auditoria §2). O patch entra
  // no autosave e chega ao store via onCommit.
  const handleSaveVaccines = (list) => {
    if (onSaveVaccines) onSaveVaccines(list);
    const desteAt = (list || []).filter((v) => v.atId === at.id)
      .map((v) => ({ id: v.id, tipo: v.tipo, tipoCustom: v.tipoCustom, aplicacao: v.aplicacao, proxima: v.proxima, vet: v.vet, atId: v.atId }));
    patch({ vacinas: desteAt });
  };
  const group = (g) => (k, v) => setAt((p) => ({ ...p, [g]: { ...p[g], [k]: v } }));
  const go = (t) => { setTab(t); setProcSub(null); setCirSub(null); if (tabRef.current) tabRef.current.scrollTop = 0; };

  // histórico do paciente (eventos derivados)
  const history = pMemo(() => buildHistory(patient, weights), [patient.id, weights, at.id]);

  const action = (id) => {
    // Rodada Documentos (Partes 2 e 3): 'pdf' gera o DOCUMENTO do
    // prontuário do paciente (vt-docs.jsx) — antes era só um toast,
    // sem arquivo nenhum. Os ramos 'salvar' (redundante com o
    // autosave) e 'imprimir' saíram junto com os botões do cabeçalho.
    if (id === 'pdf') {
      if (window.vtGerarProntuarioPDF) window.vtGerarProntuarioPDF(patient, history);
      else window.vtToast('Gerador de PDF do prontuário indisponível.', 'err');
    }
    else if (id === 'whats') setWaModal(true);
    else if (id === 'finalizar') { go('final'); }
    else if (id === 'faturar') {
      const r = window.vtFaturarAtendimento(at, patient);
      if (r.duplicado) { window.vtToast('Este atendimento já foi finalizado/faturado — nada foi lançado novamente.', 'err'); return; }
      if (!r.nReceitas && !r.baixados.length) { window.vtToast('Nada a faturar — registre procedimentos, vendas ou medicamentos.', 'err'); return; }
      onCommit(r.at || { ...at, faturado: true });
      window.vtToast(`Faturado: receita ${window.PR.money(r.receita)} · custo ${window.PR.money(r.custo)} · lucro ${window.PR.money(r.lucro)}${r.baixados.length ? ' · estoque baixado' : ''}.`, 'ok');
    }
  };

  // contadores p/ badges nos cards de fluxo
  const counts = {
    consulta: 0,
    'odonto-flow': 0,
    procedimentos: (vaccines || []).length + (at.medicamentos || []).length + (at.procedimentos || []).length,
    exames: (at.exames || []).length,
    prescricao: (at.prescricoes || []).length,
    orcamento: (at.orcamento && at.orcamento.items ? at.orcamento.items.length : 0),
    cirurgias: (at.cirurgias || []).length + (at.internacoes || []).length,
    atestados: (at.documentos || []).length,
    anexos: (at.anexos || []).length,
  };
  const doneTabs = {
    consulta: !!(at.motivo || at.queixa),
    exame: Object.values(at.exame || {}).some(Boolean) || !!at.exameObs,
    diag: !!(at.diag && at.diag.principal),
  };

  return (
    <div className="pr">
      <div className="pr-top">
        <PrHeader at={at} patient={patient} saving={saving} onBack={onBack} onAction={action} go={go} tab={tab} backLabel={backLabel} onEditPeso={handleEditPeso} onOpenFicha={onOpenPatient ? () => { onCommit(at); onOpenPatient(patient.id); } : null} />
        {/* módulos do atendimento: pílulas compactas no cabeçalho fixo
            (Visão Geral/Histórico clínico ficam na linha de ações do PrHeader) */}
        <div className="pr-modbar">
          {PR_FLOW_CARDS.map(({ id, label, icon, color, bg, external }) => {
            const cnt = counts[id] || 0;
            const done = doneTabs[id];
            const handleClick = external
              ? () => { onCommit(at); if (onOpenOdonto) onOpenOdonto(); else window.vtToast('Odontograma disponível no menu lateral.', 'ok'); }
              : () => go(id);
            return (
              <button key={id} className={`pr-mpill${tab === id ? ' active' : ''}${external ? ' pr-mpill-ext' : ''}`}
                style={{ '--fc': color, '--fb': bg }} onClick={handleClick}>
                <span className="pr-mpill-ic"><VtIcon name={icon} size={15} /></span>
                <span className="pr-mpill-lbl">{label}</span>
                {cnt > 0 && <span className="pr-mpill-badge">{cnt}</span>}
                {!cnt && done && <span className="pr-mpill-ok" />}
                {external && <span className="pr-mpill-ext-badge">↗</span>}
              </button>
            );
          })}
          <button className={`pr-mpill pr-mpill-final${tab === 'final' ? ' active' : ''}`} onClick={() => go('final')}>
            <span className="pr-mpill-ic"><VtIcon name="check" size={15} /></span>
            <span className="pr-mpill-lbl">Finalizar Atendimento</span>
          </button>
        </div>
      </div>
      <div className="pr-body" ref={tabRef}>
        {tab === 'resumo' && <PrResumo at={at} patient={patient} history={history} weights={weights} go={go} vaccines={vaccines} />}
        {tab === 'historico' && <PrHistorico history={history} />}
        {tab === 'peso' && <PesoTab p={patient} weights={weights} onAdd={onAddWeight} onNew={() => setPesoModal(true)} />}
        {tab === 'consulta' && (
          <div className="pr-consulta-stack">
            <PrConsulta
              at={at} patch={patch} go={go} integrated
              setAnamnese={group('anamnese')}
              setExame={group('exame')}
              setSistemas={group('sistemas')}
              setDiag={group('diag')}
              patient={patient}
              onPickOdonto={(nextAt) => { onCommit(nextAt); if (onOpenOdonto) onOpenOdonto(); else window.vtToast('Odontograma disponível no menu lateral.', 'ok'); }}
            />
          </div>
        )}
        {tab === 'procedimentos' && !procSub && (
          <div>
            <div className="pr-sec-head"><div><h2 className="pr-h">Procedimentos e Medicações</h2><p className="pr-h-sub">Selecione o tipo de procedimento realizado durante a consulta</p></div></div>
            <div className="pr-proc-subcards">
              {PR_PROC_SUBS.map(({ id, label, icon, color, bg, desc }) => (
                <button key={id} className="pr-proc-subcard" style={{ '--fc': color, '--fb': bg }} onClick={() => setProcSub(id)}>
                  <span className="pr-proc-subcard-ic"><VtIcon name={icon} size={28} /></span>
                  <span className="pr-proc-subcard-label">{label}</span>
                  <span className="pr-proc-subcard-desc">{desc}</span>
                  {id === 'vacina' && (vaccines || []).length > 0 && <span className="pr-fcard-badge">{(vaccines || []).length}</span>}
                  {id === 'medicamentos' && (at.medicamentos || []).length > 0 && <span className="pr-fcard-badge">{(at.medicamentos || []).length}</span>}
                  {id === 'proc-outros' && (at.procedimentos || []).length > 0 && <span className="pr-fcard-badge">{(at.procedimentos || []).length}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        {tab === 'procedimentos' && procSub && (
          <div>
            <button className="pr-proc-back" onClick={() => setProcSub(null)}>← Voltar para Procedimentos</button>
            {procSub === 'vacina'       && <VacinaTab p={patient} vaccines={vaccines || []} onSave={handleSaveVaccines} vet={at.vet} atId={at.id} />}
            {procSub === 'medicamentos' && <PrMedicamentos at={at} patch={patch} />}
            {procSub === 'proc-outros'  && <PrProcedimentos at={at} patch={patch} />}
          </div>
        )}
        {tab === 'prescricao' && <PrPrescricoes at={at} patch={patch} patient={patient} />}
        {tab === 'exames' && <PrExames at={at} patch={patch} patient={patient} />}
        {tab === 'agendamento' && <PrAgendamento at={at} patch={patch} />}
        {tab === 'retornos' && <PrRetornos at={at} patch={patch} />}
        {tab === 'anestesia' && (window.FichaAnestesica
          ? <window.FichaAnestesica atendimentoId={at.id} patientId={patient && patient.id} patient={patient}
              initial={at.anestesia || null} onSave={(ficha) => patch({ anestesia: ficha })} />
          : <p style={{padding:20,color:'var(--muted)'}}>Módulo de anestesia não carregado.</p>
        )}
        {tab === 'atestados' && <PrAtestados at={at} patch={patch} patient={patient} />}
        {tab === 'cirurgias' && !cirSub && (
          <div>
            <div className="pr-sec-head"><div><h2 className="pr-h">Cirurgias e Internações</h2><p className="pr-h-sub">Selecione o tipo de registro</p></div></div>
            <div className="pr-proc-subcards">
              {PR_CIR_SUBS.map(({ id, label, icon, color, bg, desc }) => {
                const cnt = id === 'cirurgia' ? (at.cirurgias || []).length : (at.internacoes || []).length;
                return (
                  <button key={id} className="pr-proc-subcard" style={{ '--fc': color, '--fb': bg }} onClick={() => setCirSub(id)}>
                    <span className="pr-proc-subcard-ic"><VtIcon name={icon} size={28} /></span>
                    <span className="pr-proc-subcard-label">{label}</span>
                    <span className="pr-proc-subcard-desc">{desc}</span>
                    {cnt > 0 && <span className="pr-fcard-badge">{cnt}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {tab === 'cirurgias' && cirSub && (
          <div>
            <button className="pr-proc-back" onClick={() => setCirSub(null)}>← Voltar para Cirurgias e Internações</button>
            {cirSub === 'cirurgia'   && <PrCirurgias at={at} patch={patch} />}
            {cirSub === 'internacao' && <PrInternacoes at={at} patch={patch} />}
          </div>
        )}
        {tab === 'internacoes' && <PrInternacoes at={at} patch={patch} />}
        {tab === 'anexos' && <PrAnexos at={at} patch={patch} />}
        {tab === 'orcamento' && <PrOrcamento at={at} patch={patch} patient={patient} />}
        {tab === 'vendas' && <PrVendas at={at} patch={patch} />}
        {tab === 'final' && <PrFinalizar key={'fin-' + (at.procedimentos||[]).length + '-' + (at.medicamentos||[]).length + '-' + (vaccines||[]).length + '-' + (at.cirurgias||[]).length + '-' + (at.exames||[]).length + '-' + (at.fechamento ? 'F' : 'A')} at={at} patch={patch} patient={patient} vaccines={vaccines} onFinalizar={onFinalizar} onCommit={onCommit} />}
      </div>
      {pesoModal && <PesoModal p={patient} scale={window.VtScores.scaleFor(patient.species)} onClose={() => setPesoModal(false)} onSave={(w) => { onAddWeight(w); setPesoModal(false); }} />}
      {waModal && <WaTemplatesModal at={at} patient={patient} vaccines={vaccines} onClose={() => setWaModal(false)} />}
    </div>
  );
}

/* Rodada 3 (item 3): mesma regra da rodada 2 (ClientesModule) para o
   "Total gasto pelo tutor" do Resumo — portada com nomes locais.
   prAtFinalizado: tem fechamento OU status finalizado/concluído.
   prAtValorTotal: fechamento.total → soma de a.itens (valor ??
   valorUnit) → a.value → valorTotal/total + procedimentos.
   Parse pelo núcleo único (vtFlow.parseMoney) quando carregado;
   fallback window.PR.parseMoney, como nas demais telas deste arquivo. */
const prPM = (v) => (window.vtFlow && window.vtFlow.parseMoney) ? window.vtFlow.parseMoney(v) : window.PR.parseMoney(v);
function prAtFinalizado(a) {
  if (!a) return false;
  if (a.fechamento) return true;
  const st = String(a.status || '').toLowerCase();
  return st === 'finalizado' || st === 'concluido' || st === 'concluído';
}
function prAtValorTotal(a) {
  if (!a) return 0;
  const somaItens = () => Array.isArray(a.itens) ? a.itens.reduce((s, it) => s + prPM(it && (it.valor !== null && it.valor !== undefined ? it.valor : it.valorUnit)), 0) : 0;
  if (a.fechamento && a.fechamento.total !== null && a.fechamento.total !== undefined && a.fechamento.total !== '') {
    const ft = prPM(a.fechamento.total);
    if (ft > 0) return ft;
    /* Rodada Atendimento & Prontuário (p36, Parte D): fechamento com
       total 0, SEM nenhum lançamento gerado e com itens precificados
       é a assinatura do vazamento de desconto corrigido na p32 (o
       fechamento do Flock: total 0, desconto 380, itens somando 380 —
       a consulta existiu e foi paga, mas o histórico mostrava R$ 0).
       Nesse caso, e SÓ nele, o valor do atendimento é a soma dos
       itens. Fechamento gratuito de verdade (itens zerados) segue 0. */
    const si = somaItens();
    if (si > 0 && !(Array.isArray(a.fechamento.lancamentoIds) && a.fechamento.lancamentoIds.length)) return si;
    return ft;
  }
  if (Array.isArray(a.itens) && a.itens.length) return somaItens();
  if (a.value !== null && a.value !== undefined && a.value !== '') return prPM(a.value);
  const base = prPM(a.valorTotal !== null && a.valorTotal !== undefined ? a.valorTotal : a.total);
  const procs = (a.procedimentos || []).reduce((s, p) => s + prPM(p && p.valor), 0);
  return base + procs;
}

/* Rodada Atendimento & Prontuário (p36, Parte D): consulta com
   CONTEÚDO registrado — é o critério para a consulta salva (mesmo
   sem finalizar) gerar o seu registro próprio no histórico do
   paciente. Rodada Consulta — Trava Definitiva (p37): o critério do
   HISTÓRICO é deliberadamente MAIS LARGO que o da trava da consulta.
   Para a trava vale o predicado auditado (window.vtConsultaIniciada,
   de vt-atendimentos.jsx, carregado antes deste arquivo) — conteúdo
   da ficha, e só. Para o histórico, o pedido de exame lançado na
   visita também é registro dela (o relatório abaixo lista os exames
   pedidos), então exames/examesComp presentes bastam aqui — sem
   travar modelo nenhum. Fallback mínimo se o predicado faltar. */
function prAtTemConsulta(a) {
  if (!a) return false;
  if ((a.exames || []).length || (a.examesComp || []).length) return true;
  if (window.vtConsultaIniciada) return window.vtConsultaIniciada(a);
  return !!((a.queixa && String(a.queixa).trim()) || (a.diag && a.diag.principal) || (a.fichaOdonto && Object.keys(a.fichaOdonto).length));
}

/* Rodada Ficha Completa (Parte C): tipo de consulta RESOLVIDO —
   at.type guarda o rótulo do modelo/especialidade ("Odontologia");
   o tipo que o cliente conhece é o do cadastro de tipos de consulta
   (data.consultTypes), casado por at.consultModel. Fonte única do
   rótulo: ficha do paciente, histórico e relatório leem daqui. */
function prTipoConsulta(at, consultTypes) {
  if (!at) return '';
  const cts = consultTypes || [];
  if (at.consultModel) {
    const ct = cts.find((c) => c && c.model === at.consultModel);
    if (ct && ct.label) return ct.label;
  }
  if (at.consultTypeId) {
    const ct2 = cts.find((c) => c && c.id === at.consultTypeId);
    if (ct2 && ct2.label) return ct2.label;
  }
  return at.type || 'Consulta';
}
window.vtTipoConsulta = prTipoConsulta;

/* Rodada Ficha Completa (Parte C): RELATÓRIO DA CONSULTA — texto
   legível composto SOMENTE do que foi registrado no prontuário
   (anamnese do modelo + anamnese da ficha odontológica da p11,
   exame físico oral, diagnóstico, conduta/plano, exames, retorno).
   Função pura: o Histórico clínico exibe, o PDF do prontuário
   inclui e a Visão Geral de um atendimento novo lista os
   relatórios anteriores — uma composição só, sem sistema paralelo. */
function prRelatorioConsulta(at, patient, consultTypes) {
  if (!at) return '';
  const txt = (v) => { if (v == null) return ''; if (typeof v === 'object') return String(v.v || v.texto || v.valor || '').trim(); return String(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); };
  const L = [];
  const tipo = prTipoConsulta(at, consultTypes);
  L.push(tipo + (at.date ? ' — ' + at.date : '') + (at.time ? ' às ' + at.time : ''));
  if (at.vet) L.push('Veterinário(a): ' + String(at.vet).replace('M.V. ', ''));
  if (patient && patient.name) L.push('Paciente: ' + patient.name + (patient.owner ? ' · Responsável: ' + patient.owner : ''));
  const sec = (titulo, linhas) => { const ls = (linhas || []).filter(Boolean); if (ls.length) { L.push(''); L.push(titulo); ls.forEach((x) => L.push('• ' + x)); } };
  // Anamnese
  const anam = [];
  if (txt(at.queixa)) anam.push('Queixa principal: ' + txt(at.queixa));
  if (txt(at.motivo) && txt(at.motivo) !== txt(at.queixa)) anam.push('Motivo: ' + txt(at.motivo));
  if (txt(at.anamneseGeral)) anam.push(txt(at.anamneseGeral));
  const labelsAnam = {};
  ((window.PR && window.PR.anamnese) || []).forEach((q) => { labelsAnam[q.k] = q.q; });
  Object.keys(at.anamnese || {}).forEach((k) => { const t = txt((at.anamnese || {})[k]); if (t) anam.push((labelsAnam[k] || k) + ': ' + t); });
  const F = at.fichaOdonto || {};
  if (txt(F.histDental)) anam.push('Histórico dental: ' + txt(F.histDental));
  if (txt(F.histAnestesico)) anam.push('Histórico anestésico: ' + txt(F.histAnestesico));
  if (txt(F.comorbidades)) anam.push('Comorbidades: ' + txt(F.comorbidades));
  if (F.medicacoesSN === 'sim') anam.push('Medicações em uso: ' + (txt(at.medicacoesUso) || 'sim'));
  else if (F.medicacoesSN === 'nao') anam.push('Medicações em uso: não');
  if ((F.alimTipos || []).length) anam.push('Alimentação: ' + F.alimTipos.join(', ') + (txt(F.alimFrequencia) ? ' · ' + txt(F.alimFrequencia) : ''));
  else if (txt(F.alimFrequencia)) anam.push('Alimentação — frequência: ' + txt(F.alimFrequencia));
  if (txt(F.escovacao)) anam.push('Escovação: ' + txt(F.escovacao));
  if (txt(F.ossosPetiscos)) anam.push('Ossos/petiscos: ' + txt(F.ossosPetiscos));
  sec('Anamnese', anam);
  // Rodada Atendimento & Prontuário (p36, Parte D): exame físico
  // GERAL (a grade de parâmetros do atendimento — temperatura, FC,
  // FR, peso, ECC...) e a revisão por SISTEMAS. Sem isto, o relatório
  // de uma consulta de Clínica Geral saía sem a seção de exame: só o
  // exame oral da ficha odontológica era composto.
  const exLabelsG = {};
  ((window.PR && window.PR.examParams) || []).forEach((q) => { exLabelsG[q.k] = q.l + (q.u ? ' (' + q.u + ')' : ''); });
  const exameGeral = [];
  Object.keys(at.exame || {}).forEach((k) => { const t = txt((at.exame || {})[k]); if (t) exameGeral.push((exLabelsG[k] || k) + ': ' + t); });
  if (txt(at.exameObs)) exameGeral.push('Observações do exame: ' + txt(at.exameObs));
  sec('Exame físico', exameGeral);
  const sist = [];
  Object.keys(at.sistemas || {}).forEach((k) => {
    const v = (at.sistemas || {})[k];
    if (!v) return;
    if (typeof v === 'object') { const partes = [txt(v.s), txt(v.obs)].filter(Boolean); if (partes.length) sist.push(k + ': ' + partes.join(' — ')); }
    else if (txt(v)) sist.push(k + ': ' + txt(v));
  });
  sec('Sistemas', sist);
  // Exame físico oral (ficha odontológica)
  const FE = F.exame || {};
  const exLabels = { labios: 'Lábios', saliva: 'Saliva', mucosas: 'Mucosas', oclusao: 'Oclusão', linfonodo: 'Linfonodos', halito: 'Hálito', lingua: 'Língua', palato: 'Palato', gengiva: 'Gengiva' };
  const exame = [];
  Object.keys(FE).forEach((k) => {
    const v = FE[k];
    if (v === true) exame.push(exLabels[k] || k);
    else if (typeof v === 'string' && v.trim()) exame.push((exLabels[k] || k) + ': ' + v.trim());
  });
  if (txt(FE.oclusaoOutras)) exame.push('Oclusão — outras: ' + txt(FE.oclusaoOutras));
  sec('Exame físico oral', exame);
  // Diagnóstico
  const diag = [];
  const dPrincipal = txt(at.diag && at.diag.principal) || txt(F.parecer) || txt(at.diagPresuntivo);
  if (dPrincipal) diag.push(dPrincipal);
  const dDif = txt(at.diag && at.diag.diferencial) || txt(at.diagDiferenciais);
  if (dDif) diag.push('Diferenciais: ' + dDif);
  if (txt(at.diag && at.diag.obs)) diag.push(txt(at.diag && at.diag.obs));
  sec('Diagnóstico', diag);
  // Conduta / plano
  const plano = [];
  const pMain = txt(at.tratamento) || txt(at.conduta) || txt(F.tratamentoRecomendado) || txt(at.odonto && at.odonto.plano);
  if (pMain) plano.push(pMain);
  if (txt(F.medicacaoPreOp)) plano.push('Medicação pré-operatória: ' + txt(F.medicacaoPreOp));
  if (txt(at.proximosPassos)) plano.push('Próximos passos: ' + txt(at.proximosPassos));
  if (txt(at.prognostico)) plano.push('Prognóstico: ' + txt(at.prognostico));
  sec('Conduta / plano', plano);
  // Exames solicitados
  const exs = (at.exames || []).map((e) => (typeof e === 'string' ? e : (e && e.nome))).filter(Boolean);
  if (exs.length) sec('Exames solicitados', [exs.join(', ')]);
  /* Rodada Atendimento & Prontuário (p36, Parte D): o retorno mora
     em at.final.retorno (aba Finalizar) ou em retornoData/
     retornoTipo/retornoHora — at.retorno, lido antes, não é campo
     do atendimento e a seção nunca aparecia no relatório. */
  const ret = [];
  if (txt(at.final && at.final.retorno)) ret.push('Retorno previsto para ' + txt(at.final.retorno));
  if (txt(at.retornoData)) ret.push('Retorno' + (txt(at.retornoTipo) ? ' (' + txt(at.retornoTipo) + ')' : '') + ': ' + txt(at.retornoData) + (txt(at.retornoHora) ? ' às ' + txt(at.retornoHora) : ''));
  if (txt(at.retorno)) ret.push(txt(at.retorno));
  sec('Retorno', ret);
  /* Rodada Atendimento & Prontuário (p36, Parte D): os VALORES do
     atendimento no próprio registro — total pela regra única
     (prAtValorTotal) e, havendo fechamento, a forma e o estado do
     pagamento. */
  const vals = [];
  const vt36 = prAtValorTotal(at);
  if (vt36 > 0) vals.push('Valor total: ' + (window.PR ? window.PR.money(vt36) : vt36));
  if (at.fechamento) vals.push(at.fechamento.pago ? 'Pagamento: recebido' + (at.fechamento.forma ? ' (' + at.fechamento.forma + ')' : '') + (at.fechamento.parcelas > 1 ? ' em ' + at.fechamento.parcelas + 'x' : '') : 'Pagamento: pendente');
  sec('Valores', vals);
  return L.join('\n');
}
window.vtRelatorioConsulta = prRelatorioConsulta;

/* Constrói eventos de histórico a partir dos atendimentos + pesagens do paciente */
function buildHistory(patient, weights) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const ats = (d.atendimentos || []).filter((a) => a.patientId === patient.id);
  const catOf = (t) => {
    t = (t || '').toLowerCase();
    if (t.includes('cirurg')) return 'Cirurgias';
    if (t.includes('exod') || t.includes('extra')) return 'Cirurgias';
    if (t.includes('vacin')) return 'Vacinas';
    if (t.includes('exame') || t.includes('avali')) return 'Exames';
    if (t.includes('profilax') || t.includes('proced')) return 'Procedimentos';
    return 'Consultas';
  };
  const events = ats.map((a) => ({
    date: a.date, title: a.type, desc: a.procedure || a.type, vet: (a.vet || '').replace('M.V. ', ''),
    color: a.vetColor || '#14a8a0', value: a.value, notes: a.notes, cat: catOf(a.type),
    // Rodada 3 (item 3): campos aditivos — o Resumo soma no "Total gasto
    // pelo tutor" SOMENTE atendimentos finalizados, pelo valor total da
    // regra (prAtValorTotal), nunca o a.value cru de um em andamento.
    // Os demais consumidores do histórico ignoram estes campos.
    isAtendimento: true, finalizado: prAtFinalizado(a), valorTotal: prAtValorTotal(a),
    // Rodada Ficha Completa (Parte C): tipo resolvido (rótulo do tipo
    // de consulta cadastrado) e o RELATÓRIO da consulta composto do
    // prontuário — o Histórico clínico mostra o texto, o PDF inclui.
    atId: a.id, tipoResolvido: prTipoConsulta(a, d.consultTypes),
    /* Rodada Atendimento & Prontuário (p36, Parte D): o relatório NÃO
       é mais só de atendimento finalizado. Regra do Gabriel: tudo que
       foi feito em consulta gera um registro próprio e conferível no
       histórico — consulta SALVA (autosave) com conteúdo, mesmo sem
       finalizar (ex.: quando a finalização falhou), também compõe o
       relatório, marcada como em andamento. Atendimento agendado e
       vazio segue sem relatório. */
    relatorio: (prAtFinalizado(a) || prAtTemConsulta(a)) ? prRelatorioConsulta(a, patient, d.consultTypes) : '',
    consultaEmAndamento: !prAtFinalizado(a) && prAtTemConsulta(a),
    // Rodada Consulta Odonto (p33): a imagem do odontograma ESTÁTICO
    // anotado na consulta odontológica viaja FORA do texto do
    // relatório (que é texto puro escapado nos dois consumidores) —
    // campo próprio do evento, renderizado como <img> no Histórico
    // clínico, no card Consultas anteriores e no PDF do prontuário.
    odontoChartImg: (a.fichaOdonto && a.fichaOdonto.chartImg) || '',
  }));
  /* Rodada Ficha Limpa: os eventos de pesagem nascem da SÉRIE
     UNIFICADA de pesagens (window.vtPesoSerie — vitals + weights[] +
     exame físico/atendimentos, deduplicada), não só da lista
     `weights` recebida: pesagem lançada pelo cabeçalho ou pelo
     VitalsRef (patient.vitals) também vira evento, e o ponto
     sintético 'Registro inicial' do weightsFor (peso do cadastro,
     com data emprestada) NÃO vira evento. Fallback sem o helper:
     a lista recebida, sem o sintético, como antes. */
  const pAtual = ((d.patients || []).find((x) => x.id === patient.id)) || patient;
  const seriePeso = window.vtPesoSerie ? window.vtPesoSerie(pAtual, d) : null;
  if (seriePeso && seriePeso.length) {
    seriePeso.forEach((pt) => events.push({
      date: pt.date, title: 'Pesagem', desc: pt.kgTxt + (pt.score ? ` · ECC ${pt.score}/9` : ''), cat: 'Pesagens', color: '#1fa971',
      notes: [pt.autor ? ('por ' + pt.autor) : null, pt.obs || null].filter(Boolean).join(' · ') || undefined,
    }));
  } else {
    (weights || []).filter((w) => w && w.obs !== 'Registro inicial').forEach((w) => events.push({
      date: w.date, title: 'Pesagem', desc: `${w.weight} · ECC ${w.score}/9`, cat: 'Pesagens', color: '#1fa971',
      notes: w.obs,
    }));
  }
  /* Rodada 2 (itens 3 e 4): exames, vacinas e procedimentos registrados
     DENTRO dos atendimentos viram eventos próprios do histórico. Antes só
     o tipo do atendimento era categorizado, então o exame/vacina de uma
     consulta clínica nunca aparecia no Histórico clínico nem nos tiles
     "Último exame/vacina/procedimento" do Resumo. Sem `value` de propósito:
     o valor já está no evento do atendimento e o Resumo soma os valores
     do histórico — contar de novo inflaria o "Total gasto pelo tutor". */
  const seenVac = {};
  const pushVac = (v, atDate) => {
    if (!v || typeof v !== 'object') return;
    const nome = v.tipo || v.nome || 'Vacina';
    const dt = v.aplicacao || v.data || atDate;
    const key = nome + '|' + dt;
    if (seenVac[key]) return; seenVac[key] = 1;
    events.push({
      date: dt, title: 'Vacina — ' + nome, desc: nome, vet: (v.vet || '').replace('M.V. ', ''),
      color: '#7c3aed',
      // Rodada Vacinação: o evento do histórico (filtro Vacinas)
      // mostra também lote e a etiqueta anexada ao registro.
      notes: [v.proxima ? ('Próxima dose: ' + v.proxima) : null, v.lote ? ('Lote ' + v.lote) : null, v.foto ? 'Etiqueta anexada' : null].filter(Boolean).join(' · ') || undefined,
      cat: 'Vacinas',
    });
  };
  ats.forEach((a) => {
    (a.exames || []).forEach((e) => {
      if (e && typeof e === 'object') {
        events.push({
          date: e.data || a.date, title: 'Exame — ' + (e.nome || 'Exame'), desc: e.nome || 'Exame',
          vet: (a.vet || '').replace('M.V. ', ''), color: '#059669',
          notes: e.resultado ? ('Resultado: ' + e.resultado) : (e.status === 'solicitado' ? 'Solicitado' : undefined),
          cat: 'Exames',
        });
      } else if (e) {
        events.push({ date: a.date, title: 'Exame — ' + String(e), desc: String(e), vet: (a.vet || '').replace('M.V. ', ''), color: '#059669', cat: 'Exames' });
      }
    });
    (a.vacinas || []).forEach((v) => pushVac(v, a.date));
    (a.procedimentos || []).forEach((p) => {
      const nome = (p && (p.nome || p.name)) || 'Procedimento';
      events.push({ date: a.date, title: nome, desc: nome, vet: (a.vet || '').replace('M.V. ', ''), color: '#7c3aed', cat: 'Procedimentos' });
    });
  });
  /* Rodada Refinos (item 3): resultados de exames registrados direto na
     FICHA do paciente (patient.examResults — nome + texto e/ou laudo em
     PDF, com data e autor) viram eventos do histórico clínico, para
     aparecerem aqui e no tile "Último exame" do Resumo. Lê o paciente
     fresco da store (o prop pode ser um retrato anterior ao registro). */
  const pFresco = ((d.patients || []).find((x) => x.id === patient.id)) || patient;
  ((pFresco && pFresco.examResults) || []).forEach((r) => {
    if (!r || !r.nome) return;
    events.push({
      date: r.data || '', title: 'Resultado de exame — ' + r.nome, desc: r.nome,
      vet: r.autor || '', color: '#059669',
      notes: r.texto ? ('Resultado: ' + r.texto) : (r.arquivo ? ('Laudo anexado na ficha do paciente (' + (r.arquivo.nome || 'arquivo') + ')') : undefined),
      cat: 'Exames',
    });
  });
  /* Rodada Anexos: os anexos do paciente viram eventos 'Documentos'
     do histórico clínico. O filtro Documentos existia em PR_HIST_CATS,
     mas nenhum evento recebia essa categoria — nem os anexos dos
     atendimentos (at.anexos) apareciam na linha do tempo. Sem `value`
     de propósito: o valor já está no evento do atendimento e contar
     de novo inflaria o "Total gasto pelo tutor" do Resumo. */
  ((pFresco && pFresco.anexos) || []).forEach((r) => {
    if (!r || !r.nome) return;
    events.push({
      date: r.data || '', title: 'Documento — ' + (r.titulo || r.nome), desc: r.nome,
      vet: r.autor || '', color: '#64748b',
      notes: (r.titulo && r.titulo !== r.nome) ? r.titulo : (r.kind === 'img' ? 'Foto anexada na ficha do paciente' : 'Documento anexado na ficha do paciente'),
      cat: 'Documentos',
    });
  });
  ats.forEach((a) => {
    (a.anexos || []).forEach((f) => {
      if (!f || !f.nome) return;
      events.push({
        date: a.date, title: 'Anexo — ' + f.nome, desc: f.nome,
        vet: (a.vet || '').replace('M.V. ', ''), color: '#64748b',
        notes: f.preview ? 'Arquivo anexado no atendimento' : 'Anexo sem conteúdo salvo (anterior à correção de anexos)',
        cat: 'Documentos',
      });
    });
  });
  (((d.vaccines || {})[patient.id]) || []).forEach((v) => pushVac(v, undefined));
  /* Rodada Ponte Volante (Parte A): os exames de odontograma salvos
     pelo wizard/módulo vivem em localStorage 'vt-odonto-hist:<id>' e
     NUNCA viravam eventos — o histórico clínico não mostrava o
     odontograma realizado (paciente volante nem atendimento tem).
     [p77: a fonte passou a ser o workspace (odontoExams), lida por
     window.vtOdontoReadHist, que mescla o legado não migrado.]
     Agora cada exame salvo vira evento, lendo a chave que já existe
     (exame antigo aparece sem refazer nada). Sem `value` de
     propósito: o valor já entra pelo atendimento e contar de novo
     inflaria o "Total gasto pelo tutor" — e no volante o pagador
     é a clínica, não o tutor. `odontoRef` deixa o PrHistorico
     abrir o laudo do exame salvo. */
  try {
    /* p77 — a fonte do histórico é a única (workspace + legado). */
    const odoHist = window.vtOdontoReadHist ? window.vtOdontoReadHist(patient.id) : [];
    odoHist.forEach((e) => {
      if (!e || typeof e !== 'object') return;
      const dt = /^\d{4}-\d{2}-\d{2}/.test(e.date || '')
        ? (String(e.date).slice(8, 10) + '/' + String(e.date).slice(5, 7) + '/' + String(e.date).slice(0, 4))
        : (e.date || '');
      const trat = (e.treatments || []).map((t) => t && t.name).filter(Boolean);
      const desc = e.source === 'wizard'
        ? (trat.length ? trat.join(' · ') : ('Exame odontológico' + (e.species ? ' — ' + e.species : '')))
        : (e.summary || 'Odontograma');
      events.push({
        date: dt, title: 'Odontograma', desc, vet: (e.vet || '').replace('M.V. ', ''),
        color: '#14a8a0', cat: 'Procedimentos',
        notes: [
          (e.volante && e.parceiraNome) ? ('Volante · ' + e.parceiraNome) : null,
          (e.anorm !== undefined && e.anorm !== null) ? (e.anorm + ' alterações') : null,
          (e.tratados) ? (e.tratados + ' tratamentos') : null,
        ].filter(Boolean).join(' · ') || undefined,
        odontoRef: { patientId: patient.id, entryId: e.id || null, source: e.source || '' },
      });
    });
  } catch (err) { /* histórico local indisponível — os demais eventos seguem */ }
  /* Rodada Integridade (p72): a Ficha Anestésica de cada atendimento
     vira evento do histórico clínico do paciente — antes a ficha
     vivia numa chave solta do workspace e não aparecia em lugar
     nenhum do prontuário. Fonte primária: at.anestesia (a ficha
     dentro do atendimento); reserva: a chave legada
     anestesia_<atId>, para fichas ainda não migradas. Sem `value`
     de propósito: o valor já está no evento do atendimento e contar
     de novo inflaria o "Total gasto pelo responsável" do Resumo. */
  ats.forEach((a) => {
    const ficha = (a.anestesia && typeof a.anestesia === 'object') ? a.anestesia : (d['anestesia_' + a.id] || null);
    if (!ficha || typeof ficha !== 'object') return;
    const farms = (ficha.farmacos || []).filter((f) => f && f.nome);
    const temConteudo = farms.length > 0 || !!ficha.assinado || !!ficha.procedimento || !!ficha.intercorrencias
      || (ficha.preChecked || []).some(Boolean) || (ficha.posChecked || []).some(Boolean);
    if (!temConteudo) return;
    const dtF = /^\d{4}-\d{2}-\d{2}/.test(ficha.data || '')
      ? (String(ficha.data).slice(8, 10) + '/' + String(ficha.data).slice(5, 7) + '/' + String(ficha.data).slice(0, 4))
      : a.date;
    events.push({
      date: dtF, title: 'Ficha Anestésica', desc: ficha.procedimento || ficha.tipoAne || 'Anestesia',
      vet: (ficha.anestesista || a.vet || '').replace('M.V. ', ''), color: '#0f766e', cat: 'Procedimentos',
      notes: [
        ficha.asa ? String(ficha.asa) : null,
        ficha.tipoAne || null,
        farms.length ? (farms.length + ' fármaco(s)') : null,
        ficha.assinado ? 'Assinada' : null,
      ].filter(Boolean).join(' · ') || undefined,
    });
  });
  return events.sort((a, b) => parseBR(b.date) - parseBR(a.date));
}

Object.assign(window, { Prontuario, prBlank, prEnsure, PR_TABS, buildHistory, prChipStyle, prSalvarPesoPaciente });
