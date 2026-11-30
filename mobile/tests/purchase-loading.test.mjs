import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function checkout({ empty = false, eligibilityFails = false } = {}) {
  let eligibilityCalls = 0;
  const sdk = {
    configure() {},
    getOfferings: async () => ({ current: { availablePackages: empty ? [] : [{
      identifier: "$rc_monthly", packageType: "MONTHLY",
      product: { identifier: "gracegather_pro_monthly", priceString: "$8.00", price: 8, currencyCode: "USD", introPrice: { price: 0 } },
    }] } }),
    checkTrialOrIntroductoryPriceEligibility: async () => {
      eligibilityCalls++;
      if (eligibilityFails) throw Error("temporary_store_error");
      return { gracegather_pro_monthly: { status: 2 } };
    },
  };
  const mod = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL("../src/lib/purchases.native.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, {
    module: mod, exports: mod.exports,
    process: { env: { EXPO_PUBLIC_REVENUECAT_APPLE_KEY: "test-public-key" } },
    require(name) {
      if (name === "react-native-purchases") return { __esModule: true, default: sdk, INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 } };
      if (name === "react-native") return { Platform: { OS: "ios" } };
      if (name === "./backend") return { requireUser: async () => ({ user: { id: "A" } }) };
      if (name === "./membership") return {};
      if (name === "./membership-trial") return { freeTrial: () => ({ days: 3 }), annualIntroOffer: () => null };
      throw Error(name);
    },
  });
  return { storePlans: mod.exports.storePlans, eligibilityCalls: () => eligibilityCalls };
}

test("a failed trial eligibility request keeps purchasable prices without promising a trial", async () => {
  const { storePlans } = checkout({ eligibilityFails: true });
  const plans = await storePlans();
  assert.equal(plans.length, 1);
  assert.equal(plans[0].price, "$8.00");
  assert.equal(plans[0].trialEligible, false);
});

test("an empty store offering does not issue an unnecessary trial request", async () => {
  const client = checkout({ empty: true });
  assert.equal((await client.storePlans()).length, 0);
  assert.equal(client.eligibilityCalls(), 0);
});
