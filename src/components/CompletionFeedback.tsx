import React, { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { collections, getCompanionName } from '../collections';
import type { CompletionFeedback } from '../completion';
import type { Experience, Progress } from '../types';
import { Collectible, CollectionScene, CompanionArt } from './CompanionArt';
import { IconButton, Sheet, Txt, common } from './ui';
import { Burst, Floating, Sky, StarBuddy } from './Sky';
import { sound } from '../chime';
import { greeting } from '../soundControl';
import { theme } from '../theme';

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
  return <Animated.View testID={event ? 'task-completion-feedback' : undefined} style={{ transform, zIndex: event ? 1 : 0 }}>{children}
    {!!event && !reduced && <Burst key={event}/>}
  </Animated.View>;
}

const greetings = ['击掌！我们一起慢慢来。', '先挑一件你想做的小事吧。', '休息一下，再出发也很好。'];

const stickers = [
  [0,'star','初见星宝'], [1,'flower','勇气花'], [3,'dinosaur','探险龙'],
  [5,'heart','暖心糖'], [7,'shell','海风铃'], [14,'gem','星光钻'],
] as const;

export function CompanionPanel({ onMute, experience, feedback, reduced, onCustomize, resting, progress, remaining, onRewards }: {
  onMute: (muted: boolean) => void;
  progress: Progress; remaining?: number; onRewards: () => void;
  experience: Experience; feedback: CompletionFeedback | null; reduced: boolean; onCustomize: () => void; resting: boolean;
}) {
  const [wave, setWave] = useState({ count: 0, afterFeedback: 0 });
  const [album, setAlbum] = useState(false);
  const muted = useSyncExternalStore(sound.subscribe, sound.isMuted);
  const soundError = useSyncExternalStore(sound.subscribe, sound.error);
  const preview = useRef(0);
  const [previewing, setPreviewing] = useState(false);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(previewTimer.current), []);
  const {width,height} = useWindowDimensions();
  const mini = height < 680 || width < 370;
  const narrow = width < 450;
  // Leave 230px for the full album label and three 44px touch targets.
  const size = mini ? 88 : narrow ? Math.min(138, width - 282) : width < 600 ? 138 : 164;
  const earned = progress.totalEarned;
  const level = [1, 5, 14].filter(n => earned >= n).length;
  const next = stickers.find(([n]) => n > earned);
  const item = collections[experience.collection];
  const message = resting ? '今天好好休息，我们不着急。' : feedback && wave.afterFeedback !== feedback.id ? '这份认真，我看见啦！' : wave.count ? greetings[(wave.count - 1) % greetings.length] : '点点我，来个击掌吧！';
  return <View style={styles.companion}>
    <View style={[common.row,{justifyContent:'center',paddingHorizontal:mini?4:narrow?8:14,paddingVertical:mini?3:10,gap:mini?2:narrow?6:10}]}>
      <Sky/>
      <Pressable accessibilityRole="button" accessibilityLabel={`和${getCompanionName(experience)}击掌`} onPress={() => {
        sound.play(greeting(wave.count));
        setWave(previous => ({count:previous.count+1,afterFeedback:feedback?.id ?? 0}));
      }}>
        <Floating reduced={reduced} jump={wave.count + (feedback?.id ?? 0)}>
          {experience.collection === 'star' ? <StarBuddy size={size} reduced={reduced} level={level} happy={!!feedback?.daily}/> : <CompanionArt kind={experience.collection} size={size}/>}
        </Floating>
        {!!wave.count && !reduced && <Burst key={wave.count} hearts/>}
      </Pressable>
      <View style={{flex:1,maxWidth:340,gap:mini?3:9}}>
        <View style={{backgroundColor:'white',borderRadius:19,borderBottomLeftRadius:4,paddingHorizontal:mini?8:14,paddingVertical:mini?4:10}}>
          <Txt size={mini?13:17} weight="800" color={theme.purpleDark}>{getCompanionName(experience)}陪着你</Txt>
          <Txt size={mini?11:14} accessibilityLiveRegion="polite">{soundError || message}</Txt>
        </View>
        <View style={[common.row,{gap:mini?4:6,flexWrap:'wrap'}]}>
          <Pressable accessibilityRole="button" accessibilityLabel="贴纸图鉴" onPress={()=>{ sound.play('stamp'); setAlbum(true); }} style={[styles.customize,{backgroundColor:'#ffdf76',flexGrow:1.4,paddingHorizontal:mini?6:8}]}>
            <Txt size={mini?11:13} weight="800" color="#654020">{width<370?'图鉴':narrow?'贴纸图鉴':'✦ 贴纸图鉴'}</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="装扮我的小世界" onPress={onCustomize} style={[styles.customize,{flexGrow:1}]}>
            <Txt size={mini?11:13} weight="700" color={theme.purpleDark}>装扮</Txt>
          </Pressable>
          <View style={styles.customize}><IconButton icon={muted?'volume-x':'volume-2'} label={muted?'开启音效':'关闭音效'} color={theme.purpleDark} onPress={()=>{
            onMute(!muted);
          }}/></View>
          <Pressable accessibilityRole="button" accessibilityLabel="试听音效" disabled={muted}
            style={[styles.customize,{opacity:muted?.55:1}]} onPress={()=>{
              const samples = ['chirp','combo4','jar','purr','victory','cheer'] as const;
              sound.play(samples[preview.current++ % samples.length]);
              setPreviewing(true);
              clearTimeout(previewTimer.current);
              previewTimer.current = setTimeout(() => setPreviewing(false), 850);
            }}>
            <Txt size={12} weight="700" color={theme.purpleDark}>{previewing && !muted && !soundError ? '♫ 试听中' : '试听'}</Txt>
          </Pressable>
        </View>
        {Platform.OS === 'web' && !mini && <Txt size={11} color={theme.muted}>听不到？请检查标签页静音和设备媒体音量。</Txt>}
      </View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="查看心愿进度" onPress={onRewards} style={[common.between,{paddingHorizontal:mini?8:18,minHeight:44,flexWrap:'wrap'}]}>
      <View style={common.row}><Collectible kind={experience.collection} size={25}/><Txt weight="800" color={item.color}> × {progress.balance}</Txt></View>
      <Txt size={mini?11:14} weight="700" color="#a44d28">🔥 连续 {progress.streak} 天</Txt>
      <Txt size={mini?11:13} weight="700" color={theme.purpleDark}>{remaining===undefined?'选个心愿':remaining>0?`心愿还差 ${remaining} ${item.unit}`:'心愿达成啦'} ›</Txt>
    </Pressable>
    {album && <Sheet title="贴纸图鉴" subtitle="每一份收获都会留下印记，兑换礼物不会用掉贴纸。" reducedMotion={reduced} onClose={()=>setAlbum(false)}>
      <View style={[common.row,{borderRadius:22,overflow:'hidden',padding:14,gap:12}]}>
        <Sky/><View><StarBuddy size={92} level={level}/></View>
        <View style={{flex:1,backgroundColor:'#fff',borderRadius:16,padding:10}}>
          <Txt weight="800" size={16}>星宝 · {['初生','披风','博士','皇冠'][level]}</Txt>
          <Txt size={13} color={theme.purpleDark}>{next ? `再收集 ${next[0]-earned} ${item.unit}${item.name}，就能点亮${next[2]}！`:'整片星空都亮啦！'}</Txt>
        </View>
      </View>
      <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:14,marginVertical:20}}>
        {stickers.map(([n,kind,name])=>{
          const open=earned>=n;
          return <Pressable key={kind} disabled={!open} accessibilityRole="button" accessibilityLabel={`${name}，${open?'已点亮':'未点亮'}`} onPress={()=>sound.play(n ? 'victory' : 'stamp')} style={{width:width<400?'48%':'31%',alignItems:'center',borderRadius:20,paddingVertical:14,gap:5,backgroundColor:collections[kind].bg,borderWidth:2,borderColor:open?collections[kind].accent:collections[kind].line}}>
            <View style={{opacity:open?1:.43}}><CompanionArt kind={kind} size={70}/></View>
            <Txt weight="800">{name}</Txt>
            <Txt size={12} color={open?theme.green:theme.muted}>{open?'✓ 已点亮':`累计 ${n} ${item.unit}`}</Txt>
          </Pressable>;
        })}
      </View>
    </Sheet>}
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
    const victory = setTimeout(() => sound.play('victory'), reduced ? 340 : 1690);
    if (reduced) return () => clearTimeout(victory);
    const animation = Animated.timing(flight, { toValue: 1, duration: 1500, useNativeDriver });
    const glide = setTimeout(() => sound.play('flight'), 350);
    animation.start(({ finished }) => { if (finished) sound.play('jar'); });
    return () => { clearTimeout(glide); clearTimeout(victory); animation.stop(); };
  }, [flight, reduced]);
  return <View testID="daily-harvest" pointerEvents="box-none" style={styles.harvest}>
    <View pointerEvents="box-none" style={{ width: '100%', maxWidth: 380 }}>
    <View pointerEvents="none" style={[styles.harvestCard, { backgroundColor: item.bg, borderColor: item.line }]}>
      <View style={[common.row, { paddingRight: 32, gap: 9 }]}>
        {experience.collection==='star'?<StarBuddy size={60} happy/>:<CompanionArt kind={experience.collection} size={54} />}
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
    {!reduced && <Burst/>}
    <View style={styles.dismiss}><IconButton icon="x" label="收起收获庆祝" onPress={onClose} color={item.color} /></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  companion: { borderRadius: 28, overflow:'hidden', backgroundColor:'#fff9ee', boxShadow:'0 5px 0 #e1dbea' },
  customize: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius:16,backgroundColor:'#fff',boxShadow:'0 3px 0 #55457933' },
  harvest: { position: 'absolute', bottom: 82, left: 16, right: 16, alignItems: 'center', zIndex: 20 },
  harvestCard: { padding: 12, borderWidth: 2, borderRadius: 25, boxShadow: '0 6px 24px rgba(63, 43, 78, 0.12)' },
  dismiss: { position: 'absolute', top: 6, right: 6 },
});
