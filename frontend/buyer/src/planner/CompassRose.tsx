import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { t } from '../i18n';
import { colors } from '../theme';

// The compass of the plan. north: degrees true north is turned clockwise from the top of the drawing (compass.ts).
export default function Compass({ north = 0, size = 44 }: { north?: number; size?: number }) {
  const ink = '#2B2440';
  return <Svg width={size} height={size} viewBox="-22 -22 44 44" accessibilityLabel={north ? t('Compass, north is turned {v0}° from the top', { v0: north }) : t('Compass, north is up')}>
    <G transform={`rotate(${north})`}><Circle cx={0} cy={0} r={13} fill="#fff" stroke={ink} strokeWidth={0.8} /><Path d="M0 -11 L4 2 L0 -1 L-4 2 Z" fill={ink} /><Path d="M0 11 L4 -2 L0 1 L-4 -2 Z" fill="#CFC6E8" /><SvgText x={0} y={-14.5} fontSize={8} fontWeight="700" fill={colors.ink} textAnchor="middle">N</SvgText></G>
  </Svg>;
}
