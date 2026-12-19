(() => {
  'use strict';
  const $=id=>document.getElementById(id),form=$('entry'),helper=window.BroExtras;
  let published=[],batch=[],editing=-1,ready=false,nextId=0,dirty=false;
  function say(message,warn=false){
    $('feedback').textContent=message;
    $('feedback').classList.toggle('warn',warn);
  }
  function showError(message=''){
    $('error').hidden=!message;$('error').textContent=message;
  }
  function controls(){
    $('number').textContent=batch.length;
    $('save').disabled=!ready||!batch.length||editing>=0;
    $('import').disabled=!!batch.length||editing>=0;
    $('add').disabled=!ready;
  }
  function reset(){
    form.reset();editing=-1;showError();
    $('other').open=false;$('cancel').hidden=true;$('add').textContent='加入清单';
    controls();
  }
  function edit(i){
    if((editing!==-1||hasInput())&&!confirm('载入这条提示词会替换表单中未保存的内容，继续吗？'))return;
    editing=i;const d=batch[i];
    $('title').value=d.t;$('ratio').value=d.r;
    $('type').value=d.tags.includes('夸张动画')?'bro':d.k;
    $('tags').value=d.tags.filter(s=>s!=='夸张动画').join('、');
    $('zh').value=d.zh;$('en').value=d.en;
    $('other').open=!!d.en;$('cancel').hidden=false;$('add').textContent='保存修改';
    $('title').focus();showError();controls();
  }
  function redraw(){
    controls();$('list').replaceChildren();
    batch.forEach((d,i)=>{
      const line=document.createElement('div');line.className='item';
      const title=document.createElement('strong');title.textContent=d.t;
      const revise=document.createElement('button'),remove=document.createElement('button');
      revise.textContent='编辑';revise.onclick=()=>edit(i);
      remove.textContent='移除';
      remove.onclick=()=>{
        if(!confirm('从本次清单移除「'+d.t+'」？'))return;
        batch.splice(i,1);dirty=true;
        if(editing===i)reset();else if(editing>i)editing--;
        redraw();say(batch.length?'已从清单移除，请重新导出。':'清单为空，原有词库没有变化。');
      };
      line.append(title,revise,remove);$('list').append(line);
    });
  }
  function setBase(rows,source){
    published=rows;ready=true;
    nextId=(published.at(-1)?.id||helper.maxBaseId)+1;
    $('state').textContent=source+' · 基础 '+window.broCatalog.length+' 条，已增补 '+rows.length+' 条。';
    $('state').classList.remove('warn');redraw();
  }
  const hasInput=()=>['title','tags','zh','en'].some(id=>$(id).value.trim());
  form.oninput=()=>showError();
  form.onsubmit=e=>{
    e.preventDefault();
    if(!ready)return;
    const t=$('title').value.trim(),zh=$('zh').value.trim(),en=$('en').value.trim();
    if(!t||!zh){showError('请填写标题和中文提示词。');return}
    const type=$('type').value,k=type==='bro'?'video':type;
    const tags=new Set($('tags').value.split(/[,，、;；\n]/u).map(s=>s.trim()).filter(Boolean));
    if(type==='bro')tags.add('夸张动画');
    else if(tags.has('夸张动画')){showError('「夸张动画」是专用标签，请选择 bro 动画分类，或移除这个标签。');return}
    const row={id:editing>=0?batch[editing].id:nextId,t,k,r:$('ratio').value,tags:[...tags],zh,en};
    const next=batch.slice();next[editing>=0?editing:next.length]=row;
    try{helper.checked([...published,...next])}catch(err){showError(err.message);return}
    if(editing<0)nextId++;
    batch=next;dirty=true;reset();redraw();
    say('已加入清单，导出后词库共 '+(window.broCatalog.length+published.length+batch.length)+' 条。');
    $('state').scrollIntoView({block:'nearest'});
  };
  $('cancel').onclick=reset;
  $('import').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    const f=$('file').files[0];if(!f||batch.length)return;
    $('file').value='';
    try{
      const rows=helper.checked(JSON.parse((await f.text()).replace(/^\uFEFF/,'')));
      if(batch.length)return;
      const ids=new Map(rows.map(r=>[r.id,r]));
      if(published.some(d=>!ids.has(d.id)||JSON.stringify(ids.get(d.id))!==JSON.stringify(d)))throw Error('导入的文件比已读取的词库旧或内容冲突，请检查版本。');
      setBase(rows,'已导入文件');say('将保留导入文件中的所有提示词。');
    }catch(err){say(err instanceof SyntaxError?'文件格式不正确，请选择导出的 extra.json。':err.message,true)}
  };
  $('save').onclick=()=>{
    if(!ready||!batch.length||editing>=0)return;
    if(hasInput()){showError('表单还有内容，请先加入清单再导出。');$('error').scrollIntoView({block:'center'});return}
    const rows=helper.checked([...published,...batch]);
    const blob=new Blob([JSON.stringify(rows,null,2)+'\n'],{type:'application/json;charset=utf-8'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download='extra.json';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    dirty=false;say('请确认文件已下载。共包含 '+rows.length+' 条增补，上传到 prompts/extra.json 后生效。');
  };
  window.addEventListener('beforeunload',e=>{
    if((dirty&&batch.length)||hasInput()){e.preventDefault();e.returnValue=true}
  });
  $('import').disabled=true;
  helper.read().then(rows=>setBase(rows,'本站文件')).catch(()=>{
    $('state').textContent='请先导入最新的 prompts/extra.json。首次使用可选择压缩包内的空文件。';
    $('state').classList.add('warn');$('import').disabled=false;
  });
})();
