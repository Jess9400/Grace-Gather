import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const src = read('modules/meta-events/ios/GoogleMeasurement.swift');
const app = read('app.config.ts');
test('Google measurement starts only with permission and sharing, without taking SKAN ownership',()=>{
  for (const flag of ['GOOGLE_ANALYTICS_REGISTRATION_WITH_AD_NETWORK_ENABLED','FIREBASE_ANALYTICS_COLLECTION_ENABLED','FirebaseAutomaticScreenReportingEnabled','FirebaseAppDelegateProxyEnabled','GOOGLE_ANALYTICS_DEFAULT_ALLOW_AD_PERSONALIZATION_SIGNALS']) {
    assert.ok(app.includes(flag+': false'));
  }
  assert.match(src,/trackingAuthorizationStatus == .authorized &&/);
  assert.match(src,/guard allowed else[\s\S]+setAnalyticsCollectionEnabled\(false\)[\s\S]+FirebaseApp.configure/);
  assert.match(src,/\.adPersonalization: \.denied/);
  assert.match(read('src/lib/analytics.ts'),/await ph.ready\(\);\s+return !ph.optedOut/);
});
test('Google conversions are restricted to approved names and use verified transactions',()=>{
  assert.deepEqual([...src.matchAll(/Analytics.logEvent\("([^"]+)"/g)].map(m=>m[1]),['sign_up','start_trial','paid_subscription']);
  assert.doesNotMatch(src,/setUserID|setUserProperty|logEvent\("first_open"|SKAdNetwork\./);
  assert.match(src,/subscription.event\(since:/);
  assert.match(src,/\.paid\(let amount, let currency\)/);
  const bridge = read('modules/meta-events/ios/GraceMetaEventsModule.swift');
  assert.match(bridge,/guard case .verified\(let tx\)[\s\S]*GoogleMeasurement.shared.purchase/);
  assert.match(bridge,/guard authorized, metaActive else \{ return false \}\s+GoogleMeasurement.shared.registered/);
});
