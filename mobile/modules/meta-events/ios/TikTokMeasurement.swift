import AppTrackingTransparency
import Foundation
import TikTokBusinessSDK

@MainActor
final class TikTokMeasurement {
  static let shared = TikTokMeasurement()
  private let defaults = UserDefaults.standard
  private let since = "gg.tiktok.authorizedSince"
  private var starting = false
  private var ready = false
  private var enabled = false
  private var launched = false
  private var pendingRegistration = false
  private var allowed: Bool {
    Bundle.main.bundleIdentifier == "com.graceandgather.ios" &&
      ATTrackingManager.trackingAuthorizationStatus == .authorized
  }

  // Capture before AppleAttribution records first open. An upgrade or a later
  // change of consent must not count as a new download.
  func firstOpen() {
    if defaults.object(forKey: "gg.skan.firstOpen") == nil {
      defaults.set(true, forKey: "gg.tiktok.newInstall")
    }
  }

  func activate() {
    guard allowed else {
      pendingRegistration = false
      if enabled || starting { TikTokBusiness.setTrackingEnabled(false) }
      enabled = false
      defaults.removeObject(forKey: since)
      if ATTrackingManager.trackingAuthorizationStatus != .notDetermined {
        defaults.removeObject(forKey: "gg.tiktok.newInstall")
      }
      return
    }
    guard let id = Bundle.main.object(forInfoDictionaryKey: "GraceTikTokAppID") as? String,
          let token = Bundle.main.object(forInfoDictionaryKey: "GraceTikTokSDKToken") as? String,
          !id.isEmpty, !token.isEmpty, !starting else { return }
    if defaults.object(forKey: since) == nil { defaults.set(Date(), forKey: since) }
    if ready {
      guard !enabled else { return }
      TikTokBusiness.setTrackingEnabled(true)
      enabled = true
      if !launched {
        launched = true
        if defaults.bool(forKey: "gg.tiktok.newInstall") {
          send("InstallApp")
          defaults.removeObject(forKey: "gg.tiktok.newInstall")
        }
        send("LaunchAPP")
      }
      if pendingRegistration {
        pendingRegistration = false
        registered()
      }
      Task { await Measurement.shared.refresh() }
      return
    }
    guard let config = TikTokConfig(accessToken: token, appId: "6833897169", tiktokAppId: id) else { return }
    config.disableSKAdNetworkSupport()
    config.disableAutoEnhancedDataPostbackEvent()
    config.disableAutomaticTracking()
    config.disablePaymentTracking()
    starting = true
    TikTokBusiness.initializeSdk(config) { success, _ in
      Task { @MainActor in
        self.ready = success
        self.starting = false
        if success {
          if !self.allowed { TikTokBusiness.setTrackingEnabled(false) }
          self.activate()
        }
      }
    }
  }

  func registered() {
    guard allowed else { return }
    if enabled { send("Registration") }
    else if starting { pendingRegistration = true }
  }

  func purchase(_ tx: SubscriptionMeasurement, originalID: UInt64) {
    guard enabled, allowed else { return }
    let key = "gg.tiktok.subscription.\(originalID)"
    switch tx.event(since: defaults.object(forKey: since) as? Date,
                    previous: defaults.string(forKey: key), now: Date()) {
    case .trial:
      send("StartTrial")
      defaults.set("trial", forKey: key)
    case .paid(let amount, let currency):
      send("Subscribe", ["value": NSDecimalNumber(decimal: amount), "currency": currency])
      defaults.set("paid", forKey: key)
    case nil: return
    }
  }

  private func send(_ name: String, _ properties: [String: Any] = [:]) {
    TikTokBusiness.trackTTEvent(TikTokBaseEvent(eventName: name, properties: properties, eventId: nil))
    TikTokBusiness.explicitlyFlush()
  }
}
