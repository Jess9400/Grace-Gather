import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker from "../discussion-worker.mjs";
import { discussionLink } from "../src/lib/discussion-link.ts";

test("social cards keep only the validated discussion URL, leaving other pages alone", async () => {
  const template = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const env = { ASSETS: { fetch: () => new Response(template, { headers: { "Content-Type": "text/html" } }) } };
  const link = discussionLink("00000000-0000-4000-8000-000000000001");
  const response = await worker.fetch(new Request(link + "&fbclid=tracking"), env);
  const html = await response.text();
  assert.ok(html.includes('property="og:url" content="' + (link + "&card=en").replaceAll("&", "&amp;") + '"'));
  assert.ok(html.includes("Read the discussion and comments"));
  assert.ok(!html.includes("tracking"));
  const br = new Request(link, {headers: {"accept-language": "en-US"}});
  br.cf = { country: "BR" };
  const pt = await (await worker.fetch(br, env)).text();
  assert.match(pt, /lang="pt-BR" data-guest-language="pt"/);
  assert.ok(pt.includes("Leia a discussão"));
  assert.ok(pt.includes("Um pouco de silêncio."));
  for (const path of ["/", "/sign-in", "/onboarding", "/intro"]) {
    const req = new Request(new URL(path, link), {headers: {"accept-language": "es-AR, en;q=0.8"}});
    assert.match(await (await worker.fetch(req, env)).text(), /data-guest-language="es"/);
  }
  for (const path of ["/privacy.html", "/other"]) {
    assert.equal(await (await worker.fetch(new Request(new URL(path, link)), env)).text(), template);
  }
});

import { readCommentPages } from "../src/lib/comment-pages.ts";
import { saveCommentDraft, readCommentDraft, clearCommentDraft } from "../src/lib/comment-draft.ts";

test("older pages appear in reading order and stop when the screen closes", async () => {
  const pages = {
    newer: { comments: [{ id: "3" }, { id: "4" }], nextCursor: "oldest" },
    oldest: { comments: [{ id: "1" }, { id: "2" }], nextCursor: null },
  };
  const rows = await readCommentPages("newer", async key => pages[key], () => true);
  assert.deepEqual(rows.map(row => row.id), ["1", "2", "3", "4"]);
  let count = 0;
  await readCommentPages("newer", async key => { count++; return pages[key]; }, () => count === 0);
  assert.equal(count, 1);
  await assert.rejects(readCommentPages("oldest", async () => pages.newer, () => true), /Repeated comment cursor/);
});

test("a guest draft is scoped to its thread and cleared after handoff", () => {
  saveCommentDraft("a", "A short prayer.");
  assert.equal(readCommentDraft("b"), "");
  assert.equal(readCommentDraft("a"), "A short prayer.");
  clearCommentDraft("a");
  assert.equal(readCommentDraft("a"), "");
});

test("legacy Workers URLs redirect without serving app or study bytes", async () => {
  const landing = (await import("../../landing/public/_worker.js")).default;
  for (const [handler, host] of [[worker, "app"], [landing, "www"]]) {
    for (const path of ["/", "/discussion?topic=123&lang=pt", "/study-original/v1/1.json", "/_expo/static/a.js", "//other.example/test"]) {
      const response = await handler.fetch(new Request("https://legacy.workers.dev" + path), {});
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), "https://" + host + ".graceandgather.online" + path);
      assert.equal(await response.text(), "");
    }
  }
});

test("localized landing sign-in opens the branded sign-in form", async () => {
  const landing = (await import("../../landing/public/_worker.js")).default;
  const template = await readFile(new URL("../../landing/public/index.html", import.meta.url), "utf8");
  for (const [lang, label] of Object.entries({en:"Sign in",pt:"Entrar",es:"Iniciar sesión",ru:"Войти"})) {
    const html = await (await landing.fetch(new Request("https://www.graceandgather.online/?lang="+lang),
      {ASSETS:{fetch:()=>new Response(template)}})).text();
    assert.ok(html.includes('href="https://app.graceandgather.online/sign-in?lang='+lang+'">'+label+'</a>'));
    assert.ok(!html.includes("workers.dev"));
  }
});

test("only the reviewed title and opening words appear in discussion previews", async (t) => {
  const template = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const env = { ASSETS: { fetch: path => path.endsWith("/discussion-config.json")
    ? Response.json({url:"https://example.supabase.co",key:"sb_publishable_test"})
    : new Response(template, {headers:{"content-type":"text/html"}}) } };
  const id = "00000000-0000-4000-8000-000000000001";
  const req = new Request(discussionLink(id) + "&title=spoof", {headers:{cookie:"secret"}});
  const post = {title:'**Can I "forgive" & move on?**',body:"I lost my job.\n\n<script> $& " + "a word ".repeat(80) + "ending",comments:[{body:"private reply"}]};
  let result = post;
  const rpc = t.mock.method(globalThis, "fetch", async () => Response.json(result));
  const html = await (await worker.fetch(req,env)).text();
  const [url, options] = rpc.mock.calls[1].arguments;
  assert.equal(url.pathname,"/rest/v1/rpc/shared_discussion");
  assert.equal(options.redirect, "manual");
  assert.deepEqual(JSON.parse(options.body),{p_topic:id});
  assert.equal(new Headers(options.headers).get("cookie"), null);
  assert.ok(html.includes('property="og:title" content="Can I &quot;forgive&quot; &amp; move on?"'));
  assert.ok(html.includes('property="og:description" content="I lost my job. &lt;script&gt; $&amp; '));
  assert.ok(html.includes("/discussion-card/en/" + id + ".png"));
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.doesNotMatch(html, /discussion-emblem.png/);
  assert.doesNotMatch(html,/spoof|private reply|ending|share-card.png/);
  const navigation = new Request(req, { headers: { "sec-fetch-mode": "navigate" } });
  await worker.fetch(navigation, env);
  assert.equal(rpc.mock.calls.length, 3);
  assert.equal(rpc.mock.calls[2].arguments[0].pathname, "/rest/v1/rpc/shared_discussion");
  result = null;
  const removed = await (await worker.fetch(req,env)).text();
  assert.doesNotMatch(removed,/I lost my job/);
  assert.match(removed,/Read the discussion/);
  assert.doesNotMatch(removed,/share-card.png/);
  const image = new URL("/discussion-card/en/" + id + ".png", req.url);
  assert.equal((await worker.fetch(new Request(image), env)).status, 404);
  rpc.mock.mockImplementation(() => { throw Error("timeout"); });
  assert.match(await (await worker.fetch(req,env)).text(),/Read the discussion/);
});

test("card language follows the sender even when the preview crawler is abroad", async t => {
  const template = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const env = { ASSETS: { fetch: path => path.endsWith("/discussion-config.json")
    ? Response.json({url:"https://example.supabase.co",key:"sb_publishable_test"})
    : new Response(template, {headers:{"content-type":"text/html"}}) } };
  const id = "00000000-0000-4000-8000-000000000001";
  const languages = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const data = JSON.parse(options.body);
    languages.push(data.language);
    assert.equal(data.preview, true);
    assert.equal(url.pathname, "/functions/v1/translate-discussion");
    assert.equal(options.redirect, "manual");
    assert.deepEqual(data.items, ["community_title","community_body"].map(source => ({id,source})));
    return Response.json({translations:[
      {id,source:"community_body",text:'Perdi meu emprego. <texto>'},
      {id,source:"community_title",text:'Posso perdoar & seguir em frente?'},
    ]});
  });
  const pt = discussionLink(id, "pt");
  const foreign = new Request(pt,{headers:{"accept-language":"en-US"}});
  const html = await (await worker.fetch(foreign,env)).text();
  assert.match(html,/data-guest-language="en"/);
  assert.match(html,/property="og:locale" content="pt_BR"/);
  assert.match(html,/property="og:title" content="Posso perdoar &amp; seguir em frente\?"/);
  assert.match(html,/property="og:description" content="Perdi meu emprego. &lt;texto&gt;"/);
  assert.ok(html.includes(pt.replaceAll("&","&amp;")));
  for (const language of ["en","es","ru",undefined,"invalid"]) {
    const req = new Request(discussionLink(id,language));
    req.cf = { country:"BR" };
    await worker.fetch(req,env);
  }
  assert.deepEqual(languages,["pt","en","es","ru","pt","pt"]);
});

import { bannerSvg } from "../discussion-banner.mjs";

test("the banner contains localized question and excerpt as safely wrapped text", () => {
  const svg = bannerSvg("Você consegue perdoar alguém?", "Perdi meu emprego. <image href='test'/> & mais…");
  assert.match(svg,/Você consegue perdoar/);
  assert.match(svg,/Perdi meu emprego/);
  assert.match(svg,/&lt;image/);
  assert.doesNotMatch(svg, /<image|stillness|Grace &amp; Gather/);
  const long = bannerSvg("Ш".repeat(100), "W".repeat(215));
  assert.ok((long.match(/<text /g) || []).length <= 7);
  assert.ok(long.includes("…"));
  for (const [, y] of long.matchAll(/<text x="600" y="([\d.]+)"/g)) {
    assert.ok(+y > 45 && +y < 585);
  }
});

test("editorial share cards open on the scene and leave other posters' text alone", async () => {
  const {cardExcerpt} = await import("../discussion-worker.mjs");
  const en = "A fictional story for discussion.\n\nOn Sunday, my dad and I";
  const pt = "Uma história fictícia para discussão. No último domingo";
  for (const id of ["6386b99c-682e-4ee4-be09-9f36b3efcbd0", "0ce2fb87-17bf-4f4d-b838-40db557502a4"]) {
    assert.equal(cardExcerpt(id, en), "On Sunday, my dad and I");
    assert.equal(cardExcerpt(id, pt), "No último domingo");
    assert.equal(cardExcerpt(id, "New opening."), "New opening.");
  }
  assert.equal(cardExcerpt("00000000-0000-4000-8000-000000000001", pt), pt);
});
