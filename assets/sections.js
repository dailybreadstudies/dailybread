/* Section icons on Today (Dec 2026): a fine-line drawing above each section, to break up the text.
 * John's account only for now: nothing is added, and the drawings are not even fetched, for anyone else.
 * To open them to everyone, let allowed() resolve true. Drawings: tools/section-icons/build.py -> data/section-icons.json.
 * The icons are added beside what reader.js draws (which it redraws freely): decorate() only adds what is missing.
 */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement, reader = document.getElementById('reader');
  if (!reader || !window.MutationObserver || body.getAttribute('data-edition') === 'kids' || (body.getAttribute('data-page') || 'today') !== 'today') return;
  var JOHN = '301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80';   // SHA-256 of the account email, as in tracks.js
  var V = 1;             // raise when data/section-icons.json changes
  var on = false, icons = null, watcher = null;
  var TORAH = ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'];
  var PROPHETS = ['JOS', 'JDG', '1SA', '2SA', '1KI', '2KI', 'ISA', 'JER', 'EZK', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'];
  var WRITINGS = ['PSA', 'PRO', 'JOB', 'SNG', 'RUT', 'LAM', 'ECC', 'EST', 'DAN', 'EZR', 'NEH', '1CH', '2CH'];
  var LABELS = { commentary: { en: 'Commentary', sv: 'Kommentar', he: 'פירוש' }, journal: { en: 'The printed journal', sv: 'Den tryckta dagboken', he: 'היומן המודפס' } };

  function allowed() {
    var a = null;
    try { a = JSON.parse(localStorage.getItem('dbs-auth') || 'null'); } catch (e) { /* ignore */ }
    var e = a && a.email;
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase())).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('') === JOHN;
    }).catch(function () { return false; });
  }

  function section(book) {
    book = String(book || '').toUpperCase();
    return TORAH.indexOf(book) >= 0 ? 'torah' : PROPHETS.indexOf(book) >= 0 ? 'prophets' : WRITINGS.indexOf(book) >= 0 ? 'writings' : 'apostles';
  }
  function draw(el) {
    if (icons && !el.firstChild) el.innerHTML = '<svg viewBox="0 0 120 120" fill="currentColor" focusable="false"><path d="' + icons[el.getAttribute('data-icon')] + '"/></svg>';
  }
  // The icon goes right before `target`, once; its box has its height from the start, so nothing jumps when the drawing arrives
  function put(target, name, label) {
    var prev = target.previousElementSibling;
    if (label && prev && prev.classList.contains('sec-label')) prev = prev.previousElementSibling;
    if (!prev || !prev.classList.contains('sec-ic')) {
      prev = document.createElement('div');
      prev.className = 'sec-ic sec-' + name;
      prev.setAttribute('data-icon', name);
      prev.setAttribute('aria-hidden', 'true');
      target.parentNode.insertBefore(prev, target);
      if (label) {
        var p = document.createElement('p'), lang = (root.lang || 'en').slice(0, 2);
        p.className = 'sec-label';
        p.textContent = label[lang] || label.en;
        target.parentNode.insertBefore(p, target);
      }
    }
    draw(prev);
  }
  function each(sel, fn) { Array.prototype.forEach.call(reader.querySelectorAll(sel), fn); }
  function decorate() {
    if (!on) return;
    var plan = reader.querySelector('#day-header .day-plan');
    if (!plan) return;                                        // the Bible view, Torah Portions …: Today only
    put(document.getElementById('page-date'), 'today');
    each('#history-box', function (b) { put(b, 'history'); });
    each('.pray-intro', function (p) { put(p, 'blessings'); });
    each('section.portion[data-book] > .division-label', function (l) { put(l, section(l.parentNode.getAttribute('data-book'))); });
    each('.done-row > .journal-line', function (l) {
      var com = l.classList.contains('deeper-line');
      put(l, com ? 'commentary' : 'journal', com ? LABELS.commentary : LABELS.journal);
    });
    // Day complete: the journal keeps its own place below, so it is not also folded into "Well done!"
    each('.dd-journal', function (s) {
      var dot = s.previousSibling;
      if (dot && dot.nodeType === 3) dot.nodeValue = dot.nodeValue.replace(/\s*\u00b7\s*$/, '');
      s.remove();
    });
  }
  function start() {
    allowed().then(function (ok) {
      if (ok === on) return;
      on = ok;
      root.classList.toggle('sec-icons', ok);
      if (!ok) {
        if (watcher) { watcher.disconnect(); watcher = null; }
        each('.sec-ic, .sec-label', function (x) { x.remove(); });
        return;
      }
      watcher = new MutationObserver(decorate);
      watcher.observe(reader, { childList: true, subtree: true });
      decorate();
      if (!icons) fetch('data/section-icons.json?v=' + V).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) { icons = d; each('.sec-ic', draw); })
        .catch(function () { root.classList.remove('sec-icons'); on = false; if (watcher) watcher.disconnect(); each('.sec-ic, .sec-label', function (x) { x.remove(); }); });
    });
  }
  start();
  document.addEventListener('dbs-account-changed', start);
})();
