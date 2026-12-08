/* إشارة — افتتاحية GPU: جمرات بتتجمع على حواف الشكل وبعدين تنوّر */
(function () {
  var host = document.getElementById('intro');
  if (!host) return;
  var seen = false;
  try { seen = localStorage.getItem('isharaIntroSeen') === '1'; } catch (e) {}

  var cv = document.createElement('canvas');
  cv.className = 'intro__gl';
  host.insertBefore(cv, host.firstChild);

  var gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) { host.classList.add('intro--nogpu'); return; }

  var DUR = seen ? 1100 : 3600;
  var N = seen ? 600 : 1100;

  var src = document.getElementById('introShape');
  var targets = [];
  if (src) {
    var els = src.querySelectorAll('path, circle');
    for (var p = 0; p < els.length; p++) {
      var el = els[p], len = el.getTotalLength ? el.getTotalLength() : 0;
      if (!len) continue;
      var n = Math.max(8, Math.round(len / 2.4));
      for (var k = 0; k < n; k++) {
        var pt = el.getPointAtLength((k + Math.random()) / n * len);
        targets.push([pt.x, pt.y]);
      }
    }
  }
  if (!targets.length) { host.classList.add('intro--nogpu'); return; }

  var verts = new Float32Array(N * 8);
  for (var i = 0; i < N; i++) {
    var t = targets[(Math.random() * targets.length) | 0];
    var a = Math.random() * Math.PI * 2, r = 0.45 + Math.random() * 0.95;
    var o = i * 8;
    verts[o] = Math.cos(a) * r;
    verts[o + 1] = Math.sin(a) * r * 1.1;
    verts[o + 2] = (t[0] - 180) / 180;
    verts[o + 3] = (t[1] - 236) / 180;
    verts[o + 4] = Math.random();
    verts[o + 5] = 0.55 + Math.random() * 0.85;
    verts[o + 6] = Math.random();
    verts[o + 7] = Math.random() * 0.85 + 0.25;
  }

  var vs = "#version 300 es\n" +
    "in vec2 aStart; in vec2 aTarget; in float aPhase; in float aSize; in float aHue; in float aDelay;\n" +
    "uniform float uT; uniform float uZoom; uniform vec2 uRes;\n" +
    "out float vGlow; out float vHue;\n" +
    "void main(){\n" +
    "  float d = clamp((uT - aDelay * 0.22) / 0.62, 0.0, 1.0);\n" +
    "  float e = 1.0 - pow(1.0 - d, 3.0);\n" +
    "  vec2 pos = mix(aStart, aTarget, e);\n" +
    "  pos += vec2(sin(aPhase * 6.283 + uT * 2.6), cos(aPhase * 6.283 + uT * 2.1)) * (0.010 * (1.0 - e) + 0.0028);\n" +
    "  pos *= uZoom;\n" +
    "  gl_Position = vec4(pos.x, -pos.y, 0.0, 1.0);\n" +
    "  gl_PointSize = aSize * (1.8 + 1.6 * e) * uRes.y / 460.0;\n" +
    "  vGlow = 0.2 + 0.8 * e; vHue = aHue;\n" +
    "}\n";

  var fs = "#version 300 es\n" +
    "precision mediump float;\n" +
    "in float vGlow; in float vHue; out vec4 outColor;\n" +
    "void main(){\n" +
    "  vec2 p = gl_PointCoord - 0.5; float r = length(p);\n" +
    "  float core = smoothstep(0.5, 0.0, r);\n" +
    "  vec3 hot = mix(vec3(0.886, 0.227, 0.184), vec3(1.0, 0.70, 0.42), vHue);\n" +
    "  outColor = vec4(hot * core * vGlow, core * vGlow);\n" +
    "}\n";

  function sh(type, s2) { var s = gl.createShader(type); gl.shaderSource(s, s2); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; }
  var prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { host.classList.add('intro--nogpu'); return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  var stride = 32, loc = 0;
  ['aStart:2', 'aTarget:2', 'aPhase:1', 'aSize:1', 'aHue:1', 'aDelay:1'].forEach(function (spec) {
    var parts = spec.split(':'), l = gl.getAttribLocation(prog, parts[0]);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, +parts[1], gl.FLOAT, false, stride, loc);
    loc += +parts[1] * 4;
  });
  var uT = gl.getUniformLocation(prog, 'uT'), uZoom = gl.getUniformLocation(prog, 'uZoom'), uRes = gl.getUniformLocation(prog, 'uRes');
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  var DPR = Math.min(window.devicePixelRatio || 1, 1.25);
  var t0 = performance.now(), raf = 0, stopped = false;
  function stop() { stopped = true; if (raf) cancelAnimationFrame(raf); raf = 0; }
  function frame(now) {
    if (stopped) return;
    var el = now - t0, t = Math.min(1, el / DUR);
    if (el > DUR) { stop(); return; }
    var w = cv.clientWidth || 1, h = cv.clientHeight || 1;
    var cw = Math.round(w * DPR), ch = Math.round(h * DPR);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uT, t * 1.2);
    gl.uniform1f(uZoom, 1.0 + 0.15 * Math.pow(t, 1.5));
    gl.uniform2f(uRes, cv.width, cv.height);
    gl.drawArrays(gl.POINTS, 0, N);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  host.addEventListener('pointerdown', stop);
  window.addEventListener('ishara:intro-end', stop);
})();
