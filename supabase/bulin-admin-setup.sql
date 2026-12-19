-- 小林的 bro 小站 V3 • 核心安装
-- 只在 bulin 项目的 SQL Editor 中运行。先将下面的占位符换成自己的小站 Auth UID。
-- 会创建管理后台所需的表和函数，并为指定的已验证账号开通权限。不改现有互动策略。
-- 请保留未填写的原件，不要上传填好 UID 的脚本。
begin;
select set_config('bulin_studio.install_uid','在这里填入你的小站用户 UUID',true);
create schema if not exists bulin_studio;
revoke all on schema bulin_studio from public,anon,authenticated;
create table if not exists bulin_studio.owners(
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
create sequence if not exists bulin_studio.next_item start 1000000;
create table if not exists bulin_studio.items(
  kind text not null check(kind in ('prompt','article','episode','site')),
  id bigint not null check(id between 1 and 9007199254740991),
  rev int not null check(rev>0),
  state text not null check(state in ('live','draft','trash')),
  data jsonb not null,
  updated timestamptz not null default now(),
  primary key(kind,id)
);
create table if not exists bulin_studio.hidden(
  area text not null check(area in ('moments','comments','guestbook')),
  item text not null, updated timestamptz not null default now(),
  primary key(area,item)
);
create table if not exists bulin_studio.sources(
  area text primary key check(area in ('moments','comments','guestbook')),
  by_time boolean not null
);
alter table bulin_studio.owners enable row level security;
alter table bulin_studio.items enable row level security;
alter table bulin_studio.hidden enable row level security;
alter table bulin_studio.sources enable row level security;
revoke all on all tables in schema bulin_studio from public,anon,authenticated;
revoke all on all sequences in schema bulin_studio from public,anon,authenticated;
create unique index if not exists bulin_unique_prompt on bulin_studio.items(lower(btrim(data->>'t'))) where kind='prompt' and state<>'trash';
create unique index if not exists bulin_unique_episode on bulin_studio.items(((data->>'no')::int)) where kind='episode' and state='live';
create or replace function public.bulin_is_admin()
returns boolean language sql stable security definer set search_path=''
as $fn$
 select exists(select 1 from bulin_studio.owners a join auth.users u on a.user_id=u.id
  where a.user_id=auth.uid() and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
$fn$;
revoke all on function public.bulin_is_admin() from public,anon,authenticated;
grant execute on function public.bulin_is_admin() to authenticated;

-- Return only public content. A static entry that has been removed needs a tombstone, never a draft body.
create or replace function public.bulin_feed(p_area text,p_group bigint default null)
returns jsonb language sql stable security definer set search_path=''
as $fn$
 select coalesce(jsonb_agg(
   case when i.state <> 'live' then jsonb_build_object('kind',kind,'id',id,'state','hidden')
        else jsonb_build_object('kind',kind,'id',id,'state','live','updated',updated,
        'data',case when kind='prompt' and p_group is null then jsonb_build_object(
          't',data->>'t','r',data->>'r','tags',data->'tags','k',data->>'k',
          'intro',left(data->>'zh',88),'en',coalesce(length(data->>'en'),0)>0)
        else data end) end order by i.updated desc, i.id desc),'[]'::jsonb)
 from bulin_studio.items i
 where (i.state='live' or (i.id<1000000 and p_group is null))
   and ((p_area='home' and kind in ('article','site','episode') and p_group is null)
     or (p_area='prompt' and kind='prompt' and (p_group is null or id/12=p_group)))
$fn$;
revoke all on function public.bulin_feed(text,bigint) from public,anon,authenticated;
grant execute on function public.bulin_feed(text,bigint) to anon,authenticated;

-- Internal writer. Only the guarded RPC below can invoke this function.
create or replace function bulin_studio.put(p jsonb)
returns jsonb language plpgsql security invoker set search_path=''
as $fn$
declare
  k text:=p->>'kind'; ident bigint:=coalesce((p->>'id')::bigint,0);
  expected int:=coalesce((p->>'rev')::int,0);
  st text:=p->>'state'; d jsonb:=p->'data'; item bulin_studio.items;
begin
  if k is null or k not in ('prompt','article','episode','site') or st is null or st not in ('live','draft','trash')
    or jsonb_typeof(d) is distinct from 'object' or jsonb_typeof(d->'t') is distinct from 'string'
    or btrim(d->>'t')='' or length(d->>'t')>180 or octet_length(d::text)>600000 then
    raise exception 'invalid_entry';
  end if;
  if k='site' and (ident<>1 or st<>'live') then raise exception 'invalid_site'; end if;
  if k='prompt' then
    if coalesce(d->>'k','') not in ('video','image') or coalesce(d->>'r','') !~ '^[1-9][0-9]{0,3}:[1-9][0-9]{0,3}$'
      or jsonb_typeof(d->'tags') is distinct from 'array' or jsonb_typeof(d->'en') is distinct from 'string'
      or jsonb_typeof(d->'zh') is distinct from 'string' or btrim(d->>'zh')='' then raise exception 'invalid_prompt'; end if;
    if exists(select 1 from jsonb_array_elements(d->'tags') v where jsonb_typeof(v)<>'string') then raise exception 'invalid_tags'; end if;
  elsif k='article' and btrim(coalesce(d->>'body',''))='' then raise exception 'invalid_article';
  elsif k='episode' then
    if coalesce(d->>'no','') !~ '^[1-9][0-9]{0,3}$' or (st='live' and coalesce(d->>'stage','')='已上线' and coalesce(d->>'src','')='') then raise exception 'invalid_episode'; end if;
    if exists(select 1 from (values(d->>'src'),(d->>'cover')) v(url)
      where coalesce(url,'')<>'' and url !~ '^https://[^[:space:]]+$' and url !~ '^media/[a-zA-Z0-9._-]+$')
      then raise exception 'invalid_media'; end if;
  end if;
  if ident=0 and expected=0 then ident:=nextval('bulin_studio.next_item'::regclass);
  elsif ident<1 or (expected=0 and ident>=1000000) then raise exception 'invalid_id'; end if;
  if expected=0 then
    insert into bulin_studio.items(kind,id,rev,state,data) values(k,ident,1,st,d)
    on conflict(kind,id) do nothing returning * into item;
  else
    update bulin_studio.items set rev=rev+1,state=st,data=d,updated=clock_timestamp()
      where kind=k and id=ident and rev=expected returning * into item;
  end if;
  if item.id is null then raise exception 'revision_conflict'; end if;
  return to_jsonb(item);
end $fn$;
revoke all on function bulin_studio.put(jsonb) from public,anon,authenticated;

create or replace function public.bulin_manage(p_action text,p_input jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare
  result jsonb; x jsonb; area_name text:=p_input->>'area';
  pos int; bytime boolean; expr text; stmt text; entry_key text;
begin
  if not public.bulin_is_admin() then raise exception 'admin_required' using errcode='42501'; end if;
  if p_action='start' then
    return jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(i) order by updated desc,id desc) from bulin_studio.items i),'[]'::jsonb),
      'members',(select count(*) from auth.users where deleted_at is null),
      'areas',coalesce((select jsonb_agg(area) from bulin_studio.sources),'[]'::jsonb));
  elsif p_action='write' then
    if jsonb_typeof(p_input->'rows') is distinct from 'array' or jsonb_array_length(p_input->'rows') not between 1 and 100
        or octet_length(p_input::text)>6000000 then raise exception 'invalid_batch'; end if;
    result:='[]'::jsonb;
    for x in select value from jsonb_array_elements(p_input->'rows') loop
      result:=result||jsonb_build_array(bulin_studio.put(x));
    end loop;
    return result;
  elsif p_action='member_check' then
    return jsonb_build_object('can_update',exists(select 1 from auth.users u where u.id=(p_input->>'id')::uuid
      and u.id<>auth.uid() and u.deleted_at is null and not exists(select 1 from bulin_studio.owners a where a.user_id=u.id)));
  end if;
  pos:=greatest(0,least(coalesce((p_input->>'offset')::int,0),10000000));
  if p_action='members' then
    select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) into result from (
      select u.id,coalesce(nullif(left(u.raw_user_meta_data->>'nickname',50),''),'小站用户') as name,
       left(u.email,2)||'***@'||split_part(u.email,'@',2) as email,u.created_at as created,
       coalesce(u.banned_until>now(),false) as blocked, a.user_id is not null as owner
      from auth.users u left join bulin_studio.owners a on a.user_id=u.id where u.deleted_at is null
        and (coalesce(p_input->>'q','')='' or position(lower(p_input->>'q') in lower(concat_ws(' ',u.id::text,u.email,u.raw_user_meta_data->>'nickname')))>0)
      order by u.created_at desc,u.id limit 21 offset pos) m;
    return result;
  elsif p_action in ('review','visibility') then
    if area_name is null or area_name not in ('guestbook','moments','comments') then raise exception 'invalid_area'; end if;
    select s.by_time into bytime from bulin_studio.sources s where s.area=area_name;
    if bytime is null then raise exception 'source_unavailable'; end if;
    expr:=case when bytime then 'extract(epoch from c.created_at)::text' else 'c.id::text' end;
    if p_action='visibility' then
      entry_key:=p_input->>'key';
      execute format('select count(*)::text::jsonb from public.%I c where %s=$1',area_name,expr) into result using entry_key;
      if result <> '1'::jsonb then raise exception 'unknown_item'; end if;
      if p_input->'hidden'='true'::jsonb then
        insert into bulin_studio.hidden(area,item) values(area_name,entry_key) on conflict do nothing;
      elsif p_input->'hidden'='false'::jsonb then
        delete from bulin_studio.hidden where area=area_name and item=entry_key;
      else raise exception 'invalid_visibility'; end if;
      return 'true'::jsonb;
    end if;
    stmt:=format($sql$
      select coalesce(jsonb_agg(to_jsonb(z)),'[]'::jsonb) from (
        select %1$s as key,coalesce(nullif(to_jsonb(c)->>'name',''),'小站用户') as name,
          left(c.text,5000) as body,to_jsonb(c)->>'created_at' as created,
          exists(select from bulin_studio.hidden h where h.area=$1 and h.item=%1$s) as hidden
        from public.%2$I c order by %3$s desc limit 21 offset $2
      ) z$sql$,expr,area_name,case when bytime then 'c.created_at' else 'c.id' end);
    execute stmt into result using area_name,pos;
    return result;
  end if;
  raise exception 'invalid_action';
end $fn$;
revoke all on function public.bulin_manage(text,jsonb) from public,anon,authenticated;
grant execute on function public.bulin_manage(text,jsonb) to authenticated;
notify pgrst,'reload schema';
-- 仅在项目 SQL Editor 里将下方占位符替换为你自己的小站 Auth 用户 UUID。
-- 不要把填好 UID 的版本提交到 GitHub。
do $$
declare uid_text text:=current_setting('bulin_studio.install_uid');
begin
  if uid_text like '在这里%' then raise exception '请先填写小站用户 UUID'; end if;
  if not exists(select 1 from auth.users u where u.id=uid_text::uuid and u.deleted_at is null and u.email_confirmed_at is not null)
  then raise exception '没有匹配的已验证小站账号，请检查 Auth 用户 UUID'; end if;
  insert into bulin_studio.owners(user_id) values(uid_text::uuid) on conflict do nothing;
end $$;
commit;
