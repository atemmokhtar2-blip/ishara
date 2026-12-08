/* إشارة — مشغّل موسيقى خاص. كل حاجة على الجهاز. */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };

  var audio = $('#audio');
  var el = {
    list: $('#trackList'),
    count: $('#countLine'),
    total: $('#totalLine'),
    empty: $('#empty'),
    ask: $('#askInput'),
    answer: $('#askAnswer'),
    clear: $('#askClear'),
    now: $('#now'),
    nowTitle: $('#nowTitle'),
    nowArtist: $('#nowArtist'),
    nowGenre: $('#nowGenre'),
    nowAlbum: $('#nowAlbum'),
    coverMono: $('#coverMono'),
    upNext: $('#upNext'),
    tCur: $('#tCur'),
    tDur: $('#tDur'),
    playBtn: $('#playBtn'),
    playIcon: $('#playIcon'),
    pauseIcon: $('#pauseIcon'),
    wave: $('#wave'),
    waveWrap: $('#waveWrap'),
    waveHit: $('#waveHit'),
    shuffle: $('#shuffleBtn'),
    repeat: $('#repeatBtn'),
    toast: $('#toast'),
    install: $('#installBtn'),
    foot: $('#foot'),
    fileInput: $('#fileInput'),
    mini: $('#miniPlayer'),
    miniOpen: $('#miniOpen'),
    miniTitle: $('#miniTitle'),
    miniArtist: $('#miniArtist'),
    miniPlay: $('#miniPlay'),
    miniPlayIcon: $('#miniPlayIcon'),
    miniPauseIcon: $('#miniPauseIcon'),
    showAll: $('#showAllBtn')
  };

  var tracks = [];
  var viewIds = null;
  var queueIds = [];
  var currentId = null;
  var repeat = 0;
  var shuffle = false;
  var objUrl = null;
  var peaks = {};
  var peaksPending = {};
  var deferredPrompt = null;
  var toastTimer = null;
  var rafPending = false;
  var importing = false;
  var showAll = false;
  var SHORT = 5;

  var INK = '#F3EDE4';
  var INK_DIM = 'rgba(243,237,228,.16)';
  var ACCENT = '#E23A2F';

  /* ---------------- helpers ---------------- */
  function byId(id) {
    for (var i = 0; i < tracks.length; i++) if (tracks[i].id === id) return tracks[i];
    return null;
  }
  function clock(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' + s : s);
  }
  function plural(n, one, two, few, many) {
    if (n === 0) return many;
    if (n === 1) return one;
    if (n === 2) return two;
    if (n <= 10) return n + ' ' + few;
    return n + ' ' + many;
  }
  function clockLong(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    if (h > 0) return h + ' س ' + m + ' د';
    return m + ' د';
  }
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, ms || 2600);
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(null, a); }, ms);
    };
  }

  /* ---------------- library ---------------- */
  function isShort(t) {
    return !(t.duration > 0) || t.duration < SHORT;
  }
  function baseTracks() {
    if (showAll) return tracks;
    return tracks.filter(function (t) { return !isShort(t); });
  }
  function visible() {
    var rows = baseTracks();
    if (!viewIds) return rows;
    var keep = {};
    viewIds.forEach(function (id) { keep[id] = 1; });
    return rows.filter(function (t) { return keep[t.id]; });
  }

  function render() {
    var rows = visible();
    el.list.textContent = '';
    var frag = document.createDocumentFragment();

    rows.forEach(function (t, i) {
      var li = document.createElement('li');
      li.className = 'row row--in' + (t.id === currentId ? ' is-current' : '');
      li.dataset.id = t.id;
      li.setAttribute('role', 'button');
      li.tabIndex = 0;
      li.style.animationDelay = Math.min(i, 14) * 24 + 'ms';

      var n = document.createElement('span');
      n.className = 'row__n';
      if (t.id === currentId) {
        n.classList.add('row__eq');
        n.innerHTML = '<i></i><i></i><i></i>';
      } else {
        n.textContent = String(i + 1).padStart(2, '0');
      }

      var main = document.createElement('div');
      main.className = 'row__main';
      var title = document.createElement('div');
      title.className = 'row__t';
      title.dir = 'auto';
      title.textContent = t.title || 'بدون اسم';
      var artist = document.createElement('div');
      artist.className = 'row__a';
      artist.dir = 'auto';
      artist.textContent = [t.artist, t.album].filter(Boolean).join(' · ') || '—';
      main.appendChild(title);
      main.appendChild(artist);

      var dur = document.createElement('span');
      dur.className = 'row__d';
      dur.textContent = t.duration ? clock(t.duration) : '--:--';

      li.appendChild(n);
      li.appendChild(main);
      li.appendChild(dur);
      frag.appendChild(li);
    });

    el.list.appendChild(frag);

    var has = tracks.length > 0;
    el.empty.hidden = has || importing;
    el.list.hidden = !has;
    var totalSec = rows.reduce(function (a, t) { return a + (t.duration || 0); }, 0);
    var base = baseTracks().length;
    if (!has) {
      el.count.textContent = 'مفيش مقطوعات';
      el.total.textContent = '';
    } else if (viewIds) {
      el.count.textContent = rows.length + ' من ' + plural(base, 'مقطوعة واحدة', 'مقطوعتين', 'مقطوعات', 'مقطوعة');
      el.total.textContent = clock(totalSec);
    } else {
      el.count.textContent = plural(base, 'مقطوعة واحدة', 'مقطوعتين', 'مقطوعات', 'مقطوعة');
      el.total.textContent = clock(totalSec);
    }
    var hidden = tracks.length - base;
    el.showAll.textContent = showAll ? 'المقاطع القصيرة ظاهرة' : (hidden > 0 ? 'كل الملفات +' + hidden : 'كل الملفات');
    el.showAll.setAttribute('aria-pressed', showAll ? 'true' : 'false');
    if (currentId) updateMini();
  }

  /* بحث حرفي: أي كلمة من العنوان أو الفنان، من غير تشكيل، عربي وإنجليزي */
  function normAr(v) {
    return String(v || '')
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ئ/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function literalSearch(q) {
    var nq = normAr(q);
    if (!nq) return null;
    var ids = [];
    tracks.forEach(function (t) {
      var hay = normAr([t.title, t.artist, t.album].filter(Boolean).join(' '));
      if (hay.indexOf(nq) !== -1) ids.push(t.id);
    });
    return ids;
  }

  function markRows() {
    var nodes = el.list.querySelectorAll('.row');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('is-current', nodes[i].dataset.id === currentId);
    }
  }

  el.list.addEventListener('click', function (e) {
    var row = e.target.closest ? e.target.closest('.row') : null;
    if (!row) return;
    queueIds = visible().map(function (t) { return t.id; });
    openTrack(row.dataset.id, true);
  });
  el.list.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var row = e.target.closest ? e.target.closest('.row') : null;
    if (!row) return;
    e.preventDefault();
    queueIds = visible().map(function (t) { return t.id; });
    openTrack(row.dataset.id, true);
  });

  /* ---------------- the ask line ---------------- */
  function applyAsk() {
    var q = el.ask.value.trim();
    el.clear.hidden = !q;
    if (!q) {
      viewIds = null;
      el.answer.hidden = true;
      el.answer.textContent = '';
      render();
      return;
    }
    viewIds = literalSearch(q) || [];
    el.answer.hidden = false;
    el.answer.textContent = '';
    if (viewIds.length) {
      var b = document.createElement('b');
      b.textContent = plural(viewIds.length, 'نتيجة واحدة', 'نتيجتين', 'نتايج', 'نتيجة');
      el.answer.appendChild(b);
      el.answer.appendChild(document.createTextNode(' · ' + q));
    } else {
      el.answer.textContent = 'مفيش أغنية فيها «' + q + '»';
    }
    render();
  }
  var onAsk = debounce(applyAsk);

  el.ask.addEventListener('input', onAsk);
  el.ask.addEventListener('search', onAsk);
  $('#askForm').addEventListener('submit', function (e) { e.preventDefault(); el.ask.blur(); onAsk(); });
  el.clear.addEventListener('click', function () {
    el.ask.value = '';
    onAsk();
    el.ask.focus();
  });

  /* ---------------- import ---------------- */
  function probeDuration(blob) {
    return new Promise(function (resolve) {
      var a = document.createElement('audio');
      var url = URL.createObjectURL(blob);
      var done = false;
      function finish(v) {
        if (done) return;
        done = true;
        URL.revokeObjectURL(url);
        resolve(v || 0);
      }
      a.preload = 'metadata';
      a.onloadedmetadata = function () { finish(isFinite(a.duration) ? a.duration : 0); };
      a.onerror = function () { finish(0); };
      setTimeout(function () { finish(0); }, 12000);
      a.src = url;
    });
  }

  function uid() {
    return 'tr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function importFiles(files) {
    var list = Array.prototype.slice.call(files || []).filter(function (f) {
      return /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus|webm)$/i.test(f.name);
    });
    if (!list.length) { toast('مفيش ملفات صوتية في اللي اخترته'); return; }
    importing = true;
    render();
    toast('بستورد ' + list.length + ' ملف…', 4000);

    var i = 0, added = 0;
    function step() {
      if (i >= list.length) {
        importing = false;
        tracks.sort(function (a, b) { return a.addedAt - b.addedAt; });
        el.ask.value = '';
        viewIds = null;
        el.answer.hidden = true;
        render();
        toast(added ? ('ضفت ' + plural(added, 'مقطوعة واحدة', 'مقطوعتين', 'مقطوعات', 'مقطوعة')) : 'مفيش حاجة اتضافت');
        return;
      }
      var f = list[i++];
      var head = f.slice(0, Math.min(f.size, 1024 * 1024));
      head.arrayBuffer().then(function (buf) {
        var tag = {};
        try { tag = Tags.read(buf, f.type) || {}; } catch (e) { tag = {}; }
        var guess = Tags.fromFilename(f.name);
        return probeDuration(f).then(function (dur) {
          var rec = {
            id: uid(),
            title: (tag.title || guess.title || 'بدون اسم').trim(),
            artist: (tag.artist || guess.artist || '').trim(),
            album: (tag.album || '').trim(),
            genre: (tag.genre || '').trim(),
            year: (tag.year || '').trim(),
            duration: dur,
            size: f.size,
            mime: f.type || '',
            fileName: f.name,
            addedAt: Date.now()
          };
          return DB.putTrack(rec).then(function () {
            return DB.putBlob(rec.id, f);
          }).then(function () {
            tracks.push(rec);
            added++;
            render();
          });
        });
      }).catch(function (err) {
        console.warn('import failed', f.name, err);
      }).then(step, step);
    }
    step();
  }

  $('#emptyImport').addEventListener('click', function () { el.fileInput.click(); });
  el.fileInput.addEventListener('change', function () {
    importFiles(el.fileInput.files);
    el.fileInput.value = '';
  });

  /* ---------------- peaks + waveform ---------------- */
  function placeholderPeaks(id) {
    var seed = 0;
    for (var i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) % 9973;
    var out = [];
    for (var j = 0; j < 72; j++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      out.push(0.25 + (seed % 100) / 160);
    }
    return out;
  }

  function computePeaks(blob) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC) return Promise.resolve(null);
    return blob.arrayBuffer().then(function (ab) {
      var ctx = new OC(1, 1, 8000);
      return ctx.decodeAudioData(ab).then(function (buf) {
        var ch = buf.getChannelData(0);
        var N = 72;
        var step = Math.max(1, Math.floor(ch.length / N));
        var out = [];
        for (var i = 0; i < N; i++) {
          var s = i * step, e = Math.min(s + step, ch.length), max = 0;
          var stride = Math.max(1, Math.floor(step / 300));
          for (var j = s; j < e; j += stride) {
            var v = ch[j] < 0 ? -ch[j] : ch[j];
            if (v > max) max = v;
          }
          out.push(max);
        }
        var top = 0;
        for (var k = 0; k < out.length; k++) if (out[k] > top) top = out[k];
        if (top > 0) for (var m = 0; m < out.length; m++) out[m] = Math.min(1, out[m] / top);
        return out;
      });
    }).catch(function () { return null; });
  }

  function ensurePeaks(id) {
    if (peaks[id]) return Promise.resolve(peaks[id]);
    if (peaksPending[id]) return peaksPending[id];
    peaksPending[id] = DB.meta('peaks:' + id).then(function (cached) {
      if (cached && cached.length) { peaks[id] = cached; return cached; }
      return DB.getBlob(id).then(function (blob) {
        if (!blob) return null;
        return computePeaks(blob).then(function (arr) {
          if (arr && arr.length) {
            peaks[id] = arr;
            DB.meta('peaks:' + id, arr);
          }
          return arr;
        });
      });
    }).catch(function () { return null; });
    return peaksPending[id];
  }

  function drawWave() {
    var wrap = el.waveWrap;
    var w = wrap.clientWidth || 350;
    var h = 78;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var c = el.wave;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var data = (currentId && peaks[currentId]) || placeholderPeaks(currentId || 'x');
    var n = data.length;
    var pitch = w / n;
    var bw = Math.min(2, Math.max(1.2, pitch * 0.34));
    var dur = audio.duration;
    var prog = dur > 0 && isFinite(dur) ? audio.currentTime / dur : 0;
    var mid = h / 2;
    for (var i = 0; i < n; i++) {
      var v = Math.max(0.06, data[i]);
      var bh = v * (h - 26);
      var x = (i + 0.5) * pitch;
      var played = (i + 0.5) / n <= prog;
      ctx.fillStyle = played ? ACCENT : INK_DIM;
      ctx.fillRect(x - bw / 2, mid - bh / 2, bw, bh);
    }
  }

  function scheduleDraw() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () {
      rafPending = false;
      drawWave();
    });
  }

  /* ---------------- playback ---------------- */
  function updateNow(t) {
    el.nowTitle.textContent = t.title || 'بدون اسم';
    el.nowArtist.textContent = t.artist || 'بدون فنان';
    el.nowGenre.textContent = t.genre || '';
    el.nowAlbum.textContent = t.album ? t.album : 'إشارة';
    if (el.coverMono) el.coverMono.textContent = (String(t.title || 'إ').trim().charAt(0) || 'إ').toUpperCase();
    el.tDur.textContent = t.duration ? clock(t.duration) : '0:00';
    el.tCur.textContent = '0:00';
    setMediaSession(t);
    updateUpNext();
  }

  function setMediaSession(t) {
    if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title || 'بدون اسم',
        artist: t.artist || 'إشارة',
        album: t.album || '',
        artwork: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      });
    } catch (e) { /* تجاهل */ }
  }

  function updateUpNext() {
    var q = queueIds.length ? queueIds : tracks.map(function (t) { return t.id; });
    var i = q.indexOf(currentId);
    if (i === -1 || q.length < 2) { el.upNext.textContent = ''; return; }
    var nid = q[(i + 1) % q.length];
    var nt = byId(nid);
    if (!nt || nid === currentId) { el.upNext.textContent = ''; return; }
    el.upNext.textContent = 'بعده: ' + (nt.title || '') + (nt.artist ? ' — ' + nt.artist : '');
  }

  function setPlayingIcon(isPlaying) {
    el.playIcon.toggleAttribute('hidden', isPlaying);
    el.pauseIcon.toggleAttribute('hidden', !isPlaying);
    el.playBtn.setAttribute('aria-label', isPlaying ? 'وقّف' : 'شغّل');
    el.miniPlayIcon.toggleAttribute('hidden', isPlaying);
    el.miniPauseIcon.toggleAttribute('hidden', !isPlaying);
    el.miniPlay.setAttribute('aria-label', isPlaying ? 'وقّف' : 'شغّل');
    el.mini.classList.toggle('is-playing', !!isPlaying);
  }

  function updateMini() {
    var t = currentId ? byId(currentId) : null;
    if (!t) { el.mini.hidden = true; return; }
    el.mini.hidden = false;
    el.miniTitle.textContent = t.title || 'بدون اسم';
    el.miniTitle.dir = 'auto';
    el.miniArtist.textContent = [t.artist, t.album].filter(Boolean).join(' · ') || '—';
    el.miniArtist.dir = 'auto';
    setPlayingIcon(!audio.paused && !audio.ended);
  }

  function openTrack(id, autoplay) {
    var t = byId(id);
    if (!t) return;
    currentId = id;
    if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = null; }
    audio.pause();
    setPlayingIcon(false);
    updateNow(t);
    drawWave();
    var nativeSrc = (t.uri && window.NativeLibrary && window.NativeLibrary.srcFor)
      ? window.NativeLibrary.srcFor(t.uri)
      : null;
    if (nativeSrc) {
      audio.src = nativeSrc;
      audio.load();
      if (autoplay) {
        var pn = audio.play();
        if (pn && pn.catch) pn.catch(function () { setPlayingIcon(false); });
      }
    } else {
      DB.getBlob(id).then(function (blob) {
        if (!blob) { toast('الملف مش موجود على الجهاز'); return; }
        if (currentId !== id) return;
        objUrl = URL.createObjectURL(blob);
        audio.src = objUrl;
        audio.load();
        if (autoplay) {
          var p = audio.play();
          if (p && p.catch) p.catch(function () { setPlayingIcon(false); });
        }
      });
    }
    ensurePeaks(id).then(function () { if (currentId === id) drawWave(); });
    updateMini();
    render();
    el.now.classList.add('is-open');
    el.now.setAttribute('aria-hidden', 'false');
    DB.meta('last', { id: id, pos: 0, at: Date.now() });
  }

  function closeNow() {
    el.now.classList.remove('is-open');
    el.now.setAttribute('aria-hidden', 'true');
    render();
  }
  $('#closeNow').addEventListener('click', closeNow);

  el.miniOpen.addEventListener('click', function () {
    if (!currentId) return;
    el.now.classList.add('is-open');
    el.now.setAttribute('aria-hidden', 'false');
  });
  el.miniPlay.addEventListener('click', function () {
    if (!currentId) return;
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  });
  el.showAll.addEventListener('click', function () {
    showAll = !showAll;
    viewIds = null;
    render();
    toast(showAll ? 'باعرض كل الملفات، حتى المقاطع القصيرة' : 'بخفي المقاطع اللي أقل من ٥ ثواني');
  });

  /* زر الرجوع في أندرويد: يقفل اللي مفتوح فوق، وبعدين يخرج من التطبيق من الجذر بس */
  window.__isharaBack = function () {
    if (introOpen()) { endIntro(); return true; }
    if (el.now.classList.contains('is-open')) { closeNow(); return true; }
    if (window.__isharaSheetClose && window.__isharaSheetClose()) return true;
    if (el.ask.value) { el.ask.value = ''; onAsk(); return true; }
    if (showAll) { showAll = false; render(); return true; }
    return false;
  };

  function step(dir) {
    var q = queueIds.length ? queueIds : tracks.map(function (t) { return t.id; });
    if (!q.length) return;
    if (shuffle) {
      var pool = q.filter(function (id) { return id !== currentId; });
      if (!pool.length) pool = q;
      openTrack(pool[Math.floor(Math.random() * pool.length)], true);
      return;
    }
    var i = q.indexOf(currentId);
    if (i === -1) i = 0;
    var n = (i + dir + q.length) % q.length;
    openTrack(q[n], true);
  }

  el.playBtn.addEventListener('click', function () {
    if (!currentId) {
      var first = visible()[0] || tracks[0];
      if (!first) { toast('ضيف ملفات الأول'); return; }
      queueIds = visible().map(function (t) { return t.id; });
      openTrack(first.id, true);
      return;
    }
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  });
  $('#nextBtn').addEventListener('click', function () { step(1); });
  $('#prevBtn').addEventListener('click', function () {
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    step(-1);
  });

  el.shuffle.addEventListener('click', function () {
    shuffle = !shuffle;
    el.shuffle.setAttribute('aria-pressed', shuffle ? 'true' : 'false');
    updateUpNext();
  });

  el.repeat.addEventListener('click', function () {
    repeat = (repeat + 1) % 3;
    el.repeat.setAttribute('aria-pressed', repeat ? 'true' : 'false');
    el.repeat.setAttribute('aria-label', repeat === 0 ? 'تكرار مقفول' : repeat === 1 ? 'تكرار الكل' : 'تكرار الواحدة');
    toast(repeat === 0 ? 'التكرار مقفول' : repeat === 1 ? 'تكرار الكل' : 'تكرار المقطوعة');
  });

  audio.addEventListener('play', function () { setPlayingIcon(true); });
  audio.addEventListener('pause', function () { setPlayingIcon(false); });
  audio.addEventListener('loadedmetadata', function () {
    if (isFinite(audio.duration) && audio.duration > 0) {
      el.tDur.textContent = clock(audio.duration);
    }
    drawWave();
  });
  audio.addEventListener('timeupdate', function () {
    el.tCur.textContent = clock(audio.currentTime);
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && isFinite(audio.duration) && audio.duration > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, audio.duration)
        });
      } catch (e) { /* تجاهل */ }
    }
    el.waveHit.setAttribute('aria-valuenow', String(Math.round((audio.currentTime / (audio.duration || 1)) * 100)));
    scheduleDraw();
    if (currentId) {
      var pos = audio.currentTime;
      if (!audio.paused) {
        var last = DB.__lastPosWrite || 0;
        if (Date.now() - last > 4000) {
          DB.__lastPosWrite = Date.now();
          DB.meta('last', { id: currentId, pos: pos, at: Date.now() });
        }
      }
    }
  });
  audio.addEventListener('ended', function () {
    if (repeat === 2) { audio.currentTime = 0; audio.play().catch(function () {}); return; }
    var q = queueIds.length ? queueIds : tracks.map(function (t) { return t.id; });
    var i = q.indexOf(currentId);
    if (repeat === 0 && !shuffle && i === q.length - 1) { setPlayingIcon(false); return; }
    step(1);
  });

  /* scrub */
  function seekFromEvent(e) {
    var rect = el.waveHit.getBoundingClientRect();
    var x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    var ratio = Math.min(1, Math.max(0, x / rect.width));
    if (isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = ratio * audio.duration;
      el.tCur.textContent = clock(audio.currentTime);
      drawWave();
    }
  }
  var scrubbing = false;
  el.waveHit.addEventListener('pointerdown', function (e) {
    scrubbing = true;
    el.waveHit.setPointerCapture && el.waveHit.setPointerCapture(e.pointerId);
    seekFromEvent(e);
  });
  el.waveHit.addEventListener('pointermove', function (e) { if (scrubbing) seekFromEvent(e); });
  el.waveHit.addEventListener('pointerup', function () { scrubbing = false; });
  el.waveHit.addEventListener('pointercancel', function () { scrubbing = false; });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', function () { audio.play().catch(function () {}); });
      navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { step(-1); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { step(1); });
      navigator.mediaSession.setActionHandler('seekbackward', function () {
        audio.currentTime = Math.max(0, audio.currentTime - 10);
      });
      navigator.mediaSession.setActionHandler('seekforward', function () {
        audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10);
      });
      navigator.mediaSession.setActionHandler('seekto', function (d) {
        if (d && typeof d.seekTime === 'number') audio.currentTime = d.seekTime;
      });
    } catch (e) { /* تجاهل */ }
  }

  /* ---------------- intro ---------------- */
  var introEl = document.getElementById('intro');
  var introOver = false;
  function endIntro() {
    if (window.__ISHARA_FREEZE__) return;
    if (!introEl || introOver) return;
    introOver = true;
    introEl.classList.add('is-out');
    try { window.dispatchEvent(new Event('ishara:intro-end')); } catch (e) {}
    try { localStorage.setItem('isharaIntroSeen', '1'); } catch (e) {}
    setTimeout(function () {
      if (introEl && introEl.parentNode) introEl.parentNode.removeChild(introEl);
      introEl = null;
      console.log('ISHARA_INTRO_END');
    }, 520);
  }
  function introOpen() { return !!introEl && !introOver; }
  if (introEl) {
    var introSeen = false;
    try { introSeen = localStorage.getItem('isharaIntroSeen') === '1'; } catch (e) {}
    if (introSeen) introEl.classList.add('is-short');
    console.log('ISHARA_INTRO ' + (introSeen ? 'short' : 'full'));
    setTimeout(endIntro, introSeen ? 1150 : 4000);
    introEl.addEventListener('pointerdown', endIntro);
  }

  /* ---------------- install + offline ---------------- */
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    el.install.hidden = false;
    if (el.foot) el.foot.hidden = false;
  });
  el.install.addEventListener('click', function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () {
      deferredPrompt = null;
      el.install.hidden = true;
      if (el.foot) el.foot.hidden = true;
    });
  });
  window.addEventListener('appinstalled', function () {
    el.install.hidden = true;
    if (el.foot) el.foot.hidden = true;
    toast('إشارة بقت على الشاشة');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* يشتغل عادي بدون أوفلاين */ });
    });
  }

  window.addEventListener('resize', function () { scheduleDraw(); });

  /* ---------------- boot ---------------- */
  DB.allTracks().then(function (rows) {
    tracks = rows || [];
    return DB.meta('last').then(function (last) {
      if (last && last.id && byId(last.id)) {
        currentId = last.id;
        updateNow(byId(last.id));
        ensurePeaks(last.id).then(function () { drawWave(); });
      }
    });
  }).then(function () {
    render();
    drawWave();
    if (!tracks.length) el.ask.focus({ preventScroll: true });
  }).catch(function (e) {
    console.error(e);
    toast('مش قادر أفتح التخزين المحلي');
  });

  /* للاختبار البصري فقط: بنستخدم نفس مسار الاستيراد الحقيقي */
  window.__ishara = {
    importFiles: importFiles,
    get tracks() { return tracks.slice(); },
    open: openTrack,
    ask: function (q) { el.ask.value = q; onAsk(); },
    reload: function () {
      return DB.allTracks().then(function (rows) {
        tracks = rows || [];
        render();
        return tracks.length;
      });
    },
    search: function (q) {
      el.ask.value = q;
      applyAsk();
      return visible().length;
    },
    get rows() { return el.list ? el.list.children.length : -1; },
    get visibleCount() { return visible().length; },
    back: function () { return window.__isharaBack(); }
  };
})();
