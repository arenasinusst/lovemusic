// 从 YouTube 的标题里拆出歌名和歌手、判断文字、比较歌名。规则照 App 的 Radio.swift 和 Lyrics.swift
(function (LM) {
  'use strict';
  var CJK = /[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/;
  var OPEN = /[【《「『〈\[]/;
  var NOISE = ['官方完整版', '官方版', '官方', '完整版', '高畫質', '高画质', '高清', '動態歌詞', '动态歌词', '歌詞版', '歌词版', '歌詞', '歌词', '中字', '字幕'];
  var hansMap = null;

  function squeeze(s) { return s.split(' ').filter(Boolean).join(' '); }

  // 只留中日韩文字，词之间留一个空格
  function cjkOnly(s) {
    var out = '', gap = false;
    Array.from(s).forEach(function (c) {
      if (CJK.test(c)) { if (gap && out) out += ' '; out += c; gap = false; } else gap = true;
    });
    NOISE.forEach(function (n) { out = out.split(n).join(''); });
    return squeeze(out);
  }

  function cjkParts(rawTitle, author, title, artist) {
    if (!CJK.test(rawTitle)) return null;
    var noParen = rawTitle.replace(/\([^)]*\)|（[^）]*）/g, ' ');
    var who = cjkOnly(author) || cjkOnly(artist), t = '', m, inside;
    var bracket = /[【《「『〈\[]([^】》」』〉\]]+)[】》」』〉\]]/g;
    while (!t && (m = bracket.exec(noParen))) {
      inside = cjkOnly(m[1]);
      if (inside && inside !== who) t = inside;
    }
    if (!t) { inside = cjkOnly(title); if (inside && inside !== who) t = inside; }
    if (!t) {
      var rest = cjkOnly(noParen);
      if (who) rest = rest.split(who).join(' ');
      t = squeeze(rest);
    }
    if (!t) return null;
    var at = noParen.search(OPEN);
    if (at >= 0) { var before = cjkOnly(noParen.slice(0, at)); if (before && before !== t) who = before; }
    return {title: t, artist: who};
  }

  function display(song) {
    var raw = song.rawTitle || '', author = song.rawAuthor || '';
    var t = raw.replace(/\s*[(\[【][^)\]】]*(official|video|audio|lyric|mv|m\/v|4k|hd|remaster|visualizer)[^)\]】]*[)\]】]/gi, '')
      .replace(/\s*\|\s*official.*$/gi, '').trim();
    var seps = [' - ', ' – ', ' — ', ' | '];
    for (var i = 0; i < seps.length; i++) {
      var at = t.indexOf(seps[i]);
      if (at >= 0) {
        var a = t.slice(0, at).trim(), s = t.slice(at + seps[i].length).trim();
        if (a && s) return {title: s, artist: a};
      }
    }
    ['VEVO', ' - Topic', ' Official', 'Official', 'Music'].forEach(function (x) {
      if (author.length > x.length && author.slice(-x.length) === x) author = author.slice(0, -x.length).trim();
    });
    var c = cjkParts(raw, song.rawAuthor || '', t, author);
    if (c) return {title: c.title, artist: author};
    return {title: t || raw, artist: author};
  }

  function toHans(s) {
    if (!hansMap) {
      hansMap = {};
      for (var i = 0; i < LM.hans.from.length; i++) hansMap[LM.hans.from[i]] = LM.hans.to[i];
    }
    return s.replace(/[\u4e00-\u9fff]/g, function (c) { return hansMap[c] || c; });
  }
  function norm(s) {
    return toHans((s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')).replace(/[^\p{L}\p{N}]/gu, '');
  }
  function matches(a, b) {
    var x = norm(a), y = norm(b);
    return !!x && !!y && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0);
  }

  function scriptOf(s) {
    var n = {han: 0, kana: 0, hangul: 0, cyrillic: 0, latin: 0};
    Array.from(s || '').slice(0, 800).forEach(function (c) {
      if (/[\u3040-\u30ff]/.test(c)) n.kana++;
      else if (/[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/.test(c)) n.hangul++;
      else if (/[\u4e00-\u9fff\u3400-\u4dbf]/.test(c)) n.han++;
      else if (/[\u0400-\u04ff]/.test(c)) n.cyrillic++;
      else if (/[A-Za-z\u00c0-\u024f]/.test(c)) n.latin++;
    });
    if (n.kana > 0 && n.kana * 5 >= n.han) return 'kana';      // 日文里有汉字也有假名
    var m = Math.max(n.han, n.hangul, n.cyrillic);
    if (m === 0 || m * 3 < n.latin) return 'latin';
    if (m === n.hangul) return 'hangul';
    if (m === n.han) return n.kana > 0 ? 'kana' : 'han';
    return 'cyrillic';
  }
  LM.songs = {display: display, cjkParts: cjkParts, scriptOf: scriptOf, toHans: toHans, matches: matches};
})(this.LM = this.LM || {});
