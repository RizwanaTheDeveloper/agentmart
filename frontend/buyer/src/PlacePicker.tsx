import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText as Text } from './AppText';
import Dropdown from './Dropdown';
import FieldLabel from './FieldLabel';
import { t } from './i18n';
import { registerToolRun } from './register';
import { useBuyerAuth } from './state';
import { colors } from './theme';

// District, mandal and village dropdowns, each listing the places inside the one above, so a village is never confused with
// another of the same name. These lists are free to the buyer.
type Place = { lgd: number; name: string };

export default function PlacePicker({ state, onChange }: { state: string; onChange: (village: { code: string; name: string } | null) => void }) {
  const auth = useBuyerAuth();
  const [district, setDistrict] = useState(''), [mandal, setMandal] = useState(''), [village, setVillage] = useState('');
  const [lists, setLists] = useState<Record<string, Place[]>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false);

  // Kept under what was chosen above, so a late answer never fills the wrong list.
  const load = async (key: string, tool: string, field: string, query: Record<string, string>) => {
    setBusy(true); setError('');
    try {
      const answer = await registerToolRun(tool, { state, view: 'places', ...query }, await auth.getToken());
      const list = ((answer.data as Record<string, Place[]> | null)?.[field] || []).slice().sort((a, b) => a.name.localeCompare(b.name));
      setLists(old => ({ ...old, [key]: list }));
    } catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (auth.signedIn && state) void Promise.resolve().then(() => load(`state:${state}`, 'districts', 'districts', {})); }, [state, auth.signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const options = (key: string) => (lists[key] || []).map(x => ({ value: String(x.lgd), label: x.name }));
  const villages = options(`mandal:${mandal}`);
  return <>
    <View style={{ gap: 6 }}><FieldLabel icon="business-outline" text={t('District')} /><Dropdown compact searchable soft hideLabel placeholder={t('Choose: {field}', { field: t('District') })} title={t('District')} options={options(`state:${state}`)} value={district} onChange={v => { setDistrict(v); setMandal(''); setVillage(''); onChange(null); void load(`district:${v}`, 'tehsils', 'tehsils', { district_code: v }); }} /></View>
    <View style={{ gap: 6 }}><FieldLabel icon="navigate-outline" text={t('Mandal')} /><Dropdown compact searchable soft hideLabel placeholder={t('Choose: {field}', { field: t('Mandal') })} title={t('Mandal')} options={options(`district:${district}`)} value={mandal} onChange={v => { setMandal(v); setVillage(''); onChange(null); void load(`mandal:${v}`, 'tehsil-villages', 'villages', { tehsil_code: v }); }} /></View>
    <View style={{ gap: 6 }}><FieldLabel icon="home-outline" text={t('Village')} /><Dropdown compact searchable soft hideLabel placeholder={t('Choose: {field}', { field: t('Village') })} title={t('Village')} options={villages} value={village} onChange={v => { setVillage(v); onChange({ code: v, name: villages.find(x => x.value === v)?.label || '' }); }} /></View>
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
  </>;
}
