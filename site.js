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
  var C=window.SITE||{},B=C.bg||{},list=C.music||[],doc=document.documentElement;
  var css=document.createElement('style');
  css.textContent=`
.site-bg{position:fixed;inset:0;z-index:-2;pointer-events:none;background-size:cover;background-position:center}
.mp{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:8px;max-width:calc(100vw - 24px);padding:6px 8px 6px 6px;background:#fff;border-radius:999px;box-shadow:0 10px 30px rgba(36,88,240,.18)}
.mp-d{font-style:normal;width:40px;height:40px;border-radius:50%;flex:none;display:grid;place-items:center;color:#fff;font-size:18px;background:conic-gradient(var(--blue,#2458f0),#7aa2ff,var(--blue,#2458f0))}
.mp.on .mp-d{animation:mpspin 6s linear infinite}
@keyframes mpspin{to{transform:rotate(360deg)}}
.mp-t{display:grid;min-width:0;max-width:min(42vw,200px);line-height:1.3;padding:0 2px}
.mp-t b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp-t small{font-size:12px;color:var(--ink-2,#5b6385);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp .btn.mp-b{padding:0;width:38px;height:38px;justify-content:center}
.has-mp footer{padding-bottom:calc(104px + env(safe-area-inset-bottom))}`;
  document.head.appendChild(css);

  if(B.img){
    var bg=document.createElement('div');bg.className='site-bg';
    bg.style.backgroundImage='url("'+B.img+'")';
    bg.style.opacity=B.opacity==null?0.35:B.opacity;
    if(B.blur)bg.style.filter='blur('+B.blur+'px)';
    document.body.insertBefore(bg,document.body.firstChild);
  }
  if(!list.length){window.siteMusic={has:false,start:function(){return Promise.resolve(false)}};return}

  window.siteMusic={has:list.length>0,start:function(){return Promise.resolve(false)}};
  if(list.length){return}   /* 悬浮播放器已停用：使用导航栏播放器 */
  var T=list.filter(function(m){return m&&m.u}),has=T.length>0,idx=-1,paused=false,last=0;
  var P='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">';
  var IC={play:P+'<path d="M8 5v14l11-7z"/></svg>',pause:P+'<path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',next:P+'<path d="M6 5v14l9-7zM16 5h2v14h-2z"/></svg>'};
  var box=document.createElement('div');box.className='mp';box.setAttribute('role','region');box.setAttribute('aria-label','音乐播放器');
  box.innerHTML='<i class="mp-d" aria-hidden="true">♪</i><div class="mp-t"><b></b><small></small></div><button type="button" class="btn btn-main mp-b" data-a="play"></button><button type="button" class="btn btn-soft mp-b" data-a="next" aria-label="下一首">'+IC.next+'</button>';
  document.body.appendChild(box);doc.classList.add('has-mp');
  var au=new Audio();au.preload='auto';
  var q=function(s){return box.querySelector(s)};
  function read(){try{return JSON.parse(sessionStorage.mp)}catch(e){return null}}
  function save(){if(!has||idx<0)return;try{sessionStorage.mp=JSON.stringify({i:idx,t:au.currentTime||0,p:paused})}catch(e){}}
  function show(){
    var m=has?T[Math.max(idx,0)]:list[0];
    q('b').textContent=m.t||'未命名';q('small').textContent=m.a||'';
    if(navigator.mediaSession&&window.MediaMetadata)navigator.mediaSession.metadata=new MediaMetadata({title:m.t||'',artist:m.a||''});
  }
  function ui(){
    var on=!au.paused&&!au.ended,b=q('[data-a=play]');
    box.classList.toggle('on',on);b.innerHTML=on?IC.pause:IC.play;b.setAttribute('aria-label',on?'暂停':'播放');
  }
  function pick(ex){if(T.length<2)return 0;var n;do{n=Math.floor(Math.random()*T.length)}while(n===ex);return n}
  function load(n,t0){
    idx=n;au.src=T[n].u;
    if(t0)au.addEventListener('loadedmetadata',function(){try{au.currentTime=t0}catch(e){}},{once:true});
    show();
  }
  function start(){
    if(!has)return Promise.resolve(false);
    if(idx<0)load(pick(-1),0);
    paused=false;
    return au.play().then(function(){return true},function(){return false});
  }
  function next(){if(!has)return;load(pick(idx),0);paused=false;au.play().catch(function(){})}
  function pauseIt(){paused=true;au.pause();save()}

  var s0=read();
  if(has&&s0&&T[s0.i]){load(s0.i,s0.t);paused=!!s0.p}
  show();ui();
  if(has&&!paused)start();

  au.addEventListener('play',ui);au.addEventListener('pause',ui);au.addEventListener('ended',next);
  au.addEventListener('timeupdate',function(){var n=Date.now();if(n-last>2000){last=n;save()}});
  addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',function(){if(document.hidden)save()});
  box.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b||!has)return;
    if(b.dataset.a==='next')next();else if(au.paused)start();else pauseIt();
  });
  // 浏览器通常拦截自动播放：被拦截时，第一次点击 / 触摸 / 按键就开始播放
  var evs=['click','touchend','keydown'];
  function off(){evs.forEach(function(v){removeEventListener(v,gate,true)})}
  function gate(e){
    if(!has||paused||box.contains(e.target))return;
    if(!au.paused){off();return}
    start().then(function(ok){if(ok)off()});
  }
  evs.forEach(function(v){addEventListener(v,gate,true)});
  try{var ms=navigator.mediaSession;if(ms){ms.setActionHandler('play',start);ms.setActionHandler('pause',pauseIt);ms.setActionHandler('nexttrack',next)}}catch(e){}
  window.siteMusic={has:has,start:start};
})();

/* ===== 导航栏播放器：随机播放 + 自动播放 + 歌名跑马灯 ===== */
(function(){
  var S=window.SITE||{},list=(S.music||[]).filter(function(m){return m&&m.u});
  var box=document.getElementById('navPlayer');
  if(!box)return;
  var title=document.getElementById('npTitle'),
      march=document.getElementById('npMarch'),
      artist=document.getElementById('npArtist'),
      btnPlay=document.getElementById('npPlay'),
      btnNext=document.getElementById('npNext');
  if(!list.length){btnPlay.disabled=btnNext.disabled=true;btnPlay.style.opacity=.4;btnNext.style.opacity=.4;return}

  var audio=new Audio(),playing=false,i=-1,started=false;
  audio.preload='auto';

  function rand(exclude){
    if(list.length===1)return 0;
    var k;do{k=Math.floor(Math.random()*list.length)}while(k===exclude);
    return k;
  }
  function setTitle(text){
    title.textContent=text;
    march.classList.remove('run');
    var old=march.querySelector('.dup');if(old)old.remove();
    requestAnimationFrame(function(){
      var mask=march.parentNode;
      if(march.scrollWidth>mask.clientWidth+4){
        var d=title.cloneNode(true);d.className='dup';d.id='';
        march.appendChild(d);
        march.classList.add('run');
      }
    });
  }
  function show(k){
    i=k;
    var m=list[i]||{};
    setTitle(m.t||'音乐');
    artist.textContent=m.a||'';
    audio.src=m.u;
  }
  function play(){return audio.play().catch(function(){})}
  function next(){show(rand(i));play()}

  show(rand(-1));

  btnPlay.addEventListener('click',function(){playing?audio.pause():play()});
  btnNext.addEventListener('click',next);
  audio.addEventListener('play',function(){playing=true;btnPlay.textContent='❚❚'});
  audio.addEventListener('pause',function(){playing=false;btnPlay.textContent='▶'});
  audio.addEventListener('ended',next);

  // 自动播放：浏览器若拦截，则在用户第一次触摸/点击时补播
  play().catch(function(){
    var once=function(){play();document.removeEventListener('pointerdown',once);document.removeEventListener('keydown',once)};
    document.addEventListener('pointerdown',once,{once:true});
    document.addEventListener('keydown',once,{once:true});
  });
})();
