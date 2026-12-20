import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function loadModule(file, context = {}) {
  const mod = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, { module: mod, exports: mod.exports, ...context });
  return mod.exports;
}

const purchaseProblems = loadModule("../src/lib/purchase-problem.ts");
const { blocksAnotherPurchase } = purchaseProblems;

function checkout({ empty = false, eligibilityFails = false, storeError, syncError, plan = "pro" } = {}) {
  let eligibilityCalls = 0;
  let purchaseCalls = 0;
  let syncCalls = 0;
  const sdk = {
    PURCHASES_ERROR_CODE: {
      PURCHASE_CANCELLED_ERROR: "1",
      STORE_PROBLEM_ERROR: "2",
      PRODUCT_ALREADY_PURCHASED_ERROR: "6",
      RECEIPT_ALREADY_IN_USE_ERROR: "7",
      NETWORK_ERROR: "10",
      RECEIPT_IN_USE_BY_OTHER_SUBSCRIBER_ERROR: "13",
      PAYMENT_PENDING_ERROR: "20",
      OFFLINE_CONNECTION_ERROR: "35",
      PURCHASE_BELONGS_TO_OTHER_USER: "40",
    },
    configure() {},
    getAppUserID: async () => "A",
    restorePurchases: async () => { if (storeError) throw storeError; },
    purchasePackage: async () => {
      purchaseCalls++;
      if (storeError) throw storeError;
    },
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
  const purchases = loadModule("../src/lib/purchases.native.ts", {
    process: { env: { EXPO_PUBLIC_REVENUECAT_APPLE_KEY: "test-public-key" } },
    require(name) {
      if (name === "./meta-events") return { refreshAdPurchases() {} };
      if (name === "react-native-purchases") return { __esModule: true, default: sdk, INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 } };
      if (name === "react-native") return { Platform: { OS: "ios" } };
      if (name === "./backend") return { requireUser: async () => ({ user: { id: "A" } }) };
      if (name === "./membership") return {
        syncPurchases: async () => {
          syncCalls++;
          if (syncError) throw syncError;
          return { plan };
        },
      };
      if (name === "./membership-trial") return { freeTrial: () => ({ days: 3 }), annualIntroOffer: () => null };
      if (name === "./purchase-problem") return purchaseProblems;
      throw Error(name);
    },
  });
  return { ...purchases, eligibilityCalls: () => eligibilityCalls,
    purchaseCalls: () => purchaseCalls, syncCalls: () => syncCalls };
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

test("store errors identify a connection failure or pending payment without syncing an unconfirmed purchase", async () => {
  for (const [code, kind, blocked] of [
    ["2", "purchaseConnection", false],
    ["20", "purchasePending", true],
    ["7", "purchaseExisting", true],
  ]) {
    const client = checkout({ storeError: { code, message: "private error details" } });
    await client.storePlans();
    await assert.rejects(client.purchasePlan("$rc_monthly"), error =>
      error.kind === kind && error.reference === code &&
      blocksAnotherPurchase(error) === blocked && error.message === kind);
    assert.equal(client.syncCalls(), 0);
  }
});

test("successful checkout returns the verified membership and a later sync failure prevents a second purchase prompt", async () => {
  const success = checkout();
  await success.storePlans();
  assert.equal((await success.purchasePlan("$rc_monthly")).plan, "pro");
  assert.equal(success.syncCalls(), 1);

  const failedSync = checkout({ syncError: Error("backend_unavailable") });
  await failedSync.storePlans();
  await assert.rejects(failedSync.purchasePlan("$rc_monthly"), error =>
    error.kind === "purchaseVerification" && blocksAnotherPurchase(error));
  assert.equal(failedSync.purchaseCalls(), 1);
  assert.equal(failedSync.syncCalls(), 1);
});

test("restore uses only verified access and never opens checkout", async () => {
  for (const plan of ["free", "pro"]) {
    const client = checkout({ plan });
    assert.equal((await client.restorePurchases()).plan, plan);
    assert.equal(client.syncCalls(), 1);
    assert.equal(client.purchaseCalls(), 0);
  }
  const failed = checkout({ syncError: Error("unavailable") });
  await assert.rejects(failed.restorePurchases(), { kind: "purchaseVerification" });
  assert.equal(failed.purchaseCalls(), 0);
  const cancelled = checkout({ storeError: { userCancelled: true } });
  await assert.rejects(cancelled.restorePurchases(), { kind: "purchaseCancelled" });
  assert.equal(cancelled.syncCalls(), 0);
});
