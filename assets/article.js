/* Daily Bread Online — an article from Dig deeper (read.html?d=YYYY-MM-DD&a=weekly),
 * or the commentary on any portion by name, from the table on Torah Portions (read.html?p=vayigash)
 *
 * Lars Enarson's commentary for the week's Torah portion (data/commentary.json, keyed by the parasha name in the day
 * files), laid out as an article: a full-width banner with the portion's photo (moving gently on scroll, read.html),
 * the title and "from" line on it, then the text with a drop cap, a one-line source note, and a "Go further in the Torah" section with the book and the Torah Class (as on the Learn page).
 * The ids cm-eyebrow, cm-hero-title, cm-hero-from and cm-body are read by tracks.js (copy button, the day's ebook).
 * The Henry/Ryle commentaries (a=prophets|writings|apostles) are drawn by assets/tracks.js, for the Your study accounts.
 */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var a = q.get('a') || 'weekly';
  var box = document.getElementById('art');
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var date = q.get('d') || today();
  var back = document.getElementById('ar-back');
  if (back) back.href = 'deeper.html?d=' + date;
  var portion = (q.get('p') || '').toLowerCase().replace(/[^a-z]/g, '');   // a portion's name in plain letters, as the row ids there
  if (portion && back) { back.href = 'torah-portions.html'; back.innerHTML = '&larr; Back to Torah Portions'; }
  if (a !== 'weekly' || !box) return;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function getJSON(url, fresh) {
    return fetch(url, fresh ? { cache: 'no-cache' } : undefined).then(function (r) { if (!r.ok) throw new Error(url + ' (' + r.status + ')'); return r.json(); });
  }
  // Hebrew words in the commentary (e.g. ha-makom (הַמָּקוֹם)) in SBL Hebrew, isolated so the punctuation around them stays put
  var HEB_RUN = /[֑-״יִ-ﭏ]+(?:[ ־]+[֑-״יִ-ﭏ]+)*/g;
  function lordify(t) { return t.replace(HEB_RUN, '<bdi class="cm-he" lang="he">$&</bdi>').replace(/\bLORD\b/g, '<span class="lord">Lord</span>'); }
  function fail(msg) { box.innerHTML = '<section class="ar-body"><p class="ar-private">' + msg + (portion ? ' <a href="torah-portions.html">Back to Torah Portions</a>' : ' <a href="deeper.html?d=' + date + '">Back to Dig deeper</a>') + '.</p></section>'; }

  // Going further, as on the Learn page (deeper.html #torah): the book and the Torah Class side by side
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  var MORE =
    '<section class="ar-more"><div class="ar-more-in">' +
      '<p class="ar-more-k">Torah portion · Lars Enarson</p>' +
      '<h2 class="ar-more-h">Go further in <em>the Torah.</em></h2>' +
      '<div class="fw-two"><div class="fw-col">' +
        '<a class="fw-media fw-book" href="https://arielmedia.shop/products/torah-2vol-set-te" rel="noopener" tabindex="-1" aria-hidden="true">' +
          '<picture><source srcset="assets/img/messiah-in-the-torah.webp" type="image/webp">' +
          '<img src="assets/img/messiah-in-the-torah.png" width="760" height="1051" decoding="async" alt=""></picture></a>' +
        '<p class="fw-k">Torah commentary</p><h3 class="fw-h">Messiah in the <em>Torah</em></h3>' +
        '<p class="fw-p">1,300 pages of commentary on every weekly portion and the five feasts, in two hardcover volumes, written over twelve years with one goal: discipleship to Jesus.</p>' +
        '<a class="ar-btn" href="https://arielmedia.shop/products/torah-2vol-set-te" rel="noopener">Get the two-volume set</a>' +
      '</div><div class="fw-col">' +
        '<a class="fw-media fw-video" href="https://www.larsenarson.com/torah" rel="noopener" tabindex="-1" aria-hidden="true"><span class="fw-play">' + PLAY + '</span></a>' +
        '<p class="fw-k">Daily Bread Torah Class</p><h3 class="fw-h">Learn Torah <em>in light of Messiah</em></h3>' +
        '<p class="fw-p">Premium video introduction lessons from Bible Teacher Lars Enarson on each weekly portion, plus full commentary in PDF format. $29 a month, cancel any time.</p>' +
        '<a class="ar-btn" href="https://www.larsenarson.com/torah" rel="noopener">Try two weeks free</a>' +
      '</div></div></div></section>';

  Promise.all([portion ? {} : getJSON('data/days/' + date + '.json'), getJSON('data/commentary.json', true).then(function (c) { return window.DBDrafts ? DBDrafts.add(c) : c; })]).then(function (r) {
    var day = r[0];
    if (portion) Object.keys(r[1].portions || {}).forEach(function (n) { if (n.toLowerCase().replace(/[^a-z]/g, '') === portion) day = { parsha: { name: n } }; });
    var parsha = day.parsha && day.parsha.name, c = parsha && (r[1].portions || {})[parsha];
    if (!c) return fail(portion ? 'There is no commentary on this portion yet.' : 'There is no commentary for this week yet.');
    var tw = esc(c.title).split(' '), k = c.em ? c.em.split(' ').length : tw.length > 3 ? 2 : 1;   // the last word or two in italics
    var img = c.image == null ? 'deeper-scrolls' : c.image;   // "" = no picture yet: the banner stays plain
    var first = true;
    var body = c.blocks.map(function (b) {
      var t = lordify(esc(b.t));
      if (b.k === 'q') return '<blockquote class="cm-q"><p>' + t + '</p></blockquote>';
      if (first) {   // drop cap on the first paragraph of the commentary itself
        first = false;
        var n = /^[“‘]/.test(t) ? 2 : 1;   // an opening quotation mark goes with its letter
        return '<p class="cm-p cm-first"><span class="dc" aria-hidden="true">' + t.slice(0, n) + '</span><span class="visually-hidden">' + t.slice(0, n) + '</span>' + t.slice(n) + '</p>';
      }
      return '<p class="cm-p">' + t + '</p>';
    }).join('') + (c.excerpt ? '<p class="cm-p cm-more">…</p>' : '');
    box.innerHTML =
      '<header class="ar-hero"><div class="ar-bg" aria-hidden="true"' + (c.pos ? ' style="background-position:' + esc(c.pos) + '"' : '') + '></div>' +
        '<div class="ar-in"><p class="ar-eyebrow" id="cm-eyebrow">' + (portion ? 'Torah commentary' : 'This week’s commentary') + ' · <em>' + esc(parsha) + '</em></p>' +
        '<h1 class="ar-title" id="cm-hero-title">' + tw.slice(0, -k).join(' ') + ' <em>' + tw.slice(-k).join(' ') + '</em></h1>' +
        '<p class="ar-from" id="cm-hero-from">An excerpt from Lars Enarson’s commentary on <em>' + esc(parsha) + '</em>' +
          (day.parsha.meaning ? ' (' + esc(day.parsha.meaning) + ')' : '') + ', from <em>Messiah in the Torah</em>, Vol. I.</p></div></header>' +
      '<section class="ar-body"><div class="ar-col"><div id="cm-body">' + body + '</div>' +
        '<aside class="ar-end"><p>This is an excerpt from Lars Enarson’s commentary on <em>' + esc(parsha) + '</em> in <em>Messiah in the Torah</em>, Vol. I.</p></aside>' +
        '</div></section>' + MORE;
    document.title = c.title + ' · Daily Bread Online';
    var bg = box.querySelector('.ar-bg');
    if (!img) { bg.classList.add('empty'); document.dispatchEvent(new Event('article-ready')); return; }
    var url = 'assets/img/' + img + (window.innerWidth * (window.devicePixelRatio || 1) <= 1100 ? '-sm' : '') + '.jpg';
    var pic = new Image();
    pic.onload = function () { bg.style.backgroundImage = 'url(' + url + ')'; bg.classList.add('on'); };
    pic.src = url;
    document.dispatchEvent(new Event('article-ready'));
  }).catch(function () { fail('Sorry, this page could not be loaded.'); });
})();
