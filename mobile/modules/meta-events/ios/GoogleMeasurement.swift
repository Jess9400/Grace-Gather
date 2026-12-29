import AppTrackingTransparency
import FirebaseAnalytics
import FirebaseCore
import Foundation

// Analytics collection is off in Info.plist. Configure only after ATT approval.
// Firebase owns first_open. StoreKit remains the only SKAN conversion writer.
@MainActor
final class GoogleMeasurement {
  static let shared = GoogleMeasurement()
  private let defaults = UserDefaults.standard
  private let consentKey = "gg.firebase.authorizedSince"
  private var active = false
  private var allowed: Bool {
    ATTrackingManager.trackingAuthorizationStatus == .authorized &&
      !defaults.bool(forKey: "gg.firebase.optedOut")
  }

  func setUsageSharing(_ enabled: Bool) {
    defaults.set(!enabled, forKey: "gg.firebase.optedOut")
    update()
  }

  func update() {
    guard allowed else {
      defaults.removeObject(forKey: consentKey)
      if active {
        active = false
        Analytics.setAnalyticsCollectionEnabled(false)
        Analytics.setConsent([.adPersonalization: .denied, .adUserData: .denied,
                              .analyticsStorage: .denied, .adStorage: .denied])
      }
      return
    }
    guard !active, Bundle.main.bundleIdentifier == "com.graceandgather.ios",
          let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
          let options = FirebaseOptions(contentsOfFile: path),
          options.projectID == "grace-and-gather-8701d",
          options.bundleID == Bundle.main.bundleIdentifier else { return }
    if FirebaseApp.app() == nil { FirebaseApp.configure(options: options) }
    guard FirebaseApp.app()?.options.googleAppID == options.googleAppID else { return }
    Analytics.setConsent([.adPersonalization: .denied, .adUserData: .granted,
                          .analyticsStorage: .granted, .adStorage: .granted])
    Analytics.setAnalyticsCollectionEnabled(true)
    if defaults.object(forKey: consentKey) == nil { defaults.set(Date(), forKey: consentKey) }
    active = true
  }

  func registered() {
    guard allowed, active else { return }
    Analytics.logEvent("sign_up", parameters: nil)
  }

  func purchase(_ subscription: SubscriptionMeasurement, originalID: UInt64) {
    guard allowed, active else { return }
    // Original IDs stay on this device, and never enter an event payload.
    let key = "gg.firebase.subscription.\(originalID)"
    switch subscription.event(since: defaults.object(forKey: consentKey) as? Date,
                              previous: defaults.string(forKey: key), now: Date()) {
    case .trial:
      Analytics.logEvent("start_trial", parameters: nil)
      defaults.set("trial", forKey: key)
    case .paid(let amount, let currency):
      Analytics.logEvent("paid_subscription", parameters: [
        "currency": currency, "value": NSDecimalNumber(decimal: amount).doubleValue
      ])
      defaults.set("paid", forKey: key)
    case nil: break
    }
  }
}
