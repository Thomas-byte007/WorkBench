/**
 * 每日简报 / AI 前沿的缓存与刷新调度（数据层 + 缓存层）
 *  - 打开应用自动检查更新；距上次成功刷新超过 30 分钟才自动刷新
 *  - 手动刷新（force）不受间隔限制，抓到的新内容立即入库展示
 *  - 多源并发、单源失败不影响其它源；失败的源保留上次成功缓存并记录失败时间
 *  - 离线可读缓存；推荐进度等个人数据不在这里
 */
import { useSyncExternalStore } from 'react'
import { NEWS_SOURCES, SOURCE_MAP, type NewsSource } from './sources'
import { ingest, mergeItems, pruneItems, type NewsItem } from './ingest'
import { fetchText, isOnline } from './fetch'
import { dayjs } from '../utils/date'

const KEY = 'workbench.news.v1'
const AUTO_INTERVAL = 30 * 60_000
const ATTEMPT_GAP = 20_000

export interface SourceStatus {
  at: number // 最近一次尝试时间
  ok: boolean
  count: number
  msg?: string
}

export interface NewsState {
  items: NewsItem[]
  lastSuccessAt: number // 最近一次「至少一个源成功」的时间
  lastAttemptAt: number
  sources: Record<string, SourceStatus>
  stars: Record<string, Record<string, number>> // 仓库 → 日期 → star 数，用于计算近期增长
  fetching: boolean
}

export interface RefreshResult {
  ok: number
  failed: number
  added: number
  skipped: 'inflight' | 'offline' | 'interval' | null
}

function load(): NewsState {
  const base: NewsState = { items: [], lastSuccessAt: 0, lastAttemptAt: 0, sources: {}, stars: {}, fetching: false }
  try {
    for (const k of ['workbench.hot.v3', 'workbench.hot.v2', 'workbench.hot.v1']) localStorage.removeItem(k)
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const p = JSON.parse(raw)
    return { ...base, ...p, items: Array.isArray(p.items) ? p.items : [], sources: p.sources || {}, stars: p.stars || {}, fetching: false }
  } catch {
    return base
  }
}

let state: NewsState = load()
const listeners = new Set<() => void>()
let inflight: Promise<RefreshResult> | null = null

function commit(next: NewsState) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* 存储已满：保留内存状态，页面仍可用 */
  }
  listeners.forEach((l) => l())
}

export function getNewsState() {
  return state
}
export function subscribeNews(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export function useNewsState(): NewsState {
  return useSyncExternalStore(subscribeNews, getNewsState, getNewsState)
}

async function fetchSource(src: NewsSource): Promise<NewsItem[]> {
  const text = await fetchText(src.url, { timeout: src.timeout, headers: { Accept: '*/*' } })
  let items = src.parse(text)
  if (src.filter) items = items.filter((it) => src.filter!.test(it.title))
  if (items.length === 0) throw new Error('解析出 0 条')
  return ingest({ items, source: src, now: Date.now() })
}

export const shouldAutoRefresh = (s: NewsState, now = Date.now()) =>
  !s.fetching && (s.lastSuccessAt === 0 || now - s.lastSuccessAt > AUTO_INTERVAL) && now - s.lastAttemptAt > ATTEMPT_GAP

/** 刷新所有数据源。force=true 为手动刷新，跳过本地间隔限制 */
export function refreshNews(force = false): Promise<RefreshResult> {
  if (inflight) return inflight
  if (!force && !shouldAutoRefresh(state)) return Promise.resolve({ ok: 0, failed: 0, added: 0, skipped: 'interval' })
  if (!isOnline()) return Promise.resolve({ ok: 0, failed: 0, added: 0, skipped: 'offline' })
  inflight = run()
  const done = () => {
    inflight = null
  }
  inflight.then(done, done)
  return inflight
}

async function run(): Promise<RefreshResult> {
  const now = Date.now()
  const before = new Set(state.items.map((it) => it.id))
  commit({ ...state, fetching: true, lastAttemptAt: now })
  const results = await Promise.allSettled(NEWS_SOURCES.map((src) => fetchSource(src)))
  const at = Date.now()
  const today = dayjs(at).format('YYYY-MM-DD')
  let items = state.items
  const sources: Record<string, SourceStatus> = { ...state.sources }
  const stars: Record<string, Record<string, number>> = { ...state.stars }
  let ok = 0
  let failed = 0
  results.forEach((r, i) => {
    const src = NEWS_SOURCES[i]
    if (r.status === 'fulfilled') {
      ok++
      items = mergeItems(items, src.id, r.value, at)
      sources[src.id] = { at, ok: true, count: r.value.length }
      for (const it of r.value) {
        if (!it.repo) continue
        const prev = stars[it.repo.fullName] || {}
        stars[it.repo.fullName] = { ...prev, [today]: it.repo.stars }
      }
    } else {
      failed++
      sources[src.id] = { at, ok: false, count: state.sources[src.id]?.count ?? 0, msg: r.reason instanceof Error ? r.reason.message : String(r.reason) }
    }
  })
  // 近期增长：与最近一次不同日期的快照比较；首次见到该仓库时无法得知增长，保持未知
  const withGrowth = items.map((it) => {
    if (!it.repo) return it
    const snap = stars[it.repo.fullName] || {}
    const days = Object.keys(snap).filter((d) => d !== today).sort()
    const last = days.length > 0 ? snap[days[days.length - 1]] : null
    return { ...it, repo: { ...it.repo, growth: last != null ? it.repo.stars - last : null } }
  })
  items = pruneItems(withGrowth, at)
  const added = items.filter((it) => !before.has(it.id)).length
  commit({
    items,
    sources,
    stars,
    fetching: false,
    lastAttemptAt: state.lastAttemptAt,
    lastSuccessAt: ok > 0 ? at : state.lastSuccessAt,
  })
  return { ok, failed, added, skipped: null }
}

export function clearNewsCache() {
  commit({ ...state, items: [], sources: {}, stars: {}, lastSuccessAt: 0 })
}

export const sourceName = (id: string) => SOURCE_MAP[id]?.name || id
