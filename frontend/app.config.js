const { existsSync, readFileSync } = require('fs');
const { join } = require('path');
const { expo } = require('./buyer/app.json');

// Mobile-number OTP uses native Firebase Auth. It is built in only when the Firebase Android config is present
// (frontend/google-services.json from the AGENT MART Firebase project), so builds without it keep working.
const googleServicesFile = join(__dirname, 'google-services.json');
const firebase = existsSync(googleServicesFile);
const androidPackage = expo.android?.package || 'com.agentmart.app';
if (firebase) {
  const services = JSON.parse(readFileSync(googleServicesFile, 'utf8'));
  if (!services.client?.some(client => client.client_info?.android_client_info?.package_name === androidPackage)) {
    throw new Error(`google-services.json has no Android client for ${androidPackage}. Download the matching Firebase configuration before building.`);
  }
}

// The combined AgentMart app can be launched directly from frontend/.
// Its existing source and assets stay in buyer/ to preserve existing scripts.
module.exports = {
  ...expo,
  slug: 'agentmart',
  owner: 'kavyasriallam',
  extra: {
    ...expo.extra,
    eas: {
      ...expo.extra?.eas,
      projectId: '5b76aa89-f53d-45d7-90d8-504bfa8fd9e0',
    },
  },
  icon: './buyer/assets/icon.png',
  plugins: [['expo-router', { root: './buyer/src/app' }], 'expo-font',
    // The start screen is the full iSmart Realty logo (transparent background) on the same soft background as the animated splash (not the default Expo grid artwork).
    ['expo-splash-screen', { image: './buyer/assets/brand-logo.png', imageWidth: 240, backgroundColor: '#FDECF3', dark: { image: './buyer/assets/brand-logo.png', imageWidth: 240, backgroundColor: '#FDECF3' } }],
    // No white tint behind Android's bottom buttons: the app's own colour shows there, in both themes (see buyer/src/SystemBars.tsx).
    ['expo-navigation-bar', { enforceContrast: false }],
    'expo-iap', 'expo-notifications', 'expo-secure-store', 'expo-web-browser', ['expo-build-properties', { android: { minSdkVersion: 24, targetSdkVersion: 35, kotlinVersion: '2.4.0' } }],
    // Voice typing in the assistant: microphone and speech recognition permissions.
    ['expo-speech-recognition', { microphonePermission: 'iSmart Realty uses the microphone so you can ask Airaa by voice.', speechRecognitionPermission: 'iSmart Realty turns what you say into text for Airaa.' }],
    ...(firebase ? ['@react-native-firebase/app', '@react-native-firebase/auth'] : [])],
  // Seller Studio's "Use GPS" runs browser geolocation inside the WebView, which needs the app's own location permission.
  ios: {
    ...expo.ios,
    infoPlist: {
      ...expo.ios?.infoPlist,
      NSLocationWhenInUseUsageDescription: 'Use your location to mark a property pin when you choose Use GPS.',
    },
  },
  android: {
    ...expo.android,
    permissions: [...new Set([...(expo.android?.permissions || []), 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'])],
    ...(firebase ? { googleServicesFile: './google-services.json' } : {}),
    package: androidPackage,
    adaptiveIcon: {
      ...expo.android.adaptiveIcon,
      foregroundImage: './buyer/assets/android-icon-foreground.png',
      backgroundImage: './buyer/assets/android-icon-background.png',
      monochromeImage: './buyer/assets/android-icon-monochrome.png',
    },
  },
  web: { ...expo.web, favicon: './buyer/assets/favicon.png' },
};
