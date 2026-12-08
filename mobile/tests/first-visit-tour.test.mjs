import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

test("both tours share one sequence and the first visit keeps navigation locked", () => {
  const intro = read("src/app/intro.tsx");
  const done = intro.slice(intro.indexOf("onDone="));
  assert.ok(done.indexOf("requestChurchTour(true)") < done.indexOf('router.replace("/(tabs)")'));
  const home = read("src/app/(tabs)/index.tsx");
  assert.match(home, /if \(requestedTour\) startTour\(requestedTour === "first"\)/);
  assert.match(home, /onPress=\{\(\) => startTour\(false\)\}/);
  assert.match(home, /tour && focused && !entrance && !invitation/);
  assert.match(home, /\{!firstTour && <Pressable[\s\S]{0,120}onPress=\{endTour\}/);
  assert.match(home, /allowPlaceNavigation=\{!firstTour\}/);
  assert.match(home, /if \(!firstTour\) enterRef\.current\(place, go\)/);
  assert.match(home, /toolsOpen && !touring/);
  assert.match(home, /disabled=\{firstTour\}/);
  assert.match(home, /setTimeout\(endTour, sceneFailed \? 0 : 60000\)/);
  const end = home.slice(home.indexOf("const endTour = useCallback"));
  assert.ok(end.indexOf("setInvitation(true)") < end.indexOf("}, []);"));
  const scene = read("src/components/LivingChurchScene.tsx");
  assert.match(scene, /if \(!ready \|\| !laidOut \|\| !tour\) return;/);
  assert.match(scene, /tour && current && <Animated\.View/);
});
