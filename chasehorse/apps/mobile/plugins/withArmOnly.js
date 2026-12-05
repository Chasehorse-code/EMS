// Ships native code only for ARM phones (armeabi-v7a, arm64-v8a). x86 builds only serve PC emulators;
// dropping them keeps the APK under the 50 MB download-storage limit and quick to fetch on mobile data.
// - reactNativeArchitectures: what the build compiles from source;
// - ndk.abiFilters: what gets packaged, including the prebuilt React Native / Hermes libraries.
const { withGradleProperties, withAppBuildGradle } = require('expo/config-plugins');

const ABIS = ['armeabi-v7a', 'arm64-v8a'];

module.exports = function withArmOnly(config) {
  config = withGradleProperties(config, (cfg) => {
    cfg.modResults = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures'));
    cfg.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: ABIS.join(',') });
    return cfg;
  });
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes('abiFilters')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {\n        ndk { abiFilters ${ABIS.map((a) => `"${a}"`).join(', ')} }`,
      );
    }
    return cfg;
  });
};
