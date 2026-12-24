// Background: one set of dots that rearranges as you scroll,
// from a wave, to a brain scan, to Leonardo's Vitruvian Man, to a map of Europe, to a neuron.
// The dot positions are in points.js (made by tools/make_points.py).
(function () {
  var canvas = document.getElementById('art');
  var P = window.BEAM_POINTS;
  var gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl || !P) return; // plain charcoal background

  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var scenes = [].slice.call(document.querySelectorAll('[data-scene]'));

  var vert = [
    'attribute vec2 a, b, c, e, f;',
    'attribute float r, one;', // one: 1 for a single point per map dot, else 0
    'uniform vec2 view;',
    'uniform vec3 A, B, C, E, F;', // centre x, centre y, scale, in CSS pixels
    'uniform float phase, time, dot, dim, last, mapDot;',
    'varying float glow;',
    'float ease(float t) {',
    '  float d = r * 0.4;',
    '  return smoothstep(d, d + 0.6, t);',
    '}',
    'void main() {',
    '  float t1 = ease(clamp(phase, 0.0, 1.0));',
    '  float t2 = ease(clamp(phase - 1.0, 0.0, 1.0));',
    '  float t3 = ease(clamp(phase - 2.0, 0.0, 1.0));',
    '  float t4 = ease(clamp(phase - 3.0, 0.0, 1.0));',
    '  float map = smoothstep(0.7, 1.0, t3) * (1.0 - smoothstep(0.0, 0.3, t4));',
    '  vec2 w = a;',
    '  w.y += (sin(a.x * 5.0 + time * 0.7) + sin(a.x * 11.0 - time * 0.5 + a.y * 6.0) * 0.5) * 0.010;',
    '  vec2 p = mix(A.xy + w * A.z, B.xy + b * B.z, t1);',
    '  p = mix(p, C.xy + c * C.z, t2);',
    '  p = mix(p, E.xy + e * E.z, t3);',
    '  p = mix(p, F.xy + f * F.z, t4);',
    // in flight, dots swirl a little instead of moving in straight lines
    '  float fly = sin(3.14159 * t1) + sin(3.14159 * t2) + sin(3.14159 * t3) + sin(3.14159 * t4);',
    '  float ang = r * 40.0 + p.x * 0.006 + p.y * 0.004;',
    '  p += vec2(cos(ang), sin(ang)) * fly * view.y * 0.05;',
    '  gl_Position = vec4(p.x / view.x * 2.0 - 1.0, 1.0 - p.y / view.y * 2.0, 0.0, 1.0);',
    '  gl_PointSize = mix(dot * (0.8 + 0.5 * fract(r * 17.0)), mapDot, map * one);',
    // a slow pulse runs through the brain
    '  float pulse = 0.5 + 0.5 * sin(length(b - vec2(0.1, 0.3)) * 7.0 - time * 1.4);',
    '  glow = mix(mix(mix(mix(0.85, 0.55 + 0.45 * pulse, t1), 0.9, t2), dim, t3), last, t4) - 0.25 * fly * min(1.0, dim + 0.3);',
    '  glow *= mix(1.0, one, map);',
    '}'
  ].join('\n');
  var frag = [
    'precision mediump float;',
    'varying float glow;',
    'void main() {',
    '  float d = length(gl_PointCoord - 0.5);',
    '  float k = glow * smoothstep(0.5, 0.38, d);',
    '  gl_FragColor = vec4(vec3(1.0, 0.965, 0.875) * k, k);',
    '}'
  ].join('\n');

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }
  var prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, vert));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  function attribute(name, size, data) {
    var at = gl.getAttribLocation(prog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
  }
  var raw = atob(P.data);
  ['a', 'b', 'c', 'e', 'f'].forEach(function (name, set) {
    var out = new Float32Array(P.n * 2);
    for (var i = 0; i < out.length; i++) {
      var j = (set * P.n * 2 + i) * 2;
      out[i] = ((raw.charCodeAt(j) | (raw.charCodeAt(j + 1) << 8)) / 32767.5 - 1) * P.range;
    }
    attribute(name, 2, out);
    if (name === 'e') {
      var seen = {}, one = new Float32Array(P.n);
      for (var k = 0; k < P.n; k++) {
        var key = out[2 * k] + ',' + out[2 * k + 1];
        if (!seen[key]) { seen[key] = true; one[k] = 1; }
      }
      attribute('one', 1, one);
    }
  });
  var rnd = new Float32Array(P.n);
  for (var i = 0; i < P.n; i++) rnd[i] = Math.random();
  attribute('r', 1, rnd);

  var u = {};
  ['view', 'A', 'B', 'C', 'E', 'F', 'phase', 'time', 'dot', 'dim', 'last', 'mapDot'].forEach(function (n) {
    u[n] = gl.getUniformLocation(prog, n);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function layout() {
    var W = canvas.clientWidth, H = canvas.clientHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    var narrow = W <= 820, s;

    s = Math.max(W / 2, H * 0.62) * 1.02;
    // keep the peaks clear of the words at the top
    var words = scenes[0].querySelector('.copy').lastElementChild.getBoundingClientRect().bottom + window.pageYOffset;
    gl.uniform3f(u.A, W / 2, Math.max(H * (narrow ? 0.4 : 0.36) + s * 0.52, words + s * 0.46), s);
    if (narrow) {
      s = Math.min(W * 0.33, H * 0.27);
      gl.uniform3f(u.B, W / 2, H * 0.41, s);
      s = Math.min(W * 0.54, H * 0.26);
      gl.uniform3f(u.C, W / 2, H * 0.36, s);
    } else {
      s = Math.min(W * 0.2, H * 0.42);
      gl.uniform3f(u.B, W * 0.97 - s * 1.42, H * 0.5, s);
      var bar = document.querySelector('.bar').offsetHeight;
      s = Math.min(W * 0.29, (H - bar) * 0.48);
      gl.uniform3f(u.C, W * 0.97 - s * 0.92, (H + bar) / 2, s);
    }
    // the map runs off the right edge; on narrow screens it sits dimmed behind the words
    s = narrow ? Math.max(W * 0.62, H * 0.42) : Math.min(W * 0.32, H * 0.56);
    gl.uniform3f(u.E, narrow ? W * 0.56 : W - s * 0.94, H * 0.5, s);
    gl.uniform1f(u.mapDot, 0.036 * 0.62 * s * dpr); // 0.036 = grid step in make_points.py
    gl.uniform1f(u.dim, narrow ? 0.16 : 0.8);
    // the neuron hangs from the top edge
    s = narrow ? H * 0.5 : H * 0.54;
    gl.uniform3f(u.F, narrow ? W * 0.5 : W * 0.72, narrow ? H * 0.5 : H * 0.55, s);
    gl.uniform1f(u.last, narrow ? 0.3 : 0.9);
    gl.uniform2f(u.view, W, H);
    gl.uniform1f(u.dot, (narrow ? 1.35 : Math.max(1.5, Math.min(2.2, W / 760))) * dpr);
  }

  // 0 = wave, 1 = brain, 2 = figure, 3 = Europe, 4 = neuron; each holds while its words are on screen
  function phase() {
    var mid = window.innerHeight / 2, at = 0;
    for (var i = 0; i < scenes.length - 1; i++) {
      var a = scenes[i].getBoundingClientRect(), b = scenes[i + 1].getBoundingClientRect();
      var next = scenes[i].nextElementSibling;
      var end = next && next.hasAttribute('data-hold') ? next.getBoundingClientRect().bottom : a.bottom;
      // a section taller than the screen holds its picture until its end is reached
      var from = Math.max((a.top + end) / 2, end - mid);
      var to = Math.min(b.top + b.height / 2, b.top + mid);
      at += Math.max(0, Math.min(1, ((mid - from) / (to - from) - 0.2) / 0.6));
    }
    return still.matches ? Math.round(at) : at;
  }

  var queued = false;
  function draw(ms) {
    queued = false;
    gl.uniform1f(u.phase, phase());
    gl.uniform1f(u.time, still.matches ? 0 : ms / 1000);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, P.n);
    if (!still.matches) queue();
  }
  function queue() {
    if (!queued) { queued = true; requestAnimationFrame(draw); }
  }
  window.addEventListener('resize', function () { layout(); queue(); });
  window.addEventListener('scroll', queue, { passive: true });
  layout();
  queue();
  // web fonts change the height of the words
  if (document.fonts) document.fonts.ready.then(function () { layout(); queue(); });
})();
