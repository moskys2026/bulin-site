/* The live site only uses the project's publishable key and the signed-in user's session. */
window.BulinCloud=(()=>{
  'use strict';
  const {demo,url,key}=window.BulinConfig;
  const store='bro.studio.preview.3', sessionName='bro_session';
  const getSession=()=>{try{return JSON.parse(localStorage.getItem(sessionName))}catch{return null}};
  function media(value){
    const path=String(value||'').trim();
    if(/^media\/[a-zA-Z0-9._-]+$/.test(path))return path;
    try{const u=new URL(path);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}
    return '';
  }
  function explain(e){
    const msg=e?.message||'';
    if(/admin_required|42501/.test(msg))return '这个小站账号没有管理权限，请核对管理员名单。';
    if(/revision_conflict/.test(msg))return '另一台设备已经改过这条内容。请先复制你的修改，刷新后再编辑。';
    if(/duplicate key|23505/.test(msg))return '已存在相同的标题或集数，请换一个。';
    if(/PGRST202|not find the function|source_unavailable/.test(msg))return '尚未开通对应的数据库功能，请检查安装步骤。';
    if(/invalid_|invalid /.test(msg))return '内容格式有误，请检查必填项和媒体地址。';
    if(/session_required|JWT expired/.test(msg))return '登录已过期，请重新登录小站。';
    if(e?.name==='AbortError')return '连接超时。保存操作请先刷新核对结果。';
    if(/Failed to fetch|NetworkError|Load failed/.test(msg))return '网络连接失败，请检查网络后重试。';
    if(e?.name==='QuotaExceededError')return '浏览器演示空间不足，请先导出并清理演示数据。';
    return e?.friendly?msg:'操作没有完成，请检查网络或后台配置。';
  }
  const fault=message=>Object.assign(new Error(message),{friendly:true});
  let refreshing;
  async function request(path,body,token,options={}){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),options.timeout||18000);
    try{
      const headers={apikey:key,'Content-Type':options.type||'application/json'};
      if(token)headers.Authorization='Bearer '+token;
      const response=await fetch(url+path,{method:'POST',headers,cache:'no-store',signal:controller.signal,body:options.type?body:JSON.stringify(body)});
      const result=await response.json().catch(()=>null);
      if(!response.ok)throw Object.assign(new Error([result?.code,result?.message,result?.error].filter(Boolean).join(' ')||'request_failed'),{status:response.status});
      return result;
    }finally{clearTimeout(timer)}
  }
  async function refresh(){
    const s=getSession();
    if(!s?.access_token)throw Error('session_required');
    if(s.expires_at>Math.floor(Date.now()/1000)+60)return s;
    if(!s.refresh_token)throw Error('session_required');
    try{
      const d=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token});
      if(s.refresh_token!==getSession()?.refresh_token)throw Error('session_required');
      localStorage.setItem(sessionName,JSON.stringify(d));return d;
    }catch(e){
      if(e.status===400||e.status===401)throw Error('session_required');
      throw e;
    }
  }
  const token=async()=>{if(!refreshing)refreshing=refresh().finally(()=>{refreshing=null});return (await refreshing).access_token};
  async function login(email,password){
    if(demo)throw fault('演示版不会发送账号信息。');
    const data=await request('/auth/v1/token?grant_type=password',{email,password});
    if(!data?.access_token)throw Error('session_required');
    localStorage.setItem(sessionName,JSON.stringify(data));
  }
  async function logout(){
    if(demo)return;
    const s=getSession();localStorage.removeItem(sessionName);
    if(s?.access_token)await request('/auth/v1/logout?scope=local',{},s.access_token,{timeout:4000}).catch(()=>{});
  }
  function localData(){return JSON.parse(localStorage.getItem(store)||'{"rows":[],"next":1000000,"hidden":{},"blocked":{}}')}
  function preview(action,input){
    const d=localData();
    if(action==='start')return {rows:d.rows,members:3,areas:['moments','comments','guestbook']};
    if(action==='write'){
      const rows=input.rows.map(p=>{
        const id=p.id||d.next++;
        const i=d.rows.findIndex(r=>r.kind===p.kind&&r.id===id);
        if((d.rows[i]?.rev||0)!==(p.rev||0))throw Error('revision_conflict');
        const item={kind:p.kind,id,rev:(p.rev||0)+1,state:p.state,updated:new Date().toISOString(),data:p.data};
        if(i>=0)d.rows.splice(i,1);
        d.rows.unshift(item);return item;
      });
      localStorage.setItem(store,JSON.stringify(d));return rows;
    }
    if(action==='members')return ['小林','阿橙','云朵'].map((name,i)=>({name,id:'demo-'+i,email:'示例账号',owner:!i,blocked:d.blocked['demo-'+i]})).filter(a=>a.name.includes(input.q||''));
    if(action==='review'){
      const samples={guestbook:['团子太可爱啦，下一集什么时候更新？','想看更多校园日常！'],comments:['闹钟那段太真实了。','已收藏这个分镜。'],moments:['「赶早八」上线啦！']};
      return samples[input.area].map((body,i)=>({name:['阿橙','云朵'][i],body,key:input.area+i,hidden:!!d.hidden[input.area+i]}));
    }
    if(action==='visibility')d.hidden[input.key]=input.hidden;
    if(action==='member')d.blocked[input.id]=input.blocked;
    localStorage.setItem(store,JSON.stringify(d));return true;
  }
  async function admin(action,input={}){
    if(demo)return preview(action,input);
    try{return await request('/rest/v1/rpc/bulin_manage',{p_action:action,p_input:input},await token())}
    catch(e){if(e.status===401)throw Error('session_required');throw e}
  }
  async function member(id,blocked){
    if(demo)return preview('member',{id,blocked});
    try{await request('/functions/v1/bulin-member',{id,blocked},await token())}
    catch(e){if(e.status===404)throw fault('请先部署用户管理函数 bulin-member。');throw e}
  }
  async function upload(file,type){
    if(demo)throw fault('演示版仅支持填写媒体地址，文件不会上传。');
    const formats={'video/mp4':'mp4','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
    const ext=formats[file.type];
    if(!ext||!file.type.startsWith(type+'/'))throw fault('请选择支持的文件格式。');
    const mb=type==='image'?5:50;
    if(!file.size||file.size>mb*1024*1024)throw fault('文件需小于 '+mb+' MB，也可以填写 HTTPS 地址。');
    const name='bulin-media/studio/'+crypto.randomUUID()+'.'+ext;
    try{await request('/storage/v1/object/'+name,file,await token(),{type:file.type,timeout:180000})}
    catch(e){if(e.status)throw fault('上传失败，请检查存储桶、上传策略和大小限制。');throw e}
    return url+'/storage/v1/object/public/'+name;
  }
  async function feed(area,group=null){
    if(!demo){
      const result=await request('/rest/v1/rpc/bulin_feed',{p_area:area,p_group:group},null,{timeout:8500});
      if(!Array.isArray(result))throw Error('feed_unavailable');
      return result;
    }
    return localData().rows.filter(x=>((area==='prompt')===(x.kind==='prompt'))&&(group==null||Math.floor(x.id/12)===group))
    .map(x=>x.state==='live'?x:{kind:x.kind,id:x.id,state:'hidden'});
  }
  function reset(){if(demo)localStorage.removeItem(store)}
  return {demo,feed,login,logout,admin,member,upload,media,reset,fault,explain,getSession};
})();
