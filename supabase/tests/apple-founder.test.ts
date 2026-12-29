import { strict as assert } from "node:assert";
import { appleFounder } from "../functions/_shared/apple-founder.ts";
const product_identifier = "gracegather_pro_lifetime";
const purchase_date = "2027-01-01T16:00:00Z";
const entry = { product_identifier, purchase_date, expires_date: null };
const snapshot = (patch = {}, entitlement = entry) => ({
  entitlements: { grace_gather_founder: entitlement },
  non_subscriptions: {
    [product_identifier]: [{
      id: "transaction",
      store: "app_store",
      is_sandbox: false,
      purchase_date,
      ...patch,
    }],
  },
});
Deno.test("lifetime requires matching verified non-subscription and dedicated entitlement", () => {
  assert.deepEqual(appleFounder(snapshot(), false), {
    transaction: "transaction",
    sandbox: false,
  });
  for (
    const patch of [
      { store: "play_store" },
      { refunded_at: purchase_date },
      { is_sandbox: true },
      { purchase_date: "other" },
      { id: "" },
    ]
  ) {
    assert.equal(appleFounder(snapshot(patch), false), null);
  }
  assert.equal(
    appleFounder(snapshot({ is_sandbox: true }), true)?.sandbox,
    true,
  );
  assert.throws(() =>
    appleFounder(snapshot({}, { ...entry, product_identifier: "other" }), false)
  );
  assert.throws(() => appleFounder({}, false));
  assert.equal(appleFounder({ ...snapshot(), entitlements: {} }, false), null);
});
