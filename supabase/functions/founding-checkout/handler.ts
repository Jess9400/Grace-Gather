import { env, identity, json } from "../_shared/http.ts";
import {
  amounts,
  billing,
  enabled,
  matchesCatalog,
  product,
  validCurrency,
} from "../_shared/founding.ts";
import { syncMembership } from "../_shared/pro-membership.ts";

const page = "https://app.graceandgather.online/founding-members";
export async function handle(req: Request) {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  // No Stripe call, reservation or account lookup before explicit approval.
  if (!enabled()) return json({ status: "closed" });
  const { action, currency = "usd" } = await req.json();
  if (action === "status") return json({ status: "open" });
  if (action !== "checkout" || !validCurrency(currency)) {
    return json({ error: "invalid_action" }, 400);
  }
  const { user, service } = await identity(req);
  if (user.is_anonymous || !user.email_confirmed_at) {
    return json({ error: "verification_required" }, 403);
  }
  // Fail closed if the store subscription cannot be refreshed.
  if (await syncMembership(service, user.id)) {
    return json({ status: "already_pro" });
  }
  // Reject invalid catalog configuration before holding one of the 100 places.
  const stripe = billing();
  const priceId = env(
    currency === "brl" ? "FOUNDING_BRL_PRICE_ID" : "FOUNDING_PRICE_ID",
  );
  const item = await stripe.prices.retrieve(priceId, { expand: ["product"] });
  if (!matchesCatalog(item, priceId, currency)) throw Error("catalog_mismatch");
  const { data: r, error } = await service.rpc("founding_reserve", {
    p_user: user.id,
  });
  if (error || !r) throw Error("reservation_failed");
  if (r.status !== "held") return json({ status: r.status });

  const metadata = { product, order: r.id, currency };
  // Stable parameters and key across double clicks and ambiguous network errors.
  if (!r.session && r.deadline - Date.now() / 1000 < 1810) {
    return json({ status: "pending" });
  }
  const session = r.session
    ? await stripe.checkout.sessions.retrieve(r.session)
    : await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      adaptive_pricing: { enabled: false },
      client_reference_id: r.id,
      metadata,
      payment_intent_data: { metadata },
      expires_at: r.deadline,
      line_items: [{ quantity: 1, price: priceId }],
      success_url: page + "?result=return",
      cancel_url: page,
    }, { idempotencyKey: "founding-" + r.id });
  if (session.status !== "open" || !session.url) {
    return json({ status: "pending" });
  }
  // A retry must never silently return a checkout for the other currency.
  if (r.session && session.currency !== currency) {
    return json({ status: "currency_locked" });
  }
  if (
    !session.livemode || session.amount_total !== amounts[currency] ||
    session.currency !== currency || session.metadata?.currency !== currency ||
    session.metadata?.product !== product ||
    session.client_reference_id !== r.id ||
    session.metadata?.order !== r.id
  ) throw Error("checkout_mismatch");
  const result = await service.rpc("founding_transition", {
    p_id: r.id,
    p_session: session.id,
    p_intent: null,
    p_action: "attach",
  });
  if (result.error || !result.data) throw Error("attachment_failed");
  return json({ status: "checkout", url: session.url });
}
