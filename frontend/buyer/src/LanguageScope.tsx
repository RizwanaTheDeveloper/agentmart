import { Fragment, useState, type ReactElement, type ReactNode } from 'react';
import { useIsFocused } from 'expo-router';
import { useAppPrefs } from './app-preferences';

// Shows a screen in the newly chosen language without rebuilding the whole app: the screen in view is redrawn at once, and
// screens behind it only when they are opened again.
function LanguageScope({ children }: { children: ReactNode }) {
  const { prefs } = useAppPrefs();
  const focused = useIsFocused();
  const [shown, setShown] = useState(prefs.language);
  if (focused && shown !== prefs.language) setShown(prefs.language);
  return <Fragment key={shown}>{children}</Fragment>;
}

// Screens that follow the language by themselves: Settings keeps its place while the language changes, "(tabs)" scopes each
// of its own pages, and Seller Studio is a web page with its own language setting.
const selfUpdating = new Set(['settings', '(tabs)', 'seller']);
export const languageLayout = ({ route, children }: { route: { name: string }; children: ReactElement }) =>
  selfUpdating.has(route.name) ? children : <LanguageScope>{children}</LanguageScope>;
