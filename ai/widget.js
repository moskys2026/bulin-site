(() => {
  'use strict';
  const root=document.createElement('div');
  root.id='bro-widget';
  root.innerHTML=`
    <button type="button" id="bro-pet" aria-label="和团子聊天" aria-expanded="false" aria-controls="bro-chat" title="和我聊聊 · 拖动可移位">
      <span class="bro-sprite" aria-hidden="true"></span><span class="bw-hint" aria-hidden="true">聊聊</span>
    </button>
    <section id="bro-chat" role="dialog" aria-labelledby="bw-name" hidden>
      <div class="bw-head">
        <button class="bw-face" aria-label="摸摸团子" title="试试连点三下"><span class="bro-sprite"></span></button>
        <div class="bw-title"><strong id="bw-name">BRO 团子</strong><small id="bw-status"></small></div>
        <button class="bw-switch" hidden>切换</button>
        <button class="bw-mini" aria-label="收起聊天" title="收起聊天">−</button>
        <button class="bw-close" aria-label="关闭聊天" title="关闭聊天">×</button>
      </div>
      <div class="bw-log" role="log" aria-label="聊天记录" tabindex="0"></div>
      <div class="bw-quick" aria-label="快捷问题">
        <button>看最新一集</button><button>找提示词</button><button>制作手记</button>
      </div>
      <form class="bw-form">
        <input aria-label="输入消息" maxlength="500" autocomplete="off" placeholder="想聊点什么？">
        <button type="submit">发送</button>
      </form>
      <div class="bw-tail"><span>站内指引免费 · AI 对话需登录</span><button>清空对话</button></div>
    </section>`;
  document.body.append(root);
  const $=s=>root.querySelector(s);
  const pet=$('#bro-pet'),box=$('#bro-chat'),log=$('.bw-log'),face=$('.bw-face'),modeBtn=$('.bw-switch');
  const input=$('input'),send=$('form button'),status=$('#bw-status');
  const account=()=>session?.user?.id||'guest';
  const local=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem('bro.'+k);sessionStorage.setItem('bro.'+k,v)}catch{}};
  let owner=account(),mode=local('mode')==='cat'?'cat':'bro',unlocked=local('egg')==='1'||mode==='cat';
  let request=null,records=[],cid,drag,manual=false,taps=[],timer,sleepTimer,restoreAfterLogin=false;
  const labels={wall:'打开留言墙',saved:'我的收藏',episodePrompts:'赶早八提示词',play:'播放最新一集',first:'播放《赶早八》',making:'赶早八幕后',posts:'全部文章',series:'动画系列',domain:'建站记录',manual:'词库指南',prompts:'全部提示词',broPrompts:'夸张动画',about:'关于与留言',moments:'看动态'};
  const errors={login_required:'登录后就能继续跟我聊啦。找动画和提示词，直接点下面就行。',rate_limited:'聊得有点快，等一分钟再试吧。',daily_limit:'今天的对话次数用完啦，明天再来。',ai_not_configured:'AI 还没接通，站内指引照常可用。',ai_busy:'AI 有点忙，请稍后再试。',ai_timeout:'等得有点久，稍后再试吧。',interrupted:'连接中断，回复可能不完整。'};
  function announce(state='idle',ms=0){
    clearTimeout(timer);
    root.dataset.state=state;
    status.textContent=({thinking:'思考中…',loading:'正在连接…',typing:'正在回复…',success:'回复完成',error:'暂时没能回复',sleep:'打个盹儿'})[state]||(owner==='guest'?'站内向导':'站内向导 · 已登录');
    if(ms)timer=setTimeout(()=>announce(),ms);
  }
  function wake(){
    clearTimeout(sleepTimer);
    if(root.dataset.state==='sleep')announce();
    sleepTimer=setTimeout(()=>{if(!request&&box.hidden)announce('sleep')},60000);
  }
  function character(){
    root.dataset.mode=mode;
    const cat=mode==='cat';
    $('#bw-name').textContent=cat?'紫喵':'BRO 团子';
    pet.setAttribute('aria-label',cat?'和紫喵聊天':'和团子聊天');
    face.setAttribute('aria-label',cat?'摸摸紫喵':'摸摸团子');
    modeBtn.hidden=!unlocked;
    modeBtn.textContent=cat?'换团子':'换紫喵';
    $('.bw-tail span').textContent=window.BulinConfig.demo?'预览站仅提供站内指引':owner==='guest'?'站内指引免费 · AI 对话需登录':'AI 回复仅供参考';
    input.placeholder=cat?'喵，想聊什么？':'想聊点什么？';
  }
  function swap(next){
    unlocked=true;mode=next;local('egg','1');local('mode',mode);character();
    if(!request)announce('hello',1000);
    message('bot',mode==='cat'?'喵！藏在团子帽子里的紫喵被你发现啦。刚才聊到哪儿了？':'团子回来啦，咱们接着聊！');
  }
  function bottom(){log.scrollTop=log.scrollHeight}
  function message(kind,content){
    const el=document.createElement('div');el.className='bw-msg '+kind;el.textContent=content;log.append(el);bottom();return el;
  }
  function action(el,label,fn){
    const b=document.createElement('button');b.textContent=label;b.type='button';b.onclick=fn;el.append(b);bottom();
  }
  function jump(key){
    toggle(false);
    if(key==='play')return openPlayer(pet);
    if(key==='first')return openPlayer(pet,true,1);
    if(key==='wall')return showGuestbook();
    if(key==='saved'){location.href='prompts.html?kind=saved';return}
    if(key==='episodePrompts'){location.href='prompts.html?kind=bro&q=赶早八';return}
    if(key==='prompts'||key==='broPrompts'){location.href='prompts.html'+(key==='broPrompts'?'?kind=bro':'');return}
    const article={making:'a1',domain:'a3',manual:'a2'}[key];
    if(article)read(article);else go(key);
  }
  function present(item){
    const b=message(item.role==='user'?'me':'bot',item.content);
    for(const key of item.links||[])if(Object.hasOwn(labels,key))action(b,labels[key],()=>jump(key));
    if(item.query)action(b,'搜索「'+item.query+'」',()=>{location.href='prompts.html?q='+encodeURIComponent(item.query)});
  }
  function save(){
    records=records.slice(-30);
    local('conversation',JSON.stringify({owner,cid,records}));
  }
  function reset(load=false){
    request?.abort();request=null;send.textContent='发送';
    let old;
    try{if(load)old=JSON.parse(local('conversation'))}catch{}
    const reuse=old?.owner===owner&&Array.isArray(old.records);
    records=reuse?old.records:[];cid=reuse?old.cid:(crypto.randomUUID?.()||String(Date.now()));
    log.replaceChildren();
    if(!records.length)message('bot',mode==='cat'?'喵，紫喵在这儿！想去哪里逛逛？':'嗨，我是团子！想看动画、翻翻小林的手记，还是找条提示词？');
    records.forEach(present);save();character();announce();
  }
  function toggle(open){
    box.hidden=!open;pet.setAttribute('aria-expanded',String(open));root.classList.toggle('is-open',open);wake();
    if(open){
      layout();bottom();
      if(!request)announce('hello',950);
      if(matchMedia('(pointer:fine)').matches&&!manual)input.focus({preventScroll:true});
      else box.querySelector('.bw-mini').focus({preventScroll:true});
    } else pet.focus({preventScroll:true});
  }
  function query(text){
    if(request||!text)return;
    wake();
    const result=BroChat.guide(text);
    if(result?.mode){swap(result.mode);return}
    const question={role:'user',content:text};
    present(question);
    if(result){
      const answer={role:'assistant',content:result.text,links:result.links,query:result.query};
      present(answer);records.push(question,answer);save();announce('success',950);return;
    }
    if(window.BulinConfig.demo){message('bot','预览站可以帮你找动画、文章和提示词。自由对话请前往正式小站。');return}
    if(owner==='guest'){loginPrompt(message('bot',''),text);return}
    stream(question);
  }
  function loginPrompt(el,text){
    el.textContent=errors.login_required;
    action(el,'登录 / 注册',()=>{input.value=text;toggle(false);openAuth('login');restoreAfterLogin=auth.classList.contains('on')});
  }
  async function stream(question){
    const ctrl=new AbortController();request=ctrl;
    send.textContent='停止';announce('loading');
    const b=message('bot','');b.classList.add('waiting');b.setAttribute('aria-label','等待回复');
    const thinking=setTimeout(()=>{if(b.classList.contains('waiting'))announce('thinking')},450);
    const timeout=setTimeout(()=>ctrl.abort('timeout'),45000);
    let partial='';
    try{
      const reply=await BroChat.ask({messages:[...records,question].map(({role,content})=>({role,content})),character:mode,conversationId:cid,signal:ctrl.signal,
        onText:text=>{
          if(request!==ctrl||ctrl.signal.aborted)return;
          const follow=log.scrollHeight-log.clientHeight-log.scrollTop<65;
          if(!partial){b.classList.remove('waiting');b.removeAttribute('aria-label');announce('typing')}
          b.textContent=partial=text;if(follow)bottom();
        }});
      if(request!==ctrl)return;
      records.push(question,{role:'assistant',content:reply});save();announce('success',1000);
    }catch(e){
      if(request!==ctrl)return;
      b.classList.remove('waiting');b.removeAttribute('aria-label');
      const code=ctrl.signal.aborted?(ctrl.signal.reason==='timeout'?'ai_timeout':'stopped'):e.message;
      if(code==='login_required')loginPrompt(b,question.content);
      else{
        b.textContent=(partial?partial+'\n':'')+(code==='stopped'?'已停止回复。':errors[code]||'暂时连不上，请稍后再试。');
        action(b,'重试',()=>{if(request)return;b.remove();stream(question)});
      }
      announce('error',1500);
    }finally{
      clearTimeout(thinking);clearTimeout(timeout);
      if(request===ctrl){request=null;send.textContent='发送';wake()}
    }
  }
  $('.bw-form').onsubmit=e=>{
    e.preventDefault();
    if(request){request.abort();return}
    const text=input.value.trim();input.value='';query(text);
  };
  input.onkeydown=e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229||request))e.preventDefault()};
  $('.bw-quick').onclick=e=>{if(e.target.matches('button'))query(e.target.textContent)};
  $('.bw-tail button').onclick=()=>{if(confirm('清空当前标签页的对话？')){input.value='';reset()}};
  $('.bw-mini').onclick=()=>toggle(false);
  $('.bw-close').onclick=()=>{request?.abort();toggle(false)};
  modeBtn.onclick=()=>swap(mode==='cat'?'bro':'cat');
  face.onclick=()=>{
    const now=Date.now();taps=taps.filter(t=>now-t<2400);taps.push(now);
    if(taps.length>=3){taps=[];modeBtn.click()}else if(!request)announce('click',580);
  };
  window.addEventListener('bro:egg',()=>{toggle(true);modeBtn.click()});
  window.addEventListener('bro:account',()=>{
    if(owner!==account()){
      owner=account();if(!restoreAfterLogin)input.value='';reset();
    }
  });
  const auth=document.getElementById('auth');
  new MutationObserver(()=>{
    if(restoreAfterLogin&&!auth.classList.contains('on')){restoreAfterLogin=false;toggle(true)}
  }).observe(auth,{attributes:true,attributeFilter:['class']});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden)toggle(false)});
  document.addEventListener('pointerdown',e=>{if(!box.hidden&&!root.contains(e.target))toggle(false)});
  window.addEventListener('bro:panel',()=>{if(!box.hidden)toggle(false)});
  document.querySelector('nav').addEventListener('click',()=>{if(!box.hidden)toggle(false)});
  function place(x,y){
    const nav=document.querySelector('nav').getBoundingClientRect();
    const desktop=matchMedia('(min-width:1024px)').matches;
    const low=4;
    const high=(desktop||document.body.classList.contains('dock-away')?innerHeight:nav.top)-pet.offsetHeight-5;
    x=Math.max(low,Math.min(x,innerWidth-pet.offsetWidth-4));
    y=Math.max(4,Math.min(y,high));
    const top=document.querySelector('#bro-top.show')?.getBoundingClientRect();
    if(top&&x+pet.offsetWidth>top.left-4&&y<top.bottom+4&&y+pet.offsetHeight>top.top-4)x=Math.max(4,top.left-pet.offsetWidth-6);
    Object.assign(pet.style,{left:x+'px',top:y+'px',right:'auto',bottom:'auto'});
  }
  function layout(){
    if(manual){const rect=pet.getBoundingClientRect();place(rect.left,rect.top)}
    const viewport=window.visualViewport;
    const height=viewport?.height||innerHeight,top=viewport?.offsetTop||0;
    const mobile=matchMedia('(max-width:1023px)').matches;
    const navTop=document.body.classList.contains('dock-away')?innerHeight:document.querySelector('nav').getBoundingClientRect().top;
    const edge=(mobile?Math.min(top+height,navTop):top+height)-12;
    box.style.setProperty('--space',Math.max(130,edge-top-10)+'px');
    box.style.bottom=(innerHeight-edge)+'px';
    box.classList.toggle('compact',edge-top<410);
  }
  pet.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    wake();const rect=pet.getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};
    pet.setPointerCapture(e.pointerId);
  };
  pet.onpointermove=e=>{
    if(!drag||!pet.hasPointerCapture(e.pointerId)||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    manual=drag.moved=true;pet.classList.add('moving');place(drag.left+dx,drag.top+dy);
  };
  pet.onpointerup=e=>{if(drag&&drag.id===e.pointerId)pet.classList.remove('moving')};
  pet.onpointercancel=()=>{drag=null;pet.classList.remove('moving')};
  pet.onclick=e=>{if(!drag?.moved||!e.detail)toggle(box.hidden);drag=null};
  pet.onpointerenter=()=>{wake();if(!request)announce('hover',950)};
  pet.onkeydown=e=>{if(e.key==='Home'){manual=false;pet.removeAttribute('style')}};
  window.addEventListener('resize',layout);
  window.addEventListener('bro:dock',layout);
  window.visualViewport?.addEventListener('resize',layout);
  window.visualViewport?.addEventListener('scroll',layout);
  new MutationObserver(layout).observe(document.getElementById('bro-top'),{attributes:true,attributeFilter:['class']});
  reset(true);layout();wake();announce('hello',1200);
})();
