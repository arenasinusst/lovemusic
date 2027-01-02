// 主画面、全屏、唱片。各个面板在 panels.js
(function (LM) {
  'use strict';
  function $(sel) { return document.querySelector(sel); }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  // 造一个元素。文字一律走 textContent，歌名里带网页代码也只会原样显示
  function h(tag, props, children) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'class') e.className = props[k]; else if (k === 'text') e.textContent = props[k];
      else if (k === 'on') e.addEventListener('click', props[k]); else e.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function icon(name, filled) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    s.setAttribute('class', 'icon' + (filled ? ' filled' : '')); u.setAttribute('href', '#i-' + name); s.appendChild(u);
    return s;
  }
  function pill(text, fn, on, ic) { return h('button', {class: 'pill' + (on ? ' on' : ''), on: fn}, [ic && icon(ic), h('span', {text: text})]); }
  function setText(e, text) { if (e.textContent !== text) e.textContent = text; }
  function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + s % 60; }

  var toastTimer;
  function toast(text) {
    var t = $('#toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 4000);
  }
  // 自己的接口都很快；歌词站偶尔慢，15 秒不回就算没有
  function getJSON(url) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 15000);
    return fetch(url, {signal: ctl.signal, credentials: 'omit', referrerPolicy: url.indexOf('googleapis') > 0 ? 'strict-origin-when-cross-origin' : 'no-referrer'}).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (body) { return {status: r.status, body: body}; });
    }).finally(function () { clearTimeout(t); });
  }
  var memory = {};
  var storage = {      // localStorage 整个不能用时（隐私设置），至少这一次能用
    getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return k in memory ? memory[k] : null; } },
    setItem: function (k, v) { memory[k] = v; localStorage.setItem(k, v); }
  };

  var store = LM.store.create({storage: storage, now: function () { return new Date(); }, onFull: function () { setTimeout(function () { toast('存不下了，请先导出备份'); }, 0); }});
  var radio, player, floating;
  var mode = 'normal';
  var PALETTES = [
    ['white', '月光白', '#fff'], ['sakura', '樱花粉', '#ffb8d6'], ['ice', '冰川蓝', '#8cedff'], ['lemon', '柠檬黄', '#fff273'], ['mint', '薄荷绿', '#99ffcc'],
    ['sunset', '落日', 'linear-gradient(90deg,#ffc74d,#ff7359,#ff599e)'], ['aurora', '极光', 'linear-gradient(90deg,#66ffbf,#59ccff,#bf80ff)'],
    ['rainbow', '彩虹', 'linear-gradient(90deg,#ff453a,#ff9f0a,#ffd60a,#30d158,#64d2ff,#0a84ff,#bf5af2)']];

  // ---- 歌词 ----
  var lyric = {id: '', state: 'none', lines: [], autoRate: 1, index: -1, found: null, title: ''};
  var cover = {id: '', url: ''};
  function timing(id) { var t = store.getTiming(id || lyric.id); t.autoRate = lyric.autoRate; return t; }
  function chooseLyrics() {
    var c = LM.lyrics.choose(lyric.found.candidates, {rawTitle: lyric.title, script: lyric.found.script, videoDuration: radio.duration});
    lyric.state = c.state; lyric.lines = c.lines; lyric.autoRate = c.autoRate; lyric.checked = radio.duration > 0;
    fillLines();
  }
  function followSong() {
    var s = radio.current;
    if (!s || !s.rawTitle || (s.id === lyric.id && s.rawTitle === lyric.title)) {
      if (s && s.id === lyric.id && lyric.found && !lyric.checked && radio.duration > 0) chooseLyrics();      // 时长到了再挑一次更准的版本
      if (s && s.id !== lyric.id && lyric.state !== 'none') { lyric = {id: '', state: 'none', lines: [], autoRate: 1, index: -1, found: null, title: ''}; fillLines(); }
      return;
    }
    var mine = lyric = {id: s.id, title: s.rawTitle, state: 'searching', lines: [], autoRate: 1, index: -1, found: null};
    fillLines();
    LM.lyrics.find(s, getJSON).then(function (r) { if (lyric === mine) { mine.found = r; chooseLyrics(); } });
  }
  function followCover() {
    var s = radio.current;
    if (mode !== 'record' || !s || cover.id === s.id) return;
    cover = {id: s.id};
    var mine = cover, img = $('#cover'), shot = 'https://i.ytimg.com/vi/' + s.id + '/mqdefault.jpg';
    img.onerror = function () { if (img.src !== shot) img.src = shot; };
    img.src = shot;
    LM.lyrics.findCover(s, getJSON).then(function (u) { if (u && cover === mine) img.src = u; });
  }
  // 歌词列表（唱片模式和歌词面板共用）
  var lists = [];
  function lyricMessage() { return {searching: '正在找歌词…', plainOnly: '这首只找到没有时间的歌词', notFound: '这首没有找到歌词'}[lyric.state] || ''; }
  function fillLines() {
    lists.forEach(function (l) {
      l.el.textContent = ''; l.shown = -2;
      if (lyric.state !== 'found') { l.el.appendChild(h('p', {class: 'none', text: lyricMessage()})); return; }
      lyric.lines.forEach(function (line, i) { l.el.appendChild(h(l.onTap ? 'button' : 'div', {class: 'line', text: line.text || '♪', on: function () { if (l.onTap) l.onTap(i); }})); });
      l.el.scrollTop = 0;
    });
  }
  function addList(el, onTap) {
    var l = {el: el, onTap: onTap, shown: -2, touched: 0};
    function touch() { l.touched = Date.now(); }
    ['touchmove', 'wheel'].forEach(function (n) { el.addEventListener(n, touch, {passive: true}); });
    lists.push(l); fillLines();
    return function () { lists = lists.filter(function (x) { return x !== l; }); };
  }
  function showLine(l, i) {
    if (l.shown === i || !l.el.offsetParent) return;
    var old = l.el.querySelector('.on'), cur = l.el.children[i];
    if (old) old.classList.remove('on');
    l.shown = i;
    if (!cur) return;
    cur.classList.add('on');
    if (Date.now() - l.touched > 4000) l.el.scrollTo({top: cur.offsetTop - l.el.offsetTop - l.el.clientHeight / 2 + cur.offsetHeight / 2, behavior: 'smooth'});
  }
  function look() {
    var id = store.getPref('lyricPalette', 'sunset'), p = PALETTES.filter(function (x) { return x[0] === id; })[0] || PALETTES[0];
    return {karaoke: store.getPref('lyricStyle', 'karaoke') === 'karaoke', color: p[2].charAt(0) === '#' ? 'linear-gradient(' + p[2] + ',' + p[2] + ')' : p[2]};
  }
  var lookNow = look();
  function drawLyrics() {
    if (document.hidden) return;
    var show = false, p = {index: -1, progress: 0};
    if (lyric.state === 'found' && radio.current && radio.current.id === lyric.id) {
      p = LM.lyrics.position(lyric.lines, LM.lyrics.lyricTime(radio.timeAt(new Date()), timing()));
      show = true;
    }
    var on = store.getPref('lyricsOn', true) && mode !== 'record' && !!radio.current;
    if ($('#float').hidden === on) { $('#float').hidden = !on; if (on) floating.refresh(); }
    if (on) {
      if (show) {
        var a = lyric.lines[p.index], b = lyric.lines[p.index + 1];
        floating.render(a ? a.text || '♪' : '♪', b ? b.text : '', p.progress, lookNow);
      } else floating.render(lyricMessage(), '', 1, lookNow);
    }
    lists.forEach(function (l) { if (lyric.state === 'found') showLine(l, p.index); });
  }

  // ---- 位置 ----
  function layout() {      // 要在造播放器之前先叫一次：YouTube 按一开始的大小摆画面
    document.body.style.setProperty('--h', innerHeight + 'px');
    var box = $('#player-box'), r = mode === 'full' ? {left: 0, top: 0, width: innerWidth, height: innerHeight} : $(mode === 'record' ? '#record-slot' : '#video-slot').getBoundingClientRect();
    box.style.transform = 'translate(' + r.left + 'px,' + r.top + 'px)'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
    var hint = $('#tap-hint'); hint.style.transform = 'translate(' + (r.left + r.width / 2) + 'px,' + (r.top + r.height * 0.72) + 'px) translateX(-50%)';
    lists.forEach(function (l) { l.shown = -2; });       // 大小变了，歌词重新居中
    if (floating) floating.refresh();
  }
  function letGo() { floating.release(); scrub = null; document.body.classList.remove('dragging'); }
  function setMode(m) { letGo(); mode = m; document.body.dataset.mode = m; layout(); followCover(); draw(); drawLyrics(); }

  // ---- 进度条 ----
  var seeks = [], scrub = null;
  function makeSeek(el) {
    var cur = h('span', {text: '0:00'}), end = h('span', {text: '--:--'}), fill = h('div', {class: 'fill'}), slide = h('div', {class: 'slide'}, [h('div', {class: 'knob'})]);
    var track = h('div', {class: 'track'}, [h('div', {class: 'rail'}), fill, slide]);
    [cur, track, end].forEach(function (x) { el.appendChild(x); });
    function at(e) { var r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); }
    track.addEventListener('pointerdown', function (e) { if (!(radio.duration > 0)) return; try { track.setPointerCapture(e.pointerId); } catch (x) {} document.body.classList.add('dragging'); scrub = at(e); drawSeek(); });
    track.addEventListener('pointermove', function (e) { if (scrub !== null) { scrub = at(e); drawSeek(); } });
    function up(e) {
      if (scrub === null) return;
      var t = scrub * radio.duration; scrub = null; document.body.classList.remove('dragging');
      if (e.type === 'pointerup') radio.seek(t);
      drawSeek();
    }
    track.addEventListener('pointerup', up); track.addEventListener('pointercancel', up); track.addEventListener('lostpointercapture', up);
    seeks.push({el: el, cur: cur, end: end, fill: fill, slide: slide});
  }
  function drawSeek() {
    var d = radio.duration, f = scrub !== null ? scrub : d > 0 ? Math.min(1, radio.position / d) : 0;
    seeks.forEach(function (s) {
      if (!s.el.offsetParent) return;
      setText(s.cur, mmss(scrub !== null ? scrub * d : radio.position)); setText(s.end, d > 0 ? mmss(d) : '--:--');
      s.fill.style.transform = 'scaleX(' + f.toFixed(4) + ')'; s.slide.style.transform = 'translateX(' + (f * 100).toFixed(2) + '%)';
    });
  }

  // ---- 频道、文件夹 ----
  function longPress(el, onTap, onLong) {
    var timer = null, fired = false;
    function cancel() { clearTimeout(timer); timer = null; }
    el.addEventListener('pointerdown', function () { fired = false; cancel(); timer = setTimeout(function () { fired = true; onLong(); }, 500); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { el.addEventListener(n, cancel); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('click', function () { if (!fired) onTap(); fired = false; });
  }
  var channelsKey = '';
  function drawChannels() {
    var list = LM.channels.today(store.pinned, radio.channel.id, new Date());
    var key = [radio.channel.id, radio.channel.name, store.pinned.join(), list.map(function (c) { return c.id; }).join()].join('|');
    if (key === channelsKey) return;
    channelsKey = key;
    var nav = $('#channels'), left = nav.scrollLeft; nav.textContent = '';
    function add(c) { nav.appendChild(pill(c.name, function () { radio.select(c); }, c.id === radio.channel.id)); }
    add(LM.channels.personal); add(LM.channels.hearts); add(LM.channels.piano);
    if (radio.channel.id.indexOf('folder:') === 0) nav.appendChild(pill(radio.channel.name, function () {}, true));
    nav.appendChild(h('span', {class: 'sep'}));
    list.forEach(function (c) {
      var pinned = store.pinned.indexOf(c.id) >= 0, b = h('button', {class: 'pill' + (c.id === radio.channel.id ? ' on' : '')}, [pinned && icon('pin'), h('span', {text: c.name})]);
      longPress(b, function () { radio.select(c); }, function () { store.togglePin(c.id); toast(pinned ? '“' + c.name + '”不再固定' : '“' + c.name + '”固定在频道栏了'); });
      nav.appendChild(b);
    });
    nav.scrollLeft = left;
  }
  function newFolder(song) {
    var name = prompt('文件夹名字，比如：跑步、睡前、摇滚'), f = name && store.addFolder(name);
    if (f && song) { store.toggleInFolder(song, f.id); toast('已收藏，放进“' + f.name + '”'); }
    return f;
  }
  var foldersKey = '';
  function drawFolders() {
    var s = radio.current, fav = s && store.favorites.filter(function (f) { return f.id === s.id; })[0];
    var key = JSON.stringify([s && s.id, store.folders, fav && fav.folders]);
    if (key === foldersKey) return;
    foldersKey = key;
    var box = $('#folders'); box.textContent = '';
    if (!s) return;
    box.appendChild(h('span', {class: 'label', text: '放进文件夹：'}));
    store.folders.forEach(function (f) { box.appendChild(pill(f.name, function () { store.toggleInFolder(s, f.id); }, !!fav && (fav.folders || []).indexOf(f.id) >= 0)); });
    box.appendChild(pill('＋新建', function () { newFolder(s); }));
  }

  // ---- 刷新画面：只改变了的地方 ----
  function setButton(b, ic, text, on) { var u = b.querySelector('use'); if (u.getAttribute('href') !== '#i-' + ic) u.setAttribute('href', '#i-' + ic); setText(b.querySelector('span'), text); b.classList.toggle('on', !!on); }
  function sleepText() { var z = radio.sleep; return !z ? '定时' : z.song ? '放完就停' : '剩 ' + mmss((z.at - Date.now()) / 1000); }
  function draw() {
    if (!radio || !floating) return;
    var s = radio.current, d = s ? LM.songs.display(s) : {title: '', artist: ''}, fav = !!s && store.isFavorite(s.id);
    all('.song .title').forEach(function (e) { setText(e, d.title); }); all('.song .artist').forEach(function (e) { setText(e, d.artist); });
    setText($('#status'), radio.status);
    $('#tap-hint').hidden = !radio.needsTap || !radio.online;
    setText($('#tap-hint'), s ? '点一下视频，继续放歌' : '点一下视频，开始放歌');
    document.body.classList.toggle('playing', radio.isPlaying);
    all('[data-do=toggle]').forEach(function (b) { setButton(b, radio.isPlaying ? 'pause' : 'play', radio.isPlaying ? '暂停' : '播放'); });
    all('[data-do=heart]').forEach(function (b) { setButton(b, 'heart', fav ? '已收藏' : '收藏', fav); });
    setText($('#b-sleep span'), sleepText()); $('#b-sleep').classList.toggle('on', !!radio.sleep);
    setText($('#b-favs span'), '我的收藏' + (store.favorites.length ? ' ' + store.favorites.length : ''));
    drawSeek(); drawChannels(); drawFolders(); followSong(); followCover();
  }

  // ---- 面板 ----
  var closing = null;
  function openPanel(id) {
    closePanel();
    var p = LM.panels[id], body = $('#panel-body');
    $('#panel').classList.toggle('small', !!p.small); $('#panel-title').textContent = p.title;
    body.textContent = ''; body.scrollTop = 0; $('#shade').hidden = false; $('#panel').hidden = false;
    closing = p.open(body, LM.ui) || null;
  }
  function closePanel() { if (closing) closing(); closing = null; $('#panel').hidden = true; $('#shade').hidden = true; $('#panel-body').textContent = ''; }

  var actions = {
    dislike: function () { radio.dislike(); }, toggle: function () { radio.togglePlay(); }, next: function () { radio.next(); },
    heart: function () { if (radio.current) store.toggleFavorite(radio.current); },
    lyrics: function () { openPanel('lyrics'); }, record: function () { setMode('record'); }
  };

  LM.ui = {h: h, pill: pill, icon: icon, toast: toast, openPanel: openPanel, closePanel: closePanel, getJSON: getJSON, newFolder: newFolder, addList: addList, mmss: mmss, palettes: PALETTES,
    store: store, lyric: function () { return lyric; }, timing: timing, setTitle: function (t) { $('#panel-title').textContent = t; },
    relook: function () { lookNow = look(); drawLyrics(); }, drawLyrics: drawLyrics};

  layout();
  player = LM.player.create('player', function (m) { if (radio) radio.handle(m); });
  radio = LM.radio.create({store: store, player: player, now: function () { return new Date(); }, random: Math.random, onChange: draw});
  floating = LM.floating.attach($('#float'), {getMode: function () { return mode; }, store: store,
    getHome: function () { var r = $('#lyric-home').getBoundingClientRect(); return r.width ? {x: 0.5, y: (r.top + r.height / 2) / innerHeight} : null; },
    onDrag: function (on) { document.body.classList.toggle('dragging', on); }});
  LM.ui.radio = radio; LM.ui.floating = floating;

  all('.seek').forEach(makeSeek);
  all('[data-do]').forEach(function (b) { b.addEventListener('click', actions[b.dataset.do]); });
  ['sleep', 'search', 'favs', 'guide'].forEach(function (k) { $('#b-' + k).addEventListener('click', function () { openPanel(k); }); });
  $('#b-full').addEventListener('click', function () { setMode('full'); });
  $('#b-exit-full').addEventListener('click', function () { setMode('normal'); });
  $('#b-exit-record').addEventListener('click', function () { setMode('normal'); });
  $('#b-close').addEventListener('click', closePanel); $('#shade').addEventListener('click', closePanel);
  addList($('#record-lyrics'), null);
  store.onChange(function () { draw(); });
  // 手指点到视频（别的网站的画面）时，这个网页会失去焦点：靠它分清“用户点了视频”和“视频自己停了”。再把焦点拿回来，下次还能认出
  window.addEventListener('blur', function () {
    setTimeout(function () { var f = document.activeElement; if (!f || f.tagName !== 'IFRAME') return; radio.videoTouched(); f.blur(); window.focus(); }, 0);
  });
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 300); });
  window.addEventListener('online', function () { radio.setOnline(true); });
  window.addEventListener('offline', function () { radio.setOnline(false); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) letGo(); radio.setVisible(!document.hidden); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });      // 两指捏合只改歌词大小，不放大网页
  setInterval(function () { radio.tick(); }, 1000);
  setInterval(drawLyrics, 80);
  layout();
  radio.start();
  if (navigator.onLine === false) radio.setOnline(false);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(function () {});
})(this.LM = this.LM || {});
