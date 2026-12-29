import { refreshAdPurchases } from "./meta-events";
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  type PurchasesPackage,
} from "react-native-purchases";
import { Platform, Linking } from "react-native";
import { requireUser } from "./backend";
import { syncPurchases } from "./membership";
import type { StorePlan } from "./purchases";
import { freeTrial, annualIntroOffer } from "./membership-trial";
import { PurchaseProblem } from "./purchase-problem";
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
const lifetimeId = "gracegather_pro_lifetime";
function isLifetime(p: PurchasesPackage) {
  return Platform.OS === "ios" && p.packageType === "LIFETIME" &&
    p.product.identifier === lifetimeId && p.product.productType === "NON_CONSUMABLE";
}

// Check availability separately from subscriptions. Only the server can
// reserve a shared place, and only a verified purchase can grant access.
async function founderAvailable(owner: string, reserve: boolean) {
  const { client, user } = await requireUser();
  if (user.id !== owner) return false;
  const { data, error } = await client.functions.invoke("apple-founder", {
    body: { action: reserve ? "reserve" : "status" },
  });
  return !error && data?.status === (reserve ? "held" : "open");
}

export async function storePlans(): Promise<StorePlan[]> {
  return serialized(async () => {
    const owner = await account();
    const offer = (await Purchases.getOfferings()).current;
    const available = offer?.availablePackages ?? [];
    packages = available.filter((p) => ["MONTHLY", "ANNUAL"].includes(p.packageType) &&
      p.product.identifier !== lifetimeId);
    const lifetime = available.find(isLifetime);
    if (lifetime && await founderAvailable(owner, false).catch(() => false)) {
      packages.push(lifetime);
    }
    if (!packages.length) return [];
    // Store eligibility is optional metadata: a failed lookup must not hide
    // otherwise purchasable plans. Never promise a trial when it is unknown.
    const eligibility =
      await Purchases.checkTrialOrIntroductoryPriceEligibility(
        packages.filter((p) => !isLifetime(p)).map((p) => p.product.identifier),
      ).catch(() => ({} as Awaited<ReturnType<typeof Purchases.checkTrialOrIntroductoryPriceEligibility>>));
    return packages.map((p) => {
      if (isLifetime(p)) return {
        id: p.identifier, kind: "lifetime" as const, price: p.product.priceString,
        amount: p.product.price, currency: p.product.currencyCode,
        trial: null, trialEligible: false, annualIntro: null,
      };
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
function purchaseError(error: unknown) {
  if (error && typeof error === "object" && "userCancelled" in error && error.userCancelled === true) {
    return new PurchaseProblem("purchaseCancelled");
  }
  const code = error && typeof error === "object" && "code" in error
    ? String(error.code)
    : undefined;
  const codes = Purchases.PURCHASES_ERROR_CODE;
  const reference = code && Object.values(codes).some((value) => value === code) ? code : undefined;
  switch (reference) {
    case codes.PURCHASE_CANCELLED_ERROR:
      return new PurchaseProblem("purchaseCancelled");
    case codes.PAYMENT_PENDING_ERROR:
      return new PurchaseProblem("purchasePending", reference);
    case codes.NETWORK_ERROR:
    case codes.OFFLINE_CONNECTION_ERROR:
    case codes.STORE_PROBLEM_ERROR:
      return new PurchaseProblem("purchaseConnection", reference);
    case codes.PRODUCT_ALREADY_PURCHASED_ERROR:
    case codes.RECEIPT_ALREADY_IN_USE_ERROR:
    case codes.RECEIPT_IN_USE_BY_OTHER_SUBSCRIBER_ERROR:
    case codes.PURCHASE_BELONGS_TO_OTHER_USER:
      return new PurchaseProblem("purchaseExisting", reference);
    default:
      return new PurchaseProblem("purchaseStore", reference);
  }
}

async function verifyMembership(owner: string) {
  try {
    if ((await requireUser()).user.id !== owner) throw Error("account_changed");
    return await syncPurchases();
  } catch {
    throw new PurchaseProblem("purchaseVerification");
  }
}

export async function purchasePlan(id: string) {
  return serialized(async () => {
    const owner = await account();
    const chosen = packages.find((p) => p.identifier === id);
    if (!chosen) throw Error("purchases_unavailable");
    if (isLifetime(chosen)) {
      if (!await founderAvailable(owner, true).catch(() => false) ||
          (await requireUser()).user.id !== owner) throw new PurchaseProblem("purchaseStore");
    }
    try {
      await Purchases.purchasePackage(chosen);
      refreshAdPurchases();
    } catch (error) {
      throw purchaseError(error);
    }
    const verified = await verifyMembership(owner);
    if (isLifetime(chosen) && !verified.founder) throw new PurchaseProblem("purchaseVerification");
    return verified;
  });
}
export async function restorePurchases() {
  return serialized(async () => {
    const owner = await account();
    try {
      await Purchases.restorePurchases();
    } catch (error) {
      throw purchaseError(error);
    }
    return verifyMembership(owner);
  });
}
export async function managePurchases() {
  await account();
  const info = await Purchases.getCustomerInfo();
  if (info.managementURL) await Linking.openURL(info.managementURL);
  else if (Platform.OS === "ios")
    await Linking.openURL("https://apps.apple.com/account/subscriptions");
}
