import { t } from '../i18n';
import React, { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { collections, getCompanionName } from '../collections';
import type { CompletionFeedback } from '../completion';
import type { AppData, Experience, Progress } from '../types';
import { packProgress } from '../engine';
import { stickerFrame, stickers, stickerSize } from '../stickers';
import { StickerAlbum, type SaveBook } from './StickerAlbum';
import { StickerArt } from './StickerArt';
import { Collectible, CollectionScene, CompanionArt } from './CompanionArt';
import { IconButton, Txt, common } from './ui';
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

function Decoration({ id, index, reduced, frame }: { id: string; index: number; reduced: boolean; frame: ReturnType<typeof stickerFrame> }) {
  const [tap, setTap] = useState(0);
  const transform = useBounce(tap, 0, reduced);
  return <Pressable testID="home-sticker" accessibilityRole="button" accessibilityLabel={`${t('首页贴纸：', 'Home sticker: ')}${stickers.find(s => s.id === id)?.name}`}
    onPress={() => { sound.play(index === 1 ? 'chirp' : 'purr'); setTap(n => n + 1); }}
    style={[{position:'absolute',transform:[{rotate:index===1?'13deg':'-12deg'}]},frame]}>
    <Animated.View style={{transform}}><StickerArt id={id} size={stickerSize}/></Animated.View>
  </Pressable>;
}

export function CompanionPanel({ data, saveBook, onMute, experience, feedback, reduced, onCustomize, resting, progress, remaining, onRewards }: {
  data: AppData; saveBook: SaveBook;
  onMute: (muted: boolean) => void;
  progress: Progress; remaining?: number; onRewards: () => void;
  experience: Experience; feedback: CompletionFeedback | null; reduced: boolean; onCustomize: () => void; resting: boolean;
}) {
  const [wave, setWave] = useState({ count: 0, afterFeedback: 0 });
  const [album, setAlbum] = useState(false);
  const [column, setColumn] = useState({ x:0, y:0, height:0 });
  const [skyWidth, setSkyWidth] = useState(0);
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
  const packs = data.stickerBook?.openedCount === stickers.length ? 0 : packProgress(data).availablePacks;
  const item = collections[experience.collection];
  const buddy = getCompanionName(experience);
  const greetings = [
    t('击掌！我们一起慢慢来。', 'High five! One step at a time.'),
    t('先挑一件你想做的小事吧。', 'Pick one little thing to try.'),
    t('休息一下，再出发也很好。', 'It’s okay to pause and try again.'),
  ];
  const message = resting ? t('今天好好休息，我们不着急。', 'Rest up today. No rush!')
    : feedback && wave.afterFeedback !== feedback.id ? t('这份认真，我看见啦！', 'I saw how hard you tried!')
    : wave.count ? greetings[(wave.count - 1) % greetings.length] : t('点点我，来个击掌吧！', 'Tap me for a high five!');
  return <View style={styles.companion}>
    <View onLayout={e => setSkyWidth(e.nativeEvent.layout.width)} style={[common.row,{justifyContent:'center',paddingHorizontal:mini?4:narrow?8:14,paddingVertical:mini?3:10,gap:mini?2:narrow?6:10}]}>
      <Sky/>
      <View onLayout={e => setColumn(e.nativeEvent.layout)} style={{width:size,alignSelf:'stretch',justifyContent:'center',minHeight:size}}>
      <Pressable accessibilityRole="button" accessibilityLabel={t(`和${buddy}击掌`, `High five ${buddy}`)} onPress={() => {
        sound.play(greeting(wave.count));
        setWave(previous => ({count:previous.count+1,afterFeedback:feedback?.id ?? 0}));
      }}>
        <Floating reduced={reduced} jump={wave.count + (feedback?.id ?? 0)}>
          {experience.collection === 'star' ? <StarBuddy size={size} reduced={reduced} level={level} happy={!!feedback?.daily}/> : <CompanionArt kind={experience.collection} size={size}/>}
        </Floating>
        {!!wave.count && !reduced && <Burst key={wave.count} hearts/>}
      </Pressable>
      {data.stickerBook?.equippedIds.map((id,index) => <Decoration key={id} id={id} index={index} reduced={reduced}
        frame={stickerFrame(size, column.height || size, index, data.stickerBook?.positions?.[id])}/>)}
      </View>
      <View style={{flex:1,maxWidth:340,gap:mini?3:9}}>
        <View style={{backgroundColor:'white',borderRadius:19,borderBottomLeftRadius:4,paddingHorizontal:mini?8:14,paddingVertical:mini?4:10}}>
          <Txt size={mini?13:17} weight="800" color={theme.purpleDark}>{t(`${buddy}陪着你`, buddy)}</Txt>
          <Txt size={mini?11:14} accessibilityLiveRegion="polite">{soundError || message}</Txt>
        </View>
        <View style={[common.row,{gap:narrow?4:6,flexWrap:width<360?'wrap':'nowrap'}]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('贴纸本', 'Stickers')} onPress={()=>{ sound.play('stamp'); setAlbum(true); }} style={[styles.customize,{backgroundColor:'#ffdf76',flexGrow:1.4,paddingHorizontal:5}]}>
            <Txt numberOfLines={1} size={mini?11:12} weight="800" color="#654020">{t('贴纸本', 'Stickers')}</Txt>
            {packs>0 && <View style={{position:'absolute',right:-3,top:-7,borderRadius:12,backgroundColor:'#ca284e',minWidth:19,alignItems:'center',paddingHorizontal:4}}>
              <Txt size={11} weight="800" color="white">{packs>99?'99+':packs}</Txt>
            </View>}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('装扮我的小世界', 'Customize my world')} onPress={onCustomize} style={[styles.customize,{flexGrow:1}]}>
            <Txt numberOfLines={1} size={mini?11:12} weight="700" color={theme.purpleDark}>{t('装扮', 'Dress Up')}</Txt>
          </Pressable>
          <View style={styles.customize}><IconButton icon={muted?'volume-x':'volume-2'} label={muted?t('开启音效', 'Turn sound on'):t('关闭音效', 'Turn sound off')} color={theme.purpleDark} onPress={()=>{
            onMute(!muted);
          }}/></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('试听音效', 'Test sound')} disabled={muted}
            style={[styles.customize,{opacity:muted?.55:1}]} onPress={()=>{
              const samples = ['chirp','combo4','jar','purr','victory','cheer'] as const;
              sound.play(samples[preview.current++ % samples.length]);
              setPreviewing(true);
              clearTimeout(previewTimer.current);
              previewTimer.current = setTimeout(() => setPreviewing(false), 850);
            }}>
            <Txt size={12} weight="700" color={theme.purpleDark}>{previewing && !muted && !soundError ? t('♫ 试听中', '♫ On') : t('试听', 'Test')}</Txt>
          </Pressable>
        </View>
        {Platform.OS === 'web' && !mini && <Txt size={11} color={theme.muted}>{t('听不到？请检查标签页静音和设备媒体音量。', 'No sound? Check tab and device volume.')}</Txt>}
      </View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={t('查看心愿进度', 'View wish progress')} onPress={onRewards} style={[common.between,{paddingHorizontal:mini?8:18,minHeight:44,flexWrap:'wrap'}]}>
      <View style={common.row}><Collectible kind={experience.collection} size={25}/><Txt weight="800" color={item.color}> × {progress.balance}</Txt></View>
      <Txt size={mini?11:14} weight="700" color="#a44d28">🔥 {t(`连续 ${progress.streak} 天`, progress.streak ? `${progress.streak}-day streak` : 'Start a streak')}</Txt>
      <Txt size={mini?11:13} weight="700" color={theme.purpleDark}>{remaining===undefined?t('选个心愿', 'Pick a wish'):remaining>0?t(`心愿还差 ${remaining} ${item.unit}`, `${remaining} to go`):t('心愿达成啦', 'Wish ready!')} ›</Txt>
    </Pressable>
    {album && <StickerAlbum data={data} save={saveBook} reduced={reduced} close={() => setAlbum(false)}
      scene={{...column,width:size,skyWidth,level,collection:experience.collection}}/>}
  </View>;
}

export function DailyHarvest({ feedback, experience, balance, reduced, onClose }: {
  feedback: CompletionFeedback; experience: Experience; balance: number; reduced: boolean; onClose: () => void;
}) {
  const [flight] = useState(() => new Animated.Value(0));
  const item = collections[experience.collection];
  const title = t('今天的小约定完成啦！', 'All done for today!');
  const reward = t(`+1 ${item.unit}${item.name}，已收入${item.container}`, `+1 ${item.shortName.toLowerCase()} in your ${item.container}`);
  const announcement = title + t('', ' ') + reward;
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
        <View style={{ flex: 1 }}><Txt size={15} weight="800" color={item.color}>{title}</Txt><Txt size={12} color={item.color} accessibilityLiveRegion="polite">{reward}</Txt></View>
      </View>
      <View style={{ height: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
        <Txt size={11} color={item.color}>{t('每一步努力，都算数。', 'Every step counts.')}</Txt>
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
    <View style={styles.dismiss}><IconButton icon="x" label={t('收起收获庆祝', 'Dismiss celebration')} onPress={onClose} color={item.color} /></View>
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
