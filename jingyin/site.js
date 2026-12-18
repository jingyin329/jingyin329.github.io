/* ===================== 站点设置：只改这一块 ===================== */
window.SITE={
  // 歌单：t 歌名，a 歌手，u 音乐文件地址（把 mp3 放进 music 文件夹，如 'music/1.mp3'）。
  // 打开网页会随机挑一首播放，放完随机下一首。下面这条示例没有文件，换成你自己的。
  music:[
    {t:'Jealousy (Dance Radio)',a:'French Kiss',u:'media/music-1.mp3'},
    {t:'Cry For Me',a:'Michita feat. Ami',u:'media/music-2.mp3'},
    {t:'如果的事',a:'范玮琪 / 张韶涵',u:'media/music-3.mp3'}
  ]
};
/* ===================== 以下是功能代码，一般不用改 ===================== */

/* ===== 导航栏播放器：随机播放 + 开屏结束后自动播放 + 翻页接着播 + 歌名跑马灯 ===== */
(function(){
  var S=window.SITE||{},list=(S.music||[]).filter(function(m){return m&&m.u});
  var box=document.getElementById('navPlayer');
  if(!box)return;
  var title=document.getElementById('npTitle'),
      march=document.getElementById('npMarch'),
      artist=document.getElementById('npArtist'),
      btnPlay=document.getElementById('npPlay'),
      btnNext=document.getElementById('npNext');
  if(!list.length){btnPlay.disabled=btnNext.disabled=true;return}

  var KEY='jy.player',audio=new Audio(),playing=false,i=-1,lastSave=0,errCount=0,resizeT=0,pendingTime=0,pendingSource='',leaving=false;
  window.__JY_AUDIO__=audio;   // 供视频弹层暂停/恢复背景音乐
  audio.preload='metadata';
  audio.addEventListener('loadedmetadata',function(){
    if(!pendingSource||audio.src!==pendingSource)return;
    var t=pendingTime;pendingTime=0;pendingSource='';
    if(t>0.2){try{audio.currentTime=t}catch(e){}}
  });

  function rand(exclude){
    if(list.length===1)return 0;
    var k;do{k=Math.floor(Math.random()*list.length)}while(k===exclude);
    return k;
  }
  function updateMarquee(){
    march.classList.remove('run');
    var old=march.querySelector('.dup');if(old)old.remove();
    requestAnimationFrame(function(){
      var mask=march.parentNode;
      if(mask&&march.scrollWidth>mask.clientWidth+4){
        var d=title.cloneNode(true);d.className='dup';d.id='';
        march.appendChild(d);
        march.classList.add('run');
      }
    });
  }
  function setTitle(text){
    title.textContent=text;
    updateMarquee();
  }
  addEventListener('resize',function(){
    clearTimeout(resizeT);
    resizeT=setTimeout(updateMarquee,150);
  });
  // 歌名区域的宽度会随视图变（首页 / 图库 / 视频库的导航栏内容不一样）：宽度一变就重新判断要不要滚动
  if(window.ResizeObserver){
    var markW=-1;
    new ResizeObserver(function(){
      var w=march.parentNode.clientWidth;
      if(w&&w!==markW){markW=w;updateMarquee()}
    }).observe(march.parentNode);
  }else document.addEventListener('jy:viewchange',updateMarquee);
  // 跨页面保存曲目唯一地址、进度和播放状态。优先采用时间戳最新的一份，避免
  // sessionStorage / window.name 在页面切换或 BFCache 恢复时读到旧曲目索引。
  var WN_PFX='JY_PLAYER:';
  function validState(s){return !!(s&&Number.isInteger(s.i)&&s.i>=0&&s.i<list.length);}
  function loadState(){
    var a=null,b=null;
    try{a=JSON.parse(sessionStorage.getItem(KEY)||'null')}catch(e){}
    try{if(typeof window.name==='string'&&window.name.indexOf(WN_PFX)===0)b=JSON.parse(window.name.slice(WN_PFX.length))}catch(e){}
    if(!validState(a))a=null;
    if(!validState(b))b=null;
    if(!a)return b;
    if(!b)return a;
    return Number(b.ts||0)>Number(a.ts||0)?b:a;
  }
  function save(p,timeOverride){
    var m=list[i]||{};
    var data=JSON.stringify({i:i,u:m.u||'',t:typeof timeOverride==='number'?timeOverride:(audio.currentTime||0),p:!!p,ts:Date.now()});
    try{sessionStorage.setItem(KEY,data)}catch(e){}
    try{window.name=WN_PFX+data}catch(e){}
  }
  function indexForState(s){
    if(s&&s.u){for(var n=0;n<list.length;n++)if(list[n].u===s.u)return n;}
    return s&&Number.isInteger(s.i)&&s.i>=0&&s.i<list.length?s.i:-1;
  }
  function show(k,t){
    i=k;
    var m=list[i]||{};
    setTitle(m.t||'音乐');
    artist.textContent=m.a||'';
    pendingTime=Number(t)>0.2&&isFinite(Number(t))?Number(t):0;
    pendingSource=new URL(m.u,location.href).href;
    audio.src=pendingSource;
    audio.load();
  }
  function play(){try{var p=audio.play();return p&&p.then?p:Promise.resolve()}catch(e){return Promise.reject(e)}}
  function next(){show(rand(i),0);save(true,0);play().catch(function(){})}

  var st=loadState();
  var resume=!st||!!st.p;   // 第一次打开：自动播；翻页过来：沿用上一页的播放/暂停状态
  var savedIndex=indexForState(st);
  if(savedIndex>=0){
    show(savedIndex,st.t);
  }else{
    show(rand(-1),0);
    save(resume,0); // 立即写入初始曲目，避免未开始播放就跳转时下个页面重新随机切歌
  }

  btnPlay.addEventListener('click',function(){
    btnPlay.classList.remove('nudge');
    if(playing){resume=false;audio.pause();save(false)}
    else{resume=true;save(true);play().catch(function(){})}
  });
  btnNext.addEventListener('click',function(){resume=true;next()});
  audio.addEventListener('play',function(){
    playing=true;
    btnPlay.classList.remove('nudge');
    resume=true;
    save(true);
    btnPlay.textContent='❚❚';
    btnPlay.setAttribute('aria-pressed','true');
    btnPlay.setAttribute('aria-label','暂停');
  });
  audio.addEventListener('pause',function(){
    playing=false;
    btnPlay.classList.remove('nudge');
    btnPlay.textContent='▶';
    btnPlay.setAttribute('aria-pressed','false');
    btnPlay.setAttribute('aria-label','播放');
  });
  audio.addEventListener('ended',next);
  audio.addEventListener('error',function(){
    if(leaving)return;
    if(list.length>1&&++errCount<list.length)next();
  });
  audio.addEventListener('timeupdate',function(){if(!audio.paused&&audio.currentTime>.8)errCount=0;var n=Date.now();if(!audio.paused&&n-lastSave>1000){lastSave=n;save(true)}});
  function persistNow(){leaving=true;save(resume||!audio.paused)}
  addEventListener('pagehide',persistNow);
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')save(resume||!audio.paused)});
  addEventListener('pageshow',function(e){
    leaving=false;
    if(!e.persisted)return;
    var cur=loadState();
    var restoredIndex=indexForState(cur);
    if(restoredIndex<0)return;
    resume=!!cur.p;
    if(restoredIndex!==i){
      show(restoredIndex,cur.t);
    }else if(typeof cur.t==='number'&&isFinite(cur.t)&&Math.abs((audio.currentTime||0)-cur.t)>1.5){
      if(audio.readyState>=1){try{audio.currentTime=cur.t}catch(err){}}
      else{pendingTime=cur.t;pendingSource=audio.src}
    }
    if(resume){if(audio.paused)go()}
    else if(!audio.paused){audio.pause()}
  });

  // 开屏结束后自动播放；被浏览器的自动播放策略拦下时，等第一次真实交互再补播。
  // 1) 微信内置浏览器：WeixinJSBridgeReady 里调 play() 不受自动播放策略限制
  (function wechatAutoplay(){
    if(!/MicroMessenger/i.test(navigator.userAgent))return;
    function kick(){if(resume)play().catch(function(){})}
    if(window.WeixinJSBridge)kick();
    else document.addEventListener('WeixinJSBridgeReady',kick,false);
  })();

  // 2) 被拦下之后的补播：点一下、划一下、滚一下都算，不弹任何提示条。
  //    点击 → pointerup / touchend / click；滑动 → 浏览器一旦判定这是滚动，就发
  //    pointercancel / touchcancel 并把 pointerup 吞掉，所以只挂 pointerup 的话滑完永远没声音，
  //    滑动信号（touchmove / scroll / wheel / cancel）必须单独接。
  var sp=document.getElementById('splash');
  function go(){
    if(!resume)return;
    play().catch(function(){
      // 被拦下的提示：不新增任何浮层，只让已经在的播放键跳一下
      setTimeout(function(){
        if(playing||!resume)return;
        btnPlay.classList.add('nudge');
      },1600);
      var CONT={touchmove:1,wheel:1,scroll:1},
          ev=['pointerdown','touchstart','pointerup','pointercancel','touchend','touchcancel','touchmove','wheel','scroll','click','keydown'],
          offd=false,lastRun=0,contFail=0;
      function off(){if(offd)return;offd=true;ev.forEach(function(v){removeEventListener(v,gate,true)})}
      function gate(e){
        if(offd)return;
        if(playing||!resume){off();return}                                     // 已在播 / 用户自己按过暂停：不再补播
        if(e.target&&e.target.closest&&(e.target.closest('#navPlayer')||e.target.closest('#npCtl')))return;   // 播放器自己的按钮处理
        if(CONT[e.type]){
          // 网页视图（Android WebView 内核的浏览器）里，滚动不产生用户激活，play() 一定被拒；
          // 真实 Chrome 会认「用户和这个域交互过」，所以这条路留着但限次，别把被拒的 promise 堆起来。
          if(contFail>=3)return;
          var n=Date.now();if(n-lastRun<300)return;lastRun=n;
          play().then(off,function(){contFail++});
          return;
        }
        play().then(off,function(){});                                          // 还是被拦就等下一次交互
      }
      ev.forEach(function(v){addEventListener(v,gate,true)});
    });
  }
  if(sp&&!sp.classList.contains('out'))document.addEventListener('splashdone',go,{once:true});else go();
})();

/* ===== 按钮按压回弹（全站共用） ===== */
(function(){
  var rm=matchMedia('(prefers-reduced-motion:reduce)');
  var SPRING=[
    {scale:'0.95',easing:'ease-out'},
    {scale:'1.08',offset:.3,easing:'ease-in-out'},
    {scale:'0.98',offset:.5,easing:'ease-in-out'},
    {scale:'1.025',offset:.68,easing:'ease-in-out'},
    {scale:'0.996',offset:.84,easing:'ease-in-out'},
    {scale:'1'}
  ];
  function settle(b,bounce){
    b.classList.remove('down');
    if(rm.matches||!b.animate)return;
    if(b._a)b._a.cancel();
    b._a=bounce?b.animate(SPRING,{duration:620,easing:'linear'}):b.animate([{scale:'0.95'},{scale:'1'}],{duration:160,easing:'ease-out'});
  }
  document.addEventListener('pointerdown',function(e){
    var b=e.target.closest&&e.target.closest('.btn');if(!b||b.disabled||rm.matches)return;
    if(b._a)b._a.cancel();
    b.classList.add('down');
    function off(){b.removeEventListener('pointerup',up);b.removeEventListener('pointercancel',out);b.removeEventListener('pointerleave',out)}
    function up(ev){off();var el=document.elementFromPoint(ev.clientX,ev.clientY);settle(b,!!el&&b.contains(el))}
    function out(){off();settle(b,false)}
    b.addEventListener('pointerup',up);b.addEventListener('pointercancel',out);b.addEventListener('pointerleave',out);
  });
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('.btn');
    if(b&&!b.disabled&&e.detail===0)settle(b,true); // 键盘触发
  });
})();

/* ===== 快速滑动：翻页后滑到目标位置（距离再远也只要约 0.25~0.5 秒；用户一碰屏幕就停） ===== */
(function(){
  var cur=0,rm=matchMedia('(prefers-reduced-motion:reduce)');
  ['wheel','touchstart','keydown'].forEach(function(v){addEventListener(v,function(){cur++},{passive:true})});
  window.jySlide=function(y){
    y=Math.max(0,Math.round(y));
    var y0=scrollY,d=Math.abs(y-y0),id=++cur;
    if(rm.matches||d<2){scrollTo({top:y,left:0,behavior:'instant'});return}
    var ms=Math.min(520,Math.max(240,d*.12)),t0=performance.now();
    (function step(t){
      if(id!==cur)return;
      var k=Math.min(1,(t-t0)/ms);k=1-Math.pow(1-k,3);
      scrollTo({top:y0+(y-y0)*k,left:0,behavior:'instant'});
      if(k<1)requestAnimationFrame(step);
    })(t0);
  };
})();
