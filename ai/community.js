'use strict';
// No community requests until the corresponding panel is opened.
let loadedGuest=false,loadedFeed=false,feedRun=0,guestRun=0,picked=[],preparing=false;
const likes=readLocal('liked',[]);
const likedSet=new Set(Array.isArray(likes)?likes:[]);
const myTokens=readLocal('myTokens',{});
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const visitorId=(()=>{
  try{
    let v=localStorage.getItem('visitorId');
    if(!v){v='v'+randomId();localStorage.setItem('visitorId',v)}
    return v;
  }catch{return 'v'+randomId()}
})();
const dom=(tag,cls,value)=>{
  const el=document.createElement(tag);el.className=cls||'';
  if(value!=null)el.textContent=value;
  return el;
};
const actionButton=(text,icon)=>{
  const b=dom('button','',text);b.type='button';
  if(icon)b.prepend(byId(icon+'-icon').content.cloneNode(true));
  return b;
};
function failure(target,message,retry){
  const root=dom('div','empty glass'),b=actionButton('重新加载');b.className='btn ghost';b.onclick=retry;
  root.append(dom('p','',message),b);target.replaceChildren(root);
}
async function api(path,body,auth){
  if(isDemo)return window.previewCommunity(path,body);
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),body?30000:13000);
  const headers=auth&&session?.access_token?{...H,Authorization:'Bearer '+session.access_token}:H;
  try{
    const response=await fetch(SB+'/rest/v1/'+path,{
      method:body?'POST':'GET',headers,signal:ctrl.signal,
      body:body?JSON.stringify(body):undefined,cache:'no-store'
    });
    if(!response.ok)throw Error('request');
    // A successful RPC with a void result may reply with an empty body.
    if(body){
      const raw=await response.text();
      return raw.trim()?JSON.parse(raw):null;
    }
    const data=await response.json();
    if(!Array.isArray(data))throw Error('data');
    return data;
  }finally{clearTimeout(timer)}
}
function loadPanelData(t){
  if(t==='about'&&!loadedGuest)loadGuest();
  if(t==='moments'&&!loadedFeed)renderFeed();
}
function needLogin(){
  if(session?.user)return false;
  openAuth('login');toast('登录后就能互动啦');return true;
}
function sendOnEnter(el,fn){
  el.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();fn()}
  });
}
function timeText(date,full=false){
  return new Date(date).toLocaleString('zh-CN',full?{year:'numeric',month:'numeric',day:'numeric'}:{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
function remember(name){try{localStorage.setItem('nick',name)}catch{}}
async function loadGuest(){
  loadedGuest=true;
  const box=byId('g-list'),ticket=++guestRun;
  if(!box.children.length)box.replaceChildren(dom('p','loading','正在加载留言…'));
  try{
    const rows=await api('guestbook?select=name,text,created_at&order=created_at.desc&limit=30');
    if(ticket!==guestRun)return;
    box.replaceChildren(...rows.map(g=>{
      const item=dom('div','g-entry');
      item.append(dom('b','',g.name||'访客'),dom('time','',timeText(g.created_at,true)),dom('div','',g.text));
      return item;
    }));
    if(!rows.length)box.append(dom('p','','还没有留言，来打声招呼吧。'));
  }catch{if(ticket===guestRun)failure(box,'加载留言失败，请检查网络。',loadGuest)}
}
async function postGuest(){
  const button=byId('send-guest'),input=byId('g-text');
  if(button.disabled||needLogin())return;
  const name=byId('g-name').value.trim()||'访客',value=input.value.trim();
  if(!value){toast('写点什么吧');input.focus();return}
  button.disabled=true;
  try{
    const result=await api('rpc/add_guest',{p_name:name,p_text:value,p_visitor:visitorId});
    if(result==='rate'){toast('留言太快啦，等一会儿再试');return}
    if(result===false||typeof result==='string'&&!['ok','success'].includes(result)){toast('没有发出留言，请稍后再试');return}
    if(input.value.trim()===value)input.value='';
    remember(name);toast('留言成功');loadGuest();
  }catch{toast('请先刷新核对留言，输入内容已保留')}finally{button.disabled=false}
}
sendOnEnter(byId('g-text'),postGuest);
document.addEventListener('DOMContentLoaded',async()=>{
  if(isDemo||location.hostname!=='bulin.loc.cc')return;
  try{
    const n=await api('rpc/bump_visit',{p_visitor:visitorId});
    if(!Number.isFinite(n))return;
    writeLocal('bro.lastVisits',{n,at:Date.now()});
    byId('visit-count').textContent='已有 '+n+' 位朋友来过小站';
  }catch{}
});
function toggleComposer(){
  const b=byId('cbody'),opening=getComputedStyle(b).display==='none';
  if(opening&&needLogin())return;
  b.style.display=opening?'block':'none';
  byId('ctoggle').setAttribute('aria-expanded',String(opening));
  if(opening)byId('mtext').focus();
}
byId('mfile').addEventListener('change',async e=>{
  if(preparing||window._publishing)return;
  const files=[...e.target.files];e.target.value='';
  if(files.length>9-picked.length)toast('一条动态最多 9 张图片');
  preparing=true;byId('send-moment').disabled=true;
  try{
    for(const file of files.slice(0,9-picked.length)){
      const item=await makeVersions(file);
      if(item)picked.push(item);else toast('有一张图片读取失败。');
    }
  }finally{preparing=false;showThumbs();byId('send-moment').disabled=false}
});
function makeVersions(f){return new Promise(res=>{const url=URL.createObjectURL(f),img=new Image();img.onload=()=>{const draw=(max,q,cb)=>{const cv=document.createElement('canvas');const k=Math.min(1,max/Math.max(img.width,img.height));cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);cb(cv)};draw(720,.75,pc=>{const preview=pc.toDataURL('image/jpeg',.75);draw(1600,.85,oc=>oc.toBlob(b=>{URL.revokeObjectURL(url);res(b?{preview,original:b}:null)},'image/jpeg',.85))})};img.onerror=()=>{URL.revokeObjectURL(url);res(null)};img.src=url})}
async function mediaCall(payload,auth){
  const headers={apikey:KEY,'Content-Type':'application/json'};
  if(auth&&session?.access_token)headers.Authorization='Bearer '+session.access_token;
  const r=await fetch(SB+'/functions/v1/moment-media',{method:'POST',headers,body:JSON.stringify(payload)});
  const d=await r.json().catch(()=>null);
  if(!r.ok)throw Error(d?.error||'media');
  return d;
}
window.bulinMediaCall=mediaCall;
// 谁发谁管理：登录后拉权限清单（我的动态 id + 是否管理员），失败当普通用户。
let momentPerms={mine:new Set(),isAdmin:false};
async function loadMomentPerms(){
  momentPerms={mine:new Set(),isAdmin:false};
  if(!session?.access_token)return;
  try{
    const d=await api('rpc/moment_permissions',{},true);
    momentPerms={mine:new Set((d?.mine_ids||[]).map(Number)),isAdmin:d?.is_admin===true};
  }catch{}
}
function showThumbs(){
 const box=byId('thumbs');box.replaceChildren();
 picked.forEach((item,i)=>{
  const button=document.createElement('button');button.type='button';button.setAttribute('aria-label','移除第 '+(i+1)+' 张图片');
  button.onclick=()=>{if(!window._publishing){picked.splice(i,1);showThumbs()}};
  const img=new Image();img.src=item.preview;img.alt='';button.append(img);box.append(button);
 });
}
async function publish(){
  if(window._publishing||preparing||needLogin())return;
  const field=byId('mtext'),button=byId('send-moment');
  const mid=Date.now(),mtext=field.value.trim(),items=picked.slice(),mtoken=randomId();
  if(!mtext&&!items.length){toast('写点什么或选张图片吧');return}
  window._publishing=button.disabled=true;button.textContent='发布中…';
  try{
    myTokens[mid]=mtoken;writeLocal('myTokens',myTokens);
    const mallow=!!byId('mallow-download')?.checked;
    let mpaths=[];
    if(items.length){
      const signed=await mediaCall({action:'sign-upload',count:items.length},true);
      for(let i=0;i<items.length;i++){
        const up=signed.uploads[i];
        const r=await fetch(SB+'/storage/v1/object/upload/sign/moment-originals/'+up.path+'?token='+encodeURIComponent(up.token),{method:'PUT',headers:{apikey:KEY,'Content-Type':'image/jpeg','x-upsert':'false'},body:items[i].original});
        if(!r.ok)throw Error('upload');
        mpaths.push(up.path);
      }
    }
    const reply=await api('rpc/publish_moment_v2',{mid,mtext,mpreviews:items.map(x=>x.preview),mpaths,mtoken,mvisitor:visitorId,mallow},true);
    if(reply!=='ok'){delete myTokens[mid];writeLocal('myTokens',myTokens);toast(reply==='rate'?'发太快啦，1 分钟后再发':'发布失败，请稍后再试');return}
    picked=[];showThumbs();const allowBox=byId('mallow-download');if(allowBox)allowBox.checked=false;if(field.value.trim()===mtext)field.value='';
    toast('动态发布成功');renderFeed();
  }catch{toast('请先刷新核对发布结果，输入内容已保留')}
  finally{window._publishing=button.disabled=false;button.textContent='发布动态'}
}
function safeImage(value){
  if(typeof value!=='string')return '';
  if(/^data:image\/(?:jpeg|webp|png|gif);base64,/i.test(value))return value;
  return BulinCloud.media(value);
}
function moment(m){
  const id=Number(m.id),card=dom('article','moment glass'),head=dom('div','who'),who=dom('div');
  const mine=!!myTokens[id]||momentPerms.mine.has(id);
  const canManage=mine||momentPerms.isAdmin;
  const author='bro'+(mine?'（我）':'');
  who.append(dom('b','',author),dom('time','time',timeText(m.created_at||id)));
  const ava=dom('img','ava');ava.src='/icons/bro-'+(m.bro_avatar==='girl'?'girl':'boy')+'.webp';ava.alt='';ava.loading='lazy';head.append(ava,who);card.append(head);
  if(m.text)card.append(dom('div','txt',m.text));
  const allowDownload=m.allow_download===true;
  const canDownload=allowDownload||canManage;
  const photos=Array.isArray(m.imgs)?m.imgs.map(safeImage).filter(Boolean):[];
  if(photos.length){
    const images=dom('div','imgs'+(photos.length===1?' one':''));
    photos.forEach((src,i)=>{
      const img=new Image();img.src=src;img.alt='动态图片 '+(i+1);img.loading='lazy';img.decoding='async';
      img.tabIndex=0;img.setAttribute('role','button');img.dataset.allowDownload=canDownload?'1':'0';img.dataset.momentId=id;img.dataset.idx=i;
      if(!canDownload){img.draggable=false;img.classList.add('no-download');img.addEventListener('contextmenu',e=>e.preventDefault());img.addEventListener('dragstart',e=>e.preventDefault())}
      img.onclick=()=>openGallery(img);img.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();img.click()}};
      images.append(img);
    });
    card.append(images);
  }
  if(photos.length&&!allowDownload)card.append(dom('div','no-download-note',canManage?'🔒 未开放给别人下载，你可下载自己的':'🔒 作者未开放下载'));
  const ops=dom('div','ops'),like=actionButton('','heart'),count=dom('span'),reply=actionButton('评论','comment');
  let total=Math.max(0,Number(m.likes)||0);
  function refresh(){
    const on=likedSet.has(id);like.classList.toggle('liked',on);like.setAttribute('aria-pressed',String(on));
    count.textContent=total||'点赞';
  }
  like.setAttribute('aria-label','点赞');like.append(count);refresh();
  like.onclick=async()=>{
    if(like.disabled||needLogin())return;
    like.disabled=true;
    try{
      const result=await api('rpc/toggle_like',{mid:id,mvisitor:visitorId});
      if(result==='rate'){toast('操作太频繁，请稍后再试');return}
      const on=likedSet.has(id);
      on?likedSet.delete(id):likedSet.add(id);
      total=Number.isInteger(result)?Math.max(0,result):Math.max(0,total+(on?-1:1));
      writeLocal('liked',[...likedSet]);refresh();
    }catch{toast('点赞没成功，请稍后重试')}finally{like.disabled=false}
  };
  ops.append(like,reply);
  if(canManage){
    const dlToggle=actionButton(allowDownload?'允许下载：开':'允许下载：关');dlToggle.setAttribute('aria-pressed',String(allowDownload));ops.append(dlToggle);
    dlToggle.onclick=async()=>{
      if(dlToggle.disabled)return;dlToggle.disabled=true;
      try{
        let ok=false;
        try{ok=await api('rpc/set_moment_download_v2',{mid:id,allow:!allowDownload},true)===true}catch{}
        if(!ok&&myTokens[id])ok=await api('rpc/set_moment_download',{mid:id,token:myTokens[id],allow:!allowDownload})===true;
        if(!ok)throw Error();
        toast(!allowDownload?'已允许下载':'已禁止下载');renderFeed();
      }catch{toast('设置未确认，请刷新后查看')}finally{dlToggle.disabled=false}
    };
    const remove=actionButton('删除','delete');ops.append(remove);
    remove.onclick=async()=>{
      if(remove.disabled||!confirm('删除这条动态？'))return;
      remove.disabled=true;
      try{
        await mediaCall({action:'delete-moment',moment_id:id,token:myTokens[id]||''},true);
        delete myTokens[id];writeLocal('myTokens',myTokens);card.remove();toast('已删除');
        if(!byId('feed').querySelector('.moment'))renderFeed();
      }catch{toast('删除未确认，请刷新后查看')}finally{remove.disabled=false}
    };
  }
  const section=dom('div','comments'),list=dom('div'),row=dom('div','crow');
  const name=dom('input'),text=dom('input'),send=actionButton('发送');send.className='btn';
  name.value='bro';name.hidden=true;
  text.placeholder='说点什么…';text.maxLength=200;text.setAttribute('aria-label','评论内容');
  row.append(name,text,send);section.append(list,row);card.append(ops,section);
  section.id='c-'+id;reply.setAttribute('aria-controls',section.id);reply.setAttribute('aria-expanded','false');
  let seq=0;
  async function load(){
    const run=++seq;
    list.replaceChildren(dom('p','comment','正在加载评论…'));
    try{
      let out;try{out=await api('comments?moment_id=eq.'+id+'&select=id,moment_id,name,text,created_at,bro_avatar&order=id.desc&limit=50')}catch{out=await api('comments?moment_id=eq.'+id+'&select=id,moment_id,name,text,created_at&order=id.desc&limit=50')}
      if(seq!==run)return;
      list.replaceChildren(...out.reverse().map(c=>{
        const p=dom('div','comment');const ca=dom('img','cava');ca.src='/icons/bro-'+(c.bro_avatar==='girl'?'girl':'boy')+'.webp';ca.alt='';p.append(ca,dom('b','','bro'),'　',String(c.text||''));return p;
      }));
      if(!out.length)list.append(dom('p','comment','还没有评论，来说说你的想法。'));
    }catch{if(seq===run)failure(list,'评论加载失败',load)}
  }
  reply.onclick=()=>{
    const open=section.classList.toggle('on');
    reply.setAttribute('aria-expanded',String(open));if(open)load();
  };
  send.onclick=async()=>{
    if(send.disabled||needLogin())return;
    const cname='bro',ctext=text.value.trim();
    if(!ctext){toast('写点什么吧');text.focus();return}
    send.disabled=true;
    try{
      const result=await api('rpc/add_comment',{cid:Date.now(),mid:id,cname,ctext,cvisitor:visitorId});
      if(result==='ok'){
        remember(cname);if(text.value.trim()===ctext)text.value='';load();toast('评论已发送');
      }else toast(result==='rate'?'评太快啦，30 秒后再试':'评论未发出，请稍后再试');
    }catch{toast('请先刷新核对评论，输入内容已保留')}finally{send.disabled=false}
  };
  sendOnEnter(text,()=>send.click());return card;
}
async function renderFeed(after=null){
  if(curTab!=='moments'){loadedFeed=false;return}
  const root=byId('feed'),run=++feedRun;
  loadedFeed=true;
  const more=root.querySelector('.more');
  if(more)more.disabled=true;
  if(!root.childElementCount)root.replaceChildren(dom('p','loading','正在加载动态…'));
  try{
    if(!after)await loadMomentPerms();
    let rows;try{rows=await api('moments?select=id,text,imgs,likes,created_at,allow_download,bro_avatar&order=id.desc&limit=11'+(after?'&id=lt.'+after:''))}catch{rows=await api('moments?select=id,text,imgs,likes,created_at,allow_download&order=id.desc&limit=11'+(after?'&id=lt.'+after:''))}
    if(feedRun!==run)return;
    const batch=rows.slice(0,10).filter(r=>Number.isSafeInteger(Number(r.id)));
    const cards=batch.map(moment);
    if(!after)root.replaceChildren();
    more?.remove();root.append(...cards);
    if(!root.children.length)root.append(dom('div','empty glass','还没有动态，来发第一条吧。'));
    if(rows.length>10&&batch.length){
      const b=actionButton('加载更多');b.className='btn ghost more';
      b.onclick=()=>renderFeed(Number(batch.at(-1).id));root.append(b);
    }
  }catch{
    if(run!==feedRun)return;
    if(after&&more){more.disabled=false;toast('动态加载失败，可以再试一次')}
    else failure(root,'动态暂时没加载出来。',()=>renderFeed());
  }
}
