import { render } from "../letters/render.ts";
import { admin, env, json, serve } from "../_shared/http.ts";
const copy = {
  en: [
    "Confirm your Grace & Gather newsletter",
    "Confirm your email within 24 hours to receive reflections, news and offers. If you did not sign up, ignore this email.",
    "Unsubscribe",
  ],
  pt: [
    "Confirme sua inscrição no Grace & Gather",
    "Confirme seu e-mail em até 24 horas para receber reflexões, novidades e ofertas. Se não fez a inscrição, ignore este e-mail.",
    "Cancelar inscrição",
  ],
  es: [
    "Confirma tu suscripción a Grace & Gather",
    "Confirma tu correo en 24 horas para recibir reflexiones, noticias y ofertas. Si no te suscribiste, ignora este correo.",
    "Cancelar suscripción",
  ],
  ru: [
    "Подтвердите подписку на Grace & Gather",
    "Подтвердите адрес в течение 24 часов, чтобы получать размышления, новости и предложения. Если вы не подписывались, проигнорируйте письмо.",
    "Отписаться",
  ],
};
serve(async (req) => {
  const ready = !!Deno.env.get("NEWSLETTER_RESEND_KEY") &&
    !!Deno.env.get("NEWSLETTER_FROM");
  if (req.method === "GET") return json({ ready });
  if (Number(req.headers.get("content-length") || 0) > 12000) {
    return json({}, 413);
  }
  const form = (req.headers.get("content-type") || "").startsWith(
    "application/x-www-form-urlencoded",
  );
  const input = form
    ? Object.fromEntries(new URLSearchParams(await req.text()))
    : await req.json().catch(() => null);
  const op = form && input?.["List-Unsubscribe"] === "One-Click"
    ? "unsubscribe"
    : input?.action;
  const token = form
    ? new URL(req.url).searchParams.get("token")
    : input?.token;
  const db = admin();
  async function rpc(action: string, args: Record<string, string>) {
    const { data, error } = await db.rpc("newsletter_action", {
      op: action,
      ...args,
    });
    if (error) throw Error("database");
    return data;
  }
  if (op === "confirm" || op === "unsubscribe") {
    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(token)
    ) return json({}, 400);
    return json({ ok: !!await rpc(op, { token }) });
  }
  if (op !== "subscribe" && op !== "recipient") return json({}, 400);
  if (
    op === "recipient" &&
    (!Deno.env.get("NEWSLETTER_SEND_SECRET") ||
      req.headers.get("authorization") !==
        "Bearer " + env("NEWSLETTER_SEND_SECRET"))
  ) return json({}, 401);
  if (op === "subscribe" && input.consent !== true) return json({}, 400);
  const address = typeof input.email === "string"
    ? input.email.trim().toLowerCase()
    : "";
  const lang = input.lang as keyof typeof copy;
  if (
    !Object.hasOwn(copy, lang) || address.length > 254 ||
    !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(address)
  ) return json({}, 400);
  if (!ready) return json({}, 503);
  const row = await rpc(op, { address, lang });
  if (row === "busy") return json({}, 429);
  if (!row) return json({ ok: true });
  const [title, body, remove] = copy[lang];
  const site = "https://www.graceandgather.online/?lang=" + lang + "#";
  const confirm = op === "subscribe";
  const oneClick = env("SUPABASE_URL") + "/functions/v1/newsletter?token=" +
    row.remove;
  if (
    !confirm &&
    (!/^[a-z0-9-]{1,60}$/.test(input.campaign || "") ||
      typeof input.subject !== "string" || !input.subject.trim() ||
      /[\r\n]/.test(input.subject) || typeof input.body !== "string" ||
      !input.body.trim())
  ) return json({}, 400);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: "Bearer " + env("NEWSLETTER_RESEND_KEY"),
      "Content-Type": "application/json",
      "Idempotency-Key": confirm
        ? "confirm-" + row.code
        : input.campaign + "-" + row.remove,
    },
    body: JSON.stringify({
      from: env("NEWSLETTER_FROM"),
      to: address,
      subject: confirm ? title : input.subject,
      html: confirm ? render({kind:"welcome",lang,subject:title,body},
        {confirm:row.code, remove:row.remove,address:""}).html : undefined,
      text:
        (confirm ? body + "\n\n" + site + "confirm=" + row.code : input.body) +
        "\n\n" + remove + "\n" + site + "unsubscribe=" + row.remove,
      headers: {
        "List-Unsubscribe": "<" + oneClick + ">",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  if (!response.ok) {
    if (confirm) await rpc("failed", { token: row.code });
    return json({}, 503);
  }
  return json({ ok: true });
});
