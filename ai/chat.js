// Transport is independent of the UI. Both character modes use one conversation.
window.BroChat = (() => {
  function guide(text) {
    // Normalize everyday requests before falling back to the signed-in chat.
    let q=text.normalize('NFKC').trim()
      .replace(/[《》「」“”]/g,'').replace(/[?!.。！？～~]+$/,'')
      .replace(/^(?:请问|麻烦|能不能|能否|请|帮我|给我|带我|我要|我想要|我想|想要|想|去|一下|可以|你能|我可以|[ ，,])+/,'')
      .replace(/(?:呢|吧|啊|呀|嘛|吗|可以吗|[?!.。！？～~])+$/,'').trim()
      .replace(/^(打开|看|找|搜|搜索|播放|查找|看看|推荐)(?:一下|一看|一找|一搜|下|看下)\s*/,'$1')
      .replace(/^播放(?:一下)?(?=赶早八|最新一集|动画|早八)/,'')
      .replace(/^(?:去)?(?:哪里|哪儿|在哪儿|在哪里|在哪|怎么)(?:能|可以|能看到|能找到|可)?(?:看到|找到|看|找|打开|进入)?/,'')
      .replace(/(?:在(?:哪儿|哪里|哪)|怎么打开|在哪看|在哪里看|怎么找|入口|怎么进)$/,'')
      .replace(/^切换(?:成|到|为)/,'切换').trim();
    if(/^(?:打开|看|去|看看)?(?:我的)?收藏(?:的提示词|夹)?$/.test(q))return {text:'这里是你用这台设备收藏的提示词。',links:['saved']};
    if(/^(?:打开|写|发|去|给小林|看看)?(?:留言|留言板|留言墙)$/.test(q))return {text:'可以先看看大家写了什么，登录后就能留言。',links:['wall']};
    if(/^(?:看|打开|了解)?(?:bro\s*)?(?:赶早八|早八)(?:是)?(?:怎么做(?:出来)?的|制作过程|幕后|制作手记)$/i.test(q))return {text:'从闹钟贴脸到听见点名，试了七版才找到合适的节奏。',links:['making','episodePrompts','first']};
    if(/^(?:打开|看|看看)?(?:提示词库使用指南|提示词怎么用|如何使用提示词|怎么用提示词|词库指南)$/.test(q))return {text:'先从一个相似的镜头入手，再试着改角色和节奏。',links:['manual','prompts']};
    q=q.replace(/^(?:打开|看|看看|去|找)(?=提示词库$|动态$|留言墙$|文章$|关于小林$|最新一集$|系列$)/,'');
    if(window.BulinContent&&/^(?:打开|播放|看看|看)?(?:第[1一]集|赶早八|早八|bro\s*赶早八|ep\.?0?1)$/i.test(q))return {text:'一起看第一集《赶早八》。',links:['first','making','episodePrompts']};
    if(window.BulinContent&&/^(?:打开|播放|看看|看)?(?:最新一集|最新动画|动画)$/i.test(q)){
      const ep=window.BulinContent.latest;
      if(!ep)return {text:'暂时还没有上线的剧集，先看看计划吧。',links:['series']};
      if(ep.no!==1)return {text:'最新一集是《'+ep.t+'》。',links:['play','series','broPrompts']};
    }
    if(/^(?:打开|播放|看看|看)?(?:第[1一]集|最新一集|最新动画|赶早八|动画|bro\s*赶早八|ep\.?0?1)$/i.test(q))q='看最新一集';
    if (/^(猫娘|喵喵|切换猫娘|猫耳|变猫|喵喵喵)$/.test(q)) return {mode:'cat'};
    if (/^(团子|变回团子|切换团子|团子回来|切回团子)$/.test(q)) return {mode:'bro'};
    if (/^(你好|嗨|hi|hello|在吗|哈喽|嘿)$/i.test(q))
      return {text:'在呢！想看 bro 被闹钟叫醒，还是找点创作灵感？',links:['play','prompts']};
    if (/^(帮助|小站有什么|你会什么|逛逛小站|导航|介绍一下小站|你是谁|网站介绍)$/.test(q))
      return {text:'小林把校园日常画成了短动画。这里还有创作手记和提示词库。试试输入「找提示词 星空」。',links:['series','posts','moments','about']};
    if (/^(看最新一集|最新一集|看动画|看早八|播放|播放动画|赶早八|早八|看赶早八|播放赶早八|bro 赶早八|最新动画)$/i.test(q))
      return {text:'闹钟叫不醒 bro，可一听到「点名了」……来看看这 17 秒发生了什么。',links:['play','making','episodePrompts']};
    if (/^(找|搜|搜索|看看|打开)?(提示词库?|提示词|动画提示词|bro 提示词|找灵感|资源库)$/i.test(q))
      return {text:'图像、视频提示词都可以复制。想看 bro 的分镜和动作设计，选「bro 动画」就好。',links:['prompts','broPrompts']};
    if(/^(?:动画|bro|bro动画|夸张动画)提示词$/i.test(q))return {text:'这里收集了 bro 的分镜和动作提示词。',links:['broPrompts']};
    const match = q.match(/^(?:帮我)?(?:找|搜|搜索|查找)?提示词[：: ]+(.{1,80})$/) || q.match(/^(?:帮我)?(?:找|搜|搜索|查找)?(.{1,24}?)的?提示词$/);
    if (match) return {text:'点下面的按钮，就能查看匹配的提示词。',query:match[1].trim()};
    if (/^(全部系列|系列|动画系列|有哪些动画|还有哪几集|bro 系列|第二集|赶作业|抢课|体测)$/i.test(q))
      return {text:window.BulinContent?.episodes?.slice(0,5).map(d=>'《'+d.t+'》'+d.stage).join('，')||'来看看 bro 的系列动画。',links:['series','play']};
    if (/^(文章|看文章|最新文章|制作过程|制作手记|幕后故事|创作手记|怎么做的|早八是怎么做的)$/.test(q))
      return {text:'想读最近的手记，还是看看《赶早八》的制作过程？',links:['posts','making','domain']};
    if (/^(动态|看动态|留言|留言墙|关于|关于小林|小林是谁)$/.test(q))
      return {text:'小林喜欢夸张又可爱的涂鸦动画。看动态不用登录，想留言可以去「关于」。',links:['moments','about']};
    return null;
  }
  async function decode(response,onText) {
    if (!response.ok) {
      const d=await response.json().catch(()=>({}));
      throw Error(d.error || ({401:'login_required',429:'rate_limited'})[response.status] || 'ai_error');
    }
    if (!response.headers.get('content-type')?.includes('text/event-stream')) {
      const d=await response.json();
      const reply=d.reply || d.choices?.[0]?.message?.content;
      if(typeof reply!=='string'||!reply.trim()) throw Error('ai_empty');
      onText(reply); return reply;
    }
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let buffer='', reply='', finished=false;
    function line(raw) {
      if(!raw.startsWith('data:')) return;
      const value=raw.slice(5).trim();
      if(value==='[DONE]'){finished=true;return}
      if(!value)return;
      const item=JSON.parse(value);
      if(item.error) throw Error('ai_error');
      const choice=item.choices?.[0];
      const piece=choice?.delta?.content;
      if(typeof piece==='string'&&piece){reply+=piece;onText(reply)}
      if(choice?.finish_reason)finished=true;
    }
    try {
      while(!finished){
        const {value,done}=await reader.read();
        buffer+=decoder.decode(value,{stream:!done});
        const lines=buffer.split(/\r?\n/);buffer=lines.pop();
        for(const l of lines) line(l);
        if(done){line(buffer);break}
      }
    } finally {reader.cancel().catch(()=>{})}
    if(!reply.trim())throw Error('ai_empty');
    if(!finished)throw Error('interrupted');
    return reply;
  }
  async function ask({messages,character,conversationId,signal,onText}) {
    if(window.BulinConfig?.demo)throw Error('ai_not_configured');
    const userId=session?.user?.id;
    if(!userId)throw Error('login_required');
    if(session.expires_at && session.expires_at < Date.now()/1000+45)await refreshSession();
    if(signal.aborted || !session?.access_token || userId!==session.user?.id)throw Error('login_required');
    const endpoint=window.BULIN_CHAT_ENDPOINT;
    if(endpoint && new URL(endpoint).protocol!=='https:')throw Error('ai_not_configured');
    const response=await fetch(endpoint || SB+'/functions/v1/bro-chat',{
      method:'POST',redirect:'error',signal,
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,...(endpoint?{}:{apikey:KEY})},
      body:JSON.stringify({messages:messages.slice(-11),character,conversationId,stream:true})
    });
    return decode(response,onText);
  }
  return {guide,ask,decode};
})();
