/* Search titles and tags locally; the full library owns full-text search. */
const SearchBox=(()=>{
  const field=byId('find-input'),results=byId('hits');
  let catalog=[],pending,failed=false,loading=false;
  const normalized=value=>String(value).normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
  function add(text,detail,action){
    const a=make(typeof action==='string'?'a':'button');
    a.append(make('span',text),make('small',detail));
    if(typeof action==='string')a.href=action;else a.onclick=action;
    results.append(a);return a;
  }
  async function source(){
    try{
      loading=true;failed=false;
      const file=document.createElement('script');
      if(!window.broCatalog)await new Promise((yes,no)=>{
        file.src='prompts/catalog.js?v=4261225';file.onload=yes;file.onerror=no;document.head.append(file);
      });
      catalog=window.broCatalog;draw();
      const updates=Promise.allSettled([BulinCloud.feed('prompt')]);
      const [extra]=await Promise.allSettled([BroExtras.read()]);
      if(extra.status==='fulfilled'){catalog=BroExtras.integrate(extra.value,{});draw()}
      const [cloud]=await updates;
      if(cloud.status==='fulfilled')catalog=BroExtras.merge(catalog,cloud.value,{});
      failed=extra.status==='rejected'||cloud.status==='rejected';
    }catch{failed=true}finally{loading=false;draw()}
  }
  function draw(){
    if(layer!=='finder')return;
    const query=field.value.trim(),terms=query.split(/\s+/).map(normalized);
    const match=text=>terms.every(t=>normalized(text).includes(t));
    results.replaceChildren();
    if(!query){
      results.append(make('h3','快捷入口'));
      const ep=BulinContent.latest;
      if(ep)add(ep.t,'最新一集',()=>openPlayer(null,true,ep.no));
      add('创作手记','文章',()=>go('posts'));
      add('提示词库','图片与视频','prompts.html');
      add('我的收藏','此浏览器','prompts.html?kind=saved');
      add('留言墙','关于小林',showGuestbook);
      return;
    }
    const episodes=BulinContent.episodes.filter(d=>match(['EP.'+String(d.no).padStart(2,'0'),d.t,d.summary,d.stage].join(' ')));
    const posts=[...document.querySelectorAll('#plist .post')].filter(p=>match(p.textContent+' '+byId('story-'+p.dataset.post).content.textContent));
    const prompts=catalog.filter(d=>match([d.t,d.tags.join(' '),d.r,d.intro].join(' ')));
    if(episodes.length)results.append(make('h3','动画系列'));
    for(const d of episodes)add(d.t,d.stage,()=>BulinContent.preview(d.no));
    if(posts.length)results.append(make('h3','创作手记'));
    for(const p of posts.slice(0,6))add(p.querySelector('.t').textContent,p.querySelector('.meta').textContent.slice(0,10),()=>read(p.dataset.post));
    if(prompts.length)results.append(make('h3','提示词'));
    for(const p of prompts.slice(0,6))add(p.t,p.r,'prompts.html#prompt-'+p.id);
    if(!results.childNodes.length)results.append(make('p',loading?'正在搜索…':'没有匹配的条目，试试其他关键词。'));
    if(failed)results.append(make('small','暂时只能搜索已加载的条目。'));
    add('在提示词库搜索全文','', 'prompts.html?q='+encodeURIComponent(query)).className='browse';
  }
  function start(push){
    if(push){field.value='';results.scrollTop=0;openOverlay('#search','finder')}
    else displayLayer('finder');
    field.focus({preventScroll:true});draw();
    if(!pending||(failed&&!loading))pending=source();
  }
  field.oninput=()=>{results.scrollTop=0;draw()};
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&field.value.trim()){e.preventDefault();results.querySelector('button,a')?.click()}};
  window.addEventListener('bro:content',draw);
  return {start};
})();
function openSearch(push=true){SearchBox.start(push)}
