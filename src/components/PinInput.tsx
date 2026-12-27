import React, { useState } from 'react';
import { t } from '../i18n';
import { StyleSheet, TextInput, View } from 'react-native';
import { theme } from '../theme';
import { Icon, Txt } from './ui';

type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  disabled?: boolean;
  onSubmit?: () => void;
};

export default function PinInput({ label, value, onChangeText, disabled, onSubmit }: Props) {
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}>
    <View style={styles.label}><Icon name="lock" size={14} color={theme.purple} /><Txt size={13} weight="600">{label}</Txt></View>
    <View style={[styles.control, disabled && { opacity: 0.5 }]}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.slots}>
        {Array.from({ length: 4 }, (_, index) => <View
          key={index}
          testID={`pin-${label}-slot-${index}`}
          style={[styles.slot, focused && index === Math.min(value.length, 3) && styles.active]}
        >
          {index < value.length && <View testID={`pin-${label}-filled`} style={styles.dot} />}
        </View>)}
      </View>
      <TextInput
        testID={`field-${label}`}
        accessibilityLabel={label}
        accessibilityHint={t('输入 4 位数字密码，内容会隐藏。', 'Enter a 4-digit PIN. Digits are hidden.')}
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/[^0-9]/g, '').slice(0, 4))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        editable={!disabled}
        secureTextEntry
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={4}
        autoComplete="off"
        textContentType="none"
        importantForAutofill="no"
        autoCorrect={false}
        autoCapitalize="none"
        caretHidden
        selectionColor="transparent"
        underlineColorAndroid="transparent"
        style={[StyleSheet.absoluteFill, styles.input]}
      />
    </View>
    <Txt size={11} color={theme.muted}>{t(`4 位数字 · 已输入 ${value.length} 位`, `${value.length} of 4 digits entered`)}</Txt>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  control: { height: 52 },
  slots: { flex: 1, flexDirection: 'row', gap: 8 },
  slot: { flex: 1, borderWidth: 1, borderColor: '#DFE3EC', borderRadius: 12, backgroundColor: '#FCFCFE', alignItems: 'center', justifyContent: 'center' },
  active: { borderColor: theme.purple, backgroundColor: theme.purpleLight, borderWidth: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.purpleDark },
  // Keep one real secure input for native editing and accessibility; the slots only render masked dots.
  input: { color: 'transparent', backgroundColor: 'transparent', padding: 0, borderWidth: 0, fontSize: 16 },
});
