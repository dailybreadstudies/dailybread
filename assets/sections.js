/* Section icons on Today (Dec 2026): a fine-line drawing above each section, to break up the text.
 * John's account only for now: nothing is added, and the drawings are not even fetched, for anyone else.
 * To open them to everyone, let allowed() resolve true. Drawings: tools/section-icons/build.py -> data/section-icons.json.
 * "Illustrations" in the settings menu (Display) turns them on and off, and with them the illustrations beside the verses
 * (illus.js, html.illus-off). The switch is added here, for the same readers; its value is settings.illustrations in
 * reader.js, which announces it as html[data-illustrations] and the event 'dbs-illustrations'.
 * The icons are added beside what reader.js draws (which it redraws freely): decorate() only adds what is missing.
 */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement, reader = document.getElementById('reader');
  if (!reader || !window.MutationObserver || body.getAttribute('data-edition') === 'kids' || (body.getAttribute('data-page') || 'today') !== 'today') return;
  var JOHN = '301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80';   // SHA-256 of the account email, as in tracks.js
  var V = 7;             // raise when data/section-icons.json changes
  var WIDE = { history: '-12 0 144 120' };   // Jerusalem is a little wider than the rest (sections.css)
  var on = false, icons = null, watcher = null;
  var TORAH = ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'];
  var PROPHETS = ['JOS', 'JDG', '1SA', '2SA', '1KI', '2KI', 'ISA', 'JER', 'EZK', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'];
  var WRITINGS = ['PSA', 'PRO', 'JOB', 'SNG', 'RUT', 'LAM', 'ECC', 'EST', 'DAN', 'EZR', 'NEH', '1CH', '2CH'];
  var LABELS = { commentary: { en: 'Commentary', sv: 'Kommentar', he: 'פירוש' }, journal: { en: 'The printed journal', sv: 'Den tryckta dagboken', he: 'היומן המודפס' } };

  var SWITCH = { en: 'Illustrations', sv: 'Illustrationer', he: 'איורים' };
  function lang() { return (root.lang || 'en').slice(0, 2); }
  function menu(ok) {
    var b = document.querySelector('#settings-panel [data-setting="illustrations"]');
    if (!ok) { if (b) b.remove(); return; }
    var sw = document.querySelector('#settings-panel .sp-swatches'), sec = sw && sw.closest('.sp-sec');
    if (b || !sec) return;
    b = document.createElement('button');
    b.type = 'button'; b.className = 'sp-switch sp-switch-row';
    b.setAttribute('role', 'switch'); b.setAttribute('data-setting', 'illustrations');
    b.setAttribute('aria-checked', String(root.getAttribute('data-illustrations') !== 'off'));
    b.innerHTML = '<span class="sp-label">' + (SWITCH[lang()] || SWITCH.en) + '</span>' +
      '<span class="sp-track" aria-hidden="true"><span class="sp-thumb"></span></span>';
    sec.appendChild(b);
  }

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
    if (icons && !el.firstChild) el.innerHTML = '<svg viewBox="' + (WIDE[el.getAttribute('data-icon')] || '0 0 120 120') + '" fill="currentColor" focusable="false"><path d="' + icons[el.getAttribute('data-icon')] + '"/></svg>';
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
        var p = document.createElement('p');
        p.className = 'sec-label';
        p.textContent = label[lang()] || label.en;
        target.parentNode.insertBefore(p, target);
      }
    }
    draw(prev);
  }
  function each(sel, fn) { Array.prototype.forEach.call(reader.querySelectorAll(sel), fn); }
  // The landscape at the top of Today, one for each day of the week (0 = Sunday, by the day shown): only Pastel shows it (pastel.css)
  function landscape(plan) {
    var h = document.querySelector('.day-land');
    if (!plan) { if (h) h.remove(); return; }
    if (!h) { h = document.createElement('div'); h.className = 'day-land'; h.setAttribute('aria-hidden', 'true'); body.insertBefore(h, body.firstChild); }
    var wd = document.getElementById('day-header').getAttribute('data-wd') || '0';
    if (h.getAttribute('data-wd') !== wd) h.setAttribute('data-wd', wd);
  }
  function decorate() {
    if (!on) return;
    var plan = reader.querySelector('#day-header .day-plan');
    landscape(plan);
    if (!plan) return;                                        // the Bible view, Torah Portions …: Today only
    put(document.getElementById('page-date'), 'today');
    each('#today-box', function (b) { put(b, 'history'); });   // Jerusalem, once for Today and Today in History (either may be missing: sections.css)
    each('.pray-intro', function (p) { put(p, 'blessings'); });
    each('section.portion[data-book] > .division-label', function (l) { put(l, section(l.parentNode.getAttribute('data-book'))); });
    each('.done-row > .journal-line', function (l) {
      var com = l.classList.contains('deeper-line');
      put(l, com ? 'commentary' : 'journal', com ? LABELS.commentary : LABELS.journal);
    });
    // Day complete: the journal keeps its own place below, so it is not also folded into "Well done!"
    each('.dd-journal', function (s) {
      if (s.hidden) return;
      var dot = s.previousSibling;
      if (dot && dot.nodeType === 3) { s._before = dot.nodeValue; dot.nodeValue = dot.nodeValue.replace(/\s*\u00b7\s*$/, ''); }
      s.hidden = true;
    });
  }
  function clear() {
    if (watcher) { watcher.disconnect(); watcher = null; }
    each('.sec-ic, .sec-label', function (x) { x.remove(); });
    landscape(null);
    each('.dd-journal[hidden]', function (s) { if (s._before) s.previousSibling.nodeValue = s._before; s.hidden = false; });
  }
  var mayUse = false;
  function apply() {
    var want = mayUse && root.getAttribute('data-illustrations') !== 'off';
    root.classList.toggle('illus-off', mayUse && !want);
    if (window.DBIllus && DBIllus.refresh) DBIllus.refresh();
    if (want === on) return;
    on = want;
    root.classList.toggle('sec-icons', on);
    if (!on) { clear(); return; }
    watcher = new MutationObserver(decorate);
    watcher.observe(reader, { childList: true, subtree: true });
    decorate();
    if (!icons) fetch('data/section-icons.json?v=' + V).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { icons = d; each('.sec-ic', draw); })
      .catch(function () { on = false; root.classList.remove('sec-icons'); clear(); });
  }
  function start() { allowed().then(function (ok) { mayUse = ok; menu(ok); apply(); }); }
  document.addEventListener('dbs-illustrations', apply);
  start();
  document.addEventListener('dbs-account-changed', start);
})();
