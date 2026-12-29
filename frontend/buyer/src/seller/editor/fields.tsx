// Form pieces for the property editor: labelled text boxes, drop-down choices, section intros and messages.
import { TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import Dropdown, { type Option } from '../../Dropdown';
import { st } from '../../calculators/ui';
import { colors } from '../../theme';
import { es } from './styles';

export const asOptions = (list: string[]): Option[] => list.map(value => ({ value, label: value }));

export function Intro({ title, text }: { title: string; text?: string }) {
  return <View style={es.intro}>
    <Text accessibilityRole="header" style={es.introTitle}>{title}</Text>
    {!!text && <Text style={es.introText}>{text}</Text>}
  </View>;
}

type TextFieldProps = {
  label: string; value: string; onChangeText: (text: string) => void;
  required?: boolean; multiline?: boolean; maxLength?: number; placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad' | 'phone-pad';
};

export function TextField({ label, value, onChangeText, required, multiline, maxLength, placeholder, keyboardType = 'default' }: TextFieldProps) {
  return <View style={st.field}>
    <Text style={st.label}>{required ? `${label} *` : label}</Text>
    <View style={[st.inputRow, multiline && es.multiline]}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        autoCorrect={false}
        style={[st.input, multiline && es.multilineInput]}
      />
    </View>
  </View>;
}

type ChoiceFieldProps = { label: string; value: string; options: Option[]; onChange: (value: string) => void; required?: boolean };

export function ChoiceField({ label, value, options, onChange, required }: ChoiceFieldProps) {
  return <View style={st.field}>
    <Text style={st.label}>{required ? `${label} *` : label}</Text>
    <Dropdown title={label} options={options} value={value} onChange={onChange} hideLabel />
  </View>;
}

export function Notice({ text, alert }: { text: string; alert?: boolean }) {
  return <Text accessibilityRole={alert ? 'alert' : undefined} style={alert ? es.error : es.notice}>{text}</Text>;
}
