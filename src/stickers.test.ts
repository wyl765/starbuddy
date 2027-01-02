import test from 'node:test';
import assert from 'node:assert/strict';
import { addBonus, addDays, createInitialData, getToday, openPack, packProgress, reconcile, redeemReward, setRestDay, toggleSticker, toggleTask } from './engine';
import { childData, migrate, toChild, updateActive } from './migration';
import { parseBackup, serializeBackup, validateData, validateFamily } from './validation';
import { catalog, moveSticker, resetPositions, stickerFrame, stickerLayout, stickers } from './stickers';

test('全幅贴纸兼容旧坐标，避开边缘和按钮并保留左上方空间', () => {
  const book = {unlockedIds:['rocket'],equippedIds:['rocket'],openedCount:1};
  for (const width of [288,358,560,940]) {
    const moved = moveSticker(book,'rocket',{x:2,y:-3});
    assert.deepEqual(stickerFrame(width,170,0,moved.positions?.rocket),{left:width-53,top:65});
    assert.deepEqual(stickerFrame(width,170,0,{x:0,y:0}),{left:9,top:9});
    assert.ok(stickerFrame(width,170,1).left > width * .65);
    assert.deepEqual(stickerFrame(width,202,0,{x:.5,y:.5}),{left:(width-44)/2,top:79});
  }
  assert.equal(moveSticker(book,'fox',{x:0,y:0}),book);
  assert.equal(moveSticker(book,'rocket',{x:NaN,y:0}),book);
  assert.equal(moveSticker(book,'rocket',{x:0,y:Infinity}),book);
  assert.deepEqual(stickerFrame(358,202,0,{x:1,y:NaN}),stickerFrame(358,202,0));
  assert.deepEqual(stickerFrame(358,202,0,{x:.31,y:0}),{left:93,top:9});
  for (const index of [0,1,2]) {
    const {left,top} = stickerFrame(290,108,index);
    assert.ok(left > 96 && top >= 60 && top + 44 <= 104);
  }
});

test('坐标随家庭备份往返，取下、复位与另一孩子相互独立', () => {
  const data = toggleSticker(toggleSticker(openPack(openPack(history(6),()=>0),()=>0),'rocket'),'moon');
  const family = migrate(data);
  family.children.push(toChild({...data,childName:'桃桃'},'second'));
  const changed = updateActive(family, d => ({...d,stickerBook:moveSticker(
    moveSticker(d.stickerBook!,'rocket',{x:.3,y:.75}),'moon',{x:1,y:0})}));
  const restored = migrate(parseBackup(serializeBackup(changed)));
  assert.deepEqual(restored,changed);
  assert.equal(restored.children[1].stickerBook.positions,undefined);
  const first = childData(restored);
  assert.deepEqual(resetPositions(first.stickerBook!),data.stickerBook);
  const removed = toggleSticker(first,'moon');
  assert.deepEqual(removed.stickerBook.positions,{rocket:{x:.3,y:.75}});
  assert.equal(toggleSticker(removed,'rocket').stickerBook.positions,undefined);
  for (const positions of [null,[],{fox:{x:0,y:0}},{rocket:{x:.5}},{rocket:{x:0,y:1,z:0}},
    ...[-1,1.01,NaN,Infinity,'0',null].map(x=>({rocket:{x,y:0}})),{rocket:{x:0,y:-1}}]) {
    const bad = {...first, stickerBook:{...first.stickerBook,positions}};
    assert.throws(()=>validateData(bad),/贴纸/);
    const backup = JSON.parse(serializeBackup(changed));
    backup.data.children[0].stickerBook.positions = positions;
    assert.throws(()=>parseBackup(JSON.stringify(backup)),/贴纸/);
  }
});

const today = getToday();
function history(days: number) {
  const data = reconcile(createInitialData('小柚', addDays(today, 1 - days)));
  for (const day of Object.values(data.days)) day.completedIds = day.tasks.map(t => t.id);
  return data;
}

test('见面礼只有一次，连续额外奖励和礼品屋兑换均不变更盲盒或贴纸', () => {
  const first = openPack(createInitialData('小柚'));
  assert.equal(first.stickerBook.openedCount, 1);
  const rich = addBonus(addBonus(first, today, 99, '鼓励'), today, 99, '再鼓励');
  const used = redeemReward(rich, 'sweet-treat');
  assert.deepEqual(packProgress(used), { totalCompletedTasks: 0, totalPerfectDays: 0, earnedPacks: 1, availablePacks: 0 });
  assert.deepEqual(used.stickerBook, first.stickerBook);
  assert.throws(() => openPack(used), /没有/);
});

test('第十项与第三次全勤独立计数，选做算打卡，休息日不计', () => {
  const data = history(3);
  const day = data.days[today];
  day.tasks[1].required = false;
  day.completedIds = ['reading'];
  assert.equal(packProgress(data).earnedPacks, 1);
  const ten = toggleTask(data, today, 'piano');
  assert.equal(packProgress(ten).earnedPacks, 2);
  const full = toggleTask(toggleTask(ten, today, 'exercise'), today, 'english');
  assert.equal(packProgress(full).earnedPacks, 3);
  assert.equal(packProgress(setRestDay(full, today, '旅行')).earnedPacks, 1);
});

test('撤销后保留贴纸，补回同一笔不重复发券', () => {
  const full = openPack(openPack(openPack(history(3))));
  const undo = toggleTask(full, today, 'reading');
  assert.equal(packProgress(undo).earnedPacks, 2);
  assert.equal(packProgress(undo).availablePacks, 0);
  assert.deepEqual(undo.stickerBook, full.stickerBook);
  assert.throws(() => openPack(toggleTask(undo, today, 'reading')), /没有/);
});

test('四组图鉴加权无放回，集齐后不可空抽', () => {
  assert.deepEqual(catalog.map(group => group.length), [6, 6, 6, 6]);
  assert.deepEqual([0, 1, 2].map(rank => stickers.filter(s => s.rank === rank).length), [16, 6, 2]);
  let data = history(40);
  assert.equal(openPack(data, () => 0.2).stickerBook.lastOpenedId, 'ufo');
  for (let i = 0; i < 24; i++) data = openPack(data);
  assert.equal(new Set(data.stickerBook?.unlockedIds).size, 24);
  assert.throws(() => openPack(data), /集齐/);
});

test('旧存档可继续贴上全部收藏，取下不影响其他贴纸，拒绝损坏备份', () => {
  let data = history(6);
  assert.throws(() => toggleSticker(data, 'rocket'), /没有/);
  for (let i = 0; i < 4; i++) data = openPack(data, () => 0);
  for (const id of ['rocket', 'moon', 'planet']) data = toggleSticker(data, id);
  const restored = childData(migrate(parseBackup(serializeBackup(data))));
  const next = toggleSticker(toggleSticker(restored, 'ufo'), 'moon');
  assert.deepEqual(validateData(next).stickerBook?.equippedIds, ['rocket', 'planet', 'ufo']);
  for (const bad of [{ equippedIds: ['rex'] }, { openedCount: 9 }, { unlockedIds: ['rocket', 'rocket'] }, { equippedIds: ['moon','moon'] }]) {
    assert.throws(() => validateData({ ...data, stickerBook: { ...data.stickerBook, ...bad } }), /贴纸/);
  }
  const ids = stickers.map(s => s.id);
  data.stickerBook = { unlockedIds:ids, equippedIds:[], openedCount:ids.length };
  for (const id of ids) data = toggleSticker(data,id);
  assert.deepEqual(childData(migrate(parseBackup(serializeBackup(data)))).stickerBook?.equippedIds,ids);
});

test('不同屏幕上全套贴纸和重合的旧坐标都避开伙伴、按钮和其他贴纸', () => {
  const ids = stickers.map(s => s.id);
  for (const [width,height,size,x] of [[288,202,76,20],[358,202,142,83],[640,264,204,173]]) {
    const y = height-size-4;
    for (const count of [4,6,12,ids.length]) {
      const frames = stickerLayout({width,height,size,x,y},{unlockedIds:ids,openedCount:ids.length,
        equippedIds:ids.slice(0,count), positions:{rocket:{x:.4,y:.7},moon:{x:.4,y:.7}}});
      assert.equal(frames.size,count);
      for (const [id,f] of frames) {
        assert.ok(f.left>=0 && f.top>=0 && f.left+f.size<=width && f.top+f.size<=height);
        assert.ok(f.left+f.size<=x || f.left>=x+size || f.top+f.size<=y);
        assert.ok(f.left+f.size<=width-212 || f.top>=56);
        for (const [other,g] of frames) if (id!==other)
          assert.ok(Math.abs(f.left-g.left)>=f.size || Math.abs(f.top-g.top)>=f.size);
      }
    }
  }
});

test('旧 v1/v2 快照折算且账本无损，多孩开盒和首页互相独立', () => {
  const old = redeemReward(history(6), 'sweet-treat');
  delete old.stickerBook;
  const family = migrate(parseBackup(serializeBackup(old)));
  family.children.push(toChild(createInitialData('小桃'), 'second'));
  const legacy = JSON.parse(serializeBackup(family));
  for (const child of legacy.data.children) delete child.stickerBook;
  const restored = validateFamily(parseBackup(JSON.stringify(legacy)));
  assert.deepEqual(restored, family);
  assert.deepEqual(childData(restored), { ...old, stickerBook: family.children[0].stickerBook });
  assert.equal(packProgress(childData(restored)).availablePacks, 5);
  const next = updateActive(restored, d => toggleSticker(openPack(d, () => 0), 'rocket'));
  assert.deepEqual(next.children[1], family.children[1]);
  assert.deepEqual(parseBackup(serializeBackup(next)), next);
});
