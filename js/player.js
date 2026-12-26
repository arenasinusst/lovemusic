// 只有这个文件碰 YouTube 播放器。照 App 的 PlayerView.swift
(function (LM) {
  'use strict';
  function create(boxId, onEvent) {
    var yt = null, ready = false, avoid = {}, pending = null, timer = null, loadingAPI = false, recued = false;
    var primed = false;        // 放起来过一次没有。旧 iPad 上第一次必须由手指直接点视频，之后程序才能自己换歌

    function goodIndex(from) {
      var pl = yt.getPlaylist() || [];
      for (var i = from; i < pl.length; i++) if (!avoid[pl[i]]) return i;
      return -1;
    }
    function run(cmd) {        // 没准备好就只记住最后一个
      if (!ready) { pending = cmd; return; }
      if (cmd.seed) {
        recued = false;
        var o = {list: 'RD' + cmd.seed, listType: 'playlist', index: cmd.index};
        if (primed) yt.loadPlaylist(o); else yt.cuePlaylist(o);
      } else if (primed) yt.loadVideoById(cmd.id); else yt.cueVideoById(cmd.id);
    }
    function onState(e) {
      var s = e.data, d = yt.getVideoData() || {}, pl = yt.getPlaylist() || [], i = yt.getPlaylistIndex(), n;
      if (s === 1) {
        primed = true;
        try { yt.unloadModule('captions'); yt.unloadModule('cc'); } catch (x) {}      // 关掉 YouTube 的字幕，用我们的歌词
      }
      if (s === 5 && pl.length && !recued && avoid[pl[i]]) {                            // 排好的第一首刚听过：换成后面能放的
        n = goodIndex(i + 1); recued = true;
        if (n > 0) { yt.cuePlaylist(pl, n); return; }
      }
      if ((s === -1 || s === 3 || s === 1) && pl.length && d.video_id && avoid[d.video_id]) {
        n = goodIndex(i + 1);
        if (n >= 0) { yt.playVideoAt(n); onEvent({t: 'skipped'}); } else onEvent({t: 'exhausted'});
        return;
      }
      if (s === 0 && pl.length && i + 1 < pl.length) {
        n = goodIndex(i + 1);
        if (n < 0) { onEvent({t: 'exhausted'}); return; }
        if (n > i + 1) { yt.playVideoAt(n); return; }
      }
      if (s === -1 && !primed) return;         // 第一次只是排好，还没放，不算听过
      onEvent({t: 'state', s: s, id: d.video_id || '', title: d.title || '', author: d.author || '', index: i, count: pl.length});
    }
    function build() {
      var box = document.getElementById(boxId), el = document.createElement('div');
      box.textContent = ''; box.appendChild(el);
      yt = new YT.Player(el, {
        width: '100%', height: '100%',
        playerVars: {playsinline: 1, controls: 0, rel: 0, iv_load_policy: 3, cc_load_policy: 0, fs: 0, disablekb: 1, origin: location.origin},
        events: {
          onReady: function () { ready = true; onEvent({t: 'ready'}); if (pending) { var c = pending; pending = null; run(c); } },
          onStateChange: onState,
          onError: function (e) { onEvent({t: 'error', code: e.data}); }
        }
      });
    }
    function load() {
      if (window.YT && YT.Player) { build(); return; }
      window.onYouTubeIframeAPIReady = build;
      if (loadingAPI) return;
      loadingAPI = true;
      var s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = function () { loadingAPI = false; s.remove(); };      // 没网：等 reload 再试
      document.head.appendChild(s);
    }
    timer = setInterval(function () {
      if (ready && yt.getPlayerState && yt.getPlayerState() === 1) onEvent({t: 'time', cur: yt.getCurrentTime() || 0, dur: yt.getDuration() || 0});
    }, 250);
    load();

    return {
      loadMix: function (seed, index) { run({seed: seed, index: index}); },
      playOne: function (id) { run({id: id}); },
      play: function () { if (ready) yt.playVideo(); },
      pause: function () { if (ready) yt.pauseVideo(); },
      seek: function (t) { if (ready) yt.seekTo(t, true); },
      setAvoid: function (ids) { avoid = {}; ids.forEach(function (id) { avoid[id] = 1; }); },
      jumpGood: function () {
        if (!ready) return -1;
        var n = goodIndex(yt.getPlaylistIndex() + 1);
        if (n >= 0) yt.playVideoAt(n);
        return n;
      },
      reload: function () {
        ready = false;
        try { if (yt) yt.destroy(); } catch (e) {}
        yt = null; loadingAPI = !!window.YT;
        load();
      }
    };
  }
  LM.player = {create: create};
})(this.LM = this.LM || {});
