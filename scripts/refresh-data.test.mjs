import {describe,expect,it} from 'vitest'
import {buildSnapshot,parseAnnouncementList,parseEventList,parseRobots} from './refresh-data.mjs'

const notice = (id, category, title) => '<a href="/tw/updates/'+id+'" class="row"><div class="notice-badges"><span class="tag tag-x">'+category+'</span></div><span class="title">'+title+'</span><span class="date">2026.12.01</span></a>'
const event = '<a class="event-card" href="/tw/events/fall"><div class="thumb"><span class="event-card-state">進行中</span></div><div class="body"><div class="title">冬季活動</div><div class="date">2026.12.01</div></div></a>'

describe('公開公告索引解析', () => {
  it('只採用合法 Artale URL 並略過制裁資料', () => {
    const html = notice('abc','活動','準備 &amp; 啟程') + notice('def','制裁','名單')
    expect(parseAnnouncementList(html)).toEqual([{id:'abc',category:'活動',date:'2026-12-01',title:'準備 & 啟程',url:'https://artale.live/tw/updates/abc'}])
    expect(()=>parseAnnouncementList('<main>來源結構改動</main>')).toThrow()
  })

  it('擷取活動卡片及日期，場次狀態留給人工審核', () => {
    expect(parseEventList(event)).toEqual([{id:'fall',category:'活動',date:'2026-12-01',title:'冬季活動',url:'https://artale.live/tw/events/fall'}])
    expect(()=>parseEventList('<main>來源結構改動</main>')).toThrow()
  })

  it('遵從更精確的 robots 途徑與同長度允許規則', () => {
    const allowed = parseRobots('User-Agent: *\nAllow: /\nDisallow: /api/v1/news/*/sanction-list\nDisallow: /tw/updates\nAllow: /tw/updates/new')
    expect(allowed(new URL('https://artale.live/tw/updates'))).toBe(false)
    expect(allowed(new URL('https://artale.live/tw/updates/new'))).toBe(true)
    expect(allowed(new URL('https://artale.live/api/v1/news/abc/sanction-list'))).toBe(false)
    expect(()=>parseRobots('<html>維護中</html>')).toThrow()
  })

  it('依識別去重、保留最近來源修改時間並標註待審', async () => {
    const start='2026-12-02T10:00:00.000Z'
    const next='2026-12-03T10:00:00.000Z'
    let revision='原始內容'
    async function get(url) {
      if (url.pathname==='/robots.txt') return 'User-Agent: *\nAllow: /'
      if (url.pathname==='/tw/updates') return notice('abc','活動','出發')
      if (url.pathname==='/tw/events') return event
      return '<main><article>一份範例官方內文。日期、活動說明和領取限制。'+revision+'</article></main>'
    }
    const initial = await buildSnapshot({entries:[], references:[], pendingReviews:[]},get,start)
    expect(initial.entries).toHaveLength(2)
    expect(initial.pendingReviews.length).toBeGreaterThan(2)
    const unchanged = await buildSnapshot(initial,get,next)
    expect(unchanged.version).toBe(initial.version)
    expect(unchanged.entries[0].lastChanged).toBe(start)
    revision='公告更新'
    const changed=await buildSnapshot(unchanged,get,next)
    expect(changed.version).not.toBe(initial.version)
    expect(changed.entries[0].lastChanged).toBe(next)
    await expect(buildSnapshot(changed,async () => {throw new Error('暫時離線')})).rejects.toThrow('暫時離線')
    expect(changed.entries[0].lastChanged).toBe(next)
  })
})
