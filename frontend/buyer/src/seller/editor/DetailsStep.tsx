// Third tab: the property details this property type and purpose need, plus amenities.
import { View } from 'react-native';
import { propertyDetailSectionsFor } from '../../../../shared/property-fields';
import { Group, Intro, TextField } from './fields';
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
      <Group key={group.title} title={group.title}>
        {group.keys.filter(key => isDetailShown(key, values.details)).map(key => (
          <DetailField key={key} field={key} values={values} onChange={value => setDetail(key, value)} />
        ))}
      </Group>
    ))}
    <Group title="Amenities">
      <TextField
        label="Amenities (comma separated)"
        value={values.amenities}
        onChangeText={amenities => update({ amenities })}
        maxLength={1000} />
    </Group>
  </View>;
}
