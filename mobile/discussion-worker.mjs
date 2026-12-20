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

// Serve real HTML to crawlers as well as browsers. Never put member text
// into third-party previews. Assets and private routes stay untouched.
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
    const title = thread
      ? discussion + " · Grace &amp; Gather"
      : "Grace &amp; Gather · " + line + " " + closer;
    const description = thread ? invitation : intro;
    let html = (await response.text())
      .replace(
        /<html lang="[^"]*"/,
        '<html lang="' +
          (lang === "pt" ? "pt-BR" : lang) +
          '" data-guest-language="' +
          lang +
          '"',
      )
      .replace(/<title>.*?<\/title>/, "<title>" + title + "</title>")
      .replace(
        /<meta property="og:title"[^>]*>/,
        '<meta property="og:title" content="' + title + '">',
      )
      .replace(
        /<meta property="og:description"[^>]*>/,
        '<meta property="og:description" content="' + description + '">',
      )
      .replace(
        /<meta name="description"[^>]*>/,
        '<meta name="description" content="' + description + '">',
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
    if (thread)
      html = html.replace(
        /<meta property="og:url"[^>]*>/,
        '<meta property="og:url" content="' + discussionLink(id) + '">',
      );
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
