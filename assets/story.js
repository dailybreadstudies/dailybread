/* Daily Bread Online — story pictures (Illuminated Pastel theme only)
 *
 * Painted scenes in the Bible text, each cut to a hand-made ink-blot outline (a vector clip-path) with a paler, slightly larger blot
 * behind. Data: data/story/index.json (see its first line), made with tools/story/cut.py. Styles: assets/story.css.
 *
 * Shown only while html[data-palette="pastel"] is set, which assets/pastel.js allows for John's and Sofia's accounts. Nobody else
 * downloads the index or a picture. The reader calls DBStory.decorate(root) after it draws a passage (as for maps and illustrations);
 * switching the theme draws or removes the pictures through the 'dbs-look' event.
 *
 * Layout (agreed 20 Dec 2026; place() works it out from the real sizes on the page). Shape = width ÷ height: wide above 1.2, portrait below 0.9.
 *                         wide                                   square                                portrait
 *   1100 px and up        by turns: beside the text at the left,
 *                         across it, at the right, across it …
 *                         (beside: 10% past the screen; across:
 *                         1.5 × the column, or 58% of the screen's
 *                         height, between paragraphs)             centred, 60% of the column*           beside the text, half of it outside the column
 *   700–1099 px           centred, the column's width            beside the text, 10% past the screen  as square
 *   under 700 px          10% past the screen on each side      the column's width                    the column's width
 * (* with a back blot whose border is about twice the usual width)
 * A picture marked 'top' in the index opens its chapter: large, centred, above the first verse (1.75 × the column on desktop, 1.3 × on iPad).
 * Beside the text: 60% of the column stays clear; left first in every chapter, then the sides alternate; no picture is taller than 80% of the screen.
 * A picture sits after the paragraph that holds its verse. When a margin title or a map/find button is in the way it takes the other side; if
 * that does not help, or it would meet an earlier picture, it moves further down. One with hardly any text left to stand beside (the end of a chapter) is centred instead.
 * A map, find or family tree opened beside the text (1100 px and up) takes the room, so the pictures step aside while one is open.
 */
(function () {
  'use strict';
  var root = document.documentElement, SVG = 'http://www.w3.org/2000/svg';
  if (root.classList.contains('kids')) return;
  var DATA = (document.body && document.body.getAttribute('data-edition') === 'kids' ? '../' : '') + 'data/story/index.json';
  var WIDE = 1100, MID = 700, GAP = 26, CLEAR = 0.6, PAST = 0.1, TALL = 0.8, PHONE = 1.2, SQUARE = 0.6, ACROSS = 1.5, HALO = 1.15;      // PHONE: a wide picture against the screen, 10% past it on each side. SQUARE: a centred square's share of the column; ACROSS: a wide picture that interrupts the text; HALO: its back blot against the usual area (1.15 makes the visible border about twice as wide)

  function pastel() { return root.getAttribute('data-palette') === 'pastel'; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }

  var indexP = null, byId = {};
  function index() {
    return indexP || (indexP = fetch(DATA).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { (j.stories || []).forEach(function (s) { byId[s.id] = s; }); return j.stories || []; })
      .catch(function () { return []; }));
  }

  // The two outlines of one picture, as clip paths in the page (objectBoundingBox units: each shape fills its own box)
  function defs(s) {
    var d = document.getElementById('story-defs');
    if (!d) {
      d = document.createElementNS(SVG, 'svg');
      d.id = 'story-defs'; d.setAttribute('width', '0'); d.setAttribute('height', '0'); d.setAttribute('aria-hidden', 'true'); d.setAttribute('focusable', 'false');
      d.style.cssText = 'position:absolute;width:0;height:0';
      document.body.appendChild(d);
    }
    if (d.querySelector('#blot-' + s.id)) return;
    [['blot-' + s.id, s.blot], ['blot-' + s.id + '-back', s.back]].forEach(function (c) {
      var cp = document.createElementNS(SVG, 'clipPath'), p = document.createElementNS(SVG, 'path');
      cp.id = c[0]; cp.setAttribute('clipPathUnits', 'objectBoundingBox'); p.setAttribute('d', c[1]);
      cp.appendChild(p); d.appendChild(cp);
    });
  }

  function keys(s) { return Object.keys(s.src).sort(function (a, b) { return a - b; }); }
  function figure(s) {
    var f = document.createElement('figure'), i = s.inset || {}, k = keys(s);
    f.className = 'story';
    f.setAttribute('data-story', s.id);
    f.setAttribute('data-c', s.c);
    f.style.setProperty('--bi', [i.t, i.r, i.b, i.l].map(function (v) { return (-v || 0) + '%'; }).join(' '));
    f.innerHTML = '<span class="story-back" style="clip-path:url(#blot-' + esc(s.id) + '-back)"></span>' +
      '<img role="button" tabindex="0" style="clip-path:url(#blot-' + esc(s.id) + ')" loading="lazy" decoding="async" src="' + esc(s.src[k[0]]) + '" srcset="' +
      k.map(function (x) { return esc(s.src[x]) + ' ' + x + 'w'; }).join(', ') +
      '" sizes="100vw" width="' + s.width + '" height="' + s.height + '" alt="' + esc(s.alt || s.title) + '">';
    return f;
  }

  function decorate(scope) {
    scope = scope || document;
    if (!pastel()) return Promise.resolve();
    return index().then(function (list) {
      if (!list.length || !pastel()) return;
      all('section.portion[data-book]', scope).forEach(function (sec) {
        var book = sec.getAttribute('data-book'), scr = sec.querySelector('.scripture');
        if (!scr) return;
        var c = parseInt(sec.getAttribute('data-c') || '1', 10), marks = [];
        all('.verse-num, .chapter-num', scr).forEach(function (e) {
          if (e.classList.contains('chapter-num')) { c = parseInt(e.textContent, 10) || c; marks.push([c, 1, e]); }
          else marks.push([c, parseInt(e.getAttribute('data-v'), 10), e]);
        });
        list.forEach(function (s) {                      // the index is in Bible order, and so are the pictures of one paragraph
          if (s.book !== book || scr.querySelector('.story[data-story="' + s.id + '"]')) return;
          var hit = marks.filter(function (m) { return m[0] === s.c && m[1] === s.v; })[0];
          var block = hit && hit[2].closest('.scripture > *');
          if (!block) return;
          for (var go = s.after || 0, p = block; go && (p = p.nextElementSibling);) {          // 'after': a paragraph or more below the verse
            if (p.classList.contains('story')) continue;
            if (p.querySelector('.chapter-num')) break;
            block = p; go--;
          }
          defs(s);
          var f = figure(s), at = block;
          while (at.nextElementSibling && at.nextElementSibling.classList.contains('story')) at = at.nextElementSibling;
          if (s.top) {                                   // above the chapter's first verse (and its section title, where that stands in the text)
            var first = block, up = block.previousElementSibling;
            if (up && /^(s1|s2|ms|mr|r|d)$/.test(up.className)) first = up;
            f._top = first; first.before(f);
            return;
          }
          f._home = block;
          at.after(f);
        });
      });
      queue();
    });
  }

  // ── Layout ──
  function studyOpen() {
    var b = document.body.classList;
    return window.innerWidth >= WIDE && (b.contains('dbm-side') || b.contains('dbm-split') || b.contains('dbf-split') || b.contains('dbt-split') ||
      !!document.querySelector('.dbm-panel, .dbf-panel, .dbt-panel'));
  }
  function shape(s) { if (s.shape) return s.shape; var r = s.width / s.height; return r > 1.2 ? 'wide' : r < 0.9 ? 'tall' : 'square'; }
  function set(f, cls, w, ml, mr) {
    f.className = 'story ' + cls;
    f.style.width = Math.round(w) + 'px';
    f.style.marginLeft = Math.round(ml) + 'px';
    f.style.marginRight = mr == null ? '' : Math.round(mr) + 'px';
    f.querySelector('img').sizes = Math.round(w) + 'px';
  }
  // The back blot behind a picture, 'times' its usual area (grown evenly on all sides), with room for it above and below
  function blot(f, s, times) {
    var i = s.inset || {}, g = Math.sqrt(times) - 1, x = (100 + i.l + i.r) * g / 2, y = (100 + i.t + i.b) * g / 2;
    f.style.setProperty('--bi', [i.t + y, i.r + x, i.b + y, i.l + x].map(function (v) { return (-v || 0) + '%'; }).join(' '));
    if (times === 1) return;
    var h = parseFloat(f.style.width) * s.height / s.width / 100;
    f.classList.add('story-halo');
    f.style.setProperty('--ot', Math.round((i.t + y) * h) + 'px'); f.style.setProperty('--ob', Math.round((i.b + y) * h) + 'px');
  }
  function centre(f, w, cw) { set(f, 'story-mid', w, (cw - w) / 2); }
  function top(e) { return e.getBoundingClientRect().top; }
  function bottom(e) { return e.getBoundingClientRect().bottom; }

  // In a chapter with many pictures they are drawn smaller, so that each stays near its verse
  function place(scr) {
    var best = null;
    [1, 0.88, 0.77, 0.67, 0.58, 0.5].some(function (k) {
      var far = placeAt(scr, k) * (1.3 - 0.3 * k);       // a smaller size has to be worth it
      if (!best || far < best.far) best = { k: k, far: far, last: k };
      best.last = k;
      return far <= 430;
    });
    if (best && best.last !== best.k) placeAt(scr, best.k);
  }
  function placeAt(scr, k) {
    var figs = all(':scope > .story', scr);
    if (!figs.length || !scr.getClientRects().length) return 0;
    var vw = root.clientWidth, vh = window.innerHeight, mode = window.innerWidth >= WIDE ? 'desk' : window.innerWidth >= MID ? 'mid' : 'phone';
    var sr = scr.getBoundingClientRect(), cw = sr.width, line = parseFloat(getComputedStyle(scr).lineHeight) || 32, far = 0;
    if (mode === 'phone') k = 1;
    // start again from each picture's own paragraph, out of the flow until its turn comes
    figs.forEach(function (f) { f.style.display = 'none'; f.style.marginTop = f.style.shapeOutside = ''; });
    figs.forEach(function (f) { if (f._top && f._top.parentNode === scr) f._top.before(f); });
    figs.slice().reverse().forEach(function (f) { if (f._home && f._home.parentNode === scr) f._home.after(f); });
    all(':scope > p', scr).forEach(function (p) { p.classList.remove('beside'); });
    var chapter = null, next = 'l', across = false, done = [];
    figs.forEach(function (f) {
      var s = byId[f.getAttribute('data-story')], i = s.inset || {}, kind = shape(s), ratio = s.width / s.height, most = TALL * vh * ratio;
      var beside = mode === 'desk' ? kind !== 'square' : mode === 'mid' && kind !== 'wide';
      if (s.c !== chapter) { chapter = s.c; next = 'l'; across = false; }
      f.style.display = '';
      var turn = mode === 'desk' && kind === 'wide';   // wide pictures take turns: left, across the text, right, across the text, left …
      if (turn && across && !f._top) beside = false;
      if (f._top) {                                    // the chapter's opening picture: large, wider than the column
        centre(f, mode === 'phone' ? PHONE * vw : Math.min(mode === 'desk' ? 1.75 * cw : 1.3 * cw, 0.92 * vw, most), cw);
        f.classList.add('story-top');
        done.push(f);
        return;
      }
      if (!beside) {
        centre(f, turn ? Math.max(cw, Math.min(ACROSS * cw * k, 0.92 * vw, 0.58 * vh * ratio)) : mode === 'desk' ? Math.min(SQUARE * cw, most) * (k < 1 ? 0.9 : 1) : mode === 'mid' ? Math.min(cw, most) : kind === 'wide' ? PHONE * vw : Math.min(cw, most), cw);
        blot(f, s, mode === 'desk' && kind === 'square' ? HALO : 1);
      } else {
        blot(f, s, 1);
        var put = function (side) {
          var left = side === 'l', inner = (1 - CLEAR) * cw - GAP, w, l = i.l / 100, r = i.r / 100, out = left ? l : r;
          if (mode === 'desk' && kind === 'tall') w = 2 * inner;
          else w = ((left ? sr.left : vw - sr.right) + inner) / (1 + out - PAST * (1 + l + r));      // picture and back blot together run 10% past the screen's edge
          w = Math.min(w * k, most, 1500);
          home(f);
          if (left) set(f, 'story-side story-l', w, inner - w, GAP); else set(f, 'story-side story-r', w, GAP, inner - w);
          return settle(f, scr, done, line);
        };
        var blocked = put(next);
        if (blocked) {                                 // a margin title or button in the way: the other side, if that keeps it nearer its verse
          var here = top(f), other = next === 'l' ? 'r' : 'l';
          put(other);
          if (top(f) < here - 8) next = other; else put(next);
        }
      }
      if (!beside) settle(f, scr, done, line);
      // the end of a chapter: hardly any text left to stand beside
      if (beside) {
        var fr = f.getBoundingClientRect(), last = f, n = f;
        while ((n = n.nextElementSibling)) if (!n.classList.contains('story') && (!n.querySelector('.chapter-num') || n === f.nextElementSibling)) last = n; else if (!n.classList.contains('story')) break;
        if ((last === f ? 0 : bottom(last) - fr.top) < 0.62 * fr.height) {
          centre(f, turn ? Math.max(cw, Math.min(ACROSS * cw * k, 0.92 * vw, 0.58 * vh * ratio)) : Math.min(cw, most), cw);
          settle(f, scr, done, line);
          beside = false;
        }
      }
      if (beside) next = next === 'l' ? 'r' : 'l';
      if (turn) across = beside;
      done.push(f);
      if (f._home) far = Math.max(far, top(f) - bottom(f._home));
    });
    if (mode === 'phone') return 0;
    var rects = figs.filter(function (f) { return f.classList.contains('story-side'); }).map(function (f) { return f.getBoundingClientRect(); });
    all(':scope > p', scr).forEach(function (p) {      // justified lines that short open gaps: ragged right beside a picture
      var q = p.getBoundingClientRect();
      p.classList.toggle('beside', rects.some(function (r) { return q.bottom > r.top + 8 && q.top < r.bottom - 8; }));
    });
    return far;
  }

  function home(f) {                                   // back to just after its own paragraph (and the pictures already there)
    var at = f._home;
    if (!at || !at.parentNode) return;
    while (at.nextElementSibling && at.nextElementSibling.classList.contains('story') && at.nextElementSibling !== f && at.nextElementSibling.style.display !== 'none') at = at.nextElementSibling;
    if (at.nextElementSibling !== f) at.after(f);
  }

  // Move a picture down, paragraph by paragraph, until it meets nothing. True when a margin title or button was in the way
  function settle(f, scr, done, line) {
    f.style.marginTop = f.style.shapeOutside = '';
    var blocked = false;
    for (var go = 0; go < 60; go++) {
      var r = f.getBoundingClientRect(), side = f.classList.contains('story-side'), hit = false;
      var floor = done.reduce(function (m, d) { return Math.max(m, bottom(d)); }, -1e9);
      var title = all('.msub-l, .dbm-pin, .dbf-pin, .dbt-pin, .dbi-pin', scr).some(function (e) {
          var q = e.getBoundingClientRect();
          return q.width && q.bottom > r.top - 8 && q.top < r.bottom + 8 && q.right > r.left - 4 && q.left < r.right + 4;
        });
      if (side) {
        hit = r.top < floor + 6 || title;
        if (title && r.top >= floor + 6) blocked = true;
      } else {                                         // in the column: only where the text above has passed the last picture
        var prev = f.previousElementSibling;
        while (prev && prev.classList.contains('story')) prev = prev.previousElementSibling;
        hit = title || !!prev && done.some(function (d) { return d.classList.contains('story-side') && bottom(d) > bottom(prev) + 4; });
      }
      if (!hit) {                                      // right under a picture on the other side: a line's room between them, or one line would be squeezed by both
        if (side && r.top < floor + line + 12 && done.length && done[done.length - 1].classList.contains('story-side')) {
          f.style.marginTop = Math.round(line + 16) + 'px'; f.style.shapeOutside = 'inset(' + Math.round(line + 8) + 'px 0 0 0)';
        }
        return blocked;
      }
      var n = f.nextElementSibling;
      while (n && n.classList.contains('story')) n = n.nextElementSibling;
      if (!n) return blocked;                                  // end of the text: 'clear' in story.css keeps it below the last picture
      while (n.nextElementSibling && n.nextElementSibling.classList.contains('story') && n.nextElementSibling !== f) n = n.nextElementSibling;   // after those already there
      n.after(f);
    }
  }

  var queued = false;
  function queue() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; layout(); }); } }
  function layout() {
    if (!document.querySelector('.story')) { document.body.classList.remove('story-hide'); return; }
    var hide = studyOpen();
    document.body.classList.toggle('story-hide', hide);
    if (hide) return;
    all('.scripture').forEach(place);
  }

  function clear() {
    all('.story').forEach(function (f) { f.remove(); });
    all('.scripture > p.beside').forEach(function (p) { p.classList.remove('beside'); });
    document.body.classList.remove('story-hide');
  }
  document.addEventListener('dbs-look', function () {
    if (pastel()) decorate(document.getElementById('portions') || document); else clear();
  });

  // Tapping a picture opens the whole painting in the site's picture viewer
  function zoom(t) {
    var f = t.closest && t.closest('.story'), s = f && byId[f.getAttribute('data-story')];
    if (!s || t.tagName !== 'IMG' || !window.DBLightbox) return false;
    var k = keys(s);
    window.DBLightbox.open({ src: s.src[k[k.length - 1]], title: s.title, ref: s.ref, alt: s.alt });
    return true;
  }
  document.addEventListener('click', function (e) { zoom(e.target); });
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && zoom(e.target)) e.preventDefault(); });

  // Lay out again when the page's width, type or settings change, or a map, find or tree opens or closes
  var lastW = 0, lastH = 0;
  window.addEventListener('resize', function () {
    var w = window.innerWidth, h = window.innerHeight;
    if (w === lastW && (w < WIDE && Math.abs(h - lastH) < 160)) return;      // a phone's address bar sliding away is not a new size
    lastW = w; lastH = h; queue();
  });
  window.addEventListener('load', queue);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  function watch() {
    if (!window.MutationObserver || !document.body) return;
    var was = '';
    function look() {
      var now = [root.className, root.getAttribute('style'), root.lang, studyOpen(), document.body.classList.contains('dbm-margin')].join('|');
      if (now !== was) { was = now; queue(); setTimeout(queue, 250); }       // again once the margin titles have settled
    }
    new MutationObserver(look).observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
    new MutationObserver(look).observe(root, { attributes: true, attributeFilter: ['class', 'style', 'lang'] });
  }
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);

  window.DBStory = { decorate: decorate, layout: queue };
})();
