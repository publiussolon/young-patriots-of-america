/* Young Patriots of America: site behavior. Plain JS, no build step. */
(function () {
  'use strict';
  var CFG = window.YPA || {};
  var STATES = {"AL":"Alabama","AK":"Alaska","AZ":"Arizona","AR":"Arkansas","CA":"California","CO":"Colorado","CT":"Connecticut","DE":"Delaware","DC":"District of Columbia","FL":"Florida","GA":"Georgia","HI":"Hawaii","ID":"Idaho","IL":"Illinois","IN":"Indiana","IA":"Iowa","KS":"Kansas","KY":"Kentucky","LA":"Louisiana","ME":"Maine","MD":"Maryland","MA":"Massachusetts","MI":"Michigan","MN":"Minnesota","MS":"Mississippi","MO":"Missouri","MT":"Montana","NE":"Nebraska","NV":"Nevada","NH":"New Hampshire","NJ":"New Jersey","NM":"New Mexico","NY":"New York","NC":"North Carolina","ND":"North Dakota","OH":"Ohio","OK":"Oklahoma","OR":"Oregon","PA":"Pennsylvania","RI":"Rhode Island","SC":"South Carolina","SD":"South Dakota","TN":"Tennessee","TX":"Texas","UT":"Utah","VT":"Vermont","VA":"Virginia","WA":"Washington","WV":"West Virginia","WI":"Wisconsin","WY":"Wyoming"};
  var LEVEL_LABEL = { 'state': 'State chapter', 'state-region': 'Area chapter', 'city': 'City chapter', 'special': 'Special account', 'national': 'National' };
  var LEVEL_ORDER = { 'state': 0, 'state-region': 1, 'city': 2, 'special': 3 };
  var page = document.body.getAttribute('data-page') || '';
  var chapters = [];
  var selected = '';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function stateName(c) { return STATES[c] || c; }
  function xUrl(h) { return 'https://x.com/' + h; }
  function dmUrl(id) { return 'https://x.com/messages/compose?recipient_id=' + id; }
  function mailto(to, subject, body) { return 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body).replace(/%0A/g, '%0D%0A'); }
  function gmail(to, subject, body) { return 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(to) + '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body); }

  /* ---------- shared chrome ---------- */
  function setupChrome() {
    var toggle = $('.nav-toggle'), nav = $('#site-nav');
    if (toggle && nav) {
      var set = function (open) { nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open ? 'true' : 'false'); toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu'); };
      toggle.addEventListener('click', function (e) { e.stopPropagation(); set(!nav.classList.contains('open')); });
      document.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target)) set(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { set(false); toggle.focus(); } });
    }
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
    $$('[data-x-link]').forEach(function (a) { a.href = xUrl(CFG.xHandle); if (a.hasAttribute('data-x-text')) a.textContent = '@' + CFG.xHandle; });
    $$('[data-dm-link]').forEach(function (a) { a.href = dmUrl(CFG.xId); });
    $$('[data-email-link]').forEach(function (a) { a.href = 'mailto:' + CFG.contactEmail; if (a.hasAttribute('data-email-text')) a.textContent = CFG.contactEmail; });
    $$('[data-app-email]').forEach(function (el) { el.textContent = CFG.applicationsEmail; });
    $$('[data-war-map]').forEach(function (a) { if (CFG.warMapPreviewUrl) a.href = CFG.warMapPreviewUrl; });
    $$('select[data-states]').forEach(function (sel) {
      var first = sel.options.length ? sel.options[0].outerHTML : '';
      var opts = Object.keys(STATES).sort(function (a, b) { return STATES[a].localeCompare(STATES[b]); }).map(function (k) { return '<option value="' + k + '">' + esc(STATES[k]) + '</option>'; }).join('');
      sel.innerHTML = first + opts;
    });
  }

  /* ---------- data ---------- */
  function loadChapters() {
    return fetch('/data/chapters.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { chapters = d.chapters || []; return d; });
  }
  function byState(code) { return chapters.filter(function (c) { return c.state === code; }).sort(function (a, b) { return (LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]) || a.name.localeCompare(b.name); }); }
  function stateStatus(code) {
    var l = byState(code);
    if (l.some(function (c) { return c.level === 'state'; })) return 'has';
    return l.length ? 'local' : 'none';
  }
  function whereOf(c) {
    if (c.level === 'city') return [c.area, stateName(c.state)].filter(Boolean).join(', ');
    if (c.level === 'state-region') return [c.area, stateName(c.state)].filter(Boolean).join(' · ');
    if (c.level === 'state') return stateName(c.state);
    return 'Network account';
  }

  /* ---------- map ---------- */
  function renderMap(el, onPick) {
    var M = window.YPA_MAP; if (!M || !el) return;
    var h = '<svg class="map-svg" viewBox="0 0 960 590" role="group" aria-label="Map of the United States. Select a state.">';
    Object.keys(M).sort().forEach(function (code) {
      var st = stateStatus(code);
      var label = stateName(code) + (st === 'has' ? ' (state chapter)' : st === 'local' ? ' (local chapter)' : ' (no chapter yet)');
      h += '<path d="' + M[code].d + '" data-state="' + code + '" class="' + (st === 'none' ? '' : st) + '" tabindex="0" role="button" aria-label="' + esc(label) + '"><title>' + esc(label) + '</title></path>';
    });
    el.innerHTML = h + '</svg>';
    $$('path', el).forEach(function (p) {
      p.addEventListener('click', function () { onPick(p.getAttribute('data-state')); });
      p.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(p.getAttribute('data-state')); } });
    });
  }
  function markSelected(code) { $$('.map-svg path').forEach(function (p) { p.classList.toggle('selected', p.getAttribute('data-state') === code); }); }

  /* ---------- chapter cards ---------- */
  function cardHtml(c, opts) {
    opts = opts || {};
    var links = '';
    if (c.x) links += '<a class="primary" href="' + xUrl(c.x) + '" target="_blank" rel="noopener">@' + esc(c.x) + ' on X ↗</a>';
    if (c.x_id) links += '<a href="' + dmUrl(c.x_id) + '" target="_blank" rel="noopener" aria-label="Send a direct message to ' + esc(c.name) + ' on X">DM on X</a>';
    if (c.email) links += '<a href="mailto:' + esc(c.email) + '">Email</a>';
    if (c.website) links += '<a href="' + esc(c.website) + '" target="_blank" rel="noopener">Website ↗</a>';
    return '<article class="chap"><span class="lvl">' + esc(LEVEL_LABEL[c.level] || c.level) + '</span><h3>' + esc(c.name) + '</h3><div class="where">' + esc(whereOf(c)) + '</div><div class="links">' + links + '</div></article>';
  }

  function statePanelHtml(code) {
    var list = byState(code), name = stateName(code), st = stateStatus(code);
    var h = '<p class="kicker">' + esc(st === 'none' ? 'No chapter yet' : 'Chapters in this state') + '</p><h3>' + esc(name) + '</h3>';
    if (list.length) {
      h += list.map(function (c) {
        var l = '';
        if (c.x) l += '<a href="' + xUrl(c.x) + '" target="_blank" rel="noopener">@' + esc(c.x) + ' ↗</a>';
        if (c.x_id) l += '<a href="' + dmUrl(c.x_id) + '" target="_blank" rel="noopener">DM on X</a>';
        if (c.email) l += '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>';
        if (c.website) l += '<a href="' + esc(c.website) + '" target="_blank" rel="noopener">Website ↗</a>';
        return '<div class="mini"><b>' + esc(c.name) + '</b><small>' + esc(LEVEL_LABEL[c.level]) + (c.area && c.level !== 'state' ? ' · ' + esc(c.area) : '') + '</small><div class="links">' + l + '</div></div>';
      }).join('');
      if (st === 'local') h += '<div class="nochap"><b>No statewide chapter yet.</b> You could be the one to start it.</div>';
      h += '<div class="btn-row"><a class="btn gold small" href="/join/?state=' + code + '">Join in ' + esc(name) + '</a><a class="btn small" href="/start-a-chapter/?state=' + code + '">Start another chapter</a></div>';
    } else {
      h += '<div class="nochap"><b>No chapter yet — start one.</b><br>There is no Young Patriots chapter listed for ' + esc(name) + '. You can be the first.</div>' +
        '<div class="btn-row"><a class="btn gold small" href="/start-a-chapter/?state=' + code + '">Start a chapter in ' + esc(name) + '</a><a class="btn small" href="/join/?state=' + code + '">Reach out to the national team</a></div>';
    }
    return h;
  }

  /* ---------- pages ---------- */
  function initStats() {
    var s = chapters.filter(function (c) { return c.level === 'state'; }).length;
    var l = chapters.filter(function (c) { return c.level === 'city' || c.level === 'state-region'; }).length;
    var states = {}; chapters.forEach(function (c) { if (c.state) states[c.state] = 1; });
    var set = function (k, v) { $$('[data-stat="' + k + '"]').forEach(function (e) { e.textContent = v; }); };
    set('state', s); set('local', l); set('states', Object.keys(states).length);
  }

  function initHome() {
    var sel = $('#home-state'), go = $('#home-go');
    if (go) go.addEventListener('click', function (e) { e.preventDefault(); location.href = '/chapters/' + (sel && sel.value ? '?state=' + sel.value : ''); });
    renderMap($('#home-map'), function (code) { location.href = '/chapters/?state=' + code + '#finder'; });
  }

  function initDirectory() {
    var q = $('#q'), fs = $('#f-state'), fl = $('#f-level'), list = $('#chapter-list'), count = $('#result-count'), panel = $('#state-panel');
    function pick(code, scroll) {
      selected = code || '';
      markSelected(selected);
      if (fs) fs.value = selected;
      panel.innerHTML = selected ? statePanelHtml(selected) : '<span class="star" aria-hidden="true">✦</span><h3>Choose a state</h3><p class="muted">Select a state on the map, or use the list below, to see its chapters or how to start one.</p>';
      var u = new URL(location.href); if (selected) u.searchParams.set('state', selected); else u.searchParams.delete('state');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
      render();
      if (scroll && window.matchMedia('(max-width:900px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function render() {
      var term = (q.value || '').trim().toLowerCase(), st = fs.value, lv = fl.value;
      var items = chapters.filter(function (c) {
        if (st && c.state !== st) return false;
        if (lv === 'local' ? !(c.level === 'city' || c.level === 'state-region') : (lv && c.level !== lv)) return false;
        if (!term) return true;
        return [c.name, c.area, c.x, c.state, c.state ? stateName(c.state) : '', LEVEL_LABEL[c.level]].join(' ').toLowerCase().indexOf(term) >= 0;
      });
      count.textContent = items.length + ' of ' + chapters.length + ' chapters and official accounts';
      if (!items.length) {
        var nm = st ? stateName(st) : 'that search';
        list.innerHTML = '<div class="empty-state"><b>No chapter found for ' + esc(nm) + '.</b> <a href="/start-a-chapter/' + (st ? '?state=' + st : '') + '">No chapter yet — start one</a>.</div>';
      } else list.innerHTML = items.map(cardHtml).join('');
    }
    renderMap($('#us-map'), function (code) { pick(code, true); });
    q.addEventListener('input', render); fl.addEventListener('change', render);
    fs.addEventListener('change', function () { pick(fs.value, false); });
    var none = Object.keys(STATES).filter(function (k) { return stateStatus(k) === 'none'; }).sort(function (a, b) { return STATES[a].localeCompare(STATES[b]); });
    $('#no-chapter-list').innerHTML = none.map(function (k) { return '<li><a href="/start-a-chapter/?state=' + k + '">' + esc(STATES[k]) + '</a></li>'; }).join('');
    $('#no-chapter-count').textContent = none.length;
    pick(new URLSearchParams(location.search).get('state') || '', false);
  }

  function initStart() {
    var f = $('#chapter-form'), out = $('#app-preview'), sel = $('#c-state');
    var pre = new URLSearchParams(location.search).get('state'); if (pre && STATES[pre]) sel.value = pre;
    var existing = $('#existing');
    function build() {
      var code = sel.value, type = (f.querySelector('input[name="ctype"]:checked') || {}).value || '';
      var typeLabel = type ? type.charAt(0).toUpperCase() + type.slice(1) : 'New';
      var stName = code ? stateName(code) : '[your state]';
      var subject = typeLabel + ' chapter application: ' + stName;
      var body = 'Hello Young Patriots team,\n\nI\'m in ' + stName + ' and I\'d like to start a ' + (type || '[state / county / city]') + ' chapter of the Young Patriots.\n\nX handle: ' + ($('#c-x').value || '') + '\nCity / county: ' + ($('#c-place').value || '') + '\nWhy I want to start a chapter: ' + ($('#c-why').value || '') + '\n\nThank you!';
      out.textContent = 'To: ' + CFG.applicationsEmail + '\nSubject: ' + subject + '\n\n' + body;
      var ready = !!(code && type);
      var m = $('#send-mailto'), g = $('#send-gmail');
      m.href = ready ? mailto(CFG.applicationsEmail, subject, body) : '#'; g.href = ready ? gmail(CFG.applicationsEmail, subject, body) : '#';
      [m, g].forEach(function (a) { a.setAttribute('aria-disabled', ready ? 'false' : 'true'); a.style.opacity = ready ? '' : '.5'; a.style.pointerEvents = ready ? '' : 'none'; });
      $('#ready-hint').hidden = ready;
      var list = code ? byState(code) : [];
      existing.innerHTML = list.length ? '<div class="note"><strong>' + esc(stateName(code)) + ' already has ' + (list.length === 1 ? 'a listed chapter' : list.length + ' listed chapters') + '.</strong> Consider reaching out first: ' + list.map(function (c) { return '<a href="' + xUrl(c.x) + '" target="_blank" rel="noopener">' + esc(c.name) + '</a>'; }).join(', ') + '. You can still apply for a county or city chapter.</div>' : (code ? '<div class="note"><strong>No chapter is listed for ' + esc(stateName(code)) + ' yet.</strong> You would be the first.</div>' : '');
      return body;
    }
    f.addEventListener('input', build); f.addEventListener('change', build); f.addEventListener('submit', function (e) { e.preventDefault(); });
    $('#copy-app').addEventListener('click', function () { var b = $('#copy-app'); navigator.clipboard.writeText(out.textContent).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Select the text to copy'; }); });
    build();
  }

  function initJoin() {
    var sel = $('#j-state'), box = $('#j-result');
    var pre = new URLSearchParams(location.search).get('state'); if (pre && STATES[pre]) sel.value = pre;
    function render() {
      var code = sel.value;
      var mailBtn = $('#j-mail');
      var subject = 'Joining Young Patriots' + (code ? ': ' + stateName(code) : '');
      var body = 'Hello Young Patriots team,\n\nI\'d like to get involved' + (code ? ' in ' + stateName(code) : '') + '.\n\nName:\nX handle:\nCity / county:\nHow I\'d like to help:\n\nThank you!';
      mailBtn.href = mailto(CFG.contactEmail, subject, body);
      if (!code) { box.innerHTML = '<p class="muted">Pick your state to see who to contact.</p>'; return; }
      var list = byState(code);
      if (list.length) {
        box.innerHTML = '<h3>Chapters in ' + esc(stateName(code)) + '</h3><div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">' + list.map(cardHtml).join('') + '</div><p class="muted" style="margin-top:12px">Message the chapter on X to say you want to get involved. A statewide chapter can point you to the right local group.</p>';
      } else {
        box.innerHTML = '<div class="nochap"><b>No chapter yet — start one.</b><br>There is no chapter listed for ' + esc(stateName(code)) + '. You can start one, or email the national team and ask to be connected with other Young Patriots nearby.</div><div class="btn-row" style="margin-top:12px"><a class="btn gold" href="/start-a-chapter/?state=' + code + '">Start a chapter in ' + esc(stateName(code)) + '</a></div>';
      }
    }
    sel.addEventListener('change', render); render();
  }

  function initOfficial() {
    var el = $('#official-list'); if (!el) return;
    var items = chapters.filter(function (c) { return c.level === 'special'; });
    el.innerHTML = items.map(cardHtml).join('');
  }

  function initDocs() {
    $$('.doc').forEach(function (doc) {
      var url = doc.getAttribute('data-doc');
      var ready = $('.doc-ready', doc), soon = $('.doc-soon', doc);
      function show(ok) { ready.hidden = !ok; soon.hidden = ok; }
      fetch(url, { method: 'HEAD', cache: 'no-cache' }).then(function (res) {
        var type = (res.headers.get('content-type') || '').toLowerCase();
        var ok = res.ok && type.indexOf('text/html') < 0;
        show(ok);
        if (ok) renderPdf(doc, url);
      }).catch(function () { show(true); renderPdf(doc, url); });
    });
  }

  var PDFJS_BASE = '/assets/vendor/pdfjs/';
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = PDFJS_BASE + 'pdf.min.js'; s.async = true;
      s.onload = function () { window.pdfjsLib ? resolve(window.pdfjsLib) : reject(new Error('pdf.js missing')); };
      s.onerror = function () { reject(new Error('pdf.js failed to load')); };
      document.head.appendChild(s);
    });
  }

  function renderPdf(doc, url) {
    var box = $('.doc-pages', doc), status = $('.doc-status', doc), counter = $('.doc-counter', doc), fallback = $('.doc-fallback', doc);
    var pages = [], io = null, resizeTimer = 0, lastWidth = 0, pdfDoc = null;
    function fail(err) {
      if (window.console) console.error(err);
      status.hidden = true; counter.hidden = true; box.hidden = true; fallback.hidden = false;
    }
    function drawPage(p) {
      if (!p.page || p.rendering) return;
      var width = box.clientWidth; if (!width) return;
      if (p.renderedWidth === width) return;
      p.rendering = true;
      var base = p.page.getViewport({ scale: 1 });
      var cssScale = width / base.width;
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var scale = cssScale * dpr;
      var maxPixels = 16000000; // stay inside iOS canvas memory limits
      if (base.width * base.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (base.width * base.height));
      var vp = p.page.getViewport({ scale: scale });
      var canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
      var task = p.page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport: vp, background: '#ffffff' });
      p.task = task;
      task.promise.then(function () {
        p.rendering = false; p.task = null; p.renderedWidth = width;
        canvas.setAttribute('aria-hidden', 'true');
        if (p.canvas) p.el.removeChild(p.canvas);
        p.canvas = canvas; p.el.appendChild(canvas); p.el.classList.add('done');
        if (box.clientWidth !== width && p.visible) drawPage(p);
      }, function (e) {
        p.rendering = false; p.task = null;
        if (e && e.name === 'RenderingCancelledException') return;
        fail(e);
      });
    }
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var w = box.clientWidth; if (!w || w === lastWidth) return;
        lastWidth = w;
        pages.forEach(function (p) {
          if (p.task) { try { p.task.cancel(); } catch (e) {} p.rendering = false; }
          p.renderedWidth = 0;
          if (p.visible) drawPage(p);
        });
      }, 200);
    }
    function updateCounter() {
      var best = 0, bestTop = Infinity;
      pages.forEach(function (p, i) { var r = p.el.getBoundingClientRect(); var d = Math.abs(r.top - 80); if (r.bottom > 80 && d < bestTop) { best = i; bestTop = d; } });
      counter.textContent = 'Page ' + (best + 1) + ' of ' + pages.length;
    }
    loadPdfJs().then(function (lib) {
      lib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + 'pdf.worker.min.js';
      return lib.getDocument({ url: url, isEvalSupported: false }).promise;
    }).then(function (pdf) {
      pdfDoc = pdf;
      var jobs = [];
      for (var i = 1; i <= pdf.numPages; i++) jobs.push(pdf.getPage(i));
      return Promise.all(jobs);
    }).then(function (list) {
      list.forEach(function (page, i) {
        var vp = page.getViewport({ scale: 1 });
        var el = document.createElement('div');
        el.className = 'doc-page'; el.style.paddingBottom = (vp.height / vp.width * 100) + '%';
        el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Page ' + (i + 1) + ' of ' + list.length);
        box.appendChild(el);
        pages.push({ page: page, el: el, visible: false, rendering: false, renderedWidth: 0 });
      });
      lastWidth = box.clientWidth;
      status.hidden = true; counter.hidden = false; updateCounter();
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            var p = pages[Array.prototype.indexOf.call(box.children, en.target)];
            if (!p) return; p.visible = en.isIntersecting;
            if (p.visible) drawPage(p);
          });
        }, { rootMargin: '700px 0px' });
        pages.forEach(function (p) { io.observe(p.el); });
      } else pages.forEach(function (p) { p.visible = true; drawPage(p); });
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
      window.addEventListener('scroll', updateCounter, { passive: true });
    }).catch(fail);
  }

  setupChrome();
  if (page === 'docs') initDocs();
  loadChapters().then(function (d) {
    initStats();
    if (page === 'home') initHome();
    if (page === 'chapters') { initDirectory(); initOfficial(); }
    if (page === 'start') initStart();
    if (page === 'join') initJoin();
    if (page === 'about') initOfficial();
  }).catch(function (err) {
    console.error(err);
    $$('[data-needs-data]').forEach(function (el) { el.innerHTML = '<div class="empty-state">The chapter list could not be loaded. Refresh the page, or find us on X at <a href="https://x.com/' + esc(CFG.xHandle) + '">@' + esc(CFG.xHandle) + '</a>.</div>'; });
  });
  if (page === 'start') { /* the form works without chapter data except the "already has a chapter" hint */ }
})();
