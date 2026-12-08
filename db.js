/* إشارة — تخزين محلي على الجهاز. مفيش سيرفر ومفيش حساب.
   tracks: بيانات الأغنية (بدون الصوت)  |  blobs: ملف الصوت نفسه  |  meta: إعدادات وpeaks */
(function (global) {
  'use strict';
  var NAME = 'ishara';
  var VER = 1;
  var opening = null;

  function open() {
    if (opening) return opening;
    opening = new Promise(function (resolve, reject) {
      var req = indexedDB.open(NAME, VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('tracks')) {
          var t = db.createObjectStore('tracks', { keyPath: 'id' });
          t.createIndex('addedAt', 'addedAt');
        }
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
      req.onblocked = function () { reject(new Error('indexeddb blocked')); };
    });
    return opening;
  }

  function run(storeName, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(storeName, mode);
        var s = t.objectStore(storeName);
        var out;
        try { out = fn(s); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }

  var DB = {
    allTracks: function () {
      return run('tracks', 'readonly', function (s) { return s.getAll(); }).then(function (rows) {
        return (rows || []).sort(function (a, b) { return a.addedAt - b.addedAt; });
      });
    },
    putTrack: function (rec) { return run('tracks', 'readwrite', function (s) { s.put(rec); }); },
    deleteTrack: function (id) {
      return Promise.all([
        run('tracks', 'readwrite', function (s) { s.delete(id); }),
        run('blobs', 'readwrite', function (s) { s.delete(id); })
      ]);
    },
    putBlob: function (id, blob) { return run('blobs', 'readwrite', function (s) { s.put({ id: id, blob: blob }); }); },
    getBlob: function (id) {
      return run('blobs', 'readonly', function (s) { return s.get(id); }).then(function (row) {
        return row ? row.blob : null;
      });
    },
    meta: function (k, v) {
      if (v === undefined) {
        return run('meta', 'readonly', function (s) { return s.get(k); }).then(function (row) {
          return row ? row.v : undefined;
        });
      }
      return run('meta', 'readwrite', function (s) { s.put({ k: k, v: v }); });
    },
    wipe: function () {
      return Promise.all([
        run('tracks', 'readwrite', function (s) { s.clear(); }),
        run('blobs', 'readwrite', function (s) { s.clear(); }),
        run('meta', 'readwrite', function (s) { s.clear(); })
      ]);
    }
  };

  global.DB = DB;
})(window);
