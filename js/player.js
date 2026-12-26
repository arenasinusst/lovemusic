// 只有这个文件碰 YouTube 播放器。照 App 的 PlayerView.swift
(function (LM) {
  'use strict';
  function create(boxId, onEvent) {
    var yt = null, ready = false, avoid = {}, pending = null, timer = null, loadingAPI = false, recued = false;
    var accepted = '';         // 已经交给电台、算“正在放”的那首：它马上会进“最近听过”，不能因此又跳掉
    var turn = 0;              // 第几个播放器，旧的发来的消息不理
    var primed = false;        // 放起来过一次没有。旧 iPad 上第一次必须由手指直接点视频，之后程序才能自己换歌

    var asked = null, cues = 0;    // 最后一个命令；它排好了几次
    var lastCur = 0;               // 上次看到的播放时间，用来认广告

    // YouTube 刚打开时会自己把同一首连排两次，这时点它必报错误 2、一直黑着。等一秒再排一次就好
    function settle() {
      var cmd = asked, mine = turn;
      setTimeout(function () {
        if (mine !== turn || cmd !== asked || primed || !ready || yt.getPlayerState() !== 5) return;
        var pl = yt.getPlaylist() || [];
        if (!cmd.seed) yt.cueVideoById(cmd.id); else if (pl.length) yt.cuePlaylist(pl, yt.getPlaylistIndex());
      }, 1000);
    }
    function goodIndex(from) {
      var pl = yt.getPlaylist() || [];
      for (var i = from; i < pl.length; i++) if (!avoid[pl[i]]) return i;
      return -1;
    }
    function jump(n) { accepted = ''; yt.playVideoAt(n); }
    function run(cmd) {        // 没准备好就只记住最后一个
      if (!ready) { pending = cmd; return; }
      accepted = ''; asked = cmd; cues = 0;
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
        if (n > 0) { yt.cuePlaylist(pl, n); cues = 2; settle(); return; }
      }
      if (s === 5 && !primed && ++cues === 2) settle();
      if (s === -1 && !primed) return;         // 第一次只是排好，还没放，不算听过
      if ((s === -1 || s === 3 || s === 1) && pl.length && d.video_id && d.video_id !== accepted && avoid[d.video_id]) {
        n = goodIndex(i + 1);
        if (n >= 0) { jump(n); onEvent({t: 'skipped'}); } else onEvent({t: 'exhausted'});
        return;
      }
      onEvent({t: 'state', s: s, id: d.video_id || '', title: d.title || '', author: d.author || '', index: i, count: pl.length});
      if (d.video_id) accepted = d.video_id;
      if (s === 0 && pl.length && i + 1 < pl.length) {      // 先让电台知道放完了，再看下一首要不要跳
        n = goodIndex(i + 1);
        if (n < 0) onEvent({t: 'exhausted'}); else if (n > i + 1) { jump(n); onEvent({t: 'skipped'}); }
      }
    }
    function build() {
      var box = document.getElementById(boxId), el = document.createElement('div'), mine = ++turn;
      box.textContent = ''; box.appendChild(el);
      yt = new YT.Player(el, {
        width: '100%', height: '100%',
        playerVars: {playsinline: 1, controls: 0, rel: 0, iv_load_policy: 3, cc_load_policy: 0, fs: 0, disablekb: 1, origin: location.origin},
        events: {
          onReady: function () { if (mine !== turn) return; ready = true; onEvent({t: 'ready'}); if (pending) { var c = pending; pending = null; run(c); } },
          onStateChange: function (e) { if (mine === turn && ready) onState(e); },
          onError: function (e) { if (mine === turn) onEvent({t: 'error', code: e.data}); }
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
      if (!ready || !yt.getPlayerState) return;
      var s = yt.getPlayerState(), cur = yt.getCurrentTime() || 0;
      if (s === 1) onEvent({t: 'time', cur: cur, dur: yt.getDuration() || 0});
      else if (s === -1 && cur > 0 && cur !== lastCur) onEvent({t: 'busy'});      // 放广告时状态停在 -1，只有时间在走
      lastCur = cur;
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
        if (n >= 0) jump(n);
        return n;
      },
      // cue：不再自己放，排好等人点（重建一次还不行时用）
      reload: function (cue) {
        ready = false; pending = null; accepted = ''; turn++;
        if (cue) primed = false;
        try { if (yt) yt.destroy(); } catch (e) {}
        yt = null;
        if (!(window.YT && YT.Player)) { window.YT = undefined; loadingAPI = false; }      // 脚本只加载了一半，从头来
        load();
      }
    };
  }
  LM.player = {create: create};
})(this.LM = this.LM || {});
