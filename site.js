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
  window.siteMusic.start=function(){return play().then(function(){return true},function(){return false})};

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
    if(playing){resume=false;audio.pause();save(false)}
    else{resume=true;save(true);play().catch(function(){})}
  });
  btnNext.addEventListener('click',function(){resume=true;next()});
  audio.addEventListener('play',function(){
    playing=true;
    resume=true;
    save(true);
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
