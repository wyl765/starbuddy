import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { collections, getCompanionName } from '../collections';
import type { CompletionFeedback } from '../completion';
import type { Experience } from '../types';
import { Collectible, CollectionScene, CompanionArt } from './CompanionArt';
import { Icon, IconButton, Txt, common } from './ui';

const useNativeDriver = Platform.OS !== 'web';

function useBounce(trigger: number, wave: number, reduced: boolean) {
  const [scale] = useState(() => new Animated.Value(1));
  const previous = useRef({ trigger, wave });
  useEffect(() => {
    const fresh = trigger > previous.current.trigger || wave > previous.current.wave;
    previous.current = { trigger, wave };
    if (!fresh || reduced) return;
    scale.setValue(1);
    const animation = Animated.sequence([
      Animated.timing(scale, { toValue: 1.06, duration: 160, useNativeDriver }),
      Animated.spring(scale, { toValue: 1, speed: 20, bounciness: 8, useNativeDriver }),
    ]);
    animation.start();
    return () => { animation.stop(); scale.setValue(1); };
  }, [trigger, wave, reduced, scale]);
  return reduced ? undefined : [{ scale }];
}

export function TaskPulse({ children, event, reduced }: { children: ReactNode; event: number; reduced: boolean }) {
  const transform = useBounce(event, 0, reduced);
  return <Animated.View testID={event ? 'task-completion-feedback' : undefined} style={{ transform }}>{children}</Animated.View>;
}

const greetings = ['击掌！我们一起慢慢来。', '先挑一件你想做的小事吧。', '休息一下，再出发也很好。'];

export function CompanionPanel({ experience, feedback, reduced, onCustomize, resting }: {
  experience: Experience; feedback: CompletionFeedback | null; reduced: boolean; onCustomize: () => void; resting: boolean;
}) {
  const [wave, setWave] = useState({ count: 0, afterFeedback: 0 });
  const transform = useBounce(feedback?.id ?? 0, wave.count, reduced);
  const item = collections[experience.collection];
  return <View style={[styles.companion, { backgroundColor: item.bg, borderColor: item.line }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`和${getCompanionName(experience)}击掌`} onPress={() => setWave((previous) => ({ count: previous.count + 1, afterFeedback: feedback?.id ?? 0 }))} style={{ width: 66, height: 68, justifyContent: 'center' }}>
      <Animated.View style={{ transform }}><CompanionArt kind={experience.collection} size={66} /></Animated.View>
    </Pressable>
    <View style={{ flex: 1, gap: 2 }}>
      <Txt size={13} weight="800" color={item.color}>{getCompanionName(experience)}陪着你</Txt>
      <Txt size={11} color={item.color} accessibilityLiveRegion="polite">{resting ? '今天好好休息，我们不着急。' : feedback && wave.afterFeedback !== feedback.id ? '这份认真，我看见啦！' : wave.count ? greetings[(wave.count - 1) % greetings.length] : '点点我击掌，再选一件小事吧。'}</Txt>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="装扮我的小世界" onPress={onCustomize} style={styles.customize}>
      <Icon name="edit-3" color={item.color} size={16} /><Txt size={11} weight="700" color={item.color}>装扮</Txt>
    </Pressable>
  </View>;
}

export function DailyHarvest({ feedback, experience, balance, reduced, onClose }: {
  feedback: CompletionFeedback; experience: Experience; balance: number; reduced: boolean; onClose: () => void;
}) {
  const [flight] = useState(() => new Animated.Value(0));
  const item = collections[experience.collection];
  const announcement = `今天的小约定完成啦！+1 ${item.unit}${item.name}，已收入${item.container}`;
  const close = useRef(onClose);
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(announcement);
  }, [feedback.id, announcement]);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const timer = setTimeout(() => close.current(), reduced ? 3500 : 2600);
    return () => clearTimeout(timer);
  }, [feedback.id, reduced]);
  useEffect(() => {
    if (reduced) return;
    const animation = Animated.timing(flight, { toValue: 1, duration: 1500, useNativeDriver });
    animation.start();
    return () => animation.stop();
  }, [flight, reduced]);
  return <View testID="daily-harvest" pointerEvents="box-none" style={styles.harvest}>
    <View pointerEvents="box-none" style={{ width: '100%', maxWidth: 380 }}>
    <View pointerEvents="none" style={[styles.harvestCard, { backgroundColor: item.bg, borderColor: item.line }]}>
      <View style={[common.row, { paddingRight: 32, gap: 9 }]}>
        <CompanionArt kind={experience.collection} size={54} />
        <View style={{ flex: 1 }}><Txt size={15} weight="800" color={item.color}>今天的小约定完成啦！</Txt><Txt size={12} color={item.color} accessibilityLiveRegion="polite">+1 {item.unit}{item.name}，已收入{item.container}</Txt></View>
      </View>
      <View style={{ height: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
        <Txt size={11} color={item.color}>每一步努力，都算数。</Txt>
        <CollectionScene kind={experience.collection} balance={balance} size={100} />
        {!reduced && <Animated.View testID="harvest-flight" style={{ position: 'absolute', right: 56, top: 20, opacity: flight.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }), transform: [
          { translateX: flight.interpolate({ inputRange: [0, 1], outputRange: [-140, 0] }) },
          { translateY: flight.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-5, -30, 5] }) },
          { scale: flight.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.3, 0.6] }) },
          { rotate: flight.interpolate({ inputRange: [0, 1], outputRange: ['-20deg', '15deg'] }) },
        ] }}><Collectible kind={experience.collection} size={30} /></Animated.View>}
      </View>
    </View>
    <View style={styles.dismiss}><IconButton icon="x" label="收起收获庆祝" onPress={onClose} color={item.color} /></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  companion: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 20, borderWidth: 1, gap: 8 },
  customize: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
  harvest: { position: 'absolute', bottom: 82, left: 16, right: 16, alignItems: 'center', zIndex: 20 },
  harvestCard: { padding: 12, borderWidth: 2, borderRadius: 25, boxShadow: '0 6px 24px rgba(63, 43, 78, 0.12)' },
  dismiss: { position: 'absolute', top: 6, right: 6 },
});
