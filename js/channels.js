// 频道和种子歌：照抄 App 的 Channels.swift。电台从种子歌出发，用 YouTube 的合辑（RD + 视频编号）接上相似的歌
(function (LM) {
  'use strict';
  function ch(id, name, seeds, minutes) { return {id: id, name: name, seeds: seeds ? seeds.split(' ') : [], maxSeconds: (minutes || 12) * 60}; }
  var genres = [
    ch('pop', '流行', 'JGwWNGJdvx8 YQHsXMglC9A 4NRXx6U8ABQ OPf0YbXqDm0 450p7goxZqg lp-EO5I60KA RgKAFK5djSk CevxZvSJLk8 nfWlot6h_JM e-ORhEE9VVg H5v3kku4y6Q 2Vv-BfVoq4g SlPhMPnQ58k hLQl3WQQoQ0 2vjPBrBU-TM hT_nvWreIhg ZbZSe6N_BXs 8UVNT4wvIGY'),
    ch('rock', '摇滚', 'fJ9rUzIMcZQ hTWKbfoikeg 1w7OgIMMRc4 HgzGwKwLmgM v2AC41dglnM 8SbUC-UaAxE lDK9QqIzhwk 1lyu1KKwC74 bx1Bh8ZvH84 kXYiU_JCYtU 0J2QdDbelmY bpOSxM0rNPM tAGnKpE4NCI ktvTqknDobU 7wtfhZwyrcc'),
    ch('oldies', '经典老歌', 'Zi_XLOBDo_Y djV11Xbc914 dQw4w9WgXcQ 9jK-NcRmVcw FTQbiNvZqaY 3JWTaaS7LdU 4fndeDfaWCg btPJPFnesV4'),
    ch('electronic', '电子', '60ItHLz5WEA IcrbM1l_BoI 5NV6Rdv1a3I gCYcHz2k5x0 YqeW9_5kURI PT2_F-1esPk'),
    ch('hiphop', '嘻哈', 'uelHwf8o7_U YVkUvmDQ3HY _Yhyp-_hX2s RubBzkZzpUA uxpDa-c-4Mc'),
    ch('latin', '拉丁', 'kJQP7kiw5Fk pRpeEdMmmQ0 DUT5rEU6pqM Rht7rBHuXW8'),
    ch('chill', '爵士 · 轻音乐', 'tO4dxvguQDk vmDDOFXSgAs A3yCcXgbKrE ZZcuSBouhVA zqNTltOGh5c RBumgq5yVrA', 20),
    ch('classical', '古典', '4Tr0otuiQuU 9E6b3swbnWg CvFH_6DNRCY NlprozGcs80', 25),
    ch('chinese', '华语', 'DYptgVvkVLQ bu7nU9Mhpyo'),
    ch('soul', '灵魂 · R&B', 'hwZNL7QVJjE S-cbOl96RFM KUmZp8pR1uc TJAfLE39ZZ8 Urdlvw0SSEc bnVUHWCynig adLGHcj_fmA'),
    ch('country', '乡村', '8AHCfZTRGiI Ixrje2rXLMA 7hx4gdlfamo 1vrEljMfXYo'),
    ch('folk', '民谣', '4zLfCnGVeL4 zvCBSSwgtg4 ghb6eDopW8I rGKfrgqWcv0 RBumgq5yVrA tbNlMtqrYS0'),
    ch('metal', '金属', 'CD-E-LDc384 CSvFpBOe8eY tAGnKpE4NCI kXYiU_JCYtU'),
    ch('kpop', '韩流', 'gdZLi9oWNZg IHNzOHi8sJs 9bZkp7q19f0'),
    ch('jpop', '日语', 'x8VYWazR5mE SX_ViT4Ra7k'),
    ch('reggae', '雷鬼', '69RdQFDuYPI zaGUr6wzyT8 zXt56MB-3vc'),
    ch('disco', '迪斯科 · 放克', 'fNFzfwLM72c Gs069dndIYk xFrGuyw1V8s OPf0YbXqDm0 5NV6Rdv1a3I'),
    ch('film', '电影原声', 'RxabLA7UQ9k WNIPqafd4As RgKAFK5djSk', 15),
    ch('french', '法语', 'VHoT4N43jK8 oiKj0Z_Xnjc')
  ];
  // 网页版自己加的，App 没有：每天都在频道栏里，不参加轮换，免得和 App 的轮换对不上
  // 合辑会混进电影配乐和流行钢琴，所以只放这份 2027-01-02 逐首核对过曲名的古典曲目单（only）
  var piano = ch('piano', '钢琴', '4Tr0otuiQuU WNcsUNKlAKw wfF0zHeU3Zs YGRO05WcNDk WJ8RVjm49hE LdH1hSWGFGU S-Xm7s9eGxU MBOa-2b4uQQ tV5U8kVYS88 zucBfXpCA6s SrcOcKYQX3c -Bxpm0EmOMU FxhbAGwEYGQ cykgz9nIRtI b1wUNBxCsxc Y7UTWYO25Y4 WVsGf1ag6Us FZ651tNXp0Y uVxZzDC5aZI TL0xzp4zzBE EvNsPyp5O2I S8YhDR2fOUg Gus4dnQuiGk n2Tru4Qa3pc 3fhKaAX5dOc TQEpknjUeZg ThTU04p3drM UIXe7H52UkA BuN3yCmHb_U SCm9O2KNEX4 vJpAIOFN5WQ s_ST3hzMsVE sm9jjWcQGKs xUB-qW3Prc0 9AuzJ2GBCGw qLLbg3KHdAo vO4e0_D_p_c F6A7b-8QoL4 NJ8b-l1MfhA 6jSLH9CDPPQ Vufvc_BhGgU _GBExxogN9k 6O3AxPCyAjE PErbSeBCjdY r3LkTRYum4w RerGNR0Yesc jTDPm73mFxE xIqx0MOsNfo', 25);
  piano.only = true;
  var personal = ch('personal', '私人电台', '');
  genres.forEach(function (c) { personal.seeds = personal.seeds.concat(c.seeds); });
  var hearts = ch('hearts', '红心电台', '');
  var DAILY = 8;      // 频道栏一共显示几个风格频道（固定的 + 每天轮换的）

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // 64 位 FNV-1a，和 App 一样；这里只会用到英文字母和数字
  var PRIME = BigInt('0x100000001b3'), BASIS = BigInt('0xcbf29ce484222325');
  function fnv(s) {
    var h = BASIS;
    for (var i = 0; i < s.length; i++) h = BigInt.asUintN(64, (h ^ BigInt(s.charCodeAt(i))) * PRIME);
    return h;
  }
  // 今天的风格频道：先放固定的，其余按日期挑；正在听的今天轮换掉了也留着
  function today(pinned, currentId, date) {
    var fixed = [], key = dayKey(date);
    pinned.forEach(function (id) { genres.forEach(function (c) { if (c.id === id) fixed.push(c); }); });
    var rest = genres.filter(function (c) { return pinned.indexOf(c.id) < 0; })
      .map(function (c) { return {c: c, h: fnv(key + c.id)}; })
      .sort(function (a, b) { return a.h < b.h ? -1 : a.h > b.h ? 1 : 0; })
      .map(function (x) { return x.c; });
    var list = fixed.concat(rest.slice(0, Math.max(3, DAILY - fixed.length)));
    genres.forEach(function (c) { if (c.id === currentId && list.indexOf(c) < 0) list.splice(fixed.length, 0, c); });
    return list;
  }
  LM.channels = {personal: personal, hearts: hearts, piano: piano, genres: genres, all: [personal, hearts, piano].concat(genres), dayKey: dayKey, today: today};
})(this.LM = this.LM || {});
