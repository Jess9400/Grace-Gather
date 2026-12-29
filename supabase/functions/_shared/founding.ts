// deno-lint-ignore no-import-prefix -- Pin npm dependencies per Supabase Edge entrypoint, like http.ts.
import Stripe from "npm:stripe@18.5.0";
import { env } from "./http.ts";
export { Stripe };
export const product = "gg_founder_7999_v1";
export const price = 7999;
export function enabled(get = (key: string) => Deno.env.get(key)) {
  return get("FOUNDING_APPLE_CONFIRMED") === "true" &&
    get("FOUNDING_CHECKOUT_ENABLED") === "true" &&
    get("FOUNDING_STRIPE_KEY")?.startsWith("sk_live_") === true &&
    get("FOUNDING_WEBHOOK_SECRET")?.startsWith("whsec_") === true;
}
export function billing() {
  return new Stripe(env("FOUNDING_STRIPE_KEY"), {
    httpClient: Stripe.createFetchHttpClient(),
  });
}
export function decision(s: Stripe.Checkout.Session) {
  if (
    s.metadata?.product !== product || !s.livemode || s.mode !== "payment" ||
    s.currency !== "usd" || s.amount_total !== price || !s.metadata.order ||
    s.client_reference_id !== s.metadata.order
  ) throw Error("invalid_session");
  if (s.status === "expired") return { action: "expired", intent: null };
  const pi = s.payment_intent;
  if (
    s.status !== "complete" || s.payment_status !== "paid" || !pi ||
    typeof pi === "string" ||
    pi.status !== "succeeded" || pi.amount_received !== price ||
    pi.currency !== "usd" ||
    pi.metadata.order !== s.metadata.order || pi.metadata.product !== product ||
    !pi.livemode
  ) {
    throw Error("invalid_payment");
  }
  const charge = pi.latest_charge;
  if (
    !charge || typeof charge === "string" || !charge.paid || !charge.captured
  ) throw Error("invalid_charge");
  return {
    action: charge.amount_refunded > 0 || charge.disputed ? "revoked" : "paid",
    intent: pi.id,
  };
}
