import { connected } from "./publish.mjs";
import { isDiscussionId, discussionLink } from "../src/lib/discussion-link.ts";
const origin = "https://app.graceandgather.online";
const appleBase = "https://apps.apple.com/app/apple-store/id6833897169";
const codePattern = /^[a-z0-9][a-z0-9-]{1,24}$/;
export const storeURL = (campaign) =>
  appleBase + "?pt=129784112&ct=" + encodeURIComponent(campaign) + "&mt=8";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};
const json = (body, status = 200) => Response.json(body, { status, headers });
const reject = (error = "Invalid request", status = 400) =>
  json({ error }, status);
const optedOut = req => req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1";
export function human(req) {
  if (optedOut(req)) return false;
  return (
    !/bot|crawler|spider|preview|facebookexternalhit|whatsapp|slack|discord|skypeuripreview|headless|curl|wget|linkexpander|embedly|meta-external|googleother/i.test(
      req.headers.get("user-agent") || "bot",
    ) &&
    !/prefetch|prerender/i.test(
      [
        req.headers.get("purpose"),
        req.headers.get("sec-purpose"),
        req.headers.get("x-purpose"),
      ].join(" "),
    ) &&
    !req.cf?.botManagement?.verifiedBot
  );
}
export function validateLink(b) {
  if (
    !b ||
    typeof b.code !== "string" ||
    !codePattern.test(b.code) ||
    ![
      "facebook",
      "threads",
      "youtube",
      "instagram",
      "tiktok",
      "other",
    ].includes(b.channel) ||
    !["en", "pt", "es", "ru"].includes(b.lang) ||
    (b.topic && !isDiscussionId(b.topic))
  )
    return;
  return {
    code: b.code,
    channel: b.channel,
    lang: b.lang,
    topic: b.topic || null,
    campaign:
      b.separate === true ? "gg_" + b.code : "gg_" + b.channel + "_" + b.lang,
  };
}
export async function admin(req, env) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const { url, key } = await (
    await env.ASSETS.fetch(origin + "/discussion-config.json")
  ).json();
  if (url !== "https://gxuwmgztksktacwvdipy.supabase.co") return false;
  const response = await fetch(url + "/rest/v1/rpc/staff_role", {
    method: "POST",
    redirect: "manual",
    headers: { authorization, apikey: key, "Content-Type": "application/json" },
    body: "{}",
  });
  return response.ok && (await response.json()) === "admin";
}
export async function campaign(req, env, ctx, preview) {
  const u = new URL(req.url),
    db = env.MARKETING;
  if (!db || u.origin !== origin) return reject("Unavailable", 503);
  const query = (sql, ...values) =>
    values.length ? db.prepare(sql).bind(...values) : db.prepare(sql);
  const count = (code, event) =>
    ctx.waitUntil(
      query(
        "INSERT INTO daily VALUES (?,date('now'),?,1) ON CONFLICT(code,day,event) DO UPDATE SET n=n+1",
        code,
        event,
      )
        .run()
        .catch(() => console.warn("Campaign count failed")),
    );
  const match = u.pathname.match(
    /^\/(s|mkt\/store|mkt\/event)\/([a-z0-9-]{2,25})$/,
  );
  if (match) {
    const [, path, code] = match;
    const link = await query(
      "SELECT * FROM links WHERE enabled=1 AND code=?",
      code,
    ).first();
    if (!link) return reject("Link unavailable", 404);
    if (path === "mkt/event") {
      if (
        req.method !== "POST" ||
        req.headers.get("origin") !== origin ||
        !link.topic
      )
        return reject();
      const event = u.searchParams.get("event");
      if (!["view", "attempt", "signin", "signup"].includes(event))
        return reject();
      if (human(req)) count(code, event);
      return json({ ok: true });
    }
    if (!["GET", "HEAD"].includes(req.method))
      return reject("Method not allowed", 405);
    const direct = path === "mkt/store" || !link.topic;
    if (req.method === "GET" && human(req)) {
      if (path === "s") count(code, "click");
      if (direct) count(code, "store");
    }
    const location = direct
      ? (optedOut(req) ? appleBase : storeURL(link.campaign))
      : discussionLink(link.topic, link.lang) + (optedOut(req) ? "" : "&gg=" + code);
    return new Response(null, {
      status: 302,
      headers: { ...headers, location },
    });
  }
  if (u.pathname !== "/mkt/admin") return reject("Unknown route", 404);
  if (!["GET", "POST"].includes(req.method) || !(await admin(req, env)))
    return reject("Admin sign-in required", 403);
  if (req.method === "GET") {
    const days = Number(u.searchParams.get("days") || 0);
    if (![0, 7, 30].includes(days)) return reject();
    const [{ results: links }, { results: counts }, { results: apple }] =
      await db.batch([
        query(
          "SELECT l.*,j.copy,j.state,j.remote,j.due FROM links l LEFT JOIN jobs j USING(code) ORDER BY l.created DESC,l.code",
        ),
        query(
          "SELECT code,event,sum(n) AS n FROM daily WHERE ?=0 OR day>=date('now',?) GROUP BY code,event",
          days,
          "-" + Math.max(0, days - 1) + " days",
        ),
        query("SELECT * FROM apple"),
      ]);
    return json({
      links,
      counts,
      apple,
      connected: ["facebook", "threads"].filter((c) => connected(env, c)),
    });
  }
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 4096
  )
    return reject();
  const b = await req.json().catch(() => null);
  if (typeof b?.code !== "string" || !codePattern.test(b.code)) return reject();
  const link = await query("SELECT * FROM links WHERE code=?", b.code).first();
  if (b.action === "create") {
    if (link) return reject("Choose a different link code", 409);
    const data = validateLink(b);
    if (!data) return reject();
    if (data.topic && !(await preview(data.topic, null)))
      return reject("No approved public discussion found", 422);
    await query(
      "INSERT INTO links(code,channel,lang,topic,campaign) VALUES (?,?,?,?,?)",
      data.code,
      data.channel,
      data.lang,
      data.topic,
      data.campaign,
    ).run();
    return json(data);
  }
  if (!link) return reject("Unknown link", 404);
  if (b.action === "apple") {
    if (
      !Number.isSafeInteger(b.downloads) ||
      b.downloads < 0 ||
      !/^\d{4}-\d\d-\d\d$/.test(b.through) ||
      !Number.isFinite(Date.parse(b.through)) ||
      new Date(b.through).toISOString().slice(0, 10) !== b.through ||
      Date.parse(b.through) > Date.now()
    )
      return reject();
    const result = await query(
      "INSERT INTO apple VALUES (?,?,?) ON CONFLICT(campaign) DO UPDATE SET downloads=excluded.downloads,through=excluded.through WHERE apple.through<=excluded.through",
      link.campaign,
      b.downloads,
      b.through,
    ).run();
    return result.meta.changes
      ? json({ ok: true })
      : reject("A newer report already exists", 409);
  }
  if (b.action === "pause") {
    await db.batch([
      query(
        "UPDATE jobs SET state='cancelled' WHERE code=? AND state='queued'",
        link.code,
      ),
      query("UPDATE links SET enabled=0 WHERE code=?", link.code),
    ]);
    return json({ ok: true });
  }
  if (b.action === "cancel") {
    const r = await query(
      "UPDATE jobs SET state='cancelled' WHERE code=? AND state='queued'",
      link.code,
    ).run();
    return r.meta.changes
      ? json({ ok: true })
      : reject("Check publishing status", 409);
  }
  if (
    !link.enabled ||
    !["facebook", "threads"].includes(link.channel) ||
    !link.topic
  )
    return reject();
  const post = await preview(link.topic, link.lang);
  if (!post) return reject("Discussion unavailable", 422);
  if (b.action === "draft")
    return json({ copy: post.title + "\n\n" + post.body });
  if (
    b.action !== "schedule" ||
    !connected(env, link.channel) ||
    b.approved !== true ||
    typeof b.copy !== "string" ||
    !b.copy.trim() ||
    b.copy.length > 405 ||
    /https?:\/\/|www\./i.test(b.copy) ||
    !Number.isSafeInteger(b.due) ||
    b.due < Date.now() / 1000 + 60
  )
    return reject("Check channel, approval, text and send time");
  const result = await query(
    "INSERT INTO jobs(code,copy,due,state) SELECT code,?,?,'queued' FROM links WHERE code=? AND enabled=1 ON CONFLICT(code) DO UPDATE SET copy=excluded.copy,due=excluded.due,state='queued' WHERE jobs.state='cancelled'",
    b.copy.trim(),
    b.due,
    link.code,
  ).run();
  return result.meta.changes
    ? json({ ok: true })
    : reject("Already scheduled or published", 409);
}
