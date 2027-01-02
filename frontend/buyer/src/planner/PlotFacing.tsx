import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { t } from '../i18n';
import { colors, gradients, themed } from '../theme';
import Compass from './CompassRose';
import { NORTH_MAX, ZONE_WORDS, cleanNorth, sideFaces } from './compass';
import { roadOf, secondRoad, type PlanInput } from './engine';
import { cornerOf } from './vastu';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Plot step: a second road (corner plot), and how far the plot is turned from the true compass directions.
export default function PlotFacing({ input, onChange }: { input: PlanInput; onChange: (next: Pick<PlanInput, 'north' | 'corner'>) => void }) {
  const north = cleanNorth(input.north), road = roadOf(input.facing);
  const turn = (by: number) => onChange({ north: cleanNorth(north + by) || undefined, corner: input.corner });
  const corners = (['left', 'right'] as const).map(corner => ({ corner, zone: cornerOf(road, secondRoad({ facing: input.facing, corner })!, north) }));
  return <>
    <View style={s.gap}><Text style={s.label}>Corner plot</Text>
      <View style={s.row}>{[{ corner: undefined, zone: null }, ...corners].map(({ corner, zone }) => { const on = input.corner === corner; return <Pressable key={corner ?? 'one'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange({ north: input.north, corner })} style={[s.choice, on && s.choiceOn]}>
        <Text style={[s.choiceText, on && s.onText]}>{zone ? t('{v0} corner', { v0: capital(ZONE_WORDS[zone]) }) : 'One road'}</Text><Text style={[s.small, on && s.onText]}>{corner === 'left' ? 'Second road on the left' : corner === 'right' ? 'Second road on the right' : 'Not a corner plot'}</Text>
      </Pressable>; })}</View>
      <Text style={s.note}>Left and right are as seen facing the road.</Text></View>
    <View style={s.gap}><Text style={s.label}>True compass direction</Text>
      <View style={s.turnBox}><Compass north={north} size={64} />
        <View style={s.turnText}><Text style={s.faces}>{`The plot faces ${ZONE_WORDS[sideFaces(road, north)]}`}</Text><Text style={s.note}>{north ? (north > 0 ? `North is turned ${north}° to the right` : `North is turned ${-north}° to the left`) : 'The road side is exactly on the compass'}</Text></View>
        <View style={s.steps}><Pressable accessibilityRole="button" accessibilityLabel={t('Turn north 5° to the left')} disabled={north <= -NORTH_MAX} onPress={() => turn(-5)} style={[s.step, north <= -NORTH_MAX && s.off]}><Ionicons name="arrow-undo-outline" size={18} color={colors.green} /></Pressable>
          <Text style={s.degrees}>{`${north}°`}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Turn north 5° to the right')} disabled={north >= NORTH_MAX} onPress={() => turn(5)} style={[s.step, north >= NORTH_MAX && s.off]}><Ionicons name="arrow-redo-outline" size={18} color={colors.green} /></Pressable></View></View>
      <Text style={s.note}>If your road does not run straight north–south or east–west, turn the compass until it matches a compass reading taken on the plot.</Text></View>
  </>;
}

const s = themed(() => StyleSheet.create({
  gap: { gap: 8 }, label: { fontSize: 14, fontWeight: '700', color: colors.ink }, note: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  row: { flexDirection: 'row', gap: 8 }, choice: { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 11, gap: 2, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  choiceOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderColor: 'transparent' }, choiceText: { fontSize: 12.5, fontWeight: '800', color: colors.ink, textAlign: 'center' }, small: { fontSize: 10.5, lineHeight: 14, color: colors.muted, textAlign: 'center' }, onText: { color: '#fff' },
  turnBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, backgroundColor: colors.soft, backgroundImage: gradients.soft }, turnText: { flex: 1, minWidth: 110, gap: 2 }, faces: { fontSize: 15, fontWeight: '800', color: colors.ink },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 4 }, step: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }, off: { opacity: 0.4 }, degrees: { minWidth: 38, textAlign: 'center', fontSize: 14, fontWeight: '800', color: colors.ink },
}));
