import { ExpoConfig, ConfigContext } from "expo/config";
import { withInfoPlist, withPodfile, type ConfigPlugin } from "expo/config-plugins";

// The WebRTC library references camera APIs even though gatherings use audio
// only. Apple requires this purpose string for any binary referencing them.
// The development client adds a local-network purpose string written for
// developers; live audio may use the local network, so describe that instead.
const describeCameraUsage: ConfigPlugin = (config) =>
  withInfoPlist(config, (mod) => {
    mod.modResults.NSCameraUsageDescription =
      "Grace & Gather does not use the camera. Gatherings are audio only.";
    mod.modResults.NSLocalNetworkUsageDescription =
      "Live audio in gatherings may connect through your local network.";
    return mod;
  });
// CocoaPods trunk stops at 19.0.0. Resolve all three matching binary specs
// directly from Meta's immutable v19.1.0 release until trunk catches up.
const withMetaPods: ConfigPlugin = (config) =>
  withPodfile(config, (mod) => {
    const file = mod.modResults;
    // 1.7.2 ships an empty data-type placeholder. Our app manifest below
    // declares tracking, device ID, product interaction and purchase history.
    if (!file.contents.includes("gg_tiktok_manifest")) {
      const post = /^ *post_install do \|installer\| *$/m;
      if (!post.test(file.contents)) throw Error("Missing post_install hook");
      file.contents = file.contents.replace(post, `$&
    gg_tiktok_manifest = installer.sandbox.root + 'TikTokBusinessSDK/PrivacyInfo.xcprivacy'
    if gg_tiktok_manifest.exist?
      manifest = Xcodeproj::Plist.read_from_path(gg_tiktok_manifest.to_s)
      types = manifest.fetch('NSPrivacyCollectedDataTypes', [])
      if types.reject! { |entry| entry['NSPrivacyCollectedDataType'] == '' }
        File.chmod(0644, gg_tiktok_manifest)
        Xcodeproj::Plist.write_to_path(manifest, gg_tiktok_manifest.to_s)
      end
    end`);
    }
    const revision = "204602c3512e1e96876f955868010e598af542eb";
    const url = "https://raw.githubusercontent.com/meta/facebook-ios-sdk/" + revision;
    const specs = ["FBSDKCoreKit_Basics", "FBAEMKit", "FBSDKCoreKit"]
      .map((name) => `  pod '${name}', :podspec => '${url}/${name}.podspec'`)
      .join("\n");
    // Swift Firebase imports require a Clang module for GoogleUtilities.
    if (!file.contents.includes("pod 'GoogleUtilities'")) {
      file.contents = file.contents.replace(/^ *use_expo_modules! *$/m,
        "$&\n  pod 'GoogleUtilities', :modular_headers => true");
    }
    if (!file.contents.includes(specs)) {
      const anchor = /^ *use_expo_modules! *$/m;
      if (!anchor.test(file.contents)) throw Error("Missing Expo Podfile target");
      file.contents = file.contents.replace(anchor, "$&\n" + specs);
    }
    return mod;
  });

const bundleIdentifier = process.env.APPLE_BUNDLE_ID || "com.awaychurch.preview";
const metaToken = process.env.META_IOS_CLIENT_TOKEN;
const measureAds = bundleIdentifier === "com.graceandgather.ios" && !!metaToken;
if (process.env.EAS_BUILD_PLATFORM === "ios" && process.env.EAS_BUILD_PROFILE === "production" &&
    (!measureAds || !/^[a-f0-9]{32}$/i.test(metaToken ?? ""))) {
  throw new Error("Missing production iOS Meta configuration");
}
const appConfig = ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Grace & Gather",
  slug: process.env.EXPO_PROJECT_SLUG || "away-church",
  owner: process.env.EXPO_PROJECT_OWNER || config.owner,
  // Only binaries built for the linked EAS project should check for updates.
  ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID && bundleIdentifier === "com.graceandgather.ios"
    ? {
        updates: { url: "https://u.expo.dev/" + process.env.EXPO_PUBLIC_EAS_PROJECT_ID },
        runtimeVersion: { policy: "fingerprint" as const },
      }
    : { updates: { enabled: false } }),
  plugins: [
    ...(config.plugins ?? []),
    "@react-native-community/datetimepicker",
    "@bacons/apple-targets",
  ],
  ios: {
    ...config.ios,
    bundleIdentifier,
    ...(measureAds && process.env.GOOGLE_SERVICES_IOS_PLIST
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_IOS_PLIST } : {}),
    ...(measureAds ? {
      privacyManifests: {
        NSPrivacyTracking: true,
        NSPrivacyTrackingDomains: ["graph.facebook.com", "graph-video.facebook.com", "app-measurement.com", "analytics.us.tiktok.com", "analytics.tiktok.com"],
        NSPrivacyAccessedAPITypes: [
          { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1"] },
          { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp", NSPrivacyAccessedAPITypeReasons: ["C617.1"] },
        ],
        NSPrivacyCollectedDataTypes: ["DeviceID", "PurchaseHistory", "ProductInteraction"].map((type) => ({
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataType" + type,
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: true,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeDeveloperAdvertising", "NSPrivacyCollectedDataTypePurposeAnalytics"],
        })),
      },
      infoPlist: {
        ...config.ios?.infoPlist,
        FIREBASE_ANALYTICS_COLLECTION_ENABLED: false,
        FirebaseAutomaticScreenReportingEnabled: false,
        FirebaseAppDelegateProxyEnabled: false,
        GOOGLE_ANALYTICS_REGISTRATION_WITH_AD_NETWORK_ENABLED: false,
        GOOGLE_ANALYTICS_DEFAULT_ALLOW_AD_PERSONALIZATION_SIGNALS: false,
        GOOGLE_ANALYTICS_IDFA_COLLECTION_ENABLED: false,
        GOOGLE_ANALYTICS_IDFV_COLLECTION_ENABLED: false,
        FacebookAppID: "29805444162385457",
        ...(process.env.TIKTOK_IOS_APP_ID && process.env.TIKTOK_IOS_SDK_TOKEN ? {
          GraceTikTokAppID: process.env.TIKTOK_IOS_APP_ID,
          GraceTikTokSDKToken: process.env.TIKTOK_IOS_SDK_TOKEN,
        } : {}),
        FacebookClientToken: metaToken,
        FacebookDisplayName: "Grace & Gather",
        FacebookAutoLogAppEventsEnabled: false,
        FacebookSKAdNetworkReportEnabled: false,
        FBSDKAutoLogMetaDataEnabled: false,
        FacebookAdvertiserIDCollectionEnabled: false,
        NSUserTrackingUsageDescription: "With permission, Meta, Google and TikTok use identifiers and app activity to measure ads, including installs, registrations, trials and subscriptions. Your prayers and journal stay private.",
      },
    } : {}),
    appleTeamId: process.env.APPLE_TEAM_ID || "G33RFPTNBA",
    ...(bundleIdentifier === "com.graceandgather.ios" ? {
      associatedDomains: [
        "applinks:www.graceandgather.online",
        "applinks:app.graceandgather.online",
      ],
    } : {}),
    entitlements: {
      ...config.ios?.entitlements,
      "com.apple.security.application-groups": [`group.${bundleIdentifier}.dailyverse`],
    },
  },
  android: {
    ...config.android,
    ...(process.env.ANDROID_PACKAGE_ID
      ? { package: process.env.ANDROID_PACKAGE_ID }
      : {}),
    ...(process.env.ANDROID_PREVIEW_BUILD === "true"
      ? { blockedPermissions: [...(config.android?.blockedPermissions ?? []), "android.permission.CAMERA"] }
      : {}),
  },
  extra: {
    ...config.extra,
    ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID
      ? { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } }
      : {}),
  },
});
// Applied before the listed plugins are registered, so this clear description
// replaces the WebRTC plugin's generic text in the final Info.plist.
export default (context: ConfigContext): ExpoConfig =>
  withMetaPods(describeCameraUsage(appConfig(context)));
