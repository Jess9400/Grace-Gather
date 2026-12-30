import { admin, env, identity, json, serve } from "../_shared/http.ts";
import { languages } from "./copy.ts";
import { render } from "./render.ts";

serve(async (req) => {
  if (req.method !== "POST") return json({}, 405);
  const input = await req.json().catch(() => null);
  const db = admin();
  if (input?.action === "options") {
    const { lang, choices = null, zone = null, ticket = null } = input;
    if (
      !languages.includes(lang) ||
      (choices !== null &&
        (!Array.isArray(choices) || choices.length > 8 ||
          choices.some((v: unknown) => typeof v !== "string")))
    ) return json({}, 400);
    if (
      ticket !== null &&
      (typeof ticket !== "string" || !/^[a-f0-9-]{36}$/.test(ticket))
    ) return json({}, 400);
    const uid = ticket ? null : (await identity(req)).user.id;
    const { data, error } = await db.rpc("letter_options", {
      uid,
      ticket,
      choices,
      lang,
      tz: zone,
    });
    return error ? json({}, 400) : json(data);
  }
  if (
    input?.action !== "dispatch" ||
    Deno.env.get("LETTERS_ENABLED") !== "approved" ||
    !Deno.env.get("LETTERS_CRON_SECRET") ||
    req.headers.get("authorization") !== "Bearer " + env("LETTERS_CRON_SECRET")
  ) return json({}, 403);
  const postal = Deno.env.get("LETTERS_POSTAL_ADDRESS")?.trim();
  const marketing = !!postal &&
    Deno.env.get("LETTERS_MARKETING") === "approved";
  const address = marketing
    ? postal + " · hello@graceandgather.online"
    : "hello@graceandgather.online";
  const from = env("NEWSLETTER_FROM");
  const key = env("NEWSLETTER_RESEND_KEY");
  if (!address || !from.includes("hello@news.graceandgather.online")) {
    return json({}, 503);
  }
  let sent = 0;
  for (let i = 0; i < 20; i++) {
    const { data: j, error } = await db.rpc("letter_claim", {
      allow_marketing: marketing,
      allow_offer: marketing &&
        Deno.env.get("LETTERS_FOUNDING_APPROVED") === "yes",
    });
    if (error) return json({ sent }, 503);
    if (!j) break;
    if (
      !marketing && !["upgrade", "tomorrow", "soon", "replies"].includes(j.kind)
    ) return json({ sent }, 503);
    if (j.start) {
      j.detail = new Intl.DateTimeFormat(j.lang, {
        timeZone: j.zone,
        weekday: "long",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(j.start));
    }
    if (j.count != null) j.detail = String(j.count);
    const mail = render(j, { address, remove: j.remove });
    if (/[\r\n]/.test(mail.subject)) return json({ sent }, 400);
    const { data: current, error: gone } = await db.rpc("letter_current", {
      ticket: j.remove,
      revision: j.version,
      category: j.kind,
    });
    if (gone) return json({ sent }, 503);
    if (!current) continue;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "Idempotency-Key": j.remove + "-" + j.slot,
      },
      body: JSON.stringify({
        ...mail,
        from,
        to: j.email,
        tags: [{ name: "letter", value: j.kind }, {
          name: "locale",
          value: j.lang,
        }],
        headers: {
          "List-Unsubscribe": "<" + env("SUPABASE_URL") +
            "/functions/v1/newsletter?token=" + j.remove + ">",
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }),
    });
    if (!res.ok) return json({ sent }, 503);
    const { error: failed } = await db.rpc("letter_finish", {
      ticket: j.remove,
      job: j.slot,
    });
    if (failed) return json({ sent }, 503);
    sent++;
    await new Promise((done) => setTimeout(done, 600));
  }
  return json({ sent });
});
