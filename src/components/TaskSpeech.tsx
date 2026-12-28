import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { narration, platformSpeech } from '../speech';
import { theme } from '../theme';
import { Txt } from './ui';

const read = platformSpeech(Platform.OS);

export function TaskSpeech({ id, title, note, children }: React.PropsWithChildren<{
  id: string; title: string; note: string;
}>) {
  const [playing, setPlaying] = React.useState(false);
  const stop = React.useRef<(() => void) | undefined>(undefined);
  React.useEffect(() => () => stop.current?.(), [id, title, note]);
  function toggle() {
    if (stop.current) return stop.current();
    setPlaying(true);
    stop.current = read(narration(title, note), () => {
      stop.current = undefined;
      setPlaying(false);
    });
  }
  return <Pressable testID={`task-speech-${id}`} accessibilityRole="button"
    accessibilityLabel={playing ? t(`停止朗读：${title}`, `Stop reading: ${title}`) : t(`朗读：${title}`, `Read aloud: ${title}`)}
    accessibilityState={{ selected: playing }} onPress={toggle}
    style={({ pressed }) => [styles.target, pressed && { opacity: 0.75 }]}>
    {children}
    <View style={[styles.badge, playing && { backgroundColor: theme.purple }]}>
      {playing ? <View style={styles.square} /> : <Txt size={14}>🔊</Txt>}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  target: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  badge: { position: 'absolute', bottom: -5, right: -3, width: 25, height: 25, borderRadius: 13,
    borderWidth: 2, borderColor: 'white', backgroundColor: theme.purpleLight, alignItems: 'center', justifyContent: 'center' },
  square: { width: 10, height: 10, borderRadius: 2, backgroundColor: 'white' },
});
