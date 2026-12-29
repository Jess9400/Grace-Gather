import { strict as assert } from "node:assert";
import {
  decision,
  enabled,
  matchesCatalog,
  product,
  type Stripe,
} from "../functions/_shared/founding.ts";

Deno.test("closed by default and every gate independently required", () => {
  const gates: Record<string, string> = {
    FOUNDING_APPLE_CONFIRMED: "true",
    FOUNDING_CHECKOUT_ENABLED: "true",
    FOUNDING_BRL_PRICE_ID: "price_brazil",
    FOUNDING_PRICE_ID: "price_fixture",
    FOUNDING_STRIPE_KEY: "sk_live_fixture",
    FOUNDING_WEBHOOK_SECRET: "whsec_fixture",
  };
  assert.equal(enabled(() => undefined), false);
  for (const missing in gates) {
    assert.equal(enabled((k) => k === missing ? undefined : gates[k]), false);
  }
  assert.equal(
    enabled((k) => k === "FOUNDING_STRIPE_KEY" ? "sk_test_example" : gates[k]),
    false,
  );
  assert.equal(enabled((k) => gates[k]), true);
});
const catalog = {
  id: "price_fixture",
  active: true,
  livemode: true,
  type: "one_time",
  currency: "usd",
  unit_amount: 7999,
  billing_scheme: "per_unit",
  product: {
    active: true,
    livemode: true,
    metadata: { product, member_limit: "100" },
  },
};
Deno.test("catalog rejects sandbox, wrong product, recurring, inactive or variable pricing", () => {
  const matches = (patch: Record<string, unknown>) =>
    matchesCatalog(
      { ...catalog, ...patch } as unknown as Stripe.Price,
      catalog.id,
      "usd",
    );
  assert.equal(matches({}), true);
  for (
    const patch of [
      { id: "price_other" },
      { livemode: false },
      { active: false },
      { currency: "brl" },
      { unit_amount: 7998 },
      { type: "recurring" },
      { custom_unit_amount: {} },
      { transform_quantity: {} },
      { product: "prod_other" },
      { product: { ...catalog.product, active: false } },
      {
        product: {
          ...catalog.product,
          metadata: { product, member_limit: "101" },
        },
      },
      {
        product: {
          ...catalog.product,
          metadata: { product: "other", member_limit: "100" },
        },
      },
    ]
  ) assert.equal(matches(patch), false);
});
const metadata = { order: "test", product, currency: "usd" };
const charge = {
  paid: true,
  livemode: true,
  currency: "usd",
  amount_captured: 7999,
  captured: true,
  disputed: false,
  amount_refunded: 0,
};
const pi = {
  metadata,
  id: "pi_fixture",
  livemode: true,
  status: "succeeded",
  currency: "usd",
  amount_received: 7999,
  latest_charge: charge,
};
const session = {
  metadata,
  client_reference_id: "test",
  status: "complete",
  payment_status: "paid",
  mode: "payment",
  currency: "usd",
  amount_total: 7999,
  livemode: true,
  payment_intent: pi,
};
const decide = (changes: Record<string, unknown>) =>
  decision({ ...session, ...changes } as unknown as Stripe.Checkout.Session);
const brazilMeta = { ...metadata, currency: "brl" };
const brazilCharge = { ...charge, currency: "brl", amount_captured: 34990 };
const brazilIntent = {
  ...pi,
  currency: "brl",
  metadata: brazilMeta,
  amount_received: 34990,
  latest_charge: brazilCharge,
};
const brazil = {
  ...session,
  currency: "brl",
  amount_total: 34990,
  metadata: brazilMeta,
  payment_intent: brazilIntent,
};
const brazilCatalog = {
  ...catalog,
  id: "price_brazil",
  currency: "brl",
  unit_amount: 34990,
};
Deno.test("BRL requires matching catalog, session, intent and capture", () => {
  assert.equal(
    matchesCatalog(
      brazilCatalog as unknown as Stripe.Price,
      "price_brazil",
      "brl",
    ),
    true,
  );
  assert.deepEqual(decide(brazil), { action: "paid", intent: pi.id });
  for (
    const patch of [
      { amount_total: 7999 },
      { metadata },
      { payment_intent: pi },
      { currency: "eur" },
      { payment_intent: { ...brazilIntent, latest_charge: charge } },
    ]
  ) assert.throws(() => decide({ ...brazil, ...patch }));
  assert.equal(
    decide({
      ...brazil,
      payment_intent: {
        ...brazilIntent,
        latest_charge: { ...brazilCharge, amount_refunded: 34990 },
      },
    }).action,
    "revoked",
  );
});
Deno.test("check amount, mode, order identity, payment and charge", () => {
  assert.deepEqual(decide({}), { action: "paid", intent: pi.id });
  for (
    const patch of [
      { livemode: false },
      { currency: "brl" },
      { amount_total: 7998 },
      { mode: "subscription" },
      { client_reference_id: "foreign" },
      { payment_status: "unpaid" },
      { payment_intent: null },
      { payment_intent: { ...pi, amount_received: 79 } },
      { payment_intent: { ...pi, metadata: { ...metadata, order: "other" } } },
      {
        payment_intent: {
          ...pi,
          latest_charge: { ...charge, captured: false },
        },
      },
    ]
  ) assert.throws(() => decide(patch));
});
Deno.test("expired sessions release inventory, refunds and disputes revoke", () => {
  assert.equal(
    decide({
      status: "expired",
      payment_intent: null,
      payment_status: "unpaid",
    }).action,
    "expired",
  );
  for (
    const patch of [{ disputed: true }, { amount_refunded: 1 }, {
      amount_refunded: 7999,
    }]
  ) {
    assert.equal(
      decide({
        payment_intent: { ...pi, latest_charge: { ...charge, ...patch } },
      }).action,
      "revoked",
    );
  }
});

import { handle as checkout } from "../functions/founding-checkout/handler.ts";
import { handle as webhook } from "../functions/founding-webhook/handler.ts";
import { billing } from "../functions/_shared/founding.ts";

// Run with --allow-env only. All HTTP is intercepted, including the Stripe SDK.
Deno.test("checkout is closed before auth, server owns the price, signed webhook works after pause", async () => {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://test.invalid",
    SUPABASE_ANON_KEY: "test",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    REVENUECAT_SECRET_KEY: "test",
    FOUNDING_BRL_PRICE_ID: "price_brazil",
    FOUNDING_PRICE_ID: "price_fixture",
    FOUNDING_STRIPE_KEY: "sk_live_fixture",
    FOUNDING_WEBHOOK_SECRET: "whsec_fixture",
    FOUNDING_APPLE_CONFIRMED: "false",
    FOUNDING_CHECKOUT_ENABLED: "false",
  };
  const saved = new Map(Object.keys(env).map((k) => [k, Deno.env.get(k)]));
  const original = globalThis.fetch;
  const actions: string[] = [];
  const user = "11111111-1111-4111-8111-111111111111";
  let calls = 0;
  const post = (payload: string, sig = "") =>
    new Request("https://test.invalid", {
      method: "POST",
      headers: { "stripe-signature": sig, authorization: "Bearer test" },
      body: payload,
    });
  let currency = "usd";
  const start = () =>
    checkout(
      post(
        JSON.stringify({
          action: "checkout",
          currency,
          price: 1,
          user_id: "other",
        }),
      ),
    );
  try {
    for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
    globalThis.fetch = async (input, init) => {
      calls++;
      const req = new Request(input, init);
      const path = new URL(req.url).pathname;
      if (path === "/auth/v1/user") {
        return Response.json({ id: user, email_confirmed_at: "verified" });
      }
      if (path === "/v1/subscribers/" + user) {
        return Response.json({
          subscriber: {},
          request_date: new Date().toISOString(),
        });
      }
      if (path.endsWith("/sync_pro_entitlement")) return Response.json(null);
      if (path.endsWith("/founding_reserve")) {
        assert.equal((await req.json()).p_user, user);
        return Response.json({
          status: "held",
          id: "test",
          deadline: Math.floor(Date.now() / 1000) + 2100,
        });
      }
      if (path === "/v1/prices/price_brazil") {
        return Response.json(brazilCatalog);
      }
      if (path === "/v1/prices/price_fixture") return Response.json(catalog);
      if (path === "/v1/checkout/sessions") {
        const params = new URLSearchParams(await req.text());
        assert.equal(
          params.get("line_items[0][price]"),
          currency === "usd" ? "price_fixture" : "price_brazil",
        );
        assert.equal(req.headers.get("Idempotency-Key"), "founding-test");
        assert.equal(params.get("mode"), "payment");
        assert.equal(params.get("line_items[0][quantity]"), "1");
        assert.equal(params.has("line_items[0][price_data][currency]"), false);
        assert.equal(params.get("adaptive_pricing[enabled]"), "false");
        assert.equal(params.get("client_reference_id"), metadata.order);
        assert.equal(
          params.get("payment_intent_data[metadata][product]"),
          product,
        );
        return Response.json({
          ...(currency === "usd" ? session : brazil),
          status: "open",
          id: "cs_fake",
          url: "https://checkout.stripe.com/fixture",
        });
      }
      if (path === "/v1/checkout/sessions/cs_fake") {
        return Response.json({
          ...(currency === "usd" ? session : brazil),
          id: "cs_fake",
        });
      }
      if (path.endsWith("/founding_transition")) {
        const body = await req.json();
        assert.equal(body.p_id, "test");
        actions.push(body.p_action);
        return Response.json(true);
      }
      throw Error("unexpected request " + path);
    };
    assert.equal((await (await start()).json()).status, "closed");
    assert.equal(calls, 0);
    Deno.env.set("FOUNDING_APPLE_CONFIRMED", "true");
    Deno.env.set("FOUNDING_CHECKOUT_ENABLED", "true");
    assert.equal((await (await start()).json()).status, "checkout");
    assert.deepEqual(actions, ["attach"]);
    Deno.env.set("FOUNDING_CHECKOUT_ENABLED", "false");
    const payload = JSON.stringify({
      type: "checkout.session.completed",
      livemode: true,
      data: { object: { id: "cs_fake", metadata } },
    });
    assert.equal((await webhook(post(payload, "bad"))).status, 400);
    assert.deepEqual(actions, ["attach"]);
    // A correctly signed sandbox event must not query Stripe or update Pro.
    const testPayload = JSON.stringify({
      ...JSON.parse(payload),
      livemode: false,
    });
    const testSig = await billing().webhooks.generateTestHeaderStringAsync({
      payload: testPayload,
      secret: env.FOUNDING_WEBHOOK_SECRET,
    });
    const beforeTestEvent = calls;
    assert.deepEqual(await (await webhook(post(testPayload, testSig))).json(), {
      ignored: true,
    });
    assert.equal(calls, beforeTestEvent);
    assert.deepEqual(actions, ["attach"]);
    const sig = await billing().webhooks.generateTestHeaderStringAsync({
      payload,
      secret: env.FOUNDING_WEBHOOK_SECRET,
    });
    assert.equal((await webhook(post(payload, sig))).status, 200);
    assert.deepEqual(actions, ["attach", "paid"]);
    Deno.env.set("FOUNDING_CHECKOUT_ENABLED", "true");
    currency = "eur";
    assert.equal((await start()).status, 400);
    currency = "brl";
    assert.equal((await (await start()).json()).status, "checkout");
    Deno.env.set("FOUNDING_CHECKOUT_ENABLED", "false");
    assert.equal((await webhook(post(payload, sig))).status, 200);
    assert.deepEqual(actions, ["attach", "paid", "attach", "paid"]);
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of saved) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});
