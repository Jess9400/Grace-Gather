import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../modules/meta-events/ios/" + file, import.meta.url), "utf8");
const sdk = read("TikTokMeasurement.swift");
const bridge = read("GraceMetaEventsModule.swift");

test("TikTok respects ATT and leaves automatic collection and SKAN off", () => {
  assert.match(sdk, /trackingAuthorizationStatus == .authorized/);
  assert.match(sdk, /guard allowed else[\s\S]*setTrackingEnabled\(false\)[\s\S]*return[\s\S]*initializeSdk/);
  for (const feature of ["SKAdNetworkSupport", "AutoEnhancedDataPostbackEvent", "AutomaticTracking", "PaymentTracking"]) {
    assert.ok(sdk.includes("config.disable" + feature + "()"));
  }
  assert.doesNotMatch(sdk, /identifyWith|enableDebugMode|EXPO_PUBLIC/);
});

test("TikTok receives fixed events only, with local install and verified subscription checks", () => {
  assert.deepEqual([...sdk.matchAll(/send\("([^"]+)"/g)].map(m => m[1]),
    ["InstallApp", "LaunchAPP", "Registration", "StartTrial", "Subscribe"]);
  assert.match(bridge, /TikTokMeasurement.shared.firstOpen\(\)\s+AppleAttribution.shared.launch/);
  assert.match(sdk, /"gg.skan.firstOpen"\) == nil/);
  assert.match(bridge, /guard case .verified\(let tx\)[\s\S]*TikTokMeasurement.shared.purchase/);
  assert.match(sdk, /guard enabled, allowed[\s\S]*tx.event\(since:/);
  assert.match(sdk, /eventId: nil/);
});
