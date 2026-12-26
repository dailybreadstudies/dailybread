/* Daily Bread Studies — day reader
 *
 * Loads data/days/<date>.json, fetches the BSB books it needs from data/bsb/,
 * and renders each portion with BSB headings, poetry layout and footnotes.
 *
 * URL:  index.html?d=2026-10-11   (no ?d= → today, or the nearest planned day)
 */
(function () {
  'use strict';

  var bookCache = {};
  var bookIndex = null;
  var current = null;   // { day, books } of the page being shown

  // ── Settings (remembered per visitor) ────────────────────────
  var SIZES = [100, 112.5, 125, 137.5, 150];          // % of the browser's base size
  // The top bar scrolls away; floating tools and the map column start below it and rise as it leaves.
  (function () {
    var bar = document.getElementById('topbar');
    if (!bar) { document.documentElement.style.setProperty('--tb-off', '0px'); return; }
    var queued = false;
    function place() {
      queued = false;
      var off = Math.max(0, bar.offsetHeight - window.scrollY);
      document.documentElement.style.setProperty('--tb-off', off + 'px');
    }
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(place); } }, { passive: true });
    window.addEventListener('resize', place);
    place();
  })();
  // Phones: the floating buttons (Bible, calendar, settings) slip away while scrolling down to read, and come back
  // as soon as the reader scrolls up, nears the top, or reaches the end of the page (CSS: html.tools-tucked, phones only).
  // Safari on iPhone can be unreliable here, so a finger pulling the page down or any tap also brings them back,
  // and --tools-lift keeps them above Safari's bottom bar when it slides back in.
  (function () {
    var root = document.documentElement, lastY = window.scrollY, queued = false, touchY = null;
    function pageY() {   // ignores the iPhone's rubber-band overscroll at either end of the page
      return Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight));
    }
    function show() { root.classList.remove('tools-tucked'); lastY = pageY(); }
    function check() {
      queued = false;
      var y = pageY(), dy = y - lastY;
      var nearEnd = y + window.innerHeight >= root.scrollHeight - 60;
      if (y < 80 || nearEnd || dy < -6) root.classList.remove('tools-tucked');
      else if (dy > 6) root.classList.add('tools-tucked');
      if (Math.abs(dy) > 6 || y < 80) lastY = y;
    }
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(check); } }, { passive: true });
    window.addEventListener('touchstart', function (e) { touchY = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (touchY === null || e.touches.length !== 1) return;
      var y = e.touches[0].clientY;
      if (y - touchY > 12) { show(); touchY = y; }      // finger moving down = page moving up
      else if (y < touchY) touchY = y;                  // follow the finger, so turning back counts straight away
    }, { passive: true });
    window.addEventListener('touchend', function () { touchY = null; }, { passive: true });
    document.addEventListener('click', show, true);
    window.addEventListener('pageshow', show);          // coming back with the browser's Back button
    var vv = window.visualViewport;
    if (vv) {
      var lift = function () {
        var gap = vv.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        root.style.setProperty('--tools-lift', gap + 'px');
      };
      vv.addEventListener('resize', lift);
      vv.addEventListener('scroll', lift);
      lift();
    }
  })();
  // Which edition: Classic (the site root) or Daily Bread for Kids (the pages in kids/, data in data/kids/)
  var KIDS = document.body.getAttribute('data-edition') === 'kids';
  var KEY = KIDS ? 'dbs-kids-' : 'dbs-';                   // each edition keeps its own settings and progress
  var DAYS_DIR = KIDS ? 'data/kids/days/' : 'data/days/';
  var ROOT_URL = KIDS ? '../' : '';                         // the shared pages (Give, Classic) from here
  try { localStorage.setItem(KEY + 'visited', '1'); } catch (e) { /* ignore */ }

  // Which page this is: 'today' (index.html) or 'progress' (progress.html)
  var PAGE = document.body.getAttribute('data-page') || 'today';
  var settings = { size: 1, font: 'serif', theme: 'system', divineName: 'lord', messianic: true, hebrewNames: false, location: null, original: 'off', cantillation: false, blessingsOpen: false, justify: true, layout: 'spaced', verseNumbers: true, apostlesTwice: false, apostlesSince: null, ntOrig: 'grc', heNT: 'delitzsch', otOrig: 'he', showOG: false, marginTitles: true, version: 'bsb', heDivine: 'pointed', heFont: '', heVerseNums: 'letters' };
  var DEFAULTS = JSON.parse(JSON.stringify(settings));   // for "Reset to defaults" in the A/א menu
  try {
    var saved = JSON.parse(localStorage.getItem(KEY + 'settings') || '{}');
    Object.keys(settings).forEach(function (k) { if (k in saved) settings[k] = saved[k]; });
  } catch (e) { /* storage unavailable: use defaults */ }
  function saveSettings() {
    try { localStorage.setItem(KEY + 'settings', JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }
  // ── Section titles in the left margin (desktop, menu switch "Margin Subtitles") ──
  // Each BSB section title is also drawn beside its verse, right-aligned, left of the map/find/tree pins and
  // below them when a verse has pins. Hidden while a map, find, tree or illustration is open.
  function msubHtml(t) { return '<span class="msub" aria-hidden="true">' + t + '</span>'; }
  var PIN_RE = /(^| )(dbm-pin|dbf-pin|dbt-pin|dbi-pin)( |$)/;
  var msubSig = '', msubObs = null, msubFontsReady = 0, MSUB_PIN = 44;
  // Paragraphs → Verse by verse: a verse number with Bible text before it in its paragraph starts a new line (.vn-mid)
  function markVerseStarts() {
    if (settings.layout !== 'verses') return;
    [].forEach.call(document.querySelectorAll('.scripture .verse-num:not([data-vs])'), function (v) {
      v.setAttribute('data-vs', '');
      var mid = false, at = v;
      while (at && !mid) {
        var n = at.previousSibling;
        for (; n && !mid; n = n.previousSibling) {
          if (n.nodeType === 3) mid = /\S/.test(n.nodeValue);
          else if (n.nodeType === 1 && !(typeof n.className === 'string' && (PIN_RE.test(n.className) || /(^| )(msub|chapter-num)( |$)/.test(n.className)))) mid = /\S/.test(n.textContent);
        }
        at = at.parentElement;
        if (!at || /^(P|DIV|LI|SECTION)$/.test(at.tagName)) break;
      }
      if (mid) v.classList.add('vn-mid');
      else {   // a poetry line that opens with a verse number gets the verse gap above it
        var line = v.closest('p');
        if (line && /(^| )(q1|q2|qr|li1|li2)( |$)/.test(line.className)) line.classList.add('vs-line');
      }
    });
  }
  // The opening of each reading (Spaced and Indent layouts): when the reading begins at verse 1 of a chapter in prose,
  // the first verse/chapter number is hidden and the first letter becomes a two-line drop cap (.open-dc, .dc).
  // Otherwise (a reading that starts mid-chapter, poetry, Hebrew/Greek text) the first line is only set flush (.open-flush).
  // The number stays in the page (font-size 0), so verse links, maps and anchors still find it. Verse by verse is untouched (CSS).
  var DC_SKIP = /(^| )(msub|verse-num|chapter-num|fn-ref|vp-orig|dbm-pin|dbf-pin|dbt-pin|dbi-pin)( |$)/;
  function markOpenings() {
    [].forEach.call(document.querySelectorAll('div.scripture:not([data-open])'), function (sc) {
      var p = sc.querySelector(':scope > p');
      if (!p) return;
      sc.setAttribute('data-open', '');
      var mark = p.querySelector('.verse-num, .chapter-num');
      var poetry = /(^| )(q1|q2|qr|li1|li2|qa|d)( |$)/.test(p.className);
      var orig = sc.classList.contains('he-text') || sc.querySelector('.orig-only') || /^(he|grc)$/.test(p.getAttribute('lang') || '');
      var atOne = mark && (mark.classList.contains('chapter-num') || mark.getAttribute('data-v') === '1');
      var letter = null, node, m;
      if (atOne && !poetry && !orig) {
        var tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, { acceptNode: function (t) {
          for (var e = t.parentElement; e && e !== p; e = e.parentElement) {
            if (e.tagName === 'SUP' || e.tagName === 'BUTTON' || (typeof e.className === 'string' && DC_SKIP.test(e.className))) return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        } });
        while ((node = tw.nextNode())) {
          if (!/\S/.test(node.nodeValue)) continue;
          m = /^(\s*)([“‘"'(\[«]*[A-Za-zÀ-ɏ])/.exec(node.nodeValue);
          if (m) letter = node;
          break;   // the first real text must open with a letter (or quote + letter)
        }
      }
      if (letter) {
        var rest = letter.splitText(m[1].length);
        rest.splitText(m[2].length);
        var dc = document.createElement('span');
        dc.className = 'dc';
        rest.parentNode.replaceChild(dc, rest);
        dc.appendChild(rest);
        mark.classList.add('vn-dc');
        p.classList.add('open-dc');
      } else p.classList.add('open-flush');
    });
  }
  // Size each drop cap from the real fonts on screen: the letter's top on the cap height of the first line, its foot on the
  // baseline of the second line, whatever the text size, font or browser (font metrics and Merriweather's optical sizes
  // differ between browsers, so fixed em values do not fit everywhere). Sets --dc-size, --dc-top, --dc-h (reader.css).
  var dcCanvas = null;
  function fontMetrics(font, text) {
    dcCanvas = dcCanvas || document.createElement('canvas').getContext('2d');
    dcCanvas.font = font;
    return dcCanvas.measureText(text);
  }
  function fitDropCaps() {
    if (/(^| )lay-verses( |$)/.test(document.documentElement.className)) return;
    [].forEach.call(document.querySelectorAll('.scripture p.open-dc .dc'), function (dc) {
      if (!dc.offsetParent) return;
      var p = dc.closest('p'), after = dc.nextSibling;
      while (after && !(after.nodeType === 3 && /\S/.test(after.nodeValue))) after = after.nextSibling;
      if (!after) return;
      var pcs = getComputedStyle(after.parentElement), fs = parseFloat(pcs.fontSize);
      var lh = parseFloat(getComputedStyle(p).lineHeight) || fs * 1.85;
      var bodyFont = pcs.fontStyle + ' ' + pcs.fontWeight + ' 100px ' + pcs.fontFamily;
      var bodyCap = fontMetrics(bodyFont, 'H').actualBoundingBoxAscent / 100 * fs;
      var dcs = getComputedStyle(dc), letter = dc.textContent.slice(-1);
      var dcFont = dcs.fontStyle + ' ' + dcs.fontWeight + ' 100px ' + dcs.fontFamily;
      var lm = fontMetrics(dcFont, letter), cap = lm.actualBoundingBoxAscent / 100, desc = (lm.fontBoundingBoxDescent || 25) / 100;
      if (!cap || !bodyCap) return;
      var size = (lh + bodyCap) / cap;
      // the first line's baseline, from the text beside the letter
      var rg = document.createRange(); rg.selectNodeContents(after);
      var r1 = rg.getClientRects()[0];
      if (!r1) return;
      var base1 = r1.bottom - (fontMetrics(bodyFont, 'Hg').fontBoundingBoxDescent || 25) / 100 * fs;
      var pTop = p.getBoundingClientRect().top;
      // the letter's own box: font-size `size`, line-height 1, so its baseline sits `ascent` below the box top
      var asc = (lm.fontBoundingBoxAscent || 90) / 100, half = (1 - asc - desc) / 2;
      var top = (base1 + lh - pTop) - (half + asc) * size;
      var h = Math.max(1, 2 * lh - top - 2);   // the float never reaches the third line
      var v = [size.toFixed(2) + 'px', top.toFixed(2) + 'px', h.toFixed(2) + 'px'];
      if (dc.style.getPropertyValue('--dc-size') !== v[0] || dc.style.getPropertyValue('--dc-top') !== v[1]) {
        dc.style.setProperty('--dc-size', v[0]); dc.style.setProperty('--dc-top', v[1]); dc.style.setProperty('--dc-h', v[2]);
      }
    });
  }
  function layoutMsub() {
    markVerseStarts();
    markOpenings();
    fitDropCaps();
    var r = document.getElementById('reader');
    if (!r) return;
    var open = document.querySelector(':is(.dbm-pin,.dbf-pin,.dbt-pin,.dbi-pin)[aria-pressed="true"], .dbm-panel, .dbf-panel, .dbt-panel, .dbt-sheet, .scripture .dbm') ||
               /(^| )(dbm-side|dbm-split|dbt-split|dblx-locked)( |$)/.test(document.body.className);
    var on = !!settings.marginTitles && !open && r.getBoundingClientRect().left >= 250;
    document.documentElement.classList.toggle('msub-on', on);
    if (!on) { msubSig = ''; clearPinShift(r); return; }
    var visible = [].filter.call(r.querySelectorAll('.msub'), function (m) { return m.offsetParent; });
    var sig = [r.offsetWidth, r.scrollHeight, visible.length, r.querySelectorAll('.dbm-pin,.dbf-pin,.dbt-pin,.dbi-pin').length, msubFontsReady].join('|');
    if (sig === msubSig && !visible.some(function (m) { return !m.hasAttribute('data-laid'); })) return;
    msubSig = sig;
    var cache = [];   // the text lines of each .scripture, measured once per pass
    visible.forEach(function (m) {
      var n = 0, e = m.previousElementSibling;
      while (e && PIN_RE.test(e.className)) { n++; e = e.previousElementSibling; }
      e = m.nextElementSibling;
      while (e && PIN_RE.test(e.className)) { n++; e = e.nextElementSibling; }
      placeMsub(m, n, cache);
    });
    clearPinShift(r);
    shiftPins(r, visible);
    if (msubObs) msubObs.takeRecords();   // our own line-splitting is not a change to react to
  }
  // A verse's buttons that would cover a line of another verse's margin title (a verse beginning on the title's second
  // or third line) move down one Bible line at a time until they are clear. The buttons of one verse move together.
  function clearPinShift(r) {
    [].forEach.call(r.querySelectorAll('.dbm-pin,.dbf-pin,.dbt-pin,.dbi-pin'), function (b) { b.style.removeProperty('--pin-shift'); });
  }
  function shiftPins(r, titles) {
    var lines = [];
    titles.forEach(function (m) { [].forEach.call(m.querySelectorAll('.msub-l'), function (l) { var x = l.getBoundingClientRect(); if (x.height) lines.push(x); }); });
    if (!lines.length) return;
    var groups = [], seen = [];
    [].forEach.call(r.querySelectorAll('.dbm-pin,.dbf-pin,.dbt-pin,.dbi-pin'), function (b) {
      if (seen.indexOf(b) >= 0 || !b.offsetParent || getComputedStyle(b).position !== 'absolute') return;
      var g = [b], e = b.nextElementSibling;
      while (e && PIN_RE.test(e.className)) { g.push(e); seen.push(e); e = e.nextElementSibling; }
      groups.push(g);
    });
    groups.forEach(function (g) {
      var top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
      g.forEach(function (b) { var x = b.getBoundingClientRect(); top = Math.min(top, x.top); bottom = Math.max(bottom, x.bottom); left = Math.min(left, x.left); right = Math.max(right, x.right); });
      var host = g[0].closest('p, div') || g[0].parentElement;
      var step = parseFloat(getComputedStyle(host).lineHeight) || 36, shift = 0;
      function hits(dy) {
        return lines.some(function (l) { return l.right > left - 4 && l.left < right + 4 && l.bottom > top + dy + 3 && l.top < bottom + dy - 3; });
      }
      while (hits(shift) && shift < step * 6) shift += step;
      if (shift) g.forEach(function (b) { b.style.setProperty('--pin-shift', shift + 'px'); });
    });
  }
  // Every line of a margin subtitle sits on the baseline of a line of Bible text: the first on the line where its
  // verse begins (or the first free line under the pins), the next ones on the Bible lines that follow.
  var msubCanvas = null;
  function fontDescent(el) {
    var cs = getComputedStyle(el), size = parseFloat(cs.fontSize);
    msubCanvas = msubCanvas || document.createElement('canvas').getContext('2d');
    msubCanvas.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var d = msubCanvas.measureText('Hg').fontBoundingBoxDescent;
    return d === undefined ? size * 0.25 : d;
  }
  var MSUB_SKIP = 'sup, button, .msub, .chapter-num, .dc, .vp-orig, .dbm-pin, .dbf-pin, .dbt-pin, .dbi-pin';
  function bibleLines(sc) {
    var w = document.createTreeWalker(sc, NodeFilter.SHOW_TEXT), nodes = [], t, size = {};
    while ((t = w.nextNode())) {
      if (!t.nodeValue.trim() || t.parentElement.closest(MSUB_SKIP)) continue;
      var rg = document.createRange(); rg.selectNodeContents(t);
      var rects = [].slice.call(rg.getClientRects()).filter(function (x) { return x.width > 0; });
      if (!rects.length) continue;
      nodes.push({ node: t, rects: rects });
      rects.forEach(function (x) { var k = Math.round(x.height * 2); size[k] = (size[k] || 0) + 1; });
    }
    // the height of ordinary Bible text; smaller runs (small-capital LORD and the like) would give a false baseline
    var main = 0, most = 0;
    Object.keys(size).forEach(function (k) { if (size[k] > most) { most = size[k]; main = +k / 2; } });
    var first = nodes.length && nodes[0].node.parentElement.closest('p, div') || sc;
    var desc = fontDescent(first), scY = window.scrollY, seen = [];
    nodes.forEach(function (o) {
      o.rects.forEach(function (x) {
        if (Math.abs(x.height - main) <= 1) seen.push(x.bottom - desc + scY);
      });
    });
    seen.sort(function (a, b) { return a - b; });
    var lines = [];
    seen.forEach(function (y) { if (!lines.length || y - lines[lines.length - 1] > 3) lines.push(y); });
    return { nodes: nodes, lines: lines };
  }
  function placeMsub(m, pins, cache) {
    var sc = m.closest('.scripture');
    if (!sc) return;
    var entry = cache.filter(function (c) { return c.sc === sc; })[0];
    if (!entry) { entry = { sc: sc, data: bibleLines(sc) }; cache.push(entry); }
    var data = entry.data, scY = window.scrollY;
    if (!m.hasAttribute('data-t')) m.setAttribute('data-t', m.textContent);
    m.setAttribute('data-laid', '');
    // split the title into its wrapped lines
    var words = m.getAttribute('data-t').split(/\s+/);
    m.style.marginTop = '0';
    m.innerHTML = words.map(function (w) { return '<span style="white-space:nowrap">' + w + '</span>'; }).join(' ');   // nowrap: a hyphenated name (Bar-Timai) must not break inside its word, or two lines are measured as one
    var rows = [];
    [].forEach.call(m.children, function (sp) {
      var top = sp.offsetTop, row = rows[rows.length - 1];
      if (row && Math.abs(row.top - top) < 3) row.words.push(sp.innerHTML);
      else rows.push({ top: top, words: [sp.innerHTML] });
    });
    m.innerHTML = rows.map(function (row) { return '<span class="msub-l">' + row.words.join(' ') + '</span>'; }).join('');
    // where the verse begins: the first Bible text after the title
    var startY = null;
    for (var i = 0; i < data.nodes.length; i++) {
      if (m.compareDocumentPosition(data.nodes[i].node) & Node.DOCUMENT_POSITION_FOLLOWING) {
        var firstRect = data.nodes[i].rects[0];
        startY = firstRect.bottom - fontDescent(data.nodes[i].node.parentElement) + scY;
        break;
      }
    }
    if (startY === null || !data.lines.length) return;
    var k = 0, best = Infinity;
    data.lines.forEach(function (y, ix) { var d = Math.abs(y - startY); if (d < best) { best = d; k = ix; } });
    var els = m.children, own = fontDescent(m), rects = [];
    [].forEach.call(els, function (el) {
      var rg = document.createRange(); rg.selectNodeContents(el);
      rects.push(rg.getBoundingClientRect().bottom - own + scY);
    });
    // under the pins: move down to the first Bible line that clears them
    if (pins) {
      var ascent = parseFloat(getComputedStyle(m).fontSize) * 0.8;
      var pinBottom = m.getBoundingClientRect().top + scY + pins * MSUB_PIN - 6;
      while (k < data.lines.length - 1 && data.lines[k] - ascent < pinBottom) k++;
    }
    var gap = data.lines[k + 1] - data.lines[k] || 0;
    var prevTarget = data.lines[k];
    m.style.marginTop = (prevTarget - rects[0]) + 'px';
    for (var j = 1; j < els.length; j++) {
      var nextLine = data.lines[k + j];
      var target = nextLine !== undefined ? nextLine : prevTarget + (gap || rects[j] - rects[j - 1]);
      els[j].style.marginTop = (target - prevTarget - (rects[j] - rects[j - 1])) + 'px';
      prevTarget = target;
    }
  }
  var msubQueued = false;
  function queueMsub() {
    if (msubQueued) return;
    msubQueued = true;
    requestAnimationFrame(function () { msubQueued = false; layoutMsub(); });
  }
  if (window.MutationObserver) {
    msubObs = new MutationObserver(queueMsub);
    document.addEventListener('DOMContentLoaded', function () {
      msubObs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    });
    if (document.body) msubObs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
  }
  window.addEventListener('resize', queueMsub);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { msubFontsReady = 1; queueMsub(); });

  function applyLook() {
    queueMsub();
    document.documentElement.style.fontSize = SIZES[settings.size] + '%';
    document.documentElement.classList.toggle('font-sans', settings.font === 'sans');
    document.documentElement.classList.toggle('justify', !!settings.justify);
    var lay = settings.original === 'under' ? 'spaced' : settings.layout;   // the original under each verse has its own layout
    document.documentElement.classList.toggle('lay-indent', lay === 'indent');
    document.documentElement.classList.toggle('lay-verses', lay === 'verses');
    document.documentElement.classList.toggle('no-verses', settings.verseNumbers === false);
    document.documentElement.classList.toggle('show-og', !!settings.showOG);   // Daniel: Old Greek under Theodotion
    document.documentElement.classList.toggle('cant-on', !!settings.cantillation);   // Shofar: Regular with cantillation, Demi-Bold without
    if (settings.heFont === 'shofar' || settings.heFont === 'sbl') document.documentElement.setAttribute('data-hefont', settings.heFont);
    else document.documentElement.removeAttribute('data-hefont');   // not chosen: Shofar for the Hebrew text, SBL under English verses
    if (settings.theme === 'light' || settings.theme === 'dark' || settings.theme === 'sepia') document.documentElement.setAttribute('data-theme', settings.theme);
    else document.documentElement.removeAttribute('data-theme');
    applyDivineName(document);
  }

  // The BSB prints the Tetragrammaton as LORD (stored as <span class="lord">Lord</span>).
  // "Lord GOD" (Adonai YHWH) keeps GOD in every setting.
  function applyDivineName(root) {
    var word = { lord: 'Lord', adonai: 'Adonai', hashem: 'HaShem' }[settings.divineName] || 'Lord';
    root.querySelectorAll('.lord').forEach(function (el) {
      if (!el.hasAttribute('data-orig')) el.setAttribute('data-orig', el.textContent);
      var o = el.getAttribute('data-orig');
      // Swedish (Svenska 1917, the Swedish blessings): HERREN / HERRE / Herre → ADONAI, HERRENS → ADONAIS (no article to drop)
      if (/^(HERREN|HERRE|HERRENS|Herre|Herrens)$/.test(o)) {
        el.textContent = word === 'Lord' ? o : word + (/S$|s$/.test(o) && /ENS$|rens$/i.test(o) ? 's' : '');
        return;
      }
      if (o !== 'Lord') return;
      el.textContent = word;
      if (word === 'Lord') return;
      // "the LORD said" → "ADONAI said" / "HaShem said": a name takes no article
      var prev = el.previousSibling;
      if (prev && prev.nodeType === 3) {
        prev.nodeValue = prev.nodeValue.replace(/(^|[^A-Za-z])[Tt]he\s+$/, '$1');
      }
    });
  }
  applyLook();

  // ── Messianic filter & Hebrew names ─────────────────────────
  // Whole-word, case-sensitive replacement. A name directly followed by "-lowercase"
  // (part of an unlisted compound such as Gath-rimmon) is left alone, as is "-law" in "mother-in-law".
  function wordReplacer(map) {
    var keys = Object.keys(map).filter(function (k) { return k[0] !== '_' && map[k] !== k; })
      .sort(function (a, b) { return b.length - a.length; });
    if (!keys.length) return function (t) { return t; };
    var re = new RegExp('(?<![A-Za-z\\-])(' + keys.map(function (k) {
      return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|') + ')(?![A-Za-z]|-[a-z])([’ʼ](?=\\s))?', 'g');
    // "Jesus’ disciples" → "Yeshua’s disciples" when the new name no longer ends in s
    return function (text) {
      return text.replace(re, function (m, name, apos) {
        var to = map[name];
        return to + (apos ? (/s$/.test(name) && !/s$/.test(to) ? apos + 's' : apos) : '');
      });
    };
  }

  var MESSIANIC_WORDS = {
    'Jesus': 'Yeshua',
    'Christ': 'Messiah', 'Christs': 'Messiahs',
    'Law': 'Torah',
    'church': 'assembly', 'churches': 'assemblies', 'Church': 'Assembly', 'Churches': 'Assemblies',
    'baptize': 'immerse', 'baptizes': 'immerses', 'baptized': 'immersed', 'baptizing': 'immersing',
    'Baptize': 'Immerse', 'Baptizes': 'Immerses', 'Baptized': 'Immersed', 'Baptizing': 'Immersing',
    'baptism': 'immersion', 'baptisms': 'immersions', 'Baptism': 'Immersion', 'Baptisms': 'Immersions',
    'baptizer': 'immerser', 'Baptizer': 'Immerser', 'Baptist': 'Immerser',
    'gospel': 'good news', 'Gospel': 'Good news', 'gospels': 'good news',
    'Judas': 'Judah',
    'James': 'Jacob',
    'Mary': 'Miriam',
    'saints': 'holy ones', 'Saints': 'Holy ones', 'saint': 'holy one', 'Saint': 'Holy one',
    'Hades': 'Sheol'
  };
  var messianicWords = wordReplacer(MESSIANIC_WORDS);
  // Lower-case "law" becomes Torah when it means God's Law ("the law", "His law"),
  // but not for other laws ("the law of sin", "a law to themselves", "law of the Medes").
  var LAW_RE = /(?<![A-Za-z\-])((?:the|The|His|his|My|my|Your|your|our|Our|this|This|that|God[ʼ’']s|Moses[ʼ’']) )law(?![A-Za-z])(?! of (?:sin|the sin|the Spirit|faith|works|my mind|the Medes|the king|succession|the Jews|the Timnite|the house|the temple|the burnt|the grain|the guilt|the peace|the Nazirite|marriage|her husband|liberty|freedom|the land|the Persians))/g;
  // God's Temple is capitalized ("the Temple courts", "His holy Temple", "the Temple of God"), but not pagan temples
  // ("the temple of Baal", "an idolʼs temple", "temples of their idols"), nor the temple of the head (Judges 4–5),
  // nor believers as God's temple (1 Corinthians 3:16–17, 6:19).
  var TEMPLE_RE = /(?<![A-Za-z\-ʼ’'])(?<!\bhis )(?<!up to its )(?<!whose )(?<!idol[ʼ’']s )(?<!(?:are|destroys|for) God[ʼ’']s )(?<!are that )(?<!body is a )temple(?![A-Za-z])(?!\s+of\s+(?:his gods?|their gods|their idols|the gods|Baal|Dagon|Rimmon|Babylon|the Ashtoreths|the great))/g;
  // Verses where a bare "temple" is a pagan temple, so it stays lower-case: the Philistine temple of Dagon
  // (Judges 16:26–30), El-berith at Shechem (Judges 9:46), the sun temple in Egypt (Jeremiah 43:13), Artemis (Acts 19:37)
  var PAGAN_TEMPLE = { 'JDG 9:46': 1, 'JDG 16:26': 1, 'JDG 16:27': 1, 'JDG 16:29': 1, 'JDG 16:30': 1, 'JER 43:13': 1, 'ACT 19:37': 1 };
  // In Esther "the law" is always the law of Persia (4:2, 4:16; Hebrew dat, not torah), so it is never Torah there
  var NO_TORAH_BOOK = { EST: 1 };
  function messianic(text, at) {
    text = messianicWords(text);
    if (!(at && NO_TORAH_BOOK[at.book])) text = text.replace(LAW_RE, '$1Torah');
    return at && PAGAN_TEMPLE[at.key] ? text : text.replace(TEMPLE_RE, 'Temple');
  }
  // ── The Messianic filter for the Swedish texts (Svenska 1917), John's wording, Nov 2026 ──
  // Jesus → Jeshua, Kristus → Messias, evangelium → glada budskapet, Judas → Juda, Maria → Mirjam;
  // lagen → Toran / lagens → Torans, and God's law after a possessive ("Guds lag", "min lag") → Torah;
  // God's Temple capitalized. Döpa/dop and dödsriket stay as they are.
  var SVL = 'A-Za-zÅÄÖåäöÉéÜü';
  function svRe(src, flags) { return new RegExp(src.replace(/\{L\}/g, SVL), flags || 'g'); }
  // "lagen" for the Persian law (all of Esther) and Romans 7:21 ("den lagen" = a principle) stays
  var SV_LAW_SKIP = { 'ROM 7:21': 1 };
  // "templet" that is not the Lord's Temple: pagan temples, and believers as God's temple
  var SV_TEMPLE_SKIP = { 'JDG 9:46': 1, 'JDG 16:26': 1, 'JDG 16:27': 1, 'JDG 16:29': 1, 'JDG 16:30': 1, '1SA 5:2': 1, '1SA 5:5': 1,
    '2KI 10:21': 1, '2KI 10:23': 1, '2KI 10:25': 1, '2KI 10:26': 1, '2KI 10:27': 1, '2CH 23:17': 1, 'EZR 5:14': 1, 'JER 43:13': 1,
    'ACT 19:27': 1, 'ACT 19:37': 1, '1CO 3:16': 1, '1CO 3:17': 1, '1CO 6:19': 1, '2CO 6:16': 1, 'EPH 2:21': 1 };
  var SV_POSS = '(Guds|HERRENS|Herrens|Mose|Moses[’\']?|Den Högstes|min|din|hans|sin|vår|er|eder|deras)';
  var SV_EV_DET = '(det|detta|mitt|ditt|vårt|ert|edert|hans|Guds|Kristi)';
  var SV_RULES = [
    [svRe('(?<![{L}])(ett annat|annat|ett) evangelium(?![{L}])'), '$1 glatt budskap'],
    [svRe('(?<![{L}])' + SV_EV_DET + ' evangelium(?![{L}])'), '$1 glada budskap'],
    [svRe('(?<![{L}])evangelii(?![{L}])'), 'glada budskapets'],
    [svRe('(?<![{L}])evangeliets(?![{L}])'), 'glada budskapets'],
    [svRe('(?<![{L}])(evangeliet|evangelium)(?![{L}])'), 'glada budskapet'],
    [svRe('(?<![{L}])(Evangeliet|Evangelium)(?![{L}])'), 'Glada budskapet'],
    [svRe('(?<![{L}])Jesu Kristi(?![{L}])'), 'Jeshua Messias’'],
    [svRe('(?<![{L}])Kristi Jesu(?![{L}])'), 'Messias Jeshuas'],
    [svRe('(?<![{L}])Jesus Kristus(?![{L}])'), 'Jeshua Messias'],
    [svRe('(?<![{L}])Kristus Jesus(?![{L}])'), 'Messias Jeshua'],
    [svRe('(?<![{L}])Jesus[’\'](?![{L}])'), 'Jeshuas'],
    [svRe('(?<![{L}])Jesu(?![{L}])'), 'Jeshuas'],
    [svRe('(?<![{L}])Jesus(?![{L}])'), 'Jeshua'],
    [svRe('(?<![{L}])Kristi(?![{L}])'), 'Messias’'],
    [svRe('(?<![{L}])(Kristus|Kristo)(?![{L}])'), 'Messias'],
    [svRe('(?<![{L}])Judas(?![{L}])'), 'Juda'],
    [svRe('(?<![{L}])Marias(?![{L}])'), 'Mirjams'],
    [svRe('(?<![{L}])Maria(?![{L}])'), 'Mirjam']
  ];
  function svMessianic(text, at) {
    var key = at && at.key, book = key ? key.split(' ')[0] : '';
    SV_RULES.forEach(function (r) { text = text.replace(r[0], r[1]); });
    if (book !== 'EST' && !SV_LAW_SKIP[key]) {
      text = text.replace(svRe('(?<![{L}])' + SV_POSS + ' lag(s?)(?![{L}])'), '$1 Torah$2')
        .replace(svRe('(?<![{L}])[Ll]agens(?![{L}])'), 'Torans')
        .replace(svRe('(?<![{L}])[Ll]agen(?![{L}])'), 'Toran');
    }
    if (!SV_TEMPLE_SKIP[key]) {
      text = text.replace(svRe('(?<![{L}])templet(s?)(?![{L}])'), 'Templet$1')
        .replace(svRe('(?<![{L}])(Guds|HERRENS|Herrens|hans|ditt|mitt|sitt|heliga|helga) tempel(?![{L}])'), '$1 Tempel');
    }
    return text;
  }
  // Gehenna: the twelve verses with γέεννα in the Greek read "Gehenna" in the Swedish text too ("helvetet" in the 1917),
  // as in the BSB emendation; part of the Messianic filter for the Swedish text
  var SV_GEHENNA = { 'MAT 5:22': 1, 'MAT 5:29': 1, 'MAT 5:30': 1, 'MAT 10:28': 1, 'MAT 18:9': 1, 'MAT 23:15': 1, 'MAT 23:33': 1,
    'MRK 9:43': 1, 'MRK 9:45': 1, 'MRK 9:47': 1, 'LUK 12:5': 1, 'JAS 3:6': 1 };
  function svGehenna(text, at) {
    if (!at || !SV_GEHENNA[at.key]) return text;
    return text.replace(svRe('(?<![{L}])(helvetets|helvetes)(?![{L}])'), 'Gehennas').replace(svRe('(?<![{L}])(helvetet|helvete)(?![{L}])'), 'Gehenna');
  }
  var hebrewNames = function (t) { return t; };
  /* Like wordReplacer, plus per-verse forms from "_byVerse" in hebrew-names.json:
     { "GEN 11:31": { "Haran": ["Haran", "Charan"] } } — a list gives the forms in order of appearance in the verse. */
  function namesReplacer(map) {
    var byVerse = map._byVerse || {};
    var keys = Object.keys(map).filter(function (k) { return k[0] !== '_'; }).sort(function (a, b) { return b.length - a.length; });
    // A Hebrew form that more than one English name turns into (Judas, Judah, Judea → Yehudah; Simon, Simeon →
    // Shimon) is marked with the English it came from (NAME_MARK, then wrapped in <span class="hn" data-en> by
    // applyFilters), so the map and lineage links can tell Yehudah the man from Yehudah the land.
    var count = {};
    keys.forEach(function (k) { count[map[k]] = (count[map[k]] || 0) + 1; });
    var re = new RegExp('(?<![A-Za-z\\-])(' + keys.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![A-Za-z]|-[a-z])([’ʼ](?=\\s))?', 'g');
    return function (text, at) {
      var over = at && at.key && byVerse[at.key];
      return text.replace(re, function (m, name, apos) {
        var to = map[name], form;
        if (over && name in over) {
          var o = over[name], k = at.key + '|' + name;
          if (Array.isArray(o)) { var i = at.seen[k] || 0; at.seen[k] = i + 1; to = o[Math.min(i, o.length - 1)]; } else to = o;
        }
        form = to;
        if (count[map[name]] > 1) to = NAME_MARK[0] + name + NAME_MARK[1] + to + NAME_MARK[2];
        return to + (apos ? (/s$/.test(name) && !/s$/.test(form) ? apos + 's' : apos) : '');
      });
    };
  }
  var NAME_MARK = ['\uE000', '\uE001', '\uE002'];
  var NAME_MARK_RE = /\uE000([^\uE001]*)\uE001([^\uE002]*)\uE002/g;
  // Text with marked names → a fragment with each marked name in <span class="hn" data-en="Judas">Yehudah</span>
  function markedFragment(t) {
    var frag = document.createDocumentFragment(), last = 0, mt;
    NAME_MARK_RE.lastIndex = 0;
    while ((mt = NAME_MARK_RE.exec(t))) {
      if (mt.index > last) frag.appendChild(document.createTextNode(t.slice(last, mt.index)));
      var sp = document.createElement('span');
      sp.className = 'hn';
      sp.setAttribute('data-en', mt[1]);
      sp.textContent = mt[2];
      frag.appendChild(sp);
      last = mt.index + mt[0].length;
    }
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    return frag;
  }

  function transformText(text, at) {
    if (settings.messianic) text = messianic(text, at);
    if (settings.hebrewNames) text = hebrewNames(text, at);
    if (settings.messianic || settings.hebrewNames) {
      text = text.replace(/\bYeshua(\uE002?) Messiah\b/g, 'Yeshua$1 the Messiah');   // $1: a name mark (namesReplacer)
    }
    return text;
  }

  function applyFilters(root) {
    if (!settings.messianic && !settings.hebrewNames) return;
    root.querySelectorAll('.scripture, .chapter-sub, .footnote-list').forEach(function (el) {
      // in the Bible text, keep track of the verse, so that a name spelled the same in English
      // but differently in Hebrew (Haran the man, Charan the city) gets the right form
      var own = el.closest('section[data-book]');
      var sv = own && isSfb(own.getAttribute('data-book'));   // a Swedish text: its own Messianic filter, no English word lists
      if (sv && (!settings.messianic || !sweVer() || !sweVer().filter || sweVer().lang !== 'sv')) return;   // licensed texts are shown as they are
      var fix = sv ? function (t, at, node) {
        var prev = node && node.previousSibling;
        if (prev && prev.nodeType === 1 && prev.classList.contains('lord') && (!at || at.key.split(' ')[0] !== 'EST')) t = t.replace(svRe('^(\\s+)lag(s?)(?![{L}])'), '$1Torah$2');   // "HERRENS lag"
        return svMessianic(svGehenna(t, at), at);
      } : transformText;
      var sec = el.classList.contains('scripture') && el.closest('section[data-book]');
      var book = sec && sec.getAttribute('data-book'), c = sec ? parseInt(sec.getAttribute('data-c') || '1', 10) : 0;
      if (!book) book = el.getAttribute('data-bk');   // a reference preview (showRefPreview): the book only, no verse
      var at = book ? { key: '', seen: {}, book: book } : null;
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      var node, marked = [];
      while ((node = walker.nextNode())) {
        if (node.nodeType === 1) {
          if (at && node.classList.contains('chapter-num')) { c = parseInt(node.textContent, 10) || c; at.key = book + ' ' + c + ':1'; }
          else if (at && node.classList.contains('verse-num')) at.key = book + ' ' + c + ':' + node.getAttribute('data-v');
          continue;
        }
        if (node.parentNode && node.parentNode.classList && (node.parentNode.classList.contains('verse-num') || node.parentNode.classList.contains('chapter-num'))) continue;
        var t = fix(node.nodeValue, at, node);
        if (t.indexOf(NAME_MARK[0]) >= 0) marked.push([node, t]);   // replaced after the walk
        else if (t !== node.nodeValue) node.nodeValue = t;
      }
      marked.forEach(function (x) { x[0].parentNode.replaceChild(markedFragment(x[1]), x[0]); });
    });
  }

  // ── Data loading ──────────────────────────────────────────────
  function getJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' (' + r.status + ')');
      return r.json();
    });
  }

  function loadBook(id) {
    if (!bookCache[id]) bookCache[id] = getJSON('data/bsb/' + id + '.json');
    return bookCache[id];
  }

  // ── Swedish Bible text, fetched live from the YouVersion Platform API ──
  // The text is never stored in this repository: each chapter is fetched while reading, converted into the
  // same shape as the BSB chapters (data/bsb/*.json) and kept in memory for this visit only.
  // YouVersion app keys are not secrets (YouVersion's own guidance), so the key can sit here like the
  // Supabase publishable key (app "Daily Bread Online", The Watchman International, Inc).
  // Until approved the choice shows only on SFB_READERS' accounts (SHA-256 of the email, as in tracks.js).
  // SWE: the Swedish versions offered. Svenska Folkbibeln 98 is not on the platform (Nov 2026); id: null hides it.
  //   flow: the platform's copy has no paragraphs (each chapter one block), so the verses are laid out in the
  //   BSB's own paragraph and poetry breaks (sfbReflow).
  var YV = { key: 'kXbev4xSYcSwh1hVfcEBlfdArRxWreFU9MtDf2kapzApfBiP', api: 'https://api.youversion.com/v1' };
  var SWE = {
    sv1917: { id: 166, lang: 'sv', label: 'SV 1917', name: 'Svenska 1917', credit: 'Svenska 1917 · public domain', flow: true, divine: true, filter: 'Jeshua, Messias, Torah, glada budskapet…',
      foot: { en: 'The Swedish biblical text is <i>Svenska 1917</i>, the Church of Sweden’s authorized translation of 1917, public domain, via the <a href="https://platform.youversion.com" rel="noopener">YouVersion Platform</a>; laid out in the paragraphs of the Berean Standard Bible (BSB).',
              sv: 'Den svenska bibeltexten är <i>Svenska 1917</i> (1917 års kyrkobibel), fri från upphovsrätt, via <a href="https://platform.youversion.com" rel="noopener">YouVersion Platform</a>; styckeindelningen följer Berean Standard Bible (BSB).' } },
    // From Bible Brain (Faith Comes By Hearing) through the Supabase function "bible-text" (the key stays there).
    // fileset: the text fileset id once found with the key (null hides the choice). Licensed texts: no filters.
    sfb98: { fileset: { O: 'SWESFBO_ET', N: 'SWESFBN_ET' }, json: true, lang: 'sv', label: 'SFB 98', name: 'Svenska Folkbibeln 98', credit: 'Svenska Folkbibeln 98 · © Stiftelsen Svenska Folkbibeln', flow: true,
      foot: { en: 'The Swedish biblical text is <i>Svenska Folkbibeln 98</i>. Old Testament © 1998 Stiftelsen Svenska Folkbibeln, Stockholm; New Testament © 1996, 1998 Stiftelsen Svenska Folkbibeln, Stockholm, and Stiftelsen Biblicum, Ljungby. Via Bible Brain (Faith Comes By Hearing).',
              sv: 'Den svenska bibeltexten är <i>Svenska Folkbibeln 98</i>. Gamla testamentet © 1998 Stiftelsen Svenska Folkbibeln, Stockholm; Nya testamentet © 1996, 1998 Stiftelsen Svenska Folkbibeln, Stockholm, och Stiftelsen Biblicum, Ljungby. Via Bible Brain (Faith Comes By Hearing).' } },
    sfb15: { fileset: { O: 'SWESFVO_ET', N: 'SWESFVN_ET' }, lang: 'sv', label: 'SFB 15', name: 'Svenska Folkbibeln 2015', credit: 'Svenska Folkbibeln 2015 · © Stiftelsen Svenska Folkbibeln', flow: true,
      foot: { en: 'The Swedish biblical text is <i>Svenska Folkbibeln 2015</i>. Old Testament © 1998, 2015 Stiftelsen Svenska Folkbibeln, Stockholm; New Testament © 1996, 2015 Stiftelsen Svenska Folkbibeln, Stockholm, and Stiftelsen Biblicum, Ljungby. Via Bible Brain (Faith Comes By Hearing); laid out in the paragraphs of the Berean Standard Bible (BSB).',
              sv: 'Den svenska bibeltexten är <i>Svenska Folkbibeln 2015</i>. Gamla testamentet © 1998, 2015 Stiftelsen Svenska Folkbibeln, Stockholm; Nya testamentet © 1996, 2015 Stiftelsen Svenska Folkbibeln, Stockholm, och Stiftelsen Biblicum, Ljungby. Via Bible Brain (Faith Comes By Hearing); styckeindelningen följer Berean Standard Bible (BSB).' } },
    esv: { fileset: { O: 'ENGESVO_ET', N: 'ENGESVN_ET' }, json: true, lang: 'en', label: 'ESV', name: 'English Standard Version (ESV)', credit: 'ESV® Bible · © Crossway', flow: true,
      foot: { en: 'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. Via Bible Brain (Faith Comes By Hearing). <a href="https://www.esv.org" rel="noopener">esv.org</a>',
              sv: 'Bibeltexten är ESV® Bible (The Holy Bible, English Standard Version®), © 2001 Crossway, en verksamhet inom Good News Publishers. Används med tillstånd. Alla rättigheter förbehållna. Via Bible Brain (Faith Comes By Hearing). <a href="https://www.esv.org" rel="noopener">esv.org</a>' } },
    nkjv: { fileset: { O: 'ENGNKJO_ET', N: 'ENGNKJN_ET' }, json: true, lang: 'en', label: 'NKJV', name: 'New King James Version (NKJV)', credit: 'NKJV · © Thomas Nelson', flow: true,
      foot: { en: 'Scripture taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved. Via Bible Brain (Faith Comes By Hearing).',
              sv: 'Bibeltexten är New King James Version®, © 1982 Thomas Nelson. Används med tillstånd. Alla rättigheter förbehållna. Via Bible Brain (Faith Comes By Hearing).' } },
    // The Hebrew Bible from the site's own data (Hebrew edition, Nov 2026): Tanakh = Miqra according to the Masorah
    // (data/orig, with its petuchot and setumot as paragraphs), Apostles = Delitzsch (data/orig-hent) or the Bible
    // Society in Israel's 1995 NT (Bible Brain), in the DBV's paragraphs. No filters (heChapter, heMarks).
    he: { local: true, lang: 'he', label: 'עברית', name: 'Hebrew', credit: 'מקרא על פי המסורה · דליטש', flow: true,
      foot: { en: 'The Hebrew biblical text: the Tanakh is <i>Miqra according to the Masorah</i> (MAM), with its open and closed paragraphs, from <a href="https://en.wikisource.org/wiki/User:Dovi/Miqra_according_to_the_Masorah#beginning" rel="noopener">Hebrew Wikisource</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>; the Apostolic Writings are Franz Delitzsch’s Hebrew New Testament (1885; vowel pointing © 2003 Streams in the Negev, non-commercial use) or the Bible Society in Israel’s Modern Hebrew New Testament (© 1995, via Bible Brain), laid out in the paragraphs of the DBV. Hebrew type: Shofar (Yoram Gnat, Culmus project, GPL with the font exception).',
              sv: 'Den hebreiska bibeltexten: Tanach är <i>Miqra according to the Masorah</i> (MAM), med dess öppna och slutna stycken, från hebreiska Wikisource, CC BY-SA 4.0; de apostoliska skrifterna är Franz Delitzschs hebreiska Nya testamente (1885; vokalisering © 2003 Streams in the Negev) eller Bibelsällskapet i Israels moderna hebreiska Nya testamente (© 1995, via Bible Brain). Hebreiskt typsnitt: Shofar (Yoram Gnat, Culmus).',
              he: 'הטקסט העברי: התנ״ך – מקרא על פי המסורה (MAM), עם הפרשות הפתוחות והסתומות, מוויקיטקסט העברי, <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>; כתבי השליחים – תרגום פרנץ דליטש (1885; ניקוד © 2003 Streams in the Negev) או תרגום החברה לכתבי הקודש בישראל (© 1995, באמצעות Bible Brain). גופן: שופר (יורם גנת, פרויקט קולמוס).' } },
    nasb: { fileset: { O: 'ENGNASO_ET', N: 'ENGNASN_ET' }, json: true, lang: 'en', label: 'NASB', name: 'New American Standard (NAS95)', credit: 'NASB · © The Lockman Foundation', flow: true,
      foot: { en: 'Scripture taken from the New American Standard Bible®, Copyright © 1960, 1962, 1963, 1968, 1971, 1972, 1973, 1975, 1977, 1995 by The Lockman Foundation. Used by permission. Via Bible Brain (Faith Comes By Hearing).',
              sv: 'Bibeltexten är New American Standard Bible®, © 1960, 1962, 1963, 1968, 1971, 1972, 1973, 1975, 1977, 1995 The Lockman Foundation. Används med tillstånd. Via Bible Brain (Faith Comes By Hearing).' } }
  };
  var BB = 'https://khmoofwmfyhpnxtbsswv.supabase.co/functions/v1/bible-text';
  function uiLang() { try { var l = localStorage.getItem('dbs-lang'); return l === 'sv' || l === 'he' ? l : 'en'; } catch (e) { return 'en'; } }
  // With the English interface the Swedish texts are not offered; with the Swedish interface everything is.
  // The English texts (ESV, NKJV, NASB) are open to everyone, signed in or not (John, 16 Dec 2026); the Swedish and
  // Swedish texts are open to everyone too (21 Dec 2026); the Hebrew texts stay on SFB_READERS' accounts only.
  function sweOk(k) { var v = SWE[k]; return !!(v && (v.local || (v.id ? YV.key : v.fileset)) && !(v.lang === 'sv' && uiLang() === 'en') && (v.lang === 'en' || v.lang === 'sv' || sfbOk)); }
  var NT_BOOKS = 'MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV';
  function fsFor(v, book) { var f = v.fileset; return typeof f === 'string' ? f : f[NT_BOOKS.indexOf(book) >= 0 ? 'N' : 'O']; }
  function sweVer() { return sweOk(settings.version) ? SWE[settings.version] : null; }
  function svText() { var v = useSfb() && sweVer(); return !!(v && v.lang === 'sv'); }   // Swedish book names follow a Swedish text
  function heText() { var v = useSfb() && sweVer(); return !!(v && v.lang === 'he'); }   // the Hebrew Bible is the reading text
  function bbGet(path) {
    return fetch(BB + '?path=' + encodeURIComponent(path)).then(function (r) {
      if (!r.ok) throw new Error('Bible Brain ' + r.status);
      return r.json();
    });
  }
  // Bible Brain plain text: one entry per verse → the BSB chapter shape (one block; sfbReflow then lays it out)
  // sv: Folkbibeln 2015's plain text comes with typewriter quotes ("…" and '…'); Swedish print uses ” and ’ on both
  // sides, as Folkbibeln 98 has them, so they are set that way
  function bbChapter(j, sv) {
    var c = [];
    (j.data || []).forEach(function (v) {
      var n = +v.verse_start || 0, t = String(v.verse_text || '').trim();
      if (!t) return;
      if (sv) t = t.replace(/"/g, '”').replace(/'/g, '’');
      c.push(n, escText(t) + ' ');
    });
    return { b: c.length ? [{ k: 'p', c: c }] : [], n: [] };
  }
  // Bible Brain's structured text (the "-json" filesets, SOFRIA format): the publisher's own paragraphs, section titles,
  // footnotes, italics and divine name → the BSB chapter shape. Cross-references are left out.
  function sofriaChapter(doc, c) {
    var out = { b: [], n: [] }, verse = 0, carry = null;
    function txt(content) {   // plain html of a run (headings, notes)
      var s = '';
      (content || []).forEach(function (x) {
        if (typeof x === 'string') { s += escText(x); return; }
        if (x.type === 'graft' || x.type === 'mark') return;
        var st = (x.subtype || '').replace('usfm:', '');
        if (st === 'fr') return;
        var inner = txt(x.content);
        s += st === 'nd' ? '<span class="lord">' + inner + '</span>' : /^(it|add|fq|fqa)$/.test(st) ? '<em>' + inner + '</em>' : inner;
      });
      return s;
    }
    function noteOf(g) {
      var blocks = (g.sequence && g.sequence.blocks) || [], ref = '', h = '';
      blocks.forEach(function (bl) {
        (bl.content || []).forEach(function (x) {
          if (x && x.subtype === 'usfm:fr') ref = (x.content || []).join('').trim();
        });
        h += txt(bl.content);
      });
      ref = ref.replace(/[\s.:]+$/, '');
      return { r: /^\d+[:.,]\d+/.test(ref) ? ref.replace(/[.,]/, ':') : c + ':' + verse, h: h.trim() };
    }
    function push(c2, s) { if (typeof c2[c2.length - 1] === 'string') c2[c2.length - 1] += s; else c2.push(s); }
    function walk(content, c2) {
      (content || []).forEach(function (x) {
        if (typeof x === 'string') { push(c2, escText(x)); return; }
        var st = (x.subtype || '').replace('usfm:', '');
        if (x.type === 'mark') { if (st === 'verses_label') { verse = parseInt(x.atts && x.atts.number, 10) || verse; c2.push(verse); } return; }
        if (x.type === 'graft') {
          if (st === 'footnote') { out.n.push(noteOf(x)); c2.push({ f: out.n.length - 1 }); }
          return;   // cross-references and the like
        }
        if (st === 'nd') { push(c2, '<span class="lord">' + txt(x.content) + '</span>'); return; }
        if (/^(it|add)$/.test(st)) { var t = []; walk(x.content, t); push(c2, '<em>'); t.forEach(function (y) { typeof y === 'string' ? push(c2, y) : c2.push(y); }); push(c2, '</em>'); return; }
        walk(x.content, c2);   // chapter and verse wrappers, words of Jesus, other character styles
      });
    }
    ((doc.sequence && doc.sequence.blocks) || []).forEach(function (bl) {
      if (bl.type === 'graft') {
        var seq = bl.sequence || {};
        if (seq.type !== 'heading' && seq.type !== 'title') return;
        (seq.blocks || []).forEach(function (hb) {
          var k = YV_KINDS[(hb.subtype || '').replace('usfm:', '')] || 's1';
          var h = txt(hb.content).trim();
          if (h && YV_HEAD[k]) out.b.push({ k: k, c: [h] });
        });
        return;
      }
      var k = YV_KINDS[(bl.subtype || '').replace('usfm:', '')] || 'p';
      if (k === 'b') { out.b.push({ k: 'b', c: [] }); return; }
      if (YV_HEAD[k]) { var h = txt(bl.content).trim(); if (h) out.b.push({ k: k, c: [h] }); return; }
      var c2 = [];
      walk(bl.content, c2);
      if (k === 'd' && typeof c2[0] !== 'number') c2.unshift(0);
      c2 = c2.map(function (x, i) { return typeof x === 'string' && typeof c2[i - 1] === 'number' ? x.replace(/^\s+/, '') : x; })
        .filter(function (x) { return typeof x !== 'string' || x.trim() !== ''; });
      if (c2.length && c2.every(function (x) { return typeof x === 'number'; })) { carry = (carry || []).concat(c2); return; }
      if (carry) { c2 = carry.concat(c2); carry = null; }
      if (c2.length) out.b.push({ k: k, c: c2 });
    });
    return out;
  }
  // A chapter from Bible Brain: the structured "-json" set when the text has one, else the plain verses (laid out later)
  function bbFetchChapter(v, book, c) {
    var plain = function () { return bbGet('/bibles/filesets/' + fsFor(v, book) + '/' + book + '/' + c).then(function (j) { return { ch: bbChapter(j, v.lang === 'sv'), own: false }; }); };
    if (!v.json) return plain();
    var path = '/bibles/filesets/' + fsFor(v, book) + '-json/' + book + '/' + c;
    var file = function (bust) {
      return fetch(BB + '?path=' + encodeURIComponent(path) + (bust ? '&t=' + Date.now() : '')).then(function (r) {
        if (!r.ok) throw new Error('Bible Brain ' + r.status);
        return r.json();
      }).then(function (j) {
        var u = j.data && j.data[0] && j.data[0].path;
        if (!u) throw new Error('no file');
        return fetch(u).then(function (r) { if (!r.ok) throw new Error('file ' + r.status); return r.json(); });
      });
    };
    return file(false).catch(function () { return file(true); })   // a cached link may have expired: ask again once
      .then(function (doc) { var ch = sofriaChapter(doc, c); if (!ch.b.length) throw new Error('empty'); return { ch: ch, own: true }; })
      .catch(plain);
  }
  var SFB_READERS = ['301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80'];   // John
  var sfbOk = false, acctOk = false, sfbMeta = null, sfbFail = null;   // acctOk: any signed-in account (the English texts)
  var SV_BOOKS = {
    GEN: '1 Mosebok', EXO: '2 Mosebok', LEV: '3 Mosebok', NUM: '4 Mosebok', DEU: '5 Mosebok', JOS: 'Josua',
    JDG: 'Domarboken', RUT: 'Rut', '1SA': '1 Samuelsboken', '2SA': '2 Samuelsboken', '1KI': '1 Kungaboken',
    '2KI': '2 Kungaboken', '1CH': '1 Krönikeboken', '2CH': '2 Krönikeboken', EZR: 'Esra', NEH: 'Nehemja',
    EST: 'Ester', JOB: 'Job', PSA: 'Psaltaren', PRO: 'Ordspråksboken', ECC: 'Predikaren', SNG: 'Höga visan',
    ISA: 'Jesaja', JER: 'Jeremia', LAM: 'Klagovisorna', EZK: 'Hesekiel', DAN: 'Daniel', HOS: 'Hosea', JOL: 'Joel',
    AMO: 'Amos', OBA: 'Obadja', JON: 'Jona', MIC: 'Mika', NAM: 'Nahum', HAB: 'Habackuk', ZEP: 'Sefanja',
    HAG: 'Haggai', ZEC: 'Sakarja', MAL: 'Malaki', MAT: 'Matteus', MRK: 'Markus', LUK: 'Lukas', JHN: 'Johannes',
    ACT: 'Apostlagärningarna', ROM: 'Romarbrevet', '1CO': '1 Korinthierbrevet', '2CO': '2 Korinthierbrevet',
    GAL: 'Galaterbrevet', EPH: 'Efesierbrevet', PHP: 'Filipperbrevet', COL: 'Kolosserbrevet',
    '1TH': '1 Thessalonikerbrevet', '2TH': '2 Thessalonikerbrevet', '1TI': '1 Timotheosbrevet',
    '2TI': '2 Timotheosbrevet', TIT: 'Titusbrevet', PHM: 'Filemonbrevet', HEB: 'Hebreerbrevet', JAS: 'Jakobsbrevet',
    '1PE': '1 Petrusbrevet', '2PE': '2 Petrusbrevet', '1JN': '1 Johannesbrevet', '2JN': '2 Johannesbrevet',
    '3JN': '3 Johannesbrevet', JUD: 'Judasbrevet', REV: 'Uppenbarelseboken'
  };
  // Shorter Swedish names for the spines on the Progress shelves (the full names stay everywhere else)
  var SV_SPINE = {
    '1SA+2SA': 'Samuel 1 & 2', '1KI+2KI': 'Kungaboken 1 & 2', '1CH+2CH': 'Krönikeboken 1 & 2', PRO: 'Ordspråken',
    ACT: 'Apg.', ROM: 'Romar.', '1CO': '1 Korinthier.', '2CO': '2 Korinthier.', GAL: 'Galater.', EPH: 'Efesier.',
    PHP: 'Filipper.', COL: 'Kolosser.', '1TH': '1 Thess.', '2TH': '2 Thess.', '1TI': '1 Timotheos',
    '2TI': '2 Timotheos', TIT: 'Titus', PHM: 'Filemon', HEB: 'Hebreer.', JAS: 'Jakob', '1PE': '1 Petrus', '2PE': '2 Petrus',
    '1JN': '1 Johannes', '2JN': '2 Johannes', '3JN': '3 Johannes', JUD: 'Juda', REV: 'Uppenbarelsen'
  };
  function transOk() { return true; }   // the Translation menu (English texts) is open to everyone, signed in or not (John, 16 Dec 2026)
  // ?dbv=1: this page shows the day in the DBV whatever text is chosen (not saved). Used in a hidden frame so that the
  // copied text and the ebook are always the DBV: the licensed texts (ESV, NKJV, NASB …) are for reading on the site
  // only (John, 13 Dec 2026).
  var FORCE_DBV = /[?&]dbv=1(&|$)/.test(location.search);
  function useSfb() { return !FORCE_DBV && transOk() && !!sweVer(); }
  function sfbCheck() {   // may this reader see the choice?
    var a = null;
    try { a = JSON.parse(localStorage.getItem('dbs-auth') || 'null'); } catch (e) { /* ignore */ }
    var e = a && a.email;
    acctOk = !!e;
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase())).then(function (b) {
      var h = Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      sfbOk = SFB_READERS.indexOf(h) >= 0;
      return sfbOk;
    }).catch(function () { return false; });
  }
  function yvGet(path) {
    return fetch(YV.api + path, { headers: { 'X-YVP-App-Key': YV.key, Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('YouVersion ' + r.status);
      return r.json();
    });
  }
  var sfbMetaFor = {};
  function sfbMeta2(v) {   // the version's metadata (copyright line), once
    if (v.local) return Promise.resolve(null);
    var k = v.id || fsFor(v, 'GEN');
    if (!sfbMetaFor[k]) sfbMetaFor[k] = (v.id ? yvGet('/bibles/' + v.id) : bbGet('/bibles/filesets/' + k + '/copyright').then(function (j) {
      var c = j && (j.copyright || j.data || j);
      var line = c && (c.copyright || c.copyright_description || c.description);
      return { copyright: typeof line === 'string' ? line.replace(/<[^>]+>/g, '').trim() : '' };
    })).then(function (m) { sfbMeta = m; return m; }, function () { return null; });
    return sfbMetaFor[k];
  }
  var sfbCache = {};
  function sfbChapter(book, c) {
    var v = sweVer(), key = (v.local ? 'he-' + (isNT(book.id) ? settings.heNT : 'mam') : v.id || fsFor(v, book.id)) + ':' + book.id + '.' + c;
    if (!sfbCache[key]) {
      sfbCache[key] = Promise.all([
        v.local ? heChapter(book, c)
          : v.id ? yvGet('/bibles/' + v.id + '/passages/' + book.id + '.' + c + '?format=html&include_headings=true&include_notes=true')
             : bbFetchChapter(v, book.id, c),
        v.flow ? loadBook(book.id).catch(function () { return null; }) : null,
        sfbMeta2(v)
      ]).then(function (res) {
        var own = !v.id && res[0].own;   // structured text (or the Masoretic paragraphs): its own layout, none from the BSB
        var ch = v.id ? yvChapter(res[0].content || '', c) : res[0].ch;
        if (!ch.b.length) throw new Error('no text for this chapter');
        if (own) { book.chapters[c - 1] = ch; if (!v.local) book.heads = true; return; }
        var en = res[1] && res[1].chapters[c - 1];
        book.chapters[c - 1] = v.flow && en ? sfbReflow(ch, en) : ch;
      });
      sfbCache[key].catch(function () { delete sfbCache[key]; });
    }
    return sfbCache[key];
  }
  // Lay a chapter's verses out in the BSB's paragraph and poetry breaks: each BSB block that begins with a verse
  // number starts a new block of the same kind here. Section titles stay where the Swedish text has them.
  function sfbReflow(ch, en) {
    var verses = {}, order = [], heads = [], cur = null;
    ch.b.forEach(function (bl) {
      if (HEADINGS[bl.k]) { if (bl.k !== 'b') heads.push({ before: order.length ? null : 'start', bl: bl, after: cur }); return; }
      bl.c.forEach(function (it) {
        if (typeof it === 'number') { cur = it; if (!verses[it]) { verses[it] = []; order.push(it); } return; }
        if (cur === null) { cur = 0; verses[0] = []; order.push(0); }
        verses[cur].push(it);
      });
    });
    var starts = [];   // [verse, kind] where the BSB starts a block with a verse number
    en.b.forEach(function (bl) {
      if (HEADINGS[bl.k]) return;
      if (typeof bl.c[0] === 'number') starts.push([bl.c[0], bl.k]);
    });
    var kindAt = {};
    starts.forEach(function (x) { if (!(x[0] in kindAt)) kindAt[x[0]] = x[1]; });
    var out = [], block = null;
    heads.filter(function (h) { return h.after === null || h.before === 'start'; }).forEach(function (h) { out.push(h.bl); });
    order.forEach(function (v) {
      heads.forEach(function (h) { if (h.after !== null && h.before !== 'start' && h.after === v - 1 && v > 1) out.push(h.bl); });
      var k = kindAt[v];
      if (!block || k) {
        k = k ? (POETRY[k] ? 'q1' : (k === 'd' ? 'd' : 'p')) : (block ? block.k : 'p');
        block = { k: k, c: [] };
        out.push(block);
      }
      block.c.push(v);
      verses[v].forEach(function (it, i) {
        if (typeof it === 'string') it = it.replace(/\s{2,}/g, ' ');
        if (typeof it === 'string' && !i) it = it.replace(/^\s+/, '');
        if (typeof it === 'string' && typeof block.c[block.c.length - 1] === 'string') block.c[block.c.length - 1] += it;
        else block.c.push(it);
      });
    });
    return { b: out, n: ch.n };
  }
  // ── The Hebrew Bible as the reading text (Hebrew edition) ──
  // Book names as in the Hebrew Daily Bread journal "לחם חוקנו"
  var HE_BOOKS = {
    GEN: 'בראשית', EXO: 'שמות', LEV: 'ויקרא', NUM: 'במדבר', DEU: 'דברים', JOS: 'יהושע', JDG: 'שופטים', RUT: 'רות',
    '1SA': 'שמואל א', '2SA': 'שמואל ב', '1KI': 'מלכים א', '2KI': 'מלכים ב', '1CH': 'דברי הימים א', '2CH': 'דברי הימים ב',
    EZR: 'עזרא', NEH: 'נחמיה', EST: 'אסתר', JOB: 'איוב', PSA: 'תהילים', PRO: 'משלי', ECC: 'קהלת', SNG: 'שיר השירים',
    ISA: 'ישעיה', JER: 'ירמיה', LAM: 'איכה', EZK: 'יחזקאל', DAN: 'דניאל', HOS: 'הושע', JOL: 'יואל', AMO: 'עמוס',
    OBA: 'עובדיה', JON: 'יונה', MIC: 'מיכה', NAM: 'נחום', HAB: 'חבקוק', ZEP: 'צפניה', HAG: 'חגי', ZEC: 'זכריה', MAL: 'מלאכי',
    MAT: 'מתי', MRK: 'מרקוס', LUK: 'לוקס', JHN: 'יוחנן', ACT: 'מעשי השליחים', ROM: 'אל הרומים',
    '1CO': 'הראשונה אל הקורינתים', '2CO': 'השנייה אל הקורינתים', GAL: 'אל הגלטים', EPH: 'אל האפסים',
    PHP: 'אל הפיליפים', COL: 'אל הקולוסים', '1TH': 'הראשונה אל התסלוניקים', '2TH': 'השנייה אל התסלוניקים',
    '1TI': 'הראשונה אל טימותיאוס', '2TI': 'השנייה אל טימותיאוס', TIT: 'אל טיטוס', PHM: 'אל פילימון', HEB: 'אל העברים',
    JAS: 'איגרת יעקב', '1PE': 'איגרת פטרוס הראשונה', '2PE': 'איגרת פטרוס השנייה', '1JN': 'איגרת יוחנן הראשונה',
    '2JN': 'איגרת יוחנן השנייה', '3JN': 'איגרת יוחנן השלישית', JUD: 'איגרת יהודה', REV: 'ההתגלות'
  };
  // Chapter numbers in Hebrew letters, as in the journal (verses stay in digits): 15 טו, 16 טז, 150 קנ
  function heNum(n) {
    var ones = 'אבגדהוזחט', tens = 'יכלמנסעפצ', hund = 'קרשת', s = '';
    while (n >= 400) { s += 'ת'; n -= 400; }
    if (n >= 100) { s += hund.charAt(Math.floor(n / 100) - 1); n %= 100; }
    if (n === 15) return s + 'טו';
    if (n === 16) return s + 'טז';
    if (n >= 10) { s += tens.charAt(Math.floor(n / 10) - 1); n %= 10; }
    if (n) s += ones.charAt(n - 1);
    return s;
  }
  // With geresh / gershayim, as Sefaria writes references: א׳, ל״ד, קי״ט
  function heNumG(n) { var s = heNum(n); return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳'; }
  function heLetters() { return settings.heVerseNums !== 'digits'; }   // Verse Markers: Hebrew letters (default) or numerals
  // Letters (default, as Sefaria): "בראשית ל״ד:א׳–ל״ה:י״א", "תהילים מ״ח", "יהודה ה׳–כ״ה"
  // Numerals (the journal's style): "בראשית לד 1–לה 11", "תהילים מח", "יהודה 5–25"
  function heRef(r) {
    var name = HE_BOOKS[r.book] || r.book;
    if (heLetters()) return heRefS(r, name);
    var one = (bookIndex || []).filter(function (b) { return b.id === r.book; })[0];
    if (one && one.chapters === 1 && r.c1 === 1 && r.c2 === 1 && !(r.v1 === 1 && r.v2 === null)) {
      return name + ' ' + r.v1 + (r.v2 === null ? '–סוף' : r.v2 !== r.v1 ? '–' + r.v2 : '');
    }
    var s = name + ' ' + heNum(r.c1), whole = r.v1 === 1;
    if (r.c1 === r.c2) {
      if (r.v2 === null && whole) return s;
      if (r.v2 === null) return s + ' ' + r.v1 + '–סוף';
      return s + ' ' + r.v1 + (r.v2 !== r.v1 ? '–' + r.v2 : '');
    }
    if (whole && r.v2 === null) return s + '–' + heNum(r.c2);
    return s + ' ' + r.v1 + '–' + heNum(r.c2) + ' ' + (r.v2 === null ? 'סוף' : r.v2);
  }
  function heRefS(r, name) {
    var C = heNumG, one = (bookIndex || []).filter(function (b) { return b.id === r.book; })[0];
    if (one && one.chapters === 1 && r.c1 === 1 && r.c2 === 1 && !(r.v1 === 1 && r.v2 === null)) {
      return name + ' ' + C(r.v1) + (r.v2 === null ? '–סוף' : r.v2 !== r.v1 ? '–' + C(r.v2) : '');
    }
    var s = name + ' ' + C(r.c1), whole = r.v1 === 1;
    if (r.c1 === r.c2) {
      if (r.v2 === null && whole) return s;
      if (r.v2 === null) return s + ':' + C(r.v1) + '–סוף';
      return s + ':' + C(r.v1) + (r.v2 !== r.v1 ? '–' + C(r.v2) : '');
    }
    if (whole && r.v2 === null) return s + '–' + C(r.c2);
    return s + ':' + C(r.v1) + '–' + C(r.c2) + ':' + (r.v2 === null ? 'סוף' : C(r.v2));
  }
  var HE_POETIC = { PSA: 1, PRO: 1, JOB: 1, LAM: 1 };   // one verse per line (the DBV's poetry layout)
  function heH95(id, c) {   // one chapter of the 1995 NT
    return bbGet('/bibles/filesets/' + H95 + '/' + id + '/' + c).then(function (j) {
      var d = { id: id, nt: true, v: {} };
      (j.data || []).forEach(function (v) { if (v.verse_text) d.v[c + ':' + v.verse_start] = escText(String(v.verse_text).trim()); });
      return d;
    });
  }
  // A chapter of the Hebrew text in the shape of data/bsb. The Tanakh keeps the Masoretic paragraphs: a petucha (פ)
  // ends a paragraph, a setuma (ס) leaves a gap in the line; the letters themselves are not shown. The poetic books and
  // the Apostles (no such marks) are laid out in the DBV's paragraphs. The text is kept with all its marks and the
  // divine name as written: heMarks() applies Hebrew Marks and the Divine Name setting when it is drawn.
  function heChapter(book, c) {
    var id = book.id, nt = isNT(id);
    var src = !nt ? loadOrig(id) : settings.heNT === 'bs1995' && sfbOk ? heH95(id, c) : loadOrigHe(id);
    return Promise.resolve(src).then(function (d) {
      if (!d || !d.v) throw new Error('the Hebrew text could not be loaded');
      var vs = Object.keys(d.v).filter(function (k) { return +k.split(':')[0] === c; })
        .map(function (k) { return +k.split(':')[1]; }).sort(function (a, b) { return a - b; });
      if (!vs.length) throw new Error('no Hebrew text for this chapter');
      var own = !nt && !HE_POETIC[id];
      var b = [], block = null;
      vs.forEach(function (v) {
        var key = c + ':' + v, raw = String(d.v[key]);
        var pe = raw.indexOf('<span class="pe">') >= 0, se = raw.indexOf('<span class="se">') >= 0;
        var t = raw.replace(/\s*<span class="(?:pe|se)">[^<]*<\/span>\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
        if (!nt) t = wrapWords(t, 'he', id, key);   // the word study, as under the English verses
        if (!block) { block = { k: v === 0 ? 'd' : 'p', c: [] }; b.push(block); }
        block.c.push(v);
        block.c.push(t + (own && se && !pe ? '<span class="se-gap" aria-hidden="true"></span>' : ' '));
        if (v === 0 || (own && pe)) block = null;
      });
      return { ch: { b: b, n: [] }, own: own };
    });
  }
  // Hebrew Marks (vowels only / with cantillation) and the Divine Name (with vowels / without / ה׳), when drawn
  var HE_YHWH = /י[֑-ׇ]*ה[֑-ׇ]*ו[֑-ׇ]*ה[֑-ׇ]*/g;
  function heMarks(t) {
    if (!settings.cantillation) t = t.replace(/[֑-ֽ֯]/g, '').replace(/\s*׀\s*/g, ' ').replace(/ /g, '');
    var dn = settings.heDivine || 'pointed';
    if (dn !== 'pointed') t = t.replace(HE_YHWH, dn === 'hashem' ? 'ה׳' : 'יהוה');
    return t;
  }

  var sfbBooks = {};
  // The book to render a reading from: SFB98 (the chapters it needs) when chosen, else the BSB.
  // If YouVersion can't be reached, the BSB is shown with a short notice (see sfbDecorate).
  function loadText(id, refs) {
    if (!useSfb()) return loadBook(id);
    var cs = [];
    refs.forEach(function (r) {
      (r.parts || [r]).forEach(function (p) { for (var c = p.c1; c <= p.c2; c++) if (cs.indexOf(c) < 0) cs.push(c); });
    });
    var bk = settings.version + ':' + id;
    var sv = sweVer();
    var book = sfbBooks[bk] || (sfbBooks[bk] = { id: id, name: (sv.lang === 'sv' && SV_BOOKS[id]) || (sv.lang === 'he' && HE_BOOKS[id]) || bookName(id), chapters: [], sfb: true, he: sv.lang === 'he' });
    return Promise.all(cs.map(function (c) { return sfbChapter(book, c); })).then(function () { sfbFail = null; return book; },
      function (err) { sfbFail = err.message || 'not reachable'; return loadBook(id); });
  }
  function chaptersOf(day, id) {   // the chapters of a book that a day's readings use
    var cs = [];
    day.portions.forEach(function (p) {
      var r = parseRef(p.ref);
      if (r.book !== id) return;
      (r.parts || [r]).forEach(function (x) { for (var c = x.c1; c <= x.c2; c++) if (cs.indexOf(c) < 0) cs.push(c); });
    });
    return cs;
  }
  function isSfb(id) {
    if (!current) return false;
    if (current.bible) return !!(current.bookData && current.bookData.id === id && current.bookData.sfb);
    return !!(current.books && current.books[id] && current.books[id].sfb);
  }
  // YouVersion's passage HTML (USFM classes: div.p / .q1 / .s1.yv-h, span.yv-v[v] verse marks, span.yv-n.f notes)
  // → { b: [{ k, c: [verse number | html string | { f: note }] }], n: [{ r, h }] }, as in data/bsb
  var YV_KINDS = { p: 'p', m: 'm', pi: 'pi1', pi1: 'pi1', pi2: 'pi1', mi: 'm', nb: 'p', pmo: 'pmo', pc: 'pc', q: 'q1', q1: 'q1',
    q2: 'q2', q3: 'q2', q4: 'q2', qm: 'q1', qm1: 'q1', qm2: 'q2', qc: 'q1', qr: 'qr', li: 'li1', li1: 'li1', li2: 'li2', li3: 'li2',
    d: 'd', s: 's1', s1: 's1', s2: 's2', s3: 's2', ms: 'ms', ms1: 'ms', ms2: 'ms', mr: 'mr', r: 'r', sr: 'r', qa: 'qa', b: 'b' };
  var YV_HEAD = { s1: 1, s2: 1, ms: 1, mr: 1, r: 1, qa: 1 };
  function escText(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function yvChapter(html, c) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var out = { b: [], n: [] }, verse = 0;
    function kindOf(el) {
      var cls = (el.getAttribute('class') || '').split(/\s+/).filter(function (x) { return x && x !== 'yv-h'; });
      for (var i = 0; i < cls.length; i++) if (YV_KINDS[cls[i]]) return YV_KINDS[cls[i]];
      return el.classList.contains('yv-h') ? 's1' : null;
    }
    function noteOf(el) {
      var fr = el.querySelector('.fr'), ref = fr ? fr.textContent.replace(/[\s.:]+$/, '').trim() : '';
      if (fr) fr.remove();
      return { r: /^\d+[:.,]\d+/.test(ref) ? ref.replace(/[.,]/, ':') : c + ':' + verse, h: inline(el).trim() };
    }
    function inline(node) {   // the html of a stretch of text, for headings and notes
      var s = '';
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { s += escText(n.nodeValue); return; }
        if (n.nodeType !== 1 || n.classList.contains('yv-n') || n.classList.contains('yv-vlbl') || n.classList.contains('yv-v')) return;
        if (n.classList.contains('nd')) s += '<span class="lord">' + escText(n.textContent) + '</span>';
        else if (n.classList.contains('xt')) s += '<span class="xt">' + inline(n) + '</span>';
        else if (n.classList.contains('fq') || n.classList.contains('fqa') || n.classList.contains('add') || n.classList.contains('it') || n.tagName === 'I' || n.tagName === 'EM') s += '<em>' + inline(n) + '</em>';
        else s += inline(n);
      });
      return s;
    }
    function content(node, c2) {   // verse numbers, text and note marks of one paragraph
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { push(c2, escText(n.nodeValue).replace(/(?<![A-Za-zÅÄÖåäö])(HERRENS|HERREN|HERRE)(?![A-Za-zÅÄÖåäö])/g, '<span class="lord">$1</span>')); return; }
        if (n.nodeType !== 1) return;
        var cl = n.classList;
        if (cl.contains('yv-v')) { verse = parseInt(n.getAttribute('v'), 10) || verse; c2.push(verse); return; }
        if (cl.contains('yv-vlbl')) return;
        if (cl.contains('yv-n')) {
          if (cl.contains('f') || cl.contains('x')) { out.n.push(noteOf(n)); c2.push({ f: out.n.length - 1 }); }   // Svenska 1917 has its footnotes as .x
          return;
        }
        if (n.tagName === 'BR') { push(c2, ' '); return; }
        if (cl.contains('nd')) { push(c2, '<span class="lord">' + escText(n.textContent) + '</span>'); return; }
        if (cl.contains('add') || cl.contains('it') || n.tagName === 'I' || n.tagName === 'EM') { var t = []; content(n, t); push(c2, '<em>'); t.forEach(function (x) { typeof x === 'string' ? push(c2, x) : c2.push(x); }); push(c2, '</em>'); return; }
        content(n, c2);   // words of Jesus, names and other character styles: their text only
      });
    }
    function push(c2, s) {
      if (typeof c2[c2.length - 1] === 'string') c2[c2.length - 1] += s; else c2.push(s);
    }
    function blocks(parent) {
      Array.prototype.forEach.call(parent.children, function (el) {
        var k = kindOf(el);
        if (!k) {   // a wrapper (or an unknown block): its own blocks, else read it as a paragraph
          if (el.querySelector('div, p')) { blocks(el); return; }
          k = 'p';
        }
        if (k === 'b') { out.b.push({ k: 'b', c: [] }); return; }
        if (YV_HEAD[k]) { var h = inline(el).trim(); if (h) out.b.push({ k: k, c: [h] }); return; }
        var c2 = [];
        content(el, c2);
        if (k === 'd' && typeof c2[0] !== 'number') c2.unshift(0);   // a psalm title without a verse number: "verse 0", as in the BSB
        c2 = c2.map(function (x, i) { return typeof x === 'string' && typeof c2[i - 1] === 'number' ? x.replace(/^\s+/, '') : x; })
          .filter(function (x) { return typeof x !== 'string' || x !== ''; });
        if (c2.length && c2.every(function (x) { return typeof x === 'number'; })) { carry = (carry || []).concat(c2); return; }   // a verse number alone, before a heading
        if (carry) { c2 = carry.concat(c2); carry = null; }
        if (c2.length) out.b.push({ k: k, c: c2 });
      });
    }
    var carry = null;
    blocks(doc.body);
    return out;
  }
  // After a page is drawn: the footer names the Bible text being read (the chosen translation's credits, else the
  // BSB line); a reading that fell back to the BSB says so where it is read
  function sfbDecorate() {
    var ct = document.getElementById('credit-text');
    if (ct && !ct.hasAttribute('data-bsb')) ct.setAttribute('data-bsb', ct.innerHTML);
    var v = transOk() ? sweVer() : null, shown = false;
    document.querySelectorAll('#portions section.portion[data-book]').forEach(function (sec) {
      if (!v) return;
      // the language of the Bible text in this reading, for the name and place links (trees.js, maps.js)
      if (isSfb(sec.getAttribute('data-book'))) { shown = true; if (v.lang) sec.setAttribute('data-tlang', v.lang); return; }
      var sc = sec.querySelector('.scripture');
      if (!sc || sec.querySelector('.sfb-credit')) return;
      var p = document.createElement('p');
      p.className = 'sfb-credit sfb-off';
      p.textContent = v.name + ' could not be loaded just now' + (sfbFail ? ' (' + sfbFail + ')' : '') + ', so this reading is shown in the ' + (transOk() ? 'DBV' : 'BSB') + '.';
      sc.parentNode.insertBefore(p, sc.nextSibling);
    });
    if (ct) {
      var ul = window.DBI18N && DBI18N.lang ? DBI18N.lang() : 'en', lang = ul === 'sv' ? 'sv' : 'en';
      // The revised BSB's working title, "Daily Bread Version (DBV)", shows only to the readers who see the Translation menu for now
      var bsb = transOk() ? (lang === 'sv' ? 'Bibeltexten är arbetsprojektet Daily Bread Version (DBV), som återges i en klassisk engelsk översättningsstil och bygger på den gedigna forskningen bakom Berean Standard Bible (BSB), med dess översättningsnoter.'
                                       : 'The biblical text is the Daily Bread Version (DBV) working project, presented in a classic English translation style and built on the solid scholarship of the Berean Standard Bible (BSB), with its translation notes.')
              : lang === 'sv' ? 'Bibeltexten återges i en klassisk engelsk översättningsstil, byggd på den gedigna forskningen bakom Berean Standard Bible (BSB), med dess översättningsnoter.' : ct.getAttribute('data-bsb');
      ct.innerHTML = shown && v.foot ? (v.foot[ul] || v.foot[lang] || v.foot.en) : bsb;
      if (heNT95() && settings.original !== 'off' && document.querySelector('#portions .vp-orig.he, #portions .orig-only .he, #portions [lang="he"]') &&
          Object.keys(current && current.books || {}).concat(current && current.book ? [current.book] : []).some(isNT)) {
        ct.innerHTML += lang === 'sv' ? ' Hebreiska Nya testamentet (1995): © 1995 Bible Society in Israel, via Bible Brain.' : ' Hebrew New Testament (1995): © 1995 Bible Society in Israel, via Bible Brain.';
      }
    }
  }
  // The "Translation" choice in Reading Settings, for the readers allowed to see it
  function heNTRow() {
    var nt = document.querySelector('#settings-panel .sp-nt-row');
    if (!sfbOk || !nt || document.querySelector('.sp-hent-row')) return;
    var row = document.createElement('div');
    row.className = 'sp-row sp-hent-row';
    row.innerHTML = '<span class="sp-label">Hebrew NT</span><div class="sp-seg sp-ctl" role="group" aria-label="Hebrew New Testament">' +
      '<button type="button" data-hent="delitzsch" aria-pressed="true" title="Franz Delitzsch, 1885">Delitzsch</button>' +
      '<button type="button" data-hent="bs1995" aria-pressed="false" title="Bible Society in Israel, 1995 (modern Hebrew)">1995</button></div>';
    nt.parentNode.insertBefore(row, nt.nextSibling);
  }
  // The Hebrew font: Shofar (Culmus) or SBL Hebrew, each named in its own type
  var HEFONT_BTNS = [['data-hefont', 'shofar', '<span class="hf-sample hf-shofar" lang="he">שופר</span> Shofar', 'Shofar (Yoram Gnat, Culmus)'],
    ['data-hefont', 'sbl', '<span class="hf-sample hf-sbl" lang="he">אבג</span> SBL', 'SBL Hebrew (Tiro Typeworks / SBL)']];
  // Rows for the Hebrew text (Bible Text section): its divine name, its marks and which Hebrew NT; shown only with it
  function heSettingsRows() {
    var vr = document.querySelector('#settings-panel .sp-version-row');
    // the Hebrew font also beside Hebrew Marks under Original Languages (for the Hebrew under the English verses)
    var marks = document.querySelector('#settings-panel [data-orig-sub] [data-cant="on"]');
    var mrow = marks && marks.closest('.sp-row');
    if (sfbOk && mrow && !document.querySelector('.sp-hefont-row')) {
      var fr = document.createElement('div');
      fr.className = 'sp-row sp-hefont-row';
      fr.innerHTML = '<span class="sp-label">Hebrew Font</span><div class="sp-seg sp-ctl" role="group" aria-label="Hebrew font">' +
        HEFONT_BTNS.map(function (b) { return '<button type="button" ' + b[0] + '="' + b[1] + '" aria-pressed="false" title="' + b[3] + '">' + b[2] + '</button>'; }).join('') + '</div>';
      mrow.parentNode.insertBefore(fr, mrow.nextSibling);
    }
    if (!sfbOk || !vr || document.querySelector('.sp-he-row')) return;
    var rows = [
      ['Divine Name', 'Divine name in the Hebrew text', [['data-hediv', 'pointed', 'יְהוָה', 'With vowels'], ['data-hediv', 'plain', 'יהוה', 'Without vowels'], ['data-hediv', 'hashem', 'ה׳', 'HaShem']], ' sp-he-dn'],
      ['Hebrew Marks', 'Hebrew marks', [['data-cant', 'off', 'Vowels', 'Vowels only'], ['data-cant', 'on', '+ Cantillation', 'Vowels and cantillation marks (te’amim)']], ''],
      ['Hebrew Font', 'Hebrew font', HEFONT_BTNS, ''],
      ['Verse Markers', 'Verse markers in the Hebrew text', [['data-hevn', 'letters', 'א ב ג', 'Hebrew letters'], ['data-hevn', 'digits', '<bdi dir="ltr">1 2 3</bdi>', 'Numerals']], ''],
      ['Hebrew NT', 'Hebrew New Testament', [['data-hent', 'delitzsch', 'Delitzsch', 'Franz Delitzsch, 1885'], ['data-hent', 'bs1995', '1995', 'Bible Society in Israel, 1995 (modern Hebrew)']], '']
    ];
    var note = vr.nextSibling && vr.nextSibling.classList && vr.nextSibling.classList.contains('sp-version-note') ? vr.nextSibling : vr;
    rows.reverse().forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'sp-row sp-he-row' + r[3];
      row.innerHTML = '<span class="sp-label">' + r[0] + '</span><div class="sp-seg sp-ctl" role="group" aria-label="' + r[1] + '">' +
        r[2].map(function (b) {
          return '<button type="button" ' + b[0] + '="' + b[1] + '" aria-pressed="false" title="' + b[3] + '"' + (b[0] === 'data-hediv' ? ' lang="he"' : '') + '>' + b[2] + '</button>';
        }).join('') + '</div>';
      note.parentNode.insertBefore(row, note.nextSibling);
    });
  }
  function sfbSettingsRow() {
    var sec = document.querySelector('#settings-panel .sp-sec .sp-switch[data-setting="verseNumbers"]');
    if (!transOk() || !sec || document.querySelector('[data-version-select]')) return;
    var row = document.createElement('div');
    row.className = 'sp-row sp-version-row';
    row.innerHTML = '<span class="sp-label">Translation</span><select class="sp-select sp-ctl" data-version-select aria-label="Bible translation">' +
      '<option value="bsb">Daily Bread Version (DBV)</option>' +
      Object.keys(SWE).filter(sweOk).sort(function (a, b) { return (SWE[a].lang === 'en' ? 0 : 1) - (SWE[b].lang === 'en' ? 0 : 1); }).map(function (k) {
        return '<option value="' + k + '">' + SWE[k].name + '</option>';
      }).join('') + '</select>';
    var note = document.createElement('p');
    note.className = 'sp-note sp-version-note';
    note.textContent = 'Adapted from the Berean Standard Bible (BSB).';
    sec.parentNode.insertBefore(row, sec);
    sec.parentNode.insertBefore(note, sec);
    note.hidden = sweOk(settings.version);
    if (uiLang() === 'sv') {   // the Swedish recording for Lyssna, whatever text is shown
      var arow = document.createElement('div');
      arow.className = 'sp-row sp-audio-row';
      arow.innerHTML = '<span class="sp-label">Ljudbibel</span><select class="sp-select sp-ctl" data-audio-select aria-label="Ljudbibel">' +
        Object.keys(SV_AUDIO).map(function (k) { return '<option value="' + k + '">' + SV_AUDIO[k].name + '</option>'; }).join('') + '</select>';
      sec.parentNode.insertBefore(arow, sec);
      var asel = arow.querySelector('select');
      asel.value = svAudioKey();
      asel.addEventListener('change', function () { chooseSvAudio(asel.value); });
    }
    row.querySelector('select').addEventListener('change', function (e) {
      settings.version = e.target.value;
      saveSettings();
      note.hidden = e.target.value !== 'bsb';
      refreshPanel();
      if (current && current.bible) reloadBible();   // fetch the text again in the chosen translation
      else if (current && current.day) loadDay(current.day.date, true);
    });
  }


  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function pickDate(days, wanted) {
    wanted = wanted || new URLSearchParams(location.search).get('d') || todayISO();
    if (days.indexOf(wanted) >= 0) return wanted;
    // Otherwise the latest planned day not after the wanted date, else the first one.
    var earlier = days.filter(function (d) { return d <= wanted; });
    return earlier.length ? earlier[earlier.length - 1] : days[0];
  }

  // ── References: "GEN 6:9-22", "PSA 8", "JOS 8", "GEN 6:9-7:5" ──
  // A reading in several parts of one book: "JOS 3:5-7; 5:2-6:1; 6:27" → the first part, with .parts listing all
  function parseRef(ref) {
    var bits = String(ref).split(';');
    if (bits.length > 1) {
      var first = parseOne(bits[0]);
      first.parts = bits.map(function (b, i) { return i ? parseOne(first.book + ' ' + b.trim()) : parseOne(bits[0]); });
      return first;
    }
    return parseOne(ref);
  }
  function parseOne(ref) {
    var m = ref.trim().match(/^(\w{3})\s+(\d+)(?::(\d+))?(?:\s*[-–]\s*(?:(\d+):)?(\d+))?$/);
    if (!m) throw new Error('Cannot read reference: ' + ref);
    var c1 = +m[2], v1 = m[3] ? +m[3] : 1;
    var c2 = c1, v2 = m[3] ? v1 : null;           // whole chapter when no verse given
    if (m[5]) {
      if (m[4]) { c2 = +m[4]; v2 = +m[5]; }
      else if (m[3]) { v2 = +m[5]; }                // GEN 6:9-22
      else { c2 = +m[5]; v2 = null; }               // PSA 8-9 (chapters)
    }
    return { book: m[1].toUpperCase(), c1: c1, v1: v1, c2: c2, v2: v2 };
  }

  var NAME_FIX = { SNG: 'Song of Songs', PSA: 'Psalms' };
  function bookName(id) {
    if (NAME_FIX[id]) return NAME_FIX[id];
    var b = bookIndex.filter(function (x) { return x.id === id; })[0];
    return b ? b.name : id;
  }

  function displayRef(r) {
    if (heText()) {
      if (!r.parts) return heRef(r);
      var hn = (HE_BOOKS[r.book] || r.book) + ' ';
      return r.parts.map(function (p, i) { var t = heRef(p); return i ? t.replace(hn, '') : t; }).join('; ');
    }
    if (r.parts) {
      var head = displayRef(r.parts[0]), name0 = head.replace(/\s\d.*$/, '');
      return head + r.parts.slice(1).map(function (p) { return '; ' + displayRef(p).replace(name0 + ' ', ''); }).join('');
    }
    var name = (settings.hebrewNames && HEB_BOOKS[r.book]) || (svText() && SV_BOOKS[r.book]) || bookName(r.book);
    var one = (bookIndex || []).filter(function (b) { return b.id === r.book; })[0];
    if (one && one.chapters === 1 && r.c1 === 1 && r.c2 === 1 && !(r.v1 === 1 && r.v2 === null)) {   // Jude 5–25
      return name + ' ' + r.v1 + (r.v2 === null ? '–end' : r.v2 !== r.v1 ? '–' + r.v2 : '');
    }
    if (/^Psalms?$/.test(name)) name = r.c1 === r.c2 ? 'Psalm' : 'Psalms';   // Psalm 8, but Psalms 3–4
    var s = name + ' ' + r.c1;
    var wholeStart = r.v1 === 1;
    if (r.c1 === r.c2) {
      if (r.v2 === null && wholeStart) return s;
      if (r.v2 === null) return s + ':' + r.v1 + '–end';
      return s + ':' + r.v1 + (r.v2 !== r.v1 ? '–' + r.v2 : '');
    }
    if (wholeStart && r.v2 === null) return name + ' ' + r.c1 + '–' + r.c2;
    return s + ':' + r.v1 + '–' + r.c2 + ':' + (r.v2 === null ? 'end' : r.v2);
  }

  // ── Selecting the verses of a range from a chapter ───────────
  var HEADINGS = { s1: 1, s2: 1, r: 1, ms: 1, mr: 1, qa: 1, b: 1 };

  // Returns [{k, c:[items]}] limited to verses lo..hi (hi = Infinity for "to end").
  function sliceChapter(ch, lo, hi) {
    var out = [];
    var cur = 0;
    var blocks = ch.b;
    var prevS1 = null;
    for (var i = 0; i < blocks.length; i++) {
      var bl = blocks[i];
      if (HEADINGS[bl.k]) {
        // A heading belongs to the verse that follows it.
        var anchor = cur;
        for (var j = i + 1; j < blocks.length; j++) {
          if (HEADINGS[blocks[j].k]) continue;
          var first = blocks[j].c[0];
          anchor = typeof first === 'number' ? first : cur;
          break;
        }
        if (anchor >= lo && anchor <= hi && (bl.k !== 'b' || out.length)) out.push(bl);
        else if (bl.k === 's1' && anchor < lo) prevS1 = bl;   // section the reading starts inside
        continue;
      }
      var kept = [];
      for (var k = 0; k < bl.c.length; k++) {
        var it = bl.c[k];
        if (typeof it === 'number') cur = it;
        if (cur >= lo && cur <= hi) kept.push(it);
      }
      if (kept.some(function (x) { return typeof x === 'string' && x.trim(); })) {
        out.push({ k: bl.k, c: kept });
      }
    }
    // Drop trailing headings / stanza breaks that introduce verses outside the range
    while (out.length && HEADINGS[out[out.length - 1].k]) out.pop();
    // If the reading begins in the middle of a section, keep that section's title too
    if (prevS1 && !(out.length && out[0].k === 's1')) out.unshift(Object.assign({}, prevS1, { cont: true }));   // cont: not in the margin
    return out;
  }

  // ── Rendering ────────────────────────────────────────────────
  var POETRY = { q1: 1, q2: 1, qr: 1, li1: 1, li2: 1 };

  function fnLabel(n) {          // 0 → a, 25 → z, 26 → aa
    var s = '';
    n += 1;
    while (n > 0) { var r = (n - 1) % 26; s = String.fromCharCode(97 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  function noNikud(t) { return String(t).replace(/[\u0591-\u05C7]/g, ''); }   // Hebrew without vowels or accents

  function escapeAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function renderPassage(book, r, pIndex) {
    var html = '';
    var notes = [];
    var titles = [];
    var pendSub = null;   // a section title waiting for its verse (shown in the margin, see .msub)
    var units = [];          // one entry per verse, for the original-language views
    var unit = null;
    var multiChapter = r.c2 > r.c1;
    for (var c = r.c1; c <= r.c2; c++) {
      var ch = book.chapters[c - 1];
      if (!ch) break;
      var lo = c === r.c1 ? r.v1 : 1;
      var hi = (c === r.c2 && r.v2 !== null) ? r.v2 : Infinity;
      if (lo === 1) lo = 0;                       // include psalm titles ("verse 0")
      var blocks = sliceChapter(ch, lo, hi);
      for (var b = 0; b < blocks.length; b++) {
        var bl = blocks[b];
        if (bl.k === 'b') { html += '<div class="stanza"></div>'; if (unit) unit.stanzaAfter = true; continue; }
        if (HEADINGS[bl.k]) {
          // Section titles go under the chapter heading, not inside the text.
          var t = bl.c.join('');
          if (bl.k === 's1' && !bl.cont) pendSub = t;
          if (bl.k === 's1' && titles.indexOf(t) < 0) titles.push(t);
          else if (bl.k === 'qa') html += '<p class="qa">' + t + '</p>';
          continue;
        }
        var inner = '';
        var poetic = !!POETRY[bl.k];
        if (unit && typeof bl.c[0] !== 'number') unit.html += poetic ? '<br>' : ' ';   // continuation line
        for (var k = 0; k < bl.c.length; k++) {
          var it = bl.c[k];
          if (typeof it === 'number') {
            unit = { c: c, v: it, html: '', poetic: poetic, newPara: k === 0 && !POETRY[bl.k] && bl.k !== 'd' };
            units.push(unit);
            if (pendSub) { unit.sub = pendSub; if (!book.sfb || book.heads) inner += msubHtml(pendSub); pendSub = null; }   // no margin titles for the Swedish text: its one heading stays under the chapter title
            if (it === 0) continue;
            if (inner && !/\s$/.test(inner)) inner += ' ';   // space between verses
            if (it === 1 && multiChapter) inner += '<span class="chapter-num"' + (book.he ? ' data-c="' + c + '">' + heNum(c) : '>' + c) + '</span>';
            else inner += '<sup class="verse-num" data-v="' + it + '">' + (book.he && settings.heVerseNums !== 'digits' ? heNum(it) : it) + '</sup>';   // Hebrew text: verses in letters, as Sefaria
          } else if (typeof it === 'string') {
            if (book.he) it = heMarks(it);
            inner += it;
            if (unit) unit.html += it;
          } else if (it && typeof it.f === 'number') {
            var note = ch.n[it.f];
            var id = 'p' + pIndex + '-fn' + notes.length;
            var label = fnLabel(notes.length);
            notes.push({ id: id, label: label, ref: note.r, html: note.h });
            var btnHtml = '<button type="button" class="fn-ref" id="' + id + '-ref" data-fn="' + id +
              '" aria-label="Footnote ' + label + '" aria-expanded="false">' + label + '</button>';
            inner += btnHtml;
            if (unit) unit.html += btnHtml;
          }
        }
        var cls = bl.k;
        var next = blocks[b + 1];
        if (POETRY[bl.k] && (!next || !POETRY[next.k])) cls += ' poetry-end';
        html += '<p class="' + cls + '">' + inner + '</p>';
      }
    }
    var origs = settings.original !== 'off' && !book.he ? origsFor(book.id) : [];
    var orig = origs.length ? origs : null;
    var greek = origs.filter(function (o) { return o.n; })[0];
    var tnotes = [];
    if (orig) {
      // Greek textual notes, numbered in reading order so the k-th marker opens the k-th note
      if (greek) units.forEach(function (u) {
        (greek.n[u.c + ':' + u.v] || []).forEach(function (t) {
          tnotes.push({ id: 'p' + pIndex + '-tn' + tnotes.length, ref: u.c + ':' + u.v, html: t });
        });
      });
      html = renderOriginal(units, orig, multiChapter, tnotes);
    }
    return { html: html, notes: notes, titles: titles, originalOnly: !!orig && settings.original === 'only', textNotes: tnotes, he: !!book.he };
  }

  // A reading in several parts: each part in turn, with its reference between them
  // The Bible text's box: the Hebrew text reads right to left in its own type, whatever the interface
  function scriptureDiv(passage) {
    return passage.he ? '<div class="scripture he-text" dir="rtl" lang="he">' : '<div class="scripture">';
  }
  function renderParts(book, r, pIndex) {
    if (!r.parts) return renderPassage(book, r, pIndex);
    var out = { html: '', notes: [], titles: [], originalOnly: false, textNotes: [] };
    r.parts.forEach(function (part, k) {
      var one = renderPassage(book, part, pIndex + '-' + k);
      if (k) out.html += '<p class="part-ref">' + escapeAttr(displayRef(part)) + '</p>';
      out.html += one.html;
      out.notes = out.notes.concat(one.notes);
      one.titles.forEach(function (t) { if (out.titles.indexOf(t) < 0) out.titles.push(t); });
      out.textNotes = out.textNotes.concat(one.textNotes);
      out.originalOnly = one.originalOnly;
      out.he = one.he;
    });
    return out;
  }

  // ── Word study (STEPBible, CC BY 4.0): tap a Hebrew or Greek word ──
  // Words are split exactly as in tools/build_words.py so the n-th word matches the n-th entry.
  var HEB_WORD = /[א-ת֑-ׇֽֿׁׂׅׄ͏]+/g;
  var GRK_WORD = /[Ͱ-Ͽἀ-῿ʼ’]+/g;
  function wrapWords(html, lang, book, ref) {
    var re = lang === 'he' ? HEB_WORD : GRK_WORD;
    var n = 0, skip = 0;
    return String(html).split(/(<[^>]+>)/).map(function (part) {
      if (part.charAt(0) === '<') {
        if (/^<span class="(?:kt|pe|se|tcm)"/.test(part)) skip++;
        else if (skip && /^<\/span>/.test(part)) skip--;
        return part;
      }
      if (skip) return part;
      return part.replace(re, function (w) {
        return '<span class="w" data-w="' + book + '|' + ref + '|' + (n++) + '">' + w + '</span>';
      });
    }).join('');
  }

  var wordCache = {};
  function loadWords(book) {
    if (!wordCache[book]) wordCache[book] = getJSON('data/words/' + book + '.json').catch(function () { delete wordCache[book]; return {}; });
    return wordCache[book];
  }
  function loadLex(lang) {
    var k = 'lex-' + lang;
    if (!wordCache[k]) wordCache[k] = getJSON('data/words/lex-' + lang + '.json').catch(function () { delete wordCache[k]; return {}; });
    return wordCache[k];
  }

  // Grammar codes → plain words
  var H_STEM = { q: 'Qal', N: 'Niphal', p: 'Piel', P: 'Pual', h: 'Hiphil', H: 'Hophal', t: 'Hithpael', o: 'Polel', O: 'Polal',
    r: 'Hithpolel', m: 'Poel', M: 'Poal', k: 'Palel', K: 'Pulal', Q: 'Qal passive', l: 'Pilpel', L: 'Polpal', f: 'Hithpalpel',
    D: 'Nithpael', j: 'Pealal', i: 'Pilel', u: 'Hothpaal', c: 'Tiphil', v: 'Hishtaphel', w: 'Nithpalel', y: 'Nithpoel', z: 'Hithpoel' };
  var A_STEM = { q: 'Peal', Q: 'Peil', u: 'Hithpeel', p: 'Pael', P: 'Ithpaal', M: 'Hithpaal', a: 'Aphel', h: 'Haphel', s: 'Saphel',
    e: 'Shaphel', H: 'Hophal', i: 'Ithpeel', t: 'Hishtaphel', v: 'Ishtaphel', w: 'Hithaphel', o: 'Polel', z: 'Ithpoel', r: 'Hithpolel',
    f: 'Hithpalpel', b: 'Hephal', c: 'Tiphel', m: 'Poel', l: 'Palpel', L: 'Ithpalpel', O: 'Ithpolel', G: 'Ittaphal' };
  var H_TYPE = { p: 'perfect', q: 'sequential perfect', i: 'imperfect', w: 'sequential imperfect (wayyiqtol)', h: 'cohortative',
    j: 'jussive', v: 'imperative', r: 'participle (active)', s: 'participle (passive)', a: 'infinitive absolute', c: 'infinitive construct' };
  var GEN = { m: 'masculine', f: 'feminine', b: 'both genders', c: 'common' };
  var NUM = { s: 'singular', p: 'plural', d: 'dual' };
  var STATE = { a: 'absolute', c: 'construct', d: 'determined' };
  function pgn(s) {
    var out = [];
    if (/[123]/.test(s[0])) { out.push({ 1: '1st', 2: '2nd', 3: '3rd' }[s[0]] + ' person'); s = s.slice(1); }
    if (GEN[s[0]]) { out.push(GEN[s[0]]); s = s.slice(1); }
    if (NUM[s[0]]) { out.push(NUM[s[0]]); s = s.slice(1); }
    if (STATE[s[0]]) out.push(STATE[s[0]]);
    return out;
  }
  function hebSeg(seg, aram) {
    var t = seg[0], r = seg.slice(1);
    switch (t) {
      case 'V': return ['verb', (aram ? A_STEM : H_STEM)[r[0]] || '', H_TYPE[r[1]] || ''].concat(pgn(r.slice(2))).filter(Boolean).join(', ');
      case 'N': return [{ c: 'noun', g: 'gentilic noun', p: 'proper noun', x: 'noun' }[r[0]] || 'noun'].concat(pgn(r.slice(1))).join(', ');
      case 'A': return [{ a: 'adjective', c: 'number (cardinal)', g: 'gentilic adjective', o: 'number (ordinal)' }[r[0]] || 'adjective'].concat(pgn(r.slice(1))).join(', ');
      case 'P': return [{ d: 'demonstrative pronoun', f: 'indefinite pronoun', i: 'interrogative pronoun', p: 'personal pronoun', r: 'relative pronoun' }[r[0]] || 'pronoun'].concat(pgn(r.slice(1))).join(', ');
      case 'S': return [{ d: 'directional ending', h: 'paragogic he', n: 'paragogic nun', p: 'pronoun suffix' }[r[0]] || 'suffix'].concat(pgn(r.slice(1))).join(', ');
      case 'T': return { a: 'particle of affirmation', d: 'definite article', e: 'particle of exhortation', i: 'interrogative particle',
        j: 'interjection', m: 'demonstrative particle', n: 'negative particle', o: 'object marker', r: 'relative particle' }[r[0]] || 'particle';
      case 'R': return r[0] === 'd' ? 'preposition with article' : 'preposition';
      case 'C': return 'conjunction';
      case 'D': return 'adverb';
      default: return '';
    }
  }
  function hebMorph(code) {
    if (!code) return '';
    var aram = code[0] === 'A';
    var segs = code.slice(1).split('/');
    var parts = segs.map(function (s) { return hebSeg(s, aram); }).filter(Boolean);
    return (aram ? 'Aramaic · ' : '') + parts.join(' + ');
  }
  var G_CASE = { N: 'nominative', G: 'genitive', D: 'dative', A: 'accusative', V: 'vocative' };
  var G_NUM = { S: 'singular', P: 'plural' };
  var G_GEN = { M: 'masculine', F: 'feminine', N: 'neuter' };
  var G_TENSE = { P: 'present', I: 'imperfect', F: 'future', A: 'aorist', R: 'perfect', L: 'pluperfect', '2A': '2nd aorist', '2R': '2nd perfect', '2F': '2nd future', '2L': '2nd pluperfect' };
  var G_VOICE = { A: 'active', M: 'middle', P: 'passive', E: 'middle/passive', D: 'middle deponent', O: 'passive deponent', N: 'middle/passive deponent', Q: 'impersonal active', X: 'no voice' };
  var G_MOOD = { I: 'indicative', S: 'subjunctive', O: 'optative', M: 'imperative', N: 'infinitive', P: 'participle', R: 'imperative participle' };
  var G_POS = { N: 'noun', A: 'adjective', T: 'article', P: 'personal pronoun', R: 'relative pronoun', C: 'reciprocal pronoun',
    D: 'demonstrative pronoun', K: 'correlative pronoun', I: 'interrogative pronoun', X: 'indefinite pronoun', Q: 'correlative/interrogative pronoun',
    F: 'reflexive pronoun', S: 'possessive pronoun' };
  var G_WORD = { CONJ: 'conjunction', PREP: 'preposition', ADV: 'adverb', PRT: 'particle', INJ: 'interjection', HEB: 'Hebrew word', ARAM: 'Aramaic word', COND: 'conditional particle', ARAM_: '' };
  function cng(s) {
    var out = [];
    if (/^[123]/.test(s)) { out.push(s[0] + (s[0] === '1' ? 'st' : s[0] === '2' ? 'nd' : 'rd') + ' person'); s = s.slice(1); }
    if (G_CASE[s[0]]) { out.push(G_CASE[s[0]]); s = s.slice(1); }
    if (G_NUM[s[0]]) { out.push(G_NUM[s[0]]); s = s.slice(1); }
    if (G_GEN[s[0]]) out.push(G_GEN[s[0]]);
    return out;
  }
  // Greek transliteration with the accented vowel underlined: the nth vowel of the Greek word is the nth vowel of its
  // transliteration (eperōtaō: the a of ἐπερωτάω). Returns escaped HTML; left plain if the two do not line up.
  function greekTr(lemma, tr, escFn) {
    var g = String(lemma || '').split(/[,=]/)[0].normalize('NFD'), n = 0, hit = 0, parts, i;
    for (i = 0; i < g.length && !hit; i++) {
      if ('αεηιουωΑΕΗΙΟΥΩ'.indexOf(g[i]) >= 0) n++;
      else if (/[̀́͂]/.test(g[i])) hit = n;
    }
    var count = 0;
    for (i = hit ? i : g.length; i < g.length; i++) if ('αεηιουωΑΕΗΙΟΥΩ'.indexOf(g[i]) >= 0) count++;
    n += count;
    tr = String(tr || '').normalize('NFC');
    if (!hit) return escFn(tr);
    parts = tr.split(/(,\s*)/);
    var V = /[aeiouyāēīōūȳ]/gi;
    for (i = 0; i < parts.length; i += 2) {
      if ((parts[i].match(V) || []).length !== n) continue;
      var k = 0, at = -1;
      parts[i].replace(V, function (m, o) { if (++k === hit) at = o; return m; });
      parts[i] = escFn(parts[i].slice(0, at)) + '<u>' + escFn(parts[i][at]) + '</u>' + escFn(parts[i].slice(at + 1));
      return parts.map(function (x, j) { return j === i ? x : escFn(x); }).join('');
    }
    return escFn(tr);
  }
  function grkMorph(code) {
    if (!code) return '';
    var p = code.split('-');
    var head = p[0];
    if (G_WORD[head.replace(/-.*/, '')]) return G_WORD[head] + (p[1] ? ' (' + p.slice(1).join('-') + ')' : '');
    if (head === 'V') {
      var m = (p[1] || '').match(/^(2?[A-Z])([A-Z])([A-Z])$/);
      var out = ['verb'];
      if (m) out.push(G_TENSE[m[1]] || m[1], G_VOICE[m[2]] || m[2], G_MOOD[m[3]] || m[3]);
      if (p[2]) {
        var q = p[2];
        if (/^[123]/.test(q)) out.push(q[0] + (q[0] === '1' ? 'st' : q[0] === '2' ? 'nd' : 'rd') + ' person', G_NUM[q[1]] || '');
        else out = out.concat(cng(q));
      }
      return out.filter(Boolean).join(', ');
    }
    var pos = G_POS[head] || head.toLowerCase();
    var rest = p.slice(1).join('');
    var extra = /-P$/.test(code) ? ' (proper name)' : '';
    return [pos].concat(cng(rest.replace(/P$/, '').replace(/^([123])/, '$1'))).join(', ') + extra;
  }

  function cleanGloss(g) {
    return escapeAttr(String(g).replace(/\//g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim());
  }

  function showWord(span) {
    var parts = span.getAttribute('data-w').split('|');
    var book = parts[0], ref = parts[1], idx = +parts[2];
    var lang = book && GROUPS[3][2].indexOf(book) >= 0 ? 'grc' : 'he';
    Promise.all([loadWords(book), loadLex(lang)]).then(function (res) {
      var e = (res[0][ref] || [])[idx];
      if (!e) return;
      var lx = res[1][e[0]] || [];
      var morph = lang === 'he' ? hebMorph(e[3]) : grkMorph(e[3]);
      var strongNo = e[0].replace(/^([HG])0*/, '$1');
      pop.innerHTML =
        '<span class="wd-head"><span class="wd-lemma ' + lang + '" lang="' + lang + '"' + (lang === 'he' ? ' dir="rtl"' : '') + '>' + escapeAttr(lx[0] || span.textContent) + '</span>' +
        (lx[1] ? '<span class="wd-tr">' + (lang === 'grc' ? greekTr(lx[0], lx[1], escapeAttr) : escapeAttr(lx[1])) + '</span>' : '') + '</span>' +
        (lx[2] ? '<span class="wd-gloss">' + escapeAttr(lx[2]) + '</span>' : '') +
        '<span class="wd-row"><span class="wd-k">Here</span> ' + cleanGloss(e[1]) + (e[2] ? ' <span class="wd-tr2">(' + escapeAttr(e[2].replace(/\//g, '')) + ')</span>' : '') + '</span>' +
        (morph ? '<span class="wd-row"><span class="wd-k">Form</span> ' + escapeAttr(morph) + '</span>' : '') +
        (lx[3] ? '<span class="wd-def">' + escapeAttr(lx[3]) + '</span>' : '') +
        '<a class="wd-more" href="https://www.stepbible.org/?q=strong=' + e[0] + '" target="_blank" rel="noopener">Strong’s ' + strongNo + ' · STEPBible &rarr;</a>';
      if (popFor) popFor.setAttribute('aria-expanded', 'false');
      document.querySelectorAll('.w.w-on').forEach(function (x) { x.classList.remove('w-on'); });
      span.classList.add('w-on');
      popFor = span;
      pinned = true;
      pop.classList.add('wd-pop');
      placePop(span);
    });
  }
  document.addEventListener('click', function (e) {
    var w = e.target.closest && e.target.closest('.w[data-w]');
    if (w) { showWord(w); }
    var og = e.target.closest && e.target.closest('.lxx-og-btn');
    if (og) {
      settings.showOG = !settings.showOG;
      saveSettings();
      applyLook();
      document.querySelectorAll('.lxx-og-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(settings.showOG));
        b.textContent = b.textContent.replace(/^(Show|Hide)/, settings.showOG ? 'Hide' : 'Show');
      });
    }
  });

  // ── Original languages (Hebrew: MAM via Sefaria; Greek: SBLGNT) ──
  var origCache = {};
  // Hebrew New Testament (Delitzsch) for the Apostles readings
  var NT_IDS = ['MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI',
    'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV'];
  function isNT(id) { return NT_IDS.indexOf(id) >= 0; }
  function loadOrigHe(id) {
    var key = id + ':he';
    if (!origCache[key]) {
      origCache[key] = getJSON('data/orig-hent/' + id + '.json').then(function (d) { origCache[key + 'data'] = d; return d; })
        .catch(function () { delete origCache[key]; return null; });
    }
    return origCache[key];
  }
  // The Bible Society in Israel's 1995 Modern Hebrew New Testament (Bible Brain, HBRHMTN_ET), a second Hebrew NT beside
  // Delitzsch: licensed, so fetched live chapter by chapter (only the chapters being read) through the bible-text function
  var H95 = 'HBRHMTN_ET';
  var origChapters = {};   // book → chapters the page is about to show (set where the readings are loaded)
  function heNT95() { return sfbOk && settings.heNT === 'bs1995'; }
  function loadOrigH95(id) {
    var key = id + ':h95data';
    var d = origCache[key] || (origCache[key] = { id: id, lang: 'he', nt: true, h95: true, v: {}, got: {} });
    var cs = (origChapters[id] || []).filter(function (c) { return !d.got[c]; });
    return Promise.all(cs.map(function (c) {
      d.got[c] = bbGet('/bibles/filesets/' + H95 + '/' + id + '/' + c).then(function (j) {
        (j.data || []).forEach(function (v) { if (v.verse_text) d.v[c + ':' + v.verse_start] = escText(String(v.verse_text).trim()); });
      }, function () { delete d.got[c]; });
      return d.got[c];
    })).then(function () { return d; });
  }
  // Septuagint (Swete) for the Tanakh readings, aligned to BSB verses (data/lxx/, built by tools/build_lxx.py)
  // Notes where the Apostles quote the Septuagint's wording (data/lxx/quotes.json): shown once approved;
  // ?lxxquotes=all previews the drafts
  var LXX_DRAFTS = /[?&]lxxquotes=all\b/.test(location.search);
  var lxxQuotes = null;
  function loadOrigLxx(id) {
    var key = id + ':lxx';
    if (!origCache[key]) {
      if (!lxxQuotes) lxxQuotes = getJSON('data/lxx/quotes.json').then(function (q) { lxxQuotes.data = q.notes || {}; }).catch(function () {});
      origCache[key] = Promise.all([getJSON('data/lxx/' + id + '.json'), lxxQuotes]).then(function (res) {
        var d = res[0];
        d.missSet = {};
        (d.miss || []).forEach(function (k) { d.missSet[k] = 1; });
        d.quotes = (lxxQuotes.data || {})[id] || {};
        origCache[key + 'data'] = d;
        return d;
      }).catch(function () { delete origCache[key]; return null; });
    }
    return origCache[key];
  }
  // Which original texts to show for a book: Hebrew, Greek (Septuagint) or both for the Tanakh;
  // Greek, Hebrew or both for the Apostles
  function origSources(id) {
    if (!isNT(id)) {
      var t = settings.otOrig || 'he';
      return t === 'both' ? ['main', 'lxx'] : t === 'lxx' ? ['lxx'] : ['main'];
    }
    var o = settings.ntOrig || 'grc';
    return o === 'both' ? ['main', 'he'] : o === 'he' ? ['he'] : ['main'];
  }
  function origsFor(id) {
    return origSources(id).map(function (k) {
      return k === 'he' ? origCache[id + (heNT95() ? ':h95data' : ':hedata')] : k === 'lxx' ? origCache[id + ':lxxdata'] : origCache[id + ':data'];
    }).filter(Boolean);
  }
  function loadSource(id, k) { return k === 'he' ? (heNT95() ? loadOrigH95(id) : loadOrigHe(id)) : k === 'lxx' ? loadOrigLxx(id) : loadOrig(id); }
  function loadOrig(id) {
    if (!origCache[id]) {
      origCache[id] = getJSON('data/orig/' + id + '.json').then(function (d) { origCache[id + ':data'] = d; return d; })
        .catch(function () { delete origCache[id]; return null; });
    }
    return origCache[id];
  }
  function origText(orig, key, link) {
    var t = orig.v[key];
    if (!t) return '';
    if (link) t = link(t);
    if (!orig.nt && !orig.lxx) t = wrapWords(t, orig.lang === 'he' ? 'he' : 'grc', orig.id, key);   // no word study data for the Hebrew NT or the Septuagint
    if (orig.lang === 'he' && !settings.cantillation) {
      t = t.replace(/[\u0591-\u05AF\u05BD]/g, '').replace(/\s*\u05C0\s*/g, ' ').replace(/\u2009/g, '');
    }
    return t.replace(/\s{2,}/g, ' ');
  }
  // ── Septuagint display helpers ──
  // Greek under one BSB verse: the Septuagint's own number where it differs, a quiet line where the verse is
  // missing or printed with another verse, and (Daniel) the Old Greek beside Theodotion.
  function lxxUnder(o, key, c) {
    var attrs = ' class="vp-orig grc lxx" lang="grc"';
    var t = o.v[key];
    if (t) {
      var lab = o.r && o.r[key] ? '<span class="lxx-ref" title="Verse number in the Septuagint">' + o.r[key] + '</span> ' : '';
      var out = '<p' + attrs + '>' + lab + t.replace(/\s{2,}/g, ' ') + '</p>';
      var q = o.quotes && o.quotes[key];
      if (q && (q.approved || LXX_DRAFTS)) {
        out += '<p class="lxx-q">' + (q.approved ? '' : '<span class="lxx-draft">Draft</span> ') +
          'The Apostles quote this Greek wording in ' + linkRefs(escapeAttr(q.nt)) + (q.note ? ': ' + q.note : '') + '.</p>';
      }
      if (o.alt) {
        var a = o.alt[key];
        out += '<p class="vp-orig grc lxx lxx-og" lang="grc"><span class="lxx-ref">' + escapeAttr(o.altName || '') + '</span> ' +
          (a ? a : '<span class="lxx-none">— not in this Greek text</span>') + '</p>';
      }
      return out;
    }
    var w = o['with'] && o['with'][key];
    if (w) {
      var wc = w.split(':');
      var where = +wc[0] === c ? 'verse ' + wc[1] : wc[0] + ':' + wc[1];
      var inPlus = lxxBlocks(o, w, false).length || lxxBlocks(o, w, true).length;
      return '<p class="vp-orig lxx-none">' + (inPlus ? '— in the Septuagint this is part of the longer passage after ' + where :
        '— in the Septuagint this is printed with ' + where) + '</p>';
    }
    if (o.missSet && o.missSet[key]) return '<p class="vp-orig lxx-none" title="Swete’s Septuagint follows Codex Vaticanus, which does not have this verse">— not in the Septuagint</p>';
    return '';
  }
  function lxxBlocks(o, key, before) {
    var list = (o.plus && o.plus[key]) || [];
    return list.filter(function (b) { return !!b.before === before; });
  }
  // Septuagint-only passages, folded: "Septuagint only · 23 verses"
  function lxxPlus(o, key, before) {
    return lxxBlocks(o, key, before).map(function (b) {
      var n = b.t.length;
      var body = b.t.map(function (x) {
        return '<span class="lxx-pv"><span class="lxx-ref">' + x[0] + '</span> ' + x[1] + '</span>';
      }).join(' ');
      return '<details class="lxx-plus"><summary><span class="lxx-plus-k">Septuagint only</span> · ' + n + (n === 1 ? ' verse' : ' verses') +
        '<span class="lxx-plus-r">· LXX ' + escapeAttr(b.r) + '</span>' +
        (b.title ? '<span class="lxx-plus-t">' + escapeAttr(b.title) + '</span>' : '') + '</summary>' +
        '<p class="vp-orig grc lxx" lang="grc">' + body + '</p></details>';
    }).join('');
  }
  // Daniel: Theodotion is shown; the Old Greek can be shown under it
  function lxxAltSwitch(o) {
    return '<p class="lxx-alt-note">Greek of Daniel: ' + escapeAttr(o.name || 'Theodotion') +
      '. <button type="button" class="lxx-og-btn" aria-pressed="' + String(!!settings.showOG) + '">' +
      (settings.showOG ? 'Hide' : 'Show') + ' the ' + escapeAttr(o.altName || 'other Greek text') + '</button></p>';
  }

  function renderOriginal(units, origs, multiChapter, tnotes) {
    var markerNo = 0;
    // Opening apparatus marks (⸀ ⸁ ⸂ ⸄) become buttons that open their note; closing marks stay plain
    var linkMarks = function (t) {
      return t.replace(/<span class="tcm">([⸀⸁⸂⸄])<\/span>/g, function (all, mk) {
        var n = tnotes && tnotes[markerNo++];
        if (!n) return all;
        return '<button type="button" class="fn-ref tcm-ref" id="' + n.id + '-ref" data-fn="' + n.id +
          '" aria-label="Greek textual note" aria-expanded="false">' + mk + '</button>';
      });
    };
    var attrsOf = function (o) {
      var lang = o.lang === 'he' ? 'he' : 'grc';
      return ' class="vp-orig ' + lang + (o.nt ? ' he-nt' : '') + '" lang="' + lang + '"' + (lang === 'he' ? ' dir="rtl"' : '');
    };
    var num = function (u) {
      if (u.v === 0) return u.sub ? msubHtml(u.sub) : '';
      if (u.sub) return msubHtml(u.sub) + num(Object.assign({}, u, { sub: null }));
      if (u.v === 1 && multiChapter) return '<span class="chapter-num">' + u.c + '</span>';
      return '<sup class="verse-num" data-v="' + u.v + '">' + u.v + '</sup>';
    };
    var html = '';
    var lxx = origs.filter(function (o) { return o.lxx; })[0];
    if (settings.original === 'under') {
      var ogNote = lxx && lxx.alt ? lxxAltSwitch(lxx) : '';
      units.forEach(function (u, ui) {
        var key = u.c + ':' + u.v;
        if (lxx) html += lxxPlus(lxx, key, true);
        html += '<div class="vp' + (u.v === 0 ? ' vp-title' : '') + '"><p class="vp-en">' + num(u) + u.html + '</p>';
        origs.forEach(function (o) {
          if (o.lxx) { html += lxxUnder(o, key, u.c); return; }
          var t = origText(o, key, o.n ? linkMarks : null);
          if (t) html += '<p' + attrsOf(o) + '>' + t + '</p>';
        });
        html += '</div>';
        if (lxx) html += lxxPlus(lxx, key, false);
      });
      return ogNote + html;
    }
    // Original only: flowing text; poetry one verse per line. With Greek and Hebrew both chosen, one after the other.
    origs.forEach(function (o) {
      var lang = o.lang === 'he' ? 'he' : 'grc', attrs = attrsOf(o), block = '', para = '';
      var flush = function () { if (para) block += '<p' + attrs.replace('vp-orig', 'vp-orig vo-para') + '>' + para + '</p>'; para = ''; };
      units.forEach(function (u) {
        var key = u.c + ':' + u.v;
        if (o.lxx && lxxBlocks(o, key, true).length) { flush(); block += lxxPlus(o, key, true); }
        var t = origText(o, key, o.n ? linkMarks : null);
        if (o.lxx && o.r && o.r[key] && t) t = '<span class="lxx-ref" title="Verse number in the Septuagint">' + o.r[key] + '</span> ' + t;
        if (!t) {
          if (o.lxx && lxxBlocks(o, key, false).length) { flush(); block += lxxPlus(o, key, false); }
          return;
        }
        var n = u.v === 0 ? '' : '<sup class="verse-num" data-v="' + u.v + '">' + u.v + '</sup>';
        if (u.poetic || u.v === 0) {
          flush();
          block += '<p' + attrs.replace('vp-orig', 'vp-orig vo-line') + '>' + n + t + '</p>';
          if (u.stanzaAfter) block += '<div class="stanza"></div>';
          return;
        }
        var breakHere = lang === 'he' && !o.nt ? /class="pe"/.test(para.slice(-40)) : u.newPara;
        if (breakHere) flush();
        para += (para ? ' ' : '') + n + t;
        if (o.lxx && lxxBlocks(o, key, false).length) { flush(); block += lxxPlus(o, key, false); }
      });
      flush();
      if (origs.length > 1) block = '<p class="vo-label">' + (o.lxx ? 'Greek · Septuagint' : o.nt ? 'Hebrew · Delitzsch' : o.lang === 'he' ? 'Hebrew · Masoretic Text' : 'Greek · SBLGNT') + '</p>' + block;
      html += block;
    });
    return '<div class="orig-only">' + html + '</div>';
  }

  function renderTextNotes(list) {
    if (!list || !list.length) return '';
    var last = '';
    return '<details class="apparatus tc-apparatus"><summary class="apparatus-title">Greek Textual Notes <span class="ap-count">(' + list.length + ')</span></summary><p class="tc-run">' +
      list.map(function (n) {
        var label = n.ref !== last ? '<b class="fn-verse">' + n.ref + '</b>' : '<span class="tc-sep">•</span>';
        last = n.ref;
        return '<span class="tc-item" id="' + n.id + '">' + label + '<span class="tc-note" lang="grc">' + n.html + '</span></span>';
      }).join(' ') +
      '</p><p class="tc-key">SBLGNT reading first, then the editions that agree; after ] the other readings. ' +
      'WH Westcott–Hort · Treg Tregelles · NA28 Nestle–Aland 28th ed. · NIV Greek text behind the NIV · RP Robinson–Pierpont (Byzantine) · – omitted · + added. ' +
      'The marks <span class="tcm-key">⸀ ⸂ ⸃</span> in the Greek show where a note applies.</p></details>';
  }

  function renderNotes(notes, refText) {
    if (!notes.length) {
      return '<p class="empty">No translation notes for ' + refText + '.</p>';
    }
    return notes.map(function (n) {
      return '<p id="' + n.id + '"><a class="fn-label" href="#' + n.id + '-ref" title="Back to the text">' +
        n.label + '</a><span class="fn-verse">' + escapeAttr(n.ref.replace(/:0$/, ' title')) + '</span>' + linkRefs(n.html) + '</p>';
    }).join('');
  }

  function toolsBox() {   // one row under the credits: "more" at the start, the tools at the end
    var foot = document.querySelector('.reader-footer'), tools = document.getElementById('day-tools');
    if (foot && !tools) {
      var row = document.createElement('div'); row.className = 'rf-row';
      var more = foot.querySelector('.credits-more'); if (more) row.appendChild(more);
      tools = document.createElement('div'); tools.id = 'day-tools'; tools.className = 'day-tools'; row.appendChild(tools);
      foot.appendChild(row);
    }
    return tools;
  }
  function renderDay(day, books) {
    current = { day: day, books: books };
    // Header
    var refs = day.portions.map(function (p) { return parseRef(p.ref); });
    var dateText = new Date(day.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(/,/g, '');
    // Header shows "30 Tishrei / Monday 12 Oct" (years left out)
    var headDate = new Date(day.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }).replace(/,/g, '');
    var idx = planDays.indexOf(day.date);
    var prevDay = idx > 0 ? planDays[idx - 1] : null;
    var nextDay = idx >= 0 && idx < planDays.length - 1 ? planDays[idx + 1] : null;
    // Title: "14 Oct. / 3 Cheshvan", then the weekday, then the Torah portion
    var dObj = new Date(day.date + 'T12:00:00');
    var MON = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];
    if (KIDS) MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var titleDate = '<span class="nw">' + dObj.getDate() + ' ' + MON[dObj.getMonth()] + '</span>' +
      (day.hebrewDate ? ' / <span class="nw">' + day.hebrewDate.replace(/\s+\d{4}$/, '') + '</span>' : '');
    var isSat = dObj.getDay() === 6;
    var header = '<h2 class="page-date' + (isSat ? ' is-holy' : '') + '" id="page-date">' +
      '<button type="button" class="day-step" data-day="' + (prevDay || '') + '"' + (prevDay ? '' : ' disabled') + ' aria-label="Previous day">&lsaquo;</button>' +
      '<span class="page-date-text">' + titleDate + '</span>' +
      '<button type="button" class="day-step" data-day="' + (nextDay || '') + '"' + (nextDay ? '' : ' disabled') + ' aria-label="Next day">&rsaquo;</button>' +
      '</h2>' +
      '<p class="page-parsha page-weekday' + (isSat ? ' is-holy' : '') + '" id="page-weekday"><span class="wd-name">' +
      (isSat ? 'Shabbat' : dObj.toLocaleDateString('en-GB', { weekday: 'long' })) + '</span>' +
      '<span id="day-events">' + dayEventsHtml(planEvents(day)) + '</span></p>';
    if (day.parsha) {
      // the portion's name opens the table of all the portions with its row marked (Kids: kids/torah-portions.html, without the commentary)
      header += '<p class="page-parsha">Torah Portion: <a class="parsha-name" href="torah-portions.html?d=' + day.date + '"><em>' + day.parsha.name + '</em>' +
        (day.parsha.meaning ? ' (' + day.parsha.meaning + ')' : '') + '</a></p>';
    }
    // The day's readings: section, reference and a check once marked complete
    header += '<ol class="day-plan" aria-label="Today’s readings">' +
      refs.map(function (r, i) {
        var p = day.portions[i];
        // a fast day's synagogue readings stand a little apart from the day's own, and come last (John, Dec 2026)
        var gap = i > 0 && (p.label === 'Synagogue') !== (day.portions[i - 1].label === 'Synagogue');
        return '<li class="dp-item' + (gap ? ' dp-gap' : '') + '" data-n="' + (i + 1) + '">' +
          '<button type="button" class="dp-check" data-read="' + (i + 1) + '" aria-pressed="false" aria-label="Mark ' + p.label + ' complete">' +
          '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>' +
          '<a class="dp-row" href="#' + (i + 1) + '" data-n="' + (i + 1) + '">' +
          '<span class="dp-label">' + p.label + '</span><span class="dp-ref"' + (i === refs.length - 1 ? ' style="grid-row:' + (i + 1) + ';grid-column:3;padding-inline-end:34px"' : '') + '>' + displayRef(r) +
          (p.label === 'Maftir' ? '<button type="button" class="info-btn" data-info="maftir" aria-label="About Maftir" aria-expanded="false"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="0.6" fill="currentColor"/></svg></button>' : '') +
          '</span></a>' +
          (i === refs.length - 1 ? '<button type="button" class="dp-copy" style="grid-row:' + (i + 1) + '" title="Copy the day’s readings" aria-label="Copy all of today’s Scripture readings">' +
            '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
            '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/></svg></button>' : '') + '</li>';
      }).join('') + '</ol>';
    document.getElementById('day-header').innerHTML = header;
    document.getElementById('day-header').setAttribute('data-wd', new Date(day.date + 'T12:00:00').getDay());   // 0 = Sunday: the landscape of the day (sections.js)
    // John's account: copy the text of the day's readings, and the day as an ebook — two quiet pills at the very foot of the
    // page, under the credits (Dec 2026; they were icons beside each reading's heading and beside the last reading)
    var tools = toolsBox();
    if (tools) tools.innerHTML = !KIDS ? COPY_TEXT_BTN + '<span class="dt-sep" aria-hidden="true">&middot;</span>' + EBOOK_BTN() : '';
    var dayAudio = { title: 'Today’s readings', items: [] };
    refs.forEach(function (r, i) {
      dayAudio.items = dayAudio.items.concat(audioItems(r, books[r.book], i + 1, day.portions[i].label + ' · ' + displayRef(r)));
    });
    addListen(day.date, dayAudio);
    document.title = (KIDS ? 'Daily Bread for Kids · ' : 'Daily Bread Online · ') + dateText;

    // Portions
    var total = day.portions.length;
    var html = '';
    day.portions.forEach(function (p, i) {
      var r = refs[i];
      var passage = renderParts(books[r.book], r, i + 1);
      var n = i + 1;
      html += '<section class="portion" id="portion-' + n + '" data-book="' + r.book + '" data-c="' + r.c1 + '" aria-label="' + escapeAttr(p.label) + '">';
      if (i === 0) {
        html += '<div class="today-box" id="today-box" aria-live="polite"></div>';
        html += '<div class="history-box" id="history-box" hidden></div>';
        if (day.intro && day.intro.length) {
          html += '<div class="calendar-intro">' + day.intro.map(function (para) { return '<p>' + linkRefs(para) + '</p>'; }).join('') + '</div>';
        }
        html += '<p class="pray-intro">Take a moment to pray before reading the Scriptures. ' +
          '<button type="button" class="info-btn" data-info="pray" aria-label="Why pray first?" aria-expanded="false"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="0.6" fill="currentColor"/></svg></button></p>' +
          '<details class="apparatus tc-apparatus bless-apparatus" id="blessings-box"' + (settings.blessingsOpen ? ' open' : '') + '>' +
          '<summary class="apparatus-title">Traditional Blessings</summary>' +
          document.getElementById('blessings-template').innerHTML + '</details>';
      }
      html += '<p class="division-label">' + p.label + (p.he ? ' <span class="he">' + noNikud(p.he) + '</span>' : '') + '</p>';
      html += '<h2 class="chapter-head">' + (!KIDS ? '<span class="ch-ref">' + displayRef(r) + '</span>' : displayRef(r)) + '</h2>';   // (the copy-text button is at the foot of the page)
      var sub = p.title || passage.titles.join(' &middot; ');
      if (p.reading && READING_ORDINALS[p.reading]) {      // "… · Fourth reading from the Torah Portion" (the section titles first)
        // … and the portion by name: "Seventh reading from the Torah Portion Vayeshev (He Settled)"
        var pn = day.parsha && day.parsha.name ? ' <a href="torah-portions.html?d=' + day.date + '" class="sr-parsha" data-name="' + escapeAttr(day.parsha.name) + '">' + day.parsha.name +
          (day.parsha.meaning ? ' (<span class="sr-mean">' + day.parsha.meaning + '</span>)' : '') + '</a>' : '';
        sub = (sub ? sub + ' &middot; ' : '') + '<span class="sub-reading"><span class="sr-what">' + READING_ORDINALS[p.reading] + ' reading from the Torah Portion</span>' + pn + '</span>';
      }
      if (sub) html += '<p class="chapter-sub">' + sub + '</p>';
      html += scriptureDiv(passage) + passage.html + '</div>';
      if (p.label === 'Torah' && endsTorahBook(r)) html += CHAZAK;
      if (!passage.originalOnly && !passage.he) {
        html += '<div class="apparatus"><div class="apparatus-title">Translation Notes</div><div class="footnote-list">' +
          renderNotes(passage.notes, displayRef(r)) + '</div></div>';
      }
      html += renderTextNotes(passage.textNotes);
      html += readRow(n, total, p.label);
      html += '</section>';
    });
    document.getElementById('portions').innerHTML = html;
    applyFilters(document.getElementById('portions'));
    applyDivineName(document.getElementById('portions'));
    sfbDecorate();
    goTo(location.hash ? portionFromHash() : firstUnread(day.date, total), false);   // no #n: pick up where the reader left off
    decorateMaps();
    fillToday(day);
    drawProgress();
    if (window.DBPodcast && DBPodcast.refresh) DBPodcast.refresh();
  }

  // The Torah reading that completes a book (four on Shabbat; Deuteronomy on Simchat Torah): the traditional words under
  // its last verse, in the style of "Well done!" (John, 26 Dec 2026). Read from the passage, so it needs no new data each year.
  var TORAH_ENDS = { GEN: [50, 26], EXO: [40, 38], LEV: [27, 34], NUM: [36, 13], DEU: [34, 12] };
  function endsTorahBook(r) {
    var last = r.parts ? r.parts[r.parts.length - 1] : r, end = TORAH_ENDS[r.book];
    return !!end && last.c2 === end[0] && (last.v2 === null || last.v2 >= end[1]);
  }
  var CHAZAK = '<div class="chazak"><p class="dd-title chazak-t">Chazak, Chazak, v\u2019nitchazek</p>' +
    '<p class="dd-text chazak-en">Be strong, and may we be strengthened.</p>' +
    '<p class="dd-text">We have completed a whole book of the Torah! This is the traditional Hebrew blessing.</p></div>';

  // ── Listen to a reading: the public-domain BSB audio (Bob Souer, CC0) played from OpenBible.com ──
  // One mp3 per chapter (BSB_01_Gen_006.mp3). A reading that starts or ends inside a chapter starts and stops at an
  // estimate of where that verse falls, from the share of the chapter's text before it (assets/podcast.js leaves a
  // few seconds' margin). The audio is the stock BSB, so it does not follow the site's emendations or the
  // Messianic filter. On Today the LISTEN row plays the whole day (podcast.js); in the Bible reader a button beside the
  // chapter heading plays the chapter. Classic only (podcast.js, which plays it, is not loaded on Kids).
  var AUDIO_BOOKS = ['GEN','EXO','LEV','NUM','DEU','JOS','JDG','RUT','1SA','2SA','1KI','2KI','1CH','2CH','EZR','NEH',
    'EST','JOB','PSA','PRO','ECC','SNG','ISA','JER','LAM','EZK','DAN','HOS','JOL','AMO','OBA','JON','MIC','NAM','HAB',
    'ZEP','HAG','ZEC','MAL','MAT','MRK','LUK','JHN','ACT','ROM','1CO','2CO','GAL','EPH','PHP','COL','1TH','2TH','1TI',
    '2TI','TIT','PHM','HEB','JAS','1PE','2PE','1JN','2JN','3JN','JUD','REV'];
  var AUDIO_BASE = 'https://openbible.com/audio/souer/';
  var audioSpecs = {};
  function audioUrl(book, c) {
    var i = AUDIO_BOOKS.indexOf(book);
    if (i < 0) return null;
    // OpenBible's names: Gen, Sng, Tts; numbered books keep the letter after the digit capital (1Ki, 2Sa, 1Co, 1Jn)
    var ab = book === 'TIT' ? 'Tts' : /^\d/.test(book) ? book.slice(0, 2) + book.slice(2).toLowerCase()
      : book.charAt(0) + book.slice(1).toLowerCase();
    return AUDIO_BASE + 'BSB_' + (i < 9 ? '0' : '') + (i + 1) + '_' + ab + '_' + ('00' + c).slice(-3) + '.mp3';
  }
  // Characters of read-aloud text before each verse of a chapter (headings and cross-references are not read)
  var SILENT = { s1: 1, s2: 1, r: 1, ms: 1, mr: 1, qa: 1 };
  function verseMarks(bookData, c) {
    var ch = bookData && bookData.chapters && bookData.chapters[c - 1];
    var at = {}, n = 0;
    if (!ch) return null;
    ch.b.forEach(function (blk) {
      if (SILENT[blk.k]) return;
      (blk.c || []).forEach(function (x) {
        if (typeof x === 'number') { if (x > 0 && at[x] === undefined) at[x] = n; }
        else if (typeof x === 'string') n += x.replace(/<[^>]+>/g, '').length;
      });
    });
    return { at: at, total: n };
  }
  // n = which of the day's readings (for the readings list), title = what the player shows
  function audioItems(r, bookData, n, title) {
    var items = [], multi = (r.parts || [r]).some(function (p) { return p.c2 > p.c1; });
    (r.parts || [r]).forEach(function (p) {
      for (var c = p.c1; c <= p.c2; c++) {
        var u = audioUrl(p.book, c);
        if (!u) return;
        var m = verseMarks(bookData, c), fs = 0, fe = 1;
        if (m && m.total) {
          if (c === p.c1 && p.v1 > 1 && m.at[p.v1] !== undefined) fs = m.at[p.v1] / m.total;
          if (c === p.c2 && p.v2 && m.at[p.v2 + 1] !== undefined) fe = m.at[p.v2 + 1] / m.total;
        }
        items.push({ u: u, book: p.book, c: c, fs: fs, fe: fe, n: n || 0, title: title || displayRef(r),
          sub: multi ? (/^Psalm/.test(bookName(p.book)) ? 'Psalm' : 'Chapter') + ' ' + c : '' });
      }
    });
    return items;
  }
  // Swedish interface (Dec 2026): the readings are read aloud from Svenska Folkbibeln 98 instead, from Bible Brain
  // through the bible-text function (only for SFB_READERS while it is being tried). The Old Testament is read
  // (SWESFBO1DA), the New Testament dramatized (SWESFBN2DA, the only New Testament recording); ℗ Stiftelsen Svenska
  // Folkbibeln, music and sound effects ℗ 2018 Hosanna. Bible Brain's links are signed and last a day, so they are asked
  // for when the day is shown. Start and stop points inside a chapter use the same estimate as the BSB audio.
  // The reader chooses the recording in the settings (Ljudbibel, settings.svAudio); it stays whatever text is shown,
  // but going from Folkbibeln 98 to 2015 (or back) changes a Folkbibeln text with it (chooseSvAudio).
  // SFB98 has no plain New Testament reading, so its plain choice uses the dramatized New Testament.
  var SV_AUDIO = {
    sfb98:  { name: 'Folkbibeln 98', short: 'SFB98', text: 'sfb98', O: 'SWESFBO1DA', N: 'SWESFBN2DA', ed: 'Svenska Folkbibeln 98' },
    sfb98d: { name: 'Folkbibeln 98 dramatiserad', short: 'SFB98 dramatiserad', text: 'sfb98', O: 'SWESFBO2DA', N: 'SWESFBN2DA', ed: 'Svenska Folkbibeln 98' },
    sfb15:  { name: 'Folkbibeln 2015', short: 'SFB15', text: 'sfb15', O: 'SWESFVO1DA', N: 'SWESFVN1DA', ed: 'Svenska Folkbibeln 2015' },
    sfb15d: { name: 'Folkbibeln 2015 dramatiserad', short: 'SFB15 dramatiserad', text: 'sfb15', O: 'SWESFVO2DA', N: 'SWESFVN2DA', ed: 'Svenska Folkbibeln 2015' }
  };
  function chooseSvAudio(v) {   // from the Lyssna row (podcast.js) or the settings
    if (!SV_AUDIO[v]) return;
    // Changing edition (98 ↔ 2015) takes the Bible text along when the text is a Folkbibeln too (John, 23 Dec 2026).
    // The 1917, the DBV and other texts stay, and choosing a text never changes the recording.
    var was = SV_AUDIO[svAudioKey()].text, now = SV_AUDIO[v].text;
    var newText = was !== now && settings.version !== now && /^sfb(98|15)$/.test(settings.version) && sweOk(now);
    settings.svAudio = v;
    if (newText) settings.version = now;
    saveSettings();
    if (newText) refreshPanel();
    var sel = document.querySelector('[data-audio-select]');
    if (sel) sel.value = v;
    if (newText && current && current.bible) reloadBible();
    else if (current && current.day) loadDay(current.day.date, true);   // the Lyssna row picks up the new recording
  }
  document.addEventListener('dbs-audio-choice', function (e) { chooseSvAudio(e.detail && e.detail.value); });
  function svAudioKey() { return SV_AUDIO[settings.svAudio] ? settings.svAudio : 'sfb98'; }
  function svAudio() { return uiLang() === 'sv' ? sfbCheck().then(function () { return true; }, function () { return true; }) : Promise.resolve(false); }   // open to everyone (21 Dec 2026)
  function sfbAudio(spec) {
    var got = {}, rec = SV_AUDIO[svAudioKey()];
    return Promise.all(spec.items.map(function (it) {
      var k = it.book + '/' + it.c;
      if (!got[k]) got[k] = bbGet('/bibles/filesets/' + rec[AUDIO_BOOKS.indexOf(it.book) < 39 ? 'O' : 'N'] + '/' + k).then(function (j) {
        var d = j && j.data && j.data[0];
        if (!d || !d.path) throw new Error('no recording');
        return d.path;
      });
      return got[k];
    })).then(function (urls) {
      return { title: spec.title === 'Today’s readings' ? 'Dagens läsningar' : spec.title, name: rec.name, kind: 'Ljudbibel', short: rec.short, only: true,
        choices: Object.keys(SV_AUDIO).map(function (k) { return { v: k, label: SV_AUDIO[k].name }; }), choice: svAudioKey(),
        show: rec.name + ' · ℗ Stiftelsen Svenska Folkbibeln, Hosanna', link: 'https://www.folkbibeln.se', artist: rec.ed,
        items: spec.items.map(function (it, i) { return Object.assign({}, it, { u: urls[i] }); }) };
    });
  }
  // The Bible reader: a play button beside the chapter heading
  function audioButton(key, r, bookData) {
    if (!window.DBPodcast || !DBPodcast.toggleQueue) return '';
    var items = audioItems(r, bookData);
    if (!items.length) return '';
    var name = displayRef(r);
    audioSpecs[key] = { title: name, items: items };
    return ' <button type="button" class="pod-btn ba-btn" data-audio-key="' + key + '" data-audio-name="' + escapeAttr(name) +
      '" aria-pressed="false" aria-label="Listen to ' + escapeAttr(name) + '">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></button>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-audio-key]');
    if (!b || !window.DBPodcast) return;
    e.preventDefault();
    var key = b.getAttribute('data-audio-key');
    if (!audioSpecs[key]) return;
    svAudio().then(function (sv) {
      if (!sv) { DBPodcast.toggleQueue(key, audioSpecs[key]); return; }
      return sfbAudio(audioSpecs[key]).then(function (spec) { DBPodcast.toggleQueue(key, spec); });
    }).catch(function () { /* no Swedish recording for this chapter: nothing plays */ });
  });

  // The Daily Bread for Busy Moms podcast follows the plan: when the day has an episode, a LISTEN row closes the
  // readings list (assets/podcast.js plays it in a player docked at the bottom, so you can read along)
  function addListen(date, dayAudio) {
    if (KIDS || !window.DBPodcast) return;
    svAudio().then(function (sv) {
      if (!sv) return window.DBPodcast.ready;
      if (!dayAudio || !dayAudio.items.length) { dayAudio = null; return; }
      return sfbAudio(dayAudio).then(function (spec) { dayAudio = spec; }, function () { dayAudio = null; });
    }).then(function () {
      if (uiLang() === 'sv' && !dayAudio) return;   // Swedish: only the Swedish recording, never the English podcast
      return window.DBPodcast.ready;
    }).then(function () {
      if (uiLang() === 'sv' && !dayAudio) return;
      if (!current || current.day.date !== date) return;
      var ol = document.querySelector('#day-header .day-plan');
      if (!ol || ol.querySelector('.dp-listen')) return;
      var item = window.DBPodcast.listenItem(date, dayAudio && dayAudio.items.length ? dayAudio : null);
      if (item) { ol.insertAdjacentHTML('beforeend', item); window.DBPodcast.refresh(); }
    });
  }

  // ── Reading progress (kept in this browser; assets/account.js syncs it when signed in) ─
  // dbs-progress = { read: { "2026-10-12": [1, 2, 4], … }, since: "2026-10-20" | null,
  //                  chapters: { "GEN.1": "2026-10-15", … }   (chapters marked read in the Bible reader, with the date),
  //                  archive: { "5786": { read: { date: [[label, ref], …] }, chapters: {…} } } }
  // Each Daily Bread year runs Simchat Torah to Simchat Torah. When a new year begins, the old year's marks move to
  // the archive (shown under "Past years") and the counts start again.
  // Numbers are the day's readings in order (1 = Torah …). "since" is set by "pick up from today", so older
  // unread readings stop counting as catch-up. Older saves ({ done: { date: 1 } }) meant the whole day.
  var PLAN_START = '2026-10-04', PLAN_END = '2027-10-24', PLAN_YEAR = 5787;   // the 5787 Daily Bread year
  var JOURNAL_URL = KIDS ? 'https://arielmedia.shop/products/dailybread2027boys' : uiLang() === 'sv' ? 'https://arielmedia.se' : 'https://arielmedia.shop/collections/dailybread';   // sv: the Swedish webshop
  var plan = {};                                            // date -> [[label, ref], …] as shown (see trackPlan)
  var READING_ORDINALS = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];
  var fullPlan = {};                                        // date -> [[label, ref, optional?], …] from data/days/index.json

  // ── Optional track: the Apostolic Scriptures twice a year ──
  // The journal prints a second Apostolic reading in parentheses. With "Apostolic Scriptures Twice a Year" on, it is a
  // fifth reading, and the day's two Apostolic readings are named Gospels (Matthew–Acts) and Epistles (Romans–Revelation).
  // The optional reading is always last in a day's data, so turning the track on or off never renumbers the other readings.
  // It is *shown* before a fast day's synagogue readings, though (John, Dec 2026): shownOrder gives the order on the page as
  // places in the data, and markNo turns a reading's number on the page into the number its mark is saved under.
  function shownOrder(list) {            // [[label, ref, opt]] → places in list, in the order shown
    var idx = list.map(function (x, i) { return i; });
    var syn = idx.filter(function (i) { return list[i][0] === 'Synagogue'; });
    if (!settings.apostlesTwice) return idx.filter(function (i) { return !list[i][2]; });
    if (!syn.length) return idx;
    var late = idx.filter(function (i) { return list[i][2] && i > syn[0]; });
    var rest = idx.filter(function (i) { return late.indexOf(i) < 0; });
    rest.splice.apply(rest, [rest.indexOf(syn[0]), 0].concat(late));
    return rest;
  }
  function markNo(iso, n) {
    var o = fullPlan[iso] ? shownOrder(fullPlan[iso]) : [];
    return n <= o.length ? o[n - 1] + 1 : n;
  }
  var GOSPEL_BOOKS = { MAT: 1, MRK: 1, LUK: 1, JHN: 1, ACT: 1 };
  var TRACK_HE = { Gospels: 'בְּשׂוֹרוֹת', Epistles: 'אִגְּרוֹת' };
  function trackLabel(ref) { return GOSPEL_BOOKS[String(ref).slice(0, 3)] ? 'Gospels' : 'Epistles'; }
  function trackEntries(list) {          // [[label, ref, opt]] → as shown with the current setting
    var hasExtra = list.some(function (x) { return x[2]; });
    return shownOrder(list).map(function (i) {
      var x = list[i];
      if (settings.apostlesTwice && hasExtra && x[0] === 'Apostles') return [trackLabel(x[1]), x[1], x[2] || 0];
      return x;
    });
  }
  function trackPlan() {
    plan = {};
    Object.keys(fullPlan).forEach(function (d) { plan[d] = trackEntries(fullPlan[d]); });
  }
  function trackDay(day) {               // the same for a day file's portions
    var list = day.portions.map(function (p) { return [p.label, p.ref, p.optional ? 1 : 0]; });
    var shown = trackEntries(list);
    var all = day.portions;
    day.portions = shownOrder(list).map(function (k, i) {
      var p = all[k], lab = shown[i][0];
      return lab === p.label ? p : Object.assign({}, p, { label: lab, he: TRACK_HE[lab] || p.he });
    });
    return day;
  }
  // An optional reading counts (for catch-up and full days) only from the day the track was turned on
  function counts(iso, x) { return !x[2] || (settings.apostlesSince && iso >= settings.apostlesSince); }
  var progress = { read: {}, since: null, done: null, chapters: {}, archive: {}, from: null };   // from: "Catch up from the beginning"
  try {
    var savedProg = JSON.parse(localStorage.getItem(KEY + 'progress') || 'null');
    if (savedProg) progress = { read: savedProg.read || {}, since: savedProg.since || null, done: savedProg.done || null,
      chapters: savedProg.chapters || {}, archive: savedProg.archive || {}, from: savedProg.from || null };
  } catch (e) { /* storage unavailable: progress lasts for this visit only */ }
  function saveProgress() {
    try {
      localStorage.setItem(KEY + 'progress', JSON.stringify({ read: progress.read, since: progress.since,
        chapters: progress.chapters, archive: progress.archive, from: progress.from || null }));
    } catch (e) { /* ignore */ }
    try { window.dispatchEvent(new Event('dbs-progress-saved')); } catch (e) { /* ignore */ }   // assets/account.js syncs it
  }
  // Signed in on another device: assets/account.js has written newer progress from the cloud; show it
  window.addEventListener('dbs-progress-synced', function () {
    try {
      var p = JSON.parse(localStorage.getItem(KEY + 'progress') || 'null');
      if (!p) return;
      progress = { read: p.read || {}, since: p.since || null, done: null, chapters: p.chapters || {}, archive: p.archive || {}, from: p.from || null };
    } catch (e) { return; }
    if (PAGE === 'progress') drawProgressPage(); else drawProgress();
  });
  // Which Daily Bread year a date belongs to: the loaded plan's dates are its year; otherwise a year runs
  // from 23 Tishrei (Simchat Torah outside Israel, when Beresheet begins) to the day before the next.
  function cycleOf(iso) {
    if (iso >= PLAN_START && iso <= PLAN_END) return PLAN_YEAR;
    if (!window.DBHistory) return iso < PLAN_START ? PLAN_YEAR - 1 : PLAN_YEAR + 1;
    var h = DBHistory.hebrewDate(iso);
    return h.m === 'Tishri' && h.d < 23 ? h.y - 1 : h.y;
  }
  function currentCycle() { return cycleOf(todayISO()); }
  // Marks from an earlier year go to the archive (with their passages, so they still count after the plan changes)
  function archiveOldYears() {
    var now = currentCycle(), changed = false;
    function bucket(y) { return (progress.archive[y] = progress.archive[y] || { read: {}, chapters: {} }); }
    Object.keys(progress.read).forEach(function (d) {
      var y = cycleOf(d);
      if (y >= now) return;
      bucket(y).read[d] = progress.read[d].map(function (n) { return fullPlan[d] && fullPlan[d][n - 1] ? fullPlan[d][n - 1].slice(0, 2) : ['', '']; });
      delete progress.read[d]; changed = true;
    });
    Object.keys(progress.chapters).forEach(function (k) {
      var y = cycleOf(progress.chapters[k]);
      if (y >= now) return;
      bucket(y).chapters[k] = progress.chapters[k];
      delete progress.chapters[k]; changed = true;
    });
    if (changed) { if (progress.since && cycleOf(progress.since) < now) progress.since = null; saveProgress(); }
  }
  // A mark's passage as parseRef reads it: 'GEN.1' → 'GEN 1'; a selection 'ISA.27.6-28.13_29.22-23' → 'ISA 27:6-28:13; 29:22-23'
  function markRef(k) {
    var i = k.indexOf('.');
    return k.slice(0, i) + ' ' + k.slice(i + 1).replace(/\./g, ':').replace(/_/g, '; ');
  }
  function setMark(key, on) {   // key: a chapter 'GEN.1' or a selection 'GEN.44.18-47.27', kept (and synced) in the same list
    if (on) progress.chapters[key] = todayISO(); else delete progress.chapters[key];
    saveProgress();
  }
  function migrateProgress() {               // once the plan is known: whole days marked earlier → all their readings
    if (!progress.done) return;
    Object.keys(progress.done).forEach(function (d) {
      if (plan[d] && !progress.read[d]) progress.read[d] = plan[d].map(function (x, i) { return i + 1; });
    });
    progress.done = null;
    saveProgress();
  }
  function dayNumber(iso) {
    return Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(PLAN_START + 'T12:00:00Z')) / 864e5) + 1;
  }
  function isRead(iso, n) { return (progress.read[iso] || []).indexOf(markNo(iso, n)) >= 0; }   // n: the number on the page
  function readCount(iso) { return (progress.read[iso] || []).length; }
  function dayTotal(iso) { return plan[iso] ? plan[iso].filter(function (x) { return counts(iso, x); }).length : 0; }
  function dayComplete(iso) {
    return !!plan[iso] && plan[iso].length > 0 && plan[iso].every(function (x, i) { return !counts(iso, x) || isRead(iso, i + 1); });
  }
  function setRead(iso, n, on) {
    n = markNo(iso, n);
    var list = (progress.read[iso] || []).filter(function (x) { return x !== n; });
    if (on) list.push(n);
    list.sort(function (x, y) { return x - y; });
    if (list.length) progress.read[iso] = list; else delete progress.read[iso];
    saveProgress();
  }
  function totalRead() {
    return Object.keys(progress.read).reduce(function (sum, d) { return sum + progress.read[d].length; }, 0);
  }
  // Tracking starts on the first day with a reading marked (so a new visitor is never told they are behind),
  // or at "pick up from today", whichever is later.
  // Catch-up counts from the first day marked, or from the start of the year after "Catch up from the beginning"
  // (progress.from); "Pick up from today" (progress.since) moves it forward again.
  function trackFrom() {
    var marked = Object.keys(progress.read).sort();
    var start = progress.from && progress.from >= PLAN_START ? (marked[0] && marked[0] < progress.from ? marked[0] : progress.from) : marked[0];
    if (!start) return null;
    return progress.since && progress.since > start ? progress.since : start;
  }
  // Readings not yet marked on planned days from trackFrom() up to yesterday, oldest first.
  function missedReadings() {
    var from = trackFrom(), today = todayISO(), out = [];
    if (!from) return out;
    planDays.forEach(function (d) {
      if (d < from || d >= today || !plan[d]) return;
      plan[d].forEach(function (x, i) { if (counts(d, x) && !isRead(d, i + 1)) out.push({ date: d, n: i + 1, label: x[0], ref: x[1] }); });
    });
    return out;
  }
  function sectionOf(label) {
    if (label === 'Haftarah') return 'Prophets';
    if (label === 'Gospels' || label === 'Epistles') return 'Apostles';
    return ['Torah', 'Prophets', 'Writings', 'Apostles'].indexOf(label) >= 0 ? label : 'Feast readings';
  }
  function longDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  }
  function shortDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  function weekdayDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '');
  }
  function refLabel(ref) {
    var r = parseRef(ref);
    if (!r) return ref;
    var t = displayRef(r), en = bookLabel(r.book);
    // Progress in Swedish: Swedish book names, whatever text is chosen ("Psalm 10" is Swedish too)
    if (PAGE === 'progress' && uiLang() === 'sv' && SV_BOOKS[r.book] && t.indexOf(en) === 0 && !/^Psalm /.test(t)) t = SV_BOOKS[r.book] + t.slice(en.length);
    return t;
  }
  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // At the end of every reading: mark it as read; after the last one, the day's summary and the journal line
  function readRow(n, total, label) {
    return '<div class="done-row" data-n="' + n + '">' +
      '<nav class="nav-bar">' +
        '<button class="nav-btn" data-go="' + (n - 1) + '"' + (n === 1 ? ' disabled' : '') + '>&larr; Previous</button>' +
        '<div class="nav-center">' +
          '<button type="button" class="done-btn" data-read="' + n + '" aria-pressed="false">' + CHECK_SVG +
          '<span class="done-label">Mark ' + label + ' Complete</span></button>' +
          '<span class="nav-indicator">' + n + ' of ' + total + '</span>' +
        '</div>' +
        (n < total
          ? '<button class="nav-btn primary" data-go="' + (n + 1) + '">Next &rarr;</button>'
          : '<a class="nav-btn primary" href="deeper.html' + (current && current.day ? '?d=' + current.day.date : '') + '">Dig deeper &rarr;</a>') +
      '</nav>' +
      '<p class="done-next"></p>' +
      '<div class="day-done" hidden></div>' +
      (!KIDS && label === 'Torah' && current && current.day.parsha ? '<p class="journal-line deeper-line">Go deeper into <em>' + current.day.parsha.name +
        '</em> with the commentary <a href="deeper.html#torah"><em>Messiah in the Torah</em></a> and the weekly ' +
        '<a href="deeper.html#torah">Daily Bread Torah Class</a>.</p>' : '') +
      (n === total ? '<p class="journal-line">Studies find we understand more when we read on paper, and remember more when we write by hand. ' +
        'The printed <a href="' + JOURNAL_URL + '" rel="noopener">Daily Bread' + (KIDS ? ' for Kids' : '') + ' journal</a> follows this plan day by day.</p>' : '') +
      '</div>';
  }

  function drawProgress() {
    if (!current || !current.day) return;
    var date = current.day.date, total = current.day.portions.length, today = todayISO();
    var missed = missedReadings();

    // Header: day number; the full picture is on the Progress page
    var line = document.getElementById('day-progress');
    if (line) {
      var dn = dayNumber(date), last = dayNumber(PLAN_END), bits = [];
      if (dn >= 1 && dn <= last) bits.push('Day ' + dn + ' of ' + last);
      if (missed.length && date === today) {
        bits.push('<a class="link-btn quiet" href="progress.html">' + missed.length + (missed.length === 1 ? ' reading' : ' readings') + ' to catch up</a>');
      }
      line.innerHTML = bits.join(' &middot; ');
    }
    // Header: tick the readings already done
    document.querySelectorAll('.day-plan .dp-item').forEach(function (li) {
      var n = +li.getAttribute('data-n'), done = isRead(date, n);
      li.classList.toggle('is-read', done);
      var btn = li.querySelector('.dp-check'), label = li.querySelector('.dp-label').textContent;
      btn.setAttribute('aria-pressed', String(done));
      btn.setAttribute('aria-label', (done ? 'Unmark ' : 'Mark ') + label + ' complete');
      btn.title = done ? label + ' complete. Tap to undo.' : 'Mark ' + label + ' complete';
    });
    // Buttons under each reading
    document.querySelectorAll('.done-row').forEach(function (row) {
      var n = +row.getAttribute('data-n'), on = isRead(date, n);
      var label = current.day.portions[n - 1].label;
      var btn = row.querySelector('.done-btn');
      btn.setAttribute('aria-pressed', String(on));
      btn.querySelector('.done-label').textContent = on ? label + ' Complete' : 'Mark ' + label + ' Complete';
      btn.title = on ? 'Marked as read. Tap again to undo.' : '';
      var next = row.querySelector('.done-next'), msg = '';
      if (on) {
        var unread = [];
        for (var i = 1; i <= total; i++) if (!isRead(date, i)) unread.push(i);
        var rest = missed.filter(function (x) { return !(x.date === date); });
        if (unread.length) {
          var k = unread.filter(function (x) { return x > n; })[0] || unread[0];
          msg = readCount(date) + ' of ' + total + ' read ' + (date === today ? 'today' : 'for ' + shortDate(date)) + '. <button type="button" class="link-btn" data-go="' + k + '">Next: ' +
            current.day.portions[k - 1].label + ' &rarr;</button>';
        } else if (rest.length) {
          msg = 'All ' + total + ' read for ' + shortDate(date) + '. Next to catch up: <button type="button" class="link-btn" data-day="' +
            rest[0].date + '" data-n="' + rest[0].n + '">' + refLabel(rest[0].ref) + ' (' + shortDate(rest[0].date) + ') &rarr;</button>';
        } else if (date < today && planDays.indexOf(today) >= 0) {
          msg = 'All caught up. <button type="button" class="link-btn" data-day="' + today + '">Go to today &rarr;</button>';
        } else {
          msg = '';      // the day is complete: the "Well done" box below says so
        }
      }
      next.innerHTML = msg;
    });
    drawDayDone(date, total);
  }

  // ── Day complete: a short "well done" and a way to dig deeper ──
  // The word study picks (one Hebrew word from the Torah, one Greek word from the Apostles) are chosen for each day
  // by tools/build_word_picks.py → data/word-picks.json (Kids: data/kids/word-picks.json).
  var picksP = null;
  function wordPicks() {
    return picksP || (picksP = getJSON((KIDS ? 'data/kids/' : 'data/') + 'word-picks.json').catch(function () { picksP = null; return {}; }));
  }
  var commP = null;
  function commentary() {   // data/commentary.json: one section of Messiah in the Torah for some Torah portions (Classic only)
    if (KIDS) return Promise.resolve({});
    return commP || (commP = getJSON('data/commentary.json').then(function (j) { return j.portions || {}; }).catch(function () { commP = null; return {}; }));
  }
  function drawDayDone(date, total) {
    var boxes = document.querySelectorAll('.day-done');
    var done = dayComplete(date);
    boxes.forEach(function (box) {
      if (!done) { box.hidden = true; box.innerHTML = ''; box.removeAttribute('data-for'); return; }
      if (box.getAttribute('data-for') === date) { box.hidden = false; return; }
      var when = date === todayISO() ? 'today' : 'this day';
      // One title and one quiet line (the line above it, "All 4 read…", is left empty when the day is complete)
      box.innerHTML = '<p class="dd-title">' + (KIDS ? 'Great job!' : 'Well done!') + '</p>' +
        '<p class="dd-text">All ' + (total || current.day.portions.length) + ' readings complete ' + (when === 'today' ? 'today' : 'for ' + shortDate(date)) +
        ' &middot; <a class="dd-progress" href="progress.html">Review your progress</a> &middot; ' +
        // the journal line, folded in here once the day is done (the "Dig deeper" button above leads on; Dec 2026);
        // in its own span so each phrase is still its own text for the translations (i18n.js)
        '<span class="dd-journal">Studies find we understand more when we read on paper, and remember more when we write by hand. ' +
        'The printed <a href="' + JOURNAL_URL + '" rel="noopener">Daily Bread' + (KIDS ? ' for Kids' : '') + ' journal</a> follows this plan day by day.</span></p>';
      box.setAttribute('data-for', date);
      box.hidden = false;
    });
  }

  // ── Progress page (progress.html) ──
  function drawProgressPage() {
    var box = document.getElementById('progress-page');
    if (!box) return;
    var from = trackFrom(), today = todayISO();
    var dn = Math.min(Math.max(dayNumber(today), 0), dayNumber(PLAN_END)), last = dayNumber(PLAN_END);
    var html = '<p class="pg-year">' + PLAN_YEAR + ' &middot; Day ' + dn + ' of ' + last + '</p>' +
      '<div class="pg-yearbar" title="' + Math.round(100 * dn / last) + '% of the year"><span style="width:' + (100 * dn / last).toFixed(1) + '%"></span></div>';
    if (!bibleSize) {     // book sizes not loaded yet: draw again when they are
      getJSON('data/bible-size.json').then(function (d) { bibleSize = d; drawProgressPage(); }).catch(function () { bibleSize = {}; drawProgressPage(); });
      box.innerHTML = html + '<p class="status">Loading…</p>';
      return;
    }
    if (!from) {
      var other = Object.keys(progress.chapters).length || Object.keys(progress.archive).length;
      box.innerHTML = html + '<div class="pg-empty"><p>Your progress will appear here.</p>' +
        '<p>At the end of each reading, tap <em>Mark Torah Complete</em>, <em>Mark ' + (KIDS ? 'Gospels' : 'Prophets') + ' Complete</em> and so on. ' +
        'This page then shows what you have read, section by section, and anything left to catch up. ' +
        '<a href="' + (KIDS ? '../' : '') + 'guide.html#progress">See how it works</a>.</p>' +
        '<p><a class="pg-btn" href="./">Go to today’s reading</a></p></div>' + (other ? bibleProgressHtml() : '') + privacyNote();
      return;
    }
    var days = planDays.filter(function (d) { return d >= from && d <= today && plan[d]; });
    var missed = missedReadings();
    html += '<div class="pg-stats">' +
      '<div><b>' + totalRead() + '</b><span>readings complete</span></div>' +
      '<div><b>' + days.filter(dayComplete).length + '</b><span>' + (days.filter(dayComplete).length === 1 ? 'full day' : 'full days') + '</span></div>' +
      '<div><b>' + missed.length + '</b><span>to catch up</span></div></div>';


    html += '<h2 class="pg-h">To catch up</h2>';
    if (missed.length) {
      // grouped by day, oldest first; a long list is cut short with "Show all"
      var byDay = [], at = {};
      missed.forEach(function (m) {
        if (!(m.date in at)) { at[m.date] = byDay.length; byDay.push({ date: m.date, items: [] }); }
        byDay[at[m.date]].items.push(m);
      });
      var CAP = 12, showAll = box.getAttribute('data-all') === '1';
      html += '<ul class="pr-missed pr-missed-days">' + byDay.map(function (g, gi) {
        return '<li' + (!showAll && gi >= CAP ? ' hidden' : '') + '><span class="pr-m-date">' + weekdayDate(g.date) + '</span>' +
          '<span class="pr-m-reads">' + g.items.map(function (m, k) {
            return '<span class="pr-m-one">' + '<a class="link-btn" href="./?d=' + m.date + '#' + m.n +
              '" title="' + escapeAttr(m.label) + '">' + refLabel(m.ref) + '</a></span>';
          }).join('') + '</span>' +
          '<button type="button" class="pr-m-tick" data-mark-day="' + g.date + '" title="Mark all of ' + escapeAttr(weekdayDate(g.date)) + ' as read" aria-label="Mark all of ' +
          escapeAttr(weekdayDate(g.date)) + ' as read">' + CHECK_SVG + '</button></li>';
      }).join('') + '</ul>' +
        (!showAll && byDay.length > CAP ? '<p class="pr-more"><button type="button" class="link-btn" id="missed-all">Show all ' + byDay.length + ' days</button></p>' : '') +
        '<p class="pr-skip"><button type="button" class="link-btn" id="skip-missed">Pick up from today</button>' +
        ' <span>Older readings will no longer count as missed.</span></p>';
    } else {
      html += '<p class="pg-note">All caught up.</p>';
    }
    // Go back to the first day of the study year
    if (from > PLAN_START && today > PLAN_START) {
      var extra = 0;
      planDays.forEach(function (d) {
        if (d < PLAN_START || d >= from || d >= today || !plan[d]) return;
        plan[d].forEach(function (x, i) { if (counts(d, x) && !isRead(d, i + 1)) extra++; });
      });
      html += '<p class="pr-skip pr-from"><button type="button" class="link-btn" id="catch-up-all">Catch up from the beginning</button>' +
        ' <span>· Count every reading since the study year began on ' + longDate(PLAN_START) + (extra ? ' (' + extra + ' more to catch up)' : '') + '.</span></p>';
    }

    // Day by day: four rows showing, the rest faded behind "more", as in the footer (stays open while the page redraws)
    var daysOpen = box.getAttribute('data-days-open') === '1';
    html += '<h2 class="pg-h">Day by day</h2><ol class="pr-days pr-days-fold' + (daysOpen ? ' is-open' : '') + '">' + days.slice().reverse().map(function (d) {
      return '<li><a class="pr-day" href="./?d=' + d + '"><span class="pr-d-date">' + weekdayDate(d) + '</span><span class="pr-dots">' +
        plan[d].map(function (x, i) {
          if (!counts(d, x) && !isRead(d, i + 1)) return '';   // optional reading before the track was turned on
          var cls = isRead(d, i + 1) ? 'on' : (d < today ? 'miss' : '');
          return '<span class="pr-dot ' + cls + '" title="' + escapeAttr(x[0] + ': ' + refLabel(x[1])) + '"></span>';
        }).join('') + '</span></a></li>';
    }).join('') + '</ol><button type="button" class="src-more pr-days-more" aria-expanded="' + daysOpen + '">' + (daysOpen ? 'less' : 'more') + '</button>';
    html += bibleProgressHtml();
    box.innerHTML = html + privacyNote(true);
    var fold = box.querySelector('.pr-days-fold');
    if (fold && !daysOpen) requestAnimationFrame(function () {   // no "more" when four rows hold every day
      var short = fold.scrollHeight <= fold.clientHeight + 2;
      fold.classList.toggle('is-short', short);
      fold.nextElementSibling.hidden = short;
    });
  }
  // ── How much of the Bible has been read ─────────────────────
  // Every reading marked complete counts its verses (each passage once, however often it is read).
  // Sizes come from data/bible-size.json: [verses, words] per chapter, so books and sections are
  // weighed by the real length of their text.
  var bibleSize = null;
  // The passages a year's marks cover: [[label, ref], …] from completed readings plus whole chapters from the reader
  function yearRefs(y) {
    var out = [];
    if (y === undefined || y === currentCycle()) {
      Object.keys(progress.read).forEach(function (d) {
        (progress.read[d] || []).forEach(function (n) { var x = fullPlan[d] && fullPlan[d][n - 1]; if (x) out.push(x[1]); });
      });
      Object.keys(progress.chapters).forEach(function (k) { out.push(markRef(k)); });
    } else {
      var a = progress.archive[y] || { read: {}, chapters: {} };
      Object.keys(a.read).forEach(function (d) { a.read[d].forEach(function (x) { if (x[1]) out.push(x[1]); }); });
      Object.keys(a.chapters).forEach(function (k) { out.push(markRef(k)); });
    }
    return out;
  }
  function readVerses(refs, lastVerse) {   // → { GEN: { 1: { 1: true, … } } }; lastVerse(book, c) gives a chapter's verse count
    var out = {};
    refs.forEach(function (ref) {
      var whole;
      try { whole = parseRef(ref); } catch (e) { return; }
      (whole.parts || [whole]).forEach(function (r) {
        for (var c = r.c1; c <= r.c2; c++) {
          var last = lastVerse(r.book, c);
          if (!last) continue;
          var from = c === r.c1 ? r.v1 : 1;
          var to = c === r.c2 && r.v2 ? Math.min(r.v2, last) : last;
          var ch = ((out[r.book] = out[r.book] || {})[c] = out[r.book][c] || {});
          for (var v = from; v <= to; v++) ch[v] = true;
        }
      });
    });
    return out;
  }
  function sizeLast(book, c) { var s = bibleSize[book]; return s && s[c - 1] ? s[c - 1][0] : 0; }
  // Daily Bread for Kids reads 10 books in the year: the Torah, and the Gospels with Acts
  var KIDS_GROUPS = [
    ['Torah', 'תּוֹרָה', ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'], 0],
    ['Gospels & Acts', 'בְּשׂוֹרוֹת', ['MAT', 'MRK', 'LUK', 'JHN', 'ACT'], 3]
  ];
  var WHOLE = KIDS ? 'of the 10 books' : 'of the Bible';   // the circle's centre label
  function bibleTally(y, groups) {
    var read = readVerses(yearRefs(y), sizeLast), maxWords = 0;
    var sections = (groups || (KIDS ? KIDS_GROUPS : GROUPS)).map(function (g, gi) {
      var sec = { name: g[0], he: g[1].replace(/[֑-ׇ]/g, ''), n: g[3] === undefined ? gi : g[3], words: 0, wordsRead: 0, verses: 0, versesRead: 0, books: [] };
      g[2].forEach(function (id) {
        var size = bibleSize[id] || [];
        var book = { id: id, words: 0, wordsRead: 0, verses: 0, versesRead: 0, chapters: size.length, runs: [] };
        size.forEach(function (cs, ci) {
          var got = (read[id] || {})[ci + 1] || {}, per = cs[1] / Math.max(cs[0], 1);
          for (var v = 1; v <= cs[0]; v++) {
            if (got[v]) {
              book.versesRead++; book.wordsRead += per;
              // runs of read text, in words from the start of the book (for the circle)
              var at = book.words + per * (v - 1), run = book.runs[book.runs.length - 1];
              if (run && Math.abs(run[1] - at) < 0.01) run[1] = at + per; else book.runs.push([at, at + per]);
            }
          }
          book.words += cs[1]; book.verses += cs[0];
        });
        maxWords = Math.max(maxWords, book.words);
        sec.books.push(book);
        ['words', 'wordsRead', 'verses', 'versesRead'].forEach(function (k) { sec[k] += book[k]; });
      });
      return sec;
    });
    var all = { words: 0, wordsRead: 0, verses: 0, versesRead: 0 };
    sections.forEach(function (sec) { ['words', 'wordsRead', 'verses', 'versesRead'].forEach(function (k) { all[k] += sec[k]; }); });
    return { sections: sections, all: all, maxWords: maxWords };
  }
  function pctText(part, whole) {
    if (!whole || !part) return '0%';
    var p = 100 * part / whole;
    return p < 1 ? '&lt;1%' : p > 99 && p < 100 ? '99%' : Math.round(p) + '%';
  }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }

  // The whole Bible as a circle: four arcs (Torah, Prophets, Writings, Apostles) sized by the length
  // of their text, pale where unread and full colour where read.
  function bibleRingSvg(t) {
    var R = 96, W = 20, GAP = 2.4, C = 120, total = 360 - GAP * t.sections.length;
    function pt(a, r) { a = (a - 90) * Math.PI / 180; return (C + r * Math.cos(a)).toFixed(2) + ' ' + (C + r * Math.sin(a)).toFixed(2); }
    function arc(a0, a1, r) {
      if (a1 - a0 < 0.05) a1 = a0 + 0.05;
      return 'M' + pt(a0, r) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + pt(a1, r);
    }
    var svg = '', hits = '', a = GAP / 2;
    t.sections.forEach(function (sec) {
      var span = total * sec.words / t.all.words, a0 = a;
      svg += '<path class="bb-track bb-s' + sec.n + '" d="' + arc(a0, a0 + span, R) + '"/>';
      var at = a0;
      sec.books.forEach(function (b) {
        var bspan = span * b.words / sec.words;
        b.runs.forEach(function (run) {
          svg += '<path class="bb-read bb-s' + sec.n + '" d="' + arc(at + bspan * run[0] / b.words, at + bspan * run[1] / b.words, R) + '"/>';
        });
        hits += '<path class="bb-hit" data-label="' + escapeAttr(pgLabel(b.id)) + '" data-pct="' + pctText(b.wordsRead, b.words) +
          '" data-sub="' + num(b.versesRead) + ' of ' + num(b.verses) + ' verses" d="' + arc(at, at + bspan, R) + '"><title>' +
          escapeAttr(pgLabel(b.id)) + ' · ' + pctText(b.wordsRead, b.words).replace('&lt;', '<') + '</title></path>';
        at += bspan;
      });
      a += span + GAP;
    });
    var mid = '<text class="bb-c-pct" x="120" y="118" text-anchor="middle">' + pctText(t.all.wordsRead, t.all.words) + '</text>' +
      '<text class="bb-c-lbl" x="120" y="140" text-anchor="middle">' + WHOLE + '</text>' +
      '<text class="bb-c-sub" x="120" y="158" text-anchor="middle">' + num(t.all.versesRead) + ' of ' + num(t.all.verses) + ' verses</text>';
    return '<svg class="bb-ring" viewBox="0 0 240 240" role="img" aria-label="' +
      escapeAttr(pctText(t.all.wordsRead, t.all.words).replace('&lt;', 'under ') + ' ' + WHOLE + ' read') + '">' +
      '<g fill="none" stroke-width="' + W + '">' + svg + '</g><g class="bb-hits" fill="none" stroke-width="' + (W + 14) + '">' + hits + '</g>' +
      '<g class="bb-centre" data-pct="' + pctText(t.all.wordsRead, t.all.words) + '" data-sub="' + num(t.all.versesRead) + ' of ' + num(t.all.verses) + ' verses">' + mid + '</g></svg>';
  }
  // On the Progress page the book names follow the interface: Swedish names in Swedish, whatever text is chosen
  function pgLabel(id) { return uiLang() === 'sv' && SV_BOOKS[id] ? SV_BOOKS[id] : bookLabel(id); }
  function bibleProgressHtml() {
    var t = bibleTally(), max = t.maxWords;
    var html = (KIDS
      ? '<h2 class="pg-h">Your 10 Books <span>' + PLAN_YEAR + ' &middot; by length of text</span></h2>' +
        '<p class="pg-blurb">This year you read 10 books: the five books of the Torah, and the four Gospels with Acts. ' +
        'Every reading you mark complete fills in its verses here, so you can watch the circle fill up as the year goes by. ' +
        'Touch a part of the circle to see that book.</p>'
      : '<h2 class="pg-h">Your Bible <span>' + PLAN_YEAR + ' &middot; by length of text</span></h2>' +
        '<p class="pg-blurb">Every reading you mark complete, and every chapter you mark read in the Bible reader, fills in its verses here. ' +
        'The circle is the whole Bible, each part drawn to the length of its text, so you can watch the Scriptures fill in as the year goes by. ' +
        'Touch a part of the circle to see that book.</p>') +
      '<div class="bb-wrap">' + bibleRingSvg(t) + '<div class="bb-secs">' +
      t.sections.map(function (sec) {
        return '<div class="bb-sec bb-s' + sec.n + '"><span class="bb-key"></span><span class="bb-name">' + sec.name + '</span>' +
          '<span class="bb-pct">' + pctText(sec.wordsRead, sec.words) + '</span>' +
          '<span class="bb-bar"><span style="width:' + (100 * sec.wordsRead / sec.words).toFixed(2) + '%"></span></span>' +
          '<span class="bb-sub">' + num(sec.versesRead) + ' of ' + num(sec.verses) + ' verses &middot; ' + sec.books.length + ' books</span></div>';
      }).join('') + '</div></div>';
    // Each book as a bar as long as the book itself (the longest book fills the line); folded away until opened
    var started = 0;
    t.sections.forEach(function (sec) { sec.books.forEach(function (b) { if (b.versesRead) started++; }); });
    html += shelvesHtml();   // On the shelf, then By book
    html += '<h2 class="pg-h">By book</h2>' +
      '<p class="pg-blurb">' + (KIDS ? 'From Mark, the shortest, to Genesis, the longest, each bar is drawn to the length of its book ' :
        'From Obadiah’s single chapter to the hundred and fifty Psalms, each bar is drawn to the length of its book ') +
      'and fills in as you read.</p>' +
      '<details class="bb-all"' + (bbOpen || KIDS ? ' open' : '') + '><summary><span class="bb-all-open">Show all ' + (KIDS ? '10' : '66') + ' books</span>' +
      '<span class="bb-all-close">Hide the books</span><span class="bb-all-n">' + started + ' started</span></summary><div class="bb-books">' +
      t.sections.map(function (sec) {
        return '<div class="bb-group bb-s' + sec.n + '"><p class="bb-ghead"><span class="bb-name">' + sec.name +
          ' <span class="he">' + sec.he + '</span></span><span class="bb-pct">' + pctText(sec.wordsRead, sec.words) + '</span></p>' +
          sec.books.map(function (b) {
            var len = 100 * b.words / max, done = b.words ? 100 * b.wordsRead / b.words : 0;
            return '<div class="bb-book" title="' + escapeAttr(pgLabel(b.id) + ': ' + b.chapters + ' chapters, ' + num(b.verses) + ' verses') + '">' +
              '<span class="bb-bname">' + escapeAttr(pgLabel(b.id)) + '</span>' +
              '<span class="bb-lane"><span class="bb-bbar" style="width:' + len.toFixed(2) + '%"><span style="width:' + done.toFixed(2) + '%"></span></span></span>' +
              '<span class="bb-bpct' + (b.wordsRead ? '' : ' is-zero') + '">' + pctText(b.wordsRead, b.words) + '</span></div>';
          }).join('') + '</div>';
      }).join('') + (KIDS ? kidsExtraHtml() : '') + '</div></details>';
    // Earlier Daily Bread years, kept when a new year begins
    var past = Object.keys(progress.archive).sort().reverse();
    if (past.length) {
      html += '<h2 class="pg-h">Past years</h2><ul class="bb-past">' + past.map(function (y) {
        var a = progress.archive[y], pt = bibleTally(+y);
        var chs = Object.keys(a.chapters).filter(function (k) { return /^\w+\.\d+$/.test(k); }).length, sels = Object.keys(a.chapters).length - chs;
        var n = Object.keys(a.read).reduce(function (sum, d) { return sum + a.read[d].length; }, 0);
        return '<li><span class="bb-past-y">' + y + '</span><span>' + pctText(pt.all.wordsRead, pt.all.words) + ' ' + WHOLE + '</span>' +
          '<span class="bb-past-n">' + [n ? num(n) + (n === 1 ? ' reading' : ' readings') : '',
            chs ? num(chs) + (chs === 1 ? ' chapter' : ' chapters') : '', sels ? num(sels) + (sels === 1 ? ' passage' : ' passages') : '']
            .filter(Boolean).join(' &middot; ') + '</span></li>';
      }).join('') + '</ul>';
    }
    return html;
  }
  // Daily Bread for Kids: the passages read on Shabbat and holidays from books outside the 10 (Haftarah, Apostles).
  // One row per book the plan visits; the bar is as long as the verses planned in that book and fills as they are read.
  function kidsExtraHtml() {
    var ten = {};
    KIDS_GROUPS.forEach(function (g) { g[2].forEach(function (id) { ten[id] = 1; }); });
    var planned = [];
    Object.keys(fullPlan).forEach(function (d) { (fullPlan[d] || []).forEach(function (x) { planned.push(x[1]); }); });
    var want = readVerses(planned, sizeLast), got = readVerses(yearRefs(), sizeLast), rows = [], max = 0;
    GROUPS.forEach(function (g) {
      g[2].forEach(function (id) {
        if (ten[id] || !want[id]) return;
        var n = 0, r = 0;
        Object.keys(want[id]).forEach(function (c) {
          Object.keys(want[id][c]).forEach(function (v) { n++; if (got[id] && got[id][c] && got[id][c][v]) r++; });
        });
        if (!r) return;                                   // a book joins the list once its first passage is read
        max = Math.max(max, n);
        rows.push({ id: id, n: n, r: r });
      });
    });
    if (!rows.length) return '';
    var all = rows.reduce(function (a, b) { return a + b.n; }, 0), allRead = rows.reduce(function (a, b) { return a + b.r; }, 0);
    return '<div class="bb-group bb-s1 bb-extra"><p class="bb-ghead"><span class="bb-name">Shabbat &amp; holiday readings</span>' +
      '<span class="bb-pct">' + pctText(allRead, all) + '</span></p>' +
      '<p class="bb-extra-note">Passages from other books, read on Shabbat and holidays. Each bar shows the verses this year’s plan reads in that book.</p>' +
      rows.map(function (b) {
        return '<div class="bb-book" title="' + escapeAttr(pgLabel(b.id) + ': ' + b.n + (b.n === 1 ? ' verse' : ' verses') + ' in this year’s plan') + '">' +
          '<span class="bb-bname">' + escapeAttr(pgLabel(b.id)) + '</span>' +
          '<span class="bb-lane"><span class="bb-bbar" style="width:' + Math.max(3, 100 * b.n / max).toFixed(2) + '%"><span style="width:' +
          (100 * b.r / b.n).toFixed(2) + '%"></span></span></span>' +
          '<span class="bb-bpct' + (b.r ? '' : ' is-zero') + '">' + b.r + '/' + b.n + '</span></div>';
      }).join('') + '</div>';
  }

  // ── The Bible on four shelves ───────────────────────────────
  // Every book as a spine, as thick as its text is long, in its traditional group; the spine fills from the
  // bottom as it is read, and a tap opens the book in the reader. Samuel, Kings and Chronicles are one volume each.
  var SHELVES = [
    [0, [['', ['GEN', 'EXO', 'LEV', 'NUM', 'DEU']]], 'DEU'],
    [1, [['Former Prophets', ['JOS', 'JDG', '1SA+2SA', '1KI+2KI']], ['Latter Prophets', ['ISA', 'JER', 'EZK']],
         ['The Twelve', ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL']]], 'MAL'],
    [2, [['', ['PSA', 'PRO', 'JOB']], ['Five Megillot', ['SNG', 'RUT', 'LAM', 'ECC', 'EST']], ['', ['DAN', 'EZR', 'NEH', '1CH+2CH']]], '1CH+2CH'],
    [3, [['Gospels', ['MAT', 'MRK', 'LUK', 'JHN']], ['', ['ACT']], ['General Letters', ['JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD']],
         ['Paul’s Letters', ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM']], ['', ['HEB']], ['', ['REV']]], 'HEB']
  ];
  function shelvesHtml() {
    var t = bibleTally(undefined, GROUPS), byId = {};
    t.sections.forEach(function (sec) { sec.books.forEach(function (b) { byId[b.id] = b; }); });
    var tenIds = {};
    KIDS_GROUPS.forEach(function (g) { g[2].forEach(function (id) { tenIds[id] = 1; }); });
    var W = 740, PAD = 4, GAP = 2, BUNDLE_GAP = 13, BASE_H = 128, SHELF_GAP = 96, LEAN = 11, MIN_W = 13, MAX_W = 38;
    var HEIGHTS = [0, -10, -4, -16, -7, 0, -12, -3, -9, -14, -5], rad = LEAN * Math.PI / 180;
    var vols = {}, maxWords = 0;
    SHELVES.forEach(function (sh) { sh[1].forEach(function (bd) { bd[1].forEach(function (key) {
      var ids = key.split('+'), v = { key: key, ids: ids, words: 0, wordsRead: 0 };
      ids.forEach(function (id) { var b = byId[id] || {}; v.words += b.words || 0; v.wordsRead += b.wordsRead || 0; });
      v.name = ids.length > 1 ? pgLabel(ids[0]).replace(/^1 /, '') + ' 1 & 2' : pgLabel(ids[0]);   // "Samuel 1 & 2"
      if (uiLang() === 'sv' && SV_SPINE[key]) v.name = SV_SPINE[key];   // shorter Swedish names on the spines
      maxWords = Math.max(maxWords, v.words);
      vols[key] = v;
    }); }); });
    function width(words) { return MIN_W + (MAX_W - MIN_W) * Math.sqrt(words / maxWords); }
    var out = '', y = 46;
    SHELVES.forEach(function (sh, si) {
      var g = GROUPS[sh[0]];
      var gname = uiLang() === 'sv' ? ({ Torah: 'Torah', Prophets: 'Profeterna', Writings: 'Skrifterna', Apostles: 'Apostlarna' }[g[0]] || g[0]) : g[0];
      out += '<text class="bs-label" x="' + PAD + '" y="' + (y - 16) + '">' + gname.toUpperCase() + '</text>' +
        '<text class="bs-he" x="' + (PAD + gname.length * 15.4 + 12) + '" y="' + (y - 15) + '">' + noNikud(g[1]) + '</text>';   // no count: the books are counted in different ways
      var base = y + BASE_H, x = PAD + 2, prevH = BASE_H, i = 0, spans = [];
      sh[1].forEach(function (bd, bi) {
        bd[1].forEach(function (key, k) {
          var v = vols[key], leans = key === sh[2], w = width(v.words), h = BASE_H + HEIGHTS[(i + si * 3) % HEIGHTS.length] - 4, px = x;
          if (k === 0 && bi > 0 && !leans) x += BUNDLE_GAP;
          if (k === 0) spans.push({ name: bd[0], x0: x, single: bd[1].length === 1 });
          var share = v.words ? v.wordsRead / v.words : 0, done = share >= 0.995;
          // Kids: the 10 books stand in full colour (the read part deepens); every other book stays grey, without progress
          var ten = KIDS && v.ids.some(function (id) { return tenIds[id]; }), dim = KIDS && !ten;
          if (dim) { share = 0; done = false; }
          var tf;
          if (leans) { px = x + Math.min(prevH, h * Math.cos(rad)) * Math.tan(rad); tf = 'translate(' + px.toFixed(2) + ' ' + base + ') rotate(' + (-LEAN) + ')'; }
          else tf = 'translate(' + x.toFixed(2) + ' ' + base + ')';
          // one line up the spine; a two-book volume has "1 & 2" on a line of its own after the name
          var lines = v.ids.length > 1 ? [v.name.replace(/ 1 & 2$/, ''), '1 & 2'] : v.name.split('|');   // '|': a second line (Swedish spines)
          lines = lines.map(function (l) { return l.toUpperCase(); });
          var longest = Math.max.apply(null, lines.map(function (l) { return l.length; }));
          var fs = Math.min(9.5, (w - 4) / lines.length - 1.5, (h - 30) / (longest * 0.78));
          var tip = v.name.replace(/-?\|/, '') + (dim ? '' : ' · ' + (v.wordsRead ? pctText(v.wordsRead, v.words).replace('&lt;', '<') + ' read' : 'not started'));
          out += '<g transform="' + tf + '"><a class="bs-bk' + (done ? ' done' : '') + (dim ? ' dim' : '') + (ten ? ' ten' : '') + '" href="./?r=' + v.ids[0] + '.1" style="--c:var(--bb' + sh[0] + ')"' +
            ' aria-label="' + escapeAttr(tip) + '"><title>' + escapeAttr(tip) + '</title><g class="bs-lift">' +
            '<rect class="bs-body" x="0" y="' + (-h) + '" width="' + w.toFixed(2) + '" height="' + h + '" rx="1.5"/>' +
            (share > 0 ? '<rect class="bs-fill" x="0.6" y="' + (-h * share + 0.6).toFixed(2) + '" width="' + (w - 1.2).toFixed(2) + '" height="' + Math.max(0, h * share - 1.2).toFixed(2) + '"/>' : '') +
            '<line class="bs-band" x1="2.5" x2="' + (w - 2.5).toFixed(2) + '" y1="' + (-h + 9) + '" y2="' + (-h + 9) + '"/>' +
            '<line class="bs-band" x1="2.5" x2="' + (w - 2.5).toFixed(2) + '" y1="-9" y2="-9"/>' +
            lines.map(function (l, li) {
              var cx = w / 2 + (li - (lines.length - 1) / 2) * (fs + 2.5) + fs * 0.36;
              return '<text transform="translate(' + cx.toFixed(2) + ' ' + (-h + 15) + ') rotate(-90)" text-anchor="end" style="font-size:' + fs.toFixed(1) + 'px">' + escapeAttr(l) + '</text>';
            }).join('') +
            '</g></a></g>';
          spans[spans.length - 1].x1 = leans ? px + w + 10 : x + w;
          x = leans ? px + w * Math.cos(rad) + GAP + 1 : x + w + GAP;
          prevH = h; i++;
        });
      });
      out += '<rect class="bs-board" x="0" y="' + base + '" width="' + W + '" height="3" rx="1.5"/>';
      spans.forEach(function (sp) {
        if (sp.name && !sp.single) out += '<text class="bs-bundle" x="' + ((sp.x0 + sp.x1) / 2).toFixed(1) + '" y="' + (base + 17) + '" text-anchor="middle">' + sp.name + '</text>';
      });
      y = base + SHELF_GAP;
    });
    return '<h2 class="pg-h">On the shelf</h2>' +
      '<p class="pg-blurb">' + (KIDS
        ? 'Your 10 books stand out in colour on the shelf, each as thick as it is long. As you read, the colour deepens from the bottom up. Tap a book to open it.'
        : 'Every book of the Bible as it stands on the shelf, as thick as it is long. Each spine fills from the bottom as you read it. Tap a book to open it.') + '</p>' +
      '<div class="bs-box"><svg class="bs-shelves" viewBox="0 0 ' + W + ' ' + (y - SHELF_GAP + 26) + '" role="group" aria-label="The books of the Bible on four shelves">' + out + '</svg></div>';
  }
  var bbOpen = false;
  document.addEventListener('toggle', function (e) {
    if (e.target.classList && e.target.classList.contains('bb-all')) bbOpen = e.target.open;
  }, true);
  // Hover or tap a book on the circle: its name and share read appear in the middle
  function ringShow(hit) {
    var ring = hit && hit.closest('.bb-ring');
    if (!ring) return;
    var c = ring.querySelector('.bb-centre'), tx = c.querySelectorAll('text');
    ring.querySelectorAll('.bb-hit.is-on').forEach(function (h) { h.classList.remove('is-on'); });
    if (hit.classList.contains('bb-hit')) {
      hit.classList.add('is-on');
      tx[0].innerHTML = hit.getAttribute('data-pct'); tx[1].textContent = hit.getAttribute('data-label'); tx[2].textContent = hit.getAttribute('data-sub');
    } else {
      tx[0].innerHTML = c.getAttribute('data-pct'); tx[1].textContent = WHOLE; tx[2].textContent = c.getAttribute('data-sub');
    }
  }
  document.addEventListener('mouseover', function (e) {
    var hit = e.target.closest && e.target.closest('.bb-hit');
    if (hit) ringShow(hit);
  });
  document.addEventListener('mouseout', function (e) {
    var hit = e.target.closest && e.target.closest('.bb-hit');
    if (hit && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.bb-hit'))) ringShow(hit.closest('.bb-ring').querySelector('.bb-centre'));
  });
  document.addEventListener('click', function (e) {
    var hit = e.target.closest && e.target.closest('.bb-hit');
    if (hit) ringShow(hit);
  });

  document.addEventListener('dbs-account-changed', function () { if (PAGE === 'progress') drawProgressPage(); });
  function signedIn() { try { return !!localStorage.getItem('dbs-auth'); } catch (e) { return false; } }   // assets/account.js
  // Account, privacy and "Clear" in one note at the foot of the Progress page (the account itself: assets/account.js)
  function accountNote() {
    var email = '';
    try { email = (JSON.parse(localStorage.getItem('dbs-auth') || 'null') || {}).email || ''; } catch (e) { /* ignore */ }
    return signedIn()
      ? 'Signed in' + (email ? ' as ' + escapeAttr(email) : '') + '. Your progress is kept with your account, so it is the same on every device ' +
        'where you sign in and is not lost if you clear your browser data. We keep only your email address and your reading progress. ' +
        '<button type="button" class="link-btn" data-acct="open">Account</button>'
      : 'Your progress is saved in this browser, on this device: nothing is sent to us, and clearing your browser data erases it. ' +
        '<button type="button" class="link-btn" data-acct="open">Sign in</button> to keep it in step on all your devices.';
  }
  function privacyNote(withClear) {
    return (totalRead() >= 20 ? '<p class="pg-give">If Daily Bread is helping you, you can help keep it free for others. ' +
      '<a href="' + ROOT_URL + 'give.html">Give</a></p>' : '') +
      '<p class="pg-note pg-privacy">' + accountNote() + (withClear
        ? ' · <button type="button" class="link-btn quiet" id="clear-progress">Clear this year’s progress</button>' : '') + '</p>';
  }

  // Daily Bread for Kids: a short burst of yellow rays around what was just marked complete
  function kidBurst(el) {
    if (!el || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var host = el.closest('.dp-check, .done-btn') || el;
    var box = host.getBoundingClientRect(), at = el.getBoundingClientRect();
    var wrap = document.createElement('span');
    wrap.style.cssText = 'position:absolute;pointer-events:none;width:0;height:0;left:' + (at.left - box.left + at.width / 2) + 'px;top:' + (at.top - box.top + at.height / 2) + 'px';
    for (var i = 0; i < 8; i++) {
      var r = document.createElement('span');
      r.className = 'kid-ray';
      r.style.setProperty('--a', (i * 45) + 'deg');
      if (host.classList.contains('done-btn')) { r.style.setProperty('--r0', '9px'); r.style.setProperty('--r1', '20px'); }
      wrap.appendChild(r);
    }
    host.appendChild(wrap);
    el.classList.remove('kid-pop'); void el.offsetWidth; el.classList.add('kid-pop');
    setTimeout(function () { wrap.remove(); }, 700);
  }

  function openReading(date, n) {
    if (PAGE !== 'today') { location.href = './?d=' + date + '#' + (n || 1); return; }
    if (current && current.day && current.day.date === date) { goTo(n || 1); return; }
    loadDay(date).then(function () { if (n) goTo(n, false); });
  }
  document.addEventListener('click', function (e) {
    var mark = e.target.closest('[data-read]');
    if (mark && current && current.day) {
      var d = current.day.date, n = +mark.getAttribute('data-read');
      var nowDone = !isRead(d, n);
      setRead(d, n, nowDone);
      drawProgress();
      if (KIDS && nowDone) kidBurst(mark.classList.contains('done-btn') ? mark.querySelector('svg') || mark : mark);
      if (calMonth && !calPanel.hidden) drawCalendar();
      // The Complete button at the end of a reading: show the blue for a moment, then go on like Next
      if (nowDone && mark.classList.contains('done-btn')) {
        var total = current.day.portions.length, dayNow = d, next = 0;
        for (var k = n + 1; k <= total && !next; k++) if (!isRead(d, k)) next = k;
        for (k = 1; k < n && !next; k++) if (!isRead(d, k)) next = k;
        if (!next && n < total) next = n + 1;
        if (next) setTimeout(function () {
          if (current && current.day && current.day.date === dayNow && isRead(dayNow, n)) goTo(next);
        }, 900);
      }
      return;
    }
    if (e.target.closest('#catch-up-all')) {
      progress.from = PLAN_START; progress.since = null;
      saveProgress();
      drawProgressPage();
      return;
    }
    if (e.target.closest('#missed-all')) {
      var pp = document.getElementById('progress-page');
      if (pp) { pp.setAttribute('data-all', '1'); drawProgressPage(); }
      return;
    }
    var md = e.target.closest('[data-mark-day]');
    if (md) {
      var dd = md.getAttribute('data-mark-day');
      (plan[dd] || []).forEach(function (x, i) {
        if (counts(dd, x) && !isRead(dd, i + 1)) { progress.read[dd] = (progress.read[dd] || []).concat(markNo(dd, i + 1)).sort(function (a, b) { return a - b; }); }
      });
      saveProgress();
      drawProgressPage();
      return;
    }
    if (e.target.closest('#skip-missed')) {
      progress.since = todayISO();
      saveProgress();
      if (PAGE === 'progress') drawProgressPage(); else drawProgress();
      return;
    }
    if (e.target.closest('#clear-progress')) {
      if (window.confirm('Clear your reading progress for ' + PLAN_YEAR + (signedIn() ? '? You are signed in, so it is cleared on all your devices.' : ' on this device?') +
          ' Past years are kept. This cannot be undone.')) {
        progress.read = {}; progress.since = null; progress.from = null; progress.chapters = {}; saveProgress(); drawProgressPage();
      }
      return;
    }
    var jump = e.target.closest('.link-btn[data-day], .pr-day[data-day]');
    if (jump) openReading(jump.getAttribute('data-day'), +jump.getAttribute('data-n') || 0);
  });

  // Information bubbles (ⓘ) beside the prayer line, the Jewish blessing and Maftir in the day's readings
  var INFO_TEXT = {
    pray: 'Torah studies (all Scripture included) is of even higher importance than prayer and should be done daily. ' +
      'Since it is a commandment (see Dt. 6:6–7) and a spiritual undertaking, it is customary in Israel to first pray and ' +
      'bless God before reading. These blessings are considered to cover all Scripture reading and studies for the rest of the day.',
    jewish: 'The Apostle Shaul (Paul) writes, “Then what advantage has the Jew? Or what is the benefit of circumcision? ' +
      'Great in every respect. First of all, that they were entrusted with the oracles of God” (Rom. 3:1–2). Jews therefore pray this blessing.',
    maftir: 'Maftir means “concluding.” It is a closing reading from the Torah, often a special passage for Shabbat, a feast or another special day.'
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.info-btn');
    if (!b) return;
    e.preventDefault();
    if (popFor === b && !pop.hidden) { closePop(); return; }
    if (popFor && popFor !== b) popFor.setAttribute('aria-expanded', 'false');
    popFor = b; pinned = true;
    b.setAttribute('aria-expanded', 'true');
    pop.classList.remove('wd-pop');
    pop.innerHTML = '<span class="info-text">' + escapeAttr(INFO_TEXT[b.getAttribute('data-info')] || '') + '</span>';
    placePop(b);
  });

  // "Traditional Blessings" opens and closes the blessings; the choice is remembered
  document.addEventListener('toggle', function (e) {
    if (e.target.id !== 'blessings-box') return;
    settings.blessingsOpen = e.target.open;
    saveSettings();
  }, true);

  // Map buttons beside verses (assets/maps.js). Optional: without that file nothing happens.
  function decorateMaps() {
    var root = document.getElementById('portions');
    if (window.DBMaps) { try { window.DBMaps.decorate(root); } catch (e) { /* maps are optional */ } }
    if (window.DBFinds) { try { window.DBFinds.decorate(root); } catch (e) { /* finds are optional */ } }
    if (window.DBTrees) { try { window.DBTrees.decorate(root); } catch (e) { /* trees are optional */ } }
    if (window.DBIllus) { try { window.DBIllus.decorate(root); } catch (e) { /* illustrations are optional */ } }
    if (window.DBStory) { try { window.DBStory.decorate(root); } catch (e) { /* story pictures are optional */ } }
  }

  // ── Navigation ───────────────────────────────────────────────
  // The first reading of a day not yet marked complete (or the first, when all are done)
  function firstUnread(date, total) {
    for (var k = 1; k <= total; k++) if (!isRead(date, k)) return k;
    return 1;
  }
  function portionFromHash() {
    var n = parseInt(location.hash.replace('#', ''), 10);
    return document.getElementById('portion-' + n) ? n : 1;
  }

  function goTo(n, scroll) {
    var target = document.getElementById('portion-' + n);
    if (!target) return;
    closePop();
    document.querySelectorAll('.portion').forEach(function (p) { p.classList.remove('active'); });
    target.classList.add('active');
    document.querySelectorAll('.day-plan .dp-item').forEach(function (li) { li.classList.toggle('is-current', +li.getAttribute('data-n') === n); });
    if (location.hash !== '#' + n) history.replaceState(null, '', location.pathname + location.search + '#' + n);
    if (scroll !== false) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('click', function (e) {
    var step = e.target.closest('.day-step');
    if (step && step.getAttribute('data-day')) { loadDay(step.getAttribute('data-day')); return; }
    var go = e.target.closest('[data-go]');
    if (go) { goTo(+go.getAttribute('data-go')); return; }
    var link = e.target.closest('.day-plan a.dp-row');
    if (link && !e.target.closest('.info-btn')) { e.preventDefault(); goTo(+link.getAttribute('href').slice(1)); return; }
    var back = e.target.closest('.fn-label');
    if (back) {
      e.preventDefault();
      var ref = document.getElementById(back.getAttribute('href').slice(1));
      if (ref) { ref.scrollIntoView({ behavior: 'smooth', block: 'center' }); ref.focus({ preventScroll: true }); }
      return;
    }
    var fn = e.target.closest('.fn-ref');
    if (fn) { togglePop(fn, true); return; }
    if (!e.target.closest('#fn-pop, a.sref, .w[data-w], .day-event, .info-btn')) closePop();
  });

  window.addEventListener('hashchange', function () { goTo(portionFromHash(), false); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closePop(); return; }
    if (e.target.closest && e.target.closest('input, textarea, select, #settings-panel, #cal-panel, #bible-panel')) return;
    if (current && current.bible) {
      if (e.key === 'ArrowRight') stepChapter(1); else if (e.key === 'ArrowLeft') stepChapter(-1);
      return;
    }
    var active = document.querySelector('.portion.active');
    if (!active) return;
    var id = parseInt(active.id.replace('portion-', ''), 10);
    if (e.key === 'ArrowRight') goTo(id + 1);
    else if (e.key === 'ArrowLeft') goTo(id - 1);
  });

  // ── Footnote popover (tap/click, or hover with a mouse) ─────
  var pop = document.getElementById('fn-pop');
  var popFor = null, pinned = false, hideTimer = null;

  function noteFor(btn) {
    var row = document.getElementById(btn.getAttribute('data-fn'));
    if (!row) return null;
    var clone = row.cloneNode(true);
    var label = clone.querySelector('.fn-label');
    var verse = clone.querySelector('.fn-verse');
    var sep = clone.querySelector('.tc-sep');
    if (sep) sep.remove();
    if (label) label.remove();
    var v = verse ? verse.textContent : '';
    if (verse) verse.remove();
    return { verse: v, html: clone.innerHTML };
  }

  function showPop(btn) {
    var note = noteFor(btn);
    if (!note) return;
    clearTimeout(hideTimer);
    if (popFor && popFor !== btn) popFor.setAttribute('aria-expanded', 'false');
    popFor = btn;
    btn.setAttribute('aria-expanded', 'true');
    pop.classList.remove('wd-pop');
    pop.innerHTML = '<sup class="fn-pop-label">' + btn.textContent + '</sup>' + note.html;
    placePop(btn);
  }

  function placePop(btn) {
    pop.hidden = false;
    var reader = document.getElementById('reader').getBoundingClientRect();
    var b = btn.getBoundingClientRect();
    var w = pop.offsetWidth;
    var left = b.left + b.width / 2 - reader.left - w / 2;
    left = Math.max(12, Math.min(left, reader.width - w - 12));
    var above = b.top > pop.offsetHeight + 24;
    var top = above ? b.top - reader.top - pop.offsetHeight - 10 : b.bottom - reader.top + 10;
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.classList.toggle('above', above);
    pop.classList.toggle('below', !above);
    pop.style.setProperty('--arrow-x', (b.left + b.width / 2 - reader.left - left) + 'px');
  }

  function closePop() {
    pinned = false;
    if (pop) pop.classList.remove('wd-pop');
    document.querySelectorAll('.w.w-on').forEach(function (x) { x.classList.remove('w-on'); });
    if (popFor) popFor.setAttribute('aria-expanded', 'false');
    popFor = null;
    if (pop) pop.hidden = true;
  }

  function togglePop(btn) {
    if (popFor === btn && pinned) { closePop(); return; }
    showPop(btn);
    pinned = true;
  }

  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer) {
    document.addEventListener('mouseover', function (e) {
      var fn = e.target.closest && e.target.closest('.fn-ref');
      if (fn && !pinned) showPop(fn);
      if (e.target.closest && e.target.closest('#fn-pop')) clearTimeout(hideTimer);
    });
    document.addEventListener('mouseout', function (e) {
      var fn = e.target.closest && e.target.closest('.fn-ref, #fn-pop');
      if (fn && !pinned) hideTimer = setTimeout(closePop, 200);
    });
  }
  window.addEventListener('resize', function () { if (popFor) showPop(popFor); });


  // ── Settings menu  [ A / א ] ─────────────────────────────────
  var panel = document.getElementById('settings-panel');
  var toggleBtn = document.getElementById('settings-btn');

  function refreshPanel() {
    panel.querySelector('[data-size-label]').textContent = Math.round(SIZES[settings.size]) + '%';
    panel.querySelector('[data-size="-1"]').disabled = settings.size === 0;
    panel.querySelector('[data-size="1"]').disabled = settings.size === SIZES.length - 1;
    var pressed = function (attr, value) {
      panel.querySelectorAll('[' + attr + ']').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute(attr) === value));
      });
    };
    pressed('data-name', settings.divineName);
    pressed('data-orig', settings.original);
    pressed('data-cant', settings.cantillation ? 'on' : 'off');
    pressed('data-otorig', settings.otOrig || 'he');
    pressed('data-ntorig', settings.ntOrig || 'grc');
    pressed('data-hent', settings.heNT || 'delitzsch');
    var hr = panel.querySelector('.sp-hent-row');
    if (hr) hr.hidden = !(settings.ntOrig === 'he' || settings.ntOrig === 'both');   // only when a Hebrew NT is shown
    var vs = panel.querySelector('[data-version-select]');
    if (vs) vs.value = sweOk(settings.version) ? settings.version : 'bsb';
    // Only the options that apply to the chosen Bible text: the Swedish texts have no margin titles, no switchable
    // divine name and no Hebrew Names list; the Messianic Filter shows the words it changes in that text
    var sw = useSfb() ? sweVer() : null;
    var hide = function (el, h) { if (el) el.hidden = !!h; };
    hide(panel.querySelector('.sp-msub-row'), sw && !sw.json);   // texts with their own section titles keep margin titles
    var dn = panel.querySelector('.sp-seg-name'); hide(dn && dn.closest('.sp-row'), sw && !sw.divine);
    hide(panel.querySelector('[data-setting="hebrewNames"]'), sw);
    // The Hebrew text: its own rows; no original-language lines under it and no wording filters
    var he = heText();
    panel.querySelectorAll('.sp-he-row').forEach(function (r) { r.hidden = !he; });
    var oSec = panel.querySelector('[data-orig]'); hide(oSec && oSec.closest('.sp-sec'), he);
    var nSec = panel.querySelector('[data-setting="messianic"]'); hide(nSec && nSec.closest('.sp-sec'), he);
    pressed('data-hediv', settings.heDivine || 'pointed');
    pressed('data-hevn', settings.heVerseNums === 'digits' ? 'digits' : 'letters');
    pressed('data-hefont', settings.heFont || (he ? 'shofar' : 'sbl'));
    var mf = panel.querySelector('[data-setting="messianic"]');
    hide(mf, sw && !sw.filter);
    var mfSub = mf && mf.querySelector('.sp-switch-sub');
    if (mfSub) {
      if (!mfSub.hasAttribute('data-en')) mfSub.setAttribute('data-en', mfSub.textContent);
      mfSub.textContent = sw && sw.filter ? sw.filter : mfSub.getAttribute('data-en');
    }
    var vn = panel.querySelector('.sp-version-note');
    if (vn) vn.hidden = !!(vs && vs.value !== 'bsb');   // "Adapted from the BSB" only beside the DBV
    pressed('data-theme-opt', settings.theme);
    pressed('data-font', settings.font);
    pressed('data-justify', settings.justify ? 'on' : 'off');
    pressed('data-layout', settings.layout);
    hide(panel.querySelector('.sp-layout-row'), settings.original === 'under');   // verse by verse already, with the original under each verse
    // The original-language choices open only while original text is shown; Hebrew Marks only while Hebrew is shown
    var sub = panel.querySelector('[data-orig-sub]');
    if (sub) {
      var open = settings.original !== 'off';
      sub.classList.toggle('is-open', open);
      sub.querySelectorAll('button').forEach(function (b) { b.tabIndex = open ? 0 : -1; });
      sub.setAttribute('aria-hidden', String(!open));
    }
    var cantRow = panel.querySelector('.sp-cant-row');
    if (cantRow) cantRow.hidden = !(settings.otOrig === 'he' || settings.otOrig === 'both' || !settings.otOrig ||
                                    settings.ntOrig === 'he' || settings.ntOrig === 'both');
    panel.querySelectorAll('[role="switch"]').forEach(function (b) {
      b.setAttribute('aria-checked', String(!!settings[b.getAttribute('data-setting')]));
    });
  }

  function openPanel(open) {
    if (open && calPanel && !calPanel.hidden) openCal(false);
    panel.hidden = !open;
    document.body.classList.toggle('panel-open', open || (calPanel && !calPanel.hidden));
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open) { refreshPanel(); closePop(); }
  }

  toggleBtn.addEventListener('click', function (e) { e.stopPropagation(); openPanel(panel.hidden); });
  panel.addEventListener('click', function (e) {
    e.stopPropagation();
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-close')) { openPanel(false); toggleBtn.focus(); return; }
    if (t.hasAttribute('data-size')) {
      settings.size = Math.max(0, Math.min(SIZES.length - 1, settings.size + (+t.getAttribute('data-size'))));
      applyLook();
    } else if (t.hasAttribute('data-name')) {
      settings.divineName = t.getAttribute('data-name');
      applyLook();
      rerender();   // restores "the" when going back to LORD
    } else if (t.hasAttribute('data-orig')) {
      settings.original = t.getAttribute('data-orig');
      applyLook();
      rerender();
    } else if (t.hasAttribute('data-ntorig')) {
      settings.ntOrig = t.getAttribute('data-ntorig');
      rerender();
    } else if (t.hasAttribute('data-hefont')) {
      settings.heFont = t.getAttribute('data-hefont');
      applyLook();
    } else if (t.hasAttribute('data-hevn')) {
      settings.heVerseNums = t.getAttribute('data-hevn');
      saveSettings();
      if (current && current.bible) reloadBible();   // headings and references too
      else if (current && current.day) loadDay(current.day.date, true);
      else rerender();
    } else if (t.hasAttribute('data-hediv')) {
      settings.heDivine = t.getAttribute('data-hediv');
      rerender();
    } else if (t.hasAttribute('data-hent')) {
      settings.heNT = t.getAttribute('data-hent');
      if (heText() && current) {   // another Hebrew NT as the reading text: fetch it
        saveSettings();
        if (current.bible) reloadBible(); else loadDay(current.day.date, true);
      } else rerender();
    } else if (t.hasAttribute('data-otorig')) {
      settings.otOrig = t.getAttribute('data-otorig');
      rerender();
    } else if (t.hasAttribute('data-cant')) {
      settings.cantillation = t.getAttribute('data-cant') === 'on';
      applyLook();
      rerender();
    } else if (t.hasAttribute('data-theme-opt')) {
      settings.theme = t.getAttribute('data-theme-opt');
      applyLook();
    } else if (t.hasAttribute('data-font')) {
      settings.font = t.getAttribute('data-font');
      applyLook();
    } else if (t.hasAttribute('data-justify')) {
      settings.justify = t.getAttribute('data-justify') === 'on';
      applyLook();
    } else if (t.hasAttribute('data-layout')) {
      settings.layout = t.getAttribute('data-layout');
      applyLook();
    } else if (t.hasAttribute('data-reset')) {
      // Back to the defaults for how the text looks and reads; the reading plan, place and open/closed states are kept
      var verBefore = settings.version;
      Object.keys(DEFAULTS).forEach(function (k) {
        if (k === 'apostlesTwice' || k === 'apostlesSince' || k === 'location' || k === 'blessingsOpen') return;
        settings[k] = DEFAULTS[k];
      });
      if (uiLang() === 'sv' && sweOk('sfb98')) settings.version = 'sfb98';   // in Swedish the default text is Svenska Folkbibeln 98
      if (sfbOk) { settings.layout = 'indent'; settings.justify = true; }   // John's own defaults: indented, justified paragraphs (21 Dec 2026)
      applyLook();
      if (settings.version !== verBefore) {   // another translation: fetch the text again, as the Bible text menu does
        saveSettings(); refreshPanel();
        if (current && current.bible) reloadBible(); else if (current && current.day) loadDay(current.day.date, true);
        return;
      }
      rerender();

    } else if (t.getAttribute('role') === 'switch') {
      var key = t.getAttribute('data-setting');
      settings[key] = !settings[key];
      if (key === 'apostlesTwice') {
        if (settings.apostlesTwice) settings.apostlesSince = todayISO();
        trackPlan();
        saveSettings(); refreshPanel();
        if (PAGE === 'progress') drawProgressPage();
        else if (current && current.day) loadDay(current.day.date, true);
        return;
      }
      if (key === 'justify' || key === 'verseNumbers' || key === 'marginTitles') applyLook();   // display only
      else rerender();   // re-render with the new wording
    }
    saveSettings();
    refreshPanel();
  });
  document.addEventListener('click', function (e) {
    if (!panel.hidden && !e.target.closest('#settings-panel, #settings-btn')) openPanel(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hidden) { openPanel(false); toggleBtn.focus(); }
  });

  // Sources under maps and family trees: open and close the full paragraph (see .src-fold in reader.css)
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.src-more');
    if (!b) return;
    var p = b.previousElementSibling, open = !p.classList.contains('is-open');
    p.classList.toggle('is-open', open);
    b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? 'less' : 'more';
    if (b.classList.contains('pr-days-more')) {   // Progress page: remember it through redraws
      var pp = document.getElementById('progress-page');
      if (pp) pp.setAttribute('data-days-open', open ? '1' : '0');
    }
  });

  // Copy the day's readings ("Genesis 18:1-14; Joshua 21; Psalm 20; Matthew 16") from the button beside the last one
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.dp-copy');
    if (!b) return;
    var text = Array.prototype.map.call(document.querySelectorAll('#day-header .dp-item .dp-ref'), function (x) {
      return x.textContent.replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
    }).join('; ');
    function done() {
      var t = document.querySelector('.dp-copied') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dp-copied', role: 'status' }));
      t.textContent = 'All Scripture readings copied';
      var r = b.getBoundingClientRect();
      t.style.top = (r.top + window.scrollY - 40) + 'px';
      t.style.left = Math.max(12, Math.min(r.right + window.scrollX - 230, document.documentElement.clientWidth - 242)) + 'px';
      t.classList.add('on');
      clearTimeout(done.timer);
      done.timer = setTimeout(function () { t.classList.remove('on'); }, 2200);
    }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (err) { /* nothing more to try */ }
      ta.remove(); done();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  });

  // Everyone on the Classic site (John, 13 Dec 2026; before that John's account only): a copy button beside each reading's heading copies the whole day's
  // Bible text as shown (chosen translation, filters, divine name), each reading under its reference
  // ("Genesis 41:15–38"), with no verse numbers, footnotes, section titles or margin titles.
  var COPY_TEXT_BTN = '<button type="button" class="ch-copy" title="Copy the text of the day’s readings" aria-label="Copy the full text of today’s readings">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/></svg>' +
    '<span>Copy the day’s text</span></button>';
  // In the Bible reader (a chapter, a Haftarah, a whole Torah portion): the same button for the passage on the page
  function drawBibleTools() {
    var box = toolsBox();
    if (box) box.innerHTML = KIDS ? '' : COPY_TEXT_BTN.replace('Copy the text of the day’s readings', 'Copy the text with its translation notes, e.g. for an audio reader')
      .replace('Copy the full text of today’s readings', 'Copy the full text of this passage').replace('Copy the day’s text', 'Copy the text');
  }
  var COPY_DROP = 'button, sup, svg, img, figure, aside, div, .msub, .chapter-num, .qa, .vo-label, .lxx-ref, .lxx-alt-note, .lxx-plus, .tcm, .fn-ref';
  function readingText(sec) {
    var scr = sec.querySelector('.scripture');
    if (!scr) return '';
    var parallel = !!scr.querySelector('.vp-en');
    var out = '', prevPoetic = false;
    Array.prototype.forEach.call(scr.children, function (el) {
      if (el.classList.contains('stanza')) { if (out) out += '\n'; prevPoetic = false; return; }
      if (el.classList.contains('part-ref')) { out += (out ? '\n\n' : '') + el.textContent.trim() + '\n\n'; prevPoetic = false; return; }
      if (el.matches('.qa, .vo-label, .lxx-plus, .lxx-alt-note, .msub') || el.tagName === 'FIGURE' || el.tagName === 'ASIDE') return;
      var src = parallel ? el.querySelector('.vp-en') : el;
      if (!src) return;
      var c = src.cloneNode(true);
      c.querySelectorAll(COPY_DROP).forEach(function (x) { x.remove(); });
      var t = c.textContent.replace(/ /g, ' ').replace(/[ \t\r\n]+/g, ' ').trim();
      if (!t) return;
      var poetic = parallel ? false : (/\b(q1|q2|qr|li1|li2|vo-line)\b/.test(el.className));
      if (!out || /\n$/.test(out)) out += t;
      else if (parallel && !el.classList.contains('vp-title')) out += ' ' + t;
      else out += (poetic && prevPoetic ? '\n' : '\n\n') + t;
      prevPoetic = poetic;
    });
    return out.replace(/\n{3,}/g, '\n\n').trim();
  }
  // The day's opening, for the copied text and the ebook (Dec 2026): the date, the Today box (Hebcal / John's calendar note),
  // Today in History, the calendar intro, and a reminder to pray — as shown, without buttons or the location picker
  function dayTitle(d) {   // "Daily Bread · Tuesday 8 December 2026 · 28 Kislev 5787": the ebook's title and the copied text's first line
    var dObj = new Date(d.date + 'T12:00:00');
    return 'Daily Bread · ' + dObj.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
      (d.hebrewDate ? ' · ' + d.hebrewDate : '');
  }
  // The middle of the three Traditional Blessings (for all believers in Messiah), in English, read out after the reminder to
  // bless God (John, 25 Dec 2026). Taken from the page's own template, with the Divine Name setting, without heading or Hebrew.
  function messianicBlessing() {
    var tpl = document.getElementById('blessings-template'), src = tpl && tpl.content.querySelectorAll('.blessing')[1];
    if (!src) return '';
    var c = src.cloneNode(true);
    c.querySelectorAll('.blessing-who, .hebrew-blessing, button').forEach(function (x) { x.remove(); });
    applyDivineName(c);
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  // "Our Torah portion this week is Vayechi, which means “He Lived.”" (John, 25 Dec 2026), after the date. Double portions
  // are read as two; in a festival week, which has no weekly portion, the festival is named instead.
  function portionLine(d) {
    var p = d.parsha;
    if (!p || !p.name) return '';
    var names = p.name.split('\u2013'), means = (p.meaning || '').split('\u2013'), two = names.length > 1;
    var feast = /^(Pesach|Shavuot|Rosh HaShanah|Yom Kippur|Sukkot)$/.test(p.name);
    if (feast) return 'Our Torah readings this week are for ' + p.name + (p.meaning ? ', ' + (/^(Feast|Day) /.test(p.meaning) ? 'the ' : '') + p.meaning : '') + '.';
    return 'Our Torah portion' + (two ? 's this week are ' : ' this week is ') + names.join(' and ') +
      (p.meaning ? ', which mean' + (two ? ' ' : 's ') + '\u201c' + means.join('\u201d and \u201c') + '.\u201d' : '.');
  }
  function dayIntro() {
    var d = current && current.day;
    if (!d) return { title: '', paras: [] };
    var title = dayTitle(d);   // the same standard start as the ebook's title
    var paras = [];
    function add(el) {
      if (!el || el.hidden || el.closest('[hidden]')) return;
      var c = el.cloneNode(true);
      c.querySelectorAll('button, select, svg, [hidden], .loc-auto, .loc-select, .loc-pick').forEach(function (x) { x.remove(); });
      var t = c.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
      if (t) paras.push(t);
    }
    var pl = portionLine(d);
    if (pl) paras.push(pl);
    document.querySelectorAll('#today-box p, #history-box p.hist-text, .calendar-intro p').forEach(add);
    paras.push('Remember to take a moment to pray and bless God before reading the Scriptures.');
    var bl = messianicBlessing();
    if (bl) paras.push(bl);
    return { title: title, paras: paras };
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.ch-copy');
    if (!b) return;
    e.preventDefault();
    var text = '';
    function done() {
      var t = document.querySelector('.dp-copied') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dp-copied', role: 'status' }));
      t.textContent = current && current.bible ? 'Text copied' : 'The day’s readings copied';
      var r = b.getBoundingClientRect();
      t.style.top = (r.top + window.scrollY - 40) + 'px';
      t.style.left = Math.max(12, Math.min(r.left + window.scrollX - 101, document.documentElement.clientWidth - 242)) + 'px';
      t.classList.add('on');
      clearTimeout(done.timer);
      done.timer = setTimeout(function () { t.classList.remove('on'); }, 2200);
    }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (err) { /* nothing more to try */ }
      ta.remove(); done();
    }
    function write(t) {
      text = t;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    }
    if (!useSfb()) return write(pageCopyText());
    // Another translation is shown: copy the day in the DBV, read from a hidden frame. ClipboardItem with a promise keeps
    // the click's permission to copy (Safari) while the frame loads.
    var p = dbvPage().then(function (w) { return w.DBDay.text(); });
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      navigator.clipboard.write([new ClipboardItem({ 'text/plain': p.then(function (t) { text = t; return new Blob([t], { type: 'text/plain' }); }) })])
        .then(done, function () { p.then(write); });
    } else p.then(write);
  });
  // The day's text for copying, from this page as shown
  function dayCopyText() {
    var text = Array.prototype.map.call(document.querySelectorAll('#portions section.portion'), function (sec) {
      var h = sec.querySelector('.chapter-head');
      var ref = h ? (h.querySelector('.ch-ref') || h).textContent.replace(/\s+/g, ' ').trim() : '';
      var body = readingText(sec);
      return body ? ref + '\n\n' + body : '';
    }).filter(Boolean).join('\n\n\n');
    var intro = dayIntro();
    if (intro.title) text = intro.title + '\n\n' + intro.paras.join('\n\n') + '\n\n\n' + text;
    return speakable(text);
  }
  // The passage open in the Bible reader: its reference, the text, then the translation notes as in the ebook
  // (44:5 "the words it explains" note)
  function bibleCopyText() {
    var sec = document.querySelector('#portions .bible-view');
    if (!sec) return '';
    var ref = current.sel ? displayRef(current.sel) : labelRef(current.book, current.c), notes = noteLines(sec);
    return speakable(ref + '\n\n' + readingText(sec) + (notes.length ? '\n\n\nTranslation Notes\n\n' + notes.join('\n\n') : ''));
  }
  function pageCopyText() { return current && current.bible ? bibleCopyText() : dayCopyText(); }
  // This page's day or passage, for a page that opened it in a hidden frame (dbvPage)
  window.DBDay = {
    ready: function (date) {
      if (current && current.bible) return pageKey() === date && !!document.querySelector('.bible-view .scripture > *');
      if (!current || !current.day || current.day.date !== date || current.bible) return false;
      var secs = document.querySelectorAll('#portions section.portion');
      return secs.length > 0 && Array.prototype.every.call(secs, function (sec) { var sc = sec.querySelector('.scripture'); return sc && sc.children.length > 0; });
    },
    text: function () { return pageCopyText(); },
    parts: function () { return bibleParts(); }
  };
  // The current day (or the passage in the Bible reader) in the DBV: this page when it shows the DBV, else the same day opened with ?dbv=1 in a hidden frame
  var dbvFrames = {};
  function dbvPage() {
    var bible = current && current.bible, date = bible ? pageKey() : current && current.day && current.day.date;
    if (!useSfb()) return Promise.resolve(window);
    if (dbvFrames[date]) return dbvFrames[date];
    dbvFrames[date] = new Promise(function (resolve, reject) {
      var f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:-12000px;top:0;width:1200px;height:900px;border:0;visibility:hidden';
      var t0 = Date.now(), seen = 0;
      function poll() {
        var w = f.contentWindow;
        if (Date.now() - t0 > 30000) { f.remove(); delete dbvFrames[date]; return reject(new Error('timeout')); }
        if (!w || !w.DBDay || !w.DBDay.ready(date)) { seen = 0; return setTimeout(poll, 200); }
        if (++seen < 4) return setTimeout(poll, 200);   // settled for a moment (original-language lines, notes)
        resolve(w);
        setTimeout(function () { f.remove(); delete dbvFrames[date]; }, 60000);
      }
      f.addEventListener('load', poll);
      f.src = 'index.html?' + (bible ? 'r=' : 'd=') + encodeURIComponent(date) + '&dbv=1';
      document.body.appendChild(f);
    });
    return dbvFrames[date];
  }

  // ── The day as an ebook (everyone on the Classic site since 13 Dec 2026; the Bible text always in the DBV) ──
  // One EPUB with the day's Bible readings, Lars Enarson's weekly commentary, the Henry/Ryle commentaries and the Your
  // study sections, each a chapter (so ElevenReader and other ebook apps list them), with the texts, filters and titles
  // as shown. The commentaries and study sections are read from deeper.html and study.html, opened in hidden frames.
  // On a phone the share sheet opens (e.g. ElevenReader); elsewhere the file downloads.
  function EBOOK_BTN(row) {
    return '<button type="button" class="dp-ebook" title="The day as an ebook" aria-label="Make an ebook of the whole day">' +
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 6.5C10.3 5.2 7.9 4.6 4.5 4.7v12.6c3.4-.1 5.8.5 7.5 1.8 1.7-1.3 4.1-1.9 7.5-1.8V4.7c-3.4-.1-5.8.5-7.5 1.8z"/><path d="M12 6.5v12.6"/></svg>' +
      '<span>The day as an ebook</span></button>';
  }
  // For text-to-speech apps (ElevenReader etc.): the copied text and the ebook mark the stress in Yeshua (Yeshúa, and
  // Jeshúa in Swedish) so the voices say it right; the site itself is unchanged. One place to change the spelling.
  var SAY = [[/\bYeshua\b/g, 'Yeshúa'], [/\bYESHUA\b/g, 'YESHÚA'], [/\bJeshua\b/g, 'Jeshúa'], [/\bJESHUA\b/g, 'JESHÚA']];
  function speakable(t) { t = String(t); SAY.forEach(function (x) { t = t.replace(x[0], x[1]); }); return t; }
  window.DBSpeakable = speakable;
  function xesc(t) { t = speakable(t); return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function frameParts(url, extraWait) {
    return new Promise(function (resolve) {
      var f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:-12000px;top:0;width:1200px;height:900px;border:0;visibility:hidden';
      var t0 = Date.now(), finished = false;
      function finish(parts) { if (finished) return; finished = true; resolve(parts || []); setTimeout(function () { f.remove(); }, 0); }
      function poll() {
        if (finished) return;
        var w = f.contentWindow;
        if (Date.now() - t0 > 30000) return finish(w && w.DBTracks && w.DBTracks.ebookParts ? w.DBTracks.ebookParts() : []);
        if (!w || !w.DBTracks || !w.DBTracks.ready) return setTimeout(poll, 200);
        w.DBTracks.ready.then(function () {
          (function wait() {
            if (extraWait && !extraWait(w.document) && Date.now() - t0 < 20000) return setTimeout(wait, 250);
            setTimeout(function () { finish(w.DBTracks.ebookParts()); }, 300);
          })();
        });
      }
      f.addEventListener('load', poll);
      f.src = url;
      document.body.appendChild(f);
    });
  }
  function bibleParts() {
    var intro = dayIntro();
    var parts = intro.title ? [{ nav: 'Today', eyebrow: 'Today', title: intro.title, sub: '',
      blocks: intro.paras.map(function (t) { return { k: 'p', t: t }; }) }] : [];
    Array.prototype.forEach.call(document.querySelectorAll('#portions section.portion'), function (sec) {
      var lab = sec.querySelector('.division-label'), h = sec.querySelector('.chapter-head');
      var lc = lab ? lab.cloneNode(true) : null; if (lc) lc.querySelectorAll('.he').forEach(function (x) { x.remove(); });
      var title = h ? (h.querySelector('.ch-ref') || h).textContent.replace(/\s+/g, ' ').trim() : '';
      var body = readingText(sec);
      if (!body) return;
      parts.push({ nav: title, eyebrow: lc ? lc.textContent.trim() : '', title: title, sub: '',
        blocks: body.split(/\n\n+/).map(function (t) { return { k: 'p', t: t }; }) });
      // After each reading, its translation notes as a chapter of their own (so an ebook app can skip it), each note
      // with the words of the verse it explains: 41:45 "Pharaoh gave Yosef the name Zaphenath-paneah" Zaphenath-paneah probably means …
      var notes = noteLines(sec);
      if (notes.length) parts.push({ nav: 'Translation Notes', eyebrow: title, title: 'Translation Notes', sub: '',
        blocks: notes.map(function (t) { return { k: 'p', t: t }; }) });
    });
    return parts;
  }
  // The phrase a translation note belongs to: the clause around its marker (from the last . ; ! ? or comma before it to the
  // marker, reaching back past commas until it has at least six words), from the text as shown
  function notePhrase(sec, id) {
    var mark = sec.querySelector('[id="' + id + '-ref"]'), scr = sec.querySelector('.scripture');
    if (!mark || !scr) return '';
    var blk = mark; while (blk.parentElement && blk.parentElement !== scr) blk = blk.parentElement;
    if (blk.parentElement !== scr) return '';
    var c = blk.cloneNode(true), m = c.querySelector('[id="' + id + '-ref"]');
    if (!m) return '';
    m.replaceWith('\u0001');
    c.querySelectorAll(COPY_DROP).forEach(function (x) { x.remove(); });
    var t = c.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' '), at = t.indexOf('\u0001');
    if (at < 0) return '';
    var before = t.slice(0, at), after = t.slice(at + 1);
    // the clause runs on to the next stop when the marker sits inside it
    if (!/[.;!?,:][”’"')]*\s*$/.test(before)) { var e = /[.;!?,:][”’"')]*(\s|$)/.exec(after); before += e ? after.slice(0, e.index + e[0].length) : after; }
    var cut = before.replace(/\s+$/, ''), start = 0, re = /[.;!?,:][”’"')]*\s/g, stops = [], x;
    while ((x = re.exec(cut.slice(0, -1)))) stops.push({ at: x.index + x[0].length, hard: /[.;!?]/.test(x[0]) });
    for (var i = stops.length - 1; i >= 0; i--) {
      start = stops[i].at;
      if (stops[i].hard || cut.slice(start).split(/\s+/).length >= 6) break;
      start = 0;
    }
    return cut.slice(start).replace(/^[\s,;:]+|[\s,;:]+$/g, '').trim();
  }
  // In the ebook's notes the text-witness abbreviations are written out, so they read (and are spoken) as words
  var NOTE_ABBR = { BYZ: 'Majority Text', TR: 'Textus Receptus', LXX: 'Septuagint', MT: 'Masoretic Text',
    DSS: 'Dead Sea Scrolls', WH: 'Westcott and Hort', NE: 'Nestle 1904', SBL: 'SBL Greek New Testament',
    NA: 'Nestle-Aland', SP: 'Samaritan Pentateuch', ECM: 'Editio Critica Maior' };
  function noteAbbr(t) { return t.replace(/\b(BYZ|TR|LXX|MT|DSS|WH|NE|SBL|NA|SP|ECM)\b/g, function (m) { return NOTE_ABBR[m]; }); }
  function noteLines(sec) {
    return Array.prototype.map.call(sec.querySelectorAll('.apparatus .footnote-list p[id]'), function (p) {
      var ref = (p.querySelector('.fn-verse') || {}).textContent || '';
      var c = p.cloneNode(true); c.querySelectorAll('.fn-label, .fn-verse').forEach(function (x) { x.remove(); });
      var gloss = noteAbbr(c.textContent.replace(/\s+/g, ' ').trim()), phrase = notePhrase(sec, p.id);
      return (ref.trim() + ' ' + (phrase ? '"' + phrase + '" ' : '') + gloss).trim();
    }).filter(Boolean);
  }
  // A ZIP with no compression (enough for an EPUB; the mimetype entry must be first and stored)
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), chunks = [], central = [], off = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      var common = [].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      var head = new Uint8Array([].concat(u32(0x04034b50), common));
      chunks.push(head, name, data);
      central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), common, u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += head.length + name.length + data.length;
    });
    var cdSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdSize), u32(off), u16(0)));
    return new Blob(chunks.concat(central, [end]), { type: 'application/epub+zip' });
  }
  function epub(bookTitle, parts) {
    var id = 'urn:uuid:' + ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, function (c) { return (c ^ Math.random() * 16 >> c / 4).toString(16); });
    var modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    var css = 'body{font-family:serif;line-height:1.5;margin:0 4%}h1{font-size:1.5em;margin:0.2em 0 0.4em;text-align:center}' +
      '.eyebrow{text-align:center;font-size:0.8em;letter-spacing:0.08em;text-transform:uppercase;color:#7a6a55;margin-top:2em}' +
      '.sub{text-align:center;font-style:italic;color:#555;margin-bottom:1.6em}h2{font-size:1.2em;margin-top:1.4em}h3{font-size:1em;margin-top:1.2em}' +
      'blockquote{margin:1em 1.5em;font-style:italic}.by{font-size:0.85em;color:#666;font-style:italic}.he{direction:rtl;text-align:right}';
    function xhtml(title, inner) {
      return '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">' +
        '<head><meta charset="utf-8"/><title>' + xesc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' + inner + '</body></html>';
    }
    var files = [{ name: 'mimetype', data: 'application/epub+zip' },
      { name: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
      { name: 'OEBPS/style.css', data: css }];
    var manifest = '', spine = '', navLis = '', ncx = '';
    parts.forEach(function (p, k) {
      var fn = 'c' + (k < 9 ? '0' : '') + (k + 1) + '.xhtml';
      var inner = '<section epub:type="chapter">' + (p.eyebrow ? '<p class="eyebrow">' + xesc(p.eyebrow) + '</p>' : '') +
        '<h1>' + xesc(p.title) + '</h1>' + (p.sub ? '<p class="sub">' + xesc(p.sub) + '</p>' : '') +
        p.blocks.map(function (b) {
          var t = xesc(b.t).replace(/\n/g, '<br/>');
          return b.k === 'h2' ? '<h2>' + t + '</h2>' : b.k === 'h3' ? '<h3>' + t + '</h3>' : b.k === 'q' ? '<blockquote><p>' + t + '</p></blockquote>' :
            b.k === 'by' ? '<p class="by">' + t + '</p>' : b.k === 'he' ? '<p class="he" dir="rtl" xml:lang="he" lang="he">' + t + '</p>' : '<p>' + t + '</p>';
        }).join('') + '</section>';
      files.push({ name: 'OEBPS/' + fn, data: xhtml(p.nav, inner) });
      manifest += '<item id="c' + (k + 1) + '" href="' + fn + '" media-type="application/xhtml+xml"/>';
      spine += '<itemref idref="c' + (k + 1) + '"/>';
      navLis += '<li><a href="' + fn + '">' + xesc(p.nav) + '</a></li>';
      ncx += '<navPoint id="n' + (k + 1) + '" playOrder="' + (k + 1) + '"><navLabel><text>' + xesc(p.nav) + '</text></navLabel><content src="' + fn + '"/></navPoint>';
    });
    files.push({ name: 'OEBPS/nav.xhtml', data: xhtml('Contents', '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + navLis + '</ol></nav>') });
    files.push({ name: 'OEBPS/toc.ncx', data: '<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="' + id + '"/></head>' +
      '<docTitle><text>' + xesc(bookTitle) + '</text></docTitle><navMap>' + ncx + '</navMap></ncx>' });
    files.push({ name: 'OEBPS/content.opf', data: '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">' + id + '</dc:identifier><dc:title>' + xesc(bookTitle) + '</dc:title>' +
      '<dc:creator>Daily Bread Online</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">' + modified + '</meta></metadata>' +
      '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' +
      '<item id="css" href="style.css" media-type="text/css"/>' + manifest + '</manifest><spine toc="ncx">' + spine + '</spine></package>' });
    return zip(files);
  }
  var ebookFile = null;   // the last one made: { date, file }
  function ebookToast(b, msg, ms) {
    var t = document.querySelector('.dp-copied') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dp-copied', role: 'status' }));
    t.textContent = msg;
    var r = b.getBoundingClientRect();
    t.style.top = (r.top + window.scrollY - 40) + 'px';
    t.style.left = Math.max(12, Math.min(r.left + window.scrollX - 101, document.documentElement.clientWidth - 242)) + 'px';
    t.classList.add('on');
    clearTimeout(ebookToast.timer);
    if (ms) ebookToast.timer = setTimeout(function () { t.classList.remove('on'); }, ms);
  }
  function ebookDeliver(b, file) {
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: file.name.replace(/\.epub$/, '') }).then(function () {
        ebookToast(b, 'Ebook shared', 1800);
      }, function (err) {
        if (err && err.name === 'AbortError') { document.querySelector('.dp-copied').classList.remove('on'); return; }
        ebookToast(b, 'Ebook ready: tap again to share', 0);   // the tap was used up while it was being made
        b.classList.add('is-ready');
      });
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    ebookToast(b, 'Ebook downloaded', 1800);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.dp-ebook');
    if (!b || !current || !current.day) return;
    e.preventDefault();
    var day = current.day;
    if (ebookFile && ebookFile.date === day.date && b.classList.contains('is-ready')) { b.classList.remove('is-ready'); ebookDeliver(b, ebookFile.file); return; }
    if (b.classList.contains('is-busy')) return;
    b.classList.add('is-busy');
    ebookToast(b, 'Making the day’s ebook…', 0);
    // First bring the progress up to date from the account (Your study's place in each track comes from it)
    var synced = window.DBAccount && DBAccount.sync ? Promise.race([DBAccount.sync().catch(function () { }), new Promise(function (r) { setTimeout(r, 8000); })]) : Promise.resolve();
    var larsDone = function (d) { var body = d.getElementById('cm-body'); return (body && body.children.length) || d.querySelector('.ar-private'); };
    synced.then(function () {
      // Lars Enarson's commentary and the Henry/Ryle commentaries are each their own article page (read.html) since Dec 2026
      var art = function (a) { return frameParts('read.html?d=' + day.date + '&a=' + a, a === 'weekly' ? larsDone : null); };
      var bible = dbvPage().then(function (w) { return w.DBDay.parts(); });   // the Bible text always in the DBV
      return Promise.all([art('weekly'), art('prophets'), art('writings'), art('apostles'), frameParts('study.html'), bible]).then(function (r) {
        return [r[0].concat(r[1], r[2], r[3]), r[4], r[5]];
      });
    }).then(function (res) {
      var title = dayTitle(day);
      var blob = epub(title, res[2].concat(res[0], res[1]));
      var file = new File([blob], 'Daily Bread ' + day.date + '.epub', { type: 'application/epub+zip' });
      ebookFile = { date: day.date, file: file };
      b.classList.remove('is-busy');
      ebookDeliver(b, file);
    }).catch(function () {
      b.classList.remove('is-busy');
      ebookToast(b, 'Could not make the ebook just now', 2500);
    });
  });

  // Footer credits: open and close the full paragraph
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.credits-more');
    if (!b) return;
    var f = b.closest('.reader-footer'), open = !f.classList.contains('is-open');
    f.classList.toggle('is-open', open);
    b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? 'less' : 'more';
  });

  // ── Hebcal: Jewish calendar information (Diaspora schedule) ──
  // Data from Hebcal.com, CC BY 4.0. One request per month, cached for the visit.
  // If Hebcal cannot be reached, the page still shows everything from the reading plan.
  var HEBCAL_ISRAEL = false;      // set true to switch to the Israel schedule
  var hebcalCache = {};

  function hebcalMonth(y, m) {    // m = 1..12 → Promise<{ 'YYYY-MM-DD': [events] } | null>
    var key = y + '-' + String(m).padStart(2, '0');
    if (!hebcalCache[key]) {
      var last = new Date(y, m, 0).getDate();
      var url = 'https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=on&mod=on&nx=on&mf=on&ss=on&s=on&o=on&d=on' +
        '&leyning=off&i=' + (HEBCAL_ISRAEL ? 'on' : 'off') +
        '&start=' + key + '-01&end=' + key + '-' + last;
      hebcalCache[key] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }).then(function (data) {
        var byDate = {};
        (data.items || []).forEach(function (ev) {
          var d = String(ev.date).slice(0, 10);
          if (ev.title) ev.title = niceTitle(ev.title);   // site spellings (Hanukkah, Beresheet) from the start
          if (ev.memo) ev.memo = niceTitle(ev.memo);
          (byDate[d] = byDate[d] || []).push(ev);
        });
        return byDate;
      }).catch(function () { delete hebcalCache[key]; return null; });
    }
    return hebcalCache[key];
  }

  function hebcalDay(iso) {
    return hebcalMonth(+iso.slice(0, 4), +iso.slice(5, 7)).then(function (m) { return m ? (m[iso] || []) : null; });
  }

  // ── Hebcal days in the site's own words (Dec 2026) ──
  // Hebcal's own descriptions are long and written for a Jewish-calendar reference ("Tevet (טֵבֵת) is the 4th month of the
  // civil Hebrew year …"). Today says each day in one short, plain sentence a new reader can follow; John's own notes
  // (data/history.csv) still come first. Days the site leaves out altogether are in TODAY_SKIP.
  var TODAY_SKIP = /^Chag HaBanot\b/i;
  var ORD_WORDS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  var ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };
  function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function ordinalLong(n) { return n % 100 >= 11 && n % 100 <= 13 ? n + 'th' : n + (['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  function plainTitle(t) { return String(t || '').replace(/[‘’]/g, "'"); }   // Hebcal writes Tish’a B’Av
  // → { is: 'noun phrase' } ("Today is …") or { say: 'sentence' } ("Today the 7th candle … is lit this evening.");
  //   [[ ]] marks the day's name. null: no wording of our own (Hebcal's short description is used, if it is short).
  function friendlyEvent(title, dayNo) {
    var t = plainTitle(title).replace(/\s+\d{4}$/, '');
    var dm = t.match(/(?:\s*·)?\s+Day (\d)$/);
    if (dm) { dayNo = +dm[1]; t = t.slice(0, dm.index); }
    var m, n, ch = /\(CH''M\)/.test(t);
    if ((m = t.match(/^Rosh Chodesh\s*(.*)$/))) {
      var mo = m[1];
      var nm = '[[Rosh Chodesh' + (mo ? ' ' + mo : '') + ']] (New Moon)';
      var month = mo ? 'the Hebrew month of ' + mo : 'the new Hebrew month';
      if (dayNo === 1) return { is: 'the first of two days of ' + nm + ', when ' + month + ' begins' };
      if (dayNo === 2) return { is: 'the second day of ' + nm + ', the 1st of ' + month };
      return { is: nm + ', the 1st of ' + month };
    }
    if ((m = t.match(/^(\d+)(?:st|nd|rd|th) day of the Omer$/i))) {
      return { is: 'the [[' + ordinalLong(+m[1]) + ' day of the Omer]], counting toward Shavuot (Lev. 23:15–16)' };
    }
    if (/^Erev Rosh Hashana/.test(t)) return { say: '[[Rosh HaShanah]], the Jewish New Year and the biblical Feast of Trumpets, begins this evening' };
    if (/^Rosh Hashana II\b/.test(t)) return { is: 'the second day of [[Rosh HaShanah]], the Jewish New Year' };
    if (/^Rosh Hashana$/.test(t)) return { is: '[[Rosh HaShanah]], the Jewish New Year and the biblical Feast of Trumpets (Lev. 23:24)' };
    if (/^Erev Yom Kippur/.test(t)) return { say: '[[Yom Kippur]], the Day of Atonement, begins this evening with the Kol Nidre service and a 25-hour fast' };
    if (/^Yom Kippur$/.test(t)) return { is: '[[Yom Kippur]], the Day of Atonement (Lev. 16), the holiest day of the year, kept with fasting and prayer' };
    if (/^Erev Sukkot/.test(t)) return { say: '[[Sukkot]], the Feast of Tabernacles, begins this evening' };
    if (/Hoshana Raba/.test(t)) return { is: '[[Hoshana Rabbah]], the seventh and last day of Sukkot, the Feast of Tabernacles' };
    if ((m = t.match(/^Sukkot ([IVX]+)\b/)) && (n = ROMAN[m[1]])) {
      return { is: 'the ' + ORD_WORDS[n] + ' day of [[Sukkot]], the Feast of Tabernacles' + (ch ? ' (Chol HaMoed, the middle days of the feast)' : '') };
    }
    if (/^Sukkot$/.test(t)) return { is: '[[Sukkot]], the Feast of Tabernacles' };
    if (/^Shmini Atzeret/.test(t)) return { is: '[[Shemini Atzeret]], the Eighth Day of Assembly that closes the Feast of Tabernacles (Lev. 23:36)' };
    if (/^Erev Pesach/.test(t)) return { say: '[[Passover]] begins this evening with the Seder meal' };
    if ((m = t.match(/^Pesach ([IVX]+)\b/)) && (n = ROMAN[m[1]])) {
      if (n === 1) return { is: 'the first day of [[Passover]], the Feast of Unleavened Bread, remembering the Exodus from Egypt' };
      if (n === 7) return { is: 'the seventh day of [[Passover]], a festival Sabbath (Exod. 12:16)' };
      if (n === 8) return { is: 'the eighth and last day of [[Passover]], kept outside Israel' };
      return { is: 'the ' + ORD_WORDS[n] + ' day of [[Passover]], the Feast of Unleavened Bread' + (ch ? ' (Chol HaMoed, the middle days of the feast)' : '') };
    }
    if (/^Erev Shavuot/.test(t)) return { say: '[[Shavuot]], the Feast of Weeks (Pentecost), begins this evening' };
    if (/^Shavuot II\b/.test(t)) return { is: 'the second day of [[Shavuot]], the Feast of Weeks (Pentecost)' };
    if (/^Shavuot( I)?$/.test(t)) return { is: '[[Shavuot]], the Feast of Weeks (Pentecost), remembering the giving of the Torah at Sinai and the outpouring of the Holy Spirit (Acts 2)' };
    if (/^Erev Purim/.test(t)) return { say: '[[Purim]] begins this evening with the reading of the Book of Esther' };
    if (/^Purim$/.test(t)) return { is: '[[Purim]], the joyful feast remembering how the Jews of Persia were saved, as told in the Book of Esther' };
    if (/^Shushan Purim Katan/.test(t)) return { is: '[[Shushan Purim Katan]], the “little” Shushan Purim of a leap year' };
    if (/^Shushan Purim$/.test(t)) return { is: '[[Shushan Purim]], when Purim is kept in Jerusalem (Esther 9:18–19)' };
    if (/^Erev Tish'a B'Av/.test(t)) return { say: 'the [[Fast of the Ninth of Av]] (Tisha B’Av) begins this evening' };
    if (/^Swords of Iron/.test(t)) return { is: '[[Swords of Iron War Memorial Day]], when Israel remembers those killed on October 7 and the soldiers who fell in the war that followed' };
    if (/^Sigd\b/.test(t)) return { is: '[[Sigd]], a holiday of Ethiopian Jews, kept 50 days after Yom Kippur' };
    if (/^Hebrew Language Day/.test(t)) return { is: '[[Hebrew Language Day]] in Israel, on the birthday of Eliezer Ben-Yehuda' };
    if (/^Family Day/.test(t)) return { is: '[[Family Day]] (Yom HaMishpacha) in Israel' };
    if (/^Herzl Day/.test(t)) return { is: '[[Herzl Day]], remembering the Zionist leader Theodor Herzl' };
    if (/^Jabotinsky Day/.test(t)) return { is: '[[Jabotinsky Day]], remembering the Zionist leader Ze’ev Jabotinsky' };
    if (/^Ben-Gurion Day/.test(t)) return { is: '[[Ben-Gurion Day]], remembering David Ben-Gurion, Israel’s first Prime Minister' };
    if (/^Yitzhak Rabin Memorial/.test(t)) return { is: '[[Yitzhak Rabin Memorial Day]], remembering the Israeli Prime Minister' };
    if (/^Yom HaAliyah School/.test(t)) return { is: '[[Yom HaAliyah]] (Aliyah Day) as marked in Israeli schools' };
    return null;
  }
  // Hebcal's own description only when it is one short, plain sentence
  function shortMemo(memo) {
    var first = String(memo || '').trim().split(/\.\s+/)[0].replace(/\.$/, '');
    return first && first.length <= 110 && !/[֐-׿]/.test(first) ? first : '';
  }
  function friendlyHtml(f, lead) {   // lead: the "Today" span, or '' for a later line
    var esc = function (s) { return escapeAttr(s).replace(/\[\[([\s\S]*?)\]\]/g, '<span class="today-title">$1</span>'); };
    var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
    if (f.is) return lead ? lead + ' is ' + esc(f.is) + '.' : 'It is also ' + esc(f.is) + '.';
    return lead ? lead + ' ' + esc(f.say) + '.' : esc(cap(f.say)) + '.';
  }
  function friendlyText(f) {         // the tap-for-more note beside the weekday
    var s = (f.is || f.say).replace(/\[\[|\]\]/g, '');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  }
  // Hanukkah keeps John's settled wording (not a one-line friendlyEvent sentence)
  var HANUKKAH_ABOUT = 'the Festival of Dedication, also known as the Festival of Lights. The eight-day festival is observed by lighting ' +
    'the candles of a hanukkiah (menorah) in memory of the rededication of the Temple after it was defiled by the Greeks in the second century BCE.';
  function hanukkahText(title) {
    var t = String(title || '');
    var m = t.match(/^Hanukkah:\s*(\d)\s+Candles?\b/i);
    if (m) return +m[1] === 1 ? 'Hanukkah begins in the evening, ' + HANUKKAH_ABOUT
      : 'the ' + ordinal(+m[1]) + ' day of Hanukkah begins in the evening, ' + HANUKKAH_ABOUT;
    if (/^Hanukkah:\s*8th Day\b/i.test(t)) return 'is the 8th and last day of Hanukkah, ' + HANUKKAH_ABOUT;
    return '';
  }

  // ── Swedish interface (Dec 2026): the TODAY box, Today in History and the Shabbat times in Swedish ──
  // John's notes and history entries carry their Swedish text (history.csv text_sv → "sv"); the Shabbat blurbs are
  // the day file's "about_sv". Hebcal days get the same short sentences as in English, in Swedish.
  function svUI() { return !!(window.DBI18N && DBI18N.lang && DBI18N.lang() === 'sv'); }
  function i18nReady() {           // i18n.js is deferred: wait until it knows the reader's language
    return new Promise(function (res) {
      var go = function () { (window.DBI18N && DBI18N.ready ? DBI18N.ready : Promise.resolve()).then(res, res); };
      if (window.DBI18N || document.readyState !== 'loading') go(); else document.addEventListener('DOMContentLoaded', go);
    });
  }
  var SV_ORD = ['', 'första', 'andra', 'tredje', 'fjärde', 'femte', 'sjätte', 'sjunde', 'åttonde'];
  var SV_WEEKDAYS = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'sabbat'];
  function svFriendlyEvent(title, dayNo) {   // as friendlyEvent: { is: '…' } ("Idag är det …") or { say: '…' } (a sentence)
    var t = plainTitle(title).replace(/\s+\d{4}$/, '');
    var dm = t.match(/(?:\s*·)?\s+Day (\d)$/);
    if (dm) { dayNo = +dm[1]; t = t.slice(0, dm.index); }
    var m, n, ch = /\(CH''M\)/.test(t), CHM = ' (Chol HaMoed, högtidens mellandagar)';
    if ((m = t.match(/^Rosh Chodesh\s*(.*)$/))) {
      var mo = m[1], nm = '[[Rosh Chodesh' + (mo ? ' ' + mo : '') + ']] (nymånad)';
      var month = mo ? 'den hebreiska månaden ' + mo : 'den nya hebreiska månaden';
      if (dayNo === 1) return { is: 'första dagen av två av ' + nm + ', när ' + month + ' börjar' };
      if (dayNo === 2) return { is: 'andra dagen av ' + nm + ', den 1:a i ' + month };
      return { is: nm + ', den 1:a i ' + month };
    }
    if ((m = t.match(/^(\d+)(?:st|nd|rd|th) day of the Omer$/i))) return { is: '[[dag ' + m[1] + ' i Omer-räkningen]], fram mot Shavuot (3 Mos. 23:15–16)' };
    if (/^Erev Rosh Hashana/.test(t)) return { say: 'I kväll börjar [[Rosh HaShana]], det judiska nyåret och den bibliska basunhögtiden' };
    if (/^Rosh Hashana II\b/.test(t)) return { is: 'andra dagen av [[Rosh HaShana]], det judiska nyåret' };
    if (/^Rosh Hashana$/.test(t)) return { is: '[[Rosh HaShana]], det judiska nyåret och den bibliska basunhögtiden (3 Mos. 23:24)' };
    if (/^Erev Yom Kippur/.test(t)) return { say: 'I kväll börjar [[Jom Kippur]], försoningsdagen, med Kol Nidre-gudstjänsten och en 25 timmar lång fasta' };
    if (/^Yom Kippur$/.test(t)) return { is: '[[Jom Kippur]], försoningsdagen (3 Mos. 16), årets heligaste dag, som hålls med fasta och bön' };
    if (/^Erev Sukkot/.test(t)) return { say: 'I kväll börjar [[Sukkot]], lövhyddohögtiden' };
    if (/Hoshana Raba/.test(t)) return { is: '[[Hoshana Rabba]], den sjunde och sista dagen av Sukkot, lövhyddohögtiden' };
    if ((m = t.match(/^Sukkot ([IVX]+)\b/)) && (n = ROMAN[m[1]])) return { is: SV_ORD[n] + ' dagen av [[Sukkot]], lövhyddohögtiden' + (ch ? CHM : '') };
    if (/^Sukkot$/.test(t)) return { is: '[[Sukkot]], lövhyddohögtiden' };
    if (/^Shmini Atzeret/.test(t)) return { is: '[[Shemini Atzeret]], den åttonde dagens högtidssammankomst som avslutar lövhyddohögtiden (3 Mos. 23:36)' };
    if (/^Erev Pesach/.test(t)) return { say: 'I kväll börjar [[påskhögtiden]] (Pesach) med sedermåltiden' };
    if ((m = t.match(/^Pesach ([IVX]+)\b/)) && (n = ROMAN[m[1]])) {
      if (n === 1) return { is: 'första dagen av [[påskhögtiden]] (Pesach), det osyrade brödets högtid, till minne av uttåget ur Egypten' };
      if (n === 7) return { is: 'sjunde dagen av [[påskhögtiden]] (Pesach), en högtidssabbat (2 Mos. 12:16)' };
      if (n === 8) return { is: 'åttonde och sista dagen av [[påskhögtiden]] (Pesach), som hålls utanför Israel' };
      return { is: SV_ORD[n] + ' dagen av [[påskhögtiden]] (Pesach), det osyrade brödets högtid' + (ch ? CHM : '') };
    }
    if (/^Erev Shavuot/.test(t)) return { say: 'I kväll börjar [[Shavuot]], veckohögtiden (pingst)' };
    if (/^Shavuot II\b/.test(t)) return { is: 'andra dagen av [[Shavuot]], veckohögtiden (pingst)' };
    if (/^Shavuot( I)?$/.test(t)) return { is: '[[Shavuot]], veckohögtiden (pingst), till minne av när Toran gavs på Sinai och när den helige Ande utgöts (Apg. 2)' };
    if (/^Erev Purim/.test(t)) return { say: 'I kväll börjar [[Purim]] med läsningen av Esters bok' };
    if (/^Purim$/.test(t)) return { is: '[[Purim]], den glada högtiden till minne av hur judarna i Persien räddades, så som Esters bok berättar' };
    if (/^Shushan Purim Katan/.test(t)) return { is: '[[Shushan Purim Katan]], skottårets ”lilla” Shushan Purim' };
    if (/^Shushan Purim$/.test(t)) return { is: '[[Shushan Purim]], då Purim firas i Jerusalem (Est. 9:18–19)' };
    if (/^Erev Tish'a B'Av/.test(t)) return { say: 'I kväll börjar [[fastan den nionde Av]] (Tisha BeAv)' };
    if (/^Swords of Iron/.test(t)) return { is: '[[minnesdagen för kriget Järnsvärd]], när Israel minns dem som dödades den 7 oktober och soldaterna som stupade i kriget som följde' };
    if (/^Sigd\b/.test(t)) return { is: '[[Sigd]], en högtid för etiopiska judar, som firas 50 dagar efter Jom Kippur' };
    if (/^Hebrew Language Day/.test(t)) return { is: '[[hebreiska språkets dag]] i Israel, på Eliezer Ben-Yehudas födelsedag' };
    if (/^Family Day/.test(t)) return { is: '[[familjens dag]] (Jom HaMishpacha) i Israel' };
    if (/^Herzl Day/.test(t)) return { is: '[[Herzldagen]], till minne av den sionistiske ledaren Theodor Herzl' };
    if (/^Jabotinsky Day/.test(t)) return { is: '[[Jabotinskydagen]], till minne av den sionistiske ledaren Ze’ev Jabotinsky' };
    if (/^Ben-Gurion Day/.test(t)) return { is: '[[Ben-Gurion-dagen]], till minne av David Ben-Gurion, Israels förste premiärminister' };
    if (/^Yitzhak Rabin Memorial/.test(t)) return { is: '[[minnesdagen för Yitzhak Rabin]], Israels premiärminister' };
    if (/^Yom HaAliyah School/.test(t)) return { is: '[[Jom HaAliyah]] (alijadagen) så som den uppmärksammas i israeliska skolor' };
    return null;
  }
  function svFriendlyHtml(f, lead) {
    var esc = function (s) { return escapeAttr(s).replace(/\[\[([\s\S]*?)\]\]/g, '<span class="today-title">$1</span>'); };
    if (f.is) return lead ? lead + ' är det ' + esc(f.is) + '.' : 'Det är också ' + esc(f.is) + '.';
    return (lead ? lead + ' ' + esc(f.say.replace(/^I kväll /, 'på kvällen ')) : esc(f.say)) + '.';
  }
  function svFriendlyText(f) {
    var s = (f.is ? 'Det är ' + f.is : f.say).replace(/\[\[|\]\]/g, '');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  }
  var HANUKKAH_ABOUT_SV = 'invigningens högtid, som också kallas ljusens högtid. Den åtta dagar långa högtiden firas genom att man tänder ljusen i en ' +
    'hanukkia (menora) till minne av att Templet invigdes på nytt efter att grekerna hade vanhelgat det på 100-talet f.v.t.';
  function svHanukkah(title) {      // a whole sentence: "I kväll börjar Hanukkahs 4:e dag, …"
    var m = String(title || '').match(/^Hanukkah:\s*(\d)\s+Candles?\b/i);
    if (m) return +m[1] === 1 ? 'I kväll börjar Hanukkah, ' + HANUKKAH_ABOUT_SV : 'I kväll börjar Hanukkahs ' + m[1] + ':e dag, ' + HANUKKAH_ABOUT_SV;
    if (/^Hanukkah:\s*8th Day\b/i.test(String(title || ''))) return 'Det är Hanukkahs 8:e och sista dag, ' + HANUKKAH_ABOUT_SV;
    return '';
  }
  // HERREN / HERRENS in Swedish notes follow the Divine Name setting, as in the Swedish Bible text
  function svRich(s) {
    return escapeAttr(String(s).trim()).replace(/(?<![A-Za-zÅÄÖåäö])(HERRENS|HERREN)(?![A-Za-zÅÄÖåäö])/g, '<span class="lord">$1</span>');
  }

  function niceTitle(t) {           // Hebcal spells it Bereshit and Chanukah; this site uses Beresheet and Hanukkah
    return String(t).replace(/\bBereshit\b/g, 'Beresheet').replace(/\bC?hanu?kk?ah\b/gi, 'Hanukkah');
  }

  // ── Shabbat times by location ────────────────────────────────
  var CITIES = [
    ['Jerusalem', 31.7683, 35.2137, 'Asia/Jerusalem', 40],
    ['Tel Aviv', 32.0853, 34.7818, 'Asia/Jerusalem', 18],
    ['Haifa', 32.7940, 34.9896, 'Asia/Jerusalem', 30],
    ['Beersheba', 31.2518, 34.7913, 'Asia/Jerusalem', 18],
    ['Tiberias', 32.7922, 35.5312, 'Asia/Jerusalem', 18],
    ['New York', 40.7128, -74.0060, 'America/New_York', 18],
    ['Atlanta', 33.7490, -84.3880, 'America/New_York', 18],
    ['Miami', 25.7617, -80.1918, 'America/New_York', 18],
    ['Chicago', 41.8781, -87.6298, 'America/Chicago', 18],
    ['Des Moines', 41.5868, -93.6250, 'America/Chicago', 18],
    ['Dallas', 32.7767, -96.7970, 'America/Chicago', 18],
    ['Denver', 39.7392, -104.9903, 'America/Denver', 18],
    ['Los Angeles', 34.0522, -118.2437, 'America/Los_Angeles', 18],
    ['Toronto', 43.6532, -79.3832, 'America/Toronto', 18],
    ['São Paulo', -23.5505, -46.6333, 'America/Sao_Paulo', 18],
    ['London', 51.5074, -0.1278, 'Europe/London', 18],
    ['Amsterdam', 52.3676, 4.9041, 'Europe/Amsterdam', 18],
    ['Paris', 48.8566, 2.3522, 'Europe/Paris', 18],
    ['Berlin', 52.5200, 13.4050, 'Europe/Berlin', 18],
    ['Copenhagen', 55.6761, 12.5683, 'Europe/Copenhagen', 18],
    ['Oslo', 59.9139, 10.7522, 'Europe/Oslo', 18],
    ['Stockholm', 59.3293, 18.0686, 'Europe/Stockholm', 18],
    ['Helsinki', 60.1699, 24.9384, 'Europe/Helsinki', 18],
    ['Johannesburg', -26.2041, 28.0473, 'Africa/Johannesburg', 18],
    ['Sydney', -33.8688, 151.2093, 'Australia/Sydney', 18],
    ['Melbourne', -37.8136, 144.9631, 'Australia/Melbourne', 18]
  ];
  var DEFAULT_LOC = { mode: 'city', name: 'Jerusalem', lat: 31.7683, lon: 35.2137, tzid: 'Asia/Jerusalem', b: 40 };
  var autoLoc = null;   // position found this visit

  function chosenLocation() {
    var l = settings.location;
    if (l && l.mode === 'auto') return autoLoc || null;
    if (l && l.mode === 'city' && typeof l.lat === 'number') return l;
    return autoLoc || DEFAULT_LOC;
  }

  function locateMe(ask) {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) return resolve(null);
      var go = function () {
        navigator.geolocation.getCurrentPosition(function (pos) {
          autoLoc = { mode: 'auto', name: 'your location', lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4),
            tzid: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', b: 18 };
          resolve(autoLoc);
        }, function () { resolve(null); }, { maximumAge: 6 * 3600 * 1000, timeout: 10000 });
      };
      if (ask) return go();
      // Without asking: only use the location if this site was already allowed it
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then(function (st) {
          if (st.state === 'granted') go(); else resolve(null);
        }).catch(function () { resolve(null); });
      } else resolve(null);
    });
  }

  var shabbatCache = {};
  function shabbatTimes(iso, loc) {
    var key = iso + '|' + loc.lat + ',' + loc.lon;
    if (!shabbatCache[key]) {
      var url = 'https://www.hebcal.com/shabbat?cfg=json&geo=pos&M=on&leyning=off' +
        '&latitude=' + loc.lat + '&longitude=' + loc.lon + '&tzid=' + encodeURIComponent(loc.tzid) +
        '&b=' + (loc.b || 18) + '&i=' + (HEBCAL_ISRAEL ? 'on' : 'off') +
        '&gy=' + +iso.slice(0, 4) + '&gm=' + +iso.slice(5, 7) + '&gd=' + +iso.slice(8, 10);
      shabbatCache[key] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }).then(function (data) {
        var out = { candles: {}, havdalah: {} };      // 'YYYY-MM-DD' → 'HH:MM'
        (data.items || []).forEach(function (ev) {
          var d = String(ev.date).slice(0, 10), t = String(ev.date).slice(11, 16);
          if (ev.category === 'candles' && t) out.candles[d] = t;
          if (ev.category === 'havdalah' && t) out.havdalah[d] = t;
        });
        return out;
      }).catch(function () { delete shabbatCache[key]; return null; });
    }
    return shabbatCache[key];
  }

  // mevarchim (Shabbat Mevarchim, "… Molad Tevet: …") is not shown as Hebcal gives it; Today says it in its own words, inline (mevarchimLine)
  var CATEGORY_SKIP = { hebdate: 1, parashat: 1, mevarchim: 1 };
  var WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbat'];
  // "This Shabbat, special prayers are said in synagogue asking for God's blessing on the new month of Tevet,
  //  which starts next week with Rosh Chodesh (New Moon) on Thursday and Friday." Days from Hebcal's own Rosh Chodesh entries.
  function mevarchimLine(iso, month, sv) {
    var d = new Date(iso + 'T12:00:00'), nx = new Date(d); nx.setDate(nx.getDate() + 8);
    var months = [hebcalMonth(d.getFullYear(), d.getMonth() + 1)];
    if (nx.getMonth() !== d.getMonth()) months.push(hebcalMonth(nx.getFullYear(), nx.getMonth() + 1));
    return Promise.all(months).then(function (maps) {
      var days = [];
      for (var k = 1; k <= 8; k++) {
        var t = new Date(d); t.setDate(t.getDate() + k);
        var key = isoOf(t.getFullYear(), t.getMonth() + 1, t.getDate());
        maps.forEach(function (m) {
          ((m && m[key]) || []).forEach(function (ev) {
            if (ev.category === 'roshchodesh' && niceTitle(ev.title) === 'Rosh Chodesh ' + month && days.indexOf(WEEKDAYS_EN[t.getDay()]) < 0) days.push(WEEKDAYS_EN[t.getDay()]);
          });
        });
      }
      if (!days.length) return null;   // cannot be sure of the day: say nothing
      if (sv) {
        var svd = days.map(function (w) { return SV_WEEKDAYS[WEEKDAYS_EN.indexOf(w)]; });
        return 'Denna sabbat ber man i synagogan särskilda böner om Guds välsignelse över den nya månaden ' + month +
          ', som börjar nästa vecka ' + (svd.length > 1 ? 'med Rosh Chodesh (nymånad) på ' + svd.join(' och ') : 'på ' + svd[0]) + '.';
      }
      return 'This Shabbat, special prayers are said in synagogue asking for God\u2019s blessing on the new month of ' + month +
        ', which starts next week ' + (days.length > 1 ? 'with Rosh Chodesh (New Moon) on ' + days.join(' and ') : 'on ' + days[0]) + '.';
    });
  }

  // ── Special days beside the weekday: "Monday, Rosh Chodesh Day 2" (tap for Hebcal's explanation) ──
  var dayEvents = [];
  function shortEvent(title) {   // on Shabbat, "Shabbat Machar Chodesh" reads "Shabbat, Machar Chodesh"
    return title.replace(/^Shabbat\s+/, '');
  }
  function svShortEvent(title) {   // the weekday line's holiday names in Swedish (Dec 2026)
    var t = shortEvent(niceTitle(plainTitle(title))).replace(/\s+\d{4}$/, ''), m;
    if ((m = t.match(/^Hanukkah:\s*(\d)\s+Candles?/i))) return 'Hanukkah, ' + m[1] + ' ljus';
    if (/^Hanukkah:\s*8th Day/i.test(t)) return 'Hanukkah, 8:e dagen';
    if ((m = t.match(/^(\d+)(?:st|nd|rd|th) day of the Omer$/i))) return 'Dag ' + m[1] + ' i Omer-räkningen';
    if ((m = t.match(/^Erev (.+)$/))) return svShortEvent(m[1]) + ' afton';
    if ((m = t.match(/^(.+?)(?:,| ·)? Day (\d)$/))) return svShortEvent(m[1]) + ', dag ' + m[2];
    var R = ROMAN, CHM = /\s*\(CH''M\)/;
    if ((m = t.replace(CHM, '').match(/^(Sukkot|Pesach|Shavuot|Rosh Hashana) ([IVX]+)$/)) && R[m[2]]) return svShortEvent(m[1]) + ' dag ' + R[m[2]];
    var N = { 'Rosh Hashana': 'Rosh HaShana', 'Yom Kippur': 'Jom Kippur', 'Sukkot': 'Sukkot', 'Shmini Atzeret': 'Shemini Atzeret',
      'Simchat Torah': 'Simchat Torah', 'Pesach': 'Pesach', 'Shavuot': 'Shavuot', 'Purim': 'Purim', 'Shushan Purim': 'Shushan Purim',
      "Tish'a B'Av": 'Tisha BeAv', 'Tu BiShvat': 'Tu BiShvat', "Tu B'Av": 'Tu BeAv', 'Lag BaOmer': 'Lag BaOmer',
      'Tzom Gedaliah': 'Gedaljas fasta', 'Asara B\'Tevet': 'Fastan i Tevet', "Tzom Tammuz": 'Fastan i Tamuz', "Ta'anit Esther": 'Esters fasta',
      "Ta'anit Bechorot": 'De förstföddas fasta', 'Yom HaShoah': 'Jom HaShoa', 'Yom HaZikaron': 'Jom HaZikaron',
      "Yom HaAtzma'ut": 'Jom HaAtzmaut', 'Yom Yerushalayim': 'Jom Jerushalajim', 'Pesach Sheni': 'Pesach sheni',
      'Hoshana Raba': 'Hoshana Rabba', 'Leil Selichot': 'Leil Slichot', 'Purim Katan': 'Purim Katan', 'Chag HaBanot': 'Chag HaBanot',
      'Yom Kippur Katan': 'Jom Kippur Katan', 'Rosh Hashana LaBehemot': 'Djurens nyår', 'Yom HaAliyah': 'Jom HaAliyah' };
    if (N[t]) return N[t];
    if ((m = t.match(/^Rosh Chodesh (.+)$/))) return 'Rosh Chodesh ' + m[1];
    return t;
  }
  function planEvents(day) {     // from the reading plan, before Hebcal answers (or if it cannot be reached)
    var o = day.occasion;
    if (!o || o === 'Shabbat' || /^Shabbat,/.test(o)) return [];
    return [{ title: o, he: '', memo: PLAN_MEMOS[o] || '' }];
  }
  // Occasions in the plan that Hebcal does not describe
  var PLAN_MEMOS = {
    'Shabbat Machar Chodesh': 'The Sabbath that falls on the day before Rosh Chodesh. Its special Haftarah, 1 Samuel 20:18–42, ' +
      'begins: “Tomorrow is the New Moon.”'
  };
  var PLAN_MEMOS_SV = {
    'Shabbat Machar Chodesh': 'Sabbaten som infaller dagen före Rosh Chodesh. Dess särskilda haftara, 1 Samuelsboken 20:18–42, ' +
      'börjar: ”I morgon är det nymånad.”'
  };
  function dayEventsHtml(list) {
    dayEvents = list;
    return list.map(function (ev, i) {
      return ', <button type="button" class="day-event" data-ev="' + i + '"' + (ev.memo ? '' : ' disabled') + '>' +
        escapeAttr(document.documentElement.hasAttribute('data-rtl') && ev.he ? ev.he : svUI() ? svShortEvent(ev.title) : shortEvent(ev.title)) + '</button>';   // Hebrew interface: Hebcal's Hebrew name
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.day-event');
    if (!b) return;
    var ev = dayEvents[+b.getAttribute('data-ev')];
    if (!ev || !ev.memo) return;
    if (popFor === b && !pop.hidden) { closePop(); return; }
    if (popFor && popFor !== b) popFor.setAttribute('aria-expanded', 'false');
    popFor = b; pinned = true;
    b.setAttribute('aria-expanded', 'true');
    pop.classList.remove('wd-pop');
    pop.innerHTML = '<span class="pv-ref">' + escapeAttr(ev.title) + (ev.he ? ' <span class="he">' + escapeAttr(ev.he) + '</span>' : '') + '</span>' +
      '<span class="pv-text ev-text">' + escapeAttr(ev.memo.trim()) + '</span>' +
      (ev.link ? '<a class="pv-open" href="' + escapeAttr(ev.link) + '" target="_blank" rel="noopener">Hebcal.com &rarr;</a>' : '');
    placePop(b);
  });

  // One line of the TODAY box in Swedish (lead: the "Idag" span, or '' for a later line)
  function svTodayLine(it, lead, day) {
    if (it.own) return '<p class="own-note">' + (lead ? lead + ' ' : '') + svRich(it.own) + '</p>';
    var hk = svHanukkah(it.title);
    if (hk) return '<p>' + (lead ? lead + ' ' + escapeAttr(hk.replace(/^I kväll /, 'på kvällen ').replace(/^Det är /, 'är det ')) : escapeAttr(hk)) + '</p>';
    if (it.parasha) {
      var pname = day.parsha && day.parsha.name ? day.parsha.name : it.title.replace(/^Parashat\s+/, '');
      var pm = day.parsha && day.parsha.meaning ? window.DBI18N.t('(' + day.parsha.meaning + ')') : '';
      return '<p>' + (lead ? lead + ' läses' : 'Idag läses') + ' veckans Toratext <em class="today-title">' + escapeAttr(pname) + '</em>' +
        (pm ? ' ' + escapeAttr(pm) : '') + ' i synagogor över hela världen.</p>';
    }
    var fr = svFriendlyEvent(it.title);
    if (fr) return '<p>' + svFriendlyHtml(fr, lead) + '</p>';
    return '<p>' + (lead ? lead + ' är det ' : 'Det är också ') + '<span class="today-title">' + escapeAttr(it.title) + '</span>.</p>';
  }

  // "Today" information: shown only when there is something to say
  // (a holiday, Rosh Chodesh, a special Shabbat, candle lighting or havdalah).
  function fillToday(day) {
    var box = document.getElementById('today-box');
    if (!box) return;
    box.hidden = true;
    var isShabbat = new Date(day.date + 'T12:00:00').getDay() === 6;
    var occasion = day.occasion && day.occasion !== 'Shabbat' ? day.occasion : '';
    Promise.all([hebcalDay(day.date), historyFor(day), i18nReady()]).then(function (res) {
      var events = res[0], mine = res[1], sv = svUI();
      if (!document.body.contains(box)) return;
      fillHistory(day, mine.history, mine.prompts);
      // John's own note for a day Hebcal names replaces Hebcal's description
      var notes = mine.notes.map(function (n) { return { text: sv && n.sv ? n.sv : n.text, hebcal: plainTitle(DBHistory.hebcalTitle(n)).toLowerCase(), used: false }; });
      function noteFor(title) {
        var t = plainTitle(title).toLowerCase();
        for (var k = 0; k < notes.length; k++) if (notes[k].hebcal && t.indexOf(notes[k].hebcal) === 0) return notes[k];
        return null;
      }
      var items = [], mevarchim = null;
      (events || []).forEach(function (ev) {
        if (ev.category === 'mevarchim' && isShabbat) {
          var mm = String(ev.title).match(/^Mevarchim Chodesh\s+(.+)$/);
          if (mm) mevarchim = { month: mm[1], he: ev.hebrew || '' };   // own paragraph after the Shabbat times
          return;
        }
        if (CATEGORY_SKIP[ev.category] && !(isShabbat && ev.category === 'parashat')) return;
        if (TODAY_SKIP.test(plainTitle(ev.title))) return;
        if (ev.category === 'omer' && /^33rd\b/.test(ev.title)) return;   // Lag BaOmer says it already
        items.push({ title: niceTitle(ev.title), he: ev.hebrew || '', memo: ev.memo || '', parasha: ev.category === 'parashat' });
      });
      // Occasions from the plan that Hebcal does not list (e.g. Shabbat Machar Chodesh)
      if (occasion) {
        var words = occasion.toLowerCase().split(' ').slice(0, 2).join(' ');
        var match = null;
        items.forEach(function (it) { if (!match && it.title.toLowerCase().indexOf(words) === 0) match = it; });
        var dayNo = occasion.match(/\bDay \d\b/);
        if (match && dayNo) match.title += ' · ' + dayNo[0];
        if (!match || !events) items.unshift({ title: occasion, he: '', memo: '' });
      }
      if (events) {
        var special = [], plan0 = planEvents(day)[0];
        events.forEach(function (ev) {
          if (ev.category !== 'holiday' && ev.category !== 'roshchodesh') return;
          var t = niceTitle(ev.title), orig = t, dayNo = 0;
          if (TODAY_SKIP.test(plainTitle(t))) return;
          if (plan0 && /\bDay \d\b/.test(plan0.title) && t.toLowerCase().indexOf(plan0.title.split(' Day')[0].toLowerCase()) === 0) {
            dayNo = +plan0.title.match(/\bDay (\d)\b/)[1]; t = plan0.title;
          }
          var own = noteFor(t);
          var hk0 = own ? '' : sv ? svHanukkah(t) : hanukkahText(t);   // the tap-for-more note beside the weekday says it the same way
          if (hk0 && !sv) hk0 = /^is /.test(hk0) ? 'Today ' + hk0 : hk0.charAt(0).toUpperCase() + hk0.slice(1);
          var fr = own || hk0 ? null : sv ? svFriendlyEvent(orig, dayNo) : friendlyEvent(orig, dayNo);   // the tap-for-more note says it the same way as Today
          special.push({ title: t, he: ev.hebrew || '', memo: own ? own.text : hk0 || (fr ? (sv ? svFriendlyText(fr) : friendlyText(fr)) : (sv ? '' : ev.memo || '')), link: own || sv ? '' : (ev.link || '') });
          if (ev.yomtov) {
            ['page-date', 'page-weekday'].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.add('is-holy'); });
          }
        });
        if (plan0 && !special.some(function (x) { return x.title.toLowerCase().indexOf(plan0.title.toLowerCase().split(' ').slice(0, 2).join(' ')) === 0; })) {
          var own0 = noteFor(plan0.title);
          if (own0) plan0 = { title: plan0.title, he: plan0.he, memo: own0.text };
          else if (sv) plan0 = { title: plan0.title, he: plan0.he, memo: PLAN_MEMOS_SV[plan0.title] || '' };
          special.unshift(plan0);
        }
        var holder = document.getElementById('day-events');
        if (holder) holder.innerHTML = dayEventsHtml(special);
      }
      // The note's own wording names the day ("Shabbat Zachor (Sabbath of Remembrance) is …"), so it stands alone
      items.forEach(function (it) {
        var own = noteFor(it.title);
        if (own) { it.own = own.text; own.used = true; }
      });
      notes.forEach(function (n) { if (!n.used) items.push({ own: n.text }); });
      var label = 'Today';
      // Hebrew interface: Hebcal's Hebrew names only; the English notes (John's own, the Shabbat "about" paragraphs)
      // wait for their translation
      var heUI = document.documentElement.hasAttribute('data-rtl');
      if (heUI) { label = 'היום'; items = items.filter(function (it) { return !it.own; }); }
      if (sv) label = 'Idag';
      var html = items.map(function (it, i) {
        if (sv) return svTodayLine(it, i === 0 ? '<span class="lead">' + label + '</span>' : '', day);
        if (heUI) {
          var hl = i === 0 ? '<span class="lead">' + label + '</span> ' : '';
          if (it.parasha) return '<p>' + hl + 'קוראים בבתי הכנסת ברחבי העולם את ' + escapeAttr(it.he || ('פרשת ' + it.title.replace(/^Parashat\s+/, ''))) + '.</p>';
          return '<p>' + hl + '<span class="today-title">' + escapeAttr(it.he || it.title) + '</span>.</p>';
        }
        var lead = i === 0 ? '<span class="lead">' + label + '</span> ' : '';
        if (it.own) return '<p class="own-note">' + lead + richText(i === 0 ? afterLead(it.own) : it.own) + '</p>';
        // "Today is the first of two days of Rosh Chodesh Tevet (New Moon) …" / "The 7th candle of Hanukkah … is lit this evening."
        // "Today the 4th day of Hanukkah begins in the evening, the Festival of Dedication …" (John's settled wording)
        var hk = hanukkahText(it.title);
        if (hk) {
          if (!lead) hk = /^is /.test(hk) ? 'It ' + hk : hk.charAt(0).toUpperCase() + hk.slice(1);
          return '<p>' + lead + hk + '</p>';
        }
        var fr = !it.parasha && friendlyEvent(it.title);
        if (fr) return '<p>' + friendlyHtml(fr, lead.replace(/ $/, '')) + '</p>';
        // "Today the Torah portion Noach (Noah) is read in synagogues around the world."
        if (it.parasha) {
          // Same form as the header: "Torah Portion: Lech Lecha (Go Forth)", name in italics
          var pname = day.parsha && day.parsha.name ? day.parsha.name : it.title.replace(/^Parashat\s+/, '');
          var pmean = day.parsha && day.parsha.meaning ? ' (' + escapeAttr(day.parsha.meaning) + ')' : '';
          return '<p>' + lead + (lead ? 'the' : 'The') + ' Torah portion <em class="today-title">' + escapeAttr(pname) + '</em>' + pmean +
            ' is read in synagogues around the world.</p>';
        }
        // Anything else: the name, and Hebcal's description only when it is one short sentence
        var sm = shortMemo(it.memo);
        return '<p>' + (lead ? lead + 'is ' : 'It is also ') +
          '<span class="today-title">' + escapeAttr(it.title) + '</span>' + (sm ? ' — ' + escapeAttr(sm) : '') + '.</p>';
      });
      // All the Today lines run on as one paragraph; the Haftarah/Apostles "about" paragraphs below stay separate
      html = html.filter(Boolean).map(function (h) {
        return h.replace(/^<p class="own-note">([\s\S]*)<\/p>$/, '<span class="own-note-inline">$1</span>').replace(/^<p>([\s\S]*)<\/p>$/, '$1');
      });
      html = html.length ? '<p>' + html.join(' ') + '</p>' : '';

      // Shabbat/havdalah times run on in the same paragraph as the last Today line (no line break)
      var shabbatSpan = '<span class="shabbat-line" id="shabbat-line" hidden></span>';
      var lastP = html.lastIndexOf('</p>');
      // Shabbat Mevarchim runs on in the same paragraph too, before the Shabbat times
      var mevSpan = !mevarchim ? '' : heUI ? (mevarchim.he ? '<span class="today-title">' + escapeAttr(mevarchim.he) + '</span>. ' : '')
        : '<span class="mevarchim-line" data-month="' + escapeAttr(mevarchim.month) + '" hidden></span> ';
      html = lastP >= 0 ? html.slice(0, lastP) + ' ' + mevSpan + shabbatSpan + html.slice(lastP)
        : '<p>' + mevSpan + shabbatSpan + '</p>';
      // Shabbat / Yom Tov: how the Haftarah and the Apostles reading connect (day file "about"), then any note
      var about = sv && day.about_sv ? day.about_sv : day.about;
      if (about && about.length && !heUI) {
        html += about.map(function (para) { return '<p class="today-about">' + (sv && day.about_sv ? svRich(para) : richText(para)) + '</p>'; }).join('');
      }
      box.innerHTML = html;
      Array.prototype.forEach.call(box.querySelectorAll('.mevarchim-line'), function (p) {
        mevarchimLine(day.date, p.getAttribute('data-month'), sv).then(function (text) {
          if (!text || !document.body.contains(p)) return;
          p.textContent = text; p.hidden = false;
        });
      });
      applyDivineName(box);
      box.hidden = !items.length && !(day.about && day.about.length && !heUI);
      drawShabbat(day.date);
    });
  }

  // ── "This day" notes and "Today in History" (data/history.json, built from data/history.csv) ──
  var historyData = null;
  function historyFor(day) {
    if (KIDS) return Promise.resolve({ notes: [], history: day.note ? [{ text: day.note, sv: day.note_sv }] : [], prompts: day.prompts || [] });
    // (Swedish: each entry's "sv" text is used by fillToday and fillHistory when the interface is Swedish)
    if (!window.DBHistory) return Promise.resolve({ notes: [], history: [] });
    if (!historyData) historyData = getJSON('data/history.json').catch(function () { historyData = null; return { entries: [] }; });
    return historyData.then(function (data) {
      return DBHistory.forDay(data, day.date, { israel: HEBCAL_ISRAEL, parsha: day.parsha && day.parsha.name });
    });
  }
  // Text as written; LORD follows the Divine Name setting
  function richText(s) {
    return escapeAttr(String(s).trim()).replace(/\bLORD\b/g, '<span class="lord">Lord</span>');
  }
  // After a lead the text reads on as one sentence: "Today the Fast of Tamuz is …",
  // "Today in History was the death of …", "Today in History Moses ascends Sinai …"
  var NOUN_START = /^(Birth and death of|Birth of|Death of|Possible beginning of|Possible date of|Confession of|The martyrdom of|The circumcision of|The fast of the|The official (?:start|end) of)\b/;
  var PLAIN_START = /^(The|During|In|At|After|Under|To|Two|Waters?|New|Barley|It|Possible|A|An)\b/;
  function afterLead(text, history) {
    text = String(text).trim();
    if (history) {
      if (NOUN_START.test(text)) return 'was ' + (/^The /.test(text) ? 't' : 'the ' + text.charAt(0).toLowerCase()) + text.slice(1);
      if (/^(Kristallnacht|Yom HaMeyuchas)\b/.test(text)) return 'was ' + text;
    }
    return PLAIN_START.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
  }
  var KIDS_PROMPTS_SV = {   // the Kids journal's questions in Swedish (Dagligt bröd Junior)
    'What verse spoke to you most today and why?': 'Vilken vers talade mest till dig i dag, och varför?',
    'Did you learn something about God?': 'Lärde du dig något om Gud?',
    'Did you learn something you need to do in your life?': 'Lärde du dig något som du behöver göra i ditt liv?',
    'What verse spoke to you most today?': 'Vilken vers talade mest till dig i dag?',
    "How does the Haftarah connect to this week's Torah Portion?": 'Hur hänger haftaran ihop med veckans Toratext?',
    "How do the Apostles connect to this week's Torah Portion?": 'Hur hänger läsningen ur Apostlarna ihop med veckans Toratext?',
    'How does the Haftarah connect to this special Shabbat?': 'Hur hänger haftaran ihop med den här särskilda sabbaten?',
    'How do the Apostles connect to this special day?': 'Hur hänger läsningen ur Apostlarna ihop med den här särskilda dagen?',
    'How does the Haftarah connect to this holiday?': 'Hur hänger haftaran ihop med den här högtiden?',
    'How do the Apostles connect to this holiday?': 'Hur hänger läsningen ur Apostlarna ihop med den här högtiden?',
    'How does the Haftarah connect to this season of correction?': 'Hur hänger haftaran ihop med den här tiden av tillrättavisning?',
    'How do the Apostles connect to this season of correction?': 'Hur hänger läsningen ur Apostlarna ihop med den här tiden av tillrättavisning?',
    'How does the Haftarah connect to these weeks of consolation?': 'Hur hänger haftaran ihop med de här tröstens veckor?',
    "How do the Apostles connect to this week's Haftarah?": 'Hur hänger läsningen ur Apostlarna ihop med veckans haftara?'
  };
  function fillHistory(day, list, prompts) {
    var box = document.getElementById('history-box');
    if (!box) return;
    prompts = prompts || [];
    if (!list.length && !prompts.length) { box.hidden = true; box.innerHTML = ''; return; }
    var label = KIDS ? 'Did you know?' : 'Today in History', sv = svUI();
    if (sv) label = KIDS ? 'Visste du att?' : 'Idag i historien';
    box.innerHTML = list.map(function (e, i) {
      if (sv && e.sv) return '<p class="hist-text">' + (i === 0 ? '<span class="lead">' + label + '</span> ' : '') + svRich(e.sv) + '</p>';
      return '<p class="hist-text">' + (i === 0 ? '<span class="lead">' + label + '</span> ' + richText(KIDS ? e.text : afterLead(e.text, true)) : richText(e.text)) + '</p>';
    }).join('') +
      // Daily Bread for Kids: the journal's questions, to think about (or write about in the journal)
      (prompts.length ? '<p class="hist-text kid-think"><span class="lead">' + (sv ? 'Fundera på' : 'Think about it') + '</span></p><ul class="kid-prompts">' +
        prompts.map(function (q) { return '<li>' + escapeAttr(sv && KIDS_PROMPTS_SV[q] || q) + '</li>'; }).join('') + '</ul>' : '');
    applyDivineName(box);
    box.hidden = false;
  }

  function locPicker() {
    var sv = svUI();
    return '<button type="button" class="loc-btn" aria-expanded="false" aria-controls="loc-picker">' + (sv ? 'ändra' : 'change') + '</button>' +
      '<span class="loc-picker" id="loc-picker" hidden>' +
      '<button type="button" class="loc-auto">&#x1F4CD; ' + (sv ? 'Använd min position' : 'Use my location') + '</button>' +
      '<select class="loc-select" aria-label="' + (sv ? 'Välj en stad' : 'Choose a city') + '"><option value="">' + (sv ? 'Välj en stad…' : 'Choose a city…') + '</option>' +
      CITIES.map(function (c, i) { return '<option value="' + i + '">' + c[0] + '</option>'; }).join('') +
      '</select></span>';
  }

  // Candle lighting on Friday / erev Yom Tov; havdalah on the evening Shabbat or Yom Tov ends.
  function drawShabbat(iso) {
    var line = document.getElementById('shabbat-line');
    var box = document.getElementById('today-box');
    if (!line) return;
    var loc = chosenLocation();
    if (!loc) {   // "automatic" chosen but position not known yet
      locateMe(true).then(function (l) {
        if (!l) { settings.location = null; saveSettings(); }
        drawShabbat(iso);
      });
      return;
    }
    shabbatTimes(iso, loc).then(function (t) {
      if (!document.body.contains(line) || !t) return;
      var parts = [];
      var heUI = document.documentElement.hasAttribute('data-rtl');
      if (heUI) {   // "היום הדלקת נרות לשבת: 16:12 · צאת השבת: 17:20 (Jerusalem)"
        if (t.havdalah[iso]) parts.push('צאת ' + (new Date(iso + 'T12:00:00').getDay() === 6 ? 'השבת' : 'החג') + ': <strong>' + t.havdalah[iso] + '</strong>');
        if (t.candles[iso]) parts.push('הדלקת נרות ל<span class="cl-for">' + (new Date(iso + 'T12:00:00').getDay() === 5 ? 'שבת' : 'יום טוב') + '</span>: <strong>' + t.candles[iso] + '</strong>');
        if (!parts.length) return;
        line.innerHTML = (box.hidden ? '<span class="lead">היום</span> ' : '') + parts.join(' · ') + ' (' + escapeAttr(loc.name) + ') ' + locPicker();
        line.hidden = false;
        box.hidden = false;
        return;
      }
      if (svUI()) {   // "Idag är ljuständningen för sabbaten kl. 16:12 i Jerusalem"
        if (t.havdalah[iso]) parts.push('havdala, när ' + (new Date(iso + 'T12:00:00').getDay() === 6 ? 'sabbaten' : 'högtiden') + ' slutar, kl. <strong>' + t.havdalah[iso] + '</strong>');
        if (t.candles[iso]) parts.push('ljuständningen för <span class="cl-for">' + (new Date(iso + 'T12:00:00').getDay() === 5 ? 'sabbaten' : 'jom tov') + '</span> kl. <strong>' + t.candles[iso] + '</strong>');
        if (!parts.length) return;
        var svSaid = parts.join(' och ') + ' i ' + escapeAttr(loc.name === 'your location' ? 'din position' : loc.name);
        line.innerHTML = (box.hidden ? '<span class="lead">Idag</span> är ' + svSaid : 'Idag är ' + svSaid) + '. ' + locPicker();
        line.hidden = false;
        box.hidden = false;
        return;
      }
      // "Today the candle lighting time for Shabbat is 17:21 in Jerusalem"
      if (t.havdalah[iso]) parts.push('havdalah time marking the end of ' +
        (new Date(iso + 'T12:00:00').getDay() === 6 ? 'Shabbat' : 'the festival') + ' is at <strong>' + t.havdalah[iso] + '</strong>');
      if (t.candles[iso]) parts.push('the candle lighting time for <span class="cl-for">' +
        (new Date(iso + 'T12:00:00').getDay() === 5 ? 'Shabbat' : 'Yom Tov') + '</span> is <strong>' + t.candles[iso] + '</strong>');
      if (!parts.length) return;
      var first = box.hidden;
      var said = parts.join(' and ') + ' in ' + escapeAttr(loc.name);
      line.innerHTML = (first ? '<span class="lead">Today</span> ' + said
        : said.charAt(0).toUpperCase() + said.slice(1)) + ' ' + locPicker();
      line.hidden = false;
      box.hidden = false;
      // On the eve of a festival, name it: "Candle lighting for Sukkot I"
      if (t.candles[iso] && new Date(iso + 'T12:00:00').getDay() !== 5) {
        var nx = new Date(iso + 'T12:00:00'); nx.setDate(nx.getDate() + 1);
        hebcalDay(isoOf(nx.getFullYear(), nx.getMonth() + 1, nx.getDate())).then(function (evs) {
          var yt = (evs || []).filter(function (ev) { return ev.yomtov; })[0];
          var span = line.querySelector('.cl-for');
          if (yt && span) span.textContent = niceTitle(yt.title).replace(/\s+\d{4}$/, '');
        });
      }
    });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.loc-btn');
    if (btn) {
      var pk = document.getElementById('loc-picker');
      pk.hidden = !pk.hidden;
      btn.setAttribute('aria-expanded', String(!pk.hidden));
      return;
    }
    if (e.target.closest('.loc-auto')) {
      settings.location = { mode: 'auto' };
      saveSettings();
      autoLoc = null;
      if (current && current.day) drawShabbat(current.day.date);
    }
  });
  document.addEventListener('change', function (e) {
    if (!e.target.classList.contains('loc-select') || e.target.value === '') return;
    var c = CITIES[+e.target.value];
    settings.location = { mode: 'city', name: c[0], lat: c[1], lon: c[2], tzid: c[3], b: c[4] };
    saveSettings();
    if (current && current.day) drawShabbat(current.day.date);
  });

  // ── Calendar  (Sunday first) ─────────────────────────────────
  var calPanel = document.getElementById('cal-panel');
  var calBtn = document.getElementById('cal-btn');
  var calMonth = null;   // { y, m }
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function isoOf(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }

  function drawCalendar() {
    var y = calMonth.y, m = calMonth.m;
    var first = new Date(y, m - 1, 1).getDay();      // 0 = Sunday
    var days = new Date(y, m, 0).getDate();
    var today = todayISO();
    var selected = current && current.day ? current.day.date : '';
    var missedDates = missedReadings().map(function (m) { return m.date; });
    var html = '<div class="cal-head">' +
      '<button type="button" class="cal-nav" data-cal="-1" aria-label="Previous month">&lsaquo;</button>' +
      '<div class="cal-title"><span class="cal-month">' + MONTH_NAMES[m - 1] + ' ' + y + '</span><span class="cal-hmonth" id="cal-hmonth"></span></div>' +
      '<button type="button" class="cal-nav" data-cal="1" aria-label="Next month">&rsaquo;</button>' +
      '<button type="button" class="sp-close" data-cal-close aria-label="Close calendar">&times;</button></div>' +
      '<div class="cal-grid" role="grid">' +
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (w, i) {
        return '<span class="cal-wd' + (i === 6 ? ' cal-sat' : '') + '">' + w + '</span>';
      }).join('');
    for (var i = 0; i < first; i++) html += '<span class="cal-empty"></span>';
    for (var d = 1; d <= days; d++) {
      var iso = isoOf(y, m, d);
      var has = planDays.indexOf(iso) >= 0;
      var cls = 'cal-day' + (has ? ' has-plan' : '') + (iso === today ? ' is-today' : '') + (iso === selected ? ' is-selected' : '') +
        (has && dayComplete(iso) ? ' is-read' : (has && readCount(iso) ? ' is-partial' : '')) +
        (has && missedDates.indexOf(iso) >= 0 && !readCount(iso) ? ' is-missed' : '') +
        (new Date(y, m - 1, d).getDay() === 6 ? ' cal-sat' : '');
      html += '<button type="button" class="' + cls + '" data-date="' + iso + '"' + (has ? '' : ' disabled') +
        ' aria-label="' + iso + (has ? (dayComplete(iso) ? ' (read)' : readCount(iso) ? ' (' + readCount(iso) + ' of ' + dayTotal(iso) + ' read)' : '') : ' (no reading yet)') + '"><span class="cal-mark" aria-hidden="true"></span><span class="cal-g">' + d + '</span><span class="cal-h"></span><span class="cal-dot"></span></button>';
    }
    html += '</div><div class="cal-foot"><button type="button" class="cal-today" data-date="' + today + '">Today</button>' +
      '<span class="cal-legend"><span class="cal-legend-item"><span class="cal-mark read"></span> read</span>' +
      '<span class="cal-legend-item"><span class="cal-dot on"></span> holiday or Rosh Chodesh</span></span></div>';
    calPanel.innerHTML = html;

    // Hebrew dates and holidays from Hebcal (if reachable)
    hebcalMonth(y, m).then(function (map) {
      if (!map || calMonth.y !== y || calMonth.m !== m) return;
      var hmonths = [], hyear = '';
      Object.keys(map).forEach(function (iso) {
        var cell = calPanel.querySelector('.cal-day[data-date="' + iso + '"]');
        if (!cell) return;
        map[iso].forEach(function (ev) {
          if (ev.category === 'hebdate') {
            var he = String(ev.hebrew || '').split(' ')[0];
            cell.querySelector('.cal-h').textContent = he;
            var mm = String(ev.title).match(/of ([A-Za-z' ]+?), (\d{4})/);
            if (mm && hmonths.indexOf(mm[1]) < 0) hmonths.push(mm[1]);
            if (mm) hyear = mm[2];
          } else if (ev.category === 'holiday' || ev.category === 'roshchodesh') {
            cell.querySelector('.cal-dot').classList.add('on');
            cell.title = niceTitle(ev.title);
          }
        });
      });
      var hm = document.getElementById('cal-hmonth');
      if (hm && hmonths.length) hm.textContent = hmonths.join(' – ') + ' ' + hyear;
    });
  }

  function openCal(open) {
    if (open) {
      openPanel(false);
      var base = current && current.day ? current.day.date : todayISO();
      calMonth = { y: +base.slice(0, 4), m: +base.slice(5, 7) };
      drawCalendar();
      closePop();
    }
    calPanel.hidden = !open;
    calBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('panel-open', open || !panel.hidden);
  }

  calBtn.addEventListener('click', function (e) { e.stopPropagation(); openCal(calPanel.hidden); });
  calPanel.addEventListener('click', function (e) {
    e.stopPropagation();
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-cal-close')) { openCal(false); calBtn.focus(); return; }
    if (t.hasAttribute('data-cal')) {
      var m = calMonth.m + (+t.getAttribute('data-cal'));
      calMonth = { y: calMonth.y + (m > 12 ? 1 : m < 1 ? -1 : 0), m: m > 12 ? 1 : m < 1 ? 12 : m };
      drawCalendar();
      return;
    }
    if (t.hasAttribute('data-date')) {
      var iso = t.getAttribute('data-date');
      if (planDays.indexOf(iso) < 0) iso = pickDate(planDays, iso);
      openCal(false);
      loadDay(iso);
    }
  });
  document.addEventListener('click', function (e) {
    if (!calPanel.hidden && !e.target.closest('#cal-panel, #cal-btn')) openCal(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !calPanel.hidden) { openCal(false); calBtn.focus(); }
  });

  // ── Bible: browse any chapter (separate from the daily plan) ─
  // URL ?r=JHN.3 or ?r=JHN.3.16, or only some verses: ?r=JHN.3.1-18 (parseSelection). The daily reading is never changed by browsing.
  var GROUPS = [
    ['Torah', 'תּוֹרָה', ['GEN', 'EXO', 'LEV', 'NUM', 'DEU']],
    ['Prophets', 'נְבִיאִים', ['JOS', 'JDG', '1SA', '2SA', '1KI', '2KI', 'ISA', 'JER', 'EZK', 'HOS', 'JOL', 'AMO', 'OBA',
      'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL']],
    ['Writings', 'כְּתוּבִים', ['PSA', 'PRO', 'JOB', 'SNG', 'RUT', 'LAM', 'ECC', 'EST', 'DAN', 'EZR', 'NEH', '1CH', '2CH']],
    // Eastern order: the General Letters come before Paul's Letters and Hebrews
    ['Apostles', 'שְׁלִיחִים', ['MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD',
      'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'REV']]
  ];
  function groupOf(id) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][2].indexOf(id) >= 0) return GROUPS[i];
    return GROUPS[0];
  }
  // Book names follow the Hebrew names / Messianic options.
  // Only books named after a person; descriptive titles (Genesis, Judges, Psalms …) stay in English
  var HEB_BOOKS = { JOS: 'Yehoshua', RUT: 'Rut', '1SA': '1 Shmuel', '2SA': '2 Shmuel', NEH: 'Nechemyah', EST: 'Ester',
    JOB: 'Iyov', ISA: 'Yeshayahu', JER: 'Yirmeyahu', EZK: 'Yechezkel', HOS: 'Hoshea', JOL: 'Yoel', OBA: 'Ovadyah',
    JON: 'Yonah', MIC: 'Michah', NAM: 'Nachum', HAB: 'Chavakuk', ZEP: 'Tzefanyah', HAG: 'Chaggai', ZEC: 'Zecharyah',
    MAT: 'Mattityahu', JHN: 'Yochanan', '1JN': '1 Yochanan', '2JN': '2 Yochanan', '3JN': '3 Yochanan', JAS: 'Yaakov',
    JUD: 'Yehudah', '1PE': '1 Kefa', '2PE': '2 Kefa' };
  var MES_BOOKS = { JAS: 'Jacob', JUD: 'Judah' };
  // Hebrew titles are still understood in the Go to box ("Tehillim 23"), but not shown
  var HEB_TITLES = { GEN: 'Beresheet', EXO: 'Shemot', LEV: 'Vayikra', NUM: 'Bamidbar', DEU: 'Devarim', JDG: 'Shoftim',
    '1KI': '1 Melachim', '2KI': '2 Melachim', '1CH': '1 Divrei HaYamim', '2CH': '2 Divrei HaYamim', PSA: 'Tehillim',
    PRO: 'Mishlei', SNG: 'Shir HaShirim', ECC: 'Kohelet', LAM: 'Eichah' };
  function bookLabel(id) {
    if (heText() && HE_BOOKS[id]) return HE_BOOKS[id];
    if (settings.hebrewNames && HEB_BOOKS[id]) return HEB_BOOKS[id];
    if (svText() && SV_BOOKS[id]) return SV_BOOKS[id];
    if (settings.messianic && MES_BOOKS[id]) return MES_BOOKS[id];
    return bookName(id);
  }
  function labelRef(book, c) {
    if (heText() && HE_BOOKS[book]) return HE_BOOKS[book] + ' ' + (heLetters() ? heNumG(c) : heNum(c));
    var name = bookLabel(book);
    if (book === 'PSA' && name === 'Psalms') name = 'Psalm';
    return name + ' ' + c;
  }
  function chapterCount(id) {
    var b = bookIndex.filter(function (x) { return x.id === id; })[0];
    return b ? b.chapters : 0;
  }

  // Book names people type or that appear in notes → book id
  var ALIASES = {
    gen: 'GEN', ge: 'GEN', gn: 'GEN', ex: 'EXO', exod: 'EXO', lev: 'LEV', lv: 'LEV', num: 'NUM', nm: 'NUM', deut: 'DEU', dt: 'DEU',
    josh: 'JOS', jos: 'JOS', judg: 'JDG', jdg: 'JDG', ru: 'RUT', ps: 'PSA', psa: 'PSA', pss: 'PSA', psalms: 'PSA', prov: 'PRO', pr: 'PRO',
    eccl: 'ECC', ecc: 'ECC', qoh: 'ECC', song: 'SNG', sos: 'SNG', songofsongs: 'SNG', songofsolomon: 'SNG', isa: 'ISA', is: 'ISA',
    jer: 'JER', lam: 'LAM', ezek: 'EZK', ezk: 'EZK', dan: 'DAN', hos: 'HOS', joel: 'JOL', am: 'AMO', obad: 'OBA', jon: 'JON',
    mic: 'MIC', nah: 'NAM', hab: 'HAB', zeph: 'ZEP', hag: 'HAG', zech: 'ZEC', mal: 'MAL',
    mt: 'MAT', matt: 'MAT', mk: 'MRK', mrk: 'MRK', mar: 'MRK', lk: 'LUK', jn: 'JHN', jhn: 'JHN', ac: 'ACT', rom: 'ROM', ro: 'ROM',
    gal: 'GAL', eph: 'EPH', phil: 'PHP', php: 'PHP', col: 'COL', tit: 'TIT', phlm: 'PHM', philem: 'PHM', heb: 'HEB',
    jas: 'JAS', jm: 'JAS', jud: 'JUD', jude: 'JUD', rev: 'REV', re: 'REV', apoc: 'REV',
    '1sam': '1SA', '2sam': '2SA', '1kgs': '1KI', '2kgs': '2KI', '1chr': '1CH', '2chr': '2CH', '1cor': '1CO', '2cor': '2CO',
    '1thess': '1TH', '2thess': '2TH', '1tim': '1TI', '2tim': '2TI', '1pet': '1PE', '2pet': '2PE', '1jn': '1JN', '2jn': '2JN', '3jn': '3JN'
  };
  function findBook(text) {
    // A book id as the site's own links write it ("SNG", "1SA", "JUD"): exact, in capitals
    var id = String(text).trim();
    if (/^[1-3]?[A-Z]{2,3}$/.test(id) && bookIndex.some(function (b) { return b.id === id; })) return id;
    // Roman numerals only when they stand apart ("II Kings", "I. Cor"), so Isaiah stays Isaiah
    var key = String(text).toLowerCase().trim().replace(/^(i{1,3})[\s.]+(?=[a-z])/, function (all, r) { return r.length; }).replace(/[\s.]/g, '');
    if (!key) return null;
    if (ALIASES[key]) return ALIASES[key];
    var other = [HEB_BOOKS, HEB_TITLES, MES_BOOKS];
    for (var oi = 0; oi < other.length; oi++) {
      for (var oid in other[oi]) {
        if (other[oi][oid].toLowerCase().replace(/\s/g, '') === key) return oid;
      }
    }
    var exact = bookIndex.filter(function (b) { return b.name.toLowerCase().replace(/\s/g, '') === key; })[0];
    if (exact) return exact.id;
    if (/^psalms?$/.test(key)) return 'PSA';
    var pre = bookIndex.filter(function (b) {
      var n = b.name.toLowerCase().replace(/\s/g, '');
      return n.indexOf(key) === 0 || (NAME_FIX[b.id] || '').toLowerCase().replace(/\s/g, '').indexOf(key) === 0;
    })[0];
    return pre ? pre.id : null;
  }

  // "John 3:16", "jn 3", "1 Cor 13", "JHN.3.16" → { book, c, v }
  function parseTarget(text) {
    var m = String(text).trim().match(/^([1-3]?\s*[A-Za-z][A-Za-z .]*?)\s*\.?\s*(\d+)(?:\s*[:.]\s*(\d+))?/);
    if (!m) return null;
    var book = findBook(m[1]);
    if (!book) return null;
    var c = Math.max(1, Math.min(+m[2], chapterCount(book)));
    return { book: book, c: c, v: m[3] ? +m[3] : null };
  }

  // A selection of verses in the Bible reader: ?r=ISA.42.5-43.10, or in parts ?r=ISA.27.6-28.13_29.22-23 → as parseRef;
  // null when it is an ordinary chapter or verse (parseTarget)
  function parseSelection(text) {
    var m = String(text).trim().match(/^([1-3]?[A-Za-z]{2,3})\.([\d.]+-[\d.]+(?:_[\d.-]+)*|[\d.]+(?:_[\d.-]+)+)$/), r;
    var book = m && m[1].toUpperCase(), n = m && chapterCount(book);
    if (!n) return null;
    try { r = parseRef(markRef(book + '.' + m[2])); } catch (e) { return null; }
    var ok = (r.parts || [r]).every(function (p) { return p.c1 >= 1 && p.c2 >= p.c1 && p.c2 <= n; });
    return ok ? r : null;
  }
  // Open what ?r= asks for: a selection, or a chapter (at a verse)
  function openTarget(text, replace) {
    var sel = parseSelection(text);
    if (sel) return loadSelection(sel, text, replace);
    var t = parseTarget(text);
    return t ? loadChapter(t.book, t.c, t.v, replace) : null;
  }

  // Turn scripture references in note / intro text into tappable links
  var REF_RE = null;
  function refRegex() {
    if (REF_RE) return REF_RE;
    var names = bookIndex.map(function (b) { return b.name; }).filter(function (n) { return n !== 'Song'; }).concat(['Psalms', 'Song of Songs']);
    names.sort(function (a, b) { return b.length - a.length; });
    REF_RE = new RegExp('(?<![A-Za-z])(' + names.map(function (n) { return n.replace(/ /g, '\\s'); }).join('|') +
      ')\\s(\\d{1,3})(?::(\\d{1,3})(?:[–-](\\d{1,3}))?)?(?![\\d:])', 'g');
    return REF_RE;
  }
  function linkRefs(html) {
    if (!bookIndex) return html;
    return String(html).split(/(<[^>]+>)/).map(function (part) {
      if (part.charAt(0) === '<') return part;
      return part.replace(refRegex(), function (all, name, c, v1, v2) {
        var id = findBook(name);
        if (!id || +c > chapterCount(id)) return all;
        var target = id + '.' + c + (v1 ? '.' + v1 : '');
        return '<a class="sref" href="?r=' + target + '" data-ref="' + id + ' ' + c + (v1 ? ':' + v1 + (v2 ? '-' + v2 : '') : '') + '">' + all + '</a>';
      });
    }).join('');
  }

  function neededOrig(ids) {
    if (settings.original === 'off') return Promise.resolve();
    var jobs = [];
    ids.forEach(function (id) {
      origSources(id).forEach(function (k) { jobs.push(loadSource(id, k)); });
    });
    return Promise.all(jobs);
  }
  // Keep the verse the reader was looking at in place when a setting redraws the text (e.g. Hebrew under each verse
  // doubles the length): note the verse number nearest the middle of the screen, then scroll it back to the same spot.
  var ANCHOR_SEL = '.portion.active .verse-num, .portion.active .chapter-num';
  function anchorMarks() {
    return Array.prototype.filter.call(document.querySelectorAll(ANCHOR_SEL), function (el) { return el.getClientRects().length; });
  }
  function readingAnchor() {
    var marks = anchorMarks(), mid = window.innerHeight / 2, best = -1, bestDist = Infinity;
    if (!marks.length || window.scrollY < 50) return null;   // at the top of the page: nothing to keep
    marks.forEach(function (el, i) {
      var d = Math.abs(el.getBoundingClientRect().top - mid);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    return { i: best, top: marks[best].getBoundingClientRect().top };
  }
  function restoreAnchor(a) {
    if (!a) return;
    var fix = function () {
      var marks = anchorMarks();
      var el = marks[Math.min(a.i, marks.length - 1)];
      if (el) window.scrollBy(0, el.getBoundingClientRect().top - a.top);
    };
    fix();
    setTimeout(fix, 120);   // again once margin titles, maps and the Hebrew font have settled
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fix);
  }
  function rerender() {
    if (!current) return;
    var ids = current.bible ? [current.book] : Object.keys(current.books);
    if (current.bible) origChapters[current.book] = current.sel ? selChapters(current.sel) : [current.c];
    else ids.forEach(function (id) { origChapters[id] = chaptersOf(current.day, id); });
    var anchor = readingAnchor();
    neededOrig(ids).then(function () {
      if (current.sel) renderSelection(current.bookData, current.sel, current.key);
      else if (current.bible) renderChapter(current.bookData, current.c, null);
      else renderDay(current.day, current.books);
      restoreAnchor(anchor);
    });
  }

  function loadChapter(book, c, v, replace) {
    if (PAGE !== 'today') { location.href = './?r=' + book + '.' + c + (v ? '.' + v : ''); return new Promise(function () {}); }
    origChapters[book] = [c];
    return Promise.all([loadText(book, [{ c1: c, c2: c }]), neededOrig([book])]).then(function (res) {
      var data = res[0];
      var url = location.pathname + '?r=' + book + '.' + c + (v ? '.' + v : '');
      if (replace) history.replaceState({ r: book + '.' + c }, '', url);
      else history.pushState({ r: book + '.' + c }, '', url);
      renderChapter(data, c, v);
      if (!v) window.scrollTo(0, 0);
    }).catch(function (err) {
      document.getElementById('portions').innerHTML = '<p class="status">Sorry, that chapter could not be loaded. (' + err.message + ')</p>';
    });
  }

  function selChapters(r) {
    var cs = [];
    (r.parts || [r]).forEach(function (p) { for (var c = p.c1; c <= p.c2; c++) if (cs.indexOf(c) < 0) cs.push(c); });
    return cs;
  }
  // Only the chosen verses, as one reading (the Haftarah and Apostles links on torah-portions.html)
  function loadSelection(r, key, replace) {
    origChapters[r.book] = selChapters(r);
    return Promise.all([loadText(r.book, [r]), neededOrig([r.book])]).then(function (res) {
      var url = location.pathname + '?r=' + key;
      if (replace) history.replaceState({ r: key }, '', url); else history.pushState({ r: key }, '', url);
      renderSelection(res[0], r, key);
      window.scrollTo(0, 0);
    }).catch(function (err) {
      document.getElementById('portions').innerHTML = '<p class="status">Sorry, that passage could not be loaded. (' + err.message + ')</p>';
    });
  }
  function reloadBible() {   // the same chapter or selection again, e.g. in another translation
    return current.sel ? loadSelection(current.sel, current.key, true) : loadChapter(current.book, current.c, null, true);
  }

  function neighbour(book, c, dir) {
    var order = [].concat.apply([], GROUPS.map(function (g) { return g[2]; }));   // the Bible menu's order
    var i = order.indexOf(book);
    if (dir > 0) {
      if (c < chapterCount(book)) return { book: book, c: c + 1 };
      return i < order.length - 1 ? { book: order[i + 1], c: 1 } : null;
    }
    if (c > 1) return { book: book, c: c - 1 };
    return i > 0 ? { book: order[i - 1], c: chapterCount(order[i - 1]) } : null;
  }
  function stepChapter(dir) {
    if (!current || !current.bible || current.sel) return;
    var n = neighbour(current.book, current.c, dir);
    if (n) loadChapter(n.book, n.c);
  }
  function chapterLabel(n) { return n ? labelRef(n.book, n.c) : ''; }

  // "Mark Genesis 1 Read" under a chapter in the Bible reader, or "Mark Ezekiel 37:15–28 Read" under a selection: counts
  // its verses towards "Your Bible" on the Progress page (each verse once, however often it is marked).
  // A passage already covered by this year's daily readings and other marks shows as read without a mark of its own.
  function lastVerseOf(c) {   // the last verse of a chapter of the text on the page
    var ch = current.bookData && current.bookData.chapters[c - 1], last = 0;
    ((ch && ch.b) || []).forEach(function (bl) { (bl.c || []).forEach(function (it) { if (typeof it === 'number') last = Math.max(last, it); }); });
    return last;
  }
  function pageKey() { return current.sel ? current.key : current.book + '.' + current.c; }
  function coveredBy(refs) {
    var book = current.book, n = {};
    function last(b, c) { return b !== book ? 0 : n[c] === undefined ? (n[c] = lastVerseOf(c)) : n[c]; }
    var want = readVerses([markRef(pageKey())], last)[book], got = readVerses(refs, last)[book] || {};
    return !!want && Object.keys(want).every(function (c) {
      return Object.keys(want[c]).every(function (v) { return got[c] && got[c][v]; });
    });
  }
  function drawChapterDone() {
    var btn = document.querySelector('[data-chapter-read]');
    if (!btn || !current || !current.bible) return;
    var ref = current.sel ? displayRef(current.sel) : labelRef(current.book, current.c), marked = !!progress.chapters[pageKey()];
    var daily = [];
    if (!marked) Object.keys(progress.read).forEach(function (d) {
      (progress.read[d] || []).forEach(function (n) { var x = fullPlan[d] && fullPlan[d][n - 1]; if (x) daily.push(x[1]); });
    });
    var byDaily = !marked && coveredBy(daily), byMarks = !marked && !byDaily && coveredBy(yearRefs());
    var read = marked || byDaily || byMarks;
    btn.setAttribute('aria-pressed', String(read));
    btn.disabled = byDaily || byMarks;
    btn.querySelector('.done-label').textContent = read ? ref + ' Read' : 'Mark ' + ref + ' Read';
    btn.title = marked ? 'Tap to undo' : '';
    var note = btn.parentNode.querySelector('.chapter-done-note');
    note.innerHTML = byDaily ? 'Read in your daily readings this year.'
      : byMarks ? 'Already read this year, in other passages you have marked.'
      : marked ? 'Counted in <a href="progress.html">Your Bible</a> for ' + PLAN_YEAR + '.' : '';
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-chapter-read]');
    if (!btn || btn.disabled || !current || !current.bible) return;
    setMark(pageKey(), !progress.chapters[pageKey()]);
    drawChapterDone();
  });
  window.addEventListener('dbs-progress-synced', drawChapterDone);

  function renderChapter(data, c, v) {
    current = { bible: true, book: data.id, c: c, bookData: data };
    closePop();
    var r = { book: data.id, c1: c, v1: 1, c2: c, v2: null };
    var passage = renderPassage(data, r, 1);
    var g = groupOf(data.id);
    var prev = neighbour(data.id, c, -1), next = neighbour(data.id, c, 1);
    var ref = labelRef(data.id, c);
    document.getElementById('day-header').innerHTML = '';   // no "Back to today" button: TODAY in the top menu does that
    drawBibleTools();
    document.title = ref + (KIDS ? ' · Daily Bread for Kids' : ' · Daily Bread Online');
    var html = '<section class="portion active bible-view" data-book="' + data.id + '" data-c="' + c + '" aria-label="' + escapeAttr(ref) + '">' +
      '<p class="division-label">' + g[0] + ' <span class="he">' + noNikud(g[1]) + '</span></p>' +
      '<h2 class="chapter-head chapter-nav">' +
        '<button type="button" class="day-step" data-chapter="-1"' + (prev ? '' : ' disabled') + ' aria-label="Previous chapter">&lsaquo;</button>' +
        '<span>' + ref + audioButton('bible:' + data.id + '.' + c, r, data) + '</span>' +
        '<button type="button" class="day-step" data-chapter="1"' + (next ? '' : ' disabled') + ' aria-label="Next chapter">&rsaquo;</button></h2>';
    if (passage.titles.length) html += '<p class="chapter-sub">' + passage.titles.join(' &middot; ') + '</p>';
    html += scriptureDiv(passage) + passage.html + '</div>' +
      (passage.originalOnly || passage.he ? '' : '<div class="apparatus"><div class="apparatus-title">Translation Notes</div><div class="footnote-list">' +
      renderNotes(passage.notes, ref) + '</div></div>') + renderTextNotes(passage.textNotes) +
      '<div class="chapter-done"><button type="button" class="done-btn" data-chapter-read aria-pressed="false">' + CHECK_SVG +
      '<span class="done-label">Mark ' + escapeAttr(ref) + ' Read</span></button><p class="chapter-done-note"></p></div>' +
      '<nav class="nav-bar">' +
        '<button class="nav-btn" data-chapter="-1"' + (prev ? '' : ' disabled') + '>&larr; ' + (prev ? chapterLabel(prev) : 'Previous') + '</button>' +
        '<span class="nav-indicator">Bible<span class="division-name">' + escapeAttr(bookLabel(data.id)) + '</span></span>' +
        '<button class="nav-btn primary" data-chapter="1"' + (next ? '' : ' disabled') + '>' + (next ? chapterLabel(next) : 'Next') + ' &rarr;</button>' +
      '</nav></section>';
    document.getElementById('portions').innerHTML = html;
    applyFilters(document.getElementById('portions'));
    applyDivineName(document.getElementById('portions'));
    sfbDecorate();
    decorateMaps();
    drawChapterDone();
    if (window.DBPodcast && DBPodcast.refresh) DBPodcast.refresh();
    if (v) {
      var mark = document.querySelector('.bible-view .verse-num[data-v="' + v + '"]');
      if (mark) {
        mark.classList.add('verse-target');
        setTimeout(function () { mark.scrollIntoView({ block: 'center' }); }, 30);
      }
    }
  }

  // A selection: its range in the title, no chapter arrows; "Mark … Read" counts just these verses, and the
  // chapters it comes from are one tap away at the foot
  function renderSelection(data, r, key) {
    current = { bible: true, book: data.id, c: r.c1, bookData: data, sel: r, key: key };
    closePop();
    var passage = renderParts(data, r, 1), g = groupOf(data.id), ref = displayRef(r);
    document.getElementById('day-header').innerHTML = '';
    drawBibleTools();
    document.title = ref + (KIDS ? ' · Daily Bread for Kids' : ' · Daily Bread Online');
    var cs = selChapters(r);
    document.getElementById('portions').innerHTML =
      '<section class="portion active bible-view is-selection" data-book="' + data.id + '" data-c="' + r.c1 + '" aria-label="' + escapeAttr(ref) + '">' +
      '<p class="division-label">' + g[0] + ' <span class="he">' + noNikud(g[1]) + '</span></p>' +
      '<h2 class="chapter-head"><span>' + ref + audioButton('bible:' + key, r, data) + '</span></h2>' +
      (passage.titles.length ? '<p class="chapter-sub">' + passage.titles.join(' &middot; ') + '</p>' : '') +
      scriptureDiv(passage) + passage.html + '</div>' +
      (passage.originalOnly || passage.he ? '' : '<div class="apparatus"><div class="apparatus-title">Translation Notes</div><div class="footnote-list">' +
      renderNotes(passage.notes, ref) + '</div></div>') + renderTextNotes(passage.textNotes) +
      '<div class="chapter-done"><button type="button" class="done-btn" data-chapter-read aria-pressed="false">' + CHECK_SVG +
      '<span class="done-label">Mark ' + escapeAttr(ref) + ' Read</span></button><p class="chapter-done-note"></p></div>' +
      '<p class="sel-more">Open the whole chapter: ' + cs.map(function (c) {
        return '<a href="?r=' + data.id + '.' + c + '" data-open="' + data.id + '.' + c + '">' + labelRef(data.id, c) + '</a>';
      }).join(' &middot; ') + '</p></section>';
    applyFilters(document.getElementById('portions'));
    applyDivineName(document.getElementById('portions'));
    sfbDecorate();
    decorateMaps();
    drawChapterDone();
    if (window.DBPodcast && DBPodcast.refresh) DBPodcast.refresh();
  }

  // Bible picker panel
  var biblePanel = document.getElementById('bible-panel');
  var bibleBtn = document.getElementById('bible-btn');
  var pickerBook = null;

  function drawPicker() {
    var html = '<div class="sp-head"><span class="sp-title">Bible</span>' +
      '<button type="button" class="sp-close" data-bible-close aria-label="Close">&times;</button></div>';
    html += '<form class="bp-go" autocomplete="off"><input type="text" class="bp-input" placeholder="Go to… e.g. John 3:16" aria-label="Go to a passage" enterkeyhint="go">' +
      '<button type="submit" class="bp-go-btn">Go</button></form><p class="bp-msg" hidden></p>';
    GROUPS.forEach(function (g) {
      html += '<p class="bp-group">' + g[0] + ' <span class="he">' + g[1].replace(/[֑-ׇ]/g, '') + '</span></p><div class="bp-books">' +
        g[2].map(function (id) { return '<button type="button" class="bp-book' + (pickTight(id) ? ' bp-tight' : '') + '" data-book="' + id + '"' + (chapterCount(id) === 1 ? '' : ' aria-expanded="false"') + '>' + escapeAttr(pickLabel(id)) + '</button>'; }).join('') +
        '</div>';
    });
    biblePanel.innerHTML = html;
  }

  // Long Swedish names break onto a second line inside their button at the word joint (Apostla-/gärningarna,
  // 1 Thessaloniker-/brevet), with a soft hyphen that only shows when the line breaks (John, 21 Dec 2026)
  function pickLabel(id) {
    var n = bookLabel(id);
    return svText() && SV_BOOKS[id] ? n.replace(/^(\d) /, '$1\u00A0').replace(/(\S)(brevet|boken|gärningarna|visorna)$/, '$1\u00AD$2') : n;
  }
  function pickTight(id) { return svText() && SV_BOOKS[id] && pickLabel(id).split('\u00AD')[0].length > 14; }   // 1 Thessaloniker-: a touch smaller, so it stays on two lines
  // Tapping a book opens its chapters right under that book's row, pushing the books below further down
  function toggleChapters(btn) {
    var oldTop = btn.getBoundingClientRect().top, wasOpen = btn.classList.contains('is-open');
    biblePanel.querySelectorAll('.bp-chapters').forEach(function (x) { x.remove(); });
    biblePanel.querySelectorAll('.bp-book.is-open').forEach(function (x) { x.classList.remove('is-open'); x.setAttribute('aria-expanded', 'false'); });
    pickerBook = null;
    var grid = null;
    if (!wasOpen) {
      pickerBook = btn.getAttribute('data-book');
      btn.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      var html = '', n = chapterCount(pickerBook);
      for (var i = 1; i <= n; i++) {
        var on = current && current.bible && current.book === pickerBook && current.c === i;
        html += '<button type="button" class="bp-ch' + (on ? ' is-selected' : '') + '" data-ch="' + i + '" aria-label="' + escapeAttr(labelRef(pickerBook, i)) + '">' + i + '</button>';
      }
      grid = document.createElement('div');
      grid.className = 'bp-chapters';
      grid.innerHTML = html;
      var last = btn, next = btn.nextElementSibling;
      while (next && next.offsetTop === btn.offsetTop) { last = next; next = next.nextElementSibling; }
      last.parentNode.insertBefore(grid, last.nextSibling);
    }
    // Keep the tapped book where it was, then bring as many of its chapters into view as fit
    biblePanel.scrollTop += btn.getBoundingClientRect().top - oldTop;
    if (grid) {
      var box = biblePanel.getBoundingClientRect(), head = biblePanel.querySelector('.sp-head');
      var below = grid.getBoundingClientRect().bottom - box.bottom + 12;
      var room = btn.getBoundingClientRect().top - box.top - (head ? head.offsetHeight : 0) - 8;
      if (below > 0 && room > 0) biblePanel.scrollTop += Math.min(below, room);
    }
  }

  function openBible(open) {
    if (open) {
      if (!panel.hidden) openPanel(false);
      if (!calPanel.hidden) openCal(false);
      pickerBook = null;
      drawPicker();
      closePop();
    }
    biblePanel.hidden = !open;
    bibleBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('panel-open', open || !panel.hidden || !calPanel.hidden);
  }

  bibleBtn.addEventListener('click', function (e) { e.stopPropagation(); openBible(biblePanel.hidden); });
  biblePanel.addEventListener('click', function (e) {
    e.stopPropagation();
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-bible-close')) { openBible(false); bibleBtn.focus(); return; }
    if (t.hasAttribute('data-book')) {
      var id = t.getAttribute('data-book');
      if (chapterCount(id) === 1) { openBible(false); loadChapter(id, 1); return; }
      toggleChapters(t); return;
    }
    if (t.hasAttribute('data-ch')) { openBible(false); loadChapter(pickerBook, +t.getAttribute('data-ch')); }
  });
  biblePanel.addEventListener('submit', function (e) {
    e.preventDefault();
    var val = biblePanel.querySelector('.bp-input').value;
    var t = parseTarget(val);
    if (!t) {
      var msg = biblePanel.querySelector('.bp-msg');
      msg.textContent = 'Couldn’t find “' + val + '”. Try a book and chapter, e.g. Romans 8.';
      msg.hidden = false;
      return;
    }
    openBible(false);
    loadChapter(t.book, t.c, t.v);
  });
  document.addEventListener('click', function (e) {
    if (!biblePanel.hidden && !e.target.closest('#bible-panel, #bible-btn')) openBible(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !biblePanel.hidden) { openBible(false); bibleBtn.focus(); }
  });

  // Quick "Go to" field beside the Bible button
  var quick = document.getElementById('quick-go');
  if (quick && window.matchMedia && window.matchMedia('(max-width: 700px)').matches) {
    quick.querySelector('input').placeholder = 'Go to…';
  }
  if (quick) quick.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = quick.querySelector('input');
    var t = parseTarget(input.value);
    if (!t) {
      quick.classList.add('qg-miss');
      input.setAttribute('aria-invalid', 'true');
      setTimeout(function () { quick.classList.remove('qg-miss'); }, 900);
      return;
    }
    input.removeAttribute('aria-invalid');
    input.value = '';
    input.blur();
    loadChapter(t.book, t.c, t.v);
  });

  // Chapter arrows, back-to-today, and scripture reference previews
  document.addEventListener('click', function (e) {
    var ch = e.target.closest('[data-chapter]');
    if (ch && !ch.disabled) { stepChapter(+ch.getAttribute('data-chapter')); return; }
    if (e.target.closest('.back-today')) { loadDay(pickDate(planDays, todayISO())); return; }
    var open = e.target.closest('[data-open]');
    if (open) { e.preventDefault(); var t = parseTarget(open.getAttribute('data-open')); closePop(); if (t) loadChapter(t.book, t.c, t.v); return; }
    var sref = e.target.closest('a.sref');
    if (sref) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // open in a new tab as a normal link
      e.preventDefault();
      showRefPreview(sref);
    }
  }, true);

  function showRefPreview(anchor) {
    var m = anchor.getAttribute('data-ref').match(/^(\w+) (\d+)(?::(\d+)(?:-(\d+))?)?$/);
    if (!m) return;
    var book = m[1], c = +m[2], v1 = m[3] ? +m[3] : 1, v2 = m[4] ? +m[4] : (m[3] ? +m[3] : null);
    loadBook(book).then(function (data) {
      var ch = data.chapters[c - 1];
      if (!ch) return;
      var hi = v2 || Math.min(v1 + 5, 999);
      var text = '';
      sliceChapter(ch, v1, hi).forEach(function (bl) {
        if (HEADINGS[bl.k]) return;
        if (text && !/\s$/.test(text)) text += ' ';
        bl.c.forEach(function (it) {
          if (typeof it === 'number') { if (it > 0) text += (text ? ' ' : '') + '<sup class="pv-v">' + it + '</sup>'; }
          else if (typeof it === 'string') text += it;
        });
      });
      var more = !v2 && text ? ' …' : '';
      var label = m[3] ? displayRef({ book: book, c1: c, v1: v1, c2: c, v2: v2 }) : displayRef({ book: book, c1: c, v1: 1, c2: c, v2: null });
      pop.innerHTML = '<span class="pv-ref">' + escapeAttr(label) + '</span>' +
        '<span class="scripture pv-text" data-bk="' + book + '">' + text.replace(/\s+/g, ' ').trim() + more + '</span>' +
        '<a class="pv-open" href="?r=' + book + '.' + c + (m[3] ? '.' + v1 : '') + '" data-open="' + book + '.' + c + (m[3] ? '.' + v1 : '') + '">Open ' +
        escapeAttr(displayRef({ book: book, c1: c, v1: 1, c2: c, v2: null })) + ' &rarr;</a>';
      applyFilters(pop);
      applyDivineName(pop);
      if (popFor) popFor.setAttribute('aria-expanded', 'false');
      popFor = anchor;
      pinned = true;
      placePop(anchor);
    });
  }

  // ── Loading a day ────────────────────────────────────────────
  var planDays = [];

  function loadDay(date, replace) {
    if (PAGE !== 'today') { location.href = './?d=' + date; return new Promise(function () {}); }
    return getJSON(DAYS_DIR + date + '.json').then(function (day) {
      day = trackDay(day);
      var ids = day.portions.map(function (p) { return parseRef(p.ref).book; })
        .filter(function (v, i, a) { return a.indexOf(v) === i; });
      var refsOf = function (id) { return day.portions.map(function (p) { return parseRef(p.ref); }).filter(function (r) { return r.book === id; }); };
      ids.forEach(function (id) { origChapters[id] = chaptersOf(day, id); });
      return Promise.all(ids.map(function (id) { return loadText(id, refsOf(id)); }).concat([neededOrig(ids)])).then(function (list) {
        list = list.slice(0, ids.length);
        var books = {};
        list.forEach(function (b) { books[b.id] = b; });
        var url = location.pathname + '?d=' + date;
        if (replace) history.replaceState({ d: date }, '', url + location.hash);
        else { history.pushState({ d: date }, '', url); window.scrollTo(0, 0); }
        renderDay(day, books);
      });
    }).catch(function (err) {
      document.getElementById('portions').innerHTML =
        '<p class="status">Sorry, the readings could not be loaded. (' + err.message + ')</p>';
    });
  }

  window.addEventListener('popstate', function () {
    var q = new URLSearchParams(location.search);
    var r = q.get('r'), d = q.get('d');
    if (r) { openTarget(r, true); return; }
    if (!d) d = pickDate(planDays);
    if (planDays.indexOf(d) >= 0 && (!current || !current.day || current.day.date !== d)) loadDay(d, true);
  });

  // ── Start ────────────────────────────────────────────────────
  Promise.all([getJSON(DAYS_DIR + 'index.json'), getJSON('data/bsb/index.json'),
               getJSON('data/hebrew-names.json').catch(function () { return {}; }),
               sfbCheck().then(function () { sfbSettingsRow(); heSettingsRows(); heNTRow(); })])
    .then(function (res) {
      planDays = res[0].days.slice().sort();
      fullPlan = res[0].plan || {};
      trackPlan();
      migrateProgress();
      archiveOldYears();
      bookIndex = res[1];
      hebrewNames = namesReplacer(res[2]);
      if (PAGE === 'progress') { drawProgressPage(); return; }
      var r = new URLSearchParams(location.search).get('r');
      var opened = r && openTarget(r, true);
      if (opened) return opened;
      return loadDay(pickDate(planDays), true);
    })
    .catch(function (err) {
      var where = document.getElementById(PAGE === 'progress' ? 'progress-page' : 'portions');
      where.innerHTML = '<p class="status">Sorry, the readings could not be loaded. (' + err.message + ')</p>';
    });

  // Use the visitor's location for Shabbat times if they already allowed it
  if (!settings.location || settings.location.mode === 'auto') {
    locateMe(false).then(function (l) { if (l && current && current.day) drawShabbat(current.day.date); });
  }
})();

/* "Try it" links from the Guide (guide.html): ?try=progress | orig | maps makes the button to use pulse a few times */
(function () {
  var t = new URLSearchParams(location.search).get('try');
  var SEL = { progress: '.dp-check', orig: '#settings-btn', maps: '.dbm-pin' }[t];
  if (!SEL) return;
  var tries = 0;
  (function look() {
    var el = Array.prototype.filter.call(document.querySelectorAll(SEL), function (e) { return e.offsetParent !== null; })[0];
    if (!el) { if (++tries < 40) setTimeout(look, 250); return; }
    if (t === 'maps') el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(function () {
      el.classList.add('try-pulse');
      el.addEventListener('animationend', function () { el.classList.remove('try-pulse'); }, { once: true });
    }, t === 'maps' ? 700 : 400);
  })();
})();

/* Reading progress rail */
// ── Reading progress rail (Dec 2026, John's choice: "grouped ticks, left edge") ──
// A small cluster of faint ticks at the reading-start edge of the screen, one per group of verses
// (5 verses a tick; bigger groups in long chapters, so never more than 16 ticks). Ticks already read are a
// little darker and the current one is longer. Only shown while a long reading fills the screen.
(function () {
  var MAX_TICKS = 16, rail = null, ticks = [], sig = '', queued = false;
  function marks() {
    var out = [], last = '', ch = 0;
    document.querySelectorAll('.portion.active .scripture .verse-num, .portion.active .scripture .chapter-num').forEach(function (el) {
      if (el.closest('.vp-orig')) return;                          // original-language lines under the verses
      var key;
      if (el.classList.contains('chapter-num')) { ch++; key = ch + ':1'; }
      else key = ch + ':' + el.getAttribute('data-v');
      if (key === last) return;
      last = key; out.push(el);
    });
    return out;
  }
  function build(n) {
    var g = Math.max(5, Math.ceil(n / MAX_TICKS)), k = Math.ceil(n / g), s = n + '/' + g;
    if (s === sig) return g;
    sig = s; rail.innerHTML = ''; ticks = [];
    for (var i = 0; i < k; i++) { var t = document.createElement('span'); rail.appendChild(t); ticks.push(t); }
    return g;
  }
  function update() {
    queued = false;
    if (!rail) { rail = document.createElement('div'); rail.className = 'vrail'; rail.setAttribute('aria-hidden', 'true'); document.body.appendChild(rail); }
    var sc = document.querySelector('.portion.active .scripture');
    var m = sc ? marks() : [], vh = window.innerHeight;
    var box = sc && sc.getBoundingClientRect();
    // Show only for a reading clearly longer than the screen, and only while its text is on screen.
    if (m.length < 10 || box.height < vh * 1.4 || box.top > vh * 0.55 || box.bottom < vh * 0.35) { rail.classList.remove('is-on'); return; }
    var g = build(m.length), line = vh * 0.35, cur = 0;
    for (var i = 0; i < m.length; i++) {
      var r = m[i].getClientRects()[0] || (m[i].parentElement && m[i].parentElement.getBoundingClientRect());
      if (r && r.top <= line) cur = i; else break;
    }
    var root = document.documentElement;
    if (box.bottom <= vh || window.scrollY + vh >= root.scrollHeight - 4) cur = m.length - 1;   // the end of the reading is in view
    var at = Math.floor(cur / g);
    ticks.forEach(function (t, i) { t.className = i === at ? 'is-cur' : i < at ? 'is-read' : ''; });
    rail.classList.add('is-on');
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  var reader = document.getElementById('reader');
  if (reader && window.MutationObserver) new MutationObserver(queue).observe(reader, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  queue();
})();
