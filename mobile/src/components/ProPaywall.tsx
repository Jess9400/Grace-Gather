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
  Alert,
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
import WeekArt from "./WeekArt";

// The church picture fades into the page through a few soft bands.
const FADE = [0.06, 0.13, 0.21, 0.3, 0.4, 0.5, 0.6, 0.7, 0.79, 0.87, 0.94, 1];
const FADE_STEP = 9;
const EVERYTHING = {
  en: "Everything in Pro",
  pt: "Tudo o que o Pro inclui",
  es: "Todo lo que incluye Pro",
  ru: "Всё, что входит в Pro",
};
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
    [action, setAction] = useState<"purchase" | "restore" | null>(null),
    [notice, setNotice] = useState(""),
    [refreshing, setRefreshing] = useState(false);
  const busy = action !== null;
  const restoring = action === "restore";
  const [purchaseHelp, setPurchaseHelp] = useState(false);
  const [problem, setProblem] = useState<PurchaseProblem | null>(null);
  const [restoreNotice, setRestoreNotice] = useState("");
  const purchasing = useRef(false);
  const [everything, setEverything] = useState(false);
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
  const recurring = plans.filter((plan): plan is StorePlan & {kind: "yearly" | "monthly"} => plan.kind !== "lifetime");
  const saving = yearlySaving(recurring);
  const freeMonths = yearlyFreeMonths(recurring);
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
    setAction(restore ? "restore" : "purchase");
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
        if (upgradeSnapshot() === reason) {
          closeUpgrade();
          if (restore) Alert.alert(c.membership, c.active);
        }
      } else if (!restore) {
        setProblem(new PurchaseProblem("purchaseVerification"));
      } else {
        setRestoreNotice(c.none);
      }
    } catch (error) {
      const issue = error instanceof PurchaseProblem ? error : new PurchaseProblem("purchaseStore");
      const cancelled = issue.kind === "purchaseCancelled";
      if (!restore) track("purchase_failed", { plan, cancelled });
      if (cancelled && restore) {
        setRestoreNotice(c.restoreCancelled);
      } else if (!cancelled) {
        // A failed restore must not allow a second purchase while Apple or
        // our membership service is still checking the first one.
        if (!purchaseBlocked || blocksAnotherPurchase(issue)) setProblem(issue);
        else setRestoreNotice(c[issue.kind]);
      }
    } finally {
      purchasing.current = false;
      setAction(null);
    }
  }
  const restoreControl = (
    <>
      {!!restoreNotice && (
        <Text style={s.purchaseNotice} accessibilityRole="alert">{restoreNotice}</Text>
      )}
      <Pressable disabled={busy} onPress={() => void purchase(true)}
        accessibilityState={{ disabled: busy, busy: restoring }}
        style={s.linkControl} accessibilityRole="button">
        <Text style={s.link}>{restoring ? c.restoring : c.restore}</Text>
      </Pressable>
    </>
  );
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
            {/* The offer opens inside the person's own church at candlelight,
                not on a blank sheet: the picture fades down into the page. */}
            <WeekArt tradition={profile.tradition} crossAt={104} style={s.art}>
              {FADE.map((opacity, i) => (
                <View key={i} pointerEvents="none"
                  style={[s.fade, { bottom: (FADE.length - 1 - i) * FADE_STEP, opacity }]} />
              ))}
            </WeekArt>
            <View style={s.brandRow}>
              <BrandMark size={28} />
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
                  {[c.devotional, c.together, c.journal, c.study, c.context, markCopy[profile.language].benefit].map((text, i) => (i < 3 || everything) && (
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
                  {!everything && (
                    <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }}
                      onPress={() => setEverything(true)} style={s.moreToggle}>
                      <Text style={s.moreText}>{EVERYTHING[profile.language]}</Text>
                      <Ionicons name="chevron-down" size={16} color={colors.goldInk} />
                    </Pressable>
                  )}
                </View>
                {view.showOffers && selected && (
                  <>
                    <View style={[s.plans, (stackedPlans || plans.length > 2) && s.plansStacked]}>
                      {plans.map((plan) => (
                        <Pressable
                          key={plan.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: chosen === plan.id }}
                          onPress={() => setChoice(plan.id)}
                          style={[s.plan, chosen === plan.id && s.selected]}
                        >
                          <Text style={s.planLabel}>
                            {plan.kind === "lifetime" ? c.lifetime : plan.kind === "monthly" ? c.monthly : c.yearly}
                          </Text>
                          <Text style={s.price}>{plan.trialEligible && plan.annualIntro ? plan.annualIntro.price : plan.price}</Text>
                          <Text style={s.muted}>
                            {plan.kind === "lifetime" ? c.oneTime : plan.kind === "monthly"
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
                      {selected.kind === "lifetime" ? c.lifetimeTerms : c.renew}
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
            {/* Said plainly, but after the offer rather than before it. */}
            {member && !paid && <Text style={s.freeChoice}>{c.freeChoice}</Text>}
            {billingEnabled && !view.paused && (
              <Text style={s.legal}>
                {c.alwaysFree} {c.keep}
              </Text>
            )}
            <View style={s.links}>
              {view.showManage && !member?.founder && (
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
                  disabled={busy} onPress={() => setPurchaseHelp((open) => !open)} style={s.recoveryToggle}>
                  <Text style={s.link}>{c.purchaseHelp}</Text>
                  <Ionicons name={purchaseHelp ? "chevron-up" : "chevron-down"} size={17} color={colors.goldInk} />
                </Pressable>
                {purchaseHelp && (
                  <>
                    <Text style={s.legal}>{c.restoreHelp}</Text>
                    {restoreControl}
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
                  {restoreControl}
                </>
              )}
              {view.showOffers && selected && !purchaseBlocked && (
                <Button
                  disabled={restoring}
                  loading={action === "purchase"}
                  onPress={() => void purchase()}
                  title={selected.kind === "lifetime" ? c.buyLifetime + " · " + selected.price : selected.trial && selected.trialEligible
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
  freeChoice: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  freeFooter: { paddingHorizontal: 26, paddingTop: 4, paddingBottom: 16 },
  purchaseNotice: { color: colors.ink, fontSize: 14, lineHeight: 20, paddingVertical: 8 },
  freeAction: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  freeLabel: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  textAction: { alignSelf: "flex-start", paddingVertical: 4 },
  // The whole screen, so the person stays inside the church.
  scrim: { flex: 1, backgroundColor: colors.paper, alignItems: "center" },
  sheet: { flex: 1, width: "100%", maxWidth: 480, backgroundColor: colors.paper, overflow: "hidden" },
  content: { paddingHorizontal: 24, paddingBottom: 18, gap: 16 },
  art: { height: 204, marginHorizontal: -24, justifyContent: "flex-end" },
  // Bands meet edge to edge; any overlap would show as a darker line.
  fade: { position: "absolute", left: 0, right: 0, height: FADE_STEP, backgroundColor: colors.paper },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: -34 },
  moreToggle: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  moreText: { color: colors.goldInk, fontSize: 14, fontWeight: "600" },
  close: {
    position: "absolute",
    top: 44,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#1B1612AA",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  eyebrow: { color: colors.goldInk, fontSize: 11, letterSpacing: 2 },
  title: { fontFamily: serif, color: colors.ink, fontSize: 30, lineHeight: 36 },
  description: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  benefits: { gap: 12 },
  benefit: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  benefitText: { color: colors.ink, fontSize: 15, lineHeight: 22, flex: 1 },
  plans: { flexDirection: "row", gap: 12 },
  plansStacked: { flexDirection: "column" },
  plan: {
    flex: 1,
    minWidth: 0,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#B7A99344",
    gap: 5,
    backgroundColor: colors.pale,
  },
  // The chosen plan glows like the thing lit in the room.
  selected: { borderColor: "#D9B974", borderWidth: 1.5, backgroundColor: "#C9A45C26" },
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
