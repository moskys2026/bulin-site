// Optional standalone Cloudflare Worker. No storage, no change to Supabase tables.
export default {
  async fetch(request,env) {
    if(request.headers.get('Origin')!==env.ALLOWED_ORIGIN)return new Response(null,{status:403});
    const headers={
      'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Headers':'authorization, content-type',
      'Access-Control-Allow-Methods':'POST, OPTIONS',
      'Cache-Control':'no-store, no-transform','Vary':'Origin'
    };
    const json=(obj,status=200)=>Response.json(obj,{status,headers});
    const fail=(error,status)=>json({error},status);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='POST')return fail('bad_request',405);
    const authorization=request.headers.get('Authorization')||'';
    if(!/^Bearer \S+$/i.test(authorization))return fail('login_required',401);
    if(!env.AI_API_URL?.startsWith('https://')||!env.AI_API_KEY||!env.AI_MODEL)return fail('ai_not_configured',503);
    const length=Number(request.headers.get('content-length'));
    if(length>65536)return fail('bad_request',413);
    let body;
    try {
      const reader=request.body.getReader();
      const decoder=new TextDecoder();
      let n=0, raw='';
      for(;;){
        const {done,value}=await reader.read();if(done)break;
        n+=value.length;
        if(n>65536){await reader.cancel();return fail('bad_request',413)}
        raw+=decoder.decode(value,{stream:true});
      }
      body=JSON.parse(raw+decoder.decode());
    }catch{return fail('bad_request',400)}
    const rows=body?.messages;
    if(!Array.isArray(rows)||!rows.length||rows.length>12||rows.at(-1)?.role!=='user'||
      rows.some(m=>!['assistant','user'].includes(m?.role)||typeof m.content!=='string'||!m.content.trim()))
      return fail('bad_request',400);
    const messages=rows.map(({role,content})=>({role,content:content.slice(0,role==='user'?500:1600)}));
    const signal=AbortSignal.timeout(35000);
    try {
      const auth=await fetch(env.SUPABASE_URL+'/auth/v1/user',{
        headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:authorization},redirect:'error',signal
      });
      if(!auth.ok)return auth.status>=500?fail('ai_busy',503):fail('login_required',401);
      const {id}=await auth.json();
      if(!id)return fail('login_required',401);
      if(!(await env.CHAT_LIMIT.limit({key:id})).success)return fail('rate_limited',429);
      const character=body.character==='cat'?'你是银紫发猫娘紫喵，俏皮，偶尔用喵作语气词。':'你是橙帽 BRO 团子，喜欢校园日常和俏皮话。';
      const system=character+'你是小林的 bro 小站向导，用中文自然简洁地回应。本站风格是夸张但不恐怖。《赶早八》已上线，17 秒。《赶作业》制作中，《抢课》《体测》筹备中。117 条提示词在提示词库。你可以建议用户输入「看最新一集」「找提示词 关键词」「制作手记」。没有执行操作、查询用户资料或查看实时动态的权限，不要假称已执行。';
      const upstream=await fetch(env.AI_API_URL.replace(/\/+$/,'')+'/chat/completions',{
        method:'POST',redirect:'error',signal,
        headers:{Authorization:'Bearer '+env.AI_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:env.AI_MODEL,stream:body.stream===true,max_tokens:500,messages:[{role:'system',content:system},...messages]})
      });
      if(!upstream.ok)return fail(upstream.status===429?'ai_busy':'ai_error',502);
      if(upstream.headers.get('content-type')?.includes('text/event-stream'))
        return new Response(upstream.body,{headers:{...headers,'Content-Type':'text/event-stream; charset=utf-8'}});
      const reply=(await upstream.json()).choices?.[0]?.message?.content;
      return typeof reply==='string'&&reply.trim()?json({reply}):fail('ai_empty',502);
    }catch{return fail(signal.aborted?'ai_timeout':'ai_error',502)}
  }
};
