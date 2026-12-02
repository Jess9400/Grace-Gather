import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const ts = createRequire(import.meta.url)("../node_modules/typescript");
const module = { exports: {} };
runInNewContext(ts.transpileModule(read("src/lib/yearly-saving.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module, exports: module.exports });
const { yearlySaving, yearlyFreeMonths, freeMonthsLabel } = module.exports;
const plans = (m, y, cm = "USD", cy = cm) => [
  { kind: "monthly", amount: m, currency: cm },
  { kind: "yearly", amount: y, currency: cy },
];

test("the yearly saving comes from the store's own prices in each country", () => {
  assert.equal(yearlySaving(plans(8, 81.6)), 15); // United States
  assert.equal(yearlySaving(plans(6, 61.2)), 15); // other countries
  assert.equal(yearlySaving(plans(17.9, 182.58, "BRL")), 15); // Brazil, in reais
  assert.equal(yearlySaving(plans(7.99, 79.99)), 16); // rounded down, never up
  assert.equal(yearlySaving(plans(8, 90)), 6);
});

test("nothing is claimed when there is no real saving or the prices cannot be compared", () => {
  assert.equal(yearlySaving(plans(8, 96)), null);
  assert.equal(yearlySaving(plans(8, 93)), null); // under 5%
  assert.equal(yearlySaving(plans(8, 81.6, "USD", "EUR")), null);
  assert.equal(yearlySaving(plans(0, 81.6)), null);
  assert.equal(yearlySaving([{ kind: "yearly", amount: 81.6, currency: "USD" }]), null);
  assert.equal(yearlySaving([]), null);
});

test("the paywall shows the saving on the yearly plan, in every language", () => {
  const paywall = read("src/components/ProPaywall.tsx");
  assert.match(paywall, /const saving = yearlySaving\(plans\);/);
  assert.match(paywall, /plan\.kind === "yearly" &&\s*saving !== null &&\s*!\(plan\.trialEligible && plan\.annualIntro\)/);
  const copy = JSON.parse(read("src/lib/membership-copy.json"));
  for (const lang of ["en", "pt", "es", "ru"]) assert.match(copy[lang].yearlySave, /\{n\}%/, lang);
  assert.match(read("src/lib/purchases.native.ts"), /amount: p\.product\.price,\s*currency: p\.product\.currencyCode,/);
});

test("whole free months are shown only when the prices really give them", () => {
  assert.equal(yearlyFreeMonths(plans(22.99, 229.99, "AED")), 2); // 10 payments, to a few cents
  assert.equal(yearlyFreeMonths(plans(7.99, 79.99)), 2);
  assert.equal(yearlyFreeMonths(plans(10, 90)), 3);
  // 15% off is 1.8 months: the percentage is shown, not "2 months free".
  assert.equal(yearlyFreeMonths(plans(8, 81.6)), null);
  assert.equal(yearlyFreeMonths(plans(8, 96)), null);
  assert.equal(yearlyFreeMonths(plans(8, 81.6, "USD", "EUR")), null);
  assert.equal(freeMonthsLabel("en", 2), "2 months free");
  assert.equal(freeMonthsLabel("en", 1), "1 month free");
  assert.equal(freeMonthsLabel("pt", 2), "2 meses grátis");
  assert.equal(freeMonthsLabel("es", 2), "2 meses gratis");
  assert.equal(freeMonthsLabel("ru", 1), "1 месяц бесплатно");
  assert.equal(freeMonthsLabel("ru", 2), "2 месяца бесплатно");
  assert.equal(freeMonthsLabel("ru", 5), "5 месяцев бесплатно");
  assert.match(read("src/components/ProPaywall.tsx"), /freeMonths !== null\s*\? freeMonthsLabel\(profile\.language, freeMonths\)\s*: c\.yearlySave/);
});
