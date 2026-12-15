import { type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResponsive } from '../responsive';
import { styles as s } from '../theme';

export function CalculatorScreen({ children }: PropsWithChildren) {
  const r = useResponsive();
  return <SafeAreaView style={s.screen} edges={['left', 'right']}>
    <KeyboardAwareScrollView
      style={{ flex: 1 }}
      bottomOffset={36}
      extraKeyboardSpace={16}
      disableScrollOnKeyboardHide
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[s.content, { padding: r.pad, paddingBottom: r.pad + 32, gap: r.gap }]}>
      {children}
    </KeyboardAwareScrollView>
  </SafeAreaView>;
}
