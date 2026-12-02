import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { allowedSkillPoints, chanceOfSuccess, hourly, pointBudget, remainingExperience } from './calculations'
import { findJob, jobs, recommendMap, searchDrops } from './data'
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
})
