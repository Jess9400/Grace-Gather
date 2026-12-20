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
  assert.ok(html.includes('property="og:url" content="' + link + '"'));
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
