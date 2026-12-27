import { t } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { sound } from '../chime';
import { getCompanionName } from '../collections';
import { advance, clockText, countdown } from '../countdown';
import { theme } from '../theme';
import type { DayTask, Experience } from '../types';
import { CompanionArt } from './CompanionArt';
import { Sheet, Txt, common } from './ui';

export function FocusTimer({ task, experience, reduced, saving, close, complete }: {
  task: DayTask; experience: Experience; reduced: boolean; saving: boolean; close(): void; complete(): void;
}) {
  const total = task.minutes * 60000;
  const [timer, setTimer] = useState(() => countdown(total));
  const seconds = Math.ceil(timer.remainingMs / 1000);
  const running = timer.endAt !== null;
  const finished = seconds === 0;
  const last = useRef(seconds);

  useEffect(() => {
    const end = timer.endAt;
    if (end === null) return;
    function refresh() {
      if (Platform.OS === 'web' && document.hidden) return;
      const next = advance(countdown(total, end), Date.now(), 'tick');
      if (Math.ceil(next.remainingMs / 1000) !== last.current) setTimer(next);
    }
    const interval = setInterval(refresh, 150);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearInterval(interval); listener.remove(); };
  }, [timer.endAt, total]);

  useEffect(() => {
    if (seconds < last.current && seconds <= 3) sound.play(seconds ? 'timerTick' : 'timerEnd');
    last.current = seconds;
  }, [seconds]);

  function control(action: 'start' | 'pause' | 'reset') {
    sound.unlock();
    const next = action === 'reset' ? countdown(total) : advance(timer, Date.now(), action);
    if (next.remainingMs) sound.play(action === 'start' ? 'timerStart' : 'timerSoft');
    setTimer(next);
  }

  return <Sheet title={task.title} subtitle={t(`专注 ${task.minutes} 分钟 · 关闭面板将结束计时`, `${task.minutes} min focus · Closing this panel stops the timer`)} onClose={close} reducedMotion={reduced}>
    <View style={{ gap: 16 }}>
      <View style={{ backgroundColor: finished ? '#FFF4CD' : '#E7F8F5', borderRadius: 28, padding: 20, alignItems: 'center' }}>
        <CompanionArt kind={experience.collection} size={92}/>
        <Txt size={15} weight="700" color="#22685E">{finished ? t('时间到！你坚持到了最后！', 'Time’s up! You did it!') : running ? t(`${getCompanionName(experience)}陪你一起加油！`, `${getCompanionName(experience)} is cheering you on!`) : seconds === total / 1000 ? t('准备好了吗？', 'Ready to start?') : t('歇一歇，等你回来', 'Take a break. I’ll wait!')}</Txt>
        <Txt size={56} weight="800" style={{ fontVariant: ['tabular-nums'], lineHeight: 82 }}>{clockText(seconds)}</Txt>
        <View style={{ width: '100%', height: 12, borderRadius: 8, backgroundColor: '#FFFFFF' }}>
          <View style={{ width: `${100 * (1 - timer.remainingMs / total)}%`, height: 12, borderRadius: 8, backgroundColor: finished ? '#FFB739' : '#16B69C' }}/>
        </View>
      </View>
      <View style={[common.row, { gap: 12 }]}>
        <Pressable accessibilityRole="button" onPress={() => control('reset')} style={{ flex: 1, paddingVertical: 13, alignItems: 'center', borderRadius: 18, backgroundColor: theme.purpleLight }}>
          <Txt weight="700" color={theme.purpleDark}>{t('重置', 'Reset')}</Txt>
        </Pressable>
        {!finished && <Pressable accessibilityRole="button" onPress={() => control(running ? 'pause' : 'start')} style={{ flex: 2, paddingVertical: 13, alignItems: 'center', borderRadius: 18, backgroundColor: theme.purpleDark }}>
          <Txt weight="800" color="white">{running ? t('暂停', 'Pause') : timer.remainingMs === total ? t('开始计时', 'Start timer') : t('继续计时', 'Resume')}</Txt>
        </Pressable>}
      </View>
      <Pressable accessibilityRole="button" disabled={saving} onPress={complete} style={{ paddingVertical: 13, alignItems: 'center', borderRadius: 18, backgroundColor: finished ? '#FFD566' : '#F6F7FB' }}>
        <Txt size={16} weight="800" color={finished ? '#713C15' : theme.purpleDark}>{finished ? t('时间到！点这里打卡领星', 'Time’s up! Mark as done') : t('直接完成打卡', 'Mark as done now')}</Txt>
      </Pressable>
    </View>
  </Sheet>;
}
