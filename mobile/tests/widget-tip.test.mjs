import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

test("the Home Screen widget is explained on iPhone: always in Profile, once after a reading", () => {
  const tip = read("src/components/WidgetTip.tsx");
  assert.match(tip, /showOnWeb && Platform\.OS === "web"/);
  assert.match(tip, /showOnWeb = false/);
  assert.match(tip, /const \[hidden, setHidden\] = useState\(once\);/, "the one-time card waits for the saved choice");
  for (const words of ["Add today's verse to your Home Screen", "Coloque o versículo do dia na sua Tela de Início", "Pon el versículo del día en tu pantalla de inicio", "Стих дня на экране «Домой»"])
    assert.ok(tip.includes(words), words);
  // The widget's own name in each language, as the widget gallery shows it.
  for (const name of ["“Daily verse”", "“Versículo do dia”", "“Versículo del día”", "«Стих дня»"])
    assert.ok(tip.includes(name), name);
  assert.match(read("targets/DailyVerse/DailyVerse.swift"), /\.configurationDisplayName\("Daily verse"\)/);
  assert.match(read("src/app/profile.tsx"), /<WidgetTip language=\{profile\.language\} showOnWeb \/>/);
  assert.match(read("src/app/entry/[id].tsx"), /entries\.filter\(\(e\) => !e\.deletedAt\)\.length >= 3 && \(\s*<WidgetTip language=\{lang\} once \/>/);
});
