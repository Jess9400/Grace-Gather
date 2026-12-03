import type { Language } from "./content";
import type { Membership, UpgradeReason } from "./membership";
import copy from "./journal-allowance-copy.json";

export function journalEntryBlocked(member: Membership | null) {
  return !!member?.enforced && !member.admin && member.entries <= 0;
}

// Hermes does not implement Intl.PluralRules. These integer counters need only
// singular/plural in en/pt/es, and Russian's one/few/many forms. Keep this pure
// so rendering a saved journal or opening Membership cannot throw on iPhone.
function countForm(count: number, language: Language) {
  if (language !== "ru") return count === 1 ? "one" : "many";
  const last = count % 10,
    lastTwo = count % 100;
  if (last === 1 && lastTwo !== 11) return "one";
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return "few";
  return "many";
}

export function journalAllowance(
  member: Membership | null,
  language: Language,
) {
  if (
    !member?.enforced ||
    member.admin ||
    !Number.isFinite(member.entries) ||
    !Number.isFinite(member.followups)
  )
    return null;
  const c = copy[language];
  const entries = Math.max(0, member.entries);
  const followups = Math.max(0, member.followups);
  const entryPlural = countForm(entries, language);
  const replyPlural = countForm(followups, language);
  const entryLabel =
    entryPlural === "one"
      ? c.entryOne
      : entryPlural === "few"
        ? c.entryFew
        : c.entryMany;
  const replyLabel =
    replyPlural === "one"
      ? c.replyOne
      : replyPlural === "few"
        ? c.replyFew
        : c.replyMany;
  return {
    entries,
    followups,
    entryLabel,
    replyLabel,
    summary: `${c.today}: ${entries} ${entryLabel} · ${followups} ${replyLabel}`,
  };
}

/** Entries and follow-ups are independent daily pools; neither implies per-entry replies. */
export function journalLimitNotice(
  reason: UpgradeReason | null,
  member: Membership | null,
  language: Language,
) {
  // Membership/management and monthly study limits do not need journal copy.
  if (
    member?.plan !== "pro" ||
    (reason !== "journal_entry_limit" && reason !== "journal_followup_limit")
  )
    return null;
  const usage = journalAllowance(member, language);
  if (!usage) return null;
  const c = copy[language];
  const exhausted = usage.entries === 0 && usage.followups === 0;
  return {
    ...usage,
    exhausted,
    title: exhausted
      ? c.doneTitle
      : usage.entries > 1
        ? c.twoTitle
        : usage.entries === 1
          ? c.oneTitle
          : c.entryTitle,
    intro: exhausted
      ? c.doneIntro
      : reason === "journal_followup_limit"
        ? c.followupIntro
        : c.entryIntro,
    reset: exhausted
      ? c.allReset
      : reason === "journal_followup_limit"
        ? c.replyReset
        : c.entryReset,
    canWrite: usage.entries > 0,
  };
}

/** HH:MM until the server's reset, rounded up so zero means available now. */
export function journalResetDelay(resetsAt: string, now: number) {
  const reset = Date.parse(resetsAt);
  if (!Number.isFinite(reset)) return null;
  const minutes = Math.max(0, Math.ceil((reset - now) / 60000));
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
