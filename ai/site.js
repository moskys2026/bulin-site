'use strict';
const byId=id=>document.getElementById(id);
const tabs={home:'首页',posts:'文章',series:'bro 系列',moments:'动态',about:'关于'};
let title='小林的 bro 小站';
const {url:SB,key:KEY,demo:isDemo}=BulinConfig;
const H={apikey:KEY,'Content-Type':'application/json'};
const readLocal=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const writeLocal=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
let curTab='home',layer='',trigger=null,curPost=null,toastTimer;
const app=document.querySelector('.app');
const video=byId('ep-video');
const bar=document.createElement('div'),topBtn=document.createElement('button');
bar.id='bro-progress';bar.setAttribute('aria-hidden','true');
topBtn.id='bro-top';topBtn.type='button';topBtn.textContent='顶部';topBtn.setAttribute('aria-label','回到顶部');
document.body.append(bar,topBtn);
function panel(){return byId('p-'+curTab)}
function updateBar(){
  const el=panel(),max=el.scrollHeight-el.clientHeight;
  bar.style.transform='scaleX('+(max>0?Math.min(1,el.scrollTop/max):0)+')';
  const show=el.scrollTop>320;
  topBtn.classList.toggle('show',show);topBtn.tabIndex=show?0:-1;
}
function toTop(){panel().scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})}
topBtn.onclick=toTop;
let scrollFrame;
for(const p of document.querySelectorAll('.panel'))p.addEventListener('scroll',()=>{
  if(!scrollFrame)scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;updateBar()});
},{passive:true});
window.addEventListener('resize',updateBar);
function toast(text){
  const t=byId('toast');clearTimeout(toastTimer);t.textContent=text;t.classList.add('on');
  toastTimer=setTimeout(()=>t.classList.remove('on'),2200);
}
function setTab(t){
  curTab=Object.hasOwn(tabs,t)?t:'home';
  document.title=curTab==='home'?title:tabs[curTab]+' · '+title;
  for(const p of document.querySelectorAll('.panel'))p.classList.toggle('on',p.id==='p-'+curTab);
  for(const b of document.querySelectorAll('nav [data-t]')){
    const on=b.dataset.t===curTab;b.classList.toggle('on',on);
    if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  loadPanelData(curTab);
  window.dispatchEvent(new Event("bro:panel"));
  updateBar();
}
function go(t,push=true){
  if(!Object.hasOwn(tabs,t))t='home';
  if(push&&location.hash!=='#'+t)history[layer?'replaceState':'pushState'](null,'','#'+t);
  if(layer)hideLayer(false);
  if(curTab===t&&push)toTop();
  setTab(t);
}
function showGuestbook(){
  go('about');
  const target=byId('guestbook-title');target.focus({preventScroll:true});
  byId('guestbook').scrollIntoView({block:'start'});
}
function hideLayer(restore=true){
  if(!layer)return;
  if(layer==='player')video.pause();
  if(layer==='auth'&&!isDemo){
    byId('au-pass').value='';byId('au-pass').type='password';
    byId('au-eye').textContent='显示';
  }
  byId(layer).classList.remove('on');
  layer='';curPost=null;app.inert=false;document.body.classList.remove('has-layer');
  if(restore&&trigger?.isConnected&&trigger.offsetWidth)trigger.focus({preventScroll:true});
  trigger=null;
}
function displayLayer(id,from){
  if(layer!==id){
    const source=layer?trigger:from||document.activeElement;
    hideLayer(false);trigger=source;
  }
  layer=id;byId(id).classList.add('on');document.body.classList.add('has-layer');
  app.inert=true;
  const first=byId(id).querySelector('.vclose, .x:last-child')||byId(id).querySelector('button');
  first?.focus({preventScroll:true});
}
function openOverlay(hash,id,from){
  const previous=history.state;
  const state={broLayer:id,base:curTab,canReturn:layer?!!previous?.canReturn:true};
  history[layer?'replaceState':'pushState'](state,'',hash);
  displayLayer(id,from);
}
function closeOverlay(){
  if(!layer)return;
  if(history.state?.broLayer===layer && history.state.canReturn){history.back();return}
  const t=curTab;
  history.replaceState(null,'','#'+t);hideLayer();setTab(t);
}
function read(k,push=true){
  const template=byId('story-'+k);
  if(!template){if(!push)go('posts',false);toast('该文章暂时无法查看');return}
  if(push)openOverlay('#post-'+k,'reader');else displayLayer('reader');
  curPost=k;document.title=template.dataset.title+' · '+title;
  const body=byId('rbody');body.replaceChildren(template.content.cloneNode(true));body.scrollTop=0;
}
let currentEpisode='#ep-01';
function openPlayer(el,push=true,n=el?.dataset?.episode){
  const ep=BulinContent.player(n);
  if(!ep){if(!push)go('series',false);toast('这集暂时无法观看');return}
  currentEpisode=ep.hash;
  if(push)openOverlay(ep.hash,'player',el);else displayLayer('player');
  document.title=ep.hdr+' · '+title;
  byId('player-err').hidden=true;
  if(video.error)video.load();
  video.currentTime=0;
  if(push)video.play()?.catch(()=>{if(video.error)playerErr()});
  else if(video.readyState===0)video.preload='metadata';
}
function playerErr(){byId('player-err').hidden=false}
function closePlayer(){closeOverlay()}
function closeR(){closeOverlay()}
function closeViewer(){closeOverlay()}
function closeAuth(){closeOverlay()}
function route(){
  const key=location.hash.slice(1), state=history.state;
  const article=/^post-a[0-9]+$/.test(key);
  if(state?.broLayer==='finder'||key==='search'){setTab(state?.base||'home');openSearch(false);return}
  if(/^plan-\d+$/.test(key)){
    setTab(state?.base||'series');
    const n=Number(key.slice(5));
    if(BulinContent.ready||BulinContent.episodes.some(x=>x.no===n))BulinContent.preview(n,false);
    return;
  }
  if(article||/^ep-\d+$/.test(key)){
    setTab(state?.base||(article?'posts':'series'));
    if(!BulinContent.ready && !(article?byId('story-'+key.slice(5)):BulinContent.episodes.some(x=>x.no===Number(key.slice(3)))))return;
    if(article)read(key.slice(5),false);else openPlayer(null,false,Number(key.slice(3)));
    return;
  }
  if(state?.broLayer==='auth'&&!session){setTab(state.base);displayLayer('auth');if(!isDemo)authTab(authMode);return}
  if(state?.broLayer==='viewer'&&gallery.length){setTab(state.base);displayLayer('viewer');return}
  hideLayer();setTab(key);
}
window.addEventListener('popstate',route);
window.addEventListener('pagehide',()=>{video.pause()});
document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(!layer){
    if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,textarea,[contenteditable]')){
      e.preventDefault();
      openSearch();
    }
    return;
  }
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeOverlay();return}
  if(layer==='viewer'&&['ArrowLeft','ArrowRight'].includes(e.key))stepImg(e.key==='ArrowRight'?1:-1);
  if(e.key!=='Tab')return;
  const controls=[...byId(layer).querySelectorAll('button,input,[href],video[controls],[tabindex="0"]')].filter(el=>el.offsetWidth&&!el.disabled);
  if(!controls.length)return;
  const first=controls[0],last=controls.at(-1);
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});
function localLink(path){
  return location.protocol==='file:'?'https://bulin.loc.cc/'+path:new URL(path,location.href).href;
}
async function sharePage(label,path){
  const url=localLink(path);
  if(navigator.share){
    try{await navigator.share({title:label,url});return}catch(e){if(e.name==='AbortError')return}
  }
  try{await navigator.clipboard.writeText(url);toast('链接已复制')}
  catch{prompt('请复制链接',url)}
}
function shareArticle(){if(curPost)sharePage(document.title,byId('story-'+curPost)?.dataset.path||'index.html#post-'+curPost)}
function shareEpisode(){sharePage(document.title,'index.html'+currentEpisode)}
function shareSite(){sharePage(document.title,'index.html#'+curTab)}
function filterPosts(input){
  const terms=input.toLowerCase().trim().split(/\s+/);
  let found=0;

  document.querySelectorAll('#plist .post').forEach(p=>{
    const content=(p.textContent+' '+byId('story-'+p.dataset.post).content.textContent).toLowerCase();
    p.hidden=!terms.every(q=>content.includes(q));if(!p.hidden)found++;
  });
  let empty=byId('noResult');
  if(!empty){
    empty=document.createElement('div');empty.id='noResult';empty.className='empty glass';
    empty.innerHTML='<p>没有找到相关文章</p><button class="btn ghost">清空搜索</button>';
    empty.querySelector('button').onclick=()=>{byId('q').value='';filterPosts('');byId('q').focus()};
    byId('plist').appendChild(empty);
  }
  empty.hidden=found>0;
  empty.querySelector('p').textContent=input.trim()?'没有找到相关文章':'还没有发表手记。';
  empty.querySelector('button').hidden=!input.trim();
}

const bro=document.getElementById('bro');let broClicks=[];
bro.addEventListener('click',e=>{const now=Date.now();broClicks=broClicks.filter(t=>now-t<2500);broClicks.push(now);const egg=broClicks.length>=5;if(egg){broClicks=[];document.getElementById('bubble').textContent='紫喵来啦！'}bro.classList.remove('squash');void bro.offsetWidth;bro.classList.add('squash');
if(egg)window.dispatchEvent(new Event('bro:egg'));
else byId('bubble').textContent=['再睡五分钟！','点名了吗？','飞起来啦！','再点一下！'][broClicks.length-1];
clearTimeout(bro._reset);bro._reset=setTimeout(()=>byId('bubble').textContent='嗨，欢迎来玩！',2700);
if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const colors=['#22d3ee','#f472b6','#a78bfa','#34d399','#facc15'];
const r=bro.getBoundingClientRect();for(let i=0;i<(egg?45:14);i++){const c=document.createElement('div');c.className='confetti';c.style.background=colors[i%5];c.style.left=(e.clientX||r.left+r.width/2)+'px';c.style.top=(e.clientY||r.top+r.height/2)+'px';document.body.appendChild(c);
const ang=Math.random()*Math.PI*2,dist=(egg?130:70)+Math.random()*(egg?190:110);
c.animate([{transform:'translate(0,0) rotate(0)',opacity:1},{transform:`translate(${Math.cos(ang)*dist}px,${Math.sin(ang)*dist+90}px) rotate(${Math.random()*540-270}deg)`,opacity:0}],{duration:750+Math.random()*350,easing:'cubic-bezier(.16,1,.3,1)'}).onfinish=()=>c.remove();}});

bro.addEventListener('animationend',e=>{if(e.animationName==='squash')bro.classList.remove('squash')});

document.addEventListener('error',e=>{
  const img=e.target;
  if(img.tagName!=='IMG')return;
  if(img.id==='vimg'){toast('图片无法加载');return}
  if(img.closest('.cover,.recent-item,#preview')&&!img.src.endsWith('ai/bro.svg')){img.src='ai/bro.svg';return}
  if(img.closest('.imgs'))img.alt='这张图片暂时无法显示';
},true);
let gallery=[],gIdx=0;
function openGallery(el){const box=el.closest('.imgs');gallery=[...box.querySelectorAll('img')].map(i=>({src:i.src,alt:i.alt,allow:i.dataset.allowDownload==='1',mid:i.dataset.momentId,idx:i.dataset.idx}));gIdx=[...box.querySelectorAll('img')].indexOf(el);showImg();openOverlay(location.hash||'#moments','viewer',el)}
const hdCache=new Map();
function showImg(){const v=document.getElementById('vimg');const cur=gallery[gIdx];v.src=cur.src;v.alt=cur.alt||'动态图片';document.getElementById('vcount').textContent=(gIdx+1)+' / '+gallery.length;
// 高清查看：预览垫底，view 签名链接回来换 1600px 原图画质；下载仍只看 allow 开关。
// 边界：高清发到浏览器就能被懂行的人存下，只拦下载按钮/右键/拖拽，防君子不防专家。
if(cur.mid!=null&&window.bulinMediaCall){const key=cur.mid+'-'+cur.idx,cached=hdCache.get(key);
 if(cached&&cached.exp>Date.now()){v.src=cached.url}
 else{window.bulinMediaCall({action:'view',moment_id:Number(cur.mid),idx:Number(cur.idx)}).then(d=>{if(d?.url){hdCache.set(key,{url:d.url,exp:Date.now()+80000});if(gallery[gIdx]===cur)v.src=d.url}}).catch(()=>{})}}
 document.getElementById('vprev').style.display=gallery.length>1?'':'none';document.getElementById('vnext').style.display=gallery.length>1?'':'none';
 const dl=document.getElementById('vdownload'),allow=!!gallery[gIdx].allow;
 v.classList.toggle('no-download',!allow);v.draggable=allow;
 if(dl){dl.hidden=!allow;dl.removeAttribute('href');dl.onclick=allow?async e=>{e.preventDefault();try{const d=await window.bulinMediaCall({action:'download',moment_id:Number(gallery[gIdx].mid),idx:Number(gallery[gIdx].idx)},true);location.href=d.url}catch{toast('原图下载未开放或已失效')}}:null}}
function stepImg(d){gIdx=(gIdx+d+gallery.length)%gallery.length;showImg()}
document.getElementById('vimg').addEventListener('contextmenu',e=>{if(!gallery[gIdx]?.allow)e.preventDefault()});
document.getElementById('vimg').addEventListener('dragstart',e=>{if(!gallery[gIdx]?.allow)e.preventDefault()});

let touchX=null;
document.getElementById('viewer').addEventListener('touchstart',e=>{touchX=e.touches[0].clientX},{passive:true});
document.getElementById('viewer').addEventListener('touchend',e=>{if(touchX===null)return;const dx=e.changedTouches[0].clientX-touchX;
 if(Math.abs(dx)>45)stepImg(dx<0?1:-1);touchX=null},{passive:true});
// The preview only offers local sample interactions. The live build uses Supabase.
let session=isDemo?null:BulinCloud.getSession();
let authMode='login';
function accountName(){
  if(session?.user)return 'bro';
  try{return localStorage.getItem('nick')||''}catch{return ''}
}
function saveSession(d){
  if(!d?.access_token||!d.user)throw Error('session_required');
  session={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:d.expires_at||(Math.floor(Date.now()/1000)+(d.expires_in||3600)),user:d.user};
  if(!writeLocal('bro_session',session))toast('浏览器未能保存登录状态。');
  renderAccount();
}
function clearSession(){session=null;try{localStorage.removeItem('bro_session')}catch{}renderAccount()}
function renderAccount(){
  const user=session?.user,name=accountName();
  byId('user-label').textContent=user?name:'登录';
  byId('ctoggle').textContent=user?'＋ 发动态':'＋ 发动态（需登录）';
  byId('acc-name').textContent=user?name:'还没登录';
  byId('acc-sub').textContent=isDemo?'预览数据只保存在此浏览器':user?user.email||'已登录':'登录后可发布动态、评论和留言';
  byId('acc-btn').textContent=user?'退出登录':'登录 / 注册';
  byId('acc-btn').onclick=user?logout:()=>openAuth('login');
  const nick=byId('g-name');
  if(!nick.value||nick.value===nick.dataset.previous)nick.value=user?name.slice(0,12):'';
  nick.dataset.previous=nick.value;
  if(!user){byId('cbody').style.display='none';byId('ctoggle').setAttribute('aria-expanded','false')}
  window.dispatchEvent(new Event('bro:account'));
}
async function authFetch(path,opts){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
  try{
    const r=await fetch(SB+path,{headers:H,signal:ctrl.signal,...opts});
    const d=await r.json().catch(()=>null);return {r,d};
  }finally{clearTimeout(timer)}
}
function authErr(d){const m=((d&&(d.msg||d.message||d.error_description||d.error))||'').toLowerCase();
 if(m.includes('already registered')||m.includes('already exists'))return '这个邮箱已经注册过啦，直接登录吧';
 if(m.includes('invalid login')||m.includes('invalid credentials'))return '邮箱或密码不对，再检查一下';
 if(m.includes('email not confirmed'))return '邮箱还没确认，去邮箱点一下确认链接再登录';
 if(m.includes('password'))return '密码太弱，至少 6 位，换个长一点的';
 if(m.includes('rate')||m.includes('too many'))return '操作太频繁啦，等一分钟再试';
 if(m.includes('invalid email')||m.includes('unable to validate'))return '邮箱格式好像不对';
 return '没成功，再试一次（'+((d&&(d.msg||d.message))||'网络问题')+'）'}
function headAcc(){if(session?.user){go('about');toTop()}else openAuth('login')}
function openAuth(mode){
  openOverlay(location.hash||'#'+curTab,'auth');
  if(isDemo)return;
  authTab(mode||'login');
}

function authTab(mode){authMode=mode;
 byId('tab-login').setAttribute('aria-pressed',String(mode==='login'));
 byId('tab-signup').setAttribute('aria-pressed',String(mode==='signup'));
 document.getElementById('tab-login').classList.toggle('on',mode==='login');document.getElementById('tab-signup').classList.toggle('on',mode==='signup');
 document.getElementById('row-nick').style.display=mode==='signup'?'block':'none';
 document.getElementById('au-submit').textContent=mode==='signup'?'注册并登录':'登录';
 document.getElementById('au-switch').textContent=mode==='signup'?'已有账号，去登录':'没有账号，去注册';
 document.getElementById('au-pass').autocomplete=mode==='signup'?'new-password':'current-password';
 const msg=document.getElementById('au-msg');msg.textContent='';msg.className='auth-msg'}
async function submitAuth(e){e.preventDefault();const email=document.getElementById('au-email').value.trim(),pass=document.getElementById('au-pass').value,nick=document.getElementById('au-nick').value.trim();
 const msg=document.getElementById('au-msg'),btn=document.getElementById('au-submit');msg.className='auth-msg';
 if(isDemo||btn.disabled)return false;
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){msg.textContent='邮箱格式好像不对';return false}
 if(pass.length<6){msg.textContent='密码至少 6 位';return false}
 btn.disabled=true;btn.textContent='bro 努力中…';
 try{
  if(authMode==='signup'){const{r,d}=await authFetch('/auth/v1/signup',{method:'POST',body:JSON.stringify({email:email,password:pass,data:{nickname:'bro',bro_avatar:(localStorage.getItem('bro_avatar')==='girl'?'girl':'boy')}})});
   if(!r.ok){msg.textContent=authErr(d)}
   else if(d&&d.access_token){saveSession(d);closeAuth();toast('注册成功，欢迎 '+(nick||'')+' 🎉');renderFeed()}
   else{authTab('login');msg.className='auth-msg ok';msg.textContent='注册成功！去邮箱点确认链接，然后回来登录（没看到就翻翻垃圾邮件）'}}
  else{const{r,d}=await authFetch('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:email,password:pass})});
   if(!r.ok||!d?.access_token){msg.textContent=authErr(d)}
   else{saveSession(d);closeAuth();toast('登录成功，欢迎回来 '+accountName()+' 🎉');renderFeed()}}
 }catch(err){msg.textContent='网络连不上云端，等会儿再试'}
 btn.disabled=false;btn.textContent=authMode==='signup'?'注册并登录':'登录';return false}
async function forgotPass(){if(isDemo)return;const email=document.getElementById('au-email').value.trim();const msg=document.getElementById('au-msg');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){msg.className='auth-msg';msg.textContent='先在上面填你的邮箱，再点忘记密码';return}
 try{const{r,d}=await authFetch('/auth/v1/recover',{method:'POST',body:JSON.stringify({email:email})});
 msg.className='auth-msg '+(r.ok?'ok':'');msg.textContent=r.ok?'如果这个邮箱注册过，重置邮件已经发啦，去邮箱点链接设新密码。没收到？可能是还没注册，点右下「去注册」就行 😴':'没发成功，'+authErr(d)}catch{msg.className='auth-msg';msg.textContent='网络异常，请稍后再试'}}
async function logout(){if(!confirm('退出登录？'))return;
 if(isDemo){clearSession();renderFeed();return}
 try{await fetch(SB+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+(session?session.access_token:'')}})}catch(e){}
 clearSession();toast('已退出，bro 等你回来');renderFeed()}
async function refreshSession(){if(!session||isDemo)return;
 if(session.expires_at&&session.expires_at>Math.floor(Date.now()/1000)+60)return;
 const current=session;try{const{r,d}=await authFetch('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});
  if(current!==session)return;
  if(r.ok&&d?.access_token)saveSession(d);else if([400,401].includes(r.status))clearSession()}catch(e){renderAccount()}}
// email confirm / recovery links land with #access_token=...
(function(){const h=location.hash;if(!isDemo&&h.includes('access_token=')){const q=new URLSearchParams(h.slice(1));
 const tok=q.get('access_token'),type=q.get('type');
 history.replaceState(null,'','#about');
 fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+tok}}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(u=>{
  saveSession({access_token:tok,refresh_token:q.get('refresh_token'),expires_in:+q.get('expires_in')||3600,user:u});
  history.replaceState(null,'','#about');go('about',false);
  toast(type==='recovery'?'已登录，记得在账号里改密码':'邮箱确认成功，已自动登录 🎉')}).catch(()=>toast('链接已过期或网络不可用，请重新登录。'))}})();
let adminCheck=0;
async function showManage(){
 const ticket=++adminCheck, link=byId('manage-link');
 link.hidden=true;
 if(BulinCloud.demo){link.hidden=false;return}
 if(!session?.access_token||session.expires_at<Date.now()/1000+60)return;
 try{
  const r=await fetch(SB+'/rest/v1/rpc/bulin_is_admin',{method:'POST',headers:{...H,Authorization:'Bearer '+session.access_token},body:'{}'});
  const ok=r.ok&&await r.json();if(ticket===adminCheck)link.hidden=ok!==true;
 }catch{}
}
window.addEventListener('bro:account',showManage);
window.addEventListener('storage',e=>{
 if(!isDemo&&e.key==='bro_session'){
   session=BulinCloud.getSession();renderAccount();renderFeed();
 }
});
document.addEventListener('DOMContentLoaded',()=>{
 renderAccount();refreshSession();route();
});

(function(){var eye=document.getElementById('au-eye'),pass=document.getElementById('au-pass');
 if(eye&&pass)eye.addEventListener('click',function(){pass.type=pass.type==='password'?'text':'password';eye.textContent=pass.type==='password'?'显示':'隐藏';pass.focus()});
 function inject(){if(isDemo)return;var out=byId('acc-btn');if(out.textContent!=='退出登录'){byId('au-chgpw')?.remove();return}
  if(!out||document.getElementById('au-chgpw'))return;
  var wrap=document.createElement('div');wrap.id='au-chgpw';wrap.style.cssText='margin-top:10px;display:flex;gap:8px;flex-wrap:wrap';
  wrap.innerHTML='<input id="au-newpass" type="password" aria-label="新密码" autocomplete="new-password" placeholder="新密码（至少 6 位）" style="flex:1;min-width:160px;padding:10px 12px;border-radius:12px;border:2px solid #ead9ae;font:inherit">'
   +'<button type="button" id="au-chgpw-btn" style="padding:10px 16px;border-radius:12px;border:0;background:#ffb020;font:inherit;font-weight:700;cursor:pointer">修改密码</button>'
   +'<span id="au-chgpw-msg" style="width:100%;font-size:14px"></span>';
  out.parentNode.insertBefore(wrap,out);
  document.getElementById('au-chgpw-btn').addEventListener('click',async function(){
   var np=document.getElementById('au-newpass').value,msg=document.getElementById('au-chgpw-msg');
   if(!np||np.length<6){msg.textContent='新密码至少 6 位呀 bro 🥲';return}
   if(!(typeof session!=='undefined'&&session&&session.access_token)){msg.textContent='先登录再改密码 👋';return}
   msg.textContent='改着呢…';
   try{var r=await fetch(SB+'/auth/v1/user',{method:'PUT',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({password:np})});
    msg.textContent=r.ok?'✅ 密码改好啦，下次用新密码登录':'没改成，再试一次 🥲';
    if(r.ok)document.getElementById('au-newpass').value='';
   }catch(e){msg.textContent='网络开小差了，再试一次 🥲'}})}
 new MutationObserver(inject).observe(byId('acc-btn'),{childList:true,subtree:true});inject();
})();

// A fixed mobile dock slides without changing the panel's scroll height.
(function mobileNavigation(){
  const compact=matchMedia('(max-width:1023px)');
  const dock=document.querySelector('.site-header nav');
  const foot=document.querySelector('.app > footer');
  const pages=document.querySelectorAll('.panel');
  const body=document.body;
  let last=0,travel=0,direction=0,raf=0,active=panel();
  function notify(){window.dispatchEvent(new Event('bro:dock'))}
  function hide(hidden){
    if(hidden===body.classList.contains('dock-away'))return;
    body.classList.toggle('dock-away',hidden);
    notify();
  }
  function measure(){
    document.documentElement.style.setProperty('--dock-height',dock.offsetHeight+'px');
    notify();
  }
  function resetDock(){
    active=panel();last=active.scrollTop;direction=0;travel=0;hide(false);
  }
  function onScroll(){
    raf=0;
    if(!compact.matches||layer||!active||panel()!==active)return;
    const current=Math.max(0,Math.min(active.scrollTop,active.scrollHeight-active.clientHeight));
    const dy=current-last;last=current;
    if(current<=12){hide(false);direction=travel=0;return}
    if(!dy)return;
    if(Math.sign(dy)!==direction){direction=Math.sign(dy);travel=0}
    travel+=Math.abs(dy);
    if(direction>0&&current>25&&travel>=16)hide(true);
    else if(direction<0&&travel>=8)hide(false);
  }
  for(const el of pages){
    const copy=foot.cloneNode(true);copy.className='mobile-foot';el.append(copy);
    el.addEventListener('scroll',()=>{if(compact.matches&&el===active&&!raf)raf=requestAnimationFrame(onScroll)},{passive:true});
  }
  if(window.ResizeObserver)new ResizeObserver(measure).observe(dock);
  window.addEventListener('resize',measure);
  window.addEventListener('bro:content',updateBar);
  function watchKeyboard(){
    const editable=document.activeElement?.matches('input,textarea,[contenteditable]');
    body.classList.toggle('typing',!!editable&&compact.matches);
  }
  document.addEventListener('focusin',watchKeyboard);
  document.addEventListener('focusout',()=>requestAnimationFrame(watchKeyboard));
  window.addEventListener('bro:panel',resetDock);
  dock.addEventListener('transitionend',notify);
  dock.addEventListener('focusin',()=>hide(false));
  document.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key==='Home')hide(false)});
  compact.addEventListener('change',()=>{resetDock();measure()});
  measure();resetDock();
})();

// bro 头像选择（网站）：登录后 PUT /auth/v1/user 改 metadata，触发器同步旧帖
function broFace(){return session?.user?.user_metadata?.bro_avatar==='girl'?'girl':(localStorage.getItem('bro_avatar')==='girl'?'girl':'boy')}
async function setBroFace(face){
  try{localStorage.setItem('bro_avatar',face)}catch{}
  if(!session?.access_token){toast('已选好，注册时会带上');renderBroPicker();return}
  const r=await fetch(SB+'/auth/v1/user',{method:'PUT',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({data:{nickname:'bro',bro_avatar:face}})});
  if(!r.ok){toast('头像没同步成功，稍后再试');return}
  const u=await r.json().catch(()=>null);if(u&&session.user)session.user.user_metadata={...(session.user.user_metadata||{}),nickname:'bro',bro_avatar:face};
  writeLocal('bro_session',session);toast('头像已换好');renderBroPicker();if(typeof renderFeed==='function')renderFeed();
}
function renderBroPicker(){
  let box=document.getElementById('bro-picker');
  if(!box){const host=document.getElementById('acc-sub')?.parentElement;if(!host)return;
    box=document.createElement('div');box.id='bro-picker';box.style.cssText='display:flex;gap:12px;margin-top:10px';
    host.append(box);}
  box.replaceChildren(...['boy','girl'].map(f=>{
    const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',f==='boy'?'橙帽男生头像':'紫帽女生头像');
    b.style.cssText='border:3px solid '+(broFace()===f?'#ff754c':'transparent')+';border-radius:50%;padding:0;background:none;cursor:pointer';
    const img=document.createElement('img');img.src='/icons/bro-'+f+'.webp';img.alt='';img.width=56;img.height=56;img.style.borderRadius='50%';
    b.append(img);b.onclick=()=>setBroFace(f);return b;
  }));
}
window.addEventListener('bro:account',()=>setTimeout(renderBroPicker,0));
(()=>{const s=document.createElement('style');s.textContent='.ava{object-fit:cover}.cava{width:22px;height:22px;border-radius:50%;vertical-align:-5px;margin-right:6px;object-fit:cover}';document.head.append(s)})();
