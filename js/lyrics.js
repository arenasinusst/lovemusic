// 找带时间轴的歌词（lrclib.net）和专辑封面（iTunes），算“视频放到几秒 = 歌词第几秒”。规则照 App 的 Lyrics.swift
(function (LM) {
  'use strict';
  var S = LM.songs;
  function synced(c) { return (c && typeof c.syncedLyrics === 'string') ? c.syncedLyrics : ''; }
  function anySynced(list) { return list.some(synced); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function parseLRC(text) {
    var out = [];
    text.split(/\r?\n/).forEach(function (raw) {
      var re = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g, times = [], end = 0, m;
      while ((m = re.exec(raw))) { times.push(Number(m[1]) * 60 + Number(m[2].replace(':', '.'))); end = re.lastIndex; }
      times.forEach(function (t) { out.push({time: t, text: raw.slice(end).trim()}); });
    });
    return out.sort(function (a, b) { return a.time - b.time; });
  }

  // timing = {anchors: [[视频秒, 歌词秒]…按时间排好], offset: 手动快慢, autoRate: 加速版自动算的速度}
  function slope(p, q) { return q[0] - p[0] > 1 ? clamp((q[1] - p[1]) / (q[0] - p[0]), 0.7, 1.4) : 1; }
  function lyricTime(t, timing) {
    var a = timing.anchors, base;
    if (!a.length) base = t * timing.autoRate;
    else if (a.length === 1) base = a[0][1] + (t - a[0][0]) * timing.autoRate;
    else {
      var i = 0;
      while (i < a.length - 2 && t > a[i + 1][0]) i++;
      base = a[i][1] + (t - a[i][0]) * slope(a[i], a[i + 1]);
    }
    return base + timing.offset;
  }
  function videoTime(l, timing, duration) {
    var lo = 0, hi = Math.max(duration, l * 2 + 120);
    for (var i = 0; i < 50; i++) { var mid = (lo + hi) / 2; if (lyricTime(mid, timing) < l) lo = mid; else hi = mid; }
    return hi;
  }
  // “现在唱的就是这句”。人听到再按下去大约晚 0.25 秒
  function align(timing, lineTime, t) {
    var v = Math.max(0, t - 0.25);
    var a = timing.anchors.filter(function (p) { return Math.abs(p[0] - v) > 6 && (p[0] < v) === (p[1] < lineTime); });
    a = a.concat([[v, lineTime]]).slice(-8).sort(function (x, y) { return x[0] - y[0]; });
    return {anchors: a, offset: 0, autoRate: timing.autoRate};
  }
  function position(lines, t) {
    var lo = 0, hi = lines.length - 1, i = -1;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (lines[mid].time <= t) { i = mid; lo = mid + 1; } else hi = mid - 1; }
    if (i < 0) return {index: -1, progress: 0};
    var next = i + 1 < lines.length ? lines[i + 1].time : lines[i].time + 5;
    return {index: i, progress: clamp((t - lines[i].time) / clamp((next - lines[i].time) * 0.92, 0.6, 8), 0, 1)};
  }

  function choose(candidates, o) {
    var list = candidates.filter(synced), best = null, bestScore = Infinity;
    var none = {state: candidates.some(function (c) { return c && c.plainLyrics; }) ? 'plainOnly' : 'notFound', lines: [], autoRate: 1};
    list.forEach(function (c) {
      var score = o.videoDuration > 0 && c.duration ? Math.abs(c.duration - o.videoDuration) : 0;
      if (o.script !== 'latin' && S.scriptOf(synced(c)) !== o.script) score += 1000;     // 免得拿到罗马音版
      if (score < bestScore) { best = c; bestScore = score; }
    });
    if (!best) return none;
    var lines = parseLRC(synced(best)), rate = 1;
    if (!lines.length) return none;
    if (/sped\s*up|speed\s*up|slowed|nightcore|加速|降速|慢速/i.test(o.rawTitle) && o.videoDuration > 0 && best.duration > 0) {
      var r = best.duration / o.videoDuration;
      if (Math.abs(r - 1) > 0.04) rate = clamp(r, 0.6, 1.6);
    }
    return {state: 'found', lines: lines, autoRate: rate};
  }

  function url(base, params) {
    return base + '?' + Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  }
  function bareTitle(t) { return t.replace(/\s*[(\[【（][^)\]】）]*[)\]】）]/g, '').trim(); }
  function cleanArtist(a) { return a.replace(/\s*(vevo|official|- topic)$/i, ''); }

  // 一步一步找，哪一步找到带时间轴的就停
  function steps(list) {
    var found = [];
    return list.reduce(function (p, step) {
      return p.then(function () {
        if (anySynced(found)) return;
        return step().then(function (r) { found = found.concat(r); });
      });
    }, Promise.resolve()).then(function () { return found; });
  }
  function find(song, getJSON) {
    var d = S.display(song), raw = song.rawTitle || '', artist = cleanArtist(d.artist), bare = bareTitle(d.title);
    var cjk = S.cjkParts(raw, song.rawAuthor || '', d.title, d.artist);
    function ask(params, ok) {
      return getJSON(url('https://lrclib.net/api/search', params)).then(function (r) {
        return (r && Array.isArray(r.body) ? r.body : []).filter(function (c) { return c && (!ok || ok(c)); });
      }).catch(function () { return []; });
    }
    var list = [];
    if (cjk) {
      var t = cjk.title, a = cjk.artist, simple = S.toHans(t);
      var same = function (c) { return S.matches(c.trackName, t) && (!a || S.matches(c.artistName, a) || S.matches(c.artistName, d.artist)); };
      if (a) {
        list.push(function () { return ask({track_name: t, artist_name: a}); }, function () { return ask({q: a + ' ' + t}, same); });
      } else if (d.artist) list.push(function () { return ask({q: d.artist + ' ' + t}, function (c) { return S.matches(c.trackName, t); }); });
      list.push(function () { return ask({track_name: t}, same); });
      if (simple !== t) list.push(function () { return ask({q: S.toHans(a) + ' ' + simple}, same); });
    }
    if (d.title) {
      list.push(function () { return ask({track_name: d.title, artist_name: artist}); });
      if (bare && bare !== d.title) list.push(function () { return ask({track_name: bare, artist_name: artist}); });
      list.push(function () { return ask({q: artist + ' ' + d.title}, function (c) { return S.matches(c.trackName, d.title); }); });
      list.push(function () { return ask({q: d.title}, function (c) { return S.matches(c.trackName, d.title) && S.matches(c.artistName, artist); }); });
    }
    return steps(list).then(function (found) { return {candidates: found, script: S.scriptOf(cjk ? cjk.title : raw)}; });
  }

  function findCover(song, getJSON) {
    var d = S.display(song), cjk = S.cjkParts(song.rawTitle || '', song.rawAuthor || '', d.title, d.artist) || d;
    var title = bareTitle(cjk.title), artist = cleanArtist(cjk.artist);
    var country = {han: 'TW', kana: 'JP', hangul: 'KR'}[S.scriptOf(title + artist)] || 'US';
    return getJSON(url('https://itunes.apple.com/search', {term: artist + ' ' + title, media: 'music', entity: 'song', limit: 8, country: country})).then(function (r) {
      var list = (r && r.body && Array.isArray(r.body.results) ? r.body.results : []).filter(function (x) { return x && S.matches(x.trackName, title); });
      var hit = list.filter(function (x) { return S.matches(x.artistName, artist); })[0] || list[0];
      var art = hit && hit.artworkUrl100;
      return typeof art === 'string' && art.indexOf('https://') === 0 ? art.replace('100x100bb', '600x600bb') : null;
    }).catch(function () { return null; });
  }
  LM.lyrics = {parseLRC: parseLRC, lyricTime: lyricTime, videoTime: videoTime, align: align, position: position, choose: choose, find: find, findCover: findCover};
})(this.LM = this.LM || {});
