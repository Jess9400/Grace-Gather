import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const module = { exports: {} };
runInNewContext(
  ts.transpileModule(
    readFileSync(new URL("../src/lib/username.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText,
  { module, exports: module.exports },
);
const { cleanUsername, usernameShapeOk, usernameSeed } = module.exports;

test("what people type becomes a plain lower-case username", () => {
  assert.equal(cleanUsername("  @Jess Lisbon "), "jesslisbon");
  assert.equal(cleanUsername("@@taya"), "taya");
});

test("usernames follow the same rules as the server", () => {
  for (const ok of ["jess", "jess.lisbon", "jess_m", "j12", "a".repeat(20)])
    assert.ok(usernameShapeOk(ok), ok);
  for (const bad of [
    "jo",
    "1jess",
    "jess..m",
    "jess.",
    "_jess",
    "jéss",
    "джесс",
    "a".repeat(21),
  ])
    assert.ok(!usernameShapeOk(bad), bad);
});

test("a first suggestion comes from the public name, in any of our languages", () => {
  assert.equal(usernameSeed("Jessica"), "jessica");
  assert.equal(usernameSeed("José Lima"), "jose_lima");
  assert.equal(usernameSeed("Таня Иванова"), "tanya_ivanova");
  assert.equal(usernameSeed("Ana María"), "ana_maria");
  assert.equal(
    usernameSeed("2 Jo"),
    "",
    "too short once the number is dropped",
  );
  assert.equal(usernameSeed("🙂"), "");
});
