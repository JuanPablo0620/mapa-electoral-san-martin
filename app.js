'use strict';

const D = window.DATOS;
const ESPACIOS = [
  ['peronismo', 'Peronismo'],
  ['juntos', 'Juntos / Cambiemos'],
  ['libertario', 'Libertario'],
  ['peronismo_no_k', 'Peronismo no K'],
  ['progresismo', 'Progresismo'],
  ['izquierda', 'Izquierda'],
];
// Fuerzas chicas que aparecen en los datos pero no se eligen en los filtros.
const OTRAS = { centro_federal: 'Centro federal', coalicion_civica: 'Coalición Cívica', derecha_conservadora: 'Derecha conservadora',
  radicalismo: 'Radicalismo', centro_derecha: 'Centroderecha', otros: 'Otros' };
const NOM = { ...OTRAS, ...Object.fromEntries(ESPACIOS) };
// Los nombres de DINE vienen abreviados y sin tildes.
const LOC_CORTO = { 'Ciudad Del Lib. Gral. San Martín': 'Ciudad de San Martín', 'Villa Ballester Ne': 'Villa Ballester noreste', 'Villa Ballester No': 'Villa Ballester noroeste',
  'Villa Gral. Eugenio Necochea': 'Villa Necochea', 'Jose Leon Suarez': 'José León Suárez', 'Villa Zagala O Villa Granaderos De San Martín': 'Villa Zagala',
  'Villa Marques A. M. De Aguado': 'Villa Marqués de Aguado', 'Villa Maipu': 'Villa Maipú', 'Villa Bernardo De Monteagudo': 'Villa Monteagudo',
  'Villa Gral. Jose T. Guido': 'Villa Guido', 'Villa Gral. Antonio J. De Sucre': 'Villa Sucre', 'Villa Gral. Juan G. De Las Heras': 'Villa Las Heras',
  'San Andres': 'San Andrés', 'Villa Yapeyu': 'Villa Yapeyú', 'Villa Juan Martin De Pueyrredon': 'Villa Pueyrredón',
  'Villa Cnel. Jose M. Zapiola': 'Villa Zapiola', 'Villa Remedios De Escalada': 'Villa Remedios de Escalada' };
const nomLoc = x => x.corto || LOC_CORTO[x.localidad] || x.localidad;
const TIPOS = { PASO: 'PASO', GENERAL: 'Generales', BALLOTAGE: 'Ballotage' };
const ORDEN_TIPO = { PASO: 0, GENERAL: 1, BALLOTAGE: 2 };
const SIN_SERIE = new Set(['388A', '388B', '388C']);

const color = k => getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim() || '#7b8d97';
const fmt = (n, d = 1) => n == null || Number.isNaN(n) ? '—' : n.toFixed(d).replace('.', ',');
const fmtN = n => n == null ? '—' : Math.round(n).toLocaleString('es-AR');
const signo = (n, d = 1) => (n >= 0 ? '+' : '') + fmt(n, d);

const $ = s => document.querySelector(s);
const SVG_TAGS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'text', 'line', 'polyline', 'title', 'defs', 'pattern']);
const el = (t, a = {}, ...kids) => {
  const n = document.createElementNS(SVG_TAGS.has(t) ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', t);
  for (const [k, v] of Object.entries(a)) {
    if (v == null) continue;
    if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
  }
  kids.flat().forEach(c => c && n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return n;
};

// ---------------------------------------------------------------- estado
const eleccionesUnicas = [...new Set(D.filas.map(f => f.a + '|' + f.e))]
  .sort((x, y) => {
    const [a1, e1] = x.split('|'), [a2, e2] = y.split('|');
    return a1 - a2 || ORDEN_TIPO[e1] - ORDEN_TIPO[e2];
  });
const etiqueta = k => { const [a, e] = String(k).split('|'); return a + ' ' + TIPOS[e]; };
const anioDe = k => parseInt(String(k).split('|')[0], 10);
const anios = [...new Set(D.filas.map(f => f.a))].sort();

const S = {
  anio: 2023, tipo: 'GENERAL', cargo: 'Presidente', espacio: 'peronismo',
  ref: null, refManual: false, modo: 'pct', colorPor: 'res', capa: 'circuitos',
  hover: null, sel: null, orden: { col: 'fuerza', dir: -1 }, vista: 'mapa',
  territorio: null, vista3d: true, censo: null,
};
window.S = S;
window.NOM = NOM;
window.SIN_SERIE = SIN_SERIE;
Object.defineProperty(S, 'eleccion', { get() { return S.anio + '|' + S.tipo; } });

const circuitos = [...new Set(D.filas.map(f => f.ci))].sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b));

function geoActual() { return S.anio >= 2025 && D.geo2025 ? D.geo2025 : D.geo; }
// El mapa principal: con el Censo encendido siempre van los límites de 2025.
function geoMapa() { return S.censo ? D.geo2025 : geoActual(); }
function compo(ci) {
  return (D.composicion[ci] || []).map(x => `${x.localidad} ${Math.round(x.pct)}%`).join(' · ');
}
function compoCorta(ci) {
  const c = D.composicion[ci] || [];
  if (!c.length) return 'Sin localidad asignada';
  if (c[0].pct >= 95) return nomLoc(c[0]);
  return c.slice(0, 2).map(nomLoc).join(' / ');
}
// Las dos localidades con más peso; la lista entera va en el título de la celda y en la página del circuito.
function localidades(ci) {
  const c = (D.composicion[ci] || []).filter(x => x.pct >= 3);
  if (!c.length) return 'Sin localidad asignada';
  return c.slice(0, 2).map(nomLoc).join(', ') + (c.length > 2 ? ` y ${c.length - 2} más` : '');
}
function locCorta(ci) {
  const c = (D.composicion[ci] || [])[0];
  return c ? (nomLoc(c)) : '';
}
function filasDe(elec, cargo) {
  const [a, e] = String(elec).split('|');
  return D.filas.filter(f => f.a == a && f.e === e && f.c === cargo);
}
function cargosDe(elec) {
  const [a, e] = String(elec).split('|');
  return [...new Set(D.filas.filter(f => f.a == a && f.e === e).map(f => f.c))].sort();
}

// La elección de referencia: misma categoría en el año elegido, mismo tipo si existe; si no, generales.
function refKey() {
  if (!S.ref) return null;
  for (const e of [S.tipo, 'GENERAL', 'BALLOTAGE', 'PASO']) {
    if (D.filas.some(f => f.a === S.ref && f.e === e && f.c === S.cargo)) return S.ref + '|' + e;
  }
  return null;
}
const filasActual = () => filasDe(S.eleccion, S.cargo);
const filasRef = () => { const k = refKey(); return k ? filasDe(k, S.cargo) : []; };
const aniosRef = () => anios.filter(a => a !== S.anio && D.filas.some(f => f.a === a && f.c === S.cargo));

// Totales del partido ponderados por votos positivos.
function totalesEsp(filas) {
  const pos = filas.reduce((a, f) => a + f.pos, 0);
  const votos = {};
  filas.forEach(f => Object.entries(f.sp).forEach(([k, v]) => { votos[k] = (votos[k] || 0) + v * f.pos / 100; }));
  const pct = Object.fromEntries(Object.entries(votos).map(([k, v]) => [k, pos ? 100 * v / pos : 0]));
  return { pos, votos, pct };
}
function totalInd(filas, ind) {
  const vot = filas.reduce((a, f) => a + f.vot, 0);
  if (ind === 'part') {
    const ele = filas.reduce((a, f) => a + (f.ele || 0), 0);
    return ele ? 100 * vot / ele : null;
  }
  const bl = filas.reduce((a, f) => a + (f.bl || 0) * f.vot / 100, 0);
  return vot ? 100 * bl / vot : null;
}
const ganadorDe = sp => Object.entries(sp || {}).sort((a, b) => b[1] - a[1])[0] || [null, 0];

// ---------------------------------------------------------------- padrón
const aniosPadron = () => [...new Set(D.padron.map(p => p.a))].sort();
const aniosComparables = () => aniosPadron().filter(a => a <= 2023);
const padronDe = (a, ci) => D.padron.find(p => p.a === a && p.ci === ci)?.ele || 0;
const padronTotal = a => D.padron.filter(p => p.a === a).reduce((s, p) => s + p.ele, 0);

// ---------------------------------------------------------------- tooltip
const tip = $('#tip');
function mostrarTip(ev, titulo, filas) {
  tip.innerHTML = '';
  tip.appendChild(el('b', { text: titulo }));
  filas.forEach(([k, v]) => tip.appendChild(el('div', { class: 'fila' }, el('span', { text: k }), el('b', { text: v }))));
  tip.classList.add('on');
  moverTip(ev);
}
function moverTip(ev) {
  const r = tip.getBoundingClientRect();
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
const ocultarTip = () => tip.classList.remove('on');
function conTip(nodo, titulo, filasFn) {
  nodo.addEventListener('mouseenter', ev => mostrarTip(ev, titulo, filasFn()));
  nodo.addEventListener('mousemove', moverTip);
  nodo.addEventListener('mouseleave', ocultarTip);
  return nodo;
}

// ---------------------------------------------------------------- geometría
function proyectar(geo, w, h) {
  const capas = Array.isArray(geo) ? geo : [geo];
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const rec = c => { if (typeof c[0] === 'number') { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); } else c.forEach(rec); };
  capas.forEach(g => g.features.forEach(f => rec(f.geometry.coordinates)));
  const kx = Math.cos((y0 + y1) / 2 * Math.PI / 180);
  const dx = (x1 - x0) * kx, dy = y1 - y0;
  const s = Math.min(w / dx, h / dy) * 0.97;
  const ox = (w - dx * s) / 2, oy = (h - dy * s) / 2;
  return ([lon, lat]) => [ox + (lon - x0) * kx * s, oy + (y1 - lat) * s];
}
function aPath(geom, pr) {
  const anillo = r => r.map((p, i) => (i ? 'L' : 'M') + pr(p).map(v => v.toFixed(1)).join(' ')).join('') + 'Z';
  if (geom.type === 'Polygon') return geom.coordinates.map(anillo).join('');
  return geom.coordinates.map(poly => poly.map(anillo).join('')).join('');
}
function bboxGeom(geom) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const rec = c => { if (typeof c[0] === 'number') { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); } else c.forEach(rec); };
  rec(geom.coordinates);
  return [x0, y0, x1, y1];
}
function proyectarCaja(box, w, h, pad = 0.18) {
  let [x0, y0, x1, y1] = box;
  const dx0 = (x1 - x0) * pad, dy0 = (y1 - y0) * pad;
  x0 -= dx0; x1 += dx0; y0 -= dy0; y1 += dy0;
  const kx = Math.cos((y0 + y1) / 2 * Math.PI / 180);
  const dx = (x1 - x0) * kx, dy = y1 - y0;
  const s = Math.min(w / dx, h / dy) * 0.97;
  const ox = (w - dx * s) / 2, oy = (h - dy * s) / 2;
  return ([lon, lat]) => [ox + (lon - x0) * kx * s, oy + (y1 - lat) * s];
}
function centroide(geom, pr) {
  const pts = [];
  const rec = c => { if (typeof c[0] === 'number') pts.push(pr(c)); else c.forEach(rec); };
  rec(geom.coordinates);
  return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
}
function escalaColor(vals, base) {
  const min = Math.min(...vals), max = Math.max(...vals), rango = max - min || 1;
  return v => ({ fill: base, op: 0.18 + 0.82 * ((v - min) / rango) });
}

// ---------------------------------------------------------------- exportación
// Cada vista deja acá la tabla que representa; el botón exporta la de la pestaña activa.
const EXP = {};
function exportarCSV() {
  const x = EXP[S.vista];
  if (!x || !x.filas.length) return;
  const celda = v => {
    if (v == null) return '';
    if (typeof v === 'number') return String(Math.round(v * 100) / 100).replace('.', ',');
    const s = String(v);
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const txt = [x.cols, ...x.filas].map(r => r.map(celda).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: x.nombre + '.csv' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- KPIs
function pill(dif, sufijo, refTxt, umbral = 0.05) {
  if (dif == null || Number.isNaN(dif)) return el('span', { class: 'pill neutro', text: refTxt ? 's/d vs ' + refTxt : 'sin comparación' });
  const cls = dif > umbral ? 'sube' : dif < -umbral ? 'baja' : 'neutro';
  const flecha = cls === 'sube' ? '▲ ' : cls === 'baja' ? '▼ ' : '';
  return el('span', { class: 'pill ' + cls, text: `${flecha}${signo(dif)}${sufijo} vs ${refTxt}` });
}
function tarjetaKpi({ lbl, num, pillNodo, pie, col }) {
  const d = el('div', { class: 'kpi' });
  if (col) d.style.setProperty('--kpi', col);
  d.appendChild(el('div', { class: 'lbl', text: lbl }));
  d.appendChild(el('div', { class: 'fila' }, el('span', { class: 'num', text: num }), pillNodo));
  if (pie) d.appendChild(el('div', { class: 'pie', text: pie }));
  return d;
}

// ---------------------------------------------------------------- mapa principal
function datosMapa() {
  const porCirc = Object.fromEntries(filasActual().map(f => [f.ci, f]));
  const porRef = Object.fromEntries(filasRef().map(f => [f.ci, f]));
  return { porCirc, porRef };
}
function pintarMapa() {
  $('#mapa-tit').textContent = S.censo ? 'Censo 2022 por circuito' : S.capa === 'localidades' ? 'Mapa por localidad' : 'Mapa por circuito';
  $('#ranking-tit').textContent = S.censo ? 'Perfil social de los circuitos' : S.capa === 'localidades' ? 'Localidades' : 'Ranking de circuitos';
  if (window.MapaObs) { window.MapaObs.pintar(); return; }
  if (S.capa === 'localidades') { pintarMapaLocalidades(); return; }
  const cont = $('#mapa'); cont.innerHTML = '';
  const { porCirc, porRef } = datosMapa();
  const geo = geoMapa();
  const W = 600, H = 520;
  const pr = proyectar(geo, W, H);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Mapa de circuitos de General San Martín' });
  svg.appendChild(el('defs', {}, (() => {
    const p = el('pattern', { id: 'sd', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    p.appendChild(el('rect', { width: 6, height: 6, fill: '#e6ecef' }));
    p.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#c0ced4', 'stroke-width': 2 }));
    return p;
  })()));

  // Qué se pinta y cómo, según "Colorear por" y el modo.
  let pintura, leyenda, nota;
  const valor = ci => porCirc[ci]?.sp[S.espacio] ?? 0;
  if (S.censo) {
    const { min, max } = rangoCenso(S.censo);
    pintura = ci => ({ fill: colorCenso(S.censo, censoDe(ci)[S.censo]), op: 1 });
    leyenda = [[{ fill: PAL_CENSO[0], op: 1 }, `menor — ${txtCenso(S.censo, min)}`], [{ fill: PAL_CENSO[4], op: 1 }, `mayor — ${txtCenso(S.censo, max)}`]];
  } else if (S.colorPor !== 'res') {
    const ind = S.colorPor;
    const vals = geo.features.map(f => porCirc[f.properties.circ]?.[ind]).filter(v => v != null);
    const esc = escalaColor(vals, color('navy'));
    pintura = ci => porCirc[ci]?.[ind] != null ? esc(porCirc[ci][ind]) : { fill: 'url(#sd)', op: 1 };
    const min = Math.min(...vals), max = Math.max(...vals);
    leyenda = [[esc(min), `menor — ${fmt(min)} %`], [esc((min + max) / 2), `medio — ${fmt((min + max) / 2)} %`], [esc(max), `mayor — ${fmt(max)} %`]];
    nota = `${ind === 'part' ? 'Participación' : 'Voto en blanco'} por circuito. Más oscuro, más alto.`;
  } else if (S.modo === 'ganador') {
    pintura = ci => {
      const f = porCirc[ci]; if (!f) return { fill: 'url(#sd)', op: 1 };
      const orden = Object.entries(f.sp).sort((a, b) => b[1] - a[1]);
      const margen = orden[0][1] - (orden[1]?.[1] || 0);
      return { fill: color(orden[0][0]), op: 0.45 + 0.55 * Math.min(margen / 25, 1) };
    };
    const ganadores = [...new Set(Object.values(porCirc).map(f => ganadorDe(f.sp)[0]))];
    leyenda = ganadores.map(k => [{ fill: color(k), op: 1 }, NOM[k] || k]);
    nota = 'Fuerza más votada en cada circuito. Más intenso, más ventaja sobre la segunda.';
  } else if (S.modo === 'var') {
    const difs = {};
    geo.features.forEach(f => {
      const ci = f.properties.circ;
      if (porCirc[ci] && porRef[ci] && !SIN_SERIE.has(ci)) difs[ci] = (porCirc[ci].sp[S.espacio] || 0) - (porRef[ci].sp[S.espacio] || 0);
    });
    const maxAbs = Math.max(...Object.values(difs).map(Math.abs), 1);
    pintura = ci => difs[ci] == null ? { fill: 'url(#sd)', op: 1 }
      : { fill: difs[ci] >= 0 ? color('pos') : color('neg'), op: 0.2 + 0.8 * Math.abs(difs[ci]) / maxAbs };
    leyenda = [[{ fill: color('neg'), op: 1 }, `${NOM[S.espacio]} cayó`], [{ fill: color('pos'), op: 1 }, `${NOM[S.espacio]} creció`], [{ fill: 'url', op: 1 }, 's/d']];
    nota = refKey() ? `Puntos de ${NOM[S.espacio]} contra ${etiqueta(refKey())}. Más intenso, más cambio.` : 'No hay elección de referencia con esta categoría: elegí otro año en "Comparar con".';
  } else {
    const vals = geo.features.map(f => valor(f.properties.circ));
    if (!vals.some(v => v > 0)) {
      cont.appendChild(el('p', { class: 'nota', text: 'Esta fuerza no compitió en esta elección y categoría.' }));
      $('#mapa-leyenda').innerHTML = ''; $('#mapa-nota').textContent = '';
      return;
    }
    const esc = escalaColor(vals, color(S.espacio));
    pintura = ci => porCirc[ci] ? esc(valor(ci)) : { fill: 'url(#sd)', op: 1 };
    const min = Math.min(...vals), max = Math.max(...vals);
    leyenda = [[esc(min), `menor — ${fmt(min)} %`], [esc((min + max) / 2), `medio — ${fmt((min + max) / 2)} %`], [esc(max), `mayor — ${fmt(max)} %`]];
    nota = `${NOM[S.espacio]}: la intensidad indica el porcentaje, no la cantidad de votos.`;
  }

  geo.features.forEach(f => {
    const ci = f.properties.circ;
    const { fill, op } = pintura(ci);
    const p = el('path', { d: aPath(f.geometry, pr), fill, 'fill-opacity': op, class: 'circ', tabindex: '0',
      role: 'button', 'data-ci': ci, 'aria-label': `Circuito ${ci}, ${compoCorta(ci)}` });
    p.addEventListener('mouseenter', () => resaltar(ci));
    p.addEventListener('mouseleave', () => resaltar(null));
    p.addEventListener('focus', () => resaltar(ci));
    p.addEventListener('blur', () => resaltar(null));
    p.addEventListener('click', () => abrirCircuito(ci));
    p.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirCircuito(ci); } });
    svg.appendChild(p);
  });
  if ($('#capa-limite').checked && D.limite?.features?.length) {
    D.limite.features.forEach(f => svg.appendChild(el('path', { d: aPath(f.geometry, pr), class: 'limite' })));
  }
  geo.features.forEach(f => {
    const c = centroide(f.geometry, pr);
    svg.appendChild(el('text', { x: c[0], y: c[1] + 4, 'text-anchor': 'middle', class: 'circ-label', text: f.properties.circ }));
  });
  cont.appendChild(svg);

  const lg = $('#mapa-leyenda'); lg.innerHTML = '';
  leyenda.forEach(([{ fill, op }, t]) => {
    const sw = el('i', { class: 'sw' });
    if (fill === 'url') sw.style.background = 'repeating-linear-gradient(45deg,#e6ecef 0 3px,#c0ced4 3px 5px)';
    else { sw.style.background = fill; sw.style.opacity = op; }
    lg.appendChild(el('span', {}, sw, t));
  });
  $('#mapa-nota').textContent = S.censo ? notaCenso() : `${nota} Cartografía: límites ${S.anio >= 2025 ? '2025' : '2021'}. Clic en un circuito para entrar.`;
  aplicarResaltado();
}

function resaltar(ci) { S.hover = ci; aplicarResaltado(); }
function fijar(ci) { S.sel = ci; aplicarResaltado(); }
function aplicarResaltado() {
  document.querySelectorAll('#mapa .circ, #mapa .loc').forEach(p => {
    const id = p.dataset.ci || p.dataset.id;
    p.classList.toggle('hi', id === S.hover);
    p.classList.toggle('sel', id === S.sel);
  });
  document.querySelectorAll('#disp .disp-p').forEach(p => p.classList.toggle('hi', p.dataset.ci === S.hover));
  document.querySelectorAll('#ranking tbody tr').forEach(tr => {
    const id = tr.dataset.ci || tr.dataset.id;
    tr.classList.toggle('hi', id === S.hover);
    tr.classList.toggle('sel', id === S.sel);
  });
  window.MapaObs?.resaltar(S.hover || S.sel);
  pintarFichaCorta(S.hover || S.sel);
}

// ---------------------------------------------------------------- ficha

// ---------------------------------------------------------------- ranking
const aniosVolat = () => [...new Set(D.filas.filter(f => f.c === S.cargo && f.e === 'GENERAL').map(f => f.a))].sort();
function statsVolat() {
  return circuitos.map(ci => {
    const vals = D.filas.filter(f => f.c === S.cargo && f.e === 'GENERAL' && f.ci === ci)
      .sort((a, b) => a.a - b.a).map(f => f.sp[S.espacio] || 0);
    if (vals.length < 3) return null;
    const m = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length);
    return { ci, sd, m, min: Math.min(...vals), max: Math.max(...vals), n: vals.length };
  }).filter(Boolean);
}
// Tercios entre circuitos: los desvíos son parecidos entre sí y un corte relativo
// al máximo dejaba casi todos en "alta".
function nivelVolat(st, todos) {
  if (!st) return null;
  const orden = todos.map(s => s.sd).sort((a, b) => a - b);
  const pos = orden.indexOf(st.sd) / Math.max(1, orden.length - 1);
  return pos >= 2 / 3 ? 'alta' : pos <= 1 / 3 ? 'baja' : 'media';
}

function pintarRanking() {
  const det = document.querySelector('#p-mapa details.detalle');
  if (det) det.hidden = !!S.censo || S.capa === 'localidades';
  if (S.censo) { pintarRankingCenso(); return; }
  if (S.capa === 'localidades') { pintarRankingLocalidades(); return; }
  const t = $('#ranking'); t.innerHTML = '';
  const fa = filasActual();
  const porRef = Object.fromEntries(filasRef().map(f => [f.ci, f]));
  const tot = totalesEsp(fa);
  // Columnas de fuerzas: la elegida y las dos más votadas del partido.
  const fuerzas = [S.espacio, ...Object.entries(tot.pct).sort((a, b) => b[1] - a[1]).map(([k]) => k)]
    .filter((k, i, arr) => arr.indexOf(k) === i && (tot.pct[k] || 0) > 0.5).slice(0, 2);
  const vs = statsVolat();
  const vMap = Object.fromEntries(vs.map(s => [s.ci, s]));
  const filas = fa.map(f => {
    const r = porRef[f.ci];
    const dif = r && !SIN_SERIE.has(f.ci) ? (f.sp[S.espacio] || 0) - (r.sp[S.espacio] || 0) : null;
    const st = SIN_SERIE.has(f.ci) ? null : vMap[f.ci];
    return { ci: f.ci, loc: localidades(f.ci), ele: padronDe(S.anio, f.ci) || f.ele, sp: f.sp, part: f.part, bl: f.bl, dif,
      vol: nivelVolat(st, vs), sd: st?.sd ?? null, fuerza: f.sp[S.espacio] || 0 };
  });
  const ORD = { ci: r => parseInt(r.ci) * 10 + (r.ci.charCodeAt(3) || 0), ele: r => r.ele, part: r => r.part, dif: r => r.dif ?? -1e9,
    vol: r => r.sd ?? -1, fuerza: r => r.fuerza };
  fuerzas.forEach(k => { ORD['f_' + k] = r => r.sp[k] || 0; });
  const clave = ORD[S.orden.col] ? S.orden.col : 'fuerza';
  filas.sort((a, b) => (ORD[clave](a) - ORD[clave](b)) * S.orden.dir);

  const refTxt = S.ref ? String(S.ref) : 'ref.';
  const cols = [
    ['pos', '#', null], ['ci', 'Circuito', 'ci'], ['loc', 'Localidad', null], ['ele', 'Electores', 'ele'],
    ...fuerzas.map(k => ['f_' + k, NOM[k] || k, 'f_' + k]),
    ['part', 'Particip.', 'part'], ['dif', `Var. vs ${refTxt}`, 'dif'], ['vol', 'Volatilidad', 'vol'],
  ];
  const hr = el('tr');
  cols.forEach(([id, txt, ord]) => {
    const esSel = id === 'f_' + S.espacio;
    const th = el('th', { class: [id === 'loc' || id === 'ci' ? 'izq' : '', esSel ? 'fuerza-sel' : ''].join(' ').trim() || null, scope: 'col' });
    const activa = ord && (S.orden.col === ord || (ord === 'f_' + S.espacio && S.orden.col === 'fuerza'));
    if (activa) th.setAttribute('aria-sort', S.orden.dir > 0 ? 'ascending' : 'descending');
    if (ord) {
      const b = el('button', { type: 'button', class: 'th-btn' }, txt, el('span', { class: 'flecha', 'aria-hidden': 'true', text: activa && S.orden.dir > 0 ? '▲' : '▼' }));
      b.addEventListener('click', () => {
        const col = ord === 'f_' + S.espacio ? 'fuerza' : ord;
        S.orden = S.orden.col === col ? { col, dir: -S.orden.dir } : { col, dir: ord === 'ci' ? 1 : -1 };
        pintarRanking();
      });
      th.appendChild(b);
    } else th.textContent = txt;
    hr.appendChild(th);
  });
  t.appendChild(el('thead', {}, hr));

  const tb = el('tbody');
  filas.forEach((r, i) => {
    const tr = el('tr', { 'data-ci': r.ci, tabindex: '0' });
    tr.appendChild(el('td', { class: 'pos', text: String(i + 1) }));
    tr.appendChild(el('td', { class: 'cod izq', text: r.ci }));
    tr.appendChild(el('td', { class: 'loc izq', text: r.loc, title: compo(r.ci) }));
    tr.appendChild(el('td', { text: fmtN(r.ele) }));
    fuerzas.forEach(k => {
      const v = r.sp[k] || 0;
      if (k === S.espacio) {
        const b = el('span', { class: 'bar' }); const fill = el('i');
        fill.style.width = Math.min(100, v / 70 * 100) + '%'; fill.style.background = color(k); b.appendChild(fill);
        tr.appendChild(el('td', { class: 'fuerza-sel' }, el('div', { class: 'inline' }, b, el('span', { class: 'v', text: fmt(v) }))));
      } else {
        tr.appendChild(el('td', { text: fmt(v) }));
      }
    });
    tr.appendChild(el('td', { text: fmt(r.part) + ' %' }));
    tr.appendChild(r.dif == null ? el('td', { class: 'sd', text: 's/d' })
      : el('td', { class: r.dif > 0.05 ? 'var-sube' : r.dif < -0.05 ? 'var-baja' : null, text: signo(r.dif) + ' pts' }));
    const vol = r.vol ? el('span', { class: 'badge ' + r.vol, text: { alta: 'Alta', media: 'Media', baja: 'Baja' }[r.vol] })
      : el('span', { class: 'badge sin', text: 'Sin serie' });
    if (r.sd != null) vol.title = `Desvío ${fmt(r.sd)} pts en ${S.cargo}, generales`;
    tr.appendChild(el('td', {}, vol));
    tr.addEventListener('mouseenter', () => resaltar(r.ci));
    tr.addEventListener('mouseleave', () => resaltar(null));
    tr.addEventListener('focus', () => resaltar(r.ci));
    tr.addEventListener('blur', () => resaltar(null));
    tr.addEventListener('click', () => abrirCircuito(r.ci));
    tr.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirCircuito(r.ci); } });
    tb.appendChild(tr);
  });
  const total = el('tr', { class: 'total' });
  total.appendChild(el('td', { text: '' }));
  total.appendChild(el('td', { class: 'izq', text: 'Partido' }));
  total.appendChild(el('td', { text: '' }));
  total.appendChild(el('td', { text: fmtN(padronTotal(S.anio) || fa.reduce((a, f) => a + (f.ele || 0), 0)) }));
  fuerzas.forEach(k => total.appendChild(el('td', { class: k === S.espacio ? 'fuerza-sel' : null, text: fmt(tot.pct[k] || 0) })));
  total.appendChild(el('td', { text: fmt(totalInd(fa, 'part')) + ' %' }));
  const tr0 = filasRef().length ? totalesEsp(filasRef()) : null;
  total.appendChild(el('td', { text: tr0 ? signo((tot.pct[S.espacio] || 0) - (tr0.pct[S.espacio] || 0)) + ' pts' : 's/d' }));
  total.appendChild(el('td', { text: '' }));
  tb.appendChild(total);
  t.appendChild(tb);

  $('#ranking-nota').textContent = `${etiqueta(S.eleccion)} · ${S.cargo}. Porcentajes sobre votos positivos. ` +
    (refKey() ? `Variación de ${NOM[S.espacio]} contra ${etiqueta(refKey())}.` : 'Sin elección de referencia para esta categoría.') +
    ' Clic en un encabezado para ordenar; clic en una fila para abrir el circuito.';

  EXP.mapa = {
    nombre: `ranking_${S.anio}_${S.tipo}_${S.cargo}`.replace(/\s+/g, '_'),
    cols: ['circuito', 'localidades', 'electores', ...ESPACIOS.map(([k]) => k), 'participacion', 'blancos', `var_${S.espacio}_vs_${S.ref || ''}`, 'volatilidad'],
    filas: filas.map(r => [r.ci, compo(r.ci), r.ele, ...ESPACIOS.map(([k]) => r.sp[k] || 0), r.part, r.bl, r.dif, r.vol || 'sin serie']),
  };
}

function pintarTablaDetalle() {
  const t = $('#tabla-detalle'); t.innerHTML = '';
  const filas = filasActual();
  const presentes = ESPACIOS.filter(([k]) => filas.some(f => (f.sp[k] || 0) > 0.4));
  const hr = el('tr', {}, el('th', { text: 'Circuito' }), el('th', { class: 'izq', text: 'Composición' }),
    ...presentes.map(([, n]) => el('th', { text: n })), el('th', { text: 'Particip.' }), el('th', { text: 'Blancos' }));
  t.appendChild(el('thead', {}, hr));
  const tb = el('tbody');
  circuitos.forEach(ci => {
    const f = filas.find(x => x.ci === ci);
    if (!f) return;
    tb.appendChild(el('tr', {}, el('td', { text: ci }), el('td', { class: 'loc izq', text: compo(ci) || '—' }),
      ...presentes.map(([k]) => el('td', { text: fmt(f.sp[k] || 0) })), el('td', { text: fmt(f.part) }), el('td', { text: fmt(f.bl) })));
  });
  t.appendChild(tb);
}

// ---------------------------------------------------------------- participación
const IND = {
  part: { nom: 'Participación', corto: 'participación', sube: 'subió la participación', baja: 'bajó la participación' },
  bl: { nom: 'Voto en blanco', corto: 'voto en blanco', sube: 'subió el blanco', baja: 'bajó el blanco' },
};
const indicador = () => $('#p-indicador').value;
const generalesDN = () => [...new Set(D.filas.filter(f => f.e === 'GENERAL' && f.c === 'Diputado Nacional').map(f => f.a))].sort();
const fondoCalor = t => `rgba(11,95,124,${(0.06 + 0.42 * t).toFixed(3)})`;

function pintarPartMapa() {
  const cont = $('#part-mapa'); cont.innerHTML = '';
  const ind = indicador();
  const filas = filasActual();
  const porCirc = Object.fromEntries(filas.map(f => [f.ci, f]));
  const geo = geoActual();
  const vals = geo.features.map(f => porCirc[f.properties.circ]?.[ind]).filter(v => v != null);
  $('#part-mapa-tit').textContent = IND[ind].nom + ' por circuito';
  if (!vals.length) { cont.appendChild(el('p', { class: 'nota', text: 'Sin datos.' })); $('#part-mapa-leyenda').innerHTML = ''; return; }
  const esc = escalaColor(vals, color('navy'));
  const W = 520, H = 440;
  const pr = proyectar(geo, W, H);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Mapa de ${IND[ind].corto} por circuito` });
  geo.features.forEach(f => {
    const ci = f.properties.circ, d = porCirc[ci], v = d?.[ind];
    const { fill, op } = v != null ? esc(v) : { fill: '#e6ecef', op: 1 };
    const p = el('path', { d: aPath(f.geometry, pr), fill, 'fill-opacity': op, class: 'circ', tabindex: '0',
      'aria-label': `Circuito ${ci}: ${IND[ind].corto} ${fmt(v)} por ciento` });
    conTip(p, 'Circuito ' + ci, () => [['Participación', fmt(d?.part) + ' %'], ['Voto en blanco', fmt(d?.bl) + ' %'],
      ['Votantes', fmtN(d?.vot)], ['Electores (mesas escrutadas)', fmtN(d?.ele)], ['Localidades', compoCorta(ci)]]);
    svg.appendChild(p);
    const c = centroide(f.geometry, pr);
    svg.appendChild(el('text', { x: c[0], y: c[1] - 2, 'text-anchor': 'middle', class: 'circ-label', text: ci }));
    if (v != null) svg.appendChild(el('text', { x: c[0], y: c[1] + 11, 'text-anchor': 'middle', class: 'circ-label', text: fmt(v) + ' %' }));
  });
  cont.appendChild(svg);
  const lg = $('#part-mapa-leyenda'); lg.innerHTML = '';
  const min = Math.min(...vals), max = Math.max(...vals);
  [[min, 'menor'], [(min + max) / 2, 'medio'], [max, 'mayor']].forEach(([v, t]) => {
    const { fill, op } = esc(v); const sw = el('i', { class: 'sw' }); sw.style.background = fill; sw.style.opacity = op;
    lg.appendChild(el('span', {}, sw, `${t} — ${fmt(v)} %`));
  });
  $('#part-mapa-nota').textContent = `${etiqueta(S.eleccion)} · ${S.cargo}. Total del partido: ${fmt(totalInd(filas, ind))} %. Entre el circuito más alto y el más bajo hay ${fmt(max - min)} puntos.`;
}


function pintarPartHist() {
  const t = $('#part-hist'); t.innerHTML = '';
  const ind = indicador(), as = generalesDN();
  const filas = D.filas.filter(f => f.e === 'GENERAL' && f.c === 'Diputado Nacional');
  const vals = filas.map(f => f[ind]).filter(v => v != null);
  const min = Math.min(...vals), max = Math.max(...vals), rango = max - min || 1;
  $('#part-hist-tit').textContent = `${IND[ind].nom} en las generales, por circuito`;
  $('#part-hist-nota').textContent = 'Categoría Diputado Nacional, la única que se vota en todas las generales. Más oscuro, más alto. La última fila es el total del partido.';
  t.appendChild(el('thead', {}, el('tr', {}, el('th', { text: 'Circuito' }), el('th', { class: 'izq', text: 'Localidades' }), ...as.map(a => el('th', { text: a })))));
  const tb = el('tbody');
  const exp = [];
  circuitos.forEach(ci => {
    const tr = el('tr', {}, el('td', { text: ci }), el('td', { class: 'izq', text: compoCorta(ci) }));
    const fila = [ci, compoCorta(ci)];
    as.forEach(a => {
      const v = filas.find(x => x.a === a && x.ci === ci)?.[ind];
      const td = el('td', { text: v == null ? '—' : fmt(v) });
      if (v != null) td.style.background = fondoCalor((v - min) / rango);
      tr.appendChild(td); fila.push(v ?? null);
    });
    tb.appendChild(tr); exp.push(fila);
  });
  const totFila = as.map(a => totalInd(filas.filter(f => f.a === a), ind));
  tb.appendChild(el('tr', { class: 'total' }, el('td', { text: 'Partido' }), el('td', { text: '' }), ...totFila.map(v => el('td', { text: fmt(v) }))));
  t.appendChild(tb);
  return { cols: ['circuito', 'localidades', ...as], filas: [...exp, ['Partido', '', ...totFila]] };
}
function pintarParticipacion() {
  pintarPartMapa();
  pintarPartPaso();
  const h = pintarPartHist();
  EXP.part = { nombre: `${indicador() === 'part' ? 'participacion' : 'voto_blanco'}_generales_diputado_nacional`, ...h };
}

// ---------------------------------------------------------------- corte de boleta
const PARES_CORTE = [
  { id: 'int-pres', local: 'Intendente', ref: 'Presidente', nivel: 'nacional', anios: [2011, 2015, 2019, 2023] },
  { id: 'int-gob', local: 'Intendente', ref: 'Gobernador', nivel: 'provincial', anios: [2011, 2015, 2019, 2023] },
  { id: 'conc-dip', local: 'Concejales', ref: 'Diputado Nacional', nivel: 'nacional', anios: [2013, 2017, 2021] },
];
const parCorte = () => PARES_CORTE.find(p => p.id === $('#corte-par').value) || PARES_CORTE[0];


// ---------------------------------------------------------------- padrón
const padronAnios = () => [$('#padron-desde').value | 0, $('#padron-hasta').value | 0];
function pintarPadronKpis() {
  const cont = $('#padron-kpis'); cont.innerHTML = '';
  const [a0, a1] = padronAnios(), ult = aniosPadron().at(-1);
  const crec = 100 * (padronTotal(a1) / padronTotal(a0) - 1);
  const cambios = circuitos.filter(ci => padronDe(a0, ci) && padronDe(a1, ci))
    .map(ci => ({ ci, d: 100 * padronDe(a1, ci) / padronTotal(a1) - 100 * padronDe(a0, ci) / padronTotal(a0) })).sort((x, y) => y.d - x.d);
  const neutro = txt => el('span', { class: 'pill neutro', text: txt });
  cont.appendChild(tarjetaKpi({ lbl: `Padrón ${ult}`, num: fmtN(padronTotal(ult)), col: 'var(--navy)', pillNodo: neutro('límites 2025'),
    pie: `${D.padron.filter(p => p.a === ult && p.ele).length} circuitos` }));
  cont.appendChild(tarjetaKpi({ lbl: `Padrón ${a1}`, num: fmtN(padronTotal(a1)), col: 'var(--navy)',
    pillNodo: pill(a0 !== a1 ? crec : null, ' %', String(a0), 0.5),
    pie: `${D.padron.filter(p => p.a === a1).reduce((s, p) => s + p.mesas, 0)} mesas en el provisorio` }));
  if (cambios.length && a0 !== a1) {
    const g = cambios[0], p = cambios.at(-1);
    cont.appendChild(tarjetaKpi({ lbl: 'Más peso ganó', num: g.ci, col: 'var(--pos)', pillNodo: pill(g.d, ' pts', String(a0)), pie: compoCorta(g.ci) }));
    cont.appendChild(tarjetaKpi({ lbl: 'Más peso perdió', num: p.ci, col: 'var(--neg)', pillNodo: pill(p.d, ' pts', String(a0)), pie: compoCorta(p.ci) }));
  }
}
function pintarPadronTabla() {
  const t = $('#padron-tabla'); t.innerHTML = '';
  const as = aniosPadron(), [a0, a1] = padronAnios();
  $('#padron-tabla-nota').textContent = 'Electores por elección general. En 2025 el 388 aparece partido en 388A, 388B y 388C, el 383 deja de existir y el 382 casi se triplica porque absorbió al 383 y parte de otros circuitos: por eso 2025 no entra en las comparaciones de peso. Las caídas de 2015 y 2019 en el total coinciden con menos mesas en el provisorio (el promedio se mantiene en unos 348 electores por mesa), no con electores que se fueron.';
  t.appendChild(el('thead', {}, el('tr', {}, el('th', { text: 'Circuito' }), el('th', { class: 'izq', text: 'Localidades' }),
    ...as.map(a => el('th', { text: a })), el('th', { text: `Peso ${a1}` }), el('th', { text: `Cambio ${a0}–${a1}` }))));
  const tb = el('tbody'), exp = [];
  circuitos.forEach(ci => {
    const s0 = padronDe(a0, ci) ? 100 * padronDe(a0, ci) / padronTotal(a0) : null;
    const s1 = padronDe(a1, ci) ? 100 * padronDe(a1, ci) / padronTotal(a1) : null;
    const d = s0 != null && s1 != null ? s1 - s0 : null;
    tb.appendChild(el('tr', {}, el('td', { text: ci }), el('td', { class: 'izq', text: compoCorta(ci) }),
      ...as.map(a => el('td', { text: padronDe(a, ci) ? fmtN(padronDe(a, ci)) : '—' })),
      el('td', { text: s1 == null ? '—' : fmt(s1) + ' %' }),
      el('td', { class: d == null ? 'sd' : d > 0.05 ? 'var-sube' : d < -0.05 ? 'var-baja' : null, text: d == null ? 's/d' : signo(d) + ' pts' })));
    exp.push([ci, compoCorta(ci), ...as.map(a => padronDe(a, ci) || null), s1, d]);
  });
  tb.appendChild(el('tr', { class: 'total' }, el('td', { text: 'Partido' }), el('td', { text: '' }),
    ...as.map(a => el('td', { text: fmtN(padronTotal(a)) })), el('td', { text: '100 %' }), el('td', { text: '' })));
  t.appendChild(tb);
  EXP.padron = { nombre: 'padron_por_circuito', cols: ['circuito', 'localidades', ...as, `peso_${a1}`, `cambio_peso_${a0}_${a1}`], filas: exp };
}
function pintarPadron() { pintarPadronKpis(); pintarPadronPeso(); pintarPadronCrec(); pintarPadronTabla(); }

// ---------------------------------------------------------------- serie histórica

// ---------------------------------------------------------------- volatilidad

// ---------------------------------------------------------------- comparador

// ---------------------------------------------------------------- simulador
let ajustes = {};
function pintarSim() {
  const cont = $('#sim-controles'); cont.innerHTML = '';
  const filas = filasActual();
  if (!filas.length) { cont.appendChild(vacio('Sin datos.')); $('#sim-salida').innerHTML = ''; mapaSim($('#sim-mapa'), {}, $('#sim-mapa-ley'), []); return; }
  $('#sim-nota').textContent = `Base: ${NOM[S.espacio]} · ${etiqueta(S.eleccion)} · ${S.cargo}.`;
  circuitos.forEach(ci => {
    const f = filas.find(x => x.ci === ci);
    if (!f) return;
    const base = f.sp[S.espacio] || 0;
    const inp = el('input', { type: 'range', min: '-20', max: '20', step: '0.5', value: String(ajustes[ci] ?? 0), 'aria-label': `Ajuste para circuito ${ci}` });
    const out = el('div', { class: 'sim-val', text: fmt(Math.max(0, Math.min(100, base + (ajustes[ci] ?? 0)))) + ' %' });
    inp.addEventListener('input', () => {
      ajustes[ci] = parseFloat(inp.value);
      out.textContent = fmt(Math.max(0, Math.min(100, base + ajustes[ci]))) + ' %';
      out.style.color = ajustes[ci] > 0 ? 'var(--pos)' : ajustes[ci] < 0 ? 'var(--neg)' : '';
      calcularSim();
    });
    cont.appendChild(filaSim(ci,
      el('div', { class: 'sim-nom' }, el('code', { text: ci }), el('small', { text: `${compoCorta(ci)} · ${fmtN(padronDe(S.anio, ci) || D.electores[ci])} elect.` })), inp, out));
  });
  calcularSim();
}
function calcularSim() {
  const cont = $('#sim-salida'); cont.innerHTML = '';
  const filas = filasActual();
  let baseVotos = 0, simVotos = 0, totalPos = 0;
  const exp = [];
  filas.forEach(f => {
    const base = f.sp[S.espacio] || 0, aj = ajustes[f.ci] ?? 0, nuevo = Math.max(0, Math.min(100, base + aj));
    baseVotos += base * f.pos / 100; simVotos += nuevo * f.pos / 100; totalPos += f.pos;
    exp.push([f.ci, compoCorta(f.ci), base, aj, nuevo]);
  });
  EXP.sim = { nombre: `simulador_${S.anio}_${S.espacio}`, cols: ['circuito', 'localidades', 'base', 'ajuste_pts', 'simulado'], filas: exp };
  if (!totalPos) return;
  const pb = 100 * baseVotos / totalPos, ps = 100 * simVotos / totalPos;
  const g = el('div', { class: 'kpis' });
  g.appendChild(tarjetaKpi({ lbl: 'Resultado real', num: fmt(pb) + ' %', col: color(S.espacio), pie: NOM[S.espacio] }));
  g.appendChild(tarjetaKpi({ lbl: 'Simulado', num: fmt(ps) + ' %', col: 'var(--acento)', pillNodo: pill(ps - pb, ' pts', 'real') }));
  g.appendChild(tarjetaKpi({ lbl: 'Votos de diferencia', num: (simVotos >= baseVotos ? '+' : '') + fmtN(simVotos - baseVotos), col: 'var(--navy)', pie: 'sobre ' + fmtN(totalPos) + ' positivos' }));
  cont.appendChild(g);
  const reset = el('button', { type: 'button', class: 'btn', text: 'Reiniciar ajustes' });
  reset.addEventListener('click', () => { ajustes = {}; pintarSim(); });
  cont.appendChild(reset);
  pintarMapaAjuste();
}

// ---------------------------------------------------------------- simulador: escenarios de unidad
const ESC = { per: 'uni', der: 'uni', shP: {}, shD: {}, perdida: 0 };
const BANDOS = {
  per: { nombre: 'Peronismo', uni: 'Peronismo unido', a: 'Moreira', b: 'Grosso', ca: '#0070a0', cb: '#1f9470', cu: '#0070a0' },
  der: { nombre: 'Derecha', uni: 'LLA + PRO unidos', a: 'La Libertad Avanza', b: 'PRO', ac: 'LLA', ca: '#8a4f9e', cb: '#d99a00', cu: '#8a4f9e' },
};
function reiniciarSim() { ajustes = {}; ESC.shP = {}; ESC.shD = {}; }
// Los datos distinguen PRO (juntos) de LLA (libertario) solo si ambos corrieron por separado.
const proSeparado = filas => filas.some(f => (f.sp.juntos || 0) > 0) && filas.some(f => (f.sp.libertario || 0) > 0);
function repartoBase(f, bando, sep) {
  if (bando === 'per') return ESC.shP[f.ci] ?? 50;
  if (ESC.shD[f.ci] != null) return ESC.shD[f.ci];
  const l = f.sp.libertario || 0, j = f.sp.juntos || 0;
  return sep && l + j > 0 ? Math.round(100 * l / (l + j)) : 50;
}
function calcEscenario(filas, per, der, sep) {
  const cands = [];
  if (per === 'uni') cands.push({ id: 'p', nom: BANDOS.per.uni, col: BANDOS.per.cu });
  else cands.push({ id: 'pa', nom: BANDOS.per.a, col: BANDOS.per.ca }, { id: 'pb', nom: BANDOS.per.b, col: BANDOS.per.cb });
  if (der === 'uni') cands.push({ id: 'd', nom: BANDOS.der.uni, col: BANDOS.der.cu });
  else cands.push({ id: 'da', nom: BANDOS.der.a, col: BANDOS.der.ca }, { id: 'db', nom: BANDOS.der.b, col: BANDOS.der.cb });
  const fuga = 1 - ESC.perdida / 100;
  const tot = Object.fromEntries(cands.map(c => [c.id, 0]));
  let pos = 0, otros = 0;
  const circ = filas.map(f => {
    const P = (f.sp.peronismo || 0) * f.pos / 100;
    const Dv = ((f.sp.libertario || 0) + (f.sp.juntos || 0)) * f.pos / 100;
    const v = {};
    if (per === 'uni') v.p = P; else { const s = repartoBase(f, 'per') / 100; v.pa = P * s * fuga; v.pb = P * (1 - s) * fuga; }
    if (der === 'uni') v.d = Dv; else { const s = repartoBase(f, 'der', sep) / 100; v.da = Dv * s * fuga; v.db = Dv * (1 - s) * fuga; }
    cands.forEach(c => { tot[c.id] += v[c.id]; });
    pos += f.pos; otros += f.pos - Object.values(v).reduce((x, y) => x + y, 0);
    const gan = cands.reduce((m, c) => v[c.id] > v[m.id] ? c : m, cands[0]);
    return { f, v, gan };
  });
  const orden = [...cands].sort((x, y) => tot[y.id] - tot[x.id]);
  return { cands, tot, pos, otros, circ, orden };
}

function selector(nombre, valor, opciones, alCambiar) {
  const g = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': nombre });
  opciones.forEach(([v, t]) => {
    const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(v === valor), text: t });
    b.addEventListener('click', () => alCambiar(v));
    g.appendChild(b);
  });
  return g;
}
function sliderGlobal(bando, sep) {
  const B = BANDOS[bando], div = ESC[bando] === 'div';
  const key = bando === 'per' ? 'shP' : 'shD';
  const filas = filasActual();
  const media = filas.length ? Math.round(filas.reduce((s, f) => s + repartoBase(f, bando, sep), 0) / filas.length) : 50;
  const inp = el('input', { type: 'range', min: '0', max: '100', step: '1', value: String(media), 'aria-label': `Reparto general ${B.a} y ${B.b}` });
  if (!div) inp.disabled = true;
  const out = el('span', { class: 'esc-par', text: `${B.ac || B.a} ${media} % · ${B.b} ${100 - media} %` });
  inp.addEventListener('input', () => {
    const v = +inp.value;
    out.textContent = `${B.ac || B.a} ${v} % · ${B.b} ${100 - v} %`;
    filas.forEach(f => { ESC[key][f.ci] = v; });
    pintarEscFilas(); calcularEsc();
  });
  return el('div', { class: 'esc-global' + (div ? '' : ' off') }, el('span', { text: 'Todos los circuitos' }), inp, out);
}
function pintarEsc() {
  const filas = filasActual();
  const bandos = $('#esc-bandos'); bandos.innerHTML = '';
  if (!filas.length) { $('#esc-controles').innerHTML = ''; $('#esc-salida').innerHTML = ''; $('#esc-tab1').innerHTML = ''; $('#esc-tab2').innerHTML = ''; mapaSim($('#esc-mapa'), {}, $('#esc-mapa-ley'), []); $('#esc-nota').textContent = 'Sin datos.'; return; }
  const sep = proSeparado(filas);
  $('#esc-nota').textContent = `Base: ${etiqueta(S.eleccion)} · ${S.cargo}. ` + (sep
    ? 'LLA y PRO fueron por separado: el reparto inicial es el real. El del peronismo es hipotético (50/50).'
    : 'En esta elección LLA y PRO fueron en una misma lista y los datos no los distinguen: ambos repartos parten de 50/50 y son hipotéticos. Para ver el reparto real de la derecha, elegí 2023.');
  ['per', 'der'].forEach(b => {
    const B = BANDOS[b];
    const sel = selector(B.nombre, ESC[b], [['uni', 'Unido'], ['div', `Dividido (${B.a} · ${B.b})`]], v => { ESC[b] = v; pintarEsc(); });
    bandos.appendChild(el('div', { class: 'esc-bando' },
      el('div', { class: 'esc-bando-cab' }, el('strong', { text: B.nombre }), sel), sliderGlobal(b, sep)));
  });
  const perdida = el('input', { type: 'range', min: '0', max: '15', step: '0.5', value: String(ESC.perdida), 'aria-label': 'Votos que se pierden al dividirse' });
  const perOut = el('span', { class: 'esc-par', text: fmt(ESC.perdida) + ' %' });
  perdida.addEventListener('input', () => { ESC.perdida = +perdida.value; perOut.textContent = fmt(ESC.perdida) + ' %'; pintarEscFilas(); calcularEsc(); });
  bandos.appendChild(el('div', { class: 'esc-bando' },
    el('div', { class: 'esc-bando-cab' }, el('strong', { text: 'Votos que se pierden al dividirse' })),
    el('div', { class: 'esc-global' }, el('span', { text: 'Sobre el bando dividido' }), perdida, perOut)));
  const reset = el('button', { type: 'button', class: 'btn', text: 'Reiniciar escenario' });
  reset.addEventListener('click', () => { ESC.shP = {}; ESC.shD = {}; ESC.perdida = 0; pintarEsc(); });
  bandos.appendChild(reset);
  pintarEscFilas(); calcularEsc();
}
function pintarEscFilas() {
  const cont = $('#esc-controles'); cont.innerHTML = '';
  const filas = filasActual(), sep = proSeparado(filas);
  cont.appendChild(el('div', { class: 'esc-cab' }, el('span', { text: 'Circuito' }),
    el('div', { class: 'esc-cols' }, el('span', { text: `Peronismo: ${BANDOS.per.a} / ${BANDOS.per.b}` }), el('span', { text: `Derecha: ${BANDOS.der.ac} / ${BANDOS.der.b}` }))));
  circuitos.forEach(ci => {
    const f = filas.find(x => x.ci === ci);
    if (!f) return;
    const cols = ['per', 'der'].map(b => {
      const B = BANDOS[b], key = b === 'per' ? 'shP' : 'shD', div = ESC[b] === 'div';
      const v = repartoBase(f, b, sep);
      const out = el('small', { class: 'nota', text: div ? `${B.ac || B.a} ${v} % · ${B.b} ${100 - v} %` : 'Unido' });
      const inp = el('input', { type: 'range', min: '0', max: '100', step: '1', value: String(v), 'aria-label': `Reparto ${B.a} y ${B.b} en circuito ${ci}` });
      if (!div) inp.disabled = true;
      inp.addEventListener('input', () => {
        ESC[key][ci] = +inp.value;
        out.textContent = `${B.ac || B.a} ${inp.value} % · ${B.b} ${100 - inp.value} %`;
        calcularEsc();
      });
      return el('div', { class: 'esc-col' + (div ? '' : ' off') }, inp, out);
    });
    cont.appendChild(filaSim(ci,
      el('div', { class: 'sim-nom' }, el('code', { text: ci }), el('small', { text: `${compoCorta(ci)} · ${fmtN(padronDe(S.anio, ci) || D.electores[ci])} elect.` })),
      el('div', { class: 'esc-cols' }, cols)));
  });
}
function calcularEsc() {
  const cont = $('#esc-salida'), tab1 = $('#esc-tab1'), tab2 = $('#esc-tab2');
  [cont, tab1, tab2].forEach(x => { x.innerHTML = ''; });
  const filas = filasActual();
  if (!filas.length) return;
  const sep = proSeparado(filas);
  const r = calcEscenario(filas, ESC.per, ESC.der, sep);
  if (!r.pos) return;
  const pct = n => 100 * n / r.pos;
  const g = el('div', { class: 'kpis' });
  r.orden.forEach((c, i) => g.appendChild(tarjetaKpi({ lbl: c.nom, num: fmt(pct(r.tot[c.id])) + ' %', col: c.col,
    pillNodo: i === 0 ? el('span', { class: 'pill sube', text: 'Primero' }) : null, pie: fmtN(r.tot[c.id]) + ' votos' })));
  cont.appendChild(g);
  const dif = r.orden.length > 1 ? pct(r.tot[r.orden[0].id] - r.tot[r.orden[1].id]) : 0;
  cont.appendChild(el('p', { class: 'nota', text: `Ventaja del primero sobre el segundo: ${fmt(dif)} pts. Izquierda y otras fuerzas: ${fmt(pct(r.otros))} %.` }));

  pintarMapaEsc(r);

  const tb = el('table', { class: 'tabla rank' });
  tb.appendChild(el('thead', {}, el('tr', {}, el('th', { text: 'Circuito' }), r.cands.map(c => el('th', { text: c.nom })), el('th', { class: 'izq', text: 'Primero' }))));
  const body = el('tbody');
  const exp = [];
  r.circ.forEach(x => {
    body.appendChild(el('tr', {}, el('td', {}, el('strong', { text: x.f.ci }), ' ', el('small', { class: 'nota', text: locCorta(x.f.ci) || 'Sin localidad' })),
      r.cands.map(c => el('td', { text: fmt(100 * x.v[c.id] / x.f.pos) + ' %', style: c.id === x.gan.id ? 'font-weight:700' : null })),
      el('td', { class: 'izq' }, el('span', { class: 'ganador-chip' }, el('i', { class: 'dot', style: 'background:' + x.gan.col }), x.gan.nom))));
    exp.push([x.f.ci, compoCorta(x.f.ci), ...r.cands.map(c => 100 * x.v[c.id] / x.f.pos), x.gan.nom]);
  });
  body.appendChild(el('tr', { class: 'es-tot' }, el('td', { text: 'Partido' }), r.cands.map(c => el('td', { text: fmt(pct(r.tot[c.id])) + ' %' })),
    el('td', { class: 'izq', text: r.orden[0].nom })));
  tb.appendChild(body);
  tab1.appendChild(el('div', { class: 'tabla-wrap' }, tb));
  EXP.sim = { nombre: `escenario_${S.anio}_${S.cargo}`.replace(/\s+/g, '_'), cols: ['circuito', 'localidades', ...r.cands.map(c => c.nom + '_pct'), 'primero'], filas: exp };

  // Comparación de los cuatro escenarios con el reparto actual
  const t4 = el('table', { class: 'tabla rank' });
  t4.appendChild(el('thead', {}, el('tr', {}, el('th', { text: 'Peronismo' }), el('th', { class: 'izq', text: 'Derecha' }), el('th', { class: 'izq', text: 'Primero' }), el('th', { text: '%' }), el('th', { class: 'izq', text: 'Segundo' }), el('th', { text: '%' }))));
  const b4 = el('tbody');
  [['uni', 'uni'], ['div', 'uni'], ['uni', 'div'], ['div', 'div']].forEach(([p, d]) => {
    const e = calcEscenario(filas, p, d, sep), [p1, p2] = e.orden;
    const actual = p === ESC.per && d === ESC.der;
    b4.appendChild(el('tr', { class: actual ? 'hi' : '' },
      el('td', { class: 'izq', text: p === 'uni' ? 'Unido' : 'Dividido' }), el('td', { class: 'izq', text: d === 'uni' ? 'Unida' : 'Dividida' }),
      el('td', { class: 'izq' }, el('i', { class: 'dot', style: 'background:' + p1.col }), p1.nom), el('td', { text: fmt(100 * e.tot[p1.id] / e.pos) + ' %' }),
      el('td', { class: 'izq' }, el('i', { class: 'dot', style: 'background:' + p2.col }), p2.nom), el('td', { text: fmt(100 * e.tot[p2.id] / e.pos) + ' %' })));
  });
  t4.appendChild(b4);
  tab2.appendChild(el('div', { class: 'tabla-wrap' }, t4));
}

// ---------------------------------------------------------------- render
function contexto() {
  $('#filtro-contexto').textContent = `${etiqueta(S.eleccion)} · ${S.cargo}` + (refKey() ? ` · vs ${etiqueta(refKey())}` : '');
  const seg = $('#f-modo');
  seg.classList.toggle('apagado', S.colorPor !== 'res');
  seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.modo === S.modo)));
}
function render() {
  contexto();
  pintarHero(); pintarMapa(); pintarRanking(); pintarResumen(); pintarTablaDetalle();
  pintarParticipacion(); pintarCorte(); pintarPadron();
  pintarSerie(); pintarVolat(); pintarRango(); pintarComp(); pintarSim(); pintarEsc(); refLim = null; pintarRef();
  if (S.territorio) pintarTerritorio();
}

// ---------------------------------------------------------------- controles
function llenar(sel, opciones, valor) {
  sel.innerHTML = '';
  opciones.forEach(([v, t]) => { const o = el('option', { value: v, text: t }); if (String(v) === String(valor)) o.selected = true; sel.appendChild(o); });
}
function refrescarTipos() {
  const tipos = eleccionesUnicas.filter(k => anioDe(k) === S.anio).map(k => k.split('|')[1]);
  if (!tipos.includes(S.tipo)) S.tipo = tipos.includes('GENERAL') ? 'GENERAL' : tipos[0];
  llenar($('#f-tipo'), tipos.map(t => [t, TIPOS[t]]), S.tipo);
}
function refrescarCargos() {
  const cs = cargosDe(S.eleccion);
  if (!cs.includes(S.cargo)) S.cargo = ['Presidente', 'Intendente', 'Diputado Nacional'].find(c => cs.includes(c)) || cs[0];
  llenar($('#f-cargo'), cs.map(c => [c, c]), S.cargo);
}
function refrescarRef() {
  const as = aniosRef();
  if (!S.refManual || !as.includes(S.ref)) S.ref = [...as].reverse().find(a => a < S.anio) ?? as.at(-1) ?? null;
  llenar($('#f-ref'), as.length ? as.map(a => [a, a]) : [['', 'Sin datos']], S.ref ?? '');
}
function cambioFiltros() { reiniciarSim(); refrescarTipos(); refrescarCargos(); refrescarRef(); render(); }

// ---------------------------------------------------------------- territorio
const TERR = window.TERRITORIO || { dine: {}, nombres: {}, localidades: {}, circuitos: {}, aviso: '' };
const LOC_GEO = window.LOCALIDADES || { type: 'FeatureCollection', features: [] };
window.LOC_GEO = LOC_GEO;
let zoomFrame = null;

function reducirMovimiento() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
function slugDe(nombre) { return TERR.dine[nombre] || null; }
function nombreLoc(id) { return TERR.nombres[id] || id; }
function infoLoc(id) { return TERR.localidades[id] || { cobertura: 'sin voz', problemas: [], reclamos: [], ejes: [], nota: 'Sin ficha propia.' }; }
function coberturaTxt(c) { return { alta: 'Voz publicada', parcial: 'Voz parcial', 'sin voz': 'Sin voz publicada' }[c] || 'Sin voz publicada'; }

function circuitos2025() {
  return (D.geo2025?.features || []).map(f => f.properties.circ);
}
function composicionDe(ci) {
  return (D.composicion[ci] || []).map(x => {
    const id = slugDe(x.localidad);
    return { ...x, id, nombre: id ? nombreLoc(id) : (x.corto || x.localidad) };
  });
}
function catalogoLocalidades() {
  const map = {};
  circuitos2025().forEach(ci => {
    (D.composicion[ci] || []).forEach(x => {
      const id = slugDe(x.localidad);
      if (!id) return;
      if (!map[id]) map[id] = { id, nombre: nombreLoc(id), ele: 0, partes: [] };
      map[id].ele += x.electores || 0;
      map[id].partes.push({ ci, pct: x.pct, ele: x.electores || 0, dine: x.localidad });
    });
  });
  Object.keys(TERR.nombres).forEach(id => {
    if (!map[id]) map[id] = { id, nombre: nombreLoc(id), ele: 0, partes: [] };
  });
  return map;
}
function circuitoDominante(id) {
  const partes = catalogoLocalidades()[id]?.partes || [];
  if (!partes.length) return null;
  return ciDelAnio([...partes].sort((a, b) => b.ele - a.ele)[0].ci);
}
// La composición es de 2025. Antes de ese año, 388A, 388B y 388C eran un solo circuito: el 388.
const ciDelAnio = ci => S.anio < 2025 && SIN_SERIE.has(ci) ? '388' : ci;
// Los límites del año elegido o, si el circuito no existía ese año, los otros.
function geoCirc(id) {
  const g = geoActual();
  return g.features.some(f => f.properties.circ === id) ? g : g === D.geo ? D.geo2025 : D.geo;
}
function featureDe(tipo, id) {
  if (tipo === 'localidad') return LOC_GEO.features.find(f => f.properties.id === id) || null;
  return geoCirc(id).features.find(f => f.properties.circ === id) || null;
}

function zoomPoligono(path) {
  return new Promise(resolve => {
    if (zoomFrame) { cancelAnimationFrame(zoomFrame); zoomFrame = null; }
    const done = () => { $('#mapa')?.classList.remove('zooming'); resolve(); };
    const svg = path?.ownerSVGElement;
    if (!svg || reducirMovimiento() || document.hidden) { done(); return; }
    let bb;
    try { bb = path.getBBox(); } catch (e) { done(); return; }
    if (!bb.width || !bb.height) { done(); return; }
    const aspect = 600 / 520;
    let w = bb.width * 1.4, h = bb.height * 1.4;
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    const dest = { x: bb.x + bb.width / 2 - w / 2, y: bb.y + bb.height / 2 - h / 2, w, h };
    const vb = svg.viewBox.baseVal;
    const from = { x: vb.x, y: vb.y, w: vb.width || 600, h: vb.height || 520 };
    const t0 = performance.now();
    svg.parentElement.classList.add('zooming');
    path.classList.add('entra');
    const tope = setTimeout(() => { if (zoomFrame) { cancelAnimationFrame(zoomFrame); zoomFrame = null; done(); } }, 500);
    const tick = now => {
      const t = Math.min(1, (now - t0) / 420);
      const e = 1 - (1 - t) ** 3;
      svg.setAttribute('viewBox', [from.x, from.y, from.w, from.h].map((n, i) => {
        const d = [dest.x, dest.y, dest.w, dest.h][i];
        return (n + (d - n) * e).toFixed(2);
      }).join(' '));
      if (t < 1) zoomFrame = requestAnimationFrame(tick);
      else { clearTimeout(tope); zoomFrame = null; done(); }
    };
    zoomFrame = requestAnimationFrame(tick);
  });
}
function irA(hash, path) {
  const esperar = reducirMovimiento() || document.hidden ? 0 : 380;
  if (window.MapaObs) window.MapaObs.acercar(decodeURIComponent(hash.split('/').slice(1).join('/')));
  else zoomPoligono(path);
  setTimeout(() => {
    if (location.hash.slice(1) !== hash) history.pushState({ obs: 1 }, '', '#' + hash);
    aplicarRuta();
  }, esperar);
}
function abrirCircuito(ci) {
  irA('circuito/' + encodeURIComponent(ci), document.querySelector(`#mapa .circ[data-ci="${CSS.escape(ci)}"]`));
}
function abrirLocalidad(id) {
  irA('localidad/' + encodeURIComponent(id), document.querySelector(`#mapa .loc[data-id="${CSS.escape(id)}"]`));
}
function volverMapa() {
  const capa = S.territorio?.tipo === 'localidad' ? 'localidades' : 'circuitos';
  S.capa = capa;
  sincronizarCapa();
  if (history.state && history.state.obs) history.back();
  else {
    history.pushState(null, '', '#mapa');
    aplicarRuta();
  }
}
function sincronizarCapa() {
  // Por localidad no hay Censo calculado: esa vista lo apaga.
  if (S.capa === 'localidades') S.censo = null;
  controlesCenso();
  $('#f-capa')?.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.capa === S.capa)));
}

function patronSd() {
  const p = el('pattern', { id: 'sd', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  p.appendChild(el('rect', { width: 6, height: 6, fill: '#e6ecef' }));
  p.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#c0ced4', 'stroke-width': 2 }));
  return el('defs', {}, p);
}
function rangoColor(ids, porCirc, porRef) {
  if (S.colorPor !== 'res') {
    const vals = ids.map(ci => porCirc[ci]?.[S.colorPor]).filter(v => v != null);
    return { esc: escalaColor(vals.length ? vals : [0], color('navy')), maxAbs: 1 };
  }
  if (S.modo === 'var') {
    const difs = ids.map(ci => (porCirc[ci] && porRef[ci] && !SIN_SERIE.has(ci))
      ? (porCirc[ci].sp[S.espacio] || 0) - (porRef[ci].sp[S.espacio] || 0) : null).filter(v => v != null);
    return { esc: null, maxAbs: Math.max(...difs.map(Math.abs), 1) };
  }
  const vals = ids.map(ci => porCirc[ci]?.sp[S.espacio] || 0);
  return { esc: escalaColor(vals.length ? vals : [0], color(S.espacio)), maxAbs: 1 };
}
function colorDeCircuito(ci, porCirc, porRef, rango) {
  if (!ci || !porCirc[ci]) return { fill: 'url(#sd)', op: 1 };
  if (S.colorPor !== 'res') {
    const v = porCirc[ci][S.colorPor];
    return v == null ? { fill: 'url(#sd)', op: 1 } : rango.esc(v);
  }
  if (S.modo === 'ganador') {
    const orden = Object.entries(porCirc[ci].sp).sort((a, b) => b[1] - a[1]);
    const margen = orden[0][1] - (orden[1]?.[1] || 0);
    return { fill: color(orden[0][0]), op: 0.45 + 0.55 * Math.min(margen / 25, 1) };
  }
  if (S.modo === 'var') {
    if (!porRef[ci] || SIN_SERIE.has(ci)) return { fill: 'url(#sd)', op: 1 };
    const dif = (porCirc[ci].sp[S.espacio] || 0) - (porRef[ci].sp[S.espacio] || 0);
    return { fill: dif >= 0 ? color('pos') : color('neg'), op: 0.2 + 0.8 * Math.abs(dif) / rango.maxAbs };
  }
  return rango.esc(porCirc[ci].sp[S.espacio] || 0);
}
function leyendaActual(ids, porCirc, porRef, rango) {
  if (S.colorPor !== 'res') {
    const ind = S.colorPor;
    const vals = ids.map(ci => porCirc[ci]?.[ind]).filter(v => v != null);
    const min = Math.min(...vals), max = Math.max(...vals);
    return {
      items: [[rango.esc(min), `menor — ${fmt(min)} %`], [rango.esc((min + max) / 2), `medio`], [rango.esc(max), `mayor — ${fmt(max)} %`]],
      nota: `${ind === 'part' ? 'Participación' : 'Voto en blanco'} del circuito dominante. Más oscuro, más alto.`,
    };
  }
  if (S.modo === 'ganador') {
    const ganadores = [...new Set(ids.map(ci => porCirc[ci] && ganadorDe(porCirc[ci].sp)[0]).filter(Boolean))];
    return { items: ganadores.map(k => [{ fill: color(k), op: 1 }, NOM[k] || k]), nota: 'Color del circuito donde la localidad tiene más electores. No es un resultado de la localidad.' };
  }
  if (S.modo === 'var') {
    return { items: [[{ fill: color('neg'), op: 1 }, `${NOM[S.espacio]} cayó`], [{ fill: color('pos'), op: 1 }, `${NOM[S.espacio]} creció`]], nota: 'Variación del circuito dominante, no de la localidad.' };
  }
  return { items: [], nota: `${NOM[S.espacio]} en el circuito donde la localidad tiene más electores. La intensidad no es un voto de la localidad.` };
}

function pintarMapaLocalidades() {
  const cont = $('#mapa'); cont.innerHTML = '';
  const { porCirc, porRef } = datosMapa();
  const W = 600, H = 520;
  const marco = proyectar([geoActual(), LOC_GEO, D.limite].filter(Boolean), W, H);
  const ids = [...new Set(circuitos2025().map(ciDelAnio))].filter(ci => porCirc[ci]);
  const rango = rangoColor(ids.length ? ids : circuitos, porCirc, porRef);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Mapa de localidades de General San Martín' });
  svg.appendChild(patronSd());
  const cat = catalogoLocalidades();
  LOC_GEO.features.forEach(f => {
    const id = f.properties.id;
    const dom = circuitoDominante(id);
    const { fill, op } = colorDeCircuito(dom, porCirc, porRef, rango);
    const nombre = f.properties.nombre || nombreLoc(id);
    const p = el('path', { d: aPath(f.geometry, marco), fill, 'fill-opacity': op, class: 'loc', tabindex: '0',
      role: 'button', 'data-id': id, 'aria-label': nombre });
    p.addEventListener('mouseenter', () => { S.hover = id; aplicarResaltado(); });
    p.addEventListener('mouseleave', () => { S.hover = null; aplicarResaltado(); });
    p.addEventListener('focus', () => { S.hover = id; aplicarResaltado(); });
    p.addEventListener('blur', () => { S.hover = null; aplicarResaltado(); });
    p.addEventListener('click', () => abrirLocalidad(id));
    p.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirLocalidad(id); } });
    svg.appendChild(p);
  });
  if ($('#capa-limite').checked && D.limite?.features?.length) {
    D.limite.features.forEach(f => svg.appendChild(el('path', { d: aPath(f.geometry, marco), class: 'limite' })));
  }
  LOC_GEO.features.forEach(f => {
    const c = centroide(f.geometry, marco);
    const corto = (f.properties.corto || '').split(' ').slice(0, 2).join(' ');
    if (corto) svg.appendChild(el('text', { x: c[0], y: c[1], 'text-anchor': 'middle', class: 'loc-label', text: corto }));
  });
  cont.appendChild(svg);
  const ley = leyendaActual(ids, porCirc, porRef, rango);
  const lg = $('#mapa-leyenda'); lg.innerHTML = '';
  if (S.modo === 'pct' && S.colorPor === 'res') {
    const vals = ids.map(ci => porCirc[ci]?.sp[S.espacio] || 0);
    const min = Math.min(...vals), max = Math.max(...vals);
    ley.items = [[rango.esc(min), `menor — ${fmt(min)} %`], [rango.esc(max), `mayor — ${fmt(max)} %`]];
  }
  ley.items.forEach(([{ fill, op }, t]) => {
    const sw = el('i', { class: 'sw' });
    if (String(fill).startsWith('url')) sw.style.background = 'repeating-linear-gradient(45deg,#e6ecef 0 3px,#c0ced4 3px 5px)';
    else { sw.style.background = fill; sw.style.opacity = op; }
    lg.appendChild(el('span', {}, sw, t));
  });
  const sinPoligono = Object.values(cat).filter(x => x.ele && !LOC_GEO.features.some(f => f.properties.id === x.id));
  $('#mapa-nota').textContent = `${ley.nota} Entidades censales INDEC 2022. Villa Ballester es un solo polígono para el noreste y el noroeste.` +
    (sinPoligono.length ? ` Sin polígono: ${sinPoligono.map(x => x.nombre).join(', ')}.` : '');
  aplicarResaltado();
}


function pintarRankingLocalidades() {
  const t = $('#ranking'); t.innerHTML = '';
  const filas = Object.values(catalogoLocalidades()).sort((a, b) => b.ele - a.ele || a.nombre.localeCompare(b.nombre, 'es'));
  const hr = el('tr');
  ['Localidad', 'Electores 2025', 'Circuitos', 'Reclamos'].forEach((txt, i) => {
    hr.appendChild(el('th', { class: 'izq', scope: 'col', text: txt }));
    if (i === 0) hr.lastChild.classList.add('izq');
  });
  t.appendChild(el('thead', {}, hr));
  const tb = el('tbody');
  filas.forEach(r => {
    const info = infoLoc(r.id);
    const tr = el('tr', { 'data-id': r.id, tabindex: '0' });
    tr.appendChild(el('td', { class: 'loc izq', text: r.nombre }));
    tr.appendChild(el('td', { text: r.ele ? fmtN(r.ele) : '—' }));
    tr.appendChild(el('td', { class: 'izq', text: r.partes.map(p => p.ci).join(', ') || '—' }));
    tr.appendChild(el('td', { class: 'izq' }, el('span', { class: 'badge ' + (info.cobertura === 'sin voz' ? 'sin' : info.cobertura === 'alta' ? 'baja' : 'media'), text: coberturaTxt(info.cobertura) })));
    const entrar = () => { S.hover = r.id; aplicarResaltado(); };
    const salir = () => { S.hover = null; aplicarResaltado(); };
    tr.addEventListener('mouseenter', entrar);
    tr.addEventListener('mouseleave', salir);
    tr.addEventListener('focus', entrar);
    tr.addEventListener('blur', salir);
    tr.addEventListener('click', () => abrirLocalidad(r.id));
    tr.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirLocalidad(r.id); } });
    tb.appendChild(tr);
  });
  t.appendChild(tb);
  $('#ranking-nota').textContent = 'Electores de los locales de votación 2025, sumados cuando una localidad aparece en más de un circuito. El clic abre la localidad. El color del mapa es el del circuito donde tiene más electores.';
  EXP.mapa = {
    nombre: 'localidades_2025',
    cols: ['localidad', 'electores', 'circuitos', 'cobertura'],
    filas: filas.map(r => [r.nombre, r.ele, r.partes.map(p => `${p.ci} ${p.pct}%`).join(' | '), infoLoc(r.id).cobertura]),
  };
}

function lista(items) {
  if (!items?.length) return el('p', { class: 'vacio', text: 'No hay un pliego publicado para atribuirle.' });
  return el('ul', {}, items.map(t => el('li', { text: t })));
}
function chipCobertura(c) {
  const clase = c === 'alta' ? 'alta' : c === 'parcial' ? 'parcial' : 'sin';
  return el('span', { class: 'chip ' + clase, text: coberturaTxt(c) });
}
function miniMapa(tipo, id) {
  const feat = featureDe(tipo, id);
  if (!feat) return el('p', { class: 'vacio', text: tipo === 'localidad'
    ? 'Esta localidad no tiene polígono en las entidades censales de INDEC.'
    : 'Este circuito no está en la cartografía del año elegido.' });
  const W = 360, H = 280;
  const base = tipo === 'localidad' ? LOC_GEO : geoCirc(id);
  const pr = proyectarCaja(bboxGeom(feat.geometry), W, H);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': tipo === 'localidad' ? nombreLoc(id) : 'Circuito ' + id });
  base.features.forEach(f => {
    const on = tipo === 'localidad' ? f.properties.id === id : f.properties.circ === id;
    svg.appendChild(el('path', { d: aPath(f.geometry, pr), fill: on ? '#0b5f7c' : '#d5e0e5', stroke: '#fff', 'stroke-width': on ? 2.2 : 0.8 }));
  });
  return svg;
}
function bloqueResultado(ci) {
  const f = filasActual().find(x => x.ci === ci);
  const caja = el('div');
  if (!f) {
    caja.appendChild(el('p', { class: 'vacio', text: `${etiqueta(S.eleccion)} · ${S.cargo}: este circuito no tiene datos.` }));
    if (S.anio < 2025 && votoCenso(ci)) {
      const b = el('button', { type: 'button', class: 'btn', style: 'margin-top:12px', text: 'Ver las elecciones de 2025' });
      b.addEventListener('click', () => { $('#f-anio').value = '2025'; $('#f-anio').dispatchEvent(new Event('change')); });
      caja.appendChild(b);
    }
    return caja;
  }
  const g = ganadorDe(f.sp);
  caja.appendChild(el('div', { class: 'ficha-grid' },
    el('div', { class: 'ficha-dato' }, el('div', { class: 'l', text: 'Ganador' }), el('div', { class: 'v', text: `${NOM[g[0]] || g[0]} ${fmt(g[1])} %` })),
    el('div', { class: 'ficha-dato' }, el('div', { class: 'l', text: 'Participación' }), el('div', { class: 'v', text: fmt(f.part) + ' %' })),
    el('div', { class: 'ficha-dato' }, el('div', { class: 'l', text: 'Blancos' }), el('div', { class: 'v', text: fmt(f.bl) + ' %' })),
    el('div', { class: 'ficha-dato' }, el('div', { class: 'l', text: 'Electores' }), el('div', { class: 'v', text: fmtN(padronDe(S.anio, ci) || f.ele) }))));
  const res = el('div', { class: 'bloque' }, el('h3', { text: 'Resultado por fuerza' }));
  Object.entries(f.sp).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
    const bar = el('div', { class: 'inline', style: 'justify-content:flex-start;min-width:0' });
    const b = el('span', { class: 'bar', style: 'max-width:none' }); const i = el('i');
    i.style.width = Math.min(100, v) + '%'; i.style.background = color(k); b.appendChild(i); bar.appendChild(b);
    res.appendChild(el('div', { class: 'fz' }, el('span', { class: 'n', text: NOM[k] || k }), bar, el('span', { class: 'p', text: fmt(v) + ' %' })));
  });
  caja.appendChild(res);
  caja.appendChild(el('p', { class: 'nota', text: `${etiqueta(S.eleccion)} · ${S.cargo}. Los filtros de arriba cambian este resultado.` }));
  return caja;
}
function linkLoc(id, texto) {
  const b = el('button', { type: 'button', class: 'loc-link', text: texto || nombreLoc(id) });
  b.addEventListener('click', () => abrirLocalidad(id));
  return b;
}
function linkCirc(ci) {
  const b = el('button', { type: 'button', class: 'circ-link', text: 'Circuito ' + ci });
  b.addEventListener('click', () => abrirCircuito(ci));
  return b;
}

function pintarPaginaCircuito(ci) {
  const cuerpo = $('#territorio-cuerpo'); cuerpo.innerHTML = '';
  const meta = TERR.circuitos[ci] || { perfil: compo(ci), sintesis: 'Sin síntesis propia.', ejes: [] };
  const head = el('div', { class: 'terr-head' },
    el('div', {},
      el('div', { class: 'terr-kicker', text: 'Circuito electoral' }),
      el('h2', { text: 'Circuito ' + ci }),
      el('p', { class: 'terr-perfil', text: meta.perfil })),
    el('span', { class: 'chip', text: etiqueta(S.eleccion) + ' · ' + S.cargo }));
  cuerpo.appendChild(head);
  const grid = el('div', { class: 'terr-grid' });
  grid.appendChild(el('div', { class: 'card' }, el('h2', { text: 'En el partido' }), el('div', { class: 'terr-mini' }, miniMapa('circuito', ci))));
  grid.appendChild(el('div', { class: 'card' }, el('h2', { text: 'Resultado del circuito' }), bloqueResultado(ci)));
  cuerpo.appendChild(grid);
  cuerpo.appendChild(perfilCenso(ci));

  const comp = el('div', { class: 'card bloque' },
    el('h3', { text: 'Localidades que lo componen' }),
    el('p', { class: 'nota', text: 'Peso de los locales de votación 2025, no de la superficie. Cada localidad abre su propia página de reclamos.' }));
  const tabla = el('table', { class: 'tabla comp-tabla' });
  tabla.appendChild(el('thead', {}, el('tr', {},
    el('th', { class: 'izq', text: 'Localidad' }), el('th', { text: '% del circuito' }), el('th', { text: 'Electores' }), el('th', { class: 'izq', text: 'Reclamos' }))));
  const tb = el('tbody');
  composicionDe(ci).forEach(x => {
    const info = x.id ? infoLoc(x.id) : null;
    tb.appendChild(el('tr', {},
      el('td', { class: 'izq' }, x.id ? linkLoc(x.id, x.nombre) : x.nombre),
      el('td', { text: fmt(x.pct, 1) + ' %' }),
      el('td', { text: fmtN(x.electores) }),
      el('td', { class: 'izq', text: info ? coberturaTxt(info.cobertura) : '—' })));
  });
  tabla.appendChild(tb);
  comp.appendChild(el('div', { class: 'tabla-wrap' }, tabla));
  cuerpo.appendChild(comp);

  const recl = el('div', { class: 'card bloque' }, el('h3', { text: 'Problemas y reclamos, por localidad' }));
  composicionDe(ci).forEach(x => {
    if (!x.id) return;
    const info = infoLoc(x.id);
    const sec = el('div', { class: 'bloque' },
      el('h3', {}, linkLoc(x.id, x.nombre), ' · ' + fmt(x.pct, 1) + ' %'));
    if (info.problemas?.length) sec.appendChild(lista(info.problemas.slice(0, 3)));
    else sec.appendChild(el('p', { class: 'vacio', text: info.nota || 'Sin voz publicada. No se le asigna el reclamo de otra localidad del mismo circuito.' }));
    recl.appendChild(sec);
  });
  cuerpo.appendChild(recl);

  cuerpo.appendChild(el('div', { class: 'card bloque' },
    el('h3', { text: 'Lectura para 2027' }),
    el('p', { text: meta.sintesis }),
    lista(meta.ejes),
    el('div', { class: 'aviso-caja', text: TERR.aviso })));
}

function pintarPaginaLocalidad(id) {
  const cuerpo = $('#territorio-cuerpo'); cuerpo.innerHTML = '';
  const info = infoLoc(id);
  const m = catalogoLocalidades()[id] || { id, nombre: nombreLoc(id), ele: 0, partes: [] };
  const head = el('div', { class: 'terr-head' },
    el('div', {},
      el('div', { class: 'terr-kicker', text: 'Localidad' }),
      el('h2', { text: m.nombre }),
      el('p', { class: 'terr-perfil', text: info.perfil || '' })),
    chipCobertura(info.cobertura));
  cuerpo.appendChild(head);
  const grid = el('div', { class: 'terr-grid' });
  grid.appendChild(el('div', { class: 'card' }, el('h2', { text: 'En el partido' }), el('div', { class: 'terr-mini' }, miniMapa('localidad', id))));
  const ctx = el('div', { class: 'card' },
    el('h2', { text: 'Circuitos donde vota' }),
    el('p', { class: 'nota', text: 'El escrutinio es del circuito entero. Estos porcentajes de fuerzas no son el voto de la localidad.' }));
  if (!m.partes.length) ctx.appendChild(el('p', { class: 'vacio', text: 'No tiene electores en la composición DINE 2025.' }));
  m.partes.forEach(p => {
    const cir = ciDelAnio(p.ci), f = filasActual().find(x => x.ci === cir);
    const g = f ? ganadorDe(f.sp) : [null, 0];
    const linea = el('p', {},
      linkCirc(p.ci),
      ` · ${fmt(p.pct, 1)} % de sus electores (${fmtN(p.ele)}). `);
    if (f) linea.append(`En ${etiqueta(S.eleccion)}, ${S.cargo}, ${cir === p.ci ? 'el circuito' : `el ${cir} (todavía sin dividir)`} lo gana ${NOM[g[0]] || g[0]} con ${fmt(g[1])} %, participación ${fmt(f.part)} %.`);
    ctx.appendChild(linea);
  });
  if (m.ele) ctx.appendChild(el('p', { class: 'nota', text: `Electores 2025 sumados en los locales de esta localidad: ${fmtN(m.ele)}.` }));
  grid.appendChild(ctx);
  cuerpo.appendChild(grid);

  if (info.nota) cuerpo.appendChild(el('div', { class: 'aviso-caja bloque', text: info.nota }));
  cuerpo.appendChild(el('div', { class: 'card bloque' }, el('h3', { text: 'Problemas que aparecen en la prensa' }), lista(info.problemas)));
  cuerpo.appendChild(el('div', { class: 'card bloque' }, el('h3', { text: 'Reclamos y hechos citados' }), lista(info.reclamos)));
  cuerpo.appendChild(el('div', { class: 'card bloque' },
    el('h3', { text: 'Lectura para 2027' }),
    lista(info.ejes),
    info.empo ? el('p', { class: 'nota', text: info.empo }) : null,
    el('div', { class: 'aviso-caja', text: TERR.aviso })));
}

function pintarTerritorio() {
  const v = S.territorio;
  if (!v) return;
  $('#territorio-aviso').textContent = TERR.aviso;
  $('#territorio-fuente').textContent = 'Reclamos: prensa, protestas y recorridas 2019–2026. Resultados: ' + (D.fuente || 'DINE') + '. Localidades: INDEC, entidades censales 2022.';
  if (v.tipo === 'circuito') pintarPaginaCircuito(v.id);
  else pintarPaginaLocalidad(v.id);
  document.title = v.tipo === 'circuito'
    ? `Circuito ${v.id} · Observatorio Electoral`
    : `${nombreLoc(v.id)} · Observatorio Electoral`;
}
function aplicarRuta() {
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  const m = h.match(/^(circuito|localidad)\/(.+)$/);
  const tablero = $('#vista-tablero');
  const vista = $('#vista-territorio');
  $('#mapa')?.classList.remove('zooming');
  if (!tablero || !vista) return;
  document.body.classList.toggle('en-territorio', !!m);
  if (m) {
    S.territorio = { tipo: m[1], id: m[2] };
    S.capa = m[1] === 'localidad' ? 'localidades' : 'circuitos';
    sincronizarCapa();
    tablero.hidden = true;
    tablero.setAttribute('aria-hidden', 'true');
    vista.hidden = false;
    vista.removeAttribute('aria-hidden');
    pintarTerritorio();
    pintarHero();
    requestAnimationFrame(() => scrollTo(0, 0));
    return;
  }
  const venia = S.territorio;
  S.territorio = null;
  tablero.hidden = false;
  tablero.removeAttribute('aria-hidden');
  vista.hidden = true;
  vista.setAttribute('aria-hidden', 'true');
  document.title = 'Observatorio Electoral · General San Martín';
  const tab = document.getElementById('t-' + (h && document.getElementById('t-' + h) ? h : 'mapa'));
  if (tab) activarTab(tab);
  if (venia) {
    render();
    window.MapaObs?.redimensionar();
  }
}

function initControles() {
  llenar($('#f-anio'), anios.map(a => [a, a]), S.anio);
  llenar($('#f-espacio'), ESPACIOS, S.espacio);
  refrescarTipos(); refrescarCargos(); refrescarRef();

  $('#f-anio').addEventListener('change', e => { S.anio = +e.target.value; S.refManual = false; cambioFiltros(); });
  $('#f-tipo').addEventListener('change', e => { S.tipo = e.target.value; cambioFiltros(); });
  $('#f-cargo').addEventListener('change', e => { S.cargo = e.target.value; cambioFiltros(); });
  $('#f-espacio').addEventListener('change', e => { S.espacio = e.target.value; reiniciarSim(); render(); });
  $('#f-ref').addEventListener('change', e => { S.ref = e.target.value ? +e.target.value : null; S.refManual = true; render(); });
  $('#f-color').addEventListener('change', e => { S.colorPor = e.target.value; contexto(); pintarMapa(); });
  $('#capa-limite').addEventListener('change', pintarMapa);
  $('#f-vista')?.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    S.vista3d = b.dataset.vista === '3d';
    $('#f-vista').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    window.MapaObs?.cambiarVista(S.vista3d);
  }));
  $('#f-vista')?.addEventListener('keydown', ev => {
    const bs = [...$('#f-vista').querySelectorAll('button')], i = bs.findIndex(b => (b.dataset.vista === '3d') === S.vista3d);
    const j = ev.key === 'ArrowRight' ? (i + 1) % bs.length : ev.key === 'ArrowLeft' ? (i - 1 + bs.length) % bs.length : -1;
    if (j >= 0) { ev.preventDefault(); bs[j].click(); bs[j].focus(); }
  });
  const btnCapas = $('#btn-capas'), menuCapas = $('#capas-menu');
  btnCapas?.addEventListener('click', () => {
    const abierto = btnCapas.getAttribute('aria-expanded') === 'true';
    btnCapas.setAttribute('aria-expanded', String(!abierto));
    menuCapas.hidden = abierto;
  });
  document.addEventListener('click', ev => {
    if (!btnCapas || btnCapas.contains(ev.target) || menuCapas.contains(ev.target)) return;
    btnCapas.setAttribute('aria-expanded', 'false');
    menuCapas.hidden = true;
  });
  $('#mapa-mas')?.addEventListener('click', () => window.MapaObs?.zoom(1));
  $('#mapa-menos')?.addEventListener('click', () => window.MapaObs?.zoom(-1));
  $('#mapa-reset')?.addEventListener('click', () => window.MapaObs?.resetear());
  $('#f-modo').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    S.modo = b.dataset.modo;
    if (S.colorPor !== 'res') { S.colorPor = 'res'; $('#f-color').value = 'res'; }
    contexto(); pintarMapa();
  }));
  $('#f-modo').addEventListener('keydown', ev => {
    const bs = [...$('#f-modo').querySelectorAll('button')], i = bs.findIndex(b => b.dataset.modo === S.modo);
    const j = ev.key === 'ArrowRight' ? (i + 1) % bs.length : ev.key === 'ArrowLeft' ? (i - 1 + bs.length) % bs.length : -1;
    if (j >= 0) { ev.preventDefault(); bs[j].click(); bs[j].focus(); }
  });

  llenar($('#c-desde'), eleccionesUnicas.map(k => [k, etiqueta(k)]), eleccionesUnicas.find(k => k === '2019|GENERAL') || eleccionesUnicas[0]);
  llenar($('#c-hasta'), eleccionesUnicas.map(k => [k, etiqueta(k)]), eleccionesUnicas.at(-1));
  llenar($('#c-cargo'), [...new Set(D.filas.map(f => f.c))].sort().map(c => [c, c]), 'Diputado Nacional');
  ['#c-desde', '#c-hasta', '#c-cargo'].forEach(s => $(s).addEventListener('change', pintarComp));

  llenar($('#corte-par'), PARES_CORTE.map(p => [p.id, `${p.local} vs. ${p.ref} (${p.anios.join(', ')})`]), PARES_CORTE[0].id);
  $('#corte-par').addEventListener('change', pintarCorte);
  $('#p-indicador').addEventListener('change', () => { pintarParticipacion(); pintarHero(); });
  const comp = aniosComparables();
  llenar($('#padron-desde'), comp.map(a => [a, a]), comp[0]);
  llenar($('#padron-hasta'), comp.map(a => [a, a]), comp.at(-1));
  ['#padron-desde', '#padron-hasta'].forEach(s => $(s).addEventListener('change', () => { pintarPadron(); pintarHero(); }));

  $('#ref-lim').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { refLim = +b.dataset.lim; pintarRef(); }));

  $('#sim-modo').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    $('#sim-modo').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    $('#sim-esc').hidden = b.dataset.simmodo !== 'esc';
    $('#sim-cla').hidden = b.dataset.simmodo !== 'cla';
    calcularEsc(); calcularSim();
    pintarHero();
  }));

  const dlg = $('#metodo');
  $('#btn-metodo').addEventListener('click', () => dlg.showModal());
  $('#metodo-cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });
  $('#btn-csv').addEventListener('click', exportarCSV);

  $('#f-capa').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    S.capa = b.dataset.capa;
    S.hover = null;
    S.ultimo = null;
    S.sel = null;
    sincronizarCapa();
    pintarMapa();
    pintarRanking();
    pintarFichaCorta();
    pintarPuntos();
  }));
  $('#f-capa').addEventListener('keydown', ev => {
    const bs = [...$('#f-capa').querySelectorAll('button')], i = bs.findIndex(b => b.dataset.capa === S.capa);
    const j = ev.key === 'ArrowRight' ? (i + 1) % bs.length : ev.key === 'ArrowLeft' ? (i - 1 + bs.length) % bs.length : -1;
    if (j >= 0) { ev.preventDefault(); bs[j].click(); bs[j].focus(); }
  });
  $('#btn-volver').addEventListener('click', volverMapa);
}

function activarTab(t) {
  document.querySelectorAll('.tab').forEach(x => { x.setAttribute('aria-selected', 'false'); x.tabIndex = -1; });
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('activo'));
  t.setAttribute('aria-selected', 'true'); t.tabIndex = 0;
  $('#' + t.getAttribute('aria-controls')).classList.add('activo');
  S.vista = t.id.slice(2);
  ocultarTip();
  pintarHero();
  pintarRef();
  if (S.vista === 'sim') { calcularEsc(); calcularSim(); }
  if (S.vista === 'mapa') { pintarSpark(); pintarPuntos(); pintarDispersion(); window.MapaObs?.redimensionar(); }
}
document.querySelectorAll('.tab').forEach(t => {
  t.addEventListener('click', () => { history.replaceState(null, '', '#' + t.id.slice(2)); aplicarRuta(); scrollTo(0, 0); });
  t.addEventListener('keydown', ev => {
    const tabs = [...document.querySelectorAll('.tab:not([hidden])')], i = tabs.indexOf(t);
    const j = ev.key === 'ArrowRight' ? (i + 1) % tabs.length : ev.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : -1;
    if (j >= 0) { ev.preventDefault(); tabs[j].focus(); tabs[j].click(); }
  });
});

document.querySelectorAll('#grupos button').forEach(b => b.addEventListener('click', () => {
  if (S.territorio || GRUPO[S.vista] !== b.dataset.g) { history.pushState(null, '', '#' + b.dataset.g); aplicarRuta(); scrollTo(0, 0); }
}));
$('#btn-ranking').addEventListener('click', () => $('#ranking-card').scrollIntoView({ behavior: reducirMovimiento() ? 'auto' : 'smooth' }));
let anchoPrevio = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === anchoPrevio || S.territorio) return;
  if (S.vista === 'sim') { anchoPrevio = innerWidth; calcularEsc(); calcularSim(); return; }
  if (GRUPO[S.vista] === 'serie') { anchoPrevio = innerWidth; pintarRef(); return; }
  if (S.vista !== 'mapa') return;
  anchoPrevio = innerWidth; pintarSpark(); pintarPuntos(); pintarDispersion(); window.MapaObs?.redimensionar();
});

function textos() {
  const locs = new Set();
  Object.values(D.composicion || {}).forEach(arr => arr.forEach(x => { if (x.pct > 0) locs.add(x.localidad); }));
  const elecs = (D.geo2025?.features || []).map(f => f.properties.circ).map(ci => ({ ci, n: D.electores[ci] || 0 })).filter(x => x.n > 0);
  const min = elecs.reduce((a, b) => b.n < a.n ? b : a, elecs[0]);
  const max = elecs.reduce((a, b) => b.n > a.n ? b : a, elecs[0]);
  $('#aviso-lectura').textContent = `La unidad es el circuito electoral, no la localidad. De 2011 a 2023 hay 11 circuitos; en 2025 pasan a 12, porque el 388 se parte en tres y el 383 deja de figurar. ${locs.size ? locs.size + ' localidades del padrón 2025 se reparten entre los circuitos, y varias conviven en el mismo. ' : ''}El área del mapa no es el peso electoral: en 2025 los circuitos van de ${fmtN(min.n)} a ${fmtN(max.n)} electores. La tabla de ranking muestra los electores de cada uno.`;
  if (min && max && min.ci !== max.ci) {
    $('#aviso-sim').textContent = `Movés cada circuito los puntos que quieras y el total del partido se recalcula ponderando por el padrón de cada uno. Con el padrón 2025, mover 5 puntos en ${compoCorta(max.ci)} (${fmtN(max.n)} electores) no pesa lo mismo que moverlos en ${compoCorta(min.ci)} (${fmtN(min.n)}). No es una predicción: es aritmética sobre un resultado pasado.`;
  }
  const as = [...new Set(D.filas.filter(f => f.e === 'GENERAL').map(f => f.a))];
  const sets = as.map(a => new Set(D.filas.filter(f => f.a === a && f.e === 'GENERAL').map(f => f.ci)));
  const estables = circuitos.filter(ci => sets.every(s => s.has(ci)));
  $('#nota-circuitos').innerHTML = `<strong>Los códigos de circuito no son idénticos en todo el período:</strong> ${estables.length} de ${circuitos.length} aparecen en todas las elecciones generales.`;
  $('#fuente').append('Fuente: ' + D.fuente + ' · ', el('a', { href: 'mapa.html', text: 'Mapa navegable' }));
}

// La barra de filtros cambia de alto al envolver; el contenido se corre lo justo.
function ajustarAlto() {
  document.documentElement.style.setProperty('--filtros', $('.filtros').offsetHeight + 'px');
}
addEventListener('resize', ajustarAlto);

initControles();
initCenso();
textos();
render();
ajustarAlto();
addEventListener('hashchange', aplicarRuta);
aplicarRuta();
