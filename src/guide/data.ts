import { royalSkills } from './royalSkills'
import { adventurerSkillCaps, adventurerSkillEffects } from './adventurerSkills'

export const official = 'https://artale.live/tw'
export const patch = official + '/patch-notes/cygnus-knights'
export const huntingSource = official + '/guide/nws5ba5b49e8cb32a29d515d01ddc1'
export const partySource = official + '/guide/party-quest'
export const raidSource = official + '/guide/raid-drop'
export const akairumSource = official + '/updates/rvevgw5lvs9kzp62g349hvpo'
export const auctionSource = official + '/guide/nws0d9f9525799d1fb9f0532596ac1'
export const adventureSource = official + '/guide/nws53a6c881afb1a37856f270b5d50'
export const cygnusSource = official + '/guide/yj0wn178vanpe9tjbtv6eo0s'
export const dataVersion = '2026-12-02'

const jobRows = [
  ['hero', '英雄', '冒險家', '鬥氣近戰', '先練習堆疊鬥氣，再安排單體爆發。組隊時可配合防禦消除。'],
  ['paladin', '聖騎士', '冒險家', '屬性與團隊防護', '依敵人的屬性挑選攻擊，突襲時和隊友協調降魔咒與防護。'],
  ['darkknight', '黑騎士', '冒險家', '槍矛近戰', '以長兵器打擊近身目標，留意力量消除和暗之靈魂的使用時機。'],
  ['archmage-fp', '大魔導士（火、毒）', '冒險家', '持續傷害', '以火系攻擊加上毒系持續傷害，觀察怪物在一輪技能內的存活時間。'],
  ['archmage-il', '大魔導士（冰、雷）', '冒險家', '冰凍與連鎖攻擊', '聚怪後用冰雷技能控制場面，事先確認敵人是否免疫冰屬性。'],
  ['bishop', '主教', '冒險家', '補助與隊伍支援', '組隊先確認神聖祈禱的需求，視隊伍生存狀況保留復甦技能。'],
  ['bowmaster', '箭神', '冒險家', '遠距持續輸出', '保持能連續射擊的位置。打王前與隊伍確認會心之眼的覆蓋。'],
  ['marksman', '神射手', '冒險家', '弩擊與狙擊', '靠站位控制射線，輪替常用攻擊、必殺狙擊與隊伍增益。'],
  ['nightlord', '夜使者', '冒險家', '遠程投擲', '練習在能安全輸出的距離施放投擲技能，補給時核對飛鏢。'],
  ['shadower', '暗影神偷', '冒險家', '短刀與煙霧支援', '熟悉貼身打擊後的退場路線，突襲時與隊友約定煙霧彈位置。'],
  ['viper', '拳霸', '冒險家', '近身拳技與團隊輔助', '先熟悉貼身輸出節奏，組隊再安排最終極速與時間置換。'],
  ['captain', '槍神', '冒險家', '遠程火器與召喚', '火槍技能和砲台交替使用，依敵人種類安排標記或對應攻擊。'],
  ['soulmaster', '聖魂劍士', '皇家騎士團', '聖屬性劍術', '用劍氣處理群怪，再試用靈魂系技能應對較耐打的單體。'],
  ['flamewizard', '烈焰巫師', '皇家騎士團', '火系法術', '用火柱或吐息清怪，配合瞬間移動改善打怪路線。'],
  ['windbreaker', '破風使者', '皇家騎士團', '弓箭與機動', '先熟悉不同高度地形的射擊路線，再安排暴風與疾風技能。'],
  ['nightwalker', '暗夜行者', '皇家騎士團', '投擲與蝙蝠', '透過不同轉職的投擲技能維持輸出，觀察蝙蝠命中與站位。'],
  ['striker', '閃雷悍將', '皇家騎士團', '雷屬性拳擊', '依敵人的移動與地形選擇突進或群攻，近身時留意減傷技能。'],
] as const

export const jobs = jobRows.map(([id,name,group,role,description]) => {
  const source = patch + '/' + id
  const effects = group === '冒險家' ? adventurerSkillEffects[id] : []
  return {
    id, name, group, role, description, source,
    skills: group === '冒險家' ? adventurerSkillCaps[id] : royalSkills[id] ?? [],
    effects: effects.map(({name,summary,anchor}) => ({name,summary,source:source+'#'+anchor})),
  }
})

export function findJob(input: string) {
  const normalize = (name: string) => name.normalize('NFKC').replace(/[\s,、]/g, '')
  const alias: Record<string, string> = { 火毒: 'archmage-fp', 火毒大魔導士: 'archmage-fp', 冰雷: 'archmage-il', 冰雷大魔導士: 'archmage-il', 風靈使者: 'windbreaker', 夜行者: 'nightwalker' }
  return jobs.find((job) => job.id === (alias[input] ?? input) || normalize(job.name) === normalize(input))
}

export const maps = [
  {min: 1, max: 9, name:'楓之島', area:'楓之島', note:'沿新手任務準備轉職。皇家騎士團角色走開始之森林任務。'},
  {min:10,max:20,name:'空屋', area:'弓箭手村',note:'從村內左側大樹的隱藏傳送點進入，主要狩獵菇菇寶貝。'},
  {min:20,max:30,name:'1號線<1區>', area:'墮落城市',note:'循下水道往地鐵線前進。'},
  {min:25,max:40,name:'遺跡發掘地2', area:'勇士之村',note:'以木面怪人等怪物測試清怪效率。'},
  {min:40,max:50,name:'龍族狩獵場', area:'奇幻村',note:'經螞蟻洞地區前往，先留意接觸傷害。'},
  {min:50,max:70,name:'巨人之森', area:'奇幻村',note:'巨人系怪物密集，可以測試群攻路線。'},
  {min:60,max:75,name:'研究所C-2區', area:'瑪迦提亞城',note:'洛伊德等怪物適合測試平面清怪。'},
  {min:70,max:85,name:'被遺忘的時間之路<3>', area:'玩具城',note:'主要狩獵怨靈發條熊。'},
  {min:80,max:100,name:'深海峽谷2', area:'水世界',note:'善用游泳調整攻擊位置。'},
  {min:100,max:120,name:'翼龍峽谷', area:'神木村',note:'試跑各層翼龍的清怪路線。'},
  {min:110,max:130,name:'遭破壞的龍之巢穴', area:'神木村',note:'確認打幼年龍等怪物所需攻擊次數。'},
  {min:130,max:150,name:'忘卻之路4', area:'時間神殿',note:'先完成通往該區的神殿任務。'},
  {min:140,max:null,name:'烏魯莊園 II', area:'新加坡',note:'可從墮落城市找艾琳前往新加坡。'},
  {min:150,max:null,name:'毀滅公園 I', area:'新加坡',note:'試打杜庫後，再以實測經驗值和補給成本決定是否轉圖。'},
]

export function recommendMap(level: number): string {
  return Number.isFinite(level) && level >= 1
    ? [...maps].reverse().find((map) => level >= map.min && (map.max === null || level <= map.max))?.name ?? '查看官方狩獵指南'
    : '請設定角色等級'
}

export const parties = [
  {name:'月妙組隊任務',min:10,max:null,size:'3–6',start:'弓箭手村的 MUSHROOM PARK 傳送點，找 PETPARK 旁的達爾利',reward:'頭頂上的一個年糕'},
  {name:'墮落城市組隊任務',min:21,max:30,size:'4–6',start:'墮落城市醫院下方，下水道旁找拉克里斯',reward:'黏稠稠鞋子'},
  {name:'玩具城組隊任務',min:35,max:50,size:'4–6',start:'從愛奧斯塔 100 樓最上方的隱藏傳送點到 101 樓，查看標示牌',reward:'有裂痕的眼鏡'},
  {name:'天空之城組隊任務',min:51,max:70,size:'4–6',start:'從天空之城右下往天空之塔入口，再由入口右下抵達未知之塔找妖精溫莉',reward:'女神的手鐲'},
  {name:'金勾海賊王組隊任務',min:55,max:100,size:'3–6',start:'從靈藥幻境往右到古老泥沼，經左上隱藏傳送點到海賊船的另一端找邱翁',reward:'海賊王帽子'},
  {name:'羅密歐與茱麗葉組隊任務',min:71,max:85,size:'4–6',start:'由蒙特鳩或卡帕萊特協會隱藏傳送點進祕密之室，找羅密歐或茱麗葉。故事依入口而異',reward:'弗路斯之眼'},
]

export const gearMilestones = [
  {name:'殘暴炎魔的樹枝',level:10,slots:7,source:'殘暴炎魔掉落',stats:'僅法師。物攻 +33、魔攻 +55。裝備後不可交易。'},
  {name:'艾畢奈亞的戒指',level:70,slots:2,source:'艾畢奈亞飾品箱',stats:'四項主屬性各 +2。不可交易。'},
  {name:'發條鐘',level:80,slots:3,source:'拉圖斯掉落',stats:'四項主屬性各 +2、MaxHP／MaxMP 各 +200。裝備後不可交易。'},
  {name:'拉圖斯腰帶',level:100,slots:3,source:'拉圖斯掉落',stats:'四項主屬性各 +1、物防 +15。裝備後不可交易。'},
  {name:'染上毒霧的肩章',level:110,slots:3,source:'艾畢奈亞（毒屬性）掉落',stats:'四項主屬性各 +6、MaxHP／MaxMP 各 +250。裝備後不可交易。'},
  {name:'次元耳環',level:120,slots:5,source:'困難拉圖斯的異界箱',stats:'四項主屬性各 +2、MaxHP／MaxMP 各 +150、魔防 +45。裝備後不可交易。'},
  {name:'闇黑龍王項鍊',level:120,slots:3,source:'闇黑龍王掉落',stats:'四項主屬性各 +7、物防／魔防各 +108、迴避 +24。裝備後不可交易。'},
  {name:'拉圖斯記號',level:130,slots:3,source:'困難拉圖斯的異界箱',stats:'四項主屬性各 +3、MaxHP／MaxMP 各 +200、魔防 +20、命中／迴避各 +3。裝備後不可交易。'},
  {name:'梅克奈特墜飾',level:170,slots:3,source:'阿卡伊農裝備寶箱',stats:'三種品質。裝備後不可交易。使用錯亂的時間碎片強化。'},
]

export const drops = [
  {monster:'拉圖斯', location:'鐘塔深處', region:'玩具城', items:['拉圖斯腰帶','發條鐘','異界靈魂','披風敏捷性卷軸60%','披風智力卷軸60%','披風幸運卷軸60%','披風力量卷軸60%','技能書 暴風神射 30','技能書 飛毒殺 20'], source:raidSource},
  {monster:'殘暴炎魔', location:'通往殘暴炎魔的門', region:'冰原雪域', items:['殘暴炎魔頭盔','殘暴炎魔的戒指盒','殘暴炎魔的樹枝','頭盔智力卷軸10%','頭盔敏捷卷軸10%','耳環幸運卷軸60%','耳環體力卷軸10%','套服智力卷軸100%','技能書 天怒 20'], source:raidSource},
  {monster:'困難拉圖斯', location:'鐘塔深處', region:'玩具城', items:['異界箱','拉圖斯迷你模型','技能書 進階鬥氣 30','技能書 暴風神射 30'], source:raidSource, note:'異界箱內含拉圖斯記號或次元耳環，屬於開箱取得。'},
  {monster:'闇黑龍王', location:'闇黑龍王洞穴入口', region:'神木村', items:['闇黑龍王項鍊','神木村英雄寶箱','九靈龍的蛋','耳環敏捷卷軸60%','上衣力量卷軸60%','上衣體力卷軸60%','套服智力卷軸100%','套服幸運卷軸100%','下衣敏捷性卷軸60%','技能書 靈魂突刺 30'], source:raidSource},
  {monster:'艾畢奈亞（毒屬性）', location:'女王的藏身處入口', region:'艾靈森林', items:['艾畢奈亞飾品箱','染上毒霧的肩章','耳環敏捷卷軸60%','戒指幸運卷軸60%','戒指智力卷軸60%','技能書 火流星 30'], source:raidSource},
  {monster:'克雷塞爾', location:'克雷塞爾遺跡 I', region:'克雷塞爾遺跡', items:['克雷塞爾裝備寶箱','克雷塞爾勳章寶箱','上衣體力卷軸60%','下衣敏捷性卷軸60%','耳環敏捷卷軸60%','戒指幸運卷軸60%','技能書 閃電疾拳'], source:raidSource},
  {monster:'阿卡伊農', location:'阿卡伊農的祭壇前', region:'時間神殿', items:['阿卡伊農裝備寶箱','阿卡伊農勳章寶箱','突襲武器寶箱','時間碎片寶箱','錯亂的時間碎片'], source:raidSource},
  {monster:'阿卡伊農（隱藏）', location:'阿卡伊農的祭壇前', region:'時間神殿', items:['阿卡伊農裝備寶箱','黑化優伊娜裝備寶箱','扭曲的時光碎片','黑化女神的淨化者寶箱'], source:raidSource},
  {monster:'巨靈食人花', location:'馬萊尼西亞島', region:'世界旅行', items:['技能書（活動指定範圍）'], source:official + '/updates/qrgs551t07j9h5duup063dm8', note:'第4週掉落率 UP 至 2026/12/8 維護前；適用書目及精確機率未確認。'},
  {monster:'火焰象', location:'楓幣機器', region:'世界旅行', items:['技能書（活動指定範圍）'], source:official + '/updates/qrgs551t07j9h5duup063dm8', note:'第4週掉落率 UP 至 2026/12/8 維護前；適用書目及精確機率未確認。'},
  ...parties.map((party) => ({monster:party.name,location:party.start,region:'組隊任務',items:[party.reward],source:partySource})),
]

export function searchDrops(query: string) {
  const words = query.trim().normalize('NFKC').toLocaleLowerCase('zh-TW').split(/\s+/u)
  return drops.filter((entry) => {
    const haystack = [entry.monster, entry.location, entry.region, ...entry.items, 'note' in entry ? entry.note : ''].join(' ').normalize('NFKC').toLocaleLowerCase('zh-TW')
    return words.every((word) => haystack.includes(word))
  })
}
