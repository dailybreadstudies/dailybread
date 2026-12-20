/* Daily Bread Online — story pictures (Illuminated Pastel theme only)
 *
 * Wide painted scenes that sit beside the Bible text, cut to a hand-made ink-blot outline (a vector clip-path) with a paler, slightly
 * larger blot behind. Data: data/story/index.json (see its first line). Styles: assets/story.css.
 *
 * Shown only while html[data-palette="pastel"] is set, which assets/pastel.js allows for John's and Sofia's accounts. Nobody else
 * downloads the index or a picture. The reader calls DBStory.decorate(root) after it draws a passage (as for maps and illustrations);
 * switching the theme draws or removes the pictures through the 'dbs-look' event.
 *
 * Wide screens (1100 px and up): the picture floats left, runs 10% of its width past the screen's left edge and reaches into the
 * text column until 60% of the column is clear. The paragraphs beside it are set ragged right (class "beside"). A map, find or
 * family tree opened beside the text takes the room, so the pictures step aside (body.story-hide) while one is open.
 * Narrower screens: the picture stands between the paragraphs, full width of the text.
 */
(function () {
  'use strict';
  var root = document.documentElement, SVG = 'http://www.w3.org/2000/svg';
  if (root.classList.contains('kids')) return;
  var DATA = (document.body && document.body.getAttribute('data-edition') === 'kids' ? '../' : '') + 'data/story/index.json';

  function pastel() { return root.getAttribute('data-palette') === 'pastel'; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var indexP = null, byId = {};
  function index() {
    return indexP || (indexP = fetch(DATA).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { (j.stories || []).forEach(function (s) { byId[s.id] = s; }); return j.stories || []; })
      .catch(function () { return []; }));
  }

  // The two outlines of one picture, as clip paths in the page (objectBoundingBox units: each shape fills its own box)
  function defs(s) {
    var d = document.getElementById('story-defs');
    if (!d) {
      d = document.createElementNS(SVG, 'svg');
      d.id = 'story-defs'; d.setAttribute('width', '0'); d.setAttribute('height', '0'); d.setAttribute('aria-hidden', 'true'); d.setAttribute('focusable', 'false');
      d.style.cssText = 'position:absolute;width:0;height:0';
      document.body.appendChild(d);
    }
    if (d.querySelector('#blot-' + s.id)) return;
    [['blot-' + s.id, s.blot], ['blot-' + s.id + '-back', s.back]].forEach(function (c) {
      var cp = document.createElementNS(SVG, 'clipPath'), p = document.createElementNS(SVG, 'path');
      cp.id = c[0]; cp.setAttribute('clipPathUnits', 'objectBoundingBox'); p.setAttribute('d', c[1]);
      cp.appendChild(p); d.appendChild(cp);
    });
  }

  function figure(s) {
    var f = document.createElement('figure'), i = s.inset || {};
    f.className = 'story story-' + (s.side === 'r' ? 'r' : 'l');
    f.setAttribute('data-story', s.id);
    f.style.setProperty('--bi', '-' + i.t + '% -' + i.r + '% -' + i.b + '% -' + i.l + '%');
    var keys = Object.keys(s.src).sort(function (a, b) { return a - b; });
    f.innerHTML = '<span class="story-back" style="clip-path:url(#blot-' + esc(s.id) + '-back)"></span><img style="clip-path:url(#blot-' + esc(s.id) + ')" loading="lazy" decoding="async" src="' + esc(s.src[keys[0]]) + '" srcset="' +
      keys.map(function (k) { return esc(s.src[k]) + ' ' + k + 'w'; }).join(', ') +
      '" sizes="(min-width: 1100px) min(calc((50vw - 84px) / .912), 1500px), 100vw" width="' + s.width + '" height="' + s.height + '" alt="' + esc(s.alt || s.title) + '">';
    return f;
  }

  function decorate(scope) {
    scope = scope || document;
    if (!pastel()) return Promise.resolve();
    return index().then(function (list) {
      if (!list.length || !pastel()) return;
      scope.querySelectorAll('section.portion[data-book]').forEach(function (sec) {
        var book = sec.getAttribute('data-book'), scr = sec.querySelector('.scripture');
        if (!scr) return;
        var c = parseInt(sec.getAttribute('data-c') || '1', 10), marks = [];
        scr.querySelectorAll('.verse-num, .chapter-num').forEach(function (e) {
          if (e.classList.contains('chapter-num')) { c = parseInt(e.textContent, 10) || c; marks.push([c, 1, e]); }
          else marks.push([c, parseInt(e.getAttribute('data-v'), 10), e]);
        });
        list.forEach(function (s) {
          if (s.book !== book || scr.querySelector('.story[data-story="' + s.id + '"]')) return;
          var hit = marks.filter(function (m) { return m[0] === s.c && m[1] === s.v; })[0];
          var block = hit && hit[2].closest('.scripture > *');
          if (!block) return;
          defs(s);
          block.after(figure(s));            // after the paragraph that holds the verse
        });
      });
      afterRender();
    });
  }

  // Paragraphs that run beside a picture are set ragged right: justified lines that short open gaps
  var queued = false;
  function afterRender() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; mark(); }); } }
  function studyOpen() {
    var b = document.body;
    return b.classList.contains('dbm-side') || b.classList.contains('dbm-split') || b.classList.contains('dbf-split') || b.classList.contains('dbt-split') ||
      !!document.querySelector('.dbm-panel, .dbf-panel, .dbt-panel');
  }
  function mark() {
    document.body.classList.toggle('story-hide', studyOpen());
    document.querySelectorAll('.scripture').forEach(function (scr) {
      var figs = Array.prototype.filter.call(scr.querySelectorAll(':scope > .story'), function (f) { return f.getClientRects().length; });
      Array.prototype.forEach.call(scr.querySelectorAll(':scope > p'), function (p) {
        var on = false;
        if (figs.length && window.innerWidth >= 1100) {
          var q = p.getBoundingClientRect();
          on = figs.some(function (f) { var r = f.getBoundingClientRect(); return q.bottom > r.top + 8 && q.top < r.bottom - 8; });
        }
        p.classList.toggle('beside', on);
      });
    });
  }

  function clear() {
    document.querySelectorAll('.story').forEach(function (f) { f.remove(); });
    document.querySelectorAll('.scripture > p.beside').forEach(function (p) { p.classList.remove('beside'); });
  }
  document.addEventListener('dbs-look', function () {
    if (pastel()) decorate(document.getElementById('portions') || document); else clear();
  });
  window.addEventListener('resize', afterRender);
  window.addEventListener('load', afterRender);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(afterRender);
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG' && e.target.closest('.story')) afterRender(); }, true);
  // a map, find or tree opening or closing beside the text
  function watch() {
    if (!window.MutationObserver || !document.body) return;
    new MutationObserver(afterRender).observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
  }
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);

  window.DBStory = { decorate: decorate };
})();
