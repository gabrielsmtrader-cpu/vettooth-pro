/* ============================================================
   VetTooth Pro — Pacientes (lista + perfil + cadastro)
   ============================================================ */
function speciesIcon(sp) {
  if (sp === 'Cavalo') return 'M4 14c1-4 4-6 8-6s7 2 8 6c-2 1-3 3-3 5h-3v-3l-2 1-2-1v3H5c0-2-1-4-1-5z';
  return 'paw';
}
function StatusPill({ status }) {
  const map = { 'Ativo': ['var(--green)', 'var(--green-t)'], 'Inativo': ['var(--amber)', 'var(--amber-t)'], 'Óbito': ['var(--muted)', '#eef1f5'] };
  const [c, bg] = map[status] || map['Ativo'];
  return <span className="vt-pill" style={{ color: c, background: bg }}>{status}</span>;
}
/* p50 — paciente NÃO-ATIVO não pode ser usado: óbito, arquivado ou
   inativo ficam bloqueados para ações NOVAS (agendar, iniciar consulta,
   novo atendimento, novo exame). Histórico continua abrindo normal.
   Fonte única do bloqueio: vtPatientBlockMsg devolve a mensagem pronta
   (com o caminho de volta — editar o cadastro e reativar/desarquivar)
   ou '' quando o paciente pode ser usado. */
window.vtPatientBlockMsg = function (p) {
  if (!p) return '';
  if (p.status === 'Óbito') return 'Paciente em óbito — não é possível agendar nem atender. Se foi um engano, edite o cadastro e altere o status.';
  if (p.status === 'Arquivado') return 'Paciente arquivado — desarquive no cadastro (Editar) para voltar a atender.';
  if (p.status === 'Inativo') return 'Paciente inativo — reative no cadastro (Editar) para voltar a atender.';
  return '';
};
window.vtPatientBlocked = function (p) { return !!window.vtPatientBlockMsg(p); };
function SpeciesTag({ sp }) {
  return <span className="vt-sp-tag">{sp}</span>;
}
function speciesGlyph(sp) {
  const s = (sp || '').toLowerCase();
  if (/gato|felin/.test(s)) return '🐱';
  if (/cavalo|equ|égua|potr/.test(s)) return '🐴';
  if (/boi|vaca|bovin|bezerr|novilh/.test(s)) return '🐮';
  if (/ave|p[aá]ssaro|calop|periqu|papag|cana|arara|galinha/.test(s)) return '🐦';
  if (/coelho/.test(s)) return '🐰';
  if (/roedor|hamster|porqu|chinch|gerbil|rato/.test(s)) return '🐹';
  if (/r[eé]ptil|jabuti|tartar|iguana|gecko|jiboia/.test(s)) return '🦎';
  return '🐶';
}
function speciesColor(sp) {
  const s = (sp || '').toLowerCase();
  if (/gato|felin/.test(s)) return '#e6f0fb';
  if (/cavalo|equ/.test(s)) return '#f0e8df';
  if (/bovin|boi|vaca/.test(s)) return '#eaf6ed';
  if (/ave/.test(s)) return '#fef3e2';
  if (/coelho/.test(s)) return '#fbe9f1';
  return '#e2f4f3';
}
function PetAvatar({ p, lg }) {
  const cls = `vt-pet-avatar${lg ? ' lg' : ''}`;
  if (p.photo && typeof p.photo === 'string' && p.photo.startsWith('data:')) {
    return <span className={cls} style={{ backgroundImage: `url(${p.photo})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />;
  }
  // sem foto cadastrada → ilustração da espécie/raça
  return <span className={cls} style={{ background: speciesColor(p.species), fontSize: lg ? 30 : 17 }}>{speciesGlyph(p.species)}</span>;
}

function PatientsList({ patients, onOpen, onNew }) {
  const [q, setQ] = vtUseState('');
  const [sp, setSp] = vtUseState('Todos');
  const [vet, setVet] = vtUseState('Todos');
  const [st, setSt] = vtUseState('Todos');
  const [orig, setOrig] = vtUseState('Todos'); // p29: origem — Cadastrados × Volantes
  const [layout, setLayout] = vtUseState('grid');
  const [exp, setExp] = vtUseState(null);
  const d = (window.VtStore && window.VtStore.getData()) || {};
  const ats = d.atendimentos || [];
  const vets = (window.vtVets ? window.vtVets() : []).map((v) => v.name);
  const vetOf = (p) => { const a = ats.filter((x) => x.patientId === p.id).slice(-1)[0]; return a ? (a.vet || '').replace('M.V. ', '') : ''; };
  const list = patients.filter((p) => {
    const hay = [p.name, p.species, p.breed, p.id, (window.vtPacienteCode ? window.vtPacienteCode(p) : ''), p.owner, p.chip, p.parceiraNome, p.volante ? 'volante' : ''].filter(Boolean).join(' ').toLowerCase();
    return (sp === 'Todos' || p.species === sp) &&
    (orig === 'Todos' || (orig === 'Volantes' ? !!p.volante : !p.volante)) &&
    (vet === 'Todos' || vetOf(p) === vet) &&
    (st === 'Todos' || (st === 'Ativo' ? p.status !== 'Inativo' && p.status !== 'Óbito' && p.status !== 'Arquivado' : p.status === st)) &&
    (!q.trim() || hay.includes(q.trim().toLowerCase()));
  }).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR'));
  const emoji = (s) => { s = (s || '').toLowerCase(); if (/gato|felin/.test(s)) return '🐈'; if (/cavalo|equ|égua|potr/.test(s)) return '🐴'; if (/boi|vaca|bovin/.test(s)) return '🐄'; if (/ave|p[aá]ssaro|calop|periqu|papag|arara/.test(s)) return '🐦'; if (/coelho/.test(s)) return '🐰'; if (/r[eé]ptil|jabuti|tartar|iguana/.test(s)) return '🦎'; return '🐕'; };
  const ageOf = (p) => { if (window.vtAgeText) return window.vtAgeText(p, true) || '—'; if (p.birth && window.vtBirthToAge) { const a = window.vtBirthToAge(p.birth); if (a) return `${a.anos}a ${a.meses}m`; } return p.idade || '—'; };
  const histOf = (p) => ats.filter((a) => a.patientId === p.id).sort((a, b) => (b.id || '').localeCompare(a.id || '')).slice(0, 3);
  const ag = d.agendaAppts || [];
  const fmtNext = (iso) => window.vtDate ? window.vtDate(iso) : (iso ? (() => { const dd = new Date(iso + 'T00:00:00'); return `${dd.getDate()}/${String(dd.getMonth() + 1).padStart(2, '0')}/${dd.getFullYear()}`; })() : '');
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  const nextOf = (p) => (window.vtProximosAgendamentos ? window.vtProximosAgendamentos(p, d, 1) : [])[0]; // p70: regra única (a da ficha) — antes era a regra fraca: nome exato, só data, incluindo realizado
  return (
    <div>
      <div className="vt-page-head vt-head-row">
        <div><h1>Pacientes</h1><p>{patients.length} {patients.length === 1 ? 'animal cadastrado' : 'animais cadastrados'} · {list.length} no filtro</p></div>
        <button className="vt-btn-primary" onClick={onNew}><VtIcon name="plus" size={17} /> Novo paciente</button>
      </div>
      <div className="vt-toolbar-row" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="vt-search inline">
          <VtIcon name="search" size={17} />
          <input placeholder="Buscar por nome, espécie, raça, responsável ou ID..." value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="vtf" style={{ flex: 'none', width: 150 }}><span className="vtf-inputwrap"><select className="vtf-input" value={sp} onChange={(e) => setSp(e.target.value)}>{['Todos', 'Cão', 'Gato', 'Cavalo', 'Bovino', 'Ave', 'Coelho', 'Roedor', 'Réptil'].map((s) => <option key={s}>{s}</option>)}</select></span></label>
        <label className="vtf" style={{ flex: 'none', width: 170 }}><span className="vtf-inputwrap"><select className="vtf-input" value={vet} onChange={(e) => setVet(e.target.value)}><option>Todos</option>{vets.map((v) => <option key={v}>{v}</option>)}</select></span></label>
        <label className="vtf" style={{ flex: 'none', width: 140 }}><span className="vtf-inputwrap"><select className="vtf-input" value={st} onChange={(e) => setSt(e.target.value)}>{['Todos', 'Ativo', 'Inativo', 'Arquivado', 'Óbito'].map((s) => <option key={s}>{s}</option>)}</select></span></label>
        <label className="vtf" style={{ flex: 'none', width: 150 }}><span className="vtf-inputwrap"><select className="vtf-input" value={orig} onChange={(e) => setOrig(e.target.value)}>{['Todos', 'Cadastrados', 'Volantes'].map((s) => <option key={s}>{s}</option>)}</select></span></label>
        <div className="vt-viewtoggle">
          <button className={layout === 'grid' ? 'on' : ''} onClick={() => setLayout('grid')} title="Grade"><VtIcon name="grid" size={16} /></button>
          <button className={layout === 'list' ? 'on' : ''} onClick={() => setLayout('list')} title="Lista"><VtIcon name="receipt" size={16} /></button>
        </div>
      </div>

      {layout === 'grid' ? (
        <div className="vt-pat-grid">
          {list.map((p, idx) => {
            const hist = histOf(p);
            const nx = nextOf(p);
            const hasPhoto = p.photo && typeof p.photo === 'string' && p.photo.startsWith('data:');
            return (
              <div key={p.id + '-' + idx} className="vt-card vt-pat-card">
                <button className="vt-pat-card-main" onClick={() => onOpen(p)}>
                  <span className="vt-pat-emoji" style={hasPhoto ? { backgroundImage: `url(${p.photo})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: speciesColor(p.species) }}>
                    {hasPhoto ? '' : (p.name[0] || '?').toUpperCase()}
                    <span className="vt-pat-emoji-badge">{emoji(p.species)}</span>
                  </span>
                  <span className="vt-pat-info">
                    <b>{p.name} <StatusPill status={p.status} /></b>
                    <i>{p.species} · {p.breed || '—'}</i>
                    {p.volante && <span className="vt-tag amber" style={{ alignSelf: 'flex-start', marginTop: 2 }}>🏥 Volante · {p.parceiraNome || 'Clínica parceira'}</span>}
                    <span className="vt-pat-sub"><b className="vt-pac-code">{window.vtPacienteCode ? window.vtPacienteCode(p) : p.id}</b> · {ageOf(p)} · Responsável: {p.owner || '—'}</span>
                    <span className={`vt-pat-next${nx ? '' : ' none'}`}><VtIcon name="calendar" size={13} /> {nx ? `Próximo: ${fmtNext(nx.date)}` : 'Sem agendamento'}</span>
                  </span>
                </button>
                <div className="vt-pat-foot">
                  <button className="vt-pat-exp" onClick={() => setExp(exp === p.id ? null : p.id)}>{exp === p.id ? 'Ocultar histórico' : 'Histórico resumido'} <VtIcon name="chevron" size={13} /></button>
                  <span className="vt-muted" style={{ fontSize: 11.5 }}>Últ. visita {fmtDate(p.lastVisit) || '—'}</span>
                </div>
                {exp === p.id && (
                  <div className="vt-pat-hist">
                    {hist.length === 0 ? <p className="vt-muted" style={{ fontSize: 12.5, margin: 0 }}>Sem atendimentos registrados.</p> : hist.map((a, i) => (
                      <div key={i} className="vt-pat-hist-row"><span className="dot" style={{ background: a.vetColor || 'var(--teal)' }} /><div><b>{a.type || 'Atendimento'}</b><i>{a.date || ''}{a.procedure ? ' · ' + a.procedure : ''}</i></div></div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {list.length === 0 && <div className="vt-empty-row">Nenhum paciente encontrado.</div>}
        </div>
      ) : (
        <div className="vt-card vt-table-card">
          <div className="vt-table">
            <div className="vt-tr vt-th">
              <span>Paciente</span><span>Espécie</span><span>Raça</span><span>Idade</span><span>Responsável</span><span>Status</span>
            </div>
            {list.map((p, idx) => (
              <button key={p.id + '-' + idx} className="vt-tr vt-row-btn" onClick={() => onOpen(p)}>
                <span className="vt-cell-name">
                  <PetAvatar p={p} />
                  <span><b>{p.name}</b><i className="vt-id">{window.vtPacienteCode ? window.vtPacienteCode(p) : p.id}</i>{p.volante && <em className="vt-tag amber" style={{ marginLeft: 6, fontStyle: 'normal' }}>Volante · {p.parceiraNome || 'Clínica parceira'}</em>}</span>
                </span>
                <span><SpeciesTag sp={p.species} /></span>
                <span className="vt-muted">{p.breed}</span>
                <span className="vt-muted">{ageOf(p)}</span>
                <span>{p.owner}</span>
                <span><StatusPill status={p.status} /></span>
              </button>
            ))}
            {list.length === 0 && <div className="vt-empty-row">Nenhum paciente encontrado.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function InfoTile({ label, value }) {
  return <div className="vt-info-tile"><span className="vt-info-label">{label}</span><span className="vt-info-value">{value || '—'}</span></div>;
}
function Chips({ items, empty, tone }) {
  if (!items || !items.length) return <span className="vt-muted">{empty}</span>;
  return <span className="vt-chip-row">{items.map((i, k) => <span key={k} className={`vt-tag ${tone || ''}`}>{i}</span>)}</span>;
}

/* ── p66 — fusão no salvar (auditoria de Paciente, A1/S1): o salvar da
   EDIÇÃO parte do registro existente e sobrescreve SÓ os campos que o
   formulário conhece; todo o resto do registro (vitals, anexos,
   examResults, tutorId, volante/parceira, lastVisit, card, aggressive,
   flag odontograma e qualquer campo que a tela não conheça) é
   PRESERVADO. Antes, o salvar montava um registro novo só com os
   campos da tela e o addPatient substituía o inteiro — corrigir um
   telefone apagava o histórico clínico do paciente. */
function vtMergePatientSave(initial, built, owners) {
  if (!initial || !initial.id) return built;
  const out = { ...initial, ...built };
  // campos que o formulário NÃO edita (ele os reinicia ao montar o
  // registro): vale o que está no registro existente.
  out.odontograma = initial.odontograma; // o formulário grava sempre false
  if (initial.lastVisit) out.lastVisit = initial.lastVisit; // o formulário grava sempre 'Novo'
  if (initial.card) out.card = initial.card; // o formulário grava sempre ''
  // tutorId: mesmo responsável → preserva; trocou → resolve pelo cadastro
  if (built.owner === initial.owner) {
    if (initial.tutorId != null) out.tutorId = initial.tutorId;
  } else {
    const reg = (owners || []).find((o) => o.name === built.owner);
    out.tutorId = reg ? reg.id : null;
  }
  // propriedade (equino): chave que o objeto montado não traz (undefined)
  // vem do registro — a tela não apaga o que ela não conhece.
  if (built.property && initial.property) {
    const mp = { ...built.property };
    Object.keys(initial.property).forEach((k) => { if (mp[k] === undefined) mp[k] = initial.property[k]; });
    Object.keys(mp).forEach((k) => { if (mp[k] === undefined) mp[k] = ''; });
    out.property = mp;
  } else if (built.property) {
    const np = {};
    Object.keys(built.property).forEach((k) => { np[k] = built.property[k] === undefined ? '' : built.property[k]; });
    out.property = np;
  }
  return out;
}
window.vtMergePatientSave = vtMergePatientSave;

/* ── p66 — transferência de paciente (responsável e/ou propriedade)
   como função pura sobre o workspace: devolve { patients, owners,
   propriedades, updated } sem tocar no store (quem chama grava).
   Regras:
   - o histórico acompanha o PACIENTE (atendimentos são por patientId e
     as fichas agregam por `owner` na leitura): nada é copiado nem
     apagado — o paciente some da ficha do responsável antigo, aparece
     na do novo e os totais recalculam sozinhos;
   - os dados de contato GRAVADOS no paciente são os do responsável:
     ao trocar de responsável, passam a ser os do NOVO (do cadastro
     dele; se ele só existe derivado de outro paciente, os daquele
     paciente; se é nome novo sem cadastro, ficam vazios) — nunca os
     do antigo, como acontecia (a ficha seguia com CPF/telefone do
     vendedor depois da venda);
   - cavalo que muda de propriedade NÃO carrega o endereço da antiga:
     a propriedade de destino é reconstruída do cadastro de
     propriedades ou de outro cavalo que já está nela;
   - o cadastro de propriedades ganha a propriedade de destino se ela
     ainda não existe, e NUNCA tem o seu responsável sobrescrito pela
     transferência (num haras de hotelaria cada cavalo tem um dono —
     o responsável DA PROPRIEDADE é outra pessoa). */
function vtTransferPatientData(d, patient, novoTutor, novaProp, newOwnerObj) {
  const list = ((d && d.patients) || []).slice();
  let owners = ((d && d.owners) || []).slice();
  let propriedades = ((d && d.propriedades) || []).slice();
  const p = patient;
  const oldOwnerName = p.owner;
  // BUG 5A (comportamento preservado): materializa o tutor antigo no
  // cadastro se ele só existia derivado de paciente, para não sumir
  // ao perder o último animal vinculado.
  if (oldOwnerName && oldOwnerName !== novoTutor && !owners.some((o) => o.name === oldOwnerName)) {
    owners = [{ id: 'C-' + String(Date.now()).slice(-3), code: window.vtNextClienteCode ? window.vtNextClienteCode() : '', name: oldOwnerName, cpf: p.cpf || '—', phone: (p.phone && p.phone !== '—') ? p.phone : (p.whats || '—'), phone2: p.phone2 || '', whats: p.whats || '', email: p.email || '—', city: (p.address && p.address.city) || '—', address: p.address || null, type: 'PF' }, ...owners];
  }
  // localiza (ou cria) o novo responsável
  let novoId = null;
  let targetOwner = null;
  if (newOwnerObj && newOwnerObj.name) {
    const ex = owners.find((o) => o.name === newOwnerObj.name);
    if (ex) { novoId = ex.id; targetOwner = ex; }
    else {
      const o = { id: 'C-' + String(Date.now()).slice(-3) + Math.floor(Math.random() * 90 + 10), code: window.vtNextClienteCode ? window.vtNextClienteCode() : '', name: newOwnerObj.name.trim(), cpf: '—', phone: newOwnerObj.phone || '—', phone2: '', whats: newOwnerObj.phone || '', email: '—', city: '—', address: null, type: 'PF' };
      owners = [o, ...owners]; novoId = o.id; targetOwner = o;
    }
  } else {
    const t = owners.find((o) => o.name === novoTutor);
    if (t) { novoId = t.id; targetOwner = t; }
  }
  // contato embutido no paciente = dados do responsável (só mexe se trocou)
  const emptyAddr = { cep: '', street: '', district: '', num: '', complement: '', city: '', state: '' };
  let contact = null;
  if (novoTutor && novoTutor !== oldOwnerName) {
    if (targetOwner) {
      contact = {
        cpf: (targetOwner.cpf && targetOwner.cpf !== '—') ? targetOwner.cpf : '',
        phone: (targetOwner.phone && targetOwner.phone !== '—') ? targetOwner.phone : '',
        phone2: targetOwner.phone2 || '',
        whats: targetOwner.whats || '',
        email: (targetOwner.email && targetOwner.email !== '—') ? targetOwner.email : '',
        ownerBirth: targetOwner.birth || '',
        address: targetOwner.address ? { ...emptyAddr, ...targetOwner.address } : { ...emptyAddr },
      };
    } else {
      const srcP = list.find((x) => x.owner === novoTutor && x.id !== p.id) || null;
      if (srcP) {
        contact = { cpf: srcP.cpf || '', phone: srcP.phone || '', phone2: srcP.phone2 || '', whats: srcP.whats || '', email: srcP.email || '', ownerBirth: srcP.ownerBirth || '', address: srcP.address ? { ...emptyAddr, ...srcP.address } : { ...emptyAddr } };
      } else {
        contact = { cpf: '', phone: '', phone2: '', whats: '', email: '', ownerBirth: '', address: { ...emptyAddr } };
      }
    }
  }
  // propriedade (equino): trocar o nome reconstrói o objeto da destino
  const isHorse = p.species === 'Cavalo';
  let newProp = p.property;
  const curPropName = (p.property && p.property.name) || '';
  if (isHorse && novaProp != null && novaProp !== curPropName) {
    const reg = propriedades.find((pr) => (pr.name || pr.nome) === novaProp);
    const sib = list.find((x) => x.id !== p.id && x.property && x.property.name === novaProp);
    if (reg) newProp = { name: novaProp, owner: reg.owner || '', phone: reg.phone || '', cep: reg.cep || '', street: reg.street || '', num: reg.num || '', complement: reg.complement || '', district: reg.district || '', city: reg.city || '', state: reg.state || '' };
    else if (sib) newProp = { ...sib.property };
    else newProp = { name: novaProp, owner: '', phone: '', cep: '', street: '', num: '', complement: '', district: '', city: '', state: '' };
    if (!reg) {
      propriedades = [{ id: 'PR-' + Date.now().toString(36), name: novaProp, owner: newProp.owner || '', phone: newProp.phone || '' }, ...propriedades];
    }
  }
  const updated = { ...p, ...(contact || {}), owner: novoTutor || p.owner, tutorId: novoId, property: newProp };
  const patients = list.map((x) => (x.id === p.id ? updated : x));
  return { patients, owners, propriedades, updated };
}
window.vtTransferPatientData = vtTransferPatientData;

function TransferModal({ patient, onClose, onTransfer }) {
  const d = (window.VtStore && window.VtStore.getData()) || {};
  // todos os responsáveis: cadastrados + derivados dos pacientes
  const ownersAll = (() => {
    const out = (d.owners || []).slice();
    (d.patients || []).forEach((p) => { if (p.owner && !out.some((o) => o.name === p.owner)) out.push({ id: 'C-auto-' + p.id, name: p.owner, phone: p.phone || p.whats || '', _fromPatient: true }); });
    return out.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR'));
  })();
  // propriedades: cadastradas + derivadas de pacientes equinos
  const propsAll = (() => {
    const set = new Set();
    (d.propriedades || []).forEach((p) => { const nm = p && (p.name || p.nome); if (nm) set.add(nm); });
    (d.patients || []).forEach((p) => { if (p.property && p.property.name) set.add(p.property.name); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  })();
  const isHorse = patient.species === 'Cavalo';

  const [q, setQ] = vtUseState('');
  const [tutor, setTutor] = vtUseState(patient.owner || '');
  const [creating, setCreating] = vtUseState(false);
  const [newName, setNewName] = vtUseState('');
  const [newPhone, setNewPhone] = vtUseState('');
  const [propQ, setPropQ] = vtUseState('');
  const [prop, setProp] = vtUseState((patient.property && patient.property.name) || '');

  const filtered = ownersAll.filter((o) => o.name.toLowerCase().includes(q.toLowerCase().trim()));
  const propFiltered = propsAll.filter((p) => p.toLowerCase().includes(propQ.toLowerCase().trim()));

  const confirm = () => {
    let tutorName = tutor;
    let newOwnerObj = null;
    if (creating) {
      if (!newName.trim()) { window.vtToast('Informe o nome do novo responsável.', 'err'); return; }
      tutorName = newName.trim();
      newOwnerObj = { name: tutorName, phone: newPhone || '' };
    }
    if (!tutorName) { window.vtToast('Selecione ou cadastre um responsável.', 'err'); return; }
    onTransfer(tutorName, isHorse ? (prop || propQ || null) : null, newOwnerObj);
  };

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal vt-xfer-modal" onClick={(e) => e.stopPropagation()}>
        <button className="fin-modal-x" onClick={onClose}>×</button>
        <h3>Transferir {patient.name}</h3>
        <p>Vincule o paciente a outro responsável{isHorse ? ' e/ou propriedade' : ''}. O responsável atual permanece cadastrado mesmo sem animais.</p>

        <div className="vt-xfer-sec">Responsável</div>
        {tutor && !creating && (
          <div className="vt-xfer-chip"><span><b>{tutor}</b>{tutor === patient.owner ? <i> (atual)</i> : null}</span><button className="vt-link" onClick={() => setTutor('')}>Trocar</button></div>
        )}
        {!tutor && !creating && (
          <>
            <div className="vt-search inline" style={{ margin: '2px 0 8px' }}><VtIcon name="search" size={16} /><input autoFocus placeholder="Buscar responsável cadastrado…" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="vt-xfer-list">
              {filtered.map((o) => (
                <button key={o.id} className="vt-xfer-item" onClick={() => { setTutor(o.name); setCreating(false); }}>
                  <span className="vt-xfer-av">{(o.name[0] || '?').toUpperCase()}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><b>{o.name}</b>{o.phone ? <i>{o.phone}</i> : null}</span>
                  <VtIcon name="chevron" size={15} />
                </button>
              ))}
              {filtered.length === 0 && <p className="pr-empty">Nenhum responsável encontrado.</p>}
              <button className="vt-xfer-new" onClick={() => { setCreating(true); setNewName(q); }}><VtIcon name="plus" size={14} /> Cadastrar novo responsável</button>
            </div>
          </>
        )}
        {creating && (
          <div className="vt-xfer-create">
            <div className="vt-form-row" style={{ margin: 0 }}>
              <VtField label="Nome do responsável" value={newName} onChange={setNewName} placeholder="Nome completo" width="56%" required />
              <VtField label="Telefone / WhatsApp" value={newPhone} onChange={(v) => setNewPhone(window.maskPhone ? window.maskPhone(v) : v)} placeholder="(00) 00000-0000" width="40%" />
            </div>
            <button className="vt-link" style={{ marginTop: 8 }} onClick={() => { setCreating(false); setNewName(''); setNewPhone(''); }}>← Escolher um já cadastrado</button>
          </div>
        )}

        {isHorse && (
          <>
            <div className="vt-xfer-sec">Propriedade</div>
            {prop ? (
              <div className="vt-xfer-chip"><span><b>{prop}</b>{prop === (patient.property && patient.property.name) ? <i> (propriedade atual)</i> : null}</span><button className="vt-link" onClick={() => { setProp(''); setPropQ(''); }}>Trocar</button></div>
            ) : (
              <>
                <div className="vt-search inline" style={{ margin: '2px 0 8px' }}><VtIcon name="search" size={16} /><input placeholder="Buscar ou digitar nova propriedade…" value={propQ} maxLength={80} onChange={(e) => setPropQ(e.target.value)} /></div>
                <div className="vt-xfer-list">
                  {propFiltered.map((p) => (
                    <button key={p} className="vt-xfer-item" onClick={() => setProp(p)}>
                      <span className="vt-xfer-av" style={{ background: '#92633b' }}>🐴</span>
                      <span style={{ flex: 1, minWidth: 0 }}><b>{p}</b></span>
                      <VtIcon name="chevron" size={15} />
                    </button>
                  ))}
                  {propQ.trim() && !propsAll.some((p) => p.toLowerCase() === propQ.toLowerCase().trim()) && (
                    <button className="vt-xfer-new" onClick={() => setProp(propQ.trim())}><VtIcon name="plus" size={14} /> Usar nova propriedade “{propQ.trim()}”</button>
                  )}
                  {propFiltered.length === 0 && !propQ.trim() && <p className="pr-empty">Nenhuma propriedade cadastrada.</p>}
                </div>
              </>
            )}
          </>
        )}

        <div className="fin-modal-actions" style={{ marginTop: 14 }}>
          <button className="vt-btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="vt-btn-primary" onClick={confirm}><VtIcon name="paw" size={15} /> Transferir</button>
        </div>
      </div>
    </div>
  );
}

/* ---- Gerador de PDF da ficha do paciente ---- */
async function vtGerarFichaPDF(p, ownerData, history, includeInternal) {
  const clinica = (window.VtStore && window.VtStore.getClinica && window.VtStore.getClinica()) || {};
  const nomeCli = clinica.nome || 'VetTooth Pro';
  const last = history[0] || {};
  const pesoD = window.vtPesoDisplay ? window.vtPesoDisplay(p.weight) : (p.weight || '');
  const asaC = window.vtAsaCurto ? window.vtAsaCurto(p.asa) : (p.asa || '');
  const addrOwner = ownerData.address ? [ownerData.address.street, ownerData.address.num, ownerData.address.district, ownerData.address.city, ownerData.address.state].filter(Boolean).join(', ') : '';
  const tag = (label, val) => val ? `<tr><td style="color:#555;width:140px;padding:3px 8px 3px 0">${label}</td><td style="padding:3px 0"><b>${val}</b></td></tr>` : '';
  const propBlock = (p.species === 'Cavalo' && p.property && p.property.name) ? `
    <div style="background:#f5f0e8;border-radius:8px;padding:12px 16px;margin:16px 0">
      <b style="color:#92633b">🐴 Propriedade: ${p.property.name}</b>
      <table style="margin-top:6px;font-size:13px;border-collapse:collapse">
        ${tag('Responsável', p.property.owner)}
        ${tag('Telefone', p.property.phone)}
        ${tag('Cidade', [p.property.city, p.property.state].filter(Boolean).join(' – '))}
        ${tag('Endereço', [p.property.street, p.property.num].filter(Boolean).join(', '))}
      </table>
    </div>` : '';
  const histRows = history.slice(0, 10).map((h) => `
    <tr style="border-bottom:1px solid #eee">
      <td style="padding:5px 8px">${h.date || '—'}</td>
      <td style="padding:5px 8px">${h.type || 'Atendimento'}</td>
      <td style="padding:5px 8px">${(h.vet || '').replace('M.V. ', '')}</td>
      <td style="padding:5px 8px">${h.status === 'finalizado' ? '✅ Concluído' : h.status === 'cancelado' ? '✖ Cancelado' : '⏳ ' + (window.vtAtStatusLabel ? window.vtAtStatusLabel(h.status) : 'Andamento')}</td>
    </tr>`).join('');
  const internalBlock = includeInternal && p.obsInterna ? `
    <div style="background:#fff3f3;border:1px solid #fca5a5;border-radius:8px;padding:12px 16px;margin:16px 0">
      <b style="color:#dc2626">🔒 Notas Internas (uso clínico)</b>
      <p style="margin:8px 0 0;font-size:13px">${p.obsInterna}</p>
    </div>` : '';
  const html = `
  <div style="font-family:Arial,sans-serif;color:#1a1a2e;padding:32px;max-width:760px;margin:0 auto">
    <div style="display:flex;align-items:center;gap:20px;margin-bottom:24px;border-bottom:2px solid #14a8a0;padding-bottom:16px">
      <div style="width:56px;height:56px;border-radius:50%;background:#14a8a0;color:#fff;font-size:24px;display:flex;align-items:center;justify-content:center">${p.name[0]}</div>
      <div><h1 style="margin:0;font-size:22px">${p.name} <span style="font-size:14px;color:#777">${window.vtPacienteCode ? window.vtPacienteCode(p) : p.id}</span></h1>
        <p style="margin:4px 0 0;font-size:14px;color:#555">${p.species} · ${p.breed} · ${p.sex}${p.neutered ? ' (castrado)' : ''} · ${pesoD || '—'} · Responsável: ${p.owner}</p>
      </div>
      <div style="margin-left:auto;text-align:right;font-size:12px;color:#777"><b>${nomeCli}</b><br>Emitido em ${new Date().toLocaleDateString('pt-BR')}</div>
    </div>
    ${(p.allergies || []).length ? `<div style="background:#fef2f2;border-left:4px solid #dc2626;padding:10px 14px;margin-bottom:16px;border-radius:0 6px 6px 0"><b style="color:#dc2626">⚠ Alergias:</b> ${p.allergies.join(', ')}</div>` : ''}
    ${asaC && asaC !== 'ASA I' ? `<div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:10px 14px;margin-bottom:16px;border-radius:0 6px 6px 0"><b style="color:#d97706">⚠ Risco Anestésico: ${asaC}</b></div>` : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
      <div style="background:#f8fffe;border-radius:8px;padding:14px 16px">
        <b style="font-size:13px;text-transform:uppercase;color:#14a8a0">Dados do Paciente</b>
        <table style="margin-top:8px;font-size:13px;border-collapse:collapse;width:100%">
          ${tag('Nascimento', p.birth)} ${tag('Porte', p.size)} ${tag('Pelagem', p.color)}
          ${tag('Microchip', p.chip)} ${tag('RGA', p.rga)} ${tag('ASA', asaC)}
          ${tag('Convênio', p.plan && p.plan !== '—' ? p.plan : '')}
          ${(p.diseases || []).length ? tag('Doenças crônicas', p.diseases.join(', ')) : ''}
          ${(p.meds || []).length ? tag('Uso contínuo', p.meds.join(', ')) : ''}
        </table>
      </div>
      <div style="background:#f8f8ff;border-radius:8px;padding:14px 16px">
        <b style="font-size:13px;text-transform:uppercase;color:#16395f">Dados do Responsável</b>
        <table style="margin-top:8px;font-size:13px;border-collapse:collapse;width:100%">
          ${tag('CPF', ownerData.cpf)} ${tag('WhatsApp', ownerData.whats)} ${tag('Telefone', ownerData.phone)}
          ${tag('E-mail', ownerData.email)} ${tag('Nascimento', ownerData.birth)}
          ${addrOwner ? tag('Endereço', addrOwner) : tag('Cidade', ownerData.city)}
        </table>
      </div>
    </div>
    ${propBlock}
    ${p.obs ? `<div style="background:#f8fffe;border-radius:8px;padding:12px 16px;margin-bottom:16px"><b>Observações:</b><p style="margin:6px 0 0;font-size:13px">${p.obs}</p></div>` : ''}
    ${internalBlock}
    ${histRows ? `<div style="margin-top:20px"><b style="font-size:13px;text-transform:uppercase;color:#14a8a0">Histórico de Atendimentos</b>
      <table style="width:100%;margin-top:10px;border-collapse:collapse;font-size:13px">
        <tr style="background:#14a8a0;color:#fff"><th style="padding:7px 8px;text-align:left">Data</th><th style="padding:7px 8px;text-align:left">Tipo</th><th style="padding:7px 8px;text-align:left">Veterinário</th><th style="padding:7px 8px;text-align:left">Status</th></tr>
        ${histRows}
      </table></div>` : ''}
    <div style="margin-top:32px;padding-top:16px;border-top:1px solid #eee;font-size:11px;color:#aaa;text-align:center">${nomeCli} · Documento gerado em ${new Date().toLocaleString('pt-BR')}${includeInternal ? ' · CÓPIA CLÍNICA' : ' · CÓPIA PARA O RESPONSÁVEL'}</div>
  </div>`;
  // p61 (E2E §5): a ficha abre na JANELA DE IMPRESSÃO, o mesmo caminho
  // que já funciona no receituário — o caminho antigo entregava um
  // DOWNLOAD silencioso via jsPDF (window.vtGerarPDF) e, quando o
  // navegador descartava o download, o clique parecia não fazer nada.
  const win = window.open('', '_blank');
  if (!win) { window.vtToast('Permita pop-ups para gerar o PDF.', 'err'); return; }
  win.document.write(`<!DOCTYPE html><html><head><title>Ficha – ${p.name}</title><meta charset="utf-8"></head><body style="margin:0">${html}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { try { win.print(); } catch (e) {} }, 600);
  window.vtToast('Ficha aberta — use "Salvar como PDF" na janela de impressão.', 'ok');
}

/* ── p81 — DOCUMENTO do odontograma finalizado ─────────────
   Prévia do PDF gerado sob demanda do exame (window.
   vtOdontoPdfObjectUrl, no wizard): o iframe é o visualizador
   de PDF do navegador — rola, amplia e tem o próprio baixar;
   o botão Baixar PDF chama o download real do arquivo
   (window.vtOdontoBaixarPdf). EDITAR reabre o wizard completo
   com o exame reidratado (o mesmo caminho do Ver laudo). */
function OdoDocPreview({ patient, entry, onClose, onEdit }) {
  const [url, setUrl] = React.useState('');
  const [erro, setErro] = React.useState('');
  React.useEffect(() => {
    let vivo = true; let objUrl = '';
    (async () => {
      if (window.vtOdontoPdfObjectUrl) objUrl = await window.vtOdontoPdfObjectUrl(entry, patient);
      if (!vivo) { if (objUrl) URL.revokeObjectURL(objUrl); return; }
      if (objUrl) setUrl(objUrl);
      else setErro('Não foi possível gerar a prévia do PDF neste aparelho. Use o botão Baixar PDF.');
    })();
    return () => { vivo = false; if (objUrl) URL.revokeObjectURL(objUrl); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const baixar = async () => {
    if (window.vtOdontoBaixarPdf) {
      const ok = await window.vtOdontoBaixarPdf(entry, patient);
      if (ok) window.vtToast && window.vtToast('PDF baixado.', 'ok');
    }
  };
  return (
    <div className="vt-modal-overlay" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="vt-modal" style={{ maxWidth: 880, width: '94vw', height: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div className="vt-modal-hd" style={{ padding: '14px 20px 10px' }}>
          <b>Odontograma — {patient.name} · {entry.date || ''} · PDF v{entry.pdfVersao || 1}</b>
          <button className="vt-modal-x" onClick={onClose}>✕</button>
        </div>
        <div style={{ display: 'flex', gap: 8, padding: '0 20px 12px', flexWrap: 'wrap' }}>
          <button className="vt-btn" style={{ background: 'var(--teal)', color: '#fff' }} onClick={baixar}>⬇ Baixar PDF</button>
          <button className="vt-btn-ghost" onClick={onEdit}>✏️ Editar</button>
          <span style={{ fontSize: 12, color: 'var(--muted)', alignSelf: 'center' }}>Exame finalizado{entry.finalizadoEm ? ' em ' + String(entry.finalizadoEm).slice(8, 10) + '/' + String(entry.finalizadoEm).slice(5, 7) + '/' + String(entry.finalizadoEm).slice(0, 4) : ''} — editar e finalizar de novo gera a próxima versão do documento.</span>
        </div>
        <div style={{ flex: 1, padding: '0 20px 20px', minHeight: 0 }}>
          {url
            ? <iframe title="Prévia do PDF do odontograma" src={url} style={{ width: '100%', height: '100%', border: '1px solid var(--border)', borderRadius: 8, background: '#fff' }} />
            : <p className="pf-empty">{erro || 'Gerando a prévia do PDF…'}</p>}
        </div>
      </div>
    </div>
  );
}

function OdoHistModal({ patient, onClose, onNewOdonto }) {
  /* p77 — fonte única do histórico (workspace + legado). */
  const hist = React.useMemo(() => (window.vtOdontoReadHist ? window.vtOdontoReadHist(patient.id) : []), [patient.id]);
  /* p81 — exame finalizado abre como DOCUMENTO (prévia do PDF). */
  const [docEntry, setDocEntry] = React.useState(null);
  const printEntry = (entry) => {
    // Exames salvos pelo wizard: abre no Step 5 e imprime o PDF fiel ao preview
    if (entry.source === 'wizard' && window._vtOpenOdontoEdit) {
      onClose();
      window._vtOpenOdontoEdit(patient.id, entry.id, entry);
      setTimeout(() => { window.vtPrintOdontoPDF && window.vtPrintOdontoPDF(); }, 800);
      return;
    }
    // Legado: gera HTML simples para odontogramas antigos
    const w = window.open('', '_blank');
    if (!w) return;
    // marks pode ser array [{tooth,label,obs}] ou objeto {toothId:{cond}} dependendo da versão
    const marksArr = Array.isArray(entry.marks)
      ? entry.marks
      : Object.entries(entry.marks || {}).map(([tooth, v]) => ({ tooth, label: v.cond || '—', obs: v.obs || '' }));
    const rows = marksArr.map((m) => `<tr><td>${m.tooth || '—'}</td><td>${m.label || '—'}</td><td>${m.obs || ''}</td></tr>`).join('');
    w.document.write(`<!DOCTYPE html><html><head><title>Odontograma – ${patient.name} – ${entry.date || ''}</title>
<style>body{font-family:Arial,sans-serif;padding:24px;color:#1a1a2e}h2{margin:0 0 4px}p{margin:2px 0 8px;color:#555}table{border-collapse:collapse;width:100%;margin-top:12px}th,td{border:1px solid #ccc;padding:6px 10px;text-align:left}th{background:#f0f4f8}.footer{margin-top:24px;font-size:11px;color:#999}</style>
</head><body>
<h2>Odontograma — ${patient.name}</h2>
<p><b>Data:</b> ${entry.date || '—'} &nbsp;|&nbsp; <b>Médico(a):</b> ${entry.vet || '—'} &nbsp;|&nbsp; <b>Espécie:</b> ${entry.speciesLabel || entry.species || '—'}</p>
${entry.anorm !== undefined ? `<p><b>Alterações detectadas:</b> ${entry.anorm} &nbsp;|&nbsp; <b>Tratamentos:</b> ${entry.tratados || 0}</p>` : ''}
${entry.summary ? `<p><b>Observações:</b> ${entry.summary}</p>` : ''}
${rows ? `<table><thead><tr><th>Dente</th><th>Diagnóstico</th><th>Observação</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
<div class="footer">Dentalis Vet · VetTooth Pro · Gerado em ${new Date().toLocaleDateString('pt-BR')}</div>
</body></html>`);
    w.document.close(); w.print();
  };
  return (
    <div className="vt-modal-overlay" onClick={onClose}>
      <div className="vt-modal" style={{ maxWidth: 680, maxHeight: '82vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="vt-modal-hd">
          <b>Odontogramas — {patient.name}</b>
          <button className="vt-modal-x" onClick={onClose}>✕</button>
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <button className="vt-btn" style={{ background: 'var(--teal)', color: '#fff', marginBottom: 16, marginTop: 12 }} onClick={() => { onClose(); onNewOdonto(patient.id); }}>
            + Novo Odontograma
          </button>
          {hist.length === 0 ? <p className="pf-empty">Nenhum odontograma registrado para este paciente.</p> : hist.map((entry, i) => (
            <div key={entry.id || i} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '12px 16px', marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{entry.date || '—'} {entry.vet && <span style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 13 }}>· {entry.vet}</span>}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  {entry.speciesLabel || entry.species || ''}
                  {entry.anorm !== undefined && ` · ${entry.anorm} alterações`}
                  {entry.tratados ? ` · ${entry.tratados} tratamentos` : ''}
                  {entry.summary ? ` · ${entry.summary}` : ''}
                </div>
                {/* p81 — selo do documento: finalizado = PDF */}
                {entry.source === 'wizard' && (entry.finalizado
                  ? <div style={{ fontSize: 12, marginTop: 4 }}><span style={{ background: '#e6f7f4', color: '#0c7d76', borderRadius: 10, padding: '2px 9px', fontWeight: 700 }}>✓ Finalizado · PDF v{entry.pdfVersao || 1}</span></div>
                  : <div style={{ fontSize: 12, marginTop: 4 }}><span style={{ background: '#fdf3e0', color: '#9a6a12', borderRadius: 10, padding: '2px 9px', fontWeight: 700 }}>Rascunho — concluir no Faturamento para gerar o PDF</span></div>)}
              </div>
              {/* p81 — finalizado: Ver PDF (documento) + Editar
                  (wizard completo). Não finalizado e legado:
                  o botão de sempre. */}
              {entry.source === 'wizard' && entry.finalizado ? (
                <span style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button className="vt-btn-ghost" style={{ whiteSpace: 'nowrap' }} onClick={() => setDocEntry(entry)}>📄 Ver PDF</button>
                  <button className="vt-btn-ghost" style={{ whiteSpace: 'nowrap' }} onClick={() => { onClose(); if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(patient.id, entry.id, entry); }}>Editar</button>
                </span>
              ) : (
                <button className="vt-btn-ghost" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => printEntry(entry)}>🖨 PDF</button>
              )}
            </div>
          ))}
        </div>
      </div>
      {docEntry && <OdoDocPreview patient={patient} entry={docEntry} onClose={() => setDocEntry(null)} onEdit={() => { const en = docEntry; setDocEntry(null); onClose(); if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(patient.id, en.id, en); }} />}
    </div>
  );
}

/* ── Sinais vitais do paciente: HISTÓRICO DATADO de medições ────
   Fontes (mescladas e ordenadas por data, mais recente primeiro):
   1. patient.vitals[] — medições registradas na ficha do paciente
      ou a partir de um atendimento {id, date, time, atId, values};
   2. atendimentos com at.exame preenchido (modelo genérico:
      at.exame[k] = {v, s});
   3. atendimentos odontológicos do modelo anterior (campos soltos
      tempC/fc/fr/tpc/mucosas/hidratacao).
   É o lar dos sinais vitais: as consultas só leem o último registro
   como referência (VitalsRef, em vt-prontuario-exam.jsx). */
function vtParseDateKey(d) {
  const m = String(d || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]);
  const t = Date.parse(d || '');
  return isNaN(t) ? 0 : t;
}
/* Rodada Refinos: autor dos lançamentos clínicos = usuário logado
   (VtStore.currentUser — nome; fallback: e-mail). Usado pelo histórico
   de sinais vitais/peso e pelos resultados de exames da ficha, para
   registrar QUEM lançou cada registro. */
/* p70 (Bloco 6) — regra ÚNICA de "próximo agendamento" do paciente,
   usada pelo cabeçalho da ficha, pelo card "Próximos Agendamentos" e
   pelo selo "Próximo:" da lista (antes eram TRÊS regras: a do
   cabeçalho era a certa desde a p60; o card aceitava o de hoje já
   passado; a lista aceitava realizado e comparava só a data, em
   UTC). A regra: agendamento FUTURO (data + hora, relógio LOCAL) e
   NÃO concluído (status Realizado/Cancelado fora; evento espelhado
   de atendimento finalizado fora; atendimento finalizado ligado
   pelo _agId fora), do paciente por ID (vtEventoDoPaciente: o
   patientId do evento manda, o nome é fallback sem ambiguidade).
   Devolve os eventos ordenados por data+hora (limit fatia). */
window.vtProximosAgendamentos = function (p, data, limit) {
  if (!p) return [];
  const d = data || {};
  const ag = Array.isArray(d.agendaAppts) ? d.agendaAppts : [];
  const ats = Array.isArray(d.atendimentos) ? d.atendimentos : [];
  const atPorId = {};
  ats.forEach((a) => { if (a && a.id) atPorId[a.id] = a; });
  const concluido = (ev) => {
    if (!ev) return true;
    if (ev.status === 'Realizado' || ev.status === 'Cancelado') return true;
    if (ev._mirroredAtId && atPorId[ev._mirroredAtId] && atPorId[ev._mirroredAtId].status === 'finalizado') return true;
    return ats.some((a) => a && a._agId === ev.id && a.status === 'finalizado');
  };
  const agora = new Date();
  const hojeISO = agora.getFullYear() + '-' + String(agora.getMonth() + 1).padStart(2, '0') + '-' + String(agora.getDate()).padStart(2, '0');
  const horaAtual = agora.getHours() + agora.getMinutes() / 60;
  const ctx = { patients: Array.isArray(d.patients) ? d.patients : [] };
  const fut = ag.filter((ev) => ev && !concluido(ev) && window.vtEventoDoPaciente && window.vtEventoDoPaciente(ev, p, ctx))
    .filter((ev) => (ev.date || '') > hojeISO || ((ev.date || '') === hojeISO && (Number(ev.start) || 0) > horaAtual))
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || ((Number(a.start) || 0) - (Number(b.start) || 0)));
  return limit ? fut.slice(0, limit) : fut;
};
window.vtAutorAtual = function () {
  try {
    const u = window.VtStore && window.VtStore.currentUser ? window.VtStore.currentUser() : null;
    return (u && (u.name || u.email)) || '';
  } catch (e) { return ''; }
};
/* Rodada Refinos (item 3): registra um resultado de exame direto na
   FICHA do paciente (patient.examResults) — nome do exame + data +
   resultado digitado e/ou laudo anexado ({nome, kind, size, preview},
   mesmo formato/limite dos anexos da rodada P0) + autor. Devolve o
   registro criado, ou null se inválido/paciente não encontrado. */
window.vtAddExamResult = function (patientId, dados) {
  const nome = String((dados && dados.nome) || '').trim();
  const texto = String((dados && dados.texto) || '').trim();
  const arquivo = (dados && dados.arquivo) || null;
  if (!patientId || !nome || (!texto && !arquivo)) return null;
  const d = window.VtStore && window.VtStore.getData();
  if (!d) return null;
  const list = (d.patients || []).slice();
  const idx = list.findIndex((x) => x.id === patientId);
  if (idx < 0) return null;
  const entry = {
    id: 'EX' + Date.now().toString(36), nome,
    data: (dados && dados.data) || (window.PR ? window.PR.todayBR() : ''),
    texto, arquivo,
    autor: window.vtAutorAtual ? window.vtAutorAtual() : '',
  };
  const np = { ...list[idx] };
  np.examResults = [...(np.examResults || []), entry];
  list[idx] = np;
  window.VtStore.setData({ patients: list });
  return entry;
};
/* Rodada Anexos: anexos diretos da FICHA do paciente
   (patient.anexos) — documentos e fotos que não pertencem a um
   atendimento específico, COM identificação (título do que é o
   arquivo), data e autor. O arquivo usa o mesmo formato dos anexos
   da rodada P0: {nome, kind, size, preview} (preview = data URL),
   achatado na entrada junto de titulo/data/autor. Antes desta
   rodada a ficha não tinha NENHUM envio de arquivo de uso geral:
   as abas Fotos/Arquivos só mostravam, em modo leitura, os anexos
   vindos dos atendimentos. */
window.vtAnexoKind = function (name, type) {
  if (/pdf/i.test(type || '') || /\.pdf$/i.test(name || '')) return 'pdf';
  if (/image/i.test(type || '')) return 'img';
  if (/\.(docx?|txt|rtf)$/i.test(name || '')) return 'doc';
  return 'other';
};
window.vtAnexoFmtSize = function (bytes) {
  return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
};
window.vtAddPatientAnexo = function (patientId, dados) {
  const arquivo = (dados && dados.arquivo) || null;
  if (!patientId || !arquivo || !arquivo.preview) return null;
  const d = window.VtStore && window.VtStore.getData();
  if (!d) return null;
  const list = (d.patients || []).slice();
  const idx = list.findIndex((x) => x.id === patientId);
  if (idx < 0) return null;
  const entry = {
    id: 'AN' + Date.now().toString(36),
    titulo: String((dados && dados.titulo) || '').trim() || arquivo.nome || 'Anexo',
    nome: arquivo.nome || 'arquivo', kind: arquivo.kind || 'other',
    size: arquivo.size || '', preview: arquivo.preview,
    data: (dados && dados.data) || (window.PR ? window.PR.todayBR() : ''),
    autor: window.vtAutorAtual ? window.vtAutorAtual() : '',
  };
  const np = { ...list[idx] };
  np.anexos = [...(np.anexos || []), entry];
  list[idx] = np;
  window.VtStore.setData({ patients: list });
  return entry;
};
/* Abre um arquivo salvo ({preview} em data URL) numa nova aba, via
   blob — o mesmo comportamento do openAnexo do PrAnexos (P0) e do
   abrirArquivo da aba Exames, agora num lugar só. */
window.vtAbrirAnexoFile = function (f) {
  if (!f || !f.preview) { window.vtToast('Este arquivo foi salvo sem conteúdo — exclua o registro e envie o arquivo novamente.', 'err'); return; }
  try {
    const partes = String(f.preview).split(',');
    const mime = ((partes[0] || '').match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    const bin = atob(partes.slice(1).join(','));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { window.vtToast('Não foi possível abrir este arquivo.', 'err'); }
};
/* Prepara um arquivo escolhido pelo usuário para virar anexo
   ({nome, kind, size, preview}), respeitando o teto de 4 MB por
   arquivo do JSON único sincronizado (limite da rodada P0). Imagem
   grande (foto de celular/iPad, que costuma passar de 4 MB) é
   REDUZIDA e reencodada em JPEG no navegador (lado maior de até
   1600 px) para caber no teto, em vez de ser recusada; HEIC vira
   JPEG onde o navegador consegue decodificar (Safari). Se a imagem
   não puder ser processada, vale o arquivo original até 4 MB.
   Qualquer recusa chama done(null, mensagem) nomeando o arquivo —
   falha nunca é silenciosa; quem chama exibe a mensagem no toast. */
window.vtPrepAnexoFile = function (file, done) {
  const MAX = 4 * 1024 * 1024;
  if (!file) { done(null, 'Nenhum arquivo foi escolhido.'); return; }
  const kind = window.vtAnexoKind(file.name, file.type);
  const lerOriginal = () => {
    if (file.size > MAX) { done(null, '"' + file.name + '" tem ' + window.vtAnexoFmtSize(file.size) + ' e passa do limite de 4 MB por arquivo — não foi anexado.'); return; }
    const r = new FileReader();
    r.onload = () => done({ nome: file.name, kind, size: window.vtAnexoFmtSize(file.size), preview: r.result });
    r.onerror = () => done(null, 'Não foi possível ler "' + file.name + '".');
    r.readAsDataURL(file);
  };
  if (kind !== 'img' || typeof document === 'undefined' || typeof Image === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) { lerOriginal(); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    try {
      const w0 = img.naturalWidth || img.width || 0;
      const h0 = img.naturalHeight || img.height || 0;
      const lado = Math.max(w0, h0);
      if (!lado) { URL.revokeObjectURL(url); lerOriginal(); return; }
      const escala = Math.min(1, 1600 / lado);
      const heic = /heic|heif/i.test(file.type || '') || /\.hei[cf]$/i.test(file.name || '');
      if (escala >= 1 && file.size <= MAX && !heic) { URL.revokeObjectURL(url); lerOriginal(); return; }
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w0 * escala));
      cv.height = Math.max(1, Math.round(h0 * escala));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      const dataUrl = cv.toDataURL('image/jpeg', 0.85);
      const bytes = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4);
      if (bytes > MAX) { done(null, '"' + file.name + '" continua acima do limite de 4 MB mesmo reduzida — não foi anexada.'); return; }
      done({ nome: file.name, kind: 'img', size: window.vtAnexoFmtSize(bytes), preview: dataUrl });
    } catch (e) { try { URL.revokeObjectURL(url); } catch (e2) {} lerOriginal(); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); lerOriginal(); };
  img.src = url;
};
window.vtPatientVitals = function (patient) {
  if (!patient) return [];
  const out = [];
  (patient.vitals || []).forEach((v) => {
    if (v && v.values && Object.keys(v.values).length) out.push({ date: v.date || '', time: v.time || '', atId: v.atId || null, autor: v.autor || '', origem: v.origem || '', values: { ...v.values } });
  });
  const d = (window.VtStore && window.VtStore.getData()) || {};
  (d.atendimentos || []).filter((a) => a.patientId === patient.id).forEach((a) => {
    const values = {};
    const ex = a.exame || {};
    Object.keys(ex).forEach((k) => { const cell = ex[k]; if (cell && cell.v !== undefined && cell.v !== null && cell.v !== '') values[k] = cell.v; });
    if (a.tempC !== undefined && a.tempC !== null && a.tempC !== '') values.temp = a.tempC;
    if (a.fc !== undefined && a.fc !== null && a.fc !== '') values.fc = a.fc;
    if (a.fr !== undefined && a.fr !== null && a.fr !== '') values.fr = a.fr;
    if (a.tpc) values.tpc = a.tpc;
    if (a.mucosas) values.mucosas = a.mucosas;
    if (a.hidratacao) values.hidratacao = a.hidratacao;
    if ((values.peso === undefined || values.peso === '') && a.weight) values.peso = a.weight;
    // Rodada Ficha Limpa: a medição derivada de um atendimento ganha
    // AUTOR — o veterinário do atendimento (sem o prefixo 'M.V.'),
    // para a ficha mostrar QUEM fez também nesses registros (antes a
    // entrada derivada nascia sem autor, ao contrário das de vitals).
    if (Object.keys(values).length) out.push({ date: a.date || '', time: a.time || '', atId: a.id, autor: (a.vet || '').replace(/^M\.V\.\s*/, ''), values });
  });
  out.sort((x, y) => (vtParseDateKey(y.date) - vtParseDateKey(x.date)) || String(y.time || '').localeCompare(String(x.time || '')));
  return out;
};

/* ── Série de pesagens do paciente (Rodada Ficha Limpa) ────────
   O peso tem TRÊS lares legados: patient.vitals[] (values.peso —
   cabeçalho do atendimento p16, VitalsRef, medição da ficha),
   data.weights[patientId] (aba Peso & Escore) e o exame físico dos
   atendimentos (at.exame.peso / at.weight). Cada tela lia um
   subconjunto — pesagem registrada "sumia" do gráfico da ficha, que
   ainda fabricava um ponto 'Atual' duplicado. vtPesoSerie funde os
   três lares numa ÚNICA série cronológica de pesagens REAIS,
   deduplicada por data+valor: é a fonte do gráfico de peso da
   ficha, dos eventos de pesagem do histórico (buildHistory) e do
   alerta de perda de peso. O peso do cadastro (patient.weight) NÃO
   é ponto da série — é o valor atual exibido, espelho da última
   pesagem. Funções puras sobre (patient, data): o harness testa
   aqui, sem navegador. */
function vtParsePesoKg(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) && v > 0 ? v : null;
  const s = String(v).trim().toLowerCase();
  const m = s.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.'));
  if (!isFinite(n) || n <= 0) return null;
  if (/kg/.test(s)) return n;
  if (/g/.test(s)) return n / 1000; // '850 g' (PesoModal) → 0,85 kg
  return n; // sem unidade: já é kg (padrão do app)
}
window.vtPesoSerie = function (patient, data) {
  if (!patient) return [];
  const d = data || (window.VtStore && window.VtStore.getData()) || {};
  const pts = [];
  const push = (date, time, kg, extra) => {
    if (!date || kg === null || !(kg > 0)) return;
    pts.push({ date, time: time || '', kg, kgTxt: String(Math.round(kg * 100) / 100).replace('.', ',') + ' kg',
      autor: (extra && extra.autor) || '', fonte: (extra && extra.fonte) || '',
      score: extra ? extra.score : undefined, obs: (extra && extra.obs) || '', atId: (extra && extra.atId) || null });
  };
  (patient.vitals || []).forEach((v) => {
    if (v && v.values && v.values.peso !== undefined && v.values.peso !== null && v.values.peso !== '')
      push(v.date, v.time, vtParsePesoKg(v.values.peso), { autor: v.autor || '', fonte: 'vital', atId: v.atId || null });
  });
  (((d.weights || {})[patient.id]) || []).forEach((w) => {
    if (!w || w.obs === 'Registro inicial') return; // sintético do weightsFor não é pesagem
    push(w.date, '', vtParsePesoKg(w.weight), { fonte: 'peso', score: w.score, obs: w.obs || '' });
  });
  const vitAtIds = {};
  (patient.vitals || []).forEach((v) => { if (v && v.atId && v.values && v.values.peso) vitAtIds[v.atId] = 1; });
  (d.atendimentos || []).filter((a) => a.patientId === patient.id).forEach((a) => {
    const autor = (a.vet || '').replace(/^M\.V\.\s*/, '');
    const exP = a.exame && a.exame.peso ? a.exame.peso.v : undefined;
    if (exP !== undefined && exP !== null && exP !== '') { push(a.date, a.time, vtParsePesoKg(exP), { autor, fonte: 'exame', atId: a.id }); return; }
    // at.weight só entra sem exame.peso e sem lançamento de vitals do
    // mesmo atendimento — senão duplicaria a pesagem do cabeçalho.
    if (a.weight && !vitAtIds[a.id]) push(a.date, a.time, vtParsePesoKg(a.weight), { autor, fonte: 'atendimento', atId: a.id });
  });
  pts.sort((x, y) => (vtParseDateKey(x.date) - vtParseDateKey(y.date)) || String(x.time || '').localeCompare(String(y.time || '')));
  const out = [];
  pts.forEach((pt) => {
    const prev = out[out.length - 1];
    if (prev && prev.date === pt.date && Math.abs(prev.kg - pt.kg) < 0.005) {
      if (!prev.autor && pt.autor) prev.autor = pt.autor;
      return;
    }
    out.push(pt);
  });
  return out;
};
/* Alerta de perda de peso significativa: sobre as DUAS ÚLTIMAS
   pesagens da série unificada — perda ≥ 5% dispara; perda menor ou
   GANHO não alertam. Devolve os dois registros e os números para a
   ficha exibir (pesos, datas e percentual). */
window.vtAlertaPerdaPeso = function (patient, data) {
  const s = window.vtPesoSerie(patient, data);
  if (s.length < 2) return null;
  const atual = s[s.length - 1];
  const anterior = s[s.length - 2];
  if (!(anterior.kg > 0) || atual.kg >= anterior.kg) return null;
  const perdaKg = anterior.kg - atual.kg;
  const perdaPct = (perdaKg / anterior.kg) * 100;
  if (perdaPct < 5) return null;
  return { anterior, atual, perdaKg, perdaPct };
};

/* ── Rodada Odontograma Perdido (p39): aviso acionável de exames
   ÓRFÃOS — exames salvos em 'vt-odonto-hist:<id>' cuja chave não
   casa com nenhum paciente do workspace (ex.: '_avulso', registro
   duplicado/excluído). O exame NÃO some nem é apagado: o aviso
   permite VINCULAR cada exame ao paciente certo com 1 toque
   (quando o nome gravado no exame casa com um registro, ele já vem
   sugerido; senão, escolhe-se na lista). Vincular MOVE o exame
   para a chave do paciente — sem duplicar.
   p43: o aviso tem ESCOPO DE CONTA (a varredura filtra exames de
   outras contas e legados para quem não tem pacientes), cada item
   pode ser DISPENSADO ("Ignorar este aviso") sem apagar o exame,
   e sem pacientes o banner nem renderiza. */
function OdontoOrfaosBanner({ patients, onLinked }) {
  const [tick, setTick] = vtUseState(0);
  const [sel, setSel] = vtUseState({});
  void tick;
  if (!window.vtOdontoOrfaos || !window.vtOdontoVincularOrfao) return null;
  /* p43 — sem pacientes não há aviso: nada para vincular e o exame
     pode nem ser desta conta. Conta nova/vazia não vê nada. */
  if (!(patients || []).length) return null;
  const orfaos = window.vtOdontoOrfaos(patients || []);
  if (!orfaos.length) return null;
  const vincular = (o, entry, targetId) => {
    if (!targetId) { window.vtToast('Escolha o paciente deste exame para vincular.', 'err'); return; }
    const r = window.vtOdontoVincularOrfao(o.keyId, targetId, entry && entry.id ? [entry.id] : null);
    if (r && r.moved > 0) {
      window.vtToast('Odontograma vinculado ao paciente. Confira na ficha dele, aba Odontograma.', 'ok');
      setTick((t) => t + 1);
      if (onLinked) onLinked(targetId);
    } else {
      window.vtToast('Não foi possível vincular este exame agora.', 'err');
    }
  };
  /* p43 — dispensar NÃO apaga o exame: ele continua salvo neste
     aparelho; só o aviso some para esta conta (e volta se o exame
     for regravado/editado). */
  const ignorar = (o, entry) => {
    if (window.vtOdontoIgnorarOrfao && window.vtOdontoIgnorarOrfao(o.keyId, entry)) {
      window.vtToast('Aviso ignorado para este exame. Ele continua salvo neste aparelho.', 'ok');
      setTick((t) => t + 1);
    } else {
      window.vtToast('Não foi possível ignorar este aviso agora.', 'err');
    }
  };
  return (
    <div style={{ background: '#fffbeb', border: '1.5px solid var(--amber)', borderRadius: 12, padding: '13px 16px', marginBottom: 14 }}>
      <b style={{ color: '#92610a', fontSize: 14 }}>⚠️ Odontograma(s) sem paciente vinculado</b>
      <div style={{ fontSize: 13, color: '#92610a', margin: '4px 0 10px' }}>Há exame(s) salvo(s) neste aparelho que não estão na ficha de nenhum paciente. Vincule cada um ao paciente certo — o exame é movido para a ficha dele, sem duplicar e sem apagar nada.</div>
      {orfaos.map((o) => (o.entries || []).map((entry, i) => {
        const sug = window.vtOdontoSugerePaciente ? window.vtOdontoSugerePaciente(entry, patients || []) : null;
        const selKey = o.keyId + ':' + (entry.id || i);
        const target = sel[selKey] || (sug ? sug.id : '');
        return (
          <div key={selKey} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', background: '#fff', border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', marginBottom: 7 }}>
            <span style={{ fontSize: 13 }}><b>{entry.patientName || 'Paciente não identificado'}</b>{entry.date ? ' · ' + entry.date : ''}{entry.parceiraNome ? ' · ' + entry.parceiraNome : ''} <span style={{ color: 'var(--muted)' }}>(chave: {o.keyId})</span></span>
            <span style={{ flex: 1 }} />
            <select value={target} onChange={(e) => setSel((s) => ({ ...s, [selKey]: e.target.value }))} style={{ fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '5px 8px', maxWidth: 230 }}>
              <option value="">Escolher paciente…</option>
              {(patients || []).map((pp) => <option key={pp.id} value={pp.id}>{pp.name}</option>)}
            </select>
            <button className="vt-btn-primary" style={{ padding: '6px 13px', fontSize: 12.5 }} onClick={() => vincular(o, entry, target)}>Vincular a este paciente</button>
            <button type="button" title="Some da lista sem apagar o exame" style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline', padding: '6px 4px' }} onClick={() => ignorar(o, entry)}>Ignorar este aviso</button>
          </div>
        );
      }))}
    </div>
  );
}

function PatientProfile({ patient, onBack, onOpenOdonto, goAgenda, atendimentos, openAtendimento, onEdit, onStatus, onAfterTransfer, onBackToAtendimento }) {
  const p = patient;
  const dead = p.status === 'Óbito';
  // p50: portas de ação nova da ficha passam por este guard — paciente
  // não-ativo é bloqueado aqui mesmo, com a mensagem e sem navegar.
  const guardAcaoNova = (fn) => (...args) => {
    const bm = window.vtPatientBlockMsg ? window.vtPatientBlockMsg(p) : '';
    if (bm) { window.vtToast(bm, 'err'); return; }
    if (fn) fn(...args);
  };
  const fmtDate = (d) => window.vtDate ? window.vtDate(d) : (d || '');
  const ownerData = (() => {
    const d = window.VtStore && window.VtStore.getData();
    const ow = ((d && d.owners) || []).find((o) => o.name === p.owner) || {};
    return {
      name: p.owner || '—',
      cpf: (ow.cpf && ow.cpf !== '—') ? ow.cpf : (p.cpf || ''),
      whats: ow.whats || p.whats || ((ow.phone && ow.phone !== '—') ? ow.phone : '') || '',
      phone: (ow.phone2 && ow.phone2 !== '—') ? ow.phone2 : (p.phone || ''),
      email: (ow.email && ow.email !== '—') ? ow.email : (p.email || ''),
      birth: ow.birth || p.ownerBirth || '',
      address: ow.address || p.address || null,
      city: ow.city || (p.address && p.address.city) || '',
    };
  })();
  const [xfer, setXfer] = vtUseState(false);
  const [vitalForm, setVitalForm] = vtUseState(null);
  const [vTick, setVTick] = vtUseState(0);
  const [exResForm, setExResForm] = vtUseState(null);
  const [anxForm, setAnxForm] = vtUseState(null);
  /* Rodada Ficha Completa (Parte D): hub de documentos da ficha —
     documento aberto no DocEditor (emitido ou gerado do atendimento). */
  const [docHub, setDocHub] = vtUseState(null);
  const saveDocHub = (body) => {
    if (!docHub) return;
    const d2 = (window.VtStore && window.VtStore.getData()) || {};
    const list2 = (d2.atendimentos || []).slice();
    const ix = list2.findIndex((x) => x.id === docHub.atId);
    if (ix >= 0) {
      const at2 = { ...list2[ix] };
      const docs2 = (at2.documentos || []).slice();
      if (docHub.docId) { const di = docs2.findIndex((x) => x.id === docHub.docId); if (di >= 0) docs2[di] = { ...docs2[di], body }; }
      else docs2.unshift({ id: 'DC' + Date.now().toString(36), tipo: docHub.tipo, date: window.PR ? window.PR.todayBR() : '', body });
      at2.documentos = docs2;
      list2[ix] = at2;
      if (window.VtStore) window.VtStore.setData({ atendimentos: list2 });
    }
    setDocHub(null); setVTick((t) => t + 1);
  };
  const history = (atendimentos || []).filter((a) => a.patientId === p.id).sort((a, b) => parseBR(b.date) - parseBR(a.date));
  const isAdmin = window.vtIsAdmin ? window.vtIsAdmin() : true;
  const canTransfer = window.vtIsSecretaria ? window.vtIsSecretaria() : true;
  const doTransfer = (novoTutor, novaProp, newOwnerObj) => {
    // p66: a lógica virou a função pura vtTransferPatientData (única e
    // testável) — aqui ficam só os efeitos: gravar, fechar e avisar.
    const d = (window.VtStore && window.VtStore.getData()) || {};
    const r = vtTransferPatientData(d, p, novoTutor, novaProp, newOwnerObj);
    if (window.VtStore) window.VtStore.setData({ patients: r.patients, owners: r.owners, propriedades: r.propriedades });
    setXfer(false); window.vtToast('Paciente transferido para ' + (novoTutor || '—') + '.', 'ok');
    if (onAfterTransfer) onAfterTransfer(r.updated, r.patients);
    else if (onBack) onBack();
  };
  const doDelete = async () => {
    if (!isAdmin) { window.vtToast('Apenas administrador pode excluir.', 'err'); return; }
    const d = (window.VtStore && window.VtStore.getData()) || {};
    // p73 (Bloco 7, S7): a exclusão NÃO apaga o rastro do paciente — a
    // confirmação diz a verdade ANTES, com a contagem real do que fica
    // órfão (sem cascata destrutiva: nada além do paciente é apagado).
    const atIds = {};
    history.forEach((a) => { atIds[a.id] = 1; });
    const nTx = ((d.fin && d.fin.tx) || []).filter((t) => t.patientId === p.id || (t.atId && atIds[t.atId]) || t.patient === p.name).length;
    const nAg = (d.agendaAppts || []).filter((a) => a.patient === p.name).length;
    const orfaos = [];
    if (history.length) orfaos.push(history.length + (history.length === 1 ? ' atendimento' : ' atendimentos'));
    if (nTx) orfaos.push(nTx + (nTx === 1 ? ' lançamento financeiro' : ' lançamentos financeiros'));
    if (nAg) orfaos.push(nAg + (nAg === 1 ? ' agendamento' : ' agendamentos'));
    const aviso = orfaos.length ? ` Ficam no sistema, SEM o paciente: ${orfaos.join(', ')} — eles NÃO são apagados.` : '';
    if (!(await window.vtConfirm(`Excluir o paciente ${p.name}? Esta ação não pode ser desfeita.${aviso}`, { title: 'Excluir paciente', confirmLabel: 'Excluir' }))) return;
    const list = (d && d.patients) || [];
    if (window.VtStore) window.VtStore.setData({ patients: list.filter((x) => x.id !== p.id) });
    window.vtToast('Paciente excluído.', 'ok'); if (onBack) onBack();
  };
  const last = history[0] || {};
  const ex = (last.exame) || {};
  const exV = (k) => (ex[k] && ex[k].v) ? ex[k].v : null;
  const anим = last.anamnese || {};
  /* ── Rodada 2, item 4 — Visão Geral derivada dos ATENDIMENTOS ──────
     Causa raiz: os cards liam só `history[0]` e só os campos
     anamnese.queixa/evolucao/alimentacao e diag.principal desse único
     atendimento, e o Financeiro somava `t.valor`/`t.descricao` —
     campos que NÃO existem em fin.tx (o real é `value`/`desc`, com
     `patient` = nome e status 'pago'/'pendente'). Resultado: "Sem
     anamnese", "Sem diagnóstico" e "Pago R$ 0,00" mesmo com
     atendimento concluído e R$ 900 lançados. Agora: anamnese/
     diagnóstico/plano vêm do atendimento MAIS RECENTE que os tenha
     (chaves reais: at.anamnese{k:resposta} do modelo, at.anamneseGeral,
     at.queixa, at.diag.principal/obs/diferencial, at.diagPresuntivo,
     at.diagDiferenciais, at.tratamento, at.conduta, at.odonto.plano);
     vacina de vaccines[patientId] + at.vacinas; exame de at.exames
     (string ou {nome,valor,status,resultado,data}); procedimento de
     at.procedimentos ({nome,valor}); financeiro soma TODAS as
     receitas de fin.tx do paciente, pago e pendente separados. */
  const pfTexto = (v) => { if (v == null) return ''; if (typeof v === 'object') return String(v.v || v.texto || v.valor || '').trim(); return String(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); };
  const pfParse = (s) => { try { return parseBR(s) || 0; } catch (e) { return 0; } };
  const atAnamnese = history.find((a) => pfTexto(a.anamneseGeral) || pfTexto(a.queixa) || Object.keys(a.anamnese || {}).some((k) => pfTexto((a.anamnese || {})[k]))) || null;
  const anamneseRows = (() => {
    if (!atAnamnese) return [];
    const labels = {};
    ((window.PR && window.PR.anamnese) || []).forEach((q) => { labels[q.k] = q.q; });
    const rows = [];
    if (pfTexto(atAnamnese.queixa)) rows.push(['Queixa principal', pfTexto(atAnamnese.queixa)]);
    if (pfTexto(atAnamnese.anamneseGeral)) rows.push(['Anamnese', pfTexto(atAnamnese.anamneseGeral)]);
    Object.keys(atAnamnese.anamnese || {}).forEach((k) => { const t = pfTexto((atAnamnese.anamnese || {})[k]); if (t) rows.push([labels[k] || k, t]); });
    return rows.slice(0, 6);
  })();
  /* Rodada Ficha Completa (Partes A3/A5): diagnóstico e plano também
     vivem na FICHA ODONTOLÓGICA (at.fichaOdonto.parecer /
     tratamentoRecomendado — a ficha de papel da p11). Os finders não
     a liam: com o diag genérico vazio, a Visão Geral mostrava "sem
     diagnóstico" mesmo com o parecer registrado na consulta (caso
     Flock: parecer "Tratamento periodontal grave"). */
  const pfDiagDe = (a) => pfTexto(a.diag && a.diag.principal) || pfTexto(a.fichaOdonto && a.fichaOdonto.parecer) || pfTexto(a.diagPresuntivo) || pfTexto(a.diag && a.diag.obs);
  const atDiag = history.find((a) => pfDiagDe(a)) || null;
  const diagTexto = atDiag ? pfDiagDe(atDiag) : '';
  const diagExtra = atDiag ? (pfTexto(atDiag.diag && atDiag.diag.diferencial) || pfTexto(atDiag.diagDiferenciais)) : '';
  const pfPlanoDe = (a) => pfTexto(a.tratamento) || pfTexto(a.conduta) || pfTexto(a.fichaOdonto && a.fichaOdonto.tratamentoRecomendado) || pfTexto(a.odonto && a.odonto.plano);
  const atPlano = history.find((a) => pfPlanoDe(a)) || null;
  const planoTexto = atPlano ? pfPlanoDe(atPlano) : '';
  const pfStore = (window.VtStore && window.VtStore.getData()) || {};
  const vacList = ((pfStore.vaccines || {})[p.id] || []).slice();
  history.forEach((a) => (a.vacinas || []).forEach((v) => {
    if (!vacList.some((x) => (x.tipo || x.nome) === (v.tipo || v.nome) && (x.aplicacao || x.data) === (v.aplicacao || v.data))) vacList.push(v);
  }));
  const lastVac = vacList.slice().sort((a, b) => pfParse(b.aplicacao || b.data || '') - pfParse(a.aplicacao || a.data || ''))[0] || null;
  const exList = [];
  history.forEach((a) => (a.exames || []).forEach((e) => exList.push({ nome: typeof e === 'string' ? e : (e.nome || 'Exame'), data: (typeof e === 'object' && e.data) || a.date || '', status: typeof e === 'object' ? (e.status || '') : '', resultado: typeof e === 'object' ? (e.resultado || '') : '' })));
  const lastExame = exList[0] || null;
  const atProc = history.find((a) => (a.procedimentos || []).length) || null;
  const lastProc = atProc ? atProc.procedimentos[atProc.procedimentos.length - 1] : null;
  /* Rodada Ponte Volante (Parte A): os odontogramas salvos pelo
     wizard vivem no histórico local do paciente
     ('vt-odonto-hist:<id>') — a ficha não os lia em nenhum card
     (só no modal da aba Odontograma). O mais recente entra em
     "Últimos registros", como vacina/exame/procedimento. */
  /* p77 — fonte única do histórico (workspace + legado). */
  const odoHist = window.vtOdontoReadHist ? window.vtOdontoReadHist(p.id) : [];
  const lastOdo = odoHist[0] || null;
  const lastOdoData = lastOdo ? (/^\d{4}-\d{2}-\d{2}/.test(lastOdo.date || '') ? (String(lastOdo.date).slice(8, 10) + '/' + String(lastOdo.date).slice(5, 7) + '/' + String(lastOdo.date).slice(0, 4)) : (lastOdo.date || '—')) : '';
  const lastOdoDesc = lastOdo ? ((lastOdo.treatments || []).map((t) => t && t.name).filter(Boolean).join(' · ') || lastOdo.summary || 'Exame odontológico') : '';
  const proximaConsulta = (() => {
    /* p70 (Bloco 6): a regra é a ÚNICA (window.vtProximosAgendamentos)
       — a mesma do card "Próximos Agendamentos" e da lista de
       pacientes. A régua de futuro/não-concluído é a da p60; o que
       muda é o casamento, que sai do nome exato para o ID
       (vtEventoDoPaciente). */
    const fut = (window.vtProximosAgendamentos ? window.vtProximosAgendamentos(p, pfStore, 1) : [])[0];
    if (!fut) return null;
    const dt = new Date(fut.date + 'T00:00:00');
    return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()} - ${fmtH ? fmtH(fut.start) : fut.start}`;
  })();
  const [tab, setTab] = vtUseState('geral');
  const [odoHistOpen, setOdoHistOpen] = vtUseState(false);
  /* p81 — documento (PDF) aberto a partir da aba Odontograma. */
  const [odoDocEntry, setOdoDocEntry] = vtUseState(null);
  const TABS = [['geral', 'Visão Geral'], ['odonto', 'Odontograma'], ['tratamentos', 'Tratamentos'], ['exames', 'Exames'], ['fotos', 'Fotos'], ['arquivos', 'Arquivos'], ['notas', 'Notas']];
  /* Rodada Anexos: o card de anexos da Visão Geral mostra os anexos
     da FICHA (patient.anexos, lidos frescos da store) junto aos do
     último atendimento — antes eram só os do último atendimento. */
  const pFrescoCard = ((pfStore.patients || []).find((x) => x.id === p.id)) || p;
  const anexos = [...(((pFrescoCard && pFrescoCard.anexos) || [])).slice().reverse(), ...(last.anexos || [])];
  return (
    <div>
      {odoHistOpen && <OdoHistModal patient={p} onClose={() => setOdoHistOpen(false)} onNewOdonto={guardAcaoNova((pid) => onOpenOdonto && onOpenOdonto(pid))} />}
      {odoDocEntry && <OdoDocPreview patient={p} entry={odoDocEntry} onClose={() => setOdoDocEntry(null)} onEdit={() => { const en = odoDocEntry; setOdoDocEntry(null); if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(p.id, en.id, en); }} />}
      <OdontoOrfaosBanner patients={((window.VtStore && window.VtStore.getData()) || {}).patients || []} onLinked={() => setVTick((t) => t + 1)} />
      {docHub && (() => { const dH2 = (window.VtStore && window.VtStore.getData()) || {}; const atH2 = (dH2.atendimentos || []).find((x) => x.id === docHub.atId); return atH2 ? <DocEditor tipo={docHub.tipo} patient={p} at={atH2} initialBody={docHub.body != null ? docHub.body : undefined} savedDoc={!!docHub.docId} onClose={() => setDocHub(null)} onSave={saveDocHub} /> : null; })()}
      <div className="pf-crumb"><button onClick={onBack}>Pacientes</button> <span>›</span> {p.name}{onBackToAtendimento && <button onClick={onBackToAtendimento} style={{ marginLeft: 12 }}>↩ Voltar ao atendimento</button>}</div>

      <div className="pf-grid">
        <div className="pf-main">
          {/* cabeçalho */}
          <div className="vt-card pf-head">
            <PetAvatar p={p} lg />
            <div className="pf-head-id">
              <div className="pf-name">{p.name} <span className="vt-pac-code" style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', verticalAlign: 'middle' }}>{window.vtPacienteCode ? window.vtPacienteCode(p) : p.id}</span></div>
              <div className="pf-sub"><span><VtIcon name="paw" size={15} /> {p.species}</span><span><VtIcon name="users" size={15} /> Responsável: {p.owner}</span></div>
              <div className="pf-pills">
                {(p.allergies || []).length > 0 && <span className="pf-pill red">Alergias: {p.allergies.join(', ')}</span>}
                {p.asa && <span className="pf-pill amber">Risco Anestésico: {(window.vtAsaCurto && window.vtAsaCurto(p.asa)) || p.asa}</span>}
                {(p.diseases || []).length > 0 && <span className="pf-pill amber">{p.diseases.join(', ')}</span>}
              </div>
            </div>
            <div className="pf-next">{proximaConsulta ? <span><VtIcon name="calendar" size={15} /> Próxima Consulta: {proximaConsulta}</span> : null}</div>{/* p51 — o "Novo atendimento" de cima saiu: fica só o botão de baixo, nas Ações Rápidas */}
          </div>

          {xfer && <TransferModal patient={p} onClose={() => setXfer(false)} onTransfer={doTransfer} />}
          {dead && <div className="vt-obito-banner"><b>Óbito registrado.</b> Agenda e novos procedimentos bloqueados. Histórico mantido para consulta.</div>}
          {p.status === 'Arquivado' && <div className="vt-obito-banner"><b>Paciente arquivado.</b> Agenda e novos procedimentos bloqueados — desarquive no cadastro para voltar a atender. Histórico mantido para consulta.</div>}
          {p.status === 'Inativo' && <div className="vt-obito-banner"><b>Paciente inativo.</b> Agenda e novos procedimentos bloqueados — reative no cadastro para voltar a atender. Histórico mantido para consulta.</div>}

          {/* ---- Banner de alerta clínico ---- */}
          {((p.allergies && p.allergies.length > 0) || (p.meds && p.meds.length > 0)) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
              {p.allergies && p.allergies.length > 0 && (
                <div style={{ background: '#fef2f2', border: '1.5px solid var(--red)', borderRadius: 12, padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 20 }}>⚠️</span>
                  <div>
                    <b style={{ color: 'var(--red)', fontSize: 14 }}>ALERGIAS / REAÇÕES ADVERSAS</b>
                    <div style={{ color: 'var(--red)', fontSize: 13.5, marginTop: 2, fontWeight: 600 }}>{p.allergies.join(' · ')}</div>
                  </div>
                </div>
              )}
              {p.meds && p.meds.length > 0 && (
                <div style={{ background: '#fffbeb', border: '1.5px solid var(--amber)', borderRadius: 12, padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 20 }}>💊</span>
                  <div>
                    <b style={{ color: 'var(--amber)', fontSize: 14 }}>MEDICAMENTOS CONTÍNUOS</b>
                    <div style={{ color: '#92610a', fontSize: 13.5, marginTop: 2, fontWeight: 600 }}>{p.meds.join(' · ')}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* abas */}
          <div className="pf-tabs">
            {TABS.map(([id, l]) => <button key={id} className={`pf-tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>{l}</button>)}
          </div>

          {tab === 'geral' && (
            <div className="pf-overview">
              {(() => {
                void vTick;
                const dNow = (window.VtStore && window.VtStore.getData()) || {};
                const pNow = (dNow.patients || []).find((x) => x.id === p.id) || p;
                const entries = window.vtPatientVitals ? window.vtPatientVitals(pNow) : [];
                const lastE = entries[0] || null;
                const params = (window.PR && window.PR.examParams) || [];
                const labelOf = (k) => { const prm = params.find((x) => x.k === k); return prm ? prm.l : k; };
                const unitOf = (k) => { const prm = params.find((x) => x.k === k); return prm ? (prm.u || '') : ''; };
                const fmtVals = (vals) => Object.keys(vals || {}).filter((k) => vals[k] !== '' && vals[k] !== null && vals[k] !== undefined).map((k) => `${labelOf(k)}: ${vals[k]}${unitOf(k) ? ' ' + unitOf(k) : ''}`).join(' · ');
                const salvarVital = () => {
                  const values = {};
                  params.forEach((pr) => { const v = String((vitalForm || {})[pr.k] || '').trim(); if (v) values[pr.k] = v; });
                  if (!Object.keys(values).length) { window.vtToast('Preencha ao menos um parâmetro.', 'err'); return; }
                  const list = (dNow.patients || []).slice();
                  const idx = list.findIndex((x) => x.id === p.id);
                  if (idx < 0) return;
                  const entry = { id: 'VT' + Date.now().toString(36), date: window.PR ? window.PR.todayBR() : new Date().toLocaleDateString('pt-BR'), time: window.PR ? window.PR.nowHM() : '', atId: null, autor: window.vtAutorAtual ? window.vtAutorAtual() : '', values };
                  const np = { ...list[idx] };
                  np.vitals = [...(np.vitals || []), entry];
                  if (values.peso) np.weight = values.peso;
                  list[idx] = np;
                  if (window.VtStore) window.VtStore.setData({ patients: list });
                  window.vtToast('Medição registrada no histórico de sinais vitais.', 'ok');
                  setVitalForm(null); setVTick((t) => t + 1);
                };
                return (
                  <div className="vt-card pf-ocard">
                    <div className="pf-ocard-hd teal"><VtIcon name="spark" size={18} /> <div><b>Sinais Vitais</b><i>Última medição: {lastE ? (lastE.date || '—') : '—'}{lastE && lastE.autor ? ' · por ' + lastE.autor : ''}</i></div></div>
                    {lastE ? (
                      <div className="pf-vitals">
                        {Object.keys(lastE.values).filter((k) => lastE.values[k] !== '' && lastE.values[k] !== null && lastE.values[k] !== undefined).map((k) => (
                          <div key={k}><span>{labelOf(k)}:</span><b>{lastE.values[k]}{unitOf(k) ? ' ' + unitOf(k) : ''}</b></div>
                        ))}
                      </div>
                    ) : <p className="pf-empty" style={{ padding: '10px 16px' }}>Nenhuma medição registrada.</p>}
                    {entries.length > 1 && (
                      <div style={{ padding: '2px 16px 10px' }}>
                        <p style={{ margin: '6px 0', fontSize: 11, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.8, textTransform: 'uppercase' }}>Histórico de medições</p>
                        {entries.slice(1, 6).map((e, i) => (
                          <div key={i} style={{ fontSize: 12.5, color: 'var(--ink-2)', padding: '4px 0', borderTop: '1px solid var(--line)' }}><b>{e.date || '—'}</b>{e.time ? ` · ${e.time}` : ''} — {fmtVals(e.values)}{e.autor ? ` · por ${e.autor}` : ''}</div>
                        ))}
                      </div>
                    )}
                    <div style={{ padding: '0 16px 14px' }}>
                      {vitalForm === null ? (
                        <button className="vt-btn-ghost" onClick={() => setVitalForm({})}>+ Registrar medição</button>
                      ) : (
                        <div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {params.map((pr) => (
                              <label key={pr.k} style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700, color: 'var(--ink-2)' }}>
                                {pr.l}{pr.u ? ` (${pr.u})` : ''}
                                <input value={vitalForm[pr.k] || ''} onChange={(e) => setVitalForm({ ...vitalForm, [pr.k]: e.target.value })} placeholder={pr.ph || ''} style={{ width: 92, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '5px 8px' }} />
                              </label>
                            ))}
                          </div>
                          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                            <button className="vt-btn-primary" onClick={salvarVital}>Salvar medição</button>
                            <button className="vt-btn-ghost" onClick={() => setVitalForm(null)}>Cancelar</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
              {/* Histórico de peso com sparkline — Rodada Ficha Limpa:
                  a série é a UNIFICADA (vtPesoSerie: vitals + weights[]
                  + exame físico dos atendimentos, deduplicada). Sai o
                  ponto sintético 'Atual' (peso do cadastro duplicando
                  a última pesagem, com data falsa) e a ordenação por
                  localeCompare de datas BR; a variação passa a ser vs.
                  a pesagem ANTERIOR, e perda ≥ 5% mostra o ALERTA. */}
              {(() => {
                const dPeso = (window.VtStore && window.VtStore.getData()) || {};
                const pPeso = (dPeso.patients || []).find((x) => x.id === p.id) || p;
                const serie = window.vtPesoSerie ? window.vtPesoSerie(pPeso, dPeso) : [];
                const pts = serie.map((pt) => ({ date: pt.date, v: pt.kg }));
                if (pts.length === 0) return null;
                const alerta = window.vtAlertaPerdaPeso ? window.vtAlertaPerdaPeso(pPeso, dPeso) : null;
                const minV = Math.min(...pts.map(x => x.v));
                const maxV = Math.max(...pts.map(x => x.v));
                const range = maxV - minV || 1;
                const W = 180, H = 50;
                const toX = (i) => pts.length === 1 ? W/2 : (i / (pts.length - 1)) * W;
                const toY = (v) => H - ((v - minV) / range) * (H - 8) - 4;
                const pathD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(pt.v).toFixed(1)}`).join(' ');
                const last2 = pts[pts.length - 1];
                const prev = pts.length > 1 ? pts[pts.length - 2] : null;
                const diff = prev ? last2.v - prev.v : 0;
                return (
                  <div className="vt-card pf-ocard" style={{ gridColumn: 'span 1' }}>
                    <div className="pf-ocard-hd teal"><VtIcon name="chart" size={18} /> <div><b>Histórico de Peso</b><i>{pts.length} pesagem(ns)</i></div></div>
                    <div style={{ padding: '12px 16px 16px' }}>
                      {alerta && (
                        <div style={{ background: '#fef2f2', border: '1.5px solid var(--red)', borderRadius: 10, padding: '9px 12px', marginBottom: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                          <span style={{ fontSize: 16 }}>⚠️</span>
                          <div style={{ fontSize: 12.5, color: 'var(--red)', fontWeight: 600, lineHeight: 1.45 }}>
                            Perda de peso significativa: de {alerta.anterior.kg.toFixed(1)} kg ({alerta.anterior.date}) para {alerta.atual.kg.toFixed(1)} kg ({alerta.atual.date}) — perda de {alerta.perdaKg.toFixed(1)} kg ({alerta.perdaPct.toFixed(1).replace('.', ',')}%) desde a última pesagem.
                          </div>
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 10 }}>
                        <div>
                          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--teal-d)', lineHeight: 1 }}>{last2.v.toFixed(1)} kg</div>
                          {prev ? (
                            <div style={{ fontSize: 12, color: diff > 0 ? 'var(--amber)' : diff < 0 ? 'var(--green)' : 'var(--muted)', marginTop: 3, fontWeight: 600 }}>
                              {diff > 0 ? '▲' : diff < 0 ? '▼' : '—'} {Math.abs(diff).toFixed(1)} kg vs pesagem anterior
                            </div>
                          ) : <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, fontWeight: 600 }}>primeira pesagem registrada</div>}
                        </div>
                        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible' }}>
                          <path d={pathD} fill="none" stroke="var(--teal)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                          {pts.map((pt, i) => (
                            <circle key={i} cx={toX(i)} cy={toY(pt.v)} r="4" fill="var(--teal)" stroke="#fff" strokeWidth="2" />
                          ))}
                        </svg>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {pts.slice(-4).map((pt, i) => (
                          <div key={i} style={{ background: 'var(--bg)', borderRadius: 8, padding: '5px 10px', fontSize: 12 }}>
                            <div style={{ color: 'var(--muted)' }}>{pt.date}</div>
                            <div style={{ fontWeight: 700 }}>{pt.v.toFixed(1)} kg</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="vt-card pf-ocard">
                <div className="pf-ocard-hd teal"><VtIcon name="stethoscope" size={18} /> <div><b>Anamnese</b>{atAnamnese && <i>Último registro: {atAnamnese.date || '—'}</i>}</div></div>
                <div className="pf-text">
                  {anamneseRows.length === 0
                    ? <p className="pf-empty">Sem anamnese registrada.</p>
                    : anamneseRows.map(([l, v], i) => <p key={i}><b>{l}:</b> {v}</p>)}
                </div>
              </div>
              {(lastVac || lastExame || lastProc || lastOdo) && (
                <div className="vt-card pf-ocard">
                  <div className="pf-ocard-hd teal"><VtIcon name="syringe" size={18} /> <b>Últimos registros</b></div>
                  <div className="pf-proc">
                    {lastVac && <div className="pf-proc-row"><span className="pf-proc-date">{lastVac.aplicacao || lastVac.data || '—'}</span><b>Vacina: {lastVac.tipo || lastVac.nome || 'Vacina'}</b>{lastVac.proxima ? <span style={{ color: 'var(--muted)' }}>próx. {lastVac.proxima}</span> : null}</div>}
                    {lastExame && <div className="pf-proc-row"><span className="pf-proc-date">{lastExame.data || '—'}</span><b>Exame: {lastExame.nome}</b>{lastExame.status ? <span style={{ color: 'var(--muted)' }}>{lastExame.status}</span> : null}{lastExame.resultado ? <span style={{ color: 'var(--muted)' }}>Resultado: {lastExame.resultado}</span> : null}</div>}
                    {lastProc && <div className="pf-proc-row"><span className="pf-proc-date">{atProc.date || '—'}</span><b>Procedimento: {lastProc.nome || 'Procedimento'}</b></div>}
                    {lastOdo && <div className="pf-proc-row" style={{ cursor: 'pointer' }} title="Abrir o odontograma" onClick={() => { if (lastOdo.source === 'wizard' && window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(p.id, lastOdo.id, lastOdo); else setTab('odonto'); }}><span className="pf-proc-date">{lastOdoData}</span><b>Odontograma: {lastOdoDesc}</b>{lastOdo.volante && lastOdo.parceiraNome ? <span style={{ color: 'var(--muted)' }}>volante · {lastOdo.parceiraNome}</span> : null}<span className="pf-proc-ok">Abrir</span></div>}
                  </div>
                </div>
              )}
              {(() => {
                const d = window.VtStore && window.VtStore.getData();
                const txAll = (d && d.fin && d.fin.tx) || [];
                // Rodada 2, item 4: fin.tx usa `value`/`desc` (não
                // `valor`/`descricao`), `patient` = nome do paciente
                // (patientId/atId quando existirem) e kind 'receita'.
                // Totais somam TODAS as receitas do paciente (a lista
                // exibida continua com as 5 mais recentes).
                const atIdsPac = new Set(history.map((a) => a.id));
                /* p70 (Bloco 6): o casamento da transação com o
                   paciente é por ID (vtTxDoPaciente) — patientId, ou
                   atId de um atendimento dele; o nome é fallback
                   normalizado e sem ambiguidade. Era nome exato:
                   'Belinha ' (espaço) não casava e os dois pacientes
                   "Thor" dividiam o financeiro um do outro. */
                const atPorIdPac = {};
                ((d && d.atendimentos) || []).forEach((a) => { if (a && a.id) atPorIdPac[a.id] = a; });
                const ctxTxPac = { atIds: atIdsPac, patients: (d && d.patients) || [], atById: atPorIdPac };
                const pmPac = (v) => (window.vtParseMoney ? window.vtParseMoney(v) : (parseFloat(String(v == null ? '' : v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')) || Number(v) || 0));
                const txPacAll = txAll.filter((t) => (t.kind === 'receita' || t.type === 'entrada' || (!t.kind && !t.type)) && window.vtTxDoPaciente && window.vtTxDoPaciente(t, p, ctxTxPac));
                const txPac = txPacAll.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);
                const isPagoPac = (t) => t.status === 'pago' || t.status === 'Pago' || t.status === 'recebido';
                const totalPago = txPacAll.filter(isPagoPac).reduce((s, t) => s + pmPac(t.value != null ? t.value : t.valor), 0);
                const pendente = txPacAll.filter((t) => !isPagoPac(t)).reduce((s, t) => s + pmPac(t.value != null ? t.value : t.valor), 0);
                return (
                  <div className="vt-card pf-ocard">
                    <div className="pf-ocard-hd"><VtIcon name="receipt" size={18} /> <div><b>Financeiro</b>{txPacAll.length > 0 && <i>Pago: R$ {totalPago.toFixed(2).replace('.', ',')} {pendente > 0 ? `· Pendente: R$ ${pendente.toFixed(2).replace('.', ',')}` : ''}</i>}</div></div>
                    {txPacAll.length === 0 ? <p className="pf-empty">Nenhuma transação registrada.</p> : (
                      <div className="pf-proc">
                        {txPac.map((t, i) => (
                          <div key={t.id || i} className="pf-proc-row">
                            <span className="pf-proc-date">{fmtDate(t.date) || '—'}</span>
                            <b>{t.desc || t.descricao || t.tipo || '—'}</b>
                            <span style={{ fontWeight: 700 }}>R$ {pmPac(t.value != null ? t.value : t.valor).toFixed(2).replace('.', ',')}</span>
                            {isPagoPac(t) ? <span className="pf-proc-ok">Pago</span> : <span className="pf-proc-pend">Pendente</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              {(() => {
                const d = window.VtStore && window.VtStore.getData();
                /* p70 (Bloco 6): o card usa a MESMA regra única do
                   cabeçalho e da lista (window.vtProximosAgendamentos)
                   — futuro com data+hora e não concluído, por ID.
                   (A régua anterior deste card era a terceira regra:
                   só data >= hoje, sem excluir 'Realizado'.) */
                const agPac = window.vtProximosAgendamentos ? window.vtProximosAgendamentos(p, d, 3) : [];
                if (!agPac.length) return null;
                return (
                  <div className="vt-card pf-ocard">
                    <div className="pf-ocard-hd teal"><VtIcon name="calendar" size={18} /> <b>Próximos Agendamentos</b></div>
                    <div className="pf-proc">
                      {agPac.map((a, i) => (
                        <div key={a.id || i} className="pf-proc-row">
                          <span className="pf-proc-date">{fmtDate(a.date) || '—'}</span>
                          <b>{a.type || a.title || '—'}</b>
                          {a.start && <span style={{ color: 'var(--muted)' }}>{a.start}</span>}
                          {a.status === 'Confirmado'
                            ? <span className="pf-proc-ok">Confirmado</span>
                            : <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', background: 'var(--bg)', border: '1px solid var(--line)', padding: '2px 9px', borderRadius: 20 }}>{a.status || 'Agendado'}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
              <div className="vt-card pf-ocard">
                <div className="pf-ocard-hd"><b>Procedimentos Recentes</b></div>
                <div className="pf-proc">
                  {history.slice(0, 3).map((h) => (
                    <div key={h.id} className="pf-proc-row" onClick={() => openAtendimento(p.id, h.id, { module: 'pacientes', patientId: p.id })}>
                      <span className="pf-proc-date">{fmtDate(h.date)}</span>
                      {/* Rodada Ficha Completa (Parte A2): tipo RESOLVIDO do cadastro de tipos de consulta (h.type é o rótulo do modelo — "Odontologia" × "Consulta Odontológica"). */}
                      <b>{window.vtTipoConsulta ? window.vtTipoConsulta(h, pfStore.consultTypes || []) : h.type}</b>
                      {h.status === 'finalizado' ? <span className="pf-proc-ok">Concluído</span> : (h.status === 'em_andamento' || h.status === 'em-andamento') ? <span className="pf-proc-pend">Em andamento</span> : <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', background: 'var(--bg)', border: '1px solid var(--line)', padding: '2px 9px', borderRadius: 20 }}>{window.vtAtStatusLabel ? window.vtAtStatusLabel(h.status) : 'Agendado'}</span>}
                      {h.vet && <i style={{ color: 'var(--muted)' }}>{(h.vet).replace('M.V. ', '').trim()}</i>}
                    </div>
                  ))}
                  {history.length === 0 && <p className="pf-empty">Nenhum procedimento.</p>}
                  {history.length > 0 && <button className="pf-vertodos" onClick={() => openAtendimento(p.id, history[0].id, { module: 'pacientes', patientId: p.id })}>Ver todos</button>}
                </div>
              </div>
              <div className="vt-card pf-ocard">
                <div className="pf-ocard-hd"><b>Pré-visualização de Anexos</b></div>
                {anexos.length === 0 ? <p className="pf-empty">Nenhum anexo.</p> : (
                  <div className="pf-anexos">
                    {anexos.slice(0, 4).map((a, i) => (
                      <div key={i} className="pf-anexo">
                        {/* Rodada P0 (item 2): preview agora existe também p/ PDF/doc — só imagem vira <img>; os demais mostram o selo do tipo. */}
                        {a.kind === 'img' && a.preview ? <img src={a.preview} alt="" /> : <div className="pf-anexo-ph">{(a.kind || 'FILE').toUpperCase().slice(0, 3)}</div>}
                        <span>{a.titulo || a.nome}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="vt-card pf-ocard">
                <div className="pf-ocard-hd"><VtIcon name="receipt" size={18} /> <div><b>Diagnóstico</b>{atDiag && <i>Último registro: {atDiag.date || '—'}</i>}</div></div>
                <div className="pf-text">{diagTexto ? <><p>{diagTexto}</p>{diagExtra ? <p><b>Diferenciais:</b> {diagExtra}</p> : null}</> : <p className="pf-empty">Sem diagnóstico registrado.</p>}</div>
              </div>
              {/* Rodada Ficha Completa (Parte A5): sem plano registrado
                  em nenhuma fonte, o card NÃO aparece — nada de texto
                  que o veterinário não reconheça. */}
              {planoTexto ? (
                <div className="vt-card pf-ocard">
                  <div className="pf-ocard-hd teal"><VtIcon name="receipt" size={18} /> <b>Plano Terapêutico</b></div>
                  <div className="pf-text"><p>{planoTexto}</p></div>
                </div>
              ) : null}
            </div>
          )}

          {tab !== 'geral' && (
            <div className="vt-card vt-sec">
              {tab === 'odonto' && (
                <div>
                  <h3 className="vt-sec-title">Odontogramas <span className="vt-count-badge">{odoHist.length}</span></h3>
                  {/* p39 — a aba Odontograma agora é uma aba de verdade:
                      antes o clique só tentava abrir o modal, a aba
                      nunca era selecionada (sem classe 'on') e nenhum
                      conteúdo renderizava para tab==='odonto' — ao
                      lado, Tratamentos selecionava e abria normal. */}
                  <button className="vt-btn" style={{ background: 'var(--teal)', color: '#fff', marginBottom: 14 }} onClick={guardAcaoNova(() => onOpenOdonto && onOpenOdonto(p.id))}>+ Novo Odontograma</button>
                  {odoHist.length === 0 ? <p className="pf-empty">Nenhum odontograma registrado para este paciente.</p> : odoHist.map((entry, i) => (
                    <div key={entry.id || i} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '12px 16px', marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{entry.date || '—'} {entry.vet && <span style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 13 }}>· {entry.vet}</span>}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                          {((entry.treatments || []).map((t) => t && t.name).filter(Boolean).join(' · ') || entry.summary || 'Exame odontológico')}
                          {entry.volante && entry.parceiraNome ? ' · volante · ' + entry.parceiraNome : ''}
                        </div>
                        {/* p81 — selo do documento */}
                        {entry.source === 'wizard' && (entry.finalizado
                          ? <div style={{ fontSize: 12, marginTop: 4 }}><span style={{ background: '#e6f7f4', color: '#0c7d76', borderRadius: 10, padding: '2px 9px', fontWeight: 700 }}>✓ Finalizado · PDF v{entry.pdfVersao || 1}</span></div>
                          : <div style={{ fontSize: 12, marginTop: 4 }}><span style={{ background: '#fdf3e0', color: '#9a6a12', borderRadius: 10, padding: '2px 9px', fontWeight: 700 }}>Rascunho — concluir no Faturamento para gerar o PDF</span></div>)}
                      </div>
                      {/* p81 — finalizado abre o DOCUMENTO (prévia do
                          PDF + baixar + editar); rascunho segue abrindo
                          o wizard pelo Ver laudo, como sempre. */}
                      {entry.source === 'wizard' && entry.finalizado
                        ? <span style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            <button className="vt-btn-ghost" style={{ whiteSpace: 'nowrap' }} onClick={() => setOdoDocEntry(entry)}>📄 Ver PDF</button>
                            <button className="vt-btn-ghost" style={{ whiteSpace: 'nowrap' }} onClick={() => { if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(p.id, entry.id, entry); }}>Editar</button>
                          </span>
                        : entry.source === 'wizard'
                        ? <button className="vt-btn-ghost" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => { if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(p.id, entry.id, entry); }}>Ver laudo</button>
                        : <span className="vt-muted" style={{ fontSize: 12 }}>Exame do gráfico</span>}
                    </div>
                  ))}
                </div>
              )}
              {tab === 'tratamentos' && <div><h3 className="vt-sec-title">Histórico de atendimentos <span className="vt-count-badge">{history.length}</span></h3>{odoHist.length > 0 && <div style={{ marginBottom: 12 }}>{odoHist.map((entry, i) => (<div key={entry.id || i} className="vt-clin-row"><span><b>Odontograma</b>{entry.parceiraNome && entry.volante ? <span className="vt-muted"> · volante · {entry.parceiraNome}</span> : null}<span className="vt-muted"> · {((entry.treatments || []).map((t) => t && t.name).filter(Boolean).join(' · ') || entry.summary || 'Exame odontológico')}</span></span><span style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}><span className="vt-muted">{entry.date || ''}</span>{entry.source === 'wizard' && (entry.finalizado
                        ? <button className="vt-btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => setOdoDocEntry(entry)}>Ver PDF</button>
                        : <button className="vt-btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => { if (window._vtOpenOdontoEdit) window._vtOpenOdontoEdit(p.id, entry.id, entry); }}>Ver laudo</button>)}</span></div>))}</div>}<AtendimentoHistory list={history} onOpen={(a) => openAtendimento(p.id, a.id, { module: 'pacientes', patientId: p.id })} /></div>}
              {tab === 'exames' && (
                <div>
                  {(() => {
                    void vTick;
                    const dNow2 = (window.VtStore && window.VtStore.getData()) || {};
                    const pNow2 = (dNow2.patients || []).find((x) => x.id === p.id) || p;
                    const resultados = [...((pNow2 && pNow2.examResults) || [])].sort((a, b) => parseBR(b.data) - parseBR(a.data));
                    const abrirArquivo = (f) => { if (window.vtAbrirAnexoFile) window.vtAbrirAnexoFile(f); };
                    const onArquivo = (ev) => {
                      const file = ev.target.files && ev.target.files[0];
                      ev.target.value = '';
                      if (!file) return;
                      /* Rodada Anexos: preparo compartilhado com os
                         anexos da ficha — foto grande entra reduzida
                         (JPEG) em vez de ser recusada; a recusa,
                         quando acontece, vem com a mensagem pronta. */
                      window.vtPrepAnexoFile(file, (arquivo, erro) => {
                        if (!arquivo) { window.vtToast(erro || 'Não foi possível anexar o arquivo.', 'err'); return; }
                        setExResForm((f) => ({ ...(f || {}), arquivo }));
                      });
                    };
                    const salvarResultado = () => {
                      const f = exResForm || {};
                      const entry = window.vtAddExamResult ? window.vtAddExamResult(p.id, { nome: f.nome, data: f.data, texto: f.texto, arquivo: f.arquivo || null }) : null;
                      if (!entry) { window.vtToast('Informe o nome do exame e o resultado (digitado ou arquivo).', 'err'); return; }
                      window.vtToast('Resultado registrado na ficha do paciente.', 'ok');
                      setExResForm(null); setVTick((t) => t + 1);
                    };
                    const excluirResultado = async (id) => {
                      if (window.vtConfirm && !(await window.vtConfirm('Excluir este resultado de exame da ficha do paciente?', { title: 'Excluir resultado', confirmLabel: 'Excluir' }))) return;
                      const d3 = (window.VtStore && window.VtStore.getData()) || {};
                      const list3 = (d3.patients || []).slice();
                      const ix = list3.findIndex((x) => x.id === p.id);
                      if (ix < 0) return;
                      const np3 = { ...list3[ix] };
                      np3.examResults = (np3.examResults || []).filter((r) => r.id !== id);
                      list3[ix] = np3;
                      if (window.VtStore) window.VtStore.setData({ patients: list3 });
                      setVTick((t) => t + 1);
                    };
                    const inp = { fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '6px 9px', background: '#fff', boxSizing: 'border-box' };
                    return (
                      <div>
                        <h3 className="vt-sec-title">Resultados de exames</h3>
                        {resultados.length === 0 && <p className="pf-empty">Nenhum resultado registrado na ficha.</p>}
                        {resultados.map((r) => (
                          <div key={r.id} className="vt-clin-row" style={{ alignItems: 'flex-start' }}>
                            <span>
                              <b>{r.nome}</b>
                              {r.autor ? <span className="vt-muted"> · por {r.autor}</span> : null}
                              {r.texto ? <span style={{ display: 'block', marginTop: 2 }}>{r.texto}</span> : null}
                              {r.arquivo ? <span style={{ display: 'block', marginTop: 3 }}><button className="vt-btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => abrirArquivo(r.arquivo)}>Abrir arquivo — {r.arquivo.nome}</button></span> : null}
                            </span>
                            <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                              <span className="vt-muted">{r.data || ''}</span>
                              <button className="vt-btn-ghost" style={{ padding: '2px 8px', fontSize: 12 }} title="Excluir resultado" onClick={() => excluirResultado(r.id)}>✕</button>
                            </span>
                          </div>
                        ))}
                        <div style={{ margin: '10px 0 18px' }}>
                          {exResForm === null ? (
                            <button className="vt-btn-ghost" onClick={() => setExResForm({ nome: '', data: window.PR ? window.PR.todayBR() : '', texto: '', arquivo: null })}>+ Inserir resultado</button>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 560 }}>
                              <input style={inp} value={exResForm.nome || ''} maxLength={80} onChange={(e) => setExResForm({ ...exResForm, nome: e.target.value })} placeholder="Nome do exame (ex.: Hemograma completo)" />
                              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-2)', display: 'flex', flexDirection: 'column', gap: 3 }}>Data<input style={{ ...inp, width: 130 }} value={exResForm.data || ''} onChange={(e) => setExResForm({ ...exResForm, data: window.maskDate ? window.maskDate(e.target.value) : e.target.value })} placeholder="dd/mm/aaaa" /></label>
                                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-2)', display: 'flex', flexDirection: 'column', gap: 3 }}>Laudo (PDF ou imagem, até 4 MB)<input type="file" style={{ fontSize: 12.5 }} onChange={onArquivo} /></label>
                              </div>
                              {exResForm.arquivo ? <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>Arquivo: <b>{exResForm.arquivo.nome}</b> ({exResForm.arquivo.size}) <button className="vt-btn-ghost" style={{ padding: '1px 8px', fontSize: 12 }} onClick={() => setExResForm({ ...exResForm, arquivo: null })}>remover</button></span> : null}
                              <textarea style={{ ...inp, minHeight: 64 }} value={exResForm.texto || ''} onChange={(e) => setExResForm({ ...exResForm, texto: e.target.value })} placeholder="Resultado digitado (opcional se anexar o laudo)" />
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button className="vt-btn-primary" style={{ padding: '6px 16px', fontSize: 12.5 }} onClick={salvarResultado}>Salvar resultado</button>
                                <button className="vt-btn-ghost" onClick={() => setExResForm(null)}>Cancelar</button>
                              </div>
                            </div>
                          )}
                        </div>
                        <h3 className="vt-sec-title">Solicitados nos atendimentos</h3>
                        {history.flatMap((h) => (h.exames || []).map((e, i) => { const nome = typeof e === 'string' ? e : ((e && e.nome) || 'Exame'); const data = (typeof e === 'object' && e && e.data) || h.date || ''; const status = typeof e === 'object' && e ? (e.status || '') : ''; const resultado = typeof e === 'object' && e ? (e.resultado || '') : ''; return <div key={h.id + i} className="vt-clin-row"><span>{nome}{status ? <span className="vt-muted"> · {status}</span> : null}{resultado ? <span className="vt-muted"> · Resultado: {resultado}</span> : null}</span><span className="vt-muted">{data}</span></div>; }))}
                        {history.every((h) => !(h.exames || []).length) && <p className="pf-empty">Nenhum exame solicitado.</p>}
                      </div>
                    );
                  })()}
                </div>
              )}
              {tab === 'fotos' && (() => {
                void vTick;
                const dFt = (window.VtStore && window.VtStore.getData()) || {};
                const pFt = (dFt.patients || []).find((x) => x.id === p.id) || p;
                const daFicha = ((pFt.anexos || []).filter((a) => a.preview && a.kind === 'img'));
                const dosAtend = history.flatMap((h) => (h.anexos || []).filter((a) => a.preview && a.kind === 'img'));
                return (<div><h3 className="vt-sec-title">Fotos</h3><div className="pf-anexos">{daFicha.map((a) => <div key={a.id} className="pf-anexo"><img src={a.preview} alt="" /><span>{a.titulo || a.nome}</span></div>)}{dosAtend.map((a, i) => <div key={'at' + i} className="pf-anexo"><img src={a.preview} alt="" /><span>{a.nome}</span></div>)}</div>{daFicha.length === 0 && dosAtend.length === 0 && <p className="pf-empty">Nenhuma foto.</p>}</div>);
              })()}
              {tab === 'arquivos' && (() => {
                void vTick;
                const dAr = (window.VtStore && window.VtStore.getData()) || {};
                const pAr = (dAr.patients || []).find((x) => x.id === p.id) || p;
                const daFicha = [...((pAr.anexos) || [])].reverse();
                const dosAtend = history.flatMap((h) => (h.anexos || []));
                const onArqNovo = (ev) => {
                  const file = ev.target.files && ev.target.files[0];
                  ev.target.value = '';
                  if (!file) return;
                  window.vtPrepAnexoFile(file, (arquivo, erro) => {
                    if (!arquivo) { window.vtToast(erro || 'Não foi possível anexar o arquivo.', 'err'); return; }
                    setAnxForm((f) => ({ ...(f || {}), arquivo }));
                  });
                };
                const salvarAnexo = () => {
                  const f = anxForm || {};
                  const entry = window.vtAddPatientAnexo ? window.vtAddPatientAnexo(p.id, { titulo: f.titulo, arquivo: f.arquivo || null }) : null;
                  if (!entry) { window.vtToast('Escolha um arquivo para anexar à ficha.', 'err'); return; }
                  window.vtToast('Anexo salvo na ficha do paciente.', 'ok');
                  setAnxForm(null); setVTick((t) => t + 1);
                };
                const excluirAnexo = async (id) => {
                  if (window.vtConfirm && !(await window.vtConfirm('Excluir este anexo da ficha do paciente?', { title: 'Excluir anexo', confirmLabel: 'Excluir' }))) return;
                  const d3 = (window.VtStore && window.VtStore.getData()) || {};
                  const list3 = (d3.patients || []).slice();
                  const ix = list3.findIndex((x) => x.id === p.id);
                  if (ix < 0) return;
                  const np3 = { ...list3[ix] };
                  np3.anexos = (np3.anexos || []).filter((r) => r.id !== id);
                  list3[ix] = np3;
                  if (window.VtStore) window.VtStore.setData({ patients: list3 });
                  setVTick((t) => t + 1);
                };
                const inpA = { fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 7, padding: '6px 9px', background: '#fff', boxSizing: 'border-box' };
                return (
                  <div>
                    {/* Rodada Ficha Completa (Parte D): HUB de documentos
                        emitidos — todo documento de um atendimento
                        (at.documentos[]: orçamento, pedido de exames,
                        receituário, termos) + o orçamento SALVO
                        (data.orcamentos) e o pedido de exames do
                        atendimento, datados, com Abrir (DocEditor, o
                        mesmo dos documentos) e Enviar (WhatsApp real). */}
                    <h3 className="vt-sec-title">Documentos emitidos</h3>
                    {(() => {
                      const docsHub = [];
                      const orcs = (dAr.orcamentos || []);
                      [...history].sort((a, b) => parseBR(a.date) - parseBR(b.date)).forEach((atH) => {
                        (atH.documentos || []).forEach((dc) => docsHub.push({ key: 'dc' + dc.id, tipo: dc.tipo || 'Documento', date: dc.date || atH.date || '', atId: atH.id, docId: dc.id, body: dc.body, salvo: true }));
                        const temOrcDoc = (atH.documentos || []).some((dc) => /orçamento/i.test(dc.tipo || ''));
                        const orcSalvo = orcs.find((o) => o.atId === atH.id) || ((atH.orcamento && atH.orcamento.savedId) ? { id: atH.orcamento.savedId, date: atH.date } : null);
                        if (!temOrcDoc && orcSalvo && (atH.orcamento && (atH.orcamento.items || []).length)) docsHub.push({ key: 'orc' + atH.id, tipo: 'Orçamento', date: orcSalvo.date || atH.date || '', atId: atH.id, docId: null, body: null, salvo: false });
                        const temExDoc = (atH.documentos || []).some((dc) => /solicita|exame/i.test(dc.tipo || ''));
                        if (!temExDoc && (atH.exames || []).length) docsHub.push({ key: 'ex' + atH.id, tipo: 'Pedido de exames', tipoDoc: 'Solicitação de exames', date: atH.date || '', atId: atH.id, docId: null, body: null, salvo: false });
                      });
                      docsHub.sort((a, b) => parseBR(b.date) - parseBR(a.date));
                      const atById = (id) => history.find((x) => x.id === id) || null;
                      const enviarDoc = (e2) => {
                        const atE = atById(e2.atId);
                        const phone = ownerData.whats || p.whats || p.phone || '';
                        if (!phone) { window.vtToast('Responsável sem telefone cadastrado — não é possível abrir o WhatsApp.', 'err'); return; }
                        let texto = e2.body || '';
                        if (!texto && atE) {
                          if (/orçamento/i.test(e2.tipo) && window.vtDocOrcamentoText) texto = window.vtDocOrcamentoText(atE);
                          else if (/exame/i.test(e2.tipo) && window.vtDocExamesText) texto = 'Exames solicitados:\n' + window.vtDocExamesText(atE);
                        }
                        const msg = `Olá ${p.owner || ''}! Segue ${e2.tipo} de ${p.name} (${e2.date || ''}):\n\n${texto || e2.tipo}`;
                        const link = window.vtWaLink ? window.vtWaLink(phone, msg) : null;
                        if (link) window.open(link, '_blank', 'noopener'); else window.vtToast('Responsável sem telefone cadastrado — não é possível abrir o WhatsApp.', 'err');
                      };
                      if (!docsHub.length) return <p className="pf-empty">Nenhum documento emitido nos atendimentos.</p>;
                      return docsHub.map((e2) => (
                        <div key={e2.key} className="vt-clin-row" style={{ alignItems: 'center' }}>
                          <span><b>{e2.tipo}</b>{e2.salvo ? null : <span className="vt-muted"> · gerado do atendimento — salvar no editor emite o documento na ficha</span>}</span>
                          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                            <span className="vt-muted">{e2.date || ''}</span>
                            <button className="vt-btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => { if (atById(e2.atId)) setDocHub({ tipo: e2.tipoDoc || e2.tipo, atId: e2.atId, docId: e2.docId, body: e2.body }); }}>Abrir / PDF</button>
                            <button className="vt-btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => enviarDoc(e2)}>Enviar</button>
                          </span>
                        </div>
                      ));
                    })()}
                    <h3 className="vt-sec-title" style={{ marginTop: 18 }}>Anexos da ficha</h3>
                    {daFicha.length === 0 && <p className="pf-empty">Nenhum anexo direto na ficha.</p>}
                    {daFicha.map((a) => (
                      <div key={a.id} className="vt-clin-row" style={{ alignItems: 'flex-start' }}>
                        <span>
                          <b>{a.titulo || a.nome}</b>
                          {a.autor ? <span className="vt-muted"> · por {a.autor}</span> : null}
                          <span style={{ display: 'block', marginTop: 3 }}><button className="vt-btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => window.vtAbrirAnexoFile && window.vtAbrirAnexoFile(a)}>Abrir arquivo — {a.nome}</button></span>
                        </span>
                        <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                          <span className="vt-muted">{a.data || ''}</span>
                          <button className="vt-btn-ghost" style={{ padding: '2px 8px', fontSize: 12 }} title="Excluir anexo" onClick={() => excluirAnexo(a.id)}>✕</button>
                        </span>
                      </div>
                    ))}
                    <div style={{ margin: '10px 0 18px' }}>
                      {anxForm === null ? (
                        <button className="vt-btn-ghost" onClick={() => setAnxForm({ titulo: '', arquivo: null })}>+ Adicionar anexo</button>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 560 }}>
                          <input style={inpA} value={anxForm.titulo || ''} maxLength={120} onChange={(e) => setAnxForm({ ...anxForm, titulo: e.target.value })} placeholder="O que é este arquivo? (ex.: Raio-X de tórax, Etiqueta da vacina)" />
                          <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-2)', display: 'flex', flexDirection: 'column', gap: 3 }}>Arquivo (documento ou foto, até 4 MB — foto grande é reduzida automaticamente)<input type="file" style={{ fontSize: 12.5 }} onChange={onArqNovo} /></label>
                          {anxForm.arquivo ? <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>Arquivo: <b>{anxForm.arquivo.nome}</b> ({anxForm.arquivo.size}) <button className="vt-btn-ghost" style={{ padding: '1px 8px', fontSize: 12 }} onClick={() => setAnxForm({ ...anxForm, arquivo: null })}>remover</button></span> : null}
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button className="vt-btn-primary" style={{ padding: '6px 16px', fontSize: 12.5 }} onClick={salvarAnexo}>Salvar anexo</button>
                            <button className="vt-btn-ghost" onClick={() => setAnxForm(null)}>Cancelar</button>
                          </div>
                        </div>
                      )}
                    </div>
                    <h3 className="vt-sec-title">Anexos dos atendimentos</h3>
                    {dosAtend.map((a, i) => <div key={i} className="vt-clin-row"><span>{a.nome}</span><span className="vt-muted">{a.size || ''}</span></div>)}
                    {dosAtend.length === 0 && <p className="pf-empty">Nenhum arquivo.</p>}
                  </div>
                );
              })()}
              {tab === 'notas' && (
                <div>
                  <h3 className="vt-sec-title">Observações do prontuário <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--teal-d)' }}>✅ Visível ao responsável</span></h3>
                  <p className="pf-text" style={{ marginBottom: 20 }}>{p.obs || <span className="pf-empty">Sem observações.</span>}</p>
                  <h3 className="vt-sec-title">Notas internas <span style={{ fontSize: 11, fontWeight: 600, color: '#dc2626' }}>🔒 USO CLÍNICO — NÃO enviado ao responsável</span></h3>
                  <p className="pf-text">{p.obsInterna || <span className="pf-empty">Sem notas internas.</span>}</p>
                </div>
              )}
            </div>
          )}

          <div className="vt-card vt-sec" style={{ marginTop: 16 }}>
            <h3 className="vt-sec-title">Identificação & dados clínicos</h3>
            <div className="vt-info-grid">
              <InfoTile label="Espécie / Raça" value={`${p.species} · ${p.breed}`} />
              <InfoTile label="Sexo" value={p.sex + (p.neutered ? ' (castrado)' : '')} />
              <InfoTile label="Porte" value={p.size} />
              <InfoTile label="Pelagem / cor" value={p.color} />
              <InfoTile label="Nascimento" value={p.birth} />
              <InfoTile label="Idade" value={window.vtAgeText ? (window.vtAgeText(p) || '—') : ageFrom(p.birth)} />
              <InfoTile label="Peso" value={window.vtPesoDisplay ? window.vtPesoDisplay(p.weight) : p.weight} />
              <InfoTile label="Microchip" value={p.chip} />
              <InfoTile label="RGA" value={p.rga} />
              <InfoTile label="Convênio" value={p.plan} />
              <InfoTile label="Como nos conheceu" value={p.origemLead} />
            </div>
            <div className="pf-edit-row">
              <button className="vt-btn-ghost" onClick={onEdit}><VtIcon name="pen" size={15} /> Editar cadastro</button>
              {canTransfer && <button className="vt-btn-ghost" onClick={() => setXfer(true)}><VtIcon name="paw" size={15} /> Transferir</button>}
              <label className="vtf" style={{ width: 150 }}><span className="vtf-inputwrap"><select className="vtf-input" value={p.status} onChange={async (e) => { const nv = e.target.value; if ((nv === 'Óbito' || nv === 'Arquivado') && nv !== p.status && window.vtConfirm) { const ok = await window.vtConfirm(nv === 'Óbito' ? `Registrar o óbito de ${p.name}? O paciente fica bloqueado para agenda e novos atendimentos — o histórico é mantido.` : `Arquivar ${p.name}? O paciente sai das listas ativas — o histórico é mantido e o status pode ser revertido depois.`, { title: nv === 'Óbito' ? 'Registrar óbito' : 'Arquivar paciente', confirmLabel: nv === 'Óbito' ? 'Registrar óbito' : 'Arquivar' }); if (!ok) { e.target.value = p.status; return; } } onStatus(p, nv); }}><option>Ativo</option><option>Inativo</option><option>Arquivado</option><option>Óbito</option></select></span></label>
              {isAdmin && <button className="vt-btn-ghost" style={{ color: 'var(--red)', marginLeft: 'auto' }} onClick={doDelete}>Excluir</button>}
            </div>
          </div>
        </div>

        {/* coluna direita */}
        <div className="pf-aside">
          <div className="vt-card pf-owner">
            <h3 className="pf-aside-title"><VtIcon name="users" size={17} /> Responsável</h3>
            <div className="pf-owner-name">{ownerData.name}</div>
            <div className="pf-owner-rows">
              {ownerData.cpf && <div className="pf-owner-row"><span>CPF</span><b>{ownerData.cpf}</b></div>}
              <div className="pf-owner-row"><span>WhatsApp</span><b>{ownerData.whats || '—'}</b></div>
              <div className="pf-owner-row"><span>Outro telefone</span><b>{ownerData.phone || '—'}</b></div>
              <div className="pf-owner-row"><span>E-mail</span><b>{ownerData.email || '—'}</b></div>
              {ownerData.birth && <div className="pf-owner-row"><span>Nascimento</span><b>{ownerData.birth}</b></div>}
              {ownerData.address && (ownerData.address.street || ownerData.address.cep) && <div className="pf-owner-row"><span>Endereço</span><b>{[ownerData.address.street, ownerData.address.num, ownerData.address.district, ownerData.address.city, ownerData.address.state].filter(Boolean).join(', ')}{ownerData.address.cep ? ' · CEP ' + ownerData.address.cep : ''}</b></div>}
              {(!ownerData.address || (!ownerData.address.street && !ownerData.address.cep)) && ownerData.city && <div className="pf-owner-row"><span>Cidade</span><b>{ownerData.city}</b></div>}
            </div>
          </div>
          <div className="vt-card pf-actions">
            <h3 className="pf-aside-title">Ações Rápidas</h3>
            <button className="pf-act teal" onClick={() => setOdoHistOpen(true)}><VtIcon name="tooth" size={16} /> Odontogramas</button>
            <button className="pf-act navy" onClick={guardAcaoNova(() => openAtendimento(p.id, null, { module: 'pacientes', patientId: p.id }))}><VtIcon name="plus" size={16} /> Novo atendimento</button>
            <button className="pf-act" style={{ background: 'linear-gradient(135deg,#6d28d9,#4f46e5)', color: '#fff' }} onClick={() => window.vtOpenIA && window.vtOpenIA(`Resumo completo e sugestão de conduta clínica para o paciente ${p.name} (${p.species}, ${p.breed}, ${p.sex}, ${(window.vtPesoDisplay && window.vtPesoDisplay(p.weight)) || p.weight || '?'}, responsável: ${p.owner}).`, p.id)}><VtIcon name="spark" size={16} /> Consultar VetIA</button>
            <button className="pf-act navy" onClick={() => vtGerarFichaPDF(p, ownerData, history, true)}><VtIcon name="receipt" size={16} /> Gerar PDF do Prontuário</button>
            <button className="pf-act navy" onClick={() => vtGerarFichaPDF(p, ownerData, history, false)}>✉ PDF para Responsável (sem notas internas)</button>
          </div>
          <div className="vt-card pf-alerts">
            <h3 className="pf-aside-title alert"><VtIcon name="alert" size={17} /> Alertas</h3>
            {(() => {
              const al = [];
              if (proximaConsulta) al.push(['Próxima consulta', `Agendada para ${proximaConsulta}.`]);
              (p.allergies || []).forEach((a) => al.push(['Alergia', a]));
              // Rodada 2, item 4: alertas agregados de TODAS as fontes
              // reais — cadastro (alergias, doenças, meds, risco,
              // agressivo, óbito) + alergias/comorbidades registradas
              // nos atendimentos (at.alergias / at.comorbidades).
              (p.diseases || []).forEach((a) => al.push(['Doença pré-existente', a]));
              if (p.asa && ((window.vtAsaCurto && window.vtAsaCurto(p.asa)) || p.asa) !== 'ASA I') al.push(['Risco anestésico', `${(window.vtAsaCurto && window.vtAsaCurto(p.asa)) || p.asa} · risco ${(p.risk || '').toLowerCase()}`]);
              // Rodada Ficha Limpa: perda de peso significativa (≥ 5%
              // entre as duas últimas pesagens da série unificada)
              // entra nos Alertas da ficha — o mesmo alerta do card
              // Histórico de Peso.
              const dAl = (window.VtStore && window.VtStore.getData()) || {};
              const pAl = (dAl.patients || []).find((x) => x.id === p.id) || p;
              const alertaPeso = window.vtAlertaPerdaPeso ? window.vtAlertaPerdaPeso(pAl, dAl) : null;
              if (alertaPeso) al.push(['Perda de peso', `De ${alertaPeso.anterior.kg.toFixed(1)} kg (${alertaPeso.anterior.date}) para ${alertaPeso.atual.kg.toFixed(1)} kg (${alertaPeso.atual.date}) — perda de ${alertaPeso.perdaPct.toFixed(1).replace('.', ',')}% desde a última pesagem.`]);
              (p.meds || []).forEach((m) => al.push(['Uso contínuo', m]));
              if (p.aggressive) al.push(['Paciente agressivo', 'Manejo com cautela.']);
              if (p.status === 'Óbito') al.push(['Óbito', 'Óbito registrado.']);
              history.forEach((a) => {
                if (pfTexto(a.alergias) && !al.some((x) => x[1] === pfTexto(a.alergias))) al.push(['Alergia (atendimento ' + (a.date || '—') + ')', pfTexto(a.alergias)]);
                (a.comorbidades || []).forEach((c) => { if (!al.some((x) => x[1] === c)) al.push(['Comorbidade', c]); });
              });
              if (!al.length) al.push(['Sem alertas', 'Nenhum alerta clínico no momento.']);
              return al.map(([k, v], i) => <div key={i} className="pf-alert-row"><b>{k}</b><span>{v}</span></div>);
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}

function ageFrom(br) {
  // p44: nunca "0 meses"/"0 anos" — <1 mês vira dias, hoje vira "Nasceu hoje"
  if (window.vtAgeParts && window.vtAgeFormat) {
    const parts = window.vtAgeParts(br);
    if (parts) return window.vtAgeFormat(parts) || '—';
    return '—';
  }
  const m = (br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return '—';
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  const years = (Date.now() - d.getTime()) / (365.25 * 864e5);
  return years >= 1 ? `${Math.floor(years)} anos` : `${Math.floor(years * 12)} meses`;
}

/* autocomplete de responsável já cadastrado — preenche todos os dados ao selecionar */
function OwnerAutocomplete({ value, onChange, onPick, owners, error }) {
  const [open, setOpen] = vtUseState(false);
  const q = (value || '').toLowerCase().trim();
  const matches = (q.length >= 1
    ? owners.filter((o) => o.name.toLowerCase().includes(q) || (o.cpf || '').includes(value))
    : owners).slice(0, 6);
  return (
    <label className="vtf" style={{ width: '100%' }}>
      <span className="vtf-label">Responsável<i className="vtf-req">*</i></span>
      <span className="vtf-inputwrap">
        <input className={`vtf-input${error ? ' invalid' : ''}`} value={value || ''}
          placeholder="Buscar responsável cadastrado ou digitar um novo nome…"
          maxLength={80}
          onChange={(e) => { onChange(e.target.value.slice(0, 80)); setOpen(true); }}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 170)} />
        {open && matches.length > 0 && (
          <span className="vtf-suggest">
            {matches.map((o) => (
              <button key={o.id} type="button" className="vtf-suggest-item owner-item" onMouseDown={(e) => { e.preventDefault(); onPick(o); setOpen(false); }}>
                <b>{o.name}</b>
                <i>{[o.cpf && o.cpf !== '—' ? o.cpf : null, (o.whats || o.phone) && o.phone !== '—' ? (o.whats || o.phone) : null, o.city && o.city !== '—' ? o.city : null].filter(Boolean).join(' · ') || 'Sem dados adicionais'}</i>
              </button>
            ))}
          </span>
        )}
      </span>
      {error && <span className="vtf-err">{error}</span>}
      {!error && <span className="vtf-hint">Selecione um responsável para preencher CPF, telefones, e-mail e endereço automaticamente.</span>}
    </label>
  );
}

function NewPatientForm({ onBack, onSave, initial }) {
  const [f, setF] = vtUseState(() => initial ? {
    ...initial,
    diseases: Array.isArray(initial.diseases) ? initial.diseases.join(', ') : (initial.diseases || ''),
    meds: Array.isArray(initial.meds) ? initial.meds.join(', ') : (initial.meds || ''),
    allergies: Array.isArray(initial.allergies) ? initial.allergies.join(', ') : (initial.allergies || ''),
    cep: (initial.address || {}).cep || '', street: (initial.address || {}).street || '', district: (initial.address || {}).district || '',
    num: (initial.address || {}).num || '', complement: (initial.address || {}).complement || '', city: (initial.address || {}).city || '', state: (initial.address || {}).state || '',
    // p66: a propriedade mora no OBJETO initial.property — sem mapear
    // para os campos planos, editar um cavalo abria a seção de
    // propriedade VAZIA (e salvar apagava endereço/telefone dela).
    propName: (initial.property || {}).name || initial.propName || '', propOwner: (initial.property || {}).owner || '', propPhone: (initial.property || {}).phone || '', propCep: (initial.property || {}).cep || '',
    propstreet: (initial.property || {}).street || '', propNum: (initial.property || {}).num || '', propComplement: (initial.property || {}).complement || '', propdistrict: (initial.property || {}).district || '',
    propcity: (initial.property || {}).city || '', propstate: (initial.property || {}).state || '',
  } : { status: 'Ativo', species: 'Cão', sex: 'Macho' });
  // p50: paciente NOVO nasce sempre 'Ativo'. Óbito/Arquivado/Inativo só
  // existem na edição de um paciente que já existe (initial com id) —
  // o fluxo newFor (initial sem id) também é criação.
  const isNovoPaciente = !initial || !initial.id;
  const [errs, setErrs] = vtUseState({});
  const [novaRaca, setNovaRaca] = vtUseState(false); // p25: diálogo inline de nova raça (sem prompt() nativo)
  const [novaRacaTxt, setNovaRacaTxt] = vtUseState('');
  const [novaEspecie, setNovaEspecie] = vtUseState(false); // p57: espécie também ganhou o diálogo inline da raça (era prompt() nativo)
  const [novaEspecieTxt, setNovaEspecieTxt] = vtUseState('');
  const [novaCor, setNovaCor] = vtUseState(false); // p57: idem cor/pelagem
  const [novaCorTxt, setNovaCorTxt] = vtUseState('');
  const [cepMsg, setCepMsg] = vtUseState('');
  const [propCepMsg, setPropCepMsg] = vtUseState('');
  const fileRef = vtUseRef(null);
  const s = (k) => (v) => { setF((p) => ({ ...p, [k]: v })); if (errs[k]) setErrs((e) => ({ ...e, [k]: null })); };
  const isHorse = f.species === 'Cavalo';

  // responsáveis já cadastrados (owners + tutores derivados de pacientes)
  const ownersList = (() => {
    const d = window.VtStore && window.VtStore.getData();
    const ow = (d && d.owners) || [];
    const pats = (d && d.patients) || [];
    const out = ow.slice();
    pats.forEach((p) => {
      if (p.owner && !out.some((o) => o.name === p.owner)) {
        out.push({ id: 'auto-' + p.id, name: p.owner, cpf: p.cpf || '', phone: p.phone || '', phone2: p.phone2 || '', whats: p.whats || '', email: p.email || '', city: (p.address && p.address.city) || '', birth: p.ownerBirth || '', address: p.address || null });
      }
    });
    return out;
  })();
  const pickOwner = (o) => {
    const ad = o.address || {};
    setF((p) => ({
      ...p,
      owner: o.name,
      cpf: (o.cpf && o.cpf !== '—') ? o.cpf : (p.cpf || ''),
      email: (o.email && o.email !== '—') ? o.email : (p.email || ''),
      whats: o.whats || (o.phone && o.phone !== '—' ? o.phone : '') || (p.whats || ''),
      phone: (o.phone2 && o.phone2 !== '—') ? o.phone2 : (p.phone || ''),
      ownerBirth: o.birth || (p.ownerBirth || ''),
      cep: ad.cep || p.cep || '', street: ad.street || p.street || '', district: ad.district || p.district || '',
      num: ad.num || p.num || '', complement: ad.complement || p.complement || '',
      city: ad.city || (o.city && o.city !== '—' ? String(o.city).split(',')[0].trim() : '') || p.city || '',
      state: ad.state || p.state || '',
    }));
    if (errs.owner) setErrs((e) => ({ ...e, owner: null }));
    window.vtToast(`Dados de ${o.name} preenchidos automaticamente.`, 'ok');
  };

  // Busca real de endereço via ViaCEP
  const lookupCep = async (raw, prefix, setMsg) => {
    const d = window.onlyD(raw);
    if (d.length !== 8) { setMsg(''); return; }
    setMsg('Buscando endereço...');
    try {
      const res = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const j = await res.json();
      if (j.erro) { setMsg('CEP não encontrado.'); return; }
      setF((p) => ({
        ...p,
        [prefix + 'street']: j.logradouro || p[prefix + 'street'] || '',
        [prefix + 'district']: j.bairro || '',
        [prefix + 'city']: j.localidade || '',
        [prefix + 'state']: j.uf || '',
      }));
      setMsg('Endereço preenchido ✓');
    } catch (e) {
      setMsg('Não foi possível consultar o CEP (offline?).');
    }
  };
  const onCep = (v) => { setF((p) => ({ ...p, cep: v })); if (errs.cep) setErrs((e) => ({ ...e, cep: null })); lookupCep(v, '', setCepMsg); };
  const onPropCep = (v) => { setF((p) => ({ ...p, propCep: v })); if (errs.propCep) setErrs((e) => ({ ...e, propCep: null })); lookupCep(v, 'prop', setPropCepMsg); };

  const onPhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setF((p) => ({ ...p, photo: reader.result }));
    reader.readAsDataURL(file);
  };

  const save = () => {
    const e2 = {};
    if (!f.name || !f.name.trim()) e2.name = 'Informe o nome do animal.';
    if (!f.owner || !f.owner.trim()) e2.owner = 'Informe o nome do responsável.';
    if (f.cpf && !window.validCPF(f.cpf)) e2.cpf = 'CPF inválido.';
    if (f.birth && window.vtBirthInFuture && window.vtBirthInFuture(f.birth)) e2.birth = 'Data de nascimento não pode ser no futuro.';
    if (f.birth && window.vtAgeParts) { const ap = window.vtAgeParts(f.birth); if (ap && window.vtAgeOverMax && window.vtAgeOverMax(ap)) e2.birth = 'Idade acima do máximo permitido (' + (window.VT_IDADE_MAX_ANOS || 50) + ' anos).'; }
    if (window.vtWeightError) { const wErr = window.vtWeightError(f.weight, f.species); if (wErr) e2.weight = wErr; }
    /* p55 (QA): o que a tela já marcava como inválido, o salvar agora
       barra também — aviso e trava são a MESMA validação:
       - e-mail preenchido com formato inválido (o campo já mostrava o
         ✕ ao vivo, mas o salvar ignorava e gravava assim mesmo);
       - validade do plano e nascimento do responsável com a máscara
         de data completa mas data inexistente no calendário
         (31/02, 99/99) — e nascimento do responsável no futuro;
       - idade manual acima do teto de sanidade (a checagem existente
         cobria só a idade vinda da data de nascimento). */
    if (f.email && window.validEmail && !window.validEmail(f.email)) e2.email = 'Email inválido.';
    if (f.planExp && window.vtValidDateBR && !window.vtValidDateBR(f.planExp)) e2.planExp = 'Validade do plano inválida — use uma data real (DD/MM/AAAA).';
    if (f.ownerBirth && window.vtValidDateBR && !window.vtValidDateBR(f.ownerBirth)) e2.ownerBirth = 'Nascimento do responsável inválido — use uma data real (DD/MM/AAAA).';
    else if (f.ownerBirth && window.vtBirthInFuture && window.vtBirthInFuture(f.ownerBirth)) e2.ownerBirth = 'Nascimento do responsável não pode ser no futuro.';
    if (f.idadeManual && f.idade && window.vtAgeParseText) { const mp = window.vtAgeParseText(f.idade); if (mp && window.vtAgeOverMax && window.vtAgeOverMax(mp)) e2.birth = 'Idade acima do máximo permitido (' + (window.VT_IDADE_MAX_ANOS || 50) + ' anos).'; }
    /* p57 (achados 1-4 da QA p55, aplicados por ordem do Gabriel):
       campo opcional PREENCHIDO pela metade não salva — se preencheu,
       tem que estar completo/válido; vazio continua livre. Telefone e
       WhatsApp com DDD + número (10 ou 11 dígitos); CEP com 8 dígitos;
       microchip com os 15 dígitos do padrão do campo; Estado com a
       sigla de uma das 27 UFs reais. Vale para o responsável E para a
       propriedade (equino), que usam as mesmas máscaras. */
    if (f.whats && window.vtPhoneComplete && !window.vtPhoneComplete(f.whats)) e2.whats = 'WhatsApp incompleto — informe DDD + número.';
    if (f.phone && window.vtPhoneComplete && !window.vtPhoneComplete(f.phone)) e2.phone = 'Telefone incompleto — informe DDD + número.';
    if (f.propPhone && window.vtPhoneComplete && !window.vtPhoneComplete(f.propPhone)) e2.propPhone = 'Telefone incompleto — informe DDD + número.';
    if (f.cep && window.vtCepComplete && !window.vtCepComplete(f.cep)) e2.cep = 'CEP incompleto — informe os 8 dígitos.';
    if (f.propCep && window.vtCepComplete && !window.vtCepComplete(f.propCep)) e2.propCep = 'CEP incompleto — informe os 8 dígitos.';
    if (f.chip && window.vtChipComplete && !window.vtChipComplete(f.chip)) e2.chip = 'Microchip incompleto — o padrão tem 15 dígitos.';
    if (f.state && window.vtValidUF && !window.vtValidUF(f.state)) e2.state = 'UF inválida.';
    if (f.propstate && window.vtValidUF && !window.vtValidUF(f.propstate)) e2.propstate = 'UF inválida.';
    if (isHorse && (!f.propName || !f.propName.trim())) e2.propName = 'Informe a propriedade (equino).';
    // origemLead is optional — marketing field should not block clinical workflow
    if (Object.keys(e2).length) {
      setErrs(e2);
      window.vtToast('Verifique os campos destacados.', 'err');
      return;
    }
    // p51 — paciente novo recebe o próximo número da PRÓPRIA conta
    // (sequência do workspace via vtNextPacienteId), nunca o relógio.
    // p76 (defeito 5 da verificação ao vivo): o canal newFor
    // (Propriedades → "Novo animal") entrega um objeto-semente SEM
    // id — é CRIAÇÃO (isNovoPaciente, linha 1829), mas o save tratava
    // qualquer `initial` truthy como edição: id saía undefined, sem
    // code (→ "PAC-0000" em toda a tela) e o registro nascia órfão.
    // Criação usa a MESMA régua da p51, venha ela de onde vier.
    const novoPac = isNovoPaciente && window.vtNextPacienteId
      ? window.vtNextPacienteId(((window.VtStore && window.VtStore.getData()) || {}).patients || [])
      : null;
    const id = !isNovoPaciente ? initial.id : (novoPac ? novoPac.id : 'P-' + String(Date.now()).slice(-4));
    const splitList = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean);
    const birth = f.birth || (f.idade ? window.vtIdadeToBirth(f.idade) : '');
    const patient = {
      id, ...(!isNovoPaciente && initial.code ? { code: initial.code } : (novoPac ? { code: novoPac.code } : {})), name: f.name.trim(), species: f.species, breed: f.breed || '—', sex: f.sex,
      neutered: f.neutered || false, birth: birth, idade: f.idade || '', idadeManual: !!f.idadeManual, weight: f.weight || '',
      color: f.color || '', chip: f.chip || '', size: f.size || '—', rga: f.rga || '',
      obs: f.obs || '', obsInterna: f.obsInterna || '',
      asa: (window.vtAsaCurto && window.vtAsaCurto(f.asa)) || 'ASA I', risk: f.risk || 'Baixo', status: isNovoPaciente ? 'Ativo' : f.status, photo: f.photo || '#14a8a0',
      owner: f.owner.trim(), ownerBirth: f.ownerBirth || '',
      origemLead: f.origemLead || '',
      allergies: splitList(f.allergies), diseases: splitList(f.diseases), meds: splitList(f.meds),
      lastVisit: 'Novo', plan: f.plan || '—', planNum: f.planNum || '', planExp: f.planExp || '', card: '',
      cpf: f.cpf || '', phone: f.phone || '', phone2: f.phone2 || '', email: f.email || '', whats: f.whats || '',
      address: { cep: f.cep, street: f.street, district: f.district, num: f.num, complement: f.complement, city: f.city, state: f.state },
      // Rodada Ficha Limpa: era `odontograma: isHorse` — todo cavalo
      // nascia com o flag de odontograma TRUE sem nenhum odontograma
      // realizado. Paciente novo nasce sem nada: false para todos.
      odontograma: false,
      property: isHorse ? { name: f.propName, owner: f.propOwner, phone: f.propPhone, cep: f.propCep, street: f.propstreet, num: f.propNum, complement: f.propComplement, district: f.propdistrict, city: f.propcity, state: f.propstate } : null,
    };
    // p66 (A1/S1): na EDIÇÃO, o que vai para a base é a FUSÃO do
    // registro existente com os campos do formulário — nada que a
    // tela não conhece se perde (vitals, anexos, examResults…).
    // p76: a fusão da p66 é só para EDIÇÃO de registro existente —
    // criação (inclusive a semente newFor, sem id) salva o paciente
    // novo direto, já com id e code da sequência.
    const patientFinal = !isNovoPaciente ? vtMergePatientSave(initial, patient, ((window.VtStore && window.VtStore.getData()) || {}).owners) : patient;
    window.vtToast(`Paciente ${patientFinal.name} salvo com sucesso.`, 'ok');
    onSave(patientFinal);
  };

  return (
    <div>
      <button className="vt-back" onClick={onBack}><VtIcon name="chevron" size={16} /> Pacientes</button>
      <div className="vt-page-head"><h1>{isNovoPaciente ? 'Novo paciente' : 'Editar paciente'} {!isNovoPaciente && initial && <span className="vt-pac-code" style={{ fontSize: 15, fontWeight: 700, color: 'var(--muted)' }}>{window.vtPacienteCode ? window.vtPacienteCode(initial) : initial.id}</span>}</h1><p>{isNovoPaciente ? 'Um código PAC será gerado automaticamente ao salvar · Campos com máscara e validação' : 'Campos com máscara e validação automática'}</p></div>
      <div className="vt-card vt-sec vt-form">
        <div className="vt-form-sec">Foto & identificação</div>
        <div className="vt-form-row" style={{ alignItems: 'center' }}>
          <div className="vt-photo-up" onClick={() => fileRef.current && fileRef.current.click()}>
            {f.photo
              ? <img src={f.photo} alt="foto" className="vt-photo-img" />
              : <span className="vt-photo-ph"><VtIcon name="paw" size={26} /><i>Adicionar foto</i></span>}
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onPhoto} />
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="vt-form-row" style={{ margin: 0 }}>
              <VtField label="Nome" value={f.name} onChange={s('name')} placeholder="Nome do animal" width="48%" required error={errs.name} limit={60} />
              <label className="vtf" style={{ width: '24%' }}>
                <span className="vtf-label">Espécie<i className="vtf-req">*</i></span>
                <span className="vtf-inputwrap"><select className="vtf-input" value={f.species} onChange={(e) => { if (e.target.value === '__nova') { setNovaEspecieTxt(''); setNovaEspecie(true); return; } setF((p) => ({ ...p, species: e.target.value, breed: '', color: '' })); }}>
                  {window.vtEspecies().map((e) => <option key={e}>{e}</option>)}
                  <option value="__nova">+ Cadastrar espécie…</option></select></span>
              </label>
              <label className="vtf" style={{ width: '24%' }}>
                <span className="vtf-label">Raça</span>
                <span className="vtf-inputwrap"><select className="vtf-input" value={f.breed || ''} onChange={(e) => { const val = e.target.value; if (val === '__nova') { setNovaRacaTxt(''); setNovaRaca(true); return; } const pt = window.vtPorteFor(f.species, val); setF((p) => ({ ...p, breed: val, color: '', size: pt || p.size })); }}>
                  <option value="">Selecione…</option>
                  {window.vtRacas(f.species).map((r) => <option key={r}>{r}</option>)}
                  <option value="__nova">+ Cadastrar raça…</option></select></span>
              </label>
            </div>
            {novaRaca && (
              <div className="vt-form-row" style={{ margin: 0, alignItems: 'flex-end', background: 'var(--teal-t)', borderRadius: 10, padding: 10 }}>
                <label className="vtf" style={{ flex: 1 }}><span className="vtf-label">Nova raça ({f.species})</span>
                  <span className="vtf-inputwrap"><input className="vtf-input" autoFocus value={novaRacaTxt} maxLength={50} onChange={(e) => setNovaRacaTxt(e.target.value)} placeholder="Ex.: Fox Paulistinha" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('vt-nova-raca-ok') && document.getElementById('vt-nova-raca-ok').click(); } }} /></span></label>
                <button type="button" id="vt-nova-raca-ok" className="vt-btn-primary" style={{ flex: 'none' }} onClick={() => { const canon = window.vtAddRaca(f.species, novaRacaTxt); if (!canon) { window.vtToast('Informe o nome da raça.', 'err'); return; } const pt = window.vtPorteFor(f.species, canon); setF((p) => ({ ...p, breed: canon, color: '', size: pt || p.size })); setNovaRaca(false); window.vtToast(`Raça "${canon}" cadastrada e selecionada.`, 'ok'); }}>Adicionar</button>
                <button type="button" className="vt-btn-ghost" style={{ flex: 'none' }} onClick={() => setNovaRaca(false)}>Cancelar</button>
              </div>
            )}
            {novaEspecie && (
              <div className="vt-form-row" style={{ margin: 0, alignItems: 'flex-end', background: 'var(--teal-t)', borderRadius: 10, padding: 10 }}>
                <label className="vtf" style={{ flex: 1 }}><span className="vtf-label">Nova espécie</span>
                  <span className="vtf-inputwrap"><input className="vtf-input" autoFocus value={novaEspecieTxt} maxLength={50} onChange={(e) => setNovaEspecieTxt(e.target.value)} placeholder="Ex.: Capivara" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('vt-nova-especie-ok') && document.getElementById('vt-nova-especie-ok').click(); } }} /></span></label>
                <button type="button" id="vt-nova-especie-ok" className="vt-btn-primary" style={{ flex: 'none' }} onClick={() => { const nome = novaEspecieTxt.trim().replace(/\s+/g, ' '); if (!nome) { window.vtToast('Informe o nome da espécie.', 'err'); return; } window.vtAddEspecie(nome); setF((p) => ({ ...p, species: nome, breed: '', color: '' })); setNovaEspecie(false); window.vtToast(`Espécie "${nome}" cadastrada e selecionada.`, 'ok'); }}>Adicionar</button>
                <button type="button" className="vt-btn-ghost" style={{ flex: 'none' }} onClick={() => setNovaEspecie(false)}>Cancelar</button>
              </div>
            )}
            <div className="vt-form-row" style={{ margin: 0 }}>
              <label className="vtf" style={{ width: '24%' }}>
                <span className="vtf-label">Sexo</span>
                <span className="vtf-inputwrap"><select className="vtf-input" value={f.sex} onChange={(e) => s('sex')(e.target.value)}>
                  <option>Macho</option><option>Fêmea</option></select></span>
              </label>
              <label className="vtf" style={{ width: '36%' }}>
                <span className="vtf-label">Pelagem / cor</span>
                <span className="vtf-inputwrap"><select className="vtf-input" value={f.color || ''} onChange={(e) => { if (e.target.value === '__nova') { setNovaCorTxt(''); setNovaCor(true); return; } s('color')(e.target.value); }}>
                  <option value="">Selecione…</option>
                  {window.vtCores(f.species, f.breed).map((c) => <option key={c}>{c}</option>)}
                  <option value="__nova">+ Cadastrar cor…</option></select></span>
              </label>
              <label className="vtf" style={{ width: '32%', justifyContent: 'flex-end' }}>
                <span className="vtf-label">&nbsp;</span>
                <label className="vt-check-inline"><input type="checkbox" checked={!!f.neutered} onChange={(e) => s('neutered')(e.target.checked)} /> Castrado</label>
              </label>
            </div>
            {novaCor && (
              <div className="vt-form-row" style={{ margin: 0, alignItems: 'flex-end', background: 'var(--teal-t)', borderRadius: 10, padding: 10 }}>
                <label className="vtf" style={{ flex: 1 }}><span className="vtf-label">Nova cor/pelagem ({f.breed || f.species})</span>
                  <span className="vtf-inputwrap"><input className="vtf-input" autoFocus value={novaCorTxt} maxLength={40} onChange={(e) => setNovaCorTxt(e.target.value)} placeholder="Ex.: Baio escuro" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('vt-nova-cor-ok') && document.getElementById('vt-nova-cor-ok').click(); } }} /></span></label>
                <button type="button" id="vt-nova-cor-ok" className="vt-btn-primary" style={{ flex: 'none' }} onClick={() => { const nome = novaCorTxt.trim().replace(/\s+/g, ' '); if (!nome) { window.vtToast('Informe a cor/pelagem.', 'err'); return; } window.vtAddCor(f.breed || f.species, nome); s('color')(nome); setNovaCor(false); window.vtToast(`Cor "${nome}" cadastrada e selecionada.`, 'ok'); }}>Adicionar</button>
                <button type="button" className="vt-btn-ghost" style={{ flex: 'none' }} onClick={() => setNovaCor(false)}>Cancelar</button>
              </div>
            )}
          </div>
        </div>
        <VtAgeField birth={f.birth} idade={f.idade} idadeManual={!!f.idadeManual} onBirth={s('birth')} onIdade={s('idade')} onIdadeManual={s('idadeManual')} error={errs.birth} />
        <div className="vt-form-row">
          <VtWeightField label="Peso" value={f.weight} onChange={s('weight')} species={f.species} width="16%" error={errs.weight} />
          <label className="vtf" style={{ width: '16%' }}>
            <span className="vtf-label">Porte</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={f.size || ''} onChange={(e) => s('size')(e.target.value)}>
              <option value="">—</option><option>Mini</option><option>Pequeno</option><option>Médio</option><option>Grande</option><option>Gigante</option></select></span>
          </label>
          <VtField label="Microchip" value={f.chip} onChange={(v) => s('chip')(window.onlyD(v).slice(0, 15))} placeholder="15 dígitos" width="22%" limit={15} error={errs.chip} />
          <VtField label="RGA (RG Animal)" value={f.rga} onChange={s('rga')} placeholder="Registro Geral Animal" width="24%" limit={20} />
          <label className="vtf" style={{ width: '16%' }}>
            <span className="vtf-label">Status</span>
            {isNovoPaciente ? (
              <span className="vtf-inputwrap"><select className="vtf-input" value="Ativo" disabled title="Paciente novo nasce sempre ativo. Óbito, arquivado ou inativo só na edição, depois do cadastro.">
                <option>Ativo</option></select></span>
            ) : (
              <span className="vtf-inputwrap"><select className="vtf-input" value={f.status} onChange={(e) => s('status')(e.target.value)}>
                <option>Ativo</option><option>Inativo</option><option>Arquivado</option><option>Óbito</option></select></span>
            )}
          </label>
        </div>

        <div className="vt-form-sec">Plano de saúde & convênio</div>
        <div className="vt-form-row">
          <VtField label="Plano de saúde" value={f.plan} onChange={s('plan')} placeholder="Ex.: PetLove, Porto Seguro" width="40%" limit={60} />
          <VtField label="Número do plano" value={f.planNum} onChange={s('planNum')} placeholder="Nº da carteirinha" width="32%" limit={30} />
          <VtField label="Validade" value={f.planExp} onChange={s('planExp')} mask="date" placeholder="DD/MM/AAAA" width="24%" error={errs.planExp} />
        </div>

        <div className="vt-alert-block">
          <div className="vt-alert-head"><VtIcon name="alert" size={17} /> ALERTAS CLÍNICOS</div>
          <p className="vt-alert-hint" style={{ marginTop: 0 }}>Estes campos ficam em destaque no prontuário e pré-preenchem o atendimento.</p>
          <label className="vtf">
            <span className="vtf-label alert"><VtIcon name="alert" size={15} /> ALERGIAS</span>
            <span className="vtf-inputwrap"><input className="vtf-input" value={f.allergies || ''} onChange={(e) => s('allergies')(e.target.value)} placeholder="Separe por vírgulas. Ex: Dipirona, Carne de Frango" /></span>
          </label>
          <label className="vtf" style={{ marginTop: 10 }}>
            <span className="vtf-label alert"><VtIcon name="alert" size={15} /> DOENÇAS CRÔNICAS</span>
            <span className="vtf-inputwrap"><input className="vtf-input" value={f.diseases || ''} onChange={(e) => s('diseases')(e.target.value)} placeholder="Separe por vírgulas. Ex: Diabetes, Insuficiência Renal" /></span>
          </label>
          <label className="vtf" style={{ marginTop: 10 }}>
            <span className="vtf-label alert"><VtIcon name="alert" size={15} /> MEDICAÇÃO DE USO CONTÍNUO</span>
            <span className="vtf-inputwrap"><input className="vtf-input" value={f.meds || ''} onChange={(e) => s('meds')(e.target.value)} placeholder="Separe por vírgulas. Ex: Enalapril, Insulina" /></span>
          </label>
          <div className="vt-alert-grid">
            <label className="vtf">
              <span className="vtf-label alert"><VtIcon name="alert" size={15} /> RISCO ANESTÉSICO</span>
              <span className="vtf-inputwrap"><select className="vtf-input" value={f.risk || 'Baixo'} onChange={(e) => s('risk')(e.target.value)}>
                <option>Baixo</option><option>Moderado</option><option>Alto</option></select></span>
            </label>
            <label className="vtf">
              <span className="vtf-label alert"><VtIcon name="alert" size={15} /> CLASSIFICAÇÃO ASA</span>
              <span className="vtf-inputwrap"><select className="vtf-input" value={(window.vtAsaCurto && window.vtAsaCurto(f.asa)) || 'ASA I'} onChange={(e) => s('asa')(e.target.value)}>
                <option value="ASA I">ASA I — Saudável</option><option value="ASA II">ASA II — Doença leve</option><option value="ASA III">ASA III — Doença moderada/grave</option><option value="ASA IV">ASA IV — Ameaça à vida</option><option value="ASA V">ASA V — Moribundo</option></select></span>
            </label>
          </div>
        </div>
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '50%' }}>
            <span className="vtf-label">Observações gerais / histórico cirúrgico</span>
            <span className="vtf-inputwrap"><textarea className="vtf-input" style={{ minHeight: 80 }} value={f.obs || ''} onChange={(e) => s('obs')(e.target.value)} placeholder="Descreva cirurgias prévias, amputações, ou outras condições especiais..." /></span>
          </label>
          <label className="vtf" style={{ width: '46%' }}>
            <span className="vtf-label">Observação interna</span>
            <span className="vtf-inputwrap"><textarea className="vtf-input" style={{ minHeight: 80, background: '#fcfce8' }} value={f.obsInterna || ''} onChange={(e) => s('obsInterna')(e.target.value)} placeholder="Anotações visíveis apenas para a equipe da clínica..." /></span>
          </label>
        </div>

        <div className="vt-form-sec">Responsável</div>
        <OwnerAutocomplete value={f.owner} onChange={s('owner')} onPick={pickOwner} owners={ownersList} error={errs.owner} />
        <div className="vt-form-row">
          <label className="vtf" style={{ width: '48%' }}>
            <span className="vtf-label">Como nos conheceu?</span>
            <span className="vtf-inputwrap"><select className="vtf-input" value={f.origemLead || ''} onChange={(e) => s('origemLead')(e.target.value)}>
              <option value="">Não informado</option>
              {['Instagram', 'Facebook', 'Google', 'Indicação de amigo', 'Indicação de veterinário', 'Passando na frente da clínica', 'Outros'].map((o) => <option key={o}>{o}</option>)}
            </select></span>
          </label>
        </div>
        <div className="vt-form-row">
          <VtField label="CPF" value={f.cpf} onChange={s('cpf')} mask="cpf" validate="cpf" placeholder="000.000.000-00" width="32%" />
          <VtWhatsField label="WhatsApp (mensagens automáticas)" value={f.whats} onChange={s('whats')} width="36%" error={errs.whats} />
          <VtField label="Outro telefone" value={f.phone} onChange={s('phone')} mask="phone" placeholder="(00) 00000-0000" width="28%" error={errs.phone} />
        </div>
        <div className="vt-form-row">
          <VtEmailField label="Email" value={f.email} onChange={s('email')} width="52%" error={errs.email} />
          <VtField label="Nascimento do responsável" value={f.ownerBirth} onChange={s('ownerBirth')} mask="date" placeholder="DD/MM/AAAA" width="34%" hint="p/ msg de aniversário" error={errs.ownerBirth} />
        </div>
        <div className="vt-form-sec">Endereço do responsável <span className="vt-cep-msg">{cepMsg}</span></div>
        <div className="vt-form-row">
          <VtField label="CEP" value={f.cep} onChange={onCep} mask="cep" placeholder="00000-000" width="20%" error={errs.cep} />
          <VtField label="Rua" value={f.street} onChange={s('street')} width="50%" limit={120} />
          <VtField label="Número" value={f.num} onChange={s('num')} width="14%" mask="digits" limit={10} />
          <VtField label="Complemento" value={f.complement} onChange={s('complement')} placeholder="Apto, bloco" width="12%" limit={60} />
        </div>
        <div className="vt-form-row">
          <VtField label="Bairro" value={f.district} onChange={s('district')} width="34%" limit={60} />
          <VtField label="Cidade" value={f.city} onChange={s('city')} width="46%" limit={60} />
          <VtField label="Estado" value={f.state} onChange={s('state')} width="14%" mask="uf" validate="uf" />
        </div>

        {isHorse && (
          <>
            <div className="vt-form-sec">🐴 Propriedade (equino) <span className="vt-cep-msg">{propCepMsg}</span></div>
            <div className="vt-form-row">
              <VtField label="Nome da propriedade" value={f.propName} onChange={s('propName')} placeholder="Ex.: Haras Bela Vista" width="48%" error={errs.propName} limit={80} />
              <VtField label="Proprietário" value={f.propOwner} onChange={s('propOwner')} placeholder="Responsável" width="48%" limit={80} />
            </div>
            <div className="vt-form-row">
              <VtField label="Telefone" value={f.propPhone} onChange={s('propPhone')} mask="phone" placeholder="(00) 00000-0000" width="30%" error={errs.propPhone} />
              <VtField label="CEP" value={f.propCep} onChange={onPropCep} mask="cep" placeholder="00000-000" width="20%" error={errs.propCep} />
              <VtField label="Cidade" value={f.propcity} onChange={s('propcity')} width="36%" limit={60} />
              <VtField label="UF" value={f.propstate} onChange={s('propstate')} width="10%" mask="uf" validate="uf" />
            </div>
            <div className="vt-form-row">
              <VtField label="Endereço" value={f.propstreet} onChange={s('propstreet')} width="74%" limit={120} />
              <VtField label="Número" value={f.propNum} onChange={s('propNum')} width="22%" mask="digits" limit={10} />
            </div>
          </>
        )}

        <div className="vt-form-actions">
          <button className="vt-btn-ghost" onClick={onBack}>Cancelar</button>
          <button className="vt-btn-primary" onClick={save}><VtIcon name="plus" size={16} /> Salvar paciente</button>
        </div>
      </div>
    </div>
  );
}

/* Modal de sucesso pós-cadastro — opção de agendar consulta imediatamente */
function PatientSavedModal({ patient, onList, onAgendar }) {
  return (
    <div className="fin-modal-bg" onClick={onList}>
      <div className="fin-modal vt-saved-modal" style={{ width: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="vt-saved-check"><VtIcon name="check" size={30} /></div>
        <h3 style={{ textAlign: 'center', marginBottom: 4 }}>Paciente cadastrado!</h3>
        <p style={{ textAlign: 'center', marginTop: 0 }}><b>{patient.name}</b> foi salvo com sucesso. Deseja agendar uma consulta agora?</p>
        <div className="vt-saved-actions">
          <button className="vt-btn-ghost" onClick={onList}>Voltar para lista</button>
          <button className="vt-btn-primary" onClick={onAgendar}><VtIcon name="calendar" size={16} /> Agendar consulta agora</button>
        </div>
      </div>
    </div>
  );
}

function PacientesModule({ openOdonto, goAgenda, openAgendaNew, openAtendimento, focusPatientId, clearFocus }) {
  const [view, setView] = vtUseState({ mode: 'list' });
  const [postSave, setPostSave] = vtUseState(null);
  /* Rodada Atendimento & Prontuário (p36, Parte A): retorno
     contextual ao atendimento — quando a ficha é aberta clicando no
     nome/foto do paciente DENTRO de um atendimento, o módulo de
     Atendimentos grava window.vtReturnToAtendimento; aqui ele é
     consumido (uma vez) e a ficha ganha o botão "Voltar ao
     atendimento", que reabre o MESMO atendimento pelo mecanismo de
     foco já existente (openAtendimento com origem na ficha). */
  const [retAt, setRetAt] = vtUseState(null);
  const [patients, setPatients] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.patients) || [];
  });
  const [atendimentos] = vtUseState(() => {
    const d = window.VtStore && window.VtStore.getData();
    return (d && d.atendimentos) || [];
  });
  // foco vindo de outro módulo (ex.: clicar atendimento)
  vtUseEffect(() => {
    if (focusPatientId && typeof focusPatientId === 'object' && focusPatientId.newFor) {
      setView({ mode: 'new', initial: { status: 'Ativo', species: 'Cão', sex: 'Macho', owner: focusPatientId.newFor.owner, propName: focusPatientId.newFor.property } });
      if (clearFocus) clearFocus();
    } else if (focusPatientId) {
      const p = patients.find((x) => x.id === focusPatientId);
      if (p) setView({ mode: 'profile', patient: p });
      if (p && window.vtReturnToAtendimento && window.vtReturnToAtendimento.patientId === p.id) { setRetAt(window.vtReturnToAtendimento); window.vtReturnToAtendimento = null; }
      if (clearFocus) clearFocus();
    }
  }, [focusPatientId]);

  const addPatient = (p) => {
    const exists = patients.some((x) => x.id === p.id);
    // p50: defesa na gravação — paciente que está NASCENDO entra sempre
    // como 'Ativo', venha o status que vier de quem chamou; a edição de
    // paciente existente preserva o status recebido.
    const registro = exists ? p : { ...p, status: 'Ativo' };
    const next = exists ? patients.map((x) => x.id === p.id ? registro : x) : [registro, ...patients];
    setPatients(next);
    // p66: cavalo salvo com propriedade garante a propriedade no
    // CADASTRO de propriedades (antes só o modal rápido e a
    // transferência cadastravam — quem cadastrava pelo formulário
    // completo ficava com a tela de Propriedades vazia).
    let propsNext = null;
    if (registro.species === 'Cavalo' && registro.property && registro.property.name) {
      const regs = ((window.VtStore && window.VtStore.getData()) || {}).propriedades || [];
      if (!regs.some((pr) => (pr.name || pr.nome) === registro.property.name)) {
        const rp = registro.property;
        propsNext = [{ id: 'PR-' + Date.now().toString(36), name: rp.name, owner: rp.owner || '', phone: rp.phone || '', cep: rp.cep || '', street: rp.street || '', num: rp.num || '', complement: rp.complement || '', district: rp.district || '', city: rp.city || '', state: rp.state || '' }, ...regs];
      }
    }
    if (window.VtStore) window.VtStore.setData(propsNext ? { patients: next, propriedades: propsNext } : { patients: next });
    setView({ mode: 'profile', patient: registro });
    if (!exists) setPostSave(registro);
  };
  const setStatus = (p, status) => {
    const next = patients.map((x) => x.id === p.id ? { ...x, status } : x);
    setPatients(next);
    if (window.VtStore) window.VtStore.setData({ patients: next });
    setView({ mode: 'profile', patient: { ...p, status } });
    window.vtToast(`Status alterado para ${status}.`, 'ok');
  };

  if (view.mode === 'profile') return <><PatientProfile patient={view.patient} onBack={() => setView({ mode: 'list' })} onOpenOdonto={(pid) => openOdonto(pid, { module: 'pacientes', patientId: pid || view.patient.id })} goAgenda={goAgenda} atendimentos={atendimentos} openAtendimento={openAtendimento} onEdit={() => setView({ mode: 'edit', patient: view.patient })} onStatus={setStatus} onBackToAtendimento={retAt && openAtendimento ? () => { const r = retAt; setRetAt(null); openAtendimento(r.patientId, r.atendimentoId, { module: 'pacientes', patientId: r.patientId }); } : null} onAfterTransfer={(updated, next) => { setPatients(next); setView({ mode: 'profile', patient: updated }); }} />{postSave && <PatientSavedModal patient={postSave} onList={() => { setPostSave(null); setView({ mode: 'list' }); }} onAgendar={() => { const nome = postSave.name; setPostSave(null); if (openAgendaNew) openAgendaNew(nome); }} />}</>;
  if (view.mode === 'new') return <NewPatientForm initial={view.initial} onBack={() => setView({ mode: 'list' })} onSave={addPatient} />;
  if (view.mode === 'edit') return <NewPatientForm initial={view.patient} onBack={() => setView({ mode: 'profile', patient: view.patient })} onSave={addPatient} />;
  return <><OdontoOrfaosBanner patients={patients} onLinked={() => setPatients(((window.VtStore && window.VtStore.getData()) || {}).patients || patients)} /><PatientsList patients={patients} onOpen={(p) => setView({ mode: 'profile', patient: p })} onNew={() => setView({ mode: 'new' })} /></>;
}

Object.assign(window, { PacientesModule, StatusPill, SpeciesTag, ageFrom, PatientSavedModal });
