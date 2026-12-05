/* ===================== 站点设置：只改这一块 ===================== */
window.SITE={
  // 背景图：img 填图片地址（如 'img/bg.jpg'，留空就不用图）；opacity 透明度 0~1（越小越淡）；blur 模糊像素（0 为不模糊）
  bg:{img:'',opacity:0.35,blur:0},
  // 歌单：t 歌名，a 歌手，u 音乐文件地址（把 mp3 放进 music 文件夹，如 'music/1.mp3'）。
  // 打开网页会随机挑一首播放，放完随机下一首。下面这条示例没有文件，换成你自己的。
  music:[
    {t:'Jealousy (Dance Radio)',a:'French Kiss',u:'media/music-1.mp3'},
    {t:'Cry For Me',a:'Michita feat. Ami',u:'media/music-2.mp3'},
    {t:'如果的事',a:'范玮琪 / 张韶涵',u:'media/music-3.mp3'}
  ]
};
/* ===================== 以下是功能代码，一般不用改 ===================== */
(function(){
  var C=window.SITE||{},B=C.bg||{};
  window.siteMusic={has:!!(C.music&&C.music.length),start:function(){return Promise.resolve(false)}};
  if(!B.img)return;
  var bg=document.createElement('div');bg.className='site-bg';
  bg.style.cssText='position:fixed;inset:0;z-index:-2;pointer-events:none;background-size:cover;background-position:center;background-image:url("'+B.img+'");opacity:'+(B.opacity==null?0.35:B.opacity)+(B.blur?';filter:blur('+B.blur+'px)':'');
  document.body.insertBefore(bg,document.body.firstChild);
})();

/* ===== 导航栏播放器：随机播放 + 开屏结束后自动播放 + 翻页接着播 + 歌名跑马灯 ===== */
(function(){
  if(/[?&]jy_preview=1/.test(location.search))return;  // 右滑返回的预览帧里不播音、不抢播放状态
  var S=window.SITE||{},list=(S.music||[]).filter(function(m){return m&&m.u});
  var box=document.getElementById('navPlayer');
  if(!box)return;
  var title=document.getElementById('npTitle'),
      march=document.getElementById('npMarch'),
      artist=document.getElementById('npArtist'),
      btnPlay=document.getElementById('npPlay'),
      btnNext=document.getElementById('npNext');
  if(!list.length){btnPlay.disabled=btnNext.disabled=true;return}

  var KEY='jy.player',audio=new Audio(),playing=false,i=-1,lastSave=0,errCount=0,resizeT=0,pendingTime=0,pendingSource='';
  audio.preload='metadata';
  audio.addEventListener('loadedmetadata',function(){
    if(!pendingSource||audio.src!==pendingSource)return;
    var t=pendingTime;pendingTime=0;pendingSource='';
    if(t>1){try{audio.currentTime=t}catch(e){}}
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
  // 记住曲目 / 进度 / 是否在播，翻页后接着播（sessionStorage：同一标签页内有效）
  function save(p,timeOverride){try{sessionStorage.setItem(KEY,JSON.stringify({i:i,t:typeof timeOverride==='number'?timeOverride:(audio.currentTime||0),p:!!p}))}catch(e){}}
  function show(k,t){
    i=k;
    var m=list[i]||{};
    setTitle(m.t||'音乐');
    artist.textContent=m.a||'';
    pendingTime=Number(t)>1&&isFinite(Number(t))?Number(t):0;
    pendingSource=new URL(m.u,location.href).href;
    audio.src=pendingSource;
    audio.load();
  }
  function play(){try{var p=audio.play();return p&&p.then?p:Promise.resolve()}catch(e){return Promise.reject(e)}}
  function next(){show(rand(i),0);save(true,0);play().catch(function(){})}
  window.siteMusic.start=function(){return play().then(function(){return true},function(){return false})};

  var st=null;try{st=JSON.parse(sessionStorage.getItem(KEY))}catch(e){}
  var resume=!st||!!st.p;   // 第一次打开：自动播；翻页过来：沿用上一页的播放/暂停状态
  if(st&&Number.isInteger(st.i)&&list[st.i])show(st.i,st.t);else show(rand(-1),0);

  btnPlay.addEventListener('click',function(){if(playing){audio.pause();save(false);resume=false}else play().catch(function(){})});
  btnNext.addEventListener('click',next);
  audio.addEventListener('play',function(){
    playing=true;
    btnPlay.textContent='❚❚';
    btnPlay.setAttribute('aria-pressed','true');
    btnPlay.setAttribute('aria-label','暂停');
  });
  audio.addEventListener('pause',function(){
    playing=false;
    btnPlay.textContent='▶';
    btnPlay.setAttribute('aria-pressed','false');
    btnPlay.setAttribute('aria-label','播放');
  });
  audio.addEventListener('ended',next);
  audio.addEventListener('error',function(){
    if(list.length>1&&++errCount<list.length)next();
  });
  audio.addEventListener('timeupdate',function(){if(!audio.paused&&audio.currentTime>.8)errCount=0;var n=Date.now();if(!audio.paused&&n-lastSave>1000){lastSave=n;save(true)}});
  addEventListener('pagehide',function(){if(!audio.paused){save(true);audio.pause()}});
  addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'&&!audio.paused)save(true)});
  // 从 bfcache 返回（浏览器后退）：按存储状态重新对齐，避免和仍在响的旧音频脱节
  addEventListener('pageshow',function(e){
    if(!e.persisted)return;
    var s2=null;try{s2=JSON.parse(sessionStorage.getItem(KEY))}catch(_){}
    if(!s2)return;
    if(Number.isInteger(s2.i)&&list[s2.i]&&s2.i!==i){show(s2.i,s2.t)}
    else if(!audio.paused&&!s2.p){audio.pause()}
    if(s2.p&&audio.paused)play().catch(function(){});
  });

  // 开屏结束后自动播放；被浏览器的自动播放策略拦下时，等第一次真正的“用户手势”再补播。
  // 手势事件要用 pointerup / touchend / click / keydown —— 触摸的 pointerdown 不算手势，在那一刻调用 play() 一定被拦。
  // 补播成功前监听一直保留（不再“只试一次就撤掉”）；你手动点了暂停，就不再补播。
  var sp=document.getElementById('splash');
  function go(){
    if(!resume)return;
    play().catch(function(){
      var ev=['pointerup','touchend','click','keydown'],tries=0;
      function off(){ev.forEach(function(v){removeEventListener(v,gate,true)})}
      function gate(e){
        if(playing||!resume){off();return}
        if(e.target&&e.target.closest&&e.target.closest('#navPlayer'))return;   // 点播放器自己的按钮：由按钮处理
        play().then(off,function(){if(++tries>=3)off()});
      }
      ev.forEach(function(v){addEventListener(v,gate,true)});
    });
  }
  if(sp&&!sp.classList.contains('out'))document.addEventListener('splashdone',go,{once:true});else go();
})();

/* ===== 按钮按压回弹（三个页面共用） ===== */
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
