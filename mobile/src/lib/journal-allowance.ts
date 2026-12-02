import type { Language } from "./content";
import type { Membership, UpgradeReason } from "./membership";
import copy from "./journal-allowance-copy.json";

export function journalAllowance(member: Membership | null, language: Language) {
  if (!member?.enforced || member.admin ||
      !Number.isFinite(member.entries) || !Number.isFinite(member.followups)) return null;
  const c = copy[language];
  const entries = Math.max(0, member.entries);
  const followups = Math.max(0, member.followups);
  const entryPlural = new Intl.PluralRules(language).select(entries);
  const replyPlural = new Intl.PluralRules(language).select(followups);
  const entryLabel = entryPlural === "one" ? c.entryOne : entryPlural === "few" ? c.entryFew : c.entryMany;
  const replyLabel = replyPlural === "one" ? c.replyOne : replyPlural === "few" ? c.replyFew : c.replyMany;
  return {
    entries,
    followups,
    entryLabel,
    replyLabel,
    summary: `${c.today}: ${entries} ${entryLabel} · ${followups} ${replyLabel}`,
  };
}

/** Entries and follow-ups are independent daily pools; neither implies per-entry replies. */
export function journalLimitNotice(reason: UpgradeReason | null, member: Membership | null, language: Language) {
  const usage = journalAllowance(member, language);
  if (member?.plan !== "pro" || !usage ||
      !["journal_entry_limit", "journal_followup_limit"].includes(reason ?? "")) return null;
  const c = copy[language];
  const exhausted = usage.entries === 0 && usage.followups === 0;
  return {
    ...usage,
    exhausted,
    title: exhausted ? c.doneTitle : usage.entries > 1 ? c.twoTitle : usage.entries === 1 ? c.oneTitle : c.entryTitle,
    intro: exhausted ? c.doneIntro : reason === "journal_followup_limit" ? c.followupIntro : c.entryIntro,
    reset: exhausted ? c.allReset : reason === "journal_followup_limit" ? c.replyReset : c.entryReset,
    canWrite: usage.entries > 0,
  };
}
