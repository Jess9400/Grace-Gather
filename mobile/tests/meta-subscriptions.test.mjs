import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const policy = readFileSync(new URL("../modules/meta-events/ios/SubscriptionMeasurement.swift", import.meta.url), "utf8");

test("StoreKit production conversions and exclusions", {skip: process.platform !== "darwin"}, () => {
  const result = spawnSync("swift", ["-"], {
    encoding: "utf8",
    input: policy + `
let now = Date()
let consent = now.addingTimeInterval(-3600)
func decide(_ previous: String? = nil, initial: Bool = true, intro: Bool = false,
            amount: Decimal? = 12.90, currency: String? = "BRL",
            production: Bool = true, purchased: Bool = true, revoked: Bool = false,
            upgraded: Bool = false, active: Bool = true, since: Date? = consent,
            product: String = "gracegather_pro_monthly") -> SubscriptionMeasurement.Event? {
  SubscriptionMeasurement(
    production: production, purchased: purchased, product: product, revoked: revoked,
    upgraded: upgraded, expires: now.addingTimeInterval(active ? 30 : -30),
    originalPurchase: now, initial: initial, introductory: intro, price: amount,
    currency: currency
  ).event(since: since, previous: previous, now: now)
}
let paid = SubscriptionMeasurement.Event.paid(amount: 12.90, currency: "BRL")
precondition(decide() == paid)
precondition(decide(intro: true, amount: 0, product: "gracegather_pro_yearly") == .trial)
precondition(decide("trial", intro: true, amount: 0) == nil)
precondition(decide("trial") == nil)
precondition(decide("trial", initial: false) == paid)
precondition(decide("paid", initial: false) == nil)
precondition(decide("paid") == nil)
precondition(decide(initial: false) == nil)
precondition(decide(production: false) == nil)
precondition(decide(intro: true, amount: 0, production: false) == nil)
precondition(decide(purchased: false) == nil)
precondition(decide(revoked: true) == nil)
precondition(decide(upgraded: true) == nil)
precondition(decide(active: false) == nil)
precondition(decide(since: nil) == nil)
precondition(decide(since: now.addingTimeInterval(1)) == nil)
precondition(decide(amount: nil) == nil)
precondition(decide(amount: 0) == nil)
precondition(decide(currency: nil) == nil)
precondition(decide(product: "other") == nil)
`,
  });
  assert.equal(result.status, 0, result.stderr);
});
