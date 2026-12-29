// One property detail: a drop-down where the choices are fixed, otherwise a number, date or short text box.
import { numericPropertyDetails, propertyDetailLabels, propertyDetailOptions } from '../../../../shared/property-fields';
import { ChoiceField, TextField } from './fields';
import { isRequiredDetail, type FormValues } from './values';

export function DetailField({ field, values, onChange }: { field: string; values: FormValues; onChange: (value: string) => void }) {
  const label = propertyDetailLabels[field];
  const current = values.details[field] ?? '';
  const required = isRequiredDetail(field, values);
  const choices = propertyDetailOptions[field];
  const placeholder = required ? undefined : 'Optional';

  if (choices) {
    const known = current !== '' && !choices.includes(current) ? [{ value: current, label: current }] : [];
    const options = [
      { value: '', label: required ? 'Select' : 'Optional' },
      ...known,
      ...choices.map(choice => ({ value: choice, label: choice })),
    ];
    return <ChoiceField label={label} value={current} options={options} onChange={onChange} required={required} />;
  }
  if (field === 'possessionDate') {
    return <TextField label={label} value={current} onChangeText={onChange} required={required} placeholder="YYYY-MM-DD" />;
  }
  if (numericPropertyDetails.has(field)) {
    return <TextField label={label} value={current} onChangeText={onChange} required={required} placeholder={placeholder} keyboardType="decimal-pad" />;
  }
  return <TextField label={label} value={current} onChangeText={onChange} required={required} placeholder={placeholder} maxLength={250} />;
}
