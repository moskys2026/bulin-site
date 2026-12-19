// Optional Edge Function. Accept only a site admin's verified user JWT and a fixed 7-day login restriction.
import { createClient } from "npm:@supabase/supabase-js@2";
const origin="https://bulin.loc.cc";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const reply=(status:number,ok=false)=>Response.json({ok},{status,headers});
function key(dict:string,legacy:string){
  const keys=JSON.parse(Deno.env.get(dict)||"{}");
  return keys.default||Deno.env.get(legacy)||"";
}
Deno.serve(async(req:Request)=>{
  if(req.headers.get("origin")!==origin)return reply(403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405);
  try{
    const authorization=req.headers.get("authorization")||"";
    const jwt=authorization.match(/^Bearer (\S+)$/i)?.[1];
    if(!jwt)return reply(401);
    const url=Deno.env.get("SUPABASE_URL")!;
    const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
    const caller=createClient(url,key("SUPABASE_PUBLISHABLE_KEYS","SUPABASE_ANON_KEY"),{auth,global:{headers:{Authorization:authorization}}});
    const {data:who,error:identityError}=await caller.auth.getUser(jwt);
    if(identityError||!who.user)return reply(401);
    const {id,blocked}=await req.json();
    if(typeof id!=="string"||!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)||id===who.user.id||typeof blocked!=="boolean")return reply(400);
    const {data:target,error}=await caller.rpc("bulin_manage",{p_action:"member_check",p_input:{id}});
    if(error||target?.can_update!==true)return reply(403);
    const service=createClient(url,key("SUPABASE_SECRET_KEYS","SUPABASE_SERVICE_ROLE_KEY"),{auth});
    const change=await service.auth.admin.updateUserById(id,{ban_duration:blocked?"168h":"none"});
    return change.error?reply(422):reply(200,true);
  }catch{return reply(400)}
});
