// Form pieces for the property editor, styled like the web editor: a purple intro bar, lilac inputs with a purple focus line,
// a pink required mark, and uppercase group headings on white cards.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import Dropdown, { type Option } from '../../Dropdown';
import { colors } from '../../theme';
import { es } from './styles';

export const asOptions = (list: string[]): Option[] => list.map(value => ({ value, label: value }));

export function Intro({ title, text }: { title: string; text?: string }) {
  return <View style={es.intro}>
    <Text accessibilityRole="header" style={es.introTitle}>{title}</Text>
    {!!text && <Text style={es.introText}>{text}</Text>}
  </View>;
}

// A group of details on its own card, under an uppercase purple heading with a fading rule (as on the web).
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <View style={es.card}>
    <View style={es.groupHead}>
      <Text accessibilityRole="header" style={es.groupTitle}>{title}</Text>
      <View style={es.groupRule} />
    </View>
    <View style={es.grid}>{children}</View>
  </View>;
}

// The label above a field, with a pink star when it is required.
function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return <Text style={es.label}>{label}{required ? <Text style={es.required}> *</Text> : null}</Text>;
}

type TextFieldProps = {
  label: string; value: string; onChangeText: (text: string) => void;
  required?: boolean; multiline?: boolean; maxLength?: number; placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad' | 'phone-pad';
};

export function TextField({ label, value, onChangeText, required, multiline, maxLength, placeholder, keyboardType = 'default' }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  return <View style={es.field}>
    <FieldLabel label={label} required={required} />
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      multiline={multiline}
      maxLength={maxLength}
      placeholder={placeholder}
      placeholderTextColor="#aaa2bd"
      keyboardType={keyboardType}
      autoCorrect={false}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[es.input, focused && es.inputFocus, multiline && es.multilineInput]}
    />
  </View>;
}

type ChoiceFieldProps = { label: string; value: string; options: Option[]; onChange: (value: string) => void; required?: boolean };

export function ChoiceField({ label, value, options, onChange, required }: ChoiceFieldProps) {
  return <View style={es.field}>
    <FieldLabel label={label} required={required} />
    <Dropdown title={label} options={options} value={value} onChange={onChange} hideLabel fieldStyle={es.input} />
  </View>;
}

export function Notice({ text, alert }: { text: string; alert?: boolean }) {
  return <Text accessibilityRole={alert ? 'alert' : undefined} style={alert ? es.error : es.notice}>{text}</Text>;
}

// The web step bar: four numbered steps in one rounded strip.
export function StepBar<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (next: T) => void }) {
  return <View accessibilityRole="tablist" style={es.stepBar}>
    {options.map((option, index) => {
      const on = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(option.value)} style={[es.step, on && es.stepOn]}>
        <View style={[es.stepNum, on && es.stepNumOn]}><Text style={[es.stepNumText, on && { color: colors.onPrimary }]}>{index + 1}</Text></View>
        <Text numberOfLines={1} style={[es.stepText, on && es.stepTextOn]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

// A footer button: the white Back (ghost), or the gradient Continue / Save.
export function FooterButton({ label, onPress, primary, icon, disabled }: { label: string; onPress: () => void; primary?: boolean; icon?: ComponentProps<typeof Ionicons>['name']; disabled?: boolean }) {
  if (!primary) return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [es.footerBack, pressed && { opacity: 0.85 }]}><Text style={es.footerBackText}>{label}</Text></Pressable>;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [es.footerPrimary, pressed && { opacity: 0.9 }, disabled && { opacity: 0.5 }]}>
    {icon ? <Ionicons name={icon} size={17} color={colors.onPrimary} /> : null}
    <Text style={es.footerPrimaryText}>{label}</Text>
  </Pressable>;
}
