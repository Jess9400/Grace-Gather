import Foundation

// Only verified StoreKit transactions enter this decision. The caller serializes
// reads and writes on the main actor, keyed by the original transaction ID.
struct SubscriptionMeasurement {
  enum Event: Equatable {
    case trial
    case paid(amount: Decimal, currency: String)
  }

  let production: Bool
  let purchased: Bool
  let product: String
  let revoked: Bool
  let upgraded: Bool
  let expires: Date?
  let originalPurchase: Date
  let initial: Bool
  let introductory: Bool
  let price: Decimal?
  let currency: String?

  func event(since consent: Date?, previous: String?, now: Date) -> Event? {
    guard production, purchased, !revoked, !upgraded,
          ["gracegather_pro_monthly", "gracegather_pro_yearly"].contains(product),
          let expires, expires > now, let consent, originalPurchase >= consent,
          let price, price >= 0 else { return nil }
    if price == 0 {
      return initial && introductory && previous == nil ? .trial : nil
    }
    // A trial can convert only on a different, paid transaction.
    guard (initial && previous == nil) || (!initial && previous == "trial"),
          let currency, currency.count == 3 else { return nil }
    return .paid(amount: price, currency: currency)
  }
}
