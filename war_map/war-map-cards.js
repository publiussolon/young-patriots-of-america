/* Young Patriots of America War Map: shareable state cards (loaded only when someone taps Share).
   Two portrait PNGs, 1080 x 1350, in the North Carolina War Map's card style:
   1/2 how the state's Republican Party is organized and its key dates; 2/2 how to get in the room (the state guide's own steps).
   Every line comes from war_map/data/states.json (the state's party rules or state law). Dates the rules don't fix stay "TBD"
   with the window the guide gives. No names or contact details of party officials. */
(() => {
'use strict';
const SANS = (wt, s) => wt + ' ' + Math.round(s) + 'px Manrope, system-ui, sans-serif';
const SERIF = s => '400 ' + Math.round(s) + 'px "DM Serif Display", Georgia, serif';
const DISCLAIMER = 'Based on the best available information. Check with your state or county GOP to confirm.';
let fontsP = null, badgeP = null;
const fontsReady = () => fontsP || (fontsP = (async () => {
  try { await Promise.all(['400 64px "DM Serif Display"', '800 24px Manrope', '700 24px Manrope', '600 24px Manrope'].map(f => document.fonts.load(f))); await document.fonts.ready; } catch (e) { /* system fonts */ }
})());
const badge = () => badgeP || (badgeP = new Promise(resolve => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => resolve(null); im.src = '/assets/yp-badge-512.png'; }));
function wrapAll(g, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  // a single word wider than the line (long Census precinct names joined by slashes) breaks after a slash
  const out = [];
  for (const l of lines) {
    if (g.measureText(l).width <= maxW || !l.includes('/')) { out.push(l); continue; }
    let cur = '';
    for (const part of l.split(/(?<=\/)/)) { const t = cur + part; if (cur && g.measureText(t).width > maxW) { out.push(cur); cur = part; } else cur = t; }
    if (cur) out.push(cur);
  }
  return out;
}
/* whole sentences only, up to maxLines: never cut a sentence mid-way */
function sentencesThatFit(g, text, maxW, maxLines) {
  const parts = String(text || '').match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
  let out = '';
  for (const p of parts) { const t = (out + ' ' + p.trim()).trim(); if (wrapAll(g, t, maxW).length > maxLines) break; out = t; }
  return out ? wrapAll(g, out, maxW) : [];
}
function fitFont(g, text, maxW, size, min, maxLines, font) {
  for (let s = size; s >= min; s -= 2) { g.font = font(s); if (wrapAll(g, text, maxW).length <= maxLines) return s; }
  g.font = font(min); return min;
}
/* records where text is drawn, so a check can flag text that runs past the margins or into the footer */
function auditCanvas(cv, g) {
  cv.__text = [];
  const orig = g.fillText.bind(g);
  g.fillText = (t, x, y, ...r) => {
    const w = g.measureText(String(t)).width, right = g.textAlign === 'center' ? x + w / 2 : g.textAlign === 'right' ? x : x + w, left = g.textAlign === 'center' ? x - w / 2 : g.textAlign === 'right' ? x - w : x;
    cv.__text.push({t: String(t), left: Math.round(left), right: Math.round(right), y: Math.round(y)});
    return orig(t, x, y, ...r);
  };
}
function frame(g, W, H, tag, im) {
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#13223b'); bg.addColorStop(1, '#0a1424');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#c8323b'; g.fillRect(0, 0, W, 10);
  g.textBaseline = 'alphabetic';
  const pad = 80; let tx = pad;
  if (im) { g.save(); g.beginPath(); g.arc(pad + 32, pad + 14, 32, 0, 2 * Math.PI); g.clip(); g.drawImage(im, pad, pad - 18, 64, 64); g.restore(); tx = pad + 80; }
  g.fillStyle = '#eef2f8'; g.font = SANS(800, 22); spacing('3px'); g.fillText('YOUNG PATRIOTS OF AMERICA', tx, pad + 8);
  g.fillStyle = '#f07a80'; g.font = SANS(800, 18); spacing('4px'); g.fillText('WAR MAP', tx, pad + 38); spacing('0px');
  // page tag
  g.font = SANS(800, 24);
  const tw = g.measureText(tag).width + 30, th = 40, x = W - pad - tw, y = pad - 24;
  g.fillStyle = '#1b2b47'; g.strokeStyle = '#3a4c6a'; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect ? g.roundRect(x, y, tw, th, th / 2) : g.rect(x, y, tw, th); g.fill(); g.stroke();
  g.fillStyle = '#eef2f8'; g.textAlign = 'center'; g.fillText(tag, x + tw / 2, y + th / 2 + 8); g.textAlign = 'left';
}
function footer(g, W, H, ctx) {
  const pad = 80, fy = H - 80, ruleY = fy - 56;
  g.fillStyle = '#2a3a55'; g.fillRect(pad, ruleY, W - 2 * pad, 2);
  g.fillStyle = '#ffffff'; g.font = SANS(800, 32); g.fillText(ctx.site, pad, fy);
  g.fillStyle = '#f07a80'; g.textAlign = 'right'; g.fillText('@' + ctx.x, W - pad, fy); g.textAlign = 'left';
  return ruleY - 14;
}
const polysOf = geom => geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
/* the state outline (and its county lines when they are loaded), fitted into a box */
function drawShape(g, ctx, [x0, y0, x1, y1]) {
  const f = ctx.shape; if (!f || y1 - y0 < 60) return;
  const polys = polysOf(f.geometry).map(p => p.map(r => r.map(([lon, lat]) => [ctx.code === 'AK' && lon > 0 ? lon - 360 : lon, lat])));
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of polys) for (const [lon, lat] of p[0]) { b = [Math.min(b[0], lon), Math.min(b[1], lat), Math.max(b[2], lon), Math.max(b[3], lat)]; }
  const k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180), sw = (b[2] - b[0]) * k, sh = b[3] - b[1];
  const s = Math.min((x1 - x0) / sw, (y1 - y0) / sh), ox = x0 + ((x1 - x0) - sw * s) / 2, oy = y0 + ((y1 - y0) - sh * s) / 2;
  const P = ([lon, lat]) => [ox + ((ctx.code === 'AK' && lon > 0 ? lon - 360 : lon) - b[0]) * k * s, oy + (b[3] - lat) * s];
  const path = ps => { g.beginPath(); for (const p of ps) for (const ring of p) ring.forEach((pt, i) => { const [x, y] = P(pt); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  const color = ctx.s?.method === 'ballot' ? ctx.colors.ballot : ctx.colors.meeting;
  path(polys); g.fillStyle = color; g.globalAlpha = .85; g.fill('evenodd'); g.globalAlpha = 1;
  if (ctx.counties?.length) { g.strokeStyle = 'rgba(10,20,36,.55)'; g.lineWidth = 1; for (const c of ctx.counties) { path(polysOf(c.geometry)); g.stroke(); } }
  path(polys); g.strokeStyle = '#eef2f8'; g.lineWidth = 2.5; g.stroke();
  g.canvas.__art = [Math.round(ox - 2), Math.round(oy - 2), Math.round(ox + sw * s + 2), Math.round(oy + sh * s + 2)];
}
/* Card 1 of 2: how the party is organized, where it starts, key dates */
async function overviewCard(ctx) {
  await fontsReady(); const im = await badge();
  const W = 1080, H = 1350, pad = 80, s = ctx.s, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), tw = W - 2 * pad;
  auditCanvas(cv, g);
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  frame(g, W, H, '1/2', im);
  const limit = footer(g, W, H, ctx);
  let y = pad + 140;
  g.fillStyle = '#f07a80'; g.font = SANS(800, 20); spacing('3px'); g.fillText('GOP PARTY \u00b7 HOW IT\u2019S ORGANIZED', pad, y); spacing('0px');
  y += 22;
  let fs = fitFont(g, ctx.name, tw, 96, 48, 1, SERIF);
  g.fillStyle = '#ffffff'; y += fs * 1.02; g.fillText(ctx.name, pad, y);
  y += 28; g.fillStyle = '#c8323b'; g.fillRect(pad, y, 56, 4); y += 8;
  g.fillStyle = '#a4b2c8'; g.font = SANS(800, 18); spacing('3px'); y += 40; g.fillText('WHERE IT STARTS', pad, y); spacing('0px');
  fs = fitFont(g, s.base_unit, tw, 50, 30, 3, SERIF);
  g.fillStyle = s.method === 'ballot' ? '#f07a80' : '#e8c35a';
  for (const l of wrapAll(g, s.base_unit, tw).slice(0, 3)) { y += fs * 1.12; g.fillText(l, pad, y); }
  g.font = SANS(700, 26); g.fillStyle = '#eef2f8'; y += 46; g.fillText((ctx.code === 'NC' && s.method === 'meeting' ? 'Seats filled at a precinct meeting' : ctx.method[s.method]) + '.', pad, y);
  g.font = SANS(600, 25); g.fillStyle = '#c3cede';
  for (const l of sentencesThatFit(g, s.summary, tw, 4)) { y += 35; g.fillText(l, pad, y); }
  // key dates panel, scaled to leave room for the state shape
  const rows = (s.timing || []).filter(t => t && t.label);
  const panel = (S, maxRows, draw, y0, noteMax = 2) => {
    const P = 24 * S, iw = tw - 2 * P, L = 15 * S, V = 34 * S, N = 20 * S, NL = 26 * S, F = 16 * S;
    let yy = y0 + P; const ops = [];
    ops.push(() => { g.font = SANS(800, 16 * S); spacing(Math.round(16 * S / 6) + 'px'); g.fillStyle = '#f07a80'; g.fillText('KEY DATES', pad + P, y0 + P + 16 * S); spacing('0px'); });
    yy += 16 * S + 2 * S;
    let shown = 0;
    for (const r of rows.slice(0, maxRows)) {
      g.font = SANS(600, N); const nl = r.note ? wrapAll(g, r.note, iw) : [];
      const note = nl.length > noteMax ? nl.slice(0, noteMax).map((l, i) => i === noteMax - 1 ? l.replace(/[\s,;:]*\S*$/, '') + '\u2026' : l) : nl;
      const top = yy, lb = top + 18 * S + L, vb = lb + V * 1.1;
      ops.push(() => { g.font = SANS(800, L); spacing('2px'); g.fillStyle = '#a4b2c8'; g.fillText(r.label.toUpperCase(), pad + P, lb); spacing('0px');
        g.font = SERIF(V); g.fillStyle = '#ffffff'; g.fillText(r.value, pad + P, vb);
        g.font = SANS(600, N); g.fillStyle = '#c3cede'; note.forEach((l, i) => g.fillText(l, pad + P, vb + (i + 1) * NL)); });
      yy = vb + note.length * NL + 4 * S; shown++;
    }
    const more = rows.length > shown ? (rows.length - shown) + ' more date' + (rows.length - shown > 1 ? 's' : '') + ' in the full guide. ' : '';
    g.font = SANS(600, F); const fl = wrapAll(g, more + 'TBD = not fixed by the rules. Confirm with your county or state party.', iw);
    const ft = yy + 10 * S;
    ops.push(() => { g.font = SANS(600, F); g.fillStyle = '#8fa0b8'; fl.forEach((l, i) => g.fillText(l, pad + P, ft + (i + 1) * F * 1.35)); });
    yy = ft + fl.length * F * 1.35 + P;
    const hh = yy - y0;
    if (draw) {
      g.fillStyle = '#101d33'; g.strokeStyle = '#2a3a55'; g.lineWidth = 2;
      g.beginPath(); g.roundRect ? g.roundRect(pad, y0, tw, hh, 14) : g.rect(pad, y0, tw, hh); g.fill(); g.stroke();
      ops.forEach(f => f());
    }
    return hh;
  };
  y += 34;
  /* the state shape is always drawn, in a box of at least 180px ending 18px above the footer rule: the key dates box
     gives up room first (smaller type, fewer dates with a "N more dates in the full guide" line, notes cut to one line with "...") */
  const artBottom = limit + 14 - 18 - 3, ART_MIN = 180, GAP = 26; /* 3px for the outline stroke */
  const room = (S, n, nm) => artBottom - (y + panel(S, n, false, y, nm) + GAP);
  const steps = [], top = Math.min(rows.length, 4);
  for (const nm of [2, 1]) for (let n = top; n >= 1; n--) for (let sc = 1.15; sc >= 0.7 - 1e-9; sc -= 0.05) steps.push([Math.round(sc * 100) / 100, n, nm]);
  const [S, rowsMax, noteMax] = steps.find(([sc, n, nm]) => room(sc, n, nm) >= ART_MIN) || steps.filter(([sc, n, nm]) => nm === 1 && n === 1).sort((p, q) => room(q[0], q[1], q[2]) - room(p[0], p[1], p[2]))[0];
  const ph = panel(S, rowsMax, true, y, noteMax);
  if (ctx.shape && artBottom - (y + ph + GAP) >= 60) drawShape(g, ctx, [pad + 40, y + ph + GAP, W - pad - 40, artBottom]); cv.__box = Math.round(artBottom - (y + ph + GAP));
  return cv;
}
/* Card 2 of 2: how to get in the room, from the state guide's own steps */
async function stepsCard(ctx) {
  await fontsReady(); const im = await badge();
  const W = 1080, H = 1350, pad = 72, s = ctx.s, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  frame(g, W, H, '2/2', im);
  const limit = footer(g, W, H, ctx) + 6;
  const C = {
    cap: ctx.level === 'precinct' ? 'Get in the room \u00b7 ' + ctx.precinctTitle + ' \u00b7 ' + countyTitle(ctx.countyName) : ctx.level === 'county' ? 'Get in the room \u00b7 ' + countyTitle(ctx.countyName) + ', ' + ctx.name : 'Get in the room \u00b7 ' + ctx.name,
    head: ctx.level === 'precinct' ? 'How to get in the room in your precinct' : ctx.level === 'county' ? 'How to get in the room in ' + countyTitle(ctx.countyName) : 'How to get in the room in ' + ctx.name,
    why: s.method === 'ballot' ? 'These seats are won by the people who file and run. Party leadership starts here.' : 'These seats are filled by the people who show up. Party leadership starts here.',
    steps: s.steps.map(st => ({title: st.title, body: st.body})),
    ctaHead: 'Want help running?', ctaBody: 'Reach out and we\u2019ll help you coordinate people who can show up and vote for you.',
    ctaLine: ctx.email + '  \u00b7  DM @' + ctx.x + ' on X',
    src: (s.rules_line || '') + ' ' + DISCLAIMER
  };
  const Z = {why: 22, cap: 19, head: 48, title: 32, body: 26, num: 44, gap: 18, cta: 27, ctaCap: 19, src: 17};
  function layout(k, draw) {
    const ops = [], O = f => ops.push(f), FL = {body: .8, title: .8, cta: .85, cap: .9, why: .9, ctaCap: .9, src: .85, gap: .5, head: .8, num: .75}, z = key => Z[key] * (FL[key] ? Math.max(k, FL[key]) : k);
    const capT = (t, x, y, sz, color) => O(() => { g.font = SANS(800, sz); spacing(Math.round(sz / 6) + 'px'); g.fillStyle = color; g.fillText(t.toUpperCase(), x, y); spacing('0px'); });
    const txt = (t, x, y, font, color) => O(() => { g.font = font; g.fillStyle = color; g.fillText(t, x, y); });
    const lines = (arr, x, y, font, color, lh) => { for (const l of arr) { y += lh; txt(l, x, y, font, color); } return y; };
    let y = pad + 100;
    const capSize = (() => { let cs = z('cap'); g.font = SANS(800, cs); spacing(Math.round(cs / 6) + 'px'); while (g.measureText(C.cap.toUpperCase()).width > W - 2 * pad && cs > 11) { cs -= .5; g.font = SANS(800, cs); spacing(Math.round(cs / 6) + 'px'); } return cs; })();
    capT(C.cap, pad, y, capSize, '#f07a80');
    g.font = SERIF(z('head'));
    y = lines(wrapAll(g, C.head, W - 2 * pad), pad, y + 8 * k, SERIF(z('head')), '#ffffff', z('head') * 1.1);
    g.font = SANS(600, z('why')); y = lines(wrapAll(g, C.why, W - 2 * pad), pad, y + 2 * k, SANS(600, z('why')), '#8fa0b8', z('why') * 1.3);
    const tops = [];
    C.steps.forEach((st, i) => {
      y += z('gap') * (i ? 1 : .8);
      const num = z('num'), ix = pad + num + 22 * k, iw = W - pad - ix, top = y; tops.push(top);
      O(() => { g.fillStyle = '#c8323b'; g.beginPath(); g.arc(pad + num / 2, top + num / 2, num / 2, 0, 2 * Math.PI); g.fill(); g.font = SANS(800, num * .55); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(String(i + 1), pad + num / 2, top + num * .7); g.textAlign = 'left'; });
      g.font = SANS(800, z('title'));
      let yy = top - z('title') * .42;
      yy = lines(wrapAll(g, st.title, iw), ix, yy, SANS(800, z('title')), '#ffffff', z('title') * 1.2);
      g.font = SANS(600, z('body'));
      yy = lines(wrapAll(g, st.body, iw - 8 * k), ix, yy, SANS(600, z('body')), '#d6deea', z('body') * 1.22);
      y = Math.max(yy + 4 * k, top + num);
    });
    for (let i = 0; i < tops.length - 1; i++) { const a = tops[i] + z('num') + 4 * k, b = tops[i + 1] - 4 * k, x = pad + z('num') / 2; if (b - a > 6) O(() => { g.strokeStyle = '#3a4c6a'; g.lineWidth = 3; g.setLineDash([2, 8]); g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); g.setLineDash([]); }); }
    const pw = W - 2 * pad; g.font = SANS(600, z('cta') * .95); const cbl = wrapAll(g, C.ctaBody, pw - 52);
    g.font = SANS(800, z('cta')); let lineSize = z('cta'); while (g.measureText(C.ctaLine).width > pw - 52 && lineSize > 16) { lineSize -= 1; g.font = SANS(800, lineSize); }
    const c0 = y + z('gap'), ch = z('ctaCap') + cbl.length * z('cta') * .95 * 1.3 + 10 * k + lineSize * 1.4 + 28 * k;
    ops.unshift(() => { g.fillStyle = '#2a1520'; g.strokeStyle = '#c8323b'; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(pad, c0, pw, ch, 14) : g.rect(pad, c0, pw, ch); g.fill(); g.stroke(); });
    capT(C.ctaHead, pad + 26, c0 + 18 * k + z('ctaCap'), z('ctaCap'), '#f07a80');
    const cby = lines(cbl, pad + 26, c0 + 18 * k + z('ctaCap') + 4 * k, SANS(600, z('cta') * .95), '#e6d3d6', z('cta') * .95 * 1.3);
    txt(C.ctaLine, pad + 26, cby + 6 * k + lineSize * 1.2, SANS(800, lineSize), '#ffffff');
    let bottom = c0 + ch;
    g.font = SANS(600, z('src')); const sl = wrapAll(g, C.src, pw);
    lines(sl, pad, bottom + 6 * k, SANS(600, z('src')), '#8fa0b8', z('src') * 1.3);
    bottom += 10 * k + sl.length * z('src') * 1.3;
    if (draw) ops.forEach(f => f());
    return bottom;
  }
  let k = 1.0;
  for (; k > .5; k -= .01) if (layout(k, false) <= limit) break;
  layout(k, true);
  cv.__scale = k;
  return cv;
}

/* ---------- County and precinct cards (Dec 15, 2026) ----------
   Same two-card set, 1080 x 1350, for a selected county or precinct. Card 1: the area's name, how many Census 2020 voting districts
   it has (neutral; never filled or open), what the state's first party seat is and how it is filled, the state's key dates, and the
   county outline with its precinct lines (one neutral color; a precinct card highlights that precinct in one gold). Card 2: how to get
   in the room, with the state guide's own steps. Everything comes from states.json and the Census files; no meeting places or times. */
const PRECINCT_CAVEAT = 'Precinct lines: U.S. Census Bureau 2020 voting districts; they may not match current precincts. Check with your county election office.';
const countyTitle = n => (n || '').replace(/ city$/, ' City');
function areaExplain(ctx) {
  if (ctx.code === 'NC') return 'In North Carolina, precinct officer seats are the entry point for leadership in the Republican Party. They are filled at the precinct meeting, where the Precinct Committee (Chair, Vice Chair, and Secretary) is elected on a two-year cycle in odd-numbered years.';
  const lead = ctx.s.method === 'ballot' ? 'In ' + ctx.name + ', the first party seats are filled on the primary ballot: ' : 'In ' + ctx.name + ', the first party seats are filled at ' + (ctx.code === 'NC' ? 'a precinct meeting' : 'a precinct meeting or caucus') + ': ';
  const b = String(ctx.s.base_unit || '').trim();
  return lead + b.charAt(0).toLowerCase() + b.slice(1) + (/[.!?]$/.test(b) ? '' : '.');
}
function countyArt(g, ctx, [x0, y0, x1, y1]) {
  const cf = ctx.countyFeature; if (!cf || y1 - y0 < 70) return false;
  const polys = polysOf(cf.geometry);
  const picked = ctx.precinctFeature;
  // fit everything that gets drawn: the county, its precinct lines, and the picked precinct
  const all = [...polys, ...(ctx.precincts || []).flatMap(f => polysOf(f.geometry)), ...(picked ? polysOf(picked.geometry) : [])];
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of all) for (const ring of p) for (const [lon, lat] of ring) { b = [Math.min(b[0], lon), Math.min(b[1], lat), Math.max(b[2], lon), Math.max(b[3], lat)]; }
  // keep strokes (and a locator ring around a tiny picked precinct) inside the box
  const m = picked ? 28 : 3;
  x0 += m; y0 += m; x1 -= m; y1 -= m;
  const k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180), sw = (b[2] - b[0]) * k, sh = b[3] - b[1];
  const s = Math.min((x1 - x0) / sw, (y1 - y0) / sh), ox = x0 + ((x1 - x0) - sw * s) / 2, oy = y0 + ((y1 - y0) - sh * s) / 2;
  const P = ([lon, lat]) => [ox + (lon - b[0]) * k * s, oy + (b[3] - lat) * s];
  const path = ps => { g.beginPath(); for (const p of ps) for (const ring of p) ring.forEach((pt, i) => { const [x, y] = P(pt); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  const drawn = [ox - m, oy - m, ox + sw * s + m, oy + sh * s + m];
  path(polys); g.fillStyle = '#33445f'; g.fill('evenodd');
  if (picked) { path(polysOf(picked.geometry)); g.fillStyle = '#ffd166'; g.fill('evenodd'); }
  if (ctx.precincts?.length) {
    g.strokeStyle = 'rgba(231,237,246,.55)'; g.lineWidth = .9;
    for (const f of ctx.precincts) { path(polysOf(f.geometry)); g.stroke(); }
  }
  path(polys); g.strokeStyle = '#eef2f8'; g.lineWidth = 2.5; g.stroke();
  if (picked) {
    const pp = polysOf(picked.geometry);
    path(pp); g.strokeStyle = '#ffd166'; g.lineWidth = 3; g.stroke();
    let pb = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of pp) for (const ring of p) for (const [lon, lat] of ring) { const [x, y] = P([lon, lat]); pb = [Math.min(pb[0], x), Math.min(pb[1], y), Math.max(pb[2], x), Math.max(pb[3], y)]; }
    if (Math.max(pb[2] - pb[0], pb[3] - pb[1]) < 26) {
      const cx = (pb[0] + pb[2]) / 2, cy = (pb[1] + pb[3]) / 2;
      g.beginPath(); g.arc(cx, cy, 24, 0, 2 * Math.PI); g.lineWidth = 3; g.stroke();
      drawn[0] = Math.min(drawn[0], cx - 26); drawn[1] = Math.min(drawn[1], cy - 26); drawn[2] = Math.max(drawn[2], cx + 26); drawn[3] = Math.max(drawn[3], cy + 26);
    }
  }
  g.canvas.__art = drawn.map(Math.round);
  return true;
}
/* count line: neutral; "precincts" only when the Census marks none of the county's voting districts as pseudo */
function countLine(ctx) {
  const n = ctx.precincts?.length || 0;
  if (!n) return null;
  const ps = ctx.precincts.filter(f => f.properties.ps).length;
  if (ps === n) return n.toLocaleString('en-US') + ' Census voting district' + (n === 1 ? '' : 's');
  return n.toLocaleString('en-US') + ' precinct' + (n === 1 ? '' : 's') + (ps ? ' (Census 2020 voting districts)' : '');
}
async function areaCard(ctx) {
  await fontsReady(); const im = await badge();
  const W = 1080, H = 1350, pad = 80, s = ctx.s, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), tw = W - 2 * pad, prec = ctx.level === 'precinct';
  auditCanvas(cv, g);
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  frame(g, W, H, '1/2', im);
  const limit = footer(g, W, H, ctx);
  let y = pad + 140;
  const cname = countyTitle(ctx.countyName);
  g.fillStyle = '#f07a80'; g.font = SANS(800, 20); spacing('3px');
  const eb = prec ? 'PRECINCT LEADERSHIP \u00b7 ' + cname.toUpperCase() + ', ' + ctx.name.toUpperCase() : 'PRECINCT LEADERSHIP \u00b7 ' + ctx.name.toUpperCase();
  let ebs = fitFont(g, eb, tw, 20, 13, 1, sz => SANS(800, sz)); spacing(Math.round(ebs / 6) + 'px');
  while (g.measureText(eb).width > tw && ebs > 11) { ebs--; g.font = SANS(800, ebs); }
  g.fillText(eb, pad, y); spacing('0px');
  y += 22;
  const title = prec ? ctx.precinctTitle : cname;
  const fs = fitFont(g, title, tw, 96, 40, 2, SERIF);
  g.fillStyle = '#ffffff';
  for (const l of wrapAll(g, title, tw).slice(0, 2)) { y += fs * 1.04; g.fillText(l, pad, y); }
  if (prec) { y += 44; g.fillStyle = '#a4b2c8'; g.font = SANS(600, 30); g.fillText(cname + ', ' + ctx.name, pad, y); }
  y += prec ? 28 : 30;
  g.fillStyle = '#c8323b'; g.fillRect(pad, y, 56, 4); y += 8;
  const cl = countLine(ctx);
  if (!prec && cl) {
    const cf2 = fitFont(g, cl, tw, 58, 34, 1, SERIF);
    g.fillStyle = '#f07a80'; y += cf2 * 1.1; g.fillText(cl, pad, y);
  }
  g.font = SANS(600, 27); g.fillStyle = '#eef2f8'; y += 16;
  for (const l of wrapAll(g, areaExplain(ctx), tw).slice(0, ctx.code === 'NC' ? 6 : 4)) { y += 38; g.fillText(l, pad, y); }
  y += 6;
  const rows = (s.timing || []).filter(t => t && t.label);
  const panel = (S, maxRows, draw, y0, noteMax = 2) => {
    const P = 24 * S, iw = tw - 2 * P, L = 15 * S, V = 34 * S, N = 20 * S, NL = 26 * S, F = 16 * S;
    let yy = y0 + P; const ops = [];
    ops.push(() => { g.font = SANS(800, 16 * S); spacing(Math.round(16 * S / 6) + 'px'); g.fillStyle = '#f07a80'; g.fillText('KEY DATES', pad + P, y0 + P + 16 * S); spacing('0px'); });
    yy += 16 * S + 2 * S;
    let shown = 0;
    for (const r of rows.slice(0, maxRows)) {
      g.font = SANS(600, N); const nl = r.note ? wrapAll(g, r.note, iw) : [];
      const note = nl.length > noteMax ? nl.slice(0, noteMax).map((l, i) => i === noteMax - 1 ? l.replace(/[\s,;:]*\S*$/, '') + '\u2026' : l) : nl;
      const top = yy, lb = top + 18 * S + L, vb = lb + V * 1.1;
      ops.push(() => { g.font = SANS(800, L); spacing('2px'); g.fillStyle = '#a4b2c8'; g.fillText(r.label.toUpperCase(), pad + P, lb); spacing('0px');
        g.font = SERIF(V); g.fillStyle = '#ffffff'; g.fillText(r.value, pad + P, vb);
        g.font = SANS(600, N); g.fillStyle = '#c3cede'; note.forEach((l, i) => g.fillText(l, pad + P, vb + (i + 1) * NL)); });
      yy = vb + note.length * NL + 4 * S; shown++;
    }
    const more = rows.length > shown ? (rows.length - shown) + ' more date' + (rows.length - shown > 1 ? 's' : '') + ' in the full guide. ' : '';
    g.font = SANS(600, F); const fl = wrapAll(g, more + 'TBD = not fixed by the rules. Confirm with your county or state party.', iw);
    const ft = yy + 10 * S;
    ops.push(() => { g.font = SANS(600, F); g.fillStyle = '#8fa0b8'; fl.forEach((l, i) => g.fillText(l, pad + P, ft + (i + 1) * F * 1.35)); });
    yy = ft + fl.length * F * 1.35 + P;
    const hh = yy - y0;
    if (draw) {
      g.fillStyle = '#101d33'; g.strokeStyle = '#2a3a55'; g.lineWidth = 2;
      g.beginPath(); g.roundRect ? g.roundRect(pad, y0, tw, hh, 14) : g.rect(pad, y0, tw, hh); g.fill(); g.stroke();
      ops.forEach(f => f());
    }
    return hh;
  };
  y += 30;
  const hasArt = !!ctx.countyFeature, hasPrec = !!(ctx.precincts?.length);
  // the art stops a clear gap above the caveat (or the footer rule when there is no caveat)
  let cavTop = limit + 14 - 16;
  let cavLs = [];
  if (hasPrec) {
    g.font = SANS(600, 17);
    cavLs = wrapAll(g, PRECINCT_CAVEAT + (prec && ctx.precinctPseudo ? ' This area is a Census pseudo voting district.' : ''), tw, 3).slice(0, 2);
    cavTop = limit - 22 - (cavLs.length - 1) * 22 - 14; /* top of the first caveat line */
  }
  const artBottom = cavTop - 18;
  /* the map art is always drawn: the key dates box gives up room first (smaller type, fewer dates with a
     "N more dates in the full guide" line, notes cut to one line with "..."), down to a 180px art box */
  const ART_MIN = ctx.code === 'NC' ? 140 : 180, GAP = 24;
  const room = (S, n, nm) => artBottom - (y + panel(S, n, false, y, nm) + GAP);
  let S = 1.15, rowsMax = Math.min(rows.length, 4), noteMax = 2;
  const steps = [];
  for (const nm of [2, 1]) for (let n = rowsMax; n >= 1; n--) for (let sc = 1.15; sc >= 0.7 - 1e-9; sc -= 0.05) steps.push([Math.round(sc * 100) / 100, n, nm]);
  if (hasArt) {
    const ok = steps.find(([sc, n, nm]) => room(sc, n, nm) >= ART_MIN) || steps.filter(([sc, n, nm]) => nm === 1 && n === 1).sort((p, q) => room(q[0], q[1], q[2]) - room(p[0], p[1], p[2]))[0];
    [S, rowsMax, noteMax] = ok;
  } else {
    while (y + panel(S, rowsMax, false, y) > limit) { if (S > .8) S -= .05; else if (rowsMax > 1) { rowsMax--; S = 1.15; } else break; }
  }
  const ph = panel(S, rowsMax, true, y, noteMax);
  let drew = false;
  if (hasArt && artBottom - (y + ph + GAP) >= 60) drew = countyArt(g, ctx, [pad + 40, y + ph + GAP, W - pad - 40, artBottom]); cv.__box = Math.round(artBottom - (y + ph + GAP));
  if (hasPrec) {
    g.font = SANS(600, 17); g.fillStyle = '#8fa0b8';
    cavLs.forEach((l, i) => { g.textAlign = drew ? 'center' : 'left'; g.fillText(l, drew ? W / 2 : pad, limit - 22 + (i - (cavLs.length - 1)) * 22); });
    g.textAlign = 'left';
  }
  return cv;
}

const blob = cv => new Promise((resolve, reject) => cv.toBlob(b => b ? resolve(b) : reject(Error('png')), 'image/png'));
async function canvases(ctx) { return ctx.level ? [await areaCard(ctx), await stepsCard(ctx)] : [await overviewCard(ctx), await stepsCard(ctx)]; }
async function files(ctx) {
  const cvs = await canvases(ctx);
  return Promise.all(cvs.map(async (cv, i) => new File([await blob(cv)], 'ypa-war-map-' + ctx.code.toLowerCase() + (ctx.level ? '-' + ctx.county + (ctx.level === 'precinct' ? '-precinct-' + String(ctx.precinctId).replace(/[^\w-]+/g, '-') : '') : '') + '-' + (i + 1) + 'of2.png', {type: 'image/png'})));
}
window.YPACards = {canvases, files};
})();
