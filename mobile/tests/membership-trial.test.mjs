import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const load = (file, deps = {}) => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module, exports: module.exports, require: (id) => deps[id] });
  return module.exports;
};
const plural = load("src/lib/plural.ts");
const { freeTrial, trialButton, trialTerms } = load("src/lib/membership-trial.ts", { "./plural": plural });

test("any free trial the App Store offers is recognised, not only three days", () => {
  assert.deepEqual({ ...freeTrial({ price: 0, periodUnit: "DAY", periodNumberOfUnits: 3 }) }, { count: 3, unit: "day" });
  assert.deepEqual({ ...freeTrial({ price: 0, periodUnit: "WEEK", periodNumberOfUnits: 1 }) }, { count: 1, unit: "week" });
  assert.deepEqual({ ...freeTrial({ price: 0, periodUnit: "MONTH", periodNumberOfUnits: 1 }) }, { count: 1, unit: "month" });
  // A paid introductory price is not a free trial.
  assert.equal(freeTrial({ price: 4.99, periodUnit: "MONTH", periodNumberOfUnits: 1 }), null);
  assert.equal(freeTrial(null), null);
});

test("the button and the terms state the trial length and the price after it, in four languages", () => {
  const week = { count: 1, unit: "week" }, days = { count: 7, unit: "day" }, months = { count: 2, unit: "month" };
  assert.equal(trialButton("en", days), "Start 7-day free trial");
  assert.equal(trialButton("en", week), "Start 1-week free trial");
  assert.equal(trialButton("pt", days), "Começar 7 dias grátis");
  assert.equal(trialButton("es", week), "Empezar 1 semana gratis");
  assert.equal(trialButton("ru", days), "Начать бесплатный период: 7 дней");
  assert.equal(trialButton("ru", { count: 3, unit: "day" }), "Начать бесплатный период: 3 дня");
  assert.equal(trialTerms("en", week, "$59.99", "/ year"), "Free for 1 week, then $59.99 / year.");
  assert.equal(trialTerms("pt", months, "R$ 19,90", "/ mês"), "2 meses grátis, depois R$ 19,90 / mês.");
  for (const language of ["en", "pt", "es", "ru"]) {
    const terms = trialTerms(language, days, "$9.99", "/ month");
    assert.match(terms, /7/); assert.match(terms, /\$9\.99/);
  }
});

test("the paywall uses the store's trial and opens policy pages that exist on the www address", () => {
  const paywall = read("src/components/ProPaywall.tsx");
  assert.doesNotMatch(paywall, /trialDays === 3/);
  assert.match(paywall, /trialButton\(profile\.language, selected\.trial\)/);
  assert.match(paywall, /https:\/\/www\.graceandgather\.online\/terms\.html/);
  assert.match(paywall, /https:\/\/www\.graceandgather\.online\/privacy\.html/);
  assert.doesNotMatch(paywall, /"https:\/\/graceandgather\.online/);
  assert.match(read("src/lib/purchases.native.ts"), /trial: freeTrial\(intro\)/);
  for (const page of ["terms.html", "privacy.html"]) assert.ok(read("../landing/public/" + page).length > 100, page);
});

const { annualIntroOffer, annualIntroLabel, annualIntroTerms } = load("src/lib/membership-trial.ts", { "./plural": plural });
const annual = { price: 56, priceString: "$56.00", cycles: 1, periodUnit: "YEAR", periodNumberOfUnits: 1 };
test("only a paid single-year discount is advertised as a first-year offer", () => {
  assert.deepEqual({ ...annualIntroOffer(annual, 80) }, { price: "$56.00", discountPercent: 30 });
  for (const intro of [null, { ...annual, price: 0 }, { ...annual, price: 80 }, { ...annual, cycles: 2 }, { ...annual, periodUnit: "MONTH", periodNumberOfUnits: 1 }]) assert.equal(annualIntroOffer(intro, 80), null);
  assert.equal(annualIntroOffer(annual, NaN), null);
  assert.equal(annualIntroOffer({ ...annual, price: 56.1 }, 80).discountPercent, 29);
});
test("annual offer copy discloses introductory and renewal totals in every supported language", () => {
  for (const lang of ["en", "pt", "es", "ru"]) {
    assert.match(annualIntroLabel(lang, 30), /30%/);
    const text = annualIntroTerms(lang, "$56.00", "$80.00");
    assert.ok(text.includes("$56.00") && text.includes("$80.00"));
  }
});
