/* إشارة — السطر الطبيعي: قواعد محلية على الوسوم وأسماء الملفات.
   مفيش نت، مفيش مفتاح، مفيش إرسال حاجة لأي مكان. */
(function (global) {
  'use strict';

  var MARKS = /[\u0610-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g;

  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(MARKS, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var STOP = ['اغاني', 'اغنيه', 'اغنية', 'موسيقي', 'حاجه', 'حاجا', 'عايز', 'عاوز', 'عايزه', 'هات',
    'ليا', 'لي', 'من', 'في', 'على', 'عن', 'بتاع', 'بتاعت', 'بتاعه', 'الي', 'انا', 'شويه', 'كام',
    'قولي', 'وريني', 'شغل', 'اسم', 'مغني', 'مطرب', 'فنان', 'البوم', 'تراكات', 'تراك', 'حط', 'رتب',
    'زي', 'كده', 'ايه', 'هو', 'هي', 'ال', 'و', 'او', 'شي', 'حاجات', 'مقطوعات', 'مقطوعه'];

  var MOODS = [
    { key: 'هادي', dir: -1, words: ['هادي', 'هاديه', 'هادى', 'هدوء', 'بهدوء', 'ساكن', 'ساكنه', 'رايق', 'رايفه', 'رايقه', 'ناعم', 'ناعمه', 'لاونج'] },
    { key: 'قبل النوم', dir: -1, words: ['نوم', 'للنوم', 'قبل النوم', 'تنويم', 'مريح', 'مريحه'] },
    { key: 'للدراسة', dir: -1, words: ['دراسه', 'للدراسه', 'مذاكره', 'للمذاكره', 'تركيز', 'للتركيز', 'قرايه', 'شغل', 'للشغل', 'مكتب'] },
    { key: 'حزين', dir: -1, words: ['حزين', 'حزينه', 'كئيب', 'كئيبه', 'مكتئب', 'وجع', 'دموع', 'زعل'] },
    { key: 'رومانسي', dir: -1, words: ['رومانسي', 'رومانسيه', 'عاطفي', 'عاطفيه', 'حب', 'غرام', 'حنون'] },
    { key: 'سريع', dir: 1, words: ['سريع', 'سريعه', 'سرعه', 'حماس', 'حماسي', 'حماسيه', 'طاقه', 'انرجي', 'نار', 'عالي', 'عاليه'] },
    { key: 'للتمرين', dir: 1, words: ['تمرين', 'للتمرين', 'جيم', 'رياضه', 'اجري', 'جري', 'كارديو'] },
    { key: 'رقص', dir: 1, words: ['رقص', 'دبكه', 'مهرجان', 'افراح', 'فرح', 'احتفال', 'بارتي'] },
    { key: 'طريق', dir: 0, words: ['طريق', 'سفر', 'مشوار', 'عربيه', 'سواقه', 'رحله'] },
    { key: 'قديم', dir: 0, words: ['قديم', 'قديمه', 'كلاسيك', 'زمن', 'طرب', 'سبعينات', 'تمانينات', 'تسعينات'] }
  ];

  var GENRE_HI = ['rock', 'metal', 'dance', 'house', 'techno', 'rap', 'hip hop', 'hiphop', 'trap', 'edm', 'punk', 'drum', 'bass', 'electro', 'club', 'remix'];
  var GENRE_LO = ['ambient', 'classical', 'acoustic', 'ballad', 'slow', 'lofi', 'lo-fi', 'chill', 'piano', 'sad', 'soft', 'sleep', 'jazz', 'instrumental'];

  function words(query) {
    return norm(query).split(' ').filter(function (w) { return w && STOP.indexOf(w) === -1; });
  }

  function energyOf(track) {
    var hay = norm([track.title, track.artist, track.album, track.genre, track.fileName].join(' '));
    var score = 0;
    GENRE_HI.forEach(function (k) { if (hay.indexOf(k) !== -1) score += 1; });
    GENRE_LO.forEach(function (k) { if (hay.indexOf(k) !== -1) score -= 1; });
    if (score > 0) return 1;
    if (score < 0) return -1;
    return 0;
  }

  function search(query, tracks) {
    var q = norm(query);
    if (!q) return { ids: null, label: '', note: '', kind: 'none' };

    var toks = words(query);
    var moods = [];
    MOODS.forEach(function (m) {
      for (var i = 0; i < m.words.length; i++) {
        var w = norm(m.words[i]);
        if (w && (' ' + q + ' ').indexOf(' ' + w + ' ') !== -1) { moods.push(m); break; }
      }
    });

    var scored = tracks.map(function (t) {
      var hay = norm([t.title, t.artist, t.album, t.genre, t.fileName].join(' '));
      var text = 0;
      toks.forEach(function (w) {
        if (hay.indexOf(w) !== -1) text += w.length >= 4 ? 3 : 2;
      });
      if (q.length > 2 && hay.indexOf(q) !== -1) text += 4;
      var e = energyOf(t);
      var moodHit = 0;
      moods.forEach(function (m) {
        if (m.dir === 0) return;
        if (e === m.dir) moodHit += 2;
        else if (e === 0) moodHit += 0.5;
      });
      return { t: t, text: text, mood: moodHit, e: e };
    });

    var dir = 0;
    moods.forEach(function (m) { if (m.dir !== 0) dir = m.dir; });

    var kept = scored.filter(function (s) {
      if (toks.length === 0 && moods.length === 0) return true;
      if (s.text > 0) return true;
      if (moods.length && dir !== 0) return s.mood > 0;
      return moods.length > 0;
    });

    if (dir !== 0) {
      kept.sort(function (a, b) {
        if (a.text !== b.text) return b.text - a.text;
        return dir > 0 ? b.e - a.e : a.e - b.e;
      });
    } else {
      kept.sort(function (a, b) { return b.text - a.text || b.mood - a.mood; });
    }

    var label = moods.map(function (m) { return m.key; }).join(' · ');
    var note;
    if (!kept.length) note = 'مفيش حاجة عندك تطابق ده.';
    else if (label && dir < 0) note = 'رتبتهم من الهادي للسريع.';
    else if (label && dir > 0) note = 'رتبتهم من السريع للهادي.';
    else if (label) note = 'دي اللي عندك في الاتجاه ده.';
    else if (toks.length) note = 'دوّرت على «' + toks.join(' ') + '».';
    else note = '';

    return {
      ids: kept.map(function (s) { return s.t.id; }),
      label: label,
      note: note,
      kind: label ? 'mood' : 'text'
    };
  }

  /* ------------------------------------------------------------------
     Seam: هنا مكان نداء الموديل لو حبيت تضيفه بعدين.
     التطبيق دلوقتي offline بالكامل: الدالة دي مش بتتنادى ومفيش أي شبكة.
     لو عايز موديل: خليها ترجع {ids, label, note} بنفس الشكل، وخلّي
     interpretAsync() تفضّلها لما تكون متاحة.
     ------------------------------------------------------------------ */
  function interpretWithModel() {
    return Promise.resolve(null);
  }

  function interpretAsync(query, tracks) {
    return interpretWithModel(query, tracks).then(function (r) {
      return r && r.ids ? r : search(query, tracks);
    });
  }

  global.NL = { search: search, interpretAsync: interpretAsync, norm: norm, energyOf: energyOf };
})(window);
