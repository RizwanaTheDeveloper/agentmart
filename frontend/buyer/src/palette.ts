// Theme colours and light/dark state, kept free of react-native so Seller Studio (web, Vite) can import them too.

// Reference: 5GenVoice-RingMitra-v1.7.apk, final app.css and mitra.css overrides.
// `green` remains the primary-action alias used by existing screens; the brand is purple.
// Seller Studio accent tokens (from the seller branch): tint/pink/amber/sky are accent families, outline the faint card edge, plum the editor's required star.
const studioLight = { onPrimary: '#FFFFFF', tint: '#F1EBFE', pink: '#D63ABD', pinkTint: '#FDEAF6', amber: '#E8913B', amberTint: '#FFF1E0', sky: '#3B8FE8', skyTint: '#E6F1FD', outline: 'rgba(101, 52, 220, 0.12)', plum: '#C923C3', field: '#FAF7FE', errorSoft: '#FDEBF3', errorLine: '#F6C9DA' };
const studioDark = { onPrimary: '#FFFFFF', tint: '#37264B', pink: '#EE8FD9', pinkTint: '#452442', amber: '#F0A862', amberTint: '#3B2C24', sky: '#6DAEF2', skyTint: '#213047', outline: '#46364F', plum: '#E36BDE', field: '#2D2238', errorSoft: '#452432', errorLine: '#7A3A52' };
const light = { ...studioLight, green: '#6534DC', fill: '#6534DC', deep: '#302642', hover: '#5124BC', emerald: '#187D68', gold: '#D7C1F2', paleGold: '#FFF0DE', peach: '#E6D1F5', saved: '#AA354D', ink: '#2E2945', muted: '#716B82', line: '#EDE3F1', background: '#FDECF3', surface: '#FFFFFF', sage: '#F4EBFA', soft: '#EFE7FB', danger: '#AA354D', dangerFill: '#AA354D', dangerSoft: '#FCE8EE' };
// `fill` and `dangerFill` go behind white text and icons (buttons, chips, badges): `green` and `danger` are too pale for that in the dark theme.
// A matching purple dark variant preserves the app's existing appearance preference.
const dark: typeof light = { ...studioDark, green: '#B894F6', fill: '#7B4BC9', deep: '#160F20', hover: '#A881EA', emerald: '#7CCDB2', gold: '#D7C1F2', paleGold: '#3B2C24', peach: '#E0B5E9', saved: '#EF9BAE', ink: '#F5EFFA', muted: '#BCACC8', line: '#46364F', background: '#19131F', surface: '#251D2D', sage: '#33243D', soft: '#37264B', danger: '#EF9BAE', dangerFill: '#B23A54', dangerSoft: '#452432' };
// One shared object: its values are swapped when the theme changes, so `colors.green` read while drawing is always current.
export const colors = { ...light };
let themeVersion = 0, darkMode = false;
export const isDarkTheme = () => darkMode;
export function applyPalette(scheme: 'light' | 'dark') {
  if ((scheme === 'dark') === darkMode) return;
  darkMode = scheme === 'dark';
  Object.assign(colors, darkMode ? dark : light);
  themeVersion++;
}
// Styles that follow the theme: `themed(() => StyleSheet.create({...}))` rebuilds the sheet the first time it is read after a theme change.
export function themed<T extends object>(make: () => T): T {
  let cache: T | null = null, builtFor = -1;
  const current = () => { if (!cache || builtFor !== themeVersion) { cache = make(); builtFor = themeVersion; } return cache; };
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get(current(), key),
    has: (_, key) => Reflect.has(current(), key),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_, key) => { const found = Reflect.getOwnPropertyDescriptor(current(), key); return found && { ...found, configurable: true }; },
  });
}

// CSS gradient syntax is supported by the web and React Native 0.88 used by this app.
export const gradients = themed(() => ({
  primary: darkMode ? 'linear-gradient(105deg, #7445BA, #A83CA4)' : 'linear-gradient(105deg, #6534DC, #C923C3)',
  // A light, cheerful tint of the primary gradient, for pills that should stand out without shouting.
  soft: darkMode ? 'linear-gradient(105deg, #3B2B58, #4C2649)' : 'linear-gradient(105deg, #EDE2FF, #FFDDF1)',
  page: darkMode ? 'linear-gradient(180deg, #251D35, #19131F)' : 'radial-gradient(ellipse at 1% 0%, #C9E1FB 0%, transparent 60%), radial-gradient(ellipse at 100% 20%, #FFE4CC 0%, transparent 55%), linear-gradient(180deg, #E8E8FA 0%, #FDEBF2 55%, #FFF2F7 100%)',
}));
