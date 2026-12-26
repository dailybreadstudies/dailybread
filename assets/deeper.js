/* Daily Bread Online — Dig deeper (deeper.html?d=YYYY-MM-DD)
 *
 * Opened from the "Well done" note when a day's readings are complete. Word study: one Hebrew word from the Torah
 * reading and one Greek word from the Apostles (Kids: Gospels) reading, picked for each day by
 * tools/build_word_picks.py (data/word-picks.json, data/kids/word-picks.json). Each card shows the word first;
 * the reader can guess, then reveal its meaning and the verse where it is used today.
 * After the reveal, "Did you know it?" grades the word into the reader's flashcard deck; the Practise section below
 * (assets/practice.js) drills the deck both ways with spaced repetition.
 */
(function () {
  'use strict';
  var KIDS = document.body.getAttribute('data-edition') === 'kids';
  var box = document.getElementById('deeper');
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function getJSON(url, fresh) {
    return fetch(url, fresh ? { cache: 'no-cache' } : undefined).then(function (r) { if (!r.ok) throw new Error(url + ' (' + r.status + ')'); return r.json(); });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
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
  function translit(t) { return String(t || '').replace(/\./g, '·').replace(/_/g, ' '); }
  function shortDef(d) {
    d = String(d || '').replace(/\s+/g, ' ').trim();
    d = d.split(/;\s*\d+[a-z]?\)|\s\d\)\s/)[0];          // the first sense only
    if (d.length > 220) d = d.slice(0, 220).replace(/[,;:]?\s+\S*$/, '') + '…';
    return d;
  }
  // The English words the word is translated with here ("and/ the/ place" → "the place")
  function cleanHere(h) { return String(h || '').replace(/\//g, ' ').replace(/[<>\[\]]/g, '').replace(/\s+/g, ' ').trim(); }

  // One verse of the BSB as text, with the translated word marked
  function verseText(bookData, c, v, here) {
    var ch = bookData.chapters[c - 1];
    if (!ch) return '';
    var out = [], on = false;
    ch.b.forEach(function (bl) {
      (bl.c || []).forEach(function (it) {
        if (typeof it === 'number') { on = it === v; return; }
        if (on && typeof it === 'string') out.push(it);
      });
    });
    var html = out.join(' ').replace(/<(?!\/?span\b)[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    // mark the most telling word of the translation ("were being baptized" → "baptized")
    // the whole phrase first ("the place" finds the right one of three "place"s)
    var phrase = cleanHere(here).replace(/[^A-Za-z' ]/g, '').trim();
    if (phrase.indexOf(' ') > 0) {
      var pre = new RegExp('\\b(' + phrase.replace(/ /g, '\\s+') + ')\\b', 'i');
      if (pre.test(html.replace(/<[^>]+>/g, ''))) {
        var last = phrase.split(' ').pop(), m = html.match(pre);
        return html.replace(pre, m[1].replace(new RegExp('(' + last + ')$', 'i'), '<mark>$1</mark>'));
      }
    }
    var words = cleanHere(here).split(' ').filter(function (w) { return !/^(the|a|an|and|of|to|in|is|was|were|be|being|been|he|she|it|they|his|her|their|<?obj\.?>?)$/i.test(w); });
    words.sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < words.length; i++) {
      var stem = words[i].replace(/[^A-Za-z']/g, '').replace(/(s|es|ed|ing)$/i, '');
      if (stem.length < 3) continue;
      var re = new RegExp('\\b(' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*)\\b', 'i');
      if (re.test(html.replace(/<[^>]+>/g, ''))) { html = html.replace(re, '<mark>$1</mark>'); break; }
    }
    return html;
  }

  // Commentary: a section of Lars Enarson's Messiah in the Torah for the week's portion (data/commentary.json), Classic only
  function lordify(t) { return hebrewize(t).replace(/\bLORD\b/g, '<span class="lord">Lord</span>'); }
  // Hebrew words in the commentary (e.g. ha-makom (הַמָּקוֹם)) in SBL Hebrew, isolated so the parentheses and punctuation around them stay put
  var HEB_RUN = /[\u0591-\u05F4\uFB1D-\uFB4F]+(?:[ \u05BE]+[\u0591-\u05F4\uFB1D-\uFB4F]+)*/g;
  function hebrewize(t) { return t.replace(HEB_RUN, '<bdi class="cm-he" lang="he">$&</bdi>'); }
  function commentaryHtml(c, parsha) {
    return '<section class="dp-comm" id="commentary">' +
      '<h2 class="dp-h">Commentary</h2>' +
      '<p class="cm-from">From Lars Enarson’s commentary on <em>' + esc(parsha) + '</em></p>' +
      '<h3 class="cm-title">' + esc(c.title) + '</h3>' +
      c.blocks.map(function (b) {
        var t = lordify(esc(b.t));
        return b.k === 'q' ? '<blockquote class="cm-q"><p>' + t + '</p></blockquote>' : '<p class="cm-p">' + t + '</p>';
      }).join('') +
      (c.excerpt ? '<p class="cm-p cm-more">…</p>' : '') +
      '<aside class="cm-end"><p>This is an excerpt from Lars Enarson’s commentary on <em>' + esc(parsha) + '</em> in ' +
      '<em>Messiah in the Torah</em>, Vol. I. The book goes through every Torah portion of the year, and in the Daily Bread Torah Class ' +
      'Lars gives premium video introduction lessons on each weekly portion, plus full commentary in PDF format.</p>' +
      '<p class="cm-links"><a href="deeper.html#torah">Messiah in the Torah &rarr;</a>' +
      '<a href="deeper.html#torah">Try the Torah Class two weeks free &rarr;</a></p></aside>' +
      '</section>';
  }

  // The verse in Hebrew (Miqra according to the Masorah) or Greek (SBLGNT), with the studied word marked.
  // Word i of the verse (counting maqaf-joined words separately) is word i of data/words, as picked in word-picks.json.
  var ORIG = {};
  var HEB_WORD = /[\u05D0-\u05EA\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u034F]+/g;   // words joined by maqaf count separately, as in the word data
  var GRK_WORD = /[\u0370-\u03FF\u1F00-\u1FFF\u02BC\u2019]+/g;
  function origVerse(orig, key, idx) {
    var t = orig && orig.v && orig.v[key];
    if (!t) return null;
    var lang = orig.lang === 'he' ? 'he' : 'grc', re = lang === 'he' ? HEB_WORD : GRK_WORD, n = 0, skip = 0;
    var html = String(t).split(/(<[^>]+>)/).map(function (part) {
      if (part.charAt(0) === '<') {
        if (/^<span class="(?:kt|pe|se|tcm)"/.test(part)) { skip++; return ''; }
        if (skip && /^<\/span>/.test(part)) { skip--; return ''; }
        return '';
      }
      if (skip) return lang === 'he' ? '' : part;
      return part.replace(re, function (w) { return n++ === idx ? '\u0001' + w + '\u0002' : w; });
    }).join('');
    if (lang === 'he') html = html.replace(/[\u0591-\u05AF\u05BD]/g, '').replace(/\s*\u05C0\s*/g, ' ').replace(/\u2009/g, '');
    html = esc(html.replace(/\s{2,}/g, ' ').trim()).replace('\u0001', '<mark>').replace('\u0002', '</mark>');
    return { lang: lang, html: html };
  }
  function cardsHtml(day, picks, lex, books, names) {
    return picks.map(function (p, i) {
          var e = lex[p.lang][p.s] || [], ref = p.ref.split(' '), cv = ref[1].split(':');
          var n = 0, label = '';
          day.portions.forEach(function (x, k) { if (!n && x.ref.split(' ')[0] === ref[0]) { n = k + 1; label = x.label; } });
          var vt = books[ref[0]] && books[ref[0]].chapters ? verseText(books[ref[0]], +cv[0], +cv[1], p.here) : '';
          var ot = origVerse(ORIG[ref[0]], ref[1], p.i);
          var where = (names[ref[0]] || ref[0]) + ' ' + cv[0] + ':' + cv[1];
          return '<article class="wcard" data-lang="' + p.lang + '">' +
            '<p class="wc-lang">' + (p.lang === 'he' ? 'Hebrew' : 'Greek') + (label ? ' · from the ' + esc(label) + ' reading' : '') + '</p>' +
            '<p class="wc-lemma ' + p.lang + '" lang="' + p.lang + '"' + (p.lang === 'he' ? ' dir="rtl"' : '') + '>' + esc(e[0] || '') + '</p>' +
            '<button type="button" class="wc-reveal" aria-expanded="false" aria-controls="wc-a' + i + '">' + (KIDS ? 'Show me!' : 'Reveal the meaning') + '</button>' +
            '<div class="wc-answer" id="wc-a' + i + '" hidden>' +
              '<p class="wc-tr">' + (p.lang === 'grc' ? greekTr(e[0], translit(e[1]), esc) : esc(translit(e[1]))) + '</p>' +
              '<p class="wc-gloss">' + esc(e[2] || '') + '</p>' +
              (e[3] && p.lang === 'he' ? '<p class="wc-def">' + esc(shortDef(e[3])) + '</p>' : '') +
              (vt ? '<blockquote class="wc-verse"><p>' + vt + '</p>' +
                (ot ? '<p class="wc-orig ' + ot.lang + '" lang="' + ot.lang + '"' + (ot.lang === 'he' ? ' dir="rtl"' : '') + '>' + ot.html + '</p>' : '') +
                '<cite>' + esc(where) + '</cite></blockquote>' : '') +
              '<p class="wc-count">Here translated “' + esc(cleanHere(p.here)) + '”. Used ' + p.n + ' times in the Bible.</p>' +
              '<p class="wc-links">' + (n ? '<a href="./?d=' + date + '#' + n + '">Read it in ' + esc(where) + '</a>' : '') +
              '<a href="https://www.stepbible.org/?q=strong=' + esc(p.s) + '" target="_blank" rel="noopener">Every use on STEPBible &rarr;</a></p>' +
            '</div></article>';
        }).join('');
  }
  // The day's words as flashcards (assets/practice.js): the front is the word, the back adds the verse it was read in today
  function todayCards(day, picks, books, names) {
    return picks.map(function (p) {
      var ref = p.ref.split(' '), cv = ref[1].split(':'), n = 0, label = '';
      day.portions.forEach(function (x, k) { if (!n && x.ref.split(' ')[0] === ref[0]) { n = k + 1; label = x.label; } });
      var vt = books[ref[0]] && books[ref[0]].chapters ? verseText(books[ref[0]], +cv[0], +cv[1], p.here) : '';
      var ot = origVerse(ORIG[ref[0]], ref[1], p.i);
      var where = (names[ref[0]] || ref[0]) + ' ' + cv[0] + ':' + cv[1];
      return { s: p.s, label: (p.lang === 'he' ? 'Hebrew' : 'Greek') + (label ? ' · from the ' + esc(label) + ' reading' : ''),
        back: (vt ? '<blockquote class="wc-verse"><p>' + vt + '</p>' +
            (ot ? '<p class="wc-orig ' + ot.lang + '" lang="' + ot.lang + '"' + (ot.lang === 'he' ? ' dir="rtl"' : '') + '>' + ot.html + '</p>' : '') +
            '<cite>' + esc(where) + '</cite></blockquote>' : '') +
          '<p class="wc-count">Here translated “' + esc(cleanHere(p.here)) + '”. Used ' + p.n + ' times in the Bible.</p>' +
          '<p class="wc-links">' + (n ? '<a href="./?d=' + date + '#' + n + '">Read it in ' + esc(where) + '</a>' : '') +
          '<a href="https://www.stepbible.org/?q=strong=' + esc(p.s) + '" target="_blank" rel="noopener">Every use on STEPBible &rarr;</a></p>' };
    });
  }
  function wordStudy(day, picks, allPicks, lex, books, names) {
    if (window.DBPractice) {
      DBPractice.init({ box: 'deeper', picks: allPicks, date: date, lex: lex, names: names, today: todayCards(day, picks, books, names) });
      return '';
    }
    return picks.length ? cardsHtml(day, picks, lex, books, names) : '<p class="status">There is no word study for this day yet.</p>';
  }
  var RICH = document.body.classList.contains('dp-rich');
  var IMG = (document.body.getAttribute('data-edition') === 'kids' ? '../' : '') + 'assets/img/';
  function photo(id, name, pos) {
    var bg = document.querySelector('#' + id + ' .ab-photo-bg');
    if (!bg || !name) return;
    var small = window.innerWidth * (window.devicePixelRatio || 1) <= 1100;
    bg.style.backgroundImage = 'url(' + IMG + name + (small ? '-sm' : '') + '.jpg)';
    if (pos) bg.style.backgroundPosition = pos;   // 'pos' in commentary.json, e.g. '50% 20%' to keep a face in view
    bg.classList.add('has-photo');
  }
  function drawRich(day, picks, allPicks, lex, books, names, comm, when) {
    if (KIDS) { var tor = document.getElementById('torah'); if (tor) tor.remove(); }   // the book and the Torah Class: Classic only
    function set(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }
    set('dp-when', esc(when));
    // Photos: the word study rotates by day (the archaeology still life every other day); the commentary has its own photo for the portion, or a general one
    var cImg = comm ? (comm.image || 'deeper-scrolls') : '';
    var wImgs = ['deeper-archaeology', 'deeper-scribe', 'deeper-archaeology', 'deeper-scribe2', 'deeper-archaeology', 'deeper-scrolls'].filter(function (n) { return n !== cImg; });
    var dayNo = Math.round(new Date(date + 'T12:00:00').getTime() / 864e5);
    photo('words-top', wImgs[dayNo % wImgs.length]);
    var ws = wordStudy(day, picks, allPicks, lex, books, names);
    if (ws) box.innerHTML = ws;
    var cs = document.querySelectorAll('.cm-only');
    cs.forEach(function (el) { el.hidden = !comm; });
    if (comm) {      // the teaser: the article itself opens on read.html (assets/article.js)
      var href = 'read.html?d=' + date + '&a=weekly';
      set('tz-eyebrow', 'This week’s commentary · <em>' + esc(day.parsha.name) + '</em>');
      var tw = esc(comm.title).split(' '), k = comm.em ? comm.em.split(' ').length : tw.length > 3 ? 2 : 1;   // the last word or two in italics, as on the About pages ('em' in the data overrides)
      set('tz-title', tw.slice(0, -k).join(' ') + ' <em>' + tw.slice(-k).join(' ') + '</em>');
      // A taste of the text: the first paragraph of the commentary itself, its first sentences up to about 30 words
      var p1 = (comm.blocks.filter(function (b) { return b.k !== 'q'; })[0] || {}).t || '', taste = '', n = 0;
      (p1.match(/[^.!?]+[.!?]+["”’)]?\s*/g) || [p1]).some(function (sn) {
        if (/^\s*[“"]/.test(sn) && taste) return true;            // stop before a quotation
        taste += sn; n += sn.split(/\s+/).length; return n >= 30;
      });
      set('tz-lead', lordify(esc(taste.trim())) + ' …');
      set('tz-from', 'From Lars Enarson’s commentary on <em>' + esc(day.parsha.name) + '</em> in <em>Messiah in the Torah</em>, Vol. I.');
      var tz = document.getElementById('tz-img');
      if (tz) { tz.href = href; tz.style.backgroundImage = comm.image === '' ? 'none' : 'url(' + IMG + (comm.image || 'deeper-scrolls') + '-sm.jpg)';   // "" = no picture yet
        if (comm.pos) tz.style.backgroundPosition = comm.pos; }
      var tb = document.getElementById('tz-btn'); if (tb) tb.href = href;
    }
    var back = document.getElementById('dp-back');
    if (back) back.href = './?d=' + date;
    var at = location.hash && document.getElementById(location.hash.slice(1));
    if (at) at.scrollIntoView();
    document.dispatchEvent(new Event('deeper-ready'));
  }

  var date = new URLSearchParams(location.search).get('d') || today();
  var DATA = KIDS ? 'data/kids/' : 'data/';
  Promise.all([
    getJSON(DATA + 'days/' + date + '.json'),
    getJSON(DATA + 'word-picks.json'),
    getJSON('data/words/lex-he.json'),
    getJSON('data/words/lex-grc.json'),
    getJSON('data/bsb/index.json'),
    KIDS ? Promise.resolve({}) : getJSON('data/commentary.json', true).then(function (c) { return window.DBDrafts ? DBDrafts.add(c) : c; }).catch(function () { return {}; }),
    getJSON('data/words/card-glosses.json').catch(function () { return {}; })
  ]).then(function (res) {
    var day = res[0], picks = res[1][date] || [], lex = { he: res[2], grc: res[3] };
    // The cards' big meaning: two or three words where the word has them (tools/card-glosses.txt)
    Object.keys(res[6]).forEach(function (k) { var e = lex.he[k] || lex.grc[k]; if (e) e[2] = res[6][k]; });
    var comm = day.parsha && (res[5].portions || {})[day.parsha.name];
    var names = {};
    res[4].forEach(function (b) { names[b.id] = b.name === 'Song' ? 'Song of Songs' : b.name === 'Psalm' ? 'Psalms' : b.name; });
    var d = new Date(date + 'T12:00:00');
    var when = d.toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] +
      (day.hebrewDate ? ' · ' + day.hebrewDate.replace(/\s+\d{4}$/, '') : '');
    document.title = KIDS ? 'Dig deeper · Daily Bread for Kids' : 'Learn · Daily Bread Online';
    var allPicks = res[1];
    var books = {};
    picks.forEach(function (p) { books[p.ref.split(' ')[0]] = 1; });
    return Promise.all(Object.keys(books).map(function (b) {
      return Promise.all([getJSON('data/bsb/' + b + '.json'), getJSON('data/orig/' + b + '.json').catch(function () { return null; })])
        .then(function (r) { books[b] = r[0]; ORIG[b] = r[1]; });
    }))
      .then(function () {
        // Rich layout (marketing-style page with photo sections, deeper.html): the page carries its own headings
        if (RICH) return drawRich(day, picks, allPicks, lex, books, names, comm, when);
        var html = '<p class="dp-eyebrow">' + esc(when) + '</p>' +
          '<h1 class="dp-title">Dig deeper</h1>' +
          '<h2 class="dp-h">Word study</h2>' +
          '<p class="dp-lead">' + (KIDS
            ? 'Here are two words from today’s reading, one in Hebrew and one in Greek. Can you read them? Do you know what they mean? Have a guess, then tap to see!'
            : 'Two words from today’s readings, in the languages they were written in. Can you read them, and do you know what they mean? Make a guess, then reveal the answer.') + '</p>';
        if (!picks.length) html += '<p class="status">There is no word study for this day yet.</p>';
        html += cardsHtml(day, picks, lex, books, names);
        if (comm) html += commentaryHtml(comm, day.parsha.name);
        html += '<p class="dp-back"><a href="./?d=' + date + '">&larr; Back to ' + (date === today() ? 'today’s readings' : 'the readings') + '</a></p>';
        box.innerHTML = html;
        var at = location.hash && document.getElementById(location.hash.slice(1));
        if (at) at.scrollIntoView();
      });
  }).catch(function (err) {
    box.innerHTML = '<p class="status">Sorry, this page could not be loaded. (' + esc(err.message) + ')</p>' +
      '<p class="dp-back"><a href="./">&larr; Back to today’s readings</a></p>';
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.wc-reveal');
    if (!b) return;
    var a = document.getElementById(b.getAttribute('aria-controls'));
    var open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    a.hidden = !open;
    b.textContent = open ? 'Hide' : (KIDS ? 'Show me!' : 'Reveal the meaning');
    b.closest('.wcard').classList.toggle('is-open', open);
  });
})();
