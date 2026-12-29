const sku = "gracegather_pro_lifetime";
export function founderTester(user: string) {
  return (Deno.env.get("APPLE_FOUNDER_TEST_USERS") ?? "").split(",").some(
    (id) => id.trim() === user && !!user,
  );
}
// Use a dedicated entitlement so a monthly subscription can never look permanent.
// The caller supplies only RevenueCat's server response. Missing entitlement on
// a complete snapshot revokes prior access, never a malformed response.
export function appleFounder(subscriber: Record<string, any>, tester: boolean) {
  if (
    !subscriber || !subscriber.entitlements || !subscriber.non_subscriptions
  ) throw Error("incomplete_snapshot");
  const item = subscriber.entitlements.grace_gather_founder;
  if (!item) return null;
  if (item.product_identifier !== sku || item.expires_date !== null) {
    throw Error("invalid_founder_product");
  }
  const records = subscriber.non_subscriptions[sku];
  if (!Array.isArray(records)) throw Error("missing_founder_purchase");
  const purchase = records.find((p) =>
    p.store === "app_store" && typeof p.is_sandbox === "boolean" &&
    p.purchase_date === item.purchase_date &&
    Number.isFinite(Date.parse(p.purchase_date)) &&
    typeof p.id === "string" && p.id.length > 0 && !p.refunded_at
  );
  if (!purchase || (purchase.is_sandbox && !tester)) return null;
  return { transaction: purchase.id, sandbox: purchase.is_sandbox };
}
