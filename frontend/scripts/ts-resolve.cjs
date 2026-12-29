// The app's bundler finds './constants' without its .ts ending; plain Node does not. Tests that load app files directly require this first.
const { registerHooks } = require('node:module');
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (!specifier.startsWith('.') || error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
      return next(specifier + '.ts', context);
    }
  },
});
