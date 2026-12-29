// Second tab: state, district, mandal and village (looked up as the seller types), city, plot references and the geotag.
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { MANDALS } from '../../../../shared/mandals';
import { indianStates } from '../../../../shared/states';
import { ChoiceField, Intro, Notice, TextField, asOptions } from './fields';
import { GeoBox } from './GeoBox';
import { placePatch, type Place } from './location';
import type { StepProps } from './BasicStep';
import { es } from './styles';
import { useVillageSearch } from './useVillageSearch';
import { MANDAL_OTHER } from './values';

// The current value is always listed, even when the list no longer has it (a listing can use an older name).
const withCurrent = (list: string[], current: string) => (current && !list.includes(current) ? [current, ...list] : list);

export function LocationStep({ values, update }: StepProps) {
  const tree = MANDALS[values.state];
  const districts = withCurrent(Object.keys(tree || {}), values.district);
  const search = useVillageSearch(values.state, values.district);

  function chooseState(state: string) {
    update({ state, district: '', mandal: '', mandalOther: false });
    search.clear();
  }

  function chooseDistrict(district: string) {
    update({ district, mandal: '', mandalOther: false });
  }

  function changeVillage(village: string) {
    update({ village });
    search.search(village);
  }

  // Choosing a village fills the state, district, mandal and city together, from the same match.
  function pickPlace(place: Place) {
    const patch = placePatch(place, values, true);
    const mandalTyped = patch.mandal !== undefined ? { mandalOther: false } : {};
    update({ ...patch, village: place.name, ...mandalTyped });
    search.clear();
  }

  return <View style={es.grid}>
    <Intro title="Put your property on the map." text="Use the property's location, rather than your office address." />
    <ChoiceField label="State" value={values.state} options={asOptions(indianStates)} onChange={chooseState} />
    {tree
      ? <ChoiceField
          label="District"
          value={values.district}
          options={[{ value: '', label: 'Select district' }, ...asOptions(districts)]}
          onChange={chooseDistrict} />
      : <TextField label="District" value={values.district} onChangeText={district => update({ district })} placeholder="Type a district" />}
    <MandalField values={values} update={update} mandals={tree?.[values.district] || []} listed={!!tree} />
    <TextField label="Locality / revenue village" value={values.village} onChangeText={changeVillage} required />
    {search.places.length > 0 && <VillageSuggestions places={search.places} onPick={pickPlace} />}
    <TextField label="City" value={values.city} onChangeText={city => update({ city })} required />
    <TextField label="CRDA plot code" value={values.plotCode} onChangeText={plotCode => update({ plotCode })} />
    <TextField label="Survey / subdivision" value={values.survey} onChangeText={survey => update({ survey })} />
    <TextField label="Approval reference" value={values.approval} onChangeText={approval => update({ approval })} />
    <TextField label="Road width (m)" value={values.road} onChangeText={road => update({ road })} keyboardType="decimal-pad" />
    <GeoBox values={values} update={update} />
  </View>;
}

type MandalProps = { values: StepProps['values']; update: StepProps['update']; mandals: string[]; listed: boolean };

// States with a mandal list use drop-downs, with a box for a mandal the list does not have. Other states type it.
function MandalField({ values, update, mandals, listed }: MandalProps) {
  if (!listed) {
    return <TextField label="Mandal" value={values.mandal} onChangeText={mandal => update({ mandal })} />;
  }
  if (!values.district || !mandals.length) {
    const label = values.district ? 'No mandals listed' : 'Select district first';
    return <ChoiceField label="Mandal" value="" options={[{ value: '', label }]} onChange={() => undefined} />;
  }
  const options = [
    { value: '', label: 'Select mandal' },
    ...asOptions(withCurrent(mandals, values.mandalOther ? '' : values.mandal)),
    { value: MANDAL_OTHER, label: 'My mandal is not listed (type it)' },
  ];
  const chooseMandal = (value: string) => {
    if (value === MANDAL_OTHER) update({ mandalOther: true, mandal: '' });
    else update({ mandalOther: false, mandal: value });
  };
  return <>
    <ChoiceField label="Mandal" value={values.mandalOther ? MANDAL_OTHER : values.mandal} options={options} onChange={chooseMandal} />
    {values.mandalOther && <TextField label="Type the mandal" value={values.mandal} onChangeText={mandal => update({ mandal })} />}
  </>;
}

function VillageSuggestions({ places, onPick }: { places: Place[]; onPick: (place: Place) => void }) {
  return <View style={es.suggestions}>
    {places.map(place => (
      <Pressable
        key={[place.name, place.district, place.mandal].join('|')}
        accessibilityRole="button"
        onPress={() => onPick(place)}
        style={es.suggestion}>
        <Text style={es.suggestionName}>{place.name}</Text>
        <Text style={es.suggestionMeta}>{[place.mandal && `${place.mandal} mandal`, place.district, place.state].filter(Boolean).join(' · ')}</Text>
      </Pressable>
    ))}
    <Notice text="Tap a village to fill in its state, district, mandal and city." />
  </View>;
}
