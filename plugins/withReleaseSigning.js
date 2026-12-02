// Config plugin: firma le build di release con il keystore indicato dalle variabili d'ambiente
// LETTURE_KEYSTORE, LETTURE_KEYSTORE_PASSWORD, LETTURE_KEY_ALIAS, LETTURE_KEY_PASSWORD.
// Senza variabili la release resta firmata con la chiave di debug (utile solo per prove locali).
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_CONFIG = `
        release {
            if (System.getenv('LETTURE_KEYSTORE')) {
                storeFile file(System.getenv('LETTURE_KEYSTORE'))
                storePassword System.getenv('LETTURE_KEYSTORE_PASSWORD')
                keyAlias System.getenv('LETTURE_KEY_ALIAS')
                keyPassword System.getenv('LETTURE_KEY_PASSWORD')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes("System.getenv('LETTURE_KEYSTORE')")) return cfg;
    g = g.replace(/signingConfigs\s*\{/, (m) => `${m}${RELEASE_CONFIG}`);
    g = g.replace(
      /(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/,
      `$1signingConfig System.getenv('LETTURE_KEYSTORE') ? signingConfigs.release : signingConfigs.debug`,
    );
    cfg.modResults.contents = g;
    return cfg;
  });
};
