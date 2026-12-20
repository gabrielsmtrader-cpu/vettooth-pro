/* ============================================================
   VetTooth Pro — Catálogo Espécie → Raça → Cor
   Cascata com cadastro de novos itens (persistido no VtStore).
   ============================================================ */
window.VT_ESPECIES_BASE = ['Cão', 'Gato', 'Cavalo', 'Bovino', 'Ave', 'Coelho', 'Roedor', 'Réptil'];

window.VT_RACAS_BASE = {
  'Cão': ['SRD (vira-lata)', 'Labrador', 'Golden Retriever', 'Poodle', 'Bulldog Francês', 'Shih Tzu', 'Yorkshire', 'Pastor Alemão', 'Rottweiler', 'Pinscher', 'Lhasa Apso', 'Border Collie', 'Maltês', 'Pug', 'Dachshund (salsicha)', 'Spitz Alemão (Lulu)', 'Beagle', 'Chihuahua', 'Boxer', 'Akita', 'Fox Paulistinha', 'Schnauzer', 'Cocker Spaniel', 'Husky Siberiano', 'Cavalier King Charles', 'Fila Brasileiro'],
  'Gato': ['SRD (vira-lata)', 'Persa', 'Siamês', 'Maine Coon', 'Angorá', 'Ragdoll', 'British Shorthair', 'Bengal', 'Sphynx', 'Exótico', 'Pelo Curto Brasileiro'],
  'Cavalo': ['SRD (sem raça definida)', 'Mangalarga Marchador', 'Crioulo', 'Quarto de Milha', 'Puro Sangue Inglês', 'Árabe', 'Andaluz', 'Campolina', 'Brasileiro de Hipismo', 'Apaloosa', 'Lusitano', 'Paint Horse', 'Bretão', 'Friesian'],
  'Bovino': ['SRD (sem raça definida)', 'Nelore', 'Holandesa', 'Girolando', 'Angus', 'Brahman', 'Gir', 'Jersey', 'Senepol'],
  'Ave': ['SRD (sem raça definida)', 'Calopsita', 'Periquito', 'Papagaio', 'Canário', 'Agapornis', 'Galinha', 'Arara'],
  'Coelho': ['Mini Lop', 'Angorá', 'Holandês', 'Rex', 'Fuzzy Lop', 'SRD'],
  'Roedor': ['SRD (sem raça definida)', 'Hamster Sírio', 'Hamster Anão', 'Porquinho-da-índia', 'Gerbil', 'Chinchila', 'Rato Twister'],
  'Réptil': ['SRD (sem raça definida)', 'Jabuti', 'Tartaruga d\u2019água', 'Iguana', 'Gecko Leopardo', 'Jiboia'],
};

/* cores por raça (quando relevante) e por espécie (fallback) */
window.VT_CORES_RACA = {
  'Labrador': ['Amarelo', 'Preto', 'Chocolate'],
  'Golden Retriever': ['Dourado', 'Creme', 'Dourado escuro'],
  'Poodle': ['Branco', 'Preto', 'Marrom', 'Apricot', 'Cinza'],
  'Bulldog Francês': ['Fawn', 'Pied (malhado)', 'Preto', 'Creme', 'Tigrado'],
  'Shih Tzu': ['Dourado', 'Preto', 'Branco', 'Tricolor', 'Fígado'],
  'Yorkshire': ['Azul e dourado', 'Preto e dourado'],
  'Pastor Alemão': ['Preto e castanho', 'Preto', 'Sable', 'Bicolor'],
  'Rottweiler': ['Preto e castanho'],
  'Pug': ['Abricó', 'Preto', 'Prata'],
  'Pinscher': ['Preto e castanho', 'Vermelho', 'Chocolate'],
  'Beagle': ['Tricolor', 'Limão e branco', 'Castanho e branco'],
  'Boxer': ['Fawn', 'Tigrado', 'Branco'],
  'Maltês': ['Branco'],
  'Dachshund (salsicha)': ['Vermelho', 'Preto e castanho', 'Chocolate', 'Arlequim'],
  'Crioulo': ['Tordilho', 'Alazão', 'Baio', 'Castanho', 'Preto', 'Rosilho'],
  'Mangalarga Marchador': ['Tordilho', 'Alazão', 'Baio', 'Castanho', 'Pampa', 'Preto'],
  'Quarto de Milha': ['Alazão', 'Castanho', 'Tordilho', 'Baio', 'Palomino'],
  'Persa': ['Branco', 'Preto', 'Cinza azulado', 'Creme', 'Tricolor', 'Cálico'],
  'Siamês': ['Seal point', 'Blue point', 'Chocolate point', 'Lilac point'],
  'Maine Coon': ['Tabby castanho', 'Preto', 'Branco', 'Tortie', 'Creme'],
  'Bengal': ['Rosetado dourado', 'Marrom', 'Neve'],
};
window.VT_CORES_ESPECIE = {
  'Cão': ['Preto', 'Branco', 'Caramelo', 'Marrom', 'Cinza', 'Tricolor', 'Preto e branco', 'Dourado', 'Rajado'],
  'Gato': ['Preto', 'Branco', 'Cinza', 'Laranja', 'Tricolor', 'Rajado (tigrado)', 'Cálico', 'Siamês'],
  'Cavalo': ['Tordilho', 'Alazão', 'Baio', 'Castanho', 'Preto', 'Pampa', 'Rosilho', 'Palomino', 'Branco'],
  'Bovino': ['Branco', 'Preto', 'Malhado', 'Vermelho', 'Pardo'],
  'Ave': ['Verde', 'Azul', 'Amarelo', 'Branco', 'Cinza', 'Colorido'],
  'Coelho': ['Branco', 'Cinza', 'Marrom', 'Preto', 'Malhado'],
  'Roedor': ['Branco', 'Bege', 'Cinza', 'Marrom', 'Malhado'],
  'Réptil': ['Verde', 'Marrom', 'Amarelo', 'Variado'],
};

/* porte estimado por raça (e fallback por espécie) — valores casam com o select do cadastro */
window.VT_PORTE_RACA = {
  'Golden Retriever': 'Grande', 'Labrador': 'Grande', 'Poodle': 'Médio',
  'Bulldog Francês': 'Pequeno', 'Shih Tzu': 'Pequeno', 'Yorkshire': 'Mini',
  'Pastor Alemão': 'Grande', 'Rottweiler': 'Grande', 'Pinscher': 'Mini',
  'Lhasa Apso': 'Pequeno', 'Border Collie': 'Médio', 'Maltês': 'Mini',
  'Pug': 'Pequeno', 'Dachshund (salsicha)': 'Pequeno', 'Spitz Alemão (Lulu)': 'Pequeno',
  'Beagle': 'Médio', 'Chihuahua': 'Mini', 'Boxer': 'Grande', 'Akita': 'Grande', 'Fox Paulistinha': 'Pequeno', 'Schnauzer': 'Médio', 'Cocker Spaniel': 'Médio', 'Husky Siberiano': 'Grande', 'Cavalier King Charles': 'Pequeno', 'Fila Brasileiro': 'Grande',
};
window.VT_PORTE_ESPECIE = { 'Gato': 'Pequeno', 'Cavalo': 'Grande', 'Bovino': 'Gigante', 'Coelho': 'Mini', 'Roedor': 'Mini', 'Ave': 'Mini', 'Réptil': 'Pequeno' };
window.vtPorteFor = function (esp, raca) { return window.VT_PORTE_RACA[raca] || window.VT_PORTE_ESPECIE[esp] || ''; };

/* overrides do usuário (novas espécies/raças/cores) */
function vtCatStore() { const d = window.VtStore && window.VtStore.getData(); return (d && d.catCustom) || { especies: [], racas: {}, cores: {} }; }
function vtCatSave(c) { if (window.VtStore) window.VtStore.setData({ catCustom: c }); }

window.vtEspecies = function () {
  const c = vtCatStore();
  return Array.from(new Set([...window.VT_ESPECIES_BASE, ...(c.especies || [])]));
};
window.vtRacas = function (esp) {
  const c = vtCatStore();
  const base = window.VT_RACAS_BASE[esp] || [];
  return Array.from(new Set([...base, ...((c.racas || {})[esp] || [])]));
};
window.vtCores = function (esp, raca) {
  const c = vtCatStore();
  const byRaca = window.VT_CORES_RACA[raca] || [];
  const byEsp = window.VT_CORES_ESPECIE[esp] || [];
  const custom = (c.cores || {})[raca] || (c.cores || {})[esp] || [];
  const list = byRaca.length ? byRaca : byEsp;
  return Array.from(new Set([...list, ...custom]));
};
window.vtAddEspecie = function (nome) { const c = vtCatStore(); c.especies = Array.from(new Set([...(c.especies || []), nome])); vtCatSave(c); };
/* Rodada Varredura (p25): cadastro de raça com normalização e anti-duplicidade.
   vtRacaNorm compara sem acento/caixa/espaços duplicados ("fox  paulistinha",
   "Fox Paulistinha" e "FOX PAULISTINHA" são a MESMA raça). Se a raça já
   existe (base ou custom), vtAddRaca NÃO grava de novo: retorna o nome
   canônico já cadastrado, p/ o formulário selecionar o registro existente.
   Raça nova: grava limpa (trim + espaços colapsados) em catCustom.racas[esp]
   — a fonte que vtRacas() lê — e retorna o nome gravado. */
window.vtRacaNorm = function (nome) { return String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase(); };
window.vtAddRaca = function (esp, nome) {
  const limpo = String(nome || '').trim().replace(/\s+/g, ' ');
  if (!limpo) return '';
  const existente = window.vtRacas(esp).find((r) => window.vtRacaNorm(r) === window.vtRacaNorm(limpo));
  if (existente) return existente;
  const c = vtCatStore(); c.racas = c.racas || {}; c.racas[esp] = [...(c.racas[esp] || []), limpo]; vtCatSave(c);
  return limpo;
};
window.vtAddCor = function (key, nome) { const c = vtCatStore(); c.cores = c.cores || {}; c.cores[key] = Array.from(new Set([...(c.cores[key] || []), nome])); vtCatSave(c); };

/* idade flexível: "10" anos, "25 meses" → 2a 3m, ou data → idade */
window.vtIdadeParse = function (raw) {
  const s = (raw || '').toString().toLowerCase().trim();
  if (!s) return '';
  if (/\//.test(s)) return window.ageFrom ? window.ageFrom(s) : s; // data
  const meses = s.match(/(\d+)\s*(m|mes|mês|meses)/);
  const anos = s.match(/(\d+)\s*(a|ano|anos)?$/);
  if (meses) { const n = +meses[1]; const a = Math.floor(n / 12), m = n % 12; return [a ? a + 'a' : '', m ? m + 'm' : ''].filter(Boolean).join(' ') || '0m'; }
  if (anos) { return anos[1] + ' anos'; }
  return s;
};
window.vtIdadeToBirth = function (raw) {
  const s = (raw || '').toString().toLowerCase().trim();
  const d = new Date();
  const meses = s.match(/(\d+)\s*(m|mes|mês|meses)/);
  const anos = s.match(/(\d+)\s*(a|ano|anos)?$/);
  let totalM = 0;
  if (meses) totalM = +meses[1];
  else if (anos) totalM = +anos[1] * 12;
  else return '';
  d.setMonth(d.getMonth() - totalM);
  return d.toLocaleDateString('pt-BR');
};

/* parse de data DD/MM/AAAA → idade {anos, meses} */
window.vtBirthToAge = function (br) {
  const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  const b = new Date(+m[3], +m[2] - 1, +m[1]);
  if (isNaN(b)) return null;
  const now = new Date();
  let months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
  if (now.getDate() < b.getDate()) months--;
  if (months < 0) months = 0;
  return { anos: Math.floor(months / 12), meses: months % 12 };
};
/* anos+meses → DD/MM/AAAA (normaliza: 26 meses = 2a 2m) */
window.vtAgeToBirth = function (anos, meses) {
  const total = (parseInt(anos, 10) || 0) * 12 + (parseInt(meses, 10) || 0);
  if (total <= 0) return '';
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - total);
  return d.toLocaleDateString('pt-BR');
};

/* ---- Idade do paciente — FONTE ÚNICA (p44) ----
   Sem alternador Data/Manual: a data de nascimento calcula a idade e o
   resultado é editável NO PRÓPRIO CAMPO (tocar → digitar anos/meses/dias).
   A idade digitada grava em `idade` com `idadeManual: true` e tem
   precedência sobre o cálculo em TODAS as telas (window.vtAgeText);
   a data continua gravada. Trocar a data limpa o ajuste manual; limpar
   a edição volta ao cálculo. Zero nunca é idade válida e a data de
   nascimento nunca é futura. Teto de sanidade: VT_IDADE_MAX_ANOS.
   (p53) Ao salvar, a idade digitada é CONVERTIDA à forma canônica:
   o valor é totalizado em dias (1 mês = 30 dias) e re-decomposto —
   60 dias viram "2 meses", 18 meses viram "1 ano e 6 meses". */
window.VT_IDADE_MAX_ANOS = 50;
window.vtAgeParts = function (br) {
  const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  const b = new Date(+m[3], +m[2] - 1, +m[1]);
  if (isNaN(b)) return null;
  const n = new Date();
  const b0 = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  const n0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (b0 > n0) return null;
  let months = (n0.getFullYear() - b0.getFullYear()) * 12 + (n0.getMonth() - b0.getMonth());
  if (n0.getDate() < b0.getDate()) months--;
  if (months < 0) months = 0;
  let anchor = new Date(b0.getFullYear(), b0.getMonth() + months, b0.getDate());
  if (anchor > n0) { months--; anchor = new Date(b0.getFullYear(), b0.getMonth() + months, b0.getDate()); }
  const dias = Math.max(0, Math.round((n0 - anchor) / 864e5));
  return { anos: Math.floor(months / 12), meses: months % 12, dias: dias, hoje: b0.getTime() === n0.getTime() };
};
window.vtAgeFormat = function (p) {
  if (!p) return '';
  if (p.hoje) return 'Nasceu hoje';
  const a = p.anos || 0, me = p.meses || 0, d = p.dias || 0;
  if (a > 0) { const sa = a === 1 ? '1 ano' : a + ' anos'; return me > 0 ? sa + ' e ' + (me === 1 ? '1 mês' : me + ' meses') : sa; }
  if (me > 0) return me === 1 ? '1 mês' : me + ' meses';
  if (d > 0) return d === 1 ? '1 dia' : d + ' dias';
  return '';
};
window.vtAgeFormatCurta = function (p) {
  if (!p) return '';
  if (p.hoje) return 'hoje';
  if ((p.anos || 0) > 0) return (p.meses || 0) > 0 ? p.anos + 'a ' + p.meses + 'm' : p.anos + 'a';
  if ((p.meses || 0) > 0) return p.meses + 'm';
  if ((p.dias || 0) > 0) return p.dias + 'd';
  return '';
};
window.vtAgeParseText = function (txt) {
  const s = (txt || '').toString().toLowerCase();
  const a = s.match(/(\d+)\s*anos?\b/);
  const me = s.match(/(\d+)\s*m[eê]s/);
  const d = s.match(/(\d+)\s*dias?\b/);
  if (!a && !me && !d) { const n = s.match(/^\s*(\d+)\s*$/); return n ? { anos: +n[1], meses: 0, dias: 0 } : null; }
  return { anos: a ? +a[1] : 0, meses: me ? +me[1] : 0, dias: d ? +d[1] : 0 };
};
/* ---- Conversão da idade MANUAL à forma canônica (p53) ----
   O valor digitado no editor (anos/meses/dias) é totalizado em dias
   com a convenção 1 mês = 30 dias (a dos exemplos: 60 dias = 2 meses,
   180 dias = 6 meses) e re-decomposto: anos = total ÷ 360, resto em
   meses de 30 dias e dias. A forma canônica usa as MESMAS palavras do
   vtAgeFormat (1 ano/anos, 1 mês/meses, 1 dia/dias), ligadas como
   lista ("1 ano e 6 meses"; "1 ano, 1 mês e 10 dias") — é a mesma
   gramática da idade calculada, sem um segundo formato no app.
   Diferença consciente: a idade da DATA segue o vtAgeFormat (que
   mostra anos+meses ou meses ou dias, pelo calendário); a manual
   canônica preserva o resto em dias ao lado dos meses porque foi o
   usuário quem informou aqueles dias (75 dias = "2 meses e 15 dias"). */
window.vtAgeTotalDias = function (p) {
  if (!p) return 0;
  return (parseInt(p.anos, 10) || 0) * 360 + (parseInt(p.meses, 10) || 0) * 30 + (parseInt(p.dias, 10) || 0);
};
window.vtAgeFromDias = function (total) {
  const t = Math.max(0, parseInt(total, 10) || 0);
  const anos = Math.floor(t / 360);
  const resto = t - anos * 360;
  const meses = Math.floor(resto / 30);
  return { anos: anos, meses: meses, dias: resto - meses * 30 };
};
window.vtAgeCanonFormat = function (p) {
  const c = window.vtAgeFromDias(window.vtAgeTotalDias(p));
  const pedacos = [];
  if (c.anos > 0) pedacos.push(c.anos === 1 ? '1 ano' : c.anos + ' anos');
  if (c.meses > 0) pedacos.push(c.meses === 1 ? '1 mês' : c.meses + ' meses');
  if (c.dias > 0) pedacos.push(c.dias === 1 ? '1 dia' : c.dias + ' dias');
  if (!pedacos.length) return '';
  if (pedacos.length === 1) return pedacos[0];
  return pedacos.slice(0, -1).join(', ') + ' e ' + pedacos[pedacos.length - 1];
};
/* Texto manual JÁ gravado → forma canônica, para registros salvos
   antes da conversão valerem a mesma regra em todas as telas.
   Só converte quando o texto tem unidade explícita (ano/mês/dia);
   texto livre legado sem unidade fica exatamente como está. */
window.vtAgeCanonFromText = function (txt) {
  const s = (txt || '').toString().toLowerCase();
  if (!/(anos?|m[eê]s|dias?)/.test(s)) return '';
  const p = window.vtAgeParseText(s);
  if (!p) return '';
  return window.vtAgeCanonFormat(p);
};
/* p57 (achado 6 da QA p55): teto de idade UNIFICADO. Antes a via da
   data no salvar barrava só acima de 50 ANOS CHEIOS (50 anos e
   11 meses passava), o texto manual barrava por meses totais e o
   editor manual barrava por dias totais — três medidas do mesmo
   teto. Agora é UM critério só, o do total (o que o editor da p53
   já usava), medido pelo vtAgeTotalDias na convenção canônica
   (ano = 360 dias, mês = 30 dias): total acima de 50 anos bloqueia
   em TODOS os caminhos (editor, salvar pela data, salvar pela idade
   manual e modal rápido); 50 anos exatos passam. */
window.vtAgeOverMax = function (p) {
  if (!p) return false;
  return window.vtAgeTotalDias(p) > (window.VT_IDADE_MAX_ANOS || 50) * 360;
};
/* FONTE ÚNICA da idade exibida: manual (se houver) > cálculo da data > texto legado */
window.vtAgeText = function (patient, curta) {
  if (!patient) return '';
  if (patient.idadeManual && patient.idade) {
    if (!curta) return window.vtAgeCanonFromText(patient.idade) || patient.idade;
    return window.vtAgeFormatCurta(window.vtAgeParseText(patient.idade)) || patient.idade;
  }
  const parts = window.vtAgeParts(patient.birth);
  if (parts) return curta ? window.vtAgeFormatCurta(parts) : window.vtAgeFormat(parts);
  return patient.idade || '';
};
window.vtBirthInFuture = function (br) {
  const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return false;
  const b = new Date(+m[3], +m[2] - 1, +m[1]);
  if (isNaN(b)) return false;
  const n = new Date();
  return b.getTime() > new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
};

function VtAgeField({ birth, idade, idadeManual, onBirth, onIdade, onIdadeManual, error }) {
  const [editing, setEditing] = React.useState(false);
  const [eA, setEA] = React.useState('');
  const [eM, setEM] = React.useState('');
  const [eD, setED] = React.useState('');
  const [err, setErr] = React.useState('');
  const [dateErr, setDateErr] = React.useState('');
  const toISO = (br) => { const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
  const todayISO = () => { const n = new Date(); const p = (x) => String(x).padStart(2, '0'); return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`; };
  const parts = window.vtAgeParts(birth);
  const display = idadeManual && idade ? (window.vtAgeCanonFromText(idade) || idade) : (parts ? window.vtAgeFormat(parts) : (idade || '—'));

  const onDate = (e) => {
    const v = e.target.value; // yyyy-mm-dd
    if (!v) { setDateErr(''); onBirth(''); if (!idadeManual) onIdade(''); return; }
    if (v > todayISO()) { setDateErr('Data de nascimento não pode ser no futuro.'); return; }
    setDateErr('');
    const [y, mo, d] = v.split('-');
    const br = `${d}/${mo}/${y}`;
    onBirth(br);
    if (onIdadeManual) onIdadeManual(false);
    const ag = window.vtAgeParts(br);
    onIdade(ag ? window.vtAgeFormat(ag) : '');
  };
  const startEdit = () => {
    const base = (idadeManual ? window.vtAgeParseText(idade) : null) || parts || window.vtAgeParseText(idade) || { anos: 0, meses: 0, dias: 0 };
    setEA(base.anos ? String(base.anos) : '');
    setEM(base.meses ? String(base.meses) : '');
    setED(base.dias ? String(base.dias) : '');
    setErr('');
    setEditing(true);
  };
  const confirmEdit = () => {
    const a = parseInt(eA, 10) || 0, me = parseInt(eM, 10) || 0, d = parseInt(eD, 10) || 0;
    const touched = eA !== '' || eM !== '' || eD !== '';
    if (!touched) { // limpar a edição → volta a valer o cálculo pela data
      if (onIdadeManual) onIdadeManual(false);
      onIdade(parts ? window.vtAgeFormat(parts) : '');
      setEditing(false); return;
    }
    /* p53: totaliza o digitado (1 mês = 30 dias) e grava JÁ convertido
       à forma canônica — 60 dias salvam como "2 meses", 18 meses como
       "1 ano e 6 meses". Zero e teto valem sobre o total convertido. */
    const totalDias = window.vtAgeTotalDias({ anos: a, meses: me, dias: d });
    if (totalDias <= 0) { setErr('A idade não pode ser zero — informe ao menos 1 dia, 1 mês ou 1 ano.'); return; }
    if (window.vtAgeOverMax({ anos: a, meses: me, dias: d })) { setErr(`Idade máxima: ${window.VT_IDADE_MAX_ANOS} anos.`); return; }
    const txt = window.vtAgeCanonFormat({ anos: a, meses: me, dias: d });
    /* Se o valor convertido é exatamente o que a data já calcula
       (ex.: digitou 60 dias e a data dá "2 meses"), NÃO vira manual:
       a idade continua seguindo a data, como na p44. */
    const sameAsCalc = !!parts && txt === window.vtAgeFormat(parts);
    onIdade(txt);
    if (onIdadeManual) onIdadeManual(!sameAsCalc);
    setEditing(false);
  };
  const clearManual = () => {
    if (onIdadeManual) onIdadeManual(false);
    onIdade(parts ? window.vtAgeFormat(parts) : '');
    setEditing(false);
  };

  return (
    <div className="vt-age-block">
      <div className="vt-age-head">
        <span className="vt-age-title">Idade do Animal</span>
        {idadeManual ? <span className="vt-age-tag">idade informada manualmente</span> : null}
      </div>
      <div className="vt-age-body">
        <div>
          <input type="date" className="vt-age-date" value={toISO(birth)} max={todayISO()} onChange={onDate} />
          {dateErr ? <div className="vt-age-err">{dateErr}</div> : null}
        </div>
        {editing ? (
          <div className="vt-age-editbox">
            <div className="vt-age-manual">
              <label><input type="number" inputMode="numeric" min="0" value={eA} placeholder="0" onChange={(e) => setEA(e.target.value)} /><span>Anos</span></label>
              <label><input type="number" inputMode="numeric" min="0" value={eM} placeholder="0" onChange={(e) => setEM(e.target.value)} /><span>Meses</span></label>
              <label><input type="number" inputMode="numeric" min="0" value={eD} placeholder="0" onChange={(e) => setED(e.target.value)} /><span>Dias</span></label>
            </div>
            {err ? <div className="vt-age-err">{err}</div> : null}
            <div className="vt-age-actions">
              <button type="button" className="vt-age-ok" onClick={confirmEdit}>OK</button>
              <button type="button" className="vt-age-cancel" onClick={() => setEditing(false)}>Cancelar</button>
              {idadeManual && birth ? <button type="button" className="vt-age-cancel" onClick={clearManual}>Usar cálculo da data</button> : null}
            </div>
          </div>
        ) : (
          <button type="button" className="vt-age-result vt-age-result-btn" onClick={startEdit} title="Toque para editar a idade">
            <span className="vt-age-result-l">IDADE{idadeManual ? ' (MANUAL)' : ' CALCULADA'}</span>
            <span className="vt-age-result-v">{display}</span>
            <span className="vt-age-edit-hint">toque para editar</span>
          </button>
        )}
      </div>
      {error ? <div className="vt-age-err">{error}</div> : null}
    </div>
  );
}
window.VtAgeField = VtAgeField;

/* ---- Bloco de endereço reutilizável (CEP→ViaCEP, completo) ----
   value = { cep, street, num, complement, district, city, state }
   onChange(patchObj) recebe o objeto atualizado inteiro. */

/* compõe os campos vindos do ViaCEP sobre o endereço ATUAL (cur), sem
   duplicar nem mesclar trechos: para cada campo, o valor do ViaCEP só
   entra se o campo estiver vazio ou contiver exatamente o que a consulta
   anterior pôs (auto); texto digitado pelo usuário é preservado e valor
   vazio do ViaCEP nunca apaga o campo. */
function vtCepCompose(cur, j, auto) {
  const pick = (field, via) => {
    const c = (cur && cur[field]) || '';
    const au = (auto && auto[field]) || '';
    if (!via) return c;
    if (!c || c === au) return via;
    return c;
  };
  return {
    street: pick('street', j.logradouro),
    district: pick('district', j.bairro),
    city: pick('city', j.localidade),
    state: pick('state', j.uf),
  };
}
function VtAddress({ value, onChange, label }) {
  const a = value || {};
  const [msg, setMsg] = React.useState('');
  // espelho do endereço mais recente: a resposta do ViaCEP é composta sobre
  // ele — nunca sobre um snapshot de antes do await (era o que mesclava o
  // logradouro com o texto que o usuário continuava digitando)
  const addrRef = React.useRef(a); addrRef.current = a;
  const autoRef = React.useRef({});   // últimos valores postos pela consulta
  const cepSeqRef = React.useRef(0);  // descarta resposta de consulta superada
  const set = (k) => (v) => onChange({ ...addrRef.current, [k]: v });
  const onCep = async (v) => {
    onChange({ ...addrRef.current, cep: v });
    const d = (window.onlyD ? window.onlyD(v) : v.replace(/\D/g, ''));
    if (d.length !== 8) { setMsg(''); return; }
    const seq = ++cepSeqRef.current;
    setMsg('Buscando endereço...');
    try {
      const res = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const j = await res.json();
      if (seq !== cepSeqRef.current) return; // outra consulta assumiu
      if (j.erro) { setMsg('CEP não encontrado.'); return; }
      const cur = addrRef.current || {};
      const curD = (window.onlyD ? window.onlyD(cur.cep || '') : (cur.cep || '').replace(/\D/g, ''));
      if (curD !== d) return; // o CEP do campo mudou enquanto buscava
      const filled = vtCepCompose(cur, j, autoRef.current);
      autoRef.current = filled;
      onChange({ ...cur, ...filled });
      setMsg('Endereço preenchido ✓');
    } catch (e) { if (seq === cepSeqRef.current) setMsg('Não foi possível consultar o CEP (offline?).'); }
  };
  return (
    <div>
      <div className="vt-form-sec">{label || 'Endereço'} {msg ? <span className="vt-cep-msg">{msg}</span> : null}</div>
      <div className="vt-form-row">
        <VtField label="CEP" value={a.cep} onChange={onCep} mask="cep" placeholder="00000-000" width="22%" />
        <VtField label="Rua" value={a.street} onChange={set('street')} width="50%" limit={120} />
        <VtField label="Número" value={a.num} onChange={set('num')} width="12%" mask="digits" limit={10} />
        <VtField label="Complemento" value={a.complement} onChange={set('complement')} placeholder="Apto, bloco" width="12%" limit={60} />
      </div>
      <div className="vt-form-row">
        <VtField label="Bairro" value={a.district} onChange={set('district')} width="34%" limit={60} />
        <VtField label="Cidade" value={a.city} onChange={set('city')} width="46%" limit={60} />
        <VtField label="Estado" value={a.state} onChange={set('state')} width="14%" mask="uf" validate="uf" />
      </div>
    </div>
  );
}
window.VtAddress = VtAddress;
