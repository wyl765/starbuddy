import type { StickerBook } from './types';

export const series = ['太空奇遇', '恐龙乐园', '森林萌宠', '活力日常'] as const;
export const rarities = ['普通', '闪耀稀有', '隐藏彩蛋'] as const;
export const stickerRule = '每人先送 1 盒。累计打卡 10 次、全勤 3 天各得 1 盒，不用连续。额外奖励和兑换都不影响盲盒。';

function card(id: string, name: string, story: string, rank: 0 | 1 | 2 = 0) {
  return { id, name, story, rank };
}

export const catalog = [
  [
    card('rocket', '汽水火箭', '摇一摇，柠檬汽水送我上天！'),
    card('moon', '奶酪弯月', '谁偷偷咬了一大口月亮？'),
    card('planet', '桃桃土星', '我的呼啦圈，转了四十亿年。'),
    card('ufo', '布丁飞碟', '降落之前，请先准备一把小勺。'),
    card('comet', '彩虹流星', '跑得太快，把彩虹拉成了尾巴！', 1),
    card('cosmo', '星际猫长', '喵星来电，邀请你去银河钓鱼。', 2),
  ],
  [
    card('long', '薄荷长颈龙', '树梢的嫩叶，是我的早餐。'),
    card('egg', '蛋壳咔咔', '嘘，今天是我第一次看世界！'),
    card('rex', '橘子霸王龙', '手短也能给你大大的拥抱。'),
    card('plate', '西瓜剑龙', '背上的西瓜片，可不是点心哦。'),
    card('horn', '糖角三角龙', '三只尖角，刚好挂三盏小灯。', 1),
    card('wing', '晚霞翼龙', '翅膀一扇，天空就变成橘子色。', 1),
  ],
  [
    card('fox', '枫叶小狐', '尾巴一扫，秋天就来啦。'),
    card('bunny', '棉花兔', '长耳朵收到了春天的广播。'),
    card('bear', '蜜糖熊', '我的口袋里藏着一罐阳光。'),
    card('frog', '荷叶呱呱', '雨滴打拍子，我来唱主歌。'),
    card('owl', '月光小鸮', '夜里不睡，在帮星星点名。', 1),
    card('deer', '花冠小鹿', '走过的每个脚印都开出了花。', 2),
  ],
  [
    card('book', '故事口袋', '翻一页，就闯进一座新城堡。'),
    card('ball', '足球蹦蹦', '草地是我最爱的蹦蹦床。'),
    card('juice', '早安果汁', '吸一口，今天也元气满满！'),
    card('bag', '探险书包', '铅笔和橡皮都坐好了吗？'),
    card('skate', '闪电轮滑鞋', '脚底装上风，一溜烟就到家。', 1),
    card('music', '节拍耳机', '把心跳调成最喜欢的节拍。', 1),
  ],
];
export const stickers = catalog.flat();
export const emptyBook = (): StickerBook => ({ unlockedIds: [], equippedIds: [], openedCount: 0 });

export function drawSticker(book: StickerBook, random = Math.random) {
  const pool = stickers.filter(s => !book.unlockedIds.includes(s.id));
  const weight = [6, 3, 1];
  let ticket = random() * pool.reduce((sum, s) => sum + weight[s.rank], 0);
  for (const sticker of pool) {
    ticket -= weight[sticker.rank];
    if (ticket < 0) return sticker;
  }
  throw new Error('贴纸已集齐！');
}
