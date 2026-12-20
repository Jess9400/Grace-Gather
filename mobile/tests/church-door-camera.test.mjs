import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function load(name) {
  const source = readFileSync(new URL("../src/lib/" + name + ".ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", js)(exports, id => {
    assert.equal(id, "./gl-mesh");
    return load("gl-mesh");
  });
  return exports;
}
const scene = load("church-door-scene");

test("the camera crosses the open doorway in full view before the interior fades in", () => {
  for (const aspect of [320/568, 393/852, 768/1024, 16/9]) {
    let previous = 5.1;
    let crossed;
    for (let ms = 0; ms <= scene.ENTRANCE_MS; ms += 10) {
      const frame = scene.entranceFrame(ms);
      const { eye, matrix } = scene.doorCamera(aspect, frame.approach, ms / 1000);
      assert.ok(matrix.every(Number.isFinite));
      assert.ok(eye[2] <= previous && previous - eye[2] < 0.05);
      previous = eye[2];
      if (eye[2] <= scene.DOOR_Z && crossed === undefined) {
        assert.equal(frame.open, 1);
        assert.equal(frame.fade, 0);
        crossed = ms;
      }
      if (frame.fade > 0) assert.ok(eye[2] < -2);
    }
    assert.ok(scene.FADE_START_MS - crossed >= 600);
    assert.equal(scene.entranceFrame(scene.ENTRANCE_MS).fade, 1);
  }
});
