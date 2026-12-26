// 搜歌：粘贴 YouTube 链接直接放；填了自己的 Google 钥匙就能按歌名搜
(function (LM) {
  'use strict';
  function parseLink(text) {
    var m = /(?:youtu\.be\/|(?:^|[\/.\s])(?:youtube\.com|youtube-nocookie\.com)\/(?:shorts\/|embed\/|live\/|v\/|watch\?(?:[^\s#]*&)?v=))([\w-]{11})(?![\w-])/.exec(text || '');
    return m ? m[1] : null;
  }
  var ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'"};
  function plain(s) { return String(s || '').replace(/&(amp|lt|gt|quot|#39);/g, function (_, e) { return ENTITIES[e]; }); }

  function run(query, key, getJSON) {
    var url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=20&q=' + encodeURIComponent(query) + '&key=' + encodeURIComponent(key);
    return getJSON(url).then(function (r) {
      if (r.status === 200 && r.body && Array.isArray(r.body.items)) {
        return {items: r.body.items.filter(function (x) { return x && x.id && x.id.videoId && x.snippet; }).map(function (x) {
          return {id: x.id.videoId, title: plain(x.snippet.title), channel: plain(x.snippet.channelTitle)};
        })};
      }
      var e = r.body && r.body.error && r.body.error.errors && r.body.error.errors[0], reason = e && e.reason || '';
      if (r.status === 429 || /quota|limitExceeded/i.test(reason)) return {error: 'quota'};
      return {error: r.status >= 400 && r.status < 500 ? 'badkey' : 'network'};
    }).catch(function () { return {error: 'network'}; });
  }
  LM.search = {parseLink: parseLink, run: run};
})(this.LM = this.LM || {});
