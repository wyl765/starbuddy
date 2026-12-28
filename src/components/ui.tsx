import React, { type ComponentProps, type ReactNode } from 'react';
import { t } from '../i18n';
import { sound } from '../chime';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '../theme';

export type IconName = ComponentProps<typeof Feather>['name'];

export function Txt({ children, style, color = theme.ink, size = 14, weight = '400', ...rest }: {
  children?: ReactNode;
  style?: StyleProp<TextStyle>;
  color?: string;
  size?: number;
  weight?: '400' | '500' | '600' | '700' | '800';
} & Omit<ComponentProps<typeof Text>, 'style'>) {
  return <Text {...rest} style={[{ color, fontSize: size, fontWeight: weight, fontFamily: theme.font, lineHeight: size * 1.55 }, style]}>{children}</Text>;
}

export function Icon({ name, size = 20, color = theme.muted }: { name: IconName; size?: number; color?: string }) {
  return <Feather name={name} size={size} color={color} />;
}

export function Button({ label, accessibilityLabel = label, onPress, variant = 'primary', disabled, icon, style }: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const color = variant === 'primary' ? '#fff' : variant === 'danger' ? theme.red : theme.purpleDark;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => { sound.play('tap'); onPress(); }}
      style={({ pressed }) => [styles.button, {
        backgroundColor: variant === 'primary' ? theme.purple : variant === 'secondary' ? theme.purpleLight : variant === 'danger' ? theme.redLight : 'transparent',
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        boxShadow: variant === 'primary' && !pressed ? '0 4px 0 #453997' : 'none',
      }, style]}
    >
      {icon && <Icon name={icon} size={17} color={color} />}
      <Txt color={color} weight="600" size={14} style={{ flexShrink: 1, textAlign: 'center' }}>{label}</Txt>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color, disabled }: { icon: IconName; label: string; onPress: () => void; color?: string; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}><Icon name={icon} color={color} size={19} /></Pressable>;
}

export function Field({ label, value, onChangeText, placeholder, keyboardType, maxLength, secureTextEntry }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
  keyboardType?: TextInputProps['keyboardType']; maxLength?: number; secureTextEntry?: boolean;
}) {
  return <View style={styles.field}>
    <Txt weight="600" size={13}>{label}</Txt>
    <TextInput
      testID={`field-${label}`}
      accessibilityLabel={label}
      style={styles.input}
      placeholderTextColor={theme.subtle}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      keyboardType={keyboardType}
      maxLength={maxLength}
      secureTextEntry={secureTextEntry}
      autoCapitalize="none"
      autoCorrect={false}
    />
  </View>;
}

export function Toggle({ label, hint, value, onValueChange, disabled, testID }: {
  label: string; hint?: string; value: boolean; onValueChange: (value: boolean) => void; disabled?: boolean; testID?: string;
}) {
  return <View style={styles.toggleTarget} testID={testID ? `${testID}-target` : undefined}>
    <Switch
      testID={testID}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={hint}
      trackColor={{ false: '#DDE0EA', true: theme.purple }}
      thumbColor={theme.surface}
      ios_backgroundColor="#DDE0EA"
      hitSlop={{ top: 7, bottom: 7 }}
      style={styles.toggle}
    />
  </View>;
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  return <Pressable
    onPress={onPress}
    disabled={!onPress}
    accessibilityRole={onPress ? 'button' : undefined}
    accessibilityState={{ selected: !!selected }}
    style={[styles.chip, { backgroundColor: selected ? theme.purpleLight : '#F6F7FA', borderColor: selected ? '#D8D0F5' : 'transparent' }]}
  ><Txt size={13} weight={selected ? '600' : '400'} color={color ?? (selected ? theme.purpleDark : theme.muted)}>{label}</Txt></Pressable>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export const SavingContext = React.createContext(false);

export function Sheet({ title, subtitle, children, onClose, wide, reducedMotion = false, scrollEnabled = true }: {
  scrollEnabled?: boolean;
  title: string; subtitle?: string; children: ReactNode; onClose: () => void; wide?: boolean; reducedMotion?: boolean;
}) {
  const saving = React.useContext(SavingContext);
  return <Modal transparent animationType={reducedMotion ? 'none' : 'fade'} visible onRequestClose={() => { if (!saving) onClose(); }}>
    <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
      <Pressable accessibilityLabel={t('关闭弹窗', 'Close dialog')} disabled={saving} onPress={onClose} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal style={[styles.sheet, { maxWidth: wide ? 740 : 520 }]}>
        <View style={styles.sheetHeader}>
          <View style={{ flex: 1 }}><Txt size={21} weight="800">{title}</Txt>{subtitle && <Txt size={12} color={theme.muted} style={{ marginTop: 4 }}>{subtitle}</Txt>}</View>
          <IconButton icon="x" label={t('关闭', 'Close')} disabled={saving} onPress={onClose} />
        </View>
        <ScrollView scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 26, paddingTop: 4 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function EmptyState({ emoji, title, description, children }: { emoji: string; title: string; description: string; children?: ReactNode }) {
  return <View style={{ padding: 32, alignItems: 'center', gap: 12 }}>
    <Txt size={44}>{emoji}</Txt>
    <Txt weight="700" size={17}>{title}</Txt>
    <Txt color={theme.muted} size={13} style={{ textAlign: 'center', maxWidth: 330 }}>{description}</Txt>
    {children}
  </View>;
}

export function Loading({ label = t('正在打开你的成长小世界…', 'Opening your world…') }: { label?: string }) {
  return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20, backgroundColor: theme.bg }}>
    <Txt size={48}>🌟</Txt><ActivityIndicator color={theme.purple} /><Txt color={theme.muted}>{label}</Txt>
  </View>;
}

export const common = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stack: { gap: 18 },
  error: { padding: 12, borderRadius: 12, backgroundColor: theme.redLight },
  hint: { padding: 14, borderRadius: 14, backgroundColor: theme.purpleLight },
  divider: { height: 1, backgroundColor: theme.line, marginVertical: 18 },
});

const styles = StyleSheet.create({
  button: { minHeight: 44, paddingHorizontal: 19, paddingVertical: 11, borderRadius: 13, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  card: { backgroundColor: theme.surface, borderRadius: 24, borderWidth: 1, borderColor: '#DFE6F7', padding: 24, boxShadow: '0 4px 0 #dce3f5' },
  chip: { paddingHorizontal: 14, minHeight: 42, justifyContent: 'center', borderRadius: 12, borderWidth: 1 },
  field: { gap: 8 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: '#E4E5EF', paddingHorizontal: 14, paddingVertical: 11, color: theme.ink, fontSize: 14, fontFamily: theme.font, backgroundColor: '#FCFCFE', ...Platform.select({ web: { outlineColor: theme.purple } }) },
  toggleTarget: { minWidth: 52, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  toggle: { alignSelf: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(32, 35, 57, 0.35)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  sheet: { width: '100%', maxHeight: '90%', backgroundColor: 'white', borderRadius: 26, overflow: 'hidden' },
  sheetHeader: { padding: 26, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
