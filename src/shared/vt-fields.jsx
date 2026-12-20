/* ============================================================
   VetTooth Pro — campos inteligentes (máscaras + validação)
   Exposto em window: máscaras e componentes de campo
   ============================================================ */
const { useState: vtUseState, useRef: vtUseRef, useEffect: vtUseEffect } = React;

/* ---------------- máscaras ---------------- */
const onlyD = (s) => (s || '').replace(/\D/g, '');

function maskCPF(v) {
  const d = onlyD(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}
function maskCNPJ(v) {
  const d = onlyD(v).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}
function maskPhone(v) {
  const d = onlyD(v).slice(0, 11);
  if (d.length <= 10) {
    return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  }
  return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}
function maskCEP(v) {
  const d = onlyD(v).slice(0, 8);
  return d.replace(/^(\d{5})(\d)/, '$1-$2');
}
function maskDate(v) {
  const d = onlyD(v).slice(0, 8);
  return d.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2})\/(\d{2})(\d)/, '$1/$2/$3');
}
function maskMoney(v) {
  // Os dígitos digitados são tratados como REAIS, não centavos: 350 → R$ 350,00.
  // Os centavos só entram quando o usuário digita a vírgula (ex.: 350,50 → R$ 350,50).
  let s = String(v == null ? '' : v).replace(/[^\d,]/g, '');
  if (!s) return '';
  const parts = s.split(',');
  const intNum = parseInt(parts[0] || '0', 10) || 0;
  const intFmt = intNum.toLocaleString('pt-BR');
  if (parts.length === 1) return 'R$ ' + intFmt;
  const dec = parts.slice(1).join('').slice(0, 2);
  return 'R$ ' + intFmt + ',' + dec;
}
function maskWeight(v) {
  const d = onlyD(v);
  if (!d) return '';
  const n = parseInt(d, 10) / 10;
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' kg';
}
/* ---- Peso (p44): o formato GRAVADO continua "4,5 kg" (canônico, o mesmo
   que maskWeight produz e que ficha/lista/wizard/anestesia já leem).
   A correção é da ENTRADA: campo numérico puro, "kg" é sufixo visual
   fora do valor, backspace apaga dígito a dígito, teto por espécie. ---- */
function vtParseWeight(v) {
  if (v == null) return null;
  /* p55 (QA): leitura em pt-BR de verdade — a MESMA doutrina de
     separadores do parseQty deste arquivo. O parse antigo trocava só a
     primeira '.' e a primeira ',' (String.replace com string só troca
     a 1ª ocorrência) e o parseFloat parava no segundo separador:
     "3.000,0 kg" (o formato que o próprio vtFormatWeight grava para
     3000 kg) era lido como 3 kg — o erro de peso máximo sumia e o
     salvar passava com o peso lido 1000x menor. Agora: com '.' e ','
     juntos, '.' é milhar e ',' é decimal; só ',' = decimal; '.' em
     grupos de 3 = milhar; '.' sozinho fora desse padrão = decimal. */
  let s = String(v).replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.indexOf(',') >= 0) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}
function vtFormatWeight(n) {
  if (n == null || isNaN(n)) return '';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' kg';
}
/* p73 (Bloco 7): exibição de peso a partir do valor GRAVADO — fonte
   única. O gravado canônico já é "4,5 kg" (vtFormatWeight), mas
   registros legados guardam "5,3"/"10" (sem unidade) e o PesoModal
   grava "850 g"; telas que somavam " kg" por conta própria produziam
   "30,0 kg kg" e as que mostravam o cru exibiam sem unidade. Aqui:
   lê com o vtParseWeight, trata gramas como o vtParsePesoKg já faz
   ("850 g" → 0,9 kg) e devolve SEMPRE "N,N kg". Ilegível → devolve a
   string crua (nunca inventa número); vazio → ''. */
function vtPesoDisplay(v) {
  if (v == null || v === '') return '';
  const s = String(v).trim();
  if (!s) return '';
  const gramas = /g\s*$/i.test(s) && !/kg\s*$/i.test(s);
  const n = vtParseWeight(s);
  if (n == null) return s;
  return vtFormatWeight(gramas ? n / 1000 : n);
}
/* p73 (Bloco 7): rótulo ÚNICO do status do atendimento — a ficha, o
   PDF da ficha, o cabeçalho do prontuário e a Atividade recente do
   Dashboard achatavam tudo que não era 'finalizado' em "Em andamento"
   (atendimento 'agendado' aparecia como em andamento). Vocabulário =
   o dos pills de vt-atendimentos (statusCard). */
function vtAtStatusLabel(s) {
  switch (s) {
    case 'finalizado': return 'Concluído';
    case 'em_andamento': case 'em-andamento': return 'Em andamento';
    case 'agendado': return 'Agendado';
    case 'confirmado': return 'Confirmado';
    case 'aguardando': return 'Aguardando';
    case 'arquivado': return 'Arquivado';
    case 'cancelado': return 'Cancelado';
    default: return s ? String(s) : 'Agendado';
  }
}
/* p73 (Bloco 7): ASA em UM formato só — o curto ('ASA I'…'ASA VI', o
   dos ASA_CLASSES e o que ficha/PDF comparam). Os selects do cadastro
   ofereciam o rótulo longo ("ASA I — Saudável") e o gravavam ao
   tocar; aqui o longo vira curto na leitura e na gravação. Sem
   correspondência → ''. */
function vtAsaCurto(v) {
  const m = String(v == null ? '' : v).match(/ASA\s*([IVX]+)/i);
  return m ? 'ASA ' + m[1].toUpperCase() : '';
}
function vtWeightMax(species) {
  const s = (species || '').toLowerCase();
  if (s.includes('cão') || s.includes('cao') || s.includes('gato') || s.includes('canin') || s.includes('felin')) return 100;
  return 2000; // cavalo e qualquer outra espécie: teto seguro p/ animal grande
}
function vtWeightError(value, species) {
  if (!value) return '';
  const n = vtParseWeight(value);
  if (n == null) return 'Peso inválido.';
  if (n <= 0) return 'O peso deve ser maior que zero.';
  const max = vtWeightMax(species);
  if (n > max) return 'Peso máximo para esta espécie: ' + max.toLocaleString('pt-BR') + ' kg.';
  return '';
}
/* digitação do peso: só dígitos e UMA vírgula, 1 casa decimal (granularidade atual).
   p57 (achados 7 e 8 da QA p55):
   - ponto em grupos de 3 é MILHAR, a mesma gramática do leitor
     vtParseWeight: colar "1.500" entra como 1500 (antes TODO '.' virava
     ',' no sanitize e o colado era lido como 1,5 kg). Ponto fora desse
     padrão (ex.: "1.5" digitado) continua virando vírgula decimal —
     "1,5" segue valendo 1,5.
   - SEM corte silencioso de dígitos: a parte inteira não é mais
     truncada em 4 dígitos (digitar 30000 virava 3000 sem avisar).
     Valor acima do teto da espécie é sinalizado pelo vtWeightError
     (mensagem sob o campo) e barrado no salvar, como no resto do app. */
function vtWeightSanitize(raw) {
  let s = String(raw == null ? '' : raw).replace(/[^\d.,]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, '');
  else s = s.replace(/\./g, ',');
  const i = s.indexOf(',');
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/,/g, '').slice(0, 1);
  return s;
}
function VtWeightField({ label, value, onChange, species, width, required, error }) {
  const [editing, setEditing] = vtUseState(false);
  const [text, setText] = vtUseState('');
  const num = vtParseWeight(value);
  const shown = editing ? text : (num == null ? '' : String(num).replace('.', ','));
  const liveErr = error ? '' : vtWeightError(value, species);
  const handle = (raw) => {
    const s2 = vtWeightSanitize(raw);
    setText(s2);
    if (!s2) { onChange(''); return; }
    const n = vtParseWeight(s2);
    onChange(n == null ? '' : vtFormatWeight(n));
  };
  return (
    <label className="vtf" style={width ? { width } : undefined}>
      <span className="vtf-label">{label || 'Peso'}{required && <i className="vtf-req">*</i>}</span>
      <span className="vtf-inputwrap">
        <input
          className={`vtf-input${(error || liveErr) ? ' invalid' : ''}`}
          type="text" inputMode="decimal" value={shown} placeholder="0,0"
          onFocus={() => { setText(num == null ? '' : String(num).replace('.', ',')); setEditing(true); }}
          onBlur={() => setEditing(false)}
          onChange={(e) => handle(e.target.value)}
        />
        <span className="vtf-suffix">kg</span>
      </span>
      {(error || liveErr) && <span className="vtf-err">{error || liveErr}</span>}
    </label>
  );
}
/* Rodada Limites & Padrões (p45): máscara ÚNICA de documento —
   CPF ou CNPJ conforme a quantidade de dígitos. É o mesmo
   comportamento do maskDocBR do cadastro de usuário (p40,
   vt-login.jsx), agora na fonte única (vt-fields) para todos os
   formulários usarem o mesmo componente. */
function maskDoc(v) {
  const d = onlyD(v).slice(0, 14);
  if (d.length <= 11) return maskCPF(d);
  return maskCNPJ(d);
}
/* UF: só letras, maiúsculas, no máximo 2 (p45). */
function maskUF(v) {
  return String(v || '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2);
}
/* Tetos de referência por tipo de campo (p45) — a tabela completa
   vive na AUDITORIA da rodada; estes são os valores nomeados que os
   formulários podem referenciar em vez de repetir o número. */
const VtLimites = {
  pessoa: 80, paciente: 60, raca: 50, pelagem: 40,
  rua: 120, numero: 10, complemento: 60, bairro: 60, cidade: 60,
  email: 254, clinica: 80, razaoSocial: 120, itemServico: 80,
  descricaoCurta: 120, rotulo: 60, busca: 100, pix: 140, url: 120,
  inscricao: 30, registro: 20, planoSaude: 60, planoNumero: 30,
};

function maskCRMV(v) {
  // CRMV-SP 12345
  let s = (v || '').toUpperCase();
  const m = s.match(/([A-Z]{0,2})\s*(\d{0,6})/);
  const uf = (m && m[1]) || '';
  const num = (m && m[2]) || '';
  return ('CRMV-' + uf + (num ? ' ' + num : '')).replace(/CRMV-\s/, 'CRMV-');
}

/* ---------------- quantidades (Rodada Unidades, 2026-12-11) ----------------
   Quantidade aceita DECIMAL com vírgula pt-BR. O defeito antigo: os
   campos de quantidade usavam onlyD (só dígitos), então digitar "9,5"
   virava "95" em silêncio (erro de 10×). maskQty preserva o separador
   decimal durante a digitação; parseQty interpreta "9,5" e "9.5" como
   9.5 — nunca como 95. */
function maskQty(v) {
  let s = String(v == null ? '' : v).replace(/[^\d.,]/g, '');
  const i = s.search(/[.,]/);
  if (i >= 0) {
    const head = s.slice(0, i + 1);
    const tail = s.slice(i + 1).replace(/[^\d]/g, '').slice(0, 3);
    s = head + tail;
  }
  return s;
}
function parseQty(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0;
  let s = String(v).trim().replace(/[^\d.,-]/g, '');
  if (!s || s === '-' || s === '.' || s === ',') return 0;
  const neg = s.charAt(0) === '-';
  s = s.replace(/-/g, '');
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
    s = s.replace(/\./g, '').replace(',', '.'); // '1.234,56': ponto = milhar
  } else if (s.indexOf(',') >= 0) {
    s = s.replace(',', '.'); // '9,5': vírgula = decimal
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // '1.234': grupos de 3 = milhar (idem parseMoney)
  }
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round((neg ? -n : n) * 1000) / 1000;
}
/* Conteúdo por embalagem de um produto de estoque: quantas unidades de
   uso há em 1 embalagem de compra (ex.: caixa de luvas = 100 un;
   frasco de Detomidina = 10 mL). Item legado sem o campo = 1 (o custo
   cadastrado já é por unidade de uso e o saldo já está nela). */
function conteudoOf(item) {
  if (!item) return 1;
  const c = parseQty(item.conteudo);
  return c > 0 ? c : 1;
}

/* ---------------- validação ---------------- */
function validCPF(v) {
  const c = onlyD(v);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += parseInt(c[i], 10) * (10 - i);
  let r = (s * 10) % 11; if (r === 10) r = 0;
  if (r !== parseInt(c[9], 10)) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += parseInt(c[i], 10) * (11 - i);
  r = (s * 10) % 11; if (r === 10) r = 0;
  return r === parseInt(c[10], 10);
}
function validCNPJ(v) {
  const c = onlyD(v);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const calc = (base) => {
    let len = base.length - 7, sum = 0;
    for (let i = base.length; i >= 1; i--) {
      sum += parseInt(base[base.length - i], 10) * len--;
      if (len < 2) len = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(c.slice(0, 12));
  const d2 = calc(c.slice(0, 12) + d1);
  return c === c.slice(0, 12) + '' + d1 + d2;
}
function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || ''); }
/* p55 (QA): data BR ESTRITA — a máscara 'date' só formata os dígitos e
   aceitava "31/02/2025" ou "99/99/9999" como se fossem datas. Esta é a
   checagem de calendário real (mês 1-12, dia válido no mês/ano,
   bissexto) para os formulários validarem no salvar o que o campo de
   data se propõe a guardar. */
function vtValidDateBR(v) {
  const m = String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const d = +m[1], mo = +m[2], y = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}
/* p57 (achados 1-4 da QA p55): completude dos campos opcionais — a
   regra é "se preencheu, preenche completo/válido"; vazio continua
   livre (quem barra é o salvar, com estas MESMAS funções).
   - VT_UFS/vtValidUF: as 27 UFs reais (a máscara 'uf' só garantia
     2 letras quaisquer: "XX" passava).
   - vtPhoneComplete: DDD + número = 10 (fixo) ou 11 (celular) dígitos.
   - vtCepComplete: 8 dígitos. vtChipComplete: 15 dígitos (o padrão
     que o próprio campo do microchip anuncia). */
const VT_UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
function vtValidUF(v) { return VT_UFS.indexOf(String(v || '').trim().toUpperCase()) >= 0; }
function vtPhoneComplete(v) { const d = onlyD(v); return d.length === 10 || d.length === 11; }
function vtCepComplete(v) { return onlyD(v).length === 8; }
function vtChipComplete(v) { return onlyD(v).length === 15; }

/* p70 (Bloco 6) — vínculo por ID, não por nome. O ID que o registro
   tiver (patientId / atId / tutorId / clientId) é a via principal;
   o nome vira fallback NORMALIZADO (trim + caixa + espaços) e só
   vale SEM ambiguidade: se o nome é de mais de um paciente do
   workspace, o registro sem ID não é atribuído a nenhum deles
   (homônimos — os dois "Thor" — nunca trocam financeiro/agenda),
   salvo quando a própria transação traz o responsável e ele
   desempata. Caso real: a transação 'Belinha ' (espaço no fim)
   não achava a paciente 'Belinha' e R$ 180 pendentes sumiam da
   ficha — o trim do fallback resolve sem tocar no dado gravado. */
function vtNormNome(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' '); }
function vtNomeEq(a, b) { const x = vtNormNome(a); return !!x && x === vtNormNome(b); }
function vtPacienteUnicoPorNome(nome, patients) {
  const n = vtNormNome(nome);
  if (!n) return null;
  const hits = (patients || []).filter((p) => p && vtNormNome(p.name) === n);
  return hits.length === 1 ? hits[0] : null;
}
/* A transação t é do paciente p? ctx: { atIds:Set(ids dos
   atendimentos de p), patients:[todos], atById:{id:atendimento} }.
   atId que resolve para atendimento de OUTRO paciente VETA o
   fallback por nome (o ID já disse de quem é). */
function vtTxDoPaciente(t, p, ctx) {
  if (!t || !p) return false;
  if (t.patientId) return t.patientId === p.id;
  const atIds = ctx && ctx.atIds;
  if (t.atId && atIds && atIds.has(t.atId)) return true;
  if (t.atId && ctx && ctx.atById) {
    const at = ctx.atById[t.atId];
    if (at && at.patientId && at.patientId !== p.id) return false;
  }
  if (t.patient && vtNomeEq(t.patient, p.name)) {
    const all = (ctx && ctx.patients) || null;
    if (!all) return true;
    const unico = vtPacienteUnicoPorNome(t.patient, all);
    if (unico) return unico.id === p.id;
    if (t.owner && p.owner) return vtNomeEq(t.owner, p.owner);
    return false;
  }
  return false;
}
/* O evento de agenda ev é do paciente p? (mesma régua da transação:
   patientId do evento manda; nome é fallback sem ambiguidade) */
function vtEventoDoPaciente(ev, p, ctx) {
  if (!ev || !p) return false;
  if (ev.patientId) return ev.patientId === p.id;
  if (ev.patient && vtNomeEq(ev.patient, p.name)) {
    const all = (ctx && ctx.patients) || null;
    if (!all) return true;
    const unico = vtPacienteUnicoPorNome(ev.patient, all);
    if (unico) return unico.id === p.id;
    if (ev.owner && p.owner) return vtNomeEq(ev.owner, p.owner);
    return false;
  }
  return false;
}
/* p70 (Bloco 6) — cidade ÚNICA do responsável: a fonte é o endereço
   (address.city); o campo avulso `city` é o legado e só vale quando
   o endereço não tem cidade (nos dados reais os dois coincidem). */
function vtCidadeDoResponsavel(o) { if (!o) return ''; return (o.address && o.address.city) || o.city || ''; }

const EMAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com', 'uol.com.br', 'bol.com.br'];

/* ---------------- componente de campo ---------------- */
function VtField({ label, value, onChange, mask, validate, type = 'text', placeholder, width, hint, required, suffix, error, limit }) {
  const apply = (raw) => {
    let v = raw;
    if (mask === 'cpf') v = maskCPF(raw);
    else if (mask === 'cnpj') v = maskCNPJ(raw);
    else if (mask === 'doc') v = maskDoc(raw);
    else if (mask === 'digits') v = onlyD(raw).slice(0, limit || 10);
    else if (mask === 'uf') v = maskUF(raw);
    else if (mask === 'phone') v = maskPhone(raw);
    else if (mask === 'cep') v = maskCEP(raw);
    else if (mask === 'date') v = maskDate(raw);
    else if (mask === 'money') v = maskMoney(raw);
    else if (mask === 'weight') v = maskWeight(raw);
    else if (mask === 'crmv') v = maskCRMV(raw);
    onChange(v);
  };
  let state = null;
  if (value) {
    if (validate === 'cpf') state = validCPF(value);
    else if (validate === 'cnpj') state = validCNPJ(value);
    else if (validate === 'email') state = validEmail(value);
    else if (validate === 'uf') state = vtValidUF(value);
  }
  return (
    <label className="vtf" style={width ? { width } : undefined}>
      <span className="vtf-label">{label}{required && <i className="vtf-req">*</i>}</span>
      <span className="vtf-inputwrap">
        <input
          className={`vtf-input${state === false ? ' invalid' : ''}${state === true ? ' valid' : ''}`}
          type={type} value={value || ''} placeholder={placeholder}
          maxLength={limit || undefined}
          onChange={(e) => apply(e.target.value)}
        />
        {suffix && <span className="vtf-suffix">{suffix}</span>}
        {state === true && <span className="vtf-check ok">✓</span>}
        {state === false && <span className="vtf-check bad">✕</span>}
      </span>
      {hint && !error && <span className="vtf-hint">{hint}</span>}
      {error && <span className="vtf-err">{error}</span>}
      {state === false && validate === 'email' && <span className="vtf-err">Email inválido</span>}
      {state === false && validate === 'uf' && <span className="vtf-err">UF inválida</span>}
      {state === false && validate === 'cpf' && <span className="vtf-err">CPF inválido</span>}
      {state === false && validate === 'cnpj' && <span className="vtf-err">CNPJ inválido</span>}
    </label>
  );
}

/* Campo de email com autocomplete de domínio */
function VtEmailField({ label, value, onChange, width, required, error }) {
  const [open, setOpen] = vtUseState(false);
  const suggestions = (() => {
    const v = value || '';
    const at = v.indexOf('@');
    if (at < 0) return [];
    const local = v.slice(0, at);
    const domPart = v.slice(at + 1).toLowerCase();
    if (!local) return [];
    return EMAIL_DOMAINS.filter((d) => d.startsWith(domPart) && d !== domPart).slice(0, 6).map((d) => local + '@' + d);
  })();
  const state = value ? validEmail(value) : null;
  return (
    <label className="vtf" style={width ? { width } : undefined}>
      <span className="vtf-label">{label}{required && <i className="vtf-req">*</i>}</span>
      <span className="vtf-inputwrap">
        <input
          className={`vtf-input${state === false ? ' invalid' : ''}${state === true ? ' valid' : ''}`}
          type="text" value={value || ''} placeholder="nome@email.com" maxLength={254}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
        {state === true && <span className="vtf-check ok">✓</span>}
        {state === false && <span className="vtf-check bad">✕</span>}
        {open && suggestions.length > 0 && (
          <span className="vtf-suggest">
            {suggestions.map((s) => (
              <button key={s} type="button" className="vtf-suggest-item" onMouseDown={(e) => { e.preventDefault(); onChange(s); setOpen(false); }}>{s}</button>
            ))}
          </span>
        )}
      </span>
      {error && <span className="vtf-err">{error}</span>}
    </label>
  );
}

/* Campo CPF/CNPJ único (p45): máscara pela quantidade de dígitos
   (maskDoc — a mesma do cadastro de usuário da p40). A validação de
   dígito verificador só é EXIBIDA quando validate é passado — onde o
   formulário já validava DV (ex.: cadastro de usuário), o bloqueio
   continua na função de gravação dele; este campo não inventa
   rejeição nova em formulário que não tinha. */
function VtDocField({ label, value, onChange, width, required, validate }) {
  const d = onlyD(value);
  let state = null;
  if (validate && value) {
    if (d.length === 11) state = validCPF(value);
    else if (d.length === 14) state = validCNPJ(value);
  }
  return (
    <label className="vtf" style={width ? { width } : undefined}>
      <span className="vtf-label">{label}{required && <i className="vtf-req">*</i>}</span>
      <span className="vtf-inputwrap">
        <input
          className={`vtf-input${state === false ? ' invalid' : ''}${state === true ? ' valid' : ''}`}
          type="text" value={value || ''} placeholder="CPF ou CNPJ" inputMode="numeric"
          onChange={(e) => onChange(maskDoc(e.target.value))}
        />
        {state === true && <span className="vtf-check ok">✓</span>}
        {state === false && <span className="vtf-check bad">✕</span>}
      </span>
      {state === false && <span className="vtf-err">CPF/CNPJ inválido</span>}
    </label>
  );
}

/* Campo WhatsApp com botão de abrir */
function VtWhatsField({ label, value, onChange, width, error }) {
  const num = onlyD(value);
  return (
    <label className="vtf" style={width ? { width } : undefined}>
      <span className="vtf-label">{label}</span>
      <span className="vtf-inputwrap">
        <input className={`vtf-input${error ? ' invalid' : ''}`} value={value || ''} placeholder="(00) 00000-0000"
          onChange={(e) => onChange(maskPhone(e.target.value))} />
        <a className={`vtf-whats${num.length >= 10 ? '' : ' disabled'}`}
          href={num.length >= 10 ? `https://wa.me/55${num}` : undefined} target="_blank" rel="noreferrer"
          title="Abrir WhatsApp">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.7 4.8-1.3A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-2.8.7.8-2.7-.2-.3A8 8 0 1 1 12 20zm4.4-5.6c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.8 1-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7.3 7.3 0 0 1-1.4-1.7c-.1-.2 0-.4.1-.5l.4-.4.2-.4a.5.5 0 0 0 0-.5l-.8-1.9c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11 11 0 0 0 4.3 3.8c2.6 1 2.6.7 3.1.7a2.5 2.5 0 0 0 1.7-1.2 2 2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z" /></svg>
        </a>
      </span>
      {error && <span className="vtf-err">{error}</span>}
    </label>
  );
}

Object.assign(window, {
  maskCPF, maskCNPJ, maskPhone, maskCEP, maskDate, maskMoney, maskWeight, maskCRMV,
  maskDoc, maskUF, VtLimites,
  validCPF, validCNPJ, validEmail, vtValidDateBR, vtValidUF, vtPhoneComplete, vtCepComplete, vtChipComplete, VT_UFS, onlyD, VtField, VtEmailField, VtWhatsField, VtDocField,
  vtNormNome, vtNomeEq, vtPacienteUnicoPorNome, vtTxDoPaciente, vtEventoDoPaciente, vtCidadeDoResponsavel,
  vtMaskQty: maskQty, vtParseQty: parseQty, vtConteudo: conteudoOf,
  vtParseWeight, vtFormatWeight, vtPesoDisplay, vtAtStatusLabel, vtAsaCurto, vtWeightMax, vtWeightError, vtWeightSanitize, VtWeightField,
});

/* ---------------- toast global ---------------- */
(function () {
  function ensureHost() {
    let h = document.getElementById('vt-toast-host');
    if (!h) { h = document.createElement('div'); h.id = 'vt-toast-host'; document.body.appendChild(h); }
    return h;
  }
  window.vtToast = function (msg, kind) {
    const host = ensureHost();
    const el = document.createElement('div');
    const isErr = kind === 'err' || kind === 'error';
    const isWarn = kind === 'warn' || kind === 'warning';
    el.className = 'vt-toast ' + (isErr ? 'err' : isWarn ? 'warn' : 'ok');
    el.textContent = (isErr ? '✕  ' : isWarn ? '⚠  ' : '✓  ') + msg;
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 250); }, isErr ? 3800 : 2600);
  };
})();

/* ---------------- confirmação global (modal do app) ---------------- */
(function () {
  let aberto = false;
  window.vtConfirm = function (message, opts) {
    opts = opts || {};
    if (aberto) return Promise.resolve(false);
    aberto = true;
    return new Promise((resolve) => {
      const bg = document.createElement('div');
      bg.className = 'fin-modal-bg';
      const box = document.createElement('div');
      box.className = 'fin-modal';
      box.style.width = '440px';
      const x = document.createElement('button');
      x.className = 'fin-modal-x';
      x.textContent = '×';
      const h = document.createElement('h3');
      h.textContent = opts.title || 'Confirmação';
      const p = document.createElement('p');
      p.textContent = message;
      const actions = document.createElement('div');
      actions.className = 'fin-modal-actions';
      actions.style.marginTop = '12px';
      const btnCancel = document.createElement('button');
      btnCancel.className = 'vt-btn-ghost';
      btnCancel.textContent = opts.cancelLabel || 'Cancelar';
      const btnOk = document.createElement('button');
      btnOk.className = 'vt-btn-primary';
      btnOk.style.background = 'var(--red)';
      btnOk.textContent = opts.confirmLabel || 'Confirmar';
      actions.appendChild(btnCancel);
      actions.appendChild(btnOk);
      box.appendChild(x);
      box.appendChild(h);
      box.appendChild(p);
      box.appendChild(actions);
      bg.appendChild(box);
      const done = (v) => { document.removeEventListener('keydown', onKey, true); bg.remove(); aberto = false; resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') done(false); };
      bg.addEventListener('click', () => done(false));
      box.addEventListener('click', (e) => e.stopPropagation());
      x.addEventListener('click', () => done(false));
      btnCancel.addEventListener('click', () => done(false));
      btnOk.addEventListener('click', () => done(true));
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(bg);
    });
  };
})();
