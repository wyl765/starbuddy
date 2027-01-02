import { t } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { sound } from '../chime';
import { openPack, packProgress, toggleSticker } from '../engine';
import { catalog, emptyBook, rarities as getRarities, series as getSeries, stickerRule, stickers } from '../stickers';
import type { AppData } from '../types';
import { Burst } from './Sky';
import { StickerArt } from './StickerArt';
import { StickerCanvas, type StickerScene } from './StickerCanvas';
import { Button, common, Sheet, Txt } from './ui';

export type SaveBook = (change: (data: AppData) => AppData) => Promise<void>;
const colors = ['#6551be', '#16776b', '#af5427', '#b23969'];
const papers = ['#f1edff', '#e3f8f2', '#fff1da', '#ffeaf2'];
const shadows = ['#bcb4e2', '#92cdbf', '#eac18c', '#e5adc5'];
const useNativeDriver = Platform.OS !== 'web';

function Meter({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return <View style={{gap: 4}}>
    <View style={common.between}>
      <Txt size={12} weight="800">{label} {value % max}/{max}</Txt>
      <Txt size={11} color={color} weight="700">{t('→ +1 盲盒', '→ +1 pack')}</Txt>
    </View>
    <View style={{height: 8, borderRadius: 5, backgroundColor: '#e5e4f2'}}>
      <View style={{height: 8, borderRadius: 5, backgroundColor: color, width: `${value % max / max * 100}%`}}/>
    </View>
  </View>;
}

function Unwrap({ finish }: { finish: () => void }) {
  const [motion] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(motion, { toValue: 1, duration: 1050, useNativeDriver });
    animation.start(({ finished }) => { if (finished) finish(); });
    return () => animation.stop();
  }, [motion, finish]);
  return <View testID="unwrapping" style={[styles.stage, {backgroundColor:'#fff4d3'}]}>
    <Animated.View style={{transform:[
      { rotate: motion.interpolate({inputRange:[0,.2,.36,.5,.62,.72,.81,.9,1],outputRange:['0deg','-14deg','15deg','-15deg','14deg','-12deg','12deg','-8deg','0deg']}) },
      { scale: motion.interpolate({inputRange:[0,.75,1], outputRange:[.75,1,1.32]}) },
    ]}}>
      <StickerArt id="gift" size={156}/>
      <Burst/>
    </Animated.View>
    <Txt weight="800" size={18}>{t('咔哒，谁在里面？', 'Click! Who’s inside?')}</Txt>
  </View>;
}

export function StickerAlbum({ data, save, reduced, close, scene }: {
  scene: StickerScene;
  data: AppData; save: SaveBook; reduced: boolean; close: () => void;
}) {
  const book = data.stickerBook ?? emptyBook();
  const series = getSeries();
  const rarities = getRarities();
  const { availablePacks, totalCompletedTasks, totalPerfectDays, earnedPacks } = packProgress(data);
  const [selected, select] = useState('');
  const [editing, setEditing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const card = stickers.find(s => s.id === selected);
  const equipped = book.equippedIds.includes(selected);
  const full = book.openedCount === stickers.length;
  const finish = React.useCallback(() => {
    setOpening(false);
    sound.play(card?.rank ? 'victory' : 'cheer');
  }, [card]);

  async function change(id?: string) {
    if (busy.current) return;
    busy.current = true;
    setError('');
    try {
      if (id) {
        await save(d => toggleSticker(d, id));
        sound.play(equipped ? 'undo' : 'stamp');
      } else {
        sound.play('flight');
        let drawn = '';
        await save(d => {
          const next = openPack(d);
          drawn = next.stickerBook.lastOpenedId;
          return next;
        });
        select(drawn);
        setFresh(true);
        setOpening(!reduced);
        if (reduced) sound.play('cheer');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('贴纸保存失败，请重试。', 'Couldn’t save your sticker. Try again.'));
    } finally {
      busy.current = false;
    }
  }
  const warning = !!error && <Txt accessibilityRole="alert" color="#ac2648">{error}</Txt>;
  if (editing) return <StickerCanvas book={book} scene={scene} reduced={reduced} save={save}
    cancel={() => setEditing(false)} close={close}/>;
  if (card) {
    const gold = card.rank > 0;
    return <Sheet key="detail" title={opening ? t('惊喜正在路上', 'Here comes a surprise!') : fresh ? t('拆到新贴纸啦！', 'A new sticker!') : t('我的贴纸', 'My sticker')} onClose={close} reducedMotion={reduced}>
      {opening ? <Unwrap finish={finish}/> : <View style={{gap:14}}>
        <View testID="sticker-detail" style={[styles.stage, { backgroundColor:gold?'#fff1c4':'#ebf5ff' }]}>
          <Txt weight="800" color={gold?'#944511':'#5241a0'}>{'★'.repeat(card.rank + 1)}　{rarities[card.rank]}</Txt>
          <View style={{borderRadius:100,backgroundColor:gold?'#ffdf77':'#d5e8ff',boxShadow:gold?'0 0 28px #ffbc23':'0 0 20px #fff'}}>
            <StickerArt id={card.id} size={166}/>
            {fresh && !reduced && <Burst/>}
          </View>
          <Txt weight="800" size={23}>{card.name}</Txt>
          <Txt size={13} style={{textAlign:'center'}}>{card.story}</Txt>
          <Txt weight="700" size={12}>{full ? t('全图鉴大满贯🏆', 'Collection complete! 🏆') : `${t('收集进度', 'Collected')} ${book.openedCount} / ${stickers.length}`}</Txt>
        </View>
        {warning}
        <Button label={equipped?t('从首页取下', 'Remove from home'):t('贴到首页', 'Add to home')} onPress={() => change(card.id)}/>
        <Button variant="secondary" label={t('回到贴纸本', 'Back to album')} onPress={() => { select(''); setFresh(false); setError(''); }}/>
      </View>}
    </Sheet>;
  }
  return <Sheet key="album" title={t('盲盒贴纸收集本', 'Sticker album')} reducedMotion={reduced} onClose={close}>
    <View style={{gap: 12}}>
      <View style={{padding:14,borderRadius:22,backgroundColor:'#352876',gap:10}}>
        <View style={[common.row,{gap:12}]}>
          <StickerArt id="gift" size={70}/>
          <View style={{flex:1}}>
            <Txt color="#ffde80" weight="800" size={12}>{full?t('全图鉴大满贯🏆', 'Collection complete! 🏆'):book.openedCount?t('我的收藏 ✦', 'My collection ✦'):t('新手见面礼 ✦', 'Welcome gift ✦')}</Txt>
            <Txt color="white" size={25} weight="800">{book.openedCount} / {stickers.length}</Txt>
          </View>
        </View>
        {!full && <Pressable accessibilityRole="button" disabled={!availablePacks} onPress={() => change()}
          style={{backgroundColor:availablePacks?'#ffda62':'#ded8ff',borderRadius:15,paddingVertical:11,alignItems:'center',boxShadow:'0 3px 0 #191045'}}>
          <Txt weight="800" size={15} color="#432453">🎁 {t(`拆盲盒（可拆 ${availablePacks} 个）`, availablePacks ? `Open pack (${availablePacks} available)` : 'No packs left')}</Txt>
        </Pressable>}
      </View>
      {warning}
      {!!book.equippedIds.length && <View style={{backgroundColor:'#f1edff',padding:10,borderRadius:20,gap:6}}>
        <View style={common.between}>
          <Txt weight="800" size={13}>{t('已装扮', 'On home')} · {book.equippedIds.length}</Txt>
          <Button label={t('调整位置','Arrange')} onPress={() => setEditing(true)}/>
        </View>
        <View style={[common.row,{flexWrap:'wrap',gap:4}]}>
          {book.equippedIds.map(id => <Pressable key={id} accessibilityRole="button"
            accessibilityLabel={t('查看首页贴纸：','View home sticker: ') + stickers.find(s => s.id === id)?.name}
            style={{padding:4,borderRadius:14,backgroundColor:'white'}} onPress={() => select(id)}>
            <StickerArt id={id} size={36}/>
          </Pressable>)}
        </View>
      </View>}
      {!full && <View style={{gap:8,paddingHorizontal:4}}>
        <Meter label={t('任务打卡', 'Tasks finished')} value={totalCompletedTasks} max={10} color="#684ac5"/>
        <Meter label={t('全勤天数', 'Perfect days')} value={totalPerfectDays} max={3} color="#10766d"/>
        {earnedPacks < book.openedCount && <Txt size={12}>{t(`贴纸都还在！补回 ${book.openedCount - earnedPacks} 盒进度后再赚新盒。`, `Your stickers are safe! Catch up on ${book.openedCount - earnedPacks} ${book.openedCount - earnedPacks === 1 ? 'pack' : 'packs'} before earning more.`)}</Txt>}
      </View>}
      {catalog.map((group, i) => <View key={series[i]} style={{gap:9,marginTop:6}}>
        <View style={common.between}>
          <Txt weight="800" size={16} color={colors[i]}>0{i+1}　{series[i]}</Txt>
          <Txt size={12} color={colors[i]} weight="700">{group.filter(s => book.unlockedIds.includes(s.id)).length} / 6</Txt>
        </View>
        <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:9}}>
          {group.map(s => {
            const owned = book.unlockedIds.includes(s.id);
            const worn = book.equippedIds.includes(s.id);
            return <Pressable key={s.id} disabled={!owned} accessibilityRole="button"
              accessibilityLabel={`${owned?s.name:t('神秘贴纸', 'Mystery sticker')}${t('，', ', ')}${rarities[s.rank]}`}
              onPress={() => { sound.play(s.rank?'chirp':'purr'); select(s.id); }}
              style={[styles.slot,{backgroundColor:papers[i],borderColor:worn?colors[i]:papers[i]}]}>
              <StickerArt id={s.id} size={62} shade={owned?undefined:shadows[i]}/>
              <Txt size={11} weight="800" color={colors[i]} style={{textAlign:'center'}}>{owned?s.name:'★'.repeat(s.rank+1)}</Txt>
              {owned && <Txt size={10} color={colors[i]}>{worn?t('✓ 首页 ', '✓ Home '):''}{'★'.repeat(s.rank+1)}</Txt>}
            </Pressable>;
          })}
        </View>
      </View>)}
      <Txt size={12}>{t('★ 普通　★★ 闪耀稀有　★★★ 隐藏彩蛋', '★ Common  ★★ Rare  ★★★ Secret')}</Txt>
      <Txt size={12}>{stickerRule()} {t('每盒都是新贴纸。解锁的贴纸都能贴到首页，每款一张。点已装扮的贴纸就能取下。', 'Every pack has a new sticker. Add all your unlocked stickers to home, one of each. Tap one under On home to remove it.')}</Txt>
    </View>
  </Sheet>;
}

const styles = StyleSheet.create({
  stage: { minHeight:330, padding:14, gap:9, alignItems:'center', justifyContent:'center', borderRadius:24 },
  slot: { width:'31.5%', alignItems:'center', justifyContent:'center', borderRadius:17, paddingVertical:5, borderWidth:2 },
});
