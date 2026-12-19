(() => {
  'use strict';
  const $=id=>document.getElementById(id), full={}, originals=window.broPrompts={};
  let list=window.broCatalog;
  const parts=new Map(),index=new Map(),savedKey='bro.library.favorites',pageSize=12;
  const dialog=$('details'),input=$('q'),ratio=$('ratio'),kinds=[...document.querySelectorAll('[data-kind]')];
  let saved=new Set(),kind='',page=1,selected=0,lang='zh',serial=0,typing,toastTimer,openedFrom;
  try{saved=new Set(JSON.parse(localStorage.getItem(savedKey)||'[]'))}catch{}
  function toast(message){
    const el=$('toast');(dialog.open?dialog:document.body).append(el);
    el.textContent=message;el.classList.add('on');clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>el.classList.remove('on'),1800);
  }
  function load(group){
    if(group===0)return Promise.resolve();
    if(typeof group==='string'){
      if(!parts.has(group))parts.set(group,BulinCloud.feed('prompt',Number(group.slice(1))).then(rows=>{
        for(const row of rows)if(row.state==='live')full[row.id]=row.data;
        if(list.some(d=>d.g===group&&!full[d.id]))throw Error('missing');
      }).catch(e=>{parts.delete(group);throw e}));
      return parts.get(group);
    }
    if(!parts.has(group))parts.set(group,new Promise((resolve,reject)=>{
      const file=document.createElement('script');
      file.src='prompts/parts/p'+group+'.js';
      const fail=()=>{parts.delete(group);file.remove();reject(Error('load'))};
      file.onload=()=>{
        for(const d of list)if(d.g===group)full[d.id]=originals[d.id];
        if(list.some(d=>d.g===group&&!full[d.id]))fail();else resolve();
      };
      file.onerror=fail;document.head.append(file);
    }));
    return parts.get(group);
  }
  function normalize(s){return s.normalize('NFKC').toLowerCase().replace(/[：∶]/g,':')}
  function isBro(d){return d.tags.includes('夸张动画')}
  function match(d){
    if(ratio.value&&ratio.value!==d.r)return false;
    if(!kind)return true;
    if(kind==='saved')return saved.has("id:"+d.id);
    if(kind==='bro')return isBro(d);
    return kind===d.k;
  }
  function encodeFilters(){
    const params=new URLSearchParams();
    if(input.value.trim())params.set('q',input.value.trim());
    if(kind)params.set('kind',kind);
    if(ratio.value)params.set('ratio',ratio.value);
    if(page>1)params.set('page',page);
    return location.pathname+(params.size?'?'+params:'');
  }
  function updateURL(){if(!dialog.open)history.replaceState(null,'',encodeFilters())}
  function mark(button,d){
    const savedHere=saved.has("id:"+d.id);
    button.setAttribute('aria-pressed',String(savedHere));
    button.title=savedHere?'取消收藏':'收藏到本机';
    button.setAttribute('aria-label',button.title+' · '+d.t);
    button.onclick=()=>{
      if(saved.has("id:"+d.id))saved.delete("id:"+d.id);else saved.add("id:"+d.id);
      let ok=true;try{localStorage.setItem(savedKey,JSON.stringify([...saved]))}catch{ok=false}
      toast(ok?(saved.has("id:"+d.id)?'已收藏到此浏览器':'已取消收藏'):'仅在本次打开期间有效');
      mark(button,d);
      if(kind==='saved'&&!dialog.open)render();
    };
  }
  async function copy(text){
    try{await navigator.clipboard.writeText(text);toast('已复制');return}
    catch{}
    const el=document.createElement('textarea');el.value=text;el.style.cssText='position:fixed;top:0;left:0;opacity:.01';
    (dialog.open?dialog:document.body).append(el);el.focus();el.select();
    let done=false;
    try{done=document.execCommand('copy')}catch{}
    el.remove();
    if(done)toast('已复制');else prompt('请手动复制以下内容',text);
  }
  function card(d){
    const el=$('card').content.firstElementChild.cloneNode(true),q=s=>el.querySelector(s);
    const type=q('.type');type.textContent=isBro(d)?'bro 动画':d.k==='image'?'图片':'视频';
    type.classList.add(isBro(d)?'bro':d.k);
    q('.size').textContent=d.r;
    const title=q('.title');title.textContent=d.t;
    title.onclick=q('.full').onclick=e=>open(d,e.currentTarget);
    q('.excerpt').textContent=d.intro;
    mark(q('.save'),d);
    q('.copyEn').hidden=!d.en;
    for(const [selector,key] of [['.copyZh','zh'],['.copyEn','en']]){
      const btn=q(selector);
      btn.onclick=async()=>{
        btn.disabled=true;
        try{if(!full[d.id])await load(d.g);await copy(full[d.id][key])}
        catch{toast('内容没加载成功，请重试')}
        finally{btn.disabled=false}
      };
    }
    return el;
  }
  async function render(){
    const ticket=++serial;
    kinds.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.kind===kind)));
    $('share').hidden=kind==='saved';$('note').hidden=kind!=='saved';
    let results=list.filter(match);
    const query=normalize(input.value.trim()),terms=query.split(/\s+/).filter(Boolean);
    let incomplete=false;
    if(terms.length){
      $('count').textContent='正在搜索全文…';
      const fetched=await Promise.allSettled([...new Set(results.map(d=>d.g))].map(load));
      if(ticket!==serial)return;
      incomplete=fetched.some(r=>r.status==='rejected');
      results=results.filter(d=>{
        if(!index.has(d.id)&&full[d.id]){
          const r=full[d.id];
          index.set(d.id,normalize([d.t,r.e,d.tags.join(' '),r.zh,r.en].join(' ')));
        }
        const content=index.get(d.id)||normalize([d.t,d.intro,...d.tags].join(' '));
        return terms.every(t=>/^\d+:\d+$/.test(t)?d.r===t:content.includes(t));
      });
    }
    const last=Math.max(1,Math.ceil(results.length/pageSize));page=Math.min(page,last);
    $('items').replaceChildren(...results.slice((page-1)*pageSize,page*pageSize).map(card));
    $('count').textContent=incomplete?'部分内容未加载，点此重试':'共 '+results.length+' 条';
    $('count').onclick=incomplete?()=>render():null;
    $('empty').hidden=!!results.length;
    $('empty').querySelector('p').textContent=kind==='saved'&&!saved.size?'还没有收藏，点卡片右上角的书签就能保存。':'没有匹配的提示词，试试其他关键词或画幅。';
    $('pager').hidden=last===1;$('prev').disabled=page<=1;$('next').disabled=page>=last;
    $('pager').querySelector('span').textContent=page+' / '+last;
    updateURL();
  }
  function jump(n=1){
    clearTimeout(typing);page=n;
    if(document.querySelector('.tools').getBoundingClientRect().top<2)window.scrollTo(0,document.querySelector('.intro').offsetTop+document.querySelector('.intro').offsetHeight);
    render();
  }
  function showLanguage(key){
    lang=key;
    const text=full[selected]?.[lang]||'';
    $('text').textContent=text;$('text').lang=lang==='zh'?'zh-CN':'en';$('text').scrollTop=0;
    $('length').textContent=Array.from(text).length.toLocaleString('zh-CN')+' 字符';
    for(const name of ['zh','en'])$(name).setAttribute('aria-pressed',String(key===name));
    $('copy').disabled=false;
  }
  async function open(d,btn=null){
    selected=d.id;openedFrom=btn;
    if(btn)history.pushState({prompt:d.id},'',encodeFilters()+'#prompt-'+d.id);
    $('fulltitle').textContent=d.t;mark($('bookmark'),d);
    $('copy').disabled=true;$('en').hidden=!d.en;$('length').textContent='';
    $('text').textContent='正在加载全文…';$('zh').disabled=$('en').disabled=true;
    if(!dialog.open)dialog.showModal();
    $('close').focus({preventScroll:true});
    try{
      await load(d.g);if(selected!==d.id)return;
      $('zh').disabled=$('en').disabled=false;showLanguage('zh');
    }catch{
      if(selected!==d.id)return;
      $('text').textContent='全文加载失败，请检查网络后重试。';
      const retry=document.createElement('button');retry.className='btn';retry.textContent='重试';
      retry.onclick=()=>open(d);$('text').append(retry);
    }
  }
  function dismiss(){
    if(history.state?.prompt===selected)history.back();
    else{history.replaceState(null,'',encodeFilters());restore()}
  }
  function restore(){
    const params=new URLSearchParams(location.search);
    input.value=(params.get('q')||'').slice(0,100);
    ratio.value=params.get('ratio')||'';if(!ratio.value)ratio.value='';
    kind=kinds.find(el=>el.dataset.kind===params.get('kind'))?.dataset.kind||'';
    page=Math.max(1,parseInt(params.get('page'),10)||1);
    const id=Number(location.hash.match(/^#prompt-(\d+)$/)?.[1]);
    if(dialog.open){
      dialog.close();selected=0;
      if(openedFrom?.isConnected)openedFrom.focus({preventScroll:true});
      openedFrom=null;
      if(kind!=='saved'&&!id){
        document.querySelectorAll('#items .save').forEach((b,i)=>{
          const name=b.closest('article').querySelector('.title').textContent;
          const d=list.find(item=>item.t===name);if(d)mark(b,d);
        });
        return;
      }
    }
    const chosen=list.find(d=>d.id===id);
    if(chosen)open(chosen);else if(id)toast('暂时找不到这条提示词。');
    render();
  }
  kinds.forEach(b=>b.onclick=()=>{kind=b.dataset.kind;jump()});
  ratio.onchange=()=>jump();
  input.oninput=e=>{clearTimeout(typing);if(!e.isComposing)typing=setTimeout(()=>jump(),160)};
  input.oncompositionend=()=>{clearTimeout(typing);typing=setTimeout(()=>jump(),160)};
  $('restart').onclick=()=>{kind='';ratio.value='';input.value='';jump()};
  $('prev').onclick=()=>jump(page-1);$('next').onclick=()=>jump(page+1);
  $('copy').onclick=()=>copy(full[selected][lang]);
  $('en').onclick=()=>showLanguage('en');$('zh').onclick=()=>showLanguage('zh');
  function url(suffix){return (location.protocol==='file:'?'https://bulin.loc.cc/prompts.html':location.origin+location.pathname)+suffix}
  $('link').onclick=()=>copy(url('#prompt-'+selected));
  $('share').onclick=()=>copy(url(encodeFilters().slice(location.pathname.length)));
  $('close').onclick=dismiss;
  dialog.oncancel=e=>{e.preventDefault();dismiss()};
  dialog.onclick=e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dismiss()};
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!dialog.open&&e.target!==input&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();input.focus();input.select()}
  });
  addEventListener('popstate',restore);
  async function start(){
    $('count').textContent='正在读取词库…';
    const [extras,changes]=await Promise.allSettled([BroExtras.read(),BulinCloud.feed('prompt')]);
    if(extras.status==='fulfilled')list=BroExtras.integrate(extras.value,full);
    else if(location.protocol!=='file:')toast('本地增补词库暂时无法加载。');
    for(const d of list)if(saved.delete(d.t))saved.add('id:'+d.id);
    if(changes.status==='fulfilled'){
      const ids=new Set(changes.value.map(r=>r.id));
      const fresh=changes.value.filter(r=>r.state==='live').map(r=>{
        delete full[r.id];
        const d=r.data;
        return {id:r.id,g:'c'+Math.floor(r.id/12),t:d.t,k:d.k,tags:d.tags,r:d.r,en:!!d.en,intro:d.intro||d.zh?.slice(0,88)};
      });
      list=fresh.concat(list.filter(d=>!ids.has(d.id)));
    }else if(location.protocol!=='file:')toast('暂时无法读取云端更新，正在显示本地词库。');
    $('stats').textContent=list.filter(d=>d.k==='video').length+' 条视频 · '+list.filter(d=>d.k==='image').length+' 条图片 · 含 '+list.filter(isBro).length+' 条 bro 动画';
    const current=new Set([...ratio.options].map(el=>el.value));
    for(const d of list)if(!current.has(d.r)){ratio.add(new Option(d.r,d.r));current.add(d.r)}
    const preInput=input.value;
    restore();
    if(preInput&&preInput!==input.value){input.value=preInput;jump()}
  }
  start();
})();
