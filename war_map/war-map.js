/* Young Patriots of America: national War Map.
   Built on the North Carolina War Map (youngpatriotsnc.com/war_map/): same MapLibre basemap, panel, tabs, legend and search.
   Data: data/states.json (party rules per state, with sources), data/us-states.geojson (Census state outlines),
   /data/chapters.json (chapter directory). A state missing from states.json is "not yet compiled". All 50 states are compiled. */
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
const LEVEL_ORDER = {'state': 0, 'state-region': 1, 'city': 2, 'special': 3};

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
let states = [], byCode = new Map(), rules = {}, chapters = [], logos = new Set();
const state = {layer: 'rules', code: null};

/* ---------- data helpers ---------- */
const info = code => rules[code] || null;
const isCompiled = code => info(code)?.status === 'compiled';
const nameOf = code => byCode.get(code)?.properties.name || code;
const chaptersIn = code => chapters.filter(c => c.state === code).sort((a, b) => (LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]) || a.name.localeCompare(b.name));
function chapterStatus(code) { const l = chaptersIn(code); return l.some(c => c.level === 'state') ? 'has' : l.length ? 'local' : 'none'; }
const compiledCodes = () => Object.keys(rules).filter(isCompiled).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
function fillOf(code) {
  if (state.layer === 'chapters') { const s = chapterStatus(code); return s === 'has' ? C_MEETING : s === 'local' ? C_LOCAL : C_NONE; }
  const s = info(code); return s?.status === 'compiled' ? (s.method === 'ballot' ? C_BALLOT : C_MEETING) : C_NONE;
}
function hoverText(code) {
  const n = nameOf(code);
  if (state.layer === 'chapters') { const l = chaptersIn(code), s = chapterStatus(code); return [n, s === 'none' ? 'No chapter yet' : (s === 'has' ? 'State chapter' : 'Local chapter only') + ' · ' + l.length + ' listed']; }
  const s = info(code);
  if (s?.status === 'compiled') return [n, METHOD[s.method]];
  return [n, 'Party rules: not yet compiled'];
}

/* ---------- map ---------- */
function padding() { return desktop.matches ? {top: 80, bottom: 80, left: 410, right: 70} : {top: 24, bottom: 24, left: 24, right: 24}; }
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
function fitState(code) { const b = byCode.get(code)?.properties.bbox; if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], {padding: padding(), maxZoom: 7, duration: motion()}); }
function goHome() { state.code = null; markState(null); clearMarker(); closeGuide(); map.fitBounds(US_BOUNDS, {padding: padding(), duration: 700}); syncUrl(); renderHome(); }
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
  map.addSource('state-labels', {type: 'geojson', data: {type: 'FeatureCollection', features: states.map(f => ({type: 'Feature', properties: {name: f.properties.name}, geometry: {type: 'Point', coordinates: f.properties.label}}))}});
  map.addLayer({id: 'states-fill', type: 'fill', source: 'states', paint: {'fill-color': ['coalesce', ['get', 'fill'], C_NONE], 'fill-opacity': hover(.85, .72)}}, before);
  map.addLayer({id: 'states-line', type: 'line', source: 'states', paint: {
    'line-color': sel('#ffffff', '#c8d3e3'),
    'line-width': ['interpolate', ['linear'], ['zoom'], 3, sel(2.4, .6), 7, sel(2.8, 1.4)],
    'line-opacity': sel(1, .55)}}, before);
  map.addLayer({id: 'states-hover', type: 'line', source: 'states', paint: {'line-color': '#ffffff', 'line-width': 2, 'line-opacity': hover(.9, 0)}}, before);
  map.addLayer({id: 'state-labels', type: 'symbol', source: 'state-labels',
    layout: {'text-field': ['get', 'name'], 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 9, 6, 13], 'text-font': ['Noto Sans Regular']},
    paint: {'text-color': '#e7edf6', 'text-halo-color': '#0a1424', 'text-halo-width': 1.2}});
}
function setHover(id) {
  if (hovered && hovered !== id) map.setFeatureState({source: 'states', id: hovered}, {hover: false});
  hovered = id;
  if (id) map.setFeatureState({source: 'states', id}, {hover: true});
}
function markState(code) {
  if (selectedId) map.setFeatureState({source: 'states', id: selectedId}, {selected: false});
  selectedId = code;
  if (code) map.setFeatureState({source: 'states', id: code}, {selected: true});
}
function pick(point) { return map.queryRenderedFeatures(point, {layers: ['states-fill']})[0] || null; }
function onMove(e) {
  const f = pick(e.point);
  if (!f) { setHover(null); popup.remove(); map.getCanvas().style.cursor = ''; return; }
  setHover(f.id);
  map.getCanvas().style.cursor = 'pointer';
  if (!desktop.matches) return;
  const [a, b] = hoverText(f.properties.code);
  popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: a}), b ? h('span', {text: b}) : null)).addTo(map);
}
function onClick(e) { const f = pick(e.point); if (!f) return; popup.remove(); selectState(f.properties.code, {fly: false}); }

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
  const el = $('legend'), item = (c, t) => h('span', {class: 'sw'}, h('i', {style: 'background:' + c}), t);
  if (state.layer === 'chapters') el.replaceChildren(h('b', {text: 'Chapters'}), item(C_MEETING, 'State chapter'), item(C_LOCAL, 'Local chapter only'), item(C_NONE, 'No chapter yet'), h('span', {class: 'hint', text: 'Source: Young Patriots chapter directory'}));
  else el.replaceChildren(h('b', {text: 'Party rules'}), item(C_MEETING, 'Meeting or caucus'), item(C_BALLOT, 'Primary ballot'), item(C_NONE, 'Not compiled'), h('span', {class: 'hint', text: 'Source: state party rules and state law · How the first party seat is filled'}));
}
function renderHome() {
  status('');
  if (state.layer === 'chapters') {
    const withState = [...new Set(chapters.filter(c => c.level === 'state').map(c => c.state))];
    const local = chapters.filter(c => c.level === 'city' || c.level === 'state-region').length;
    const codes = [...new Set(chapters.map(c => c.state).filter(Boolean))].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    setPanel(...head({eyebrow: 'Chapters', title: withState.length + ' state chapters, ' + local + ' city and area chapters',
      lede: 'Gold states have a statewide Young Patriots chapter. Darker gold states have a city or area chapter only. Pick a state to see its official chapters and their X accounts.'}),
      h('div', {class: 'section'}, h('h3', {}, 'States with a chapter', h('small', {text: String(codes.length)})),
        rowList(codes.map(c => { const n = chaptersIn(c).length; return {title: nameOf(c), num: String(n), cls: 'm-meeting', sub: chapterStatus(c) === 'has' ? 'State chapter' + (n > 1 ? ' + ' + (n - 1) + ' more' : '') : 'Local chapter only', onclick: () => selectState(c)}; }))),
      h('p', {class: 'note'}, 'No chapter where you live? ', h('a', {href: '/start-a-chapter/', text: 'Start one'}), '.'));
    return;
  }
  const list = compiledCodes();
  setPanel(...head({eyebrow: 'Party rules', title: 'How to get in the room, state by state',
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
  const foot = h('div', {class: 'guide-foot'}, h('button', {type: 'button', class: 'btn ghost', text: 'Close', onclick: closeGuide}));
  return [top, h('div', {class: 'guide-body'}, chapterCardBody(code), foot)];
}
function renderChapterPanel(code) {
  const n = nameOf(code);
  setPanel(...head({eyebrow: 'Young Patriots chapters', title: n, back: () => goBack()}),
    h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn', text: 'Open the chapter card', onclick: () => openGuide(code)})),
    chapterCardBody(code));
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
function shareControl(code) {
  const link = shareLink(code), s = info(code);
  const msg = h('span', {class: 'share-msg', role: 'status'});
  const say = t => { msg.textContent = t || ''; };
  const share = h('button', {type: 'button', class: 'btn ghost share-btn', text: 'Share'});
  const copy = h('button', {type: 'button', class: 'btn ghost', text: 'Copy link'});
  share.onclick = async () => {
    const data = {title: 'War Map · ' + nameOf(code), text: 'How to get in the room in ' + nameOf(code) + (s?.status === 'compiled' ? ': ' + s.base_unit : '') + '. @' + XH, url: link};
    if (matchMedia('(pointer: coarse)').matches && navigator.share) { try { await navigator.share(data); say('Shared'); return; } catch (e) { if (e.name === 'AbortError') return; } }
    say((await copyText(link)) ? 'Link copied' : 'Copy this link: ' + link);
  };
  copy.onclick = async () => say((await copyText(link)) ? 'Link copied' : 'Copy this link: ' + link);
  return h('div', {class: 'share'}, share, copy, msg);
}

/* ---------- select a state: modal first, panel behind ---------- */
function selectState(code, {fly = true, open = true} = {}) {
  if (!byCode.has(code)) return;
  state.code = code;
  markState(code);
  syncUrl();
  if (fly) fitState(code);
  renderState(code);
  if (open) openGuide(code);
}
function renderState(code) {
  if (onChapters()) { renderChapterPanel(code); return; }
  const s = info(code), n = nameOf(code), back = () => goBack();
  const kids = [...head({eyebrow: 'State party guide', title: n, back,
    lede: s ? s.party.name + ' · ' + (s.method === 'ballot' ? 'First seat filled on the primary ballot' : 'First seat filled at a precinct meeting or caucus') : 'Party rules not yet compiled'}), shareControl(code)];
  if (s) {
    kids.push(h('p', {class: 'state-status m-' + s.method}, h('i'), METHOD[s.method]),
      h('p', {class: 'base'}, h('span', {text: 'Where it starts'}), s.base_unit),
      h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn', text: 'How to get in the room', onclick: () => openGuide(code)}),
        s.deep_link ? h('a', {class: 'btn ghost', href: s.deep_link.url, target: '_blank', rel: 'noopener', text: 'Precinct map ↗'}) : null),
      steps(s), dates(s), helpBox(code), deep(s, code), chaptersBlock(code), rulesLine(s));
  } else {
    kids.push(notYet(code), h('div', {class: 'actions open-guide'}, h('button', {type: 'button', class: 'btn ghost', text: 'Open the state guide', onclick: () => openGuide(code)})), helpBox(code), chaptersBlock(code));
  }
  setPanel(kids);
}
function goBack() { state.code = null; markState(null); clearMarker(); syncUrl(); renderHome(); }

function guideContent(code) {
  if (onChapters()) return chapterCardContent(code);
  const s = info(code), n = nameOf(code);
  const x = h('button', {type: 'button', class: 'back', 'aria-label': 'Close', text: '×', onclick: closeGuide});
  const top = h('div', {class: 'guide-head'}, stateLogo(code), h('div', {class: 'guide-titles'}, h('p', {class: 'eyebrow', text: 'State party guide'}), h('h2', {id: 'guide-title', text: n}),
    s?.status === 'compiled' ? h('span', {class: 'guide-chip ok', text: 'Compiled from official sources'}) : !s ? h('span', {class: 'guide-chip no', text: 'Not yet compiled'}) : null), x);
  const foot = h('div', {class: 'guide-foot'}, h('button', {type: 'button', class: 'btn ghost', text: 'Close', onclick: closeGuide}));
  if (!s) return [top, h('div', {class: 'guide-body'}, notYet(code), helpBox(code), chaptersBlock(code), foot)];
  return [top, h('div', {class: 'guide-body'},
    h('p', {class: 'lede', style: 'font-size:.92rem;color:#d6deea', text: s.summary}),
    h('p', {class: 'base'}, h('span', {text: 'Where it starts'}), s.base_unit),
    ladder(s), steps(s), dates(s), deep(s, code), helpBox(code), rulesLine(s), foot)];
}
function openGuide(code) {
  const d = $('guide');
  const inner = h('div', {class: 'guide-in', tabindex: '-1'}, guideContent(code));
  d.replaceChildren(inner);
  if (!d.open) d.showModal ? d.showModal() : d.setAttribute('open', '');
  inner.scrollTop = 0; inner.focus({preventScroll: true});
}
function closeGuide() { const d = $('guide'); if (d.open) d.close ? d.close() : d.removeAttribute('open'); }

/* ---------- URL, layers ---------- */
function syncUrl() {
  const q = new URLSearchParams();
  if (state.layer !== 'rules') q.set('layer', state.layer);
  if (state.code) q.set('state', state.code);
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
}
function setTabs() { document.querySelectorAll('[data-layer]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layer === state.layer))); }
function setLayer(l) {
  state.layer = l; setTabs(); paintStates(); legend(); syncUrl();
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
  if (r.code) { clearMarker(); return selectState(r.code); }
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
    status(best.address + ' · ' + nameOf(code));
  } catch (e) {
    if (controller === geocoding) status(e.name === 'AbortError' ? 'Address lookup timed out. Try again.' : 'Address lookup is unavailable. Pick your state on the map.');
  } finally { clearTimeout(timer); }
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
  const [geo, st, ch, lg] = await Promise.all([json('data/us-states.geojson'), json('data/states.json'), json('/data/chapters.json'), json('logos/logos.json').catch(() => ({logos: []}))]);
  states = geo.features; rules = st.states || {}; chapters = ch.chapters || []; logos = new Set((lg.logos || []).map(c => String(c).toLowerCase()));
  for (const f of states) byCode.set(f.properties.code, f);
  const q = new URLSearchParams(location.search);
  if (q.get('layer') === 'chapters') state.layer = 'chapters';
  map = new maplibregl.Map({container: 'map', style: STYLE, bounds: US_BOUNDS, fitBoundsOptions: {padding: padding()}, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false});
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: 'Outlines: U.S. Census Bureau · Rules: state parties, state law'}), 'bottom-right');
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
  map.addControl(new HomeControl(), 'bottom-right');
  popup = new maplibregl.Popup({closeButton: false, closeOnClick: false, offset: 14, maxWidth: '300px'});
  if (!map.isStyleLoaded()) await new Promise(resolve => map.once('style.load', resolve));
  map.on('styleimagemissing', e => { if (!map.hasImage(e.id)) map.addImage(e.id, {width: 1, height: 1, data: new Uint8Array(4)}); });
  for (const f of states) f.properties.fill = fillOf(f.properties.code);
  if (map.getLayer('place_state')) map.setLayoutProperty('place_state', 'visibility', 'none'); /* the state fills carry their own names */
  addLayers();
  map.on('mousemove', onMove);
  map.on('mouseout', () => { setHover(null); popup.remove(); });
  map.on('click', onClick);
  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => setLayer(b.dataset.layer));
  $('guide').addEventListener('click', e => { if (e.target === $('guide')) closeGuide(); });
  wireSearch();
  setTabs(); legend();
  const pre = (q.get('state') || '').toUpperCase();
  if (byCode.has(pre)) selectState(pre); else renderHome();
}
start().catch(e => {
  console.warn(e);
  setPanel(h('p', {class: 'lede', text: 'The map could not load. Check your connection and reload to try again.'}));
});
})();
