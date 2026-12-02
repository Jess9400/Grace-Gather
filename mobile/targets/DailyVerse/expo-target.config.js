module.exports = (config) => ({
  type: "widget",
  name: "DailyVerse",
  displayName: "Grace & Gather",
  bundleIdentifier: ".DailyVerse",
  deploymentTarget: "17.0",
  images: { GraceGatherLogo: "../../assets/brand/emblem-small.png" },
  frameworks: ["SwiftUI", "WidgetKit"],
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
