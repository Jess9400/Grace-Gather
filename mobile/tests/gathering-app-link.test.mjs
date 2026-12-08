import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const require = createRequire(import.meta.url);
const ts = require("typescript");
const id = "617f43da-0dd0-4ad3-8eb2-8188bfd86114";

test("public, invite and speaker links use the branded universal link with exact tokens", () => {
  const { outputText } = ts.transpileModule(read("../src/lib/gatherings.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: () => ({}), URLSearchParams });
  assert.equal(exports.gatheringLink(id), `https://www.graceandgather.online/gathering/?id=${id}`);
  const share = new URL(exports.gatheringLink(id, "invite/?&", "speaker =+"));
  assert.equal(share.searchParams.get("invite"), "invite/?&");
  assert.equal(share.searchParams.get("speaker"), "speaker =+");
  for (const path of ["../../landing/public/.well-known/apple-app-site-association", "../public/.well-known/apple-app-site-association"]) {
    const [app] = JSON.parse(read(path)).applinks.details;
    assert.deepEqual(app.appIDs, ["G33RFPTNBA.com.graceandgather.ios"]);
    assert.ok(app.components.some((component) => component["/"] === "/gathering/*"));
  }
});

test("the branded fallback opens the native room and keeps its invitation", () => {
  const fallback = read("../../landing/public/gathering/index.html");
  const script = fallback.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = { app: {}, open: { hidden: true } };
  runInNewContext(script, {
    URLSearchParams, document: { getElementById: (key) => elements[key] },
    window: { location: { search: `?id=${id}&invite=a%26b&speaker=c%2Bd` } },
  });
  assert.equal(elements.app.href, `awaychurch:///gathering/${id}?invite=a%26b&speaker=c%2Bd`);
  assert.equal(elements.open.hidden, false);
  const layout = read("../src/app/_layout.tsx");
  assert.ok(layout.indexOf('name="gathering/[id]"') < layout.indexOf("<Stack.Protected"));
  assert.match(read("../src/app/gathering/index.tsx"), /pathname: "\/gathering\/\[id\]", params/);
  assert.match(read("../src/app/onboarding.tsx"), /params: \{ id: gathering, invite, speaker \}/);
});
