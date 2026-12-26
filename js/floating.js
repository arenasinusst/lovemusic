// 悬浮歌词：一根手指随便拖，两指捏合改大小，松手停在哪里就是哪里。普通/全屏、横屏/竖屏各记各的
(function (LM) {
  'use strict';
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function isNumber(v) { return typeof v === 'number' && isFinite(v); }
  function clampPos(p) {
    p = p || {};
    return {x: isNumber(p.x) ? clamp(p.x, 0.05, 0.95) : 0.5, y: isNumber(p.y) ? clamp(p.y, 0.04, 0.96) : 0.5};
  }
  function clampSize(n) { return isNumber(n) ? clamp(n, 14, 90) : 30; }
  function defaults(mode) { return mode === 'full' ? {x: 0.5, y: 0.8, size: 40} : {x: 0.5, y: 0.72, size: 30}; }
  function prefKey(mode, landscape) { return 'float-' + mode + (landscape ? '-land' : '-port'); }
  function pinchSize(size, from, to) { return clampSize(from > 0 ? size * to / from : size); }

  // o = {getMode, store, getHome() -> {x, y} 或 null（普通画面里预留空位的中心）, onDrag(正在拖吗), onTapLine}
  function attach(el, o) {
    var base = el.querySelector('.base'), lit = el.querySelector('.lit'), next = el.querySelector('.next');
    var pos = {x: 0.5, y: 0.5}, size = 30, moved = false;       // moved：用户拖过，不再跟着默认位置走
    var fingers = {}, grip = null, start = null;

    function key() { return prefKey(o.getMode(), innerWidth > innerHeight); }
    function place() { el.style.transform = 'translate3d(' + (pos.x * innerWidth).toFixed(1) + 'px,' + (pos.y * innerHeight).toFixed(1) + 'px,0) translate(-50%,-50%)'; }
    function resize() { el.style.fontSize = size.toFixed(1) + 'px'; }
    function save() { o.store.setPref(key(), {x: moved ? pos.x : null, y: moved ? pos.y : null, size: size}); }
    function refresh() {
      if (grip) return;
      var d = defaults(o.getMode()), s = o.store.getPref(key(), null) || {};
      moved = isNumber(s.x) && isNumber(s.y);
      pos = clampPos(moved ? s : (o.getMode() === 'normal' && o.getHome && o.getHome()) || d);
      size = clampSize(isNumber(s.size) ? s.size : d.size);
      place(); resize();
    }
    function list() { return Object.keys(fingers).map(function (k) { return fingers[k]; }); }
    function regrip() {                    // 手指数变了就从现在的样子重新算起，不会跳
      var f = list();
      if (!f.length) { grip = null; return; }
      var a = f[0], b = f[1];
      grip = {x: pos.x, y: pos.y, size: size, cx: b ? (a.x + b.x) / 2 : a.x, cy: b ? (a.y + b.y) / 2 : a.y, dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0};
    }
    el.addEventListener('pointerdown', function (e) {
      if (list().length >= 2) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      fingers[e.pointerId] = {x: e.clientX, y: e.clientY};
      if (list().length === 1) { start = {x: e.clientX, y: e.clientY, far: false}; o.onDrag(true); el.classList.add('held'); } else start.far = true;
      regrip();
    });
    el.addEventListener('pointermove', function (e) {
      var f = fingers[e.pointerId];
      if (!f || !grip) return;
      f.x = e.clientX; f.y = e.clientY;
      if (Math.hypot(f.x - start.x, f.y - start.y) > 6) start.far = true;
      if (!start.far) return;
      var all = list(), a = all[0], b = all[1], cx = b ? (a.x + b.x) / 2 : a.x, cy = b ? (a.y + b.y) / 2 : a.y;
      moved = true;
      pos = clampPos({x: grip.x + (cx - grip.cx) / innerWidth, y: grip.y + (cy - grip.cy) / innerHeight});
      if (b) { size = pinchSize(grip.size, grip.dist, Math.hypot(a.x - b.x, a.y - b.y)); resize(); }
      place();
    });
    function up(e) {
      if (!fingers[e.pointerId]) return;
      delete fingers[e.pointerId];
      regrip();
      if (list().length) return;
      el.classList.remove('held'); o.onDrag(false);
      if (start.far) save(); else if (e.type === 'pointerup' && o.onTapLine) o.onTapLine();
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    // 换画面、切走时手指可能收不到“抬起”，强制松开，免得视频一直点不到
    function release() {
      if (!list().length) return;
      fingers = {}; grip = null; el.classList.remove('held'); o.onDrag(false);
      if (start.far) save();
    }

    return {
      refresh: refresh,
      release: release,
      reset: function () { o.store.setPref(key(), {}); refresh(); },
      size: function () { return size; },
      setSize: function (n) { size = clampSize(n); resize(); save(); },
      // look = {karaoke, color}；只有变了的才写进页面
      render: function (text, nextText, progress, look) {
        if (base.textContent !== text) { base.textContent = text; lit.textContent = text; }
        if (next.textContent !== nextText) next.textContent = nextText;
        if (el.dataset.look !== look.color + look.karaoke) {
          el.dataset.look = look.color + look.karaoke;
          el.classList.toggle('karaoke', !!look.karaoke); el.style.setProperty('--lyric', look.color);
        }
        if (look.karaoke) lit.style.clipPath = 'inset(-20% ' + ((1 - progress) * 100).toFixed(1) + '% -20% 0)';
      }
    };
  }
  LM.floating = {clampPos: clampPos, clampSize: clampSize, defaults: defaults, prefKey: prefKey, pinchSize: pinchSize, attach: attach};
})(this.LM = this.LM || {});
