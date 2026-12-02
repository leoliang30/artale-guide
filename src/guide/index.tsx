import { useState } from 'react'
import { allowedSkillPoints } from './calculations'
import { adventureSource, akairumSource, auctionSource, cygnusSource, dataVersion, findJob, gearMilestones, huntingSource, jobs, maps, official, parties, partySource, raidSource, searchDrops } from './data'
import snapshot from './official-announcements.json'
import { huntingDetails } from './huntingDetails'
import { GuideAccount, useGuideStorage } from './storage'
import { Tools } from './Tools'
import './guide.css'

export { jobs, recommendMap } from './data'
export const announcements = snapshot.entries.filter((entry) => entry.category !== '制裁').slice(0, 6)

type Group = '全部' | '冒險家' | '皇家騎士團'
type SelectedJob = typeof jobs[number]
const knownClasses = ['全部', '冒險家', '皇家騎士團'] as const
const stageNames = ['一轉', '二轉', '三轉', '四轉']
const unavailable = '資料不足，待確認'

function Source({ url, label = '官方來源' }: { url: string; label?: string }) {
  return <a href={url} target="_blank" rel="noreferrer">{label}</a>
}

function JobSelect({value,onChange}: {value: string; onChange:(value:string)=>void}) {
  return <select value={value} onChange={(e) => onChange(e.target.value)}>
    {knownClasses.slice(1).map((group) => <optgroup key={group} label={group}>
      {jobs.filter((job) => job.group === group).map((job) => <option key={job.id} value={job.id}>{job.name}</option>)}
    </optgroup>)}
  </select>
}

function Classes({job}: {job:string}) {
  const [group,setGroup] = useState<Group>('全部')
  const [query,setQuery] = useState('')
  const suggestedJob = findJob(job)
  const normalized = query.trim().normalize('NFKC')
  const results = jobs.filter((item) => (group==='全部' || item.group===group) && (!normalized || findJob(normalized)?.id===item.id || (item.name+' '+item.role).normalize('NFKC').includes(normalized)))
  return <>
    <div className="guide-fields guide-filters">
      <label>職業體系<select value={group} onChange={(e)=>setGroup(e.target.value as Group)}>{knownClasses.map((name)=><option key={name}>{name}</option>)}</select></label>
      <label>搜尋名稱或職業定位<input value={query} onChange={(e)=>setQuery(e.target.value)}/></label>
    </div>
    <p className="guide-meta">台灣正式版 11/24 職業平衡。查核 {dataVersion}。{suggestedJob && ' 目前角色為'+suggestedJob.name+'。'}</p>
    <div className="guide-grid">
      {results.map((item)=><article key={item.id} className="guide-card">
        <p className="guide-meta">{item.group} · {item.role}</p><h2>{item.name}</h2>
        <p>{item.description}</p>
        <details open={item.id===suggestedJob?.id}>
          <summary>養成建議與技能數值</summary>
          <JobDetails job={item}/>
        </details>
        <p className="guide-sources"><Source url={item.source} label="11/24 官方技能說明"/></p>
      </article>)}
    </div>
    {!results.length && <p role="status">找不到符合條件的職業。</p>}
  </>
}

const build = {
  hero:['力量','劍或斧','鬥氣機制帶來穩定近戰輸出','貼近敵人，需安排安全站位','中等','中等','激勵及防禦消除'],
  paladin:['力量','劍或棍，盾牌視配法','依敵人選擇屬性，並提供防護','不同屬性需要替換技能','易入門','中等','降魔咒及聖騎士防禦'],
  darkknight:['力量','槍或矛','長兵器近身輸出','不能維持貼身站位時效率下降','中等','中等','力量消除'],
  'archmage-fp':['智力','短杖或長杖','燃燒和毒可長時間輸出','須掌握敵人存活時間與持續傷害','需練習','中等','視隊伍安排持續輸出'],
  'archmage-il':['智力','短杖或長杖','冰凍和雷系攻擊利於控場','免疫怪物會降低控場效益','易入門','中等','視隊伍安排控場與輸出'],
  bishop:['智力','短杖或長杖','有補助和隊伍保命技能','需同時留意隊友狀況','易入門','中等','神聖祈禱及復甦之光'],
  bowmaster:['敏捷','弓及箭矢','可維持遠距輸出並提供暴擊增益','需保持射擊站位','中等','中等','會心之眼'],
  marksman:['敏捷','弩及弩箭','可安排固定射線和狙擊','狹窄或需頻繁走位的地圖須實測','中等','中等','會心之眼'],
  nightlord:['幸運','拳套及飛鏢','遠距投擲，易調整站位','飛鏢補充及裝備有額外成本','中等','需留補給預算','視隊伍安排單體輸出'],
  shadower:['幸運','短刀','有近戰爆發與煙霧支援','需熟悉貼身攻擊時機','需練習','中等','煙霧彈'],
  viper:['力量','指虎','可用拳技處理近身敵人，也能支援團隊','隊伍技能和輸出輪替需熟悉','需練習','中等','最終極速及時間置換'],
  captain:['敏捷','火槍及子彈','火槍和召喚可互搭','需習慣召喚站位及補充彈藥','需練習','需留補給預算','炸彈投擲與遠程輸出'],
  soulmaster:['力量','劍','可用聖屬性應對群怪及單體','部分敵人須留意屬性相性','易入門','中等','視隊伍安排劍術輸出'],
  flamewizard:['智力','短杖或長杖','火系群攻搭配瞬間移動','對火屬性抗性怪物須改地圖或技能','易入門','中等','精神強力及自然力重置'],
  windbreaker:['敏捷','弓及箭矢','遠距射擊，移動路線彈性','要配合地形維持命中','易入門','中等','視隊伍安排群攻及遠程輸出'],
  nightwalker:['幸運','拳套及飛鏢','有遠距投擲與蝙蝠追加攻擊','需評估飛鏢及補給成本','中等','需留補給預算','速度激發'],
  striker:['力量','指虎','連續拳擊與雷屬性攻擊','輸出仰賴貼近目標及走位','需練習','中等','視隊伍安排近身輸出'],
} satisfies Record<SelectedJob['id'],[string,string,string,string,string,string,string]>

function JobDetails({job}: {job:SelectedJob}) {
  const [stat,gear,pros,cons,beginner,cost,party] = build[job.id]
  const cygnus = job.group==='皇家騎士團'
  const firstLevel = !cygnus && ['archmage-fp','archmage-il','bishop'].includes(job.id) ? 8 : 10
  return <>
    <dl className="guide-definition">
      <dt>優勢</dt><dd>{pros}</dd><dt>限制</dt><dd>{cons}</dd>
      <dt>新手推薦</dt><dd>{beginner}</dd><dt>無課準備</dt><dd>{cost}</dd>
      <dt>裝備與 AP</dt><dd>先核對{gear}門檻，剩餘 AP 可優先投入{stat}。</dd>
      <dt>練功</dt><dd>可依官方等級區間比較地圖，記錄每小時 EXP 與藥水成本。效率實測{unavailable}。</dd>
      <dt>打王與組隊</dt><dd>{party}。傷害排行隨裝備及隊伍改變，實測{unavailable}。</dd>
      <dt>推薦地圖</dt><dd>一轉後先試弓箭手村空屋，60 級再試研究所C-2區是否適合。</dd>
    </dl>
    <p className="guide-meta">以上為站內養成建議。第一轉等級 {firstLevel}，{cygnus ? '完成耶雷弗修煉後找那因哈特。' : '在維多利亞港可請 NPC 協助前往轉職村莊。'} 下表上限取自官方職業平衡公告，可點原文查各級倍率和前置條件。</p>
    <ul className="guide-list">{stageNames.map((label,index) => {
      const skills = job.skills.filter(([stage]) => stage===index+1)
      return <li key={label}><strong>{label}</strong> · {skills.length ? skills.map(([,name,max])=>name+'（上限 '+max+'）').join('、') : '本次平衡公告未列，此轉數值待確認'}。</li>
    })}</ul>
    {cygnus && <p className="guide-meta">官方數值例：西格諾斯騎士 Lv.30 提升全能力值 15%，持續 900 秒。</p>}
    <SkillEffects job={job}/>
    <p className="guide-sources"><Source url={cygnus ? cygnusSource : adventureSource} label="官方轉職與職業教學"/></p>
  </>
}

function SkillEffects({job,stage}: {job:SelectedJob;stage?:number}) {
  const entries = job.effects.filter((effect) => stage === undefined || job.skills.some(([group,name]) => group===stage && name===effect.name))
  if (!entries.length) return null
  return <>
    <p><strong>官方技能數值</strong></p>
    <ul className="guide-list">{entries.map((effect) => <li key={effect.name}>
      <Source url={effect.source} label={effect.name}/> · {effect.summary}
    </li>)}</ul>
  </>
}

type SkillRow = {stage:number; name:string; max:number}
type Plan = { job: string; stage: number; budget: number; points: Record<string,number>; custom: SkillRow[] }
type GuideCharacter = { id: string; name: string }
const newPlan = (job: string, stage: number):Plan => ({job,stage,budget:30,points:{},custom:[]})

function Skills({job,character}: {job:string; character?:GuideCharacter}) {
  const chosen = findJob(job)?.id ?? jobs[0].id
  const [plans, save] = useGuideStorage<Record<string,Plan>>('skills',{})
  const [selected,setJob] = useState<string>(chosen)
  const [stage,setStage] = useState(1)
  const [drafts,setDrafts] = useState<Record<string,Plan>>({})
  const [customName,setCustomName] = useState('')
  const [customMax,setCustomMax] = useState(20)
  const [message,setMessage] = useState('')
  const unassignedKey=selected+'/'+stage
  const key=character ? 'character:'+encodeURIComponent(character.id)+':'+unassignedKey : unassignedKey
  const activePlan = drafts[key] ?? plans[key]
  const unassignedPlan = character && !activePlan ? plans[unassignedKey] : undefined
  const plan = activePlan ?? newPlan(selected,stage)
  const sourceJob = findJob(selected) ?? jobs[0]
  const listed = sourceJob.skills.filter(([candidate])=>candidate===stage).map(([stage,name,max])=>({stage,name,max}))
  const skills = [...listed,...plan.custom.filter((skill) => !listed.some((known) => known.name===skill.name))]
  const skillNames = new Set(skills.map((skill) => skill.name))
  const staleNames = Object.keys(plan.points).filter((name) => !skillNames.has(name) && plan.points[name] > 0)
  const points = Object.fromEntries(Object.entries(plan.points).filter(([name]) => skillNames.has(name)))
  const used = Object.values(points).reduce((sum,value)=>sum+value,0)
  function update(next: Plan) {setDrafts({...drafts,[key]:next}); setMessage('')}
  return <article className="guide-card">
    <h2>技能配點模擬器</h2>
    <p className="guide-meta">{character ? '角色方案 · '+character.name : '未分配角色方案'}</p>
    {unassignedPlan && <div className="guide-actions">
      <span>這個職業及轉職階段有已儲存的未分配方案。</span>
      <button type="button" onClick={()=>update(unassignedPlan)}>複製未分配方案到角色</button>
    </div>}
    <div className="guide-fields">
      <label>職業<JobSelect value={selected} onChange={setJob}/></label>
      <label>轉職階段<select value={stage} onChange={(e)=>setStage(Number(e.target.value))}>{stageNames.map((label,index)=><option key={label} value={index+1}>{label}</option>)}</select></label>
      <label>本轉可用 SP<input type="number" min={0} max={999} step={1} value={plan.budget} onChange={(e)=>{
        const budget = Math.min(999,Math.max(0,Math.floor(Number(e.target.value))))
        update({...plan,budget})
      }}/></label>
    </div>
    <p><strong>{used} / {plan.budget} SP</strong>{used>plan.budget && ' · 超出預算，請調整後再儲存'}</p>
    <progress max={plan.budget || 1} value={Math.min(used,plan.budget)} aria-label="技能點分配進度"/>
    <div className="guide-fields">{skills.map((skill)=><label key={skill.name}>
      {skill.name}（上限 {skill.max}）<input aria-label={skill.name+' 點數'} type="number" min={0} max={skill.max} value={Object.hasOwn(points,skill.name) ? points[skill.name] : 0} onChange={(e)=>{
        const current = Object.hasOwn(points,skill.name) ? points[skill.name] : 0
        const next = allowedSkillPoints(Number(e.target.value),skill.max,plan.budget,used-current)
        update({...plan,points:{...plan.points,[skill.name]:next}})
      }}/>
    </label>)}</div>
    <SkillEffects job={sourceJob} stage={stage}/>
    <p className="guide-meta">技能上限取自 11/24 台灣版公告。冒險家未在該公告列出的技能待確認，可加入遊戲內確認的技能。配點前置、技能書解鎖及剩餘 SP 請依遊戲核對。{!listed.length && ' 本次公告未列此轉技能。'}</p>
    {!!staleNames.length && <p role="status">舊方案的{staleNames.join('、')}已從內建清單移除，點數已回到可分配餘額。儲存後使用新方案。</p>}
    <form onSubmit={(e)=>{
      e.preventDefault()
      const name = customName.trim()
      if (!name || skills.some((skill)=>skill.name===name) || !Number.isInteger(customMax) || customMax<1 || customMax>100) return
      update({...plan,custom:[...plan.custom,{stage,name,max:customMax}]}); setCustomName('')
    }}>
      <div className="guide-fields">
        <label>自訂技能名稱<input required value={customName} maxLength={32} onChange={(e)=>setCustomName(e.target.value)}/></label>
        <label>自訂技能上限<input required type="number" min={1} max={100} value={customMax} onChange={(e)=>setCustomMax(Number(e.target.value))}/></label>
      </div>
      <button type="submit">加入技能</button>
    </form>
    <div className="guide-actions">
      <button disabled={used>plan.budget} onClick={()=>{
        const saved = {...plan,points}
        setDrafts({...drafts,[key]:saved})
        setMessage(save({...plans,[key]:saved}) ? '已儲存這個職業及轉職階段的方案' : '瀏覽器儲存失敗，方案暫留本頁')
      }}>儲存方案</button>
      <button onClick={()=>update({...plan,points:{}})}>重置配點</button>
      <Source url={sourceJob.source} label="完整官方技能公告"/>
    </div>
    <p className="guide-meta">重置或複製後，請儲存以更新目前方案。</p>
    {message && <p role="status">{message}</p>}
  </article>
}

const styles = ['一般練功','快速升等','省水賺錢','組隊練功'] as const
const normalizeQuery = (text:string) => text.trim().normalize('NFKC').toLowerCase()

function Leveling({level,job}: {level:number;job:string}) {
  const [filter,setFilter] = useState(true)
  const [query,setQuery] = useState('')
  const [current,setLevel] = useState(level)
  const [selected,setJob] = useState<string>(findJob(job)?.id ?? jobs[0].id)
  const [style,setStyle] = useState<typeof styles[number]>('一般練功')
  const [gear,setGear] = useState('一般')
  const queryText = normalizeQuery(query)
  const role = findJob(selected)?.role ?? ''
  const available = maps.filter((map) => {
    const details = huntingDetails[map.name]
    const matchesLevel = !filter || (current>=map.min && (map.max===null || current<=map.max))
    const searchable = [map.name,map.area,...(details?.mobs.map(([name])=>name) ?? []),...(details?.drops ?? [])].join(' ')
    return matchesLevel && normalizeQuery(searchable).includes(queryText)
  })
  const matchingParties = parties.filter((party)=>current>=party.min && (party.max===null || current<=party.max))
  const preference = style==='快速升等' ? '比較同圖 10 分鐘 EXP，優先選實測效率較高的路線。'
    : style==='省水賺錢' ? '先從低一段的地圖實測，扣除藥水與消耗品後比較淨收入。'
    : style==='組隊練功' ? '分工前確認隊員等級與地形，亦可查看符合等級的組隊任務。'
    : '從符合等級的路線試打，記錄補給與經驗。'
  return <>
    <div className="guide-fields guide-filters">
      <label>等級<input type="number" min={1} max={250} value={current} onChange={(e)=>setLevel(Number(e.target.value))}/></label>
      <label>職業<JobSelect value={selected} onChange={setJob}/></label>
      <label>裝備程度<select value={gear} onChange={(e)=>setGear(e.target.value)}><option>入門</option><option>一般</option><option>高階</option></select></label>
      <label>玩法<select value={style} onChange={(e)=>setStyle(e.target.value as typeof style)}>{styles.map((name)=><option key={name}>{name}</option>)}</select></label>
      <label>搜尋地圖、怪物或掉落物<input value={query} onChange={(e)=>setQuery(e.target.value)}/></label>
      <label className="guide-check"><input type="checkbox" checked={filter} onChange={(e)=>setFilter(e.target.checked)}/>只看目前等級</label>
    </div>
    <p>{role} · {preference} {gear==='入門' ? '先選低於角色等級、可穩定清怪的地圖。' : gear==='高階' ? '可試打重疊區間中等級較高的地圖。' : ''}</p>
    {style==='組隊練功' && <p>符合一般等級門檻的副本 {matchingParties.map((party)=>party.name).join('、') || '目前沒有收錄'}</p>}
    <div className="guide-grid">{available.map((map) => {
      const details = huntingDetails[map.name]
      return <article key={map.name} className="guide-card">
      <p className="guide-meta">{map.area} · Lv. {map.min}{map.max===null ? ' 以上' : '–'+map.max}</p>
      <h2>{map.name}</h2><p>{map.note}</p>
      <dl className="guide-definition">
        <dt>怪物及等級</dt><dd>{details?.mobs.map(([name,level])=>name+' Lv.'+level).join('、') || unavailable}</dd>
        <dt>HP、MP、基礎 EXP</dt><dd>{unavailable}</dd>
        <dt>地圖主要掉落</dt><dd>{details?.drops.join('、') || unavailable}</dd>
        <dt>交通</dt><dd>{details?.travel ?? '移動細節見官方指南'}</dd>
        <dt>職業與組隊</dt><dd>{details?.group ?? (style==='組隊練功' ? '可和同等隊伍試跑，組隊效率待確認' : '可先單人測試，職業效率待確認')}</dd>
        <dt>練功成本與楓幣收益</dt><dd>{unavailable}</dd>
      </dl>
      <p className="guide-sources"><Source url={huntingSource} label="官方狩獵指南"/></p>
      </article>
    })}</div>
    {!available.length && <p role="status">找不到符合條件的地圖。可取消等級篩選。</p>}
  </>
}

type Price = {id:string; name:string; amount:number; detail:string; date:string}
function Equipment({job,level}: {job:string;level:number}) {
  const [selected,setJob] = useState<string>(findJob(job)?.id ?? jobs[0].id)
  const [band,setBand] = useState(level<30 ? '1–29' : level<70 ? '30–69' : level<120 ? '70–119' : '120+')
  const [rows,save] = useGuideStorage<Price[]>('market',[])
  const [name,setName] = useState('')
  const [amount,setAmount] = useState('')
  const [detail,setDetail] = useState('')
  const [query,setQuery] = useState('')
  const [status,setStatus] = useState('')
  const selectedJob = findJob(selected) ?? jobs[0]
  const available = rows.filter((row)=>[row.name,row.detail].some((value)=>value.toLowerCase().includes(query.trim().toLowerCase())))
  const minimum = Number(band.split(/[–+]/u)[0])
  const maximum = band==='120+' ? Infinity : Number(band.split('–')[1])
  const gear = gearMilestones.filter((item) => item.level>=minimum && item.level<=maximum && (item.name!=='殘暴炎魔的樹枝' || build[selectedJob.id][0]==='智力'))
  const accessories = band==='1–29' ? '頭頂上的一個年糕（月妙）、黏稠稠鞋子（墮落城市，Lv.21–30）'
    : band==='30–69' ? '有裂痕的眼鏡（玩具城 Lv.35–50）、女神的手鐲（天空之城 Lv.51–70）'
    : band==='70–119' ? '弗路斯之眼（羅密歐與茱麗葉 Lv.71–85）、發條鐘（拉圖斯掉落，裝備 Lv.80）'
    : '阿卡伊農寶箱中的梅克奈特墜飾與耳環（裝備 Lv.170）'
  return <div className="guide-grid">
    <article className="guide-card">
      <h2>裝備養成路線</h2>
      <div className="guide-fields">
        <label>職業<JobSelect value={selected} onChange={setJob}/></label>
        <label>等級區間<select value={band} onChange={(e)=>setBand(e.target.value)}>{['1–29','30–69','70–119','120+'].map((item)=><option key={item}>{item}</option>)}</select></label>
      </div>
      <dl className="guide-definition">
        <dt>武器與耗材</dt><dd>{build[selectedJob.id][1]}，依遊戲上的等級與能力值門檻選擇。</dd>
        <dt>防具</dt><dd>先沿用任務或商店取得的合適防具，個別掉落待確認。</dd>
        <dt>組隊獎勵與掉落</dt><dd>{accessories}。</dd>
        <dt>無課</dt><dd>先以任務獎勵和打怪取得的裝備補齊欄位，預留藥水資金。</dd>
        <dt>微課</dt><dd>先用遊戲內成交資料比較換武器與強化的費用、欄位與素質。</dd>
        <dt>高階</dt><dd>評估突襲裝備的交易限制、掉落來源及平替，再規劃入手與強化。</dd>
        <dt>卷軸建議</dt><dd>以道具說明的成功率、剩餘次數與失敗結果試算，再決定預算。</dd>
      </dl>
      <p className="guide-meta">路線為養成建議。實際裝備與價格以遊戲內資料為準。</p>
      {!!gear.length && <details>
        <summary>官方突襲裝備與取得方式</summary>
        <ul className="guide-list">{gear.map((item) => <li key={item.name}>
          <strong>{item.name}</strong> · Lv.{item.level} · {item.slots} 格強化 · {item.source}。{item.stats}
        </li>)}</ul>
      </details>}
      <p className="guide-sources"><Source url={partySource} label="組隊任務獎勵"/> · <Source url={raidSource} label="突襲掉落"/></p>
    </article>
    <article className="guide-card">
      <h2>拍賣場行情筆記</h2>
      <p>即時價格未確認。可把遊戲內看到的成交價與裝備素質記在這裡。</p>
      <form onSubmit={(e)=>{
        e.preventDefault()
        const meso=Number(amount)
        if (!name.trim() || !Number.isSafeInteger(meso) || meso<=0) return
        const next={id:crypto.randomUUID(),name:name.trim(),amount:meso,detail:detail.trim(),date:new Date().toISOString()}
        setStatus(save([next,...rows]) ? '已儲存行情' : '瀏覽器儲存失敗，紀錄暫留本頁')
        setName('');setAmount('');setDetail('')
      }}>
        <div className="guide-fields">
          <label>物品<input required value={name} maxLength={80} onChange={(e)=>setName(e.target.value)}/></label>
          <label>價格（楓幣）<input required value={amount} type="number" min={1} max={Number.MAX_SAFE_INTEGER} onChange={(e)=>setAmount(e.target.value)}/></label>
          <label>素質／備註<input value={detail} maxLength={160} onChange={(e)=>setDetail(e.target.value)}/></label>
        </div>
        <button type="submit">新增行情</button>
      </form>
      <label className="guide-search">搜尋行情<input value={query} onChange={(e)=>setQuery(e.target.value)}/></label>
      {status && <p role="status">{status}</p>}
      {available.length ? <ul className="guide-records">{available.map((row)=><li key={row.id}>
        <span>{row.name} · {row.amount.toLocaleString('zh-TW')} 楓幣 · {new Date(row.date).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'})}{row.detail && ' · '+row.detail}</span>
        <button aria-label={'刪除行情 '+row.name} onClick={()=>setStatus(save(rows.filter((item)=>item.id!==row.id)) ? '' : '瀏覽器儲存失敗')}>刪除</button>
      </li>)}</ul> : <p>目前沒有符合條件的紀錄。</p>}
      <p className="guide-meta">紀錄儲存在目前瀏覽器。官方說明列拍賣手續費 5%，台灣時間 08:00 重置每日次數。</p>
      <p className="guide-sources"><Source url={auctionSource} label="官方拍賣場指南"/></p>
    </article>
  </div>
}

function Monsters() {
  const [query,setQuery] = useState('')
  const [level,setLevel] = useState('')
  const rows = searchDrops(query)
  const normalized=normalizeQuery(query)
  const mobs = maps.flatMap((map)=>
    (huntingDetails[map.name]?.mobs ?? []).map(([name,level])=>({name,level,location:map.name,area:map.area})),
  ).filter((monster)=>(!level || monster.level===Number(level)) && normalizeQuery([monster.name,monster.location,monster.area].join(' ')).includes(normalized))
  const dropMaps = normalized ? maps.filter((map) => {
    const details = huntingDetails[map.name]
    return details?.drops.some((item) => normalizeQuery(item).includes(normalized)) &&
      (!level || details.mobs.some(([,amount]) => amount===Number(level)))
  }) : []
  return <>
    <div className="guide-fields guide-filters">
      <label>搜尋怪物、裝備、卷軸、地圖<input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="例如 拉圖斯腰帶"/></label>
      <label>怪物等級<input value={level} type="number" min={1} onChange={(e)=>setLevel(e.target.value)}/></label>
    </div>
    <p className="guide-meta">目前收錄官方狩獵指南的部分怪物、突襲及組隊獎勵。搜尋結果隨收錄範圍擴充。查核 {dataVersion}。</p>
    <div className="guide-grid">
      {mobs.map((monster)=><article key={monster.name} className="guide-card">
        <h2>{monster.name} · Lv. {monster.level}</h2><p>{monster.area} · {monster.location}</p>
        <p>HP、MP、EXP 與掉落 · {unavailable}</p><Source url={huntingSource}/>
      </article>)}
      {dropMaps.map((map)=><article key={map.name} className="guide-card">
        <h2>{map.name} · 地圖掉落</h2><p>{map.area}</p>
        <p>{huntingDetails[map.name]?.drops.join('、')}</p>
        <p className="guide-meta">據官方狩獵指南列出此地圖主要掉落，個別怪物和機率待確認。</p>
        <Source url={huntingSource}/>
      </article>)}
      {!level && rows.map((row)=><article key={row.monster} className="guide-card">
        <h2>{row.monster}</h2><p>{row.region} · {row.location}</p><p>{row.items.join('、')}</p>
        {'note' in row && <p>{row.note}</p>}
        <p className="guide-meta">等級、HP、MP、EXP、詳細掉落率 · {unavailable}</p>
        <Source url={row.source}/>
      </article>)}
    </div>
    {!mobs.length && !dropMaps.length && (!rows.length || level) && <p role="status">目前找不到符合條件的資料。</p>}
  </>
}

function Parties({level}: {level:number}) {
  const [show,setShow] = useState(false)
  const [query,setQuery] = useState('')
  const matches = parties.filter((item)=>(!show || (level>=item.min && (item.max===null || level<=item.max))) && (item.name+item.start+item.reward).includes(query.trim()))
  const akairumVisible = (!show || level>=170) && '阿卡伊農 時間神殿 時間沙漏 時間碎片寶箱'.includes(query.trim())
  return <>
    <div className="guide-fields guide-filters">
      <label>搜尋副本、入口或獎勵<input value={query} onChange={(e)=>setQuery(e.target.value)}/></label>
      <label className="guide-check"><input type="checkbox" checked={show} onChange={(e)=>setShow(e.target.checked)}/>只看目前等級符合</label>
    </div>
    <p className="guide-meta">門檻依官方一般規則。活動期間若有調整，請以當期公告為準。</p>
    <div className="guide-grid">{matches.map((party)=><article key={party.name} className="guide-card">
      <p className="guide-meta">Lv. {party.min}{party.max===null ? ' 以上' : '–'+party.max} · {party.size} 人</p>
      <h2>{party.name}</h2>
      <p>隊長找入口並與 NPC 或標示牌互動，先查看任務說明，再帶隊進入。</p>
      <dl className="guide-definition"><dt>入口</dt><dd>{party.start}</dd><dt>獎勵</dt><dd>{party.reward}</dd></dl>
      <p className="guide-sources"><Source url={partySource} label="官方組隊教學"/></p>
    </article>)}
    {akairumVisible && <article className="guide-card">
      <p className="guide-meta">Lv. 170 以上 · 最多 6 人 · 20 分鐘</p>
      <h2>阿卡伊農突襲</h2>
      <dl className="guide-definition">
        <dt>前置</dt><dd>從時間神殿找神殿管理人，完成「偷走時間的大神官」及後續任務，持有時間沙漏。</dd>
        <dt>入口</dt><dd>阿卡伊農的祭壇前，使用地圖最右側傳送門。</dd>
        <dt>入場次數</dt><dd>扣 1 次突襲次數。</dd>
        <dt>主要獎勵</dt><dd>阿卡伊農裝備寶箱、阿卡伊農勳章寶箱、時間碎片寶箱。</dd>
      </dl>
      <p className="guide-sources"><Source url={akairumSource} label="官方入場條件"/> · <Source url={raidSource} label="官方掉落表"/></p>
    </article>}
    </div>
    {!matches.length && !akairumVisible && <p role="status">目前沒有符合條件的副本。</p>}
  </>
}

type GuidePageProps = {page:string; level:number; job:string; accountUid?:string; character?:GuideCharacter}

export function GuidePage({accountUid,...props}: GuidePageProps) {
  const scopeKey = accountUid === undefined ? 'guest' : 'account:'+accountUid
  return <GuideAccount.Provider value={accountUid}>
    <GuideRoute key={scopeKey} {...props} signedIn={accountUid !== undefined}/>
  </GuideAccount.Provider>
}

function GuideRoute({page,level,job,character,signedIn}: Omit<GuidePageProps,'accountUid'> & {signedIn:boolean}) {
  const pageContent = (() => {
    switch(page) {
      case 'classes': return <Classes job={job}/>
      case 'skills': return <Skills key={JSON.stringify([character?.id,job])} job={job} character={character}/>
      case 'leveling': return <Leveling key={job+'-'+level} level={level} job={job}/>
      case 'equipment': return <Equipment key={job+'-'+level} level={level} job={job}/>
      case 'monsters': return <Monsters/>
      case 'parties': return <Parties level={level}/>
      case 'tools': return <Tools/>
      default: return <p>此攻略頁面目前無資料。<Source url={official+'/guide'} label="官方遊戲指南"/></p>
    }
  })()
  const personalPage = page==='skills' || page==='equipment' || page==='tools'
  return <div className="guide-section">
    {personalPage && <p className="guide-meta">{signedIn ? '目前帳號的攻略紀錄' : '訪客的攻略紀錄'}僅存於此瀏覽器，跨裝置同步範圍為角色管理與任務等雲端資料。</p>}
    {pageContent}
  </div>
}
