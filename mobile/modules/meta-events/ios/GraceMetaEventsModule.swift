import AppTrackingTransparency
import ExpoModulesCore
import FBSDKCoreKit
import StoreKit
import UIKit
import OSLog

// Only these fixed events cross the boundary. No general event or parameter API.
public class GraceMetaEventsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraceMetaEvents")
    Constant("configured") { Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") != nil }
    AsyncFunction("appleLaunch") {
      MainActor.assumeIsolated { Measurement.shared.startApple() }
    }.runOnQueue(.main)
    AsyncFunction("appleRegistration") {
      MainActor.assumeIsolated { AppleAttribution.shared.register() }
    }.runOnQueue(.main)
    AsyncFunction("googleSharing") { (enabled: Bool) in
      MainActor.assumeIsolated { GoogleMeasurement.shared.setUsageSharing(enabled) }
    }.runOnQueue(.main)
    AsyncFunction("activate") {
      MainActor.assumeIsolated { Measurement.shared.activate() }
    }.runOnQueue(.main)
    AsyncFunction("registered") {
      MainActor.assumeIsolated { Measurement.shared.registered() }
    }.runOnQueue(.main)
    AsyncFunction("refreshPurchases") {
      Task { @MainActor in await Measurement.shared.refresh() }
    }.runOnQueue(.main)
  }
}

@MainActor
final class Measurement {
  static let shared = Measurement()
  private let logger = Logger(subsystem: "com.graceandgather.ios", category: "AdMeasurement")
  private let defaults = UserDefaults.standard
  private let consentKey = "gg.meta.authorizedSince"
  private var observing: Task<Void, Never>?
  private var authorized: Bool {
    ATTrackingManager.trackingAuthorizationStatus == .authorized &&
      Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") != nil
  }

  private var metaActive = false

  func startApple() {
    TikTokMeasurement.shared.firstOpen()
    AppleAttribution.shared.launch()
    if observing == nil {
      observing = Task {
        for await result in StoreKit.Transaction.updates { record(result) }
      }
    }
    Task { await refresh() }
  }

  func activate() {
    TikTokMeasurement.shared.activate()
    guard authorized else {
      if metaActive {
        Settings.shared.isAdvertiserIDCollectionEnabled = false
        if #unavailable(iOS 17) { Settings.shared.isAdvertiserTrackingEnabled = false }
        metaActive = false
      }
      defaults.removeObject(forKey: consentKey)
      return
    }
    if defaults.object(forKey: consentKey) == nil {
      defaults.set(Date(), forKey: consentKey)
    }
    if !metaActive {
      ApplicationDelegate.shared.initializeSDK()
      Settings.shared.isAutoLogAppEventsEnabled = false
      Settings.shared.isAdvertiserIDCollectionEnabled = true
      // On iOS 17+ Meta reads the ATT state directly.
      if #unavailable(iOS 17) { Settings.shared.isAdvertiserTrackingEnabled = true }
      metaActive = true
    }
    // The SDK owns install deduplication, retries and session boundaries.
    // A documents directory timestamp cannot identify a new installation.
    AppEvents.shared.activateApp()
    logger.info("Requested SDK activation")
    Task { await refresh() }
  }

  func registered() -> Bool {
    guard authorized, metaActive else { return false }
    GoogleMeasurement.shared.registered()
    TikTokMeasurement.shared.registered()
    AppEvents.shared.logEvent(.completedRegistration)
    AppEvents.shared.flush()
    logger.info("Queued registration and requested flush")
    return true
  }

  func refresh() async {
    for await result in StoreKit.Transaction.currentEntitlements {
      record(result)
    }
  }

  // StoreKit delivers an immediate checkout to the purchaser, and delayed
  // approvals or trial conversions through updates or on the next foreground.
  private func record(_ result: VerificationResult<StoreKit.Transaction>) {
    guard case .verified(let tx) = result else { return }
    let key = "gg.meta.subscription.\(tx.originalID)"
    let subscription = SubscriptionMeasurement(
      production: tx.environment == .production, purchased: tx.ownershipType == .purchased,
      product: tx.productID, revoked: tx.revocationDate != nil, upgraded: tx.isUpgraded,
      expires: tx.expirationDate, originalPurchase: tx.originalPurchaseDate,
      initial: tx.id == tx.originalID, introductory: tx.offerType == .introductory,
      price: tx.price, currency: tx.currency?.identifier
    )
    AppleAttribution.shared.purchase(subscription, originalID: tx.originalID)
    TikTokMeasurement.shared.purchase(subscription, originalID: tx.originalID)
    GoogleMeasurement.shared.purchase(subscription, originalID: tx.originalID)
    guard authorized, metaActive else { return }
    let event = subscription.event(
      since: defaults.object(forKey: consentKey) as? Date,
      previous: defaults.string(forKey: key), now: Date()
    )
    switch event {
    case .trial:
      AppEvents.shared.logEvent(.startTrial)
      defaults.set("trial", forKey: key)
      logger.info("Queued trial")
    case .paid(let amount, let currency):
      AppEvents.shared.logEvent(.subscribe,
        valueToSum: NSDecimalNumber(decimal: amount).doubleValue,
        parameters: [.currency: currency])
      defaults.set("paid", forKey: key)
      logger.info("Queued paid subscription")
    case nil:
      if tx.environment == .sandbox {
        logger.info("Excluded sandbox transaction from ad measurement")
      }
      return
    }
    AppEvents.shared.flush()
  }
}
