-- 在 Supabase SQL Editor 执行一次:聊天限流计数表
create table if not exists public.chat_usage(
  user_id uuid not null, day date not null, minute text not null,
  count_day int not null default 0, count_min int not null default 0,
  primary key(user_id, day));
alter table public.chat_usage enable row level security;
-- 不建任何 policy:anon/authenticated 都读不到,只有 Edge Function 的 service_role 能写
