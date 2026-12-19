// bro-chat: AI 聊天代理。密钥只放 Supabase secrets(AI_API_URL/AI_API_KEY/AI_MODEL),不进仓库/前端。
import { createClient } from "jsr:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "https://bulin.loc.cc",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "bad_request" }, 400);
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const auth = req.headers.get("Authorization") || "";
  const sb = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json({ error: "login_required" }, 401);
  const apiUrl = Deno.env.get("AI_API_URL"), apiKey = Deno.env.get("AI_API_KEY"), model = Deno.env.get("AI_MODEL");
  if (!apiUrl || !apiKey || !model) return json({ error: "ai_not_configured" }, 503);
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-12)
    .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m: any) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  if (!msgs.length) return json({ error: "bad_request" }, 400);
  // 限流:chat_usage 表(service_role 写);失败放行
  try {
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const perMin = +(Deno.env.get("RATE_LIMIT_PER_MIN") || 10), perDay = +(Deno.env.get("RATE_LIMIT_PER_DAY") || 200);
    const now = new Date(), day = now.toISOString().slice(0, 10), minute = now.toISOString().slice(0, 16);
    const { data: rows } = await admin.from("chat_usage").select("minute,count_day,count_min")
      .eq("user_id", user.id).eq("day", day).maybeSingle();
    const cMin = rows && rows.minute === minute ? rows.count_min : 0, cDay = rows ? rows.count_day : 0;
    if (cMin >= perMin) return json({ error: "rate_limited" }, 429);
    if (cDay >= perDay) return json({ error: "daily_limit" }, 429);
    await admin.from("chat_usage").upsert({ user_id: user.id, day, minute, count_day: cDay + 1, count_min: cMin + 1 });
  } catch (_) { /* 放行 */ }
  const system = Deno.env.get("BRO_SYSTEM_PROMPT") ||
    "你是小林 bro 小站的团子吉祥物 bro,明亮可爱滑稽,说话简短带玩笑感,夸张但不恐怖。用中文回答。";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), +(Deno.env.get("AI_TIMEOUT_MS") || 30000));
  req.signal?.addEventListener("abort", () => ctrl.abort(), { once: true });
  try {
    const r = await fetch(apiUrl.replace(/\/$/, "") + "/chat/completions", {
      method: "POST", signal: ctrl.signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...msgs], max_tokens: 400, temperature: 0.8, stream: !!body.stream }),
    });
    clearTimeout(timer);
    if (r.status === 429) return json({ error: "ai_busy" }, 502);
    if (!r.ok) return json({ error: "ai_error" }, 502);
    if (body.stream && r.body && (r.headers.get("content-type") || "").includes("text/event-stream")) {
      return new Response(r.body, { headers: { ...cors, "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no", "Connection": "keep-alive" } });
    }
    const d = await r.json();
    const reply = d?.choices?.[0]?.message?.content?.trim();
    if (!reply) return json({ error: "ai_empty" }, 502);
    return json({ reply });
  } catch (e) {
    clearTimeout(timer);
    return json({ error: (e as Error).name === "AbortError" ? "ai_timeout" : "ai_error" }, 502);
  }
});
