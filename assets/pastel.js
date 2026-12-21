/* The Theme menu (Dec 2026): Clean · Line Art · Illuminated Pastel, one dropdown under Appearance in the settings menu.
 *   clean  — the site as everyone has it, no section drawings
 *   line   — the fine-line drawings above the sections of Today (assets/sections.js)
 *   pastel — John's painted pictures, the landscape of the day and the pastel colours (assets/pastel.css, html[data-palette="pastel"])
 * John's and Sofia's accounts only for now: nobody else has the menu, and their pages do not change. To open it to everyone, let allowed()
 * resolve true here and in sections.js, drop the email() test in show(), and let base stay 'clean'.
 * Light, Sepia, Dark and Auto stay a separate choice (settings.theme in reader.js).
 * Loaded in the <head>, so a saved choice is in place before the page paints. Kept in localStorage 'dbs-look'.
 */
(function () {
  'use strict';
  var root = document.documentElement, KEY = 'dbs-look', LOOKS = ['clean', 'line', 'pastel'];
  if (root.classList.contains('kids')) return;
  var JOHN = '301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80';   // SHA-256 of the account email, as in tracks.js
  var READERS = [JOHN, '1b4429e97297a7aa7497ff8617fe03191fb9af2fe95b4180cdaa9371bf23609f'];   // John, Sofia
  var base = 'clean';      // before a choice is made: Line Art for John (as he had it), Clean for others
  var TEXT = { en: ['Theme', 'Clean', 'Line Art', 'Illuminated Pastel'], sv: ['Tema', 'Stilren', 'Linjeteckning', 'Illuminerad pastell'],
    he: ['ערכת עיצוב', 'נקי', 'איורי קו', 'פסטל מאויר'] };
  var mayUse = false;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function email() { try { return (JSON.parse(get('dbs-auth') || 'null') || {}).email || ''; } catch (e) { return ''; } }
  function saved() {
    var v = get(KEY);
    if (LOOKS.indexOf(v) >= 0) return v;
    if (get('dbs-palette') === 'pastel') return 'pastel';      // the two settings this menu replaced (19 Dec 2026)
    try { if (JSON.parse(get('dbs-settings') || '{}').illustrations === false) return 'clean'; } catch (e) { /* ignore */ }
    return base;
  }
  function show(ok) {
    var v = ok && email() ? saved() : 'clean', before = root.getAttribute('data-look');
    root.setAttribute('data-look', v);
    if (v === 'pastel') root.setAttribute('data-palette', 'pastel'); else root.removeAttribute('data-palette');
    var sel = document.querySelector('#settings-panel [data-look-select]');
    if (sel) sel.value = v;
    if (v !== before) document.dispatchEvent(new Event('dbs-look'));
  }
  function choose(v) {
    try { localStorage.setItem(KEY, v); localStorage.removeItem('dbs-palette'); } catch (e) { /* private browsing */ }
    show(true);
  }
  function allowed() {
    var e = email();
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase())).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    }).then(function (h) { base = h === JOHN ? 'line' : 'clean'; return READERS.indexOf(h) >= 0; }).catch(function () { return false; });
  }
  function menu() {
    var row = document.querySelector('#settings-panel .sp-pal'), sw = document.querySelector('#settings-panel .sp-swatches');
    if (!mayUse) { if (row) row.remove(); return; }
    if (row || !sw) return;
    var t = TEXT[(root.lang || 'en').slice(0, 2)] || TEXT.en;
    row = document.createElement('div');
    row.className = 'sp-row sp-pal';
    row.innerHTML = '<span class="sp-label">' + t[0] + '</span><select class="sp-select sp-ctl" data-look-select aria-label="' + t[0] + '">' +
      LOOKS.map(function (v, i) { return '<option value="' + v + '">' + t[i + 1] + '</option>'; }).join('') + '</select>';
    sw.closest('.sp-row').insertAdjacentElement('afterend', row);
    row.querySelector('select').addEventListener('change', function () { choose(this.value); });
  }
  function start() { allowed().then(function (ok) { mayUse = ok; menu(); show(ok); }); }

  show(true);
  function ready() {
    start();
    var reset = document.querySelector('#settings-panel [data-reset]');
    if (reset) reset.addEventListener('click', function () { if (mayUse) choose(base === 'line' || get('dbs-lang') !== 'sv' ? base : 'clean'); });   // "Reset to defaults": Line Art for John in every language (21 Dec 2026); Stilren (Clean) for others in Swedish
    document.addEventListener('dbs-account-changed', start);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
