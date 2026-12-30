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
  function symbol(kind, g) {
    if (kind === 'centrum') { el('circle', { r: 6, 'class': 'fp-open' }, g); el('path', { d: 'M0 -4.2L4.2 0L0 4.2L-4.2 0Z', 'class': 'fp-ink' }, g); }
    else if (kind === 'handel') el('path', { d: 'M0 -6L6 0L0 6L-6 0Z', 'class': 'fp-open' }, g);
    else if (kind === 'militar') el('path', { d: 'M0 -5.6L5.6 0L0 5.6L-5.6 0Z', 'class': 'fp-ink' }, g);
    else if (kind === 'kunglig') el('path', { d: 'M0 -5.8L6 4.6H-6Z', 'class': 'fp-royal' }, g);
    else if (kind === 'stad') el('circle', { r: 4.6, 'class': 'fp-open' }, g);
    else if (kind === 'huvudstad') el('rect', { x: -4.4, y: -4.4, width: 8.8, height: 8.8, 'class': 'fp-open' }, g);
    else if (kind === 'bosattning') {
      el('path', { d: 'M-8 0H8V4.6H-8Z', 'class': 'fp-wall' }, g);
      el('path', { d: 'M-9.5 0.6Q-8.6 -3.6 -6.6 -4.4Q0 -6 6.6 -4.4Q8.6 -3.6 9.5 0.6Z', 'class': 'fp-roof' }, g);
      el('path', { d: 'M-1.4 4.6V1.4H1.4V4.6Z', 'class': 'fp-ink' }, g);
    }
  }
  // Names for showing the map on a big screen. How far in the zoom is, from 0 (whole map) to 1 (closest):
  // no names before NAMES_AT; then twice the plain size; from GROW_AT to GROWN_AT symbols and names double again.
  var NAMES_AT = 0.18, GROW_AT = 0.42, GROWN_AT = 0.75;
  function ramp(t, a, b) { t = Math.min(Math.max((t - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }
  var SIDES = ['r', 'l', 't', 'b', 'tr', 'br', 'tl', 'bl'];
  // where a name goes beside its symbol, in screen pixels from the place: s = symbol scale, n = name scale
  function spot(q, side, s, n) {
    var p = q.p, off = p.off || [0, 0], house = p.kinds[0] === 'bosattning', w = (house ? 10 : 6.5) * s, h = 6.5 * s, two = p.kinds.length > 1 ? 13.5 * s : 0;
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
  function layout(places, k, s, n, show) {
    places = places.filter(function (q) { if (q.due === false && q.t) { q.t.classList.remove('on'); q.side = null; } return q.due !== false; });
    if (!show) { places.forEach(function (q) { if (q.t) { q.t.classList.remove('on'); q.side = null; } }); return; }
    var sym = places.map(function (q) {
      var o = q.p.off || [0, 0], w = (q.p.kinds[0] === 'bosattning' ? 9.5 : 5.5) * s, two = q.p.kinds.length > 1 ? 13.5 * s : 0;
      return shift([-w - two, -5.5 * s, w, 5.5 * s], q.p.at[0] * k + o[0] * s, q.p.at[1] * k + o[1] * s);
    }), done = [];
    var rank = function (q) { return { centrum: 0, huvudstad: 0, stad: 1, handel: 1 }[q.p.kinds[0]]; };
    places.map(function (q, i) { return [q, i]; }).filter(function (e) { return e[0].t; })
      .sort(function (a, b) { var x = rank(a[0]), y = rank(b[0]); return (x === undefined ? 2 : x) - (y === undefined ? 2 : y) || a[1] - b[1]; })
      .forEach(function (e) {
        var q = e[0], i = e[1], X = q.p.at[0] * k, Y = q.p.at[1] * k, ok = null;
        [q.side, q.p.side].concat(SIDES).some(function (side) {
          if (!side) return false;
          var c = spot(q, side, s, n), b = shift(c.box, X, Y);
          if (done.some(function (d) { return hits(b, d); }) || sym.some(function (d, j) { return j !== i && hits(b, d); })) return false;
          done.push(b); q.side = side; ok = c; return true;
        });
        q.t.classList.toggle('on', !!ok && q.vis > 0.5);
        if (!ok) { q.side = null; return; }
        q.t.setAttribute('transform', 'translate(' + ok.x.toFixed(1) + ' ' + ok.y.toFixed(1) + ') scale(' + n.toFixed(3) + ')');
        q.t.setAttribute('text-anchor', ok.a);
      });
  }

  function open(spec, host) {
    var W = spec.size[0], H = spec.size[1];
    host.innerHTML = '';
    var C = spec.colors || {}, vars = { water: '--dbm-water', land: '--dbm-paper', line: '--dbm-water-line', inset: '--flat-inset' };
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
    (spec.areas || []).forEach(function (a) { el('path', { d: a.d, transform: 'scale(.1)', fill: a.color, 'class': 'flat-area flat-area-' + a.id }, all); });    // coloured areas, under the hill shading
    el('image', { href: spec.relief, width: W, height: H, preserveAspectRatio: 'none', 'clip-path': 'url(#flat-land)', 'class': 'flat-relief' }, all);
    if (spec.borders) el('path', { d: spec.borders, transform: 'scale(.1)', 'class': 'flat-border' }, all);
    if (spec.bordersDotted) el('path', { d: spec.bordersDotted, transform: 'scale(.1)', 'class': 'flat-border flat-border-dotted' }, all);
    el('path', { d: spec.rivers, transform: 'scale(.1)', 'class': 'flat-river' }, all);
    el('path', { d: spec.lakes, transform: 'scale(.1)', 'class': 'flat-lake' }, all);
    el('path', { d: spec.land, transform: 'scale(.1)', 'class': 'flat-coast' }, all);
    if (spec.inset) el('polygon', { points: spec.inset.map(function (p) { return p.join(','); }).join(' '), 'class': 'flat-inset' }, all);
    el('rect', { width: W, height: H }, el('clipPath', { id: 'flat-edge2' }, el('defs', {}, over)));      // its own: a hidden drawing's clip hides everything
    all = el('g', { 'clip-path': 'url(#flat-edge2)' }, over);
    var routes = el('g', { 'class': 'flat-routes' }, all), dots = el('g', { 'class': 'flat-dots' }, all), scale = el('path', { 'class': 'flat-scale' }, all);
    // a route breaks around every place it passes (stops); its arrowhead, if it has one, sits at the very end
    var legs = [];
    spec.moves.forEach(function (m) {
      var n = m.line.length - 1, at = [0].concat(m.stops, n).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
      for (var i = 1; i < at.length; i++) {
        var col = m.color || '#c8102e', head = m.arrow && i === at.length - 1;
        legs.push({ m: m, off: len_(m.line.slice(0, at[i - 1] + 1)), c: m.line.slice(at[i - 1], at[i] + 1), from: m.stops.indexOf(at[i - 1]) >= 0, to: m.stops.indexOf(at[i]) >= 0, dash: m.dash,
          e: el('path', { 'class': 'flat-route', stroke: col, 'stroke-width': m.bw || spec.baseWidth || 1.5, 'data-id': m.id }, routes),
          h: head ? el('path', { 'class': 'flat-arrow', fill: col }, routes) : null });
      }
    });
    var marks = (spec.named || []).map(function (p) {
      return p.dot === 'capital' ? { p: p, sq: 1, e: el('rect', {}, dots) } : { p: p, e: el('circle', { cx: p.at[0], cy: p.at[1] }, dots) };
    });

    // the places of the map key: symbols and names keep their size on screen
    var keyed = el('g', { 'class': 'flat-places' }, all);
    var places = (spec.places || []).map(function (p) {
      var g = el('g', {}, keyed), at = p.off || [0, 0], z = el('g', {}, g), s = el('g', { transform: 'translate(' + at + ')' }, z);
      p.kinds.forEach(function (k, i) { symbol(k, i ? el('g', { transform: 'translate(-13.5 0.6)' }, s) : s); });
      return { p: p, e: g, z: z, vis: 1 };
    });
    var names = el('g', { 'class': 'flat-names' }, all);       // above every symbol
    places.forEach(function (q) {
      if (!q.p.n) return;
      q.g = el('g', {}, names);
      q.t = el('text', { 'class': 'fp-name' + (q.p.kinds[0] === 'centrum' ? ' fp-major' : '') }, q.g);
      [q.p.n, q.p.n2].forEach(function (n, i) { if (n) el('tspan', i ? { x: 0, dy: 12.5 } : { x: 0 }, q.t).textContent = n; });
    });
    function measure() { places.forEach(function (q) { if (q.t) q.w = Math.max.apply(null, Array.from(q.t.children).map(function (c) { return c.getComputedTextLength(); })) + 1; }); }
    measure();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); if (v.k) draw(true); });
    // a plain route dot right beside a symbol gives way to it
    marks.forEach(function (m) {
      if (places.some(function (q) { return Math.hypot(q.p.at[0] - m.p.at[0], q.p.at[1] - m.p.at[1]) < 14; })) m.e.setAttribute('class', 'flat-dot-keyed');
    });

    // the view: k = screen pixels per map unit, (x, y) = the map point at the middle of the screen
    var v = {}, min = 1, bw, bh, last = 0, FILM = 2, st = { moving: false };      // FILM: pixels per map unit in the picture
    function fit() { v = { k: min, x: W / 2, y: H / 2 }; }
    function size() {
      var whole = !v.k || v.k <= min * 1.001;
      bw = host.clientWidth; bh = host.clientHeight; min = Math.min(bw / W, bh / H);
      if (whole) fit();
      if (st.frame && !st.moving && st.at === 1 && !st.touched) v = st.frame();
      draw(true);
    }
    function draw(force) {
      v.k = Math.min(Math.max(v.k, min), Math.max(min * 12, 6));
      var hw = bw / 2 / v.k, hh = bh / 2 / v.k;
      v.x = hw * 2 >= W ? W / 2 : Math.min(Math.max(v.x, hw), W - hw);
      v.y = hh * 2 >= H ? H / 2 : Math.min(Math.max(v.y, hh), H - hh);
      var box = [v.x - hw, v.y - hh, hw * 2, hh * 2].join(' ');
      over.setAttribute('viewBox', box);
      if (!st.moving) svg.setAttribute('viewBox', box);
      else film.style.transform = 'translate(' + (bw / 2 - v.x * v.k) + 'px,' + (bh / 2 - v.y * v.k) + 'px) scale(' + v.k / FILM + ')';
      if (!force && Math.abs(v.k / last - 1) < 0.01) return;     // panning: nothing changes size
      last = v.k;
      var top = Math.max(min * 12, 6), t = Math.log(v.k / min) / Math.log(top / min);      // 0 = the whole map, 1 = closest
      var grow = ramp(t, GROW_AT, GROWN_AT), phone = bw < 700 ? 0.6 : 1;
      var S = (1 + 0.5 * ramp(t, 0.05, NAMES_AT)) * (1 + grow), N = 2 * (1 + grow) * phone;       // symbols and dots; names
      var u = 1 / v.k, small = bw < 700 && v.k < 0.35 ? 0.6 : 1;    // on a phone the whole map is tiny: lighter marks until it is zoomed
      var lw = small * (1 + (S - 1) * 0.5), gap = (places.length ? 10 : GAP) * small * S * u, len = 11 * lw * u, half = 3.7 * lw * u;
      legs.forEach(function (l) {
        var g1 = l.to ? gap : 0, c = trim(l.c, l.from ? gap : 0, g1), part = false;
        if (l.m.R !== undefined) {                               // the stages: only the first R units of the route are out yet
          var out = l.m.R - l.off - (l.from ? gap : 0), all_ = c ? len_(c) : 0;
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
      if (!st.moving) svg.style.setProperty('--flat-line', (small < 1 ? 0.35 : 1) * (1 + 0.6 * grow));
      marks.forEach(function (m) {
        var r = 2.625 * small * S * u;
        if (m.sq) { r *= 1.15; m.e.setAttribute('x', m.p.at[0] - r); m.e.setAttribute('y', m.p.at[1] - r); m.e.setAttribute('width', 2 * r); m.e.setAttribute('height', 2 * r); }
        else m.e.setAttribute('r', r);
      });
      places.forEach(function (q) { q.e.setAttribute('transform', 'translate(' + q.p.at + ') scale(' + u + ')'); q.e.style.opacity = Math.min(1, q.vis * 2.5); q.z.setAttribute('transform', 'scale(' + S * pop(q.vis) * (small < 1 ? 0.5 : phone < 1 ? 0.8 : 1) + ')'); if (q.g) q.g.setAttribute('transform', 'translate(' + q.p.at + ') scale(' + u + ')'); });
      layout(places, v.k, S * (phone < 1 ? 0.8 : 1), N, t >= NAMES_AT - 0.001);
      legs.forEach(function (l) { l.e.style.strokeWidth = l.e.getAttribute('stroke-width') * lw + 'px'; });
      // plain scale line, on the map itself: ticks above at 0, 250 and 500 km, one below at 250 miles
      var km = 1 / spec.kmPerUnit, L = 500 * km, x = 40, y = H - 40, t = 7 * u;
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
    host.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); host.setPointerCapture(e.pointerId); });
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
    ['pointerup', 'pointercancel'].forEach(function (t) { host.addEventListener(t, function (e) { pts.delete(e.pointerId); }); });
    if (window.ResizeObserver) new ResizeObserver(size).observe(host); else window.addEventListener('resize', size);
    size();
    if (spec.stages) stages();

    /* The stages (spec.stages): forward and back in time. 0 = the whole map as it is, 1 = the homeland, 2 = the routes growing out
       of it. One clock, T, says how far the story has come, so that going back simply runs it the other way. */
    function stages() {
      var NAMES = ['Hela kartan', 'Vikingarnas hemland', 'Färderna'], FADE = 0.7, INK0 = 1.2, INK1 = 4.0, END1 = 5.2, OUT0 = END1 + 0.4, OUT1 = OUT0 + 12, END2 = OUT1 + 0.8;
      var ENDS = [-FADE, END1, END2], T = -FADE, goal = 0, raf = 0, clock = 0, kept = [];
      st.at = 0;
      var bar = document.createElement('div'); bar.className = 'flat-stage';
      bar.innerHTML = '<button type="button" aria-label="Back">&#8249;</button><span><b></b><i></i></span><button type="button" aria-label="Forward">&#8250;</button>';
      host.appendChild(bar);
      var btn = bar.querySelectorAll('button'), name = bar.querySelector('b'), dotsEl = bar.querySelector('i');
      function tell() {
        name.textContent = NAMES[goal]; btn[0].disabled = goal === 0; btn[1].disabled = goal === 2;
        dotsEl.innerHTML = NAMES.map(function (_, i) { return '<u' + (i === goal ? ' class="on"' : '') + '></u>'; }).join('');
      }
      tell();

      // where the homeland is, and the frame that gives it 60% of the screen
      var hp = svg.querySelector('.flat-area-homeland').getBBox(), hb = { x: hp.x / 10, y: hp.y / 10, w: hp.width / 10, h: hp.height / 10 };
      st.frame = function () { return { k: Math.max(min, 0.6 * Math.min(bh / hb.h, bw / hb.w)), x: hb.x + hb.w / 2, y: hb.y + hb.h / 2 }; };
      function whole() { return { k: min, x: W / 2, y: H / 2 }; }

      // the picture of the map: without the coloured areas, and a piece with the homeland coloured, let in like ink
      var sheet, ink, inked, mask, field, madeFor, pic = new Image(), ready = new Promise(function (ok) { pic.onload = ok; pic.onerror = ok; });
      pic.src = spec.relief;
      function paint(x0, y0, w, h, home, borders) {
        var c = document.createElement('canvas'); c.width = Math.round(w * FILM); c.height = Math.round(h * FILM);
        var g = c.getContext('2d'), cs = getComputedStyle(host), col = function (n) { return cs.getPropertyValue(n).trim(); };
        g.setTransform(FILM, 0, 0, FILM, -x0 * FILM, -y0 * FILM);
        var land = new Path2D(spec.land), px = 10 / FILM, line = col('--dbm-water-line');
        function tenth(f) { g.save(); g.scale(0.1, 0.1); f(); g.restore(); }
        g.fillStyle = col('--dbm-water'); g.fillRect(0, 0, W, H); g.lineJoin = 'round';
        tenth(function () { g.fillStyle = col('--dbm-paper'); g.fill(land); if (home) { var a = spec.areas.filter(function (a) { return a.id === 'homeland'; })[0]; g.fillStyle = a.color; g.fill(new Path2D(a.d)); } });
        if (pic.naturalWidth) { g.save(); g.scale(0.1, 0.1); g.clip(land); g.scale(10, 10); g.drawImage(pic, 0, 0, W, H); g.restore(); }
        tenth(function () {
          if (borders) {
            g.strokeStyle = '#fff'; g.lineWidth = 2.1 * px; g.stroke(new Path2D(spec.borders));
            g.save(); g.lineCap = 'round'; g.lineWidth = 3 * px; g.setLineDash([0.1, 6 * px]); g.stroke(new Path2D(spec.bordersDotted)); g.restore();
          }
          g.strokeStyle = line; g.lineWidth = 1.5 * px; g.stroke(new Path2D(spec.rivers));
          var lakes = new Path2D(spec.lakes); g.fillStyle = col('--dbm-water'); g.fill(lakes); g.lineWidth = px; g.stroke(lakes);
          g.lineWidth = 1.5 * px; g.stroke(land);
        });
        if (spec.inset) { g.beginPath(); spec.inset.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.closePath(); g.strokeStyle = col('--flat-inset') || '#fff'; g.lineWidth = 3.4 / FILM; g.stroke(); }
        return c;
      }
      var X0 = Math.floor(hb.x - 8), Y0 = Math.floor(hb.y - 8), IW = Math.ceil(hb.w + 16), IH = Math.ceil(hb.h + 16);
      function make() {
        var borders = !document.body.classList.contains('no-borders'), key = borders + getComputedStyle(host).getPropertyValue('--dbm-paper');
        if (madeFor === key) return;
        madeFor = key; film.innerHTML = '';
        sheet = paint(0, 0, W, H, false, borders); film.appendChild(sheet);
        inked = paint(X0, Y0, IW, IH, true, borders);
        ink = document.createElement('canvas'); ink.width = inked.width; ink.height = inked.height;
        ink.style.left = X0 * FILM + 'px'; ink.style.top = Y0 * FILM + 'px'; film.appendChild(ink);
        if (field) return;
        // when the ink reaches each point: outward from the middle, with an uneven edge
        mask = document.createElement('canvas'); mask.width = IW; mask.height = IH; field = new Float32Array(IW * IH);
        var grid = {}, rnd = function (x, y) { var k = x + '_' + y; if (!(k in grid)) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; grid[k] = n - Math.floor(n); } return grid[k]; };
        var noise = function (x, y) { var i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
          return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b; };
        var cx = IW * 0.5, cy = IH * 0.52, hi = 0;
        for (var y = 0, n = 0; y < IH; y++) for (var x = 0; x < IW; x++, n++) {
          var d = Math.hypot((x - cx) / (IW * 0.62), (y - cy) / (IH * 0.55));
          field[n] = Math.max(0, d + 0.42 * (noise(x / 46, y / 46) - 0.5) + 0.2 * (noise(x / 17, y / 17) - 0.5) + 0.08 * (noise(x / 6, y / 6) - 0.5)); hi = Math.max(hi, field[n]);
        }
        for (n = 0; n < field.length; n++) field[n] /= hi;
      }
      var inkAt = -1;
      function soak(p) {                                         // p: 0 = no ink, 1 = the whole homeland
        if (p === inkAt || !ink) return;
        inkAt = p;
        var g = ink.getContext('2d');
        g.globalCompositeOperation = 'copy';
        if (p >= 1) { g.drawImage(inked, 0, 0); return; }
        if (p <= 0) { g.clearRect(0, 0, ink.width, ink.height); return; }
        var m = mask.getContext('2d'), im = m.createImageData(IW, IH), q = p * 1.05;
        for (var n = 0; n < field.length; n++) { var a = (q - field[n]) / 0.05; im.data[n * 4 + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255; }
        m.putImageData(im, 0, 0);
        g.imageSmoothingQuality = 'high'; g.drawImage(mask, 0, 0, ink.width, ink.height);
        g.globalCompositeOperation = 'source-in'; g.drawImage(inked, 0, 0);
      }

      var hx = hb.x + hb.w / 2, hy = hb.y + hb.h / 2;
      function set() {                                           // everything the clock decides
        var free = T < 0, reach = Math.min(Math.max((T - OUT0) / (OUT1 - OUT0), 0), 1) * spec.stages.reach * 1.001;
        over.style.opacity = free ? -T / FADE : 1;
        svg.style.visibility = !free && st.moving ? 'hidden' : '';      // only its picture is up to date while the camera moves
        film.style.opacity = free ? 1 + T / FADE : st.moving ? 1 : 0;
        document.body.classList.toggle('staging', st.at > 0 || goal > 0 || T > -FADE);
        host.classList.toggle('staged', !free);
        if (!free) soak(Math.min(Math.max((T - INK0) / (INK1 - INK0), 0), 1));
        spec.moves.forEach(function (m) { m.R = free ? undefined : T >= OUT1 ? undefined : T <= OUT0 ? -1 : reach - m.t; });
        places.forEach(function (q) {
          var from = q.p.home ? INK0 + 1.1 + 1.6 * Math.hypot((q.p.at[0] - hx) / hb.w, (q.p.at[1] - hy) / hb.h) * 1.6 : OUT0 + (OUT1 - OUT0) * q.p.t / spec.stages.reach;
          q.vis = free ? 1 : Math.min(Math.max((T - Math.min(from, q.p.home ? END1 - 0.5 : OUT1)) / 0.45, 0), 1);
          q.due = free || q.p.home || T > OUT0;
        });
        marks.forEach(function (m) { m.e.style.display = free ? '' : 'none'; });
      }
      function rest() {                                          // the drawing itself takes over from its picture again
        st.moving = false; st.at = goal; raf = 0;
        set(); draw(true);
        if (goal === 0) { kept.forEach(function (c) { document.body.classList.add(c); }); kept = []; }
      }
      function tick(now) {
        var dt = Math.min((now - clock) / 1000, 0.06); clock = now;
        var end = ENDS[goal], cam = st.cam;
        if (T !== end) {
          var was = T, step = end > T ? dt : -dt * (T > END1 ? 3 : 1.8);
          T = end > T ? Math.min(end, T + step) : Math.max(end, T + step);
          if (was >= 0 && T < 0 && st.cam) T = 0;                // going back to the whole map: let the camera arrive first
          if (was >= 0 && T < 0) { st.moving = false; host.classList.remove('staged'); draw(true); st.moving = true; }
        }
        if (cam && T >= 0) {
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
      function go(dir) {
        if (raf) {                                               // pressed while playing: jump to the end of this stage
          cancelAnimationFrame(raf); T = ENDS[goal]; if (st.cam) v = Object.assign({}, st.cam.b); st.cam = null; rest(); return;
        }
        var to = goal + dir;
        if (to < 0 || to > 2 || st.wait) return;
        st.wait = true;
        ready.then(function () {
          st.wait = false; make();
          if (goal === 0) { kept = ['no-places', 'no-homeland', 'no-colony', 'no-raid', 'draft-clean'].filter(function (c) { return document.body.classList.contains(c); }); kept.forEach(function (c) { document.body.classList.remove(c); }); }
          goal = to; tell(); st.touched = false;
          st.cam = { a: Object.assign({}, v), b: to === 1 ? st.frame() : whole(), t: 0, wait: to === 2 ? 1.2 : 0, dur: to === 2 ? 9.5 : dir > 0 ? 2.6 : to === 1 ? 3 : 1.8, soft: to === 2 };
          st.moving = true; clock = performance.now(); raf = requestAnimationFrame(tick);
        });
      }
      btn[0].addEventListener('click', function () { go(-1); }); btn[1].addEventListener('click', function () { go(1); });
      bar.addEventListener('dblclick', function (e) { e.stopPropagation(); });
      document.addEventListener('keydown', function (e) {        // the arrow keys, and the keys a presentation clicker sends
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var d = { ArrowRight: 1, PageDown: 1, ' ': 1, ArrowLeft: -1, PageUp: -1 }[e.key];
        if (d) { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); go(d); }
      });
      // while presenting, the bar and the pointer go away when the mouse is still
      var still = 0;
      function wake() { host.classList.remove('still'); clearTimeout(still); still = setTimeout(function () { if (document.body.classList.contains('staging')) host.classList.add('still'); }, 2500); }
      ['pointermove', 'pointerdown', 'wheel'].forEach(function (t) { host.addEventListener(t, wake, { passive: true }); });
      ready.then(function () { setTimeout(make, 600); });        // paint the picture before it is needed
    }
  }
  window.DBFlatMap = { open: open };
})();
