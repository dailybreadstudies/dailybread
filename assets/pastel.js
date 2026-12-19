/* "Pastel", an optional colour theme (Dec 2026): the colours are in assets/pastel.css, under html[data-palette="pastel"].
 * John's account only for now: the choice "Theme: Classic · Pastel" is added to the settings menu (Display, under Appearance)
 * for that account alone, and nobody else's page changes. To open it to everyone, let allowed() resolve true and drop the
 * dbs-auth test in wanted(). Light, Sepia, Dark and Auto stay a separate choice (settings.theme in reader.js).
 * Loaded in the <head>, so a saved choice is in place before the page paints. Kept in localStorage 'dbs-palette'.
 */
(function () {
  'use strict';
  var root = document.documentElement, KEY = 'dbs-palette';
  if (root.classList.contains('kids')) return;
  var JOHN = '301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80';   // SHA-256 of the account email, as in tracks.js
  var TEXT = { en: ['Theme', 'Classic', 'Pastel'], sv: ['Tema', 'Klassiskt', 'Pastell'], he: ['ערכת צבעים', 'קלאסי', 'פסטל'] };
  var mayUse = false;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function email() { try { return (JSON.parse(get('dbs-auth') || 'null') || {}).email || ''; } catch (e) { return ''; } }
  function wanted() { return get(KEY) === 'pastel' && !!email(); }
  function show(on) {
    if (on) root.setAttribute('data-palette', 'pastel'); else root.removeAttribute('data-palette');
    Array.prototype.forEach.call(document.querySelectorAll('#settings-panel [data-palette-opt]'), function (b) {
      b.setAttribute('aria-pressed', String((b.getAttribute('data-palette-opt') === 'pastel') === on));
    });
  }
  function choose(v) {
    try { if (v === 'pastel') localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) { /* this visit only */ }
    show(v === 'pastel');
  }
  function allowed() {
    var e = email();
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase())).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('') === JOHN;
    }).catch(function () { return false; });
  }
  function menu() {
    var row = document.querySelector('#settings-panel .sp-pal'), sw = document.querySelector('#settings-panel .sp-swatches');
    if (!mayUse) { if (row) row.remove(); return; }
    if (row || !sw) return;
    var t = TEXT[(root.lang || 'en').slice(0, 2)] || TEXT.en;
    row = document.createElement('div');
    row.className = 'sp-row sp-pal';
    row.innerHTML = '<span class="sp-label">' + t[0] + '</span><div class="sp-seg sp-ctl" role="group" aria-label="' + t[0] + '">' +
      '<button type="button" data-palette-opt="classic">' + t[1] + '</button><button type="button" data-palette-opt="pastel">' + t[2] + '</button></div>';
    sw.closest('.sp-row').insertAdjacentElement('afterend', row);
    row.addEventListener('click', function (e) {
      var b = e.target.closest('[data-palette-opt]');
      if (b) choose(b.getAttribute('data-palette-opt'));
    });
  }
  function start() { allowed().then(function (ok) { mayUse = ok; menu(); show(ok && wanted()); }); }

  show(wanted());
  function ready() {
    start();
    var reset = document.querySelector('#settings-panel [data-reset]');
    if (reset) reset.addEventListener('click', function () { if (mayUse) choose('classic'); });   // "Reset to defaults"
    document.addEventListener('dbs-account-changed', start);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
