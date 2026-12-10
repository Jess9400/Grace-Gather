import { ExpoConfig, ConfigContext } from "expo/config";
import { withAppDelegate, withInfoPlist, type ConfigPlugin } from "expo/config-plugins";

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
const registerInstallAttribution: ConfigPlugin = (config) =>
  withAppDelegate(config, (mod) => {
    const appDelegate = mod.modResults;
    const importAnchor = "import ReactAppDependencyProvider";
    const launchReturn = "    return super.application(application, didFinishLaunchingWithOptions: launchOptions)";
    const registration = `
#if !DEBUG && !targetEnvironment(simulator)
    // Give StoreKit a constant first-launch value. The local marker prevents
    // later sessions from updating Apple's postback and allows a retry on error.
    let registrationKey = "appleAdInstallRegistered"
    if !UserDefaults.standard.bool(forKey: registrationKey) {
      SKAdNetwork.updatePostbackConversionValue(0, coarseValue: .low, lockWindow: false) { error in
        if error == nil {
          UserDefaults.standard.set(true, forKey: registrationKey)
        }
      }
    }
#endif`;

    if (appDelegate.contents.includes(registration)) return mod;
    if (appDelegate.language !== "swift" || !appDelegate.contents.includes(importAnchor) || !appDelegate.contents.includes(launchReturn)) {
      throw new Error("Cannot add install attribution to the generated iOS AppDelegate.");
    }
    appDelegate.contents = appDelegate.contents
      .replace(importAnchor, `${importAnchor}\nimport StoreKit`)
      .replace(launchReturn, `${registration.trimStart()}\n${launchReturn}`);
    return mod;
  });
const bundleIdentifier = process.env.APPLE_BUNDLE_ID || "com.awaychurch.preview";
const appConfig = ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Grace & Gather",
  slug: process.env.EXPO_PROJECT_SLUG || "away-church",
  owner: process.env.EXPO_PROJECT_OWNER || config.owner,
  plugins: [
    ...(config.plugins ?? []),
    "@react-native-community/datetimepicker",
    "@bacons/apple-targets",
  ],
  ios: {
    ...config.ios,
    bundleIdentifier,
    appleTeamId: process.env.APPLE_TEAM_ID || "G33RFPTNBA",
    ...(bundleIdentifier === "com.graceandgather.ios" ? {
      associatedDomains: [
        "applinks:www.graceandgather.online",
        "applinks:grace-gather.findflockie.workers.dev",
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
export default (context: ConfigContext): ExpoConfig => {
  const config = describeCameraUsage(appConfig(context));
  return bundleIdentifier === "com.graceandgather.ios"
    ? registerInstallAttribution(config)
    : config;
};
