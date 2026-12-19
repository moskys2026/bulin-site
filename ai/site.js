'use strict';
const byId=id=>document.getElementById(id);
const tabs={home:'首页',posts:'文章',series:'bro 系列',moments:'动态',about:'关于'};
let title='小林的 bro 小站';
const layers=['reader','player','auth','viewer'];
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
  if(article||/^ep-\d+$/.test(key)){
    setTab(state?.base||(article?'posts':'series'));
    if(!BulinContent.ready)return;
    if(article)read(key.slice(5),false);else openPlayer(null,false,Number(key.slice(3)));
    return;
  }
  if(state?.broLayer==='auth'){setTab(state.base);displayLayer('auth');return}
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
      if(curTab!=='posts')go('posts');
      byId('q').focus();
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
function shareArticle(){if(curPost)sharePage(document.title,byId('story-'+curPost).dataset.path)}
function shareEpisode(){sharePage(document.title,'index.html'+currentEpisode)}
function shareSite(){sharePage(document.title,'index.html#'+curTab)}
function filterPosts(input){
  const terms=input.toLowerCase().trim().split(/\s+/);
  let found=0;

  document.querySelectorAll('#plist .post').forEach((p,i)=>{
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
}

const bro=document.getElementById('bro');let broClicks=[];
bro.addEventListener('click',e=>{const now=Date.now();broClicks=broClicks.filter(t=>now-t<2500);broClicks.push(now);const egg=broClicks.length>=5;if(egg){broClicks=[];document.getElementById('bubble').textContent='bro 被你点醒啦！！🎉'}bro.classList.remove('squash');void bro.offsetWidth;bro.classList.add('squash');
if(egg)window.dispatchEvent(new Event('bro:egg'));
if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const colors=['#22d3ee','#f472b6','#a78bfa','#34d399','#facc15'];
for(let i=0;i<(egg?45:14);i++){const c=document.createElement('div');c.className='confetti';c.style.background=colors[i%5];const r=bro.getBoundingClientRect();c.style.left=(e.clientX||r.left+r.width/2)+'px';c.style.top=(e.clientY||r.top+r.height/2)+'px';document.body.appendChild(c);
const ang=Math.random()*Math.PI*2,dist=(egg?130:70)+Math.random()*(egg?190:110);
c.animate([{transform:'translate(0,0) rotate(0)',opacity:1},{transform:`translate(${Math.cos(ang)*dist}px,${Math.sin(ang)*dist+90}px) rotate(${Math.random()*540-270}deg)`,opacity:0}],{duration:750+Math.random()*350,easing:'cubic-bezier(.16,1,.3,1)'}).onfinish=()=>c.remove();}});

bro.addEventListener('animationend',e=>{if(e.animationName==='squash')bro.classList.remove('squash')});
function toggleComposer(){const b=document.getElementById('cbody');const opening=getComputedStyle(b).display==='none';if(opening&&needLogin())return;b.style.display=opening?'block':'none';if(opening)document.getElementById('mtext').focus()}

document.addEventListener('error',e=>{if(e.target.tagName==='IMG'){e.target.style.display='none'}},true);

const SB2='https://apbccntxefduchvnivsz.supabase.co',K2='sb_publishable_HhUW1sFigSVcepsQ5z41Yw_dChsAIbE',H2={apikey:K2,Authorization:'Bearer '+K2,'Content-Type':'application/json'};function esc2(t){return (t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;')}function vid(){let v=localStorage.getItem('visitorId');if(!v){v='v'+Math.random().toString(36).slice(2);localStorage.setItem('visitorId',v)}return v}
async function loadGuest(){try{const r=await fetch(SB2+'/rest/v1/guestbook?select=name,text,created_at&order=created_at.desc&limit=30',{headers:H2});const d=await r.json();if(!r.ok||!Array.isArray(d))throw Error();
 document.getElementById('g-list').innerHTML=d.length?d.map(g=>'<div style="padding:8px 0;border-top:1px dashed #e3d5b8"><b>'+esc2(g.name)+'</b> <span style="color:#7a6f57;font-size:12px">'+new Date(g.created_at).toLocaleDateString()+'</span><br>'+esc2(g.text)+'</div>').join(''):'<p>还没人留言，你来当第一个 😴</p>'}catch(e){document.getElementById('g-list').innerHTML='<p>留言暂时没加载出来。</p><button class="btn ghost" onclick="loadGuest()">重新加载</button>'}}
async function postGuest(){if(needLogin())return;const name=document.getElementById('g-name').value.trim()||'访客';const text=document.getElementById('g-text').value.trim();if(!text){toast('写点什么吧');return}
 try{const r=await fetch(SB2+'/rest/v1/rpc/add_guest',{method:'POST',headers:H2,body:JSON.stringify({p_name:name,p_text:text,p_visitor:vid()})});
 const d=await r.json().catch(()=>null);if(!r.ok){toast('留言失败，请稍后再试');return}if(d==='rate'){toast('留太快啦，等一会儿');return}document.getElementById('g-text').value='';toast('留言成功 🎉');loadGuest()}catch{toast('网络异常，留言还在输入框里')}}
async function visitCount(){try{const r=await fetch(SB2+'/rest/v1/rpc/bump_visit',{method:'POST',headers:H2,body:JSON.stringify({p_visitor:vid()})});const n=await r.json();
 try{if(Number.isFinite(n))localStorage.setItem('bro.lastVisits',JSON.stringify({n,at:Date.now()}))}catch{}
 document.getElementById('visit-count').textContent='👀 已有 '+n+' 位朋友来过小站'}catch(e){}}
// Only fetch large community data when its panel is opened.
let loadedGuest=false, loadedFeed=false;
function loadPanelData(t) {
 if(t==='about'&&!loadedGuest){ loadedGuest=true; loadGuest() }
 if(t==='moments'&&!loadedFeed){ loadedFeed=true; renderFeed() }
}
document.addEventListener('DOMContentLoaded',()=>{
 loadPanelData(curTab);
 if(location.hostname==='bulin.loc.cc') visitCount();
});
const lines=['bro 上线啦！','今天也要赶早八','夸张，但不恐怖','点我有彩带哦','23:59 截止？！','被窝：回来吧你'];let li=0;
setInterval(()=>{if(document.hidden||curTab!=='home'||layer||matchMedia('(prefers-reduced-motion:reduce)').matches)return;li=(li+1)%lines.length;byId('bubble').textContent=lines[li]},5000);
// moments (Supabase cloud, whole web)
const SB='https://apbccntxefduchvnivsz.supabase.co',KEY='sb_publishable_HhUW1sFigSVcepsQ5z41Yw_dChsAIbE';
const H={apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'};
let picked=[],feedLimit=10,likedSet=new Set(JSON.parse(localStorage.getItem('liked')||'[]'));let visitorId=localStorage.getItem('visitorId');if(!visitorId){visitorId='v'+Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem('visitorId',visitorId)}
document.getElementById('mfile').addEventListener('change',async e=>{
 if(e.target.files.length>9-picked.length)toast('一条动态最多 9 张图片');
 for(const f of [...e.target.files].slice(0,9-picked.length)){const d=await shrink(f);if(d)picked.push(d)}
 e.target.value='';showThumbs()});
function shrink(f){return new Promise(res=>{const url=URL.createObjectURL(f),img=new Image();img.onload=()=>{const c=document.createElement('canvas');const k=Math.min(1,900/Math.max(img.width,img.height));c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);res(c.toDataURL('image/jpeg',.82))};img.onerror=()=>{URL.revokeObjectURL(url);res('')};img.src=url})}
function showThumbs(){
 const box=byId('thumbs');box.replaceChildren();
 picked.forEach((src,i)=>{
  const button=document.createElement('button');button.type='button';button.setAttribute('aria-label','移除第 '+(i+1)+' 张图片');
  button.onclick=()=>{if(!window._publishing){picked.splice(i,1);showThumbs()}};
  const img=new Image();img.src=src;img.alt='';button.append(img);box.append(button);
 });
}
function needLogin(){try{const ss=JSON.parse(localStorage.getItem('bro_session')||'null');if(ss&&ss.user)return false}catch(e){}toast('登录后才能互动，有自己的昵称，换手机也不丢 😴');openAuth('login');return true}
async function publish(){if(needLogin())return;if(window._publishing)return;const t=document.getElementById('mtext').value.trim();if(!t&&!picked.length){toast('写点什么或选张图吧');return}
 window._publishing=true;toast('发布中…');const token=Math.random().toString(36).slice(2)+Date.now().toString(36);const m={id:Date.now(),text:t,imgs:picked.slice(),likes:0,owner_token:token};myTokens[m.id]=token;localStorage.setItem('myTokens',JSON.stringify(myTokens));
 try{const r=await fetch(SB+'/rest/v1/rpc/publish_moment',{method:'POST',headers:H,body:JSON.stringify({mid:m.id,mtext:m.text,mimgs:m.imgs,mtoken:token,mvisitor:visitorId})});
 const res=await r.json().catch(()=>null);if(res==='ok'){picked=picked.slice(m.imgs.length);showThumbs();const field=document.getElementById('mtext');if(field.value.trim()===t)field.value='';renderFeed();toast('动态发布啦 🎉')}else if(res==='rate')toast('发太快啦，1 分钟后再发');else toast('发布失败，再试一次')}catch{toast('网络异常，草稿已保留')}finally{window._publishing=false}}
async function renderFeed(){if(curTab!=='moments'){loadedFeed=false;return}loadedFeed=true;const feed=document.getElementById('feed');
 if(!feed.childElementCount)feed.textContent='正在加载动态…';
 try{const r=await fetch(SB+'/rest/v1/moments?select=id,text,imgs,likes,created_at&order=id.desc&limit='+feedLimit+'',{headers:H});const out=await r.json();if(!r.ok||!Array.isArray(out))throw Error();
 feed.innerHTML=(out.length?out.map(m=>`
 <div class="moment glass"><div class="who"><div class="ava">😴</div><div><b>小林</b><div class="time">${new Date(m.id).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</div></div></div>
 ${m.text?`<div class="txt">${m.text.replace(/</g,'&lt;')}</div>`:''}
 ${m.imgs&&m.imgs.length?`<div class="imgs ${m.imgs.length===1?'one':''}">${m.imgs.map(s=>`<img src="${s}" loading="lazy" decoding="async" alt="${esc2((m.author||'小林')+'的动态配图'+(m.text?'：'+m.text.slice(0,40):'')).replace(/"/g,'&quot;')}" role="button" tabindex="0" onkeydown="if(event.key===&quot;Enter&quot;||event.key===&quot; &quot;){event.preventDefault();this.click()}" onclick="openGallery(this)">`).join('')}</div>`:''}
 <div class="ops"><button type="button" class="${likedSet.has(m.id)?'liked':''}" onclick="like(${m.id},${m.likes||0})">${likedSet.has(m.id)?'❤️':'🤍'} ${m.likes||''}</button><button type="button" onclick="toggleComments(${m.id})">💬 评论</button>${myTokens[m.id]?`<button type="button" onclick="delMoment(${m.id})">🗑️ 删除</button>`:``}</div>
<div class="comments" id="c-${m.id}"><div id="cl-${m.id}"></div><div class="crow"><input aria-label="评论昵称" id="cn-${m.id}" maxlength="12" placeholder="昵称" value="${escAttr(accountName())}"><input aria-label="评论内容" id="ct-${m.id}" maxlength="200" placeholder="说点什么…"><button type="button" class="btn" onclick="addComment(${m.id})">发送</button></div></div></div>`).join('')
 :'<div class="empty glass">还没有动态，发第一条吧 🌈</div>')+(out.length>=feedLimit?'<button type="button" class="btn ghost more" onclick="loadMore()">加载更多</button>':'')}catch(e){feed.innerHTML='<div class="empty glass">动态暂时没加载出来<br><button type="button" class="btn" style="margin-top:10px" onclick="renderFeed()">再试一次</button></div>'}}
async function like(id,n){if(needLogin())return;const on=likedSet.has(id);if(liking.has(id))return;liking.add(id);
 try{const response=await fetch(SB+'/rest/v1/rpc/toggle_like',{method:'POST',headers:H,body:JSON.stringify({mid:id,mvisitor:visitorId})});
 if(!response.ok)throw Error();
 on?likedSet.delete(id):likedSet.add(id);localStorage.setItem('liked',JSON.stringify([...likedSet]));renderFeed()
 }catch{toast('未能更新点赞，请稍后重试')}finally{liking.delete(id)}
}
const liking=new Set();


let gallery=[],gIdx=0;
function openGallery(el){const box=el.closest('.imgs');gallery=[...box.querySelectorAll('img')].map(i=>({src:i.src,alt:i.alt}));gIdx=gallery.findIndex(g=>g.src===el.src);showImg();openOverlay(location.hash||'#moments','viewer',el)}
function showImg(){const v=document.getElementById('vimg');v.src=gallery[gIdx].src;v.alt=gallery[gIdx].alt||'动态图片';document.getElementById('vcount').textContent=(gIdx+1)+' / '+gallery.length;
 document.getElementById('vprev').style.display=gallery.length>1?'':'none';document.getElementById('vnext').style.display=gallery.length>1?'':'none'}
function stepImg(d){gIdx=(gIdx+d+gallery.length)%gallery.length;showImg()}

let touchX=null;
document.getElementById('viewer').addEventListener('touchstart',e=>{touchX=e.touches[0].clientX},{passive:true});
document.getElementById('viewer').addEventListener('touchend',e=>{if(touchX===null)return;const dx=e.changedTouches[0].clientX-touchX;
 if(Math.abs(dx)>45)stepImg(dx<0?1:-1);touchX=null},{passive:true});
// own-moment delete via owner token
let myTokens=JSON.parse(localStorage.getItem('myTokens')||'{}');
async function delMoment(id){if(!confirm('删掉这条动态？'))return;
 const r=await fetch(SB+'/rest/v1/rpc/delete_moment',{method:'POST',headers:H,body:JSON.stringify({mid:id,token:myTokens[id]||''})});
 const ok=await r.json().catch(()=>false);
 if(ok){delete myTokens[id];localStorage.setItem('myTokens',JSON.stringify(myTokens));renderFeed();toast('已删除')}else toast('删除失败')}
// load more
async function loadMore(){feedLimit+=10;await renderFeed()}
async function toggleComments(id){const box=document.getElementById('c-'+id);box.classList.toggle('on');if(box.classList.contains('on'))loadComments(id)}
async function loadComments(id){const el=document.getElementById('cl-'+id);el.innerHTML='<div class="comment">加载中…</div>';
 try{const r=await fetch(SB+'/rest/v1/comments?moment_id=eq.'+id+'&select=id,moment_id,name,text,created_at&order=id.asc&limit=50',{headers:H});const cs=await r.json();
 el.innerHTML=cs.length?cs.map(c=>'<div class="comment"><b>'+c.name.replace(/</g,'&lt;')+'</b>：'+c.text.replace(/</g,'&lt;')+'</div>').join(''):'<div class="comment">还没有评论，抢沙发</div>'}catch(e){el.innerHTML='<div class="comment">评论加载失败</div>'}}
async function addComment(id){if(needLogin())return;if(window['_c'+id])return;window['_c'+id]=true;setTimeout(()=>window['_c'+id]=false,2000);const name=document.getElementById('cn-'+id).value.trim()||'访客';localStorage.setItem('nick',name);const text=document.getElementById('ct-'+id).value.trim();
 if(!text){toast('写点什么吧');return}
 try{const r=await fetch(SB+'/rest/v1/rpc/add_comment',{method:'POST',headers:H,body:JSON.stringify({cid:Date.now(),mid:id,cname:name,ctext:text,cvisitor:visitorId})});
 const res=await r.json().catch(()=>null);if(res==='ok'){document.getElementById('ct-'+id).value='';loadComments(id);toast('评论成功')}else if(res==='rate')toast('评太快啦，30 秒后再评');else toast('评论失败，再试一次')}catch{toast('网络异常，请稍后再试')}}

// ---- account (Supabase Auth, email + password) ----
let session=null;try{session=JSON.parse(localStorage.getItem('bro_session')||'null')}catch(e){}
let authMode='login';
function escAttr(t){return (t||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}
function accountName(){if(session&&session.user){const u=session.user;return (u.user_metadata&&u.user_metadata.nickname)||(u.email||'').split('@')[0]}return localStorage.getItem('nick')||''}
function saveSession(d){if(d&&d.access_token){session={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:d.expires_at||(Math.floor(Date.now()/1000)+(d.expires_in||3600)),user:d.user};localStorage.setItem('bro_session',JSON.stringify(session))}renderAccount()}
function clearSession(){session=null;localStorage.removeItem('bro_session');renderAccount()}
function renderAccount(){window.dispatchEvent(new Event("bro:account"));const n=document.getElementById('acc-name'),sub=document.getElementById('acc-sub'),btn=document.getElementById('acc-btn'),ava=document.getElementById('acc-ava'),head=document.getElementById('head-acc');if(head)head.textContent=(session&&session.user)?('🎉 '+accountName()):'登录';const ct=document.getElementById('ctoggle');if(ct)ct.textContent=(session&&session.user)?'＋ 发动态':'＋ 发动态（需登录）';if(!n)return;
 if(session&&session.user){n.textContent=accountName();sub.textContent=session.user.email||'';ava.textContent='🎉';btn.textContent='退出登录';btn.onclick=logout}
 else{n.textContent='还没登录';sub.textContent='登录后可设置昵称';ava.textContent='😴';btn.textContent='登录 / 注册';btn.onclick=()=>openAuth('login')}}
async function authFetch(path,opts){const r=await fetch(SB+path,Object.assign({headers:{apikey:KEY,'Content-Type':'application/json'}},opts||{}));const d=await r.json().catch(()=>null);return{r,d}}
function authErr(d){const m=((d&&(d.msg||d.message||d.error_description||d.error))||'').toLowerCase();
 if(m.includes('already registered')||m.includes('already exists'))return '这个邮箱已经注册过啦，直接登录吧';
 if(m.includes('invalid login')||m.includes('invalid credentials'))return '邮箱或密码不对，再检查一下';
 if(m.includes('email not confirmed'))return '邮箱还没确认，去邮箱点一下确认链接再登录';
 if(m.includes('password'))return '密码太弱，至少 6 位，换个长一点的';
 if(m.includes('rate')||m.includes('too many'))return '操作太频繁啦，等一分钟再试';
 if(m.includes('invalid email')||m.includes('unable to validate'))return '邮箱格式好像不对';
 return '没成功，再试一次（'+((d&&(d.msg||d.message))||'网络问题')+'）'}
function headAcc(){if(session&&session.user)go('about');else openAuth('login')}
function openAuth(mode){openOverlay(location.hash||'#'+curTab,'auth');authTab(mode||'login')}

function authTab(mode){authMode=mode;document.getElementById('tab-login').classList.toggle('on',mode==='login');document.getElementById('tab-signup').classList.toggle('on',mode==='signup');
 document.getElementById('row-nick').style.display=mode==='signup'?'block':'none';
 document.getElementById('au-submit').textContent=mode==='signup'?'注册并登录':'登录';
 document.getElementById('au-switch').textContent=mode==='signup'?'已有账号，去登录':'没有账号，去注册';
 document.getElementById('au-pass').autocomplete=mode==='signup'?'new-password':'current-password';
 const msg=document.getElementById('au-msg');msg.textContent='';msg.className='auth-msg'}
async function submitAuth(e){e.preventDefault();const email=document.getElementById('au-email').value.trim(),pass=document.getElementById('au-pass').value,nick=document.getElementById('au-nick').value.trim();
 const msg=document.getElementById('au-msg'),btn=document.getElementById('au-submit');msg.className='auth-msg';
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){msg.textContent='邮箱格式好像不对';return false}
 if(pass.length<6){msg.textContent='密码至少 6 位';return false}
 btn.disabled=true;btn.textContent='bro 努力中…';
 try{
  if(authMode==='signup'){const{r,d}=await authFetch('/auth/v1/signup',{method:'POST',body:JSON.stringify({email:email,password:pass,data:{nickname:nick||email.split('@')[0]}})});
   if(!r.ok){msg.textContent=authErr(d)}
   else if(d&&d.access_token){saveSession(d);closeAuth();toast('注册成功，欢迎 '+(nick||'')+' 🎉');renderFeed()}
   else{authTab('login');msg.className='auth-msg ok';msg.textContent='注册成功！去邮箱点确认链接，然后回来登录（没看到就翻翻垃圾邮件）'}}
  else{const{r,d}=await authFetch('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:email,password:pass})});
   if(!r.ok){msg.textContent=authErr(d)}
   else{saveSession(d);closeAuth();toast('登录成功，欢迎回来 '+accountName()+' 🎉');renderFeed()}}
 }catch(err){msg.textContent='网络连不上云端，等会儿再试'}
 btn.disabled=false;btn.textContent=authMode==='signup'?'注册并登录':'登录';return false}
async function forgotPass(){const email=document.getElementById('au-email').value.trim();const msg=document.getElementById('au-msg');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){msg.className='auth-msg';msg.textContent='先在上面填你的邮箱，再点忘记密码';return}
 try{const{r,d}=await authFetch('/auth/v1/recover',{method:'POST',body:JSON.stringify({email:email})});
 msg.className='auth-msg '+(r.ok?'ok':'');msg.textContent=r.ok?'如果这个邮箱注册过，重置邮件已经发啦，去邮箱点链接设新密码。没收到？可能是还没注册，点右下「去注册」就行 😴':'没发成功，'+authErr(d)}catch{msg.className='auth-msg';msg.textContent='网络异常，请稍后再试'}}
async function logout(){if(!confirm('退出登录？'))return;
 try{await fetch(SB+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+(session?session.access_token:'')}})}catch(e){}
 clearSession();toast('已退出，bro 等你回来');renderFeed()}
async function refreshSession(){if(!session)return;
 if(session.expires_at&&session.expires_at>Math.floor(Date.now()/1000)+60){renderAccount();return}
 try{const{r,d}=await authFetch('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});
  if(r.ok&&d&&d.access_token)saveSession(d);else clearSession()}catch(e){renderAccount()}}
// email confirm / recovery links land with #access_token=...
(function(){const h=location.hash;if(h.includes('access_token=')){const q=new URLSearchParams(h.slice(1));
 const tok=q.get('access_token'),type=q.get('type');
 fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+tok}}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(u=>{
  saveSession({access_token:tok,refresh_token:q.get('refresh_token'),expires_in:+q.get('expires_in')||3600,user:u});
  history.replaceState(null,'','#about');go('about',false);
  toast(type==='recovery'?'已登录，记得在账号里改密码':'邮箱确认成功，已自动登录 🎉')}).catch(()=>{})}})();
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
renderAccount();refreshSession();

(function(){var eye=document.getElementById('au-eye'),pass=document.getElementById('au-pass');
 if(eye&&pass)eye.addEventListener('click',function(){pass.type=pass.type==='password'?'text':'password';eye.textContent=pass.type==='password'?'👁️':'🙈';pass.focus()});
 function inject(){var out=byId('acc-btn');if(out.textContent!=='退出登录'){byId('au-chgpw')?.remove();return}
  if(!out||document.getElementById('au-chgpw'))return;
  var wrap=document.createElement('div');wrap.id='au-chgpw';wrap.style.cssText='margin-top:10px;display:flex;gap:8px;flex-wrap:wrap';
  wrap.innerHTML='<input id="au-newpass" type="password" aria-label="新密码" autocomplete="new-password" placeholder="新密码（至少 6 位）" autocomplete="new-password" style="flex:1;min-width:160px;padding:10px 12px;border-radius:12px;border:2px solid #ead9ae;font:inherit">'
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

route();

// A fixed mobile dock slides without changing the panel's scroll height.
(function mobileNavigation(){
  const compact=matchMedia('(max-width:1023px)');
  const dock=document.querySelector('.app > nav');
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
    if(direction>0&&current>32&&travel>=22)hide(true);
    else if(direction<0&&travel>=8)hide(false);
  }
  for(const el of pages){
    const copy=foot.cloneNode(true);copy.className='mobile-foot';el.append(copy);
    el.addEventListener('scroll',()=>{if(compact.matches&&el===active&&!raf)raf=requestAnimationFrame(onScroll)},{passive:true});
  }
  new ResizeObserver(measure).observe(dock);
  window.addEventListener('bro:panel',resetDock);
  dock.addEventListener('transitionend',notify);
  dock.addEventListener('focusin',()=>hide(false));
  document.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key==='Home')hide(false)});
  compact.addEventListener('change',()=>{resetDock();measure()});
  measure();resetDock();
})();
