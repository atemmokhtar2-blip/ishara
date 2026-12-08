/* إشارة — افتتاحية GPU: جمرات بتتجمع على الصورة وبتولّعها من الضلمة */
(function () {
  var host = document.getElementById('intro');
  if (!host) return;
  var seen = false;
  try { seen = localStorage.getItem('isharaIntroSeen') === '1'; } catch (e) {}

  var DUR = seen ? 1100 : 4000;
  var art = document.getElementById('introArt');

  var VS = "#version 300 es\n" +
    "in vec2 aStart; in vec2 aTarget; in float aPhase; in float aSize; in float aHue; in float aDelay;\n" +
    "uniform float uT; uniform float uZoom; uniform vec2 uRes;\n" +
    "out float vGlow; out float vHue;\n" +
    "void main(){\n" +
    "  float d = clamp((uT - aDelay * 0.22) / 0.62, 0.0, 1.0);\n" +
    "  float e = 1.0 - pow(1.0 - d, 3.0);\n" +
    "  vec2 pos = mix(aStart, aTarget, e);\n" +
    "  pos += vec2(sin(aPhase * 6.283 + uT * 2.6), cos(aPhase * 6.283 + uT * 2.1)) * (0.010 * (1.0 - e) + 0.0026);\n" +
    "  pos *= uZoom;\n" +
    "  gl_Position = vec4(pos.x, -pos.y, 0.0, 1.0);\n" +
    "  gl_PointSize = aSize * (1.8 + 1.6 * e) * uRes.y / 460.0;\n" +
    "  vGlow = 0.2 + 0.8 * e; vHue = aHue;\n" +
    "}\n";

  var FS = "#version 300 es\n" +
    "precision mediump float;\n" +
    "in float vGlow; in float vHue; out vec4 outColor;\n" +
    "void main(){\n" +
    "  vec2 p = gl_PointCoord - 0.5; float r = length(p);\n" +
    "  float core = smoothstep(0.5, 0.0, r);\n" +
    "  vec3 hot = mix(vec3(0.886, 0.227, 0.184), vec3(1.0, 0.70, 0.42), vHue);\n" +
    "  outColor = vec4(hot * core * vGlow, core * vGlow);\n" +
    "}\n";

  function sh(gl, type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s);
    return s;
  }

  function field(className, count, targets) {
    var cv = document.createElement('canvas');
    cv.className = 'intro__gl ' + className;
    host.appendChild(cv);
    var gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!gl) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var verts = new Float32Array(count * 8);
    for (var i = 0; i < count; i++) {
      var t = targets[(Math.random() * targets.length) | 0];
      var a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.9;
      var o = i * 8;
      verts[o] = Math.cos(a) * r;
      verts[o + 1] = Math.sin(a) * r * 1.1;
      verts[o + 2] = t[0];
      verts[o + 3] = t[1];
      verts[o + 4] = Math.random();
      verts[o + 5] = 0.55 + Math.random() * 0.85;
      verts[o + 6] = Math.random();
      verts[o + 7] = Math.random() * 0.85 + 0.25;
    }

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
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.clearColor(0, 0, 0, 0);
    return {
      cv: cv, gl: gl, count: count,
      uT: gl.getUniformLocation(prog, 'uT'),
      uZoom: gl.getUniformLocation(prog, 'uZoom'),
      uRes: gl.getUniformLocation(prog, 'uRes')
    };
  }

  var fields = [], raf = 0, stopped = false, t0 = 0;

  function stop() {
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    for (var i = 0; i < fields.length; i++) {
      var cv = fields[i].cv;
      if (cv.parentNode) cv.parentNode.removeChild(cv);
    }
    fields.length = 0;
  }

  function drawAt(t) {
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i], gl = f.gl, cv = f.cv;
      var w = cv.clientWidth || 1, h = cv.clientHeight || 1;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(f.uT, t * 1.2);
      gl.uniform1f(f.uZoom, 1.0 + 0.14 * Math.pow(t, 1.5));
      gl.uniform2f(f.uRes, cv.width, cv.height);
      gl.drawArrays(gl.POINTS, 0, f.count);
    }
  }

  function frame(now) {
    if (stopped) return;
    if (!t0) t0 = now;
    var el = now - t0, t = Math.min(1, el / DUR);
    if (el > DUR) { stop(); return; }
    drawAt(t);
    raf = requestAnimationFrame(frame);
  }

  // نقاط الهدف: بكسلات الصورة المضيئة، متحوّلة لمساحة الشاشة
  function targetsFromImage(img) {
    var S = 168;
    var c = document.createElement('canvas');
    c.width = S; c.height = S;
    var cx = c.getContext('2d', { willReadFrequently: true });
    if (!cx) return null;
    cx.drawImage(img, 0, 0, S, S);
    var data;
    try { data = cx.getImageData(0, 0, S, S).data; } catch (e) { return null; }
    var r = art ? art.getBoundingClientRect() : null;
    var vw = window.innerWidth || 1, vh = window.innerHeight || 1;
    var bw = r && r.width ? r.width : Math.min(vw * 0.86, 352);
    var bh = r && r.height ? r.height : bw;
    var bcx = r && r.width ? r.left + r.width / 2 : vw / 2;
    var bcy = r && r.height ? r.top + r.height / 2 : vh / 2;
    var out = [];
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var o = (y * S + x) * 4;
        var lum = (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114);
        if (lum < 105) continue;
        if (Math.random() > 0.55) continue;
        var fx = (x + 0.5) / S, fy = (y + 0.5) / S;
        out.push([
          ((fx - 0.5) * bw + bcx) / vw * 2 - 1,
          ((fy - 0.5) * bh + bcy) / vh * 2 - 1
        ]);
      }
    }
    return out.length > 40 ? out : null;
  }

  function ring() {
    var pts = [];
    for (var i = 0; i < 600; i++) {
      var a = (i / 600) * Math.PI * 2;
      pts.push([Math.cos(a) * 0.55, Math.sin(a) * 0.5]);
    }
    return pts;
  }

  function build(targets) {
    if (stopped) return;
    var nb = seen ? 220 : 500, nf = seen ? 120 : 260;
    var back = field('intro__gl--back', nb, targets);
    var front = field('intro__gl--front', nf, targets);
    if (back) fields.push(back);
    if (front) fields.push(front);
    if (!fields.length) { host.classList.add('intro--nogpu'); return; }
    raf = requestAnimationFrame(frame);
  }

  var img = new Image();
  img.onload = function () { build(targetsFromImage(img) || ring()); };
  img.onerror = function () { build(ring()); };
  img.src = 'anime.jpg';

  host.addEventListener('pointerdown', stop);
  window.addEventListener('ishara:intro-end', stop);

  // إطار متجمّد للتصوير بس (مش شغال في الاستخدام العادي)
  window.addEventListener('ishara:freeze', function (ev) {
    var T = +ev.detail || 0;
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    drawAt(Math.min(1, T / DUR));
  });
})();
