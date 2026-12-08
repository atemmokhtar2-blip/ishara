/* إشارة — قراءة الوسوم من الملف نفسه (ID3 لـ mp3، ilst لـ m4a)، ومن اسم الملف لو مفيش وسوم. */
(function (global) {
  'use strict';

  function decode(bytes, enc) {
    if (!bytes.length) return '';
    var txt = '';
    try {
      if (enc === 0) {
        for (var i = 0; i < bytes.length; i++) txt += String.fromCharCode(bytes[i]);
        txt = decodeURIComponent(escape(txt));
      } else if (enc === 3) {
        txt = new TextDecoder('utf-8').decode(bytes);
      } else if (enc === 1 || enc === 2) {
        var be = enc === 2 || (bytes[0] !== 0xFF && bytes[0] !== 0xFE);
        txt = new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(bytes);
      } else {
        txt = new TextDecoder('iso-8859-1').decode(bytes);
      }
    } catch (e) {
      for (var j = 0; j < bytes.length; j++) if (bytes[j] > 31) txt += String.fromCharCode(bytes[j]);
    }
    return txt.replace(/\u0000+$/g, '').replace(/^\uFEFF/, '').trim();
  }

  function trimNul(bytes) {
    var end = bytes.length;
    while (end > 0 && bytes[end - 1] === 0) end--;
    return bytes.subarray(0, end);
  }

  function id3(buf) {
    var d = new Uint8Array(buf);
    if (d.length < 12 || d[0] !== 0x49 || d[1] !== 0x44 || d[2] !== 0x33) return null;
    var ver = d[3];
    var size = ((d[6] & 0x7f) << 21) | ((d[7] & 0x7f) << 14) | ((d[8] & 0x7f) << 7) | (d[9] & 0x7f);
    var pos = 10;
    var end = Math.min(d.length, 10 + size);
    if (d[5] & 0x40) { // extended header
      if (ver === 4) pos += 4 + (((d[10] & 0x7f) << 21) | ((d[11] & 0x7f) << 14) | ((d[12] & 0x7f) << 7) | (d[13] & 0x7f));
      else pos += 4 + (((d[10] << 24) | (d[11] << 16) | (d[12] << 8) | d[13]));
    }
    var out = {};
    var map = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album', TCON: 'genre', TCO: 'genre', TDRC: 'year', TYER: 'year' };
    var guard = 0;
    while (pos + 10 <= end && guard++ < 400) {
      var id = String.fromCharCode(d[pos], d[pos + 1], d[pos + 2], d[pos + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      var fsize;
      if (ver === 4) fsize = ((d[pos + 4] & 0x7f) << 21) | ((d[pos + 5] & 0x7f) << 14) | ((d[pos + 6] & 0x7f) << 7) | (d[pos + 7] & 0x7f);
      else fsize = (d[pos + 4] << 24) | (d[pos + 5] << 16) | (d[pos + 6] << 8) | d[pos + 7];
      if (fsize <= 0 || pos + 10 + fsize > end) break;
      var body = d.subarray(pos + 10, pos + 10 + fsize);
      var key = map[id];
      if (key && !out[key] && body.length > 1) {
        var enc = body[0];
        var payload = trimNul(body.subarray(1));
        var val = decode(payload, enc);
        if (val) out[key] = val;
      }
      pos += 10 + fsize;
    }
    return out;
  }

  /* m4a / mp4: بنمشي على الـ atoms وندور على moov.udta.meta.ilst */
  function mp4(buf) {
    var d = new Uint8Array(buf);
    if (d.length < 16) return null;
    var sig = String.fromCharCode(d[4], d[5], d[6], d[7]);
    if (sig !== 'ftyp') return null;
    var want = { '\u00A9nam': 'title', '\u00A9ART': 'artist', '\u00A9alb': 'album', '\u00A9gen': 'genre', 'gnre': 'genre', '\u00A9day': 'year' };
    var out = {};
    var seen = 0;
    function walk(start, stop, depth) {
      var p = start;
      while (p + 8 <= stop && seen < 4000 && depth < 8) {
        var size = ((d[p] << 24) >>> 0) + (d[p + 1] << 16) + (d[p + 2] << 8) + d[p + 3];
        var type = String.fromCharCode(d[p + 4], d[p + 5], d[p + 6], d[p + 7]);
        if (size < 8) return;
        var body = p + 8;
        seen++;
        if (type === 'moov' || type === 'udta' || type === 'trak' || type === 'mdia') walk(body, Math.min(body + size - 8, stop), depth + 1);
        else if (type === 'meta') walk(body + 4, Math.min(body + size - 8, stop), depth + 1);
        else if (type === 'ilst') {
          var q = body;
          var lim = Math.min(body + size - 8, stop);
          while (q + 8 <= lim && seen < 4000) {
            var isz = ((d[q] << 24) >>> 0) + (d[q + 1] << 16) + (d[q + 2] << 8) + d[q + 3];
            var itype = String.fromCharCode(d[q + 4], d[q + 5], d[q + 6], d[q + 7]);
            if (isz < 8) break;
            var key = want[itype];
            if (key && !out[key]) {
              // data atom: size(4) 'data'(4) type(4) locale(4) payload
              var dp = q + 8;
              if (dp + 16 <= lim && String.fromCharCode(d[dp + 4], d[dp + 5], d[dp + 6], d[dp + 7]) === 'data') {
                var dtype = ((d[dp + 8] << 24) >>> 0) + (d[dp + 9] << 16) + (d[dp + 10] << 8) + d[dp + 11];
                var payload = d.subarray(dp + 16, q + isz);
                if (dtype === 1) out[key] = new TextDecoder('utf-8').decode(payload).replace(/\u0000+$/g, '').trim();
                else if (dtype === 2) out[key] = new TextDecoder('utf-16be').decode(payload).replace(/\u0000+$/g, '').trim();
                else if (itype === 'gnre' && payload.length >= 2) out[key] = '';
              }
            }
            q += isz;
          }
          seen += 200;
        }
        p += size;
      }
    }
    walk(0, d.length, 0);
    return out;
  }

  function cleanName(name) {
    return String(name || '')
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s*[\[(](official|lyrics?|audio|hd|hq|mv|clip)[^\])]*[\])]\s*/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function fromFilename(name) {
    var base = cleanName(name);
    var m = base.split(/\s+[-–—]\s+/);
    if (m.length >= 2 && m[0] && m[1]) {
      return { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() };
    }
    var num = base.match(/^\s*\d{1,3}[\s.\-]+(.+)$/);
    if (num) base = num[1].trim();
    return { artist: '', title: base || 'بدون اسم' };
  }

  function read(buf, mime) {
    var out = null;
    try { out = id3(buf); } catch (e) { out = null; }
    if (!out || (!out.title && !out.artist)) {
      try {
        var m = mp4(buf);
        if (m && (m.title || m.artist)) out = Object.assign({}, out || {}, m);
      } catch (e) { /* تجاهل: نكمل على اسم الملف */ }
    }
    return out || {};
  }

  global.Tags = { read: read, fromFilename: fromFilename, cleanName: cleanName };
})(window);
