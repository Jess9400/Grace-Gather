import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  type PurchasesPackage,
} from "react-native-purchases";
import { Platform, Linking } from "react-native";
import { requireUser } from "./backend";
import { syncPurchases } from "./membership";
import type { StorePlan } from "./purchases";
import { freeTrial, annualIntroOffer } from "./membership-trial";
let configured = false;
let packages: PurchasesPackage[] = [];
let queue: Promise<unknown> = Promise.resolve();
async function account() {
  const { user } = await requireUser();
  const key =
    Platform.OS === "ios"
      ? process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY
      : process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY;
  if (!key) throw Error("purchases_unavailable");
  if (!configured) {
    Purchases.configure({ apiKey: key, appUserID: user.id });
    configured = true;
  } else if ((await Purchases.getAppUserID()) !== user.id)
    await Purchases.logIn(user.id);
  return user.id;
}
function serialized<T>(action: () => Promise<T>): Promise<T> {
  const pending = queue.then(action, action);
  queue = pending.catch(() => {});
  return pending;
}
export async function storePlans(): Promise<StorePlan[]> {
  return serialized(async () => {
    await account();
    const offer = (await Purchases.getOfferings()).current;
    packages = (offer?.availablePackages ?? []).filter((p) =>
      ["MONTHLY", "ANNUAL"].includes(p.packageType),
    );
    if (!packages.length) return [];
    // Store eligibility is optional metadata: a failed lookup must not hide
    // otherwise purchasable plans. Never promise a trial when it is unknown.
    const eligibility =
      await Purchases.checkTrialOrIntroductoryPriceEligibility(
        packages.map((p) => p.product.identifier),
      ).catch(() => ({} as Awaited<ReturnType<typeof Purchases.checkTrialOrIntroductoryPriceEligibility>>));
    return packages.map((p) => {
      const intro = p.product.introPrice;
      return {
        id: p.identifier,
        kind:
          p.packageType === "ANNUAL"
            ? ("yearly" as const)
            : ("monthly" as const),
        price: p.product.priceString,
        amount: p.product.price,
        currency: p.product.currencyCode,
        // Any free trial the store offers: days, weeks or months.
        trial: freeTrial(intro),
        annualIntro: p.packageType === "ANNUAL" ? annualIntroOffer(intro, p.product.price) : null,
        trialEligible:
          eligibility[p.product.identifier]?.status ===
          INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE,
      };
    });
  });
}
export async function purchasePlan(id: string) {
  return serialized(async () => {
    const owner = await account();
    const chosen = packages.find((p) => p.identifier === id);
    if (!chosen) throw Error("purchases_unavailable");
    await Purchases.purchasePackage(chosen);
    if ((await requireUser()).user.id !== owner) throw Error("account_changed");
    await syncPurchases();
  });
}
export async function restorePurchases() {
  return serialized(async () => {
    const owner = await account();
    await Purchases.restorePurchases();
    if ((await requireUser()).user.id !== owner) throw Error("account_changed");
    await syncPurchases();
  });
}
export async function managePurchases() {
  await account();
  const info = await Purchases.getCustomerInfo();
  if (info.managementURL) await Linking.openURL(info.managementURL);
  else if (Platform.OS === "ios")
    await Linking.openURL("https://apps.apple.com/account/subscriptions");
}
