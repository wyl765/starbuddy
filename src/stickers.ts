import type { StickerBook, StickerPosition } from './types';
import { t, isEnglish } from './i18n';

export const series = () => isEnglish() ? ['Space Adventures', 'Dino Park', 'Forest Friends', 'Everyday Fun'] : ['太空奇遇', '恐龙乐园', '森林萌宠', '活力日常'];
export const rarities = () => isEnglish() ? ['Common', 'Rare', 'Secret'] : ['普通', '闪耀稀有', '隐藏彩蛋'];
export const stickerRule = () => t('每人先送 1 盒。累计打卡 10 次、全勤 3 天各得 1 盒，不用连续。额外奖励和兑换都不影响盲盒。',
  'Everyone starts with 1 pack. Earn a pack for every 10 tasks you finish and another for every 3 days you finish all required tasks. No streak needed. Bonuses and redemptions don’t affect packs.');

function card(id: string, name: string, story: string, enName: string, enStory: string, rank: 0 | 1 | 2 = 0) {
  return { id, get name() { return t(name, enName); }, get story() { return t(story, enStory); }, rank };
}

export const catalog = [
  [
    card('rocket', '汽水火箭', '摇一摇，柠檬汽水送我上天！', 'Soda Rocket', 'Shake me up and lemon fizz sends me flying!'),
    card('moon', '奶酪弯月', '谁偷偷咬了一大口月亮？', 'Cheese Moon', 'Who took a big bite out of the moon?'),
    card('planet', '桃桃土星', '我的呼啦圈，转了四十亿年。', 'Peachy Saturn', 'I’ve kept my hula hoop spinning for four billion years.'),
    card('ufo', '布丁飞碟', '降落之前，请先准备一把小勺。', 'Pudding UFO', 'Have a little spoon ready before I land!'),
    card('comet', '彩虹流星', '跑得太快，把彩虹拉成了尾巴！', 'Rainbow Comet', 'I ran so fast that a rainbow became my tail!', 1),
    card('cosmo', '星际猫长', '喵星来电，邀请你去银河钓鱼。', 'Captain Cat', 'Calling from Planet Meow! Let’s fish in the Milky Way.', 2),
  ],
  [
    card('long', '薄荷长颈龙', '树梢的嫩叶，是我的早餐。', 'Minty Dino', 'Tender leaves at the treetops are my breakfast.'),
    card('egg', '蛋壳咔咔', '嘘，今天是我第一次看世界！', 'Crackle', 'Shh! It’s my first peek at the world!'),
    card('rex', '橘子霸王龙', '手短也能给你大大的拥抱。', 'Orange Rex', 'Short arms, big hugs!'),
    card('plate', '西瓜剑龙', '背上的西瓜片，可不是点心哦。', 'Melon Stego', 'Those melon slices on my back aren’t snacks!'),
    card('horn', '糖角三角龙', '三只尖角，刚好挂三盏小灯。', 'Candy Trike', 'Three pointy horns, just right for three little lanterns.', 1),
    card('wing', '晚霞翼龙', '翅膀一扇，天空就变成橘子色。', 'Sunset Wings', 'One flap and the whole sky turns orange.', 1),
  ],
  [
    card('fox', '枫叶小狐', '尾巴一扫，秋天就来啦。', 'Maple Fox', 'One swish of my tail and autumn is here!'),
    card('bunny', '棉花兔', '长耳朵收到了春天的广播。', 'Cotton Bunny', 'My long ears just picked up the spring forecast.'),
    card('bear', '蜜糖熊', '我的口袋里藏着一罐阳光。', 'Honey Bear', 'I’ve got a jar of sunshine in my pocket.'),
    card('frog', '荷叶呱呱', '雨滴打拍子，我来唱主歌。', 'Lily Pad Frog', 'Raindrops keep the beat while I sing the tune.'),
    card('owl', '月光小鸮', '夜里不睡，在帮星星点名。', 'Moonlit Owl', 'I stay up late to count the stars.', 1),
    card('deer', '花冠小鹿', '走过的每个脚印都开出了花。', 'Flower Fawn', 'Flowers bloom in every footprint I leave.', 2),
  ],
  [
    card('book', '故事口袋', '翻一页，就闯进一座新城堡。', 'Story Pocket', 'Turn the page and step into a new castle.'),
    card('ball', '足球蹦蹦', '草地是我最爱的蹦蹦床。', 'Bouncy Ball', 'Grass is my favorite trampoline!'),
    card('juice', '早安果汁', '吸一口，今天也元气满满！', 'Sunrise Juice', 'One sip and I’m ready for the day!'),
    card('bag', '探险书包', '铅笔和橡皮都坐好了吗？', 'Explorer Pack', 'Pencils and erasers, are you all buckled in?'),
    card('skate', '闪电轮滑鞋', '脚底装上风，一溜烟就到家。', 'Flash Skates', 'With the wind at my feet, I’m home in a flash!', 1),
    card('music', '节拍耳机', '把心跳调成最喜欢的节拍。', 'Beat Buds', 'I tune my heartbeat to my favorite beat.', 1),
  ],
];
export const stickers = catalog.flat();
export const emptyBook = (): StickerBook => ({ unlockedIds: [], equippedIds: [], openedCount: 0 });

export const stickerSize = 44;
export function validAxis(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

export const stageTools = { width: 200, height: 44, inset: 12 };
const defaults = [{ x: .14, y: .46 }, { x: .84, y: .66 }, { x: .25, y: .85 }];
const compactDefaults = [{ x: .46, y: 1 }, { x: .89, y: 1 }, { x: .68, y: 1 }];

// Keep stored travel normalized; only project into the safe area at display time.
export function stickerFrame(width: number, height: number, index: number, point?: StickerPosition, size = stickerSize) {
  const dx = Math.max(0, width - size);
  const dy = Math.max(0, height - size);
  const layout = height < 130 ? compactDefaults : defaults;
  const {x,y} = point && validAxis(point.x) && validAxis(point.y) ? point : layout[index] ?? layout[0];
  const inset = Math.min(9, dx / 2, Math.max(0, (dy - stageTools.inset - stageTools.height) / 2));
  let left = Math.max(inset, Math.min(dx - inset, x * dx));
  let top = Math.max(inset, Math.min(dy - inset, y * dy));
  const beside = dx - stageTools.inset - stageTools.width - inset;
  const below = stageTools.inset + stageTools.height + inset;
  if (left > beside && top < below) {
    if (beside >= inset && left - beside < below - top) left = beside;
    else top = Math.min(dy - inset, below);
  }
  return {left,top};
}

type Stage = { width: number; height: number; x: number; y: number; size: number };

export function stickerLayout(scene: Stage, book: StickerBook) {
  const {width, height, x, y, size: buddy} = scene;
  const ids = book.equippedIds;
  const frames = new Map<string, {left:number; top:number; size:number}>();
  if (!width || !ids.length) return frames;
  const below = stageTools.inset + stageTools.height + 6;
  const margin = 7;
  // Reserve a distinct fallback slot for each sticker before applying free-form positions.
  function slotsFor(size: number) {
    const slots: {left:number; top:number}[] = [];
    function fill(left: number, top: number, right: number, bottom: number) {
      const cols = Math.floor((right-left+6)/(size+6));
      const rows = Math.floor((bottom-top+6)/(size+6));
      for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
        slots.push({left:left+(c+.5)*(right-left+6)/cols-(size+6)/2,
          top:top+(r+.5)*(bottom-top+6)/rows-(size+6)/2});
      }
    }
    fill(margin, below, x-margin, height-margin);
    fill(x+buddy+margin, below, width-margin, height-margin);
    fill(margin, margin, width-stageTools.width-stageTools.inset-margin, Math.min(y-margin,below-6));
    return slots;
  }
  let size = stickerSize;
  let slots = slotsFor(size);
  while (slots.length < ids.length && size > 8) slots = slotsFor(size -= 2);
  const ordered = [...ids].sort((a,b) => Number(!!book.positions?.[b])-Number(!!book.positions?.[a]));
  for (const id of ordered) {
    const index = ids.indexOf(id);
    const target = stickerFrame(width,height,index,book.positions?.[id],size);
    const distance = (slot: typeof target) => Math.hypot(slot.left-target.left,slot.top-target.top);
    const slot = index < defaults.length || book.positions?.[id]
      ? slots.sort((a,b) => distance(a)-distance(b)).shift()
      : slots.splice(index % 2 ? slots.length-1 : 0,1)[0];
    if (slot) frames.set(id,{...slot,size});
  }
  for (const id of ordered) {
    const point = book.positions?.[id];
    if (!point) continue;
    const {left,top} = stickerFrame(width,height,0,point,size);
    if (left+size+6 > x && left < x+buddy+6 && top+size+6 > y) continue;
    if ([...frames].some(([other,f]) => other !== id && Math.abs(f.left-left)<size+6 && Math.abs(f.top-top)<size+6)) continue;
    frames.set(id,{left,top,size});
  }
  return frames;
}

export function moveSticker(book: StickerBook, id: string, point: StickerPosition): StickerBook {
  if (!book.equippedIds.includes(id) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return book;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return { ...book, positions: { ...book.positions, [id]: { x: clamp(point.x), y: clamp(point.y) } } };
}

export function resetPositions(book: StickerBook): StickerBook {
  const next = { ...book };
  delete next.positions;
  return next;
}

export function drawSticker(book: StickerBook, random = Math.random) {
  const pool = stickers.filter(s => !book.unlockedIds.includes(s.id));
  const weight = [6, 3, 1];
  let ticket = random() * pool.reduce((sum, s) => sum + weight[s.rank], 0);
  for (const sticker of pool) {
    ticket -= weight[sticker.rank];
    if (ticket < 0) return sticker;
  }
  throw new Error(t('贴纸已集齐！', 'You’ve collected every sticker!'));
}
