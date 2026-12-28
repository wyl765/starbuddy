import React, { useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { sound } from '../chime';
import { t } from '../i18n';
import { moveSticker, resetPositions, stickerFrame, stickers, stickerSize } from '../stickers';
import type { Experience, StickerBook } from '../types';
import { CompanionArt } from './CompanionArt';
import { Sky, StarBuddy } from './Sky';
import type { SaveBook } from './StickerAlbum';
import { StickerArt } from './StickerArt';
import { Button, common, Sheet, Txt } from './ui';

export type StickerScene = { x: number; y: number; width: number; height: number; skyWidth: number; level: number; collection: Experience['collection'] };

export function StickerCanvas({ book, scene, reduced, save, cancel, close }: {
  book: StickerBook; scene: StickerScene; reduced: boolean; save: SaveBook; cancel: () => void; close: () => void;
}) {
  const [draft, setDraft] = useState(book);
  const [available, setAvailable] = useState(0);
  const [active, setActive] = useState('');
  const [front, setFront] = useState('');
  const [error, setError] = useState('');
  const origin = useRef({ x: 0, y: 0 });
  const { height } = useWindowDimensions();
  const scale = Math.min(available / scene.width, Math.max(200, height * .45) / scene.height);
  const size = scene.width * scale;
  const { collection, level } = scene;

  function drag(id: string, event: GestureResponderEvent) {
    const { pageX, pageY } = event.nativeEvent;
    const x = (pageX - origin.current.x) / (scale * (scene.width - stickerSize));
    const y = (pageY - origin.current.y) / (scale * (scene.height - stickerSize));
    setDraft(previous => moveSticker(previous, id, { x, y }));
  }

  async function finish() {
    try {
      await save(data => ({ ...data, stickerBook: draft }));
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('贴纸保存失败，请重试。', 'Couldn’t save your sticker. Try again.'));
    }
  }

  return <Sheet title={t('贴纸装扮画布', 'Sticker canvas')} onClose={cancel} reducedMotion={reduced} scrollEnabled={!active}
    subtitle={t('拖动贴纸，松手放好。点下方贴纸可置顶。', 'Drag to move. Tap a sticker below to bring it forward.')}>
    <View style={{gap:12,alignItems:'stretch'}} onLayout={e => setAvailable(e.nativeEvent.layout.width)}>
      {scale > 0 && <View testID="sticker-canvas" style={{width:size,height:scene.height*scale,alignSelf:'center',
        borderRadius:24,overflow:'hidden',justifyContent:'center'}}>
        <View pointerEvents="none" style={{position:'absolute',left:-scene.x*scale,top:-scene.y*scale,
          width:scene.skyWidth*scale,height:(scene.height+2*scene.y)*scale}}>
          <Sky/>
        </View>
        <View pointerEvents="none">
          {collection === 'star' ? <StarBuddy size={size} level={level} reduced/> : <CompanionArt kind={collection} size={size}/>}
        </View>
        {draft.equippedIds.map((id, index) => {
          const { left, top } = stickerFrame(scene.width, scene.height, index, draft.positions?.[id]);
          const moving = active === id;
          return <View key={id} testID="canvas-sticker" accessible
            accessibilityLabel={t('拖动贴纸：', 'Drag sticker: ') + stickers.find(s => s.id === id)?.name}
            onStartShouldSetResponder={() => true}
            onResponderGrant={({nativeEvent}) => {
              origin.current = { x:nativeEvent.pageX-left*scale, y:nativeEvent.pageY-top*scale };
              setActive(id);
              setFront(id);
            }}
            onResponderMove={event => drag(id, event)}
            onResponderTerminationRequest={() => false}
            onResponderTerminate={() => setActive('')}
            onResponderRelease={() => { setActive(''); sound.play('chirp'); }}
            style={{position:'absolute',left:left*scale,top:top*scale,zIndex:front===id?1:0,
              ...(Platform.OS === 'web' && {touchAction:'none',cursor:'pointer',userSelect:'none'} as const),
              borderRadius:stickerSize*scale,boxShadow:moving?'0 6px 16px #30246755':undefined,
              transform:[{rotate:index===1?'13deg':'-12deg'},{scale:moving&&!reduced?1.08:1}]}}>
            <View pointerEvents="none"><StickerArt id={id} size={stickerSize*scale}/></View>
          </View>;
        })}
      </View>}
      <View style={[common.row,{justifyContent:'center',gap:12}]}>
        {draft.equippedIds.map(id => <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:front===id}}
          accessibilityLabel={t('选中贴纸：','Select sticker: ') + stickers.find(s => s.id === id)?.name}
          style={{padding:4,borderRadius:16,borderWidth:2,borderColor:front===id?'#6551be':'#efeaff',backgroundColor:'#f5f1ff'}}
          onPress={() => setFront(id)}><StickerArt id={id} size={38}/></Pressable>)}
      </View>
      {!!error && <Txt accessibilityRole="alert" color="#ac2648">{error}</Txt>}
      <Button variant="secondary" label={t('一键恢复默认','Reset positions')} onPress={() => { setDraft(resetPositions(draft)); setFront(''); }}/>
      <Button label={t('完成保存','Save positions')} onPress={finish}/>
    </View>
  </Sheet>;
}
