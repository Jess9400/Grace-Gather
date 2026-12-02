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

// The same saving as whole free months ("2 months free"), when the yearly
// price is a whole number of monthly payments (to within a few cents, as in
// 22.99 and 229.99). Otherwise null, and the percentage is shown instead, so
// the label never promises more than the prices give.
export function yearlyFreeMonths(
  plans: { kind: "monthly" | "yearly"; amount: number; currency: string }[],
): number | null {
  if (yearlySaving(plans) === null) return null;
  const monthly = plans.find((p) => p.kind === "monthly")!;
  const yearly = plans.find((p) => p.kind === "yearly")!;
  const free = 12 - yearly.amount / monthly.amount;
  const whole = Math.round(free);
  return whole >= 1 && Math.abs(free - whole) <= 0.05 ? whole : null;
}
export function freeMonthsLabel(language: "en" | "pt" | "es" | "ru", months: number) {
  if (language === "pt") return months === 1 ? "1 mês grátis" : `${months} meses grátis`;
  if (language === "es") return months === 1 ? "1 mes gratis" : `${months} meses gratis`;
  if (language === "ru")
    return `${months} ${months === 1 ? "месяц" : months <= 4 ? "месяца" : "месяцев"} бесплатно`;
  return months === 1 ? "1 month free" : `${months} months free`;
}
