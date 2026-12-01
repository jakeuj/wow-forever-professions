// Forever zhTW item tooltips and profession recipe IDs. Prices are calculated at query time.
// Profession IDs: 164 blacksmithing, 185 cooking, 186 mining, 356 fishing, 129 first aid.
const food = (id, name, level, purpose, craft) =>
  ({ id, name, level, category: '料理', family: 'food', target: 4, minutes: 15, purpose, craft });
const elixir = (id, name, level, purpose, family) =>
  ({ id, name, level, category: '藥劑', family, target: 1, minutes: 60, purpose });
const plan = (id, name, purpose, profession, skill, recipe, extra = {}) =>
  ({ id, name, purpose, category: '圖紙工具', profession, skill, recipe, target: 1, ...extra });
const quest = (id, name, questId, purpose, target, batch, zone) =>
  ({ id, name, questId, purpose, target, batch, zone, category: '任務備料' });

export const guide = [
  food(8364, '銀頭鮭魚', 25, '日常練功，攻強 +20', { recipe: 11873, reagents: [[8365, 1]] }),
  food(13927, '煮熟的光滑大魚', 35, '攻強 +30', { recipe: 10243, reagents: [[13754, 1], [3713, 1]] }),
  food(13932, '水煮陽鱗鮭魚', 35, '攻強 +40，需要鐵爐才能自己烹煮', { recipe: 10249, reagents: [[13760, 1]] }),
  food(250065, '美味鹿肉小漢堡', 35, '力量 +15'),
  food(18045, '嫩狼肉排', 35, '敏捷 +15'),
  food(20452, '沙漠肉丸子', 45, '力量 +20'),
  food(13934, '大魚片', 45, '攻強 +40'),
  { id: 1710, name: '強效治療藥水', category: '救急', family: 'heal', target: 3, level: 21, purpose: '立即恢復 455～585 生命，冷卻 2 分鐘' },
  { id: 3928, name: '超強治療藥水', category: '救急', family: 'heal', target: 3, level: 35, purpose: '立即恢復 700～900 生命，冷卻 2 分鐘' },
  { id: 13446, name: '極效治療藥水', category: '救急', family: 'heal', target: 3, level: 45, purpose: '立即恢復 1050～1750 生命，冷卻 2 分鐘' },
  { id: 12820, name: '冬泉火水', category: '藥劑', family: 'attack', target: 1, level: 45, minutes: 20, purpose: '近戰攻強 +35' },
  { id: 13452, name: '貓鼬藥劑', category: '藥劑', family: 'agility', target: 1, level: 46, minutes: 30, purpose: '敏捷 +25、致命一擊 +2%' },
  elixir(13445, '強效防禦藥劑', 43, '護甲 +450', 'armor'),
  elixir(3391, '巨魔之力藥劑', 20, '力量 +8', 'strength'),
  elixir(9206, '強效力量藥劑', 48, '力量 +25', 'strength'),
  elixir(8949, '敏捷藥劑', 27, '敏捷 +15', 'agility'),
  elixir(8951, '防禦藥劑', 29, '護甲 +250', 'armor'),
  elixir(3826, '食人妖之血藥劑', 26, '每 5 秒恢復 12 生命', 'regen'),
  { id: 279960, name: '磁石', target: 1, category: '營地', profession: 186, skill: 20,
    purpose: '營火旁坐下可得攻強，與力量祝福互斥；紮營共用冷卻 1 小時', craft: { recipe: 52643, reagents: [[2835, 1], [2840, 1]] } },
  plan(7976, '設計圖：秘銀盾刺', '盾牌格擋反傷，適合切防護時使用', 164, 190, 5321),
  plan(7989, '設計圖：秘銀馬刺', '靴子馬刺提高騎乘速度', 164, 210, 5330),
  plan(6046, '設計圖：鋼質武器鏈', '武器防繳械', 164, 165, 4205),
  plan(12692, '設計圖：瑟銀盾刺', '較高階的盾刺', 164, 250, 9168),
  plan(7992, '設計圖：藍光斧', '製作 39 級敏捷單手斧', 164, 195, 5343),
  plan(13940, '食譜：煮熟的光滑大魚', '學會烹煮攻強 +30 的魚料理', 185, 225, 10243,
    { vendor: '藏寶海灣的凱爾希·楊斯', vendorCopper: 16000 }),
  plan(13946, '食譜：水煮陽鱗鮭魚', '學會烹煮攻強 +40 的魚料理', 185, 250, 10249,
    { vendor: '塔納利斯熱砂港的吉科希斯', vendorCopper: 20000 }),
  plan(16072, '高級烹飪教材', '烹飪上限提高到 225', 185, 125, null, { cap: 225, vendor: '淒涼之地葬影村', vendorCopper: 10000 }),
  plan(16083, '高級釣魚教材 - 鱸魚與你', '釣魚上限提高到 225', 356, 125, null, { cap: 225, vendor: '藏寶海灣', vendorCopper: 10000 }),
  plan(16084, '高級急救教材 - 繃帶縛體', '急救上限提高到 225', 129, 125, null, { cap: 225, vendor: '塵泥沼澤蕨牆村', vendorCopper: 10000 }),
  plan(16112, '手冊：厚絲質繃帶', '教你用兩塊絲綢做繃帶', 129, 180, 4415, { vendor: '塵泥沼澤蕨牆村', vendorCopper: 2200 }),
  plan(16113, '手冊：魔紋繃帶', '教你製作魔紋繃帶', 129, 210, 5767, { vendor: '塵泥沼澤蕨牆村', vendorCopper: 5000 }),
  { id: 6533, name: '水下誘魚器', category: '圖紙工具', target: 1, profession: 356, skill: 100, purpose: '魚竿釣魚技能 +100，持續 5 分鐘', minutes: 5 },
  { id: 2901, name: '礦工鋤', category: '圖紙工具', target: 1, profession: 186, skill: 1, purpose: '採礦工具', vendor: '採礦供應商', vendorCopper: 10 },
  quest(3829, '冰霜之油', 713, '荒蕪之地碼錶系列，交一瓶冷卻油', 1, 1, '荒蕪之地'),
  quest(4389, '發條式同步協調陀螺儀', 714, '交油後的下一步，可同一次帶去', 1, 1, '荒蕪之地'),
  quest(10561, '秘銀外殼', 4244, '安戈洛 A-Me 01 修理任務，48 級可接', 1, 1, '安戈洛環形山'),
  quest(14047, '符文布', 97179, '60 級部落坐騎任務交 40 塊', 40, 5, '希爾斯布萊德丘陵'),
  quest(8836, '阿薩斯之淚', 97179, '60 級部落坐騎任務交 10 個', 10, 2, '希爾斯布萊德丘陵'),
  quest(12360, '奧金錠', 97179, '60 級部落坐騎任務交 6 錠', 6, 1, '希爾斯布萊德丘陵'),
];

export const questNotes = [
  { id: 713, name: '荒蕪之地碼錶任務的冷卻油', minimumLevel: 35, url: 'https://questing.wiki/wow-forever/quests/713/' },
  { id: 714, name: '碼錶系列的陀螺儀', minimumLevel: 35, prerequisite: 713, url: 'https://questing.wiki/wow-forever/quests/714/' },
  { id: 4244, name: '安戈洛 A-Me 01', minimumLevel: 48, url: 'https://questing.wiki/wow-forever/quests/4244/' },
  { id: 97179, name: '部落聖騎坐騎交貨', minimumLevel: 60, selfGather: '斯坦索姆聖水 ×5', fixedCopper: 1500000,
    url: 'https://everlookdb.com/quest/97179/collection-of-goods' },
];

export const weapons = [
  [1982, '夜刃', 39, 43.4], [13051, '女巫之怒', 39, 38.9], [13055, '噬骨者', 43, 42.0],
  [13018, '劊子手之斧', 43, 41.8], [2291, '斬首者康恩', 44, 47.4],
  [13046, '布蘭卡德的戰錘', 45, 43.4], [13052, '好戰者', 47, 45.0],
  [647, '命運', 52, 53.89], [13053, '厄運製造者', 55, 51.43], [1263, '碎靈', 55, 56.57],
  [13060, '縫衣針', 55, 51.36], [2801, '漢娜之刃', 59, 60.25],
];

export const gearAlternatives = [
  { from: 38, to: 45, slot: '腰', questId: 1166, score: 27, description: '塵泥沼澤任務厚食人魔腰帶，力量 +10、敏捷 +7' },
  { from: 39, to: 45, slot: '頸', questId: 98205, score: 14, description: '塵泥沼澤任務雛龍鱗項鍊，力量 +7' },
  { from: 40, to: 46, slot: '腳', questId: 2874, score: 29, description: '加基森到藏寶海灣的斷骨長靴，力量 +10、敏捷 +9' },
  { from: 40, to: 50, slot: '胸', questId: 793, score: 48.2, description: '荒蕪之地「破碎的聯盟」給戰鑄胸甲，力量 +24，需擊殺高等黑龍' },
  { from: 40, to: 48, slot: '雙手', questId: 3129, score: 583.8, description: '菲拉斯「靈魂武器」給山嶺巨人的意志，39.5 DPS，有八個前置' },
  { from: 45, to: 52, slot: '腿', questId: 7849, score: 35, description: '辛特蘭「分離的痛苦」給強化木板腿甲，力量 +17' },
];

export const categories = ['全部', '料理', '救急', '藥劑', '營地', '裝備', '圖紙工具', '任務備料', '星號', '木箱', '令狀'];
