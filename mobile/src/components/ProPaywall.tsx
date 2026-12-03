import { membershipPresentation } from "../lib/membership-presentation";
import allowanceCopy from "../lib/journal-allowance-copy.json";
import { journalLimitNotice } from "../lib/journal-allowance";
import JournalLimitNotice from "./JournalLimitNotice";
import { router } from "expo-router";
import BrandMark from "./BrandMark";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Platform,
  Modal,
  ScrollView,
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Linking,
  AppState,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../lib/state";
import { track } from "../lib/analytics";
import { trialButton, trialTerms, annualIntroLabel, annualIntroTerms } from "../lib/membership-trial";
import { freeMonthsLabel, yearlyFreeMonths, yearlySaving } from "../lib/yearly-saving";
import {
  closeUpgrade,
  onUpgrade,
  upgradeSnapshot,
  membershipStatus,
  proBillingUIEnabled,
  subscribeMembershipAccount,
  syncTimeZone,
  type Membership,
} from "../lib/membership";
import {
  storePlans,
  purchasePlan,
  restorePurchases,
  managePurchases,
  type StorePlan,
} from "../lib/purchases";
import copy from "../lib/membership-copy.json";
import markCopy from "../lib/study-marks-copy.json";
import { colors, serif } from "./quiet-ui";
export default function ProPaywall() {
  const { width, fontScale } = useWindowDimensions();
  const stackedPlans = width < 360 || fontScale > 1.3;
  const { profile } = useApp();
  const c = copy[profile.language];
  const billingEnabled = proBillingUIEnabled();
  const reason = useSyncExternalStore(onUpgrade, upgradeSnapshot, () => null);
  const [member, setMember] = useState<Membership | null>(null),
    [plans, setPlans] = useState<StorePlan[]>([]),
    [chosen, setChosen] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(false);
  const [purchaseHelp, setPurchaseHelp] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const ticket = ++sequence.current;
    setLoading(true);
    setNotice("");
    setPurchaseHelp(false);
    setMember(null);
    setPlans([]);
    if (!billingEnabled) {
      setLoading(false);
      return;
    }
    try {
      const m = await membershipStatus();
      if (ticket !== sequence.current) return;
      setMember(m);
      const p =
        Platform.OS === "ios" && !m.admin && m.plan !== "pro"
          ? await storePlans().catch(() => { throw Error("plans_unavailable"); })
          : [];
      if (ticket !== sequence.current) return;
      setPlans(p);
      setChosen(p.find((x) => x.kind === "monthly")?.id ?? p[0]?.id ?? "");
      if (Platform.OS === "ios" && !m.admin && m.plan !== "pro" && !p.length)
        setNotice(c.plansUnavailable);
    } catch (error) {
      if (ticket === sequence.current)
        setNotice(error instanceof Error && error.message === "plans_unavailable"
          ? c.plansUnavailable : c.statusUnavailable);
    } finally {
      if (ticket === sequence.current) setLoading(false);
    }
  }, [c, billingEnabled]);
  // Counted each time the sheet opens, with what opened it: a daily or
  // monthly limit, a Pro tool, or Membership in Profile (a fixed word).
  useEffect(() => {
    const trigger = reason;
    if (trigger) track("paywall_viewed", { trigger });
  }, [reason]);
  useEffect(() => {
    let active = true;
    if (reason)
      void Promise.resolve().then(() => {
        if (active) return load();
      });
    return () => {
      active = false;
    };
  }, [reason, load]);
  useEffect(() => {
    // The server counts daily allowances in the member's own time zone.
    void syncTimeZone().catch(() => {});
    const sub = subscribeMembershipAccount(() => {
      sequence.current++;
      setMember(null);
      setPlans([]);
      closeUpgrade();
      void syncTimeZone().catch(() => {});
    });
    return () => sub?.unsubscribe();
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncTimeZone().catch(() => {});
      if (state === "active" && reason) void load();
    });
    return () => sub.remove();
  }, [reason, load]);
  const selected = plans.find((p) => p.id === chosen);
  const saving = yearlySaving(plans);
  const freeMonths = yearlyFreeMonths(plans);
  const limit =
    reason === "study_monthly_limit"
      ? c.studyLimit
      : reason === "journal_entry_limit"
        ? c.entryLimit
        : reason === "journal_followup_limit"
          ? c.followupLimit
          : null;
  const reset =
    reason === "study_monthly_limit" ? member?.studyResetsAt : member?.resetsAt;
  const view = membershipPresentation(
    reason,
    member,
    Platform.OS,
    billingEnabled,
  );
  const paid = view.paid;
  const journalNotice = journalLimitNotice(reason, member, profile.language);
  async function purchase(restore = false) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    // Only the plan's length, never a price, account or receipt.
    const plan = selected?.kind ?? "unknown";
    if (!restore) track("purchase_started", { plan });
    try {
      if (restore) await restorePurchases();
      else await purchasePlan(chosen);
      const value = await membershipStatus();
      setMember(value);
      const pro = value.plan === "pro";
      track(restore ? "restore_completed" : "purchase_completed", { plan, pro });
      if (pro || value.admin) closeUpgrade();
      else setNotice(c.none);
    } catch (error) {
      const cancelled = !!(
        error &&
        typeof error === "object" &&
        "userCancelled" in error &&
        error.userCancelled
      );
      if (!restore) track("purchase_failed", { plan, cancelled });
      if (!cancelled) setNotice(c.failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      transparent
      visible={!!reason}
      animationType="fade"
      onRequestClose={closeUpgrade}
    >
      <View style={s.scrim}>
        <View style={s.sheet} accessibilityViewIsModal>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.close}
            onPress={closeUpgrade}
            style={s.close}
          >
            <Ionicons name="close" size={23} color={colors.ink} />
          </Pressable>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <BrandMark size={32} />
              <Text style={s.eyebrow}>GRACE &amp; GATHER · PRO</Text>
            </View>
            {!journalNotice && <Text style={s.title} accessibilityRole="header">
              {!billingEnabled
                ? c.membership
                : (limit ?? (reason === "membership" ? c.membership : c.title))}
            </Text>}
            {!paid && <Text style={s.freeChoice}>{c.freeChoice}</Text>}
            {billingEnabled && limit && reset && !journalNotice && (
              <Text style={s.description}>
                {(reason === "journal_entry_limit" ? allowanceCopy[profile.language].entryReset
                  : reason === "journal_followup_limit" ? allowanceCopy[profile.language].replyReset : c.reset).replace(
                  "{date}",
                  new Date(reset).toLocaleString(profile.language, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                )}
              </Text>
            )}
            {billingEnabled && limit && member && !paid && (
              <Text style={s.description}>
                {reason === "journal_entry_limit" ? allowanceCopy[profile.language].entryUpgrade
                  : reason === "journal_followup_limit" ? allowanceCopy[profile.language].replyUpgrade
                    : c.backTomorrow}
              </Text>
            )}
            {!billingEnabled ? (
              <Text style={s.description}>{c.preparing}</Text>
            ) : view.paused && journalNotice && member ? (
              <JournalLimitNotice
                reason={reason}
                member={member}
                language={profile.language}
                onClose={closeUpgrade}
                onWrite={() => { closeUpgrade(); router.navigate("/diary"); }}
                onJournal={() => { closeUpgrade(); router.navigate("/library"); }}
              />
            ) : view.paused ? (
              <Pressable
                accessibilityRole="button"
                onPress={closeUpgrade}
                style={s.textAction}
              >
                <Text style={s.link}>{c.done}</Text>
              </Pressable>
            ) : (
              <>
                <Text style={s.description}>
                  {member?.admin
                    ? c.adminStatus
                    : paid
                      ? c.active
                      : c.intro}
                </Text>
                {paid && !member?.admin && member?.expiresAt && (
                  <Text style={s.description}>
                    {c.accessUntil.replace(
                      "{date}",
                      new Date(member.expiresAt).toLocaleDateString(
                        profile.language,
                      ),
                    )}
                  </Text>
                )}
                <View style={s.benefits}>
                  {/* What people come for (a daily devotional, reading with a
                      friend), then the allowances. Only what Pro includes. */}
                  {[c.devotional, c.together, c.journal, c.study, c.context, markCopy[profile.language].benefit].map((text, i) => (
                    <View key={text} style={s.benefit}>
                      <Ionicons
                        name={
                          (
                            [
                              "sunny-outline",
                              "people-outline",
                              "book-outline",
                              "chatbubbles-outline",
                              "library-outline",
                              "document-text-outline",
                            ] as const
                          )[i]
                        }
                        size={20}
                        color={colors.goldInk}
                      />
                      <Text style={s.benefitText}>{text}</Text>
                    </View>
                  ))}
                </View>
                {loading ? (
                  <ActivityIndicator color={colors.goldInk} />
                ) : (
                  view.showOffers && (
                    <>
                      <View style={[s.plans, stackedPlans && s.plansStacked]}>
                        {plans.map((plan) => (
                          <Pressable
                            key={plan.id}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: chosen === plan.id }}
                            onPress={() => setChosen(plan.id)}
                            style={[s.plan, chosen === plan.id && s.selected]}
                          >
                            <Text style={s.planLabel}>
                              {plan.kind === "monthly" ? c.monthly : c.yearly}
                            </Text>
                            <Text style={s.price}>{plan.trialEligible && plan.annualIntro ? plan.annualIntro.price : plan.price}</Text>
                            <Text style={s.muted}>
                              {plan.kind === "monthly"
                                ? c.monthlyUnit
                                : c.yearlyUnit}
                            </Text>
                            <View style={s.planOffer}>
                            {/* The yearly saving against monthly, unless this person
                                gets the first-year offer, which has its own label. */}
                            {plan.kind === "yearly" &&
                              saving !== null &&
                              !(plan.trialEligible && plan.annualIntro) && (
                                <View style={s.saving}>
                                  <Text style={s.savingText}>
                                    {freeMonths !== null
                                      ? freeMonthsLabel(profile.language, freeMonths)
                                      : c.yearlySave.replace("{n}", String(saving))}
                                  </Text>
                                </View>
                              )}
                            {plan.trialEligible && plan.annualIntro && <Text style={s.offer}>{annualIntroLabel(profile.language, plan.annualIntro.discountPercent)}</Text>}
                            </View>
                          </Pressable>
                        ))}
                      </View>
                      {!!selected && (
                        <>
                          <Pressable
                            disabled={busy}
                            onPress={() => void purchase()}
                            style={s.cta}
                            accessibilityRole="button"
                          >
                            {busy ? (
                              <ActivityIndicator color={colors.paper} />
                            ) : (
                              <Text style={s.ctaLabel}>
                                {selected.trial && selected.trialEligible
                                  ? trialButton(profile.language, selected.trial)
                                  : c.continue}
                              </Text>
                            )}
                          </Pressable>
                          <Text style={s.legal}>
                            {selected.trial && selected.trialEligible
                              ? `${trialTerms(profile.language, selected.trial, selected.price, selected.kind === "monthly" ? c.monthlyUnit : c.yearlyUnit)} `
                              : ""}
                            {selected.trialEligible && selected.annualIntro ? `${annualIntroTerms(profile.language, selected.annualIntro.price, selected.price)} ` : ""}
                            {c.renew}
                          </Text>
                        </>
                      )}
                    </>
                  )
                )}
              </>
            )}
            {view.showWebNotice && (
              <Text style={s.description}>{c.webOnly}</Text>
            )}
            {!!notice && (
              <Text style={s.description} accessibilityRole="alert">
                {notice}
              </Text>
            )}
            {billingEnabled && !view.paused && (
              <Text style={s.legal}>
                {c.alwaysFree} {c.keep}
              </Text>
            )}
            <View style={s.links}>
              {view.showManage && (
                <Pressable
                  onPress={() =>
                    void (
                      Platform.OS === "web"
                        ? Linking.openURL(
                            "https://apps.apple.com/account/subscriptions",
                          )
                        : managePurchases()
                    ).catch(() => setNotice(c.failed))
                  }
                  style={s.linkControl}
                  accessibilityRole="button"
                >
                  <Text style={s.link}>{c.manage}</Text>
                </Pressable>
              )}
              {!!notice && (
                <Pressable
                  disabled={loading || busy}
                  onPress={() => void load()}
                  style={s.linkControl}
                  accessibilityRole="button"
                >
                  <Text style={s.link}>{c.retry}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() =>
                  void Linking.openURL("https://www.graceandgather.online/terms.html")
                }
                style={s.linkControl}
                accessibilityRole="link"
              >
                <Text style={s.link}>{c.terms}</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  void Linking.openURL("https://www.graceandgather.online/privacy.html")
                }
                style={s.linkControl}
                accessibilityRole="link"
              >
                <Text style={s.link}>{c.privacy}</Text>
              </Pressable>
            </View>
            {view.showRestore && (
              <View style={s.recovery}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: purchaseHelp }}
                  onPress={() => setPurchaseHelp((open) => !open)} style={s.recoveryToggle}>
                  <Text style={s.link}>{c.purchaseHelp}</Text>
                  <Ionicons name={purchaseHelp ? "chevron-up" : "chevron-down"} size={17} color={colors.goldInk} />
                </Pressable>
                {purchaseHelp && (
                  <>
                    <Text style={s.legal}>{c.restoreHelp}</Text>
                    <Pressable disabled={busy} onPress={() => void purchase(true)}
                      style={s.linkControl} accessibilityRole="button">
                      <Text style={s.link}>{c.restore}</Text>
                    </Pressable>
                  </>
                )}
              </View>
            )}
          </ScrollView>
          {!paid && (
            <View style={s.freeFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={closeUpgrade}
                style={s.freeAction}
              >
                <Text style={s.freeLabel}>{c.continueFree}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  scroll: { flexShrink: 1 },
  freeChoice: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  freeFooter: { paddingHorizontal: 26, paddingTop: 4, paddingBottom: 16 },
  freeAction: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  freeLabel: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  textAction: { alignSelf: "flex-start", paddingVertical: 4 },
  scrim: {
    flex: 1,
    backgroundColor: "#0009",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  sheet: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "92%",
    borderRadius: 28,
    backgroundColor: colors.paper,
    overflow: "hidden",
  },
  content: { padding: 26, paddingTop: 55, gap: 20 },
  close: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  eyebrow: { color: colors.goldInk, fontSize: 11, letterSpacing: 2 },
  title: { fontFamily: serif, color: colors.ink, fontSize: 32, lineHeight: 39 },
  description: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  benefits: { gap: 18 },
  benefit: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  benefitText: { color: colors.ink, fontSize: 15, lineHeight: 22, flex: 1 },
  plans: { flexDirection: "row", gap: 12 },
  plansStacked: { flexDirection: "column" },
  plan: {
    flex: 1,
    minWidth: 0,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#B7A99344",
    gap: 7,
    backgroundColor: colors.pale,
  },
  selected: { borderColor: colors.goldInk },
  planLabel: { color: colors.ink, fontSize: 14 },
  saving: {
    alignSelf: "flex-start",
    backgroundColor: colors.goldInk,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  savingText: { color: colors.paper, fontSize: 11.5, fontWeight: "700" },
  price: { color: colors.ink, fontSize: 22, lineHeight: 30, fontWeight: "600", fontVariant: ["tabular-nums"] },
  planOffer: { minHeight: 26, justifyContent: "flex-start", marginTop: 3 },
  offer: { color: colors.goldInk, fontSize: 12, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 12 },
  cta: {
    backgroundColor: colors.green,
    padding: 17,
    borderRadius: 16,
    alignItems: "center",
  },
  ctaLabel: { color: colors.paper, fontWeight: "600", fontSize: 16 },
  legal: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  links: { flexDirection: "row", columnGap: 24, rowGap: 4, flexWrap: "wrap", alignItems: "center" },
  linkControl: { minHeight: 44, paddingVertical: 10, justifyContent: "center", alignSelf: "flex-start" },
  recovery: { gap: 6, borderTopWidth: 1, borderColor: colors.line, paddingTop: 8 },
  recoveryToggle: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  link: {
    color: colors.goldInk,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500",
    textDecorationLine: "underline",
  },
});
