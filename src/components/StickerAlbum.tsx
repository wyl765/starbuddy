import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { sound } from '../chime';
import { openPack, packProgress, toggleSticker } from '../engine';
import { catalog, emptyBook, rarities, series, stickerRule, stickers } from '../stickers';
import type { AppData } from '../types';
import { Burst } from './Sky';
import { StickerArt } from './StickerArt';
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
      <Txt size={11} color={color} weight="700">→ +1 盲盒</Txt>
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
    <Txt weight="800" size={18}>咔哒，谁在里面？</Txt>
  </View>;
}

export function StickerAlbum({ data, save, reduced, close }: {
  data: AppData; save: SaveBook; reduced: boolean; close: () => void;
}) {
  const book = data.stickerBook ?? emptyBook();
  const { availablePacks, totalCompletedTasks, totalPerfectDays, earnedPacks } = packProgress(data);
  const [selected, select] = useState('');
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
      setError(e instanceof Error ? e.message : '贴纸保存失败，请重试。');
    } finally {
      busy.current = false;
    }
  }
  const warning = !!error && <Txt accessibilityRole="alert" color="#ac2648">{error}</Txt>;
  if (card) {
    const gold = card.rank > 0;
    const limit = !equipped && book.equippedIds.length === 3;
    return <Sheet key="detail" title={opening ? '惊喜正在路上' : fresh ? '拆到新贴纸啦！' : '我的贴纸'} onClose={close} reducedMotion={reduced}>
      {opening ? <Unwrap finish={finish}/> : <View style={{gap:14}}>
        <View testID="sticker-detail" style={[styles.stage, { backgroundColor:gold?'#fff1c4':'#ebf5ff' }]}>
          <Txt weight="800" color={gold?'#944511':'#5241a0'}>{'★'.repeat(card.rank + 1)}　{rarities[card.rank]}</Txt>
          <View style={{borderRadius:100,backgroundColor:gold?'#ffdf77':'#d5e8ff',boxShadow:gold?'0 0 28px #ffbc23':'0 0 20px #fff'}}>
            <StickerArt id={card.id} size={166}/>
            {fresh && !reduced && <Burst/>}
          </View>
          <Txt weight="800" size={23}>{card.name}</Txt>
          <Txt size={13}>{card.story}</Txt>
          <Txt weight="700" size={12}>{full ? '全图鉴大满贯🏆' : `收集进度 ${book.openedCount} / 24`}</Txt>
        </View>
        {warning}
        <Button disabled={limit} label={limit?'首页已满，先取下一张':equipped?'从首页取下':'贴到首页'} onPress={() => change(card.id)}/>
        <Button variant="secondary" label="回到贴纸本" onPress={() => { select(''); setFresh(false); setError(''); }}/>
      </View>}
    </Sheet>;
  }
  return <Sheet key="album" title="盲盒贴纸收集本" reducedMotion={reduced} onClose={close}>
    <View style={{gap: 12}}>
      <View style={{padding:14,borderRadius:22,backgroundColor:'#352876',gap:10}}>
        <View style={[common.row,{gap:12}]}>
          <StickerArt id="gift" size={70}/>
          <View>
            <Txt color="#ffde80" weight="800" size={12}>{full?'全图鉴大满贯🏆':book.openedCount?'我的收藏 ✦':'新手见面礼 ✦'}</Txt>
            <Txt color="white" size={25} weight="800">{book.openedCount} / 24</Txt>
          </View>
        </View>
        {!full && <Pressable accessibilityRole="button" disabled={!availablePacks} onPress={() => change()}
          style={{backgroundColor:availablePacks?'#ffda62':'#ded8ff',borderRadius:15,paddingVertical:11,alignItems:'center',boxShadow:'0 3px 0 #191045'}}>
          <Txt weight="800" size={15} color="#432453">🎁 拆盲盒（可拆 {availablePacks} 个）</Txt>
        </Pressable>}
      </View>
      {warning}
      {!full && <View style={{gap:8,paddingHorizontal:4}}>
        <Meter label="任务打卡" value={totalCompletedTasks} max={10} color="#684ac5"/>
        <Meter label="全勤天数" value={totalPerfectDays} max={3} color="#10766d"/>
        {earnedPacks < book.openedCount && <Txt size={12}>贴纸都还在！补回 {book.openedCount - earnedPacks} 盒进度后再赚新盒。</Txt>}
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
              accessibilityLabel={`${owned?s.name:'神秘贴纸'}，${rarities[s.rank]}`}
              onPress={() => { sound.play(s.rank?'chirp':'purr'); select(s.id); }}
              style={[styles.slot,{backgroundColor:papers[i],borderColor:worn?colors[i]:papers[i]}]}>
              <StickerArt id={s.id} size={62} shade={owned?undefined:shadows[i]}/>
              <Txt size={11} weight="800" color={colors[i]}>{owned?s.name:'★'.repeat(s.rank+1)}</Txt>
              {owned && <Txt size={10} color={colors[i]}>{worn?'✓ 首页 ':''}{'★'.repeat(s.rank+1)}</Txt>}
            </Pressable>;
          })}
        </View>
      </View>)}
      <Txt size={12}>★ 普通　★★ 闪耀稀有　★★★ 隐藏彩蛋</Txt>
      <Txt size={12}>{stickerRule} 每盒都是新贴纸，点亮后最多可贴 3 张到首页。</Txt>
    </View>
  </Sheet>;
}

const styles = StyleSheet.create({
  stage: { minHeight:330, padding:14, gap:9, alignItems:'center', justifyContent:'center', borderRadius:24 },
  slot: { width:'31.5%', alignItems:'center', justifyContent:'center', borderRadius:17, paddingVertical:5, borderWidth:2 },
});
