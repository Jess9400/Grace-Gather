import AppTrackingTransparency
import ExpoModulesCore
import FBSDKCoreKit
import StoreKit
import UIKit

// Only these fixed events cross the boundary. No general event or parameter API.
public class GraceMetaEventsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GraceMetaEvents")
    Constant("configured") { Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") != nil }
    AsyncFunction("activate") {
      Task { @MainActor in Measurement.shared.activate() }
    }.runOnQueue(.main)
    AsyncFunction("registered") {
      Task { @MainActor in Measurement.shared.registered() }
    }.runOnQueue(.main)
    AsyncFunction("refreshPurchases") {
      Task { @MainActor in await Measurement.shared.refresh() }
    }.runOnQueue(.main)
  }
}

@MainActor
private final class Measurement {
  static let shared = Measurement()
  private let defaults = UserDefaults.standard
  private let consentKey = "gg.meta.authorizedSince"
  private var observing: Task<Void, Never>?
  private var authorized: Bool {
    ATTrackingManager.trackingAuthorizationStatus == .authorized &&
      Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") != nil
  }

  func activate() {
    guard authorized else {
      defaults.removeObject(forKey: consentKey)
      return
    }
    if defaults.object(forKey: consentKey) == nil {
      defaults.set(Date(), forKey: consentKey)
    }
    if observing == nil {
      ApplicationDelegate.shared.initializeSDK()
      Settings.shared.isAutoLogAppEventsEnabled = false
      Settings.shared.isAdvertiserIDCollectionEnabled = true
      observing = Task {
        for await result in StoreKit.Transaction.updates {
          record(result)
        }
      }
    }
    // The SDK persists its own install ping. Do not treat a pre-SDK upgrade
    // as a new install when this version first runs on an existing device.
    if let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
       let installed = try? documents.resourceValues(forKeys: [.creationDateKey]).creationDate,
       Date().timeIntervalSince(installed) < 86400 {
      AppEvents.shared.activateApp()
    }
    Task { await refresh() }
  }

  func registered() {
    guard authorized, observing != nil else { return }
    AppEvents.shared.logEvent(AppEvents.Name("fb_mobile_complete_registration"))
  }

  func refresh() async {
    guard authorized, observing != nil else { return }
    for await result in StoreKit.Transaction.currentEntitlements {
      record(result)
    }
  }

  // StoreKit delivers an immediate checkout to the purchaser, and delayed
  // approvals or trial conversions through updates or on the next foreground.
  private func record(_ result: VerificationResult<StoreKit.Transaction>) {
    guard authorized, case .verified(let tx) = result,
          tx.environment == .production, tx.ownershipType == .purchased,
          ["gracegather_pro_monthly", "gracegather_pro_yearly"].contains(tx.productID),
          tx.revocationDate == nil, !tx.isUpgraded,
          let expiration = tx.expirationDate, expiration > Date(),
          let since = defaults.object(forKey: consentKey) as? Date,
          tx.originalPurchaseDate >= since,
          let price = tx.price, price >= 0 else { return }
    let key = "gg.meta.subscription.\(tx.originalID)"
    let previous = defaults.string(forKey: key)
    let initial = tx.id == tx.originalID
    if price == 0 {
      guard initial, tx.offerType == .introductory, previous == nil else { return }
      AppEvents.shared.logEvent(AppEvents.Name("StartTrial"))
      defaults.set("trial", forKey: key)
    } else {
      guard (initial && previous == nil) || previous == "trial",
            let currency = tx.currency?.identifier else { return }
      AppEvents.shared.logEvent(AppEvents.Name("Subscribe"),
        valueToSum: NSDecimalNumber(decimal: price).doubleValue,
        parameters: [AppEvents.ParameterName("fb_currency"): currency])
      defaults.set("paid", forKey: key)
    }
  }
}
