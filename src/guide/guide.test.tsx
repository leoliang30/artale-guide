import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { allowedSkillPoints, chanceOfSuccess, hourly, pointBudget, remainingExperience } from './calculations'
import { findJob, jobs, maps, recommendMap, searchDrops } from './data'
import { huntingDetails } from './huntingDetails'
import { GuidePage } from './index'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('台灣正式版攻略', () => {
  it('索引包含十二個冒險家及五個皇家騎士團', () => {
    expect(new Set(jobs.map((job) => job.id)).size).toBe(17)
    expect(jobs.filter((job) => job.group === '冒險家')).toHaveLength(12)
    expect(findJob('大魔導士(冰、雷)')?.id).toBe('archmage-il')
    expect(findJob('破風使者')?.id).toBe('windbreaker')
    expect(recommendMap(79)).toBe('被遺忘的時間之路<3>')
    expect(recommendMap(150)).toBe('毀滅公園 I')
    expect(searchDrops('披風智力卷軸６０％').map((entry) => entry.monster)).toEqual(['拉圖斯'])
  })

  it('收錄公告中仍生效的技能上限，代表數值連到同職業官方技能', () => {
    const adventurers = jobs.filter((job) => job.group==='冒險家')
    expect(adventurers.map((job) => job.skills.length)).toEqual([9,15,7,14,11,14,9,6,7,9,12,17])
    expect(jobs.filter((job) => job.group==='皇家騎士團').map((job) => job.skills.length)).toEqual([27,29,27,25,25])
    for (const job of jobs) {
      expect(job.source).toBe('https://artale.live/tw/patch-notes/cygnus-knights/'+job.id)
      expect(new Set(job.skills.map(([,name]) => name)).size).toBe(job.skills.length)
      expect(job.skills.every(([stage,name,max]) => stage>=1 && stage<=4 && !!name && Number.isInteger(max) && max>0 && max<=40)).toBe(true)
    }
    for (const job of adventurers) {
      expect(job.effects).toHaveLength(2)
      for (const effect of job.effects) {
        expect(job.skills.some(([,name]) => name===effect.name)).toBe(true)
        expect(effect.source.split('#')[0]).toBe(job.source)
        expect(effect.source.split('#')[1]).toMatch(/^skill-\d+$/)
        expect(effect.summary).toMatch(/\d/)
      }
    }
    expect(findJob('黑騎士')?.skills).toContainEqual([3,'龍爆擊',30])
    expect(findJob('黑騎士')?.skills).not.toContainEqual([3,'矛連擊',30])
    expect(findJob('火毒')?.skills).not.toContainEqual([2,'緩速術',20])
    expect(findJob('聖騎士')?.skills).not.toContainEqual([4,'武神防禦',30])
  })

  it('既存方案可調整已移除技能的點數', () => {
    const key = 'artale.guide.skills'
    localStorage.setItem(key,JSON.stringify({'darkknight/3':{job:'darkknight',stage:3,budget:30,points:{矛連擊:25,力量消除:5},custom:[]}}))
    render(<GuidePage page="skills" level={80} job="黑騎士"/>)
    fireEvent.change(screen.getByLabelText('轉職階段'),{target:{value:'3'}})
    expect(screen.getByText('5 / 30 SP')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('矛連擊')
    expect(screen.queryByLabelText('矛連擊 點數')).toBeNull()
    fireEvent.change(screen.getByLabelText('龍爆擊 點數'),{target:{value:'25'}})
    fireEvent.click(screen.getByRole('button',{name:'儲存方案'}))
    expect(JSON.parse(localStorage.getItem(key) ?? '{}')['darkknight/3'].points).toEqual({龍爆擊:25,力量消除:5})
  })

  it('以主要掉落反查地圖，並完整索引收錄的 22 個怪物', () => {
    expect(maps.filter((map) => (huntingDetails[map.name]?.drops.length ?? 0)>0)).toHaveLength(13)
    expect(maps.flatMap((map) => huntingDetails[map.name]?.mobs ?? [])).toHaveLength(22)
    render(<GuidePage page="monsters" level={150} job="拳霸"/>)
    fireEvent.change(screen.getByLabelText('搜尋怪物、裝備、卷軸、地圖'),{target:{value:'短杖魔力卷軸６０％'}})
    expect(screen.getByRole('heading',{name:'毀滅公園 I · 地圖掉落'})).toBeTruthy()
    expect(screen.getByText(/個別怪物和機率待確認/)).toBeTruthy()
  })

  it('模擬器限制技能上限與總 SP，分轉保存並可清除', () => {
    const { unmount } = render(<GuidePage page="skills" level={100} job="聖魂劍士"/>)
    fireEvent.change(screen.getByLabelText('本轉可用 SP'),{target:{value:'12'}})
    fireEvent.change(screen.getByLabelText('劍氣縱橫 點數'),{target:{value:'18'}})
    expect((screen.getByLabelText('劍氣縱橫 點數') as HTMLInputElement).value).toBe('12')
    fireEvent.click(screen.getByRole('button',{name:'儲存方案'}))
    unmount()
    render(<GuidePage page="skills" level={100} job="聖魂劍士"/>)
    expect((screen.getByLabelText('劍氣縱橫 點數') as HTMLInputElement).value).toBe('12')
    fireEvent.change(screen.getByLabelText('轉職階段'),{target:{value:'2'}})
    expect((screen.getByLabelText('靈魂之刃 點數') as HTMLInputElement).value).toBe('0')
    fireEvent.change(screen.getByLabelText('轉職階段'),{target:{value:'1'}})
    fireEvent.click(screen.getByRole('button',{name:'重置配點'}))
    expect((screen.getByLabelText('劍氣縱橫 點數') as HTMLInputElement).value).toBe('0')
  })

  it('行情記錄依名稱搜尋並能跨重新開啟保存', () => {
    const { unmount } = render(<GuidePage page="equipment" level={75} job="主教"/>)
    fireEvent.change(screen.getByLabelText('物品'),{target:{value:'發條鐘'}})
    fireEvent.change(screen.getByLabelText('價格（楓幣）'),{target:{value:'20000'}})
    fireEvent.click(screen.getByRole('button',{name:'新增行情'}))
    expect(screen.getByText(/發條鐘 · 20,000 楓幣/)).toBeTruthy()
    unmount()
    render(<GuidePage page="equipment" level={75} job="主教"/>)
    fireEvent.change(screen.getByLabelText('搜尋行情'),{target:{value:'發條鐘'}})
    expect(screen.getByText(/發條鐘 · 20,000 楓幣/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button',{name:'刪除行情 發條鐘'}))
    expect(screen.queryByText(/發條鐘 · 20,000 楓幣/)).toBeNull()
  })

  it('在同一頁切換登入帳號與訪客時，隔開行情與尚未提交的輸入', () => {
    const props = {page:'equipment',level:75,job:'主教'}
    localStorage.setItem('artale.guide.market',JSON.stringify([{id:'guest',name:'訪客行情',amount:25,detail:'',date:'2026-12-02'}]))
    const { rerender } = render(<GuidePage {...props} accountUid="account.one"/>)
    expect(screen.queryByText(/訪客行情 ·/)).toBeNull()
    fireEvent.change(screen.getByLabelText('物品'),{target:{value:'帳號一行情'}})
    fireEvent.change(screen.getByLabelText('價格（楓幣）'),{target:{value:'1000'}})
    fireEvent.click(screen.getByRole('button',{name:'新增行情'}))
    fireEvent.change(screen.getByLabelText('物品'),{target:{value:'尚未送出'}})

    rerender(<GuidePage {...props} accountUid="account.two"/>)
    expect(screen.queryByText(/帳號一行情 ·/)).toBeNull()
    expect(screen.queryByText(/訪客行情 ·/)).toBeNull()
    expect((screen.getByLabelText('物品') as HTMLInputElement).value).toBe('')

    rerender(<GuidePage {...props}/>)
    expect(screen.getByText(/訪客行情 ·/)).toBeTruthy()
    expect(screen.queryByText(/帳號一行情 ·/)).toBeNull()

    rerender(<GuidePage {...props} accountUid="account.one"/>)
    expect(screen.getByText(/帳號一行情 ·/)).toBeTruthy()
    expect(screen.queryByText(/訪客行情 ·/)).toBeNull()
  })

  it('同職業的角色方案獨立，訪客舊方案可手動複製且保留原件', () => {
    const props = {page:'skills',level:75,job:'聖魂劍士'}
    const first = {id:'one',name:'角色一'}
    const second = {id:'two',name:'角色二'}
    const skillInput = () => screen.getByLabelText('劍氣縱橫 點數') as HTMLInputElement
    const save = () => fireEvent.click(screen.getByRole('button',{name:'儲存方案'}))
    localStorage.setItem('artale.guide.skills',JSON.stringify({'soulmaster/1':{job:'soulmaster',stage:1,budget:30,points:{劍氣縱橫:3},custom:[]}}))
    const { rerender } = render(<GuidePage {...props} character={first}/>)
    expect(skillInput().value).toBe('0')
    fireEvent.click(screen.getByRole('button',{name:'複製未分配方案到角色'}))
    expect(skillInput().value).toBe('3')
    fireEvent.change(skillInput(),{target:{value:'12'}})
    save()

    rerender(<GuidePage {...props} character={second}/>)
    expect(skillInput().value).toBe('0')
    fireEvent.change(skillInput(),{target:{value:'9'}})
    save()

    rerender(<GuidePage {...props} character={first} accountUid="account.one"/>)
    expect(skillInput().value).toBe('0')
    expect(screen.queryByRole('button',{name:'複製未分配方案到角色'})).toBeNull()
    fireEvent.change(skillInput(),{target:{value:'16'}})
    save()

    rerender(<GuidePage {...props} character={first} accountUid="account.two"/>)
    expect(skillInput().value).toBe('0')
    rerender(<GuidePage {...props} character={first} accountUid="account.one"/>)
    expect(skillInput().value).toBe('16')
    rerender(<GuidePage {...props} character={first}/>)
    expect(skillInput().value).toBe('12')
    rerender(<GuidePage {...props} character={second}/>)
    expect(skillInput().value).toBe('9')
    rerender(<GuidePage {...props}/>)
    expect(skillInput().value).toBe('3')
  })
})

describe('八項遊戲工具', () => {
  it('公式處理零時長、超出預算及卷軸極端值', () => {
    expect(chanceOfSuccess(60,2)).toBeCloseTo(0.84)
    expect(chanceOfSuccess(100,1)).toBe(1)
    expect(chanceOfSuccess(100,0)).toBe(0)
    expect(chanceOfSuccess(0,100)).toBe(0)
    expect(hourly(-55,15)).toBe(-220)
    expect(hourly(1,0)).toBeNull()
    expect(remainingExperience(20,30)).toBe(0)
    expect(pointBudget(30,70,3,1)).toBe(121)
    expect(allowedSkillPoints(30,15,22,12)).toBe(10)
  })

  it('提供全部八項入口與可操作的試算', () => {
    render(<GuidePage page="tools" level={30} job="英雄"/>)
    expect(screen.getAllByRole('heading',{level:2})).toHaveLength(8)
    const scroll = screen.getByRole('heading',{name:'卷軸強化成功率計算器'}).closest('article')!
    fireEvent.change(within(scroll).getByLabelText('獨立嘗試次數'),{target:{value:'2'}})
    expect(within(scroll).getByText('至少一次 84% · 全數成功 36%')).toBeTruthy()
  })

  it('隔開同一裝置上不同帳號的收益及楓幣紀錄', () => {
    const props = {page:'tools',level:30,job:'英雄'}
    const { rerender } = render(<GuidePage {...props} accountUid="account.one"/>)
    const mesoLedger = screen.getByRole('heading',{name:'楓幣收支紀錄'}).closest('article')!
    const huntLedger = screen.getByRole('heading',{name:'每小時經驗值及楓幣收益紀錄'}).closest('article')!
    fireEvent.change(within(mesoLedger).getByLabelText('項目'),{target:{value:'角色補給'}})
    fireEvent.change(within(mesoLedger).getByLabelText('楓幣'),{target:{value:'100'}})
    fireEvent.click(within(mesoLedger).getByRole('button',{name:'新增收支'}))
    fireEvent.change(within(huntLedger).getByLabelText('地圖或測試組合'),{target:{value:'打怪練等'}})
    for (const [label,value] of [['實測分鐘','15'],['EXP 增量','200'],['楓幣收入','100'],['補給等成本','20']]) {
      fireEvent.change(within(huntLedger).getByLabelText(label),{target:{value}})
    }
    fireEvent.click(within(huntLedger).getByRole('button',{name:'新增實測'}))
    expect(screen.getByText(/角色補給 ·/)).toBeTruthy()
    expect(screen.getByText(/打怪練等 ·/)).toBeTruthy()

    rerender(<GuidePage {...props} accountUid="account.two"/>)
    expect(screen.queryByText(/角色補給 ·/)).toBeNull()
    expect(screen.queryByText(/打怪練等 ·/)).toBeNull()
    rerender(<GuidePage {...props}/>)
    expect(screen.queryByText(/角色補給 ·/)).toBeNull()
    expect(screen.queryByText(/打怪練等 ·/)).toBeNull()
    rerender(<GuidePage {...props} accountUid="account.one"/>)
    expect(screen.getByText(/角色補給 ·/)).toBeTruthy()
    expect(screen.getByText(/打怪練等 ·/)).toBeTruthy()
  })
})
