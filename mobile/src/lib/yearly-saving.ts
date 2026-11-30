// How much the yearly plan saves against twelve months of the monthly plan,
// worked out from the store's own prices for this person's country, so it is
// right in every region. Rounded down so it never claims more than it saves.
// Nothing is shown unless both plans are in the same currency and the saving
// is at least 5%.
export function yearlySaving(
  plans: { kind: "monthly" | "yearly"; amount: number; currency: string }[],
): number | null {
  const monthly = plans.find((p) => p.kind === "monthly");
  const yearly = plans.find((p) => p.kind === "yearly");
  if (!monthly || !yearly || monthly.currency !== yearly.currency) return null;
  if (!(monthly.amount > 0) || !(yearly.amount > 0)) return null;
  const percent = Math.floor((1 - yearly.amount / (monthly.amount * 12)) * 100 + 1e-9);
  return percent >= 5 ? percent : null;
}
