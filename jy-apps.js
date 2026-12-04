/* 应用下载：只认真实进度。
 * 进度条用位移前进，css 过渡补平两点之间的空隙；
 * 过渡途中来了新进度，会从当前实际位置继续挪。
 */
(function () {
  'use strict';

  var links = document.querySelectorAll('.app .app-dl');
  if (!links.length) return;

  [].forEach.call(links, function (link) {
    var row = link.closest ? link.closest('.app') : null;
    if (!row) return;
    var href = link.getAttribute('href');
    if (!href || href.charAt(0) === '#') return;

    var track = document.createElement('span');
    track.className = 'app-prog';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('i');
    track.appendChild(fill);
    row.appendChild(track);

    var busy = false;
    var label = link.textContent;

    function setBar(p) {
      fill.style.transform = 'translateX(' + ((Math.max(0, Math.min(1, p)) - 1) * 100).toFixed(2) + '%)';
    }
    function reset() {
      row.classList.remove('dl');
      link.removeAttribute('aria-busy');
      link.textContent = label;
      setBar(0);
      busy = false;
    }

    link.addEventListener('click', function (e) {
      e.preventDefault();
      if (busy) return;
      busy = true;

      row.classList.add('dl');
      link.setAttribute('aria-busy', 'true');
      link.textContent = '准备…';
      setBar(0);

      var p = 0;
      var lastPct = -1;
      var name = decodeURIComponent(href.split('?')[0].split('/').pop() || 'download');
      var xhr = new XMLHttpRequest();

      function fail() {
        link.textContent = '重试';
        link.removeAttribute('aria-busy');
        setTimeout(reset, 1600);
      }

      xhr.open('GET', href, true);
      xhr.responseType = 'blob';

      xhr.onprogress = function (ev) {
        if (!ev.lengthComputable || !ev.total) {
          link.textContent = '下载中…'; // 服务端没给总大小：只报状态，不猜进度
          return;
        }
        var q = ev.loaded / ev.total;
        if (q <= p) return;
        p = Math.min(1, q);
        setBar(p);
        var pct = Math.floor(p * 100);
        if (pct !== lastPct) {
          lastPct = pct;
          link.textContent = pct + '%';
        }
      };

      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) { fail(); return; }
        try {
          var cd = xhr.getResponseHeader('Content-Disposition') || '';
          var m = /filename\*=UTF-8''([^;]+)/i.exec(cd) || /filename="?([^";]+)"?/i.exec(cd);
          if (m) { try { name = decodeURIComponent(m[1]); } catch (e2) {} }

          var obj = URL.createObjectURL(xhr.response);
          var a = document.createElement('a');
          a.href = obj;
          a.download = name;
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(obj); }, 15000);

          setBar(1);
          link.textContent = '✓';
          setTimeout(reset, 1200);
        } catch (err) {
          fail();
        }
      };

      xhr.onerror = function () { fail(); };
      xhr.onabort = function () { fail(); };

      try { xhr.send(); } catch (err) { fail(); }
    });
  });
})();
