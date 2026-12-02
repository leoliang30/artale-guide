import { useState } from 'react'
import { chanceOfSuccess, hourly, percent, pointBudget, remainingExperience } from './calculations'
import { useGuideStorage } from './storage'

type Input = { label: string; initial: number; step?: number; max?: number }
type Calculator = {
  title: string
  fields: Input[]
  formula: string
  result: (values: number[]) => string
}

const format = (number: number) => number.toLocaleString('zh-TW', {maximumFractionDigits: 2})
const number = (label: string, initial: number, step?: number, max?: number): Input => ({label, initial, step, max})
const rate = (amount: number, minutes: number) => {
  const value = hourly(amount, minutes)
  return value === null ? '請填寫大於 0 的分鐘數' : format(value)
}
const calculators: Calculator[] = [
  {
    title:'經驗值計算器',
    fields:[number('該等級升級所需 EXP',0),number('目前已累積 EXP',0),number('每隻基礎 EXP',0),number('適用倍率',1,0.01),number('擊倒數量',0)],
    formula:'剩餘 EXP＝升級需求－已累積（最低 0）。本次 EXP＝每隻基礎 EXP × 適用倍率 × 擊倒數。請填遊戲畫面的數字，倍率由你依遊戲條件輸入。',
    result:([target,current,base,multiplier,kills]) => '剩餘 ' + format(remainingExperience(target,current)) + ' EXP · 本次估計 ' + format(base*multiplier*kills) + ' EXP',
  },
  {
    title:'預估升級時間計算器',
    fields:[number('尚需 EXP',0),number('實測獲得 EXP',0),number('實測分鐘',10,0.01)],
    formula:'尚需 EXP ÷（實測 EXP ÷ 實測分鐘）＝預計分鐘數，假設後續效率相同。',
    result:([remaining,gained,minutes]) => gained>0 && minutes>0 ? '估計 ' + format(remaining*minutes/gained) + ' 分鐘' : '請填寫大於 0 的實測 EXP 與時間',
  },
  {
    title:'技能點數計算器',
    fields:[number('起始等級',30),number('目標等級',70),number('每級 SP',3),number('轉職等額外 SP',0),number('已分配 SP',0)],
    formula:'（目標－起始）級 × 每級 SP ＋ 額外 SP － 已分配 SP。預設每級 3 點供試算，可依轉職與版本調整。',
    result:([from,to,each,bonus,used]) => to<from ? '目標等級須至少等於起始等級' : '可分配 ' + format(pointBudget(from,to,each,bonus)) + ' SP · 餘額 ' + format(pointBudget(from,to,each,bonus)-used) + ' SP',
  },
  {
    title:'能力值配點計算器',
    fields:[number('起始等級',10),number('目標等級',30),number('每級 AP',5),number('額外 AP',0),number('分配力量',0),number('分配敏捷',0),number('分配智力',0),number('分配幸運',0)],
    formula:'（目標－起始）級 × 每級 AP ＋ 額外 AP － 四項分配總額。每級 5 點為可修改的估算輸入，裝備門檻請依遊戲核對。',
    result:([from,to,each,bonus,str,dex,int,luk]) => to<from ? '目標等級須至少等於起始等級' : '可分配 ' + format(pointBudget(from,to,each,bonus)) + ' AP · 餘額 ' + format(pointBudget(from,to,each,bonus)-str-dex-int-luk) + ' AP',
  },
  {
    title:'卷軸強化成功率計算器',
    fields:[number('單次成功率 %',60,0.01,100),number('獨立嘗試次數',1,1,9999)],
    formula:'至少成功一次＝1－(1－成功率)ⁿ。全數成功＝成功率ⁿ。假設各次獨立、成功率固定，請從遊戲道具或官方機率資料輸入。',
    result:([p,tries]) => tries===0 ? '未嘗試' : '至少一次 ' + format(chanceOfSuccess(p,tries)*100) + '% · 全數成功 ' + format(percent(p)**tries*100) + '%',
  },
  {
    title:'藥水消耗成本計算器',
    fields:[number('HP 藥水單價',0),number('HP 藥水用量',0),number('MP 藥水單價',0),number('MP 藥水用量',0),number('實測分鐘',10,0.01)],
    formula:'HP 單價 × 用量 ＋ MP 單價 × 用量＝總成本。總成本 ÷ 分鐘 × 60＝每小時成本。',
    result:([hp,hpQty,mp,mpQty,minutes]) => format(hp*hpQty+mp*mpQty) + ' 楓幣 · 每小時 ' + rate(hp*hpQty+mp*mpQty,minutes),
  },
]

function CalculatorCard({ calculator }: { calculator: Calculator }) {
  const [values, setValues] = useState(calculator.fields.map((field) => String(field.initial)))
  const parsed = values.map(Number)
  const valid = values.every((value,index) => {
    const field = calculator.fields[index]
    const amount = parsed[index]
    return value.trim() !== '' && Number.isFinite(amount) && amount >= 0 && amount <= (field.max ?? 1_000_000_000_000) && (field.step !== undefined && field.step < 1 || Number.isInteger(amount))
  })
  return <article className="guide-card">
    <h2>{calculator.title}</h2>
    <div className="guide-fields">{calculator.fields.map((field,index) => <label key={field.label}>
      {field.label}<input type="number" min={0} max={field.max} step={field.step ?? 1} value={values[index]} onChange={(event) => setValues(values.map((value,i) => i === index ? event.target.value : value))}/>
    </label>)}</div>
    <output aria-live="polite">{valid ? calculator.result(parsed) : '請填寫有效的非負數值'}</output>
    <p className="guide-meta">{calculator.formula}</p>
  </article>
}

type Entry = { id: string; name: string; amount: number; date: string }
type Hunt = { id: string; map: string; minutes: number; exp: number; income: number; cost: number }
const defaultEntry = {name:'', amount:'', type:'income'}
const defaultHunt = {map:'',minutes:'',exp:'',income:'',cost:''}
const safeInt = (value: string) => value.trim() !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0

function MesoLedger() {
  const [entries, save] = useGuideStorage<Entry[]>('meso-ledger',[])
  const [form, setForm] = useState(defaultEntry)
  const [message, setMessage] = useState('')
  const balance = entries.reduce((sum, entry) => sum + entry.amount, 0)
  function store(next: Entry[]) {
    setMessage(save(next) ? '' : '瀏覽器儲存失敗，紀錄暫留本頁')
  }
  return <article className="guide-card">
    <h2>楓幣收支紀錄</h2>
    <form onSubmit={(event) => {
      event.preventDefault()
      if (!form.name.trim() || !safeInt(form.amount) || Number(form.amount) === 0) return
      store([{id:crypto.randomUUID(),name:form.name.trim(),amount:Number(form.amount)*(form.type === 'income' ? 1 : -1),date:new Date().toISOString()}, ...entries])
      setForm(defaultEntry)
    }}>
      <div className="guide-fields">
        <label>項目<input required value={form.name} maxLength={100} onChange={(e) => setForm({...form,name:e.target.value})}/></label>
        <label>類型<select value={form.type} onChange={(e) => setForm({...form,type:e.target.value})}><option value="income">收入</option><option value="cost">支出</option></select></label>
        <label>楓幣<input required type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} value={form.amount} onChange={(e) => setForm({...form,amount:e.target.value})}/></label>
      </div>
      <button type="submit">新增收支</button>
    </form>
    <output aria-live="polite">收支淨額 {format(balance)} 楓幣</output>
    {message && <p role="status">{message}</p>}
    <p className="guide-meta">依輸入紀錄加總收入和支出，儲存在目前瀏覽器。</p>
    {entries.length ? <ul className="guide-records">{entries.map((entry) => <li key={entry.id}><span>{entry.name} · {format(entry.amount)} 楓幣 · {new Date(entry.date).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'})}</span><button onClick={() => store(entries.filter((item) => item.id !== entry.id))} aria-label={'刪除收支紀錄 '+entry.name}>刪除</button></li>)}</ul> : <p>尚無紀錄</p>}
  </article>
}

function HuntLedger() {
  const [entries, save] = useGuideStorage<Hunt[]>('hunt-ledger',[])
  const [form, setForm] = useState(defaultHunt)
  const [message, setMessage] = useState('')
  const fields = [['minutes','實測分鐘'],['exp','EXP 增量'],['income','楓幣收入'],['cost','補給等成本']] as const
  function store(next: Hunt[]) {
    setMessage(save(next) ? '' : '瀏覽器儲存失敗，紀錄暫留本頁')
  }
  return <article className="guide-card">
    <h2>每小時經驗值及楓幣收益紀錄</h2>
    <form onSubmit={(event) => {
      event.preventDefault()
      const {map,minutes,exp,income,cost} = form
      if (!map.trim() || !Number.isFinite(Number(minutes)) || Number(minutes)<=0 || ![exp,income,cost].every(safeInt)) return
      store([{id:crypto.randomUUID(),map:map.trim(),minutes:Number(minutes),exp:Number(exp),income:Number(income),cost:Number(cost)}, ...entries])
      setForm(defaultHunt)
    }}>
      <div className="guide-fields">
        <label>地圖或測試組合<input required maxLength={100} value={form.map} onChange={(e) => setForm({...form,map:e.target.value})}/></label>
        {fields.map(([key,label]) => <label key={key}>{label}<input required type="number" min={key==='minutes' ? 0.01 : 0} step={key==='minutes' ? 0.01 : 1} value={form[key]} onChange={(e) => setForm({...form,[key]:e.target.value})}/></label>)}
      </div>
      <button type="submit">新增實測</button>
    </form>
    <p className="guide-meta">EXP 或淨收入 ÷ 實測分鐘 × 60。淨收入為楓幣收入扣除補給等成本。紀錄儲存在目前瀏覽器。</p>
    {message && <p role="status">{message}</p>}
    {entries.length ? <ul className="guide-records">{entries.map((entry) => <li key={entry.id}><span>{entry.map} · 每小時 {rate(entry.exp,entry.minutes)} EXP · {rate(entry.income-entry.cost,entry.minutes)} 楓幣</span><button aria-label={'刪除實測 '+entry.map} onClick={() => store(entries.filter((item) => item.id !== entry.id))}>刪除</button></li>)}</ul> : <p>尚無紀錄</p>}
  </article>
}

export function Tools() {
  return <>
    <p className="guide-meta">適用 Artale 台灣版個人試算。遊戲數值、倍率與四捨五入以遊戲介面為準。</p>
    <div className="guide-grid">
      {calculators.slice(0,4).map((calculator) => <CalculatorCard key={calculator.title} calculator={calculator}/>)}
      <MesoLedger/>
      {calculators.slice(4).map((calculator) => <CalculatorCard key={calculator.title} calculator={calculator}/>)}
      <HuntLedger/>
    </div>
  </>
}
