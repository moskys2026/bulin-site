/* Render user-written text as text. The original static templates remain the fallback. */
window.BulinContent=(()=>{
  const C=window.BulinCloud, base=window.BulinBase;
  const $=s=>document.querySelector(s), node=(tag,cls,value)=>{
    const el=document.createElement(tag);el.className=cls;if(value!=null)el.textContent=value;return el;
  };
  const paths=['','post-zaoba.html','post-prompts.html','post-domain.html'];
  const epNo=n=>String(n).padStart(2,'0');
  function article(el,d,single=false){
    const title=node(single?'h1':'h2','article-title',d.t);
    el.replaceChildren(node('div','meta',[d.date,d.category].filter(Boolean).join(' · ')),title);
    for(const line of d.body.split(/\r?\n/)){
      if(!line.trim())continue;
      const heading=line.startsWith('## ');
      el.append(node(heading?(single?'h2':'h3'):'p','',heading?line.slice(3):line));
    }
  }
  const summary=d=>d.summary||d.body.replace(/^##\s+/gm,'').replace(/\s+/g,' ').slice(0,68);
  function articles(rows){
    for(const r of rows){
      const key='a'+r.id, d=r.data;
      let target=document.getElementById('story-'+key);
      let button=$('#plist [data-post="'+key+'"]');
      if(r.state!=='live'){target?.remove();button?.remove();continue}
      if(!target){
        target=node('template','');target.id='story-'+key;document.body.append(target);
        button=node('button','post glass');button.type='button';button.dataset.post=key;
        button.onclick=()=>read(key);$('#plist').append(button);
      }
      const links=target.content.querySelector('.related');
      article(target.content,d);
      if(links)target.content.append(links);
      target.dataset.path=paths[r.id]||'index.html#post-'+key;
      target.dataset.title=d.t;
      button.replaceChildren(node('span','meta',[d.date,d.category].filter(Boolean).join(' · ')),
        node('span','t',d.t),node('span','sum',summary(d)));
    }
    const cards=[...document.querySelectorAll('#plist .post')];
    cards.sort((a,b)=>b.querySelector('.meta').textContent.slice(0,10).localeCompare(a.querySelector('.meta').textContent.slice(0,10)));
    for(const c of cards)$('#plist').append(c);
    if($('#q').value)filterPosts($('#q').value);
  }
  let episodes=base.filter(x=>x.kind==='episode').map(x=>x.data);
  function find(n){
    const available=episodes.filter(d=>d.stage==='已上线'&&C.media(d.src));
    return n?available.find(d=>d.no===Number(n)):available.sort((a,b)=>b.no-a.no)[0];
  }
  function player(n){
    const d=find(n);
    if(!d)return null;
    const vid=$('#ep-video'),path=C.media(d.src);
    if(vid.getAttribute('src')!==path){vid.src=path;vid.load()}
    vid.setAttribute('aria-label',d.t);
    const hdr='EP.'+epNo(d.no)+' · '+d.t;
    $('#player .bar b').textContent=hdr;$('#player .sheet').setAttribute('aria-label',hdr);
    $('#player-err a').href=path;
    $('#player .episode-actions button').hidden=d.no!==1||!$('#story-a1');
    $('#player .episode-actions a').href='prompts.html?kind=bro&q='+encodeURIComponent(d.t.replace(/^bro\s*/i,''));
    return {hash:'#ep-'+epNo(d.no),hdr};
  }
  function series(rows){
    const playIcon=$('.play-badge').cloneNode(true);
    const map=new Map(base.filter(x=>x.kind==='episode').map(x=>[x.id,x.data]));
    for(const r of rows)if(r.state==='live')map.set(r.id,r.data);else map.delete(r.id);
    episodes=[...map.values()].sort((a,b)=>a.no-b.no);
    const grid=$('#p-series .grid');grid.replaceChildren();
    for(const d of episodes){
      const active=!!find(d.no),c=node(active?'button':'div','card glass'+(active?' ep-card':''));
      const cover=node('span','cover'),img=node('img','');
      img.loading='lazy';img.alt='';img.src=C.media(d.cover)||'media/cover-1.svg';cover.append(img);
      if(active){cover.append(playIcon.cloneNode(true));c.type='button';c.dataset.episode=d.no;c.onclick=()=>openPlayer(c)}
      c.append(cover,node('span','ep','EP.'+epNo(d.no)),node('span','t',d.t),node('span','d',d.summary),
        node('span','st'+(active?'':' soon'),[d.stage,d.duration].filter(Boolean).join(' · ')));
      grid.append(c);
    }
    const latest=find(),lead=$('.hero-btn'),rail=$('.rail-ep');
    lead.hidden=rail.hidden=!latest;
    $('#p-home .card:first-child .d').textContent=latest?'EP.'+epNo(latest.no)+' · '+latest.t+' 已上线':'查看剧集计划';
    if(latest){
      $('.hero-btn .duration').textContent=latest.duration||'播放';
      $('.rail-ep img').src=C.media(latest.cover)||'media/cover-1.svg';
      $('.rail-ep span').textContent='EP.'+epNo(latest.no)+' · '+latest.t;
    }
  }
  function direct(rows){
    const name=location.pathname.split('/').pop();
    const setting=rows.find(r=>r.kind==='site')?.data;
    if(name==='about.html'&&setting)document.querySelector('article p').textContent=setting.bio;
    for(const r of rows.filter(r=>r.kind==='article')){
      const p=paths[r.id],d=r.data;
      if(name===p){
        const a=$('article'),links=a.querySelector('.related');
        if(!d){a.textContent='该文章已下架。';document.title='文章已下架';return}
        document.title=d.t;article(a,d,true);if(links)a.append(links);
      }else if(name==='posts.html'){
        let a=p?$('.post[href="'+p+'"]'):null;
        if(!d){a?.remove();continue}
        if(!a){a=node('a','post glass');a.href='index.html#post-a'+r.id;$('.wrap>h2').after(a)}
        a.replaceChildren(node('div','meta',d.date+' · '+d.category),node('h3','',d.t),node('p','',summary(d)));
      }
    }
  }
  let ready=false;
  async function init(){
    let rows=[];
    try{rows=await C.feed('home')}catch{}
    ready=true;
    if(!$('#p-home')){direct(rows);return}
    const site=rows.find(x=>x.kind==='site')?.data;
    if(site){
      title=site.t;$('.hero h1').textContent=site.t;$('.hero p').textContent=site.summary;
      $('#p-about .about p').textContent=site.bio;
      if(site.note)$('#p-home .hero').after(node('p','site-note',site.note));
      document.title=curTab==='home'?title:tabs[curTab]+' · '+title;
    }
    if(rows.some(r=>r.kind==='article'))articles(rows.filter(r=>r.kind==='article'));
    if(rows.some(r=>r.kind==='episode'))series(rows.filter(r=>r.kind==='episode'));
    if(/^#(ep-\d+|post-a\d+)$/.test(location.hash)&&!layer)route();
  }
  document.addEventListener('DOMContentLoaded',init);
  return {player,get ready(){return ready},get latest(){return find()},get episodes(){return episodes.slice()}};
})();
