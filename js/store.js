// 收藏、不喜欢、文件夹、垃圾桶、最近播放、歌词对时：存在这台 iPad 里。导出的文件和 App 的 Backup.swift 一样，两边能互相导
(function (LM) {
  'use strict';
  var PREFIX = 'lovemusic-', TRASH_DAYS = 30, KEEP = 300, DAY = 86400000;
  var LISTS = ['favorites', 'banned', 'folders', 'removed', 'history', 'pinned', 'recent'];
  var MAPS = ['lyricOffsets', 'lyricAnchors', 'prefs'];
  LM.VERSION = '1.0.1';

  function isObject(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function str(x) { return typeof x === 'string' ? x : ''; }
  function iso(x) {                                    // App 只认精确到秒的时间
    var d = x instanceof Date ? x : new Date(typeof x === 'string' || typeof x === 'number' ? x : NaN);
    return isNaN(d) ? null : d.toISOString().replace(/\.\d+Z$/, 'Z');
  }
  function uuid() {
    var b = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.random() * 256;
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    var h = Array.from(b).map(function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('').toUpperCase();
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
  }
  function isUUID(s) { return /^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/i.test(str(s)); }

  // 外面来的数据逐条检查，坏的返回 null
  function cleanSong(x, fallbackDate) {
    if (!isObject(x) || !/^[\w-]{11}$/.test(str(x.id))) return null;
    var s = {id: x.id, rawTitle: str(x.rawTitle), rawAuthor: str(x.rawAuthor), addedAt: iso(x.addedAt) || fallbackDate};
    if (Array.isArray(x.folders)) s.folders = x.folders.filter(function (f) { return typeof f === 'string'; });
    return s;
  }
  function cleanFolder(x) { return isObject(x) && str(x.id) && str(x.name).trim() ? {id: x.id, name: x.name} : null; }
  function cleanRemoved(x, now) {
    var s = isObject(x) && cleanSong(x.song, now), at = isObject(x) && iso(x.removedAt);
    return s && at ? {song: s, removedAt: at} : null;
  }
  function cleanPlayed(x, now) {
    var s = isObject(x) && cleanSong(x.song, now), at = isObject(x) && iso(x.playedAt);
    return s && at ? {id: isUUID(x.id) ? x.id : uuid(), song: s, playedAt: at} : null;
  }
  function cleanId(x) { return typeof x === 'string' ? x : null; }
  function each(list, fn, now) { return (Array.isArray(list) ? list : []).map(function (x) { return fn(x, now); }).filter(Boolean); }
  function cleanMap(map, ok) {
    var out = {};
    if (isObject(map)) Object.keys(map).forEach(function (k) { if (ok(map[k])) out[k] = map[k]; });
    return out;
  }
  function isNumber(x) { return typeof x === 'number' && isFinite(x); }
  function isAnchors(x) { return Array.isArray(x) && x.length > 0 && x.length % 2 === 0 && x.every(isNumber); }
  var CLEAN = {favorites: cleanSong, banned: cleanSong, folders: cleanFolder, removed: cleanRemoved, history: cleanPlayed, pinned: cleanId, recent: cleanId};

  function has(list, id) { return list.some(function (x) { return (x.song || x).id === id; }); }
  function without(list, id) { return list.filter(function (x) { return (x.song || x).id !== id; }); }

  function create(env) {
    var s = {}, listeners = [], full = false;
    function nowISO() { return iso(env.now()); }
    function read(key) { try { return JSON.parse(env.storage.getItem(PREFIX + key)); } catch (e) { return null; } }
    function save() {
      Array.prototype.forEach.call(arguments, function (key) {
        try { env.storage.setItem(PREFIX + key, JSON.stringify(s[key])); }
        catch (e) { if (!full) { full = true; env.onFull(); } }
      });
      listeners.forEach(function (fn) { fn(); });
    }
    LISTS.forEach(function (k) { s[k] = each(read(k), CLEAN[k], nowISO()); });
    s.lyricOffsets = cleanMap(read('lyricOffsets'), isNumber);
    s.lyricAnchors = cleanMap(read('lyricAnchors'), isAnchors);
    s.prefs = cleanMap(read('prefs'), function () { return true; });
    var fresh = s.removed.filter(function (r) { return env.now() - new Date(r.removedAt) < TRASH_DAYS * DAY; });
    if (fresh.length !== s.removed.length) { s.removed = fresh; save('removed'); }

    function liveFolders(list) { return (list || []).filter(function (id) { return s.folders.some(function (f) { return f.id === id; }); }); }
    function addFavorite(song, folders) {
      var old = s.removed.filter(function (r) { return r.song.id === song.id; })[0], f = cleanSong(song, nowISO());
      if (!f || has(s.favorites, f.id)) return;
      f.addedAt = nowISO(); f.folders = liveFolders(folders || (old && old.song.folders));
      s.removed = without(s.removed, f.id);
      s.favorites = [f].concat(s.favorites);
    }
    function removeFavorite(id) {
      s.favorites.forEach(function (f) { if (f.id === id) s.removed = [{song: f, removedAt: nowISO()}].concat(without(s.removed, id)); });
      s.favorites = without(s.favorites, id);
    }

    s.onChange = function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; };
    s.isFavorite = function (id) { return has(s.favorites, id); };
    s.toggleFavorite = function (song) {
      if (s.isFavorite(song.id)) removeFavorite(song.id); else addFavorite(song);
      save('favorites', 'removed');
    };
    s.ban = function (song) {
      var b = cleanSong(song, nowISO());
      if (b && !has(s.banned, b.id)) { b.addedAt = nowISO(); delete b.folders; s.banned = [b].concat(s.banned); }
      removeFavorite(song.id);
      save('banned', 'favorites', 'removed');
    };
    s.unban = function (id) { s.banned = without(s.banned, id); save('banned'); };
    s.restore = function (id) {
      var r = s.removed.filter(function (x) { return x.song.id === id; })[0];
      if (!r) return;
      s.banned = without(s.banned, id);
      if (s.isFavorite(id)) s.removed = without(s.removed, id); else addFavorite(r.song, r.song.folders);
      save('banned', 'favorites', 'removed');
    };
    s.deleteForever = function (id) { s.removed = without(s.removed, id); save('removed'); };
    s.emptyTrash = function () { s.removed = []; save('removed'); };
    s.daysLeft = function (r) { return Math.max(1, TRASH_DAYS - Math.floor((env.now() - new Date(r.removedAt)) / DAY)); };

    s.addFolder = function (name) {
      name = str(name).trim();
      if (!name) return null;
      var f = {id: uuid(), name: name};
      s.folders = s.folders.concat([f]); save('folders');
      return f;
    };
    s.renameFolder = function (id, name) {
      name = str(name).trim();
      if (name) s.folders.forEach(function (f) { if (f.id === id) f.name = name; });
      save('folders');
    };
    s.deleteFolder = function (id) {
      s.folders = s.folders.filter(function (f) { return f.id !== id; });
      s.favorites.forEach(function (x) { x.folders = liveFolders(x.folders); });
      save('folders', 'favorites');
    };
    s.toggleInFolder = function (song, folderId) {
      addFavorite(song);
      s.favorites.forEach(function (x) {
        if (x.id !== song.id) return;
        var list = x.folders || [];
        x.folders = list.indexOf(folderId) >= 0 ? list.filter(function (f) { return f !== folderId; }) : list.concat([folderId]);
      });
      save('favorites', 'removed');
    };
    s.songsIn = function (folderId) {
      return folderId ? s.favorites.filter(function (x) { return (x.folders || []).indexOf(folderId) >= 0; }) : s.favorites;
    };

    s.addHistory = function (song) {
      var c = cleanSong(song, nowISO());
      if (!c || (s.history[0] && s.history[0].song.id === c.id)) return;
      delete c.folders;
      s.history = [{id: uuid(), song: c, playedAt: nowISO()}].concat(s.history).slice(0, KEEP);
      save('history');
    };
    s.fixHistory = function (song) {                     // 刚开始放时 YouTube 可能还没给歌名，后来补上
      var h = s.history[0];
      if (!h || h.song.id !== song.id) return;
      h.song.rawTitle = str(song.rawTitle); h.song.rawAuthor = str(song.rawAuthor);
      save('history');
    };
    s.removeHistory = function (id) { s.history = s.history.filter(function (h) { return h.id !== id; }); save('history'); };
    s.clearHistory = function () { s.history = []; save('history'); };
    s.addRecent = function (id) { s.recent = s.recent.concat([id]).slice(-KEEP); save('recent'); };
    s.togglePin = function (id) {
      s.pinned = s.pinned.indexOf(id) >= 0 ? s.pinned.filter(function (p) { return p !== id; }) : s.pinned.concat([id]);
      save('pinned');
    };
    s.avoidList = function () {
      var out = {};
      s.banned.forEach(function (b) { out[b.id] = 1; });
      s.recent.forEach(function (id) { if (!s.isFavorite(id)) out[id] = 1; });
      return Object.keys(out);
    };

    s.getPref = function (key, fallback) { return Object.prototype.hasOwnProperty.call(s.prefs, key) ? s.prefs[key] : fallback; };
    s.setPref = function (key, value) { s.prefs[key] = value; save('prefs'); };
    s.getTiming = function (id) {
      var flat = s.lyricAnchors[id] || [], a = [];
      for (var i = 0; i < flat.length; i += 2) a.push([flat[i], flat[i + 1]]);
      return {anchors: a, offset: s.lyricOffsets[id] || 0};
    };
    s.setTiming = function (id, t) {
      delete s.lyricOffsets[id]; delete s.lyricAnchors[id];
      if (t.offset) s.lyricOffsets[id] = t.offset;
      if (t.anchors.length) s.lyricAnchors[id] = t.anchors.reduce(function (out, p) { return out.concat(p); }, []);
      ['lyricOffsets', 'lyricAnchors'].forEach(function (k) { var ks = Object.keys(s[k]); if (ks.length > 500) delete s[k][ks[0]]; });
      save('lyricOffsets', 'lyricAnchors');
    };

    s.exportJSON = function () {
      return JSON.stringify({format: 1, app: 'Love music', appVersion: 'web ' + LM.VERSION, exportedAt: nowISO(), favorites: s.favorites, folders: s.folders,
        banned: s.banned, removed: s.removed, pinned: s.pinned, history: s.history, lyricOffsets: s.lyricOffsets, lyricAnchors: s.lyricAnchors}, null, 2);
    };
    // 合并，不删已有的。先全部检查完再动手，坏文件不会弄坏现有的
    s.importJSON = function (text) {
      var b, now = nowISO();
      try { b = JSON.parse(text); } catch (e) { throw new Error('bad-backup'); }
      if (!isObject(b) || b.app !== 'Love music' || (b.favorites !== undefined && !Array.isArray(b.favorites))) throw new Error('bad-backup');
      var added = {favorites: 0, folders: 0, banned: 0}, idMap = {};
      each(b.folders, cleanFolder).forEach(function (f) {
        var mine = s.folders.filter(function (x) { return x.name === f.name; })[0];
        if (!mine) { mine = f; s.folders = s.folders.concat([f]); added.folders++; }
        idMap[f.id] = mine.id;
      });
      function mapFolders(list) { return (list || []).map(function (id) { return idMap[id]; }).filter(Boolean); }
      each(b.favorites, cleanSong, now).forEach(function (x) {
        var mine = s.favorites.filter(function (f) { return f.id === x.id; })[0];
        x.folders = mapFolders(x.folders);
        if (!mine) { s.favorites = s.favorites.concat([x]); added.favorites++; return; }
        mine.folders = (mine.folders || []).concat(x.folders.filter(function (id) { return (mine.folders || []).indexOf(id) < 0; }));
      });
      s.favorites = s.favorites.slice().sort(function (x, y) { return new Date(y.addedAt) - new Date(x.addedAt); });
      each(b.banned, cleanSong, now).forEach(function (x) {
        if (!has(s.banned, x.id) && !s.isFavorite(x.id)) { s.banned = s.banned.concat([x]); added.banned++; }
      });
      each(b.removed, cleanRemoved, now).forEach(function (r) {
        r.song.folders = mapFolders(r.song.folders);
        if (!has(s.removed, r.song.id) && !s.isFavorite(r.song.id)) s.removed = s.removed.concat([r]);
      });
      each(b.pinned, cleanId).forEach(function (p) { if (s.pinned.indexOf(p) < 0) s.pinned = s.pinned.concat([p]); });
      var seen = {};
      s.history = s.history.concat(each(b.history, cleanPlayed, now))
        .sort(function (x, y) { return new Date(y.playedAt) - new Date(x.playedAt); })
        .filter(function (h) { var k = h.song.id + h.playedAt; if (seen[k] || seen[h.id]) return false; seen[k] = seen[h.id] = 1; return true; })
        .slice(0, KEEP);
      function fill(mine, theirs) { Object.keys(theirs).forEach(function (k) { if (!(k in mine)) mine[k] = theirs[k]; }); }
      fill(s.lyricOffsets, cleanMap(b.lyricOffsets, isNumber));
      fill(s.lyricAnchors, cleanMap(b.lyricAnchors, isAnchors));
      save('folders', 'favorites', 'banned', 'removed', 'pinned', 'history', 'lyricOffsets', 'lyricAnchors');
      return added;
    };
    return s;
  }
  LM.store = {create: create};
})(this.LM = this.LM || {});
