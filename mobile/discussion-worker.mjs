import { discussionLink, isDiscussionId } from "./src/lib/discussion-link.ts";

const copy = {
  en: [
    "A little stillness.",
    "A little closer to God.",
    "Write to God, receive a verse for your day, and pray with others.",
    "Discussion",
    "Read the discussion and comments. Sign in to join the conversation.",
    "Enable JavaScript to use the app.",
  ],
  pt: [
    "Um pouco de silêncio.",
    "Um pouco mais perto de Deus.",
    "Escreva para Deus, receba um versículo para o seu dia e ore com outras pessoas.",
    "Discussão",
    "Leia a discussão e os comentários. Entre para participar da conversa.",
    "Ative o JavaScript para usar o aplicativo.",
  ],
  es: [
    "Un poco de calma.",
    "Un poco más cerca de Dios.",
    "Escribe a Dios, recibe un versículo para tu día y ora con otras personas.",
    "Conversación",
    "Lee la conversación y los comentarios. Inicia sesión para participar.",
    "Activa JavaScript para usar la aplicación.",
  ],
  ru: [
    "Немного тишины.",
    "Чуть ближе к Богу.",
    "Пишите Богу, получайте стих на каждый день и молитесь вместе с другими.",
    "Обсуждение",
    "Читайте обсуждение и комментарии. Войдите, чтобы принять участие.",
    "Включите JavaScript для работы приложения.",
  ],
};

function language(request, url) {
  const choice = url.searchParams.get("lang");
  if (Object.hasOwn(copy, choice)) return choice;
  if (request.cf?.country === "BR") return "pt";
  return (
    (request.headers.get("accept-language") || "")
      .toLowerCase()
      .split(",")
      .map((value) => value.trim().split(/[-;]/)[0])
      .find((code) => Object.hasOwn(copy, code)) || "en"
  );
}

function excerpt(value, limit) {
  const text = value.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
  const chars = Array.from(text);
  if (chars.length <= limit) return text;
  const clipped = chars.slice(0, limit - 1).join("");
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > clipped.length * 0.7 ? clipped.slice(0, boundary) : clipped) + "…";
}

function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Resolve only the anonymous reviewed thread, never member sessions or URL copy.
async function translatedPreview(url, key, id, language) {
  try {
    const response = await fetch(new URL("/functions/v1/translate-discussion", url), {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: id, language, preview: true,
        items: ["community_title", "community_body"].map(source => ({ id, source })),
      }),
    });
    if (!response.ok) return;
    const { translations } = await response.json();
    const field = source => translations?.find(item => item.id === id && item.source === source)?.text;
    const title = field("community_title");
    const body = field("community_body");
    if (title?.trim() && body?.trim()) return { title, body };
  } catch {
    // Consent, quota or provider failures fall back to the public original.
  }
}

async function readPreview(env, origin, id, language) {
  try {
    const config = await env.ASSETS.fetch(origin + "/discussion-config.json");
    if (!config.headers.get("content-type")?.includes("application/json")) return;
    const { url, key } = await config.json();
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url) || !key?.startsWith("sb_publishable_")) return;
    const translated = language && await translatedPreview(url, key, id, language);
    if (translated) return { title: escapeText(excerpt(translated.title, 100)), body: escapeText(excerpt(translated.body, 215)) };
    const result = await fetch(new URL("/rest/v1/rpc/shared_discussion", url), {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(2500),
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_topic: id }),
    });
    if (!result.ok) return;
    const post = await result.json();
    if (!post?.title?.trim() || !post.body?.trim()) return;
    return { title: escapeText(excerpt(post.title, 100)), body: escapeText(excerpt(post.body, 215)) };
  } catch {
    // A timeout or removed thread must never prevent the web app from opening.
    return;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Keep links from older releases working without serving the site or
    // static assets from a workers.dev origin.
    if (url.hostname.endsWith(".workers.dev")) {
      if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
      url.protocol = "https:";
      url.hostname = "app.graceandgather.online";
      url.port = "";
      return Response.redirect(url.href, 308);
    }
    if (
      !["/", "/discussion", "/intro", "/sign-in", "/onboarding"].includes(
        url.pathname,
      ) ||
      !["GET", "HEAD"].includes(request.method)
    )
      return env.ASSETS.fetch(request);
    const id = url.pathname === "/discussion" && url.searchParams.get("topic");
    const thread = isDiscussionId(id);
    const response = await env.ASSETS.fetch(new URL("/", url.origin).href);
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("text/html")
    )
      return response;
    const lang = language(request, url);
    const [line, closer, intro, discussion, invitation, enable] = copy[lang];
    const card = url.searchParams.get("card");
    const previewLanguage = Object.hasOwn(copy, card) ? card : lang;
    // A browser navigation already translates the whole thread in the app.
    // Keep that path fast and avoid charging the public translation quota twice.
    const navigating = request.headers.get("sec-fetch-mode") === "navigate";
    const preview = thread && await readPreview(env, url.origin, id, navigating ? null : previewLanguage);
    const title = preview ? preview.title : thread
      ? discussion + " · Grace &amp; Gather"
      : "Grace &amp; Gather · " + line + " " + closer;
    const description = preview ? preview.body : thread ? invitation : intro;
    let html = (await response.text())
      .replace(
        /<html lang="[^"]*"/,
        '<html lang="' +
          (lang === "pt" ? "pt-BR" : lang) +
          '" data-guest-language="' +
          lang +
          '"',
      )
      .replace(/<title>.*?<\/title>/, () => "<title>" + title + "</title>")
      .replace(
        /<meta property="og:title"[^>]*>/,
        () => '<meta property="og:title" content="' + title + '">',
      )
      .replace(
        /<meta property="og:description"[^>]*>/,
        () => '<meta property="og:description" content="' + description + '">',
      )
      .replace(
        /<meta name="description"[^>]*>/,
        () => '<meta name="description" content="' + description + '">',
      )
      .replace(
        /<meta property="og:image:alt"[^>]*>/,
        '<meta property="og:image:alt" content="Grace &amp; Gather">',
      )
      .replace(
        "A little stillness.<br />A little closer to God.",
        line + "<br />" + closer,
      )
      .replace(
        /<noscript>.*?<\/noscript>/,
        "<noscript>" + enable + "</noscript>",
      );
    if (preview) {
      html = html.replace(/<meta property="og:image"[^>]*>/,
        '<meta property="og:image" content="https://app.graceandgather.online/discussion-emblem.png">')
        .replace(/<meta property="og:image:(width|height)"[^>]*>/g,
          '<meta property="og:image:$1" content="256">')
        .replace('name="twitter:card" content="summary_large_image"', 'name="twitter:card" content="summary"');
    }
    if (thread) {
      const locale = { pt: "pt_BR", en: "en_US", es: "es_ES", ru: "ru_RU" }[previewLanguage];
      html = html.replace("</head>", '<meta property="og:locale" content="' + locale + '"></head>').replace(
        /<meta property="og:url"[^>]*>/,
        '<meta property="og:url" content="' + escapeText(discussionLink(id, previewLanguage)) + '">',
      );
    }
    const headers = new Headers(response.headers);
    for (const key of [
      "content-length",
      "content-encoding",
      "etag",
      "last-modified",
    ])
      headers.delete(key);
    headers.set("Cache-Control", "private, no-store");
    if (thread) headers.set("X-Robots-Tag", "noindex");
    return new Response(request.method === "HEAD" ? null : html, { headers });
  },
};
