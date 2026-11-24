/* ═══════════════════════════════════════════════════════════════════════════
   HSNT WMS — คู่มือการใช้งาน (v2)

   Standalone. No backend, no login, no database: the lesson content is the
   same plain data files the first guide used, and the only thing stored is
   which steps you ticked, in your own browser.

   The shape of a lesson page changed. The first guide showed everything at
   once, which the owner read and called unreadable. Here a lesson is a
   sequence: one step on screen at a time, the picture of the screen beside the
   words, and the number of the step you are on lit up on that picture. What
   must not be missed — the warnings and the error messages — stays on the page
   under the stage, not hidden behind the step you happen to be on.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var G = window.WMSGuide;
  var SHOTS = (G && G.shots) || {};
  var LS_TICKS = 'hsnt.guide2.ticks';
  var LS_LAST = 'hsnt.guide2.last';
  var LS_SEEN = 'hsnt.guide2.seen';
  var LS_LANG = 'hsnt.guide2.lang';

  var HTML_LANG = { en: 'en', th: 'th', zh: 'zh-CN' };

  var state = { lang: 'th', route: { name: 'home' }, step: 0, query: '' };

  /* ── storage, which may be unavailable in a locked-down browser ─────────── */
  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  }
  function readStr(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStr(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  var ticks = read(LS_TICKS, {});
  var seen = read(LS_SEEN, []);

  /* ── content helpers ───────────────────────────────────────────────────── */
  function C() { return G.content[state.lang]; }
  function T(key) {
    var ui = C().ui || {};
    return ui[key] !== undefined ? ui[key] : (G.content.en.ui[key] !== undefined ? G.content.en.ui[key] : key);
  }
  function lessons() { return C().lessons || []; }
  function lessonById(id) {
    var all = lessons();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  /** **bold** and `code`, the only markup the content files use. */
  function inline(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function stepsOf(l) { return (l && l.steps) || []; }
  function tickKey(l, i) { return l.id + ':' + i; }
  function ticked(l, i) { return !!ticks[tickKey(l, i)]; }
  function tickedCount(l) {
    var n = 0;
    for (var i = 0; i < stepsOf(l).length; i++) if (ticked(l, i)) n++;
    return n;
  }
  function lessonDone(l) {
    var s = stepsOf(l);
    return s.length > 0 && tickedCount(l) === s.length;
  }

  /* ── the categories on the home page, in the order work happens ─────────── */
  var GROUP_ICON = {
    start: '<path d="M3 9.5 12 4l9 5.5"/><path d="M5 8.8V20h14V8.8"/>',
    setup: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4a1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9"/>',
    inbound: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>',
    stock: '<path d="M3 7h18v14H3z"/><path d="M3 12h18"/><path d="M9 7v14"/>',
    outbound: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M4 3h16"/>',
    after: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    planning: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    other: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/>'
  };

  function groupsInOrder() {
    var out = [], byId = {}, all = lessons();
    for (var i = 0; i < all.length; i++) {
      var g = all[i].group;
      if (!byId[g]) { byId[g] = { id: g, items: [] }; out.push(byId[g]); }
      byId[g].items.push(all[i]);
    }
    return out;
  }
  function groupLabel(id) {
    var g = (C().groups || {})[id];
    if (typeof g === 'string') return g;
    if (g && g.t) return g.t;
    return id;
  }
  function groupBlurb(id) {
    var b = (C().ui && C().ui.g2Blurbs) || {};
    return b[id] || '';
  }

  function icon(paths) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
           'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }

  /* ── home ──────────────────────────────────────────────────────────────── */
  function pageHome() {
    var h = '';
    h += '<section class="hero">' +
         '<h1>' + esc(T('g2HomeTitle')) + '</h1>' +
         '<p>' + esc(T('g2HomeLead')) + '</p></section>';

    h += '<div class="finder"><div class="finder-box">' +
         '<svg class="mag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
         'stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>' +
         '<input id="finder" type="search" autocomplete="off" placeholder="' + esc(T('g2FindPh')) + '" ' +
         'aria-label="' + esc(T('g2FindPh')) + '" value="' + esc(state.query) + '">' +
         '</div><div class="chips">';
    var chips = C().ui.g2Chips || [];
    for (var ci = 0; ci < chips.length; ci++) {
      h += '<button type="button" class="chip" data-chip="' + esc(chips[ci].q) + '">' + esc(chips[ci].t) + '</button>';
    }
    h += '</div></div>';

    h += resumeBlock();

    h += '<div class="sec-title"><h2>' + esc(T('g2ByArea')) + '</h2><span>' + esc(T('g2ByAreaSub')) + '</span></div>';
    h += '<div class="cards">';
    var gs = groupsInOrder();
    for (var i = 0; i < gs.length; i++) {
      var done = 0;
      for (var j = 0; j < gs[i].items.length; j++) if (lessonDone(gs[i].items[j])) done++;
      h += '<a class="cat" href="#/area/' + esc(gs[i].id) + '">' +
           '<span class="ci">' + icon(GROUP_ICON[gs[i].id] || GROUP_ICON.other) + '</span>' +
           '<h3>' + esc(groupLabel(gs[i].id)) + '</h3>' +
           '<p>' + esc(groupBlurb(gs[i].id)) + '</p>' +
           '<div class="n">' + esc(T('g2NLessons').replace('{n}', gs[i].items.length)) +
           (done ? ' · ' + esc(T('g2NDone').replace('{n}', done)) : '') + '</div></a>';
    }
    h += '</div>';

    if (seen.length) {
      h += '<div class="sec-title"><h2>' + esc(T('g2Recent')) + '</h2></div><div class="lesson-links">';
      for (var k = 0; k < seen.length && k < 6; k++) {
        var rl = lessonById(seen[k]);
        if (rl) h += lessonLink(rl);
      }
      h += '</div>';
    }
    return h;
  }

  function lessonLink(l) {
    return '<a class="ll' + (lessonDone(l) ? ' done' : '') + '" href="#/lesson/' + esc(l.id) + '">' +
           '<span class="no">' + (lessonDone(l) ? '✓' : esc(l.no)) + '</span>' +
           '<span>' + esc(l.title) + '</span></a>';
  }

  function resumeBlock() {
    var id = readStr(LS_LAST);
    if (!id) return '';
    var l = lessonById(id);
    if (!l) return '';
    var n = tickedCount(l), total = stepsOf(l).length;
    if (!total || n === total) return '';
    return '<div class="resume"><div>' +
      '<div class="rt">' + esc(T('g2ResumeTitle')) + '</div>' +
      '<p class="rb">' + inline(T('g2ResumeBody').replace('{title}', l.title)
        .replace('{done}', n).replace('{total}', total)) + '</p></div>' +
      '<a class="btn primary" href="#/lesson/' + esc(l.id) + '">' + esc(T('g2ResumeBtn')) + '</a></div>';
  }

  /* ── one area ──────────────────────────────────────────────────────────── */
  function pageArea(gid) {
    var gs = groupsInOrder(), g = null;
    for (var i = 0; i < gs.length; i++) if (gs[i].id === gid) g = gs[i];
    if (!g) return '<p class="empty">' + esc(T('g2NotFound')) + '</p>';
    var h = '<div class="crumbs"><a href="#/home">' + esc(T('g2Home')) + '</a> › ' + esc(groupLabel(gid)) + '</div>';
    h += '<div class="lhead"><h1>' + esc(groupLabel(gid)) + '</h1>' +
         '<p class="lead">' + esc(groupBlurb(gid)) + '</p></div><div class="lesson-links">';
    for (var j = 0; j < g.items.length; j++) h += lessonLink(g.items[j]);
    return h + '</div>';
  }

  /* ── a lesson, one step at a time ──────────────────────────────────────── */
  function pageLesson(id) {
    var l = lessonById(id);
    if (!l) return '<p class="empty">' + esc(T('g2NotFound')) + '</p>';

    writeStr(LS_LAST, l.id);
    remember(l.id);

    var steps = stepsOf(l);
    var total = steps.length;
    if (state.step >= total) state.step = Math.max(0, total - 1);
    var i = state.step;
    var st = steps[i] || { t: '', d: '' };

    var h = '<div class="crumbs"><a href="#/home">' + esc(T('g2Home')) + '</a> › ' +
            '<a href="#/area/' + esc(l.group) + '">' + esc(groupLabel(l.group)) + '</a> › ' +
            esc(l.title) + '</div>';

    h += '<div class="lhead">' +
         '<div class="eyebrow">' + esc(T('g2LessonN').replace('{n}', l.no).replace('{total}', lessons().length)) + '</div>' +
         '<h1>' + esc(l.title) + '</h1>' +
         '<p class="lead">' + inline(l.purpose) + '</p></div>';

    /* the row of step numbers, so you can jump about */
    if (total) {
      h += '<div class="rail" role="group" aria-label="' + esc(T('g2Steps')) + '">';
      for (var s = 0; s < total; s++) {
        h += '<button type="button" data-step="' + s + '"' +
             (s === i ? ' aria-current="true"' : '') +
             (ticked(l, s) ? ' class="ok"' : '') +
             ' aria-label="' + esc(T('g2StepN').replace('{n}', s + 1)) + '">' + (s + 1) + '</button>';
      }
      h += '</div>';
    }

    h += '<div class="stage"><div class="stage-grid">' + shotFor(l, i) +
         '<div class="say">' +
         '<div class="stepno">' + esc(T('g2StepOf').replace('{n}', i + 1).replace('{total}', total)) + '</div>' +
         '<h2>' + inline(st.t) + '</h2>' +
         (st.d ? '<p class="d">' + inline(st.d) + '</p>' : '') +
         (st.r ? '<div class="result"><b>' + esc(T('g2Result')) + '</b>' + inline(st.r) + '</div>' : '') +
         '<label class="tickrow"><input type="checkbox" data-tick="' + esc(tickKey(l, i)) + '"' +
           (ticked(l, i) ? ' checked' : '') + '> ' + esc(T('g2Ticked')) + '</label>' +
         '<div class="navrow">' +
           '<button class="btn" type="button" id="prev"' + (i === 0 ? ' disabled' : '') + '>← ' + esc(T('g2Prev')) + '</button>' +
           '<span class="count">' + esc(T('g2Progress').replace('{done}', tickedCount(l)).replace('{total}', total)) + '</span>' +
           '<button class="btn primary" type="button" id="next"' + (i >= total - 1 ? ' disabled' : '') + '>' + esc(T('g2Next')) + ' →</button>' +
         '</div></div></div></div>';

    /* what must not be missed, always on the page */
    h += '<div class="panels">';
    for (var w = 0; w < (l.cautions || []).length; w++) {
      h += '<div class="callout warn">' + inline(l.cautions[w]) + '</div>';
    }
    h += panel(T('g2Who'), ul(l.who));
    h += panel(T('g2Prepare'), ul(l.prepare));
    h += panel(T('g2Outcome'), ul(l.outcome));
    h += panel(T('g2Errors'), errList(l.errors));
    if (l.next) h += panel(T('g2Next2'), '<p>' + inline(l.next) + '</p>');
    h += '</div>';

    return h;
  }

  function panel(title, body) {
    if (!body) return '';
    return '<details class="panel"><summary>' + esc(title) + '</summary><div class="pb">' + body + '</div></details>';
  }
  function ul(items) {
    if (!items || !items.length) return '';
    var h = '<ul>';
    for (var i = 0; i < items.length; i++) h += '<li>' + inline(items[i]) + '</li>';
    return h + '</ul>';
  }
  function errList(items) {
    if (!items || !items.length) return '';
    var h = '<div class="errs">';
    for (var i = 0; i < items.length; i++) {
      h += '<div class="err"><div class="m">' + esc(items[i].msg) + '</div>' +
           '<p class="f">' + inline(items[i].fix) + '</p></div>';
    }
    return h + '</div>';
  }

  /** The picture of the screen, with the step numbers drawn on it. */
  function shotFor(l, stepIndex) {
    var shot = SHOTS[l.id];
    var h = '<div class="shot">';
    if (shot && shot.file) {
      h += '<img src="shots/' + esc(shot.file) + '" width="' + esc(shot.w) + '" height="' + esc(shot.h) +
           '" alt="' + esc(T('g2ShotAlt').replace('{screen}', shot.screen || l.route || '')) + '">';
    } else {
      h += '<div class="shot-none">' +
           '<div><div class="sn-t">' + esc(T('g2ShotMissing')) + '</div>' +
           '<p style="margin:.3rem 0 0;font-size:.86rem">' + esc(T('g2ShotMissingHow')) + ' <code>' +
           esc((shot && shot.screen) || l.route || '') + '</code></p></div></div>';
    }
    var marks = (shot && shot.marks) || [];
    for (var m = 0; m < marks.length; m++) {
      if (!marks[m]) continue;
      h += '<span class="marker' + (m === stepIndex ? ' now' : ' dim') + '" ' +
           'style="left:' + marks[m].x + '%;top:' + marks[m].y + '%" aria-hidden="true">' + (m + 1) + '</span>';
    }
    return h + '</div>';
  }

  function remember(id) {
    var out = [id];
    for (var i = 0; i < seen.length; i++) if (seen[i] !== id && out.length < 8) out.push(seen[i]);
    seen = out;
    write(LS_SEEN, seen);
  }

  /* ── search ────────────────────────────────────────────────────────────── */
  function pageSearch() {
    var q = state.query.trim().toLowerCase();
    var h = '<div class="finder"><div class="finder-box">' +
            '<svg class="mag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
            '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>' +
            '<input id="finder" type="search" autocomplete="off" value="' + esc(state.query) + '" ' +
            'placeholder="' + esc(T('g2FindPh')) + '" aria-label="' + esc(T('g2FindPh')) + '"></div></div>';
    if (q.length < 2) return h + '<p class="empty">' + esc(T('g2FindStart')) + '</p>';

    var all = lessons(), hits = [];
    for (var i = 0; i < all.length; i++) {
      var l = all[i];
      var hay = [l.title, l.purpose, l.keywords || '', l.route || ''];
      for (var s = 0; s < stepsOf(l).length; s++) hay.push(stepsOf(l)[s].t + ' ' + (stepsOf(l)[s].d || ''));
      if (hay.join(' ').toLowerCase().indexOf(q) >= 0) hits.push(l);
    }
    if (!hits.length) return h + '<p class="empty">' + esc(T('g2FindNone').replace('{q}', state.query)) + '</p>';

    h += '<div class="sec-title"><h2>' + esc(T('g2FindHits').replace('{n}', hits.length)) + '</h2></div><div class="hits">';
    for (var k = 0; k < hits.length; k++) {
      h += '<a class="hit" href="#/lesson/' + esc(hits[k].id) + '">' +
           '<div class="ht">' + esc(hits[k].title) + '</div>' +
           '<div class="hs">' + esc(groupLabel(hits[k].group)) + ' · ' + esc(hits[k].route || '') + '</div></a>';
    }
    return h + '</div>';
  }

  /* ── routing ───────────────────────────────────────────────────────────── */
  function parseHash() {
    var hash = (location.hash || '').replace(/^#\/?/, '');
    var parts = hash.split('/');
    if (parts[0] === 'lesson' && parts[1]) return { name: 'lesson', id: parts[1] };
    if (parts[0] === 'area' && parts[1]) return { name: 'area', id: parts[1] };
    if (parts[0] === 'search') return { name: 'search' };
    return { name: 'home' };
  }

  function render() {
    var r = state.route, html;
    if (r.name === 'lesson') html = pageLesson(r.id);
    else if (r.name === 'area') html = pageArea(r.id);
    else if (r.name === 'search') html = pageSearch();
    else html = pageHome();

    document.getElementById('main').innerHTML = html;
    document.documentElement.lang = HTML_LANG[state.lang];
    document.title = C().meta.docTitle;

    var nodes = document.querySelectorAll('[data-t]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = T(nodes[i].getAttribute('data-t'));
    var langs = document.querySelectorAll('.lang');
    for (i = 0; i < langs.length; i++) {
      langs[i].setAttribute('aria-pressed', langs[i].getAttribute('data-lang') === state.lang ? 'true' : 'false');
    }
  }

  function onRoute() {
    var next = parseHash();
    if (!(state.route.name === next.name && state.route.id === next.id)) state.step = 0;
    state.route = next;
    render();
    window.scrollTo(0, 0);
  }

  function boot() {
    // Opened from the WMS with ?lang=th|en|zh-CN: start in the app's language,
    // so a reader who switched the system to Thai does not land on English.
    // The app writes 'zh-CN'; the guide calls that language 'zh'.
    var asked = (location.search.match(/[?&]lang=([A-Za-z-]+)/) || [])[1];
    if (asked) asked = asked.toLowerCase() === 'zh-cn' ? 'zh' : asked.toLowerCase();
    var saved = readStr(LS_LANG);
    if (asked && G.content[asked]) { state.lang = asked; writeStr(LS_LANG, asked); }
    else if (saved && G.content[saved]) state.lang = saved;

    window.addEventListener('hashchange', onRoute);

    document.addEventListener('click', function (e) {
      var t = e.target;
      var lang = t.closest && t.closest('.lang');
      if (lang) { state.lang = lang.getAttribute('data-lang'); writeStr(LS_LANG, state.lang); render(); return; }

      var chip = t.closest && t.closest('.chip');
      if (chip) {
        state.query = chip.getAttribute('data-chip');
        state.route = { name: 'search' };
        if (location.hash !== '#/search') { location.hash = '#/search'; } else { render(); }
        return;
      }

      var stepBtn = t.closest && t.closest('[data-step]');
      if (stepBtn) { state.step = parseInt(stepBtn.getAttribute('data-step'), 10); render(); return; }

      if (t.id === 'next') { state.step++; render(); return; }
      if (t.id === 'prev') { state.step--; render(); return; }
      if (t.id === 'print') { window.print(); return; }
    });

    document.addEventListener('change', function (e) {
      var cb = e.target;
      if (cb && cb.getAttribute && cb.getAttribute('data-tick')) {
        var key = cb.getAttribute('data-tick');
        if (cb.checked) ticks[key] = true; else delete ticks[key];
        write(LS_TICKS, ticks);
        render();
      }
    });

    document.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'finder') {
        state.query = e.target.value;
        if (state.query.trim().length >= 2) {
          if (state.route.name !== 'search') {
            state.route = { name: 'search' };
            history.replaceState(null, '', '#/search');
          }
          var pos = e.target.selectionStart;
          render();
          var box = document.getElementById('finder');
          if (box) { box.focus(); try { box.setSelectionRange(pos, pos); } catch (err) { /* search inputs */ } }
        }
      }
    });

    onRoute();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
