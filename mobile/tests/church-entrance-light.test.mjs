import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const ts = createRequire(import.meta.url)("typescript");
const source = (name) => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const scene = {};
runInNewContext(ts.transpileModule(source("lib/church-door-scene.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: scene, require: () => ({}) });

test("build 32 doorway approaches the nave and fills the screen with light", () => {
  assert.equal(scene.entranceFrame(950).approach, 0);
  assert.equal(scene.entranceFrame(1800).open, 1);
  assert.equal(scene.entranceFrame(2150).fade, 0);
  assert.equal(scene.entranceFrame(2525).fade, 0.5);
  assert.equal(scene.entranceFrame(2700).approach, 1);
  assert.equal(scene.entranceFrame(2900).fade, 1);
});

test("a stalled renderer still exits through the ivory overlay", () => {
  const view = source("components/ChurchEntrance.tsx");
  assert.match(view, /setTimeout\(finishThroughLight, ENTRANCE_MS \+ 2500\)/);
  assert.match(view, /draw\(next.open, next.approach, time\);\s*} catch \{\s*finishThroughLight\(\)/);
  assert.match(view, /Animated.timing\(fade, \{\s*toValue: 1,\s*duration: FADE_MS,\s*useNativeDriver: true/);
});
