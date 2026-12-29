// deno-lint-ignore no-import-prefix -- Pin npm dependencies per Supabase Edge entrypoint, like http.ts.
import Stripe from "npm:stripe@18.5.0";
import { env } from "./http.ts";
export { Stripe };
export const product = "gg_founder_7999_v1";
export const amounts = { usd: 7999, brl: 34990 } as const;
export type Currency = keyof typeof amounts;
export function validCurrency(value: unknown): value is Currency {
  return value === "usd" || value === "brl";
}
export function enabled(get = (key: string) => Deno.env.get(key)) {
  return get("FOUNDING_APPLE_CONFIRMED") === "true" &&
    get("FOUNDING_CHECKOUT_ENABLED") === "true" &&
    /^price_[A-Za-z0-9]+$/.test(get("FOUNDING_PRICE_ID") ?? "") &&
    /^price_[A-Za-z0-9]+$/.test(get("FOUNDING_BRL_PRICE_ID") ?? "") &&
    get("FOUNDING_BRL_PRICE_ID") !== get("FOUNDING_PRICE_ID") &&
    /^(sk|rk)_live_/.test(get("FOUNDING_STRIPE_KEY") ?? "") &&
    get("FOUNDING_WEBHOOK_SECRET")?.startsWith("whsec_") === true;
}
export function billing() {
  return new Stripe(env("FOUNDING_STRIPE_KEY"), {
    httpClient: Stripe.createFetchHttpClient(),
  });
}
export function matchesCatalog(
  item: Stripe.Price,
  id: string,
  currency: Currency,
) {
  const p = item.product;
  return item.id === id && item.active && item.livemode &&
    item.type === "one_time" && item.currency === currency &&
    item.unit_amount === amounts[currency] &&
    item.billing_scheme === "per_unit" &&
    !item.custom_unit_amount && !item.transform_quantity &&
    typeof p === "object" && p !== null && !p.deleted &&
    p.active && p.livemode && p.metadata.product === product &&
    p.metadata.member_limit === "100";
}
export function decision(s: Stripe.Checkout.Session) {
  if (
    s.metadata?.product !== product || !s.livemode || s.mode !== "payment" ||
    !validCurrency(s.currency) || s.amount_total !== amounts[s.currency] ||
    s.metadata?.currency !== s.currency || !s.metadata.order ||
    s.client_reference_id !== s.metadata.order
  ) throw Error("invalid_session");
  if (s.status === "expired") return { action: "expired", intent: null };
  const pi = s.payment_intent;
  if (
    s.status !== "complete" || s.payment_status !== "paid" || !pi ||
    typeof pi === "string" ||
    pi.status !== "succeeded" || pi.amount_received !== amounts[s.currency] ||
    pi.currency !== s.currency || pi.metadata.currency !== s.currency ||
    pi.metadata.order !== s.metadata.order || pi.metadata.product !== product ||
    !pi.livemode
  ) {
    throw Error("invalid_payment");
  }
  const charge = pi.latest_charge;
  if (
    !charge || typeof charge === "string" || !charge.paid || !charge.captured ||
    charge.currency !== s.currency ||
    charge.amount_captured !== amounts[s.currency] || !charge.livemode
  ) throw Error("invalid_charge");
  return {
    action: charge.amount_refunded > 0 || charge.disputed ? "revoked" : "paid",
    intent: pi.id,
  };
}
