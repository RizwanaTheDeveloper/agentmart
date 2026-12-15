import { StyleSheet, Text, type TextProps } from 'react-native';
import { fonts } from './theme';

/** Match the web brand fonts while retaining text scaling and accessibility. */
// Small text is nudged up one or two points everywhere so labels, hints and captions stay easy to read.
export const readable = (size?: number) => size === undefined ? undefined : size <= 11.5 ? size + 2 : size <= 13.5 ? size + 1.5 : size <= 15 ? size + 1 : size;

export function AppText({ style, ...props }: TextProps) {
  const resolved = StyleSheet.flatten(style);
  const weight = resolved?.fontWeight === 'bold' ? 700 : Number(resolved?.fontWeight || 400);
  const heading = props.accessibilityRole === 'header' || (resolved?.fontSize || 0) >= 20;
  const fontFamily = heading ? (weight >= 800 ? fonts.headingBold : fonts.heading)
    : weight >= 700 ? fonts.bold : weight >= 500 ? fonts.semibold : fonts.regular;
  const size = readable(resolved?.fontSize), lh = resolved?.lineHeight && size && resolved.fontSize ? Math.round(resolved.lineHeight * size / resolved.fontSize) : undefined;
  return <Text {...props} style={[style, { fontFamily, fontWeight: resolved?.fontWeight || 'normal' }, size !== undefined && size !== resolved?.fontSize ? { fontSize: size, ...(lh ? { lineHeight: lh } : {}) } : null]} />;
}
