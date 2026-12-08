import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) =>
  readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("the avatar answers the first tap while the welcome card is showing", () => {
  const home = read("src/app/(tabs)/index.tsx");
  const closeLayer = home.indexOf('accessibilityLabel={t("dismissWelcome")}');
  const avatar = home.indexOf(
    'accessibilityLabel={tr("Account and settings")}',
  );
  assert.ok(closeLayer > 0 && avatar > 0);
  // Later elements are drawn on top: the layer that closes the card must
  // come before the header, or it swallows the tap meant for the avatar.
  assert.ok(closeLayer < avatar);
});

test("Offer comfort opens its page before the list arrives", () => {
  const room = read("src/app/(tabs)/confession.tsx");
  const start = room.indexOf("function offerComfort()");
  assert.ok(start > 0);
  const body = room.slice(start, room.indexOf("\n  }\n", start));
  assert.ok(
    body.indexOf('setPage("list")') < body.indexOf('await load("list")'),
  );
  // A list that cannot be fetched returns to the room, where the reason shows.
  assert.match(body, /catch \(e\) \{\s*setPage\("room"\);\s*throw e;/);
  assert.match(room, /onPress=\{offerComfort\}/);
});

test("the welcome dismisses first and church targets can open their places", () => {
  const scene = read("src/components/LivingChurchScene.tsx");
  assert.match(scene, /artworkBox\(art, place.key/);
  assert.match(scene, /onPress=\{\(\) => onPlace\(place.key, point\)\}/);
  assert.match(scene, /accessibilityLabel=\{place.label\}/);
  const home = read("src/app/(tabs)/index.tsx");
  assert.match(home, /onPlace=\{\(place, point\) =>/);
  assert.match(
    home,
    /accessibilityLabel=\{t\("dismissWelcome"\)\}\s*onPress=\{dismissInvitation\}/,
  );
});

test("tour caption keeps its full width for every stop", () => {
  const home = read("src/app/(tabs)/index.tsx");
  assert.match(home, /<View style=\{s.tourCaption\}>/);
  assert.doesNotMatch(home, /tourCaptionNarrow/);
});

test("the welcome card shows Pray and Candle as round icons where candles are used, and a line of text otherwise", () => {
  const home = read("src/app/(tabs)/index.tsx");
  assert.match(home, /if \(entrance \|\| !focused \|\| dismissed \|\| tour\) return;/);
  assert.match(home, /invitation && !entrance && focused && \([\s\S]*?style=\{\[s\.glass/);
  // With candles: one row of two round icons. Russian Orthodox get "Молитвы" (prayers
  // before the icon, which include asking others to pray) instead of the request.
  // The icons follow the church chosen, not the "Candle recommendations" switch.
  assert.match(home, /const iconRow = candlesAllowed \|\| !isProtestant\(profile\);/);
  const row = home.indexOf("{iconRow ? (");
  const icon = home.indexOf('? roomIcon("pray", "Молитвы", "hand-heart-outline"', row);
  const pray = home.indexOf(': roomIcon("request", roomWords.request, "hand-heart-outline"', row);
  const candle = home.indexOf('roomIcon("candles", roomWords.candle, "candle"', row);
  // Without candles (most Protestant churches): the prayer request stays one line of text.
  const textLine = home.indexOf('tr("Request a prayer")}</Text>', row);
  const explore = home.indexOf("{!hasExplored && !sceneFailed", row);
  assert.ok(row > 0 && row < icon && icon < pray && pray < candle && candle < textLine && textLine < explore);
  assert.match(read("src/app/pray.tsx"), /pathname: "\/prayers", params: \{ compose: "1" \}/);
  const button = home.slice(home.indexOf("const roomIcon"), home.indexOf("const toggleSound"));
  assert.match(button, /accessibilityLabel=\{label\}/);
  assert.match(button, /if \(place === "request"\) return requestPrayer\(\);/);
  assert.match(home, /roomCircle: \{ width: 48, height: 48, borderRadius: 24/);
  assert.match(home, /request: \{ en: "Pray", pt: "Orar", es: "Orar", ru: "Молиться" \}/);
  assert.doesNotMatch(home, /Просьбы/);
  assert.doesNotMatch(home, /secondaryActions|candleShort|placeButton/);
  assert.match(home, /glass: \{[\s\S]*?maxWidth: 360/);
});

test("the Home notices share the space above the welcome card and tab bar", () => {
  const home = read("src/app/(tabs)/index.tsx");
  const layout = home.indexOf("style={[s.homeLayout, { opacity: chrome, paddingBottom: tabHeight + 18 }]}");
  const presence = home.indexOf("presenceVisible && focused", layout);
  const notification = home.indexOf("<HomeNotice", layout);
  const prompt = home.indexOf("style={s.promptArea}", layout);
  assert.ok(layout > 0 && layout < presence && presence < notification && notification < prompt);
  assert.match(home, /if \(finished\) setPresenceVisible\(false\)/);
  const promptStyle = home.slice(home.indexOf("  promptArea: {"), home.indexOf("  glass: {"));
  assert.doesNotMatch(promptStyle, /position: "absolute"|maxHeight/);
});
