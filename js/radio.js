// 电台的大脑：选种子、跳过、定时、卡住恢复。规则照 App 的 Radio.swift。播放本身交给 player.js
(function (LM) {
  'use strict';
  var OFFLINE = '没有网络，连上后自动继续', SLEPT = '睡眠定时到了，已暂停';

  function create(env) {
    var store = env.store, player = env.player;
    var r = {current: null, isPlaying: false, position: 0, duration: 0, channel: LM.channels.personal, status: '', needsTap: false, sleep: null, online: true};
    var positionAt = 0, ready = false, recovering = false;
    var single = null;                     // 正在放（或刚叫它放）的单首；null = 在放合辑
    var mixIndex = 0, mixCount = 0, songsThisMix = 0, autoSkips = 0, recentSeeds = [];
    var lastId = '', checkedId = '';
    var wantPlay = false;                  // 用户现在想不想听（自己按了暂停就是不想）
    var askedAt = 0, playerState = -1;     // 叫它放歌的时间；0 = 没在等
    var heard = false;                     // 播放器报过状态没有
    var lastHeard = 0, lastReload = 0, reloads = 0;
    var hidden = false, pauseWhenPlaying = false;
    var tappedAt = 0, graceUntil = 0;      // 视频自己停下的时间；回到网页后几秒内的“暂停”算系统停的
    var broken = false;                    // 断网期间歌放完了或报过错，原来那首接不上了
    var fails = 0, retryAt = 0;            // 连着多少首放不了；歇到什么时候再试

    function now() { return env.now().getTime(); }
    function changed() { env.onChange(r); }
    function pick(list) { return list[Math.min(list.length - 1, Math.floor(env.random() * list.length))]; }
    function ask() { wantPlay = true; recovering = false; pauseWhenPlaying = false; retryAt = 0; if (!askedAt || r.needsTap) askedAt = now(); r.needsTap = false; }
    function pause() { wantPlay = false; askedAt = tappedAt = graceUntil = retryAt = 0; r.needsTap = false; player.pause(); }
    function syncAvoid() { player.setAvoid(store.avoidList()); }

    function pickSeed() {
      var favs = store.favorites.map(function (s) { return s.id; }), pool = r.channel.seeds;
      if (r.channel.id === 'hearts') pool = favs;
      else if (r.channel.id === 'personal' && favs.length && env.random() < 0.5) pool = favs;   // 一半机会从收藏出发，慢慢就像你的口味
      if (!pool.length) pool = LM.channels.personal.seeds;
      var fresh = pool.filter(function (s) { return recentSeeds.indexOf(s) < 0; });
      return pick(fresh.length ? fresh : pool);
    }
    function startMix(seed) {
      seed = seed || pickSeed();
      single = null; songsThisMix = 0; mixCount = 0;
      recentSeeds = recentSeeds.concat([seed]).slice(-30);
      if (r.online) r.status = '正在调频：' + r.channel.name + '…';
      ask();
      player.loadMix(seed, Math.floor(env.random() * 7));
    }
    function jumpOrRemix() { ask(); if (player.jumpGood() < 0) startMix(); }
    function advance() {
      if (single) startMix(single.id);     // 从这首出发接着放相似的
      else if (!mixCount || mixIndex >= mixCount - 1 || songsThisMix >= 15) startMix();
      else jumpOrRemix();
    }
    function autoSkip(reason) {
      if (!r.online) { broken = true; return; }               // 断网时的报错不算数，连上再说
      if (retryAt) return;
      if (++fails >= 12) { fails = 6; askedAt = 0; retryAt = now() + 60000; r.status = '连着很多首都放不了，过一分钟再试'; return; }
      r.status = reason; lastId = '';
      if (++autoSkips >= 6) { autoSkips = 0; startMix(); } else advance();
    }

    function handleState(m) {
      var s = m.s, id = m.id || '';
      playerState = s; heard = true;
      if (m.index >= 0) mixIndex = m.index;
      if (m.count > 0) mixCount = m.count;
      r.isPlaying = s === 1;
      positionAt = now();
      if (s === 1) { askedAt = 0; reloads = 0; r.needsTap = false; wantPlay = !pauseWhenPlaying; if (r.status === SLEPT) r.status = ''; }
      if (s === 2 && !askedAt && !hidden && wantPlay) {
        if (now() < graceUntil) { graceUntil = 0; ask(); player.play(); }      // 刚回到网页：是系统停的，接着放
        else { wantPlay = false; tappedAt = now(); }                           // 用户在视频上点了暂停
      }
      if (s === 3 && !askedAt && wantPlay) askedAt = now();                    // 放到一半卡住，也归看门狗管
      if (s === 5 && askedAt) r.needsTap = true;                   // 排好了，等用户点第一下
      if (s === 1 && pauseWhenPlaying) { pauseWhenPlaying = false; pause(); r.status = SLEPT; }
      if (s === 0) {
        if (!r.online) { broken = true; askedAt = 0; return; }
        if (r.sleep && r.sleep.song === (id || lastId)) { r.sleep = null; pause(); pauseWhenPlaying = !single; r.status = SLEPT; return; }
        if (single || !mixCount || mixIndex >= mixCount - 1) advance(); else ask();     // 合辑里 YouTube 自己会接下一首
        return;
      }
      var cur = r.current;
      if (id && id === lastId && cur && cur.id === id && ((!cur.rawTitle && m.title) || (!cur.rawAuthor && m.author))) {       // 歌名、歌手后来才到，补上
        r.current = {id: id, rawTitle: cur.rawTitle || m.title, rawAuthor: cur.rawAuthor || m.author || ''};
        store.fixHistory(r.current);
        return;
      }
      if (!id || id === lastId || (s !== 1 && s !== 3 && s !== -1)) return;
      var song = {id: id, rawTitle: m.title || '', rawAuthor: m.author || ''};
      if (single && single.id === id && !song.rawTitle) { song.rawTitle = single.rawTitle; song.rawAuthor = single.rawAuthor; }
      if (!single && store.avoidList().indexOf(id) >= 0) { r.status = '跳过刚听过的'; lastId = ''; jumpOrRemix(); return; }
      lastId = id;
      r.current = song; r.position = 0; r.duration = 0;
      if (r.online) r.status = '';
      songsThisMix++;
      store.addHistory(song); store.addRecent(id); syncAvoid();
      if (r.sleep && r.sleep.song && r.sleep.song !== id) {        // “这首放完就停”没赶上结尾：下一首一开始就停
        r.sleep = null; pause(); pauseWhenPlaying = s !== 1; r.status = SLEPT;
      }
    }

    function checkSleep() {
      var z = r.sleep;
      if (!z) return;
      if (z.at ? now() < z.at : !(r.duration > 0 && r.current && r.current.id === z.song && r.duration - r.position <= 1.5)) return;
      r.sleep = null; pause(); pauseWhenPlaying = playerState === 3 || playerState === -1; r.status = SLEPT;
    }

    r.handle = function (m) {
      lastHeard = now();
      if (m.t === 'ready') {
        ready = true; syncAvoid();
        if (recovering && single) { lastId = ''; ask(); player.playOne(single.id); }
        else if (recovering) startMix(r.current && r.current.id);
      } else if (m.t === 'time') {
        r.position = m.cur; r.duration = m.dur; positionAt = now();
        checkSleep();
        if (!single && r.current && checkedId !== r.current.id && r.duration > 0) {
          checkedId = r.current.id;
          if (r.duration > r.channel.maxSeconds) { fails = 0; autoSkip('太长的合集，跳过'); } else autoSkips = fails = 0;
        }
      } else if (m.t === 'state') handleState(m);
      else if (m.t === 'busy') { if (askedAt) askedAt = now(); r.needsTap = false; }      // 在放广告，不是卡住
      else if (m.t === 'skipped') { if (wantPlay) ask(); r.status = '跳过刚听过的'; }
      else if (m.t === 'exhausted') { if (wantPlay) startMix(); }
      else if (m.t === 'error') autoSkip('这首放不了，换一首');
      changed();
    };

    r.start = function () { startMix(); changed(); };
    r.select = function (c) {
      if (c.id === 'hearts' && !store.favorites.length) r.status = '先给喜欢的歌点 ❤️，才能听红心电台';
      else { r.channel = c; store.setPref('channel', c.id); startMix(); }
      changed();
    };
    r.playSong = function (song, status) {
      single = song; lastId = ''; r.status = status; autoSkips = 0;
      ask(); player.playOne(song.id); changed();
    };
    r.playFolder = function (folder) {
      var seeds = store.songsIn(folder.id).map(function (s) { return s.id; });
      if (!seeds.length) r.status = '这个文件夹还是空的';
      else { r.channel = {id: 'folder:' + folder.id, name: folder.name, seeds: seeds, maxSeconds: 720}; startMix(); }
      changed();
    };
    r.next = function () { r.status = '下一首…'; autoSkips = fails = 0; advance(); changed(); };
    r.dislike = function () { if (!r.current) return; store.ban(r.current); syncAvoid(); r.next(); };
    r.togglePlay = function () { if (r.isPlaying) pause(); else { ask(); player.play(); } changed(); };
    r.seek = function (t) {
      t = Math.max(0, r.duration > 0 ? Math.min(t, r.duration - 1) : t);
      r.position = t; positionAt = now(); player.seek(t); changed();
    };
    r.timeAt = function (date) { return r.position + (r.isPlaying ? Math.min(500, Math.max(0, date.getTime() - positionAt)) / 1000 : 0); };
    r.setSleep = function (x) {
      r.sleep = typeof x === 'number' ? {at: now() + x * 60000} : x === 'song' && r.current ? {song: r.current.id} : null;
      changed();
    };

    function reload() {
      lastReload = lastHeard = askedAt = now(); reloads++;
      ready = heard = false; r.isPlaying = false; lastId = ''; r.needsTap = false; recovering = true; wantPlay = true;
      r.status = reloads > 3 ? '连不上 YouTube，稍后自动重试…' : '播放器卡住了，正在重新连接…';
      player.reload(reloads > 1);          // 重建过一次还不行，就排好等人点
    }
    r.tick = function () {
      checkSleep();
      if (retryAt && now() >= retryAt && r.online) startMix();
      if (askedAt && !hidden && r.online) {
        var waited = now() - askedAt;
        var blocked = playerState === 2 || playerState === 5;      // 确实是停着等人点；-1 也可能是网慢，所以还让看门狗管
        if (heard && waited > 3000 && (blocked || playerState === -1 || (playerState === 3 && reloads && waited > 8000))) r.needsTap = true;
        if (!(r.needsTap && blocked) && waited > 25000 && now() - lastHeard > 20000 && now() - lastReload > (reloads >= 3 ? 60000 : 15000)) reload();
      }
      changed();
    };
    r.setOnline = function (on) {
      if (on === r.online) return;
      r.online = on;
      if (!on) r.status = OFFLINE;
      else {
        r.status = '';
        askedAt = 0; lastHeard = now();
        if (!ready) reload();
        else if (wantPlay && broken) startMix(single ? single.id : r.current && r.current.id);
        else if (wantPlay) { if (!r.isPlaying) ask(); player.play(); }
        broken = false;
      }
      changed();
    };
    // 切走再回来：iPad 会把视频停掉，回来接着放；放不起来 3 秒后会提示点一下
    r.setVisible = function (on) {
      hidden = !on;
      if (!on && tappedAt && now() - tappedAt < 1000) wantPlay = true;       // 正要切走时停的，也是系统停的
      if (on && wantPlay) graceUntil = now() + 3000;
      if (on && wantPlay && !r.isPlaying && ready && !r.needsTap && r.online) { askedAt = 0; ask(); player.play(); }
      changed();
    };

    var saved = store.getPref('channel', 'personal');
    LM.channels.all.forEach(function (c) { if (c.id === saved && (c.id !== 'hearts' || store.favorites.length)) r.channel = c; });
    store.onChange(syncAvoid);
    lastHeard = now();
    return r;
  }
  LM.radio = {create: create};
})(this.LM = this.LM || {});
