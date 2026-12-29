// Third tab: the property details this property type and purpose need, plus amenities.
import { View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { propertyDetailSectionsFor } from '../../../../shared/property-fields';
import { Intro, TextField } from './fields';
import { DetailField } from './DetailField';
import type { StepProps } from './BasicStep';
import { es } from './styles';
import { isDetailShown, TYPE_LABELS } from './values';

export function DetailsStep({ values, update }: StepProps) {
  const groups = propertyDetailSectionsFor(values.type, values.purpose);
  const kind = (TYPE_LABELS[values.type] || values.type).toLowerCase();
  const setDetail = (key: string, value: string) => update({ details: { ...values.details, [key]: value } });

  return <View style={es.grid}>
    <Intro
      title="A fuller picture for your buyers."
      text={`Only the details a ${kind}${values.purpose === 'Rent' ? ' for rent' : ''} needs are asked. All of them are required.`} />
    {groups.map(group => (
      <View key={group.title} style={es.grid}>
        <Text accessibilityRole="header" style={es.group}>{group.title}</Text>
        {group.keys.filter(key => isDetailShown(key, values.details)).map(key => (
          <DetailField key={key} field={key} values={values} onChange={value => setDetail(key, value)} />
        ))}
      </View>
    ))}
    <TextField
      label="Amenities (comma separated)"
      value={values.amenities}
      onChangeText={amenities => update({ amenities })}
      maxLength={1000} />
  </View>;
}
