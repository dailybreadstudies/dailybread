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
  function trim(c, gap) {
    var a = cut(c, gap), b = a && cut(a.slice().reverse(), gap);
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
  function label(p, g) {
    if (!p.n) return;
    var two = p.kinds.length > 1, s = p.side, house = p.kinds[0] === 'bosattning', w = house ? 12 : 9;
    var left = /l/.test(s), right = /r/.test(s), up = /t/.test(s), down = /b/.test(s), slant = up || down;
    var x = left ? -(slant ? 5 : w + (two ? 13 : 0)) : right ? (slant ? 5 : w) : 0;
    var y = up ? -9.5 : down ? 17 : (p.n2 ? 0 : 4);
    var t = el('text', { x: x, y: y, 'text-anchor': left ? 'end' : right ? 'start' : 'middle', 'class': 'fp-name' + (p.kinds[0] === 'centrum' ? ' fp-major' : '') }, g);
    t.textContent = p.n;
    if (p.n2) { var t2 = el('tspan', { x: x, dy: 12.5 }, t); t2.textContent = p.n2; }
  }

  function open(spec, host) {
    var W = spec.size[0], H = spec.size[1];
    host.innerHTML = '';
    var C = spec.colors || {}, vars = { water: '--dbm-water', land: '--dbm-paper', line: '--dbm-water-line', inset: '--flat-inset' };
    for (var ck in vars) if (C[ck]) host.style.setProperty(vars[ck], C[ck]);
    var svg = el('svg', { 'class': 'flat-svg', role: 'img', 'aria-label': spec.title }, host);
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
    var routes = el('g', { 'class': 'flat-routes' }, all), dots = el('g', { 'class': 'flat-dots' }, all), scale = el('path', { 'class': 'flat-scale' }, all);
    // a route is drawn town to town, so it stops short of every dot it passes through
    var legs = [];
    spec.moves.forEach(function (m) {
      for (var i = 1; i < m.stops.length; i++) {
        legs.push({ c: m.line.slice(m.stops[i - 1], m.stops[i] + 1),
          e: el('path', { 'class': 'flat-route', stroke: m.color || '#c8102e', 'stroke-width': m.bw || spec.baseWidth || 1.5, 'data-id': m.id }, routes) });
      }
    });
    var marks = (spec.named || []).map(function (p) {
      return p.dot === 'capital' ? { p: p, sq: 1, e: el('rect', {}, dots) } : { p: p, e: el('circle', { cx: p.at[0], cy: p.at[1] }, dots) };
    });

    // the places of the map key: symbols and names keep their size on screen
    var keyed = el('g', { 'class': 'flat-places' }, all);
    var places = (spec.places || []).map(function (p) {
      var g = el('g', {}, keyed), at = p.off || [0, 0], s = el('g', { transform: 'translate(' + at + ')' }, g);
      p.kinds.forEach(function (k, i) { symbol(k, i ? el('g', { transform: 'translate(-13.5 0.6)' }, s) : s); });
      return { p: p, e: g, s: s };
    });
    places.forEach(function (q) { label(q.p, q.s); });
    // a plain route dot right beside a symbol gives way to it
    marks.forEach(function (m) {
      if (places.some(function (q) { return Math.hypot(q.p.at[0] - m.p.at[0], q.p.at[1] - m.p.at[1]) < 14; })) m.e.setAttribute('class', 'flat-dot-keyed');
    });

    // the view: k = screen pixels per map unit, (x, y) = the map point at the middle of the screen
    var v = {}, min = 1, bw, bh, last = 0;
    function fit() { v = { k: min, x: W / 2, y: H / 2 }; }
    function size() {
      var whole = !v.k || v.k <= min * 1.001;
      bw = host.clientWidth; bh = host.clientHeight; min = Math.min(bw / W, bh / H);
      if (whole) fit();
      draw(true);
    }
    function draw(force) {
      v.k = Math.min(Math.max(v.k, min), Math.max(min * 12, 6));
      var hw = bw / 2 / v.k, hh = bh / 2 / v.k;
      v.x = hw * 2 >= W ? W / 2 : Math.min(Math.max(v.x, hw), W - hw);
      v.y = hh * 2 >= H ? H / 2 : Math.min(Math.max(v.y, hh), H - hh);
      svg.setAttribute('viewBox', [v.x - hw, v.y - hh, hw * 2, hh * 2].join(' '));
      if (!force && Math.abs(v.k / last - 1) < 0.01) return;     // panning: nothing changes size
      last = v.k;
      var u = 1 / v.k, small = bw < 700 && v.k < 0.35 ? 0.6 : 1;    // on a phone the whole map is tiny: lighter marks until it is zoomed
      legs.forEach(function (l) {
        var c = trim(l.c, (places.length ? 11 : GAP) * small * u);
        l.e.setAttribute('d', c ? 'M' + c.map(function (p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('L') : '');
      });
      svg.style.setProperty('--flat-line', small < 1 ? 0.35 : 1);
      marks.forEach(function (m) {
        var r = 2.625 * small * u;
        if (m.sq) { r *= 1.15; m.e.setAttribute('x', m.p.at[0] - r); m.e.setAttribute('y', m.p.at[1] - r); m.e.setAttribute('width', 2 * r); m.e.setAttribute('height', 2 * r); }
        else m.e.setAttribute('r', r);
      });
      places.forEach(function (q) { q.e.setAttribute('transform', 'translate(' + q.p.at + ') scale(' + u * (small < 1 ? 0.5 : 1) + ')'); });
      svg.classList.toggle('flat-far', small < 1);                 // too small for names: symbols only
      legs.forEach(function (l) { l.e.style.strokeWidth = l.e.getAttribute('stroke-width') * small + 'px'; });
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
    host.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018) * (e.ctrlKey ? 4 : 1))); }, { passive: false });
    host.addEventListener('dblclick', function () { fit(); draw(true); });
    var pts = new Map();
    host.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); host.setPointerCapture(e.pointerId); });
    host.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      var o = Array.from(pts.values()), was = pts.get(e.pointerId);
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
  }
  window.DBFlatMap = { open: open };
})();
