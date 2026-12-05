// Count from the last offer across the journal, so skipping a reflection or
// selecting another step cannot bring a second offer forward.
const WEEK_MS = 7 * 86400000;

export function pendingStep(entries, now = new Date(), lastOfferedAt) {
  const newestEligible = now.getTime() - WEEK_MS;
  let lastOffer = Date.parse(lastOfferedAt ?? "");
  if (!Number.isFinite(lastOffer)) lastOffer = -Infinity;

  for (const entry of entries) {
    const checked = Date.parse(entry.step?.checkedAt ?? "");
    if (Number.isFinite(checked) && checked > lastOffer) lastOffer = checked;
  }
  if (lastOffer > newestEligible) return null;

  let pending = null;
  let latestChoice = lastOffer;
  for (const entry of entries) {
    const step = entry.step;
    if (!step || step.status || step.checkedAt || entry.sessionOnly || entry.deletedAt)
      continue;
    const chosen = Date.parse(step.chosenAt);
    if (!Number.isFinite(chosen) || chosen > newestEligible || chosen <= latestChoice)
      continue;
    pending = { entry, step };
    latestChoice = chosen;
  }
  return pending;
}
