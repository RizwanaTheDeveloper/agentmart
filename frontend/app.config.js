const { expo } = require('./buyer/app.json');

// The combined AgentMart app can be launched directly from frontend/.
// Its existing source and assets stay in buyer/ to preserve existing scripts.
module.exports = {
  ...expo,
  slug: 'kavyasriallam',
  owner: 'kavyasriallam',
  extra: {
    ...expo.extra,
    eas: {
      ...expo.extra?.eas,
      projectId: '27a87fa6-092e-49f6-a682-51357672d6b3',
    },
  },
  icon: './buyer/assets/icon.png',
  plugins: [['expo-router', { root: './buyer/src/app' }], 'expo-font', 'expo-secure-store', 'expo-web-browser', ['expo-build-properties', { android: { minSdkVersion: 24, targetSdkVersion: 35 } }]],
  android: {
    ...expo.android,
    package: expo.android?.package || 'com.agentmart.app',
    adaptiveIcon: {
      ...expo.android.adaptiveIcon,
      foregroundImage: './buyer/assets/android-icon-foreground.png',
      backgroundImage: './buyer/assets/android-icon-background.png',
      monochromeImage: './buyer/assets/android-icon-monochrome.png',
    },
  },
  web: { ...expo.web, favicon: './buyer/assets/favicon.png' },
};
