/* ============================================================
   VetTooth Pro — Documentos (Fase 4)
   Renderização HTML rica por tipo de documento.
   Design aplicado via vtClinic() (cor, tema, logo, contatos).
   ============================================================ */
const { useState: dUse, useEffect: dEff } = React;

function docCtx(patient, at) {
  const vet = window.vtVetSignature(at.vet);
  // `at` entra no ctx (rodada 2, item 8): as variáveis {{medicamentos}},
  // {{exames}}, {{diagnostico}} e {{orientacoes}} são montadas a partir
  // dele em vtApplyDocVars/docBody.
  return { clinic: window.vtClinic(), vet, patient, tutor: patient.owner, date: window.PR.todayBR(), at: at || null };
}

/* ---- Modelos editáveis (Configurações › Modelos de documentos) --------
   P1 / auditoria §6: o que o usuário edita em Configurações vive em
   d.docTemplates (VtStore) e agora é lido AQUI, por nome, ANTES do
   DOC_TEMPLATES fixo abaixo. Se o usuário editou um modelo, o documento
   gerado usa o texto editado; se criou um modelo novo, ele também gera
   documento por aqui. Modelos que ele nunca tocou continuam caindo no
   fixo. As variáveis {{paciente}}, {{tutor}} e {{veterinario}} funcionam
   nos dois (o fixo usa template literal; o editável, interpolação). */
window.vtDocTemplateText = function (nome) {
  try {
    const d = window.VtStore && window.VtStore.getData();
    const tpl = d && d.docTemplates;
    if (tpl && typeof tpl[nome] === 'string' && tpl[nome].trim()) return tpl[nome];
  } catch (e) {}
  return null;
};
/* ---- Resolução de modelo por TIPO de documento (rodada 2, item 8) ----
   Causa raiz do bug do teste: o receituário é gerado com tipo como
   'Receituário'/'Receituário comum', mas o modelo editado em
   Configurações se chama 'Receituário padrão' — a busca exata por nome
   da rodada 1 nunca casava, e DocPage ainda por cima ignorava o body
   nos tipos estruturados (receituário/pedido de exame). Aqui o tipo é
   resolvido para o modelo certo: nome exato → mesmo nome sem
   caso/acento → regra por família (receituário, exame, laudo,
   pós-operatório, termo/atestado) → inclusão normalizada. */
function vtDocNorm(s) {
  const t = String(s == null ? '' : s).toLowerCase();
  return (t.normalize ? t.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : t).trim();
}
window.vtDocTemplateFor = function (tipo) {
  try {
    const d = window.VtStore && window.VtStore.getData();
    const tpl = d && d.docTemplates;
    if (!tpl) return null;
    const keys = Object.keys(tpl).filter((k) => typeof tpl[k] === 'string' && tpl[k].trim());
    if (!keys.length) return null;
    if (keys.indexOf(tipo) >= 0) return { nome: tipo, texto: tpl[tipo] };
    const nt = vtDocNorm(tipo);
    const exact = keys.find((k) => vtDocNorm(k) === nt);
    if (exact) return { nome: exact, texto: tpl[exact] };
    const byRe = (re) => keys.find((k) => re.test(vtDocNorm(k)));
    let hit = null;
    if (/receitu/.test(nt)) hit = byRe(/receitu/);
    else if (/exame|solicita/.test(nt)) hit = byRe(/exame/);
    else if (/orcament/.test(nt)) hit = byRe(/orcament/);
    else if (/laudo/.test(nt)) hit = byRe(/laudo/);
    else if (/pos[-\s]?operat|posoperatorio/.test(nt)) hit = byRe(/pos[-\s]?operat|posoperatorio/);
    else if (/termo/.test(nt)) hit = keys.find((k) => { const nk = vtDocNorm(k); return nk.indexOf('termo') >= 0 && (nt.indexOf(nk.replace(/^termo de |^termo /, '')) >= 0 || nk.indexOf(nt.replace(/^termo de |^termo /, '')) >= 0); }) || byRe(/termo/);
    else if (/atestado/.test(nt)) hit = byRe(/atestado/);
    if (hit) return { nome: hit, texto: tpl[hit] };
    const incl = keys.find((k) => { const nk = vtDocNorm(k); return nk && (nt.indexOf(nk) >= 0 || nk.indexOf(nt) >= 0); });
    if (incl) return { nome: incl, texto: tpl[incl] };
  } catch (e) {}
  return null;
};
/* Lista de medicamentos do atendimento em texto puro (p/ {{medicamentos}}
   e p/ a seção anexada ao receituário quando o modelo não tem a variável). */
window.vtDocMedsText = function (at) {
  const itens = (at && at.prescricoes) || [];
  if (!itens.length) return '';
  return itens.map((r, i) => {
    const pos = r.posologia || (window.rxPosologiaAuto ? window.rxPosologiaAuto(r.pos) : '') || [r.freq, r.tempo].filter(Boolean).join(' · ');
    const head = `${i + 1}. ${r.nome || ''}${r.conc ? ' ' + r.conc : ''}${r.apresentacao ? ' — ' + r.apresentacao : ''}`;
    const parts = [head];
    if (pos) parts.push(pos);
    if (r.qtdProd) parts.push(`Qtd: ${r.qtdProd} unidade(s)`);
    if (r.obs) parts.push(`Obs: ${r.obs}`);
    return parts.join('\n   ');
  }).join('\n');
};
/* Lista de exames do atendimento em texto puro (idem, {{exames}}).
   Aceita os dois formatos de at.exames: string (legado) e objeto
   {nome, valor, status, resultado, data} (solicitação da rodada 1). */
window.vtDocExamesText = function (at) {
  const exames = (at && at.exames) || [];
  if (!exames.length) return '';
  const money = (v) => (window.vtMoney ? window.vtMoney(Number(v) || 0) : ('R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',')));
  return exames.map((e, i) => {
    if (typeof e !== 'object' || e == null) return `${i + 1}. ${String(e)}`;
    const parts = [`${i + 1}. ${e.nome || 'Exame'}`];
    if (e.data) parts.push(String(e.data));
    if (Number(e.valor) > 0) parts.push(money(e.valor));
    if (e.resultado) parts.push(`Resultado: ${e.resultado}`);
    return parts.join(' · ');
  }).join('\n');
};
/* Itens do orçamento do atendimento em texto puro (p/ {{itens_orcamento}}
   e p/ a seção anexada ao documento quando o modelo editado não tem a
   variável). SOMENTE o que o cliente pode ver: descrição, quantidade,
   valor unitário, subtotal por item e os totais da aba Orçamento
   (subtotal, taxas, desconto, total — mesma fórmula de PrOrcamento).
   Custo/lucro/margem da planilha interna NUNCA entram aqui. */
window.vtDocOrcamentoText = function (at) {
  const orc = (at && at.orcamento) || null;
  const itens = (orc && orc.items) || [];
  if (!itens.length) return '';
  const money = (v) => (window.vtMoney ? window.vtMoney(Number(v) || 0) : ('R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',')));
  const linhas = itens.map((r, i) => {
    const qtd = Number(r.qtd) || 1;
    const vu = Number(r.valor) || 0;
    return `${i + 1}. ${r.nome || r.tipo || 'Item'} — ${qtd} x ${money(vu)} = ${money(vu * qtd)}`;
  });
  const subtotal = itens.reduce((s, r) => s + (Number(r.valor) || 0) * (Number(r.qtd) || 1), 0);
  const taxa = Number(orc.taxa) || 0;
  const desconto = Number(orc.desconto) || 0;
  const total = Math.max(0, subtotal + taxa - desconto);
  linhas.push('');
  linhas.push(`Subtotal: ${money(subtotal)}`);
  if (taxa > 0) linhas.push(`Taxas: ${money(taxa)}`);
  if (desconto > 0) linhas.push(`Desconto: ${money(desconto)}`);
  linhas.push(`Total: ${money(total)}`);
  return linhas.join('\n');
};
/* Total numérico do orçamento (mesma fórmula da aba) p/ {{total_orcamento}}. */
window.vtDocOrcamentoTotal = function (at) {
  const orc = (at && at.orcamento) || null;
  const itens = (orc && orc.items) || [];
  const subtotal = itens.reduce((s, r) => s + (Number(r.valor) || 0) * (Number(r.qtd) || 1), 0);
  return Math.max(0, subtotal + (Number(orc && orc.taxa) || 0) - (Number(orc && orc.desconto) || 0));
};
function vtApplyDocVars(text, ctx) {
  const vetName = (ctx.vet && ctx.vet.name) ? ('M.V. ' + ctx.vet.name) : '';
  const at = ctx.at || null;
  const diag = at && at.diag ? (at.diag.principal || '') : '';
  const suspeita = (at && (at.exameSuspeita || diag)) || '';
  return String(text == null ? '' : text)
    .replace(/\{\{\s*paciente\s*\}\}/gi, (ctx.patient && ctx.patient.name) || '')
    .replace(/\{\{\s*tutor\s*\}\}/gi, ctx.tutor || '')
    .replace(/\{\{\s*veterinario\s*\}\}/gi, vetName)
    .replace(/\{\{\s*data\s*\}\}/gi, ctx.date || '')
    .replace(/\{\{\s*medicamentos\s*\}\}/gi, window.vtDocMedsText(at))
    .replace(/\{\{\s*exames\s*\}\}/gi, window.vtDocExamesText(at))
    .replace(/\{\{\s*diagnostico\s*\}\}/gi, diag)
    .replace(/\{\{\s*achados\s*\}\}/gi, diag)
    .replace(/\{\{\s*suspeita\s*\}\}/gi, suspeita)
    .replace(/\{\{\s*orientacoes\s*\}\}/gi, (at && (at.rxObs || at.prescricaoInstrucoes)) || '')
    .replace(/\{\{\s*itens_orcamento\s*\}\}/gi, window.vtDocOrcamentoText(at))
    .replace(/\{\{\s*total_orcamento\s*\}\}/gi, (window.vtMoney ? window.vtMoney(window.vtDocOrcamentoTotal(at)) : ('R$ ' + window.vtDocOrcamentoTotal(at).toFixed(2).replace('.', ','))));
}

/* ---- Normalização anti-duplicidade (Rodada Documentos) ----
   O DocPage é dono do "chrome" do documento (cabeçalho da clínica,
   cartão de identificação do paciente, título e bloco de assinaturas).
   Os textos de corpo, porém, nascem de fontes que embutem esse mesmo
   chrome: os modelos-semente antigos de Configurações (documentos
   completos em texto), o rxToText, o examText() e os fallbacks do
   docBody. Esta função remove do CORPO apenas os blocos de chrome —
   título inicial, identificação/profissional/clínica na zona do
   cabeçalho, bloco de assinatura no fim e placeholders vazios —
   preservando todo o conteúdo clínico e os brancos legais (CPF/Tel/
   Endereço das receitas controladas, dados ICP-Brasil, "Documento
   nato-digital", linhas de validade). Aplicada na saída do docBody e
   na renderização em texto do DocPage: cobre modelos antigos salvos
   na loja e documentos já emitidos (at.documentos[]) sem reescrever
   nada do que está salvo. */
function vtDocStripChrome(texto, tipo, clinic) {
  if (texto == null) return texto;
  const clinName = clinic && clinic.name ? String(clinic.name).trim() : '';
  const clinAddr = clinic && clinic.address ? String(clinic.address).trim() : '';
  const nt = vtDocNorm(tipo || '');
  const isRule = (l) => /^[\s─\-_=~]{4,}$/.test(l);
  const lines = String(texto).split('\n');
  const drop = new Set();
  /* — bloco de assinatura no fim: a última linha "M.V. ..." só é
     assinatura se tudo depois dela for rodapé (nome da clínica, Data:,
     nato-digital, dados ICP) — menções a "M.V." no meio de frases dos
     textos legais nunca começam a linha, então não são tocadas. — */
  const footOk = (tk) => !tk
    || /^(Data:|Documento nato-digital|Certificado|AC:|Válido|Série|Vias\b)/.test(tk)
    || (clinName && tk === clinName) || (clinAddr && tk === clinAddr);
  for (let j = lines.length - 1; j >= Math.max(0, lines.length - 14); j--) {
    const t = lines[j].trim();
    if (!/^M\.V\.\s+\S/.test(t)) continue;
    // (a) tudo depois é rodapé conhecido (data, nato-digital, ICP…); ou
    // (b) há uma linha de assinatura (régua/sublinhados) logo antes —
    //     é o bloco "_____\nM.V. nome" dos geradores e das sementes,
    //     mesmo quando depois dele vem texto livre de rodapé.
    let ok = true;
    for (let k = j + 1; k < lines.length; k++) {
      if (!footOk(lines[k].trim()) && !isRule(lines[k])) { ok = false; break; }
    }
    if (!ok) {
      ok = false;
      for (let k = j - 1; k >= Math.max(0, j - 2); k--) {
        if (isRule(lines[k])) { ok = true; drop.add(k); break; }
        if (lines[k].trim()) break;
      }
    }
    if (ok) {
      drop.add(j);
      if (j > 0 && isRule(lines[j - 1])) drop.add(j - 1);
      if (j + 1 < lines.length && clinName && lines[j + 1].trim() === clinName) drop.add(j + 1);
    }
    break;
  }
  /* — zona do cabeçalho: título, réguas, linha do profissional, nome/
     endereço da clínica e linhas de identificação — */
  const idRe = /^(Paciente|Responsável|Responsavel|Responsável\(a\)|Tutor|Tutor\(a\)|Sexo|Microchip|Espécie|Especie|Raça|Cor\/pelagem)\s*:/i;
  const titleKw = /receitu|exame|orcament|laudo|termo|atestado|orienta|solicita|documento|prescri|internac|eutanas|obito|saude|sanidade|vacin|repouso|encaminh|responsab|telemedicina|pos-operatorio/;
  let titles = 0;
  let inHeader = true;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (drop.has(i)) continue;
    const l = lines[i];
    const t = l.trim();
    if (inHeader) {
      if (!t) continue;
      if (isRule(l)) continue;
      const nl = vtDocNorm(t);
      const titleMatch = !!(nl && nt && (nl === nt || nl.indexOf(nt) === 0 || nt.indexOf(nl) === 0 || nl.indexOf(nt.split(' ')[0]) === 0));
      const capsTitle = titles < 2 && t.length <= 95 && !/:/.test(t) && /[A-ZÀ-Þ]/.test(t) && t === t.toUpperCase() && titleKw.test(nl);
      if (titleMatch || capsTitle) { titles++; continue; }
      if (/^(Validade|Válido|Vias)\b/i.test(t)) { out.push(l); continue; }
      if (/^M\.V\.\s/i.test(t)) continue;
      if (clinName && t === clinName) continue;
      if (clinAddr && t === clinAddr) continue;
      if (idRe.test(t)) continue;
      inHeader = false;
    }
    /* placeholders vazios (número solitário "1.", marcador solitário)
       nunca são conteúdo — é o "Prescrição:\n1." vazio da semente. */
    if (/^\s*\d+[.)]\s*$/.test(l) || /^\s*[-•*]\s*$/.test(l)) continue;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

window.DOC_TEMPLATES = {
  'Atestado de saúde': (c) => `ATESTADO DE SAÚDE\n\nAtesto, para os devidos fins, que o animal ${c.patient.name} (espécie ${c.patient.species}, raça ${c.patient.breed}, sexo ${c.patient.sex}), de propriedade de ${c.tutor}, foi submetido a exame clínico nesta data e encontra-se em bom estado geral de saúde, apto para as atividades a que se destina.\n\nObservações: ___________________________________________\n\n${c.clinic.address || ''}\nData: ${c.date}`,
  'Atestado de sanidade': (c) => `ATESTADO DE SANIDADE\n\nAtesto que o animal ${c.patient.name} (${c.patient.species} · ${c.patient.breed}), de propriedade de ${c.tutor}, encontra-se clinicamente sadio, sem sinais de doença infectocontagiosa no momento do exame.\n\nData: ${c.date}`,
  'Atestado de repouso': (c) => `ATESTADO DE REPOUSO\n\nAtesto que o animal ${c.patient.name} (${c.patient.species} · ${c.patient.breed}), de propriedade de ${c.tutor}, necessita de repouso pelo período de ___ dias, a contar de ${c.date}, devendo ser afastado de atividades físicas, exercícios e esforços durante este período.\n\nMotivo: ___________________________________________\nObservações: ___________________________________________\n\nData: ${c.date}`,
  'Atestado de óbito': (c) => `ATESTADO DE ÓBITO\n\nAtesto o óbito do animal ${c.patient.name} (${c.patient.species} · ${c.patient.breed}), de propriedade de ${c.tutor}, ocorrido em ___/___/______.\n\nCausa provável: ___________________________________________\n\nData: ${c.date}`,
  'Termo de consentimento': (c) => `TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO\n\nEu, ${c.tutor}, responsável pelo animal ${c.patient.name} (${c.patient.species}), declaro que fui devidamente informado(a) pelo(a) médico(a) veterinário(a) sobre o procedimento indicado, seus riscos, benefícios e alternativas, e AUTORIZO sua realização.\n\nDeclaro estar ciente de que a medicina veterinária não é ciência exata e não há garantia de resultados.\n\nData: ${c.date}`,
  'Termo de consentimento anestésico': (c) => `TERMO DE CONSENTIMENTO ANESTÉSICO\n\nEu, ${c.tutor}, autorizo a sedação/anestesia do animal ${c.patient.name} (${c.patient.species}), estando ciente dos riscos anestésicos inerentes ao procedimento, classificação ASA e da necessidade de exames pré-operatórios.\n\nData: ${c.date}`,
  'Termo de internação': (c) => `TERMO DE INTERNAÇÃO\n\nEu, ${c.tutor}, autorizo a internação do animal ${c.patient.name} (${c.patient.species}) para tratamento, estando ciente das condutas, custos e da rotina hospitalar.\n\nMotivo da internação: ___________________________________\nData de entrada: ${c.date}`,
  'Termo de responsabilidade': (c) => `TERMO DE RESPONSABILIDADE\n\nEu, ${c.tutor}, assumo total responsabilidade pelos cuidados, administração de medicações e seguimento das orientações referentes ao animal ${c.patient.name} (${c.patient.species}).\n\nData: ${c.date}`,
  'Termo de eutanásia': (c) => `TERMO DE CONSENTIMENTO PARA EUTANÁSIA\n\nEu, ${c.tutor}, responsável pelo animal ${c.patient.name} (${c.patient.species}), após esclarecimento do(a) médico(a) veterinário(a) quanto ao quadro clínico e prognóstico, AUTORIZO o procedimento de eutanásia, conforme Resolução CFMV.\n\nData: ${c.date}`,

  /* ============================================================
     NOVOS DOCUMENTOS — v5
     Elaborados conforme legislação veterinária brasileira vigente:
     CC arts. 927/945/951 · CFMV Res. 722/2002, 1000/2012,
     1236/2018, 1377/2022 · Lei 9.605/98 · IN MAPA 35/2006
     ============================================================ */

  'Atestado Sanitário': (c) => `ATESTADO SANITÁRIO\n\nEu, M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, atesto para os devidos fins que o animal abaixo identificado foi submetido a exame clínico nesta data e encontra-se em condições sanitárias adequadas.\n\nIDENTIFICAÇÃO DO ANIMAL:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nPelagem/Cor: ___________ | Idade: ___________ | Peso: ___________ kg\nMicrochip/Tatuagem: ${c.patient.chip || '___________'}\n\nPROPRIETÁRIO/RESPONSÁVEL:\nNome: ${c.tutor}\nCPF/CNPJ: _________________________\nEndereço: _________________________\n\nSITUAÇÃO SANITÁRIA:\n[ ] Livre de sinais clínicos de doenças infectocontagiosas\n[ ] Vacinação atualizada conforme calendário profilático\n[ ] Controle de ecto e endoparasitos realizado em: ___/___/______\n\nFINALIDADE DECLARADA:\n[ ] Transporte / trânsito interestadual   [ ] Exposição / evento   [ ] Reprodução\n[ ] Outra: ___________\n\nObservações: _________________________\n\nValidade: ___ dias contados desta data.\nFundamentação: Instrução Normativa MAPA nº 35/2006 e Resoluções CFMV.\n\nLocal: ${c.clinic.name || '___________'} — Data: ${c.date}`,

  'Atestado de Vacinação': (c) => `ATESTADO DE VACINAÇÃO\n\nEu, M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, atesto que o animal abaixo identificado recebeu as seguintes imunizações sob minha responsabilidade técnica:\n\nIDENTIFICAÇÃO DO ANIMAL:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg | Microchip: ${c.patient.chip || '___________'}\nProprietário(a): ${c.tutor}\n\nREGISTRO DE VACINAÇÕES:\n\nVacina: ___________________________\nFabricante / Lote: ___________ / ___________ | Via: ___________\nData de aplicação: ___/___/______ | Próxima dose: ___/___/______\n\nVacina: ___________________________\nFabricante / Lote: ___________ / ___________ | Via: ___________\nData de aplicação: ___/___/______ | Próxima dose: ___/___/______\n\nVacina: ___________________________\nFabricante / Lote: ___________ / ___________ | Via: ___________\nData de aplicação: ___/___/______ | Próxima dose: ___/___/______\n\nVacina: ___________________________\nFabricante / Lote: ___________ / ___________ | Via: ___________\nData de aplicação: ___/___/______ | Próxima dose: ___/___/______\n\nAntiparasitário: _________________________\nData de aplicação: ___/___/______ | Próxima aplicação: ___/___/______\n\nObservações: _________________________\n\nEste atestado não substitui a Caderneta/Carteirinha de Vacinação do animal.\nFundamentação: Resolução CFMV nº 1236/2018.\n\nData: ${c.date}`,

  'Atestado de Encaminhamento': (c) => `ATESTADO DE ENCAMINHAMENTO\n\nEu, M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}${c.vet.especialidade ? ', ' + c.vet.especialidade : ''}, atesto que o animal abaixo identificado foi atendido nesta clínica e está sendo encaminhado para avaliação e/ou tratamento especializado.\n\nIDENTIFICAÇÃO DO ANIMAL:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg\nProprietário(a): ${c.tutor}\n\nMOTIVO DO ENCAMINHAMENTO:\n_____________________________________________\n_____________________________________________\n\nHIPÓTESE DIAGNÓSTICA / DIAGNÓSTICO:\n_____________________________________________\n\nEXAMES JÁ REALIZADOS:\n_____________________________________________\n\nMEDICAÇÕES EM USO (dose e posologia):\n_____________________________________________\n\nENCАМИНHАDО PARA:\nNome / Clínica: _________________________\nEspecialidade: _________________________\nContato: _________________________\n\nGRAU DE URGÊNCIA:\n[ ] Eletivo (consulta programada)   [ ] Urgente — em até 24h   [ ] Emergência — imediato\n\nObservações clínicas adicionais:\n_________________________\n\nEstamos à disposição para contato e troca de informações clínicas.\nTelefone da clínica de origem: _________________________\n\nData: ${c.date}`,

  'Termo de Consentimento para Telemedicina Veterinária': (c) => `TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO\nPARA ATENDIMENTO POR TELEMEDICINA VETERINÁRIA\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nEndereço: _________________________\nMunicípio / UF: _________________________   CEP: ___________\nTelefone: _________________________   E-mail: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Microchip: ${c.patient.chip || '___________'}\n\nDECLARO que fui devidamente informado(a) e CONSINTO com a realização de atendimento veterinário por meio de plataforma de telemedicina, pelo(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, nos seguintes termos:\n\n1. NATUREZA E LIMITAÇÕES DO ATENDIMENTO\n   a) O atendimento telepresencial é realizado remotamente, sem contato físico direto com o animal;\n   b) Diagnósticos remotos estão sujeitos a maior margem de incerteza em relação ao exame clínico presencial;\n   c) Em casos de emergência, devo buscar atendimento presencial imediato;\n   d) Exames físicos, laboratoriais e de imagem não são realizáveis por este meio.\n\n2. OBRIGAÇÕES DO PROPRIETÁRIO\n   a) Fornecer informações verídicas, completas e atualizadas sobre o animal;\n   b) Seguir rigorosamente as orientações fornecidas pelo veterinário;\n   c) Comunicar imediatamente qualquer piora ou intercorrência;\n   d) Buscar atendimento presencial sempre que o veterinário indicar.\n\n3. PRESCRIÇÃO ELETRÔNICA\nEstou ciente de que receituários emitidos por telemedicina são válidos conforme regulamentação vigente e que a dispensação de medicamentos controlados exige presença física.\n\n4. PRIVACIDADE E PROTEÇÃO DE DADOS\nO atendimento poderá ser gravado para fins de prontuário eletrônico, com meu consentimento. Os dados são tratados conforme a LGPD (Lei 13.709/2018) e política de privacidade da clínica.\n\n5. RESPONSABILIDADE CIVIL\nDeclaro estar ciente das limitações inerentes à telemedicina veterinária, isentando o profissional de responsabilidade por limitações diagnósticas decorrentes exclusivamente da modalidade de atendimento remoto.\n\nFundamentação: Resolução CFMV nº 1377/2022; LGPD Lei 13.709/2018.\n\nData: ${c.date}`,

  'Termo de Internação e Tratamento Clínico ou Pós-Cirúrgico': (c) => `TERMO DE INTERNAÇÃO E TRATAMENTO CLÍNICO OU PÓS-CIRÚRGICO\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nEndereço: _________________________\nMunicípio / UF: _________________________   CEP: ___________\nTelefone principal: _________________________\nTelefone para emergência / familiar: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg | Microchip: ${c.patient.chip || '___________'}\n\nMOTIVO DA INTERNAÇÃO: _________________________\nDATA DE ENTRADA: ${c.date}   PREVISÃO DE ALTA: ___/___/______\n\nDECLARO que fui devidamente informado(a) sobre o quadro clínico do animal e AUTORIZO sua internação e o tratamento necessário, estando ciente das seguintes condições:\n\n1. PROCEDIMENTOS AUTORIZADOS DURANTE A INTERNAÇÃO\n   Autorizo exames laboratoriais/imagem, fluidoterapia, medicações, curativos e demais procedimentos de suporte à vida necessários à evolução clínica do animal.\n\n2. PROCEDIMENTOS ADICIONAIS\n   Em caso de necessidade de procedimento cirúrgico ou anestésico não previsto neste ato, serei contatado(a) previamente. Em situação de risco iminente de vida e impossibilidade de contato, autorizo a equipe veterinária a tomar as medidas emergenciais necessárias.\n\n3. COMUNICAÇÃO E VISITAS\n   a) Serei informado(a) da evolução clínica conforme rotina da clínica;\n   b) Visitas ao animal serão realizadas conforme regulamento interno;\n   c) Em caso de piora súbita ou risco de óbito, serei contatado(a) imediatamente.\n\n4. ESTIMATIVA DE CUSTOS E OBRIGAÇÕES FINANCEIRAS\n   Estimativa de custos apresentada: R$ _________________________\n   Sou ciente de que os custos podem variar conforme evolução clínica.\n   Comprometo-me ao pagamento dos valores devidos no ato da alta hospitalar.\n\n5. RESPONSABILIDADE CIVIL\n   Declaro estar ciente de que a medicina veterinária constitui obrigação de meio (CC art. 951), não havendo garantia de resultado, e que o profissional empregará toda a diligência técnica disponível.\n\n6. ALTA E RETIRADA\n   Comprometo-me a retirar o animal no prazo indicado pela equipe veterinária. A permanência além da alta médica poderá gerar custos adicionais de diária.\n\nData: ${c.date}`,

  'Termo para Realização de Procedimentos Anestésicos': (c) => `TERMO DE CONSENTIMENTO PARA REALIZAÇÃO DE PROCEDIMENTOS ANESTÉSICOS\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg\nClassificação ASA: [ ] I   [ ] II   [ ] III   [ ] IV   [ ] V\n\nDECLARO que fui informado(a) pelo(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, sobre a necessidade e riscos do procedimento anestésico e AUTORIZO sua realização.\n\n1. PROCEDIMENTO E TÉCNICA ANESTÉSICA\n   Procedimento: _________________________\n   Técnica proposta: [ ] Sedação   [ ] Anestesia geral inalatória   [ ] Anestesia geral injetável\n   [ ] Bloqueio regional / epidural   [ ] Anestesia local\n\n2. EXAMES PRÉ-ANESTÉSICOS REALIZADOS\n   [ ] Hemograma completo   [ ] Bioquímica sérica (ALT, creatinina, glicose)\n   [ ] Urinálise   [ ] Eletrocardiograma (ECG)   [ ] Radiografia torácica\n   [ ] Ultrassonografia abdominal   [ ] Coagulograma\n   [ ] Outros: ___________\n   Resultado relevante: _________________________\n\n3. RISCOS ANESTÉSICOS INFORMADOS\n   a) Reações de hipersensibilidade/alergia a fármacos;\n   b) Depressão cardiorrespiratória;\n   c) Hipotermia, hipotensão arterial e alterações de glicemia;\n   d) Aspiração de conteúdo gástrico (risco aumentado sem jejum adequado);\n   e) Bradicardia, parada cardiorrespiratória e óbito anestésico;\n   f) Em animais ASA III, IV ou V, o risco de complicação grave é significativamente elevado;\n   g) Complicações pós-anestésicas: náuseas, vômitos, agitação, hipóxia.\n\n4. PERÍODO DE JEJUM\n   Confirmo que o animal encontra-se em jejum alimentar de ___ horas e hídrico de ___ horas.\n\n5. AUTORIZAÇÃO\n   Diante do exposto, AUTORIZO a realização do procedimento anestésico e estou ciente de todos os riscos descritos.\n\nFundamentação: Resolução CFMV nº 722/2002.\n\nData: ${c.date}`,

  'Termo para Realização de Exames': (c) => `TERMO DE CONSENTIMENTO PARA REALIZAÇÃO DE EXAMES DIAGNÓSTICOS\n\nEu, ${c.tutor},\nCPF: _________________________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg\n\nDECLARO que fui devidamente informado(a) sobre a necessidade dos exames diagnósticos indicados pelo(a) M.V. ${c.vet.name || '___________'} e AUTORIZO sua realização.\n\n1. EXAMES AUTORIZADOS\n   _________________________\n   _________________________\n   _________________________\n\n2. FINALIDADE CLÍNICA\n   [ ] Diagnóstico inicial   [ ] Monitoramento de tratamento   [ ] Avaliação pré-cirúrgica\n   [ ] Controle de enfermidade crônica   [ ] Outro: ___________\n\n3. PROCEDIMENTOS ASSOCIADOS E RESPECTIVOS RISCOS\n   [ ] Venopunção (coleta de sangue) — risco mínimo\n   [ ] Cateterismo urinário — risco de infecção e desconforto\n   [ ] Sedação / anestesia geral — riscos conforme Termo Anestésico\n   [ ] Biópsia de tecido — risco de hemorragia e infecção local\n   [ ] Punção de cavidades (tórax / abdômen) — risco de pneumotórax, hemorragia\n   [ ] Endoscopia — risco de perfuração e reações à sedação\n   [ ] Outros: _________________________\n\n   Fui informado(a) dos riscos específicos de cada procedimento acima marcado.\n\n4. RESULTADOS E INTERPRETAÇÃO\n   Compreendo que os resultados serão interpretados pelo médico(a) veterinário(a) responsável e que um único exame não constitui diagnóstico definitivo isolado.\n\n5. CUSTOS\n   Estimativa de custos informada: R$ _________________________\n\nData: ${c.date}`,

  'Termo para Realização de Procedimentos Terapêuticos de Risco': (c) => `TERMO DE CONSENTIMENTO PARA REALIZAÇÃO DE PROCEDIMENTOS TERAPÊUTICOS DE RISCO\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nEndereço: _________________________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg\n\nDECLARO que fui devidamente informado(a) pelo(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, sobre a natureza, riscos e alternativas do(s) seguinte(s) procedimento(s) terapêutico(s) de risco:\n\n1. PROCEDIMENTO(S) A SER(EM) REALIZADO(S)\n   _________________________\n   _________________________\n\n2. INDICAÇÃO CLÍNICA\n   _________________________\n\n3. RISCOS ESPECÍFICOS INFORMADOS\n   a) Reações adversas e hipersensibilidade às medicações/agentes utilizados;\n   b) Complicações locais: hematoma, infecção, deiscência, necrose;\n   c) Complicações sistêmicas: choque anafilático, insuficiência orgânica aguda;\n   d) Falha terapêutica com necessidade de procedimentos adicionais ou cirúrgicos;\n   e) Piora transitória do quadro clínico antes de melhora (efeito paradoxal);\n   f) Risco de óbito em quadros clínicos graves;\n   g) Riscos específicos deste procedimento: _________________________\n\n4. ALTERNATIVAS TERAPÊUTICAS\n   Alternativas informadas: _________________________\n   Motivo da escolha do procedimento indicado: _________________________\n\n5. PROGNÓSTICO SEM O PROCEDIMENTO\n   _________________________\n\n6. AUTORIZAÇÃO\n   Diante do exposto, AUTORIZO a realização do(s) procedimento(s) descrito(s), declarando estar plenamente ciente dos riscos informados.\n\n   Declaro que a medicina veterinária constitui obrigação de meio (CC art. 951), cabendo ao profissional empregar toda a diligência e técnica disponíveis, sem garantia de resultado.\n\nData: ${c.date}`,

  'Termo de Óbito': (c) => `TERMO DE DECLARAÇÃO DE ÓBITO E CIÊNCIA DO PROPRIETÁRIO\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nEndereço: _________________________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nMicrochip: ${c.patient.chip || '___________'}\n\nDECLARO que fui informado(a) pelo(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, do óbito do animal acima identificado.\n\nDATA E HORA DO ÓBITO: ___/___/______ às ___:___h\n\nCIRCUNSTÂNCIAS:\n[ ] Óbito natural durante internação / tratamento clínico\n[ ] Óbito intraoperatório\n[ ] Óbito em período pós-anestésico / pós-operatório imediato\n[ ] Óbito após alta hospitalar\n[ ] Animal chegou sem vida à clínica\n[ ] Outras circunstâncias: _________________________\n\nCAUSA PROVÁVEL DO ÓBITO (conforme avaliação clínica):\n_________________________\n_________________________\n\nDESTINO DO CORPO:\n[ ] Retirado pelo proprietário em: ___/___/______\n[ ] Cremação individual — Empresa credenciada: _________________________\n[ ] Cremação coletiva\n[ ] Necropsia solicitada pelo proprietário   [ ] Necropsia não solicitada\n[ ] Encaminhado para laboratório: _________________________\n\nDECLARO que fui informado(a) de que:\n   a) A equipe veterinária empregou todos os esforços técnicos disponíveis no tratamento do animal;\n   b) A medicina veterinária constitui obrigação de meio, não havendo garantia de resultado;\n   c) Não tenho ressalvas quanto ao atendimento prestado: [ ] Confirmo   [ ] Tenho ressalvas (descrever abaixo)\n\nRessalvas / Observações: _________________________\n\nData: ${c.date}`,

  'Termo para Realização de Eutanásia': (c) => `TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO\nPARA REALIZAÇÃO DE EUTANÁSIA\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nEndereço: _________________________\nMunicípio / UF: _________________________   CEP: ___________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg | Microchip: ${c.patient.chip || '___________'}\n\nDECLARO que, após ter sido devidamente esclarecido(a) pelo(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, sobre o diagnóstico, o prognóstico e a impossibilidade ou inviabilidade de recuperação do animal, de forma LIVRE, VOLUNTÁRIA e CONSCIENTE, sem coação de qualquer natureza, AUTORIZO a realização da eutanásia.\n\n1. DIAGNÓSTICO E PROGNÓSTICO\n   Diagnóstico: _________________________\n   Prognóstico: [ ] Reservado   [ ] Grave   [ ] Desfavorável / Terminal\n   Qualidade de vida comprometida de forma irreversível: [ ] Sim   [ ] Não\n\n2. MOTIVO DA SOLICITAÇÃO\n   [ ] Doença terminal sem perspectiva de cura ou controle efetivo\n   [ ] Sofrimento contínuo e irreversível incompatível com bem-estar animal\n   [ ] Indicação médico-veterinária por esgotamento terapêutico\n   [ ] Outros: _________________________\n\n3. ALTERNATIVAS TERAPÊUTICAS INFORMADAS\n   _________________________\n   Motivo pelo qual a eutanásia foi escolhida: _________________________\n\n4. MÉTODO E PROTOCOLO\n   O procedimento será realizado com agente(s) eutanásico(s) por via venosa, conforme protocolo humanitário aprovado pelo CFMV, assegurando ausência de dor e sofrimento ao animal.\n\n5. CIÊNCIA DAS NORMAS LEGAIS\n   Declaro estar ciente de que:\n   a) A eutanásia é autorizada pela Resolução CFMV nº 1000/2012 mediante preenchimento dos critérios de bem-estar animal e indicação técnica;\n   b) A eutanásia por motivo fútil ou sem indicação clínica pode caracterizar crime de maus-tratos (Lei 9.605/98, art. 32, §§ 1º e 2º), com pena de detenção e multa;\n   c) A realização da eutanásia sem autorização expressa e escrita do proprietário é vedada, salvo em casos de emergência humanitária.\n\n6. DESTINO DO CORPO\n   [ ] Retirado pelo proprietário   [ ] Cremação individual   [ ] Cremação coletiva\n   Empresa de cremação: _________________________\n\nDeclaração tomada de forma livre e consciente, sem coação ou pressão de qualquer natureza.\nFundamentação: Resolução CFMV nº 1000/2012; Lei 9.605/98 art. 32.\n\nData: ${c.date}`,

  'Termo para Realização de Procedimentos Cirúrgicos': (c) => `TERMO DE CONSENTIMENTO PARA REALIZAÇÃO DE PROCEDIMENTOS CIRÚRGICOS\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nIdade: ___________ | Peso: ___________ kg | Microchip: ${c.patient.chip || '___________'}\nClassificação ASA: [ ] I   [ ] II   [ ] III   [ ] IV   [ ] V\n\nDECLARO que fui devidamente informado(a) pelo(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, sobre o procedimento cirúrgico indicado e AUTORIZO sua realização.\n\n1. IDENTIFICAÇÃO DO PROCEDIMENTO\n   Nome da cirurgia: _________________________\n   Duração estimada: ___________ | Anestesia: [ ] Geral   [ ] Local / Regional   [ ] Epidural\n\n2. INDICAÇÃO CLÍNICA\n   _________________________\n\n3. RISCOS CIRÚRGICOS E ANESTÉSICOS INFORMADOS\n   a) Complicações anestésicas: hipotensão, bradicardia, laringoespasmo, óbito anestésico;\n   b) Hemorragia intraoperatória com possível necessidade de transfusão;\n   c) Infecção da ferida cirúrgica e deiscência de sutura;\n   d) Formação de seroma ou hematoma pós-operatório;\n   e) Rejeição de implantes ou materiais de síntese;\n   f) Lesão inadvertida de estruturas adjacentes;\n   g) Necessidade de revisão cirúrgica;\n   h) Óbito intraoperatório ou no período pós-operatório imediato;\n   i) Riscos específicos desta cirurgia: _________________________\n\n4. ALTERNATIVAS TERAPÊUTICAS\n   _________________________\n   Motivo da escolha cirúrgica: _________________________\n\n5. AUTORIZAÇÃO PARA PROCEDIMENTOS INTRAOPERATÓRIOS ADICIONAIS\n   Autorizo a equipe cirúrgica a realizar procedimentos adicionais necessários que sejam identificados durante o ato operatório para preservação da vida e saúde do animal, informando-me posteriormente.\n\n6. JEJUM\n   Confirmo jejum alimentar de ___ horas e hídrico de ___ horas.\n\n7. CUIDADOS PÓS-OPERATÓRIOS\n   Comprometo-me a seguir rigorosamente as orientações de pós-operatório, comparecer às consultas de retorno agendadas e comunicar imediatamente qualquer intercorrência.\n\n8. CUSTOS\n   Estimativa de custos informada: R$ _________________________\n   Estou ciente de que custos adicionais poderão ocorrer durante ou após o procedimento.\n\n   Declaro que a medicina veterinária constitui obrigação de meio (CC art. 951), não havendo garantia de resultado.\n\nData: ${c.date}`,

  'Termo para Retirada sem Alta Médica': (c) => `TERMO DE RETIRADA DE ANIMAL DO SERVIÇO VETERINÁRIO SEM ALTA MÉDICA\n\nEu, ${c.tutor},\nCPF: _________________________   RG: _________________________\nEndereço: _________________________\nMunicípio / UF: _________________________   CEP: ___________\nTelefone: _________________________\n\nna qualidade de proprietário(a)/responsável pelo animal:\nNome: ${c.patient.name}\nEspécie: ${c.patient.species} | Raça: ${c.patient.breed || '—'} | Sexo: ${c.patient.sex || '—'}\nMicrochip: ${c.patient.chip || '___________'}\n\nDECLARO que, por decisão própria e a meu exclusivo risco, solicito nesta data (${c.date}) a retirada do animal acima identificado do serviço veterinário de ${c.clinic.name || 'esta clínica'} ANTES do recebimento de alta médica, estando PLENAMENTE CIENTE de que:\n\n1. SITUAÇÃO CLÍNICA ATUAL\n   Diagnóstico / quadro: _________________________\n   Tratamento em curso: _________________________\n\n2. RISCOS DA RETIRADA ANTECIPADA\n   a) Interrupção de tratamento em andamento, com risco de agravamento do quadro clínico;\n   b) Risco de recidiva, complicações e óbito do animal;\n   c) O animal necessita de monitoração contínua não realizável em domicílio;\n   d) O médico(a) veterinário(a) responsável se opõe formalmente à retirada neste momento.\n\n3. ORIENTAÇÕES RECEBIDAS PARA CUIDADOS EM DOMICÍLIO\n   Medicações e posologia: _________________________\n   Restrições e cuidados: _________________________\n   Retornar para consulta em: _________________________\n   Buscar emergência veterinária caso: _________________________\n\n4. EXONERAÇÃO DE RESPONSABILIDADE\n   Reconheço e DECLARO expressamente que a ${c.clinic.name || 'clínica veterinária'}, seus sócios, colaboradores e o(a) M.V. ${c.vet.name || '___________'}, CRMV ${c.vet.crmv || '___________'}, ficam exonerados de qualquer responsabilidade civil ou criminal por eventos adversos, agravamento do quadro ou óbito do animal, decorrentes direta ou indiretamente da retirada antecipada ora solicitada por minha exclusiva vontade.\n\n5. DECLARAÇÃO FINAL\n   Afirmo que a decisão foi tomada de forma livre, consciente e sem qualquer coação, tendo sido devidamente alertado(a) de todos os riscos envolvidos.\n\nFundamentação: Código Civil Brasileiro arts. 927 e 945; Código de Ética Médico-Veterinário CFMV.\n\nTestemunha: _________________________   CPF: _________________________\n\nData: ${c.date}`,
};

function docBody(tipo, ctx) {
  // 1) modelo editado/criado pelo usuário em Configurações (override),
  //    resolvido por TIPO (vtDocTemplateFor) — não só pelo nome exato.
  //    O texto do modelo é a BASE do documento; os dados variáveis do
  //    atendimento entram pelas variáveis {{...}}. Se o modelo não tiver
  //    a variável da seção variável (medicamentos no receituário, exames
  //    no pedido), a seção é ANEXADA após o texto do modelo — o texto
  //    editado nunca é descartado (rodada 2, item 8).
  const found = window.vtDocTemplateFor ? window.vtDocTemplateFor(tipo) : null;
  if (found) {
    // Rodada Documentos: o texto do modelo é normalizado ANTES dos
    // anexos — título/identificação/assinatura embutidos no modelo
    // saem aqui (o DocPage é dono desses blocos) e as seções anexadas
    // abaixo entram sobre o texto já limpo, sem duplicar títulos.
    let out = vtDocStripChrome(vtApplyDocVars(found.texto, ctx), tipo, ctx.clinic);
    const at = ctx.at || null;
    if (/receitu/i.test(tipo || '') && !/\{\{\s*medicamentos\s*\}\}/i.test(found.texto)) {
      const meds = window.vtDocMedsText(at);
      if (meds) {
        // Modelo que já termina com o título da seção (a semente antiga
        // terminava em "Prescrição:") recebe só os medicamentos —
        // nunca um segundo "Prescrição:".
        if (/prescri[cç][aã]o:\s*$/i.test(out.replace(/\s+$/, ''))) out = out.replace(/\s+$/, '') + '\n' + meds;
        else out += '\n\nPrescrição:\n' + meds;
      }
      const orient = at && (at.rxObs || at.prescricaoInstrucoes);
      if (orient && !/\{\{\s*orientacoes\s*\}\}/i.test(found.texto)) out += '\n\nOrientações ao responsável:\n' + orient;
    }
    if (/exame|solicita/i.test(tipo || '') && !/\{\{\s*exames\s*\}\}/i.test(found.texto)) {
      const exs = window.vtDocExamesText(at);
      const susp = at && (at.exameSuspeita || (at.diag && at.diag.principal));
      const suspVar = /\{\{\s*(suspeita|diagnostico)\s*\}\}/i.test(found.texto);
      if (exs) {
        // Rodada Documentos: a semente antiga do pedido de exame trazia
        // uma lista-EXEMPLO em marcadores sob o título da seção
        // ("- Hemograma\n- Bioquímica") no fim do modelo. Ela sai
        // quando os exames reais entram — senão o documento mostraria
        // exames que ninguém pediu, além dos de verdade.
        out = out.replace(/(exames solicitados:[ \t]*\n)(?:[ \t]*[-•]\s+.*(?:\n|$))+$/i, '$1');
        const tailHead = /exames solicitados:\s*$/i.test(out.replace(/\s+$/, ''));
        const partes = [];
        if (susp && !suspVar) partes.push('Hipótese diagnóstica / suspeita clínica: ' + susp);
        partes.push(tailHead ? exs : 'Exames solicitados:\n' + exs);
        out = out.replace(/\s+$/, '') + (tailHead ? '\n' : '\n\n') + partes.join('\n\n');
      } else if (susp && !suspVar) {
        out += '\n\nHipótese diagnóstica / suspeita clínica: ' + susp;
      }
    }
    // Rodada P0 (item 1): orçamento com modelo editado — os itens entram
    // pela variável {{itens_orcamento}} (vtApplyDocVars); sem a variável
    // no modelo, a lista é anexada ao fim, como nas demais famílias.
    // (Regex com [cç]: o tipo chega cru como "Orçamento", com cedilha —
    // diferente de vtDocTemplateFor, que compara o texto normalizado.)
    if (/or[cç]ament/i.test(tipo || '') && !/\{\{\s*itens_orcamento\s*\}\}/i.test(found.texto)) {
      const itensOrc = window.vtDocOrcamentoText(at);
      if (itensOrc) out += '\n\nItens do orçamento:\n' + itensOrc;
    }
    return out;
  }
  // 2) template fixo do código (só quando não há modelo editado)
  const fn = window.DOC_TEMPLATES[tipo];
  if (fn) return vtDocStripChrome(fn(ctx), tipo, ctx.clinic);
  // 2b) receituário/pedido de exame não têm template fixo em texto: o
  //     fallback fixo deles é o leiaute estruturado (DocPage sem
  //     forceText). O body em texto, nesses casos, é o espelho do
  //     conteúdo estruturado — é o que o DocEditor mostra no textarea
  //     e o que passa a valer se o usuário editar e salvar por aqui.
  const at0 = ctx.at || null;
  if (/receitu/i.test(tipo || '')) {
    const meds = window.vtDocMedsText(at0);
    const orient0 = at0 && (at0.rxObs || at0.prescricaoInstrucoes);
    return vtDocStripChrome(`${(tipo || 'RECEITUÁRIO').toUpperCase()}\n\nPaciente: ${ctx.patient.name}\nResponsável: ${ctx.tutor}\n\nPrescrição:\n${meds || '(nenhum medicamento prescrito)'}${orient0 ? '\n\nOrientações ao responsável:\n' + orient0 : ''}\n\nData: ${ctx.date}`, tipo, ctx.clinic);
  }
  if (/exame|solicita/i.test(tipo || '')) {
    const exs = window.vtDocExamesText(at0);
    const susp = at0 && (at0.exameSuspeita || (at0.diag && at0.diag.principal));
    return vtDocStripChrome(`${(tipo || 'PEDIDO DE EXAME').toUpperCase()}\n\nPaciente: ${ctx.patient.name}\nResponsável: ${ctx.tutor}${susp ? '\n\nHipótese diagnóstica / suspeita clínica: ' + susp : ''}\n\nExames solicitados:\n${exs || '(nenhum exame selecionado)'}\n\nData: ${ctx.date}`, tipo, ctx.clinic);
  }
  // Rodada P0 (item 1): orçamento sem modelo editado — o corpo nasce da
  // planilha do atendimento (at.orcamento), só com itens e valores
  // visíveis ao cliente (sem custo/lucro internos).
  if (/or[cç]ament/i.test(tipo || '')) {
    const itens = window.vtDocOrcamentoText(at0);
    return vtDocStripChrome(`${(tipo || 'ORÇAMENTO').toUpperCase()}\n\nPaciente: ${ctx.patient.name}\nResponsável: ${ctx.tutor}\n\nItens do orçamento:\n${itens || '(nenhum item no orçamento)'}\n\nValidade: 15 dias a contar desta data.\nCondições: o total pode variar se, durante o procedimento, forem necessários itens não previstos — qualquer alteração será comunicada ao responsável antes da execução.\n\nData: ${ctx.date}`, tipo, ctx.clinic);
  }
  return vtDocStripChrome(`${(tipo || 'DOCUMENTO').toUpperCase()}\n\nPaciente: ${ctx.patient.name}\nResponsável: ${ctx.tutor}\n\nData: ${ctx.date}`, tipo, ctx.clinic);
}

/* ---- cabeçalho da clínica (reutilizado no DocEditor e na impressão) ---- */
function DocClinicHeader({ c, accent, layout }) {
  const showContact = c.docShowContact !== false;
  const showSocial  = c.docShowSocial  !== false;
  const ad = c.addr || {};
  const addrLine = [ad.street, ad.num, ad.district, ad.city, ad.state].filter(Boolean).join(', ') || c.address || '';
  return (
    <React.Fragment>
      <div className={`docs-hd theme-${layout || 'classico'}`} style={{ paddingBottom: 14 }}>
        {c.logo
          ? <img className="docs-hd-logo" src={c.logo} alt="logo" />
          : <div className="docs-hd-logo ph" style={{ borderColor: accent, color: accent }}>{(c.name || 'V')[0]}</div>}
        <div className="docs-hd-id">
          <b style={{ color: accent }}>{c.name || 'Clínica'}</b>
          {c.crmv ? <span style={{ color: accent }}>CRMV {c.crmv}/{c.crmvUF || 'SP'}</span> : null}
          {c.mapa ? <span style={{ color: accent }}>Registro no MAPA {c.mapa}</span> : null}
        </div>
        <div className="docs-hd-contact">
          {showContact && addrLine ? <span>{addrLine}</span> : null}
          {showContact && c.phone  ? <span>Tel: {c.phone}</span> : null}
          {showContact && c.email  ? <span>{c.email}</span> : null}
          {showSocial  && c.site   ? <span>{c.site}</span> : null}
          {showSocial  && c.instagram ? <span>{c.instagram}</span> : null}
        </div>
      </div>
      <div className="docs-rule" style={{ background: accent, margin: '0 0 18px' }} />
    </React.Fragment>
  );
}

/* ---- bloco de identificação do paciente ---- */
function DocPatientInfo({ patient, at, accent }) {
  const idade = (window.vtAgeText ? window.vtAgeText(patient) : '') || patient.idade || (window.ageFrom ? window.ageFrom(patient.birth) : '') || '—';
  const examPeso = at && at.exam && at.exam.peso ? (window.vtPesoDisplay ? window.vtPesoDisplay(at.exam.peso) : at.exam.peso) : null;
  const pairFields = [
    ['Paciente', patient.name], ['Espécie', patient.species], ['Raça', patient.breed || '—'],
    ['Sexo', patient.sex || '—'], ['Peso', examPeso || (window.vtPesoDisplay ? window.vtPesoDisplay(at && at.weight) : (at && at.weight)) || (window.vtPesoDisplay ? window.vtPesoDisplay(patient.weight) : patient.weight) || '—'], ['Idade', idade],
  ];
  return (
    <div style={{ fontSize: 12.5, marginBottom: 18, padding: '10px 14px', background: accent + '10', borderRadius: 6, borderLeft: '3px solid ' + accent }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 18px' }}>
        {pairFields.map(([k, v]) => <span key={k}><b>{k}:</b> {v}</span>)}
      </div>
      <div style={{ marginTop: 5, display: 'flex', flexWrap: 'wrap', gap: '2px 18px', borderTop: '1px solid ' + accent + '25', paddingTop: 5 }}>
        <span><b>Responsável:</b> {patient.owner || '—'}</span>
        {patient.cpf && <span><b>CPF:</b> {patient.cpf}</span>}
        {patient.phone && <span><b>Fone:</b> {patient.phone}</span>}
        {patient.chip && <span><b>Microchip:</b> {patient.chip}</span>}
      </div>
    </div>
  );
}

/* ---- bloco de assinaturas ---- */
function DocSignatures({ vet, tutor, signed, onToggleSigned, showTutor }) {
  // p61: a linha sob a assinatura mostra "CRMV número/UF" (os mesmos
  // dados do cabeçalho); se o CRMV já vier formatado ("CRMV-SP 12345"),
  // é usado como está. Sem número, cai no "CRMV" de antes.
  const crmvTxt = vet.crmv ? (/crmv/i.test(vet.crmv) ? vet.crmv : 'CRMV ' + vet.crmv + (vet.crmvUF ? '/' + vet.crmvUF : '')) : '';
  return (
    <div className="doc-signs" style={{ marginTop: 40 }}>
      <div className="doc-sign">
        {vet.sign ? <img src={vet.sign} alt="assinatura" className="doc-sign-img" /> : <div className="doc-sign-line" />}
        <b>{vet.name ? 'M.V. ' + vet.name : 'Médico(a) Veterinário(a)'}</b>
        <span>{[crmvTxt, vet.especialidade].filter(Boolean).join(' · ') || 'CRMV'}</span>
      </div>
      {showTutor && (
        <div className="doc-sign">
          <div className="doc-sign-line" style={signed ? { borderColor: 'var(--teal)' } : null} />
          <b>{tutor}</b>
          {onToggleSigned
            ? <span style={{ cursor: 'pointer', color: 'var(--teal-d)', fontWeight: 700 }} onClick={onToggleSigned}>{signed ? '✓ Assinado digitalmente' : 'Responsável (clique p/ simular)'}</span>
            : <span style={{ color: 'var(--muted)', fontSize: 11 }}>Responsável</span>}
        </div>
      )}
    </div>
  );
}

/* ---- renderizador de receituário estruturado ---- */
function DocRxBody({ at, patient, accent }) {
  const tipo = at.prescricaoTipo || 'comum';
  const tipoInfo = (window.PR_RX_TYPES || []).find((x) => x.id === tipo) || { label: 'Comum' };
  // p61: os labels de PR_RX_TYPES já começam com "Receituário"
  // ("Receituário Simples", "Receituário Manipulado"…); o título
  // monta "RECEITUÁRIO " + label sem repetir a palavra.
  const itens = at.prescricoes || [];
  const kg = window.rxKg ? window.rxKg(patient) : 0;
  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 20, paddingBottom: 14, borderBottom: '2px solid ' + accent + '30' }}>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 2, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 4 }}>Prescrição Veterinária</div>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>RECEITUÁRIO {tipoInfo.label.replace(/^receituário\s*/i, '').toUpperCase()}</div>
        {tipo === 'controlada' && <div style={{ marginTop: 6, display: 'inline-block', fontSize: 10.5, background: '#fef3c7', color: '#92400e', padding: '2px 10px', borderRadius: 4, fontWeight: 700, letterSpacing: 0.5 }}>CONTROLE ESPECIAL — PORTARIA 344/98 — 2 VIAS</div>}
      </div>

      {itens.length === 0
        ? <p style={{ color: 'var(--faint)', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>Nenhum medicamento prescrito ainda.</p>
        : itens.map((r, i) => {
            const calc = kg ? (window.rxDoseCalc ? window.rxDoseCalc(r.dose, kg) : null) : null;
            const pos = r.posologia || (window.rxPosologiaAuto ? window.rxPosologiaAuto(r.pos) : '') || [r.freq, r.tempo].filter(Boolean).join(' · ');
            const controlled = window.rxIsControlled ? window.rxIsControlled(r.nome) : false;
            return (
              <div key={i} style={{ marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid #f0f0f0' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 800, fontSize: 15, color: accent, minWidth: 22 }}>Rp.</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--ink)' }}>
                      {r.nome}{r.conc ? ' ' + r.conc : ''}{r.apresentacao ? ' — ' + r.apresentacao : ''}
                    </div>
                    {calc && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 1 }}>Dose para {kg} kg: {calc.total} {calc.unit}</div>}
                    {pos && <div style={{ fontSize: 12.5, marginTop: 4, color: 'var(--ink)' }}>{pos}</div>}
                    {r.qtdProd && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Qtd: {r.qtdProd} unidade(s)</div>}
                    {controlled && <div style={{ fontSize: 10.5, background: '#fef3c7', color: '#92400e', padding: '1px 7px', borderRadius: 4, display: 'inline-block', marginTop: 4, fontWeight: 700 }}>⚠ Controle especial</div>}
                    {r.obs && <div style={{ fontSize: 11.5, fontStyle: 'italic', color: 'var(--muted)', marginTop: 3 }}>Obs: {r.obs}</div>}
                  </div>
                </div>
              </div>
            );
          })}

      {at.rxObs && (
        <div style={{ marginTop: 12, padding: '10px 14px', background: accent + '10', borderRadius: 6, fontSize: 12.5, borderLeft: '3px solid ' + accent }}>
          <b style={{ display: 'block', marginBottom: 4 }}>Orientações ao responsável:</b>
          {at.rxObs}
        </div>
      )}
      <div style={{ marginTop: 16, fontSize: 12, color: 'var(--muted)' }}>Data: {window.PR ? window.PR.todayBR() : ''}</div>
    </div>
  );
}

/* ---- renderizador de pedido de exames estruturado ---- */
function DocExamesBody({ at, patient, accent }) {
  const exames = at.exames || [];
  const suspicao = at.exameSuspeita || (at.diag && at.diag.principal) || '';
  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 20, paddingBottom: 14, borderBottom: '2px solid ' + accent + '30' }}>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 2, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 4 }}>Medicina Veterinária</div>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>SOLICITAÇÃO DE EXAMES</div>
      </div>

      {suspicao && (
        <div style={{ marginBottom: 18, padding: '10px 14px', background: accent + '10', borderRadius: 6, fontSize: 13, borderLeft: '3px solid ' + accent }}>
          <b>Hipótese diagnóstica / suspeita clínica:</b><br />{suspicao}
        </div>
      )}

      <div style={{ marginBottom: 8, fontWeight: 700, fontSize: 13, color: accent }}>Exames solicitados:</div>
      {exames.length === 0
        ? <p style={{ color: 'var(--faint)', fontSize: 13 }}>Nenhum exame selecionado.</p>
        : exames.map((e, i) => {
          // Rodada 3 (item 1): at.exames agora é objeto {nome, resultado,...};
          // imprimir o objeto cru quebraria o React — extrai nome/resultado.
          const nomeEx = typeof e === 'string' ? e : ((e && e.nome) || 'Exame');
          const resEx = (e && typeof e === 'object' && e.resultado) ? e.resultado : '';
          return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, padding: '7px 10px', background: i % 2 === 0 ? '#fafafa' : '#fff', borderRadius: 5 }}>
            <span style={{ width: 18, height: 18, border: '1.5px solid ' + accent, borderRadius: 3, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', fontSize: 10, color: accent }}>□</span>
            <span style={{ fontSize: 13 }}>{i + 1}. {nomeEx}{resEx ? <span style={{ color: 'var(--muted)' }}> — Resultado: {resEx}</span> : null}</span>
          </div>
          );
        })}
      <div style={{ marginTop: 16, fontSize: 12, color: 'var(--muted)' }}>Data: {window.PR ? window.PR.todayBR() : ''}</div>
    </div>
  );
}

/* ---- renderizador de corpo de documento (atestado / termo) ---- */
function DocTextBody({ body, tipo, accent }) {
  // Rodada Documentos: o título da página é o TIPO COMPLETO. A versão
  // anterior removia o prefixo "Receituário" do tipo — "Receituário
  // Simples" imprimia só "SIMPLES" no topo, enquanto o corpo do modelo
  // trazia "RECEITUÁRIO": era o "título em dobro" do relato.
  const title = (tipo || 'DOCUMENTO').toUpperCase();
  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 20, paddingBottom: 14, borderBottom: '2px solid ' + accent + '30' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: accent, letterSpacing: 0.5 }}>{title}</div>
      </div>
      <div style={{ fontSize: 13, lineHeight: 1.8, color: 'var(--ink)', whiteSpace: 'pre-wrap' }}>{body}</div>
    </div>
  );
}

/* ---- página de documento completa (usada no preview e na impressão) ---- */
function DocPage({ tipo, patient, at, body, accent, layout, c, vet, signed, onToggleSigned, forceText }) {
  const isRx       = /receitu/i.test(tipo || '');
  const isExame    = /solicita|exame/i.test(tipo || '');
  const isAtestado = /^Atestado/i.test(tipo || '');
  // Rodada 2, item 8: com forceText=true o corpo é o TEXTO do modelo
  // editado em Configurações (via docBody). Os renderizadores
  // estruturados DocRxBody/DocExamesBody viram FALLBACK do template
  // fixo: só aparecem quando forceText é falso/indefinido (sem modelo
  // editado) — antes eles ignoravam o body SEMPRE, por isso a prévia
  // do receituário saía com leiaute próprio sem o texto editado.
  // Chamadores antigos que não passam forceText mantêm o visual de hoje.
  // Rodada 3, item 2: prévia inline do prontuário chama DocPage com
  // body="" e sem forceText. Se há modelo editado p/ receituário (ou
  // pedido de exames), o corpo nasce de docBody(tipo, docCtx(...)) e é
  // renderizado como texto — sem modelo, DocRxBody/DocExamesBody
  // seguem como fallback estruturado. Body preenchido ou forceText
  // mantêm exatamente o comportamento anterior.
  const bodyEmpty = body == null || body === '';
  let modelForEmpty = null;
  let effectiveBody = body;
  if (bodyEmpty && (isRx || isExame)) {
    try {
      modelForEmpty = window.vtDocTemplateFor ? window.vtDocTemplateFor(tipo) : null;
      if (modelForEmpty && patient && at) effectiveBody = docBody(tipo, docCtx(patient, at));
      else if (modelForEmpty) modelForEmpty = null;
    } catch (e) { modelForEmpty = null; effectiveBody = body; }
  }
  const useText = forceText === true || !!modelForEmpty;
  // Rodada Documentos: corpo em texto passa pela normalização
  // anti-duplicidade na RENDERIZAÇÃO — cobre o initialBody do
  // rxToText/examText() e os corpos de documentos já emitidos
  // (at.documentos[]), que reabrem e reimprimem sem os blocos
  // duplicados, sem alterar o texto salvo.
  const renderBody = useText ? vtDocStripChrome(effectiveBody, tipo, c) : effectiveBody;
  const structuredRx = isRx && !useText;
  const structuredEx = isExame && !useText;
  // Termos precisam de vet + tutor. Atestados, receituários e exames: só vet.
  const showTutor  = !isRx && !isExame && !isAtestado;
  const showLogo = isRx ? c.logoRx !== false : isExame ? c.logoEx !== false : c.logoDoc !== false;
  const showObs  = isRx ? c.obsRx  !== false : isExame ? c.obsEx  !== false : c.obsDoc  !== false;
  return (
    <div className="doc-page" id="doc-printable">
      {showLogo && <DocClinicHeader c={c} accent={accent} layout={layout} />}
      <DocPatientInfo patient={patient} at={at} accent={accent} />
      {structuredRx && <DocRxBody    at={at} patient={patient} accent={accent} />}
      {structuredEx && <DocExamesBody at={at} patient={patient} accent={accent} />}
      {!structuredRx && !structuredEx && <DocTextBody body={renderBody} tipo={tipo} accent={accent} />}
      <DocSignatures vet={vet} tutor={patient.owner} signed={signed} onToggleSigned={showTutor ? onToggleSigned : null} showTutor={showTutor} />
      {showObs && c.docObs ? <div className="doc-obs-foot" style={{ borderColor: accent, marginTop: 20 }}>{c.docObs}</div> : null}
    </div>
  );
}

/* ---- Editor / preview de documento ---- */
function DocEditor({ tipo, patient, at, initialBody, onClose, onSave, savedDoc }) {
  const ctx = docCtx(patient, at);
  const isRx    = /receitu/i.test(tipo || '');
  const isExame = /solicita|exame/i.test(tipo || '');
  // Rodada 2, item 8: existe modelo editado p/ este tipo? Se sim, a
  // prévia nasce em TEXTO (o modelo é a base do documento). Sem modelo,
  // receituário/pedido mantêm o leiaute estruturado fixo de hoje.
  // Qualquer edição manual no textarea também muda a prévia p/ texto.
  const modelFound = window.vtDocTemplateFor ? window.vtDocTemplateFor(tipo) : null;
  // Rodada 3, item 2: no receituário COM modelo editado, o body inicial
  // é o texto do modelo (docBody: modelo interpolado + medicamentos
  // anexados se o modelo não tiver {{medicamentos}}), NÃO o
  // initialBody fixo de rxToText vindo do chamador. Demais tipos e o
  // receituário sem modelo mantêm initialBody ?? docBody.
  // Rodada P0 (item 3): EXCEÇÃO — ao REABRIR um documento já emitido
  // (savedDoc, vindo de at.documentos[] pela lista Documentos
  // emitidos), o body inicial é o texto SALVO da emissão, nunca
  // regerado do modelo/dados: é ele que reimprime como foi emitido.
  const useModelBody = isRx && !!modelFound && !savedDoc;
  const [body, setBody] = dUse(useModelBody ? docBody(tipo, ctx) : (initialBody != null ? initialBody : docBody(tipo, ctx)));
  const [edited, setEdited] = dUse(false);
  const showText = !!modelFound || !!edited || initialBody != null;
  const [signed, setSigned] = dUse(false);
  const c = ctx.clinic; const vet = ctx.vet;
  const accent = c.docColor || '#14a8a0';
  const layout = c.docLayout || 'classico';

  const doPrint = () => {
    const docEl = document.getElementById('doc-printable');
    if (!docEl) { window.print(); return; }
    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"],style')).map((el) => el.outerHTML).join('\n');
    const w = window.open('', '_blank', 'width=860,height=1080');
    w.document.write(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + (tipo || 'Documento') + '</title>' + styles +
      '<style>' +
      'body{background:#f5f5f5;margin:0;padding:32px;font-family:inherit;}' +
      '.doc-page{background:#fff;max-width:740px;margin:0 auto;padding:40px 52px 60px;box-shadow:0 2px 16px #0001;border-radius:8px;}' +
      '@media print{body{padding:0;background:#fff;}.doc-page{box-shadow:none;border-radius:0;max-width:100%;padding:28px 36px 44px;}}' +
      '</style></head><body>' + docEl.outerHTML + '</body></html>'
    );
    w.document.close(); w.focus();
    setTimeout(() => { w.print(); }, 700);
  };

  // p61: Esc fecha a prévia SEM salvar (o clique no fundo já fechava;
  // faltava o teclado — o modal só saía pelo botão Salvar). Salvar
  // continua sendo só o botão "Salvar" (onSave).
  dEff(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <div className="fin-modal-bg" onClick={onClose}>
      <div className="fin-modal doc-modal" onClick={(e) => e.stopPropagation()}>
        <div className="doc-toolbar">
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>{tipo}</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="vt-btn-ghost" onClick={() => window.vtToast('Documento enviado ao responsável para assinatura digital via WhatsApp.', 'ok')}>💬 Enviar p/ assinatura</button>
            <button className="vt-btn-ghost" onClick={doPrint}><VtIcon name="print" size={15} /> Imprimir / PDF</button>
            {window.vtIcpHasSession && window.vtIcpHasSession() && (
              <button className="vt-btn-primary" style={{ background: '#16395f', borderColor: '#16395f' }} onClick={() => window.vtIcpSignDoc('doc-printable', tipo)}>🔏 Assinar ICP-Brasil</button>
            )}
            <button className="vt-btn-primary" onClick={() => { onSave(body); window.vtToast('Documento salvo.', 'ok'); }}>Salvar</button>
          </div>
        </div>
        <div className="doc-split">
          <div className="doc-edit">
            <span className="vtf-label">Conteúdo (editável)</span>
            <textarea className="doc-textarea" value={body} onChange={(e) => { setBody(e.target.value); setEdited(true); }} />
            <p className="vt-muted" style={{ fontSize: 12, marginTop: 8 }}>{modelFound
              ? `Base: modelo "${modelFound.nome}" de Configurações › Modelos de documento. Os dados do MV, paciente, responsável e clínica são inseridos automaticamente no documento ao lado.`
              : 'Os dados do MV, paciente, responsável e clínica são inseridos automaticamente no documento ao lado.'}</p>
          </div>
          <div className="doc-preview-wrap">
            <DocPage
              tipo={tipo} patient={patient} at={at} body={body}
              accent={accent} layout={layout} c={c} vet={vet}
              signed={signed} onToggleSigned={() => setSigned(!signed)}
              forceText={showText}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- PDF do prontuário do paciente (Rodada Documentos, Parte 2) ----
   O botão "Gerar PDF" do cabeçalho do atendimento gerava apenas um
   toast ("PDF do atendimento gerado.") — nenhum arquivo. Aqui o
   documento é COMPOSTO a partir dos dados do prontuário: cabeçalho da
   clínica (vtClinic), borda dupla e título no padrão visual dos
   documentos oficiais, identificação do paciente UMA vez, alertas e o
   histórico clínico completo (eventos do buildHistory). Nenhuma
   captura de tela: a renderização abre a janela de impressão com o
   documento composto (p61 — mesmo caminho do receituário; o download
   silencioso via jsPDF foi aposentado: ver vtGerarProntuarioPDF). */
function vtDocEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function vtProntuarioDocHTML(patient, history) {
  const p = patient || {};
  const c = window.vtClinic ? window.vtClinic() : {};
  const navy = '#16395f';
  const teal = '#14a8a0';
  const idade = p.idade || (window.ageFrom ? window.ageFrom(p.birth) : '') || '—';
  let ownerAddr = '';
  let ownerCpf = p.cpf || '';
  let ownerPhone = p.phone || '';
  try {
    const d = window.VtStore && window.VtStore.getData();
    const o = ((d && d.owners) || []).find((x) => x.name === p.owner) || {};
    ownerAddr = [o.address || o.logradouro, o.city, o.state].filter(Boolean).join(', ');
    ownerCpf = ownerCpf || o.doc || o.cpf || '';
    ownerPhone = ownerPhone || o.phone || o.whats || '';
  } catch (e) {}
  const ad = c.addr || {};
  const clinicAddr = [ad.street, ad.num, ad.district, ad.city, ad.state].filter(Boolean).join(', ') || c.address || '';
  const contactParts = [c.phone ? 'Tel: ' + c.phone : '', c.email || '', c.instagram || '', c.site || ''].filter(Boolean);
  const contacts = contactParts.join(' · ');
  const field = (l, v) => (v ? `<span style="margin-right:18px"><b>${l}:</b> ${vtDocEsc(v)}</span>` : '');
  const alerts = [];
  if (p.allergies && p.allergies.length) alerts.push('Alergia: ' + p.allergies.join(', '));
  if (p.diseases && p.diseases.length) alerts.push('Doença crônica: ' + p.diseases.join(', '));
  if (p.meds && p.meds.length) alerts.push('Uso contínuo: ' + p.meds.join(', '));
  if (p.risk && p.risk !== 'Baixo') alerts.push('Risco anestésico ' + p.risk + (p.asa ? ' · ' + ((window.vtAsaCurto && window.vtAsaCurto(p.asa)) || p.asa) : ''));
  const evs = history || [];
  const evHtml = evs.length ? evs.map((h) => `
      <div style="border-bottom:1px solid #e5e7eb;padding:8px 0">
        <div style="font-size:12.5px"><b>${vtDocEsc(h.date || '—')}</b> · <span style="color:${teal};font-weight:700">${vtDocEsc(h.cat || 'Registro')}</span> · <b>${vtDocEsc(h.title || '')}</b>${h.vet ? ` <span style="color:#666">— ${vtDocEsc(h.vet)}</span>` : ''}</div>
        ${h.desc && h.desc !== h.title ? `<div style="font-size:12.5px;margin-top:2px">${vtDocEsc(h.desc)}</div>` : ''}
        ${h.notes ? `<div style="font-size:12px;color:#444;margin-top:2px">${vtDocEsc(h.notes)}</div>` : ''}
        ${h.relatorio ? `<div style="font-size:12px;color:#333;margin-top:4px;white-space:pre-wrap">${vtDocEsc(h.relatorio)}</div>` : ''}
        ${h.odontoChartImg ? `<div style="margin-top:6px"><div style="font-size:11px;font-weight:700;color:#666;margin-bottom:3px">Odontograma da avaliação (consulta)</div><img src="${h.odontoChartImg}" alt="Odontograma anotado na consulta" style="max-width:100%;border:1px solid #ddd;border-radius:6px" /></div>` : ''}
      </div>`).join('') : '<p style="font-size:12.5px;color:#777">Nenhum registro clínico até o momento.</p>';
  const now = new Date().toLocaleString('pt-BR');
  return `
  <div style="font-family:Arial,sans-serif;color:#1a1a2e;max-width:760px;margin:0 auto;padding:28px;border:3px double ${navy};outline:1px solid ${navy}33;outline-offset:-9px">
    <div style="display:flex;align-items:center;gap:16px;border-bottom:2px solid ${teal};padding-bottom:14px">
      ${c.logo ? `<img src="${c.logo}" alt="logo" style="width:64px;height:64px;object-fit:contain" />` : ''}
      <div style="flex:1">
        <div style="font-size:19px;font-weight:800;color:${navy}">${vtDocEsc(c.name || 'Clínica Veterinária')}</div>
        ${c.crmv ? `<div style="font-size:12px;color:#555">CRMV ${vtDocEsc(c.crmv)}/${vtDocEsc(c.crmvUF || 'SP')}</div>` : ''}
        ${clinicAddr ? `<div style="font-size:12px;color:#555">${vtDocEsc(clinicAddr)}</div>` : ''}
      </div>
      <div style="text-align:right;font-size:11.5px;color:#666">${contactParts.map(vtDocEsc).join('<br>')}</div>
    </div>
    <h1 style="text-align:center;font-size:17px;letter-spacing:1px;color:${navy};text-decoration:underline;margin:20px 0 14px">PRONTUÁRIO DO PACIENTE</h1>
    <div style="background:#f4f9f9;border-left:3px solid ${teal};padding:10px 14px;font-size:12.5px;line-height:1.9">
      ${field('Nome', p.name)}${field('Espécie', p.species)}${field('Raça', p.breed)}${field('Sexo', p.sex)}<br>
      ${field('Idade', idade)}${field('Peso', (window.vtPesoDisplay ? window.vtPesoDisplay(p.weight) : p.weight))}${field('Nascimento', p.birth)}${field('Microchip', p.chip)}<br>
      ${field('Responsável', p.owner)}${field('CPF', ownerCpf)}${field('Fone', ownerPhone)}${field('Endereço', ownerAddr)}
    </div>
    ${alerts.length ? `<div style="margin-top:12px;background:#fef2f2;border-left:4px solid #dc2626;padding:8px 12px;font-size:12.5px"><b>Alertas:</b> ${vtDocEsc(alerts.join(' · '))}</div>` : ''}
    <h2 style="font-size:13px;text-transform:uppercase;color:${teal};margin:22px 0 6px;letter-spacing:0.5px">Histórico clínico</h2>
    ${evHtml}
    <div style="margin-top:28px;padding-top:12px;border-top:1px solid #ddd;font-size:11px;color:#888;text-align:center">${vtDocEsc(c.name || '')}${contacts ? ' · ' + vtDocEsc(contacts) : ''}<br>Documento gerado em ${now}</div>
  </div>`;
}
async function vtGerarProntuarioPDF(patient, history) {
  // p61 (E2E §5): o caminho antigo entregava o PDF como DOWNLOAD
  // silencioso via jsPDF/html2canvas (window.vtGerarPDF) — sem toast,
  // sem aba, sem prévia: se o navegador descartava o download, o clique
  // parecia não fazer NADA (foi o que o teste de usuário viu, 3 vezes).
  // Agora o prontuário abre na JANELA DE IMPRESSÃO, o mesmo caminho que
  // já funciona no receituário (DocEditor.doPrint): o usuário vê o
  // documento e salva em PDF pela própria janela. Pop-up bloqueado avisa.
  const html = vtProntuarioDocHTML(patient, history);
  const w = window.open('', '_blank');
  if (!w) { if (window.vtToast) window.vtToast('Permita pop-ups para gerar o PDF do prontuário.', 'err'); return false; }
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Prontuário – ' + vtDocEsc((patient && patient.name) || 'paciente') + '</title></head><body style="margin:0">' + html + '</body></html>');
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 600);
  if (window.vtToast) window.vtToast('Prontuário aberto — use "Salvar como PDF" na janela de impressão.', 'ok');
  return true;
}

Object.assign(window, { DocEditor, DocPage, docCtx, docBody, vtApplyDocVars, vtDocTemplateFor: window.vtDocTemplateFor, vtDocMedsText: window.vtDocMedsText, vtDocExamesText: window.vtDocExamesText, vtDocOrcamentoText: window.vtDocOrcamentoText, vtDocOrcamentoTotal: window.vtDocOrcamentoTotal, vtDocStripChrome, vtProntuarioDocHTML, vtGerarProntuarioPDF });
