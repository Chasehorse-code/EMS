// Local release builds: sign with the key described in a properties file outside the repository
// (storeFile, keyAlias, storePassword, keyPassword). Path from CHASEHORSE_SIGNING_PROPS, default
// C:/b/keys/chasehorse-mobile.properties. If the file is missing the build keeps the debug key,
// so EAS cloud builds (which inject their own key) are not affected.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// chasehorse-release-signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;
    g = g.replace(
      /signingConfigs\s*\{/,
      `signingConfigs {
        ${MARK}
        release {
            def propsPath = System.getenv('CHASEHORSE_SIGNING_PROPS') ?: 'C:/b/keys/chasehorse-mobile.properties'
            def propsFile = new File(propsPath)
            if (propsFile.exists()) {
                def p = new Properties()
                propsFile.withInputStream { p.load(it) }
                storeFile new File(p['storeFile'])
                storePassword p['storePassword']
                keyAlias p['keyAlias']
                keyPassword p['keyPassword']
            }
        }`,
    );
    g = g.replace(
      /(release\s*\{\s*\n\s*\/\/ Caution![^\n]*\n[^\n]*\n\s*)signingConfig signingConfigs\.debug/,
      `$1signingConfig(signingConfigs.release.storeFile != null ? signingConfigs.release : signingConfigs.debug)`,
    );
    cfg.modResults.contents = g;
    return cfg;
  });
};
