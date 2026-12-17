/* ============================================================
   VetTooth — Odontograma com arte-base SVG (vetorizada da
   referência) + zonas clicáveis editáveis por dente.
   Exposto em window.BaseSvgChart
   ============================================================ */
(function () {
  const makeTooth = (q, p) => window.EquiData.makeTooth(q, p);
  const mark = (id) => window.markMeta(id);
  const e = React.createElement;

  // coordenadas (viewBox 1390x511) alinhadas à arte anatômica exportada do Figma
  const Z = [];
  const add = (q, p, x, y) => Z.push({ tooth: makeTooth(q, p), x, y });

  // Q1 — superior direito (perfil) : 111..104
  [[11, 61, 189], [10, 109, 198], [9, 159, 203], [8, 208, 204], [7, 251, 203], [6, 303, 202], [5, 350, 218], [4, 417, 243]]
    .forEach(([p, x, y]) => add(1, p, x, y));
  // Q2 — superior esquerdo (perfil)
  [[4, 970, 243], [5, 1036, 218], [6, 1086, 202], [7, 1132, 202], [8, 1177, 203], [9, 1224, 203], [10, 1274, 198], [11, 1328, 189]]
    .forEach(([p, x, y]) => add(2, p, x, y));
  // Q4 — inferior direito : 411..404
  [[11, 58, 278], [10, 112, 302], [9, 164, 319], [8, 208, 327], [7, 253, 336], [6, 298, 352], [5, 355, 370], [4, 426, 382]]
    .forEach(([p, x, y]) => add(4, p, x, y));
  // Q3 — inferior esquerdo (perfil)
  [[4, 964, 382], [5, 1035, 370], [6, 1092, 352], [7, 1137, 336], [8, 1182, 327], [9, 1226, 319], [10, 1278, 302], [11, 1332, 278]]
    .forEach(([p, x, y]) => add(3, p, x, y));
  // incisivos superiores
  [[1, 1, 669, 330], [2, 1, 719, 330], [1, 2, 629, 330], [2, 2, 760, 330], [1, 3, 610, 335], [2, 3, 780, 335]]
    .forEach(([q, p, x, y]) => add(q, p, x, y));
  // incisivos inferiores
  [[4, 1, 668, 430], [3, 1, 719, 430], [4, 2, 628, 430], [3, 2, 762, 430], [4, 3, 611, 425], [3, 3, 780, 425]]
    .forEach(([q, p, x, y]) => add(q, p, x, y));

  // Os SVGs do Figma vieram achatados e sem IDs semânticos. Estes índices ligam
  // cada contorno original ao número Triadan correspondente, sem redesenhar a peça.
  const SHAPE_SOURCES = [
    {
      url: 'assets/odontograma-equino-esquerda.svg', dx: 0, dy: 5,
      teeth: {
        111: [22, 40], 110: [23, 50], 109: [24, 54], 108: [25, 57], 107: [26, 61], 106: [27, 65],
        104: 28, 103: 29, 102: 30,
        411: [2, 69], 410: [3, 71], 409: [4, 73], 408: [5, 75], 407: [6, 77], 406: [7, 79],
        404: 8, 403: 9, 402: 10,
      },
    },
    {
      url: 'assets/odontograma-equino-frontal.svg', dx: 505, dy: 0,
      teeth: {
        104: 33, 103: [32, 23], 102: [31, 21], 101: [30, 19],
        201: [42, 17], 202: [43, 15], 203: [44, 13], 204: 45,
        404: 29, 403: [28, 10], 402: [27, 8], 401: [26, 6],
        301: [38, 4], 302: [39, 2], 303: [40, 0], 304: 41,
      },
    },
    {
      url: 'assets/odontograma-equino-direita.svg', dx: 885, dy: 5,
      teeth: {
        211: [22, 40], 210: [23, 50], 209: [24, 54], 208: [25, 57], 207: [26, 61], 206: [27, 65],
        204: 28, 203: 29, 202: 30,
        311: [2, 69], 310: [3, 71], 309: [4, 73], 308: [5, 75], 307: [6, 77], 306: [7, 79],
        304: 8, 303: 9, 302: 10,
      },
    },
  ];

  function ToothFill({ z, color, selected, shapes }) {
    if (!color || !shapes || !shapes.length) return null;
    return e(React.Fragment, null, shapes.map((shape, index) => e('path', {
      key: `paint-${z.tooth.id}-${index}`,
      className: `anat-tooth-fill${selected ? ' is-selected' : ''}`,
      'data-filled-tooth': z.tooth.id,
      d: shape.d,
      transform: `translate(${shape.dx} ${shape.dy})`,
      fill: color,
      fillOpacity: selected ? .74 : .64,
      fillRule: 'evenodd',
      stroke: color,
      strokeWidth: selected ? 2.2 : 1.2,
      pointerEvents: 'none',
      style: { mixBlendMode: 'multiply' },
    })));
  }

  function ToothZone({ z, marks, status, selected, shapes, onClick }) {
    const findings = (marks || []).filter((m) => m !== 'normal');
    const tint = findings.length ? mark(findings[0]).color : null;
    const ausente = findings.includes('ausente');
    const extra = findings.length - 1;
    const activate = (ev) => { ev.stopPropagation(); onClick(z.tooth); };
    return e('g', { className: `anat-zone${selected ? ' is-selected' : ''}`, 'data-tooth': z.tooth.id, role: 'button', tabIndex: 0, 'aria-label': `Selecionar dente ${z.tooth.triadan}`, style: { cursor: 'pointer' }, onClick: activate, onKeyDown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') activate(ev); } },
      e('title', null, `${z.tooth.triadan} · ${z.tooth.name}`),
      shapes && shapes.length
        ? e(React.Fragment, null, shapes.map((shape, index) => e('path', { key: `hit-${z.tooth.id}-${index}`, className: 'anat-zone-hit', d: shape.d, transform: `translate(${shape.dx} ${shape.dy})`, fill: 'transparent', stroke: 'transparent', strokeWidth: 1.5, pointerEvents: 'all' })))
        : e('circle', { className: 'anat-zone-fallback', cx: z.x, cy: z.y, r: 13, fill: 'transparent', opacity: 0, pointerEvents: 'all' }),
      ausente && e('circle', { cx: z.x, cy: z.y, r: 9, fill: 'none', stroke: '#9aa6b2', strokeWidth: 2, strokeDasharray: '3 3' }),
      tint && !ausente && e('circle', { cx: z.x, cy: z.y, r: 8.5, fill: tint, stroke: '#fff', strokeWidth: 1.6 }),
      tint && !ausente && extra > 0 && e('text', { x: z.x, y: z.y + 3, textAnchor: 'middle', fontSize: 9, fontWeight: 800, fill: '#fff' }, '+' + extra),
    );
  }

  function fractureGeometry(box, upper, depth = .5, normalizedPath) {
    const fraction = Math.max(.1, Math.min(.9, Number.isFinite(depth) ? depth : .5));
    const { x, y, width:w, height:h } = box;
    const baseline = upper ? y+h*(1-fraction) : y+h*fraction;
    let points;
    if (Array.isArray(normalizedPath) && normalizedPath.length > 1) {
      const clean = normalizedPath
        .filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map(p => [Math.max(0,Math.min(1,p[0])),Math.max(0,Math.min(1,p[1]))])
        .sort((a,b) => a[0]-b[0]);
      if (clean.length > 1) {
        points = clean.map(p => [x+w*p[0],y+h*p[1]]);
        points[0] = [x,points[0][1]];
        points[points.length-1] = [x+w,points[points.length-1][1]];
      }
    }
    if (!points) points = [[x,baseline],[x+w*.25,baseline-h*.06],[x+w*.5,baseline+h*.06],[x+w*.75,baseline-h*.04],[x+w,baseline]];
    const line = 'M'+points.map(p=>p.join(' ')).join('L');
    const rootEdge = upper ? y-2 : y+h+2;
    const crownEdge = upper ? y+h+2 : y-2;
    return {
      line,
      retained:line+`L${x+w+2} ${rootEdge}L${x-2} ${rootEdge}Z`,
      fragment:line+`L${x+w+2} ${crownEdge}L${x-2} ${crownEdge}Z`,
    };
  }

  function fractureCycleGeometry(box, stage) {
    const { x, y, width:w, height:h } = box;
    const line = fraction => `M${x-2} ${y+h*fraction}L${x+w*.22} ${y+h*(fraction+.025)}L${x+w*.43} ${y+h*(fraction-.055)}L${x+w*.62} ${y+h*(fraction+.035)}L${x+w*.81} ${y+h*(fraction-.025)}L${x+w+2} ${y+h*fraction}`;
    const top = line(.28), bottom = line(.7);
    const above = l => l+`L${x+w+2} ${y-2}L${x-2} ${y-2}Z`;
    const below = l => l+`L${x+w+2} ${y+h+2}L${x-2} ${y+h+2}Z`;
    // Masks let the third state retain two disconnected pieces without moving
    // either fragment or shrinking the hit target used to restore the tooth.
    return { top, bottom, aboveTop:above(top), belowBottom:below(bottom),
      hidden:stage===1 ? [above(top)] : stage===2 ? [above(top),below(bottom)] : stage===4 ? [below(bottom)] : [],
      edges:stage===1 ? [top] : stage===4 ? [bottom] : stage ? [top,bottom] : [] };
  }

  function clinicalStage(edit, finding, maximum) {
    const stored = Number(edit && edit[finding + 'Stage']);
    if (Number.isFinite(stored) && stored > 0) return Math.min(maximum, Math.floor(stored));
    return edit && edit[finding] ? 1 : 0;
  }

  function clinicalGeometry(box, upper, edit) {
    const { x, y, width:w, height:h } = box;
    const edge = upper ? y+h : y;
    const inward = upper ? -1 : 1;
    const atr = clinicalStage(edit, 'atr', 3);
    const sharp = clinicalStage(edit, 'sharp', 4);
    const ramp = clinicalStage(edit, 'ramp', 6);
    const hook = clinicalStage(edit, 'hook', 6);
    const atrDepth = h * ([0,.14,.22,.32][atr] || 0);
    const sharpDepth = h * (sharp ? .16 + sharp*.055 : 0);
    const rampDepth = h * (ramp ? .18 + ramp*.075 : 0);
    const hookDepth = h * (hook ? .2 + hook*.075 : 0);
    return {
      atr, sharp, ramp, hook,
      atrRect:{ x, y:upper ? edge-atrDepth : edge, width:w, height:atrDepth },
      sharpPath:`M${x} ${edge} L${x+w*.25} ${edge+inward*sharpDepth} L${x+w*.5} ${edge} L${x+w*.75} ${edge+inward*sharpDepth} L${x+w} ${edge} Z`,
      rampPath:`M${x} ${edge} L${x} ${edge+inward*rampDepth} L${x+w} ${edge} Z`,
      hookPath:`M${x} ${edge} L${x} ${edge+inward*hookDepth} Q${x+w*(.38+.025*hook)} ${edge+inward*hookDepth*.16} ${x+w} ${edge} Z`,
    };
  }

  // Onda (Waves) — comportamento conferido nos prints de referência do
  // Gabriel (2026-12-15): um toque em qualquer dente posterior da arcada
  // aplica o padrão naquele lado inteiro (superior + inferior ao mesmo
  // tempo); são 5 padrões e o 6º toque volta ao normal. O desenho NÃO é
  // uma lentezinha dentro de cada dente: é uma banda preta única por
  // arcada, fora dos dentes, colada na linha oclusal da vista lateral,
  // cobrindo ~3 dentes e mudando de posição/profundidade a cada padrão.
  // Coordenadas no espaço local do SVG lateral esquerdo (Q1/Q4); o lado
  // direito (Q2/Q3) é o espelho x' = 495.53 - x da mesma arte.
  const WAVE_UPPER_EDGE = [[37,198],[44,208],[52,212.5],[60,216.4],[68,220],[76,222.4],[82,222.7],[122,228],[171,228],[222,232],[268,235],[321,237]];
  const WAVE_LOWER_EDGE = [[33,252],[37,256],[41,237],[82,258],[125,267],[163,275],[205,280],[250,288],[301,303]];
  // [x0, x1, profundidade] da banda superior e da inferior, padrão 1..5.
  // Correções do Gabriel (2026-12-15 08:01 e 08:21): a onda é um
  // ESPELHO/ENCAIXE entre antagonistas — onde um lado está AUMENTADO
  // (a banda preta), o dente antagonista está SUPRIMIDO em onda: a
  // borda oclusal dele curva PARA DENTRO do dente (o dente encurta,
  // seguindo a mesma onda), para as arcadas se encaixarem como na
  // boca real. upperCarve/lowerCarve = [x0, x1, prof.] do trecho de
  // supressão. Padrão 1: banda superior 111–109 → suprime 411–409;
  // banda inferior 408–407 → suprime 108–107 (medido na foto de
  // referência dele de 2026-12-15 10:59: banda inferior NÃO cobre o
  // 406, e as supressões são suaves, a fileira segue uma onda só).
  const WAVE_PATTERNS = [
    { upper:[37,171,10],  lower:[163,250,11], upperCarve:[171,268,5.5], lowerCarve:[33,163,5.5] },
    { upper:[37,126,14], lower:[125,205,13], upperCarve:[126,222,5], lowerCarve:[33,125,5.5] },
    { upper:[126,222,12], lower:[205,301,12], upperCarve:[222,324,9,'hook'], lowerCarve:[125,205,8] },
    { upper:[82,171,13], lower:[163,250,13], upperCarve:[171,268,5.5], lowerCarve:[74,152,9] },
    { upper:[126,222,12], lower:[195,295,13], upperCarve:[222,290,5], lowerCarve:[118,195,7] },
  ];
  function waveEdgeY(edge, x) {
    for (let i = 1; i < edge.length; i++) {
      if (x <= edge[i][0]) {
        const [x0,y0] = edge[i-1], [x1,y1] = edge[i];
        return y0 + (y1-y0) * ((x-x0) / (x1-x0 || 1));
      }
    }
    return edge[edge.length-1][1];
  }
  // Banda ENCOSTADA no dente (exigência do Gabriel, 2026-12-15 11:04):
  // o lado de cima da banda é a própria linha da borda oclusal, ponto a
  // ponto — sem nenhum espaço entre o preto e o dente; só o lado de
  // fora abaula, com as pontas afiladas tocando o dente nos extremos.
  // A banda lê como continuação do dente, não como desenho separado.
  function waveBandPath(edge, span, upper, mirror) {
    const [x0, x1, depth] = span;
    const dir = upper ? 1 : -1;
    const N = 22;
    const top = [], bottom = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = x0 + (x1 - x0) * t;
      const yE = waveEdgeY(edge, x);
      const bump = Math.pow(Math.sin(Math.PI * t), 0.75);
      const mx = mirror ? 495.53 - x : x;
      top.push([mx, yE]);
      bottom.push([mx, yE + dir * depth * bump]);
    }
    const pts = [...top, ...bottom.reverse()];
    return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L') + ' Z';
  }
  // Divisórias entre os dentes posteriores (x das fronteiras na arte
  // lateral), para a curvatura redesenhar também as paredes dos dentes.
  const WAVE_UPPER_WALLS = [81.8, 126.4, 171.1, 222.1, 267.8];
  const WAVE_LOWER_WALLS = [81.8, 125.4, 162.6, 205, 250];
  // Linha de curvatura da onda no dente antagonista (supressão): a
  // borda oclusal desvia PARA DENTRO do dente (superior sobe, inferior
  // desce), zero nas pontas e máximo no meio do trecho. sign = direção
  // do desvio em y: superior suprimido = -1; inferior suprimido = +1.
  function waveBump(t, hook) {
    let b = Math.pow(Math.sin(Math.PI * t), 1.2);
    if (hook && t > 0.9) b *= 1 - Math.pow((t - 0.9) / 0.1, 1.2);
    return b;
  }
  function waveCurvePath(edge, span, sign, mirror) {
    const [x0, x1, depth, tag] = span;
    const pts = [];
    const N = 18;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = x0 + (x1 - x0) * t;
      const bump = waveBump(t, tag === 'hook');
      const y = waveEdgeY(edge, x) + sign * depth * bump;
      pts.push([mirror ? 495.53 - x : x, y]);
    }
    return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
  }
  // Região entre a borda original e a curva de supressão: preenchida de
  // branco, ela APAGA o pedaço do dente além da nova borda (o dente
  // encurta de verdade, como no encaixe). Avança 3 unidades para dentro
  // do dente a partir da borda, para cobrir a linha original inteira.
  function waveCarvePath(edge, span, upper, sign, mirror) {
    const [x0, x1, depth, tag] = span;
    const N = 18;
    const top = [], bottom = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = x0 + (x1 - x0) * t;
      const bump = waveBump(t, tag === 'hook');
      const mx = mirror ? 495.53 - x : x;
      // Limite do lado oposto à curva: 3 unidades ALÉM da borda original,
      // para a região branca cobrir e apagar a linha da borda antiga.
      top.push([mx, waveEdgeY(edge, x) - sign * 3]);
      bottom.push([mx, waveEdgeY(edge, x) + sign * depth * bump]);
    }
    const pts = [...top, ...bottom.reverse()];
    return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L') + ' Z';
  }
  function WaveBands({ stage, color, mirror }) {
    const pattern = WAVE_PATTERNS[stage-1];
    if (!pattern) return null;
    const ink = color || '#111';
    const curves = [];
    [['upperCarve', WAVE_UPPER_EDGE, true, WAVE_UPPER_WALLS], ['lowerCarve', WAVE_LOWER_EDGE, false, WAVE_LOWER_WALLS]].forEach(([key, edge, isUpper, walls]) => {
      const span = pattern[key];
      if (!span) return;
      const side = isUpper ? 'upper' : 'lower';
      const sign = isUpper ? -1 : 1;
      curves.push(e('path', { key:key + '-carve', 'data-wave-carve':side, d:waveCarvePath(edge, span, isUpper, sign, mirror), fill:'#fff', stroke:'none' }));
      curves.push(e('path', { key, 'data-wave-curve':side, d:waveCurvePath(edge, span, sign, mirror), fill:'none', stroke:ink, strokeWidth:1.8, strokeLinecap:'round' }));
      // Paredes dos dentes dentro do trecho: cada divisória é redesenhada
      // da borda original até a curva, para o dente inteiro acompanhar a
      // onda (continuação do dente, sem degrau nas laterais).
      (walls || []).forEach((wx, wi) => {
        if (wx <= span[0] + 2 || wx >= span[1] - 2) return;
        const t = (wx - span[0]) / (span[1] - span[0]);
        const bump = waveBump(t, span[3] === 'hook');
        const yE = waveEdgeY(edge, wx);
        const mx = mirror ? 495.53 - wx : wx;
        curves.push(e('path', { key:key + '-wall' + wi, 'data-wave-wall':side, d:`M${mx.toFixed(1)} ${yE.toFixed(1)} L${mx.toFixed(1)} ${(yE + sign * span[2] * bump).toFixed(1)}`, fill:'none', stroke:ink, strokeWidth:1.8 }));
      });
    });
    return e('g', { 'data-wave-stage':stage, pointerEvents:'none' },
      e('path', { 'data-wave-band':'upper', d:waveBandPath(WAVE_UPPER_EDGE, pattern.upper, true, mirror), fill:ink }),
      e('path', { 'data-wave-band':'lower', d:waveBandPath(WAVE_LOWER_EDGE, pattern.lower, false, mirror), fill:ink }),
      ...curves,
    );
  }

  // Incisivos (vista frontal): padroes aprovados pelo Gabriel imagem a
  // imagem. Coordenadas locais da arte frontal (viewBox 379x511): arcada
  // superior x 97..284, borda inferior y=362; inferior x 104..282, borda
  // superior y=389.5; divisorias centrais em x=192.5 (101|201) e 196.9 (401|301).
  function incisCrescent(x0, x1, yEdge, depth, up) {
    const N = 24, edge = [], bulge = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = x0 + (x1 - x0) * t;
      edge.push([x, yEdge]);
      bulge.push([x, yEdge + (up ? -1 : 1) * depth * Math.pow(Math.sin(Math.PI * t), 0.75)]);
    }
    const all = [...edge, ...bulge.reverse()];
    return 'M' + all.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L') + ' Z';
  }
  function IncisPattern({ pattern }) {
    const ink = '#111';
    if (pattern === 1) return e('g', { 'data-incis-pattern':1, pointerEvents:'none' },
      e('path', { d:incisCrescent(97, 284, 362, 9, false), fill:ink }),
      e('path', { d:'M104.4 389.5 L119 389.5 L104.4 396.5 Z', fill:ink }),
      e('path', { d:'M281.6 389.5 L267 389.5 L281.6 396.5 Z', fill:ink }));
    if (pattern === 2) return e('g', { 'data-incis-pattern':2, pointerEvents:'none' },
      e('path', { d:incisCrescent(104, 282, 389.5, 9, true), fill:ink }));
    if (pattern === 3) {
      // Mordida diagonal TRACADA do desenho do Gabriel (2026-12-16):
      // contornos medidos pixel a pixel da imagem que ele marcou em
      // vermelho — nao e interpretacao, e o traco dele.
    const SUP_LINHA = [[97.3,351.2],[100.0,351.4],[102.7,351.5],[105.5,351.9],[108.2,352.1],[111.0,352.5],[113.7,352.9],[116.4,353.2],[119.2,353.5],[121.9,353.9],[124.7,354.2],[127.4,354.5],[130.1,354.7],[132.9,355.1],[135.6,355.4],[138.4,355.7],[141.1,356.0],[143.8,356.3],[146.6,356.6],[149.3,356.9],[152.0,357.2],[154.8,357.4],[157.5,357.7],[160.3,358.1],[163.0,358.4],[165.7,358.7],[168.5,359.1],[171.2,359.4],[174.0,359.8],[176.7,360.1],[179.4,360.5],[182.2,360.8],[184.9,361.0],[187.7,361.3],[190.4,361.5],[193.1,361.6]];
    const SUP_BASE = [[194.5,363.5],[197.3,363.8],[200.0,364.1],[202.7,364.6],[205.5,365.2],[208.2,365.5],[211.0,365.6],[213.7,365.8],[216.4,365.9],[219.2,366.1],[221.9,366.4],[224.6,366.7],[227.4,367.0],[230.1,367.4],[232.9,367.7],[235.6,368.1],[238.3,368.5],[241.1,368.8],[243.8,369.2],[246.6,369.6],[249.3,369.8],[252.0,370.1],[254.8,370.5],[257.5,370.9],[260.3,371.1],[263.0,371.5],[265.7,371.9],[268.5,372.2],[271.2,372.5],[274.0,372.9],[276.7,373.2],[279.4,373.5],[282.2,373.6],[284.9,373.8]];
    const INF_TOPO = [[103.2,377.9],[105.9,378.1],[108.7,378.3],[111.4,378.6],[114.2,379.0],[116.9,379.3],[119.6,379.7],[122.4,380.1],[125.1,380.4],[127.8,380.7],[130.6,381.1],[133.3,381.4],[136.1,381.8],[138.8,382.2],[141.5,382.5],[144.3,382.9],[147.0,383.3],[149.8,383.6],[152.5,383.9],[155.2,384.3],[158.0,384.6],[160.7,384.9],[163.5,385.2],[166.2,385.6],[168.9,385.9],[171.7,386.3],[174.4,386.7],[177.2,387.2],[179.9,387.6],[182.6,387.8],[185.4,388.0],[196.9,389.4]];
    const INF_LINHA = [[196.3,390.6],[199.1,390.8],[201.8,391.0],[204.6,391.3],[207.3,391.7],[210.0,392.0],[212.8,392.4],[215.5,392.7],[218.3,393.0],[221.0,393.4],[223.7,393.7],[226.5,394.1],[229.2,394.5],[232.0,394.8],[234.7,395.1],[237.4,395.5],[240.2,395.9],[242.9,396.2],[245.7,396.6],[248.4,397.0],[251.1,397.3],[253.9,397.6],[256.6,397.9],[259.4,398.3],[262.1,398.7],[264.8,399.0],[267.6,399.4],[270.3,399.8],[273.0,400.3],[275.8,400.6],[278.5,400.8],[281.3,401.1]];
    const poly = (pts) => pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
      return e('g', { 'data-incis-pattern':3, pointerEvents:'none' },
        e('path', { d:'M95 ' + (SUP_LINHA[0][1] - 1.5).toFixed(1) + ' L' + poly(SUP_LINHA) + ' L193.1 365.5 L95 365.5 Z', fill:'#fff' }),
        e('path', { d:'M' + poly(SUP_LINHA), fill:'none', stroke:ink, strokeWidth:1.8 }),
        e('path', { d:'M191 362 L285 362 L' + poly([...SUP_BASE].reverse()) + ' L191 362.2 Z', fill:ink }),
        e('path', { d:'M103.2 389.5 L196.9 389.5 L' + poly([...INF_TOPO].reverse()) + ' Z', fill:ink }),
        e('path', { d:'M193 386 L282 386 L' + poly([...INF_LINHA].reverse()) + ' L193 390.2 Z', fill:'#fff' }),
        e('path', { d:'M' + poly(INF_LINHA), fill:'none', stroke:ink, strokeWidth:1.8 }));
    }
    return null;
  }

  function EquinePiece({ piece, paint, edit = {}, position = {}, selected, onToothClick }) {
    const instanceId = React.useId().replace(/:/g, '');
    const shapeRef = React.useRef(null);
    const [box, setBox] = React.useState(null);
    React.useLayoutEffect(() => { if (shapeRef.current) { const b = shapeRef.current.getBBox(); setBox({ x:b.x, y:b.y, width:b.width, height:b.height }); } }, [piece.d]);
    const b = box || { x:0, y:0, width:1, height:1 };
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    const clipId = 'clip-' + instanceId + '-' + piece.key;
    const upper = Number(piece.toothId[0]) < 3;
    const fracture = fractureGeometry(b, upper, edit.fractureDepth, edit.fracturePath);
    const cutId = clipId + '-retained';
    const fragmentId = clipId + '-fragment';
    const cutting = !!(box && edit.fracture && edit.fractureMode === 'cut');
    const cycleStage = piece.occlusal && edit.fractureMode === 'cycle' ? Number(edit.fractureStage) || 0 : 0;
    const cycle = fractureCycleGeometry(b, cycleStage);
    const cycleId = clipId + '-cycle';
    const clinical = clinicalGeometry(b, upper, edit);
    const transform = `translate(${position.x || 0} ${position.y || 0}) rotate(${position.angle || 0} ${cx} ${cy}) translate(${cx} ${cy}) scale(1 ${edit.growth ? 1.25 : edit.reduced ? .75 : 1}) translate(${-cx} ${-cy})`;
    const activate = event => {
      event.preventDefault(); event.stopPropagation();
      onToothClick(piece.tooth || makeTooth(Number(piece.toothId[0]), Number(piece.toothId.slice(1))), piece.key);
    };
    const renderBody = (key, outerClip, bodyTransform) => e('g', {
      key, visibility:edit.missing ? 'hidden' : 'visible', pointerEvents:'none',
      clipPath:outerClip, transform:bodyTransform,
    },
      e('path', { d:piece.d, fill:piece.overlayPaint ? '#ededed' : (paint || '#f5f5f5'), fillOpacity:paint && !piece.overlayPaint ? .72 : 1, stroke:piece.overlayPaint ? 'none' : '#111', strokeWidth:1.8 }),
      e('g', { fill:'none', dangerouslySetInnerHTML:{ __html:piece.content.replaceAll('__CLIP__', clipId) } }),
      piece.overlayPaint && paint && e('path', { d:piece.d, fill:paint, fillOpacity:.72 }),
      box && e('g', { clipPath:`url(#${clipId})`, fill:edit.color || '#111' },
        clinical.atr > 0 && e('rect', clinical.atrRect),
        clinical.sharp > 0 && e('path', { d:clinical.sharpPath }),
        clinical.ramp > 0 && e('path', { d:clinical.rampPath }),
        clinical.hook > 0 && e('path', { d:clinical.hookPath }),
        edit.fracture && edit.fractureMode !== 'cycle' && e('path', { d:fracture.line, fill:'none', stroke:'#dc2626', strokeWidth:2.4 }),
      ),
    );
    const fragmentTransform = `translate(${edit.fragmentX || 0} ${edit.fragmentY || 0}) rotate(${edit.fragmentAngle || 0} ${cx} ${cy})`;
    return e('g', { transform, className:'vt-vector-tooth', 'data-piece-id':piece.key },
      e('defs', null,
        e('clipPath', { id:clipId }, e('path', { d:piece.d })),
        e('clipPath', { id:cutId }, e('path', { d:fracture.retained })),
        e('clipPath', { id:fragmentId }, e('path', { d:fracture.fragment })),
        e('mask', { id:cycleId, maskUnits:'userSpaceOnUse', x:b.x-2,y:b.y-2,width:b.width+4,height:b.height+4 },
          e('rect',{x:b.x-2,y:b.y-2,width:b.width+4,height:b.height+4,fill:cycleStage===3 ? 'black':'white'}),
          ...(cycleStage===3 ? [cycle.aboveTop,cycle.belowBottom] : cycle.hidden).map((d,i)=>e('path',{key:i,d,fill:cycleStage===3 ? 'white':'black'})))) ,
      e('g',{mask:cycleStage ? `url(#${cycleId})`:undefined},renderBody('retained', cutting ? `url(#${cutId})` : undefined)),
      !!cycleStage && !edit.missing && e('g',{clipPath:`url(#${clipId})`,pointerEvents:'none'},cycle.edges.map((d,i)=>e('path',{key:i,d,fill:'none',stroke:'#dc2626',strokeWidth:1.8}))),
      cutting && edit.fragmentVisible && renderBody('fragment', `url(#${fragmentId})`, fragmentTransform),
      e('path', { ref:shapeRef, 'data-tooth-hit':true, 'data-tooth':piece.toothId, 'data-view':piece.key, role:'button', tabIndex:0,
        'aria-label':piece.ariaLabel || `Selecionar dente ${piece.toothId}`, 'aria-pressed':selected,
        onClick:activate, onKeyDown:event => { if (event.key === 'Enter' || event.key === ' ') activate(event); }, style:{ cursor:'pointer' },
        d:piece.d, clipPath:cutting ? `url(#${cutId})` : undefined, fill:'transparent', stroke:selected ? '#0f8f88' : 'transparent', strokeWidth:1.8, strokeDasharray:edit.missing ? '4 3' : undefined, pointerEvents:'all' }),
    );
  }

  function BaseSvgChart({ marksByTooth = {}, fillsByTooth = {}, clinicalByTooth = {}, viewEdits = {}, selectedId, onToothClick, focus, incisPattern = 0 }) {
    const baseId = React.useId().replace(/:/g, '');
    const [sources, setSources] = React.useState([]);
    const [failed, setFailed] = React.useState(false);
    React.useEffect(() => {
      let active = true;
      Promise.all(SHAPE_SOURCES.map(async (source, sourceIndex) => {
        const response = await fetch(source.url);
        if (!response.ok) throw Error('Dentição indisponível');
        const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
        const paths = Array.from(svg.querySelectorAll('path'));
        const assigned = new Set();
        const pieces = [];
        const occlusalStarts = Object.values(source.teeth).flat().filter(index => sourceIndex !== 1 && index >= 40).sort((a,b) => a-b);
        Object.entries(source.teeth).forEach(([toothId, indexes]) => {
          (Array.isArray(indexes) ? indexes : [indexes]).forEach(index => {
            const part = paths[index];
            if (!part) return;
            const end = occlusalStarts.includes(index) ? (occlusalStarts.find(n => n > index) || paths.length) : index + 1;
            const members = paths.slice(index, end);
            for (let n=index; n<end; n++) assigned.add(n);
            pieces.push({ toothId, occlusal:occlusalStarts.includes(index), key:`equine-${sourceIndex}-${index}`, d:part.getAttribute('d'), content:members.map(node => node.outerHTML).join('') });
          });
        });
        return { ...source, pieces, background:paths.filter((_,index) => !assigned.has(index)).map(node => node.outerHTML).join('') };
      })).then(result => { if (active) setSources(result); }).catch(() => { if (active) setFailed(true); });
      return () => { active = false; };
    }, []);
    if (!sources.length) return e('div', { role:failed ? 'alert' : 'status' }, failed ? 'Não foi possível carregar a dentição equina.' : 'Carregando dentição equina…');
    return e('div', { className:'anat-stage', style:{ height:'100%', ...(focus === 'incisors' ? { maxWidth:380, margin:'0 auto' } : {}) } },
      e('svg', { className:'anat-hit', style:{ overflow:'hidden' }, viewBox:focus === 'incisors' ? '550 225 300 290' : '0 0 1390 511', preserveAspectRatio:'xMidYMid meet', 'aria-label':'Odontograma equino interativo' },
        sources.map((source,index) => e('g', { key:index, transform:`translate(${source.dx} ${source.dy})`, fill:'none' },
          e('defs', null, e('mask', { id:`equine-background-${baseId}-${index}`, maskUnits:'userSpaceOnUse', x:-5, y:-5, width:1400, height:530 },
            e('rect', { x:-5, y:-5, width:1400, height:530, fill:'white' }),
            source.pieces.map(piece => e('path', { key:piece.key, d:piece.d, fill:'black', stroke:'black', strokeWidth:2 })),
          )),
          e('g', { mask:`url(#equine-background-${baseId}-${index})`, pointerEvents:'none', dangerouslySetInnerHTML:{ __html:source.background } }),
          source.pieces.map(piece => {
            const findings = (marksByTooth[piece.toothId] || []).filter(id => id !== 'normal');
            const paint = fillsByTooth[piece.toothId] || (findings.length ? mark(findings[0]).color : '');
            return e(EquinePiece, { key:piece.key, piece, paint, edit:clinicalByTooth[piece.toothId] || {}, position:viewEdits[piece.key] || {}, selected:selectedId === piece.toothId, onToothClick });
          }),
          // Onda: banda única por arcada na vista lateral deste lado
          // (índice 0 = Q1/Q4, índice 2 = Q2/Q3 espelhado). O estágio é
          // o mesmo em todos os dentes posteriores do lado; o maior
          // valor vence para prontuários antigos abrirem sem migração.
          index === 1 && incisPattern > 0 ? e(IncisPattern, { key:'incis', pattern:incisPattern }) : null,
          index !== 1 && (() => {
            const quadrants = index === 0 ? ['1','4'] : ['2','3'];
            let stage = 0, color = '';
            quadrants.forEach(q => [6,7,8,9,10,11].forEach(p => {
              const edit = clinicalByTooth[q + String(p).padStart(2,'0')] || {};
              const s = clinicalStage(edit, 'wave', 5);
              if (s > stage) { stage = s; color = edit.color || ''; }
            }));
            return stage > 0 ? e(WaveBands, { key:'wave', stage, color, mirror:index === 2 }) : null;
          })(),
        )),
      ),
    );
  }

  window.BaseSvgChart = BaseSvgChart;
  window.VtVectorTooth = EquinePiece;
})();
