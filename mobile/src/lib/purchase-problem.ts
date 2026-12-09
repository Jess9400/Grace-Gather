export type PurchaseProblemKind =
  | "purchaseCancelled"
  | "purchasePending"
  | "purchaseConnection"
  | "purchaseExisting"
  | "purchaseVerification"
  | "purchaseStore";

export class PurchaseProblem extends Error {
  constructor(
    readonly kind: PurchaseProblemKind,
    readonly reference?: string,
  ) {
    super(kind);
  }
}

export function blocksAnotherPurchase(problem: PurchaseProblem | null) {
  return problem?.kind === "purchasePending" ||
    problem?.kind === "purchaseVerification" ||
    problem?.kind === "purchaseExisting";
}
