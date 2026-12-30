import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { neighbours, plotShapes, sides, type Shape } from './plot-geometry';
import { registerToolRun } from './register';
import { useBuyerAuth } from './state';
import { colors } from './theme';

// The village (cadastral) map around one plot, with its sides measured. A survey sketch, not a measured boundary.
type Props = { id: string; state: string; village: number; centre: { lat: number; lon: number }; onNeighbours: (list: Shape[]) => void };

export default function PlotMap({ id, state, village, centre, onNeighbours }: Props) {
  const auth = useBuyerAuth();
  const [shapes, setShapes] = useState<Shape[] | null>(null), [error, setError] = useState(''), [width, setWidth] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const answer = await registerToolRun('village-plots', { state, lgd_code: String(village), geometry: '1', view: 'plot-map' }, await auth.getToken());
        if (!active) return;
        const list = plotShapes((answer.data as { features?: unknown } | null)?.features, centre);
        setShapes(list); onNeighbours(neighbours(list, id));
      } catch (e) { if (active) setError(e instanceof Error ? e.message : t('Could not load the map.')); }
    })();
    return () => { active = false; };
  }, [id, village]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Text style={{ color: colors.danger }}>{error}</Text>;
  if (!shapes) return <ActivityIndicator color={colors.green} />;
  const own = shapes.find(s => s.id === id);
  if (!own) return <Text style={{ color: colors.muted }}>{t('The village map does not show this plot.')}</Text>;

  const xs = own.rings.flat().map(p => p[0]), ys = own.rings.flat().map(p => p[1]);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2, midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 40) * 2.8, half = span / 2, text = span / 32;
  // North is up: the drawing's y axis runs the other way.
  const points = (ring: [number, number][]) => ring.map(([x, y]) => `${x - midX},${midY - y}`).join(' ');
  const inView = (x: number, y: number) => Math.abs(x - midX) < half && Math.abs(y - midY) < half;
  const visible = shapes.filter(s => s.rings.some(r => r.some(([x, y]) => inView(x, y))));
  const label = (s: Shape) => { const r = s.rings[0]!.slice(1); return [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length] as const; };
  const scale = [500, 250, 100, 50, 25, 10].find(m => m < span / 3) || 10;
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', borderRadius: 18, overflow: 'hidden' }}>
    {width > 0 && <Svg accessibilityLabel={t('Plot map')} width={width} height={width} viewBox={`${-half} ${-half} ${span} ${span}`}>
      <Rect x={-half} y={-half} width={span} height={span} fill="#FBF9FF" />
      {visible.filter(s => s.id !== id).map(s => <G key={s.id}>
        {s.rings.map((r, i) => <Polygon key={i} points={points(r)} fill="none" stroke="#B9AFD6" strokeWidth={span / 500} />)}
        {inView(...label(s)) && <SvgText x={label(s)[0] - midX} y={midY - label(s)[1]} fontSize={text * 0.85} fill="#4B5563" textAnchor="middle">{s.plotNo}</SvgText>}
      </G>)}
      {own.rings.map((r, i) => <G key={i}>
        <Polygon points={points(r)} fill="#E6DAFD" stroke="#6534DC" strokeWidth={span / 180} />
        {sides(r).filter(side => side.length > span / 14).map((side, j) => <SvgText key={j} x={(side.from[0] + side.to[0]) / 2 - midX} y={midY - (side.from[1] + side.to[1]) / 2} fontSize={text * 0.8} fill="#8A3B12" stroke="#FFFFFF" strokeWidth={text / 60} textAnchor="middle">{`${Math.round(side.length)} m`}</SvgText>)}
      </G>)}
      <SvgText x={label(own)[0] - midX} y={midY - label(own)[1]} fontSize={text * 1.4} fontWeight="700" fill="#3B1C8C" textAnchor="middle">{own.plotNo}</SvgText>
      <Line x1={-half + text} y1={half - text} x2={-half + text + scale} y2={half - text} stroke="#111827" strokeWidth={span / 150} />
      <SvgText x={-half + text} y={half - text * 1.6} fontSize={text} fill="#111827">{`${scale} m`}</SvgText>
      <SvgText x={half - text * 1.5} y={-half + text * 2} fontSize={text * 1.3} fontWeight="700" fill="#111827" textAnchor="middle">▲ N</SvgText>
    </Svg>}
  </View>;
}
