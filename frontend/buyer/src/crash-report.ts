import { Alert } from 'react-native';

// Temporary diagnostic for the installed app: a startup error is shown on screen instead of the app silently closing.
type Handler = (error: unknown, isFatal?: boolean) => void;
const utils = (globalThis as { ErrorUtils?: { getGlobalHandler?: () => Handler; setGlobalHandler: (handler: Handler) => void } }).ErrorUtils;
if (utils && !__DEV__) {
  const previous = utils.getGlobalHandler?.();
  utils.setGlobalHandler((error, isFatal) => {
    const e = error as { message?: string; stack?: string } | undefined;
    const text = `${e?.message || String(error)}\n\n${String(e?.stack || '').split('\n').slice(0, 8).join('\n')}`.slice(0, 1500);
    try { Alert.alert(isFatal ? 'iSmart Realty could not start' : 'Error', text); } catch { previous?.(error, isFatal); }
  });
}
