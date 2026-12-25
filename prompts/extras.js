/* A separate append-only collection keeps existing links and prompt parts intact. */
window.BroExtras = (() => {
  'use strict';
  const base=()=>window.broCatalog||[];
  const maxBaseId=()=>base().reduce((n,d)=>Math.max(n,d.id),0);
  const key=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
  function checked(rows){
    if(!Array.isArray(rows))throw new Error('请选择词库导出的 extra.json 文件。');
    const titles=new Set(base().map(d=>key(d.t))),ids=new Set();
    const text=v=>typeof v==='string'&&v.trim();
    return rows.map(d=>{
      if(!d||!Number.isSafeInteger(d.id)||d.id<=maxBaseId()||ids.has(d.id)||
         !text(d.t)||!text(d.zh)||typeof d.en!=='string'||!['video','image'].includes(d.k)||
         !/^[1-9]\d{0,3}:[1-9]\d{0,3}$/.test(d.r)||!Array.isArray(d.tags)||!d.tags.every(text))
        throw new Error('文件中的编号或内容不完整，请检查原文件。');
      if(titles.has(key(d.t)))throw new Error('标题已存在，换个标题再试。');
      ids.add(d.id);titles.add(key(d.t));
      return {id:d.id,t:d.t.trim(),k:d.k,r:d.r,tags:d.tags.slice(),zh:d.zh,en:d.en};
    }).sort((a,b)=>a.id-b.id);
  }
  async function read(path='prompts/extra.json'){
    if(location.protocol==='file:')throw new Error('请选择解压目录中最新的 prompts/extra.json。');
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
    try{
      const result=await fetch(path,{cache:'no-cache',signal:controller.signal});
      if(!result.ok)throw new Error('没有读取到增补文件。');
      return checked(await result.json());
    }finally{clearTimeout(timeout)}
  }
  function integrate(rows,full){
    const added=rows.map(d=>{
      full[d.id]=d;
      return {id:d.id,g:0,t:d.t,tags:d.tags,k:d.k,r:d.r,en:!!d.en.trim(),
        intro:Array.from(d.zh.replace(/\s+/gu,' ').trim()).slice(0,78).join('')};
    });
    return added.reverse().concat(base());
  }
  function merge(list,changes,full){
    const ids=new Set(changes.map(row=>row.id));
    const fresh=changes.filter(row=>row.state==='live'&&row.data).map(row=>{
      const d=row.data;
      delete full[row.id];
      return {id:row.id,g:'c'+Math.floor(row.id/12),t:d.t,k:d.k,tags:d.tags||[],r:d.r,
        en:!!d.en,intro:d.intro||d.zh?.slice(0,88)||''};
    });
    return fresh.concat(list.filter(d=>!ids.has(d.id)));
  }
  return {checked,read,integrate,merge,get maxBaseId(){return maxBaseId()}};
})();
