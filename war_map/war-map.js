/* Young Patriots of America: national War Map.
   Built on the North Carolina War Map (youngpatriotsnc.com/war_map/): same MapLibre basemap, panel, tabs, legend and search.
   Data: data/states.json (party rules per state, with sources), data/us-states.geojson (Census state outlines),
   /data/chapters.json (chapter directory), data/chapter-areas.geojson (city and county chapter dots and outlines). A state missing from states.json is "not yet compiled". All 50 states are compiled. */
(() => {
'use strict';
const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const US_BOUNDS = [[-124.8, 24.4], [-66.9, 49.4]];
const CFG = window.YPA || {};
const EMAIL = (CFG.contactEmail || 'info@youngpatriotsamerica.com').toLowerCase();
const XH = CFG.xHandle || 'YPsOfAmerica';
const X_DM = CFG.xId ? 'https://x.com/messages/compose?recipient_id=' + CFG.xId : 'https://x.com/' + XH;
const C_MEETING = '#d9a826', C_BALLOT = '#b8423f', C_NONE = '#2e3a4d', C_LOCAL = '#7d6c2c';
const METHOD = {meeting: 'Seats filled at a precinct meeting or caucus', ballot: 'Seats filled on the primary ballot'};
const METHOD_SHORT = {meeting: 'Meeting', ballot: 'Ballot'};
const LEVEL_LABEL = {'state': 'State chapter', 'state-region': 'Area chapter', 'county': 'County chapter', 'city': 'City chapter', 'special': 'Special account', 'national': 'National'};
const LEVEL_ORDER = {'state': 0, 'state-region': 1, 'county': 2, 'city': 3, 'special': 4};

const $ = id => document.getElementById(id);
const desktop = matchMedia('(min-width: 861px)');
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return e;
}
async function json(url) { const r = await fetch(url); if (!r.ok) throw Error(url); return r.json(); }
const cite = c => c ? [' ', h('cite', {text: c})] : null;
const mailto = (subject, body) => 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body).replace(/%0A/g, '%0D%0A');

let map, popup, marker, hovered = null, selectedId = null;
let states = [], byCode = new Map(), rules = {}, chapters = [], logos = new Set(), areas = [];
const state = {layer: 'rules', code: null, county: null, precinct: null, ptChamber: 'house', district: null};
const PT_V = '20261230-wm24';
const C_PT_HOUSE = '#c6373b', C_PT_SEN2 = '#b83236', C_PT_SEN1 = '#d97836', C_PT_MUTE = '#182334';
const PARTY_COLOR = {R: '#d94848', D: '#4b83d8', I: '#c7a44a', L: '#d9a826', G: '#4ba36b', C: '#8f72c7', W: '#7d8fa8', O: '#7d8fa8'};
let ptData = null, ptGeo = null, ptLoadPromise = null, ptHover = null, ptFilterText = '';
const onTargets = () => state.layer === 'targets';

/* ---------- data helpers ---------- */
const info = code => rules[code] || null;
const isCompiled = code => info(code)?.status === 'compiled';
const nameOf = code => byCode.get(code)?.properties.name || code;
const chaptersIn = code => chapters.filter(c => c.state === code).sort((a, b) => (LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]) || a.name.localeCompare(b.name));
function chapterStatus(code) { const l = chaptersIn(code); return l.some(c => c.level === 'state') ? 'has' : l.length ? 'local' : 'none'; }
const compiledCodes = () => Object.keys(rules).filter(isCompiled).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
function fillOf(code) {
  if (state.layer === 'targets') {
    if (state.ptChamber === 'house') return C_PT_MUTE;
    const sens = ptData?.senate?.[code] || [];
    return sens.length >= 2 ? C_PT_SEN2 : sens.length === 1 ? C_PT_SEN1 : C_PT_MUTE;
  }
  if (state.layer === 'chapters') { const s = chapterStatus(code); return s === 'has' ? C_MEETING : s === 'local' ? C_LOCAL : C_NONE; }
  const s = info(code); return s?.status === 'compiled' ? (s.method === 'ballot' ? C_BALLOT : C_MEETING) : C_NONE;
}
function hoverText(code) {
  const n = nameOf(code);
  if (state.layer === 'targets') {
    if (state.ptChamber === 'senate') {
      const sens = ptData?.senate?.[code] || [];
      if (!sens.length) return [n, 'No Republican U.S. Senators (120th Congress)'];
      return [n, sens.length + ' GOP Senator' + (sens.length > 1 ? 's' : '') + ' · ' + sens.map(s => s.name).join(', ')];
    }
    return [n, 'Tap a highlighted district for representative & vote totals'];
  }
  if (state.layer === 'chapters') { const l = chaptersIn(code), s = chapterStatus(code); return [n, s === 'none' ? 'No chapter yet' : (s === 'has' ? 'State chapter' : 'Local chapter only') + ' · ' + l.length + ' listed']; }
  const s = info(code);
  if (s?.status === 'compiled') return [n, METHOD[s.method]];
  return [n, 'Party rules: not yet compiled'];
}

/* ---------- map ---------- */
function padding() { return desktop.matches ? {top: 80, bottom: 80, left: 410, right: 70} : {top: 24, bottom: 24, left: 24, right: 24}; }
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
/* Phones, Chapters layer only: keep room on the right for the zoom/home button column, so a chapter dot on a state's east edge (Kansas City, KS) stays clear of the buttons */
function statePad() {
  const pad = padding();
  if (desktop.matches || !onChapters() || !map) return pad;
  const m = map.getContainer().getBoundingClientRect();
  let left = m.right;
  for (const el of map.getContainer().querySelectorAll('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-group')) { const r = el.getBoundingClientRect(); if (r.width) left = Math.min(left, r.left); }
  return {...pad, right: Math.max(pad.right, Math.ceil(m.right - left) + 10)};
}
function fitState(code) { const b = byCode.get(code)?.properties.bbox; if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], {padding: statePad(), maxZoom: 7, duration: motion()}); }
function goHome() { state.code = null; state.district = null; clearDrill(); markState(null); markDistrict(null); clearMarker(); closeGuide(); map.fitBounds(US_BOUNDS, {padding: padding(), duration: 700}); syncUrl(); renderHome(); }
class HomeControl {
  onAdd() {
    const jump = (code, label) => h('button', {type: 'button', class: 'jump', title: 'Go to ' + label, 'aria-label': 'Go to ' + label, text: code, onclick: () => selectState(code)});
    this.el = h('div', {class: 'maplibregl-ctrl maplibregl-ctrl-group'},
      h('button', {type: 'button', class: 'maplibregl-ctrl-home', title: 'Show all states', 'aria-label': 'Show all states', onclick: goHome, text: '⌂'}),
      jump('AK', 'Alaska'), jump('HI', 'Hawaii'));
    return this.el;
  }
  onRemove() { this.el.remove(); }
}
function paintStates() {
  for (const f of states) f.properties.fill = fillOf(f.properties.code);
  map?.getSource('states')?.setData({type: 'FeatureCollection', features: states});
}
function addLayers() {
  const before = map.getLayer('highway_name_other') ? 'highway_name_other' : undefined;
  const hover = (on, off) => ['case', ['boolean', ['feature-state', 'hover'], false], on, off];
  const sel = (on, off) => ['case', ['boolean', ['feature-state', 'selected'], false], on, off];
  map.addSource('states', {type: 'geojson', data: {type: 'FeatureCollection', features: states}, promoteId: 'code'});
  map.addSource('state-labels', {type: 'geojson', data: {type: 'FeatureCollection', features: states.map(f => ({type: 'Feature', properties: {name: f.properties.name, code: f.properties.code}, geometry: {type: 'Point', coordinates: f.properties.label}}))}});
  map.addLayer({id: 'states-fill', type: 'fill', source: 'states', paint: {'fill-color': ['coalesce', ['get', 'fill'], C_NONE], 'fill-opacity': sel(.38, hover(.85, .72))}}, before);
  map.addLayer({id: 'states-line', type: 'line', source: 'states', paint: {
    'line-color': sel('#ffffff', '#c8d3e3'),
    'line-width': ['interpolate', ['linear'], ['zoom'], 3, sel(2.4, .6), 7, sel(2.8, 1.4)],
    'line-opacity': sel(1, .55)}}, before);
  map.addLayer({id: 'states-hover', type: 'line', source: 'states', paint: {'line-color': '#ffffff', 'line-width': 2, 'line-opacity': hover(.9, 0)}}, before);
  /* drill-down: counties of the selected state, then one county's precincts (outlines only) */
  map.addSource('counties', {type: 'geojson', data: emptyFC(), promoteId: 'c', tolerance: .3});
  map.addSource('county-labels', {type: 'geojson', data: emptyFC()});
  map.addSource('precincts', {type: 'geojson', data: emptyFC(), promoteId: 'id', tolerance: .25});
  map.addLayer({id: 'counties-fill', type: 'fill', source: 'counties', paint: {'fill-color': '#ffffff', 'fill-opacity': hover(.14, .01)}}, before);
  map.addLayer({id: 'counties-dim', type: 'fill', source: 'counties', filter: ['==', ['get', 'c'], '\u0000'], paint: {'fill-color': '#0a1424', 'fill-opacity': .45}}, before);
  map.addLayer({id: 'precincts-fill', type: 'fill', source: 'precincts', paint: {'fill-color': '#ffffff', 'fill-opacity': hover(.18, .02)}}, before);
  map.addLayer({id: 'precincts-line', type: 'line', source: 'precincts', paint: {'line-color': '#e7edf6', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, .3, 12, 1.1], 'line-opacity': .7}}, before);
  map.addLayer({id: 'counties-line', type: 'line', source: 'counties', paint: {'line-color': '#c8d3e3', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, .4, 8, 1.1, 12, 2], 'line-opacity': .8}}, before);
  map.addLayer({id: 'county-picked', type: 'line', source: 'counties', filter: ['==', ['get', 'c'], '\u0000'], paint: {'line-color': '#ffd166', 'line-width': 2.6}}, before);
  map.addLayer({id: 'precinct-picked', type: 'line', source: 'precincts', filter: ['==', ['get', 'id'], ''], paint: {'line-color': '#ffd166', 'line-width': 3}}, before);
  map.addLayer({id: 'precinct-labels', type: 'symbol', source: 'precincts', minzoom: 11.5,
    layout: {'text-field': ['get', 'n'], 'text-size': 10.5, 'text-font': ['Noto Sans Regular'], 'text-max-width': 7},
    paint: {'text-color': '#e7edf6', 'text-halo-color': '#0a1424', 'text-halo-width': 1.2}});
  map.addLayer({id: 'county-labels', type: 'symbol', source: 'county-labels', minzoom: 5.2,
    layout: {'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 9, 9, 12.5], 'text-font': ['Noto Sans Regular'], 'text-max-width': 8},
    paint: {'text-color': '#e7edf6', 'text-halo-color': '#0a1424', 'text-halo-width': 1.2}});
  map.addLayer({id: 'state-labels', type: 'symbol', source: 'state-labels', filter: ['!=', ['get', 'code'], '\u0000'],
    layout: {'text-field': ['get', 'name'], 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 9, 6, 13], 'text-font': ['Noto Sans Regular']},
    paint: {'text-color': '#e7edf6', 'text-halo-color': '#0a1424', 'text-halo-width': 1.2}});
  addChapterLayers();
  addPrimaryTargetLayers();
}
function setHover(id) {
  if (hovered && hovered !== id) map.setFeatureState({source: 'states', id: hovered}, {hover: false});
  hovered = id;
  if (id) map.setFeatureState({source: 'states', id}, {hover: true});
}
function markState(code) {
  if (map.getLayer('state-labels')) map.setFilter('state-labels', ['!=', ['get', 'code'], code || '\u0000']);
  if (selectedId) map.setFeatureState({source: 'states', id: selectedId}, {selected: false});
  selectedId = code;
  if (code) map.setFeatureState({source: 'states', id: code}, {selected: true});
  paintChapterLayers();
}
function pick(point) { return map.queryRenderedFeatures(point, {layers: ['states-fill']})[0] || null; }
const pickIn = (point, layer) => map.getLayer(layer) ? map.queryRenderedFeatures(point, {layers: [layer]})[0] || null : null;
function onMove(e) {
  if (onTargets()) {
    if (state.ptChamber === 'house') {
      const df = pickIn(e.point, 'pt-house-fill');
      setPtHover(df ? df.properties.id : null);
      setHover(null);
      if (df) {
        map.getCanvas().style.cursor = 'pointer';
        if (!desktop.matches) return;
        const d = ptData?.house?.[df.properties.id];
        if (d) {
          const mTxt = 'R +' + Number(d.margin_pct).toFixed(1) + '% · ' + d.total_votes.toLocaleString('en-US') + ' votes';
          popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: d.id + ' · ' + d.rep + ' (R)'}), h('span', {text: mTxt}))).addTo(map);
        }
        return;
      }
      popup.remove(); map.getCanvas().style.cursor = ''; return;
    }
    setPtHover(null);
    const f = pick(e.point);
    if (!f) { setHover(null); popup.remove(); map.getCanvas().style.cursor = ''; return; }
    const hasSen = (ptData?.senate?.[f.properties.code] || []).length > 0;
    setHover(hasSen ? f.id : null);
    map.getCanvas().style.cursor = hasSen ? 'pointer' : '';
    if (!desktop.matches) return;
    const [a, b] = hoverText(f.properties.code);
    popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: a}), b ? h('span', {text: b}) : null)).addTo(map);
    return;
  }
  setPtHover(null);
  const chf = onChapters() ? pickChapter(e.point) : null;
  if (chf) {
    setHover(null); hoverOn('counties', null); map.getCanvas().style.cursor = 'pointer';
    const c = chapterById(chf.properties.id);
    if (!desktop.matches || !c) return;
    popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: c.name}), h('span', {text: (LEVEL_LABEL[c.level] || c.level) + ' \u00b7 click for details'}))).addTo(map);
    return;
  }
  const pf = state.county && !onChapters() ? pickIn(e.point, 'precincts-fill') : null, cf = !pf && !onChapters() && drill.counties.length ? pickIn(e.point, 'counties-fill') : null;
  hoverOn('precincts', pf ? pf.properties.id : null); hoverOn('counties', !pf && cf ? cf.properties.c : null);
  if (pf || cf) {
    setHover(null); map.getCanvas().style.cursor = 'pointer';
    if (!desktop.matches) return;
    const [a, b] = pf ? [precinctTitle(pf.properties), ''] : [cf.properties.n, cf.properties.c === state.county ? 'No precinct lines here' : cf.properties.np ? cf.properties.np.toLocaleString('en-US') + ' precincts \u00b7 click to see them' : 'County outline only'];
    popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: a}), b ? h('span', {text: b}) : null)).addTo(map);
    return;
  }
  const f = pick(e.point);
  if (!f) { setHover(null); popup.remove(); map.getCanvas().style.cursor = ''; return; }
  /* Chapters layer, inside the open state: counties are outlines for reference only, not clickable */
  if (onChapters() && f.properties.code === state.code) { setHover(null); popup.remove(); map.getCanvas().style.cursor = ''; return; }
  setHover(f.id);
  map.getCanvas().style.cursor = 'pointer';
  if (!desktop.matches) return;
  const [a, b] = hoverText(f.properties.code);
  popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: a}), b ? h('span', {text: b}) : null)).addTo(map);
}
function onClick(e) {
  popup.remove();
  if (onTargets()) {
    if (state.ptChamber === 'house') {
      const df = pickIn(e.point, 'pt-house-fill');
      if (df) selectDistrict(df.properties.id);
      return;
    }
    const f = pick(e.point);
    if (f && (ptData?.senate?.[f.properties.code] || []).length > 0) selectSenateState(f.properties.code);
    return;
  }
  if (onChapters()) {
    const chf = pickChapter(e.point);
    if (chf) { openChapter(chf.properties.id); return; }
    const f = pick(e.point);
    if (f && f.properties.code !== state.code) selectState(f.properties.code);
    return; /* a county with no chapter does nothing */
  }
  const pf = state.county ? pickIn(e.point, 'precincts-fill') : null;
  if (pf) { showPrecinct(pf, e.lngLat); return; }
  const cf = drill.counties.length ? pickIn(e.point, 'counties-fill') : null;
  if (cf) { if (cf.properties.c !== state.county) selectCounty(cf.properties.c); return; }
  const f = pick(e.point); if (!f) return;
  selectState(f.properties.code);
}


/* ---------- counties and precincts (drill-down) ----------
   Outlines only, loaded per state on demand: geo/counties/<xx>.json (Census 2024 cartographic county boundaries) and
   geo/precincts/<xx>/<county fips>.json (Census 2020 voting districts), both TopoJSON. geo/index.json has counts and per-state notes.
   Nothing here says whether a party seat is filled or open. */
const GEO_V = 'wm12';
const PRECINCT_CAVEAT = 'Precinct lines are from the U.S. Census Bureau\u2019s 2020 voting districts and may not match current precincts. Check with your county election office.';
const geoCache = new Map();
function geoGet(url) {
  if (!geoCache.has(url)) geoCache.set(url, json(url + '?v=' + GEO_V).catch(e => { geoCache.delete(url); throw e; }));
  return geoCache.get(url);
}
const geoIndex = () => geoGet('geo/index.json');
const drill = {code: null, counties: [], byC: new Map(), precincts: [], meta: null, seq: 0, hover: {}};
const emptyFC = () => ({type: 'FeatureCollection', features: []});
const countyName = c => drill.byC.get(c)?.properties.n || c;
/* TopoJSON (quantized, as written by mapshaper) to GeoJSON features */
function topoFeatures(t) {
  const [sx, sy] = t.transform.scale, [tx, ty] = t.transform.translate;
  const arcs = t.arcs.map(a => { let x = 0, y = 0; return a.map(p => { x += p[0]; y += p[1]; return [x * sx + tx, y * sy + ty]; }); });
  const arc = i => i < 0 ? arcs[~i].slice().reverse() : arcs[i];
  const ring = ids => { const out = []; ids.forEach((i, k) => { const a = arc(i); for (let j = k ? 1 : 0; j < a.length; j++) out.push(a[j]); }); return out; };
  const geom = g => g.type === 'Polygon' ? {type: 'Polygon', coordinates: g.arcs.map(ring)} : g.type === 'MultiPolygon' ? {type: 'MultiPolygon', coordinates: g.arcs.map(p => p.map(ring))} : null;
  const o = Object.values(t.objects)[0];
  return (o.type === 'GeometryCollection' ? o.geometries : [o]).map(g => ({type: 'Feature', properties: {...(g.properties || {})}, geometry: geom(g)})).filter(f => f.geometry);
}
const polysOf = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
function bboxOf(geoms) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const g of geoms) for (const p of polysOf(g)) for (const pt of p[0]) { if (pt[0] < b[0]) b[0] = pt[0]; if (pt[1] < b[1]) b[1] = pt[1]; if (pt[0] > b[2]) b[2] = pt[0]; if (pt[1] > b[3]) b[3] = pt[1]; }
  return b;
}
/* a label point inside the largest ring: the widest span of a horizontal line through its middle */
function labelPoint(g) {
  let best = null, area = -1;
  for (const p of polysOf(g)) { const r = p[0]; let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); if (Math.abs(a) > area) { area = Math.abs(a); best = r; } }
  if (!best) return null;
  let lo = Infinity, hi = -Infinity; for (const pt of best) { lo = Math.min(lo, pt[1]); hi = Math.max(hi, pt[1]); }
  const y = (lo + hi) / 2, xs = [];
  for (let i = 0, j = best.length - 1; i < best.length; j = i++) { const [x1, y1] = best[j], [x2, y2] = best[i]; if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1)); }
  xs.sort((a, b) => a - b);
  let mid = null, w = -1; for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > w) { w = xs[i + 1] - xs[i]; mid = (xs[i] + xs[i + 1]) / 2; }
  return mid == null ? best[0] : [mid, y];
}
function setGeo(src, data) { map?.getSource(src)?.setData(data); }
function hoverOn(src, id) {
  const prev = drill.hover[src];
  if (prev != null && prev !== id) map.setFeatureState({source: src, id: prev}, {hover: false});
  drill.hover[src] = id;
  if (id != null) map.setFeatureState({source: src, id}, {hover: true});
}
function clearPrecincts() {
  state.precinct = null;
  drill.precincts = []; drill.hover.precincts = null; setGeo('precincts', emptyFC());
  if (map?.getLayer('precinct-picked')) map.setFilter('precinct-picked', ['==', ['get', 'id'], '']);
}
function paintCountyFocus() {
  if (!map?.getLayer('counties-dim')) return;
  map.setFilter('counties-dim', state.county ? ['!=', ['get', 'c'], state.county] : ['==', ['get', 'c'], '\u0000']);
  map.setFilter('county-picked', ['==', ['get', 'c'], state.county || '\u0000']);
  map.setFilter('county-labels', state.county ? ['!=', ['get', 'c'], state.county] : null);
}
function clearDrill() {
  drill.seq++; drill.code = null; drill.counties = []; drill.byC = new Map(); drill.meta = null; drill.hover.counties = null;
  state.county = null; setGeo('counties', emptyFC()); setGeo('county-labels', emptyFC()); clearPrecincts(); paintCountyFocus(); updateDrillCtl(); legend();
}
async function drillState(code, county, precinct) {
  const seq = ++drill.seq;
  state.county = null; clearPrecincts();
  if (drill.code !== code) { drill.code = code; drill.counties = []; drill.byC = new Map(); drill.meta = null; setGeo('counties', emptyFC()); setGeo('county-labels', emptyFC()); }
  paintCountyFocus(); updateDrillCtl(); legend();
  try {
    const [idx, topo] = await Promise.all([geoIndex(), geoGet('geo/counties/' + code.toLowerCase() + '.json')]);
    if (seq !== drill.seq) return;
    const feats = topoFeatures(topo).sort((a, b) => a.properties.n.localeCompare(b.properties.n));
    drill.counties = feats; drill.byC = new Map(feats.map(f => [f.properties.c, f])); drill.meta = idx.states?.[code] || null;
    for (const f of feats) { f.properties.np = drill.meta?.by_county?.[f.properties.c] || 0; f.bbox = bboxOf([f.geometry]); }
    setGeo('counties', {type: 'FeatureCollection', features: feats});
    setGeo('county-labels', {type: 'FeatureCollection', features: feats.map(f => ({type: 'Feature', properties: {n: f.properties.n.replace(/ (County|Parish)$/, ''), c: f.properties.c}, geometry: {type: 'Point', coordinates: labelPoint(f.geometry)}})).filter(f => f.geometry.coordinates)});
    document.querySelectorAll('.drill[data-code="' + code + '"]').forEach(b => fillDrillBlock(b, code));
    if (county && drill.byC.has(county) && !onChapters()) selectCounty(county, {precinct});
  } catch (e) { console.warn(e); if (seq === drill.seq) document.querySelectorAll('.drill[data-code="' + code + '"]').forEach(b => b.replaceChildren(h('h3', {text: 'Counties and precincts'}), h('p', {class: 'note', text: 'County lines could not load. Check your connection and try again.'}))); }
}
async function selectCounty(c, {fly = true, precinct = null} = {}) {
  const code = drill.code, f = drill.byC.get(c);
  if (!code || !f) return;
  const seq = ++drill.seq;
  state.county = c; clearPrecincts(); paintCountyFocus(); popup.remove(); closeGuide();
  syncUrl(); updateDrillCtl(); legend();
  if (fly) map.fitBounds([[f.bbox[0], f.bbox[1]], [f.bbox[2], f.bbox[3]]], {padding: padding(), maxZoom: 12.5, duration: motion()});
  renderCounty(code, c);
  if (!f.properties.np) return;
  try {
    const topo = await geoGet('geo/precincts/' + code.toLowerCase() + '/' + c + '.json');
    if (seq !== drill.seq) return;
    drill.precincts = topoFeatures(topo);
    setGeo('precincts', {type: 'FeatureCollection', features: drill.precincts});
    if (precinct) { const pf = drill.precincts.find(f => f.properties.id === precinct); if (pf) { const pt = labelPoint(pf.geometry); showPrecinct(pf, pt || map.getCenter()); } }
  } catch (e) { console.warn(e); if (seq === drill.seq) { const el = $('precinct-pick'); if (el) el.textContent = 'Precinct lines could not load. Check your connection and try again.'; } }
}
function closeCounty() {
  if (!state.code) return;
  drill.seq++; state.county = null; clearPrecincts(); paintCountyFocus(); popup.remove();
  syncUrl(); updateDrillCtl(); legend(); fitState(state.code); renderState(state.code);
}
function backOut() { if (state.county) closeCounty(); else goHome(); }
/* Census names: a bare code (e.g. "027", "06-34") reads as "Precinct 027"; a real name (e.g. "Smithfield 5") shows as is */
const precinctTitle = p => { const n = (p.n || '').trim() || p.id; return /[a-z]{3}/i.test(n) ? n : 'Precinct ' + n; };
const precinctText = p => [precinctTitle(p), 'Census voting district ID ' + p.id + ' \u00b7 ' + countyName(p.c) + (p.ps ? ' \u00b7 Census pseudo-district' : '')];
function showPrecinct(f, lngLat) {
  const p = f.properties, [a, b] = precinctText(p);
  state.precinct = p.id; syncUrl();
  document.querySelectorAll('#panel .share-county').forEach(e => e.remove());
  map.setFilter('precinct-picked', ['==', ['get', 'id'], p.id]);
  popup.remove(); /* tapping a precinct only highlights it and fills the panel's "Selected precinct" section */
  const el = $('precinct-pick');
  if (el) el.replaceChildren(h('span', {class: 'pick-cap', text: 'Selected precinct'}), h('b', {text: a}), h('small', {text: b}),
    info(state.code)?.status === 'compiled' ? shareControl(state.code, 'precinct') : null);
}
class DrillControl {
  onAdd() { this.el = h('div', {class: 'maplibregl-ctrl drill-ctl', hidden: true, role: 'navigation', 'aria-label': 'Map level'}); drillCtl = this; updateDrillCtl(); return this.el; }
  onRemove() { this.el.remove(); }
}
let drillCtl = null;
function updateDrillCtl() {
  const el = drillCtl?.el; if (!el) return;
  if (!state.code) { el.hidden = true; el.replaceChildren(); return; }
  el.hidden = false;
  const sep = () => h('span', {class: 'sep', 'aria-hidden': 'true', text: '\u203a'});
  const kids = [h('button', {type: 'button', class: 'drill-back', onclick: backOut, text: '\u2190 ' + (state.county ? nameOf(state.code) : 'All states'), 'aria-label': state.county ? 'Back to ' + nameOf(state.code) : 'Back to all states'}),
    h('span', {class: 'crumbs'}, h('span', {class: 'c-us'}, h('button', {type: 'button', class: 'crumb', onclick: goHome, text: 'U.S.'}), sep()),
      state.county ? h('span', {class: 'c-state'}, h('button', {type: 'button', class: 'crumb', onclick: closeCounty, text: nameOf(state.code)}), sep()) : h('b', {text: nameOf(state.code)}),
      state.county ? h('b', {text: countyName(state.county)}) : null)];
  el.replaceChildren(...kids.flat());
}
function drillBlock(code) { const box = h('div', {class: 'section drill', 'data-code': code}); fillDrillBlock(box, code); return box; }
function fillDrillBlock(box, code) {
  const n = nameOf(code), ready = drill.code === code && drill.counties.length, m = ready ? drill.meta : null;
  const kids = [h('h3', {}, 'Counties and precincts', ready ? h('small', {text: String(drill.counties.length)}) : null)];
  if (!ready) kids.push(h('p', {class: 'note', text: 'Loading county lines\u2026'}));
  else {
    kids.push(h('p', {class: 'note', text: 'Tap a county on the map, or pick one here, to see its precinct lines and names.'}),
      h('label', {class: 'visually-hidden', for: 'county-pick-' + code, text: 'Pick a county in ' + n}),
      h('select', {class: 'drill-select', id: 'county-pick-' + code, onchange: e => e.target.value && selectCounty(e.target.value)},
        h('option', {value: '', text: 'Pick a county in ' + n + '\u2026'}), drill.counties.map(f => h('option', {value: f.properties.c, text: f.properties.n}))));
    if (m?.note) kids.push(h('p', {class: 'caveats', text: m.note}));
  }
  box.replaceChildren(...kids);
}
function renderCounty(code, c) {
  const f = drill.byC.get(c), np = f?.properties.np || 0, m = drill.meta, n = nameOf(code);
  setPanel(...head({eyebrow: n + ' \u00b7 Precincts', title: countyName(c), back: closeCounty,
    lede: np ? np.toLocaleString('en-US') + ' precincts (U.S. Census Bureau 2020 voting districts)' : 'Precinct lines aren\u2019t available for ' + n + ' (see the note below).'}),
    np ? h('p', {id: 'precinct-pick', class: 'precinct-pick', text: 'Tap a precinct on the map to see its name and ID.'}) : null,
    info(code)?.status === 'compiled' && !state.precinct ? shareControl(code, 'county') : null,
    h('p', {class: 'caveats precinct-caveat'}, np ? PRECINCT_CAVEAT : null, m?.note ? [np ? ' ' : null, m.note] : null),
    h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn', text: onChapters() ? 'Open the chapter card' : 'How to get in the room', onclick: () => openGuide(code)}),
      h('button', {type: 'button', class: 'btn ghost', text: '\u2190 All of ' + n, onclick: closeCounty})),
    onChapters() ? chaptersBlock(code) : helpBox(code));
}

/* ---------- panel ---------- */
function setPanel(...kids) { $('panel').replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false && k !== '')); }
function status(msg) { $('search-status').textContent = msg || ''; }
function head({eyebrow, title, lede, back}) {
  return [
    h('div', {class: 'head'}, back ? h('button', {class: 'back', type: 'button', 'aria-label': 'Back', onclick: back, text: '←'}) : null,
      h('div', {}, h('p', {class: 'eyebrow', text: eyebrow}), h('h2', {text: title}))),
    lede ? h('p', {class: 'lede', text: lede}) : null
  ];
}
function rowList(items) {
  return h('ul', {class: 'rows'}, items.map(it => h('li', {}, h('button', {type: 'button', onclick: it.onclick},
    h('strong', {text: it.title}), h('span', {class: 'num ' + (it.cls || ''), text: it.num}), it.sub ? h('small', {text: it.sub}) : null))));
}
function legend() {
  legendBase();
  if (onTargets()) return;
  if (onChapters()) { $('legend').append(h('span', {class: 'hint drill-hint', text: state.code ? 'Red dots and gold outlines: city, county and area chapters. Tap one for details. Other lines: counties, for reference.' : 'Red dots: city, county and area chapters. Tap one for details.'})); return; }
  if (state.code) $('legend').append(h('span', {class: 'hint drill-hint', text: state.county ? 'Lines: 2020 Census precincts (voting districts). Tap one for its name and ID.' : 'Lines: counties. Tap one to see its precincts.'}));
}
function legendBase() {
  const el = $('legend'), item = (c, t) => h('span', {class: 'sw'}, h('i', {style: 'background:' + c}), t);
  if (state.layer === 'targets') {
    if (state.ptChamber === 'senate') {
      const m = ptData?.meta;
      el.replaceChildren(h('b', {text: 'Primary Targets · Senate'}), item(C_PT_SEN2, '2 GOP Senators (17 states)'), item(C_PT_SEN1, '1 GOP Senator (10 states)'), item(C_PT_MUTE, '0 GOP Senators'), h('span', {class: 'hint', text: (m ? m.senate_gop_seats + ' Republican Senators · ' : '') + '120th Congress'}));
    } else {
      const m = ptData?.meta;
      el.replaceChildren(h('b', {text: 'Primary Targets · House'}), item(C_PT_HOUSE, 'Republican House seat' + (m ? ' (' + m.house_gop_seats + ')' : '')), item(C_PT_MUTE, 'Other districts'), h('span', {class: 'hint', text: '120th Congress (post-2026 midterms) · Tap any district'}));
    }
    return;
  }
  if (state.layer === 'chapters') el.replaceChildren(h('b', {text: 'Chapters'}), item(C_MEETING, 'State chapter'), item(C_LOCAL, 'Local chapter only'), item(C_NONE, 'No chapter yet'), h('span', {class: 'sw'}, h('i', {class: 'dot', style: 'background:' + C_DOT}), 'City, county or area chapter'), h('span', {class: 'hint', text: 'Source: Young Patriots chapter directory'}));
  else el.replaceChildren(h('b', {text: 'GOP Party'}), item(C_MEETING, 'Meeting or caucus'), item(C_BALLOT, 'Primary ballot'), item(C_NONE, 'Not compiled'), h('span', {class: 'hint', text: 'Source: state party rules and state law · How the first party seat is filled'}));
}
function renderHome() {
  status('');
  if (state.layer === 'targets') { renderTargetsHome(); return; }
  if (state.layer === 'chapters') {
    const withState = [...new Set(chapters.filter(c => c.level === 'state').map(c => c.state))];
    const local = chapters.filter(c => c.level === 'city' || c.level === 'county' || c.level === 'state-region').length;
    const codes = [...new Set(chapters.map(c => c.state).filter(Boolean))].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    setPanel(...head({eyebrow: 'Chapters', title: withState.length + ' state chapters, ' + local + ' city, county and area chapters',
      lede: 'Gold states have a statewide Young Patriots chapter. Darker gold states have a city, county or area chapter only. Red dots mark city, county and area chapters. Pick a state or a dot to see its official chapters and their X accounts.'}),
      h('div', {class: 'section'}, h('h3', {}, 'States with a chapter', h('small', {text: String(codes.length)})),
        rowList(codes.map(c => { const n = chaptersIn(c).length; return {title: nameOf(c), num: String(n), cls: 'm-meeting', sub: chapterStatus(c) === 'has' ? 'State chapter' + (n > 1 ? ' + ' + (n - 1) + ' more' : '') : 'Local chapter only', onclick: () => selectState(c)}; }))),
      h('p', {class: 'note'}, 'No chapter where you live? ', h('a', {href: '/start-a-chapter/', text: 'Start one'}), '.'));
    return;
  }
  const list = compiledCodes();
  setPanel(...head({eyebrow: 'GOP Party', title: 'How to get in the room, state by state',
    lede: 'Every state party runs on its own rules. Pick a state to see how its Republican Party is organized, where the first seat is, and how to get in the room, straight from that party’s own rules or state law.'}),
    h('div', {class: 'count'}, h('strong', {text: String(list.length)}), h('span', {text: 'of 50 states compiled so far'})),
    h('div', {class: 'section'}, h('h3', {}, 'Compiled states', h('small', {text: String(list.length)})),
      rowList(list.map(c => ({title: nameOf(c), num: METHOD_SHORT[info(c).method], cls: 'm-' + info(c).method, sub: info(c).base_unit, onclick: () => selectState(c)})))),
    h('p', {class: 'note', text: 'Gold: the first seat is filled at a precinct meeting or caucus. Red: it is filled on the primary ballot. Other states show “not yet compiled” until their party’s rules are checked; nothing is estimated.'}),
    h('p', {class: 'note'}, 'Want to run for party leadership? Select your state on the map or search your address, then tap ', h('strong', {text: 'Want help running?'}), '.'));
}

/* ---------- state logos ----------
   war_map/logos/logos.json lists the lowercase postal codes that have a round logo (logos/<xx>.png, 256px, plus <xx>@2x.png, 512px).
   Made with scripts/make-state-logo.py. A state not in the list shows no image. */
function stateLogo(code) {
  const xx = code.toLowerCase();
  if (!logos.has(xx)) return null;
  const img = h('img', {class: 'state-logo', src: 'logos/' + xx + '.png', srcset: 'logos/' + xx + '.png 1x, logos/' + xx + '@2x.png 2x',
    alt: nameOf(code) + ' chapter logo', width: '64', height: '64', decoding: 'async'});
  img.addEventListener('error', () => img.remove());
  return img;
}

/* ---------- state content (shared by panel and modal) ---------- */
function chaptersBlock(code) {
  const list = chaptersIn(code), n = nameOf(code), st = chapterStatus(code);
  const kids = [h('h3', {}, st === 'none' ? 'No chapter yet' : 'Young Patriots in ' + n, list.length ? h('small', {text: String(list.length)}) : null)];
  if (list.length) {
    kids.push(h('div', {class: 'chap-rows'}, h('ul', {class: 'rows'}, list.map(c => h('li', {}, h('strong', {text: c.name}),
      h('small', {text: (LEVEL_LABEL[c.level] || c.level) + (c.area && c.level !== 'state' ? ' · ' + c.area : '')}),
      h('span', {}, c.x ? h('a', {href: 'https://x.com/' + c.x, target: '_blank', rel: 'noopener', text: '@' + c.x + ' ↗'}) : null,
        c.x_id ? h('a', {href: 'https://x.com/messages/compose?recipient_id=' + c.x_id, target: '_blank', rel: 'noopener', text: 'DM on X'}) : null))))));
    if (st === 'local') kids.push(h('div', {class: 'nochap'}, h('b', {text: 'No statewide chapter yet.'}), ' You could be the one to start it.'));
    kids.push(h('div', {class: 'actions'}, h('a', {class: 'btn', href: '/join/?state=' + code, text: 'Join in ' + n}), h('a', {class: 'btn ghost', href: '/start-a-chapter/?state=' + code, text: 'Start another chapter'})));
  } else {
    kids.push(h('div', {class: 'nochap'}, h('b', {text: 'No chapter yet — start one.'}), h('br'), 'There is no Young Patriots chapter listed for ' + n + '. You can be the first.'),
      h('div', {class: 'actions'}, h('a', {class: 'btn', href: '/start-a-chapter/?state=' + code, text: 'Start a chapter in ' + n}), h('a', {class: 'btn ghost', href: '/join/?state=' + code, text: 'Reach out to the national team'})));
  }
  return h('div', {class: 'section'}, kids);
}
function helpBox(code) {
  const n = nameOf(code), has = chaptersIn(code).length > 0;
  const body = 'Hello Young Patriots team,\n\nI want to run for party leadership in ' + n + '.\n\nName:\nX handle:\nCounty and precinct (if known):\n\nThank you!';
  return h('div', {class: 'ypnc-cta'}, h('h3', {text: 'Want help running?'}),
    h('p', {class: 'ypnc-copy', text: 'Reach out and we’ll help you coordinate people who can show up and vote for you' + (has ? ', and connect you with Young Patriots in ' + n : '') + '.'}),
    h('div', {class: 'ypnc-actions'}, h('a', {class: 'btn ypnc-btn', href: mailto('Running for party leadership: ' + n, body), text: 'Reach out to run →'}),
      h('a', {class: 'ypnc-dm', href: X_DM, target: '_blank', rel: 'noopener', text: 'DM @' + XH + ' on X'})),
    h('p', {class: 'note', text: EMAIL}));
}
function notYet(code) {
  const n = nameOf(code);
  const ask = 'Hello Young Patriots team,\n\nHere is the official link to the ' + n + ' Republican Party’s rules or plan of organization:\n\n[link]\n\nThank you!';
  return h('div', {class: 'notyet'}, h('b', {text: 'Rules for this state haven’t been compiled yet. Check with your state GOP.'}),
    h('p', {text: 'We add a state only from its party’s own rules or state election law, with the sources shown here.'}),
    h('a', {class: 'help-fill ypnc-gop', href: mailto('Party rules for ' + n, ask), text: 'Know where ' + n + '’s party rules are posted? Send us the link →'}));
}
const ladder = s => h('div', {class: 'section'}, h('h3', {text: 'How the party is organized'}),
  h('ol', {class: 'ladder'}, s.levels.map(l => h('li', {}, h('span', {class: 'lv', text: l.level}), h('b', {text: l.body}), h('p', {}, l.detail, cite(l.cite))))));
const steps = s => h('div', {class: 'section'}, h('h3', {text: 'How to get in the room'}),
  h('ol', {class: 'steps'}, s.steps.map((st, i) => h('li', {}, h('span', {class: 'n', 'aria-hidden': 'true', text: String(i + 1)}), h('div', {}, h('b', {text: st.title}), h('p', {}, st.body, cite(st.cite)))))),
  s.between_elections ? h('div', {class: 'callout'}, h('b', {text: s.between_elections.title}), s.between_elections.body, cite(s.between_elections.cite)) : null);
const dates = s => h('div', {class: 'section'}, h('h3', {text: 'Key dates'}),
  h('div', {class: 'dates'}, s.timing.map(t => h('div', {class: 'cv-event'}, h('div', {class: 'cv-kind', text: t.label}), h('p', {class: 'cv-when', text: t.value}), t.note ? h('p', {class: 'cv-detail'}, t.note, cite(t.cite)) : null))),
  h('p', {class: 'cv-confirm', text: 'Dates are set by the party each cycle. Anything not yet published shows as TBD. Always confirm with your county GOP.'}));
const deep = (s, code) => s.deep_link
  ? h('a', {class: 'deep', href: s.deep_link.url, target: '_blank', rel: 'noopener'}, h('b', {text: s.deep_link.label + ' ↗'}), h('span', {text: s.deep_link.note || ''}))
  : h('div', {class: 'deep soon'}, h('b', {text: 'Precinct-level map: coming soon'}), h('span', {text: 'Precinct maps need each state’s official precinct and voter files. ' + nameOf(code) + ' is on the list.'}));
/* One disclaimer for every compiled state guide (shown from rulesLine, so never on not-compiled states). */
const disclaimer = s => h('p', {class: 'disclaimer'}, 'Based on the best available information. Check with your state or county GOP to confirm. If you’ve found updated information, please ',
  h('a', {href: mailto('War Map update: ' + s.name, 'State: ' + s.name + '\nWhat should be updated (with a link to the source if you have one):\n'), text: 'let us know'}), '.');
const rulesLine = s => h('div', {class: 'rules-line'}, h('p', {text: s.rules_line}),
  h('ul', {}, s.sources.map(src => h('li', {}, h('a', {href: src.url, target: '_blank', rel: 'noopener', text: src.title + ' ↗'}), src.retrieved ? ' · retrieved ' + src.retrieved : '')),
    s.party?.site ? h('li', {}, h('a', {href: s.party.site, target: '_blank', rel: 'noopener', text: s.party.name + ' (official site) ↗'})) : null),
  s.caveats?.length ? h('p', {class: 'caveats'}, h('b', {text: 'Notes on this entry: '}), s.caveats.join(' ')) : null,
  disclaimer(s));

/* ---------- Chapters layer: chapter card (modal) and chapter panel ---------- */
const onChapters = () => state.layer === 'chapters';
function chapterCardBody(code) {
  const list = chaptersIn(code), n = nameOf(code), st = chapterStatus(code);
  if (list.length) {
    const kids = [h('div', {class: 'section'}, h('h3', {}, 'Official chapters in ' + n, h('small', {text: String(list.length)})),
      h('div', {class: 'chap-rows'}, h('ul', {class: 'rows'}, list.map(c => h('li', {}, h('strong', {text: c.name}),
        h('small', {text: (LEVEL_LABEL[c.level] || c.level) + (c.area && c.level !== 'state' && c.area !== n ? ' · ' + c.area : '')}),
        c.x ? h('span', {}, h('a', {href: 'https://x.com/' + c.x, target: '_blank', rel: 'noopener', text: '@' + c.x + ' ↗'})) : null)))))];
    if (st === 'local') kids.push(h('div', {class: 'nochap'}, h('b', {text: 'No statewide chapter yet.'}), ' You could be the one to start it.'));
    kids.push(h('div', {class: 'actions'},
      h('a', {class: 'btn', href: '/join/?state=' + code, text: 'Join in ' + n}),
      h('a', {class: 'btn ghost', href: '/start-a-chapter/?state=' + code, text: st === 'local' ? 'Start a state chapter' : 'Start a county or city chapter'})));
    kids.push(h('p', {class: 'note chap-contact'}, 'Questions? Email ', h('a', {href: 'mailto:' + EMAIL, text: EMAIL}), ' or message ',
      h('a', {href: 'https://x.com/' + XH, target: '_blank', rel: 'noopener', text: '@' + XH + ' on X'}), '.'));
    return kids;
  }
  const body = 'Hello Young Patriots team,\n\nI\'m in ' + n + ' and I\'d like to start a Young Patriots chapter.\n\nName:\nX handle:\nCity / county:\n\nThank you!';
  return [
    h('div', {class: 'nochap chap-start'}, h('b', {text: 'No chapter here yet. Start one.'}), h('br'),
      'There is no Young Patriots chapter listed for ' + n + ' yet. You can be the first to start one.'),
    h('div', {class: 'actions'}, h('a', {class: 'btn', href: '/start-a-chapter/?state=' + code, text: 'Start a chapter in ' + n})),
    h('p', {class: 'note chap-contact'}, 'Or reach the national team: email ',
      h('a', {href: mailto('Starting a chapter in ' + n, body), text: EMAIL}), ' or message ',
      h('a', {href: 'https://x.com/' + XH, target: '_blank', rel: 'noopener', text: '@' + XH + ' on X'}), '.')
  ];
}
function chapterCardContent(code) {
  const n = nameOf(code), list = chaptersIn(code), st = chapterStatus(code);
  const x = h('button', {type: 'button', class: 'back', 'aria-label': 'Close', text: '×', onclick: closeGuide});
  const top = h('div', {class: 'guide-head'}, stateLogo(code),
    h('div', {class: 'guide-titles'}, h('p', {class: 'eyebrow', text: 'Young Patriots chapters'}), h('h2', {id: 'guide-title', text: n}),
      list.length ? h('span', {class: 'guide-chip ok', text: st === 'has' ? 'State chapter' : 'Local chapter'}) : h('span', {class: 'guide-chip no', text: 'No chapter yet'})), x);
  const foot = h('div', {class: 'guide-foot'}, h('button', {type: 'button', class: 'btn ghost', text: 'See it on the map', onclick: () => { closeGuide(); fitState(code); }}),
    h('button', {type: 'button', class: 'btn ghost', text: 'Close', onclick: closeGuide}));
  return [top, h('div', {class: 'guide-body'}, chapterCardBody(code), foot)];
}
function renderChapterPanel(code) {
  const n = nameOf(code);
  setPanel(...head({eyebrow: 'Young Patriots chapters', title: n, back: () => goBack()}),
    h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn', text: 'Open the chapter card', onclick: () => openGuide(code)})),
    localBlock(code), chapterCardBody(code));
}

/* ---------- Chapters layer: a red dot for each city and county chapter, and its area outlined in gold inside the open state ----------
   Areas: data/chapter-areas.geojson (see data/CHAPTER-AREAS.md), matched to /data/chapters.json by id and state.
   A chapter with no entry there gets no dot; "Area" chapters (state-region) have no shape and stay as before. */
const C_DOT = '#e5484d';
const chapterById = id => chapters.find(c => c.id === id) || null;
const areaOf = c => areas.find(f => f.properties.id === c.id && f.properties.state === c.state) || null;
const localChapters = code => chaptersIn(code).filter(c => (c.level === 'city' || c.level === 'county' || c.level === 'state-region') && areaOf(c));
function chapterGeo() {
  const dots = [], shapes = [];
  for (const c of chapters) {
    if (c.level !== 'city' && c.level !== 'county' && c.level !== 'state-region') continue;
    const a = areaOf(c); if (!a) continue;
    const props = {id: c.id, state: c.state, label: c.area || c.name.replace(/^Young Patriots of /, '')};
    dots.push({type: 'Feature', properties: props, geometry: {type: 'Point', coordinates: a.properties.pt}});
    if (a.geometry) shapes.push({type: 'Feature', properties: props, geometry: a.geometry});
  }
  /* Draw counties first so cities inside them (such as Raleigh in Wake County) stay on top. */
  const countyFirst = list => [...list.filter(f => chapterById(f.properties.id)?.level === 'county'), ...list.filter(f => chapterById(f.properties.id)?.level !== 'county')];
  return {dots: {type: 'FeatureCollection', features: countyFirst(dots)}, shapes: {type: 'FeatureCollection', features: countyFirst(shapes)}};
}
function addChapterLayers() {
  const g = chapterGeo();
  map.addSource('chap-areas', {type: 'geojson', data: g.shapes});
  map.addSource('chap-dots', {type: 'geojson', data: g.dots});
  const none = ['==', ['get', 'state'], '\u0000'];
  map.addLayer({id: 'chap-area-fill', type: 'fill', source: 'chap-areas', filter: none, paint: {'fill-color': '#ffd166', 'fill-opacity': .2}});
  map.addLayer({id: 'chap-area-line', type: 'line', source: 'chap-areas', filter: none, paint: {'line-color': '#ffd166', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.8, 10, 3]}});
  /* county names for reference on the Chapters layer, shown from a lower zoom than the GOP Party layer's county-labels so phones see them */
  map.addLayer({id: 'chap-county-labels', type: 'symbol', source: 'county-labels', minzoom: 4,
    layout: {'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 8, 9, 12.5], 'text-font': ['Noto Sans Regular'], 'text-max-width': 8},
    paint: {'text-color': '#e7edf6', 'text-halo-color': '#0a1424', 'text-halo-width': 1.2}});
  map.addLayer({id: 'chap-dots', type: 'circle', source: 'chap-dots', paint: {
    'circle-color': C_DOT, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 4.5, 7, 6.5, 11, 8],
    'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.6}});
  map.addLayer({id: 'chap-dot-labels', type: 'symbol', source: 'chap-dots', filter: none,
    layout: {'text-field': ['get', 'label'], 'text-size': 12, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, 1.15], 'text-anchor': 'top', 'text-max-width': 8},
    paint: {'text-color': '#ffd166', 'text-halo-color': '#0a1424', 'text-halo-width': 1.4}});
  paintChapterLayers();
}
function paintChapterLayers() {
  if (!map?.getLayer('chap-dots')) return;
  const vis = onChapters() ? 'visible' : 'none', inState = ['==', ['get', 'state'], state.code || '\u0000'];
  for (const id of ['chap-area-fill', 'chap-area-line', 'chap-county-labels', 'chap-dots', 'chap-dot-labels']) map.setLayoutProperty(id, 'visibility', vis);
  map.setLayoutProperty('county-labels', 'visibility', onChapters() ? 'none' : 'visible');
  map.setFilter('chap-area-fill', inState); map.setFilter('chap-area-line', inState); map.setFilter('chap-dot-labels', inState);
}
function pickChapter(point) {
  if (!map.getLayer('chap-dots')) return null;
  const r = 9, box = [[point.x - r, point.y - r], [point.x + r, point.y + r]];
  const nearby = map.queryRenderedFeatures(box, {layers: ['chap-dots']});
  if (nearby.length > 1) {
    /* When nearby dots share a hit area, the closest one wins; a city wins an exact tie with a county. */
    const distance = f => { const p = map.project(f.geometry.coordinates); return Math.hypot(p.x - point.x, p.y - point.y); };
    const isCounty = f => chapterById(f.properties.id)?.level === 'county' ? 1 : 0;
    nearby.sort((a, b) => distance(a) - distance(b) || isCounty(a) - isCounty(b));
  }
  if (nearby.length) return nearby[0];
  const hits = map.queryRenderedFeatures(point, {layers: ['chap-area-fill']});
  return hits.find(f => chapterById(f.properties.id)?.level !== 'county') || hits[0] || null;
}
function localBlock(code) {
  const list = localChapters(code);
  if (!list.length) return null;
  return h('div', {class: 'section'}, h('h3', {}, 'City, county and area chapters', h('small', {text: String(list.length)})),
    h('p', {class: 'note', text: 'Tap a red dot or a gold outline on the map, or pick one here. Other county lines are shown for reference.'}),
    rowList(list.map(c => ({title: c.name, num: c.level === 'county' ? 'County' : c.level === 'state-region' ? 'Area' : 'City', cls: 'm-meeting', sub: whereOf(c), onclick: () => openChapter(c.id)}))));
}
const whereOf = c => [c.area || c.name.replace(/^Young Patriots of /, ''), nameOf(c.state)].filter(Boolean).join(', ');
function areaNote(a) {
  const k = a?.properties.kind, l = a?.properties.label || '';
  if (k === 'city') return 'Outline: ' + l + ' limits (U.S. Census Bureau, 2024).';
  if (k === 'county') return 'Outline: ' + l + ' (U.S. Census Bureau, 2024).';
  if (k === 'area') return 'Outline: ' + l + ' (U.S. Census Bureau, 2024).';
  if (k === 'cdp') return 'Outline: ' + l + ' (U.S. Census Bureau, 2024).';
  if (k === 'point') return 'The dot marks ' + l + '. It has no official boundary, so no outline is drawn.';
  return null;
}
function chapterOneContent(c) {
  const n = nameOf(c.state), a = areaOf(c);
  const x = h('button', {type: 'button', class: 'back', 'aria-label': 'Close', text: '\u00d7', onclick: closeGuide});
  const top = h('div', {class: 'guide-head'},
    h('div', {class: 'guide-titles'}, h('p', {class: 'eyebrow', text: 'Young Patriots chapter'}), h('h2', {id: 'guide-title', text: c.name}),
      h('span', {class: 'guide-chip ok', text: LEVEL_LABEL[c.level] || c.level})), x);
  const body = [
    h('div', {class: 'section'}, h('h3', {text: whereOf(c)}),
      h('div', {class: 'chap-rows'}, h('ul', {class: 'rows'}, h('li', {}, h('strong', {text: c.name}),
        h('small', {text: LEVEL_LABEL[c.level] || c.level}),
        h('span', {}, c.x ? h('a', {href: 'https://x.com/' + c.x, target: '_blank', rel: 'noopener', text: '@' + c.x + ' \u2197'}) : null,
          c.x_id ? h('a', {href: 'https://x.com/messages/compose?recipient_id=' + c.x_id, target: '_blank', rel: 'noopener', text: 'DM on X'}) : null))))),
    areaNote(a) ? h('p', {class: 'note', text: areaNote(a)}) : null,
    h('div', {class: 'actions'}, h('a', {class: 'btn', href: '/join/?state=' + c.state, text: 'Join in ' + n}),
      h('button', {type: 'button', class: 'btn ghost', text: 'All chapters in ' + n, onclick: () => openGuide(c.state)})),
    h('p', {class: 'note chap-contact'}, 'Questions? Email ', h('a', {href: 'mailto:' + EMAIL, text: EMAIL}), ' or message ',
      h('a', {href: 'https://x.com/' + XH, target: '_blank', rel: 'noopener', text: '@' + XH + ' on X'}), '.')];
  const foot = h('div', {class: 'guide-foot'}, h('button', {type: 'button', class: 'btn ghost', text: 'Close', onclick: closeGuide}));
  return [top, h('div', {class: 'guide-body'}, body, foot)];
}
function openChapter(id) {
  const c = chapterById(id); if (!c) return;
  popup.remove();
  if (state.code !== c.state) selectState(c.state, {open: false});
  showDialog(chapterOneContent(c));
}

/* ---------- share ---------- */
const shareLink = code => location.origin + location.pathname + '?state=' + code;
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back */ }
  const ta = h('textarea', {style: 'position:fixed;top:-1000px;opacity:0', readonly: true}); ta.value = text;
  document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}
/* Share: on phones the native share sheet with the state's two cards (1080 x 1350 PNGs, drawn by war-map-cards.js, loaded on first use);
   elsewhere, or if sharing files isn't supported, both cards download. States without a compiled guide share the link only. */
let cardsP = null;
function loadCards() {
  if (!cardsP) cardsP = new Promise((resolve, reject) => {
    const sc = h('script', {src: '/war_map/war-map-cards.js?v=20261216-wm14'});
    sc.onload = () => window.YPACards ? resolve(window.YPACards) : reject(Error('cards'));
    sc.onerror = () => { cardsP = null; sc.remove(); reject(Error('cards')); };
    document.head.append(sc);
  });
  return cardsP;
}
const cardCtx = code => ({code, name: nameOf(code), s: info(code), shape: byCode.get(code), counties: drill.code === code && drill.counties.length ? drill.counties : null,
  method: METHOD, email: EMAIL, x: XH, site: 'youngpatriotsamerica.com/war_map', colors: {meeting: C_MEETING, ballot: C_BALLOT}});
function downloadFile(file) {
  const url = URL.createObjectURL(file), a = h('a', {href: url, download: file.name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}
const areaLink = (code, county, precinct) => location.origin + location.pathname + '?state=' + code + (county ? '&county=' + county : '') + (county && precinct ? '&precinct=' + encodeURIComponent(precinct) : '');
function areaCtx(code, level) {
  const c = state.county, pf = level === 'precinct' ? drill.precincts.find(f => f.properties.id === state.precinct) : null;
  return {...cardCtx(code), level: pf ? 'precinct' : 'county', county: c, countyName: countyName(c), countyFeature: drill.byC.get(c) || null,
    precincts: drill.precincts.length ? drill.precincts : null, precinctFeature: pf || null, precinctId: pf?.properties.id,
    precinctTitle: pf ? precinctTitle(pf.properties) : null, precinctPseudo: !!pf?.properties.ps};
}
async function shareCards(code, level) {
  const lib = await loadCards();
  const area = (level === 'county' || level === 'precinct') && state.county && drill.code === code;
  const ctx = area ? areaCtx(code, level) : cardCtx(code);
  const files = await lib.files(ctx);
  const place = ctx.level === 'precinct' ? ctx.precinctTitle + ', ' + ctx.countyName : ctx.level === 'county' ? ctx.countyName : nameOf(code);
  const data = {title: 'War Map \u00b7 ' + place, text: 'How to get in the room in ' + place + (ctx.level ? ', ' + nameOf(code) : '') + ': ' + info(code).base_unit + '. @' + XH,
    url: ctx.level ? areaLink(code, ctx.county, ctx.level === 'precinct' ? ctx.precinctId : null) : shareLink(code)};
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({files})) {
    try { await navigator.share({...data, files}); return 'Shared'; }
    catch (e) { if (e.name === 'AbortError') return ''; /* otherwise download */ }
  }
  for (const f of files) { downloadFile(f); await new Promise(r => setTimeout(r, 400)); }
  return 'Downloaded 2 images (1 of 2 and 2 of 2)';
}
function shareControl(code, compact) {
  const level = compact === 'county' || compact === 'precinct' ? compact : null;
  const link = level ? areaLink(code, state.county, level === 'precinct' ? state.precinct : null) : shareLink(code), s = info(code), cardsOk = s?.status === 'compiled';
  const msg = h('span', {class: 'share-msg', role: 'status'});
  const say = t => { msg.textContent = t || ''; };
  const run = (btn, label, fn) => async () => { btn.disabled = true; say(label); try { say(await fn()); } catch (e) { console.warn(e); say('Something went wrong. Try again.'); } btn.disabled = false; };
  const share = h('button', {type: 'button', class: 'btn ghost share-btn', text: cardsOk ? 'Share cards' : 'Share'});
  const copy = h('button', {type: 'button', class: 'btn ghost', text: 'Copy link'});
  share.onclick = cardsOk ? run(share, 'Making cards\u2026', () => shareCards(code, level)) : run(share, '', async () => {
    const data = {title: 'War Map \u00b7 ' + nameOf(code), text: 'How to get in the room in ' + nameOf(code) + '. @' + XH, url: link};
    if (matchMedia('(pointer: coarse)').matches && navigator.share) { try { await navigator.share(data); return 'Shared'; } catch (e) { if (e.name === 'AbortError') return ''; } }
    return (await copyText(link)) ? 'Link copied' : 'Copy this link: ' + link;
  });
  copy.onclick = run(copy, '', async () => (await copyText(link)) ? 'Link copied' : 'Copy this link: ' + link);
  const what = level === 'precinct' ? 'this precinct' : level === 'county' ? countyName(state.county) : nameOf(code) + '\u2019s guide';
  return h('div', {class: 'share' + (compact === true ? ' share-guide' : '') + (level ? ' share-' + level : '')}, share, compact === true ? null : copy, msg,
    cardsOk && compact !== true ? h('p', {class: 'share-note', text: 'Share cards: two images for ' + what + ', sized for X and Instagram.'}) : null);
}

/* ---------- select a state: modal first, panel behind ---------- */
function selectState(code, {fly = true, open = true, county = null, precinct = null} = {}) {
  if (!byCode.has(code)) return;
  if (onTargets()) {
    if (state.ptChamber === 'senate') { selectSenateState(code, {fly}); return; }
    if (fly) fitState(code);
    return;
  }
  if (onChapters()) { county = null; precinct = null; }
  state.code = code;
  markState(code);
  drillState(code, county, precinct);
  syncUrl();
  if (fly && !county) fitState(code);
  renderState(code);
  if (open && !county) openGuide(code);
}
function renderState(code) {
  if (onTargets()) { renderSenateState(code); return; }
  if (state.county && drill.code === code && drill.byC.has(state.county)) { renderCounty(code, state.county); return; }
  if (onChapters()) { renderChapterPanel(code); return; }
  const s = info(code), n = nameOf(code), back = () => goBack();
  const kids = [...head({eyebrow: 'State party guide', title: n, back,
    lede: s ? s.party.name + ' · ' + (s.method === 'ballot' ? 'First seat filled on the primary ballot' : code === 'NC' ? 'First seat filled at a precinct meeting' : 'First seat filled at a precinct meeting or caucus') : 'Party rules not yet compiled'}), shareControl(code)];
  if (s) {
    kids.push(h('p', {class: 'state-status m-' + s.method}, h('i'), code === 'NC' && s.method === 'meeting' ? 'Seats filled at a precinct meeting' : METHOD[s.method]),
      h('p', {class: 'base'}, h('span', {text: 'Where it starts'}), s.base_unit),
      h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn', text: 'How to get in the room', onclick: () => openGuide(code)}),
        s.deep_link ? h('a', {class: 'btn ghost', href: s.deep_link.url, target: '_blank', rel: 'noopener', text: 'Precinct map ↗'}) : null),
      drillBlock(code), steps(s), dates(s), helpBox(code), deep(s, code), chaptersBlock(code), rulesLine(s));
  } else {
    kids.push(notYet(code), h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn ghost', text: 'Open the state guide', onclick: () => openGuide(code)})), drillBlock(code), helpBox(code), chaptersBlock(code));
  }
  setPanel(kids);
}
function goBack() { state.code = null; clearDrill(); markState(null); clearMarker(); syncUrl(); renderHome(); }

function guideContent(code) {
  if (onChapters()) return chapterCardContent(code);
  const s = info(code), n = nameOf(code);
  const x = h('button', {type: 'button', class: 'back', 'aria-label': 'Close', text: '×', onclick: closeGuide});
  const top = h('div', {class: 'guide-head'}, h('div', {class: 'guide-titles'}, h('p', {class: 'eyebrow', text: 'State party guide'}), h('h2', {id: 'guide-title', text: n}),
    s?.status === 'compiled' ? h('span', {class: 'guide-chip ok', text: 'Compiled from official sources'}) : !s ? h('span', {class: 'guide-chip no', text: 'Not yet compiled'}) : null), x);
  const foot = h('div', {class: 'guide-foot'}, s?.status === 'compiled' ? shareControl(code, true) : null,
    h('button', {type: 'button', class: 'btn ghost', text: 'See counties and precincts', onclick: () => { closeGuide(); fitState(code); }}),
    h('button', {type: 'button', class: 'btn ghost', text: 'Close', onclick: closeGuide}));
  if (!s) return [top, h('div', {class: 'guide-body'}, notYet(code), helpBox(code), chaptersBlock(code), foot)];
  return [top, h('div', {class: 'guide-body'},
    h('p', {class: 'lede', style: 'font-size:.92rem;color:#d6deea', text: s.summary}),
    h('p', {class: 'base'}, h('span', {text: 'Where it starts'}), s.base_unit),
    ladder(s), steps(s), dates(s), deep(s, code), helpBox(code), rulesLine(s), foot)];
}
function openGuide(code) { showDialog(guideContent(code)); }
function showDialog(content) {
  const d = $('guide');
  const inner = h('div', {class: 'guide-in', tabindex: '-1'}, content);
  d.replaceChildren(inner);
  if (!d.open) d.showModal ? d.showModal() : d.setAttribute('open', '');
  inner.scrollTop = 0; inner.focus({preventScroll: true});
}
function closeGuide() { const d = $('guide'); if (d.open) d.close ? d.close() : d.removeAttribute('open'); }
/* A guide opened by a search: when it closes (X, Close, backdrop, Escape), land on the map. */
let fromSearch = false;

/* ---------- Primary Targets layer (120th Congress House & Senate) ---------- */
function ordinal(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return n;
  const s = ['th', 'st', 'nd', 'rd'], v = num % 100;
  return num + (s[(v - 20) % 10] || s[v] || s[0]);
}
function districtLongTitle(d) {
  return d.district === 'AL' ? d.state_name + ' At-Large' : d.state_name + '’s ' + ordinal(d.district) + ' District';
}
async function ensurePrimaryTargets() {
  if (ptData && ptGeo) return true;
  if (!ptLoadPromise) {
    ptLoadPromise = Promise.all([
      json('data/primary-targets.json?v=' + PT_V),
      json('data/primary-targets-house.geojson?v=' + PT_V),
    ]).then(([d, g]) => {
      ptData = d; ptGeo = g;
      map?.getSource('pt-house')?.setData(ptGeo);
      return true;
    }).catch(e => { ptLoadPromise = null; throw e; });
  }
  return ptLoadPromise;
}
function addPrimaryTargetLayers() {
  const before = map.getLayer('state-labels') ? 'state-labels' : undefined;
  const hover = (on, off) => ['case', ['boolean', ['feature-state', 'hover'], false], on, off];
  const sel = (on, off) => ['case', ['boolean', ['feature-state', 'selected'], false], on, off];
  map.addSource('pt-house', {type: 'geojson', data: emptyFC(), promoteId: 'id'});
  map.addLayer({id: 'pt-house-fill', type: 'fill', source: 'pt-house', layout: {visibility: 'none'}, paint: {
    'fill-color': sel('#e0484c', hover('#dc464a', C_PT_HOUSE)),
    'fill-opacity': sel(.92, hover(.88, .78))}}, before);
  map.addLayer({id: 'pt-house-line', type: 'line', source: 'pt-house', layout: {visibility: 'none'}, paint: {
    'line-color': sel('#ffd166', '#162133'),
    'line-width': ['interpolate', ['linear'], ['zoom'], 3, sel(2.4, .65), 7, sel(3.2, 1.3)],
    'line-opacity': sel(1, .85)}}, before);
  map.addLayer({id: 'pt-house-hover', type: 'line', source: 'pt-house', layout: {visibility: 'none'}, paint: {
    'line-color': '#ffffff', 'line-width': 2, 'line-opacity': hover(.95, 0)}}, before);
}
function setPtHover(id) {
  if (!map?.getSource('pt-house')) return;
  if (ptHover && ptHover !== id) map.setFeatureState({source: 'pt-house', id: ptHover}, {hover: false});
  ptHover = id;
  if (id) map.setFeatureState({source: 'pt-house', id}, {hover: true});
}
let ptSelectedId = null;
function markDistrict(id) {
  if (ptSelectedId && map?.getSource('pt-house')) map.setFeatureState({source: 'pt-house', id: ptSelectedId}, {selected: false});
  ptSelectedId = id;
  if (id && map?.getSource('pt-house')) map.setFeatureState({source: 'pt-house', id}, {selected: true});
}
function paintPrimaryTargetLayers() {
  const showHouse = onTargets() && state.ptChamber === 'house';
  const v = showHouse ? 'visible' : 'none';
  for (const id of ['pt-house-fill', 'pt-house-line', 'pt-house-hover']) {
    if (map?.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
  }
  const tog = $('pt-toggle');
  if (tog) {
    tog.hidden = !onTargets();
    tog.querySelectorAll('[data-chamber]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.chamber === state.ptChamber)));
  }
}
function voteBreakdownBlock(rec, opts = {}) {
  const cands = rec.candidates || [];
  const total = rec.total_votes || cands.reduce((a, c) => a + (c.votes || 0), 0);
  const bar = h('div', {class: 'pt-bar', 'aria-hidden': 'true'},
    cands.filter(c => (c.pct || 0) > 0).map(c => h('i', {style: 'width:' + Math.max(1.5, c.pct) + '%;background:' + (PARTY_COLOR[c.party] || '#7d8fa8')})));
  const tbl = h('table', {class: 'votes'},
    h('thead', {}, h('tr', {}, h('th', {text: 'Candidate'}), h('th', {text: 'Votes'}), h('th', {text: 'Share'}))),
    h('tbody', {},
      cands.map(c => h('tr', {},
        h('td', {}, h('span', {class: 'dot', style: 'background:' + (PARTY_COLOR[c.party] || '#7d8fa8')}), c.name + (c.party ? ' (' + c.party + ')' : '')),
        h('td', {text: Number(c.votes || 0).toLocaleString('en-US')}),
        h('td', {text: (c.pct != null ? Number(c.pct).toFixed(1) : (total ? (100 * c.votes / total).toFixed(1) : '0.0')) + '%'}))),
      h('tr', {class: 'total'}, h('td', {text: 'Total votes'}), h('td', {text: Number(total).toLocaleString('en-US')}), h('td', {text: ''}))));
  const mPct = rec.margin_pct != null ? Number(rec.margin_pct).toFixed(1) + '%' : '';
  const mVotes = rec.margin_votes != null ? '+' + Number(rec.margin_votes).toLocaleString('en-US') + ' votes' : '';
  const marginLine = h('div', {class: 'pt-margin-line'},
    h('span', {text: opts.electionLabel || 'Nov 3, 2026 General Election'}),
    h('b', {text: 'R +' + mPct + (mVotes ? ' (' + mVotes + ')' : '')}));
  return [bar, tbl, marginLine, rec.note ? h('p', {class: 'pt-note', text: rec.note}) : null];
}
function ptChamberToggleInline() {
  return h('div', {class: 'pt-chamber-row', role: 'group', 'aria-label': 'Chamber'},
    h('button', {type: 'button', 'aria-pressed': String(state.ptChamber === 'house'), text: 'House (175)', onclick: () => setPtChamber('house')}),
    h('button', {type: 'button', 'aria-pressed': String(state.ptChamber === 'senate'), text: 'Senate (44)', onclick: () => setPtChamber('senate')}));
}
function selectDistrict(id, {fly = true} = {}) {
  const d = ptData?.house?.[id];
  if (!d) return;
  state.district = id;
  state.code = null;
  markState(null);
  markDistrict(id);
  if (fly && d.bbox) {
    map.fitBounds([[d.bbox[0], d.bbox[1]], [d.bbox[2], d.bbox[3]]], {padding: padding(), maxZoom: 7.5, duration: motion()});
  }
  syncUrl();
  renderDistrictPanel(d);
}
function renderDistrictPanel(d) {
  setPanel(
    ...head({eyebrow: 'Primary Targets · 120th Congress (House)', title: d.id + ' · ' + districtLongTitle(d), back: () => { state.district = null; markDistrict(null); syncUrl(); renderTargetsHome(); }}),
    h('div', {class: 'pt-card'},
      h('div', {class: 'pt-rep-head'},
        h('h3', {class: 'pt-rep-name', text: d.rep}),
        h('span', {class: 'pt-chip r', text: 'Republican'})),
      h('div', {class: 'pt-meta-row'},
        h('span', {class: 'pt-chip', text: d.incumbent ? 'Incumbent re-elected' : 'Incoming representative'}),
        h('span', {class: 'pt-chip', text: '2026 General · ' + d.total_votes.toLocaleString('en-US') + ' votes'})),
      ...voteBreakdownBlock(d, {electionLabel: 'Nov 3, 2026 General Election'})),
    h('p', {class: 'note', text: 'Source: Official 2026 general election results compiled from state election authorities via Wikipedia and AP News. District outlines use U.S. Census Bureau 119th Congress cartographic boundaries.'}));
}
function selectSenateState(code, {fly = true} = {}) {
  const sens = ptData?.senate?.[code];
  if (!sens?.length) return;
  state.code = code;
  state.district = null;
  markDistrict(null);
  markState(code);
  if (fly) fitState(code);
  syncUrl();
  renderSenateState(code);
}
function renderSenateState(code) {
  const sens = ptData?.senate?.[code] || [], n = nameOf(code);
  if (!sens.length) { renderTargetsHome(); return; }
  const cards = sens.map(s => {
    const eType = s.last_election_type === 'special' ? 'Special Election' : 'General Election';
    const clsRoman = s.class === 1 ? 'Class I' : s.class === 2 ? 'Class II' : 'Class III';
    return h('div', {class: 'pt-card'},
      h('div', {class: 'pt-rep-head'},
        h('h3', {class: 'pt-rep-name', text: s.name}),
        h('span', {class: 'pt-chip r', text: 'Republican'})),
      h('div', {class: 'pt-meta-row'},
        h('span', {class: 'pt-chip next', text: 'Next up: ' + s.next_election}),
        h('span', {class: 'pt-chip', text: clsRoman + ' · Last elected ' + s.last_election_year})),
      ...voteBreakdownBlock(s, {electionLabel: s.last_election_year + ' ' + eType}));
  });
  setPanel(
    ...head({eyebrow: 'Primary Targets · 120th Congress (Senate)', title: n,
      lede: sens.length + ' Republican U.S. Senator' + (sens.length > 1 ? 's' : '') + ' in the 120th Congress.',
      back: () => { state.code = null; markState(null); syncUrl(); renderTargetsHome(); }}),
    ...cards,
    h('p', {class: 'note', text: 'Source: Official general/special election results (2026, 2024, or 2022) compiled from state election authorities via Wikipedia and AP News.'}));
}
function renderTargetsHome() {
  if (!ptData) {
    setPanel(...head({eyebrow: 'Primary Targets', title: '120th Congress Republican Seats'}),
      h('p', {class: 'lede', text: 'Loading congressional districts and election results…'}));
    return;
  }
  const m = ptData.meta;
  if (state.ptChamber === 'senate') {
    const codes = Object.keys(ptData.senate).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const q = ptFilterText.trim().toLowerCase();
    const filtered = q ? codes.filter(c => {
      const sens = ptData.senate[c];
      return nameOf(c).toLowerCase().includes(q) || c.toLowerCase().includes(q) || sens.some(s => s.name.toLowerCase().includes(q) || String(s.next_election).includes(q));
    }) : codes;
    const listWrap = h('div', {id: 'pt-list'}, rowList(filtered.map(c => {
      const sens = ptData.senate[c];
      return {
        title: nameOf(c),
        num: sens.length + ' GOP',
        cls: sens.length >= 2 ? 'm-ballot' : 'm-meeting',
        sub: sens.map(s => s.name + ' (’' + String(s.next_election).slice(2) + ')').join(' · '),
        onclick: () => selectSenateState(c)
      };
    })));
    const input = h('input', {class: 'pt-filter', type: 'search', value: ptFilterText, placeholder: 'Filter by state, senator, or year (2028, 2030, 2032)…', 'aria-label': 'Filter Republican Senate states',
      oninput: e => { ptFilterText = e.target.value; renderTargetsHome(); const el = document.querySelector('.pt-filter'); if (el) { el.focus(); el.setSelectionRange(ptFilterText.length, ptFilterText.length); } }});
    setPanel(
      ...head({eyebrow: 'Primary Targets · 120th Congress', title: 'Republican Senate Seats',
        lede: 'Every Republican U.S. Senator in the 120th Congress (post-November 2026 midterms). Tap any shaded state on the map or below to view Senator details and vote totals.'}),
      ptChamberToggleInline(),
      h('div', {class: 'pt-stats'},
        h('div', {class: 'pt-stat'}, h('b', {text: String(m.senate_gop_seats)}), h('span', {text: 'GOP Senators (of ' + m.senate_total_seats + ')'})),
        h('div', {class: 'pt-stat'}, h('b', {text: String(m.senate_gop_states)}), h('span', {text: 'States (17 with 2, 10 with 1)'}))),
      input,
      h('div', {class: 'section'}, h('h3', {}, 'States with GOP Senators', h('small', {text: String(filtered.length)})), listWrap));
    return;
  }
  const all = Object.values(ptData.house);
  const q = ptFilterText.trim().toLowerCase();
  const filtered = q ? all.filter(d => d.id.toLowerCase().includes(q) || d.rep.toLowerCase().includes(q) || d.state_name.toLowerCase().includes(q)) : all;
  const listWrap = h('div', {id: 'pt-list'}, rowList(filtered.map(d => ({
    title: d.id + ' · ' + d.rep,
    num: 'R +' + Number(d.margin_pct).toFixed(1) + '%',
    cls: 'm-ballot',
    sub: d.state_name + ' · ' + d.total_votes.toLocaleString('en-US') + ' votes',
    onclick: () => selectDistrict(d.id)
  }))));
  const input = h('input', {class: 'pt-filter', type: 'search', value: ptFilterText, placeholder: 'Filter by district (NC-07), state, or representative…', 'aria-label': 'Filter Republican House districts',
    oninput: e => { ptFilterText = e.target.value; renderTargetsHome(); const el = document.querySelector('.pt-filter'); if (el) { el.focus(); el.setSelectionRange(ptFilterText.length, ptFilterText.length); } }});
  setPanel(
    ...head({eyebrow: 'Primary Targets · 120th Congress', title: 'Republican House Seats',
      lede: 'Every Republican U.S. House seat won in the November 3, 2026 midterms. Tap any highlighted district on the map or pick one below to see the representative and 2026 vote totals.'}),
    ptChamberToggleInline(),
    h('div', {class: 'pt-stats'},
      h('div', {class: 'pt-stat'}, h('b', {text: String(m.house_gop_seats)}), h('span', {text: 'GOP House seats (of ' + m.house_total_seats + ')'})),
      h('div', {class: 'pt-stat'}, h('b', {text: String(m.house_gop_states)}), h('span', {text: 'States represented'}))),
    input,
    h('div', {class: 'section'}, h('h3', {}, 'Republican Districts', h('small', {text: String(filtered.length)})), listWrap));
}
async function setPtChamber(ch) {
  if (ch !== 'house' && ch !== 'senate') return;
  state.ptChamber = ch;
  state.district = null;
  state.code = null;
  ptFilterText = '';
  markState(null);
  markDistrict(null);
  map?.fitBounds(US_BOUNDS, {padding: padding(), duration: motion()});
  await ensurePrimaryTargets().catch(console.warn);
  paintStates();
  paintPrimaryTargetLayers();
  legend();
  syncUrl();
  renderTargetsHome();
}

/* ---------- URL, layers ---------- */
function syncUrl() {
  const q = new URLSearchParams();
  if (state.layer !== 'rules') q.set('layer', state.layer);
  if (state.layer === 'targets') {
    if (state.ptChamber !== 'house') q.set('chamber', state.ptChamber);
    if (state.district) q.set('district', state.district);
    else if (state.code) q.set('state', state.code);
  } else {
    if (state.code) q.set('state', state.code);
    if (state.code && state.county) q.set('county', state.county);
    if (state.code && state.county && state.precinct) q.set('precinct', state.precinct);
  }
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
}
function setTabs() { document.querySelectorAll('[data-layer]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layer === state.layer))); }
function setLayer(l) {
  state.layer = l;
  if (l === 'targets') {
    clearDrill();
    closeGuide();
    state.county = null; state.precinct = null;
    if (state.ptChamber === 'house') { state.code = null; markState(null); }
    setTabs(); paintChapterLayers(); paintPrimaryTargetLayers(); legend(); syncUrl();
    if (!ptData) {
      renderTargetsHome();
      ensurePrimaryTargets().then(() => {
        if (!onTargets()) return;
        paintStates(); paintPrimaryTargetLayers(); legend();
        if (state.district && ptData.house[state.district]) selectDistrict(state.district, {fly: true});
        else if (state.ptChamber === 'senate' && state.code && ptData.senate[state.code]) selectSenateState(state.code, {fly: false});
        else renderTargetsHome();
      }).catch(e => { console.warn(e); setPanel(h('p', {class: 'lede', text: 'Could not load Primary Targets data. Please reload.'})); });
      return;
    }
    paintStates(); paintChapterLayers(); paintPrimaryTargetLayers(); legend();
    if (state.district && ptData.house[state.district]) renderDistrictPanel(ptData.house[state.district]);
    else if (state.ptChamber === 'senate' && state.code && ptData.senate[state.code]) renderSenateState(state.code);
    else renderTargetsHome();
    return;
  }
  state.district = null; markDistrict(null);
  if (l === 'chapters' && state.county) { drill.seq++; state.county = null; clearPrecincts(); paintCountyFocus(); updateDrillCtl(); if (state.code) fitState(state.code); }
  setTabs(); paintStates(); paintChapterLayers(); paintPrimaryTargetLayers(); legend(); syncUrl();
  if (state.code) { renderState(state.code); if ($('guide').open) openGuide(state.code); } else renderHome();
}

/* ---------- Search (same flow as NC: local names, Esri suggest at 4+ characters, Esri lookup) ---------- */
const searchInput = $('search-input'), list = $('suggestions');
let suggestions = [], localSug = [], remoteSug = [], active = -1, geocoding, remoteTimer, remoteCtl, remoteHint = '';
const ESRI = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/';
const normalize = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const looksLikeAddress = q => /^\d+[\w-]*\s+\S/.test(q) || /^\d{5}(-\d{4})?$/.test(q);
function closeList() { clearTimeout(remoteTimer); remoteCtl?.abort(); list.hidden = true; searchInput.setAttribute('aria-expanded', 'false'); searchInput.removeAttribute('aria-activedescendant'); active = -1; }
function highlight(i) {
  active = i;
  [...list.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
  if (i >= 0) { searchInput.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({block: 'nearest'}); }
}
function renderList() {
  suggestions = [...localSug, ...remoteSug];
  const kids = suggestions.map((r, i) => h('li', {id: 'sg-' + i, role: 'option', 'aria-selected': 'false', onmousedown: e => { e.preventDefault(); choose(r); }}, r.name, h('small', {text: r.type + ' \u00b7 ' + r.context})));
  if (remoteHint) kids.push(h('li', {class: 'sg-hint', role: 'presentation', text: remoteHint}));
  list.replaceChildren(...kids);
  const open = kids.length > 0;
  list.hidden = !open;
  searchInput.setAttribute('aria-expanded', String(open));
  searchInput.removeAttribute('aria-activedescendant');
  active = -1;
  if (open) requestAnimationFrame(keepListVisible);
}
function keepListVisible() {
  if (list.hidden) return;
  const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : innerHeight;
  const over = list.getBoundingClientRect().bottom - bottom + 12;
  if (over > 0) window.scrollBy({top: over, behavior: 'smooth'});
}
function stateRows() {
  return states.map(f => ({type: 'State', name: f.properties.name, code: f.properties.code, context: isCompiled(f.properties.code) ? 'Party rules compiled' : 'Open the state', key: normalize(f.properties.name), abbr: f.properties.code.toLowerCase()}));
}
function suggest() {
  const raw = searchInput.value.trim(), q = normalize(raw);
  clearTimeout(remoteTimer); remoteCtl?.abort();
  remoteSug = []; remoteHint = '';
  if (q.length < 2) { localSug = []; suggestions = []; closeList(); return; }
  if (looksLikeAddress(raw)) localSug = [];
  else {
    const rank = r => r.abbr === q ? 0 : r.key === q ? 0 : r.key.startsWith(q) ? 1 : 2;
    localSug = stateRows().filter(r => r.abbr === q || r.key.startsWith(q) || r.key.includes(' ' + q)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, 5);
  }
  renderList();
  if (raw.length >= 4) remoteTimer = setTimeout(() => addressSuggest(raw), 300);
}
/* Type-ahead addresses, ZIP codes and cities from Esri's /suggest, limited to the United States. */
async function addressSuggest(raw) {
  remoteCtl?.abort();
  const ctl = remoteCtl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  const addr = looksLikeAddress(raw);
  try {
    const query = new URLSearchParams({text: raw, countryCode: 'USA', category: 'Address,Postal,Populated Place', maxSuggestions: '10', f: 'json'});
    const r = await fetch(ESRI + 'suggest?' + query, {signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!r.ok) throw Error('suggest');
    const data = await r.json();
    if (ctl !== remoteCtl || searchInput.value.trim() !== raw) return;
    const seen = new Set();
    const rows = (data.suggestions || []).filter(x => x.magicKey && !x.isCollection && /,\s*USA$/.test(x.text)).map(x => {
      const t = x.text.replace(/,\s*USA$/, '');
      const street = /^\d+\s/.test(t), zip = /^\d{5}\b/.test(t);
      return {type: street ? 'Address' : zip ? 'ZIP code' : 'Place', name: t, magicKey: x.magicKey, context: 'Open this state'};
    }).filter(x => !seen.has(x.name) && seen.add(x.name)).slice(0, addr ? 6 : 5);
    remoteSug = rows;
    remoteHint = !rows.length && addr ? 'Keep typing your full street address' : '';
    renderList();
  } catch (e) {
    if (ctl !== remoteCtl || searchInput.value.trim() !== raw) return;
    remoteSug = []; remoteHint = addr ? 'Keep typing your full street address, then press Find' : '';
    renderList();
  } finally { clearTimeout(timer); }
}
function choose(r) {
  closeList();
  searchInput.value = r.name;
  status('');
  if (r.magicKey) return geocode(r.name, r.magicKey);
  if (r.code) { clearMarker(); selectState(r.code); fromSearch = true; return revealMap(); }
}
function clearMarker() { marker?.remove(); marker = null; }
async function geocode(text, magicKey) {
  geocoding?.abort();
  const controller = geocoding = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  status('Finding ' + text + '…');
  try {
    const query = new URLSearchParams({SingleLine: text, sourceCountry: 'USA', outFields: 'Addr_type,RegionAbbr', outSR: '4326', maxLocations: '6', f: 'json'});
    if (magicKey) query.set('magicKey', magicKey);
    const r = await fetch(ESRI + 'findAddressCandidates?' + query, {signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!r.ok) throw Error('geocode');
    const result = await r.json();
    if (controller !== geocoding) return;
    const found = (result.candidates || []).filter(c => byCode.has(c.attributes?.RegionAbbr) && Number.isFinite(c.location?.x)).sort((a, b) => b.score - a.score);
    const best = found[0];
    if (!best || best.score < 80) { status('No confident match in the 50 states. Include the city and state, or pick your state on the map.'); return; }
    const code = best.attributes.RegionAbbr, point = [best.location.x, best.location.y];
    clearMarker();
    marker = new maplibregl.Marker({element: h('div', {class: 'marker'})}).setLngLat(point).addTo(map);
    selectState(code);
    fromSearch = true;
    status(best.address + ' · ' + nameOf(code));
    revealMap();
  } catch (e) {
    if (controller === geocoding) status(e.name === 'AbortError' ? 'Address lookup timed out. Try again.' : 'Address lookup is unavailable. Pick your state on the map.');
  } finally { clearTimeout(timer); }
}
/* ---------- Bring the map into view after a search (phones stack the search below the map) ---------- */
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function stickyTopOffset() {
  let off = 0;
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if ((cs.position === 'fixed' || cs.position === 'sticky') && cs.display !== 'none' && cs.visibility !== 'hidden') {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.top <= off + 1 && r.bottom > off && r.width >= innerWidth * 0.5 && r.height < innerHeight * 0.4) off = r.bottom;
    }
  }
  return off;
}
/* Scroll so the top of the map sits just below any sticky header. Skips the scroll when the map is already mostly visible. */
function showMap() {
  const el = $('map'); if (!el) return;
  const r = el.getBoundingClientRect(), off = stickyTopOffset(), vh = innerHeight;
  const visible = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, off));
  const mostly = visible >= 0.6 * Math.min(r.height, vh - off);
  if (mostly && r.top >= off - 2) return; /* mostly visible and its top isn't cut off */
  const top = Math.max(0, scrollY + r.top - off - 8);
  if (Math.abs(top - scrollY) < 2) return;
  window.scrollTo({top, behavior: reduceMotion.matches ? 'auto' : 'smooth'});
}
let revealTimers = [], revealWatch = null;
function revealMap() {
  if (document.activeElement === searchInput) searchInput.blur(); /* close the phone keyboard */
  revealTimers.forEach(clearTimeout); revealWatch?.disconnect();
  requestAnimationFrame(() => requestAnimationFrame(showMap));
  /* Panel content can load in after the search (county precinct lists), which moves the page; re-check for a moment. */
  revealTimers = [250, 700, 1400].map(ms => setTimeout(showMap, ms));
  revealWatch = new ResizeObserver(() => showMap());
  revealWatch.observe(document.body);
  revealTimers.push(setTimeout(() => { revealWatch?.disconnect(); revealWatch = null; }, 1800));
  const stop = () => { revealTimers.forEach(clearTimeout); revealWatch?.disconnect(); revealWatch = null; };
  addEventListener('touchstart', stop, {once: true, passive: true});
  addEventListener('wheel', stop, {once: true, passive: true});
}

function wireSearch() {
  searchInput.addEventListener('input', suggest);
  searchInput.addEventListener('blur', () => setTimeout(closeList, 120));
  searchInput.addEventListener('keydown', e => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); highlight(Math.min(active + 1, suggestions.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(Math.max(active - 1, -1)); }
    else if (e.key === 'Escape') { e.preventDefault(); closeList(); }
  });
  $('search').addEventListener('submit', e => {
    e.preventDefault();
    const text = searchInput.value.trim();
    if (!text) return;
    if (active >= 0 && suggestions[active]) return choose(suggestions[active]);
    if (looksLikeAddress(text)) return geocode(text);
    if (!suggestions.length) suggest();
    if (localSug.length) return choose(localSug[0]);
    geocode(text);
  });
}

/* ---------- start ---------- */
async function start() {
  const [geo, st, ch, lg, ar] = await Promise.all([json('data/us-states.geojson'), json('data/states.json'), json('/data/chapters.json'), json('logos/logos.json').catch(() => ({logos: []})), json('data/chapter-areas.geojson?v=wm24').catch(e => { console.warn(e); return {features: []}; })]);
  areas = ar.features || [];
  states = geo.features; rules = st.states || {}; chapters = ch.chapters || []; logos = new Set((lg.logos || []).map(c => String(c).toLowerCase()));
  for (const f of states) byCode.set(f.properties.code, f);
  const q = new URLSearchParams(location.search);
  if (q.get('layer') === 'chapters') state.layer = 'chapters';
  else if (q.get('layer') === 'targets') state.layer = 'targets';
  if (q.get('chamber') === 'senate') state.ptChamber = 'senate';
  map = new maplibregl.Map({container: 'map', style: STYLE, bounds: US_BOUNDS, fitBoundsOptions: {padding: padding()}, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false});
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: 'Outlines: U.S. Census Bureau · Rules: state parties, state law'}), 'bottom-right');
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
  map.addControl(new HomeControl(), 'bottom-right');
  map.addControl(new DrillControl(), 'top-right');
  popup = new maplibregl.Popup({closeButton: false, closeOnClick: false, offset: 14, maxWidth: '300px'});
  if (!map.isStyleLoaded()) await new Promise(resolve => map.once('style.load', resolve));
  map.on('styleimagemissing', e => { if (!map.hasImage(e.id)) map.addImage(e.id, {width: 1, height: 1, data: new Uint8Array(4)}); });
  for (const f of states) f.properties.fill = fillOf(f.properties.code);
  if (map.getLayer('place_state')) map.setLayoutProperty('place_state', 'visibility', 'none'); /* the state fills carry their own names */
  addLayers();
  map.on('mousemove', onMove);
  map.on('mouseout', () => { setHover(null); hoverOn('precincts', null); hoverOn('counties', null); popup.remove(); });
  map.on('click', onClick);
  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => setLayer(b.dataset.layer));
  document.querySelectorAll('#pt-toggle [data-chamber]').forEach(b => b.onclick = () => setPtChamber(b.dataset.chamber));
  $('guide').addEventListener('click', e => { if (e.target === $('guide')) closeGuide(); });
  $('guide').addEventListener('close', () => { if (!fromSearch) return; fromSearch = false; if (document.activeElement === searchInput) searchInput.blur(); revealMap(); });
  wireSearch();
  setTabs(); paintPrimaryTargetLayers(); legend();
  const pre = (q.get('state') || '').toUpperCase();
  const pd = (q.get('district') || '').toUpperCase();
  const pc = /^\d{3}$/.test(q.get('county') || '') ? q.get('county') : null;
  const pp = q.get('precinct');
  if (state.layer === 'targets') {
    if (pd) state.district = pd;
    else if (byCode.has(pre)) state.code = pre;
    setLayer('targets');
  } else if (byCode.has(pre)) selectState(pre, {county: pc, precinct: pc && pp ? pp : null}); else renderHome();
}
start().catch(e => {
  console.warn(e);
  setPanel(h('p', {class: 'lede', text: 'The map could not load. Check your connection and reload to try again.'}));
});
})();
