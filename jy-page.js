/* 景吟小站 · 边缘右滑返回
 * 当前页跟手平移；上一页以 1/3 速度从左侧视差跟入；遮罩随进度变淡；
 * 松手按「距离 + 速度」决定完成返回或回弹。
 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var isPreview = /(?:^|[?&])jy_preview=1(?:&|$)/.test(location.search);

  // 预览页（手势里的 iframe）只负责被看，不写历史、不接管手势
  if (isPreview) { root.classList.add('jy-preview'); return; }
  if (!doc.body) return;

  var KEY = 'jy.hist';
  var url = location.pathname + location.search;
  var hist = [];
  try { hist = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) { hist = []; }
  if (!Array.isArray(hist)) hist = [];
  hist = hist.map(function (entry) {
    if (!entry || typeof entry.u !== 'string') return null;
    try {
      var parsed = new URL(entry.u, location.href);
      if (parsed.origin !== location.origin || parsed.searchParams.get('jy_preview') === '1') return null;
      var y = Number(entry.y);
      return { u: parsed.pathname + parsed.search, y: isFinite(y) ? Math.max(0, Math.round(y)) : 0 };
    } catch (e) { return null; }
  }).filter(Boolean).slice(-24);

  var cameBack = false;
  try {
    cameBack = sessionStorage.getItem('jy.back') === '1';
    sessionStorage.removeItem('jy.back');
  } catch (e) {}

  var navType = '';
  try { navType = (performance.getEntriesByType('navigation')[0] || {}).type || ''; } catch (e) {}

  // 返回手势落地、或浏览器自己的后退：弹掉栈顶那一页；前进/正常跳转则入栈
  if ((cameBack || navType === 'back_forward') && hist.length > 1 && hist[hist.length - 1].u !== url) {
    hist.pop();
  }
  if (!hist.length || hist[hist.length - 1].u !== url) {
    hist.push({ u: url, y: 0 });
    if (hist.length > 24) hist.shift();
  }
  persist();

  function persist() {
    try { sessionStorage.setItem(KEY, JSON.stringify(hist)); } catch (e) {}
  }
  function topEntry() { return hist[hist.length - 1] || null; }
  function prevEntry() {
    if (hist.length < 2) return null;
    var p = hist[hist.length - 2];
    return p && p.u !== url ? p : null;
  }
  var restorePending = false;
  function saveScroll() {
    if (restorePending) return; // 落地复原期间别把夹住的中间值写回去
    var t = topEntry();
    if (t && t.u === url) t.y = Math.max(0, Math.round(window.scrollY || 0));
    persist();
  }
  window.addEventListener('pagehide', saveScroll);
  doc.addEventListener('visibilitychange', function () {
    if (doc.visibilityState === 'hidden') saveScroll();
  });

  // 返回落地：把上一页原来的滚动位置还原，避免视觉跳一下
  if (cameBack) {
    var t0 = topEntry();
    if (t0 && t0.u === url && t0.y > 0) {
      var target = t0.y;
      restorePending = true;
      var apply = function () {
        if (!restorePending) return;
        try { window.scrollTo({ top: target, left: 0, behavior: 'instant' }); }
        catch (e) { window.scrollTo(0, target); }
      };
      // 图片/字体陆续撑开高度，分几次校正，用户一动就停手
      doc.addEventListener('DOMContentLoaded', apply, { once: true });
      window.addEventListener('load', apply, { once: true });
      window.addEventListener('pageshow', apply, { once: true });
      setTimeout(apply, 120);
      setTimeout(apply, 380);
      setTimeout(function () { restorePending = false; }, 700);
      ['touchstart', 'wheel', 'keydown'].forEach(function (ev) {
        window.addEventListener(ev, function () { restorePending = false; }, { passive: true, once: true });
      });
    }
  }

  // 图集/视频页的入场：头部轻量聚焦，卡片错峰浮出；交互或完成后立即清理 jy-enter
  var enterTimers = [];
  window.jyClearEnter = function () {
    if (!root.classList.contains('jy-enter')) return;
    enterTimers.forEach(clearTimeout);
    enterTimers.length = 0;
    root.classList.remove('jy-enter');
  };
  if (root.classList.contains('jy-enter')) {
    var plan = [];
    var head = doc.querySelector('.lib-head');
    var tools = doc.querySelector('.tools');
    var grid = doc.querySelector('.grid');
    var pager = doc.querySelector('.pager');
    var fixedPager = doc.querySelector('.pager-fixed');
    if (head) plan.push([head, 0]);
    if (tools) plan.push([tools, 50]);
    if (grid) {
      var cards = grid.children;
      for (var ci = 0; ci < cards.length; ci++) plan.push([cards[ci], 80 + Math.min(ci, 10) * 35]);
    }
    if (pager) plan.push([pager, 420]);
    if (fixedPager) plan.push([fixedPager, 460]);
    plan.forEach(function (item) {
      enterTimers.push(setTimeout(function () { item[0].classList.add('rv'); }, item[1]));
    });
    enterTimers.push(setTimeout(window.jyClearEnter, 1100));
  }

  var prev = prevEntry();
  if (!prev) return; // 没有上一页：不接管任何东西

  // 把整页内容包进可平移的容器（不涉及 DOM 事件，监听器全部保留）
  var page = doc.createElement('div');
  page.id = 'jy-page';
  while (doc.body.firstChild) page.appendChild(doc.body.firstChild);
  doc.body.appendChild(page);

  var frame = null, scrim = null;
  var active = false, dragging = false, mouseDown = false;
  var startX = 0, startY = 0, cur = 0, samples = [];
  var W = Math.max(1, window.innerWidth);
  var EDGE = 56;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function build() {
    if (frame) return;
    scrim = doc.createElement('div');
    scrim.className = 'jy-scrim';

    frame = doc.createElement('iframe');
    frame.className = 'jy-frame';
    frame.title = '上一页预览';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.src = prev.u + (prev.u.indexOf('?') > -1 ? '&' : '?') + 'jy_preview=1';
    frame.addEventListener('load', function () {
      try {
        frame.contentWindow.scrollTo({ top: prev.y || 0, left: 0, behavior: 'instant' });
      } catch (e) {}
    });
    doc.body.appendChild(frame);
    doc.body.appendChild(scrim);
  }

  function render(x) {
    cur = x;
    var p = Math.min(1, Math.max(0, x / W));
    var px = Math.round(x);
    page.style.transform = 'translate3d(' + px + 'px,0,0)';
    if (frame) frame.style.transform = 'translate3d(' + Math.round((px - W) / 3) + 'px,0,0)';
    if (scrim) scrim.style.opacity = (0.58 * (1 - p)).toFixed(3);
  }

  function beginDrag() {
    dragging = true;
    build();
    doc.body.classList.add('jy-dragging');
    page.style.transition = 'none';
    if (frame) frame.style.transition = 'none';
    if (scrim) scrim.style.transition = 'none';
    render(0);
  }

  function resetLayers() {
    doc.body.classList.remove('jy-dragging');
    page.style.transition = '';
    page.style.transform = '';
    if (frame) { frame.style.transition = ''; frame.style.transform = ''; }
    if (scrim) { scrim.style.transition = ''; scrim.style.opacity = '0'; }
    dragging = false;
  }

  function settle(commit) {
    var dur = reduced ? 0 : (commit ? 250 : 320);
    var target = commit ? W : 0;
    var ease = 'cubic-bezier(.22,.61,.36,1)';

    page.style.transition = 'transform ' + dur + 'ms ' + ease;
    if (frame) frame.style.transition = 'transform ' + dur + 'ms ' + ease;
    if (scrim) scrim.style.transition = 'opacity ' + dur + 'ms linear';

    page.style.transform = 'translate3d(' + target + 'px,0,0)';
    if (frame) frame.style.transform = 'translate3d(' + Math.round((target - W) / 3) + 'px,0,0)';
    if (scrim) scrim.style.opacity = (0.58 * (1 - target / W)).toFixed(3);

    if (commit) {
      setTimeout(function () {
        try { sessionStorage.setItem('jy.back', '1'); } catch (e) {}
        location.href = prev.u;
      }, dur + 20);
    } else {
      setTimeout(resetLayers, dur + 20);
    }
  }

  function decide() {
    var p = cur / W;
    var v = endVel(performance.now());
    var commit = p > 0.32 || (v > 0.45 && p > 0.05);
    settle(commit);
  }

  // 记录最近 110ms 的轨迹，松手时用这段时间的平均速度判断甩动
  function sample(x, now) {
    samples.push([now, x]);
    if (samples.length > 16) samples.shift();
  }
  function endVel(now) {
    if (samples.length < 2) return 0;
    var last = samples[samples.length - 1];
    if (now - last[0] > 120) return 0; // 停住再松手不算甩
    var first = samples[0];
    for (var i = 0; i < samples.length; i++) {
      if (last[0] - samples[i][0] <= 110) { first = samples[i]; break; }
    }
    var dt = last[0] - first[0];
    return dt > 0 ? (last[1] - first[1]) / dt : 0;
  }

  function atEdge(x) { return x >= 0 && x <= EDGE; }
  function splashUp() { return !!doc.getElementById('splash'); }
  // 输入框里横向拖动是选字，不抢
  function inField(el) {
    return !!(el && el.closest && el.closest('input,textarea,select,[contenteditable]'));
  }

  // ---- 触摸 ----
  doc.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1 || dragging) return;
    var t = e.touches[0];
    if (!atEdge(t.clientX) || splashUp() || inField(e.target)) return;
    active = true;
    startX = t.clientX;
    startY = t.clientY;
    cur = 0;
    samples = [];
    sample(startX, performance.now());
    if (!(navigator.connection && navigator.connection.saveData)) build();
  }, { passive: true });

  doc.addEventListener('touchmove', function (e) {
    if (!active || e.touches.length !== 1) return;
    var t = e.touches[0];
    var dx = t.clientX - startX;
    var dy = t.clientY - startY;

    if (!dragging) {
      if (dx > 6 && Math.abs(dx) > Math.abs(dy) * 1.5) beginDrag();
      else if (Math.abs(dy) > 10 || dx < -6) { active = false; return; }
      else return;
    }
    if (e.cancelable) e.preventDefault();
    var x = Math.max(0, Math.min(W, dx));
    sample(t.clientX, performance.now());
    render(x);
  }, { passive: false });

  function onTouchEnd() {
    if (!active) return;
    active = false;
    if (!dragging) return;
    decide();
  }
  doc.addEventListener('touchend', onTouchEnd, { passive: true });
  doc.addEventListener('touchcancel', function () {
    if (!active) return;
    active = false;
    if (dragging) settle(false);
  }, { passive: true });

  // ---- 鼠标（桌面预览用） ----
  doc.addEventListener('mousedown', function (e) {
    if (e.button !== 0 || dragging || !atEdge(e.clientX) || splashUp() || inField(e.target)) return;
    mouseDown = true;
    startX = e.clientX;
    startY = e.clientY;
    cur = 0;
    samples = [];
    sample(startX, performance.now());
  });

  doc.addEventListener('mousemove', function (e) {
    if (!mouseDown) return;
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    if (!dragging) {
      if (dx > 6 && Math.abs(dx) > Math.abs(dy) * 1.2) { beginDrag(); e.preventDefault(); }
      else if (dx < -6 || Math.abs(dy) > 10) { mouseDown = false; return; }
      else return;
    }
    e.preventDefault();
    var x = Math.max(0, Math.min(W, dx));
    sample(e.clientX, performance.now());
    render(x);
  }, { passive: false });

  doc.addEventListener('mouseup', function () {
    if (!mouseDown) return;
    mouseDown = false;
    if (!dragging) return;
    decide();
  });

  window.addEventListener('resize', function () {
    if (!dragging) W = Math.max(1, window.innerWidth);
  });

  // 空闲时预载上一页，手势一开始就有画面（触摸起点处还会兜底 build 一次）
  function prefetch() {
    if (navigator.connection && navigator.connection.saveData) return;
    if (doc.getElementById('splash')) return;
    build();
  }
  function schedulePrefetch() {
    setTimeout(prefetch, 900);
  }
  if (doc.readyState === 'complete') schedulePrefetch();
  else window.addEventListener('load', schedulePrefetch, { once: true });
})();
