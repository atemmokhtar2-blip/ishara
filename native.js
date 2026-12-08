/* إشارة — ربط أندرويد: بيقرا الأغاني اللي على التليفون من مكتبة الوسائط.
   في المتصفح الملف ده مبيعملش حاجة، والتطبيق بيفضل زي ما هو. */
(function (global) {
  'use strict';

  var Cap = global.Capacitor;
  var isNative = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform());
  var NL = { native: isNative, srcFor: null, sync: null };
  global.NativeLibrary = NL;
  if (!isNative) return;

  var Plugin = Cap.Plugins && Cap.Plugins.MediaLibrary;

  NL.srcFor = function (uri) { return Cap.convertFileSrc(uri); };

  function log() {
    try {
      console.log.apply(console, ['ISHARA_NATIVE'].concat(Array.prototype.slice.call(arguments)));
    } catch (e) { /* تجاهل */ }
  }

  function reloadLibrary() {
    if (!global.__ishara || !global.__ishara.reload) return Promise.resolve(0);
    return global.__ishara.reload();
  }

  function norm(s) { return String(s || '').trim().toLowerCase(); }

  function looksSame(manual, song) {
    if (!manual || manual.uri) return false;
    if (norm(manual.title) !== norm(song.title)) return false;
    if (norm(manual.artist) !== norm(song.artist)) return false;
    return Math.abs((manual.duration || 0) - (song.duration || 0)) <= 2;
  }

  function sync() {
    if (!Plugin) return Promise.resolve(0);
    return Plugin.getSongs().then(function (res) {
      var songs = (res && res.songs) || [];
      log('songs from MediaStore: ' + songs.length);
      return DB.allTracks().then(function (rows) {
        var existing = rows || [];
        var byId = {};
        var manual = [];
        existing.forEach(function (t) {
          if (t.uri) byId[t.id] = t;
          else manual.push(t);
        });

        var ops = [];
        var added = 0;
        var seen = {};

        songs.forEach(function (s, i) {
          var id = 'md' + s.id;
          seen[id] = true;
          var prev = byId[id];
          if (prev) {
            if (prev.title !== s.title || prev.artist !== s.artist ||
                Math.abs((prev.duration || 0) - (s.duration || 0)) > 1 || prev.uri !== s.uri) {
              prev.title = s.title || 'بدون اسم';
              prev.artist = s.artist || '';
              prev.album = s.album || '';
              prev.duration = s.duration || 0;
              prev.uri = s.uri;
              prev.mime = s.mimeType || '';
              prev.size = s.size || 0;
              ops.push(DB.putTrack(prev));
            }
            return;
          }
          var dup = false;
          for (var k = 0; k < manual.length; k++) {
            if (looksSame(manual[k], s)) { dup = true; break; }
          }
          if (dup) return;

          added++;
          ops.push(DB.putTrack({
            id: id,
            title: s.title || 'بدون اسم',
            artist: s.artist || '',
            album: s.album || '',
            genre: '',
            year: '',
            duration: s.duration || 0,
            size: s.size || 0,
            mime: s.mimeType || '',
            fileName: s.displayName || '',
            uri: s.uri,
            source: 'media',
            addedAt: Date.now() + i
          }));
        });

        var removed = 0;
        existing.forEach(function (t) {
          if (t.uri && !seen[t.id]) { removed++; ops.push(DB.deleteTrack(t.id)); }
        });

        return Promise.all(ops).then(function () {
          log('added ' + added + ', removed ' + removed);
          return reloadLibrary();
        });
      });
    }).catch(function (e) {
      log('sync failed: ' + (e && e.message ? e.message : e));
      return 0;
    });
  }
  NL.sync = sync;

  function explain() {
    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.setAttribute('dir', 'rtl');
      wrap.style.cssText = 'position:fixed;inset:0;background:rgba(20,18,15,.5);display:flex;' +
        'align-items:center;justify-content:center;padding:24px;z-index:9999;';

      var card = document.createElement('div');
      card.style.cssText = 'background:#EFE9DD;color:#14120F;border-radius:14px;max-width:340px;width:100%;' +
        'padding:22px 20px;box-shadow:0 18px 40px rgba(0,0,0,.25);text-align:right;';

      var h = document.createElement('p');
      h.style.cssText = 'margin:0 0 10px;font-size:17px;font-weight:600;';
      h.textContent = 'إشارة تقرا الأغاني اللي على تليفونك';

      var p = document.createElement('p');
      p.style.cssText = 'margin:0 0 18px;font-size:14px;line-height:1.7;opacity:.8;';
      p.textContent = 'هنطلب منك إذن مرة واحدة بس، عشان نملأ المكتبة لوحدنا بدل ما تختار كل ملف بنفسك. ' +
        'الأغاني بتفضل على تليفونك، مفيش حاجة بتترفع ولا بتخرج من الجهاز.';

      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:10px;justify-content:flex-start;';

      var ok = document.createElement('button');
      ok.type = 'button';
      ok.textContent = 'اسمح';
      ok.style.cssText = 'background:#A63D2A;color:#EFE9DD;border:0;border-radius:10px;padding:11px 20px;' +
        'font:inherit;font-size:15px;';

      var no = document.createElement('button');
      no.type = 'button';
      no.textContent = 'مش دلوقتي';
      no.style.cssText = 'background:transparent;color:#14120F;border:1px solid rgba(20,18,15,.25);' +
        'border-radius:10px;padding:11px 20px;font:inherit;font-size:15px;';

      function done(v) {
        global.__isharaSheetClose = null;
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        resolve(v);
      }
      global.__isharaSheetClose = function () { done(false); return true; };
      ok.addEventListener('click', function () { done(true); });
      no.addEventListener('click', function () { done(false); });

      row.appendChild(ok);
      row.appendChild(no);
      card.appendChild(h);
      card.appendChild(p);
      card.appendChild(row);
      wrap.appendChild(card);
      document.body.appendChild(wrap);
    });
  }

  function init() {
    if (!Plugin) { log('MediaLibrary plugin not available'); return Promise.resolve(0); }
    return Plugin.checkAccess().then(function (st) {
      if (st && st.granted) return sync();
      return DB.meta('nativePermAsked').then(function (asked) {
        if (asked) { log('no permission, manual import stays'); return 0; }
        return explain().then(function (yes) {
          return DB.meta('nativePermAsked', true).then(function () {
            if (!yes) { log('user said not now'); return 0; }
            return Plugin.requestAccess().then(function (r) {
              if (r && r.granted) return sync();
              log('permission denied');
              return 0;
            });
          });
        });
      });
    }).catch(function (e) {
      log('init failed: ' + (e && e.message ? e.message : e));
      return 0;
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !Plugin) return;
    Plugin.checkAccess().then(function (st) {
      if (st && st.granted) sync();
    }).catch(function () { /* تجاهل */ });
  });

  /* تسلسل الاختبار على المحاكي: المكتبة، بعدين بحث، بعدين تشغيل */
  function measureFps(label) {
    var frames = 0;
    var start = performance.now();
    function tick(now) {
      frames++;
      if (now - start < 3000) { requestAnimationFrame(tick); return; }
      var fps = frames / ((now - start) / 1000);
      console.log((label || 'ISHARA_FPS') + ' ' + fps.toFixed(1));
    }
    requestAnimationFrame(tick);
  }

  global.__isharaAutotest = function () {
    function run() {
      measureFps('ISHARA_INTRO_FPS');
      var lib = global.__ishara;
      var list = (lib && lib.tracks) || [];
      console.log('ISHARA_LIBRARY_COUNT ' + list.length);
      console.log('ISHARA_VISIBLE_COUNT ' + (lib ? lib.visibleCount : -1));
      if (!list.length) { console.log('ISHARA_NO_TRACKS'); return; }

      setTimeout(function () {
        var total = lib.tracks.length;
        var t0 = String(lib.tracks[0].title || '');
        var at = Math.max(1, Math.floor(t0.length / 2));
        var mid = t0.slice(at, at + 8).trim();
        var a = lib.search(mid);
        console.log('ISHARA_SEARCH_MIDPOS ' + t0.indexOf(mid));
        console.log('ISHARA_SEARCH_COUNT ' + a);
        console.log('ISHARA_SEARCH_MID "' + mid + '" -> ' + a + ' rows ' + lib.rows + ' of ' + total);
        var b = lib.search('zzqxwv');
        console.log('ISHARA_SEARCH_NONE_COUNT ' + b);
        console.log('ISHARA_SEARCH_NONE -> ' + b + ' rows ' + lib.rows);
        var c = lib.search('');
        console.log('ISHARA_SEARCH_CLEARED -> ' + c + ' rows ' + lib.rows);
      }, 12000);

      setTimeout(function () {
        lib.search('');
        var first = (lib.tracks || [])[0];
        if (!first) { console.log('ISHARA_NO_TRACKS'); return; }
        lib.open(first.id, true);
        console.log('ISHARA_PLAYING_ROW ' + (first.title || ''));
        setTimeout(function () {
          var a = document.getElementById('audio');
          var t = a ? a.currentTime : -1;
          var d = a ? a.duration : NaN;
          var mini = document.getElementById('miniPlayer');
          measureFps();
          console.log('ISHARA_PLAY ' + (t > 0.5 ? 'OK' : 'FAIL') +
            ' title=' + first.title +
            ' currentTime=' + (a ? a.currentTime.toFixed(2) : 'n/a') +
            ' duration=' + (isFinite(d) ? d.toFixed(2) : 'NaN') +
            ' readyState=' + (a ? a.readyState : 'n/a') +
            ' miniVisible=' + (mini ? !mini.hidden : 'n/a') +
            ' src=' + (a ? String(a.currentSrc || a.src).slice(0, 40) : 'n/a'));
        }, 5000);
      }, 20000);
    }
    var p = global.__isharaSyncPromise || Promise.resolve();
    p.then(run, run);
  };

  global.__isharaSyncPromise = init();
})(window);
