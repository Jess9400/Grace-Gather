import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const ts = createRequire(import.meta.url)("../node_modules/typescript");
const load = (file) => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module, exports: module.exports, require: () => ({}) });
  return module.exports;
};
const season = load("src/lib/christmas-season.ts");
const christmasMoment = (o, d) => JSON.parse(JSON.stringify(season.christmasMoment(o, d)));
const { daysToChristmas } = load("src/lib/advent-copy.ts");
const at = (s) => new Date(s + "T12:00:00");

test("1 January brings a New Year blessing for everyone", () => {
  assert.deepEqual(christmasMoment(false, at("2027-01-01")), { kind: "newYear" });
  assert.deepEqual(christmasMoment(true, at("2027-01-01")), { kind: "newYear" });
});

test("Orthodox readers count down to 7 January, then get the Christmas greeting", () => {
  assert.equal(christmasMoment(true, at("2026-12-25")), null); // the last reading still shows
  assert.deepEqual(christmasMoment(true, at("2026-12-26")), { kind: "comingJan7", days: 12 });
  assert.deepEqual(christmasMoment(true, at("2027-01-06")), { kind: "comingJan7", days: 1 });
  assert.deepEqual(christmasMoment(true, at("2027-01-07")), { kind: "christmasJan7" });
  assert.equal(christmasMoment(true, at("2027-01-08")), null);
  assert.equal(christmasMoment(true, at("2026-11-30")), null);
});

test("Western readers see New Year's Day and the Magi on 6 January, nothing else after Christmas", () => {
  for (const day of ["2026-12-26", "2026-12-31", "2027-01-02", "2027-01-05", "2027-01-07"])
    assert.equal(christmasMoment(false, at(day)), null, day);
  // 6 January: the Magi (Epiphany, Día de Reyes); for Orthodox readers it is Christmas Eve.
  assert.deepEqual(christmasMoment(false, at("2027-01-06")), { kind: "epiphany" });
  assert.deepEqual(christmasMoment(true, at("2027-01-06")), { kind: "comingJan7", days: 1 });
});

test("the countdown reads naturally in every language, with Russian plurals", () => {
  assert.equal(daysToChristmas("en", 12), "12 days to Christmas");
  assert.equal(daysToChristmas("en", 1), "Christmas is tomorrow");
  assert.equal(daysToChristmas("pt", 5), "Faltam 5 dias para o Natal");
  assert.equal(daysToChristmas("es", 5), "Faltan 5 días para Navidad");
  assert.equal(daysToChristmas("ru", 1), "Рождество уже завтра");
  assert.equal(daysToChristmas("ru", 2), "До Рождества 2 дня");
  assert.equal(daysToChristmas("ru", 5), "До Рождества 5 дней");
  assert.equal(daysToChristmas("ru", 11), "До Рождества 11 дней");
  assert.equal(daysToChristmas("ru", 12), "До Рождества 12 дней");
});

test("Orthodox readers and Christmas Day get the tree; the wreath stays Western", () => {
  const card = read("src/components/AdventCard.tsx");
  assert.match(card, /week > 0 \? \(\s*<AdventWreath week=\{week\} rose=\{adventFraming\(profile\) === "catholic" && week >= 3\} width=\{slim \? 44 : 52\} \/>\s*\) : \(\s*<Tree slim=\{slim\} \/>/);
  assert.match(card, /const week = orthodox \? 0 : adventWeekFor\(profile, now\);/);
  assert.match(card, /christmasMoment\(orthodox, now\)/);
  assert.ok(existsSync(root + "assets/season/christmas-tree.png"));
  assert.ok(existsSync(root + "assets/season/svg/christmas-tree.svg"));
});

test("the greetings use everyday words: Merry Christmas on 7 January, Happy New Year on 1 January", () => {
  const copy = read("src/lib/advent-copy.ts");
  for (const words of ["Merry Christmas! Christ is born.", "С Рождеством Христовым!", "Feliz Natal! Cristo nasceu.", "¡Feliz Navidad! Cristo ha nacido.",
    "Happy New Year! God goes with you.", "С Новым годом! Господь рядом с вами.", "What are you hoping for this year?", "На что вы надеетесь в новом году?"])
    assert.ok(copy.includes(words), words);
  assert.match(read("src/components/AdventCard.tsx"), /christmasJan7: \["christmasDay", "christmasGreeting", "christmasQuestion"\]/);
});

test("the Magi line reads naturally in every language", () => {
  const copy = read("src/lib/advent-copy.ts");
  for (const words of ["The wise men followed the star to Jesus", "¡Feliz Día de Reyes! Los Magos siguieron la estrella.", "Dia de Reis · 6 de janeiro", "Волхвы пришли поклониться Христу"])
    assert.ok(copy.includes(words), words);
});
