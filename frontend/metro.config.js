const { getDefaultConfig } = require('expo/metro-config');
const { ensureSellerService } = require('./scripts/seller-service.cjs');

module.exports = async () => {
  // Exports and other config reads must not start a development server.
  if (process.argv.includes('start') && process.env.AGENTMART_SELLER_MANAGED !== '1') {
    await ensureSellerService();
  }
  const config = getDefaultConfig(__dirname);
  const workletsVersion = require('react-native-worklets/package.json').version;
  // A dependency change must invalidate transforms produced by the old plugin.
  config.cacheVersion = [config.cacheVersion, 'worklets', workletsVersion].filter(Boolean).join(':');
  const getTransformOptions = config.transformer.getTransformOptions;
  config.transformer.getTransformOptions = async (...args) => {
    const options = getTransformOptions ? await getTransformOptions(...args) : {};
    return {
      ...options,
      transform: {
        ...options.transform,
        // SDK 58 bundles Worklets 0.13, whose native initialization needs inline requires.
        inlineRequires: args[1].platform === 'web' ? (options.transform?.inlineRequires ?? false) : true,
      },
    };
  };
  return config;
};
