import { StyleSheet, Text, type TextProps } from 'react-native';
import { fonts } from './theme';
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { storedTranslation, t } from './i18n';
import { subscribeTranslations, translationVersion } from './runtime-translate';

/** Match the web brand fonts while retaining text scaling and accessibility. */
// Small text is nudged up one or two points everywhere so labels, hints and captions stay easy to read.
export const readable = (size?: number) => size === undefined ? undefined : size <= 11.5 ? size + 2 : size <= 13.5 ? size + 1.5 : size <= 15 ? size + 1 : size;

// Plain English text passed to any screen's Text is shown in the chosen language when the dictionary has it.
// Text already translated by t(), numbers and names are not in the dictionary, so they pass through unchanged.
// Everything inside <KeepEnglish> stays in English whatever language is chosen (the Property price analysis section).
const EnglishContext = createContext(false);
export const KeepEnglish = ({ children }: { children: ReactNode }) => <EnglishContext.Provider value>{children}</EnglishContext.Provider>;
// A sentence written around a value ("About {months} months") is translated as one sentence when it is known; its parts otherwise.
function translateChildren(children: ReactNode, keep: boolean): ReactNode {
  if (keep || !Array.isArray(children)) return translateChild(children, keep);
  if (children.every(child => child === null || child === undefined || typeof child !== 'object')) {
    const whole = children.filter(child => typeof child === 'string' || typeof child === 'number').join('');
    const hit = storedTranslation(whole);
    if (hit !== undefined) return hit;
  }
  return children.map(child => translateChild(child, false));
}
const translateChild = (child: ReactNode, keep: boolean): ReactNode => typeof child === 'string' && !keep ? t(child) : child;

// Text that only gets translated: it keeps the caller's own fonts and sizes (used by the Property price analysis section).
export function TranslatedText({ children, ...rest }: TextProps) {
  useSyncExternalStore(subscribeTranslations, translationVersion);
  return <Text {...rest}>{translateChildren(children, false)}</Text>;
}

export function AppText({ style, children, ...rest }: TextProps) {
  useSyncExternalStore(subscribeTranslations, translationVersion);
  const keep = useContext(EnglishContext);
  const props = { ...rest, children: translateChildren(children, keep) } as TextProps;
  const resolved = StyleSheet.flatten(style);
  const weight = resolved?.fontWeight === 'bold' ? 700 : Number(resolved?.fontWeight || 400);
  const heading = props.accessibilityRole === 'header' || (resolved?.fontSize || 0) >= 20;
  const fontFamily = heading ? (weight >= 800 ? fonts.headingBold : fonts.heading)
    : weight >= 700 ? fonts.bold : weight >= 500 ? fonts.semibold : fonts.regular;
  const size = readable(resolved?.fontSize), lh = resolved?.lineHeight && size && resolved.fontSize ? Math.round(resolved.lineHeight * size / resolved.fontSize) : undefined;
  return <Text {...props} style={[style, { fontFamily, fontWeight: resolved?.fontWeight || 'normal' }, size !== undefined && size !== resolved?.fontSize ? { fontSize: size, ...(lh ? { lineHeight: lh } : {}) } : null]} />;
}
