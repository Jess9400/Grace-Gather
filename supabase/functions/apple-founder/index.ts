import { identity, json, serve } from "../_shared/http.ts";
import { syncMembership } from "../_shared/pro-membership.ts";
import { founderTester } from "../_shared/apple-founder.ts";

// Independent of the Stripe switch. Both platforms start closed.
serve(async (req) => {
  if (req.method !== "POST") return json({}, 405);
  const { user, service } = await identity(req);
  const closed = () => json({ status: "closed" });
  if (
    Deno.env.get("APPLE_FOUNDER_SYNC") !== "true" || user.is_anonymous ||
    !user.email_confirmed_at
  ) return closed();
  const sandbox = founderTester(user.id);
  if (
    !sandbox && (Deno.env.get("FOUNDING_APPLE_CONFIRMED") !== "true" ||
      Deno.env.get("FOUNDING_IOS_ENABLED") !== "true")
  ) return closed();
  const { action } = await req.json();
  if (action !== "reserve" && action !== "status") return closed();
  if (action === "reserve" && await syncMembership(service, user.id)) {
    return closed();
  }
  const result = await service.rpc("apple_founder_availability", {
    p_user: user.id,
    p_reserve: action === "reserve",
    p_sandbox: sandbox,
  });
  if (result.error || !result.data) return closed();
  return json({ status: action === "reserve" ? "held" : "open" });
});
