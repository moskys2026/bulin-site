(() => {
  'use strict';
  const $=id=>document.getElementById(id), full={}, originals=window.broPrompts={};
  let list=window.broCatalog;
  const parts=new Map(),index=new Map(),savedKey='bro.library.favorites',pageSize=12;
  const dialog=$('details'),input=$('q'),ratio=$('ratio'),kinds=[...document.querySelectorAll('[data-kind]')];
  let saved=new Set(),kind='',page=1,selected=0,lang='zh',serial=0,typing,toastTimer,openedFrom;
  let awaitingCatalog=true,waitingFor=0,requestedPage=0,intent=0;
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
  function updateURL(){if(!dialog.open&&!waitingFor&&location.protocol!=='file:')history.replaceState(null,'',encodeFilters())}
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
    el.dataset.id=d.id;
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
  function paint(rows,busy=false,incomplete=false){
    const last=Math.max(1,Math.ceil(rows.length/pageSize));
    const p=Math.min(page,last);
    if(!busy)page=p;
    const first=(p-1)*pageSize;
    $('items').replaceChildren(...rows.slice(first,first+pageSize).map(card));
    $('items').setAttribute('aria-busy',String(busy));
    $('count').textContent=busy?'正在搜索全文…':incomplete?'已找到 '+rows.length+' 条，部分内容加载失败':'共 '+rows.length+' 条';
    $('retry').hidden=!incomplete;
    $('empty').hidden=!!rows.length||busy||!!waitingFor;
    $('empty').querySelector('p').textContent=kind==='saved'&&!saved.size?'还没有收藏，点卡片右上角的书签就能保存。':'没有匹配的提示词，试试其他关键词或画幅。';
    $('pager').hidden=last===1||busy;$('prev').disabled=p<=1;$('next').disabled=p>=last;
    $('pager').querySelector('span').textContent=p+' / '+last;
    if(!busy)updateURL();
  }
  async function render(){
    const ticket=++serial;
    kinds.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.kind===kind)));
    $('share').hidden=kind==='saved';$('note').hidden=kind!=='saved';
    const query=normalize(input.value.trim()),terms=query.split(/\s+/).filter(Boolean);
    $('clearFilters').hidden=!query&&!kind&&!ratio.value;
    const ratios=terms.filter(t=>/^\d+:\d+$/.test(t));
    const words=terms.filter(t=>!ratios.includes(t));
    const rows=list.filter(d=>match(d)&&ratios.every(t=>t===d.r));
    if(!words.length){paint(rows);return}
    const contains=text=>words.every(t=>text.includes(t));
    const title=[],intro=[],rest=[];
    for(const d of rows){
      if(contains(normalize(d.t)))title.push(d);
      else if(contains(normalize([d.t,...d.tags,d.intro].join(' '))))intro.push(d);
      else rest.push(d);
    }
    // A title or tag match already satisfies the query. Fetch only the unresolved groups.
    const groups=[...new Set(rest.filter(d=>!full[d.id]).map(d=>d.g))];
    let incomplete=false;
    if(groups.length){
      paint([...title,...intro],true);
      async function worker(){
        while(ticket===serial&&groups.length){
          try{await load(groups.shift())}catch{incomplete=true}
        }
      }
      await Promise.all(Array.from({length:Math.min(groups.length,4)},worker));
      if(ticket!==serial)return;
    }
    const other=rest.filter(d=>{
      const r=full[d.id];if(!r)return false;
      if(!index.has(d.id))index.set(d.id,normalize([d.t,r.e,...d.tags,r.zh,r.en].join(' ')));
      return contains(index.get(d.id));
    });
    paint([...title,...intro,...other],false,incomplete);
  }
  function jump(n=1){
    clearTimeout(typing);waitingFor=0;requestedPage=0;page=n;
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
    waitingFor=0;selected=d.id;openedFrom=btn;
    const openId=++intent;
    if(btn&&location.protocol!=='file:')history.pushState({prompt:d.id},'',encodeFilters()+'#prompt-'+d.id);
    $('fulltitle').textContent=d.t;mark($('bookmark'),d);
    $('copy').disabled=true;$('en').hidden=!d.en;$('length').textContent='';
    $('text').textContent='正在加载全文…';$('zh').disabled=$('en').disabled=true;
    if(!dialog.open)dialog.showModal();
    $('close').focus({preventScroll:true});
    try{
      await load(d.g);if(selected!==d.id||openId!==intent)return;
      $('zh').disabled=$('en').disabled=false;showLanguage('zh');
    }catch{
      if(selected!==d.id||openId!==intent)return;
      $('text').textContent='全文加载失败，请检查网络后重试。';
      const retry=document.createElement('button');retry.className='btn';retry.textContent='重试';
      retry.onclick=()=>open(d);$('text').append(retry);
    }
  }
  function dismiss(){
    if(history.state?.prompt===selected)history.back();
    else if(location.protocol==='file:'){dialog.close();selected=0;render()}
    else{history.replaceState(null,'',encodeFilters());restore()}
  }
  function restore(){
    const params=new URLSearchParams(location.search);
    input.value=(params.get('q')||'').slice(0,100);
    ratio.value=params.get('ratio')||'';if(!ratio.value)ratio.value='';
    kind=kinds.find(el=>el.dataset.kind===params.get('kind'))?.dataset.kind||'';
    page=Math.max(1,parseInt(params.get('page'),10)||1);if(awaitingCatalog)requestedPage=page;
    const id=Number(location.hash.match(/^#prompt-(\d+)$/)?.[1]);
    if(dialog.open){
      dialog.close();selected=0;
      if(openedFrom?.isConnected)openedFrom.focus({preventScroll:true});
      openedFrom=null;
      if(kind!=='saved'&&!id){
        document.querySelectorAll('#items .save').forEach((b,i)=>{
          const id=Number(b.closest('article').dataset.id);
          const d=list.find(item=>item.id===id);if(d)mark(b,d);
        });
        return;
      }
    }
    const chosen=list.find(d=>d.id===id);
    waitingFor=0;
    if(chosen)open(chosen);
    else if(id&&awaitingCatalog)waitingFor=id;
    else if(id)toast('暂时找不到这条提示词。');
    render();
  }
  kinds.forEach(b=>b.onclick=()=>{kind=b.dataset.kind;jump()});
  ratio.onchange=()=>jump();
  input.oninput=e=>{serial++;clearTimeout(typing);if(!e.isComposing)typing=setTimeout(()=>jump(),160)};
  input.oncompositionend=()=>{clearTimeout(typing);typing=setTimeout(()=>jump(),160)};
  $('retry').onclick=()=>render();
  $('clearFilters').onclick=$('restart').onclick=()=>{kind='';ratio.value='';input.value='';jump()};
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
  function stats(){
    for(const d of list)if(saved.delete(d.t))saved.add('id:'+d.id);
    $('stats').textContent=list.filter(d=>d.k==='video').length+' 条视频 · '+list.filter(d=>d.k==='image').length+' 条图片 · 含 '+list.filter(isBro).length+' 条 bro 动画';
    const current=new Set([...ratio.options].map(el=>el.value));
    for(const d of list)if(!current.has(d.r)){ratio.add(new Option(d.r,d.r));current.add(d.r)}
  }
  async function start(){
    // Keep the static library interactive even while optional CMS overrides arrive.
    const cloud=Promise.allSettled([BulinCloud.feed('prompt')]);
    const original=new URLSearchParams(location.search);
    const desired=original.get('ratio');
    if(desired&&/^[1-9]\d{0,3}:[1-9]\d{0,3}$/.test(desired)&&![...ratio.options].some(o=>o.value===desired))ratio.add(new Option(desired,desired));
    const preInput=input.value;
    stats();restore();
    if(preInput&&preInput!==input.value){input.value=preInput;jump()}
    let degraded=false;
    try{
      const extras=await BroExtras.read();
      if(extras.length){
        list=BroExtras.integrate(extras,full);stats();
        if(requestedPage)page=requestedPage;
        if(waitingFor&&list.some(d=>d.id===waitingFor))open(list.find(d=>d.id===waitingFor));
        render();
      }
    }catch{degraded=true}
    const [updates]=await cloud;awaitingCatalog=false;
    if(updates.status==='fulfilled'&&updates.value.length){
      const changes=updates.value;
      list=BroExtras.merge(list,changes,full);
      for(const d of changes)index.delete(d.id);
      stats();
      if(requestedPage)page=requestedPage;
      if(selected&&changes.some(row=>row.id===selected)){
        const item=list.find(d=>d.id===selected);
        if(item)open(item);
        else{dialog.close();selected=0;toast('这条提示词已下架。')}
      }
      if(!waitingFor)render();
    }else if(updates.status==='rejected')degraded=true;
    if(waitingFor){
      const target=list.find(d=>d.id===waitingFor);waitingFor=0;
      if(target)open(target);else toast('暂时找不到这条提示词。');
      render();
    }
    if(degraded&&location.protocol!=='file:'){
      $('source-note').hidden=false;
      $('source-note').textContent='部分更新未加载，当前显示可用内容。';
    }
  }
  start();
})();
