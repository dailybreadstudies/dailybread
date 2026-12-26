/* Daily Bread Online — Torah Portions (torah-portions.html?d=YYYY-MM-DD)
 *
 * The table itself is in the page. This marks the row of the day's portion (both rows of a double portion such as
 * "Chukat–Balak"; none in a feast week such as Pesach), brings it into view, and shows the week's commentary by
 * Lars Enarson at the foot when there is one, and gives every portion with a commentary its icon in the last column. Without ?d= it uses today.
 */
(function () {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function $(id) { return document.getElementById(id); }
  function getJSON(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); }); }
  var date = new URLSearchParams(location.search).get('d') || '';
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) date = today();

  // Row ids are the names in plain letters
  function rowsOf(name) {
    return name.split('–').map(function (n) {
      var id = n.toLowerCase().replace(/[^a-z]/g, '');
      return document.querySelector('.tp-table tr[id="' + id + '"]');
    }).filter(Boolean);
  }

  // The last column: an icon for every portion that has an article (new entries in data/commentary.json appear by themselves)
  var BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M6.5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v15.5H7.5A2 2 0 0 1 5.5 18.5V4.5a1 1 0 0 1 1-1z"/><path d="M5.5 18.5a2 2 0 0 1 2-2H18"/><path d="M9 7.5h5.5M9 10.5h5.5"/></svg>';
  var KIDS = document.body.getAttribute('data-edition') === 'kids';   // kids/torah-portions.html: the table alone, no commentary
  var commentary = KIDS ? Promise.resolve({}) : getJSON('data/commentary.json').then(function (c) { return window.DBDrafts ? DBDrafts.add(c) : c; });
  commentary.then(function (all) {
    Object.keys(all.portions || {}).forEach(function (n) {
      rowsOf(n).forEach(function (tr) {
        var label = 'Lars Enarson’s commentary on ' + esc(n) + ': ' + esc(all.portions[n].title);
        tr.querySelector('td.tp-c').innerHTML = '<a href="read.html?p=' + tr.id + '" title="' + label + '" aria-label="' + label + '">' + BOOK + '</a>';
      });
    });
  }).catch(function () { /* no icons */ });

  getJSON((KIDS ? 'data/kids/days/' : 'data/days/') + date + '.json').then(function (day) {
    var name = day.parsha && day.parsha.name;
    if (!name) return;
    var rows = rowsOf(name);
    rows.forEach(function (tr) { tr.classList.add('is-week'); tr.setAttribute('aria-current', 'true'); });
    // Going back to this page keeps the reader's own place (the browser restores it)
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (rows.length && !(nav && nav.type === 'back_forward')) rows[0].scrollIntoView({ block: 'center' });

    return commentary.then(function (all) {
      var c = (all.portions || {})[name];
      if (!c || !$('tp-cm')) return;
      var href = 'read.html?d=' + date + '&a=weekly';
      var tw = esc(c.title).split(' '), k = c.em ? c.em.split(' ').length : tw.length > 3 ? 2 : 1;   // the last words in italics, as in deeper.js
      // A taste of the text: the first sentences of the commentary itself, up to about 30 words
      var p = (c.blocks.filter(function (b) { return b.k !== 'q'; })[0] || {}).t || '', taste = '', n = 0;
      (p.match(/[^.!?]+[.!?]+["”’)]?\s*/g) || [p]).some(function (s) {
        if (/^\s*[“"]/.test(s) && taste) return true;
        taste += s; n += s.split(/\s+/).length; return n >= 30;
      });
      $('tp-k').innerHTML = (date === today() ? 'This week’s commentary' : 'The week’s commentary') + ' · <em>' + esc(name) + '</em>';
      $('tp-t').innerHTML = '<a href="' + href + '">' + tw.slice(0, -k).join(' ') + ' <em>' + tw.slice(-k).join(' ') + '</em></a>';
      $('tp-x').innerHTML = esc(taste.trim()).replace(/\bLORD\b/g, '<span class="lord">Lord</span>') + '\u00a0…';
      $('tp-f').innerHTML = 'From Lars Enarson’s commentary on <em>' + esc(name) + '</em> in <em>Messiah in the Torah</em>, Vol. I.';
      $('tp-btn').href = $('tp-img').href = href;
      $('tp-img').style.backgroundImage = c.image === '' ? 'none' : 'url(assets/img/' + (c.image || 'deeper-scrolls') + '-sm.jpg)';
      if (c.pos) $('tp-img').style.backgroundPosition = c.pos;
      $('tp-cm').hidden = false;
    });
  }).catch(function () { /* a date outside the plan: the table alone */ });
})();
