/* Daily Bread Online — commentary drafts (data/commentary-drafts.json), for John's account only (Dec 2026)
 *
 * Excerpts he is still reviewing. article.js, deeper.js and portions.js pass data/commentary.json through DBDrafts.add(),
 * which adds the drafts when he is signed in and changes nothing for anyone else. To make a draft public, move its entry
 * from commentary-drafts.json to commentary.json. (This hides drafts from the pages; the file itself is in the public repo.)
 */
(function () {
  'use strict';
  var JOHN = '301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80';   // SHA-256 of the account email, as in tracks.js
  function allowed() {
    var e = null;
    try { e = (JSON.parse(localStorage.getItem('dbs-auth') || 'null') || {}).email; } catch (x) { /* signed out */ }
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase())).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (n) { return ('0' + n.toString(16)).slice(-2); }).join('') === JOHN;
    }).catch(function () { return false; });
  }
  function add(all) {
    return allowed().then(function (ok) {
      if (!ok) return all;
      return fetch('data/commentary-drafts.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (d) {
        var out = { portions: {} };
        [d.portions || {}, all.portions || {}].forEach(function (p) { Object.keys(p).forEach(function (n) { out.portions[n] = p[n]; }); });   // the public one wins
        return out;
      }).catch(function () { return all; });
    });
  }
  window.DBDrafts = { add: add };
})();
