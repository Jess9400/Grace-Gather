Pod::Spec.new do |s|
  s.name = 'GraceMetaEvents'
  s.version = '1.0.0'
  s.summary = 'Consent-gated iOS app ad measurement'
  s.author = 'Grace & Gather'
  s.homepage = 'https://www.graceandgather.online'
  s.license = 'MIT'
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.source = { git: 'https://github.com/Jess9400/Grace-Gather.git' }
  s.static_framework = true
  s.source_files = '*.swift'
  s.dependency 'TikTokBusinessSDK', '1.7.2'
  s.dependency 'ExpoModulesCore'
  s.dependency 'FirebaseCore', '12.7.0'
  s.dependency 'FirebaseAnalytics/Core', '12.7.0'
  s.user_target_xcconfig = { 'OTHER_LDFLAGS' => '$(inherited) -ObjC' }
  s.dependency 'FBSDKCoreKit', '19.1.0'
end
