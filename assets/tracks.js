/* Daily Bread Online — private study tracks
 *
 * Extra reading beyond the Daily Bread plan, shown only to the accounts in READERS (John and Sofia): Devotional,
 * Second Temple Literature, Rabbinics and Early Christian Writings. Each track works through its books in order,
 * one unit at a time (a chapter, a lesson, or for Pirkei Avot one mishnah). A track remembers only where you are,
 * never a date to keep up with, so it can never put you behind, and it never touches the plan's progress.
 *
 *   study.html          the reading pages (#1–#4), like Today's readings, with "Mark … Complete" at the bottom
 *   deeper.html         a "Your study" section with the four tracks
 *   index.html          a "Your study" option in the Dig deeper box once the day's readings are done
 *   progress.html       a "Your study" section: where each track stands, book by book, and the last chapters read
 *
 * Texts: data/tracks/ (built by tools/build_tracks.py). Marks: localStorage['dbs-tracks'] = { done: { "enoch:5": "2026-10-27" } }
 * (book id and unit number), synced with the account's progress by assets/account.js. Load after account.js.
 */
(function () {
  'use strict';
  if (document.body.getAttribute('data-edition') === 'kids') return;

  // SHA-256 of the account email in lower case: the address itself is not written in the page
  var JOHN = '301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80';
  var READERS = [JOHN, '1b4429e97297a7aa7497ff8617fe03191fb9af2fe95b4180cdaa9371bf23609f'];   // John, Sofia
  var reader = null;     // the signed-in reader's hash, once allowed() has checked it
  var readyDone, ready = new Promise(function (r) { readyDone = r; });   // this page's sections drawn (for the day's ebook)
  var TKEY = 'dbs-tracks', PREFS = 'dbs-tracks-prefs';
  var DATA = 'data/tracks/';
  var PAGE = document.body.getAttribute('data-page') || 'today';
  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function shortDate(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }); }

  // ── Who may see the tracks ──
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function allowed() {
    var a = load('dbs-auth'), e = a && a.email;
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase()))
      .then(function (b) { var h = hex(b), ok = READERS.indexOf(h) >= 0; reader = ok ? h : null; return ok; }).catch(function () { return false; });
  }

  // ── Marks ──
  // Murray's lessons were one unit each ("murray:5"); now each is two parts ("prayer:9", "prayer:10"). Old marks,
  // here or arriving from another device, become both parts of their lesson.
  // Pirkei Avot was one mishnah a unit ("avot:7", counted through the tractate); now three at a time ("avot3:3" = 1:7–9).
  // A reading counts as read when every mishnah in it was marked (the latest date); the old marks are then dropped.
  function migrate(done) {
    var changed = false;
    Object.keys(done).forEach(function (k) {
      var m = /^murray:(\d+)$/.exec(k);
      if (!m) return;
      var n = +m[1];
      ['prayer:' + (2 * n - 1), 'prayer:' + (2 * n)].forEach(function (nk) { if (!done[nk]) done[nk] = done[k]; });
      delete done[k]; changed = true;
    });
    if (Object.keys(done).some(function (k) { return /^avot:\d+$/.test(k); })) {
      AVOT_GROUPS.forEach(function (g, gi) {
        var at = AVOT_OFF[g[0] - 1], last = '';
        for (var j = g[1]; j <= g[2]; j++) { var d = done['avot:' + (at + j)]; if (!d) return; if (d > last) last = d; }
        if (!done['avot3:' + (gi + 1)]) done['avot3:' + (gi + 1)] = last;
      });
      Object.keys(done).forEach(function (k) { if (/^avot:\d+$/.test(k)) delete done[k]; });
      changed = true;
    }
    return changed;
  }
  var AVOT_PER = [18, 16, 18, 22, 23, 11], AVOT_GROUPS = [], AVOT_OFF = [0];   // as in data/tracks/index.json (avot3.groups)
  AVOT_PER.forEach(function (n, c) {
    AVOT_OFF.push(AVOT_OFF[c] + n);
    var g = Math.floor(n / 3);
    for (var k = 0; k < g; k++) AVOT_GROUPS.push([c + 1, 3 * k + 1, k < g - 1 ? 3 * k + 3 : n]);
  });
  function marks() {
    var s = load(TKEY);
    if (s && s.done && migrate(s.done)) { store(TKEY, s); try { window.dispatchEvent(new Event('dbs-progress-saved')); } catch (e) { /* ignore */ } }
    return s && s.done ? s.done : {};
  }
  function setMark(key, on) {
    var s = load(TKEY) || {};
    s.done = s.done || {};
    if (on) s.done[key] = todayISO(); else delete s.done[key];
    store(TKEY, s);
    try { window.dispatchEvent(new Event('dbs-progress-saved')); } catch (e) { /* ignore */ }   // account.js syncs it
  }
  function prefs() { return load(PREFS) || {}; }
  // Books a reader had already read before the tracks began: marked "before" once (not a date, so not in the day log)
  var PRE_READ = {};
  PRE_READ[JOHN] = { '1maccabees': 16, didache: 16 };
  function seedPreRead() {
    var mine = PRE_READ[reader] || {};
    var p = prefs(), seeded = p.seeded || {}, s = load(TKEY) || {}, changed = false;
    s.done = s.done || {};
    Object.keys(mine).forEach(function (b) {
      var key = reader.slice(0, 8) + ':' + b;
      if (seeded[key]) return;
      for (var i = 1; i <= mine[b]; i++) if (!s.done[b + ':' + i]) { s.done[b + ':' + i] = 'before'; changed = true; }
      seeded[key] = 1;
    });
    p.seeded = seeded; store(PREFS, p);
    if (changed) { store(TKEY, s); try { window.dispatchEvent(new Event('dbs-progress-saved')); } catch (e) { /* ignore */ } }
  }
  function setPref(k, v) { var p = prefs(); p[k] = v; store(PREFS, p); }
  function siteSettings() { var s = load('dbs-settings') || {}; if (!('messianic' in s)) s.messianic = true; return s; }   // same default as reader.js

  // ── Texts ──
  var idxP = null, files = {};
  function index() { return idxP || (idxP = getJSON(DATA + 'index.json').catch(function (e) { idxP = null; throw e; })); }
  function file(path) { return files[path] || (files[path] = getJSON(DATA + path).catch(function (e) { delete files[path]; throw e; })); }
  function mkey(book, i) { return book + ':' + i; }

  // Where a track stands: the first unit not marked, book by book (books not yet available are passed over)
  function position(ix, track, done) {
    for (var b = 0; b < track.books.length; b++) {
      var id = track.books[b], m = ix.books[id];
      if (m.pending) continue;
      for (var i = 1; i <= m.units; i++) if (!done[mkey(id, i)]) return { book: id, i: i };
    }
    return null;
  }
  // The unit of this track marked today, if any (the latest one): the track then stays on it for the day
  function doneToday(ix, track, done) {
    var today = todayISO(), best = null;
    track.books.forEach(function (id, bi) {
      var m = ix.books[id];
      for (var i = 1; i <= m.units; i++) if (done[mkey(id, i)] === today) best = { book: id, i: i, bi: bi };
    });
    return best;
  }
  function after(ix, track, at) {        // the unit after this one in the track
    var bi = track.books.indexOf(at.book), m = ix.books[at.book];
    if (at.i < m.units) return { book: at.book, i: at.i + 1 };
    for (var b = bi + 1; b < track.books.length; b++) if (!ix.books[track.books[b]].pending) return { book: track.books[b], i: 1 };
    return null;
  }
  function trackUnits(ix, track) { return track.books.reduce(function (n, id) { return n + (ix.books[id].pending ? 0 : ix.books[id].units); }, 0); }

  var MURRAY_ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh',
    'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth',
    'Twenty-first', 'Twenty-second', 'Twenty-third', 'Twenty-fourth', 'Twenty-fifth', 'Twenty-sixth', 'Twenty-seventh',
    'Twenty-eighth', 'Twenty-ninth', 'Thirtieth', 'Thirty-first'];
  function avotAt(m, i) { var c = 0; while (c < m.per.length && i > m.per[c]) { i -= m.per[c]; c++; } return { c: c, m: i - 1 }; }
  function mishnahAt(m, i) {
    for (var t = 0; t < m.tractates.length; t++) { var n = m.tractates[t][3]; if (i <= n) return { t: m.tractates[t], c: i - 1 }; i -= n; }
    return null;
  }
  // A short name for a unit, without loading its text where possible ("1 Enoch 5", "Pirkei Avot 2:4", "Berakhot 3")
  function unitName(ix, book, i) {
    var m = ix.books[book];
    if (m.kind === 'avot') { var a = avotAt(m, i); return Promise.resolve('Pirkei Avot ' + (a.c + 1) + ':' + (a.m + 1)); }
    if (m.kind === 'avot3') return Promise.resolve(avotName(m, i));
    if (m.kind === 'mishnah') { var x = mishnahAt(m, i); return Promise.resolve('Mishnah ' + x.t[1] + ' ' + (x.c + 1)); }
    if (book === 'prayer') {     // two parts to a lesson: units 1–2 the Preface, 3–64 the lessons, 65–66 the note on Müller
      var L = Math.ceil(i / 2), part = ' (' + (i % 2 ? 1 : 2) + '/2)';
      return Promise.resolve((L === 1 ? 'Murray, Preface' : L <= 32 ? 'Murray, ' + MURRAY_ORD[L - 2] + ' Lesson' : 'Murray, Note on George Müller') + part);
    }
    if (book === 'enoch') return file(m.file).then(function (b) { return '1 Enoch ' + b.units[i - 1].t.replace(/^Chapter /, ''); });
    if (book === 'hermas') return file(m.file).then(function (b) { return 'Hermas, ' + b.units[i - 1].t.replace(' · Chapter ', ', chapter '); });
    if (m.pending) return Promise.resolve(m.title + ' ' + i);
    return Promise.resolve(m.title + ' ' + i);
  }
  function avotName(m, i) { var g = m.groups[i - 1]; return 'Pirkei Avot ' + g[0] + ':' + g[1] + '–' + g[2]; }
  // A unit ready to show: { head, sub, blocks, by, hebrew }
  function getUnit(ix, book, i) {
    var m = ix.books[book];
    if (m.kind === 'avot3') {     // three mishnayot at a time
      return file(m.file).then(function (f) {
        var g = m.groups[i - 1];
        return { head: avotName(m, i), sub: 'Ethics of the Fathers · chapter ' + g[0],
          blocks: f.chapters[g[0] - 1].slice(g[1] - 1, g[2]), by: m.by, mishnah: true };
      });
    }
    if (m.kind === 'avot') {
      return file(m.file).then(function (f) {
        var a = avotAt(m, i), b = f.chapters[a.c][a.m];
        return { head: 'Pirkei Avot ' + (a.c + 1) + ':' + (a.m + 1), sub: 'Ethics of the Fathers',
          blocks: [b], by: m.by, mishnah: true };
      });
    }
    if (m.kind === 'mishnah') {
      var x = mishnahAt(m, i);
      return file('mishnah/' + x.t[0] + '.json').then(function (f) {
        return { head: x.t[1] + ' ' + (x.c + 1), sub: 'Mishnah, Seder ' + x.t[2] + ' · chapter ' + (x.c + 1) + ' of ' + x.t[3],
          blocks: f.chapters[x.c], by: m.by, mishnah: true, he: f.heTitle };
      });
    }
    return file(m.file).then(function (f) {
      var u = f.units[i - 1], head, sub;
      if (book === 'prayer') { head = u.s || u.t; sub = (u.s ? u.t + ' · ' : '') + 'Part ' + u.part + ' of 2'; }
      else if (book === 'hermas') { head = u.t.replace(' · Chapter ', ', chapter '); sub = (u.s ? u.s + ' · ' : '') + 'The Shepherd of Hermas'; }
      else if (book === 'enoch') { head = '1 Enoch ' + u.t.replace(/^Chapter /, ''); sub = u.s || ''; }
      else if (book === 'odes') { head = 'Ode ' + i; sub = u.s || ''; }
      else { head = f.title + ' ' + u.t.replace(/^Chapter /, ''); sub = u.s || ''; }
      return { head: head, sub: sub, blocks: u.b, by: f.by, note: i === 1 ? f.note : null, poetry: !!f.poetry, notes: u.notes || null };
    });
  }

  // ── Messianic filter (the same word list as the Bible text in assets/reader.js, plus a few for older English) ──
  function wordReplacer(map) {
    var keys = Object.keys(map).sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(?<![A-Za-z\\-])(' + keys.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') +
      ')(?![A-Za-z]|-[a-z])([’ʼ](?=\\s))?', 'g');
    return function (text) {
      return text.replace(re, function (m, name, apos) {
        var to = map[name];
        return to + (apos ? (/s$/.test(name) && !/s$/.test(to) ? apos + 's' : apos) : '');
      });
    };
  }
  var messianicWords = wordReplacer({
    'Jesus': 'Yeshua', 'Christ': 'Messiah', 'Christs': 'Messiahs', 'Christ-monger': 'Messiah-monger', 'Christ-mongers': 'Messiah-mongers',
    'Law': 'Torah', 'Old Testament': 'Tanakh',
    'church': 'assembly', 'churches': 'assemblies', 'Church': 'Assembly', 'Churches': 'Assemblies',
    'baptize': 'immerse', 'baptizes': 'immerses', 'baptized': 'immersed', 'baptizing': 'immersing',
    'Baptize': 'Immerse', 'Baptizes': 'Immerses', 'Baptized': 'Immersed', 'Baptizing': 'Immersing',
    'baptise': 'immerse', 'baptised': 'immersed', 'baptising': 'immersing',
    'baptism': 'immersion', 'baptisms': 'immersions', 'Baptism': 'Immersion', 'Baptisms': 'Immersions',
    'baptizer': 'immerser', 'Baptizer': 'Immerser', 'Baptist': 'Immerser',
    'gospel': 'good news', 'Gospel': 'Good news', 'gospels': 'good news',
    'Judas': 'Judah', 'James': 'Jacob', 'Mary': 'Miriam',
    'saints': 'holy ones', 'Saints': 'Holy ones', 'saint': 'holy one', 'Saint': 'Holy one',
    'Hades': 'Sheol'
  });
  var LAW_RE = /(?<![A-Za-z\-])((?:the|The|His|his|My|my|Your|your|Thy|thy|our|Our|this|This|that|God[ʼ’']s|Moses[ʼ’']) )law(?![A-Za-z])(?! of (?:sin|the sin|the Spirit|faith|works|my mind|the Medes|the king|liberty|freedom|nature|love|the land|the Persians|this world|this city|the city|the country|the Lord's|truth))/g;
  // "Gospel" as the name of a book stays: John's Gospel, the Gospel of Luke, this Gospel, his Gospel (the evangelist's),
  // the four / other Gospel, Gospel writers. (The plural, Gospels, is not changed at all.)
  var BOOK_GOSPEL = /(?:\b(?:Matthew|Mark|Luke|John)[ʼ’']s |\b(?:this|his|four|three|other|fourth|first|second|third) )Gospel\b|\bGospel(?= of (?:St\. )?(?:Matthew|Mark|Luke|John)\b| (?:writers?|narratives?|histor(?:y|ies)|records?|harmony)\b)/g;
  function messianic(text) {
    text = text.replace(BOOK_GOSPEL, function (m) { return m.replace('Gospel', 'G\uE000ospel'); });
    return messianicWords(text).replace(LAW_RE, '$1Torah').replace(/\bYeshua Messiah\b/g, 'Yeshua the Messiah').replace(/\uE000/g, '');
  }
  // For Murray, Henry and Ryle only: "Christian" as a person becomes "disciple" (Christians → disciples, Christian's →
  // disciple's, Christians' → disciples'). The singular changes only when what follows shows it is a noun ("every
  // Christian must", "the Christian, who"); as an adjective ("Christian love", "Christian church") it is left in the
  // writer's own words, as are Christianity and Christendom.
  var NOUN_NEXT = /^(?:[,.;:!?)\]”"’—–-]|$|(?:is|was|are|were|be|been|being|has|have|had|may|might|must|should|would|will|shall|can|could|cannot|ought|does|did|do|doth|hath|who|whom|whose|which|that|to|in|at|on|of|for|from|with|by|as|and|or|nor|but|if|when|whenever|while|so|than|then|there|here|too|also|not|never|ever|still|now|himself|herself|alone|indeed|only|always|often|really|truly|already|needs|need not|rests|knows|feels|lives|finds|sees|says|believes|loves|prays|walks|lies|dies|falls|stands|goes|comes|thinks|hopes|wants|gets|becomes|remains|learns|reads|hears|seeks|takes|makes|gives|keeps|suffers|knew|felt|lived|found|saw|said|believed)\b)/;
  function disciples(text) {
    return text.replace(/\b(Christians?)(['’]s|['’](?=\s|$))?(?![A-Za-z-])/g, function (all, word, poss, at, str) {
      var plural = word === 'Christians', rest = str.slice(at + all.length).replace(/^\s+/, '');
      if (!plural && !poss && !NOUN_NEXT.test(rest)) return all;                  // an adjective: leave it
      var before = str.slice(0, at), start = !/\S/.test(before) || /[.!?]["”’)]?\s*$/.test(before) || /^[“"‘(]$/.test(before.slice(-1));
      return (start ? 'D' : 'd') + 'isciple' + (plural ? 's' : '') + (poss || '');
    });
  }
  // Henry, Ryle and Murray: God's Temple capitalized, as in the Bible text (reader.js, TEMPLE_RE), but not pagan temples,
  // the temple of His body, nor believers as the temple of the Holy Spirit ("a living temple", "the temple of our bodies")
  var TEMPLE_RE = /(?<![A-Za-z\-ʼ’'])(?<!\bhis )(?<!up to its )(?<!whose )(?<!idol[ʼ’']s )(?<!(?:are|destroys|for) God[ʼ’']s )(?<!are that )(?<!body is a )(?<!body a [“"])(?<!living )(?<!spiritual )(?<!heathen )temple(?![A-Za-z])(?!\s+of\s+(?:his gods?|their gods|their idols|the gods|Baal|Dagon|Rimmon|Babylon|the Ashtoreths|the great|[Hh]is body|my body|our bod|your bod|the body|the Holy (?:Ghost|Spirit)))/g;
  function filterNode(root, people) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(function (t) {
      var v = messianic(t.nodeValue);
      if (people === true) v = disciples(v).replace(TEMPLE_RE, 'Temple');
      if (v !== t.nodeValue) t.nodeValue = v;
    });
  }

  // ── Rendering a unit ──
  function blocksHtml(u, hebrew) {
    var out = '', para = [], words = 0;
    function flush() { if (para.length) out += '<p>' + para.join(' ') + '</p>'; para = []; words = 0; }
    u.blocks.forEach(function (b) {
      if (b.h) { flush(); out += '<p class="s2">' + esc(b.h) + '</p>'; return; }
      if (b.p) {
        flush();
        out += '<p>' + b.p.replace(/<sup class="fn" data-fn="(\d+)">\d+<\/sup>/g,
          '<button type="button" class="fn-ref st-fn" data-stfn="$1" aria-expanded="false" aria-label="Note $1">$1</button>') + '</p>';
        return;
      }
      if (u.poetry) {        // the Odes: each verse on its own lines, as the hymn is set out
        flush();
        out += '<p class="st-poem"><span class="verse-num">' + esc(b.v) + '</span>' + esc(b.x).replace(/\n+/g, '<br>') + '</p>';
        return;
      }
      if (u.mishnah) {
        flush();
        out += '<p class="st-m"><span class="verse-num">' + b.v + '</span>' + esc(b.x) + '</p>';
        if (hebrew && b.he) out += '<p class="st-he" lang="he" dir="rtl">' + esc(b.he) + '</p>';
        return;
      }
      // verses run on in paragraphs, as in the Bible text; a new paragraph every so often
      if (words > 150 && /[.!?]["”’)]?$/.test(para[para.length - 1] || '')) flush();
      para.push('<span class="verse-num">' + b.v + '</span>' + esc(b.x).replace(/\n+/g, ' '));
      words += String(b.x).split(/\s+/).length;
    });
    flush();
    return out;
  }

  // ═══════════════ study.html ═══════════════
  var view = {};          // track n → { book, i } being shown
  var IX = null;
  // About the book: in the right margin on wide screens, after the text on narrower ones (data/tracks/about.json)
  var aboutP = null;
  function abouts() { return aboutP || (aboutP = file('about.json').catch(function () { aboutP = null; return {}; })); }
  var CLOSE = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2 2 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var INFO = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="0.6" fill="currentColor"/></svg>';
  function aboutHtml(ix, book, a) {
    if (!a || !a.about) return '';
    return '<aside class="st-about" aria-label="About ' + esc(ix.books[book].title) + '"' + (prefs().aboutClosed ? ' hidden' : '') + '>' +
      '<div class="st-about-head"><span>About · ' + esc(ix.books[book].title) + '</span>' +
      '<button type="button" class="st-about-x" data-about="close" aria-label="Close About">' + CLOSE + '</button></div>' +
      '<p class="st-about-p">' + esc(a.about) + '</p>' +
      (a.translation ? '<p class="st-about-tr"><b>Translation.</b> ' + esc(a.translation) + '</p>' : '') + '</aside>';
  }
  function sectionHtml(ix, track, n, total, at, u, about) {
    var done = marks(), on = !!done[mkey(at.book, at.i)], m = ix.books[at.book];
    var canFilter = track.filter || m.filter;   // a whole track, or one book (1 and 2 Maccabees)
    var filterOn = canFilter && !!siteSettings().messianic, hebrew = !!prefs().hebrew;
    var unitWord = m.unit;
    // Laid out as an article (Dec 2026): a full-width banner with the track, title and switches on it, then the text
    var img = BANNERS[track.id];
    var html = '<header class="ar-hero st-hero"><div class="ar-bg' + (img ? '' : ' empty') + '"' +
      (img ? ' data-img="' + img + '" style="background-position:' + (BANNER_POS[track.id] || 'center 42%') + '"' : '') + ' aria-hidden="true"></div>' +
      '<div class="ar-in"><p class="ar-eyebrow"><span class="division-label">' + esc(track.title) + '</span> &middot; <span class="st-where">' + esc(m.title) + ' &middot; ' + at.i + ' of ' + m.units + '</span>' +
      (about ? ' <button type="button" class="info-btn st-info" data-about="toggle" aria-pressed="' + !prefs().aboutClosed +
        '" aria-label="About ' + esc(m.title) + '" title="About ' + esc(m.title) + '">' + INFO + '</button>' : '') + '</p>' +
      '<h2 class="chapter-head ar-title">' + titleHtml(u.head) + '</h2>' +
      (u.sub ? '<p class="chapter-sub ar-from">' + esc(u.sub) + '</p>' : '');
    var tools = [];
    if (canFilter) tools.push('<button type="button" class="st-toggle" data-st="filter" aria-pressed="' + filterOn + '">Messianic Filter</button>');
    if (track.hebrew) tools.push('<button type="button" class="st-toggle" data-st="hebrew" aria-pressed="' + hebrew + '">Hebrew</button>');
    if (reader === JOHN) tools.push(COPY_BTN('study'));   // John's account: copy the section
    if (tools.length) html += '<div class="st-tools ar-pills">' + tools.join('') + '</div>';
    html += '</div></header><div class="ar-body st-body"><div class="ar-col">';
    if (u.note) html += '<p class="st-note">' + esc(u.note) + '</p>';
    html += '<div class="scripture st-text' + (filterOn ? ' st-filter' : '') + '">' + blocksHtml(u, hebrew) + '</div>' +
      (u.notes ? '<div class="st-notes"><p class="st-notes-h">Notes</p><ol>' + u.notes.map(function (x) {
        return '<li data-fn="' + x[0] + '"><span class="st-fn-n">' + x[0] + '</span><span>' + x[1] + '</span></li>';
      }).join('') + '</ol></div>' : '') +
      '<p class="st-by">' + esc(u.by) + '</p>' + aboutHtml(ix, at.book, about);
    html += '<div class="done-row"><nav class="nav-bar">' +
      '<button class="nav-btn" data-go="' + (n - 1) + '"' + (n === 1 ? ' disabled' : '') + '>&larr; Previous</button>' +
      '<div class="nav-center"><button type="button" class="done-btn" data-mark="' + n + '" aria-pressed="' + on + '">' + CHECK_SVG +
      '<span class="done-label">' + (on ? unitWord + ' Complete' : 'Mark ' + unitWord + ' Complete') + '</span></button>' +
      '<span class="nav-indicator">' + n + ' of ' + total + '</span></div>' +
      (n < total ? '<button class="nav-btn primary" data-go="' + (n + 1) + '">Next &rarr;</button>'
                 : '<a class="nav-btn primary" href="progress.html#study">Progress &rarr;</a>') +
      '</nav><p class="done-next"></p></div></div></div>';
    return html;
  }
  // The title on a banner or card, its last part in italics as on the About pages: on a card after a comma ("Murray,
  // *First Lesson (2/2)*"); otherwise a closing number ("1 Enoch *10*", "Pirkei Avot *1:7*"). A title in words
  // (Murray's "Lord, teach us to pray") stays as it is.
  function titleHtml(t, card) {
    t = String(t || '');
    var k = t.lastIndexOf(', ');
    if (card && k > 0) return esc(t.slice(0, k + 1)) + ' <em>' + esc(t.slice(k + 2)) + '</em>';
    k = t.lastIndexOf(' ');
    if (k > 0 && /\d/.test(t.slice(k + 1))) return esc(t.slice(0, k)) + ' <em>' + esc(t.slice(k + 1)) + '</em>';
    return esc(t);
  }
  // A banner's photo: the small copy on phones; faded in once loaded
  function heroPhoto(root) {
    (root || document).querySelectorAll('.ar-bg[data-img]').forEach(function (bg) {
      var url = 'assets/img/' + bg.getAttribute('data-img') + (window.innerWidth * (window.devicePixelRatio || 1) <= 1100 ? '-sm' : '') + '.jpg';
      if (bg.getAttribute('data-src') === url) return;
      bg.setAttribute('data-src', url);
      var pic = new Image();
      pic.onload = function () { bg.style.backgroundImage = 'url(' + url + ')'; bg.classList.add('on'); };
      pic.src = url;
    });
  }
  // Gentle parallax for the banners (as on Dig deeper and About)
  function parallax() {
    if (parallax.on || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    parallax.on = true;
    var ticking = false;
    function move() {
      ticking = false;
      var vh = window.innerHeight;
      document.querySelectorAll('.ar-bg').forEach(function (bg) {
        var r = bg.parentNode.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh || !r.height) return;
        var t = (r.top + r.height / 2 - vh / 2) / (vh + r.height);
        bg.style.transform = 'translate3d(0,' + (t * 0.2 * r.height).toFixed(1) + 'px,0)';
      });
    }
    parallax.move = move;
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(move); } }, { passive: true });
    window.addEventListener('resize', move);
    move();
  }
  function drawSection(n) {
    var ix = IX, track = ix.tracks[n - 1], sec = document.getElementById('portion-' + n), at = view[n];
    if (!sec) return Promise.resolve();
    if (!at) {
      sec.innerHTML = '<div class="ar-body"><div class="ar-col"><p class="division-label">' + esc(track.title) + '</p><h2 class="chapter-head">All done</h2>' +
        '<p class="chapter-sub">Every book in this track is marked complete.</p></div></div>';
      return Promise.resolve();
    }
    return Promise.all([getUnit(ix, at.book, at.i), abouts()]).then(function (r) {
      var u = r[0];
      sec.innerHTML = sectionHtml(ix, track, n, ix.tracks.length, at, u, r[1][at.book]);
      if ((track.filter || ix.books[at.book].filter) && siteSettings().messianic) sec.querySelectorAll('.st-text, .chapter-head, .chapter-sub').forEach(function (el) { filterNode(el, at.book === 'prayer'); });
      // A drop cap where the text opens with plain prose (Murray), not on verse numbers, poetry or a mishnah
      var p1 = sec.querySelector('.st-text > p');
      if (p1 && !p1.classList.length && !p1.querySelector('.verse-num')) dropCap(p1);
      heroPhoto(sec);
      parallax();
      drawDoneNext(n);
      placeAbout();
    }).catch(function () {
      sec.innerHTML = '<p class="status">Could not load this reading. Please check your connection and try again.</p>';
    });
  }
  // Wide screens: the About card starts level with the first line of the text, not the title
  var WIDE = window.matchMedia ? window.matchMedia('(min-width: 1280px)') : { matches: false };
  // A painted banner behind the top of each track, full width, fading into the page just above the text
  var BANNERS = { devotional: 'study-devotional', 'second-temple': 'study-second-temple', 'early-christian': 'study-early-christian',
    rabbinics: 'study-rabbinics' };
  // Where each banner's subject sits (CSS background-position), so faces stay clear of the title at the foot
  var BANNER_POS = { rabbinics: '54% 22%', 'early-christian': '36% 26%' };
  function placeBanner() { }   // the old banner behind the page's top (before Dec 2026); each track now has its own .ar-hero
  function placeAbout() {
    placeBanner();
    document.querySelectorAll('.ar-col').forEach(function (col) {
      var card = col.querySelector(':scope > .st-about');
      if (!card || !col.offsetParent) return;
      if (!WIDE.matches) { card.style.top = ''; return; }
      var first = col.querySelector('.st-text > p:not(.s2), .cmx-text > .cm-p') || col.querySelector('.st-text, .cmx-text');
      if (!first) return;
      var top = first.getBoundingClientRect().top - col.getBoundingClientRect().top;
      var lh = parseFloat(getComputedStyle(first).lineHeight) || 0, fs = parseFloat(getComputedStyle(first).fontSize) || 0;
      card.style.top = Math.round(top + Math.max(0, (lh - fs) / 2)) + 'px';   // the cap height of the first line, not its leading
    });
  }
  window.addEventListener('resize', placeAbout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeAbout);   // web fonts change line heights
  if (WIDE.addEventListener) WIDE.addEventListener('change', placeAbout);
  function drawDoneNext(n) {
    var sec = document.getElementById('portion-' + n), at = view[n];
    if (!sec || !at) return;
    var el = sec.querySelector('.done-next'), track = IX.tracks[n - 1];
    if (!marks()[mkey(at.book, at.i)]) { el.innerHTML = ''; return; }
    var nx = after(IX, track, at);
    if (!nx) { el.innerHTML = 'That was the last one in this track. Well done!'; return; }
    unitName(IX, nx.book, nx.i).then(function (name) {
      el.innerHTML = 'Next time: ' + esc(name) + '. <button type="button" class="link-btn" data-ahead="' + n + '">Read it now &rarr;</button>';
    });
  }
  // ── A note in a bubble over the text, as for the Bible's translation notes (hover with a mouse, tap to keep it open) ──
  var pop = null, popFor = null, pinned = false, hideTimer = null;
  function popEl() {
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'st-pop'; pop.className = 'fn-pop'; pop.setAttribute('role', 'dialog'); pop.hidden = true;
      document.getElementById('reader').appendChild(pop);
    }
    return pop;
  }
  function showPop(btn) {
    var li = btn.closest('.portion') && btn.closest('.portion').querySelector('.st-notes li[data-fn="' + btn.getAttribute('data-stfn') + '"]');
    if (!li) return;
    var p = popEl();
    clearTimeout(hideTimer);
    if (popFor && popFor !== btn) popFor.setAttribute('aria-expanded', 'false');
    popFor = btn; btn.setAttribute('aria-expanded', 'true');
    p.innerHTML = '<sup class="fn-pop-label">' + btn.textContent + '</sup>' + li.lastElementChild.innerHTML;
    p.hidden = false;
    var reader = document.getElementById('reader').getBoundingClientRect(), b = btn.getBoundingClientRect(), w = p.offsetWidth;
    var left = Math.max(12, Math.min(b.left + b.width / 2 - reader.left - w / 2, reader.width - w - 12));
    var above = b.top > p.offsetHeight + 24;
    p.style.left = left + 'px';
    p.style.top = (above ? b.top - reader.top - p.offsetHeight - 10 : b.bottom - reader.top + 10) + 'px';
    p.classList.toggle('above', above); p.classList.toggle('below', !above);
    p.style.setProperty('--arrow-x', (b.left + b.width / 2 - reader.left - left) + 'px');
  }
  function closePop() {
    pinned = false;
    if (popFor) popFor.setAttribute('aria-expanded', 'false');
    popFor = null;
    if (pop) pop.hidden = true;
  }
  function togglePop(btn) {
    if (popFor === btn && pinned) { closePop(); return; }
    showPop(btn); pinned = true;
  }
  if (PAGE === 'study') {
    if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      document.addEventListener('mouseover', function (e) {
        var fn = e.target.closest && e.target.closest('.st-fn');
        if (fn && !pinned) showPop(fn);
        if (e.target.closest && e.target.closest('#st-pop')) clearTimeout(hideTimer);
      });
      document.addEventListener('mouseout', function (e) {
        var fn = e.target.closest && e.target.closest('.st-fn, #st-pop');
        if (fn && !pinned) hideTimer = setTimeout(closePop, 200);
      });
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
    window.addEventListener('resize', function () { if (popFor) showPop(popFor); });
  }
  function headerHtml() { return ''; }   // each track now opens on its own banner (Dec 2026): no page title or tabs
  function show(n, scroll) {
    closePop();
    var total = IX.tracks.length;
    n = Math.min(Math.max(n || 1, 1), total);
    document.querySelectorAll('#portions .portion').forEach(function (s) { s.classList.toggle('active', s.id === 'portion-' + n); });
    document.querySelectorAll('.st-tabs a').forEach(function (a) {
      if (+a.getAttribute('data-tab') === n) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (location.hash !== '#' + n) { try { history.replaceState(null, '', location.pathname + '#' + n); } catch (e) { location.hash = '#' + n; } }
    if (scroll !== false) window.scrollTo({ top: 0, behavior: 'auto' });
    placeAbout();
    if (parallax.move) parallax.move();
    if (show.at !== n) { show.at = n; nextSection('track' + n, todayISO()); }
  }
  function studyPage() {
    var main = document.getElementById('portions');
    allowed().then(function (ok) {
      if (ok) seedPreRead();
      if (!ok) {
        document.getElementById('st-header').innerHTML = '<h1 class="st-title">Your study</h1>';
        main.innerHTML = '<p class="st-private">This page is part of a personal study plan and opens only for the account it belongs to. ' +
          (load('dbs-auth') ? '' : '<button type="button" class="link-btn" data-acct="open">Sign in</button> if it is yours, or ') +
          '<a href="./">go to today’s readings</a>.</p>';
        return;
      }
      return index().then(function (ix) {
        IX = ix;
        var done = marks(), q = new URLSearchParams(location.search);
        ix.tracks.forEach(function (t, k) { view[k + 1] = doneToday(ix, t, done) || position(ix, t, done); });
        // A link from the Progress page: ?t=<track>&b=<book>&u=<n>
        var want = 0;
        if (q.get('t')) {
          ix.tracks.forEach(function (t, k) {
            if (t.id !== q.get('t')) return;
            want = k + 1;
            var b = q.get('b'), u = +q.get('u');
            if (b && t.books.indexOf(b) >= 0 && u >= 1 && u <= ix.books[b].units) view[want] = { book: b, i: u };
          });
        }
        document.getElementById('st-header').innerHTML = headerHtml();
        main.innerHTML = ix.tracks.map(function (t, k) {
          return '<section class="portion" id="portion-' + (k + 1) + '" aria-label="' + esc(t.title) + '"><p class="status">Loading…</p></section>';
        }).join('');
        var first = want || +(location.hash.match(/^#(\d)$/) || [])[1] || firstOpen();
        show(first, false);
        return Promise.all(ix.tracks.map(function (t, k) { return drawSection(k + 1); }));
      });
    }).catch(function () { main.innerHTML = '<p class="status">Could not load the study tracks. Please check your connection and try again.</p>'; })
      .then(function () { readyDone(); });
  }
  function firstOpen() {       // the first track not yet read today
    var done = marks();
    for (var k = 0; k < IX.tracks.length; k++) if (!doneToday(IX, IX.tracks[k], done)) return k + 1;
    return 1;
  }
  if (PAGE === 'study') {
    document.addEventListener('click', function (e) {
      var fn = e.target.closest && e.target.closest('.st-fn');
      if (fn) { togglePop(fn); return; }
      if (!(e.target.closest && e.target.closest('#st-pop'))) closePop();
      var t = e.target.closest && e.target.closest('[data-go], [data-mark], [data-ahead], [data-st], [data-about], .st-tabs a');
      if (!t || !IX) return;
      if (t.hasAttribute('data-go')) { show(+t.getAttribute('data-go')); return; }
      if (t.matches('.st-tabs a')) { e.preventDefault(); show(+t.getAttribute('data-tab'), false); return; }
      if (t.hasAttribute('data-ahead')) {
        var k = +t.getAttribute('data-ahead'), nx = after(IX, IX.tracks[k - 1], view[k]);
        if (nx) { view[k] = nx; drawSection(k).then(function () { window.scrollTo({ top: 0, behavior: 'auto' }); }); }
        return;
      }
      if (t.hasAttribute('data-about')) {
        var closed = t.getAttribute('data-about') === 'close' ? true : !prefs().aboutClosed;
        setPref('aboutClosed', closed);
        document.querySelectorAll('.st-about').forEach(function (c) { c.hidden = closed; });
        placeAbout();
        document.querySelectorAll('.st-info').forEach(function (b) { b.setAttribute('aria-pressed', String(!closed)); });
        if (!closed) { var card = t.closest('.portion') && t.closest('.portion').querySelector('.st-about'); if (card && card.getBoundingClientRect().top > innerHeight) card.scrollIntoView({ block: 'nearest' }); }
        return;
      }
      if (t.hasAttribute('data-st')) {
        var what = t.getAttribute('data-st'), on = t.getAttribute('aria-pressed') !== 'true';
        if (what === 'filter') { var s = siteSettings(); s.messianic = on; store('dbs-settings', s); }
        else setPref('hebrew', on);
        IX.tracks.forEach(function (tr, j) { if (what === 'filter' || tr.hebrew) drawSection(j + 1); });
        return;
      }
      if (t.hasAttribute('data-mark')) {
        var n = +t.getAttribute('data-mark'), at = view[n], key = mkey(at.book, at.i), now = !marks()[key];
        setMark(key, now);
        t.setAttribute('aria-pressed', String(now));
        t.querySelector('.done-label').textContent = (now ? '' : 'Mark ') + IX.books[at.book].unit + ' Complete';
        drawDoneNext(n);
        nextSection('track' + n, todayISO());
        if (now) {     // like Today: on to the next track not yet read today
          var done = marks(), next = 0;
          for (var j = n + 1; j <= IX.tracks.length && !next; j++) if (!doneToday(IX, IX.tracks[j - 1], done)) next = j;
          if (next) setTimeout(function () { if (marks()[key] && document.getElementById('portion-' + n).classList.contains('active')) show(next); }, 1100);
        }
      }
    });
    window.addEventListener('hashchange', function () { var m = location.hash.match(/^#(\d)$/); if (m && IX) show(+m[1], false); });
    // Signed in or synced on another device: draw again
    var redraw = function () {   // marks arrived from another device: move each track on to where the reader is now
      if (!IX) return studyPage();
      var done = marks(), qt = new URLSearchParams(location.search).get('t');
      IX.tracks.forEach(function (t, k) {
        if (t.id !== qt) view[k + 1] = doneToday(IX, t, done) || position(IX, t, done);   // a track opened from a Progress link stays put
        drawSection(k + 1);
      });
    };
    document.addEventListener('dbs-account-changed', function () { if (!IX) studyPage(); });
    window.addEventListener('dbs-tracks-synced', redraw);
    studyPage();
  }

  // ═══════════════ Portrait cards: Your study on deeper.html, and "Next in your study" under each article ═══════════════
  // One card for each of the day's commentaries (Prophets, Writings, Apostles: read.html?d=DATE&a=<id>) and one for each
  // track (study.html#n): the picture fills the card, the title on its foot. Reading times from the word counts.
  function minutes(words) { return Math.max(1, Math.round(words / 230)) + ' min'; }
  function dayOf(date) { return getJSON('data/days/' + date + '.json').catch(function () { return null; }); }
  function commPicks(day) {
    return COMM.map(function (c) {
      return day && (day.portions || []).filter(function (p) { return c.from.indexOf(p.label) >= 0 && !p.optional; })[0] || null;
    });
  }
  function commCards(date) {
    return dayOf(date).then(function (day) {
      var picks = commPicks(day);
      return Promise.all(picks.map(function (p) { return p ? commentaryFor(p.ref).catch(function () { return null; }) : null; }))
        .then(function (res) {
          var out = [];
          picks.forEach(function (p, k) {
            var d = res[k];
            if (!p || !d || !d.parts.length) return;
            var c = COMM[k], name = refName(p.ref), words = 0;
            d.parts.forEach(function (x) { x.p.forEach(function (t) { words += String(t).split(/\s+/).length; }); });
            out.push({ id: c.id, k: c.label + ' &middot; ' + esc(name),
              t: (d.who === 'ryle' ? 'Ryle on ' : 'Matthew Henry on ') + '<em>' + esc(name) + '</em>',
              m: (d.who === 'ryle' ? 'Expository Thoughts on the Gospels' : 'Concise Commentary') + ' &middot; ' + minutes(words),
              img: COMM_IMAGES[c.id], href: 'read.html?d=' + date + '&a=' + c.id, done: commStudied(d) });
          });
          return out;
        });
    });
  }
  function trackCards() {
    return index().then(function (ix) {
      var done = marks();
      return Promise.all(ix.tracks.map(function (t, k) {
        var today = doneToday(ix, t, done), shown = today || position(ix, t, done);
        return (shown ? unitName(ix, shown.book, shown.i) : Promise.resolve('All done')).then(function (name) {
          var b = shown && ix.books[shown.book], w = b && b.uw ? b.uw[shown.i - 1] : 0;
          return { id: 'track' + (k + 1), k: esc(t.title), t: titleHtml(name, true), done: !!today, img: BANNERS[t.id], pos: BANNER_POS[t.id],
            m: (b ? esc(b.title) : '') + (w ? ' &middot; ' + minutes(w) : ''), href: 'study.html#' + (k + 1) };
        });
      }));
    });
  }
  var TICK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  function cardHtml(c) {
    var url = c.img ? 'assets/img/' + c.img + '-sm.jpg' : '';
    return '<li><a class="pc" href="' + c.href + '"><span class="pc-im' + (url ? '' : ' empty') + '"' +
      (url ? ' style="background-image:url(' + url + ')' + (c.pos ? ';background-position:' + c.pos : '') + '"' : '') + '></span>' +
      (c.done ? '<span class="pc-ok">' + TICK + 'Completed</span>' : '') +
      '<span class="pc-tx"><span class="pc-k">' + c.k + '</span><span class="pc-t">' + c.t + '</span>' +
      (c.m ? '<span class="pc-m">' + c.m + '</span>' : '') + '</span></a></li>';
  }
  // Dig deeper: the section (deeper.html #study) with the day's commentaries, then the tracks
  function deeperSection() {
    var sec = document.getElementById('study');
    if (!sec || sec.getAttribute('data-done')) return Promise.resolve();
    sec.setAttribute('data-done', '1');
    var date = new URLSearchParams(location.search).get('d') || todayISO();
    var more = document.getElementById('dp-more'); if (more) more.hidden = true;   // the book's promotion is for visitors
    var d = new Date(date + 'T12:00:00');
    var when = document.getElementById('study-when');
    if (when) when.textContent = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    return Promise.all([commCards(date).catch(function () { return []; }), trackCards().catch(function () { return []; })]).then(function (r) {
      var html = (r[0].length ? '<li class="pc-grp">Bible commentary</li>' + r[0].map(cardHtml).join('') : '') +
        (r[1].length ? '<li class="pc-grp">Your reading tracks</li>' + r[1].map(cardHtml).join('') : '');
      document.getElementById('study-grid').innerHTML = html;
      sec.hidden = false;
      document.dispatchEvent(new Event('deeper-ready'));     // reveal on scroll
      if (location.hash === '#study') sec.scrollIntoView();
    });
  }
  // Under an article: the other readings of the day (up to three), those not yet read first
  function nextSection(skip, date) {
    var box = document.getElementById('ar-next');
    if (!box) return;
    Promise.all([commCards(date).catch(function () { return []; }), trackCards().catch(function () { return []; })]).then(function (r) {
      var all = r[0].concat(r[1]).filter(function (c) { return c.id !== skip; });
      all = all.filter(function (c) { return !c.done; }).concat(all.filter(function (c) { return c.done; })).slice(0, 3);
      if (!all.length) { box.hidden = true; return; }
      box.innerHTML = '<div class="ar-next-in"><h2 class="ar-next-h">Next in your study</h2><ul class="pc-grid">' + all.map(cardHtml).join('') + '</ul></div>';
      box.hidden = false;
    });
  }
  function todayBox() {
    document.querySelectorAll('.day-done .dd-opts').forEach(function (opts) {
      if (opts.querySelector('.dd-study')) return;
      var a = document.createElement('a');
      a.className = 'dd-opt dd-study'; a.href = 'study.html';
      a.innerHTML = '<b>Your study</b><span>Devotional, Second Temple, Rabbinics, Early Christian</span>';
      opts.appendChild(a);
      var box = opts.closest('.dd-deeper');
      if (box) box.hidden = false;
    });
  }

  // ═══════════════ Dig deeper: commentaries on the day's Prophets, Writings and Apostles readings ═══════════════
  // Matthew Henry's Concise Commentary (data/comm/henry), and for the Gospels J. C. Ryle's Expository Thoughts
  // (data/comm/ryle); built by tools/build_commentaries.py. Each commentary shows the sections that touch the reading.
  var BOOK_NAMES = { GEN: 'Genesis', EXO: 'Exodus', LEV: 'Leviticus', NUM: 'Numbers', DEU: 'Deuteronomy', JOS: 'Joshua',
    JDG: 'Judges', RUT: 'Ruth', '1SA': '1 Samuel', '2SA': '2 Samuel', '1KI': '1 Kings', '2KI': '2 Kings', '1CH': '1 Chronicles',
    '2CH': '2 Chronicles', EZR: 'Ezra', NEH: 'Nehemiah', EST: 'Esther', JOB: 'Job', PSA: 'Psalm', PRO: 'Proverbs',
    ECC: 'Ecclesiastes', SNG: 'Song of Songs', ISA: 'Isaiah', JER: 'Jeremiah', LAM: 'Lamentations', EZK: 'Ezekiel',
    DAN: 'Daniel', HOS: 'Hosea', JOL: 'Joel', AMO: 'Amos', OBA: 'Obadiah', JON: 'Jonah', MIC: 'Micah', NAM: 'Nahum',
    HAB: 'Habakkuk', ZEP: 'Zephaniah', HAG: 'Haggai', ZEC: 'Zechariah', MAL: 'Malachi', MAT: 'Matthew', MRK: 'Mark',
    LUK: 'Luke', JHN: 'John', ACT: 'Acts', ROM: 'Romans', '1CO': '1 Corinthians', '2CO': '2 Corinthians', GAL: 'Galatians',
    EPH: 'Ephesians', PHP: 'Philippians', COL: 'Colossians', '1TH': '1 Thessalonians', '2TH': '2 Thessalonians',
    '1TI': '1 Timothy', '2TI': '2 Timothy', TIT: 'Titus', PHM: 'Philemon', HEB: 'Hebrews', JAS: 'James', '1PE': '1 Peter',
    '2PE': '2 Peter', '1JN': '1 John', '2JN': '2 John', '3JN': '3 John', JUD: 'Jude', REV: 'Revelation' };
  var GOSPELS = { MAT: 1, MRK: 1, LUK: 1, JHN: 1 };
  // A picture for each commentary, to come: the file name in assets/img (and a -sm copy for phones), or '' for none yet
  var COMM_IMAGES = { prophets: 'comm-prophets', writings: 'comm-writings', apostles: 'comm-apostles' };
  var COMM = [
    { id: 'prophets', label: 'Prophets', from: ['Prophets', 'Haftarah'] },
    { id: 'writings', label: 'Writings', from: ['Writings'] },
    { id: 'apostles', label: 'Apostles', from: ['Apostles', 'Gospels'] }
  ];
  // "ISA 27:6-28:13; 29:22-23" → [{ c: 27, a: 6, b: 999 }, { c: 28, a: 1, b: 13 }, { c: 29, a: 22, b: 23 }]
  function refRanges(ref) {
    var m0 = /^([1-3A-Z]{3})\s+(.*)$/.exec(ref.trim());
    if (!m0) return null;
    var out = [];
    m0[2].split(/;\s*/).forEach(function (part) {
      var m = /^(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/.exec(part.trim());
      if (!m) return;
      var c1 = +m[1], v1 = m[2] ? +m[2] : 1, c2 = c1, v2 = 999;
      if (m[3]) {
        if (m[4]) { c2 = +m[3]; v2 = +m[4]; } else if (m[2]) v2 = +m[3]; else c2 = +m[3];
      } else if (m[2]) v2 = v1;
      for (var c = c1; c <= c2; c++) out.push({ c: c, a: c === c1 ? v1 : 1, b: c === c2 ? v2 : 999 });
    });
    return { book: m0[1], ranges: out };
  }
  function refName(ref) {
    var m = /^([1-3A-Z]{3})\s+(.*)$/.exec(ref.trim());
    return m ? (BOOK_NAMES[m[1]] || m[1]) + ' ' + m[2].replace(/-/g, '–').replace(/;\s*/g, '; ') : ref;
  }
  function overlaps(v, r) { return v[0] <= r.b && v[1] >= r.a; }
  function commentaryFor(ref) {
    var R = refRanges(ref);
    if (!R) return Promise.resolve(null);
    if (GOSPELS[R.book]) {
      return getJSON(DATA.replace('tracks/', '') + 'comm/ryle/' + R.book + '.json').then(function (d) {
        var parts = [];
        R.ranges.forEach(function (r) {
          d.sections.forEach(function (s) { if (s.c === r.c && overlaps(s.v, r)) parts.push({ c: s.c, v: s.v, p: s.p, n: s.n }); });
        });
        return { who: 'ryle', book: R.book, parts: parts };
      });
    }
    return getJSON(DATA.replace('tracks/', '') + 'comm/henry/' + R.book + '.json').then(function (d) {
      var parts = [];
      R.ranges.forEach(function (r) {
        var ch = d.chapters[r.c];
        if (!ch) return;
        ch.s.forEach(function (s) { if (overlaps(s.v, r)) parts.push({ c: r.c, v: s.v, p: s.p }); });
      });
      return { who: 'henry', book: R.book, parts: parts };
    });
  }
  // "Studied" marks for a commentary (Dec 2026), one per section, in the same store as the tracks: "henry:1SA.18.1",
  // "ryle:MRK.12.28" (book.chapter.first verse); the Bible Commentaries shelf on Progress fills from them
  function commKeys(data) { return data.parts.map(function (p) { return data.who + ':' + data.book + '.' + p.c + '.' + p.v[0]; }); }
  function commStudied(data) { var d = marks(), k = commKeys(data); return k.length > 0 && k.every(function (x) { return d[x]; }); }
  var COMM_ABOUT = {
    henry: { title: 'Matthew Henry’s Concise Commentary',
      about: 'Matthew Henry (1662–1714) was an English Presbyterian minister, the son of a pastor ejected from the Church of England in 1662. He served a congregation in Chester for twenty-five years and later in Hackney, London, and wrote his Exposition of the Old and New Testaments between 1706 and his death; friends completed Romans to Revelation from his notes. The Concise Commentary is an abridgement of that great work, made after his death and long one of the most widely read commentaries in English. Henry writes as a devotional expositor rather than a critical scholar: every chapter turns to prayer, holiness and comfort in Messiah. He follows the Reformed reading of his day, and at times applies promises to Israel to the church; read as a post-supersessionist, those places call for discernment, while his warmth and practical wisdom remain.',
      translation: 'Henry comments on the King James Version. Text from the public-domain abridgement, as published by lyteword/mhenry-concise (CC0).' },
    ryle: { title: 'J. C. Ryle, Expository Thoughts on the Gospels',
      about: 'John Charles Ryle (1816–1900) was an evangelical Anglican clergyman, for many years rector of Helmingham and Stradbroke in Suffolk, and in 1880 the first bishop of Liverpool. He wrote his Expository Thoughts on the Gospels between 1856 and 1873, intending them for family prayers, for those who visit the sick, and for private reading. Each passage is followed by a short, plain exposition drawing out a few leading lessons, in Ryle’s direct and searching style. On Luke and John he added long critical notes, which open below each passage. Ryle was firmly Protestant and evangelical; unusually for his time, he also taught that Israel will be literally restored to its land and brought to faith in its Messiah, a conviction that resonates with a Messianic reading of the Gospels.',
      translation: 'Ryle expounded the King James Version; the edition used here (Monergism Books) gives the Scripture quotations in modern English. Ryle’s text is public domain.' }
  };
  function commSectionsHtml(item, data, idx, date) {
    var c = COMM[idx], img = COMM_IMAGES[c.id], who = data.who, ab = COMM_ABOUT[who];
    var name = refName(item.ref);
    var hero = '<header class="ar-hero cmx-hero" id="cm-' + c.id + '"><div class="ar-bg' + (img ? '' : ' empty') + '"' + (img ? ' data-img="' + img + '"' : '') + ' aria-hidden="true"></div>' +
      '<div class="ar-in"><p class="ar-eyebrow">' + esc(c.label) + ' · <em>' + esc(name) + '</em>' +
        ' <button type="button" class="info-btn st-info" data-about="toggle" aria-pressed="' + !prefs().aboutClosed + '" aria-label="About ' + esc(ab.title) +
        '" title="About ' + esc(ab.title) + '">' + INFO + '</button></p>' +
      '<h1 class="ar-title">' + (who === 'ryle' ? 'Ryle on <em>' + esc(name) + '</em>' : 'Matthew Henry on <em>' + esc(name) + '</em>') + '</h1>' +
      '<p class="ar-from">' + (who === 'ryle' ? 'From J. C. Ryle’s <em>Expository Thoughts on the Gospels</em>, on the day’s reading from the Apostles.'
        : 'From Matthew Henry’s <em>Concise Commentary</em>, on the day’s reading from the ' + esc(c.label) + '.') + '</p>' +
      '<div class="ar-pills"><button type="button" class="st-toggle cmx-pill" data-cmx="filter" aria-pressed="' + !!siteSettings().messianic + '">Messianic Filter</button>' +
      (reader === JOHN ? COPY_BTN('cmx') : '') + '</div></div></header>';
    var body = '', lastC = null, multi = data.parts.some(function (p) { return p.c !== data.parts[0].c; });
    data.parts.forEach(function (p) {
      if (multi && p.c !== lastC) body += '<h3 class="cmx-ch">' + esc((BOOK_NAMES[data.book] || data.book) + ' ' + p.c) + '</h3>';
      lastC = p.c;
      var vv = p.v[1] >= 999 ? 'The whole chapter' : (p.v[0] === p.v[1] ? 'Verse ' + p.v[0] : 'Verses ' + p.v[0] + '–' + p.v[1]);
      body += '<p class="cmx-vv">' + vv + '</p>' + p.p.map(function (t) { return '<p class="cm-p">' + t + '</p>'; }).join('');
      if (p.n) body += '<details class="cmx-notes" data-book="' + esc(data.book) + '" data-key="' + p.c + ':' + p.v[0] + '-' + p.v[1] + '">' +
        '<summary>Ryle’s notes on ' + (p.v[0] === p.v[1] ? 'verse ' + p.v[0] : 'verses ' + p.v[0] + '–' + p.v[1]) + '</summary>' +
        '<div class="cmx-notes-body"><p class="status">Loading…</p></div></details>';
    });
    if (!data.parts.length) body = '<p class="cm-p">There is no commentary on this passage.</p>';
    var on = commStudied(data);
    var mark = data.parts.length ? '<div class="done-row cmx-done"><button type="button" class="done-btn" data-cmark="' + esc(commKeys(data).join(' ')) +
      '" aria-pressed="' + on + '">' + CHECK_SVG + '<span class="done-label">' + (on ? 'Studied' : 'Mark as Studied') + '</span></button></div>' : '';
    return hero + '<section class="ar-body cmx-sec"><div class="ar-col">' +
      '<div class="cmx-text">' + body + '</div>' + mark +
      '<aside class="st-about cmx-about" aria-label="About ' + esc(ab.title) + '"' + (prefs().aboutClosed ? ' hidden' : '') + '>' +
      '<div class="st-about-head"><span>About · ' + esc(ab.title) + '</span>' +
      '<button type="button" class="st-about-x" data-about="close" aria-label="Close About">' + CLOSE + '</button></div>' +
      '<p class="st-about-p">' + esc(ab.about) + '</p><p class="st-about-tr"><b>Text.</b> ' + esc(ab.translation) + '</p></aside>' +
      '</div></section>';
  }
  // A drop cap on the first paragraph, as in Lars Enarson's commentary above (deeper.js): the first letter, with an opening
  // quotation mark if there is one, three lines tall; the letter is kept in the text for screen readers
  function dropCap(p) {
    var w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      var m = /^(\s*)([“"‘']?[A-Za-z0-9])/.exec(n.nodeValue);
      if (!m) return;
      var rest = n.splitText(m[1].length + m[2].length);
      n.nodeValue = m[1];
      var dc = document.createElement('span'); dc.className = 'dc'; dc.setAttribute('aria-hidden', 'true'); dc.textContent = m[2];
      var vh = document.createElement('span'); vh.className = 'visually-hidden'; vh.textContent = m[2];
      rest.parentNode.insertBefore(dc, rest); rest.parentNode.insertBefore(vh, rest);
      p.classList.add('cm-first');
      return;
    }
  }
  // read.html?d=DATE&a=prophets|writings|apostles: the day's commentary on that reading, as an article
  function commentaryArticle() {
    var q = new URLSearchParams(location.search), date = q.get('d') || todayISO(), id = q.get('a');
    var idx = COMM.map(function (c) { return c.id; }).indexOf(id), box = document.getElementById('art');
    if (idx < 0 || !box) return Promise.resolve();
    return dayOf(date).then(function (day) {
      var item = commPicks(day)[idx];
      if (!item) { box.innerHTML = '<section class="ar-body"><p class="ar-private">There is no ' + esc(COMM[idx].label) + ' reading on this day.</p></section>'; return; }
      return commentaryFor(item.ref).then(function (data) {
        if (!data) return;
        box.innerHTML = commSectionsHtml(item, data, idx, date);
        document.title = (data.who === 'ryle' ? 'Ryle on ' : 'Matthew Henry on ') + refName(item.ref) + ' · Daily Bread Online';
        if (siteSettings().messianic) box.querySelectorAll('.cmx-text, .ar-title, .ar-eyebrow').forEach(function (el) { filterNode(el, true); });
        box.querySelectorAll('.cmx-text').forEach(function (t) { var p = t.querySelector('.cm-p'); if (p) dropCap(p); });   // after the filter, so whole words are matched
        heroPhoto(box);   // the parallax: read.html's own script
        placeAbout();
        nextSection(id, date);
      });
    }).catch(function () { box.innerHTML = '<section class="ar-body"><p class="ar-private">Sorry, this commentary could not be loaded. Please try again.</p></section>'; });
  }
  // Ryle's notes on Luke and John (data/comm/ryle/notes/<BOOK>.json, long for John): loaded when first opened
  function openNotes(d) {
    var box = d.querySelector('.cmx-notes-body');
    if (d.getAttribute('data-done')) return;
    d.setAttribute('data-done', '1');
    getJSON(DATA.replace('tracks/', '') + 'comm/ryle/notes/' + d.getAttribute('data-book') + '.json').then(function (j) {
      var ns = j.notes[d.getAttribute('data-key')] || [];
      box.innerHTML = ns.map(function (t) {     // John's notes open with the verses (KJV) all in bold: set them quietly instead
        return /^<b>\d+\. /.test(t) ? '<p class="cm-p cmx-nt">' + t.replace(/<\/?b>/g, '') + '</p>' : '<p class="cm-p">' + t + '</p>';
      }).join('');
      if (siteSettings().messianic) filterNode(box, true);
    }).catch(function () { d.removeAttribute('data-done'); box.innerHTML = '<p class="status">Could not load the notes. Please try again.</p>'; });
  }
  if (PAGE === 'read') {
    document.addEventListener('click', function (e) {   // Mark as Studied: every section of the commentary at once
      var b = e.target.closest && e.target.closest('[data-cmark]');
      if (!b) return;
      var now = b.getAttribute('aria-pressed') !== 'true';
      b.getAttribute('data-cmark').split(' ').forEach(function (k) { setMark(k, now); });
      b.setAttribute('aria-pressed', String(now));
      b.querySelector('.done-label').textContent = now ? 'Studied' : 'Mark as Studied';
      var q = new URLSearchParams(location.search);
      nextSection(q.get('a'), q.get('d') || todayISO());
    });
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-about]');
      if (!t) return;
      var closed = t.getAttribute('data-about') === 'close' ? true : !prefs().aboutClosed;
      setPref('aboutClosed', closed);
      document.querySelectorAll('.st-about').forEach(function (c) { c.hidden = closed; });
      document.querySelectorAll('.st-info').forEach(function (b) { b.setAttribute('aria-pressed', String(!closed)); });
      placeAbout();
      if (!closed) { var card = document.querySelector('.st-about'); if (card && card.getBoundingClientRect().top > innerHeight) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    });
    document.addEventListener('toggle', function (e) {
      if (e.target.classList && e.target.classList.contains('cmx-notes') && e.target.open) openNotes(e.target);
    }, true);
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-cmx="filter"]');
      if (!t) return;
      var s = siteSettings(); s.messianic = !s.messianic; store('dbs-settings', s);
      var y = window.scrollY;
      commentaryArticle().then(function () { window.scrollTo(0, y); });   // stay where the reader was
    });
  }

  // ═══════════════ progress.html ═══════════════
  // Your books on four shelves, one per track, drawn exactly like the Bible's "On the shelf" (assets/reader.js, shelvesHtml): each spine
  // as thick as its text is long, on the same scale as the books of the Bible, filling from the bottom as it is read.
  // The Mishnah stands as its six orders; Pirkei Avot, read first, stands on its own.
  var bibleMaxP = null;
  function bibleMax() {      // words in the longest volume on the Bible shelf (Kings 1 & 2, Samuel 1 & 2 … are one volume)
    return bibleMaxP || (bibleMaxP = getJSON('data/bible-size.json').then(function (bs) {
      var w = {};
      Object.keys(bs).forEach(function (id) { w[id] = bs[id].reduce(function (a, c) { return a + c[1]; }, 0); });
      [['1SA', '2SA'], ['1KI', '2KI'], ['1CH', '2CH']].forEach(function (p) { w[p[0]] += w[p[1]] || 0; delete w[p[1]]; });
      return Math.max.apply(null, Object.keys(w).map(function (k) { return w[k]; }));
    }).catch(function () { bibleMaxP = null; return 44205; }));
  }
  function shelfVolumes(ix, done) {
    function vol(book, name, from, to, track) {
      var m = ix.books[book], words = 0, read = 0, next = 0;
      to = to || m.units; from = from || 1;
      for (var i = from; i <= to; i++) {
        var w = m.uw ? m.uw[i - 1] : 0;
        words += w;
        if (done[mkey(book, i)]) read += w; else if (!next) next = i;
      }
      if (!m.uw) words = m.words || 10000;
      return { key: name, book: book, name: name, words: words, read: read, track: track, pending: !!m.pending,
        href: 'study.html?t=' + track + '&b=' + book + '&u=' + (next || from) };
    }
    var mish = ix.books.mishnah, orders = [], at = 1;
    var bySeder = {};
    mish.tractates.forEach(function (t) { if (!bySeder[t[2]]) { bySeder[t[2]] = [at, at]; orders.push(t[2]); } bySeder[t[2]][1] = at + t[3] - 1; at += t[3]; });
    var ET = 'early-christian';
    return [
      { label: 'Devotional', lean: '', groups: [['', [vol('prayer', 'School of Prayer', 0, 0, 'devotional')], 1]] },
      { label: 'Second Temple Literature', lean: '2 Maccabees', groups: [['', [vol('enoch', '1 Enoch', 0, 0, 'second-temple'),
        vol('1maccabees', '1 Maccabees', 0, 0, 'second-temple'), vol('2maccabees', '2 Maccabees', 0, 0, 'second-temple')], 0]] },
      { label: 'Rabbinics', lean: 'Tahorot', groups: [['', [vol('avot3', 'Pirkei Avot', 0, 0, 'rabbinics')], 2],
        ['The Mishnah', orders.map(function (o) { return vol('mishnah', o, bySeder[o][0], bySeder[o][1], 'rabbinics'); }), 2]] },
      { label: 'Early Christian Writings', lean: 'Didache', groups: [['', [vol('1clement', '1 Clement', 0, 0, ET), vol('odes', 'Odes of Solomon', 0, 0, ET),
        vol('hermas', 'Hermas', 0, 0, ET), vol('polycarp', 'Polycarp', 0, 0, ET), vol('didache', 'Didache', 0, 0, ET)], 3]] }
    ];
  }
  function shelfHtml(ix, done, maxWords, given, aria) {
    var shelves = given || shelfVolumes(ix, done);
    var W = 740, PAD = 4, GAP = 2, BUNDLE_GAP = 13, BASE_H = 128, SHELF_GAP = 96, LEAN = 11, MIN_W = 13, MAX_W = 38;
    var HEIGHTS = [0, -10, -4, -16, -7, 0, -12, -3, -9, -14, -5], rad = LEAN * Math.PI / 180;
    function width(words) { return MIN_W + (MAX_W - MIN_W) * Math.sqrt(words / maxWords); }
    var out = '', y = 46;
    shelves.forEach(function (sh, si) {
      out += '<text class="bs-label" x="' + PAD + '" y="' + (y - 16) + '">' + sh.label.toUpperCase() + '</text>';
      var base = y + BASE_H, x = PAD + 2, prevH = BASE_H, i = 0, spans = [];
      sh.groups.forEach(function (bd, bi) {
        bd[1].forEach(function (v, k) {
          var leans = v.name === sh.lean, w = width(v.words), h = BASE_H + HEIGHTS[(i + si * 3) % HEIGHTS.length] - 4, px = x;
          if (k === 0 && bi > 0) x += BUNDLE_GAP;
          if (k === 0) spans.push({ name: bd[0], x0: x });
          var share = v.words ? v.read / v.words : 0, fin = share >= 0.995;
          var tf;
          if (leans) { px = x + Math.min(prevH, h * Math.cos(rad)) * Math.tan(rad); tf = 'translate(' + px.toFixed(2) + ' ' + base + ') rotate(' + (-LEAN) + ')'; }
          else tf = 'translate(' + x.toFixed(2) + ' ' + base + ')';
          var line = v.name.toUpperCase();
          var fs = Math.min(9.5, w - 5.5, (h - 30) / (line.length * 0.78));
          var pct = share > 0 && share < 0.01 ? '<1%' : Math.round(100 * share) + '%';
          var tip = (v.who || v.name + (v.book === 'mishnah' ? ' (Mishnah)' : '')) + ' · ' + (v.pending ? 'coming' : v.read ? pct + (v.who ? ' studied' : ' read') : 'not started');
          out += '<g transform="' + tf + '"><a class="bs-bk' + (fin ? ' done' : '') + (v.pending ? ' dim' : '') + '"' + (v.href ? ' href="' + v.href + '"' : '') + ' style="--c:var(--bb' + bd[2] + ')"' +
            ' aria-label="' + esc(tip) + '"><title>' + esc(tip) + '</title><g class="bs-lift">' +
            '<rect class="bs-body" x="0" y="' + (-h) + '" width="' + w.toFixed(2) + '" height="' + h + '" rx="1.5"/>' +
            (share > 0 ? '<rect class="bs-fill" x="0.6" y="' + (-h * share + 0.6).toFixed(2) + '" width="' + (w - 1.2).toFixed(2) + '" height="' + Math.max(0, h * share - 1.2).toFixed(2) + '"/>' : '') +
            '<line class="bs-band" x1="2.5" x2="' + (w - 2.5).toFixed(2) + '" y1="' + (-h + 9) + '" y2="' + (-h + 9) + '"/>' +
            '<line class="bs-band" x1="2.5" x2="' + (w - 2.5).toFixed(2) + '" y1="-9" y2="-9"/>' +
            '<text transform="translate(' + (w / 2 + fs * 0.36).toFixed(2) + ' ' + (-h + 15) + ') rotate(-90)" text-anchor="end" style="font-size:' + fs.toFixed(1) + 'px">' + esc(line) + '</text>' +
            '</g></a></g>';
          spans[spans.length - 1].x1 = leans ? px + w + 10 : x + w;
          x = leans ? px + w * Math.cos(rad) + GAP + 1 : x + w + GAP;
          prevH = h; i++;
        });
      });
      out += '<rect class="bs-board" x="0" y="' + base + '" width="' + W + '" height="3" rx="1.5"/>';
      spans.forEach(function (sp) {
        if (!sp.name) return;
        var half = sp.name.length * 3.6, cx = Math.max((sp.x0 + sp.x1) / 2, PAD + half);   // keep a wide label inside the picture
        out += '<text class="bs-bundle" x="' + cx.toFixed(1) + '" y="' + (base + 17) + '" text-anchor="middle">' + sp.name + '</text>';
      });
      y = base + SHELF_GAP;
    });
    return '<div class="bs-box"><svg class="bs-shelves" viewBox="0 0 ' + W + ' ' + (y - SHELF_GAP + 26) + '" role="group" aria-label="' + (aria || 'Your study books on four shelves') + '">' + out + '</svg></div>';
  }
  // Not shown yet (John, Dec 2026: track the commentaries first, decide later how to show them); kept for then.
  // The Bible commentaries on shelves of their own, laid out like the Bible on Progress (Torah, Prophets, Writings, Apostles,
  // the same colours): Matthew Henry on each book, J. C. Ryle on the Gospels; each spine as thick as the commentary is long
  // (on a scale of its own: the commentaries run far shorter than the Bible), filling as its sections are marked Studied.
  var COMM_SHELVES = [
    ['Torah', 0, [['', ['GEN', 'EXO', 'LEV', 'NUM', 'DEU']]], 'DEU'],
    ['Prophets', 1, [['Former', ['JOS', 'JDG', '1SA+2SA', '1KI+2KI']], ['Latter', ['ISA', 'JER', 'EZK']],   // shorter: the commentary spines are thinner
      ['The Twelve', ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL']]], 'MAL'],
    ['Writings', 2, [['', ['PSA', 'PRO', 'JOB']], ['Five Megillot', ['SNG', 'RUT', 'LAM', 'ECC', 'EST']], ['', ['DAN', 'EZR', 'NEH', '1CH+2CH']]], '1CH+2CH'],
    ['Apostles', 3, [['Gospels (Ryle)', ['MAT', 'MRK', 'LUK', 'JHN']], ['', ['ACT']], ['General Letters', ['JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD']],
      ['Paul’s Letters', ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM']], ['', ['HEB']], ['', ['REV']]], 'HEB']
  ];
  var SPINE = { PSA: 'Psalms', SNG: 'Song', '1SA+2SA': 'Samuel 1 & 2', '1KI+2KI': 'Kings 1 & 2', '1CH+2CH': 'Chronicles 1 & 2' };
  function commShelves(sizes, done) {
    var max = 0;
    var shelves = COMM_SHELVES.map(function (sh) {
      return { label: 'Bible commentaries · ' + sh[0], lean: '', groups: sh[2].map(function (bd) {
        return [bd[0], bd[1].map(function (key) {
          var words = 0, read = 0, ids = key.split('+'), who = GOSPELS[ids[0]] ? 'ryle' : 'henry';
          ids.forEach(function (id) {
            var secs = (sizes[who] || {})[id] || {};
            Object.keys(secs).forEach(function (k) { words += secs[k]; if (done[who + ':' + id + '.' + k]) read += secs[k]; });
          });
          max = Math.max(max, words);
          var name = SPINE[key] || BOOK_NAMES[ids[0]] || ids[0];
          return { key: key, name: name, words: words, read: read, who: (who === 'ryle' ? 'Ryle on ' : 'Matthew Henry on ') + name.replace(/ 1 & 2$/, ' 1 and 2') };
        }), sh[1]];
      }) };
    });
    shelves.forEach(function (sh, i) { sh.lean = COMM_SHELVES[i][3]; sh.groups.forEach(function (g) { g[1].forEach(function (v) { if (v.key === sh.lean) sh.lean = v.name; }); }); });
    return { shelves: shelves, max: max };
  }

  function progressSection() {
    var host = document.getElementById('study-progress');
    if (!host) {
      var page = document.getElementById('progress-page');
      if (!page) return;
      host = document.createElement('section');
      host.id = 'study-progress';
      host.className = 'st-progress';
      page.parentNode.insertBefore(host, page.nextSibling);
    }
    index().then(function (ix) {
      var done = marks(), rows = '', shelfP = bibleMax();
      ix.tracks.forEach(function (t) {
        var all = trackUnits(ix, t), got = 0, at = position(ix, t, done);
        t.books.forEach(function (id) { for (var i = 1; i <= ix.books[id].units; i++) if (done[mkey(id, i)]) got++; });
        rows += '<div class="st-pt"><p class="st-pt-h"><span>' + esc(t.title) + '</span><span class="st-pt-n">' + got + ' of ' + all + '</span></p>' +
          t.books.map(function (id) {
            var m = ix.books[id], n = 0;
            for (var i = 1; i <= m.units; i++) if (done[mkey(id, i)]) n++;
            var cur = at && at.book === id, fin = !m.pending && n === m.units;
            return '<div class="st-pb' + (cur ? ' is-current' : '') + (fin ? ' is-done' : '') + (m.pending ? ' is-pending' : '') + '">' +
              '<span class="st-pb-name">' + esc(m.title) + '</span>' +
              '<span class="st-pb-lane"><span style="width:' + (m.units ? (100 * n / m.units).toFixed(2) : 0) + '%"></span></span>' +
              '<span class="st-pb-n">' + (m.pending ? 'coming' : fin ? 'done' : n + '/' + m.units) + '</span></div>';
          }).join('') + '</div>';
      });
      // The last chapters marked, newest first
      var list = Object.keys(done).map(function (k) { var p = k.split(':'); return { book: p[0], i: +p[1], date: done[k] }; })
        .filter(function (x) { return ix.books[x.book] && /^\d{4}-/.test(x.date); });
      // The Bible commentaries marked Studied (henry:1SA.18.1, ryle:MRK.12.28): one line per commentary on a chapter and day
      var seen = {};
      Object.keys(done).forEach(function (k) {
        var m = /^(henry|ryle):([1-3A-Z]{3})\.(\d+)\.\d+$/.exec(k), d = done[k];
        if (!m || !/^\d{4}-/.test(d) || seen[m[1] + m[2] + m[3] + d]) return;
        seen[m[1] + m[2] + m[3] + d] = 1;
        list.push({ comm: true, date: d, i: 0, href: './?r=' + m[2] + '.' + m[3],
          name: (m[1] === 'ryle' ? 'Ryle on ' : 'Matthew Henry on ') + (BOOK_NAMES[m[2]] || m[2]) + ' ' + m[3] });
      });
      list = list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.i - a.i; }).slice(0, 12);
      var days = {}, dated = 0;
      Object.keys(done).forEach(function (k) { if (/^\d{4}-/.test(done[k]) && ix.books[k.split(':')[0]]) { days[done[k]] = 1; dated++; } });
      return Promise.all([shelfP].concat(list.map(function (x) { return x.comm ? x.name : unitName(ix, x.book, x.i); }))).then(function (res) {
        var maxWords = res[0], names = res.slice(1);
        var trackOf = function (book) { var tr = null; ix.tracks.forEach(function (t) { if (t.books.indexOf(book) >= 0) tr = t; }); return tr; };
        var log = list.length ? '<ol class="st-log">' + list.map(function (x, k) {
          if (x.comm) return '<li><span class="st-log-d">' + shortDate(x.date) + '</span><a href="' + x.href + '">' + esc(names[k]) +
            '</a><span class="st-log-t">Bible commentary</span></li>';
          var t = trackOf(x.book);
          return '<li><span class="st-log-d">' + shortDate(x.date) + '</span><a href="study.html?t=' + t.id + '&b=' + x.book + '&u=' + x.i + '">' +
            esc(names[k]) + '</a><span class="st-log-t">' + esc(t.title) + '</span></li>';
        }).join('') + '</ol>' : '<p class="pg-blurb">Nothing marked yet. Open <a href="study.html">Your study</a> and mark a chapter complete when you finish it.</p>';
        host.innerHTML = '<h2 class="pg-h" id="study">Your study <span>only on your account</span></h2>' +
          '<p class="pg-blurb">Your own reading beyond the plan, one chapter at a time and never behind. ' +
          (dated ? dated + (dated === 1 ? ' chapter' : ' chapters') + ' read on ' +
            Object.keys(days).length + (Object.keys(days).length === 1 ? ' day.' : ' days.') : '') +
          ' <a href="study.html">Open Your study &rarr;</a></p>' +
          '<h3 class="st-log-h">On your shelf</h3><p class="pg-blurb st-shelf-blurb">Your books, as thick as they are long on the same scale as the Bible above. ' +
          'The Mishnah stands as its six orders. Each spine fills from the bottom as you read; tap a book to open it.</p>' +
          shelfHtml(ix, done, maxWords) +
          '<h3 class="st-log-h">Book by book</h3>' + rows +
          (list.length ? '<h3 class="st-log-h">Recently read</h3>' : '') + log;
        host.hidden = false;
        if (location.hash === '#study') { var h = document.getElementById('study'); if (h) h.scrollIntoView(); }
      });
    }).catch(function () { host.hidden = true; });
  }

  // ── Copy (John's account only, Dec 2026): a quiet copy button beside the Messianic Filter (or where it would be) on
  // each commentary and on Your study's sections. It copies the titles and the text as shown, with the filter, one
  // line per heading or paragraph; verse numbers, note markers and buttons are left out.
  function COPY_BTN(kind) {
    return '<button type="button" class="cp-btn" data-cp="' + kind + '" title="Copy the title and text" aria-label="Copy the title and text">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/></svg></button>';
  }
  function cpLine(el) {
    if (!el) return '';
    var c = el.cloneNode(true);
    c.querySelectorAll('button, svg, sup, .verse-num, .dc, .st-fn, .fn-ref').forEach(function (x) { x.remove(); });
    c.querySelectorAll('br').forEach(function (x) { x.replaceWith('\n'); });
    return c.textContent.replace(/ /g, ' ').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); })
      .filter(Boolean).join('\n');
  }
  function cpLines(els) {
    return Array.prototype.map.call(els, cpLine).filter(Boolean);
  }
  function copyFor(b) {
    var kind = b.getAttribute('data-cp'), lines = [];
    if (kind === 'study') {
      var sec = b.closest('section') || b.closest('[id^="portion-"]');
      lines = cpLines(sec.querySelectorAll('.division-label, .chapter-head, .chapter-sub, .st-where, .st-note'));
      lines = lines.concat(cpLines(sec.querySelectorAll('.st-text > *')));
      var by = cpLine(sec.querySelector('.st-by')); if (by) lines.push(by);
    } else if (kind === 'cmx') {
      var hero = b.closest('.cmx-hero'), body = hero && hero.nextElementSibling;
      lines = cpLines(hero.querySelectorAll('.ar-eyebrow, .ar-title, .ar-from'));
      if (body) Array.prototype.forEach.call(body.querySelectorAll('.cmx-text > *'), function (el) {
        if (el.matches('details')) {      // Ryle's notes: only when opened and loaded
          if (!el.open || !el.getAttribute('data-done')) return;
          lines.push(cpLine(el.querySelector('summary')));
          lines = lines.concat(cpLines(el.querySelectorAll('.cmx-notes-body > p')));
          return;
        }
        var t = cpLine(el); if (t) lines.push(t);
      });
    } else if (kind === 'lars') {
      lines = cpLines(document.querySelectorAll('#cm-eyebrow, #cm-hero-title, #cm-hero-from'));
      lines = lines.concat(cpLines(document.querySelectorAll('#cm-body > *')));
    }
    var out = lines.filter(Boolean).join('\n');
    return window.DBSpeakable ? window.DBSpeakable(out) : out.replace(/\bYeshua\b/g, 'Yeshúa').replace(/\bJeshua\b/g, 'Jeshúa');   // stress marked for text-to-speech (see reader.js)
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cp-btn');
    if (!b) return;
    e.preventDefault();
    var text = copyFor(b);
    function done() {
      var t = document.querySelector('.dp-copied') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dp-copied', role: 'status' }));
      t.textContent = 'Copied';
      var r = b.getBoundingClientRect();
      t.style.top = (r.top + window.scrollY - 40) + 'px';
      t.style.left = Math.max(12, Math.min(r.left + window.scrollX - 101, document.documentElement.clientWidth - 242)) + 'px';
      t.classList.add('on');
      clearTimeout(done.timer);
      done.timer = setTimeout(function () { t.classList.remove('on'); }, 1800);
    }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (err) { /* nothing more to try */ }
      ta.remove(); done();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  });
  // Lars Enarson's weekly commentary (filled in by deeper.js): the button at the end of the "An excerpt from …" line
  function larsCopy() {
    var f = document.getElementById('cm-hero-from');
    if (!f) { if (!larsCopy.wait) { larsCopy.wait = true; document.addEventListener('article-ready', larsCopy); } return; }
    var put = function () { if (f.textContent.trim() && !f.querySelector('.cp-btn')) f.insertAdjacentHTML('beforeend', ' ' + COPY_BTN('lars')); };
    put();
    if (window.MutationObserver) new MutationObserver(put).observe(f, { childList: true });
  }

  // read.html: a commentary page opened by someone else
  function privateArticle() {
    var box = document.getElementById('art');
    if (box) box.innerHTML = '<section class="ar-body"><p class="ar-private">This page is part of a personal study plan and opens only for the account it belongs to. ' +
      (load('dbs-auth') ? '' : '<button type="button" class="link-btn" data-acct="open">Sign in</button> if it is yours, or ') +
      '<a href="./">go to today’s readings</a>.</p></section>';
  }
  // ── Start: only for the readers listed above ──
  function start() {
    allowed().then(function (ok) {
      document.documentElement.classList.toggle('has-study', ok);
      if (!ok) {
        var p = document.getElementById('study-progress'); if (p) p.hidden = true;
        var s = document.getElementById('study'); if (s && PAGE === 'deeper') s.remove();
        var more = document.getElementById('dp-more'); if (more && PAGE === 'deeper') { more.hidden = false; document.dispatchEvent(new Event('deeper-ready')); }
        if (PAGE === 'read' && /^(prophets|writings|apostles)$/.test(new URLSearchParams(location.search).get('a') || '')) privateArticle();
        readyDone();
        return;
      }
      seedPreRead();
      if (PAGE === 'deeper') deeperSection().then(readyDone, readyDone);
      if (PAGE === 'read') {
        var a = new URLSearchParams(location.search).get('a');
        if (a === 'weekly' || !a) { if (reader === JOHN) larsCopy(); nextSection('weekly', new URLSearchParams(location.search).get('d') || todayISO()); readyDone(); }
        else commentaryArticle().then(readyDone, readyDone);
      }
      if (PAGE === 'progress') progressSection();
      if (PAGE === 'today') {
        todayBox();
        var portions = document.getElementById('portions');
        if (portions && window.MutationObserver) new MutationObserver(todayBox).observe(portions, { childList: true, subtree: true });
      }
    });
  }
  if (PAGE !== 'study') {
    start();
    document.addEventListener('dbs-account-changed', function () {
      var was = document.documentElement.classList.contains('has-study');
      allowed().then(function (ok) { if (ok !== was) start(); });
    });
    window.addEventListener('dbs-tracks-synced', function () {
      if (PAGE === 'progress' && document.documentElement.classList.contains('has-study')) progressSection();
    });
  }
  // ── The day's ebook (John's account, Dec 2026): reader.js opens this page in a hidden frame and asks for its
  // chapters, as shown here (filter included): { nav, eyebrow, title, sub, blocks: [{ k: 'h2'|'h3'|'p'|'q'|'by'|'he', t }] }
  function ebText(el) { return el ? cpLine(el) : ''; }
  function ebBlocks(els, kindOf) {
    var out = [];
    Array.prototype.forEach.call(els, function (el) { var k = kindOf(el), t = k && ebText(el); if (t) out.push({ k: k, t: t }); });
    return out;
  }
  function ebookParts() {
    var parts = [];
    if (PAGE === 'read') {
      var body = document.getElementById('cm-body');
      if (body && body.children.length) {
        var lt = ebText(document.getElementById('cm-hero-title'));
        parts.push({ nav: 'Lars Enarson: ' + lt, eyebrow: ebText(document.getElementById('cm-eyebrow')), title: lt,
          sub: ebText(document.getElementById('cm-hero-from')),
          blocks: ebBlocks(body.children, function (el) { return el.tagName === 'BLOCKQUOTE' ? 'q' : el.matches('.cm-p') ? 'p' : null; }) });
      }
      document.querySelectorAll('.cmx-hero').forEach(function (hero) {
        var t = ebText(hero.querySelector('.ar-title')), txt = hero.nextElementSibling && hero.nextElementSibling.querySelector('.cmx-text');
        parts.push({ nav: t, eyebrow: ebText(hero.querySelector('.ar-eyebrow')), title: t, sub: ebText(hero.querySelector('.ar-from')),
          blocks: txt ? ebBlocks(txt.children, function (el) { return el.matches('.cmx-ch') ? 'h2' : el.matches('.cmx-vv') ? 'h3' : el.matches('.cm-p') ? 'p' : null; }) : [] });
      });
    } else if (PAGE === 'study') {
      document.querySelectorAll('#portions .portion').forEach(function (sec) {
        var text = sec.querySelector('.st-text');
        if (!text) return;
        var track = ebText(sec.querySelector('.division-label')), head = ebText(sec.querySelector('.chapter-head'));
        var blocks = [];
        var note = ebText(sec.querySelector('.st-note')); if (note) blocks.push({ k: 'by', t: note });
        blocks = blocks.concat(ebBlocks(text.children, function (el) { return el.matches('.s2') ? 'h2' : el.matches('.st-he') ? 'he' : 'p'; }));
        var by = ebText(sec.querySelector('.st-by')); if (by) blocks.push({ k: 'by', t: by });
        parts.push({ nav: track + ': ' + head, eyebrow: track + ' · ' + ebText(sec.querySelector('.st-where')), title: head,
          sub: ebText(sec.querySelector('.chapter-sub')), blocks: blocks });
      });
    }
    return parts;
  }
  window.DBTracks = { messianic: messianic, ready: ready, ebookParts: ebookParts, migrate: migrate };
})();
