// Startup guard: if the app fails while loading, show the error on screen instead of closing silently.
const React = require('react');
const { Alert, AppRegistry, ScrollView, Text } = require('react-native');

// Show any fatal JavaScript error in an alert instead of letting the app close silently.
try {
  const previous = global.ErrorUtils && global.ErrorUtils.getGlobalHandler && global.ErrorUtils.getGlobalHandler();
  if (global.ErrorUtils) global.ErrorUtils.setGlobalHandler((error, isFatal) => {
    // In development, also hand the error to React Native's own handler so the real message reaches the Metro terminal
    // (otherwise a file that fails while loading only shows up later as "missing the required default export").
    if (__DEV__ && previous) { try { previous(error, isFatal); } catch (e) { /* ignore */ } return; }
    try { Alert.alert(isFatal ? 'AgentMart error (fatal)' : 'AgentMart error', String((error && (error.stack || error.message)) || error).slice(0, 1500)); }
    catch (e) { if (previous) previous(error, isFatal); }
  });
} catch (e) { /* ignore */ }

try {
  require('expo-router/entry');
} catch (error) {
  const message = String((error && (error.stack || error.message)) || error);
  AppRegistry.registerComponent('main', () => () =>
    React.createElement(ScrollView, { contentContainerStyle: { padding: 24, paddingTop: 64 } },
      React.createElement(Text, { style: { fontSize: 18, fontWeight: '700', marginBottom: 12 } }, 'AgentMart could not start'),
      React.createElement(Text, { selectable: true, style: { fontSize: 12 } }, message)));
}
