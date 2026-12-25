/* Keep the static articles and episode numbers stable across CMS updates. */
window.BulinContent=(()=>{
  'use strict';
  const C=window.BulinCloud,base=window.BulinBase;
  const $=s=>document.querySelector(s),id=s=>document.getElementById(s);
  function node(tag,cls,text){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    return n;
  }
  const paths=['','post-zaoba.html','post-prompts.html','post-domain.html','post-dongzhi.html','post-christmas.html'];
  const epNo=n=>String(n).padStart(2,'0');
  const summary=d=>d.summary||d.body.replace(/^##\s+/gm,'').replace(/\s+/g,' ').slice(0,68);
  const meta=d=>[d.date,d.category].filter(Boolean).join(' · ');
  const stock=base.filter(x=>x.kind==='episode');
  const images={
    'media/cover-1.svg':'media/campus-1.webp','media/cover-2.svg':'media/campus-2.webp',
    'media/cover-3.svg':'media/campus-3.webp','media/cover-4.svg':'media/campus-4.webp',
    'media/cover-zimiao.jpg':'media/cover-zimiao-thumb.webp',
    'media/cover-cancer.jpg':'media/cover-cancer-thumb.webp',
    'media/cover-xiaokui.jpg':'media/cover-xiaokui-thumb.webp'
  };
  const cover=d=>images[d.cover]||C.media(d.cover)||'ai/bro.svg';
  const canPlay=d=>d.stage==='已上线'&&!!C.media(d.src);
  let episodes=stock.map(x=>x.data),stage='all',show='campus',ready=false;
  function find(n){
    const active=episodes.filter(canPlay);
    return n==null?active.at(-1):active.find(d=>d.no===Number(n));
  }
  function player(n){
    const d=find(n);
    if(!d)return null;
    const vid=id('ep-video'),path=C.media(d.src),hdr='EP.'+epNo(d.no)+' · '+d.t;
    if(!C.media(d.cover)||d.cover==='media/cover-1.svg')vid.removeAttribute('poster');
    else vid.poster=C.media(d.cover);
    if(vid.getAttribute('src')!==path){vid.src=path;vid.load()}
    vid.setAttribute('aria-label',d.t);
    $('#player .bar b').textContent=hdr;$('#player .sheet').setAttribute('aria-label',hdr);
    $('#player-err a').href=path;
    $('#player .episode-actions button').hidden=d.no!==1||!id('story-a1');
    const link=$('#player .episode-actions a');
    const promptIds={'media/zimiao.mp4':118,'media/cancer.mp4':119,'media/xiaokui-dance.mp4':120};
    link.href=promptIds[path]?'prompts.html#prompt-'+promptIds[path]:
      'prompts.html?'+(d.no===1?'kind=bro&':'')+'q='+encodeURIComponent(d.t.replace(/^bro\s*/i,''));
    const playlist=episodes.filter(canPlay);
    const next=playlist[(playlist.indexOf(d)+1)%playlist.length];
    const btn=id('next-ep');
    btn.hidden=playlist.length<2;
    btn.title='下一集 · '+next.t;
    btn.onclick=()=>openPlayer(btn,true,next.no);
    return {hash:'#ep-'+epNo(d.no),hdr};
  }
  function preview(n,push=true){
    const d=episodes.find(d=>d.no===Number(n));
    if(!d){toast('这集暂时无法查看');if(!push)go('series',false);return}
    if(canPlay(d)){openPlayer(null,push,d.no);return}
    id('preview-name').textContent='EP.'+epNo(n)+' · '+d.t;
    id('preview-info').textContent=d.summary;
    id('preview-status').textContent=d.stage;
    id('preview-cover').src=cover(d);
    if(push)openOverlay('#plan-'+epNo(n),'preview');else displayLayer('preview');
  }
  function card(d,full){
    const active=canPlay(d),btn=node('button','episode'+(active?' playable':''));
    btn.type='button';btn.dataset.episode=d.no;
    btn.setAttribute('aria-label',(active?'播放':'查看预告')+' EP.'+epNo(d.no)+' '+d.t+'，'+(active?d.duration||d.stage:d.stage));
    const pic=node('span','cover'),img=node('img');
    img.loading='lazy';img.decoding='async';img.width=646;img.height=430;img.alt='';
    img.src=cover(d);
    if(/cover-(?:zimiao|cancer|xiaokui)\.jpg$/.test(d.cover))img.className='portrait';
    pic.append(img,node('span','ep','EP.'+epNo(d.no)));
    if(active){
      const play=node('span','play-badge');play.append(id('play-icon').content.cloneNode(true));pic.append(play);
      btn.onclick=()=>openPlayer(btn);
    }else btn.onclick=()=>preview(d.no);
    const caption=node('span','caption'),status=node('span','status '+(active?'live':d.stage==='制作中'?'making':'planned'),d.stage);
    caption.append(node('span','episode-name',d.t),status);btn.append(pic,caption);
    if(full)btn.append(node('span','description',(active&&d.duration?d.duration+' · ':'')+(d.summary||'')));
    return btn;
  }
  function draw(){
    const campus=episodes.filter(d=>d.no>=1&&d.no<=4),active=episodes.filter(canPlay).reverse();
    if(!campus.length)show='latest';if(!active.length&&campus.length)show='campus';
    document.querySelectorAll('[data-show]').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.show===show));
      b.parentNode.hidden=!campus.length||!active.length;
      b.onclick=()=>{show=b.dataset.show;draw()};
    });
    document.querySelectorAll('[data-stage]').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.stage===stage));
      b.onclick=()=>{stage=b.dataset.stage;draw()};
    });
    const picks=show==='campus'?campus:(active.length?active:episodes).slice(0,4);
    id('featured').replaceChildren(...picks.map(d=>card(d,false)));
    $('.release').hidden=!episodes.length;
    const all=stage==='online'?active:stage==='soon'?episodes.filter(d=>!canPlay(d)):episodes;
    id('all-episodes').replaceChildren(...all.map(d=>card(d,true)));
    if(!all.length)id('all-episodes').append(node('p','empty glass','暂时没有符合条件的剧集。'));
    const latest=find(),lead=$('.hero-btn');
    lead.hidden=!latest;
    if(latest){
      const label='播放最新一集 · EP.'+epNo(latest.no)+' '+latest.t+' '+(latest.duration||'');
      lead.title=label;lead.setAttribute('aria-label',label);
      $('.hero-btn .duration').textContent=latest.duration||'播放';
    }
  }
  function article(el,d,single=false){
    const title=node(single?'h1':'h2','article-title',d.t);
    const picture=el.querySelector('p img')?.parentElement,links=el.querySelector('.related');
    el.replaceChildren(node('div','meta',meta(d)),title);
    if(picture)el.append(picture);
    for(const line of d.body.split(/\r?\n/)){
      if(!line.trim())continue;
      const heading=line.startsWith('## ');
      el.append(node(heading?(single?'h2':'h3'):'p','',heading?line.slice(3):line));
    }
    if(links)el.append(links);
  }
  function articles(rows){
    for(const r of rows){
      const key='a'+r.id,d=r.data;
      let target=id('story-'+key),button=$('#plist [data-post="'+key+'"]');
      if(r.state!=='live'||!d){target?.remove();button?.remove();continue}
      if(!target){
        target=node('template');target.id='story-'+key;document.body.append(target);
        button=node('button','post glass');button.type='button';button.dataset.post=key;
        button.onclick=()=>read(key);id('plist').append(button);
      }
      article(target.content,d);
      target.dataset.path=paths[r.id]||'index.html#post-'+key;
      target.dataset.title=d.t;
      button.replaceChildren(node('span','meta',meta(d)),node('span','t',d.t),node('span','sum',summary(d)));
    }
    const cards=[...document.querySelectorAll('#plist .post')];
    cards.sort((a,b)=>b.querySelector('.meta').textContent.slice(0,10).localeCompare(a.querySelector('.meta').textContent.slice(0,10)));
    const recent=id('recent');recent.replaceChildren();
    for(const c of cards)id('plist').append(c);
    const photos={a5:'christmas-2026-thumb',a4:'dongzhi-2026-thumb',a1:'campus-1'};
    for(const c of cards.slice(0,3)){
      const k=c.dataset.post,entry=node('button','recent-item'),image=node('img');
      image.alt='';image.loading='lazy';image.decoding='async';
      image.src=photos[k]?'media/'+photos[k]+'.webp':'ai/note.svg';
      entry.append(image,c.querySelector('.meta').cloneNode(true),c.querySelector('.t').cloneNode(true));
      entry.onclick=()=>read(k);recent.append(entry);
    }
    if(!cards.length)recent.append(node('p','empty','还没有发布手记。'));
    filterPosts(id('q').value);
  }
  function direct(rows){
    const name=location.pathname.split('/').pop();
    const setting=rows.find(r=>r.kind==='site')?.data;
    if(name==='about.html'&&setting)document.querySelector('article p').textContent=setting.bio;
    for(const r of rows.filter(r=>r.kind==='article')){
      const p=paths[r.id],d=r.state==='live'?r.data:null;
      if(name===p){
        const a=$('article');
        if(!d){a.textContent='该文章已下架。';document.title='文章已下架';return}
        document.title=d.t+' · 小林的 bro 小站';article(a,d,true);
      }else if(name==='posts.html'){
        let a=p?$('.post[href="'+p+'"]'):null;
        if(!d){a?.remove();continue}
        if(!a){a=node('a','post glass');a.href='index.html#post-a'+r.id;$('.wrap>h2').after(a)}
        a.replaceChildren(node('div','meta',meta(d)),node('h3','',d.t),node('p','',summary(d)));
      }
    }
    if(name==='posts.html'&&rows.length){
      const posts=[...document.querySelectorAll('.wrap .post')];
      posts.sort((a,b)=>b.querySelector('.meta').textContent.slice(0,10).localeCompare(a.querySelector('.meta').textContent.slice(0,10)));
      $('.wrap>h2').after(...posts);
    }
  }
  async function init(){
    const home=id('p-home');
    if(home){draw();articles([])}
    let rows=[];
    try{rows=await C.feed('home')}catch{}
    ready=true;
    if(!home){direct(rows);return}
    const site=rows.find(x=>x.kind==='site')?.data;
    if(site){
      title=site.t;
      if(title!==base.find(x=>x.kind==='site').data.t)$('.hero h1').textContent=site.t;
      $('.hero p').textContent=site.summary;$('#p-about .about p').textContent=site.bio;
      if(site.note)$('#p-home .hero').after(node('p','site-note',site.note));
      if(!layer)document.title=curTab==='home'?title:tabs[curTab]+' · '+title;
    }
    if(rows.some(r=>r.kind==='article'))articles(rows.filter(r=>r.kind==='article'));
    if(rows.some(r=>r.kind==='episode')){
      const map=new Map(stock.map(x=>[x.id,x.data]));
      for(const r of rows.filter(x=>x.kind==='episode')){
        if(r.state==='live'&&r.data)map.set(r.id,r.data);else map.delete(r.id);
      }
      episodes=[...map.values()].sort((a,b)=>a.no-b.no);draw();
    }
    if(/^#(ep-\d+|plan-\d+|post-a\d+)$/.test(location.hash)&&(!layer||rows.length)){
      if(layer==='player'&&find(Number(location.hash.slice(4)))?.src===id('ep-video').getAttribute('src'))return;
      if(layer)hideLayer(false);
      route();
    }
    window.dispatchEvent(new Event('bro:content'));
  }
  document.addEventListener('DOMContentLoaded',init);
  return {player,preview,cover,canPlay,get ready(){return ready},get latest(){return find()},get episodes(){return episodes.slice()}};
})();
