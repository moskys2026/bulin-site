(()=>{
  'use strict';
  const $=id=>document.getElementById(id),C=BulinCloud,screen=$('screen'),dialog=$('editor');
  const menu={desk:'工作台',prompt:'提示词库',article:'文章管理',episode:'视频管理',review:'互动管理',members:'用户管理',site:'站点设置'};
  const compact={desk:'工作台',prompt:'词库',article:'文章',review:'互动',more:'更多'};
  const labels={prompt:'提示词',article:'文章',episode:'剧集',site:'站点设置'},states={live:'已发布',draft:'草稿',trash:'回收站'};
  const zones={guestbook:'留言墙',comments:'评论',moments:'动态'};
  const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
  const time=x=>x?new Date(x).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  let source=[],rows=[],areas=[],members=0,tab='desk',page=1,query='',filter='',category='',zone='guestbook',ready=false,active=0;
  let pending=false,dirty=false,toastTimer,loadCount=0;
  const records=k=>rows.filter(r=>r.kind===k);
  const live=k=>records(k).filter(r=>r.state==='live');
  const visitPath=()=>tab==='prompt'?'../prompts.html':tab==='article'?'../index.html#posts':tab==='episode'?'../index.html#series':'../index.html';
  function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').classList.add('on');toastTimer=setTimeout(()=>$('toast').classList.remove('on'),2900)}
  function fatal(msg){
    ready=false;active++;screen.replaceChildren();rows=[];source=[];members=0;
    if(dialog.open)dialog.close();$('fields').replaceChildren();$('actions').replaceChildren();dirty=false;
    $('shell').hidden=true;$('gate').hidden=false;$('notice').textContent=msg;
    const signed=!!C.getSession()?.access_token&&!C.demo;
    $('signin').hidden=signed||C.demo;$('again').hidden=!signed&&!C.demo;$('switch').hidden=!signed;
  }
  function fail(e){
    if(/admin_required|session_required/.test(e.message)){fatal(C.explain(e));return}
    if(dialog.open)warning(C.explain(e));else toast(C.explain(e));
  }
  function baseRows(extra){
    const stock=window.broCatalog.map(d=>({kind:'prompt',id:d.id,data:{...d},part:d.g}));
    return [...extra.map(d=>({kind:'prompt',id:d.id,data:d})).reverse(),...stock,...window.BulinBase].map(x=>({...x,rev:0,state:'live'}));
  }
  function merge(source,changes){
    const old=new Map(source.map(r=>[r.kind+'.'+r.id,r]));
    for(const r of changes)old.delete(r.kind+'.'+r.id);
    return changes.concat([...old.values()]);
  }
  async function boot(keep=false){
    const ticket=++loadCount;
    if(!C.demo&&!C.getSession()?.access_token){fatal('用已获管理权限的小站账号登录。');return}
    if(keep&&dirty&&!confirm('刷新会丢弃本页未保存的修改，继续吗？'))return;
    $('refresh').disabled=true;$('again').disabled=true;
    try{
      const [info,extra]=await Promise.all([C.admin('start'),BroExtras.read('../prompts/extra.json')]);
      if(ticket!==loadCount)return;
      source=baseRows(extra);rows=merge(source,info.rows);areas=info.areas;members=info.members;
      if(!areas.includes(zone))zone=areas[0]||'guestbook';
      $('name').textContent=C.demo?'小林':C.getSession()?.user?.user_metadata?.nickname||C.getSession()?.user?.email?.split('@')[0]||'站长';
      $('mode').hidden=!C.demo;$('account-type').textContent=C.demo?'演示':'管理员';
      $('exit').textContent=C.demo?'重置演示数据':'退出登录';
      $('footnote').textContent=C.demo?'演示数据保存在当前浏览器，发布后可在预览站查看。':'小林的 bro 小站 · 创作后台';
      $('gate').hidden=true;$('shell').hidden=false;ready=true;
      route(keep);if(keep)toast('已刷新');
    }catch(e){if(ticket===loadCount)fatal(/extra|增补|编号/.test(e.message)?'读取增补词库失败，请核对 prompts/extra.json。':C.explain(e))}
    finally{$('refresh').disabled=$('again').disabled=false}
  }
  $('signin').onsubmit=async e=>{
    e.preventDefault();const b=$('signin').querySelector('button');b.disabled=true;$('notice').textContent='正在登录…';
    try{await C.login($('mail').value.trim(),$('pass').value);await boot()}
    catch(e){$('notice').textContent=e.status===400?'邮箱或密码不匹配，请使用小站账号。':C.explain(e)}
    finally{b.disabled=false;$('pass').value=''}
  };
  async function exit(){
    if(C.demo){
      if(!confirm('清除本浏览器的后台演示记录？正式站不会变化。'))return;
      C.reset();location.reload();return;
    }
    loadCount++;fatal('正在退出…');await C.logout();location.replace('./');
  }
  $('exit').onclick=$('switch').onclick=exit;$('again').onclick=()=>boot();$('refresh').onclick=()=>boot(true);
  $('refresh').append(svg('refresh'));$('visit').prepend(svg('visit'));$('cancel').append(svg('close'));
  const navTo=key=>{if(tab===key)route();else location.hash=key};
  function menuItem(key,txt){
    const a=el('a','navitem');a.href='#'+key;a.dataset.page=key;a.append(svg(key),txt);
    a.onclick=e=>{e.preventDefault();$('more').close();navTo(key)};return a;
  }
  for(const [key,txt] of Object.entries(menu))$('rail').append(menuItem(key,txt));
  for(const [key,txt] of Object.entries(compact)){
    if(key!=='more')$('dock').append(menuItem(key,txt));
    else{const btn=button(txt,()=>$('more').showModal(),'navitem','more');btn.dataset.page=key;$('dock').append(btn)}
  }
  for(const key of ['episode','members','site'])$('shortcuts').append(menuItem(key,menu[key]));
  $('shortcuts').append(button(C.demo?'重置演示数据':'退出登录',()=>{$('more').close();exit()},'button'),button('关闭',()=>$('more').close(),'link'));
  $('more').onclick=e=>{if(e.target===$('more'))$('more').close()};
  let last=0,direction=0,travel=0;
  function showDock(){last=window.scrollY;travel=0;$('dock').classList.remove('away')}
  addEventListener('scroll',()=>{
    const y=Math.max(0,Math.min(window.scrollY,document.documentElement.scrollHeight-innerHeight));
    const delta=y-last;last=y;
    if(dialog.open||!delta||innerWidth>930)return;
    if(direction!==Math.sign(delta)){direction=Math.sign(delta);travel=0}
    travel+=Math.abs(delta);
    if(y<14||(delta<0&&travel>=8))showDock();
    else if(delta>0&&y>34&&travel>=23)$('dock').classList.add('away');
  },{passive:true});
  $('dock').onfocusin=showDock;
  function route(keep=false){
    if(!ready)return;
    const next=location.hash.slice(1);
    if(pending&&!keep){history.replaceState(null,'','#'+tab);return}
    if(!keep&&dirty&&!confirm('放弃尚未保存的修改？')){history.replaceState(null,'','#'+tab);return}
    if(dialog.open)dialog.close();
    dirty=false;
    tab=Object.hasOwn(menu,next)?next:'desk';
    if(!keep){page=1;query=filter=category='';window.scrollTo(0,0)}
    document.title=menu[tab]+' · bro 创作后台';
    $('heading').textContent=menu[tab];$('visit').href=visitPath();
    document.querySelectorAll('[data-page]').forEach(a=>{
      if(a.dataset.page===tab||(a.dataset.page==='more'&&!Object.hasOwn(compact,tab)))a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    showDock();draw();
  }
  function draw(){
    active++;screen.replaceChildren();
    if(tab==='desk')dashboard();
    else if(tab==='site')settings();
    else if(tab==='members'||tab==='review')community();
    else library();
  }
  addEventListener('hashchange',()=>route());
  addEventListener('storage',event=>{
    if(!C.demo&&event.key==='bro_session'&&(!event.newValue||JSON.parse(event.newValue)?.user?.id!==JSON.parse(event.oldValue||'null')?.user?.id))location.reload();
  });
  addEventListener('pageshow',e=>{if(e.persisted&&!C.demo)boot(true)});
  addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
  function symbol(k){return block('symbol '+k,svg(k))}
  function metric(k,num,label){
    const n=button('',()=>navTo(k),'metric');if(k==='prompt'||k==='article')n.title='查看已发布'+label;n.append(symbol(k),block('',el('b','',num),el('small','',label)));return n;
  }
  function empty(text){return block('empty',el('span','bro-sprite'),el('p','',text))}
  function actionRow(k,label,count,fn){
    const b=button(label,fn,'work-line',k);b.append(el('strong','',count));return b;
  }
  function dashboard(){
    const drafts=rows.filter(r=>r.state==='draft'),trash=rows.filter(r=>r.state==='trash');
    const hero=block('banner paper',block('art',el('span','bro-sprite')),
      el('h2','','欢迎回来，'+(C.demo?'小林':$('name').textContent.slice(0,8))+'！'),
      el('p','',drafts.length?'有 '+drafts.length+' 篇草稿，随时可以接着写。':'今天想给小站加点什么？'),
      block('cluster',button('新建提示词',()=>edit('prompt'),'button dark','plus'),button('写文章',()=>edit('article'),'button','edit')));
    const stats=block('metrics',metric('prompt',live('prompt').length,'提示词'),metric('article',live('article').length,'文章'),
      metric('episode',live('episode').filter(x=>x.data.stage==='已上线').length,'上线剧集'),metric('members',members,'注册用户'));
    const recent=block('box',block('paper-title',el('h2','','近期内容'),button('全部提示词',()=>navTo('prompt'),'link')));
    const updated=rows.filter(r=>r.rev&&r.kind!=='site');
    const items=updated.concat(rows.filter(r=>!r.rev&&r.kind==='article'),rows.filter(r=>!r.rev&&r.kind==='prompt'));
    for(const r of items.slice(0,5))recent.append(item(r));
    const pendingBox=block('box',block('paper-title',el('h2','','内容管理')),
      actionRow('edit','草稿箱',drafts.length,()=>collection('draft')),
      actionRow('file','回收站',trash.length,()=>collection('trash')),
      actionRow('review','查看互动','',()=>navTo('review')),
      actionRow('site','修改站点信息','',()=>navTo('site')));
    let visits;
    try{visits=JSON.parse(localStorage.getItem('bro.lastVisits'))}catch{}
    const note=C.demo?'这是演示后台。试着发布一条提示词，再点「查看小站」去词库看效果。':
      visits?'最近一次打开首页时，站点累计访客 '+visits.n+' 人。读数时间 '+time(visits.at)+'。':'访问正式站首页后，这里会显示该浏览器读取的最近一次累计访客数。';
    pendingBox.append(el('p','stats-note',note));
    screen.append(hero,stats,block('cols',recent,pendingBox));
  }
  function collection(state){
    screen.replaceChildren(block('toolbar',el('h2','',states[state]),button('返回工作台',()=>draw())));
    const box=block('box'),matches=rows.filter(r=>r.state===state);
    for(const row of matches)box.append(item(row));
    if(!matches.length)box.append(empty('这里还没有内容。'));screen.append(box);scrollTo(0,0);
  }
  const kindLabel=d=>d.tags?.includes('夸张动画')?'bro 动画':d.k==='image'?'图片':'视频';
  function item(row){
    const d=row.data,kind=row.kind;
    const sub=kind==='prompt'?kindLabel(d)+' · '+d.r:kind==='article'?(d.category||'文章')+' · '+d.date:'EP.'+String(d.no).padStart(2,'0')+' · '+d.stage;
    const subtitle=row.updated?sub+' · '+time(row.updated):sub;
    const b=button('',()=>edit(kind,row),'icon','edit');b.setAttribute('aria-label','编辑 '+d.t);b.title='编辑';
    const a=button(d.t,()=>edit(kind,row),'row-title');a.title=d.t;
    return block('item',symbol(kind),block('grow',a,el('small','cut',subtitle)),el('span','chip '+row.state,states[row.state]),b);
  }
  function pager(prev,next,action,caption){
    const a=button('上一页',()=>action(-1)),b=button('下一页',()=>action(1));
    a.disabled=!prev;b.disabled=!next;
    return block('page-nav',a,el('span','',caption),b);
  }
  function search(ph,fn){
    const q=el('input');q.type='search';q.value=query;q.placeholder=ph;q.setAttribute('aria-label',ph);
    q.oninput=()=>{query=q.value;page=1;fn()};return block('search',svg('search'),q);
  }
  function library(){
    const title=el('h2'),list=block(''),tools=block('cluster');
    if(tab==='prompt')tools.append(button('导入',batch),button('导出',download));
    tools.append(button('新建'+labels[tab],()=>edit(tab),'button sun','plus'));
    const bar=block('filterbar',search(tab==='prompt'?'搜索标题、标签或画幅':'搜索标题和内容',render),
      selectBox('发布状态',[['','全部状态'],['live','已发布'],['draft','草稿'],['trash','回收站']],filter,v=>{filter=v;page=1;render()}));
    if(tab==='prompt')bar.append(selectBox('提示词类别',['全部类型','视频','图片','bro 动画'],category,v=>{category=v==='全部类型'?'':v;page=1;render()}));
    const box=block('box',bar,list);
    screen.append(block('toolbar',title,tools),box);
    function render(){
      const q=query.trim().normalize('NFKC').toLowerCase(),all=records(tab).filter(r=>{
        const d=r.data;
        return (!filter?r.state!=='trash':r.state===filter)&&(!category||kindLabel(d)===category)&&[d.t,d.r,d.body,d.category,d.summary,...d.tags||[]].join(' ').normalize('NFKC').toLowerCase().includes(q);
      });
      const last=Math.max(1,Math.ceil(all.length/12));page=Math.min(page,last);
      title.textContent=all.length+' '+({article:'篇文章',prompt:'条提示词',episode:'个剧集'})[tab];
      list.replaceChildren(...all.slice((page-1)*12,page*12).map(item));
      if(!all.length)list.append(empty('没有匹配的内容。'));
      if(last>1)list.append(pager(page>1,page<last,n=>{page+=n;render();scrollTo(0,0);showDock()},page+' / '+last));
    }
    render();
  }
  const partLoads=new Map();
  window.broPrompts={};
  async function hydrate(row){
    if(!row?.part||row.data.zh)return;
    const n=row.part;
    if(!partLoads.has(n))partLoads.set(n,new Promise((yes,no)=>{
      const tag=el('script');tag.src='../prompts/parts/p'+n+'.js';tag.onload=yes;
      tag.onerror=()=>{partLoads.delete(n);tag.remove();no(C.fault('读取原文失败，请重试。'))};document.head.append(tag);
    }));
    await partLoads.get(n);
    if(!window.broPrompts[row.id])throw C.fault('原文缺失，请检查词库分组。');
    row.data=window.broPrompts[row.id];
  }
  function warning(text){$('alert').hidden=!text;$('alert').textContent=text}
  function openForm(text){
    dirty=false;warning('');$('editorTitle').textContent=text;
    $('fields').replaceChildren();$('actions').replaceChildren();$('editForm').onsubmit=e=>e.preventDefault();
    dialog.showModal();$('fields').scrollTop=0;
  }
  function dismiss(){
    if(pending)return;
    if(dirty&&!confirm('放弃尚未保存的修改？'))return;
    dirty=false;dialog.close();
  }
  $('cancel').onclick=dismiss;dialog.oncancel=e=>{e.preventDefault();dismiss()};
  $('editForm').oninput=()=>{dirty=true;warning('')};
  function control(label,name,value='',options={}){
    const {lines,choices,bound,required,placeholder,number}=options;
    const field=choices?selectBox(label,choices,value):el(lines?'textarea':'input');
    if(!choices)field.value=value??'';
    field.name=name;field.setAttribute('aria-label',label);field.autocomplete='off';
    if(lines)field.rows=lines;
    if(bound)field.maxLength=bound;
    if(required)field.required=true;
    if(placeholder)field.placeholder=placeholder;
    if(number){field.type='number';field.min=1;field.max=9999}
    const l=el('label','',label);l.append(field);return l;
  }
  function mediaField(label,name,value,type){
    const l=control(label,name,value,{placeholder:'https://… 或 media/ 文件路径'});
    const file=el('input');file.type='file';file.accept=type==='video'?'video/mp4,video/webm':'image/jpeg,image/webp,image/png';
    file.setAttribute('aria-label','上传'+label);
    const hint=el('p','hint',type==='video'?'MP4 / WebM，最多 50 MB。上传文件可通过公开链接访问。':'JPG / WebP / PNG，最多 5 MB。');
    if(C.demo){hint.textContent='演示版可填写 HTTPS 地址，正式站可上传文件。';file.hidden=true}
    file.onchange=async()=>{
      const asset=file.files[0];if(!asset||pending)return;
      pending=true;file.disabled=true;const original=hint.textContent;hint.textContent='正在上传，请稍候…';
      try{l.querySelector('input').value=await C.upload(asset,type);hint.textContent='文件已上传，保存后更新引用。';dirty=true}
      catch(e){hint.textContent=original;fail(e)}finally{pending=false;file.disabled=false;file.value=''}
    };
    return block('upload-field',l,block('upload',file,hint));
  }
  const normalize=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  function validate(entries){
    const titles=new Set(),episodes=new Set();
    for(const r of rows){
      if(entries.some(e=>e.id&&e.kind===r.kind&&e.id===r.id))continue;
      if(r.kind==='prompt'&&r.state!=='trash')titles.add(normalize(r.data.t));
      if(r.kind==='episode'&&r.state==='live')episodes.add(r.data.no);
    }
    for(const r of entries){
      const d=r.data;
      if(!d.t||d.t.length>180)throw C.fault('请填写标题，最多 180 个字符。');
      if(r.state==='trash')continue;
      if(r.kind==='prompt'){
        if(typeof d.zh!=='string'||!d.zh.trim())throw C.fault('请填写中文提示词。');
        if(!/^[1-9]\d{0,3}:[1-9]\d{0,3}$/.test(d.r))throw C.fault('请检查画幅。');
        if(titles.has(normalize(d.t)))throw C.fault('标题重复，请修改「'+d.t.slice(0,35)+'」。');
        titles.add(normalize(d.t));
      }
      if(r.kind==='article'&&!d.body)throw C.fault('请填写文章正文。');
      if(r.kind==='episode'){
        if(!Number.isInteger(d.no)||d.no<1||d.no>9999)throw C.fault('请填写 1 到 9999 之间的整数集数。');
        if(r.state==='live'&&episodes.has(d.no))throw C.fault('这集已存在，请到原剧集编辑。');
        if((d.cover&&!C.media(d.cover))||(d.src&&!C.media(d.src)))throw C.fault('请填写有效的 HTTPS 地址或 media/ 目录下的文件。');
        if(r.state==='live'&&d.stage==='已上线'&&!d.src)throw C.fault('上线前请先填入视频地址或上传视频。');
        episodes.add(d.no);
      }
    }
  }
  async function write(entries,success,submitter){
    if(pending){warning('正在处理上一次操作，请稍候。');return}
    pending=true;if(submitter)submitter.disabled=true;
    try{
      validate(entries);
      const changes=await C.admin('write',{rows:entries});
      if(!Array.isArray(changes)||changes.length!==entries.length)throw C.fault('未收到完整保存结果，请刷新核对。');
      rows=merge(rows,changes.reverse());dirty=false;dialog.close();
      if(tab==='desk'&&changes[0].kind!=='site')$('visit').href=changes[0].kind==='prompt'?'../prompts.html':changes[0].kind==='article'?'../index.html#posts':'../index.html#series';
      draw();toast(success);
    }catch(e){fail(e)}
    finally{pending=false;if(submitter)submitter.disabled=false}
  }
  async function edit(kind,row=null){
    try{await hydrate(row)}catch(e){fail(e);return}
    if(dialog.open||!ready||pending)return;
    const d=row?.data||{},key=row?.id||0,rev=row?.rev||0;
    const fields=$('fields'),actions=$('actions');
    openForm((row?'编辑':'新建')+labels[kind]);
    const title=control('标题','t',d.t,{bound:180,required:true,placeholder:kind==='prompt'?'给这条提示词起个名字':'填写标题'});
    fields.append(title);
    if(kind==='prompt'){
      const ratios=[...new Set(['9:16','16:9','1:1','3:4','4:3','2:3','3:2','4:5','5:4','21:9',d.r].filter(Boolean))];
      fields.append(block('pair',control('分类','type',kindLabel(d),{choices:['视频','图片','bro 动画']}),control('画幅','r',d.r,{choices:ratios})),
        control('标签','tags',d.tags?.filter(t=>t!=='夸张动画').join('、'),{bound:600,placeholder:'用顿号或逗号分隔'}),
        control('中文提示词','zh',d.zh,{required:true,lines:7,placeholder:'粘贴中文提示词，可以保留分镜和换行。'}),
        control('英文提示词（选填）','en',d.en,{lines:4,placeholder:'English prompt'}));
    }else if(kind==='article'){
      const date=control('文章日期','date',d.date||today(),{required:true});date.querySelector('input').type='date';
      fields.append(block('pair',control('分类','category',d.category||'创作手记',{bound:32}),date),
        control('摘要','summary',d.summary,{lines:2,bound:240,placeholder:'不填时从正文提取'}),
        control('正文','body',d.body,{required:true,lines:12,placeholder:'按回车分段，行首使用 ## 和空格可以添加小标题。'}),
        el('p','hint','每行一段，以「## 」开头的行显示为小标题。正文按纯文本发布。'));
    }else{
      const next=Math.max(0,...records('episode').map(x=>x.data.no))+1;
      fields.append(block('pair',control('集数','no',d.no||next,{number:true,required:true}),control('进度','stage',d.stage||'制作中',{choices:['已上线','制作中','筹备中']})),
        control('简介','summary',d.summary,{bound:180}),control('时长','duration',d.duration,{bound:24,placeholder:'例如 17 秒'}),
        mediaField('视频地址','src',d.src,'video'),mediaField('封面地址','cover',d.cover,'image'));
    }
    const gone=row?.state==='trash';
    if(row&&!gone)actions.append(button('移入回收站',async e=>{
      if(!confirm('「'+d.t+'」将从前台撤下，可在回收站恢复。继续吗？'))return;
      await write([{kind,id:key,rev,state:'trash',data:d}],'已移入回收站',e.currentTarget);
    },'button rose'));
    const draft=button(gone?'恢复到草稿':row?.state==='live'?'撤为草稿':'存草稿',null);draft.type='submit';draft.value='draft';
    const publish=button(gone?'恢复并发布':row?.state==='live'?'保存更新':'发布',null,'button sun');publish.type='submit';publish.value='live';
    actions.append(draft,publish);
    $('editForm').onsubmit=async e=>{
      e.preventDefault();const st=e.submitter?.value||'draft';
      if(st==='draft'&&row?.state==='live'&&!confirm('转为草稿后前台将不再显示这条内容，继续吗？'))return;
      const data=Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,v.trim()]));
      if(kind==='prompt'){
        const tags=new Set(data.tags.split(/[,，、;；\n]/).map(t=>t.trim()).filter(t=>t&&t!=='夸张动画'));
        if(data.type==='bro 动画')tags.add('夸张动画');
        data.k=data.type==='图片'?'image':'video';delete data.type;data.tags=[...tags];data.e=d.e||'';
      }
      if(kind==='episode')data.no=Number(data.no);
      await write([{kind,id:key,rev,state:st,data}],st==='live'?'已发布，可到小站查看':'草稿已保存',e.submitter);
    };
    if(innerWidth>740)title.querySelector('input').focus();
  }
  function batch(){
    openForm('批量导入提示词');
    const field=control('JSON 数组','batch','',{lines:11,placeholder:'粘贴数据，或从下方选择文件'});
    const text=field.querySelector('textarea'),file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','选择 JSON 文件');
    file.onchange=async()=>{
      const f=file.files[0];if(!f)return;
      if(f.size>6000000){warning('单次文件不能超过 6 MB。');return}
      text.value=await f.text();dirty=true;
    };
    $('fields').append(el('p','hint','支持 V2 的 extra.json 和本后台导出的提示词数组。每次最多 100 条，全部先存为草稿。重名时整批取消。'),field,file,
      el('p','hint','格式示例　[{"t":"标题","zh":"中文正文","en":"","tags":["校园"],"k":"video","r":"9:16"}]'));
    const submit=button('导入为草稿',null,'button sun');submit.type='submit';$('actions').append(submit);
    $('editForm').onsubmit=e=>{
      e.preventDefault();
      try{
        const input=JSON.parse(text.value.trim());
        if(!Array.isArray(input)||!input.length||input.length>100)throw C.fault('请每次提供 1 至 100 条提示词。');
        const list=input.map(d=>{
          if(!d||typeof d.t!=='string'||typeof d.zh!=='string'||(d.en!=null&&typeof d.en!=='string')||
             !['video','image'].includes(d.k)||typeof d.r!=='string'||!Array.isArray(d.tags)||d.tags.some(t=>typeof t!=='string'))throw C.fault('请检查标题、正文、标签、分类和画幅格式。');
          return {kind:'prompt',state:'draft',id:0,rev:0,data:{t:d.t.trim(),zh:d.zh,en:d.en||'',tags:d.tags,k:d.k,r:d.r,e:typeof d.e==='string'?d.e:''}};
        });
        write(list,'已导入 '+list.length+' 条草稿',submit);
      }catch(e){warning(e instanceof SyntaxError?'JSON 格式不正确，请检查文件内容。':C.explain(e))}
    };
  }
  async function download(e){
    const b=e.currentTarget;b.disabled=true;
    try{
      const all=records('prompt').filter(r=>r.state!=='trash');
      await Promise.all(all.map(hydrate));
      const data=all.map(x=>({...x.data,id:x.id,state:x.state}));
      const link=el('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      link.download='bulin-prompts-'+today()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);toast('已生成 '+data.length+' 条提示词，包含草稿');
    }catch(err){fail(err)}finally{b.disabled=false}
  }
  function settings(){
    const row=records('site')[0],d=row.data;
    const form=el('form','box settings-form'),submit=button('保存并发布',null,'button sun');submit.type='submit';
    form.append(el('h2','','首页与个人介绍'),control('网站标题','t',d.t,{required:true,bound:32}),control('首页副标题','summary',d.summary,{bound:88}),
      control('首页公告','note',d.note,{lines:3,bound:280,placeholder:'留空时不显示公告'}),control('关于小林','bio',d.bio,{lines:4,bound:900}),block('cluster',submit));
    form.oninput=()=>dirty=true;
    form.onsubmit=e=>{e.preventDefault();write([{kind:'site',state:'live',rev:row.rev,id:1,data:Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))}],'站点信息已更新',submit)};
    screen.append(form);
  }
  function community(){
    const users=tab==='members',head=el('h2','',users?'小站用户 · '+members:'互动记录');
    const list=block(''),bar=block('filterbar'),box=block('box',bar,list);
    if(!users&&!areas.length){
      screen.append(block('box',head,el('p','stats-note','尚未启用互动审核。请在 Supabase 核对现有表和读取策略，再按说明启用 03-community.sql。')));return;
    }
    let timer;
    if(users)bar.append(search('搜索昵称或邮箱',()=>{clearTimeout(timer);timer=setTimeout(load,260)}));
    else for(const key of areas){
      const b=button(zones[key],()=>{zone=key;page=1;draw()},'button'+(zone===key?' sun':''));
      b.setAttribute('aria-pressed',String(zone===key));bar.append(b);
    }
    const caption=users?'用户邮箱已部分隐藏。限制登录有效期为 7 天，管理员账号受保护。':'隐藏后普通访客无法在对应列表看到该内容，可以随时恢复。';
    screen.append(block('toolbar',head),el('p','muted',caption),box);
    async function load(){
      if(!box.isConnected)return;
      const cycle=++active;
      list.replaceChildren(el('p','empty','正在读取…'));
      try{
        const result=await C.admin(users?'members':'review',{offset:(page-1)*20,area:zone,q:query.trim().slice(0,160)});
        if(cycle!==active)return;
        list.replaceChildren();
        for(const r of result.slice(0,20)){
          const txt=block('grow',el('b','',r.name));
          if(users)txt.append(el('p','',r.email||'未填写邮箱'),el('small','',r.created?'注册于 '+time(r.created):'演示用户'));
          else txt.append(el('p','',r.body||'图片动态'),el('small','',time(r.created||(zone==='moments'&&Number(r.key)>1e12?Number(r.key):null))));
          const row=block('user-line',txt);
          if(users&&r.owner)row.append(el('span','badge','管理员'));
          else{
            const undo=users?r.blocked:r.hidden;
            const label=users?(undo?'解除限制':'限制登录'):(undo?'恢复显示':'隐藏');
            const b=button(label,async()=>{
              const msg=users?(undo?'允许该用户重新登录？':'确认限制该用户登录 7 天？已签发的访问令牌可能在到期前仍然有效。'):(undo?'恢复这条内容？':'在前台隐藏这条内容？');
              if(!confirm(msg))return;
              b.disabled=true;
              try{
                if(users)await C.member(r.id,!r.blocked);
                else await C.admin('visibility',{area:zone,key:r.key,hidden:!r.hidden});
                if(cycle===active){toast('操作已完成');await load()}
              }catch(e){fail(e)}finally{b.disabled=false}
            },undo?'button sun':'button');row.append(b);
          }
          list.append(row);
        }
        if(!result.length)list.append(empty('暂时没有匹配的记录。'));
        if(page>1||result.length>20)list.append(pager(page>1,result.length>20,n=>{page+=n;load();scrollTo(0,0)},'第 '+page+' 页'));
      }catch(e){if(cycle===active){list.replaceChildren(empty(C.explain(e)));fail(e)}}
    }
    load();
  }
  boot();
})();
