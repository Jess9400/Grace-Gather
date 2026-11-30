import type { Trial } from "./membership-trial";
export type StorePlan = {
  id: string;
  kind: "monthly" | "yearly";
  price: string;
  // The free introductory period, whatever its length; null without one.
  trial: Trial | null;
  trialEligible: boolean;
  annualIntro?: { price: string; discountPercent: number } | null;
};
export async function storePlans(): Promise<StorePlan[]> {
  return [];
}
export async function purchasePlan(_id: string): Promise<void> {
  throw Error("purchases_unavailable");
}
export async function restorePurchases(): Promise<void> {
  throw Error("purchases_unavailable");
}
export async function managePurchases(): Promise<void> {
  throw Error("purchases_unavailable");
}
