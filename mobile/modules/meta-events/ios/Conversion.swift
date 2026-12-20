// SKAN 4 postbacks cover days 0–2, 3–7 and 8–35. Apple controls the
// actual windows and privacy thresholds. Never replay a prior window's events.
enum Conversion {
  enum Event: Int { case open = 0, registration = 1, trial = 2, paid = 3 }
  static func add(_ event: Event, to value: Int) -> Int { max(value, event.rawValue) }
  static func window(_ seconds: Double) -> Int? {
    guard seconds >= 0, seconds < 35 * 86400 else { return nil }
    if seconds < 2 * 86400 { return 1 }
    return seconds < 7 * 86400 ? 2 : 3
  }
}
