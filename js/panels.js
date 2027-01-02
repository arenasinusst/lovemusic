// 各个面板：我的收藏、歌词设置、搜索、定时、使用指南。每个面板的 open(body, ui) 返回一个“关掉时要做的事”
(function (LM) {
  'use strict';
  var P = LM.panels = {};

  function songRow(ui, song, extra, onGo) {
    var h = ui.h, d = LM.songs.display(song);
    return h('div', {class: 'item'}, [
      h('button', {class: 'go', on: onGo}, [h('img', {src: 'https://i.ytimg.com/vi/' + song.id + '/mqdefault.jpg', loading: 'lazy', alt: ''}),
        h('span', {class: 'text'}, [h('b', {text: d.title || '（没有歌名）'}), h('small', {text: extra.note || d.artist})])])
    ].concat(extra.buttons || []));
  }

  // ---- 我的收藏 ----
  function when(iso) {
    var d = new Date(iso), now = new Date(), t = d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(), y = new Date(now.getTime() - 86400000);
    return (d.toDateString() === now.toDateString() ? '今天 ' : d.toDateString() === y.toDateString() ? '昨天 ' : (d.getMonth() + 1) + '月' + d.getDate() + '日 ') + t;
  }
  function exportFile(ui) {
    var n = new Date(), name = 'Love music 收藏备份 ' + LM.channels.dayKey(n) + '.json', file = new File([ui.store.exportJSON()], name, {type: 'application/json'});
    if (navigator.canShare && navigator.canShare({files: [file]})) {
      navigator.share({files: [file]}).catch(function (e) { if (e.name !== 'AbortError') download(); });
    } else download();
    function download() {
      var a = ui.h('a', {href: URL.createObjectURL(file), download: name});
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    }
  }
  P.favs = {title: '我的收藏', open: function (body, ui) {
    var h = ui.h, pill = ui.pill, store = ui.store, radio = ui.radio, tab = 'all', opened = '', limit = 100;
    var input = h('input', {type: 'file', accept: '.json,application/json', hidden: ''});
    input.addEventListener('change', function () {
      var f = input.files[0], reader = new FileReader();
      if (!f) return;
      reader.onload = function () {
        try {
          var n = store.importJSON(String(reader.result));
          ui.toast('新增 ' + n.favorites + ' 首收藏、' + n.folders + ' 个文件夹、' + n.banned + ' 首不喜欢的歌。原来的都还在。');
        } catch (e) { ui.toast('这个文件不是 Love music 的备份'); }
      };
      reader.onerror = function () { ui.toast('这个文件读不出来，请再选一次'); };
      reader.readAsText(f); input.value = '';
    });
    var top = h('div', {class: 'wrap'}), box = h('div');
    [h('div', {class: 'wrap'}, [pill('导入收藏', function () { input.click(); }), pill('导出收藏', function () { exportFile(ui); }), input]), top, box,
      h('p', {class: 'note version', text: 'Love music 网页版 · 版本 ' + LM.VERSION})].forEach(function (e) { body.appendChild(e); });

    function go(song) { return function () { ui.closePanel(); radio.playSong(song, '正在播放收藏…'); }; }
    function more(id) { return h('button', {class: 'pill round', 'aria-label': '更多', on: function () { opened = opened === id ? '' : id; draw(); }}, [h('span', {text: '⋯'})]); }
    function row(song, id, note, menu, buttons) {
      box.appendChild(songRow(ui, song, {note: note, buttons: (buttons || []).concat(menu ? [more(id)] : [])}, go(song)));
      if (menu && opened === id) box.appendChild(h('div', {class: 'menu'}, menu()));
    }
    function each(list, fn) {
      list.slice(0, limit).forEach(fn);
      if (list.length > limit) box.appendChild(pill('再显示 100 首（共 ' + list.length + '）', function () { limit += 100; draw(); }));
    }
    function draw() {
      var folder = store.folders.filter(function (f) { return f.id === tab; })[0];
      if (!folder && ['all', 'history', 'banned', 'trash'].indexOf(tab) < 0) tab = 'all';
      top.textContent = ''; box.textContent = '';
      function chip(id, text) { top.appendChild(pill(text, function () { tab = id; opened = ''; limit = 100; draw(); body.scrollTop = 0; }, tab === id)); }
      chip('all', '全部 ' + store.favorites.length);
      store.folders.forEach(function (f) { chip(f.id, f.name + ' ' + store.songsIn(f.id).length); });
      top.appendChild(pill('＋新建文件夹', function () { var f = ui.newFolder(); if (f) { tab = f.id; draw(); } }));
      chip('history', '最近播放 ' + store.history.length); chip('banned', '不喜欢 ' + store.banned.length); chip('trash', '垃圾桶 ' + store.removed.length);

      if (tab === 'all' || folder) {
        var songs = store.songsIn(folder ? folder.id : null);
        box.appendChild(h('div', {class: 'wrap'}, [
          songs.length ? pill(folder ? '把“' + folder.name + '”当电台放' : '播放红心电台', function () { ui.closePanel(); if (folder) radio.playFolder(folder); else radio.select(LM.channels.hearts); }, true) : null,
          folder && pill('改名', function () { var n = prompt('文件夹名字', folder.name); if (n) store.renameFolder(folder.id, n); }),
          folder && pill('删除文件夹', function () { if (confirm('删除文件夹“' + folder.name + '”？里面的歌不会删，还在“全部”里。')) store.deleteFolder(folder.id); })]));
        box.appendChild(h('p', {class: 'note', text: songs.length ? '点一首就放，放完接着放相似的歌。' : folder ? '这个文件夹还是空的。放歌时点歌名下面的文件夹名字，就能放进来。' : '还没有收藏。听到喜欢的歌就点 ❤️。'}));
        each(songs, function (s) {
          row(s, s.id, null, function () {
            return store.folders.map(function (f) { return pill(f.name, function () { store.toggleInFolder(s, f.id); }, (s.folders || []).indexOf(f.id) >= 0); })
              .concat([pill('取消收藏', function () { store.toggleFavorite(s); ui.toast('已放进垃圾桶，30 天内能恢复'); })]);
          });
        });
      } else if (tab === 'history') {
        box.appendChild(h('p', {class: 'note', text: store.history.length ? '电台放过的歌，最多记 300 首。点 ♡ 收藏。' : '还没有播放记录。'}));
        if (store.history.length) box.appendChild(pill('清空最近播放', function () { if (confirm('清空 ' + store.history.length + ' 条最近播放？不影响收藏。')) store.clearHistory(); }));
        each(store.history, function (x) {
          var fav = store.isFavorite(x.song.id);
          row(x.song, x.id, LM.songs.display(x.song).artist + ' · ' + when(x.playedAt), function () { return [pill('删掉这一条', function () { store.removeHistory(x.id); })]; },
            [h('button', {class: 'pill round', 'aria-label': fav ? '取消收藏' : '收藏', on: function () { store.toggleFavorite(x.song); }}, [h('span', {text: fav ? '❤️' : '♡'})])]);
        });
      } else if (tab === 'banned') {
        box.appendChild(h('p', {class: 'note', text: store.banned.length ? '这些歌电台不会再放。' : '没有不喜欢的歌。'}));
        each(store.banned, function (s) { row(s, s.id, null, null, [pill('恢复', function () { store.unban(s.id); })]); });
      } else {
        box.appendChild(h('p', {class: 'note', text: store.removed.length ? '最近 30 天取消收藏的歌，到期自动删除。' : '垃圾桶是空的。取消收藏的歌会在这里放 30 天。'}));
        if (store.removed.length) box.appendChild(pill('清空垃圾桶', function () { if (confirm('彻底删除 ' + store.removed.length + ' 首？清空以后就找不回来了。')) store.emptyTrash(); }));
        each(store.removed, function (r) {
          row(r.song, r.song.id, '还剩 ' + store.daysLeft(r) + ' 天', function () { return [pill('彻底删除', function () { if (confirm('彻底删除这首？删了就找不回来了。')) store.deleteForever(r.song.id); })]; },
            [pill('恢复', function () { store.restore(r.song.id); })]);
        });
      }
    }
    var open = true, waiting = false;
    var off = store.onChange(function () { if (!open || waiting) return; waiting = true; setTimeout(function () { waiting = false; if (open) draw(); }, 0); });
    draw();
    return function () { open = false; off(); };
  }};

  // ---- 歌词设置 ----
  P.lyrics = {title: '歌词', open: function (body, ui) {
    var h = ui.h, pill = ui.pill, store = ui.store, radio = ui.radio, list = h('div', {class: 'lines'}), box = h('div');
    body.appendChild(h('p', {class: 'note', text: '听到正在唱哪一句，就点哪一句，歌词就对上了。前后各点一句，快慢也会一起调好。'}));
    body.appendChild(list); body.appendChild(box);
    var remove = ui.addList(list, function (i) {
      var l = ui.lyric();
      if (!l.lines[i] || !radio.current || radio.current.id !== l.id) return;
      store.setTiming(l.id, LM.lyrics.align(ui.timing(), l.lines[i].time, radio.timeAt(new Date())));
      ui.drawLyrics(); draw(); ui.toast('对上了');
    });
    function shift(by) {
      var l = ui.lyric(), t = ui.timing();
      if (!l.id) return;
      t.offset = Math.max(-15, Math.min(15, t.offset + by)); store.setTiming(l.id, t); draw();
    }
    function pref(k, v) { return function () { store.setPref(k, v); ui.relook(); draw(); }; }
    function draw() {
      var t = ui.timing(), on = store.getPref('lyricsOn', true), style = store.getPref('lyricStyle', 'karaoke'), color = store.getPref('lyricPalette', 'sunset'), size = Math.round(ui.floating.size());
      box.textContent = '';
      function group(title, items) { box.appendChild(h('h3', {text: title})); box.appendChild(h('div', {class: 'wrap'}, items)); }
      group('歌词快慢', [pill('慢 0.5 秒', function () { shift(-0.5); }), h('span', {text: (t.offset > 0 ? '+' : '') + t.offset.toFixed(1) + ' 秒' + (t.anchors.length ? '，点准过 ' + t.anchors.length + ' 句' : '')}),
        pill('快 0.5 秒', function () { shift(0.5); }), pill('复原', function () { if (ui.lyric().id) store.setTiming(ui.lyric().id, {anchors: [], offset: 0}); draw(); })]);
      group('悬浮歌词', [pill('显示', pref('lyricsOn', true), on), pill('不显示', pref('lyricsOn', false), !on), pill('放回原位', function () { ui.floating.reset(); draw(); ui.toast('放回原来的位置和大小了'); })]);
      group('效果', [pill('经典', pref('lyricStyle', 'classic'), style === 'classic'), pill('卡拉OK', pref('lyricStyle', 'karaoke'), style === 'karaoke')]);
      group('颜色', ui.palettes.map(function (p) { return h('button', {class: 'swatch' + (p[0] === color ? ' on' : ''), 'aria-label': p[1], style: 'background:' + p[2], on: pref('lyricPalette', p[0])}); }));
      group('大小', [pill('小一点', function () { ui.floating.setSize(size - 4); draw(); }), h('span', {text: String(size)}), pill('大一点', function () { ui.floating.setSize(size + 4); draw(); }), h('span', {class: 'note', text: '也可以两指在歌词上捏合'})]);
    }
    draw();
    return remove;
  }};

  // ---- 搜索 ----
  var ERRORS = {quota: '今天的搜索次数用完了，明天再来。粘贴 YouTube 链接还可以放。', badkey: '钥匙不对，或者还没打开 YouTube Data API v3。请在下面检查一下。', network: '连不上 Google，请看看网络，再试一次。'};
  P.search = {title: '搜索', open: function (body, ui) {
    var h = ui.h, pill = ui.pill, store = ui.store, turn = 0;
    var input = h('input', {type: 'search', placeholder: '歌名、歌手，或粘贴 YouTube 链接', autocomplete: 'off', autocorrect: 'off'}), out = h('div'), keyBox = h('div');
    function play(song) { ui.closePanel(); ui.radio.playSong(song, '正在播放搜索的歌…'); }
    function go() {
      var q = input.value.trim(), id = LM.search.parseLink(q), key = store.getPref('searchKey', ''), mine = ++turn;
      if (!q) return;
      input.blur();
      if (id) { play({id: id, rawTitle: '', rawAuthor: ''}); return; }
      out.textContent = '';
      if (/^https?:\/\//i.test(q)) { out.appendChild(h('p', {class: 'warn', text: '这个链接里没有找到 YouTube 视频。'})); return; }
      if (!key) { out.appendChild(h('p', {class: 'warn', text: '按歌名搜要先填一把 Google 的免费钥匙，见下面。现在可以粘贴 YouTube 链接直接放。'})); return; }
      store.setPref('searches', [q].concat(store.getPref('searches', []).filter(function (x) { return x !== q; })).slice(0, 12));
      out.appendChild(h('p', {class: 'note', text: '正在搜…'}));
      LM.search.run(q, key, ui.getJSON).then(function (r) {
        if (mine !== turn) return;
        out.textContent = '';
        if (r.error) { out.appendChild(h('p', {class: 'warn', text: ERRORS[r.error]})); return; }
        if (!r.items.length) out.appendChild(h('p', {class: 'note', text: '没有搜到。'}));
        r.items.forEach(function (x) {
          var song = {id: x.id, rawTitle: x.title, rawAuthor: x.channel}, heart = h('button', {class: 'pill round', 'aria-label': '收藏', on: function () { store.toggleFavorite(song); mark(); }}, [h('span')]);
          function mark() { heart.firstChild.textContent = store.isFavorite(x.id) ? '❤️' : '♡'; }
          mark(); out.appendChild(songRow(ui, song, {buttons: [heart]}, function () { play(song); }));
        });
      });
    }
    function drawRecent() {
      out.textContent = '';
      var list = store.getPref('searches', []);
      if (list.length) out.appendChild(h('div', {class: 'wrap'}, list.map(function (q) { return pill(q, function () { input.value = q; go(); }); }).concat([pill('清除', function () { store.setPref('searches', []); drawRecent(); })])));
    }
    function drawKey() {
      keyBox.textContent = '';
      var has = !!store.getPref('searchKey', ''), field = h('input', {type: 'password', placeholder: '把钥匙粘贴到这里', autocomplete: 'off'});
      keyBox.appendChild(h('h3', {text: '搜索钥匙'}));
      keyBox.appendChild(h('p', {class: 'note', text: has ? '已经填好了。钥匙只存在这台 iPad 里，只发给 Google，不会进导出的备份。' : '不填也能粘贴链接放歌。填了 Google 的免费钥匙，就能按歌名搜，每天 100 次。钥匙只存在这台 iPad 里，只发给 Google。'}));
      if (has) { keyBox.appendChild(h('div', {class: 'wrap'}, [pill('删掉钥匙', function () { if (confirm('删掉这台 iPad 里的钥匙？')) { store.setPref('searchKey', ''); drawKey(); } })])); return; }
      keyBox.appendChild(h('div', {class: 'wrap'}, [field, pill('保存', function () { var k = field.value.trim(); if (k) { store.setPref('searchKey', k); drawKey(); ui.toast('钥匙存好了'); } })]));
      keyBox.appendChild(h('ol', {}, ['在电脑上打开 console.cloud.google.com，用自己的 Google 账号登录，新建一个项目。', '在“API 和服务”的“库”里，找到 YouTube Data API v3，点“启用”。', '在“凭据”里点“创建凭据”，选“API 密钥”。',
        '在密钥的“API 限制”里只勾 YouTube Data API v3，“网站限制”里填 ' + location.origin + '/*', '把那串密钥复制过来，粘贴到上面，点“保存”。'].map(function (t) { return h('li', {text: t}); })));
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) go(); });
    [h('div', {class: 'wrap'}, [input, pill('搜索', go, true)]), out, keyBox].forEach(function (e) { body.appendChild(e); });
    drawRecent(); drawKey();
    return function () { turn++; };
  }};

  // ---- 定时 ----
  P.sleep = {title: '睡眠定时', small: true, open: function (body, ui) {
    var h = ui.h, radio = ui.radio, left = h('p');
    function set(x) { return function () { radio.setSleep(x); ui.closePanel(); if (x) ui.toast(x === 'song' ? '这首放完就停' : x + ' 分钟后暂停'); }; }
    function draw() { var z = radio.sleep; left.textContent = !z ? '到时间会自动暂停。' : z.song ? '这首放完就停。' : '还剩 ' + ui.mmss((z.at - Date.now()) / 1000); }
    body.appendChild(left);
    body.appendChild(h('div', {class: 'wrap'}, [ui.pill('这首放完', set('song'))].concat([15, 30, 45, 60, 90].map(function (m) { return ui.pill(m + ' 分钟后', set(m)); }), radio.sleep ? [ui.pill('取消定时', set(null), true)] : [])));
    draw(); var t = setInterval(draw, 1000);
    return function () { clearInterval(t); };
  }};

  // ---- 使用指南 ----
  P.guide = {title: '使用指南', open: function (body, ui) {
    var h = ui.h;
    function part(title, lines) { body.appendChild(h('h3', {text: title})); body.appendChild(h('ol', {}, lines.map(function (t) { return h('li', {text: t}); }))); }
    body.appendChild(h('p', {class: 'warn', text: '第一次用，请按这个顺序：先添加到主屏幕，再从图标打开，再导入收藏。Safari 里打开的和图标打开的，收藏是分开存的。'}));
    part('当 App 用', ['在 Safari 里点“分享”按钮，选“添加到主屏幕”。', '以后从主屏幕上的 Love music 图标打开，就没有地址栏，全屏也是真的满屏。', '在 iPad 的“设置 → 显示与亮度 → 自动锁定”里选“永不”，放歌时屏幕才不会自己锁上。']);
    part('把 Air 5 的收藏搬过来', ['在 Air 5 的 Love music 里打开“我的收藏”，点“备份 → 导出收藏”，存到“文件”，或者用隔空投送发过来。', '在这里打开“我的收藏”，点“导入收藏”，选那个文件。', '导入是合并，原来有的不会丢。两台 iPad 不会自动同步。']);
    part('放歌', ['每次打开，要点一下视频才会开始出声，这是 iPad 的规定。之后会一首接一首自己放。', '长按一个频道，可以把它固定在频道栏。', '锁屏或切到别的 App，歌多半会停；回来后会接着放，放不起来就点一下视频。']);
    part('悬浮歌词', ['按住歌词就能拖，放到哪里都行，视频上也可以。两指捏合改大小。', '全屏和普通画面、横屏和竖屏，位置各记各的。', '歌词挡住了按钮，就点“歌词 → 放回原位”。', '歌词早了或晚了，点“歌词”，听到哪句就点哪句。']);
    part('备份', ['收藏只存在这台 iPad 里。隔一阵子在“我的收藏”里点“导出收藏”，存一份到“文件”。']);
    body.appendChild(h('h3', {text: '播放记录'}));
    body.appendChild(h('p', {text: '歌要是自己停了，打开这里截个图，就能查原因。最新的在最上面。'}));
    body.appendChild(h('p', {style: 'white-space:pre-line;font-size:13px;opacity:.7', text: ui.radio.log.slice().reverse().join('\n') || '还没有'}));
  }};
})(this.LM = this.LM || {});
