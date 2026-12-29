import type { Trial } from "./membership-trial";
import type { Membership } from "./membership";
export type StorePlan = {
  id: string;
  kind: "monthly" | "yearly" | "lifetime";
  price: string;
  // The same price as a number, and its currency, to work out the saving.
  amount: number;
  currency: string;
  // The free introductory period, whatever its length; null without one.
  trial: Trial | null;
  trialEligible: boolean;
  annualIntro?: { price: string; discountPercent: number } | null;
};
export async function storePlans(): Promise<StorePlan[]> {
  return [];
}
export async function purchasePlan(_id: string): Promise<Membership> {
  throw Error("purchases_unavailable");
}
export async function restorePurchases(): Promise<Membership> {
  throw Error("purchases_unavailable");
}
export async function managePurchases(): Promise<void> {
  throw Error("purchases_unavailable");
}
