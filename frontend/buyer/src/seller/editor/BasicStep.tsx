// First tab: the listing title, type, purpose, price, availability, area and bedrooms.
import { View } from 'react-native';
import { typesWithBedrooms } from '../../../../shared/property-fields';
import { ChoiceField, Intro, TextField, asOptions } from './fields';
import { es } from './styles';
import { FACING_OPTIONS, PROPERTY_TYPES, PURPOSE_OPTIONS, STATUS_OPTIONS, TYPE_LABELS, UNIT_OPTIONS, type FormValues } from './values';

export type StepProps = { values: FormValues; update: (patch: Partial<FormValues>) => void };

export function BasicStep({ values, update }: StepProps) {
  const typeOptions = PROPERTY_TYPES.map(value => ({ value, label: TYPE_LABELS[value] || value }));
  return <View style={es.grid}>
    <Intro title="The right details make all the difference." />
    <TextField label="Listing title" value={values.title} onChangeText={title => update({ title })} required maxLength={180} />
    <ChoiceField label="Property type" value={values.type} options={typeOptions} onChange={type => update({ type })} />
    <ChoiceField label="Purpose" value={values.purpose} options={asOptions(PURPOSE_OPTIONS)} onChange={purpose => update({ purpose })} />
    <TextField label="Asking price (INR)" value={values.price} onChangeText={price => update({ price })} required keyboardType="decimal-pad" />
    <ChoiceField label="Availability" value={values.status} options={asOptions(STATUS_OPTIONS)} onChange={status => update({ status })} />
    <TextField label="Area" value={values.area} onChangeText={area => update({ area })} required keyboardType="decimal-pad" />
    <ChoiceField label="Area unit" value={values.unit} options={asOptions(UNIT_OPTIONS)} onChange={unit => update({ unit })} />
    <ChoiceField label="Facing" value={values.facing} options={asOptions(FACING_OPTIONS)} onChange={facing => update({ facing })} />
    {typesWithBedrooms.has(values.type) && (
      <TextField label="Bedrooms" value={values.bhk} onChangeText={bhk => update({ bhk })} required keyboardType="number-pad" />
    )}
  </View>;
}
