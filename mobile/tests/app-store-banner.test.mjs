import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

test("a shared link on an iPhone offers the app, and the web sign-in links to it", () => {
  assert.match(read("public/index.html"), /<meta name="apple-itunes-app" content="app-id=6833897169" \/>/);
  const signIn = read("src/app/sign-in.tsx");
  assert.match(signIn, /Platform\.OS === "web" &&[\s\S]{0,200}https:\/\/apps\.apple\.com\/app\/id6833897169/);
  // The same App Store id the review prompt and the website use.
  assert.match(read("src/lib/app-rating.ts"), /id6833897169/);
});
