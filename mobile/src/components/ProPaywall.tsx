import { membershipPresentation } from "../lib/membership-presentation";
import { communityCopy } from "../lib/community-copy";
import allowanceCopy from "../lib/journal-allowance-copy.json";
import { journalLimitNotice } from "../lib/journal-allowance";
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
  type UpgradeReason,
} from "../lib/membership";
import {
  storePlans,
  purchasePlan,
  restorePurchases,
  managePurchases,
  type StorePlan,
} from "../lib/purchases";
import { blocksAnotherPurchase, PurchaseProblem } from "../lib/purchase-problem";
import copy from "../lib/membership-copy.json";
import markCopy from "../lib/study-marks-copy.json";
import { Button, colors, serif } from "./quiet-ui";
export default function ProPaywall() {
  const reason = useSyncExternalStore(onUpgrade, upgradeSnapshot, () => null);

  useEffect(() => {
    // The server counts daily allowances in the member's own time zone.
    const sync = () => void syncTimeZone().catch(() => {});
    sync();
    const account = subscribeMembershipAccount(() => {
      closeUpgrade();
      sync();
    });
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    return () => {
      account?.unsubscribe();
      app.remove();
    };
  }, []);

  return reason ? <UpgradeSheet key={reason} reason={reason} /> : null;
}

function UpgradeSheet({ reason }: { reason: UpgradeReason }) {
  const { width, fontScale } = useWindowDimensions();
  const stackedPlans = width < 360 || fontScale > 1.3;
  const { profile } = useApp();
  const c = copy[profile.language];
  const billingEnabled = proBillingUIEnabled();
  const [offer, setOffer] = useState<{
    member: Membership | null;
    plans: StorePlan[];
  } | null>(null);
  const [choice, setChoice] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [refreshing, setRefreshing] = useState(false);
  const [purchaseHelp, setPurchaseHelp] = useState(false);
  const [problem, setProblem] = useState<PurchaseProblem | null>(null);
  const [restoreNotice, setRestoreNotice] = useState("");
  const purchasing = useRef(false);
  const sequence = useRef(0);
  const trigger = reason;
  const trackView = useCallback(() => track("paywall_viewed", { trigger }), [trigger]);
  const load = useCallback(async () => {
    if (purchasing.current) return;
    const ticket = ++sequence.current;
    setRefreshing(true);
    let member: Membership | null = null;
    let plans: StorePlan[] = [];
    let message = "";
    try {
      member = await membershipStatus();
      if (ticket !== sequence.current) return;
      if (Platform.OS === "ios" && !member.admin && member.plan !== "pro") {
        plans = await storePlans().catch(() => []);
        if (!plans.length) message = c.plansUnavailable;
      }
    } catch {
      message = c.statusUnavailable;
    }
    if (ticket !== sequence.current) return;
    setOffer({ member, plans });
    setNotice(message);
    setRefreshing(false);
  }, [c]);

  useEffect(() => {
    if (!billingEnabled) return;
    const requests = sequence;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return load();
    });
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => {
      active = false;
      requests.current++;
      sub.remove();
    };
  }, [billingEnabled, load]);

  useEffect(() => {
    if (!blocksAnotherPurchase(problem)) return;
    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    // Apple can finish before its verified entitlement reaches our server.
    // Watch the membership record briefly without opening checkout again.
    const refresh = async () => {
      const value = await membershipStatus().catch(() => null);
      if (!active) return;
      if (value?.plan === "pro" || value?.admin) {
        if (upgradeSnapshot() === reason) closeUpgrade();
        return;
      }
      if (++attempts < 6) timer = setTimeout(() => void refresh(), 4000);
    };
    timer = setTimeout(() => void refresh(), 4000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [problem, reason]);

  // Present the complete sheet in its first frame. Refreshes keep the last
  // loaded content visible while membership and StoreKit are checked again.
  if (billingEnabled && !offer) return null;

  const member = offer?.member ?? null;
  const plans = offer?.plans ?? [];
  const selected =
    plans.find((plan) => plan.id === choice) ??
    plans.find((plan) => plan.kind === "monthly") ??
    plans[0];
  const chosen = selected?.id ?? "";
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
  const purchaseBlocked = blocksAnotherPurchase(problem);
  const journalNotice = journalLimitNotice(reason, member, profile.language);
  async function purchase(restore = false) {
    if (purchasing.current || (!restore && purchaseBlocked)) return;
    purchasing.current = true;
    setBusy(true);
    setNotice("");
    setRestoreNotice("");
    if (!purchaseBlocked) setProblem(null);
    // Only the plan's length, never a price, account or receipt.
    const plan = selected?.kind ?? "unknown";
    if (!restore) track("purchase_started", { plan });
    try {
      const value = await (restore ? restorePurchases() : purchasePlan(chosen));
      const pro = value.plan === "pro";
      track(restore ? "restore_completed" : "purchase_completed", { plan, pro });
      if (pro || value.admin) {
        if (upgradeSnapshot() === reason) closeUpgrade();
      } else if (!restore) {
        setProblem(new PurchaseProblem("purchaseVerification"));
      } else if (purchaseBlocked) {
        setRestoreNotice(c.none);
      } else {
        setNotice(c.none);
      }
    } catch (error) {
      const issue = error instanceof PurchaseProblem ? error : new PurchaseProblem("purchaseStore");
      const cancelled = issue.kind === "purchaseCancelled";
      if (!restore) track("purchase_failed", { plan, cancelled });
      if (!cancelled) {
        // A failed restore must not allow a second purchase while Apple or
        // our membership service is still checking the first one.
        if (!purchaseBlocked || blocksAnotherPurchase(issue)) setProblem(issue);
        else setRestoreNotice(c[issue.kind]);
      }
    } finally {
      purchasing.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={closeUpgrade}
      onShow={trackView}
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
            <Text style={s.title} accessibilityRole="header">
              {!billingEnabled
                ? c.membership
                : reason === "week_group_limit"
                  ? communityCopy(profile.language, "freeGroupUsed")
                  : (view.paused ? limit : reason === "membership" ? c.membership : c.title)}
            </Text>
            {billingEnabled && reason === "week_group_limit" && (
              <Text style={s.description}>{communityCopy(profile.language, "unlimitedProGroups")}</Text>
            )}
            {member && !paid && <Text style={s.freeChoice}>{c.freeChoice}</Text>}
            {view.paused && reset && (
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
            {!billingEnabled ? (
              <Text style={s.description}>{c.preparing}</Text>
            ) : view.paused ? (
              <View style={{ gap: 12 }}>
                {journalNotice && <Text style={s.description}>{journalNotice.intro}</Text>}
                {journalNotice?.canWrite && <Pressable accessibilityRole="button"
                  onPress={() => { closeUpgrade(); router.navigate("/diary"); }} style={s.textAction}>
                  <Text style={s.link}>{allowanceCopy[profile.language].newEntry}</Text>
                </Pressable>}
                <Pressable
                accessibilityRole="button"
                onPress={closeUpgrade}
                style={s.textAction}
              >
                <Text style={s.link}>{c.done}</Text>
              </Pressable>
              </View>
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
                {view.showOffers && selected && (
                  <>
                    <View style={[s.plans, stackedPlans && s.plansStacked]}>
                      {plans.map((plan) => (
                        <Pressable
                          key={plan.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: chosen === plan.id }}
                          onPress={() => setChoice(plan.id)}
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
                  disabled={refreshing || busy}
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
            {view.showRestore && !problem && (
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
              {problem && problem.kind !== "purchaseCancelled" && (
                <>
                  <Text style={s.purchaseNotice} accessibilityRole="alert">
                    {c[problem.kind]}{problem.reference ? ` (RC-${problem.reference})` : ""}
                  </Text>
                  {!!restoreNotice && (
                    <Text style={s.purchaseNotice} accessibilityRole="alert">{restoreNotice}</Text>
                  )}
                  <Pressable disabled={busy} onPress={() => void purchase(true)}
                    style={s.linkControl} accessibilityRole="button">
                    <Text style={s.link}>{c.restore}</Text>
                  </Pressable>
                </>
              )}
              {view.showOffers && selected && !purchaseBlocked && (
                <Button
                  loading={busy}
                  onPress={() => void purchase()}
                  title={selected.trial && selected.trialEligible
                    ? trialButton(profile.language, selected.trial)
                    : c.continue}
                />
              )}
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
  purchaseNotice: { color: colors.ink, fontSize: 14, lineHeight: 20, paddingVertical: 8 },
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
