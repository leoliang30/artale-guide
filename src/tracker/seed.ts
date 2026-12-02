import type { GameCode, GameEvent, Task } from './model'

const royalSource = 'https://artale.live/tw/events/cqlht8fzxkriqqavn37k3g9g'
const decemberSource = 'https://artale.live/tw/updates/qrgs551t07j9h5duup063dm8'
const resetPassSource = 'https://artale.live/tw/updates/r5ante5jjk0sblhjcu35wpqu'
const creatorSource = 'https://artale.live/tw/updates/qbd75l25nnyw1hsdcwe24ei9'
const creatorExpirySource = 'https://artale.live/tw/news/zyxsxrz0z1mevamwmka7owv5'
const verified = '2026-12-02'
const maintenance = '維護前'

export const officialEvents: GameEvent[] = [
  {
    id: 'official-books-week4', name: '第 4 週技能書掉落機率提升', start: '2026-12-01', end: '2026-12-08',
    endLabel: maintenance, reward: '巨靈食人花與火焰象的指定技能書掉落機率提升。',
    conditions: '擊倒公告指定的怪物。', steps: '活動期間狩獵巨靈食人花或火焰象。',
    notes: '12/1 維護後開始，12/8 維護前結束。確切截止時刻請看維護公告。', source: decemberSource, verified,
  },
  {
    id: 'official-royal-sign-in', name: '28 日每日簽到活動', start: '2026-11-24', end: '2027-01-05', endLabel: maintenance,
    reward: '第 14 日神祕背包、第 28 日超越背包，其餘獎勵見官方活動頁。',
    conditions: 'Lv. 13 以上。擊倒等級差在 ±30 內的怪物 100 隻，角色等級超過 140 時適用 Lv. 110 以上怪物。',
    steps: '完成狩獵條件後簽到，從帳號信箱領取獎勵。',
    limits: '每個帳號每天限一次。獎勵在帳號信箱保留 7 日。',
    notes: '11/24 維護後開始。每日台北時間 08:00 重置。活動在 1/5 維護前截止。', source: royalSource, verified,
    dailyTask: {
      name: '皇家騎士團每日簽到', frequency: 'daily', scope: 'shared', priority: 'high', category: '限時活動',
      minLevel: 13, reward: '簽到獎勵，第 14 日神祕背包、第 28 日超越背包。',
      conditions: '擊倒等級差 ±30 內怪物 100 隻。角色 Lv. 141 以上適用 Lv. 110 以上怪物。',
      resetTime: '08:00', resetDay: 1, source: royalSource,
    },
  },
  {
    id: 'official-royal-online', name: '累積在線時間活動', start: '2026-11-24', end: '2027-01-05', endLabel: maintenance,
    reward: '每日達標可得扭蛋券與藥水。累積 20 小時有夢幻兔子傷害字型（15 日），35 小時有黃金突襲額外入場券。',
    conditions: 'Lv. 13 以上。',
    steps: '每日累積在線 15、30、45、60 分鐘並領取獎勵。活動期間累積 5、10、20、35 小時可領階段獎勵。',
    limits: '每日各階段每帳號限領一次。每日最多 300 分鐘計入活動總時數，帳號信箱保留獎勵 7 日。',
    notes: '11/24 維護後開始。每日台北時間 08:00 重置。活動在 1/5 維護前截止。', source: royalSource, verified,
    dailyTask: {
      name: '皇家騎士團累積在線獎勵', frequency: 'daily', scope: 'shared', priority: 'normal', category: '限時活動',
      minLevel: 13, reward: '扭蛋券與藥水。',
      conditions: '累積在線至 60 分鐘並領取每日階段獎勵。', resetTime: '08:00', resetDay: 1, source: royalSource,
    },
  },
  {
    id: 'official-royal-exp', name: '經驗值倍率活動', start: '', end: '2026-12-15', endLabel: maintenance,
    reward: '符合活動條件時可獲得經驗值倍率優惠。', notes: '12/15 維護前截止，分段倍率與適用範圍請參考官方活動頁。',
    source: royalSource, verified,
  },
]

export const officialTasks: Task[] = [
  ...officialEvents.flatMap(event => event.dailyTask ? [{ ...event.dailyTask, id: `daily-${event.id}`, eventId: event.id }] : []),
  {
    id: 'official-weekly-raid', name: '每週突襲挑戰', frequency: 'weekly', scope: 'shared', priority: 'high',
    category: '打王副本', reward: '', conditions: '依各突襲的入場與獎勵資格參加。官方公告列每週共 7 次，部分突襲有例外。',
    resetTime: '08:00', resetDay: 2, source: resetPassSource,
  },
]

const codes = 'RUIART GUAROU MABUS6 IVAN24 JINJIN LEOCYG XJUN24 MMDART AWEI24 TKAZOO 17BABY ARKISS NEKONA BUNSEN PASSBY XLIANG BAMAO8 YUWAN8 LINGMU PLYWEN SHISHI UNKIDD TAXI88 HBROWN ARURU8 YEYART KINLUN TWODOG KEBI88 JKSNOW ELSMAP GUALAB MKBABA GOODC8 NANA24'.split(' ')

export const officialCodes: GameCode[] = codes.map(code => ({
  id: `creator-${code.toLowerCase()}`, code, end: '2026-12-31', endTime: '23:59', released: '2026-11-18',
  reward: '創作者兌換券', notes: '', redeemed: false, source: creatorSource, expirySource: creatorExpirySource,
}))
