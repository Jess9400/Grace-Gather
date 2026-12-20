import Foundation
import StoreKit
import OSLog

// The app owns conversion updates. Keep FacebookSKAdNetworkReportEnabled
// disabled so a second writer cannot replace this schema.
@MainActor
final class AppleAttribution {
  static let shared = AppleAttribution()
  private let defaults = UserDefaults.standard
  private let logger = Logger(subsystem: "com.graceandgather.ios", category: "AppleAttribution")
  private let startKey = "gg.skan.firstOpen"
  private let valueKey = "gg.skan.value"
  private var pending: Int?
  private var updating = false
  private var sent: Int?

  private var start: Date {
    if let date = defaults.object(forKey: startKey) as? Date { return date }
    let date = Date()
    defaults.set(date, forKey: startKey)
    return date
  }

  func launch() { update(.open) }
  func register() { update(.registration) }

  func purchase(_ transaction: SubscriptionMeasurement, originalID: UInt64) {
    let key = "gg.skan.purchase.\(originalID)"
    let now = Date()
    guard now.timeIntervalSince(start) < 35 * 86400 else { return }
    switch transaction.event(since: start, previous: defaults.string(forKey: key), now: now) {
    case .trial:
      update(.trial)
      defaults.set("trial", forKey: key)
    case .paid:
      update(.paid)
      defaults.set("paid", forKey: key)
    case nil: break
    }
  }

  private func update(_ event: Conversion.Event) {
    let elapsed = Date().timeIntervalSince(start)
    guard let window = Conversion.window(elapsed) else { return }
    let key = valueKey + ".\(window)"
    let value = Conversion.add(event, to: defaults.integer(forKey: key))
    defaults.set(value, forKey: key)
    let request = window * 64 + value
    guard request != sent else { return }
    pending = request
    guard !updating else { return }
    updating = true
    Task { await drain() }
  }

  // Serialize a rapid launch, registration and checkout. Retry failures
  // on the next foreground without sending identifying data to any SDK.
  private func drain() async {
    defer { updating = false }
    while let request = pending {
      pending = nil
      guard request != sent else { continue }
      let value = request % 64
      let coarse: SKAdNetwork.CoarseConversionValue =
        value >= 2 ? .high : (value == 1 ? .medium : .low)
      do {
        try await SKAdNetwork.updatePostbackConversionValue(value, coarseValue: coarse, lockWindow: false)
        sent = request
        logger.info("Apple conversion update accepted")
      } catch {
        logger.info("Apple conversion update unavailable")
      }
    }
  }
}
