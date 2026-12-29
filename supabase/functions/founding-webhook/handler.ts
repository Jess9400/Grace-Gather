import { admin, env, json } from "../_shared/http.ts";
import { billing, decision, product, Stripe } from "../_shared/founding.ts";

// Keep processing completed payments and reversals while new sales are paused.
export async function handle(req: Request) {
  if (req.method !== "POST") return json({}, 405);
  const stripe = billing();
  const secret = env("FOUNDING_WEBHOOK_SECRET");
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
      secret,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return json({}, 400);
  }
  if (!event.livemode) return json({ ignored: true });
  let sessionId: string;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.expired":
      if (event.data.object.metadata?.product !== product) {
        return json({ ignored: true });
      }
      sessionId = event.data.object.id;
      break;
    case "charge.refunded":
    case "charge.dispute.created": {
      const payment = event.data.object.payment_intent;
      if (!payment) return json({ ignored: true });
      const id = typeof payment === "string" ? payment : payment.id;
      const pi = await stripe.paymentIntents.retrieve(id);
      if (pi.metadata.product !== product) return json({ ignored: true });
      const sessions = await stripe.checkout.sessions.list({
        payment_intent: id,
        limit: 1,
      });
      if (!sessions.data.length) throw Error("missing_session");
      sessionId = sessions.data[0].id;
      break;
    }
    default:
      return json({ ignored: true });
  }
  // Fetch current truth. A late completion can never reactivate a revoked order.
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["payment_intent.latest_charge"],
  });
  const { action, intent } = decision(session);
  if (event.type.startsWith("charge.") && action !== "revoked") {
    throw Error("pending_reversal");
  }
  const { error } = await admin().rpc("founding_transition", {
    p_id: session.metadata!.order,
    p_session: session.id,
    p_intent: intent,
    p_action: action,
  });
  if (error) throw Error("event_failed");
  return json({ received: true });
}
