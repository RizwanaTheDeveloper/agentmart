import { useState } from 'react';
import { View } from 'react-native';
import { areaUnits, convertArea, formatNumber, type AreaUnitId } from './math';
import { Actions, Field, read, Results, UnitChips } from './ui';

// Land area converter between square feet, square yards, square metres, acres and hectares. Shows the answer as you type.
export default function Area({ area, unit }: { area?: number; unit?: AreaUnitId | null }) {
  const initial = { value: area ? String(area) : '', from: (unit || 'sqft') as AreaUnitId, to: 'sqyd' as AreaUnitId };
  const [f, setF] = useState(initial);
  const parsed = read(f.value, 'Area');
  const out = parsed.value === null ? null : convertArea(parsed.value, f.from, f.to);
  const label = (id: AreaUnitId) => areaUnits.find(u => u.id === id)!.short;
  const fmt = (v: number) => formatNumber(v, 6);
  const summary = out === null ? '' : `${fmt(parsed.value!)} ${label(f.from)} = ${fmt(out)} ${label(f.to)}`;
  return <View style={{ gap: 14 }}>
    <Field label="Area" value={f.value} onChangeText={value => setF({ ...f, value })} error={parsed.error} hint={area && unit ? 'Filled from this listing; you can change it. The listing itself is not changed.' : undefined} />
    <UnitChips label="From" value={f.from} onChange={from => setF({ ...f, from })} />
    <UnitChips label="To" value={f.to} onChange={to => setF({ ...f, to })} />
    {out !== null && <Results title="Converted area" summary={summary} rows={[{ label: `${fmt(parsed.value!)} ${label(f.from)}`, value: `${fmt(out)} ${label(f.to)}`, strong: true }, ...areaUnits.filter(u => u.id !== f.from && u.id !== f.to).map(u => ({ label: u.label, value: `${fmt(convertArea(parsed.value!, f.from, u.id))} ${u.short}` }))]}
      notes={['Converting units does not change what the area measures: plot area is not automatically carpet or built-up area.', 'This is a unit converter, not a survey or a legal boundary check.']} />}
    <Actions onReset={() => setF(initial)} />
  </View>;
}
