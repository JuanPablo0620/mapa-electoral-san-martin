'use strict';

(function () {
  // Sin la librería o sin WebGL no se define MapaObs, y app.js dibuja el mapa plano en SVG.
  const hayWebgl = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } };
  if (!window.maplibregl || !hayWebgl()) return;

  const SIN_DATO = '#cbd5da';
  const PAL_VAR = ['#b8452f', '#dd9d8c', '#e9edef', '#8cc3ab', '#0f7a55'];
  const CENTRO = [-58.5641, -34.5438];
  const PITCH_3D = 50;
  const BEARING_3D = -22;

  let map = null;
  let listo = false;
  let pendiente = false;
  let hoverId = null;
  let vistaAplicada = null;
  let etiquetas = [];
  let rutas = [];
  let escena = [];
  let idsActuales = [];
  let camaraLista = false;

  const $ = s => document.querySelector(s);
  const S = () => window.S;
  const D = () => window.DATOS;
  const reducir = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dur = ms => reducir() ? 0 : ms;

  function hexRgb(h) {
    const n = h.replace('#', '');
    return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
  }
  function rgbHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  }
  function mezclar(a, b, t) {
    const A = hexRgb(a), B = hexRgb(b);
    return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  function paletaFuerza(espacio) {
    const base = getComputedStyle(document.documentElement).getPropertyValue('--' + espacio).trim() || '#0b5f7c';
    return [mezclar('#ffffff', base, 0.24), mezclar('#ffffff', base, 0.46), mezclar('#ffffff', base, 0.7), base, mezclar(base, '#042f42', 0.45)];
  }
  function colorFuerza(k) {
    return getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim() || '#7b8d97';
  }

  function bboxDe(geo) {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    const rec = c => {
      if (typeof c[0] === 'number') {
        x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]);
        y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]);
      } else c.forEach(rec);
    };
    (geo.features || [geo]).forEach(f => rec((f.geometry || f).coordinates || f.coordinates));
    return [[x0, y0], [x1, y1]];
  }
  // Anillo exterior más grande (sin huecos) y su centro de área: ahí va la etiqueta.
  function centroArea(geom) {
    const anillos = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map(p => p[0]);
    let mejor = 0, c = [0, 0];
    anillos.forEach(r => {
      const [ox, oy] = r[0];
      let a = 0, x = 0, y = 0;
      r.forEach((p, i) => {
        const q = r[(i + 1) % r.length], x0 = p[0] - ox, y0 = p[1] - oy, x1 = q[0] - ox, y1 = q[1] - oy, k = x0 * y1 - x1 * y0;
        a += k; x += (x0 + x1) * k; y += (y0 + y1) * k;
      });
      if (Math.abs(a) > mejor) { mejor = Math.abs(a); c = [ox + x / 3 / a, oy + y / 3 / a]; }
    });
    return c;
  }
  // El borde de cada bloque, como una cinta fina que se apoya sobre su techo.
  function cinta(geom, metros) {
    const g = metros / 2 / 111320, kx = Math.cos(CENTRO[1] * Math.PI / 180), polis = [];
    (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates).forEach(pol => pol.forEach(r => {
      for (let i = 0; i < r.length - 1; i++) {
        const [ax, ay] = r[i], [bx, by] = r[i + 1], dx = (bx - ax) * kx, dy = by - ay, l = Math.hypot(dx, dy);
        if (!l) continue;
        const ux = dx / l * g, uy = dy / l * g, nx = -uy, ny = ux;
        const p = (x, y, s, t) => [x + (ux * s + nx * t) / kx, y + uy * s + ny * t];
        const q = [p(ax, ay, -1, 1), p(ax, ay, -1, -1), p(bx, by, 1, -1), p(bx, by, 1, 1)];
        polis.push([[...q, q[0]]]);
      }
    }));
    return { type: 'MultiPolygon', coordinates: polis };
  }

  function estiloBase() {
    return {
      version: 8,
      name: 'relieve-san-martin',
      sources: {},
      layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': 'rgba(0,0,0,0)' } }],
    };
  }

  // Qué manda en el tamaño del bloque: electores o, con el Censo, población.
  function electoresUnidad(id) {
    const s = S();
    if (s.censo) return censoDe(id)?.poblacion || 0;
    if (s.capa === 'localidades') return catalogoLocalidades()[id]?.ele || 0;
    return padronDe(s.anio, id);
  }

  function valorUnidad(id, porCirc, porRef) {
    const s = S();
    if (s.censo) return { ci: id, valor: censoDe(id)?.[s.censo] ?? null, ganador: null, dif: null };
    const ci = s.capa === 'localidades' ? circuitoDominante(id) : id;
    if (!ci || !porCirc[ci]) return { ci, valor: null, ganador: null, dif: null };
    const f = porCirc[ci];
    const ref = porRef[ci];
    const dif = ref && !SIN_SERIE.has(ci) ? (f.sp[s.espacio] || 0) - (ref.sp[s.espacio] || 0) : null;
    if (s.colorPor !== 'res') return { ci, valor: f[s.colorPor] ?? null, ganador: ganadorDe(f.sp)[0], dif, fila: f };
    if (s.modo === 'ganador') return { ci, valor: ganadorDe(f.sp)[1], ganador: ganadorDe(f.sp)[0], dif, fila: f };
    if (s.modo === 'var') return { ci, valor: dif, ganador: ganadorDe(f.sp)[0], dif, fila: f };
    return { ci, valor: f.sp[s.espacio] || 0, ganador: ganadorDe(f.sp)[0], dif, fila: f };
  }

  function cortesDe(vals) {
    const xs = vals.filter(v => v != null && !Number.isNaN(v));
    if (!xs.length) return { min: 0, max: 0, cortes: [0, 0, 0, 0, 0, 0] };
    const min = Math.min(...xs), max = Math.max(...xs);
    const span = max - min || 1;
    return { min, max, cortes: [0, 1, 2, 3, 4, 5].map(i => min + span * i / 5) };
  }
  function colorCorte(v, corte, pal) {
    if (v == null || Number.isNaN(v)) return SIN_DATO;
    if (corte.max === corte.min) return pal[2];
    const t = (v - corte.min) / (corte.max - corte.min);
    return pal[Math.min(4, Math.max(0, Math.floor(t * 5 - 1e-9)))];
  }
  function etiquetaCorte(a, b, suf) {
    return `${fmt(a)}${suf} – ${fmt(b)}${suf}`;
  }

  function alturaDe(ele, maxEle) {
    if (!ele || !S().vista3d) return 0;
    return Math.round(60 + 1240 * (ele / (maxEle || 1)));
  }

  function coleccionUnidades() {
    const s = S();
    const { porCirc, porRef } = datosMapa();
    const feats = [];
    const valores = [];
    const electores = [];
    if (s.capa === 'localidades') {
      (window.LOC_GEO?.features || []).forEach(f => {
        const id = f.properties.id;
        const info = valorUnidad(id, porCirc, porRef);
        const ele = electoresUnidad(id);
        electores.push(ele);
        if (info.valor != null) valores.push(info.valor);
        feats.push({
          type: 'Feature',
          properties: {
            id, fid: feats.length + 1, nombre: f.properties.nombre || nombreLoc(id),
            valor: info.valor, ganador: info.ganador, dif: info.dif,
            ele, circ: info.ci || '',
          },
          geometry: f.geometry,
        });
      });
    } else {
      geoMapa().features.forEach(f => {
        const id = f.properties.circ;
        const info = valorUnidad(id, porCirc, porRef);
        const ele = electoresUnidad(id);
        electores.push(ele);
        if (info.valor != null) valores.push(info.valor);
        feats.push({
          type: 'Feature',
          properties: {
            id, fid: feats.length + 1, nombre: 'Circuito ' + id,
            valor: info.valor, ganador: info.ganador, dif: info.dif,
            ele, circ: id,
          },
          geometry: f.geometry,
        });
      });
    }

    const sModo = S();
    let pal = sModo.censo ? PAL_CENSO : paletaFuerza(sModo.espacio);
    let corte = cortesDe(valores);
    if (!sModo.censo && sModo.colorPor === 'res' && sModo.modo === 'var') {
      const maxAbs = Math.max(...valores.map(Math.abs), 1);
      corte = { min: -maxAbs, max: maxAbs, cortes: [-maxAbs, -maxAbs / 2, -maxAbs / 5, maxAbs / 5, maxAbs / 2, maxAbs] };
      pal = PAL_VAR;
    }
    const positivos = electores.filter(n => n > 0);
    const maxEle = Math.max(...electores, 1);
    const minEle = positivos.length ? Math.min(...positivos) : 0;
    feats.forEach(f => {
      let color = SIN_DATO;
      if (!sModo.censo && sModo.colorPor === 'res' && sModo.modo === 'ganador') {
        color = f.properties.ganador ? colorFuerza(f.properties.ganador) : SIN_DATO;
      } else if (f.properties.valor != null) {
        color = colorCorte(f.properties.valor, corte, pal);
      }
      f.properties.color = color;
      f.properties.claro = mezclar(color, '#ffffff', 0.35);
      f.properties.altura = alturaDe(f.properties.ele, maxEle);
    });
    idsActuales = feats.map(f => ({ id: String(f.properties.id), fid: f.properties.fid }));
    return { fc: { type: 'FeatureCollection', features: feats }, corte, pal, maxEle, minEle, valores };
  }

  function pintarLeyenda(pack) {
    const lg = $('#mapa-leyenda');
    if (!lg) return;
    const s = S();
    lg.innerHTML = '';
    const nodo = (cls, padre) => { const d = document.createElement('div'); d.className = cls; (padre || lg).appendChild(d); return d; };
    const item = (color, txt) => {
      const d = nodo('item'), sw = document.createElement('i');
      sw.className = 'sw'; sw.style.background = color;
      d.append(sw, txt);
    };
    if (!s.censo && s.colorPor === 'res' && s.modo === 'ganador') {
      [...new Set(pack.fc.features.map(f => f.properties.ganador).filter(Boolean))].forEach(k => item(colorFuerza(k), NOM[k] || k));
    } else if (pack.valores.length) {
      const esVar = !s.censo && s.modo === 'var' && s.colorPor === 'res', suf = esVar ? ' pts' : ' %';
      const num = v => s.censo ? txtCenso(s.censo, v) : (esVar ? signo(v) : fmt(v)) + suf;
      const e = nodo('escala'), barra = document.createElement('div'), nums = document.createElement('span');
      pack.pal.forEach((c, i) => {
        const sw = document.createElement('i');
        sw.style.background = c;
        sw.title = s.censo ? `${num(pack.corte.cortes[i])} – ${num(pack.corte.cortes[i + 1])}` : etiquetaCorte(pack.corte.cortes[i], pack.corte.cortes[i + 1], suf);
        barra.appendChild(sw);
      });
      [pack.corte.min, pack.corte.max].forEach(v => {
        const b = document.createElement('small');
        b.style.fontSize = '13px';
        b.textContent = num(v);
        nums.appendChild(b);
      });
      e.append(barra, nums);
    }
    if (pack.fc.features.some(f => f.properties.color === SIN_DATO)) item(SIN_DATO, 'Sin dato');
    if (s.vista3d) nodo('item').textContent = s.censo ? 'Más alto, más población' : `Más alto, más electores (${s.capa === 'localidades' ? 'padrón 2025' : 'padrón ' + s.anio})`;
  }

  const AYUDA = () => S().vista3d ? 'Clic derecho y arrastrar para girar' : '';
  function notaMapa() {
    const s = S();
    const nota = $('#mapa-nota');
    const ayuda = $('#mapa-ayuda');
    if (s.censo) {
      nota.textContent = notaCenso();
      if (ayuda) ayuda.textContent = AYUDA();
      return;
    }
    if (s.capa === 'localidades') {
      const cat = catalogoLocalidades();
      const sinPoligono = Object.values(cat).filter(x => x.ele && !(window.LOC_GEO?.features || []).some(f => f.properties.id === x.id));
      nota.textContent = 'El color sale del circuito donde la localidad tiene más electores. Villa Ballester es un solo polígono.' +
        (sinPoligono.length ? ` Sin polígono: ${sinPoligono.map(x => x.nombre).join(', ')}.` : '');
      if (ayuda) ayuda.textContent = AYUDA();
    } else {
      const que = s.colorPor === 'part' ? 'Participación' : s.colorPor === 'bl' ? 'Voto en blanco'
        : s.modo === 'ganador' ? 'Fuerza más votada' : s.modo === 'var' ? `${NOM[s.espacio]}, cambio contra ${s.ref || 'la referencia'}` : 'Porcentaje de ' + NOM[s.espacio];
      nota.textContent = `${que}. Tocá un circuito para abrirlo. Límites ${s.anio >= 2025 ? '2025' : '2021'}.`;
      if (ayuda) ayuda.textContent = AYUDA();
    }
  }

  function asegurarCapas() {
    if (map.getSource('unidades')) return;
    const vacia = { type: 'FeatureCollection', features: [] };
    map.addSource('limite', { type: 'geojson', data: D().limite });
    map.addSource('corredores', { type: 'geojson', data: window.CORREDORES || vacia });
    map.addSource('unidades', { type: 'geojson', data: vacia, promoteId: 'fid' });
    map.addSource('bordes', { type: 'geojson', data: vacia, promoteId: 'fid', tolerance: 0 });
    const activo = ['boolean', ['feature-state', 'hover'], false];

    map.addLayer({ id: 'corredores-base', type: 'line', source: 'corredores', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 5 } });
    map.addLayer({ id: 'corredores', type: 'line', source: 'corredores', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#b3c4cc', 'line-width': 2 } });
    // Sombra apoyada en el piso.
    map.addLayer({ id: 'sombra-partido', type: 'line', source: 'limite',
      paint: { 'line-color': '#042f42', 'line-width': 22, 'line-blur': 22, 'line-opacity': 0.3, 'line-translate': [6, 10] } });
    map.addLayer({ id: 'unidades-fill', type: 'fill', source: 'unidades', layout: { visibility: 'none' },
      paint: { 'fill-color': ['case', activo, ['get', 'claro'], ['get', 'color']] } });
    map.addLayer({ id: 'unidades-linea', type: 'line', source: 'unidades', layout: { visibility: 'none', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 2 } });
    map.addLayer({ id: 'limite-partido', type: 'line', source: 'limite', layout: { 'line-join': 'round' },
      paint: { 'line-color': '#05384d', 'line-width': 2 } });
    map.addLayer({ id: 'unidades-3d', type: 'fill-extrusion', source: 'unidades',
      paint: { 'fill-extrusion-color': ['case', activo, ['get', 'claro'], ['get', 'color']],
        'fill-extrusion-height': ['get', 'altura'], 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true } });
    map.addLayer({ id: 'bordes-3d', type: 'fill-extrusion', source: 'bordes',
      paint: { 'fill-extrusion-color': '#ffffff', 'fill-extrusion-base': ['get', 'altura'],
        'fill-extrusion-height': ['+', ['get', 'altura'], 8], 'fill-extrusion-vertical-gradient': false } });
  }

  // ---------------------------------------------------------------- etiquetas
  // MapLibre apoya los marcadores en el piso; se corren hasta el techo del bloque.
  function pxPorMetro() {
    return 512 * 2 ** map.getZoom() / (40075016.7 * Math.cos(map.getCenter().lat * Math.PI / 180));
  }
  function alto(px) { return px * pxPorMetro() * Math.sin(map.getPitch() * Math.PI / 180); }
  function marca(cls, texto, lngLat) {
    const caja = document.createElement('div'), e = document.createElement('div');
    e.className = cls; e.textContent = texto;
    caja.style.pointerEvents = 'none';
    caja.setAttribute('aria-hidden', 'true');
    caja.appendChild(e);
    return { e, m: new maplibregl.Marker({ element: caja }).setLngLat(lngLat).addTo(map) };
  }
  function pintarEtiquetas(fc) {
    etiquetas.forEach(x => x.m.remove());
    etiquetas = fc.features.map(f => {
      const loc = S().capa === 'localidades', p = f.properties;
      const txt = loc ? p.nombre.replace(/General |Coronel |Alejandro María de |José Tomás |Eugenio |Juan Martín de |Presidente |del Libertador General /g, '') : p.id;
      return { id: String(p.id), ele: p.ele, altura: p.altura, ...marca('etq', txt, centroArea(f.geometry)) };
    }).sort((a, b) => b.ele - a.ele);
    ubicarEtiquetas();
  }
  function ubicarEtiquetas() {
    const usadas = [];
    const orden = [...etiquetas].sort((a, b) => (b.id === hoverId) - (a.id === hoverId));
    orden.forEach(x => {
      const dy = -alto(x.altura);
      x.m.setOffset([0, dy]);
      const p = map.project(x.m.getLngLat()), w = x.e.offsetWidth / 2 + 2, h = x.e.offsetHeight / 2 + 2;
      const r = [p.x - w, p.y + dy - h, p.x + w, p.y + dy + h];
      const choca = usadas.some(u => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]);
      x.e.style.opacity = choca ? 0 : 1;
      x.e.classList.toggle('on', x.id === hoverId);
      if (!choca) usadas.push(r);
    });
  }
  // Cada nombre va en un tramo a la vista que no quede detrás de un bloque.
  function ubicarRutas() {
    const w = map.getCanvas().clientWidth, h = map.getCanvas().clientHeight, puestas = [];
    const capas = [S().vista3d ? 'unidades-3d' : 'unidades-fill'];
    rutas.forEach(r => {
      const a = r.e.offsetWidth / 2 + 8;
      const libre = r.medios.filter(q => {
        const p = map.project(q);
        return p.x > a && p.x < w - a - 60 && p.y > 40 && p.y < h - 40
          && !puestas.some(u => Math.abs(u.x - p.x) < 130 && Math.abs(u.y - p.y) < 24)
          && !map.queryRenderedFeatures([[p.x - a, p.y - 10], [p.x + a, p.y + 10]], { layers: capas }).length;
      });
      r.e.style.opacity = libre.length ? 1 : 0;
      if (!libre.length) return;
      const q = libre[Math.floor(libre.length / 2)];
      r.m.setLngLat(q);
      puestas.push(map.project(q));
    });
  }
  function pintarRutas() {
    const largas = {};
    (window.CORREDORES?.features || []).forEach(f => {
      const c = f.geometry.coordinates, l = c.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - c[i][0], p[1] - c[i][1]), 0);
      if (!largas[f.properties.nombre] || largas[f.properties.nombre].l < l) largas[f.properties.nombre] = { l, c };
    });
    rutas = Object.entries(largas).map(([n, { c }]) => {
      const medios = [];
      c.slice(1).forEach((p, i) => [0.25, 0.5, 0.75].forEach(t => medios.push([c[i][0] + (p[0] - c[i][0]) * t, c[i][1] + (p[1] - c[i][1]) * t])));
      return { medios, ...marca('etq-ruta', n, medios[0]) };
    });
  }

  function aplicarVista() {
    if (!map) return;
    const tres = !!S().vista3d;
    vistaAplicada = tres;
    if (map.getLayer('unidades-3d')) {
      map.setLayoutProperty('unidades-3d', 'visibility', tres ? 'visible' : 'none');
      map.setLayoutProperty('bordes-3d', 'visibility', tres ? 'visible' : 'none');
      ['unidades-fill', 'unidades-linea'].forEach(id => map.setLayoutProperty(id, 'visibility', tres ? 'none' : 'visible'));
    }
    notaMapa();
  }

  function setHover(id) {
    if (!map || !map.getSource('unidades')) return;
    const fidDe = clave => idsActuales.find(x => x.id === String(clave))?.fid ?? null;
    if (hoverId && hoverId !== id) {
      const prev = fidDe(hoverId);
      if (prev != null) {
        try { map.setFeatureState({ source: 'unidades', id: prev }, { hover: false }); } catch (e) { /* capa nueva */ }
      }
    }
    hoverId = id || null;
    if (hoverId) {
      const fid = fidDe(hoverId);
      if (fid != null) {
        try { map.setFeatureState({ source: 'unidades', id: fid }, { hover: true }); } catch (e) { /* todavía no está */ }
      }
    }
    ubicarEtiquetas();
  }

  function mostrarHover(id, punto) {
    const card = $('#mapa-hover');
    if (!card) return;
    if (!id) { card.hidden = true; return; }
    const s = S();
    if (s.censo) { hoverCenso(card, id); ubicarHover(card, punto); return; }
    const { porCirc, porRef } = datosMapa();
    const info = valorUnidad(id, porCirc, porRef);
    const ele = electoresUnidad(id);
    card.innerHTML = '';
    const tit = document.createElement('div');
    tit.className = 'hv-tit';
    tit.textContent = s.capa === 'localidades' ? (nombreLoc(id) || id) : ('Circuito ' + id);
    card.appendChild(tit);

    const val = document.createElement('div');
    val.className = 'hv-val';
    if (s.colorPor !== 'res') val.textContent = info.valor == null ? 'Sin dato' : `${fmt(info.valor)} %`;
    else if (s.modo === 'ganador') val.textContent = info.ganador ? `${NOM[info.ganador] || info.ganador} ${fmt(info.valor)} %` : 'Sin dato';
    else if (s.modo === 'var') val.textContent = info.dif == null ? 'Sin dato' : `${signo(info.dif)} pts`;
    else val.textContent = info.valor == null ? 'Sin dato' : `${fmt(info.valor)} %`;
    card.appendChild(val);

    const varTxt = document.createElement('div');
    varTxt.className = 'hv-sub';
    varTxt.textContent = info.dif == null
      ? (s.ref ? `Sin comparación vs ${s.ref}` : 'Sin comparación')
      : `${info.dif < 0 ? '−' : '+'}${fmt(Math.abs(info.dif))} pts vs ${s.ref}`;
    card.appendChild(varTxt);

    const elc = document.createElement('div');
    elc.className = 'hv-sub';
    elc.textContent = `${ele ? fmtN(ele) : '—'} electores (padrón ${s.capa === 'localidades' ? 2025 : s.anio})`;
    card.appendChild(elc);

    const asoc = document.createElement('div');
    asoc.className = 'hv-sub';
    if (s.capa === 'localidades') {
      const partes = catalogoLocalidades()[id]?.partes || [];
      asoc.textContent = partes.length ? `Circuitos: ${partes.map(p => p.ci).join(', ')}` : 'Sin circuitos asociados';
    } else {
      asoc.textContent = localidades(id);
    }
    card.appendChild(asoc);

    if (s.capa === 'localidades') {
      const cob = infoLoc(id).cobertura;
      const chip = document.createElement('span');
      chip.className = 'chip ' + (cob === 'alta' ? 'alta' : cob === 'parcial' ? 'parcial' : 'sin');
      chip.textContent = coberturaTxt(cob);
      card.appendChild(chip);
    }

    ubicarHover(card, punto);
  }
  function hoverCenso(card, id) {
    const c = censoDe(id), k = S().censo, f = fuerzaCenso(id);
    card.innerHTML = '';
    if (!c) return;
    [['hv-tit', 'Circuito ' + id], ['hv-val', txtCenso(k, c[k])], ['hv-sub', `${indCenso(k).nom}. ${contraPartido(k, c[k])}`],
      f == null ? null : ['hv-sub', `${NOM[S().espacio]}: ${fmt(f)} % en 2025`],
      k === 'poblacion' ? null : ['hv-sub', `${fmtN(c.poblacion)} habitantes`], ['hv-sub', localidades(id)]].filter(Boolean).forEach(([cls, t]) => {
      const d = document.createElement('div');
      d.className = cls; d.textContent = t;
      card.appendChild(d);
    });
  }
  function ubicarHover(card, punto) {
    card.hidden = false;
    const escena = card.parentElement.getBoundingClientRect();
    const w = card.offsetWidth, h = card.offsetHeight;
    let x = (punto?.x || 16) + 14, y = (punto?.y || 16) + 14;
    if (x + w > escena.width - 8) x = (punto?.x || 16) - w - 12;
    if (y + h > escena.height - 8) y = (punto?.y || 16) - h - 12;
    card.style.left = Math.max(8, x) + 'px';
    card.style.top = Math.max(8, y) + 'px';
  }

  function unidadEn(ev) {
    const capas = S().vista3d ? ['unidades-3d'] : ['unidades-fill'];
    const hits = map.queryRenderedFeatures(ev.point, { layers: capas.filter(id => map.getLayer(id)) });
    return hits[0]?.properties?.id || null;
  }

  function enlazarEventos() {
    map.on('mousemove', ev => {
      const id = unidadEn(ev);
      map.getCanvas().style.cursor = id ? 'pointer' : '';
      if (id !== S().hover) {
        S().hover = id;
        aplicarResaltado();
      }
      if (id) mostrarHover(id, ev.point);
      else mostrarHover(null);
    });
    map.on('mouseleave', () => {
      S().hover = null;
      aplicarResaltado();
      mostrarHover(null);
    });
    map.on('click', ev => {
      const id = unidadEn(ev);
      if (!id) return;
      if (S().capa === 'localidades') abrirLocalidad(id);
      else abrirCircuito(id);
    });
  }

  // Encuadre: proyecta los vértices de los bloques, con su altura, y ajusta zoom y centro.
  function destinoCamara() {
    map.resize();
    const tres = !!S().vista3d;
    map.jumpTo({ center: CENTRO, zoom: 11, pitch: tres ? PITCH_3D : 0, bearing: tres ? BEARING_3D : 0 });
    const w = map.getCanvas().clientWidth, h = map.getCanvas().clientHeight;
    const m = { t: 26, b: 34, l: 22, r: w > 520 ? 62 : 40 };
    for (let k = 0; k < 6 && w > 80 && escena.length; k++) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      escena.forEach(([lng, lat, a]) => {
        const p = map.project([lng, lat]);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y - alto(a)); y1 = Math.max(y1, p.y);
      });
      map.panBy([(x0 + x1) / 2 - (m.l + w - m.r) / 2, (y0 + y1) / 2 - (m.t + h - m.b) / 2], { duration: 0 });
      map.jumpTo({ zoom: Math.min(14, map.getZoom() + Math.log2(Math.min((w - m.l - m.r) / (x1 - x0), (h - m.t - m.b) / (y1 - y0)))) });
    }
    return { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
  }
  function camaraInicial(inmediato) {
    if (!map) return;
    const partida = {
      center: map.getCenter(),
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    };
    const dest = destinoCamara();
    if (inmediato || reducir()) return;
    map.jumpTo(partida);
    map.easeTo({ ...dest, duration: dur(500) });
  }

  function crearMapa() {
    if (map || !$('#mapa')) return;
    if (!window.maplibregl) {
      $('#mapa').innerHTML = '<p class="nota" style="padding:16px">No se pudo cargar el mapa interactivo.</p>';
      return;
    }
    map = new maplibregl.Map({
      container: 'mapa',
      style: estiloBase(),
      center: CENTRO,
      zoom: 10.45,
      pitch: PITCH_3D,
      bearing: BEARING_3D,
      maxPitch: 65,
      dragRotate: true,
      pitchWithRotate: true,
      attributionControl: { compact: true, customAttribution: '© OpenStreetMap' },
      canvasContextAttributes: { antialias: true },
      // La rueda sola mueve la página; con Ctrl (o dos dedos) acerca el mapa.
      cooperativeGestures: true,
      locale: {
        'CooperativeGesturesHandler.WindowsHelpText': 'Usá Ctrl y la rueda para acercar el mapa',
        'CooperativeGesturesHandler.MacHelpText': 'Usá ⌘ y la rueda para acercar el mapa',
        'CooperativeGesturesHandler.MobileHelpText': 'Usá dos dedos para mover el mapa',
      },
    });
    const alEstilo = () => {
      if (listo) return;
      map.setLight({
        anchor: 'viewport',
        color: '#ffffff',
        intensity: 0.42,
        position: [1.3, 215, 38],
      });
      asegurarCapas();
      enlazarEventos();
      pintarRutas();
      map.on('move', ubicarEtiquetas);
      map.on('idle', ubicarRutas);
      listo = true;
      vistaAplicada = null;
      if (pendiente) pintar();
    };
    if (map.isStyleLoaded()) alEstilo();
    else map.once('style.load', alEstilo);
    map.once('load', alEstilo);
  }

  function pintar() {
    crearMapa();
    if (!listo) { pendiente = true; return; }
    pendiente = false;
    const pack = coleccionUnidades();
    map.removeFeatureState({ source: 'unidades' });
    hoverId = null;
    map.getSource('unidades').setData(pack.fc);
    const ancho = S().capa === 'localidades' ? 26 : 34;
    map.getSource('bordes').setData({ type: 'FeatureCollection', features: pack.fc.features.map(f => ({
      type: 'Feature', properties: { fid: f.properties.fid, altura: f.properties.altura }, geometry: cinta(f.geometry, ancho) })) });
    escena = [];
    pack.fc.features.forEach(f => {
      const rec = c => typeof c[0] === 'number' ? escena.push([c[0], c[1], f.properties.altura]) : c.forEach(rec);
      rec(f.geometry.coordinates);
    });
    const verLimite = $('#capa-limite')?.checked !== false;
    map.setLayoutProperty('limite-partido', 'visibility', verLimite ? 'visible' : 'none');
    map.setLayoutProperty('sombra-partido', 'visibility', verLimite ? 'visible' : 'none');
    if (vistaAplicada !== !!S().vista3d) aplicarVista();
    pintarEtiquetas(pack.fc);
    pintarLeyenda(pack);
    notaMapa();
    if (!camaraLista) {
      camaraLista = true;
      camaraInicial(true);
    }
    mostrarHover(null);
    setHover(S().hover || S().sel);
  }

  window.MapaObs = {
    pintar,
    resaltar(id) {
      if (listo) setHover(id);
      if (!id) mostrarHover(null);
    },
    cambiarVista() {
      if (!listo) return;
      pintar();
      camaraInicial(false);
    },
    zoom(dir) {
      if (!map) return;
      map.easeTo({ zoom: map.getZoom() + dir * 0.55, duration: dur(220) });
    },
    resetear() {
      if (!map) return;
      camaraInicial(false);
    },
    acercar(id) {
      if (!map || !id) return;
      const clave = String(id);
      if (!idsActuales.some(x => x.id === clave)) return;
      const feat = S().capa === 'localidades'
        ? window.LOC_GEO.features.find(f => f.properties.id === clave)
        : geoMapa().features.find(f => f.properties.circ === clave);
      if (!feat) return;
      map.fitBounds(bboxDe({ type: 'FeatureCollection', features: [feat] }), {
        padding: 56,
        duration: dur(420),
        maxZoom: 13.2,
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      });
    },
    redimensionar() {
      if (!map) return;
      requestAnimationFrame(() => { map.resize(); camaraInicial(true); });
    },
  };
})();
