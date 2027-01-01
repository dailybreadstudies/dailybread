/* Flat (projected) map drafts: a map with "flat": true, already projected by tools/build_flat_maps.py, drawn as SVG.
   Used by map-draft.html only. Same bare look as the MapLibre bases (maps.js "base"): small black dots, routes that stop
   short of them, a plain scale line, no labels. Wheel or pinch to zoom, drag to pan, double-click to go back to the whole map. */
(function () {
  'use strict';
  var GAP = 9, NS = 'http://www.w3.org/2000/svg';
  function el(tag, at, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in at) e.setAttribute(k, at[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  // drop the first `gap` units of a line
  function cut(c, gap) {
    for (var i = 1; i < c.length; i++) {
      var dx = c[i][0] - c[i - 1][0], dy = c[i][1] - c[i - 1][1], d = Math.hypot(dx, dy);
      if (d >= gap) return [[c[i - 1][0] + dx * gap / d, c[i - 1][1] + dy * gap / d]].concat(c.slice(i));
      gap -= d;
    }
    return null;
  }
  function len_(c) { var d = 0; for (var i = 1; i < c.length; i++) d += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); return d; }
  // shorten a line by g0 at its start and g1 at its end
  function trim(c, g0, g1) {
    var a = g0 ? cut(c, g0) : c, b = a && (g1 ? cut(a.slice().reverse(), g1) : a.slice().reverse());
    return b ? b.reverse() : null;
  }

  // the symbols of the map key, about 12px wide, centred on 0,0
  var SIZE = { centrum: 1.35, handel: 1.25, militar: 1.4, bosattning: 1.6, seger: 1, nederlag: 1, inbordes: 1, anfall: 1, belagring: 1.22, fast: 1.25, huvudstad: 1.9, skepp: 0.86 };         // how much larger than the plain town circle each kind is drawn
  function big(q) { return (SIZE[q.p.kinds[0]] || 1) * (q.fit || 1); }
  var PHONE = { stad: 1.1, ort: 1.1, centrum: 1.1, kunglig: 1.1, bosattning: 0.9 };      // John's sizes for phones, against the others
  function symbol(kind, g) {
    if (SIZE[kind]) g = el('g', { transform: 'scale(' + SIZE[kind] + ')' }, g);
    if (kind === 'centrum') { el('circle', { r: 6, 'class': 'fp-open' }, g); el('path', { d: 'M0 -4.2L4.2 0L0 4.2L-4.2 0Z', 'class': 'fp-ink' }, g); }
    else if (kind === 'handel') {                               // a money bag
      el('path', { d: 'M-2.3 -2.7C-7 0.2 -8.2 6.6 -3.8 6.6H3.8C8.2 6.6 7 0.2 2.3 -2.7ZM-3.9 -7.4Q-1.9 -6.2 0 -7.4Q1.9 -6.2 3.9 -7.4L2.1 -3.6H-2.1Z', 'class': 'fp-ink fp-edge' }, g);
      el('path', { d: 'M-2.6 -3.1H2.6', stroke: '#fff', 'stroke-width': 0.9 }, g);
      el('circle', { cy: 2.2, r: 1.9, fill: 'none', stroke: '#fff', 'stroke-width': 1 }, g);
    }
    else if (kind === 'militar') {                               // a square fort: battlements and a gate
      el('path', { d: 'M-5.8 5.4V-5.6H-3.3V-3.2H-1.25V-5.6H1.25V-3.2H3.3V-5.6H5.8V5.4Z', 'class': 'fp-ink fp-edge' }, g);
      el('path', { d: 'M-1.4 5.4V2.4A1.4 1.4 0 0 1 1.4 2.4V5.4Z', 'class': 'fp-gate' }, g);
    } else if (kind === 'kunglig') {                             // a crown
      el('path', { d: 'M-5.4 5H5.4L6.9 -2.7L3.2 0.3L0 -5L-3.2 0.3L-6.9 -2.7ZM-8.1 -3.4a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0ZM5.7 -3.4a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0ZM-1.3 -5.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0Z', 'class': 'fp-ink fp-edge', 'fill-rule': 'nonzero' }, g);
      el('path', { d: 'M-4.7 3.1H4.7', stroke: '#fff', 'stroke-width': 0.8, fill: 'none' }, g);
    }
    else if (kind === 'stad') el('circle', { r: 4.6, 'class': 'fp-open' }, g);
    else if (kind === 'kyrka') el('path', { d: 'M-1.2 -7H1.2V-3.7H4.3V-1.4H1.2V6.5H-1.2V-1.4H-4.3V-3.7H-1.2Z', 'class': 'fp-ink fp-edge' }, g);
    else if (kind === 'skepp') {                                // a longship under sail, bound to the right
      var hull = 'M-13.5 -5.2C-13.6 -0.4 -11.6 2 -9 2.3H8.6C11.6 2 13.2 -0.8 13 -6C13 -8 15.6 -8.2 15.4 -6.4C16.6 -8.6 14.6 -10.4 12.7 -9.2C11 -8 11.8 -4.6 9.6 -2.6H-9.4C-11.4 -3.4 -11.6 -6 -11.8 -8.4C-13.6 -8.6 -13.5 -7 -13.5 -5.2Z';
      var hullLow = 'M-12.6 -1.4C-10.6 5.6 -6.4 7 0 7S10.6 5.6 12.4 -1.6Z', sail = 'M-7.4 -15.4H7.4Q9.6 -9.6 7 -4.4H-7Q-4.8 -9.6 -7.4 -15.4Z';
      [hull, hullLow, sail, 'M0 -17.6V0'].forEach(function (d) { el('path', { d: d, fill: '#fff', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round' }, g); });
      el('path', { d: 'M0 -17.6V0', stroke: '#17130f', 'stroke-width': 1.2 }, g);
      el('path', { d: sail, fill: '#fff' }, g);
      el('path', { d: 'M-7.4 -15.4H-4.4Q-1.9 -9.6 -4.2 -4.4H-7Q-4.8 -9.6 -7.4 -15.4ZM-1.5 -15.4H1.5Q3.9 -9.6 1.4 -4.4H-1.4Q1 -9.6 -1.5 -15.4ZM4.4 -15.4H7.4Q9.6 -9.6 7 -4.4H4.2Q6.6 -9.6 4.4 -15.4Z', fill: '#c8102e' }, g);
      el('path', { d: sail, fill: 'none', stroke: '#17130f', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }, g);
      el('path', { d: hull, 'class': 'fp-ink' }, g); el('path', { d: hullLow, 'class': 'fp-ink' }, g);
      [-7.5, -3.75, 0, 3.75, 7.5].forEach(function (x) { el('circle', { cx: x, cy: 0.4, r: 1.35, fill: '#fff' }, g); });
    } else if (kind === 'fast') {                                  // a fortified town: a tower with its gate in the town's circle
      el('circle', { r: 6, 'class': 'fp-open' }, g);
      el('path', { d: 'M-3.6 3.5V-3.6H-1.9V-2.1H-0.85V-3.6H0.85V-2.1H1.9V-3.6H3.6V3.5H1.2V1.2A1.2 1.2 0 0 0 -1.2 1.2V3.5Z', 'class': 'fp-ink' }, g);
    } else if (kind === 'anfall') {                                // a raid: fire
      var fl = 'M0.2 -8.2C0.8 -5.6 3 -4.6 3.6 -1.9C4.4 -2.5 4.7 -3.5 4.5 -4.7C6.6 -2.4 7 0.4 6.1 2.6C5.1 5.2 2.8 6.6 0 6.6S-5.1 5.2 -6.1 2.6C-7 0.2 -6 -2.6 -4.4 -4.2C-4.5 -2.9 -4.1 -2 -3.4 -1.5C-3.4 -4.2 -1 -5.4 0.2 -8.2Z';
      el('path', { d: fl, fill: '#fff', stroke: '#fff', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }, g); el('path', { d: fl, fill: '#c8102e' }, g);
      el('path', { d: 'M0.2 -2.8C0.8 -0.8 3.4 0.4 3.3 2.9C3.2 4.9 1.8 5.9 0 5.9S-3.2 4.9 -3.3 2.9C-3.3 1.4 -2.4 0.8 -2 -0.4C-1.5 0.2 -1.3 0.6 -1.2 1.1C-0.4 0.2 0.3 -1.2 0.2 -2.8Z', fill: '#fff' }, g);
    } else if (kind === 'belagring') {                             // a siege: a burst around the town
      for (var bu = '', bi = 0; bi < 24; bi++) bu += (bi ? 'L' : 'M') + ((bi % 2 ? 6.6 : 10) * Math.sin(bi * Math.PI / 12)).toFixed(2) + ' ' + (-(bi % 2 ? 6.6 : 10) * Math.cos(bi * Math.PI / 12)).toFixed(2);
      el('path', { d: bu + 'Z', fill: '#c8102e', stroke: '#fff', 'stroke-width': 1.4, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, g);
    } else if (/^(seger|nederlag|inbordes)$/.test(kind)) {         // crossed swords: red for a victory, black for a defeat, one of each for Rus against Rus
      var sword = 'M0 -9.6L1.25 -7.4V2.4H3.6V4.2H0.95V7.1A1.5 1.5 0 1 1 -0.95 7.1V4.2H-3.6V2.4H-1.25V-7.4Z';
      [-1, 1].forEach(function (f) {
        var d = { d: sword, transform: 'rotate(' + f * 43 + ' 0 0.6)' };
        el('path', Object.assign({ fill: '#fff', stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }, d), g);
        el('path', Object.assign({ fill: kind === 'seger' || (kind === 'inbordes' && f < 0) ? '#c8102e' : '#17130f' }, d), g);
      });
    } else if (kind === 'ort') el('circle', { r: 3, 'class': 'fp-ink fp-edge' }, g);
    else if (kind === 'huvudstad') el('rect', { x: -4.4, y: -4.4, width: 8.8, height: 8.8, fill: '#c8102e', stroke: '#fff', 'stroke-width': 1, 'paint-order': 'stroke' }, g);
    else if (kind === 'bosattning') {
      el('path', { d: 'M-8 4.6H8V0.6H9.5Q8.6 -3.6 6.6 -4.4Q0 -6 -6.6 -4.4Q-8.6 -3.6 -9.5 0.6H-8Z', fill: '#fff', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, g);
      el('path', { d: 'M-8 0H8V4.6H-8Z', 'class': 'fp-wall' }, g);
      el('path', { d: 'M-9.5 0.6Q-8.6 -3.6 -6.6 -4.4Q0 -6 6.6 -4.4Q8.6 -3.6 9.5 0.6Z', 'class': 'fp-roof' }, g);
      el('path', { d: 'M-1.4 4.6V1.7H1.4V4.6Z', fill: '#fff' }, g);
      el('path', { d: 'M-9 0.6H9', stroke: '#fff', 'stroke-width': 0.6 }, g);
    }
  }
  // Names for showing the map on a big screen. How far in the zoom is, from 0 (whole map) to 1 (closest):
  // no names before NAMES_AT; then twice the plain size; from GROW_AT to GROWN_AT symbols and names double again.
  var NAMES_AT = 0.18, GROW_AT = 0.42, GROWN_AT = 0.75;
  function ramp(t, a, b) { t = Math.min(Math.max((t - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }
  var SIDES = ['r', 'l', 't', 'b', 'tr', 'br', 'tl', 'bl'];
  // where a name goes beside its symbol, in screen pixels from the place: s = symbol scale, n = name scale
  function spot(q, side, s, n) {
    var p = q.p, off = p.off || [0, 0], house = p.kinds[0] === 'bosattning', w = (house ? 10 : 6.5) * s * big(q), h = 6.5 * s * big(q), two = p.kinds.length > 1 ? 14 * s : 0;
    if (p.siege) { w *= 1.3; h *= 1.35; }
    var gap = 2.2 * n, line = p.n2 ? 12.5 * n : 0, slant = /[tb]/.test(side), left = /l/.test(side), right = /r/.test(side), W = q.w * n;
    var x = left ? (slant ? w * 0.4 : -w - two - gap) : right ? (slant ? -w * 0.4 : w + gap) : 0;
    var y = /t/.test(side) ? -h - gap - line : /b/.test(side) ? h + gap + 8.6 * n : 4.1 * n - line / 2;
    x += off[0] * s; y += off[1] * s;
    var x0 = left ? x - W : right ? x : x - W / 2;
    return { x: x, y: y, a: left ? 'end' : right ? 'start' : 'middle', box: [x0, y - 9.4 * n, x0 + W, y + 2.8 * n + line] };
  }
  function hits(a, b) { return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }
  function shift(b, x, y) { return [b[0] + x, b[1] + y, b[2] + x, b[3] + y]; }
  // place the names: the great centres first; each on its own side if that is free, else on another; a name with no room waits for more zoom
  function pop(x) { return x >= 1 ? 1 : x <= 0 ? 0.01 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2); }       // a small bounce as a symbol appears
  // a phone, held either way. There symbols, lines and names keep one small size at every zoom, and names come in steps: the great centres
  // first, then the best known, the rest only close up. FAR: how far in (0 to 1) the zoom must be for each step
  var FAR = [0.13, 0.27, 0.42], KNOWN = /^(Uppsala|Roskilde|London|Paris|Hamburg|Thingvellir|Rom|Sevilla|Lissabon|Bagdad|Aleppo|Bulgar|Itil|Staraja|Västerbygden|Österbygden|L'Anse|Nantes|Gotland)/;
  function step(q) { var k = q.p.kinds[0]; return k === 'centrum' || /^Konstantinopel/.test(q.p.n) ? 0 : KNOWN.test(q.p.n) ? 1 : 2; }
  function layout(places, k, s, n, show, taken) {
    var stay = places.filter(function (q) { return q.due !== false && !q.gone && !q.tiny; });                 // symbols that are, or soon will be, on the map
    places.forEach(function (q) { q.show = q.due !== false && !q.gone && !q.hush && (show || q.force); if (!q.show && q.t) { q.t.classList.remove('on'); q.side = null; } });
    places = stay;
    var sym = places.map(function (q) {
      var o = q.p.off || [0, 0], w = ({ bosattning: 9.5, skepp: 14 }[q.p.kinds[0]] || 5.5) * s * big(q), h = (q.p.kinds[0] === 'skepp' ? 13 : 5.5) * s * big(q), two = q.p.kinds.length > 1 ? 14 * s : 0;
      return shift([-w - two, -h, w, h], q.p.at[0] * k + o[0] * s, q.p.at[1] * k + o[1] * s);
    }), done = (taken || []).slice(), left = 0;
    var rank = function (q) { return { centrum: 0, huvudstad: 0, stad: 1, handel: 1, fast: 1 }[q.p.kinds[0]]; };
    places.map(function (q, i) { return [q, i]; }).filter(function (e) { return e[0].t && e[0].show; })
      .sort(function (a, b) { var x = rank(a[0]), y = rank(b[0]); return (x === undefined ? 2 : x) - (y === undefined ? 2 : y) || a[1] - b[1]; })
      .forEach(function (e) {
        var q = e[0], i = e[1], X = q.p.at[0] * k, Y = q.p.at[1] * k, ok = null;
        if (q.always && q.p.side === 'bl') { q.side = 'bl'; ok = spot(q, 'bl', s, n); done.push(shift(ok.box, X, Y)); }      // on a phone it stays there, ship or no ship
        else [q.side, q.p.side].concat(SIDES).some(function (side) {
          if (!side) return false;
          var c = spot(q, side, s, n), b = shift(c.box, X, Y), pad = layout.pad || 0, wideB = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
          if (done.some(function (d) { return hits(wideB, d); }) || sym.some(function (d, j) { return j !== i && !(places[j].p.of && places[j].p.of === q.p.n && !places[j].p.off) && hits(b, d); })) return false;
          done.push(b); q.side = side; ok = c; return true;
        });
        if (!ok && q.always) { q.side = null; ok = spot(q, 'tl', s, n); done.push(shift(ok.box, X, Y)); }      // Jerusalem's name shows whatever is in the way
        q.t.classList.toggle('on', !!ok && q.vis > 0.5);
        if (!ok) { q.side = null; if (q.p.kinds[0] !== 'kyrka' && !(taken || []).some(function (d) { return hits([X, Y, X, Y], d); })) left++; return; }
        q.t.setAttribute('transform', 'translate(' + ok.x.toFixed(1) + ' ' + ok.y.toFixed(1) + ') scale(' + n.toFixed(3) + ')');
        q.t.setAttribute('text-anchor', ok.a);
      });
    layout.full = done.concat(sym);                            // what is taken, for the names that come after
    return left;                                               // how many names found no room
  }

  // The key (Teckenförklaring): a card at the bottom right. A click on a row hides or shows it on the map, a click on a heading its whole group.
  var AREAS = [['homeland', 'Vikingarnas hemland'], ['raid', 'Plundring och beskattning'], ['colony', 'Kolonisering']];
  var KEY = [
    ['Områden', AREAS.map(function (a) { return { id: a[0], n: a[1], area: a[0] }; })],
    ['Leder', [{ id: 'known', n: 'Kända leder och farleder', line: 1 }, { id: 'likely', n: 'Troliga färdvägar', line: 2 }, { id: 'skepp', n: 'Vikingaskepp', kind: 'skepp' }]],
    ['Orter', [['centrum', 'Fornnordiskt centrum'], ['handel', 'Fornnordiskt handelscentrum'], ['militar', 'Fornnordiskt militärt centrum'], ['kunglig', 'Kungligt centrum'],
      ['stad', 'Stadscentrum'], ['fast', 'Befäst stad'], ['bosattning', 'Fornnordisk bosättning']].map(function (k) { return { id: k[0], n: k[1], kind: k[0] }; })],
    ['Strider', [['seger', 'Slag, seger'], ['nederlag', 'Slag, nederlag'], ['inbordes', 'Slag, rus mot rus'], ['anfall', 'Anfall'], ['belagring', 'Belägring']].map(function (k) { return { id: k[0], n: k[1], kind: k[0] }; })],
    ['Karta', [{ id: 'names', n: 'Ortnamn', text: 'Aa' }, { id: 'regions', n: 'Regioner och folk', text: 'Aa', cls: 'region' }, { id: 'seas', n: 'Hav', text: 'Aa', cls: 'sea' }, { id: 'borders', n: 'Dagens gränser', line: 3 }]]
  ];
  // off until asked for; the row "Fler detaljer" switches all of them, and shows a row for each while any is on
  var DETAILS = [{ id: 'trade', n: 'Större handelsleder', line: 4 }, { id: 'inre', n: 'Fler slag i Kievriket', kind: 'inbordes' }, { id: 'years', n: 'Årtal', text: '793', cls: 'year' }, { id: 'kyrka', n: 'Kloster eller kyrkocentrum', kind: 'kyrka' }];
  function keyCard(spec, host, changed) {
    var wrap = document.createElement('div'); wrap.className = 'flat-keywrap';
    wrap.innerHTML = '<div class="flat-key" hidden></div><button type="button" class="flat-keybtn" aria-expanded="false">Teckenförklaring</button>';
    var card = wrap.firstChild, btn = wrap.lastChild, off = {}, rows = [];
    function icon(it) {
      var v = el('svg', { viewBox: '-17 -11 34 22', 'aria-hidden': 'true' });
      if (it.area) {
        var ar = spec.areas.filter(function (a) { return a.id === it.area; })[0];
        el('rect', { x: -12, y: -7, width: 24, height: 14, rx: 2, fill: ar.stripe ? stripes(el('defs', {}, v), 'stripe-key', ar, 0.62) : ar.color }, v);
      }
      else if (it.line === 3) el('path', { d: 'M-14 3L-7 -3L0 2L7 -4L14 1', fill: 'none', stroke: (spec.colors || {}).border || '#999', 'stroke-width': 2 }, v);
      else if (it.line === 4) el('path', { d: 'M-14 0H14', stroke: '#77797c', 'stroke-width': 2.2, 'stroke-dasharray': '3.4 2.6' }, v);
      else if (it.line) { el('path', { d: 'M-15 0H8', stroke: '#c8102e', 'stroke-width': 2.8, 'stroke-dasharray': it.line === 2 ? '5 3' : 'none' }, v); el('path', { d: 'M15 0L4 -5L6 0L4 5Z', fill: '#c8102e' }, v); }
      else if (it.text) { var t = el('text', { y: 5, 'text-anchor': 'middle', 'class': 'flat-keyaa' + (it.cls ? ' ' + it.cls : '') }, v); t.textContent = it.text; }
      else symbol(it.kind, it.kind === 'skepp' ? el('g', { transform: 'translate(0 5)' }, v) : v);
      return v;
    }
    function set(ids, hide) {
      ids.forEach(function (id) { if (hide) off[id] = 1; else delete off[id]; document.body.classList.toggle('no-' + id, !!hide); });
      rows.forEach(function (o) { o.b.classList.toggle('off', !!off[o.id]); o.b.setAttribute('aria-pressed', String(!off[o.id])); });
      var some = DETAILS.some(function (d) { return !off[d.id]; });
      more.classList.toggle('open', some); card.classList.toggle('more', some); more.setAttribute('aria-pressed', String(some)); subs.hidden = !some;
      if (changed) changed();
    }
    var all = document.createElement('div'); all.className = 'flat-keyall';
    [['Visa alla', false], ['Dölj alla', true]].forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = o[0];
      b.addEventListener('click', function () { set(rows.filter(function (r) { return o[1] || !r.sub; }).map(function (r) { return r.id; }), o[1]); });      // "Visa alla" leaves the extra details as they are
      all.appendChild(b);
    });
    card.appendChild(all);
    KEY.forEach(function (gr) {
      var ids = gr[1].map(function (i) { return i.id; }), h = document.createElement('button'); h.type = 'button'; h.className = 'flat-keyhead'; h.textContent = gr[0];
      h.addEventListener('click', function () { set(ids, ids.some(function (i) { return !off[i]; })); });
      card.appendChild(h);
      gr[1].forEach(function (it) { row(it, card); });
    });
    function row(it, box, sub) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'flat-keyrow'; b.setAttribute('aria-pressed', 'true');
      b.appendChild(icon(it)); var t = document.createElement('span'); t.textContent = it.n; b.appendChild(t);
      b.addEventListener('click', function () { set([it.id], !off[it.id]); });
      rows.push({ id: it.id, b: b, sub: sub }); box.appendChild(b);
    }
    var more = document.createElement('button'), subs = document.createElement('div');
    more.type = 'button'; more.className = 'flat-keyrow flat-keymore'; more.innerHTML = '<i></i><span>Fler detaljer</span>';
    more.addEventListener('click', function () { set(DETAILS.map(function (d) { return d.id; }), DETAILS.some(function (d) { return !off[d.id]; })); });
    card.appendChild(more); card.appendChild(subs);
    DETAILS.forEach(function (it) { row(it, subs, true); });
    var tell = changed; changed = null; set(DETAILS.map(function (d) { return d.id; }), true); changed = tell;
    btn.addEventListener('click', function () { card.hidden = !card.hidden; btn.setAttribute('aria-expanded', String(!card.hidden)); wrap.classList.toggle('open', !card.hidden); changed(); });
    wrap.addEventListener('click', function () { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    host.parentNode.appendChild(wrap);
    return { off: off, open: function () { return !card.hidden; }, rect: function () { return card.getBoundingClientRect(); } };
  }

  // striped areas: diagonal bands, STRIPE[0] map units from one to the next, STRIPE[1] wide; the same in the drawing (a pattern) and in its picture (canvas)
  var STRIPE = [12, 6];
  function stripes(defs, id, a, unit) {                          // unit: how many of the shape's own units go to a map unit
    var p = el('pattern', { id: id, patternUnits: 'userSpaceOnUse', width: STRIPE[0], height: STRIPE[0], patternTransform: 'scale(' + unit + ') rotate(45)' }, defs);
    el('rect', { width: STRIPE[0], height: STRIPE[0], fill: a.color }, p); el('rect', { width: STRIPE[1], height: STRIPE[0], fill: a.stripe }, p);
    return 'url(#' + id + ')';
  }

  // Swedish and English (spec.en: what changes in English). Both are written out, each with the site's globe (assets/i18n.js); the choice is
  // this map's own, so that it never changes the reader. A link may ask for a language: &lang=en
  var GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>';
  function langMenu(lang, choose) {
    var w = document.createElement('div'); w.className = 'flat-lang';
    w.innerHTML = [['sv', 'Svenska'], ['en', 'English']].map(function (l) { return '<button type="button" lang="' + l[0] + '">' + GLOBE + '<span>' + l[1] + '</span></button>'; }).join('');
    function show(l) { w.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.lang === l)); }); }
    w.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { show(b.lang); choose(b.lang); b.blur(); } });
    show(lang);
    return w;
  }

  function open(spec, host) {
    var EN = spec.en, lang = 'sv', relabel = [];
    if (EN) {
      try { lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('dbs-map-lang') || 'sv'; } catch (e) { /* no storage */ }
      if (lang !== 'en') lang = 'sv';
    }
    function tr(k) { return lang === 'en' && EN && EN[k] !== undefined ? EN[k] : spec[k]; }
    function setLang(l) {
      if (l === lang) return;
      lang = l; try { localStorage.setItem('dbs-map-lang', l); } catch (e) { /* no storage */ }
      try { var u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.set('lang', l); history.replaceState(null, '', u); } } catch (e) { /* the address stays */ }
      relabel.forEach(function (f) { f(); }); measure(); draw(true);
    }
    var W = spec.size[0], H = spec.size[1];
    host.innerHTML = '';
    var C = spec.colors || {}, vars = { water: '--dbm-water', land: '--dbm-paper', line: '--dbm-water-line', inset: '--flat-inset', border: '--flat-border' };
    for (var ck in vars) if (C[ck]) host.style.setProperty(vars[ck], C[ck]);
    // two drawings on top of each other: the map itself, and the routes, symbols and names. The stages slide a picture of the map
    // (film) in between, so that the camera can move smoothly without redrawing every coast
    var svg = el('svg', { 'class': 'flat-svg', role: 'img', 'aria-label': spec.title }, host);
    var film = document.createElement('div'); film.className = 'flat-film'; host.appendChild(film);
    var over = el('svg', { 'class': 'flat-svg flat-over', 'aria-hidden': 'true' }, host);
    var defs = el('defs', {}, svg);
    el('path', { d: spec.land, transform: 'scale(.1)' }, el('clipPath', { id: 'flat-land' }, defs));
    el('rect', { width: W, height: H }, el('clipPath', { id: 'flat-edge' }, defs));
    var all = el('g', { 'clip-path': 'url(#flat-edge)' }, svg);
    el('rect', { width: W, height: H, 'class': 'flat-sea' }, all);
    el('path', { d: spec.land, transform: 'scale(.1)', 'class': 'flat-landfill' }, all);
    (spec.areas || []).forEach(function (a) { el('path', { d: a.d, transform: 'scale(.1)', fill: a.stripe ? stripes(defs, 'stripe-' + a.id, a, 10) : a.color, 'class': 'flat-area flat-area-' + a.id }, all); });    // coloured areas, under the hill shading
    el('image', { href: spec.relief, width: W, height: H, preserveAspectRatio: 'none', 'clip-path': 'url(#flat-land)', 'class': 'flat-relief' }, all);
    if (spec.borders) el('path', { d: spec.borders, transform: 'scale(.1)', 'class': 'flat-border' }, all);
    if (spec.bordersDotted) el('path', { d: spec.bordersDotted, transform: 'scale(.1)', 'class': 'flat-border flat-border-dotted' }, all);
    el('path', { d: spec.rivers, transform: 'scale(.1)', 'class': 'flat-river' }, all);
    el('path', { d: spec.lakes, transform: 'scale(.1)', 'class': 'flat-lake' }, all);
    el('path', { d: spec.land, transform: 'scale(.1)', 'class': 'flat-coast' }, all);
    if (spec.inset) el('polygon', { points: spec.inset.map(function (p) { return p.join(','); }).join(' '), 'class': 'flat-inset' }, all);
    el('rect', { width: W, height: H }, el('clipPath', { id: 'flat-edge2' }, el('defs', {}, over)));      // its own: a hidden drawing's clip hides everything
    all = el('g', { 'clip-path': 'url(#flat-edge2)' }, over);
    var trade = spec.trade ? el('path', { 'class': 'flat-trade', d: spec.trade }, all) : null;
    var routes = el('g', { 'class': 'flat-routes' }, all), dots = el('g', { 'class': 'flat-dots' }, all), scale = el('path', { 'class': 'flat-scale' }, all);
    // a route breaks around every place it passes (stops); its arrowhead, if it has one, sits at the very end
    var legs = [];
    spec.moves.forEach(function (m) {
      var n = m.line.length - 1, at = [0].concat(m.stops, n).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
      for (var i = 1; i < at.length; i++) {
        var col = m.color || '#c8102e', head = m.arrow && i === at.length - 1;
        legs.push({ m: m, off: len_(m.line.slice(0, at[i - 1] + 1)), c: m.line.slice(at[i - 1], at[i] + 1), from: m.stops.indexOf(at[i - 1]) >= 0, to: m.stops.indexOf(at[i]) >= 0, dash: m.dash,
          e: el('path', { 'class': 'flat-route' + (m.dash ? ' r-likely' : ' r-known'), stroke: col, 'stroke-width': m.bw || spec.baseWidth || 1.5, 'data-id': m.id }, routes),
          h: head ? el('path', { 'class': 'flat-arrow' + (m.dash ? ' r-likely' : ' r-known'), fill: col }, routes) : null });
      }
    });
    var flow = null, wet = [];                                   // the red streams: whole, and only where they run outside the area of stage 3, and of stage 4
    if (spec.fills) {
      flow = el('g', {}, all); all.insertBefore(flow, routes); flow.appendChild(routes); routes.id = 'flat-streams';
      wet = spec.fills.slice(2).map(function (f, i) {
        var d = spec.areas.filter(function (a) { return a.id === f.id; })[0].d;
        el('path', { d: 'M0 0H' + W * 10 + 'V' + H * 10 + 'H0Z' + d, transform: 'scale(.1)', 'clip-rule': 'evenodd' }, el('clipPath', { id: 'flat-wet' + i }, el('defs', {}, over)));
        var g = el('g', { 'clip-path': 'url(#flat-wet' + i + ')', style: 'display:none' }); all.insertBefore(g, flow); el('use', { href: '#flat-streams' }, g); return g;
      });
    }
    var marks = (spec.named || []).map(function (p) {
      return p.dot === 'capital' ? { p: p, sq: 1, e: el('rect', {}, dots) } : { p: p, e: el('circle', { cx: p.at[0], cy: p.at[1] }, dots) };
    });

    // the places of the map key: symbols and names keep their size on screen
    // names of seas, regions and peoples, and years: smaller and quieter than the places, and they give way to them
    var KIND = { sea: 15, big: 14, land: 12, region: 12.5, folk: 12.5, year: 11, nation: 13.5 }, seaG = el('g', { 'class': 'flat-seas' }, all), regG = el('g', { 'class': 'flat-regions' }, all), yearG = el('g', { 'class': 'flat-years' }, all);
    var labels = (spec.labels || []).concat((spec.years || []).map(function (y) { return { k: 'year', n: y.n, c: y.c, p: y.p }; })).map(function (d) {
      var g = el('g', {}, d.k === 'sea' ? seaG : d.k === 'year' ? yearG : regG), t = el('text', { 'class': 'fl fl-' + d.k + (d.home ? ' fl-home' : ''), 'font-size': KIND[d.k], 'text-anchor': d.start ? 'start' : 'middle' }, g), fs = KIND[d.k];
      var l = { d: d, g: g, t: t, fs: fs };
      function say() {
        var two = lang === 'en' && d.en ? d.en : [d.n, d.n2]; t.textContent = ''; l.lines = two[1] ? 2 : 1;
        two.forEach(function (n, i) { if (n) el('tspan', { x: 0, y: (two[1] ? (i ? 0.95 : -0.2) : 0.35) * fs }, t).textContent = n; });
      }
      say(); if (d.en) relabel.push(say);
      return l;
    });
    labels.sort(function (a, b) { var o = { big: 0, nation: 0.5, sea: 1, year: 2, land: 3, folk: 4, region: 5 }; return o[a.d.k] - o[b.d.k]; });
    // the room a name takes, as small boxes along it, so that a slanting name does not claim its whole square
    function boxes(x, y, w, h, rot, start) {
      var n = rot ? Math.max(1, Math.ceil(w / h)) : 1, a = (rot || 0) * Math.PI / 180, c = Math.cos(a), q = Math.sin(a), s = w / n, out = [];
      for (var i = 0; i < n; i++) {
        var m = (i + 0.5) * s - (start ? 0 : w / 2), hx = (Math.abs(c) * s + Math.abs(q) * h) / 2, hy = (Math.abs(q) * s + Math.abs(c) * h) / 2;
        out.push([x + c * m - hx, y + q * m - hy, x + c * m + hx, y + q * m + hy]);
      }
      return out;
    }
    function layLabels(k, t, S, N, lw, card) {
      function inView(x, y, w) { return Math.abs(x - v.x * k) + w / 2 < bw / 2 - 8 && Math.abs(y - v.y * k) < bh / 2 - 24; }
      var full = (layout.full || []).concat(card || []), shown = t >= NAMES_AT - 0.001, wide = phone() ? 0.8 : Math.min(Math.max(bw / 1600, 0.62), 1.7), near = phone() ? 1 : 1 + 0.55 * ramp(t, 0, GROWN_AT), seen2 = [];
      if (homeName && +homeName.getAttribute('opacity') > 0.02) { var hb = homeName.getBBox(); full.push([hb.x * k - 4, hb.y * k - 4, (hb.x + hb.width) * k + 4, (hb.y + hb.height) * k + 4]); }
      labels.forEach(function (l) {
        var d = l.d, ok = null, z, tries = [], off = key && key.off[d.k === 'sea' ? 'seas' : d.k === 'year' ? 'years' : 'regions'];
        if (d.k === 'sea') { z = wide * near; l.want = phone() ? t >= 0.16 : shown || d.full; }
        else if (d.k === 'nation') { z = phone() ? 0.85 : wide * near; l.want = t >= 0.05; }      // countries: from the first step in, each as soon as its name fits
        else if (d.k === 'big') { z = Math.max(wide, shown ? N * 0.62 : 0); l.want = st.west && (!phone() || t >= 0.2); }
        else if (d.k === 'year') { z = Math.max(0.95 * wide, shown ? N * 0.58 : 0); l.want = st.late && (!phone() || t >= 0.5); }
        else { z = phone() ? 0.8 : N * 0.56; l.want = (phone() ? t >= 0.52 : shown) && (d.home ? st.homeIn : st.regions); }
        if (off || !l.want) { l.t.classList.remove('on'); return; }
        var w = l.w * z, h = l.lines * l.fs * 1.12 * z;
        if (d.p) {                                               // a year beside its town
          var q = places.filter(function (q) { return q.p.n === d.p || q.p.id === d.p; })[0], qo = q && q.p.off || [0, 0];
          if (q && !q.gone && q.vis > 0.5) [[0, 1], [0, -1], [1, 0.8], [1, -0.8], [-1, 0.8], [-1, -0.8], [1.35, 0], [-1.35, 0]].forEach(function (e) {
            [10, 24, 40].forEach(function (far) { if (q.p.kinds[0] === 'belagring') far += 5; tries.push([q.p.at[0] * k + qo[0] * S + e[0] * (w / 2 + far * S * 0.8), q.p.at[1] * k + qo[1] * S + e[1] * (h / 2 + far * S), 0, far]); });
          });
          tries.sort(function (a, b) { return a[3] - b[3]; });
        } else if (d.k === 'year') d.c.forEach(function (c) { var far = Math.abs(c[2]) * w / 2 + Math.abs(c[3]) * h / 2 + 4 + 2 * lw; tries.push([c[0] * k + c[2] * far, c[1] * k + c[3] * far, 0]); });
        else if (d.k === 'nation') d.c.forEach(function (c) { [1, 0.82].forEach(function (f) { if (w * f / k <= c[3]) tries.push([c[0] * k, c[1] * k, 0, f]); }); });
        else if (d.k === 'sea') d.c.forEach(function (c) {       // only where the build found room enough, and one name of a sea at a time on the screen
          [1, 0.82].forEach(function (f) { if (w * f / k <= c[3] && !seen2.some(function (o) { return o[0] === d.n && Math.hypot(o[1] - c[0] * k, o[2] - c[1] * k) < Math.min(bw * 0.62, 760); })) tries.push([c[0] * k, c[1] * k, c[2], f]); });
        });
        else [d.at].concat(d.alts || []).forEach(function (at) {
          [[0, 0], [0, 1], [0, -1], [0.35, 0], [-0.35, 0], [0.35, 1], [-0.35, 1], [0.35, -1], [-0.35, -1], [0, 2], [0, -2], [0.7, 0], [-0.7, 0]].forEach(function (m) { tries.push([at[0] * k + m[0] * w, at[1] * k + m[1] * h * 0.9, d.rot || 0]); });
        });
        if (d.k === 'sea' || d.k === 'nation') tries = tries.filter(function (c) { var X = Math.abs(c[0] - v.x * k), Y = Math.abs(c[1] - v.y * k), W = w * c[3] / 2; return inView(c[0], c[1], 2 * W) || X - W > bw / 2 || Y > bh / 2 + 20; });      // never cut by the edge
        if (d.k === 'sea' || d.k === 'nation') tries.sort(function (a, b) { return inView(b[0], b[1], w * b[3]) - inView(a[0], a[1], w * a[3]); });      // the spots on the screen first
        tries.some(function (c) {
          var f = d.k === 'sea' || d.k === 'nation' ? c[3] : 1, b = boxes(c[0], c[1], w * f, h * f, c[2], d.start);
          if (b.some(function (x) { return full.some(function (y) { return hits(x, y); }); })) return false;
          ok = c; full = full.concat(b); return true;
        });
        if (!ok && d.k === 'big') { ok = tries[0]; full = full.concat(boxes(ok[0], ok[1], w, h, 0, d.start)); }       // always there: they say what one is looking at
        l.t.classList.toggle('on', !!ok);
        if (ok && d.k === 'nation') z *= ok[3];
        if (ok && d.k === 'sea') { z *= ok[3]; if (inView(ok[0], ok[1], w * ok[3])) seen2.push([d.n, ok[0], ok[1]]); }
        if (ok) { l.g.setAttribute('transform', 'translate(' + (ok[0] / k).toFixed(2) + ' ' + (ok[1] / k).toFixed(2) + ') scale(' + 1 / k + ')'); l.t.setAttribute('transform', 'rotate(' + ok[2] + ') scale(' + z.toFixed(3) + ')'); }
      });
    }

    var homeName = null;
    if (spec.homeTitle) {                                      // written across the homeland at stage 1, clear of the towns' names
      homeName = el('text', { 'class': 'flat-hometitle', style: 'font-size:' + spec.homeTitle.size + 'px', opacity: 0 }, all);
      spec.homeTitle.lines.forEach(function (l, i) { el('tspan', { x: spec.homeTitle.at[0], y: spec.homeTitle.at[1] + i * spec.homeTitle.size * 1.08 }, homeName).textContent = l; });
    }
    var title = null;
    var qrOpen = function () {};
    if (spec.bigTitle) {                                       // a click swaps the title for a large QR code with the map's own link, and back
      title = document.createElement('button'); title.type = 'button'; title.className = 'flat-title';
      var words = document.createElement('div'); words.className = 'flat-words'; title.appendChild(words);
      var sayTitle = function () {
        words.textContent = ''; tr('bigTitle').forEach(function (l) { var x = document.createElement('span'); x.textContent = l; words.appendChild(x); });
        document.title = tr('bigTitle').join(' ');               // the name a bookmark gets
        document.documentElement.lang = lang;
      };
      sayTitle(); relabel.push(sayTitle);
      if (spec.qr) {
        var qr = document.createElement('div'); qr.className = 'flat-qr'; qr.hidden = true; title.appendChild(qr);
        var sayQr = function () {
          var c = tr('qr'); qr.textContent = '';
          var q = el('svg', { viewBox: '-2 -2 ' + (c.n + 4) + ' ' + (c.n + 4), role: 'img', 'aria-label': 'QR', 'shape-rendering': 'crispEdges' }, qr);
          el('rect', { x: -2, y: -2, width: c.n + 4, height: c.n + 4, fill: '#fff' }, q); el('path', { d: c.d, fill: '#17130f' }, q);
          var cap = document.createElement('small'); cap.textContent = lang === 'en' ? 'Scan to open the map' : 'Skanna för att öppna kartan'; qr.appendChild(cap);
        };
        sayQr(); relabel.push(sayQr);
        qrOpen = function (on) { qr.hidden = !on; words.hidden = on; };
        title.addEventListener('click', function (e) { qrOpen(qr.hidden); e.currentTarget.blur(); });
      }
      host.appendChild(title);
      if (spec.credits) {                                        // plain lines under the title, with a link: a block of its own, as a button cannot hold a link
        var head = document.createElement('div'), notes = document.createElement('p'), press = title; head.className = 'flat-head' + (spec.serif ? ' serif' : ''); notes.className = 'flat-credits';
        var sayNotes = function () { notes.textContent = ''; tr('credits').forEach(function (l) {
          var x = document.createElement('span'); notes.appendChild(x);
          l.forEach(function (c) { if (c.href) { var a = document.createElement('a'); a.href = c.href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = c.t; x.appendChild(a); } else x.appendChild(document.createTextNode(c.t)); });
        }); };
        sayNotes(); relabel.push(sayNotes);
        host.replaceChild(head, press); head.appendChild(press); var pick = EN ? langMenu(lang, setLang) : null; if (pick) head.appendChild(pick); head.appendChild(notes);
        var swap = qrOpen; qrOpen = function (on) { swap(on); notes.hidden = on; if (pick) pick.hidden = on; };
        title = head;                                            // the whole block fades together
      }
    }
    var ships = el('g', { 'class': 'flat-ships' }, all), keyed = el('g', { 'class': 'flat-places' }, all);
    var always = el('g', { 'class': 'flat-always' }, over);       // Jerusalem: its square and name show in every view
    var places = (spec.places || []).map(function (p) {
      var jeru = p.kinds[0] === 'huvudstad', g = el('g', p.x ? { 'class': 'ev-x' } : {}, jeru ? always : p.kinds[0] === 'skepp' ? ships : keyed), at = p.off || [0, 0], z = el('g', {}, g), s = el('g', { transform: 'translate(' + at + ')' }, z);
      if (p.flip) s = el('g', { transform: 'scale(-1 1)' }, s);
      p.kinds.forEach(function (k, i) { symbol(k, i ? el('g', { 'class': 'k-' + k, transform: 'translate(' + -(7 + 6.5 * (SIZE[p.kinds[0]] || 1)) + ' 0.6)' }, s) : el('g', { 'class': 'k-' + k }, s)); });
      if (p.color) s.querySelectorAll('rect').forEach(function (e) { e.setAttribute('fill', p.color); });
      return { p: p, e: g, z: z, vis: 1, force: jeru, always: jeru, group: p.g ? p.g : p.home ? 1 : p.at[0] < 1000 && p.at[1] < 470 && !jeru ? 5 : !p.kinds.length || p.kinds[0] === 'bosattning' ? 4 : p.kinds[0] === 'stad' || jeru ? 2 : 3 };      // group: the stage it belongs to
    });
    var names = el('g', { 'class': 'flat-names' }, all);       // above every symbol
    places.forEach(function (q) {
      if (!q.p.n) return;
      q.g = el('g', {}, q.always ? always : names);
      q.t = el('text', { 'class': 'fp-name' + (q.p.kinds[0] === 'centrum' ? ' fp-major' : '') + (q.p.strong ? ' fp-strong' : '') + (q.p.id ? ' fp-event' : '') }, q.g);
      [q.p.n, q.p.n2].forEach(function (n, i) { if (n) el('tspan', i ? { x: 0, dy: 12.5 } : { x: 0 }, q.t).textContent = n; });
      if (q.p.bold) { var ts = q.t.firstChild; ts.textContent = ''; el('tspan', { 'font-weight': 700 }, ts).textContent = q.p.bold; ts.appendChild(document.createTextNode(q.p.n.slice(q.p.bold.length))); }      // the first word alone in bold
    });
    function measure() { places.forEach(function (q) { if (q.t) q.w = Math.max.apply(null, Array.from(q.t.children).map(function (c) { return c.getComputedTextLength(); })) + 1; });
      labels.forEach(function (l) { l.w = Math.max.apply(null, Array.from(l.t.children).map(function (c) { return c.getComputedTextLength(); })) + 3; }); }
    measure();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); if (v.k) draw(true); });
    function placeAt(c) { var b = null, d = 30; places.forEach(function (q) { if (q.p.kinds[0] === 'skepp' || q.p.kinds[0] === 'kyrka' || q.p.ev !== undefined) return; var e = Math.hypot(q.p.at[0] - c[0], q.p.at[1] - c[1]); if (e < d) { d = e; b = q; } }); return b; }
    legs.forEach(function (l) { l.qa = l.from && placeAt(l.c[0]); l.qb = l.to && placeAt(l.c[l.c.length - 1]); });
    // a plain route dot right beside a symbol gives way to it
    marks.forEach(function (m) {
      if (places.some(function (q) { return Math.hypot(q.p.at[0] - m.p.at[0], q.p.at[1] - m.p.at[1]) < 14; })) m.e.setAttribute('class', 'flat-dot-keyed');
    });

    var key = null, card = null;
    // a place is gone when everything that marks it is switched off in the key (New York goes with the towns)
    function gone(q) { if (key && q.p.x && key.off.inre) return true; return !!key && !q.always && q.p.kinds.length > 0 && q.p.kinds.every(function (k) { return key.off[k === 'ort' ? 'stad' : k]; }); }
    function seen(q) { return gone(q) ? 0 : Math.min(q.vis, 1); }
    // the view: k = screen pixels per map unit, (x, y) = the map point at the middle of the screen
    var v = {}, min = 1, bw, bh, last = 0, FILM = window.innerWidth >= 1000 && !matchMedia('(pointer: coarse)').matches ? 2.6 : Math.min(window.innerWidth, window.innerHeight) < 500 ? 1.4 : 2, st = { moving: false, extra: 1, late: true, west: true, regions: true, homeIn: true };      // FILM: pixels per map unit in the picture
    // the map stays on the screen; on a phone held upright it may rise a little further, clear of the bar and the key's button
    function holdY(y, hh, k) { var up = bw < 700 && bh > bw ? 65 / k : 0; return Math.min(Math.max(y, Math.min(hh, H / 2)), Math.max(H - hh, H / 2) + up); }
    function fit() { v = { k: min, x: W / 2, y: H / 2 }; }
    function size() {
      var whole = !v.k || v.k <= min * 1.001;
      bw = host.clientWidth; bh = host.clientHeight; min = Math.min(bw / W, bh / H);
      places.forEach(function (q) { if (q.always) q.p.side = bw < 700 ? 'bl' : 'r'; });      // on a phone Jerusalem's name would run off the edge
      if (whole) fit();
      if (st.frame && !st.moving && st.at !== 2 && st.at > 0 && st.at < 9 && !st.touched) v = st.frame(st.at);
      draw(true);
    }
    function phone() { return Math.min(bw, bh) < 500 || bw < 600; }
    function draw(force) {
      v.k = Math.min(Math.max(v.k, min), Math.max(min * 12, 6));
      var hw = bw / 2 / v.k, hh = bh / 2 / v.k;
      v.x = hw * 2 >= W ? W / 2 : Math.min(Math.max(v.x, hw), W - hw);
      v.y = holdY(v.y, hh, v.k);
      var box = [v.x - hw, v.y - hh, hw * 2, hh * 2].join(' ');
      over.setAttribute('viewBox', box);
      if (!st.moving) svg.setAttribute('viewBox', box);
      else film.style.transform = 'translate(' + (bw / 2 - v.x * v.k) + 'px,' + (bh / 2 - v.y * v.k) + 'px) scale(' + v.k / FILM + ')';
      if (!force && Math.abs(v.k / last - 1) < 0.01) return;     // panning: nothing changes size
      last = v.k;
      var top = Math.max(min * 12, 6), t = Math.log(v.k / min) / Math.log(top / min);      // 0 = the whole map, 1 = closest
      if (title) {                                               // the big title belongs to the whole view
        var clear = 1 - ramp(t, 0.015, 0.07); title.style.opacity = clear; title.style.pointerEvents = clear > 0.5 ? '' : 'none';
        if (!clear) qrOpen(false);
      }
      var ph = phone(), grow = ph ? 0 : ramp(t, GROW_AT, GROWN_AT);
      var S = ph ? 0.6 : (1 + 0.5 * ramp(t, 0.05, NAMES_AT)) * (1 + grow), N = ph ? 1.08 + 0.12 * ramp(t, 0.24, 0.36) : 2 * (1 + grow);       // symbols and dots; names
      var u = 1 / v.k, lw = ph ? 0.62 : 1 + (S - 1) * 0.5, gap = (places.length ? 10 : GAP) * S * u, len = 13 * lw * u, half = 4.6 * lw * u, LEN = len, HALF = half;
      layout.pad = ph ? 1.5 : 0;
      places.forEach(function (q) {
        q.hush = ph && !q.always && t < FAR[step(q)]; q.tiny = ph && !q.always && t < 0.1 && step(q) === 2 && ['skepp', 'bosattning'].indexOf(q.p.kinds[0]) < 0;
        q.e.style.display = q.tiny ? 'none' : '';
        q.fit = ph && PHONE[q.p.kinds[0] || 'ort'] || 1;
        var crown = q.fit === 1 && q.p.kinds[1] === 'kunglig' && q.e.querySelector('.k-kunglig');      // a crown beside a symbol that keeps its size
        if (crown) Array.from(crown.children).forEach(function (e) { e.style.transform = ph ? 'scale(' + PHONE.kunglig + ')' : ''; });
      });
      legs.forEach(function (l) {
        len = LEN * (l.m.head || 1); half = HALF * (l.m.head || 1);
        var g0 = l.from ? gap * (l.qa ? seen(l.qa) : 1) : 0, g1 = l.to ? gap * (l.qb ? seen(l.qb) : 1) : 0;      // no gap until the place is there
        var c = trim(l.c, g0, g1), part = false;
        if (l.m.R !== undefined) {                               // the stages: only the first R units of the route are out yet
          var out = l.m.R - l.off - g0, all_ = c ? len_(c) : 0;
          if (out < all_ || l.m.R <= l.off) { part = true; c = c && out > 0 ? cut(c.slice().reverse(), all_ - out) : null; if (c) c.reverse(); }
        }
        var tip = c && c[c.length - 1];
        if (l.h && part && (!c || !cut(c.slice().reverse(), len))) { l.h.setAttribute('d', ''); }
        else if (l.h) {
          if (!c || !cut(c.slice().reverse(), len)) { c = l.c; tip = c[c.length - 1]; }      // too short to show both gaps: the head alone
          var body = c && cut(c.slice().reverse(), len), d = '';
          if (body) {                                            // the head points along the last stretch of the line
            var b = body[0], dx = (tip[0] - b[0]), dy = (tip[1] - b[1]), n = Math.hypot(dx, dy) || 1, x = -dy / n * half, y = dx / n * half;
            d = 'M' + tip[0].toFixed(2) + ' ' + tip[1].toFixed(2) + 'L' + (b[0] + x).toFixed(2) + ' ' + (b[1] + y).toFixed(2) +
              'L' + (b[0] + dx * 0.16).toFixed(2) + ' ' + (b[1] + dy * 0.16).toFixed(2) + 'L' + (b[0] - x).toFixed(2) + ' ' + (b[1] - y).toFixed(2) + 'Z';
            c = cut(c.slice().reverse(), len * 0.8).reverse();
          }
          l.h.setAttribute('d', d);
        }
        l.e.setAttribute('d', c ? 'M' + c.map(function (p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('L') : '');
        if (l.dash) l.e.style.strokeDasharray = 6.5 * lw + ' ' + 4 * lw;
      });
      if (!st.moving) svg.style.setProperty('--flat-line', (ph && v.k < 0.35 ? 0.35 : 1) * (1 + 0.6 * grow));
      marks.forEach(function (m) {
        var r = 2.625 * S * u;
        if (m.sq) { r *= 1.15; m.e.setAttribute('x', m.p.at[0] - r); m.e.setAttribute('y', m.p.at[1] - r); m.e.setAttribute('width', 2 * r); m.e.setAttribute('height', 2 * r); }
        else m.e.setAttribute('r', r);
      });
      var near_ = ph ? ramp(t, 0.24, 0.3) : ramp(t, 0.07, 0.13);      // battles and the towns that go with them wait for a closer view
      places.forEach(function (q) { q.evs = q.p.ev ? near_ : 1; });
      places.forEach(function (q) { q.e.setAttribute('transform', 'translate(' + q.p.at + ') scale(' + u + ')'); q.e.style.opacity = Math.min(1, q.vis * 2.5) * q.evs; q.z.setAttribute('transform', 'scale(' + S * (q.fit || 1) * pop(q.vis) + ')'); if (q.g) q.g.setAttribute('transform', 'translate(' + q.p.at + ') scale(' + u + ')'); });
      places.forEach(function (q) { q.gone = gone(q) || q.evs < 0.5; });
      card = null;
      if (key && key.open() && v.k <= min * 1.02) {              // the open key, in the names' own measure: in the whole view they keep clear of it
        var hr = host.getBoundingClientRect(), ox = v.x * v.k - hr.left - bw / 2, oy = v.y * v.k - hr.top - bh / 2;
        card = [key.rect(), host.querySelector('.flat-stage')].map(function (b) { if (b && b.getBoundingClientRect) b = b.getBoundingClientRect(); return b && [b.left + ox - 6, b.top + oy - 6, b.right + ox + 20, b.bottom + oy + 40]; }).filter(Boolean);
      }
      var shown = ph || t >= NAMES_AT - 0.001, sig = bw + 'x' + bh + (card ? 'k' : '') + (key ? Object.keys(key.off).join() : '');
      if (st.all && !shown) {                       // every name in the whole view: the largest size at which all have room
        if (st.fitFor !== sig) { st.fitFor = sig; var least = key && !(key.off.kyrka) ? 0.95 : 0.75; for (st.fitN = 2; st.fitN > least && layout(places, min, 1, st.fitN, false, card); st.fitN -= 0.1); }
        N = st.fitN + (2 - st.fitN) * ramp(t, 0, NAMES_AT);
      }
      layout(places, v.k, S, N, shown, card);
      layLabels(v.k, t, S, N, lw, card);
      if (trade) { trade.style.strokeWidth = 1.7 * lw + 'px'; trade.style.strokeDasharray = 4 * lw + ' ' + 3.2 * lw; trade.style.opacity = st.extra; }
      legs.forEach(function (l) { l.e.style.strokeWidth = l.e.getAttribute('stroke-width') * lw + 'px'; });
      // plain scale line, on the map itself: ticks above at 0, 250 and 500 km, one below at 250 miles
      var km = 1 / spec.kmPerUnit, L = 500 * km, x = 40, y = 712, t = 7 * u;
      scale.setAttribute('d', 'M' + x + ' ' + y + 'h' + L + 'M' + x + ' ' + y + 'v' + -t + 'M' + (x + L / 2) + ' ' + y + 'v' + -t * 0.7 + 'M' + (x + L) + ' ' + y + 'v' + -t + 'M' + (x + 402.336 * km) + ' ' + y + 'v' + t * 0.7);
    }
    function zoomAt(px, py, f) {
      var b = host.getBoundingClientRect(), dx = px - b.left - bw / 2, dy = py - b.top - bh / 2, k = v.k;
      v.k = Math.min(Math.max(k * f, min), Math.max(min * 12, 6));
      v.x += dx / k - dx / v.k; v.y += dy / k - dy / v.k;
      draw();
    }
    host.addEventListener('wheel', function (e) { e.preventDefault(); if (st.cam) st.cam = null; st.touched = true; zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018) * (e.ctrlKey ? 4 : 1))); }, { passive: false });
    host.addEventListener('dblclick', function (e) { if (e.target.closest('button') || st.moving) return; fit(); draw(true); });
    var pts = new Map();
    host.addEventListener('pointerdown', function (e) { if (e.target.closest('button, a')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); host.setPointerCapture(e.pointerId); });
    host.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      var o = Array.from(pts.values()), was = pts.get(e.pointerId);
      if (st.cam) st.cam = null; st.touched = true;
      if (o.length === 1) { v.x -= (e.clientX - was[0]) / v.k; v.y -= (e.clientY - was[1]) / v.k; pts.set(e.pointerId, [e.clientX, e.clientY]); draw(); return; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      var n = Array.from(pts.values());
      var d0 = Math.hypot(o[0][0] - o[1][0], o[0][1] - o[1][1]), d1 = Math.hypot(n[0][0] - n[1][0], n[0][1] - n[1][1]);
      var m0 = [(o[0][0] + o[1][0]) / 2, (o[0][1] + o[1][1]) / 2], m1 = [(n[0][0] + n[1][0]) / 2, (n[0][1] + n[1][1]) / 2];
      v.x -= (m1[0] - m0[0]) / v.k; v.y -= (m1[1] - m0[1]) / v.k;
      if (d0 > 0) zoomAt(m1[0], m1[1], d1 / d0);
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { host.addEventListener(t, function (e) { if (pts.delete(e.pointerId) && !pts.size && !st.moving) draw(true); }); });      // the seas' names look again for room on the screen
    if (window.ResizeObserver) new ResizeObserver(size).observe(host); else window.addEventListener('resize', size);
    if (!spec.fills) key = keyCard(spec, host, function () { places.forEach(function (q) { q.side = null; }); draw(true); if (st.remake) st.remake(); });
    size();
    if (spec.stages) stages();

    /* The stages (spec.stages): forward and back in time. 0 = a blank map (but for Jerusalem), 1 = the homeland, 2 = the routes growing out
       of it, with the cities they reach, 3 = the raided land and the Viking centres, 4 = the land settled in Europe,
       5 = Iceland, Greenland and America, 6 to 8 = the same map seen closer (spec.views), 9 = everything, with every name, free to explore: here the layer buttons work. One clock, T, says how far the story has come, so that going back simply runs it the other way. */
    /* A map with spec.fills (red-streams) has its own sort of stages, all in the whole view: 0 = the blank map, then one more area turning red at
       each step, in `s` seconds. How the red comes: from the point `o` outward like ink, or how = 'touch' (as the streams, spec.moves, pass by;
       they go out in this stage, each from second at[0] to at[1]), 'widen' (from the streams out to the edge) or 'spread' (from the area before). */
    function stages() {
      var F = spec.fills, NAMES = ['Hela kartan', 'Vikingarnas hemland', 'Färderna', 'Plundring och beskattning', 'Kolonisering i Europa', 'Kolonisering i väster'].concat((spec.views || []).map(function (w) { return w.n; }), 'Vikingarnas värld'), INK0 = 1.2, INK1 = 4.0, END1 = 5.2, OUT0 = END1 + 0.4, OUT1 = OUT0 + 12, END2 = OUT1 + 0.8,
        RAID0 = END2 + 0.2, RAID1 = RAID0 + 4, END3 = RAID1 + 0.9, COL0 = END3 + 1.1, COL1 = COL0 + 3.2, END4 = COL1 + 0.9,
        WEST0 = END4 + 1.8, WEST1 = WEST0 + 3.4, END5 = WEST1 + 0.9;
      var ENDS = [0, END1, END2, END3, END4, END5, END5 + 0.2, END5 + 0.4, END5 + 0.6, END5 + 1], LAST = 9, T = 0, goal = 0, raf = 0, clock = 0;
      var sayNames = function () { NAMES = lang === 'en' && EN ? EN.names : ['Hela kartan'].concat(F.map(function (f) { return f.n; })); };
      if (F) { sayNames(); ENDS = [0]; F.forEach(function (f, i) { ENDS.push(ENDS[i] + f.s); }); LAST = F.length; }
      st.at = 0;
      var bar = document.createElement('div'); bar.className = 'flat-stage';
      bar.innerHTML = '<button type="button" aria-label="Back">&#8249;</button><span><b></b><i></i></span><button type="button" aria-label="Forward">&#8250;</button>';
      host.appendChild(bar);
      var btn = bar.querySelectorAll('button'), name = bar.querySelector('b'), dotsEl = bar.querySelector('i');
      function tell() {
        name.textContent = NAMES[goal]; btn[0].disabled = goal === 0; btn[1].disabled = goal === LAST;
        dotsEl.innerHTML = NAMES.map(function (n, i) { return '<button type="button" data-i="' + i + '" title="' + n + '" aria-label="' + n + '"' + (i === goal ? ' class="on" aria-current="step"' : '') + '></button>'; }).join('');
      }
      tell();
      if (F) relabel.push(function () { sayNames(); tell(); });

      // where the homeland is, and the frame that gives it 60% of the screen
      var hp = svg.querySelector('.flat-area-' + (F ? F[0].id : 'homeland')).getBBox(), hb = { x: hp.x / 10, y: hp.y / 10, w: hp.width / 10, h: hp.height / 10 };
      // and at stage 3 the raided land as large as the screen allows
      st.frame = function (at) {
        if (F) return whole();
        if (at === 3) { var b = INKS[1].b; return { k: Math.max(min, 0.99 * Math.min(bh / b.h, bw / b.w)), x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
        // the settled land in Europe, below Iceland; then from Iceland across to New York
        if (at > 5) { var w = spec.views[at - 6], k = Math.max(min, Math.min(bh / w.h, bw / w.w)); return { k: k, x: w.at[0], y: w.at[1] + (bw < 700 && bh > bw ? 65 / k : 0) }; }      // on a phone clear of the bar and the key's button
        if (at === 4) return { k: Math.max(min, Math.min(bh / 500, bw / 660)), x: 1232, y: 600 };
        if (at === 5) return { k: Math.max(min, Math.min(bh / 640, bw / 1000)), x: 500, y: 408 };
        return { k: Math.max(min, 0.6 * Math.min(bh / hb.h, bw / hb.w)), x: hb.x + hb.w / 2, y: hb.y + hb.h / 2 };
      };
      var hx = hb.x + hb.w / 2, hy = hb.y + hb.h / 2;
      function whole() { return { k: min, x: W / 2, y: H / 2 }; }

      // the picture of the map: plain, and one piece for each coloured layer, let in like ink over the one before
      function boxOf(id, pad) { var b = svg.querySelector('.flat-area-' + id); var d = b.style.display; b.style.display = 'inline'; var r = b.getBBox(); b.style.display = d;
        return { x: Math.floor(r.x / 10 - pad), y: Math.floor(r.y / 10 - pad), w: Math.ceil(r.width / 10 + 2 * pad), h: Math.ceil(r.height / 10 + 2 * pad) }; }
      var INKS = [
        { id: 'homeland', show: ['homeland'], res: 1, soft: 0.05, from: INK0, to: INK1 },
        { id: 'before', show: ['before', 'homeland'], res: 0.5, soft: 0.04, from: RAID0, to: RAID1 },
        { id: 'colony', show: ['raid', 'colony', 'homeland'], res: 0.5, soft: 0.04, from: COL0, to: COL1 },
        { id: 'colonywest', show: ['colonywest'], res: 0.7, soft: 0.05, from: WEST0, to: WEST1 }
      ];
      if (F) INKS = F.map(function (f, i) { return { id: f.id, show: F.slice(0, i + 1).map(function (g) { return g.id; }), res: i ? 0.5 : 0.7, soft: f.how === 'touch' ? 0.03 : 0.05, o: f.o, fill: f, from: ENDS[i] + (f.how ? 0 : 0.2), to: ENDS[i + 1] - (f.how === 'touch' ? 0 : 0.4) }; });
      INKS.forEach(function (k) { k.b = k.fill && k.fill.m ? { x: 0, y: 0, w: W, h: H } : boxOf(k.id, 8); });
      var madeFor, pic = new Image(), ready = new Promise(function (ok) { pic.onload = ok; pic.onerror = ok; });
      pic.src = spec.relief;
      function areaPath(id) { return spec.areas.filter(function (a) { return a.id === id; })[0]; }
      function paint(b, show, borders, res) {
        var c = document.createElement('canvas'); c.width = Math.round(b.w * res); c.height = Math.round(b.h * res);
        var g = c.getContext('2d'), cs = getComputedStyle(host), col = function (n) { return cs.getPropertyValue(n).trim(); };
        g.setTransform(res, 0, 0, res, -b.x * res, -b.y * res);
        var land = new Path2D(spec.land), px = 4, line = col('--dbm-water-line');
        function tenth(f) { g.save(); g.scale(0.1, 0.1); f(); g.restore(); }
        g.fillStyle = col('--dbm-water'); g.fillRect(0, 0, W, H); g.lineJoin = 'round';
        tenth(function () { g.fillStyle = col('--dbm-paper'); g.fill(land); show.forEach(function (id) { var a = areaPath(id); var shape = new Path2D(a.d); g.fillStyle = a.color; g.fill(shape);
          if (!a.stripe) return;
          g.save(); g.clip(shape); g.scale(10, 10); g.rotate(Math.PI / 4); g.fillStyle = a.stripe;
          for (var x = -Math.ceil(H / STRIPE[0]) * STRIPE[0]; x < W + H; x += STRIPE[0]) g.fillRect(x, -(W + H), STRIPE[1], 2 * (W + H));
          g.restore();
        }); });
        if (pic.naturalWidth) { g.save(); g.scale(0.1, 0.1); g.clip(land); g.scale(10, 10); g.drawImage(pic, 0, 0, W, H); g.restore(); }
        tenth(function () {
          if (borders) {
            g.strokeStyle = col('--flat-border') || '#fff'; g.lineWidth = 2.1 * px; g.stroke(new Path2D(spec.borders));
            g.save(); g.lineCap = 'round'; g.lineWidth = 3 * px; g.setLineDash([0.1, 6 * px]); g.stroke(new Path2D(spec.bordersDotted)); g.restore();
          }
          g.strokeStyle = line; g.lineWidth = 1.5 * px; g.stroke(new Path2D(spec.rivers));
          var lakes = new Path2D(spec.lakes); g.fillStyle = col('--dbm-water'); g.fill(lakes); g.lineWidth = px; g.stroke(lakes);
          g.lineWidth = 1.5 * px; g.stroke(land);
        });
        if (spec.inset) { g.beginPath(); spec.inset.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.closePath(); g.strokeStyle = col('--flat-inset') || '#fff'; g.lineWidth = 0.34 * px; g.stroke(); }
        return c;
      }
      var grid = {}, rnd = function (x, y) { var k = x + '_' + y; if (!(k in grid)) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; grid[k] = n - Math.floor(n); } return grid[k]; };
      function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b; }
      // when the ink reaches each point of a layer, 0 to 1: outward from the middle of the homeland, with an uneven edge
      function when(k) {
        var mw = k.mw = Math.ceil(k.b.w * k.res), mh = k.mh = Math.ceil(k.b.h * k.res), f = k.field = new Float32Array(mw * mh), n = 0;
        k.mask = document.createElement('canvas'); k.mask.width = mw; k.mask.height = mh;
        var g = k.mask.getContext('2d'); g.setTransform(k.res / 10, 0, 0, k.res / 10, -k.b.x * k.res, -k.b.y * k.res); g.fill(new Path2D(areaPath(k.id).d));
        var inside = g.getImageData(0, 0, mw, mh).data, lo = 1e9, hi = 0, home = k.id === 'homeland', ox = k.o ? k.o[0] : hx, oy = k.o ? k.o[1] : hy, sx = home ? 1 / 0.75 : 1, sc = home ? 1 : 1.6;
        for (var j = 0; j < mh; j++) for (var i = 0; i < mw; i++, n++) {
          var x = k.b.x + i / k.res, y = k.b.y + j / k.res;
          f[n] = Math.hypot((x - ox) * sx, y - oy) + sc * (95 * (noise(x / 46, y / 46) - 0.5) + 45 * (noise(x / 17, y / 17) - 0.5) + 18 * (noise(x / 6, y / 6) - 0.5));
          if (inside[n * 4 + 3] > 100) { if (f[n] < lo) lo = f[n]; if (f[n] > hi) hi = f[n]; }
        }
        for (n = 0; n < f.length; n++) f[n] = (f[n] - lo) / (hi - lo);
        k.lo = lo; k.hi = hi;
      }
      // the same for the streams' areas (F): how far each point is from a shape, in steps of the grid
      function far(mw, mh, on) {
        var d = new Float32Array(mw * mh), i, j, n = 0, r2 = Math.SQRT2;
        for (; n < d.length; n++) d[n] = on[n * 4 + 3] > 100 ? 0 : 1e6;
        for (n = 0, j = 0; j < mh; j++) for (i = 0; i < mw; i++, n++) {
          if (i) d[n] = Math.min(d[n], d[n - 1] + 1);
          if (j) { d[n] = Math.min(d[n], d[n - mw] + 1); if (i) d[n] = Math.min(d[n], d[n - mw - 1] + r2); if (i < mw - 1) d[n] = Math.min(d[n], d[n - mw + 1] + r2); }
        }
        for (n = d.length - 1, j = mh - 1; j >= 0; j--) for (i = mw - 1; i >= 0; i--, n--) {
          if (i < mw - 1) d[n] = Math.min(d[n], d[n + 1] + 1);
          if (j < mh - 1) { d[n] = Math.min(d[n], d[n + mw] + 1); if (i) d[n] = Math.min(d[n], d[n + mw - 1] + r2); if (i < mw - 1) d[n] = Math.min(d[n], d[n + mw + 1] + r2); }
        }
        return d;
      }
      function whenStream(k) {
        var mw = k.mw = Math.ceil(k.b.w * k.res), mh = k.mh = Math.ceil(k.b.h * k.res), f = k.field = new Float32Array(mw * mh), how = k.fill.how, n = 0, i, j;
        k.mask = document.createElement('canvas'); k.mask.width = mw; k.mask.height = mh;
        function shape(draw) { var c = document.createElement('canvas'); c.width = mw; c.height = mh; var g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(k.res, 0, 0, k.res, -k.b.x * k.res, -k.b.y * k.res); draw(g); return g.getImageData(0, 0, mw, mh).data; }
        function area(d, out) { return shape(function (g) { g.scale(0.1, 0.1); if (out) { g.fillRect(0, 0, W * 10, H * 10); g.globalCompositeOperation = 'destination-out'; } g.fill(new Path2D(d)); if (out === 0) { g.lineWidth = 60; g.stroke(new Path2D(d)); } }); }
        if (how === 'touch') {                                   // the moment the nearest stretch of a stream has come by, and then at 55 units a second
          var pts = [], on = area(areaPath(k.id).d, 0), s = k.fill.s;
          spec.moves.forEach(function (m) { var L = len_(m.line), at = 0; m.line.forEach(function (p, q) { if (q) at += Math.hypot(p[0] - m.line[q - 1][0], p[1] - m.line[q - 1][1]); pts.push([p[0], p[1], m.at[0] + (m.at[1] - m.at[0]) * at / L]); }); });
          for (j = 0; j < mh; j++) for (i = 0; i < mw; i++, n++) {
            f[n] = 2; if (!on[n * 4 + 3]) continue;
            var x = k.b.x + i / k.res, y = k.b.y + j / k.res, best = 1e9, t = 0;
            for (var q = 0; q < pts.length; q++) { var d = (pts[q][0] - x) * (pts[q][0] - x) + (pts[q][1] - y) * (pts[q][1] - y); if (d < best) { best = d; t = pts[q][2]; } }
            f[n] = Math.min((t + Math.sqrt(best) / 55 + 0.5 * (noise(x / 17, y / 17) - 0.5)) / s, 0.98);
          }
          return;
        }
        var a, b, hi = 0;
        if (how === 'widen') {
          a = far(mw, mh, shape(function (g) { g.lineWidth = 3; spec.moves.forEach(function (m) { g.beginPath(); m.line.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.stroke(); }); }));
          b = far(mw, mh, area(k.fill.m, true));
        } else {
          a = far(mw, mh, area(F[F.indexOf(k.fill) - 1].m)); b = area(k.fill.m);
          for (n = 0; n < f.length; n++) if (b[n * 4 + 3] > 100 && a[n] > hi) hi = a[n];
        }
        for (n = 0, j = 0; j < mh; j++) for (i = 0; i < mw; i++, n++) {
          var w = 0.1 * (noise(i / 23, j / 23) - 0.5) + 0.05 * (noise(i / 8, j / 8) - 0.5);
          f[n] = how === 'widen' ? (b[n] ? Math.min(Math.max(a[n] / (a[n] + b[n]) + w, 0), 1) : 1) : Math.min(Math.max(a[n] / hi + w * Math.min(a[n] / 20, 1), 0), 1);
        }
      }
      function make() {
        var cl = document.body.classList, borders = !cl.contains('no-borders'), no = ['homeland', 'raid', 'colony'].filter(function (a) { return cl.contains('no-' + a); });
        var stamp = borders + no.join() + getComputedStyle(host).getPropertyValue('--dbm-paper') + (F ? Math.round(min * 8) : '');
        if (madeFor === stamp) return;
        madeFor = stamp; film.innerHTML = '';
        film.appendChild(paint({ x: 0, y: 0, w: W, h: H }, [], borders, FILM));
        INKS.forEach(function (k) {
          var res = F ? Math.min(FILM, Math.max(1, min * (window.devicePixelRatio || 1) * 1.3)) : k.id !== 'before' ? FILM : Math.min(FILM, Math.max(0.9, st.frame(3).k * (window.devicePixelRatio || 1)));      // the raided land is never seen closer than this
          var show = k.show.map(function (a) { return a === 'raid' && no.indexOf('colony') >= 0 ? 'before' : a; })       // settled land switched off: the raided land closes over it
            .filter(function (a) { return no.indexOf(a === 'before' ? 'raid' : a === 'colonywest' ? 'colony' : a) < 0; });
          k.full = paint(k.b, show, borders, res); k.at = -1;
          k.c = document.createElement('canvas'); k.c.width = k.full.width; k.c.height = k.full.height;
          k.c.style.left = k.b.x * FILM + 'px'; k.c.style.top = k.b.y * FILM + 'px'; k.c.style.width = k.b.w * FILM + 'px'; k.c.style.height = k.b.h * FILM + 'px'; film.appendChild(k.c);
          if (!k.field) (k.fill && k.fill.how ? whenStream : when)(k);
        });
      }
      function soak(k, p) {                                      // p: 0 = no ink, 1 = the whole layer
        if (p === k.at || !k.c) return;
        k.at = p; k.c.style.display = p > 0 ? '' : 'none';
        if (p <= 0) return;
        var g = k.c.getContext('2d');
        g.globalCompositeOperation = 'copy';
        if (p >= 1) { g.drawImage(k.full, 0, 0); return; }
        var m = k.mask.getContext('2d'), im = m.createImageData(k.mw, k.mh), q = p * (1 + k.soft), f = k.field;
        for (var n = 0; n < f.length; n++) { var a = (q - f[n]) / k.soft; im.data[n * 4 + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255; }
        m.putImageData(im, 0, 0);
        g.imageSmoothingQuality = 'high'; g.drawImage(k.mask, 0, 0, k.c.width, k.c.height);
        g.globalCompositeOperation = 'source-in'; g.drawImage(k.full, 0, 0);
      }

      function set() {                                           // everything the clock decides
        var free = !F && T >= ENDS[LAST] && !st.moving, reach = Math.min(Math.max((T - OUT0) / (OUT1 - OUT0), 0), 1) * spec.stages.reach * 1.001;
        host.dataset.stage = st.moving ? 0 : Math.min(st.at, 5);      // from 5 on every layer is there
        if (F) F.forEach(function (f, i) { svg.querySelector('.flat-area-' + f.id).style.display = !st.moving && st.at > i ? 'inline' : 'none'; });
        svg.style.visibility = st.moving ? 'hidden' : '';        // only its picture is up to date while the camera moves
        film.style.opacity = st.moving ? 1 : 0;
        document.body.classList.toggle('staging', !free);
        host.classList.toggle('staged', !free);
        if (st.moving) INKS.forEach(function (k) { soak(k, Math.min(Math.max((T - k.from) / (k.to - k.from), 0), 1)); });
        if (F) {
          var S2 = ENDS[1], w3 = LAST > 2 ? ramp(T, ENDS[2] + 0.45 * F[2].s, ENDS[3] - 0.3) : 0, w4 = LAST > 3 ? ramp(T, ENDS[3] + 0.6 * F[3].s, ENDS[4] - 0.3) : 0;
          spec.moves.forEach(function (m) { var x = (T - S2 - m.at[0]) / (m.at[1] - m.at[0]); m.L = m.L || len_(m.line); m.R = x <= 0 ? -1 : x >= 1 ? undefined : x * m.L; });
          // once the land around it is red, a stream shows only over the water
          wet.forEach(function (g, i) { g.style.display = (i ? w4 > 0 : w3 > 0 && w4 < 1) ? '' : 'none'; g.style.opacity = i ? 1 : 1 - w4; });
          flow.style.opacity = 1 - w3; flow.style.display = w3 < 1 ? '' : 'none';
        } else spec.moves.forEach(function (m) { m.R = free ? undefined : T >= OUT1 ? undefined : T <= OUT0 ? -1 : reach - m.t; });
        places.forEach(function (q) {
          if (q.always) return;
          var d = Math.hypot(q.p.at[0] - hx, q.p.at[1] - hy), ring = function (k) { return k.hi === undefined ? 1 : Math.min(Math.max((d - k.lo) / (k.hi - k.lo), 0), 1); };
          var from = q.group === 1 ? Math.min(INK0 + 1.1 + 2.56 * Math.hypot((q.p.at[0] - hx) / hb.w, (q.p.at[1] - hy) / hb.h), END1 - 0.5)
            : q.group === 2 ? Math.min(OUT0 + (OUT1 - OUT0) * q.p.t / spec.stages.reach, OUT1)
            : q.group === 3 ? RAID0 + 0.3 + (RAID1 - RAID0) * ring(INKS[1]) : q.group === 4 ? COL0 + 0.3 + (COL1 - COL0) * ring(INKS[2]) : WEST0 + 0.3 + (WEST1 - WEST0) * ring(INKS[3]);
          q.vis = free ? 1 : Math.min(Math.max((T - from) / 0.45, 0), 1);
          q.due = free || T > [0, 0, OUT0, RAID0, COL0, WEST0][q.group];
          q.force = !phone() && (free || q.group >= 4);                      // the settlements' names show in the whole view too
        });
        st.all = free;
        // when the quieter names come in: the homeland's with it, the rest from the raids on, the western lands before the west is settled
        st.staged = !free; st.extra = free ? 1 : ramp(T, OUT1 - 2, OUT1); st.late = st.extra > 0.5; st.homeIn = free || T > INK1; st.regions = free || T > RAID0; st.west = free || T > END4 + 0.5;
        if (homeName) homeName.setAttribute('opacity', ramp(T, INK1 - 0.9, INK1 + 0.5) * (1 - ramp(T, END1 + 0.05, OUT0 + 0.5)));
        marks.forEach(function (m) { m.e.style.display = free ? '' : 'none'; });
      }
      function rest() {                                          // the drawing itself takes over from its picture again
        st.moving = false; st.at = goal; raf = 0;
        set(); draw(true);
      }
      function tick(now) {
        var dt = Math.min((now - clock) / 1000, 0.06); clock = now;
        var end = ENDS[goal], cam = st.cam;
        if (T !== end) {
          var step = end > T ? dt : -dt * (F ? 3 : T > END1 ? 3 : 1.8);
          T = end > T ? Math.min(end, T + step) : Math.max(end, T + step);
        }
        if (cam) {
          cam.t += dt;
          var x = Math.min(Math.max((cam.t - cam.wait) / cam.dur, 0), 1), e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
          if (cam.soft) e = x * x * (3 - 2 * x);
          var a = cam.a, b = cam.b, k = a.k * Math.pow(b.k / a.k, e), f = Math.abs(1 / a.k - 1 / b.k) < 1e-4 ? 1 - e : (1 / k - 1 / b.k) / (1 / a.k - 1 / b.k);
          v = { k: k, x: b.x + (a.x - b.x) * f, y: b.y + (a.y - b.y) * f };
          if (x >= 1) st.cam = null;
        }
        set(); draw(true);
        if (T === end && !st.cam) rest(); else raf = requestAnimationFrame(tick);
      }
      function finish() { cancelAnimationFrame(raf); T = ENDS[goal]; if (st.cam) v = Object.assign({}, st.cam.b); st.cam = null; rest(); }
      function hold(c) {                                         // where the edge of the map stops it, so that a glide ends without a jolt
        var hw = bw / 2 / c.k, hh = bh / 2 / c.k;
        c.x = hw * 2 >= W ? W / 2 : Math.min(Math.max(c.x, hw), W - hw); c.y = holdY(c.y, hh, c.k);
        return c;
      }
      // a dot: straight to that stage, finished, without playing what lies between
      function jump(i) {
        if (st.wait) return;
        if (raf) finish();
        if (i === goal && !st.touched) return;
        st.wait = true;
        ready.then(function () {
          st.wait = false; make();
          goal = i; T = ENDS[i]; tell(); st.touched = false;
          st.cam = { a: Object.assign({}, v), b: hold(i === 0 || i === 2 || i === LAST ? whole() : st.frame(i)), t: 0, wait: 0, dur: 1.3, soft: true };
          if (Math.abs(st.cam.b.k / v.k - 1) < 1e-3 && Math.hypot(st.cam.b.x - v.x, st.cam.b.y - v.y) < 1) st.cam = null;
          st.moving = true; clock = performance.now(); raf = requestAnimationFrame(tick);
        });
      }
      dotsEl.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) jump(+b.dataset.i); });
      function go(dir) {
        if (raf) { finish(); return; }      // pressed while playing: jump to the end of this stage
        var to = goal + dir;
        if (to < 0 || to > LAST || st.wait) return;
        st.wait = true;
        ready.then(function () {
          st.wait = false; make();
          goal = to; tell(); st.touched = false;
          st.cam = { a: Object.assign({}, v), b: hold(to === 0 || to === 2 || to === LAST ? whole() : st.frame(to)), t: 0, wait: to === 2 ? 1.2 : 0, dur: to === 2 ? 9.5 : dir > 0 ? (to === 1 ? 2.6 : to === 3 ? 3.6 : to === 4 ? 2.6 : 3.2) : to === 1 ? 3 : 1.8, soft: to >= 2 };
          if (F) { st.cam.wait = 0; st.cam.dur = 1.3; }
          else if (to === 2 && dir < 0) { st.cam.wait = 0; st.cam.dur = 1.6; }
          if (Math.abs(st.cam.b.k / v.k - 1) < 1e-3 && Math.hypot(st.cam.b.x - v.x, st.cam.b.y - v.y) < 1) st.cam = null;
          st.moving = true; clock = performance.now(); raf = requestAnimationFrame(tick);
        });
      }
      btn[0].addEventListener('click', function () { go(-1); }); btn[1].addEventListener('click', function () { go(1); });
      bar.addEventListener('dblclick', function (e) { e.stopPropagation(); });
      document.addEventListener('keydown', function (e) {        // the arrow keys, and the keys a presentation clicker sends
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var d = { ArrowRight: 1, PageDown: 1, ' ': 1, ArrowLeft: -1, PageUp: -1 }[e.key];
        if (/^[0-9]$/.test(e.key)) { jump(+e.key ? +e.key - 1 : LAST); return; }      // 1 to 9 and 0: straight to a stage, like the dots
        if (d) { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); go(d); }
      });
      // while presenting, the bar and the pointer go away when the mouse is still
      var still = 0;
      function wake() { host.classList.remove('still'); clearTimeout(still); still = setTimeout(function () { host.classList.add('still'); }, 2500); }
      ['pointermove', 'pointerdown', 'wheel'].forEach(function (t) { host.addEventListener(t, wake, { passive: true }); });
      set(); draw(true);                                         // open on the blank map
      var again = 0;
      st.remake = function () { clearTimeout(again); again = setTimeout(function () { if (!raf) make(); }, 250); };       // repaint the picture after a click in the key
      ready.then(function () { setTimeout(make, 600); });        // paint the picture before it is needed
    }
  }
  window.DBFlatMap = { open: open };
})();
