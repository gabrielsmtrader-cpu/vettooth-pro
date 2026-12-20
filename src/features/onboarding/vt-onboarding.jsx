/* ============================================================
   VetTooth Pro — Onboarding de primeiro acesso (rodada p41)
   Assistente de configuração em 5 passos exibido UMA vez, sobre
   o dashboard, para contas NOVAS: a marca `onboardingCfg` nasce
   no workspace no ato do cadastro (vt-auth.jsx › register).
   Contas que já existiam NÃO têm a marca → nunca veem o
   assistente e o seletor de modelo de consulta não é filtrado.

   p56: o passo 1 virou a RÉPLICA EXATA de Configurações ›
   Clínica (renderiza o componente compartilhado
   VtClinicaFormFields + VtClinicaDocPreview, extraídos do
   ClinicaTab — fonte única); o cabeçalho dos passos ganhou a
   LINHA DE PROGRESSO que se preenche a cada passo concluído; e
   a navegação ganhou portão: voltar é livre, avançar (Continuar
   ou clique numa bolinha futura já destravada) exige o passo
   atual válido — doneSteps/furthest/goTo no overlay.
   p59 (correções do teste E2E de 20/12): "Decidir depois"
   grava a decisão (o assistente não reabre sozinho); sem
   planos configurados o passo 5 não exige método de
   pagamento; os serviços gerados no passo 3 herdam a
   duração do tipo e nunca nascem com nome duplicado; a
   caixinha do passo 2 não usa mais a cor da especialidade
   desmarcada (a Cardiologia parecia erro); os textos de
   ajuda do assistente ganham quebra de palavras longas
   para nunca vazarem do painel.

   Adendo da p56: o passo 3 segue a mesma lei — o editor de
   modelo é o VtModeloConsultaEditor compartilhado com
   Configurações › Modelos de consulta (anamnese, roteiro e
   seções, salvando na hora como lá), os tipos de consulta com
   valores por espécie ficam no fim de cada modelo, os campos
   globais aparecem uma única vez no fim da página, e o portão
   do passo é o da tela de Tipos de consulta: ao menos um tipo
   com nome nos modelos escolhidos (sem "Pular por agora").

   Passos: 1 Clínica (grava em data.clinic — a MESMA fonte de
   Configurações › Clínica) · 2 Especialidades (modelos de
   consulta escolhidos; o seletor do Atendimento mostra só eles)
   · 3 Consultas por especialidade (anamnese do modelo +
   tipos de consulta; preço mora no Catálogo, via vínculos —
   p26) · 4 Procedimentos (Catálogo + kit do estoque +
   Precificação: vtPricComposicao) · 5 Plano e teste (planos e
   valores são DADO CONFIGURÁVEL — window.VT_SAAS_PLANOS, mesmos
   campos de saas_planos da spec §3.4; a assinatura grava em
   data.saasAssinatura, espelho local de saas_assinaturas §3.4/
   §5.1. SEM gateway nesta fase: o passo cadastra o método e a
   INTENÇÃO — nenhuma cobrança é feita nem simulada; a cobrança
   real é da Fase 2, quando o provedor for escolhido).
   ============================================================ */
(function () {
  const obUseState = React.useState;
  const obUseEffect = React.useEffect;

  /* ---------- dinheiro (mesma semântica de PR.parseMoney) ---------- */
  function obParse(v) {
    if (typeof v === 'number') return v;
    return Number(String(v || '').replace(/[^\d,]/g, '').replace(',', '.')) || 0;
  }
  function obFmt(n) { return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ','); }
  function obBRL(n) { return 'R$ ' + (Number(n) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  /* ---------- marca do onboarding (data.onboardingCfg) ---------- */
  window.vtOnboardingCfg = function () {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.onboardingCfg) || null;
  };
  window.vtOnboardingPending = function () {
    const c = window.vtOnboardingCfg();
    return !!(c && c.pending === true && !c.done);
  };
  window.vtOnboardingSaveCfg = function (patch) {
    if (!window.VtStore) return;
    const d = window.VtStore.getData() || {};
    const cur = (d && d.onboardingCfg) || {};
    window.VtStore.setData({ onboardingCfg: Object.assign({}, cur, patch || {}) });
  };
  /* Especialidades escolhidas (ids de modelo). Sem a marca ou sem
     seleção gravada → null (= sem filtro, comportamento de hoje). */
  window.vtOnboardingSpecialties = function () {
    const c = window.vtOnboardingCfg();
    return (c && Array.isArray(c.specialties) && c.specialties.length) ? c.specialties : null;
  };
  /* Filtro do seletor de modelo de consulta (PrConsulta › pick).
     Sem marca: devolve a lista INTACTA (mesma referência). Com
     marca: só os modelos escolhidos + o Modelo Livre (que não é
     especialidade — é o formulário livre de sempre). Se o filtro
     esvaziar a lista (marca incoerente), devolve a lista intacta:
     o seletor nunca fica vazio. */
  window.vtOnboardingFilterModels = function (models) {
    const sel = window.vtOnboardingSpecialties();
    if (!sel || !Array.isArray(models)) return models;
    const out = models.filter((m) => sel.indexOf(m.id) >= 0 || m.id === 'livre');
    return out.length ? out : models;
  };
  /* Especialidade do cadastro (p40, texto da lista do signup) →
     modelos pré-marcados no passo 2. Especialidades sem modelo de
     consulta hoje (Cirurgia, Diagnóstico por Imagem, Oncologia,
     Outro) não pré-marcam nada — o usuário escolhe na lista. */
  window.VT_ONB_SPEC_TO_MODELS = {
    'Odontologia Veterinária': ['odonto'],
    'Clínica Geral': ['geral'],
    'Cardiologia': ['cardio'],
  };
  window.vtOnboardingPrecheck = function (specialty) {
    return (window.VT_ONB_SPEC_TO_MODELS[specialty] || []).slice();
  };
  /* Plano de gravação dos preços de UM tipo de consulta (passo 3).
     row: { label, links:{base,cao,gato,equino}, resBase, resCao,
     resGato, resEquino } (resolvidos na abertura); edited:
     { base, cao, gato, equino } (números já parseados).
     Regra (fonte única do preço = Catálogo, p26): slot com
     vínculo → atualiza o `preco` daquele serviço; slot sem
     vínculo e preço alterado → cria o serviço da espécie e
     vincula; preço igual ao resolvido → não toca (herança
     preservada, nenhum serviço nasce à toa). */
  window.vtOnboardingTypePlan = function (row, edited) {
    const links = (row && row.links) || { base: null, cao: null, gato: null, equino: null };
    const res = { base: Number(row && row.resBase) || 0, cao: Number(row && row.resCao) || 0, gato: Number(row && row.resGato) || 0, equino: Number(row && row.resEquino) || 0 };
    const suf = { base: '', cao: ' Cães', gato: ' Felinos', equino: ' Equinos' };
    const creates = [], updates = [];
    ['base', 'cao', 'gato', 'equino'].forEach((slot) => {
      const v = Number(edited && edited[slot]) || 0;
      if (Math.abs(v - res[slot]) < 0.005) return;
      if (links[slot]) updates.push({ slot, id: links[slot], preco: v });
      else creates.push({ slot, nome: ((row && row.label) || 'Consulta') + suf[slot], preco: v });
    });
    return { creates, updates };
  };

  /* ================= PASSO 5 — plano, pagamento e trial =================
     Planos e preços são DADO CONFIGURÁVEL (spec §3.4): a vitrine lê
     window.VT_SAAS_PLANOS — array com os MESMOS campos de
     saas_planos ({ id, nome, descricao, preco_mensal, preco_anual,
     ativo, ordem }) — que o painel (p42) vai editar no banco; aqui
     ele pode ser injetado por configuração. Vazio/ausente = vitrine
     em configuração: a tela mostra o estado honesto (nenhum valor
     fictício) e o trial começa sem plano escolhido.
     A duração do teste lê window.VT_SAAS_CONFIG.trialDias —
     padrão 7, o valor do Gabriel (adendo de 19/12; o default 14 da
     spec §3.4 era anterior à decisão dele). */
  window.vtSaasConfig = function () {
    const c = window.VT_SAAS_CONFIG || {};
    const d = Number(c.trialDias);
    return { trialDias: d > 0 ? Math.floor(d) : 7 };
  };
  window.vtSaasPlanos = function () {
    const list = Array.isArray(window.VT_SAAS_PLANOS) ? window.VT_SAAS_PLANOS : [];
    return list
      .filter((p) => p && p.ativo !== false && p.preco_mensal != null && Number(p.preco_mensal) > 0)
      .slice()
      .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0))
      .map((p) => ({ ...p, preco_mensal: Number(p.preco_mensal), preco_anual: p.preco_anual != null ? Number(p.preco_anual) : Number(p.preco_mensal) * 10 }));
  };
  window.vtSaasAssinatura = function () {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.saasAssinatura) || null;
  };
  /* Cartão: validação de FORMATO (Luhn + validade + CVV). Nada é
     cobrado nem enviado a provedor algum nesta fase — o cadastro
     guarda só bandeira + 4 últimos dígitos + nome do titular.
     Número completo e CVV NUNCA são gravados. */
  window.vtCardDigitos = function (v) { return String(v || '').replace(/\D/g, ''); };
  window.vtCardBandeira = function (num) {
    const n = window.vtCardDigitos(num);
    if (/^4/.test(n)) return 'Visa';
    if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
    if (/^3[47]/.test(n)) return 'American Express';
    if (/^(4011|4312|4389|4514|4576|5041|5066|5067|5090|6277|6362|6363|650|6516|6550)/.test(n)) return 'Elo';
    if (/^(606282|3841)/.test(n)) return 'Hipercard';
    if (/^3(0[0-5]|[68])/.test(n)) return 'Diners';
    return 'Cartão';
  };
  window.vtCardValido = function (numero, validade, cvv) {
    const n = window.vtCardDigitos(numero);
    if (n.length < 13 || n.length > 19) return { ok: false, erro: 'Número do cartão incompleto.' };
    let soma = 0, alt = false;
    for (let i = n.length - 1; i >= 0; i--) {
      let d = n.charCodeAt(i) - 48;
      if (alt) { d *= 2; if (d > 9) d -= 9; }
      soma += d; alt = !alt;
    }
    if (soma % 10 !== 0) return { ok: false, erro: 'Número do cartão inválido — confira os dígitos.' };
    const m = String(validade || '').replace(/\D/g, '');
    if (m.length !== 4) return { ok: false, erro: 'Validade no formato MM/AA.' };
    const mm = Number(m.slice(0, 2)), aa = 2000 + Number(m.slice(2, 4));
    if (mm < 1 || mm > 12) return { ok: false, erro: 'Mês da validade inválido.' };
    const fim = new Date(aa, mm, 0, 23, 59, 59);
    if (fim.getTime() < Date.now()) return { ok: false, erro: 'Cartão vencido — use um cartão dentro da validade.' };
    if (!/^\d{3,4}$/.test(String(cvv || '').trim())) return { ok: false, erro: 'Código de segurança (CVV) de 3 ou 4 dígitos.' };
    return { ok: true };
  };
  /* Monta o registro da assinatura em trial — campos espelhando
     saas_assinaturas (spec §3.4) + o método cadastrado. Durante o
     trial o plano EFETIVO é o máximo ('equipe', §3.2/§3.3); o
     plano ESCOLHIDO (plano_escolhido/preco_snapshot) é o que será
     cobrado ao fim do teste se não houver cancelamento.
     periodo_fim = trial_fim (é o vencimento que o painel mostra).
     cobranca fica null: NÃO há cobrança nesta fase (sem gateway). */
  window.vtSaasMontarTrial = function (opts, agora) {
    const o = opts || {};
    const ini = agora ? new Date(agora) : new Date();
    const dias = window.vtSaasConfig().trialDias;
    const fim = new Date(ini.getTime() + dias * 24 * 60 * 60 * 1000);
    const plano = o.plano || null;
    const ciclo = plano ? (o.ciclo === 'anual' ? 'anual' : 'mensal') : null;
    const preco = plano ? (ciclo === 'anual' ? plano.preco_anual : plano.preco_mensal) : null;
    return {
      plano_id: 'equipe',
      plano_escolhido: plano ? plano.id : null,
      status: 'trial',
      ciclo,
      trial_dias: dias,
      trial_inicio: ini.toISOString(),
      trial_fim: fim.toISOString(),
      periodo_fim: fim.toISOString(),
      preco_snapshot: preco,
      origem: 'trial',
      gateway: null, gateway_customer_id: null, gateway_subscription_id: null,
      pagamento: o.pagamento || null,
      cobranca: null,
      cancelada_em: null,
      created_at: ini.toISOString(),
      updated_at: ini.toISOString(),
    };
  };
  window.vtSaasIniciarTrial = function (opts) {
    const rec = window.vtSaasMontarTrial(opts);
    if (window.VtStore) window.VtStore.setData({ saasAssinatura: rec });
    return rec;
  };
  /* Cancelar DENTRO do trial: status 'cancelada' e cobranca segue
     null — nada é cobrado (regra do Gabriel). Fora do trial este
     helper não age (cancelamento de assinatura paga é do painel/
     gateway, Fase 2). */
  window.vtSaasCancelarTrial = function (agora) {
    const atual = window.vtSaasAssinatura();
    if (!atual || atual.status !== 'trial') return atual;
    const em = agora ? new Date(agora) : new Date();
    const dentro = em.getTime() <= new Date(atual.trial_fim).getTime();
    const rec = {
      ...atual, status: 'cancelada', cancelada_em: em.toISOString(), updated_at: em.toISOString(),
      cancelamento: { em: em.toISOString(), dentro_do_trial: dentro, cobranca: null },
    };
    if (window.VtStore) window.VtStore.setData({ saasAssinatura: rec });
    return rec;
  };

  /* ---------- estilos locais do assistente ---------- */
  const S = {
    backdrop: { position: 'fixed', inset: 0, background: 'rgba(10,26,43,.55)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 },
    panel: { background: 'var(--bg, #f6f8fa)', width: 'min(1060px, 96vw)', height: 'min(92vh, 100%)', maxHeight: '94vh', borderRadius: 18, boxShadow: '0 24px 70px rgba(0,0,0,.35)', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
    head: { padding: '18px 24px 10px', background: 'var(--card, #fff)', borderBottom: '1px solid var(--line, #e2e8f0)' },
    body: { padding: '18px 24px', overflowY: 'auto', flex: 1, overflowWrap: 'break-word' },
    foot: { padding: '13px 24px', background: 'var(--card, #fff)', borderTop: '1px solid var(--line, #e2e8f0)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
    inp: { width: '100%', padding: '8px 11px', border: '1px solid var(--line, #dbe2ea)', borderRadius: 9, fontSize: 14, background: 'var(--card, #fff)', color: 'var(--ink, #16324a)' },
    lbl: { display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--muted, #64748b)', marginBottom: 5 },
    fld: { marginBottom: 13 },
    row2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 13 },
    row3: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 13 },
    card: { background: 'var(--card, #fff)', border: '1px solid var(--line, #e2e8f0)', borderRadius: 13, padding: '15px 17px', marginBottom: 14 },
    h: { fontSize: 19, fontWeight: 800, color: 'var(--ink, #16324a)', margin: '0 0 4px' },
    sub: { fontSize: 13, color: 'var(--muted, #64748b)', margin: '0 0 14px', lineHeight: 1.5, overflowWrap: 'break-word' },
    btn: { border: 0, borderRadius: 10, padding: '11px 20px', background: 'var(--teal, #14a8a0)', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' },
    btnGhost: { border: '1px solid var(--line, #dbe2ea)', borderRadius: 10, padding: '10px 17px', background: 'var(--card, #fff)', color: 'var(--ink, #16324a)', fontWeight: 700, fontSize: 14, cursor: 'pointer' },
    btnLink: { border: 0, background: 'none', color: 'var(--teal, #14a8a0)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', padding: '6px 4px' },
  };
  const PASSOS = ['Sua clínica', 'Especialidades', 'Consultas', 'Procedimentos', 'Plano e teste'];

  /* Cabeçalho dos passos (p56): as bolinhas de sempre, agora
     LIGADAS por um traço que se PREENCHE conforme cada passo é
     concluído (passo feito → o risco dele até o próximo aparece
     cheio, com transição suave) — o desenho que o Gabriel pediu.
     As bolinhas também viraram navegação: passo já alcançado pode
     ser clicado para voltar/rever; passo ainda não alcançado fica
     apagado e não clica — quem destrava o avanço é o portão de
     validade do passo atual (goTo, no overlay). Em tela estreita
     a fileira rola de lado para a linha não quebrar. */
  function PassosHead({ step, doneSteps, furthest, onGo }) {
    const feitos = Array.isArray(doneSteps) ? doneSteps : [];
    const isDone = (n) => feitos.indexOf(n) >= 0;
    return (
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 12, overflowX: 'auto', paddingBottom: 2 }}>
        {PASSOS.map((l, i) => {
          const n = i + 1, on = n === step, done = isDone(n), can = n <= furthest && n !== step;
          const pillStyle = { display: 'inline-flex', alignItems: 'center', gap: 7, padding: '6px 12px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit', background: on ? 'var(--teal, #14a8a0)' : 'var(--bg, #eef2f5)', color: on ? '#fff' : 'var(--muted, #64748b)', border: done && !on ? '1px solid var(--teal, #14a8a0)' : '1px solid transparent', cursor: can ? 'pointer' : 'default', opacity: n > furthest ? 0.55 : 1, whiteSpace: 'nowrap' };
          const inner = (
            <React.Fragment>
              <span style={{ width: 19, height: 19, borderRadius: '50%', background: on ? 'rgba(255,255,255,.25)' : 'var(--card, #fff)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11.5 }}>{done && !on ? '✓' : n}</span>{l}
            </React.Fragment>
          );
          return (
            <React.Fragment key={l}>
              {can
                ? <button type="button" className="ob-step-pill" data-step={n} style={pillStyle} onClick={() => { if (onGo) onGo(n); }} title={n < step ? 'Voltar a este passo' : 'Ir para este passo'}>{inner}</button>
                : <span className="ob-step-pill" data-step={n} style={pillStyle}>{inner}</span>}
              {i < PASSOS.length - 1 ? (
                <span className="ob-conn" data-conn={n} style={{ flex: '1 1 22px', minWidth: 10, height: 3, borderRadius: 99, background: 'var(--line, #e2e8f0)', overflow: 'hidden', margin: '0 3px' }}>
                  <span className="ob-conn-fill" style={{ display: 'block', height: '100%', borderRadius: 99, background: 'var(--teal, #14a8a0)', width: isDone(n) ? '100%' : '0%', transition: 'width .55s ease' }} />
                </span>
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  /* ================= COMPONENTE PRINCIPAL ================= */
  function VtOnboardingOverlay({ onDone }) {
    const [step, setStep] = obUseState(1);
    const [erro, setErro] = obUseState('');
    /* Navegação (p56): passos já concluídos e o passo mais
       distante alcançável (o primeiro ainda não concluído — todo
       passo antes dele está feito). Voltar é livre e não apaga
       nada: o estado de todos os passos mora neste componente. */
    const [doneSteps, setDoneSteps] = obUseState([]);
    const markDone = (n) => setDoneSteps((p) => (p.indexOf(n) >= 0 ? p : [...p, n]));
    const furthest = (() => { let f = 1; while (doneSteps.indexOf(f) >= 0 && f < PASSOS.length) f += 1; return f; })();

    /* ---- pré-preenchimento (cadastro p40 + clínica existente) ---- */
    const [boot] = obUseState(() => {
      const store = window.VtStore || {};
      const prof = store.signupProfile ? store.signupProfile() : {};
      const user = store.currentUser ? store.currentUser() : {};
      const data = store.getData ? store.getData() : {};
      const clinicEx = (data && data.clinic) || {};
      const docDigits = String(prof.cpfCnpj || '').replace(/\D/g, '');
      const clinic = Object.assign({
        name: prof.clinic || user.clinic || '',
        crmv: prof.crmv || user.crmv || '',
        crmvUF: prof.crmvUF || user.crmvUF || 'SP',
        razao: '', cnpj: docDigits.length === 14 ? String(prof.cpfCnpj || '') : '',
        mapa: '', inscMun: '', inscEst: '',
      }, clinicEx);
      const models = window.vtConsultModels ? window.vtConsultModels() : (window.PR ? window.PR.consultModels : []);
      const pre = window.vtOnboardingPrecheck(prof.specialty || user.specialty || '');
      return { clinic, models, preSpecs: pre, specialty: prof.specialty || user.specialty || '' };
    });
    const [clinic, setClinic] = obUseState(boot.clinic);
    const [specs, setSpecs] = obUseState(boot.preSpecs);
    /* Setter (campo) => (valor): o MESMO formato do `s` de
       Configurações › Clínica — é o que o formulário
       compartilhado VtClinicaFormFields recebe nas duas telas. */
    const sClinic = (k) => (v) => setClinic((p) => ({ ...p, [k]: v }));

    /* ---- passo 3: estado das consultas (carrega ao entrar) ---- */
    const [ct3, setCt3] = obUseState(null); // { rows:[] } — só os TIPOS; o modelo é do ct3m
    obUseEffect(() => {
      if (step !== 3 || ct3) return;
      const all = window.vtConsults ? window.vtConsults() : [];
      const rows = all.map((t) => {
        const links = window.vtConsultSvcLinks ? window.vtConsultSvcLinks(t) : { base: null, cao: null, gato: null, equino: null };
        const resBase = Number(t.price) || 0;
        const resCao = window.vtConsultPriceFor ? window.vtConsultPriceFor(t, 'Cão') : resBase;
        const resGato = window.vtConsultPriceFor ? window.vtConsultPriceFor(t, 'Gato') : resBase;
        const resEquino = window.vtConsultPriceFor ? window.vtConsultPriceFor(t, 'Cavalo') : resBase;
        return {
          id: t.id, orig: t, model: t.model || 'geral', label: t.label || '', dur: t.dur == null ? '' : String(t.dur),
          links, resBase, resCao, resGato, resEquino,
          pBase: obFmt(resBase), pCao: obFmt(resCao), pGato: obFmt(resGato), pEquino: obFmt(resEquino),
          isNew: false, deleted: false,
        };
      });
      setCt3({ rows });
    }, [step]);

    /* ---- passo 3: bundle dos MODELOS (o mesmo que Configurações
       › Modelos de consulta mantém: anamnese por modelo, roteiros,
       inclusões de seções e campos globais). Os setters gravam NA
       HORA, com as mesmas funções da aba (vtSaveAnamneseFor,
       vtSaveConsultRoteiros, vtSaveConsultInclude) — é o que faz
       o passo ser a mesma tela, e não uma prima dela. Os campos
       globais gravam pelo botão do próprio editor compartilhado,
       como nas Configurações. ---- */
    const [ct3m, setCt3m] = obUseState(null);
    obUseEffect(() => {
      if (step !== 3 || ct3m) return;
      const anameseMap = {};
      (window.vtConsultModels ? window.vtConsultModels() : []).filter((m) => m.id !== 'livre').forEach((m) => { anameseMap[m.id] = (window.vtAnamneseFor ? window.vtAnamneseFor(m.id) : []).map((x) => ({ ...x })); });
      setCt3m({
        anameseMap,
        roteiros: window.vtConsultRoteiros ? window.vtConsultRoteiros() : {},
        globalExame: window.vtExamCfg ? window.vtExamCfg().map((x) => ({ ...x })) : [],
        globalSistemas: window.vtSistemasCfg ? [...window.vtSistemasCfg()] : [],
        globalDiag: window.vtDiagCfg ? window.vtDiagCfg().map((x) => ({ ...x })) : [],
      });
    }, [step]);
    const getAnm3 = (id) => (ct3m && ct3m.anameseMap[id]) || [];
    const setAnm3 = (id, list) => { setCt3m((p) => (p ? { ...p, anameseMap: { ...p.anameseMap, [id]: list } } : p)); if (window.vtSaveAnamneseFor) window.vtSaveAnamneseFor(id, list); };
    const getRoteiro3 = (id) => ((ct3m && ct3m.roteiros[id]) || {}).items || [];
    const setRoteiro3 = (id, items) => { setCt3m((p) => { if (!p) return p; const next = { ...p.roteiros, [id]: { ...(p.roteiros[id] || {}), items } }; if (window.vtSaveConsultRoteiros) window.vtSaveConsultRoteiros(next); return { ...p, roteiros: next }; }); };
    const getInc3 = (id) => (window.vtConsultInclude ? window.vtConsultInclude(id) : {});
    const toggleInc3 = (id, k) => { const cur = getInc3(id); if (window.vtSaveConsultInclude) window.vtSaveConsultInclude(id, { ...cur, [k]: !cur[k] }); };
    const setGlobalExame3 = (list) => setCt3m((p) => (p ? { ...p, globalExame: list } : p));
    const setGlobalSistemas3 = (list) => setCt3m((p) => (p ? { ...p, globalSistemas: list } : p));
    const setGlobalDiag3 = (list) => setCt3m((p) => (p ? { ...p, globalDiag: list } : p));

    /* ---- passo 4: estado dos procedimentos (carrega ao entrar) ---- */
    const [ct4, setCt4] = obUseState(null); // { rows:[], valorHora:string, dirty:bool }
    obUseEffect(() => {
      if (step !== 4 || ct4) return;
      const cfg = window.vtPricingCfg ? window.vtPricingCfg() : {};
      const rows = (window.vtServiceCatalog ? window.vtServiceCatalog() : []).map((s) => ({
        svc: { ...s, insumos: (s.insumos || []).map((i) => ({ ...i })) },
        precoTxt: obFmt(s.preco), tempoTxt: s.tempoMin == null ? '' : String(s.tempoMin), markupTxt: '',
      }));
      setCt4({ rows, valorHora: cfg.valorHora ? obFmt(cfg.valorHora) : '', dirty: false });
    }, [step]);

    /* ---- passo 5: plano + pagamento + trial ---- */
    const [ct5] = obUseState(() => ({
      planos: window.vtSaasPlanos ? window.vtSaasPlanos() : [],
      trialDias: window.vtSaasConfig ? window.vtSaasConfig().trialDias : 7,
    }));
    const [planoId, setPlanoId] = obUseState(null);
    const [ciclo, setCiclo] = obUseState('mensal');
    const [metodo, setMetodo] = obUseState('cartao');
    const [card, setCard] = obUseState({ nome: '', numero: '', validade: '', cvv: '' });
    const [pixChave, setPixChave] = obUseState('');

    /* ================= salvamentos por passo ================= */
    const saveStep1 = () => {
      if (!String(clinic.name || '').trim()) { setErro('Informe o nome da clínica (é o nome que aparece nos documentos).'); return false; }
      if (clinic.cnpj && window.validCNPJ && !window.validCNPJ(clinic.cnpj)) { setErro('CNPJ inválido — confira os números ou apague o campo.'); return false; }
      const data = window.VtStore.getData() || {};
      window.VtStore.setData({ clinic: Object.assign({}, data.clinic || {}, clinic) });
      return true;
    };
    const saveStep2 = () => {
      if (!specs.length) { setErro('Escolha ao menos uma especialidade para continuar.'); return false; }
      window.vtOnboardingSaveCfg({ specialties: specs.slice() });
      return true;
    };
    const saveStep3 = () => {
      if (!ct3) return true;
      /* Portão do passo 3 (adendo da p56): o mesmo que a tela de
         Tipos de consulta das Configurações exige para salvar —
         ao menos UM tipo de consulta com nome ("Cadastre ao
         menos um tipo de consulta."). O escopo aqui são os
         modelos escolhidos no passo 2: vale tipo que já existia
         nesses modelos ou tipo novo nomeado nesta tela (as
         linhas de ct3 cobrem os dois casos). Sem nenhum tipo, o
         agendamento não teria o que oferecer — por isso o
         passo 3 não tem mais "Pular por agora". A anamnese e o
         restante do modelo já foram gravados na hora pelo
         editor compartilhado, como nas Configurações. */
      const namedHere = ct3.rows.some((r) => !r.deleted && specs.indexOf(r.model) >= 0 && String(r.label || '').trim());
      if (!namedHere) { setErro('Cadastre ao menos um tipo de consulta (com nome) em um dos modelos escolhidos — é esse tipo que o agendamento usa para marcar a consulta.'); return false; }
      const data = window.VtStore.getData() || {};
      const inv = data.inventory || [];
      const vh = window.vtPricingCfg ? (Number(window.vtPricingCfg().valorHora) || 0) : 0;
      const cat = window.vtServiceCatalog ? window.vtServiceCatalog() : [];
      /* Nomes já tomados (catálogo atual + os que este salvamento
         criar, entre todos os tipos da tela): serviço gerado no
         passo 3 nunca nasce com nome idêntico a outro (E2E 20/12). */
      const nomesUsados = new Set(cat.map((s) => String(s.nome || '')));
      let changed = false;
      const out = [];
      ct3.rows.forEach((r) => {
        if (r.deleted) { changed = true; return; }
        const plan = window.vtOnboardingTypePlan(
          { label: r.label, links: r.links, resBase: r.resBase, resCao: r.resCao, resGato: r.resGato, resEquino: r.resEquino },
          { base: obParse(r.pBase), cao: obParse(r.pCao), gato: obParse(r.pGato), equino: obParse(r.pEquino) }
        );
        const finalLinks = { ...r.links };
        plan.updates.forEach((u) => {
          const svc = cat.find((s) => s.id === u.id);
          if (!svc) return;
          const item = { ...svc, preco: u.preco };
          item.custo = window.vtPricComposicao ? window.vtPricComposicao(item, inv, vh).total : svc.custo;
          window.vtSaveServiceItem(item);
        });
        plan.creates.forEach((c) => {
          let nome = c.nome;
          if (nomesUsados.has(nome)) {
            const sufSlot = { base: ' Geral', cao: ' Cães', gato: ' Felinos', equino: ' Equinos' }[c.slot] || '';
            if (sufSlot && nome.slice(-sufSlot.length) !== sufSlot) nome += sufSlot;
            let k = 2;
            while (nomesUsados.has(nome)) { nome = c.nome + (sufSlot && c.nome.slice(-sufSlot.length) !== sufSlot ? sufSlot : '') + ' (' + k + ')'; k += 1; }
          }
          nomesUsados.add(nome);
          /* tempoMin herda a DURAÇÃO DO TIPO (r.dur): antes nascia
             sempre 0 e o passo 4 mostrava duração 0 em todos os
             procedimentos gerados daqui (E2E 20/12). */
          const saved = window.vtSaveServiceItem({ nome, tipo: 'Procedimento', preco: c.preco, custo: 0, insumos: [], tempoMin: Number(r.dur) || 0, ativo: true });
          if (saved && saved.id) finalLinks[c.slot] = saved.id;
        });
        if (plan.updates.length || plan.creates.length) changed = true;
        const t = { ...r.orig, label: (r.label || '').trim() || r.orig.label || 'Consulta', dur: Number(r.dur) || 0, model: r.model };
        if (r.isNew) { t.id = 'CT' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); t.price = obParse(r.pBase); }
        if (finalLinks.base) t.svcId = finalLinks.base;
        const esp = {};
        if (finalLinks.cao) esp.cao = finalLinks.cao;
        if (finalLinks.gato) esp.gato = finalLinks.gato;
        if (finalLinks.equino) esp.equino = finalLinks.equino;
        if (Object.keys(esp).length) t.svcPorEspecie = Object.assign({}, t.svcPorEspecie || {}, esp);
        if ((r.orig.label || '') !== t.label || Number(r.orig.dur || 0) !== t.dur) changed = true;
        out.push(t);
      });
      if (changed && window.vtSaveConsults) window.vtSaveConsults(out);
      return true;
    };
    const saveStep4 = () => {
      if (!ct4 || !ct4.dirty) return true;
      const data = window.VtStore.getData() || {};
      const inv = data.inventory || [];
      const vh = obParse(ct4.valorHora);
      if (window.vtSavePricingCfg) window.vtSavePricingCfg(Object.assign({}, window.vtPricingCfg(), { valorHora: vh }));
      const rows = ct4.rows.map((r) => {
        const item = { ...r.svc, preco: obParse(r.precoTxt), tempoMin: Number(r.tempoTxt) || 0 };
        item.custo = window.vtPricComposicao ? window.vtPricComposicao(item, inv, vh).total : (Number(item.custo) || 0);
        const saved = window.vtSaveServiceItem(item);
        return { ...r, svc: { ...saved } };
      });
      setCt4((p) => ({ ...p, rows, dirty: false }));
      return true;
    };
    const concluir = () => {
      /* Passo 5 (adendo do Gabriel): com planos configurados, o
         teste gratuito exige o método de pagamento cadastrado
         ANTES; durante o teste nada é cobrado; o plano só é
         obrigatório se a vitrine estiver
         configurada (sem planos configurados, o trial começa sem
         plano escolhido — estado honesto, sem valor fictício).
         NENHUMA cobrança acontece aqui: sem gateway nesta fase, o
         passo grava a assinatura em trial + a intenção de
         pagamento (só bandeira e final do cartão — número completo
         e CVV nunca são gravados). */
      const plano = ct5.planos.find((p) => p.id === planoId) || null;
      if (ct5.planos.length && !plano) { setErro('Escolha o plano que você quer para depois do teste — dá para trocar ou cancelar quando quiser.'); return; }
      const agora = new Date();
      /* Sem planos configurados (correção E2E 20/12): não há valor
         nem cobrança futura para garantir, então o método de
         pagamento NÃO é exigido — o trial começa sem ele
         (pagamento null, o estado que o vtSaasMontarTrial já
         previa para a vitrine vazia) e o passo 5 deixa de ser um
         beco sem saída. Se a pessoa preencher o método mesmo
         assim, ele é validado e gravado como hoje; preenchimento
         PARCIAL continua erro claro, para ninguém achar que
         cadastrou o que não cadastrou. Com planos configurados,
         vale a regra da p41: plano + método obrigatórios. */
      const semPlanos = ct5.planos.length === 0;
      const metodoPreenchido = metodo === 'cartao'
        ? !!(String(card.nome || '').trim() || String(card.numero || '').trim() || String(card.validade || '').trim() || String(card.cvv || '').trim())
        : !!String(pixChave || '').trim();
      let pagamento = null;
      if (!semPlanos || metodoPreenchido) {
        if (metodo === 'cartao') {
          if (!String(card.nome || '').trim()) { setErro('Informe o nome do titular do cartão.'); return; }
          const v = window.vtCardValido(card.numero, card.validade, card.cvv);
          if (!v.ok) { setErro(v.erro); return; }
          pagamento = { metodo: 'cartao', cartao_bandeira: window.vtCardBandeira(card.numero), cartao_final: window.vtCardDigitos(card.numero).slice(-4), cartao_nome: String(card.nome).trim(), cadastrado_em: agora.toISOString() };
        } else {
          if (String(pixChave || '').trim().length < 3) { setErro('Informe a sua chave Pix para a cobrança ao fim do teste.'); return; }
          pagamento = { metodo: 'pix', pix_chave: String(pixChave).trim(), cadastrado_em: agora.toISOString() };
        }
      }
      window.vtSaasIniciarTrial({ plano, ciclo, pagamento });
      window.vtOnboardingSaveCfg({ pending: false, done: true, doneAt: agora.toISOString() });
      if (window.vtToast) window.vtToast('Teste gratuito iniciado: ' + ct5.trialDias + ' dias com acesso total. Bom trabalho!', 'ok');
      if (onDone) onDone();
    };
    /* "Decidir depois" (correção E2E 20/12): adiar é uma DECISÃO
       gravada, como no concluir() — antes o botão só fechava o
       assistente, o gatilho (vtOnboardingPending) continuava
       verdadeiro e ele reabria do passo 1 a cada recarregamento.
       Grava pending:false + done:true, com a marca `adiado` para
       o histórico distinguir de quem concluiu pelo trial. O
       assistente não reabre sozinho; o que já foi preenchido
       (clínica, especialidades, tipos) ficou salvo nos seus
       lugares e segue ajustável nas Configurações. */
    const decidirDepois = () => {
      window.vtOnboardingSaveCfg({ pending: false, done: true, adiado: true, doneAt: new Date().toISOString() });
      if (onDone) onDone();
    };
    /* Portão de avanço (p56): salvar o passo atual É validá-lo —
       as validações são as que cada passo já tinha, sem
       obrigatoriedade nova: passo 1, nome da clínica e CNPJ
       válido se preenchido (saveStep1); passo 2, ao menos uma
       especialidade (saveStep2); passo 3, ao menos um tipo de
       consulta com nome nos modelos escolhidos — a regra que a
       tela de Tipos de consulta já exige (saveStep3); passo 4,
       sem portão — funciona com o catálogo que já existe e
       mantém o "Pular por agora"; o passo 5 é o concluir(), que
       já valida plano e forma de pagamento. */
    const saveCurrent = () => {
      if (step === 1) return saveStep1();
      if (step === 2) return saveStep2();
      if (step === 3) return saveStep3();
      if (step === 4) { saveStep4(); return true; }
      return true;
    };
    const next = () => {
      setErro('');
      if (!saveCurrent()) return;
      markDone(step);
      setStep(step + 1);
    };
    const back = () => { setErro(''); setStep(step - 1); };
    /* Clique numa bolinha: voltar é livre (nada se perde — o
       estado dos passos mora neste componente); avançar só até o
       passo mais distante já destravado e sempre passando pelo
       portão do passo atual. Acima do destravado, não vai: é o
       "não pula por cima de passo incompleto" do Gabriel. */
    const goTo = (n) => {
      if (n === step) return;
      if (n < step) { setErro(''); setStep(n); return; }
      if (n > furthest) { setErro('Para avançar, conclua o passo atual — os passos seguintes abrem conforme você conclui cada etapa.'); return; }
      setErro('');
      if (!saveCurrent()) return;
      markDone(step);
      setStep(n);
    };

    /* ================= PASSO 1 — Clínica =================
       RÉPLICA EXATA de Configurações › Clínica (p56): o passo
       renderiza o MESMO formulário da aba (VtClinicaFormFields)
       e a MESMA prévia de documentos (VtClinicaDocPreview) —
       fonte única extraída do ClinicaTab na p56. Mesmos campos,
       mesmas máscaras, mesmos limites e mesmas regras, gravando
       no mesmo data.clinic: o que se preenche aqui aparece nas
       Configurações e vice-versa. O estado é o `clinic` deste
       assistente (pré-preenchido do cadastro, como na p41); quem
       salva é o Continuar (saveStep1), como nos demais passos —
       nas Configurações, quem salva é o botão da aba. */
    const step1 = (
      <div>
        <h2 style={S.h}>Bem-vindo ao VetTooth Pro!</h2>
        <p style={S.sub}>Antes de começar, vamos configurar a sua conta em 5 passos rápidos. Este primeiro passo é a tela de <b>Configurações › Clínica</b> inteira — dados cadastrais, documentos, contato, divulgação, endereço e o restante — gravando nos mesmos lugares: o que você preencher aqui aparece lá, e vice-versa. O CRMV, o nome e o documento já vieram do seu cadastro.</p>
        {typeof VtClinicaFormFields !== 'undefined' ? (
          <div className="docs-split">
            <div className="docs-left"><VtClinicaFormFields f={clinic} s={sClinic} /></div>
            {typeof VtClinicaDocPreview !== 'undefined' ? <VtClinicaDocPreview f={clinic} /> : null}
          </div>
        ) : (
          <p style={{ fontSize: 13, color: 'var(--red, #dc2626)', fontWeight: 600 }}>Não foi possível carregar o formulário da clínica. Feche e abra o assistente novamente.</p>
        )}
        <p style={{ fontSize: 12, color: 'var(--muted, #64748b)', margin: '12px 0 0' }}>* Campo obrigatório para avançar: o nome da clínica. Se você não tem CRMV de clínica, deixe o seu CRMV pessoal — é o que sai nos documentos.</p>
      </div>
    );

    /* ================= PASSO 2 — Especialidades ================= */
    const toggleSpec = (id) => setSpecs((p) => (p.indexOf(id) >= 0 ? p.filter((x) => x !== id) : [...p, id]));
    const step2 = (
      <div>
        <h2 style={S.h}>Com quais especialidades você vai trabalhar?</h2>
        <p style={S.sub}>Escolha uma ou mais. No <b>Atendimento</b>, o seletor de consulta vai mostrar <b>somente</b> as especialidades escolhidas aqui{boot.specialty ? <> — a sua especialidade do cadastro (<b>{boot.specialty}</b>) já veio marcada quando há modelo correspondente</> : null}. Dá para mudar depois em Configurações › Especialidades.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 11 }}>
          {boot.models.filter((m) => m.id !== 'livre').map((m) => {
            const on = specs.indexOf(m.id) >= 0;
            const c = m.color || '#14a8a0';
            /* A caixinha desmarcada NÃO usa a cor da especialidade:
               a Cardiologia é vermelha (#dc2626) e a borda colorida
               permanente parecia erro de campo (E2E 20/12).
               Desmarcada = borda neutra; a cor só aparece marcada
               (fundo + borda da caixinha) e na borda do cartão. */
            return (
              <button key={m.id} onClick={() => toggleSpec(m.id)} style={{ textAlign: 'left', padding: '15px 16px', borderRadius: 13, border: `2px solid ${on ? c : 'var(--line, #e2e8f0)'}`, background: on ? `${c}0d` : 'var(--card, #fff)', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 7 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span style={{ width: 21, height: 21, borderRadius: 6, border: `2px solid ${on ? c : 'var(--line, #cbd5e1)'}`, background: on ? c : 'transparent', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>{on ? '✓' : ''}</span>
                  <b style={{ fontSize: 14.5, color: 'var(--ink, #16324a)' }}>{m.label}</b>
                </span>
                {m.desc ? <span style={{ fontSize: 12, color: 'var(--muted, #64748b)', lineHeight: 1.45 }}>{m.desc}</span> : null}
              </button>
            );
          })}
        </div>
        {specs.length === 0 ? <p style={{ fontSize: 12.5, color: 'var(--red, #dc2626)', marginTop: 12 }}>Escolha ao menos uma especialidade para continuar.</p> : null}
      </div>
    );

    /* ================= PASSO 3 — Modelos e tipos de consulta =================
       A mesma lei do passo 1 (adendo da p56), na ordem que o
       Gabriel ditou: PRIMEIRO o modelo de consulta de cada
       especialidade escolhida — o editor compartilhado
       VtModeloConsultaEditor, o mesmo de Configurações ›
       Modelos de consulta (anamnese, roteiro e seções, salvando
       na hora como lá) — e NO FIM DE CADA MODELO os tipos de
       consulta dele, com nome, duração e VALOR POR ESPÉCIE (o
       valor mora no Catálogo, via vtOnboardingTypePlan — fonte
       única da p26 — e é o tipo que o agendamento lê). Os campos
       globais, que nas Configurações vivem dentro do editor de
       cada modelo, aparecem UMA vez no fim da página (editam os
       mesmos dados globais). */
    const updRow = (id, patch) => setCt3((p) => ({ ...p, rows: p.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
    const step3 = (!ct3 || !ct3m) ? <p style={S.sub}>Carregando as suas consultas…</p> : (
      <div>
        <h2 style={S.h}>Configure os modelos e os tipos de consulta</h2>
        <p style={S.sub}>Para cada especialidade escolhida: primeiro o <b>modelo de consulta</b> — o mesmo editor de <b>Configurações › Modelos de consulta</b>, gravando na hora e nos mesmos lugares — e, <b>no fim de cada modelo</b>, os <b>tipos de consulta</b> dele, com nome, duração e <b>valor por espécie</b> (espécie sem valor próprio usa o valor geral; o valor mora no Catálogo de Serviços, como na Precificação). No fim da página ficam os <b>campos globais</b>, compartilhados por todos os modelos.</p>
        {specs.map((mid) => {
          const m = boot.models.find((x) => x.id === mid) || { label: mid };
          const rows = ct3.rows.filter((r) => r.model === mid && !r.deleted);
          return (
            <div key={mid} style={S.card}>
              <h3 style={{ margin: '0 0 10px', fontSize: 16, color: 'var(--ink, #16324a)' }}>{m.label}</h3>
              {typeof VtModeloConsultaEditor !== 'undefined' ? (
                <VtModeloConsultaEditor modelId={mid} model={m} getAnm={getAnm3} setAnm={setAnm3} getRoteiro={getRoteiro3} setRoteiro={setRoteiro3} getInc={getInc3} toggleInc={toggleInc3} globalExame={ct3m.globalExame} setGlobalExame={setGlobalExame3} globalSistemas={ct3m.globalSistemas} setGlobalSistemas={setGlobalSistemas3} globalDiag={ct3m.globalDiag} setGlobalDiag={setGlobalDiag3} showGlobais={false} />
              ) : (
                <p style={{ fontSize: 13, color: 'var(--red, #dc2626)', fontWeight: 600 }}>Não foi possível carregar o editor do modelo.</p>
              )}
              <div style={{ borderTop: '1px solid var(--line, #e2e8f0)', marginTop: 16, paddingTop: 12 }}>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--ink, #16324a)' }}>Tipos de consulta deste modelo — valores por espécie</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted, #64748b)', margin: '2px 0 8px' }}>Nome, duração e quanto você cobra — no geral e por espécie. É este tipo que o agendamento oferece ao marcar uma consulta.</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead><tr style={{ textAlign: 'left', color: 'var(--muted, #64748b)', fontSize: 11.5 }}>
                    <th style={{ padding: '4px 6px' }}>Nome (editável)</th><th style={{ padding: '4px 6px', width: 74 }}>Duração (min)</th>
                    <th style={{ padding: '4px 6px', width: 104 }}>Valor geral (R$)</th><th style={{ padding: '4px 6px', width: 104 }}>Cães (R$)</th>
                    <th style={{ padding: '4px 6px', width: 104 }}>Gatos (R$)</th><th style={{ padding: '4px 6px', width: 104 }}>Equinos (R$)</th><th style={{ width: 34 }}></th>
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td style={{ padding: '3px 6px' }}><input style={S.inp} value={r.label} maxLength={80} onChange={(e) => updRow(r.id, { label: e.target.value })} placeholder="Ex.: Consulta odontológica de felinos" /></td>
                        <td style={{ padding: '3px 6px' }}><input style={S.inp} value={r.dur} onChange={(e) => updRow(r.id, { dur: e.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" /></td>
                        <td style={{ padding: '3px 6px' }}><input style={S.inp} value={r.pBase} onChange={(e) => updRow(r.id, { pBase: e.target.value })} inputMode="decimal" /></td>
                        <td style={{ padding: '3px 6px' }}><input style={S.inp} value={r.pCao} onChange={(e) => updRow(r.id, { pCao: e.target.value })} inputMode="decimal" />{!r.links.cao ? <div style={{ fontSize: 10.5, color: 'var(--muted, #94a3b8)' }}>usa o geral</div> : null}</td>
                        <td style={{ padding: '3px 6px' }}><input style={S.inp} value={r.pGato} onChange={(e) => updRow(r.id, { pGato: e.target.value })} inputMode="decimal" />{!r.links.gato ? <div style={{ fontSize: 10.5, color: 'var(--muted, #94a3b8)' }}>usa o geral</div> : null}</td>
                        <td style={{ padding: '3px 6px' }}><input style={S.inp} value={r.pEquino} onChange={(e) => updRow(r.id, { pEquino: e.target.value })} inputMode="decimal" />{!r.links.equino ? <div style={{ fontSize: 10.5, color: 'var(--muted, #94a3b8)' }}>usa o geral</div> : null}</td>
                        <td style={{ padding: '3px 6px' }}><button style={{ ...S.btnGhost, padding: '6px 10px' }} onClick={() => updRow(r.id, { deleted: true })}>✕</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button style={S.btnLink} onClick={() => setCt3((p) => ({ ...p, rows: [...p.rows, { id: 'NEW' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), orig: { model: mid }, model: mid, label: '', dur: '30', links: { base: null, cao: null, gato: null, equino: null }, resBase: 0, resCao: 0, resGato: 0, resEquino: 0, pBase: '', pCao: '', pGato: '', pEquino: '', isNew: true, deleted: false }] }))}>+ Adicionar tipo de consulta</button>
              </div>
            </div>
          );
        })}
        <div style={S.card}>
          <h3 style={{ margin: '0 0 4px', fontSize: 15.5, color: 'var(--ink, #16324a)' }}>Campos globais</h3>
          <p style={{ fontSize: 12.5, color: 'var(--muted, #64748b)', margin: '0 0 10px' }}>Compartilhados por todos os modelos — os mesmos de Configurações › Modelos de consulta › Campos Globais, gravando nos mesmos lugares.</p>
          {typeof VtCamposGlobaisEditor !== 'undefined' ? (
            <VtCamposGlobaisEditor globalExame={ct3m.globalExame} setGlobalExame={setGlobalExame3} globalSistemas={ct3m.globalSistemas} setGlobalSistemas={setGlobalSistemas3} globalDiag={ct3m.globalDiag} setGlobalDiag={setGlobalDiag3} />
          ) : null}
        </div>
      </div>
    );

    /* ================= PASSO 4 — Procedimentos ================= */
    const inv = (window.VtStore && window.VtStore.getData() || {}).inventory || [];
    const updSvc = (i, patch) => setCt4((p) => ({ ...p, dirty: true, rows: p.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
    const updSvcSvc = (i, patch) => setCt4((p) => ({ ...p, dirty: true, rows: p.rows.map((r, j) => (j === i ? { ...r, svc: { ...r.svc, ...patch } } : r)) }));
    const step4 = !ct4 ? <p style={S.sub}>Carregando os procedimentos…</p> : (
      <div>
        <h2 style={S.h}>Configure os seus procedimentos</h2>
        <p style={S.sub}>Os serviços que você oferece (vacinação, profilaxia, cirurgias…), com o <b>custo calculado do estoque</b> (kit de insumos), o <b>valor que você cobra</b> e o <b>markup</b> — a mesma conta da Precificação. É daqui que o Financeiro lê custo e preço.</p>
        <div style={{ ...S.card, display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 210 }}>
            <label style={S.lbl}>Valor da sua hora (R$/h) — custo por tempo</label>
            <input style={S.inp} value={ct4.valorHora} onChange={(e) => setCt4((p) => ({ ...p, valorHora: e.target.value, dirty: true }))} placeholder="0,00" inputMode="decimal" />
          </div>
          <span style={{ fontSize: 12, color: 'var(--muted, #64748b)', paddingBottom: 9 }}>Usado no custo de tempo de cada procedimento (duração × valor da hora).</span>
        </div>
        {inv.length === 0 ? <p style={{ fontSize: 12.5, color: 'var(--muted, #64748b)', margin: '0 0 12px' }}>Seu estoque está vazio: por enquanto o custo de insumos dos kits fica R$ 0,00. Depois você cadastra os itens em <b>Estoque</b> e monta os kits aqui ou em Configurações › Precificação.</p> : null}
        {ct4.rows.map((r, i) => {
          const vh = obParse(ct4.valorHora);
          const itemCalc = { ...r.svc, preco: obParse(r.precoTxt), tempoMin: Number(r.tempoTxt) || 0 };
          const comp = window.vtPricComposicao ? window.vtPricComposicao(itemCalc, inv, vh) : { tempo: 0, insumos: 0, deslocamento: 0, terceiros: 0, total: Number(r.svc.custo) || 0, markup: null };
          return (
            <div key={r.svc.id || 'new' + i} style={S.card}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 11, marginBottom: 10 }}>
                <div><label style={S.lbl}>Nome do procedimento</label><input style={S.inp} value={r.svc.nome || ''} maxLength={80} onChange={(e) => updSvcSvc(i, { nome: e.target.value })} placeholder="Ex.: Vacinação V10" /></div>
                <div><label style={S.lbl}>Tipo</label><select style={S.inp} value={r.svc.tipo || 'Procedimento'} onChange={(e) => updSvcSvc(i, { tipo: e.target.value })}>{['Procedimento', 'Vacina', 'Medicamento', 'Curativo'].map((t) => <option key={t}>{t}</option>)}</select></div>
                <div><label style={S.lbl}>Duração (min)</label><input style={S.inp} value={r.tempoTxt} onChange={(e) => updSvc(i, { tempoTxt: e.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" /></div>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--muted, #64748b)', marginBottom: 6 }}>Kit de insumos (do estoque)</div>
              {(r.svc.insumos || []).map((ins, j) => {
                const invItem = inv.find((x) => x.id === ins.itemId);
                const cu = invItem && window.vtUnitCost ? window.vtUnitCost(invItem) : (Number(ins.custoUnit) || 0);
                return (
                  <div key={j} style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                    <span style={{ flex: 2, minWidth: 170, fontSize: 13 }}>{ins.nome || (invItem ? invItem.name : 'Item')}</span>
                    <input style={{ ...S.inp, width: 74 }} value={ins.qty} onChange={(e) => { const nl = (r.svc.insumos || []).slice(); nl[j] = { ...nl[j], qty: e.target.value }; updSvcSvc(i, { insumos: nl }); }} />
                    <span style={{ fontSize: 12, color: 'var(--muted, #64748b)' }}>{ins.unit || 'un'} · ≈ {obBRL(cu * (Number(String(ins.qty).replace(',', '.')) || 1))}</span>
                    <button style={{ ...S.btnGhost, padding: '5px 10px' }} onClick={() => updSvcSvc(i, { insumos: (r.svc.insumos || []).filter((_, k) => k !== j) })}>✕</button>
                  </div>
                );
              })}
              {inv.length > 0 ? (
                <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
                  <select id={'ob-kit-' + i} style={{ ...S.inp, flex: 2, minWidth: 190 }} defaultValue="">
                    <option value="">Adicionar item do estoque…</option>
                    {inv.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.qty} {x.unit})</option>)}
                  </select>
                  <button style={{ ...S.btnGhost, padding: '8px 13px' }} onClick={() => { const sel = document.getElementById('ob-kit-' + i); const it = inv.find((x) => x.id === (sel && sel.value)); if (!it) return; updSvcSvc(i, { insumos: [...(r.svc.insumos || []), { itemId: it.id, nome: it.name, qty: 1, unit: it.unit, custoUnit: window.vtUnitCost ? window.vtUnitCost(it) : 0 }] }); if (sel) sel.value = ''; }}>Adicionar ao kit</button>
                </div>
              ) : null}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 11, alignItems: 'end', borderTop: '1px solid var(--line, #e2e8f0)', paddingTop: 11 }}>
                <div><label style={S.lbl}>Custo total</label><div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink, #16324a)' }}>{obBRL(comp.total)}</div><div style={{ fontSize: 11, color: 'var(--muted, #94a3b8)' }}>tempo {obBRL(comp.tempo)} · insumos {obBRL(comp.insumos)}{comp.terceiros ? <> · terceiros {obBRL(comp.terceiros)}</> : null}</div></div>
                <div><label style={S.lbl}>Valor que você cobra (R$)</label><input style={S.inp} value={r.precoTxt} onChange={(e) => updSvc(i, { precoTxt: e.target.value })} inputMode="decimal" /></div>
                <div><label style={S.lbl}>Markup</label><div style={{ fontSize: 15, fontWeight: 800, color: comp.markup != null && comp.markup < 0 ? 'var(--red, #dc2626)' : 'var(--teal, #14a8a0)' }}>{comp.markup != null ? obFmt(comp.markup) + '%' : '—'}</div></div>
                <div><label style={S.lbl}>Calcular preço pelo markup (%)</label><div style={{ display: 'flex', gap: 6 }}><input style={S.inp} value={r.markupTxt} onChange={(e) => updSvc(i, { markupTxt: e.target.value })} placeholder="100" inputMode="decimal" /><button style={{ ...S.btnGhost, padding: '8px 12px', whiteSpace: 'nowrap' }} onClick={() => { const m = obParse(r.markupTxt); if (comp.total > 0) updSvc(i, { precoTxt: obFmt(comp.total * (1 + m / 100)) }); }}>Aplicar</button></div></div>
              </div>
            </div>
          );
        })}
        <button style={S.btnLink} onClick={() => setCt4((p) => ({ ...p, dirty: true, rows: [...p.rows, { svc: { nome: '', tipo: 'Procedimento', insumos: [], ativo: true }, precoTxt: '', tempoTxt: '', markupTxt: '' }] }))}>+ Adicionar procedimento</button>
      </div>
    );

    /* ================= PASSO 5 — Plano e teste ================= */
    const planoSel = ct5.planos.find((p) => p.id === planoId) || null;
    const precoSel = planoSel ? (ciclo === 'anual' ? planoSel.preco_anual : planoSel.preco_mensal) : null;
    const setCardF = (k) => (e) => {
      let v = e.target.value;
      if (k === 'numero') v = window.vtCardDigitos(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
      if (k === 'validade') { const d = v.replace(/\D/g, '').slice(0, 4); v = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; }
      if (k === 'cvv') v = v.replace(/\D/g, '').slice(0, 4);
      setCard((p) => ({ ...p, [k]: v }));
    };
    const step5 = (
      <div>
        <h2 style={S.h}>Escolha seu plano e comece o teste gratuito</h2>
        <p style={S.sub}>{ct5.planos.length === 0
          ? <>Último passo. Comece agora o <b>teste gratuito de {ct5.trialDias} dias</b> com <b>acesso total</b> ao VetTooth Pro — os planos ainda estão sendo configurados, então <b>nenhuma forma de pagamento é pedida agora</b>.</>
          : <>Último passo. Cadastre sua forma de pagamento e comece agora o <b>teste gratuito de {ct5.trialDias} dias</b> com <b>acesso total</b> ao VetTooth Pro.</>}</p>
        <div style={{ ...S.card, borderColor: 'var(--teal, #14a8a0)', background: 'rgba(20,168,160,.06)' }}>
          <b style={{ fontSize: 14, color: 'var(--ink, #16324a)' }}>Como funciona o teste</b>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13, color: 'var(--muted, #64748b)', lineHeight: 1.65 }}>
            <li>Durante os {ct5.trialDias} dias de teste, <b>nada é cobrado</b> — e você usa o plano completo, com acesso total.</li>
            <li>Se <b>cancelar dentro do período de teste</b>, <b>nada é cobrado</b>.</li>
            {ct5.planos.length === 0 ? (
              <React.Fragment>
                <li>Os <b>planos ainda estão sendo configurados</b>: quando forem publicados, você escolhe o seu — <b>nenhuma cobrança existe antes dessa escolha</b>.</li>
                <li>Por isso, <b>nenhuma forma de pagamento é pedida agora</b>: ela só é cadastrada quando você escolher um plano.</li>
              </React.Fragment>
            ) : (
              <React.Fragment>
                <li>Se não cancelar, ao fim do teste o <b>primeiro mês</b> do plano escolhido é cobrado automaticamente no método cadastrado.</li>
                <li>Por isso o cadastro do método de pagamento é obrigatório já no teste: é ele que garante a sua continuidade, sem interromper o seu trabalho.</li>
              </React.Fragment>
            )}
          </ul>
        </div>
        {ct5.planos.length === 0 ? (
          <div style={S.card}>
            <b style={{ fontSize: 14, color: 'var(--ink, #16324a)' }}>Planos em configuração</b>
            <p style={{ fontSize: 13, color: 'var(--muted, #64748b)', lineHeight: 1.55, margin: '7px 0 0' }}>Os planos e valores estão sendo configurados e serão publicados em breve — nenhum valor é cobrado ou prometido antes disso. Você já pode começar o teste gratuito com acesso total, <b>sem cadastrar forma de pagamento</b>; quando os planos forem publicados, você escolhe o seu e cadastra o pagamento.</p>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              {[['mensal', 'Mensal'], ['anual', 'Anual — pague 10, leve 12']].map(([id, l]) => (
                <button key={id} onClick={() => setCiclo(id)} style={{ ...(ciclo === id ? S.btn : S.btnGhost), padding: '9px 16px' }}>{l}</button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 11, marginBottom: 14 }}>
              {ct5.planos.map((p) => {
                const on = planoId === p.id;
                const preco = ciclo === 'anual' ? p.preco_anual : p.preco_mensal;
                return (
                  <button key={p.id} onClick={() => setPlanoId(p.id)} style={{ textAlign: 'left', padding: '15px 16px', borderRadius: 13, border: `2px solid ${on ? 'var(--teal, #14a8a0)' : 'var(--line, #e2e8f0)'}`, background: on ? 'rgba(20,168,160,.06)' : 'var(--card, #fff)', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <b style={{ fontSize: 15, color: 'var(--ink, #16324a)' }}>{p.nome}</b>
                    {p.descricao ? <span style={{ fontSize: 12, color: 'var(--muted, #64748b)', lineHeight: 1.45 }}>{p.descricao}</span> : null}
                    <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--teal, #14a8a0)' }}>{obBRL(preco)}<span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted, #64748b)' }}>{ciclo === 'anual' ? ' /ano' : ' /mês'}</span></span>
                    <span style={{ fontSize: 11.5, color: 'var(--muted, #94a3b8)' }}>cobrado só ao fim do teste, e só se você não cancelar</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div style={S.card}>
          <b style={{ fontSize: 14, color: 'var(--ink, #16324a)' }}>{ct5.planos.length === 0 ? 'Forma de pagamento (opcional por enquanto)' : 'Forma de pagamento'}</b>
          {ct5.planos.length === 0 ? <p style={{ fontSize: 12.5, color: 'var(--muted, #64748b)', lineHeight: 1.55, margin: '6px 0 0' }}>Enquanto os planos não são publicados, este cadastro é <b>opcional</b>: pode deixar em branco e começar o teste agora. Se preencher, preencha por completo — ele fica guardado para quando você escolher o plano.</p> : null}
          <div style={{ display: 'flex', gap: 8, margin: '11px 0 13px', flexWrap: 'wrap' }}>
            {[['cartao', 'Cartão de crédito'], ['pix', 'Pix']].map(([id, l]) => (
              <button key={id} onClick={() => setMetodo(id)} style={{ ...(metodo === id ? S.btn : S.btnGhost), padding: '9px 16px' }}>{l}</button>
            ))}
          </div>
          {metodo === 'cartao' ? (
            <div>
              <div style={S.fld}><label style={S.lbl}>Nome do titular (como está no cartão)</label><input style={S.inp} value={card.nome} maxLength={80} onChange={setCardF('nome')} placeholder="Ex.: MARIA S SILVA" autoComplete="cc-name" /></div>
              <div style={S.row3}>
                <div style={S.fld}><label style={S.lbl}>Número do cartão</label><input style={S.inp} value={card.numero} onChange={setCardF('numero')} placeholder="0000 0000 0000 0000" inputMode="numeric" autoComplete="cc-number" /></div>
                <div style={S.fld}><label style={S.lbl}>Validade (MM/AA)</label><input style={S.inp} value={card.validade} onChange={setCardF('validade')} placeholder="12/30" inputMode="numeric" autoComplete="cc-exp" /></div>
                <div style={S.fld}><label style={S.lbl}>CVV</label><input style={S.inp} value={card.cvv} onChange={setCardF('cvv')} placeholder="123" inputMode="numeric" autoComplete="cc-csc" /></div>
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted, #64748b)', margin: 0, lineHeight: 1.55 }}>Não guardamos o número completo nem o CVV — só a bandeira e os 4 últimos dígitos, para você reconhecer o método. A cobrança, ao fim do teste, é processada pelo provedor de pagamentos.</p>
            </div>
          ) : (
            <div>
              <div style={S.fld}><label style={S.lbl}>Sua chave Pix (para a cobrança ao fim do teste)</label><input style={S.inp} value={pixChave} maxLength={140} onChange={(e) => setPixChave(e.target.value)} placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória" /></div>
              <p style={{ fontSize: 12, color: 'var(--muted, #64748b)', margin: 0, lineHeight: 1.55 }}>Ao fim do teste, se você não cancelar, a cobrança do primeiro mês é gerada para esta chave Pix. Durante o teste, nada é cobrado.</p>
            </div>
          )}
          {planoSel ? <p style={{ fontSize: 13, color: 'var(--ink, #16324a)', margin: '13px 0 0', lineHeight: 1.55 }}>Resumo: teste gratuito de <b>{ct5.trialDias} dias</b> com acesso total; depois, <b>{planoSel.nome}</b> ({ciclo}) por <b>{obBRL(precoSel)}</b>{ciclo === 'anual' ? ' ao ano' : ' ao mês'}, no método cadastrado — <b>somente se você não cancelar durante o teste</b>.</p> : null}
        </div>
      </div>
    );

    /* ================= casca ================= */
    return (
      <div style={S.backdrop}>
        <div style={S.panel}>
          <div style={S.head}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', color: 'var(--teal, #14a8a0)', textTransform: 'uppercase' }}>Primeiro acesso · Configuração inicial</div>
            <PassosHead step={step} doneSteps={doneSteps} furthest={furthest} onGo={goTo} />
          </div>
          <div style={S.body}>
            {step === 1 ? step1 : step === 2 ? step2 : step === 3 ? step3 : step === 4 ? step4 : step5}
            {erro ? <p style={{ fontSize: 13, color: 'var(--red, #dc2626)', fontWeight: 600, margin: '12px 0 0' }}>{erro}</p> : null}
          </div>
          <div style={S.foot}>
            {step > 1 ? <button style={S.btnGhost} onClick={back}>← Voltar</button> : null}
            <span style={{ flex: 1 }} />
            {step === 4 ? <button style={S.btnLink} onClick={() => { setErro(''); markDone(4); setStep(5); }}>Pular por agora</button> : null}
            {step === 5 ? <button style={S.btnLink} onClick={decidirDepois}>Decidir depois</button> : null}
            {step < 5 ? <button style={S.btn} onClick={next}>Continuar →</button> : <button style={S.btn} onClick={concluir}>Começar meu teste gratuito ✓</button>}
          </div>
        </div>
      </div>
    );
  }

  window.VtOnboardingOverlay = VtOnboardingOverlay;
})();
