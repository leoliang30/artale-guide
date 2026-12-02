import { createHash } from 'node:crypto'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const base = 'https://artale.live'
const userAgent = 'ArtaleGuideData/1.0 (public announcement index)'
const output = new URL('../src/guide/official-announcements.json', import.meta.url)
const lists = [
  { path: '/tw/updates', category: undefined },
  { path: '/tw/events', category: '活動', eventCards:true },
  { path: '/tw/updates?category=update', category: '更新' },
]
const fixedReferences = [
  { path: '/tw/patch-notes/cygnus-knights', title: '皇家騎士團登場及冒險家平衡調整', category: '職業平衡' },
  { path: '/tw/events/cqlht8fzxkriqqavn37k3g9g', title: '皇家騎士團登場紀念活動', category: '活動' },
  { path: '/tw/updates/qbd75l25nnyw1hsdcwe24ei9', title: '35 組創作者兌換券', category: '序號' },
  { path: '/tw/updates/s8327xod0zq9qvaxrvr3p6z3', title: '創作者同樂會 Part.2', category: '序號' },
]
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }
const digest = (text) => createHash('sha256').update(text).digest('hex')
const readPlain = (html) => html.replace(/<[^>]*>/g,'').replace(/&#(x[\da-f]+|\d+);|&([a-z]+);/gi,(original,code,named)=>{
  if (named) return entities[named] ?? original
  const point = code.startsWith('x') ? Number.parseInt(code.slice(1),16) : Number(code)
  return point <= 0x10ffff ? String.fromCodePoint(point) : original
}).replace(/\s+/g,' ').trim()

function safeSourceUrl(path) {
  const normalized = new URL(path,base)
  if (normalized.origin !== base || !normalized.pathname.startsWith('/tw/')) throw new Error('來源路徑無效')
  return normalized
}

export function parseAnnouncementList(html, fallbackCategory) {
  const entries = []
  for (const anchor of html.matchAll(/<a\b([^>]*\bclass="[^"]*\brow\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/giu)) {
    const url = anchor[1].match(/\bhref="(\/tw\/(?:updates|news)\/[a-z0-9_-]+)"/i)?.[1]
    const title = readPlain(anchor[2].match(/<span class="title">([\s\S]*?)<\/span>/iu)?.[1] ?? '')
    const date = anchor[2].match(/<span class="date">(\d{4}\.\d{2}\.\d{2})<\/span>/u)?.[1].replaceAll('.','-')
    const category = readPlain(anchor[2].match(/<span class="tag\b[^"]*">([^<]*)<\/span>/iu)?.[1] ?? fallbackCategory ?? '')
    if (!url || !title || !date || !category) continue
    if (category === '制裁') continue
    entries.push({id:url.split('/').at(-1), title, url:safeSourceUrl(url).href, date, category})
  }
  if (!entries.length) throw new Error('公告列表格式異動或無資料')
  return entries
}

export function parseEventList(html) {
  const entries = []
  for (const anchor of html.matchAll(/<a\b[^>]*\bhref="(\/tw\/events\/[a-z0-9_-]+)"[^>]*>([\s\S]*?)<\/a>/giu)) {
    const url = anchor[1]
    const title = readPlain(anchor[2].match(/<div class="title">([\s\S]*?)<\/div>/iu)?.[1] ?? '')
    const date = anchor[2].match(/(?:span|div) class="date">(\d{4}\.\d{2}\.\d{2})</u)?.[1].replaceAll('.','-')
    if (!title || !date) continue
    entries.push({id:url.split('/').at(-1),title,url:safeSourceUrl(url).href,date,category:'活動'})
  }
  if (!entries.length) throw new Error('活動列表格式異動或無資料')
  return entries
}

export function parseRobots(text, agent = 'ArtaleGuideData') {
  const groups = []
  let group
  for (const line of text.split(/\r?\n/u)) {
    const match = line.replace(/#.*/u,'').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/iu)
    if (!match) continue
    const [,rule,val] = match
    if (rule.toLowerCase()==='user-agent') {
      if (!group || group.directives.length) {
        group = { agents:[], directives:[] }
        groups.push(group)
      }
      group.agents.push(val.toLowerCase())
    } else if (group && val) group.directives.push({rule:rule.toLowerCase(), value:val})
  }
  if (!groups.length) throw new Error('無法確認 robots.txt 設定')
  const named = groups.filter((item)=>item.agents.includes(agent.toLowerCase()))
  const applicable = named.length ? named : groups.filter((item)=>item.agents.includes('*'))
  const directives = applicable.flatMap((item)=>item.directives)
  return (url) => {
    const path = url.pathname + url.search
    const matches = directives.filter(({value})=>{
      const includesEnd = value.endsWith('$')
      const pattern = (includesEnd ? value.slice(0,-1) : value).split('*').map((part)=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')
      return new RegExp('^'+pattern+(includesEnd ? '$' : ''),'u').test(path)
    }).sort((left,right)=>right.value.length-left.value.length || Number(right.rule==='allow')-Number(left.rule==='allow'))
    return matches[0]?.rule !== 'disallow'
  }
}

async function fetchPublic(url) {
  const response = await fetch(url, {
    headers:{'User-Agent':userAgent, Accept:'text/html,text/plain;q=0.9'},
    redirect:'error',
    signal:AbortSignal.timeout(12_000),
  })
  if (!response.ok) throw new Error(url.pathname + ' HTTP ' + response.status)
  const size = Number(response.headers.get('content-length') ?? 0)
  if (size > 3_000_000) throw new Error(url.pathname + ' 超過預期大小')
  const content = await response.text()
  if (content.length > 3_000_000) throw new Error(url.pathname + ' 超過預期大小')
  return content
}

function sourceFingerprint(html) {
  const article = html.match(/<article\b[^>]*>([\s\S]+?)<\/article>/iu)?.[1]
  const lexical = [...html.matchAll(/\\"text\\":\\"((?:[^"\\]|\\.)*?)\\"/gu)].map((match) => match[1]).join('\n')
  if (lexical.length>100) return digest(lexical)
  const main = readPlain(article ?? html.match(/<main\b[^>]*>([\s\S]+?)<\/main>/iu)?.[1] ?? '')
  if (main.length<24) throw new Error('無法辨識官方內文')
  return digest(main)
}

const wait = (ms) => new Promise((resolve)=>setTimeout(resolve,ms))

export async function buildSnapshot(previous, fetchPage, observedAt = new Date().toISOString()) {
  const allowed = parseRobots(await fetchPage(new URL('/robots.txt',base)))
  async function get(pathname) {
    const url = safeSourceUrl(pathname)
    if (!allowed(url)) throw new Error('robots.txt 禁止存取 '+url.pathname)
    return fetchPage(url)
  }
  const indexed = new Map()
  for (const {path,category,eventCards} of lists) {
    const html = await get(path)
    const found = eventCards ? parseEventList(html) : parseAnnouncementList(html,category)
    for (const entry of found) {
      if (!indexed.has(entry.id)) indexed.set(entry.id,entry)
    }
  }
  const sorted = [...indexed.values()].sort((a,b)=>b.date.localeCompare(a.date))
  const previousById = new Map(previous.entries.map((entry)=>[entry.id,entry]))
  const newest = new Set(sorted.slice(0,5).map((entry)=>entry.id))
  const entries = []
  for (const entry of sorted) {
    const old = previousById.get(entry.id)
    const listHash = digest(JSON.stringify(entry))
    const sourceHash = newest.has(entry.id) ? sourceFingerprint(await get(new URL(entry.url).pathname)) : old?.sourceHash ?? null
    const changed = !old || old.listHash !== listHash || old.sourceHash !== sourceHash
    entries.push({
      ...entry, listHash, sourceHash, firstSeen:old?.firstSeen ?? observedAt,
      lastChanged:changed ? observedAt : old.lastChanged,
    })
  }
  const references = []
  for (const item of fixedReferences) {
    const sourceHash = sourceFingerprint(await get(item.path))
    const url = safeSourceUrl(item.path).href
    const prior = previous.references.find((entry)=>entry.url===url)
    references.push({title:item.title,category:item.category,url,sourceHash,lastChanged:prior?.sourceHash===sourceHash ? prior.lastChanged : observedAt})
  }
  const history = previous.entries.filter((entry)=>!indexed.has(entry.id))
  const current = [...entries,...history].slice(0,120)
  const pending = [...new Map([
    ...previous.pendingReviews.map((entry)=>[entry.url,entry]),
    ...current.filter((entry)=>entry.lastChanged===observedAt).map((entry)=>[entry.url,{
      title:entry.title, category:entry.category, url:entry.url, detectedAt:observedAt, sourceHash:entry.sourceHash ?? entry.listHash,
    }]),
    ...references.filter((entry)=>entry.lastChanged===observedAt).map((entry)=>[entry.url,{
      title:entry.title, category:entry.category, url:entry.url, detectedAt:observedAt, sourceHash:entry.sourceHash,
    }]),
  ]).values()].slice(-120)
  const version = digest(JSON.stringify([current.map((entry)=>[entry.id,entry.listHash,entry.sourceHash]), references.map((entry)=>entry.sourceHash)])).slice(0,16)
  return {schemaVersion:1, version, fetchedAt:observedAt, source:base+'/tw/updates', entries:current, references, pendingReviews:pending}
}

export async function refresh() {
  if (process.env.ARTALE_PUBLIC_HTML_AUTHORIZED !== 'true') {
    console.log('公開頁面自動存取的適用條款與取得授權待確認，沿用現有快照。')
    return
  }
  const path = fileURLToPath(output)
  const previous = JSON.parse(await readFile(path,'utf8'))
  const result = await buildSnapshot(previous,async (url)=>{
    await wait(450)
    return fetchPublic(url)
  })
  const temporary = join(dirname(path),'.official-announcements-'+process.pid+'.tmp')
  await writeFile(temporary,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
  await rename(temporary,path)
  console.log('公告 '+result.entries.length+' 筆，版本 '+result.version+'，待審核 '+result.pendingReviews.length+' 筆。')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  refresh().catch((error)=>{
    console.error('資料更新失敗，沿用最後成功快照。',error.message,error.cause?.code ?? '')
    process.exitCode = 1
  })
}
