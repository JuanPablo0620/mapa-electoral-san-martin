'use strict';
// Capa Censo 2022: qué perfil social tiene cada circuito.
// Los datos existen solo con los límites de 2025, así que la capa siempre dibuja esos 12 circuitos,
// aunque el filtro esté en otro año. Se carga antes de app.js y se ejecuta después.

// clave, nombre, nombre corto para la tabla, qué mide, principal
const IND_CENSO = [
  ['pct_clima_alto', 'Clima educativo alto', 'Clima alto', 'Hogares cuyos adultos promedian 14 años de estudio o más', true],
  ['pct_cloaca', 'Cloaca', 'Cloaca', 'Hogares con desagüe a la red cloacal', true],
  ['pct_privacion', 'Privación material', 'Privación', 'Hogares con algún tipo de privación (IPMH): de recursos corrientes, patrimoniales o las dos. No es la línea de pobreza', true],
  ['pct_65_mas', '65 años o más', '65 o más', 'Personas de 65 años o más', true],
  ['poblacion', 'Población', 'Población', 'Personas que viven en el circuito', true],
  ['hogares', 'Hogares', 'Hogares', 'Cantidad de hogares'],
  ['pct_0_14', 'Hasta 14 años', 'Hasta 14', 'Personas de hasta 14 años'],
  ['pct_mujer', 'Mujeres', 'Mujeres', 'Mujeres, según el sexo registrado al nacer'],
  ['pct_universitario', 'Universitario completo', 'Universit.', 'Personas con universitario o posgrado completo, sobre toda la población, chicos incluidos'],
  ['pct_desocupacion', 'Desocupación', 'Desocup.', 'Personas desocupadas, sobre ocupadas más desocupadas'],
  ['pct_nbi', 'Necesidades básicas insatisfechas', 'NBI', 'Hogares con al menos una necesidad básica insatisfecha'],
  ['pct_hacinamiento', 'Hacinamiento', 'Hacinam.', 'Hogares con 2 o más personas por cuarto'],
  ['pct_material_bajo', 'Materiales de baja calidad', 'Materiales', 'Viviendas con materiales de calidad III o IV'],
  ['pct_internet', 'Internet en la vivienda', 'Internet', 'Hogares con internet fija o wifi'],
  ['pct_propietaria', 'Vivienda propia', 'Propia', 'Hogares en vivienda propia'],
  ['pct_alquila', 'Alquila', 'Alquila', 'Hogares que alquilan'],
].map(([k, nom, corto, def, ppal]) => ({ k, nom, corto, def, ppal: !!ppal, cant: k === 'poblacion' || k === 'hogares' }));
// Escala tierra: ninguna fuerza usa ese color, así el mapa del Censo no se lee como un resultado.
const PAL_CENSO = ['#c4b196', '#a68d70', '#866c53', '#674f3b', '#443224'];
// La única elección con los mismos límites que estos datos.
const VOTO_CENSO = { elec: '2025|GENERAL', cargo: 'Diputado Nacional', txt: 'Diputado Nacional 2025' };

const indCenso = k => IND_CENSO.find(x => x.k === k);
const censoDe = ci => D.censo.circuitos[ci];
const circCenso = () => circuitos.filter(ci => censoDe(ci));
const txtCenso = (k, v) => v == null ? 's/d' : indCenso(k).cant ? fmtN(v) : `${fmt(v)}\u00a0%`;
const votoCenso = ci => filasDe(VOTO_CENSO.elec, VOTO_CENSO.cargo).find(f => f.ci === ci);
// null si la fuerza no figura en 2025 (Juntos, por ejemplo): no es lo mismo que cero.
const fuerzaCenso = ci => votoCenso(ci)?.sp[S.espacio] ?? null;
function rangoCenso(k) {
  const v = circCenso().map(ci => censoDe(ci)[k]);
  return { min: Math.min(...v), max: Math.max(...v) };
}
function colorCenso(k, v) {
  const { min, max } = rangoCenso(k);
  return PAL_CENSO[Math.min(4, Math.max(0, Math.floor((v - min) / (max - min || 1) * 5 - 1e-9)))];
}
function contraPartido(k, v) {
  if (indCenso(k).cant) return `${fmt(100 * v / D.censo.partido[k])}\u00a0% del partido`;
  const d = Math.round((v - D.censo.partido[k]) * 10) / 10;
  return d === 0 ? 'igual que el partido' : `${fmt(Math.abs(d))} pts ${d > 0 ? 'más' : 'menos'} que el partido`;
}
const notaCenso = () => `${indCenso(S.censo).def}. Límites 2025${S.anio < 2025 ? `, aunque el filtro esté en ${S.anio}` : ''}. Tocá un circuito para abrirlo.`;

// ---------------------------------------------------------------- encender y apagar
function fijarCenso(k) {
  S.censo = k || null;
  if (S.censo) S.capa = 'circuitos';
  S.hover = S.sel = S.ultimo = null;
  sincronizarCapa();
  pintarMapa(); pintarRanking(); pintarFichaCorta();
  // Último: su alto depende del de la tabla de al lado.
  if (!S.censo) pintarPuntos();
}
// Deja los controles de acuerdo con el estado. Lo llama sincronizarCapa().
function controlesCenso() {
  const on = !!S.censo;
  $('#capa-censo').checked = on;
  $('#campo-modo').hidden = $('#campo-color').hidden = on;
  $('#campo-censo').hidden = !on;
  if (on) $('#f-censo').value = S.censo;
  $('#card-puntos').hidden = on;
  $('#card-disp').hidden = !on;
  $('#btn-ranking').textContent = on ? 'Ver la tabla del Censo' : 'Ver el ranking';
}
function initCenso() {
  const grupo = (t, xs) => el('optgroup', { label: t }, xs.map(x => el('option', { value: x.k, text: x.nom })));
  $('#f-censo').append(grupo('Censo 2022', IND_CENSO.filter(x => x.ppal)), grupo('Otros indicadores', IND_CENSO.filter(x => !x.ppal)));
  $('#f-censo').addEventListener('change', e => { ordenCenso = { col: e.target.value, dir: -1 }; fijarCenso(e.target.value); });
  $('#capa-censo').addEventListener('change', e => {
    if (!e.target.checked) { fijarCenso(null); return; }
    ordenCenso = { col: IND_CENSO[0].k, dir: -1 };
    fijarCenso(IND_CENSO[0].k);
    $('#btn-capas').setAttribute('aria-expanded', 'false');
    $('#capas-menu').hidden = true;
    $('#f-censo').focus({ preventScroll: true });
  });
  $('#btn-voto').addEventListener('click', () => { fijarCenso(null); $('#btn-capas').focus({ preventScroll: true }); });
}

// ---------------------------------------------------------------- ficha debajo del mapa
function pintarFichaCenso(id) {
  const c = $('#ficha-corta'), k = S.censo;
  id = [id, S.ultimo].find(x => censoDe(x)) || [...circCenso()].sort((a, b) => censoDe(b)[k] - censoDe(a)[k])[0];
  S.ultimo = id;
  const v = censoDe(id)[k], f = fuerzaCenso(id);
  const dato = (n, t) => el('div', {}, el('strong', { text: n }), el('small', { text: t }));
  const b = el('button', { type: 'button', class: 'btn', style: 'background:#fff', text: 'Abrir', 'aria-label': 'Abrir circuito ' + id });
  b.addEventListener('click', () => abrirCircuito(id));
  c.innerHTML = '';
  c.append(dato('Circuito ' + id, localidades(id)), dato(txtCenso(k, v), indCenso(k).nom),
    dato(txtCenso(k, D.censo.partido[k]), 'todo el partido'), dato(f == null ? 's/d' : fmt(f) + ' %', `${NOM[S.espacio]}, 2025`), b);
}

// ---------------------------------------------------------------- tabla de los 12 circuitos
let ordenCenso = { col: IND_CENSO[0].k, dir: -1 };
function pintarRankingCenso() {
  const t = $('#ranking'); t.innerHTML = '';
  const inds = IND_CENSO.filter(x => x.ppal || x.k === S.censo), hayVoto = circCenso().some(ci => fuerzaCenso(ci) != null);
  const val = (ci, col) => col === 'ci' ? -circuitos.indexOf(ci) : col === 'voto' ? fuerzaCenso(ci) ?? -1 : censoDe(ci)[col];
  if (!['ci', 'voto', ...inds.map(x => x.k)].includes(ordenCenso.col) || (ordenCenso.col === 'voto' && !hayVoto)) ordenCenso = { col: S.censo, dir: -1 };
  const cis = circCenso().sort((a, b) => (val(a, ordenCenso.col) - val(b, ordenCenso.col)) * ordenCenso.dir);
  const th = (col, txt, cls, tit) => {
    const on = ordenCenso.col === col, h = el('th', { class: cls || null, scope: 'col', title: tit || null });
    if (on) h.setAttribute('aria-sort', (ordenCenso.dir > 0) !== (col === 'ci') ? 'ascending' : 'descending');
    const b = el('button', { type: 'button', class: 'th-btn' }, txt, el('span', { class: 'flecha', 'aria-hidden': 'true', text: on && ordenCenso.dir > 0 ? '▲' : '▼' }));
    b.addEventListener('click', () => { ordenCenso = { col, dir: on ? -ordenCenso.dir : -1 }; pintarRankingCenso(); });
    h.appendChild(b);
    return h;
  };
  const sel = k => k === S.censo ? 'censo-sel' : null;
  t.appendChild(el('thead', {}, el('tr', {}, th('ci', 'Circuito', 'izq'), el('th', { class: 'izq', scope: 'col', text: 'Localidad' }),
    inds.map(x => th(x.k, x.corto, sel(x.k), x.def)), hayVoto ? th('voto', NOM[S.espacio] + ' 2025', null, VOTO_CENSO.txt) : null)));
  const tb = el('tbody');
  cis.forEach(ci => {
    const tr = el('tr', { 'data-ci': ci, tabindex: '0' }, el('td', { class: 'cod izq', text: ci }), el('td', { class: 'loc izq', text: locCorta(ci), title: compo(ci) }),
      inds.map(x => el('td', { class: sel(x.k), text: txtCenso(x.k, censoDe(ci)[x.k]) })), hayVoto ? el('td', { text: fmt(fuerzaCenso(ci)) + '\u00a0%' }) : null);
    tr.addEventListener('mouseenter', () => resaltar(ci));
    tr.addEventListener('mouseleave', () => resaltar(null));
    tr.addEventListener('focus', () => resaltar(ci));
    tr.addEventListener('blur', () => resaltar(null));
    tr.addEventListener('click', () => abrirCircuito(ci));
    tr.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirCircuito(ci); } });
    tb.appendChild(tr);
  });
  const tot = hayVoto ? totalesEsp(filasDe(VOTO_CENSO.elec, VOTO_CENSO.cargo)).pct[S.espacio] : null;
  tb.appendChild(el('tr', { class: 'total' }, el('td', { class: 'izq', text: 'Partido' }), el('td', {}),
    inds.map(x => el('td', { class: sel(x.k), text: txtCenso(x.k, D.censo.partido[x.k]) })), hayVoto ? el('td', { text: fmt(tot) + '\u00a0%' }) : null));
  t.appendChild(tb);
  $('#ranking-nota').textContent = `Estimado a partir de INDEC, Censo 2022, con los límites de 2025.${hayVoto ? ` ${NOM[S.espacio]}: ${VOTO_CENSO.txt}, sobre votos positivos.` : ''} Clic en un encabezado para ordenar; clic en una fila para abrir el circuito.`;
  EXP.mapa = {
    nombre: 'censo_2022_por_circuito_limites_2025',
    cols: ['circuito', 'localidades', ...IND_CENSO.map(x => x.k), ...(hayVoto ? [`voto_${S.espacio}_diputado_nacional_2025`] : [])],
    filas: cis.map(ci => [ci, compo(ci), ...IND_CENSO.map(x => censoDe(ci)[x.k]), ...(hayVoto ? [fuerzaCenso(ci)] : [])]),
  };
  pintarDispersion();
}

// ---------------------------------------------------------------- dispersión: censo contra voto
// Sin línea de tendencia ni correlación a propósito: son 12 zonas, sirve para ubicarlas y nada más.
function marcasEje(min, max, n) {
  const bruto = (max - min) / n, p = 10 ** Math.floor(Math.log10(bruto)), paso = [1, 2, 5, 10].map(m => m * p).find(x => x >= bruto);
  const a = Math.floor(min / paso) * paso, b = Math.ceil(max / paso) * paso, r = [];
  for (let v = a; v <= b + paso / 2; v += paso) r.push(Math.round(v * 1000) / 1000);
  return r;
}
function pintarDispersion() {
  const svg = $('#disp'), k = S.censo;
  if (!k) return;
  svg.innerHTML = '';
  const x = indCenso(k), F = NOM[S.espacio];
  const ps = circCenso().map(ci => ({ ci, x: censoDe(ci)[k], y: fuerzaCenso(ci) })).filter(p => p.y != null);
  $('#disp-vacio').hidden = !!ps.length;
  svg.toggleAttribute('hidden', !ps.length);
  $('#disp-nota').textContent = ps.length ? `Un punto por circuito. ${x.nom} y porcentaje de ${F} en ${VOTO_CENSO.txt}, la elección con estos mismos límites.` : '';
  if (!ps.length) { $('#disp-vacio').textContent = `${F} no figura por separado en ${VOTO_CENSO.txt}. Elegí otra fuerza en los filtros.`; return; }
  const W = svg.clientWidth || 440, H = Math.max(400, svg.clientHeight), m = { l: 40, r: 18, t: 30, b: 50 };
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('aria-label', `Dispersión de 12 circuitos: ${x.nom} y porcentaje de ${F}. La tabla del Censo tiene los mismos datos.`);
  const mx = marcasEje(Math.min(...ps.map(p => p.x)), Math.max(...ps.map(p => p.x)), W < 380 ? 3 : 5), my = marcasEje(Math.min(...ps.map(p => p.y)), Math.max(...ps.map(p => p.y)), 5);
  const px = v => m.l + (v - mx[0]) / (mx.at(-1) - mx[0]) * (W - m.l - m.r), py = v => H - m.b - (v - my[0]) / (my.at(-1) - my[0]) * (H - m.t - m.b);
  const txt = (a, t) => svg.appendChild(el('text', { 'font-size': 13, fill: '#4b5f6b', ...a, text: t }));
  my.forEach(v => {
    svg.appendChild(el('line', { x1: m.l, x2: W - m.r, y1: py(v), y2: py(v), stroke: '#e3e9ec' }));
    txt({ x: m.l - 8, y: py(v) + 4, 'text-anchor': 'end' }, String(v).replace('.', ','));
  });
  mx.forEach((v, i) => txt({ x: px(v), y: H - m.b + 20, 'text-anchor': i === mx.length - 1 ? 'end' : 'middle' }, x.cant ? fmtN(v) : String(v).replace('.', ',')));
  txt({ x: 0, y: 14, fill: '#0c2230' }, `% de ${F}`);
  txt({ x: W - m.r, y: H - 6, 'text-anchor': 'end', fill: '#0c2230' }, (x.cant ? '' : '% · ') + x.nom + ' →');
  // Cada número busca un lado libre; los puntos ocupan lugar antes que los textos.
  const R = 7, ocup = ps.map(p => [px(p.x) - R - 1, py(p.y) - R - 1, px(p.x) + R + 1, py(p.y) + R + 1]);
  [...ps].sort((a, b) => b.y - a.y).forEach(p => {
    const cx = px(p.x), cy = py(p.y), w = p.ci.length * 7.6;
    const g = el('g', { class: 'disp-p', 'data-ci': p.ci, tabindex: '0', role: 'button', 'aria-label': `Circuito ${p.ci}: ${x.nom} ${txtCenso(k, p.x)}, ${F} ${fmt(p.y)} %` },
      el('circle', { cx, cy, r: 16, fill: 'transparent' }), el('circle', { class: 'pt', cx, cy, r: R, fill: color(S.espacio), stroke: '#fff', 'stroke-width': 2 }));
    const lados = [[cx + 10, cy + 4], [cx - 10 - w, cy + 4], [cx - w / 2, cy - 12], [cx - w / 2, cy + 20], [cx + 7, cy - 9], [cx - 7 - w, cy - 9], [cx + 7, cy + 17], [cx - 7 - w, cy + 17]];
    const caja = ([a, b]) => [a, b - 9, a + w, b + 1];
    const libre = lados.find(l => { const c = caja(l); return c[0] > m.l && c[2] < W && c[1] > 16 && c[3] < H - m.b && !ocup.some(o => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1]); });
    if (libre) { ocup.push(caja(libre)); g.appendChild(el('text', { x: libre[0], y: libre[1], 'font-size': 13, 'font-weight': 500, fill: '#0c2230', text: p.ci })); }
    conTip(g, 'Circuito ' + p.ci, () => [[x.nom, txtCenso(k, p.x)], [`${F} 2025`, fmt(p.y) + ' %'], ['Localidad', locCorta(p.ci)]]);
    g.addEventListener('mouseenter', () => resaltar(p.ci));
    g.addEventListener('mouseleave', () => resaltar(null));
    g.addEventListener('focus', () => resaltar(p.ci));
    g.addEventListener('blur', () => resaltar(null));
    g.addEventListener('click', () => { ocultarTip(); abrirCircuito(p.ci); });
    g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirCircuito(p.ci); } });
    svg.appendChild(g);
  });
}

// ---------------------------------------------------------------- perfil en la página del circuito
const DESTINO_2025 = { 388: ['388A', '388B', '388C'], 383: ['382'] };
function perfilCenso(ci) {
  const card = el('div', { class: 'card bloque perfil' }, el('h2', { text: 'Perfil social · Censo 2022' }));
  const c = censoDe(ci);
  if (!c) {
    const des = DESTINO_2025[ci] || [];
    card.appendChild(el('p', { class: 'nota', text: 'El Censo está calculado con los límites de 2025, y este circuito ya no existía con ese contorno.' }));
    if (des.length) card.appendChild(el('p', {}, des.length > 1 ? 'Ese año se dividió. El perfil está en cada parte: ' : 'Su territorio pasó en 2025 al ',
      des.flatMap((x, i) => [i ? ', ' : '', linkCirc(x)]), '.'));
    return card;
  }
  let nota = 'Estimado a partir de INDEC, Censo 2022, con los límites de 2025.';
  if (S.anio < 2025 && filasActual().some(f => f.ci === ci)) nota += ` El resultado de arriba es de ${S.anio}, con los límites anteriores: el contorno puede no ser el mismo.`;
  card.appendChild(el('p', { class: 'nota', text: nota }));
  const fila = x => {
    const { min, max } = rangoCenso(x.k), pos = v => 3 + (v - min) / (max - min || 1) * 94;
    const pista = el('div', { class: 'pista perfil-pista', 'aria-hidden': 'true' }, circCenso().filter(o => o !== ci).map(o => el('u', { class: 'otro', style: `left:${pos(censoDe(o)[x.k])}%` })),
      x.cant ? null : el('s', { style: `left:${pos(D.censo.partido[x.k])}%` }), el('u', { style: `left:${pos(c[x.k])}%` }));
    return conTip(el('div', { class: 'perfil-fila' }, el('div', { class: 'pf-nom' }, x.nom, el('small', { text: x.def })), pista,
      el('strong', { text: txtCenso(x.k, c[x.k]) }), el('span', { class: 'pf-dif', text: contraPartido(x.k, c[x.k]) })),
      `${x.nom}, circuito ${ci}`, () => [['Circuito ' + ci, txtCenso(x.k, c[x.k])], ['Partido', txtCenso(x.k, D.censo.partido[x.k])], ['Entre los 12', `${txtCenso(x.k, min)} a ${txtCenso(x.k, max)}`]]);
  };
  card.appendChild(el('div', { class: 'perfil-filas' }, IND_CENSO.filter(x => x.ppal).map(fila)));
  const cl = (cls, t) => el('span', {}, el('i', { class: cls }), t);
  card.appendChild(el('div', { class: 'leyenda perfil-ley' }, cl('l-este', 'Este circuito'), cl('l-otro', 'Los otros 11'), cl('l-part', 'Todo el partido')));
  card.appendChild(el('details', { class: 'detalle' }, el('summary', { text: 'Ver los demás indicadores' }), el('div', { class: 'perfil-filas' }, IND_CENSO.filter(x => !x.ppal).map(fila))));
  const v = votoCenso(ci);
  if (v && S.eleccion !== VOTO_CENSO.elec) {
    const g = ganadorDe(v.sp);
    card.appendChild(el('p', { class: 'nota', text: `Con estos mismos límites, en ${VOTO_CENSO.txt} ganó ${NOM[g[0]] || g[0]} con ${fmt(g[1])} % y votó el ${fmt(v.part)} % de los electores.` }));
  }
  card.appendChild(el('p', { class: 'nota', text: 'El perfil describe la zona. No dice cómo votó cada grupo social.' }));
  return card;
}
