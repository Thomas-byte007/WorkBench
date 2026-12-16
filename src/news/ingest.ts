/**
 * 新闻聚合层（纯函数）：入库、分类、打分、去重、按时间筛选。
 * 规则：
 *  - 只以新闻原始发布时间（publishedAt）判断时效；抓取时间（fetchedAt）单独记录，绝不冒充发布时间
 *  - 无法确认发布时间的条目单独成组（timeUnknown），不进入「每日要闻」
 *  - 超出时间范围的旧闻不进入默认简报，只保留在最近 7 天的历史里
 */
import type { BriefChannel, Channel, NewsGroup, NewsSource, RawNews } from './sources'
import { IMPORTANT_RE, MINOR_RE, classifyAi, isKaoyan, isLowValue } from './sources'
import { dayjs, dayKey } from '../utils/date'

export interface NewsItem {
  id: string
  group: NewsGroup
  channel: Channel
  title: string
  url: string
  summary?: string
  source: string
  sourceId: string
  publishedAt: number | null
  dayOnly?: boolean
  fetchedAt: number
  lang: 'zh' | 'en'
  weight: number
  score: number
  dupCount: number // 相同事件的来源数（含自身）
  alsoFrom: string[]
  companies: string[]
  repo?: { fullName: string; description: string; language: string | null; stars: number; topics: string[]; created: number; growth: number | null }
  release?: { repo: string; tag: string }
}

export interface IngestInput {
  items: RawNews[]
  source: NewsSource
  now: number
}

export function normalizeTitle(s: string): string {
  return s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '').replace(/^(快讯|独家|Breaking|Update)\s*/i, '').slice(0, 80)
}

function hash(s: string): string {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

const companiesOf = (text: string) => {
  const out: string[] = []
  for (const [re, name] of [
    [/\bOpenAI\b|GPT-?\d|ChatGPT/i, 'OpenAI'],
    [/\bAnthropic\b|Claude/i, 'Anthropic'],
    [/DeepMind|Gemini|Google/i, 'Google'],
    [/DeepSeek|深度求索/i, 'DeepSeek'],
    [/Qwen|通义千问|千问/i, 'Qwen'],
    [/智谱|GLM/i, '智谱'],
    [/Kimi|Moonshot|月之暗面/i, 'Kimi'],
  ] as [RegExp, string][]) {
    if (re.test(text)) out.push(name)
  }
  return out
}

const bigrams = (s: string) => {
  const set = new Set<string>()
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2))
  return set
}

/** 标题相似（字符二元组 Jaccard），用于识别同一事件的不同报道 */
export function similar(a: string, b: string): boolean {
  const na = normalizeTitle(a)
  const nb = normalizeTitle(b)
  if (na === nb) return true
  if (Math.abs(na.length - nb.length) > Math.max(na.length, nb.length) * 0.6) return false
  const A = bigrams(na)
  const B = bigrams(nb)
  if (A.size === 0 || B.size === 0) return false
  let inter = 0
  for (const x of A) if (B.has(x)) inter++
  const jaccard = inter / (A.size + B.size - inter)
  const containment = inter / Math.min(A.size, B.size) // 短标题几乎完全包含在长标题中（同一事件的后续报道）
  return jaccard >= 0.5 || containment >= 0.85
}

/** 把一个数据源本次抓到的原始条目加工为 NewsItem（含时效过滤） */
export function ingest({ items, source, now }: IngestInput): NewsItem[] {
  const out: NewsItem[] = []
  const minAt = now - 7 * 86400000
  for (const r of items) {
    if (!r.title || r.title.length < 4 || !r.url.startsWith('http')) continue
    if (r.publishedAt != null && r.publishedAt < minAt) continue // 超出一周，不入库
    if (r.publishedAt != null && r.publishedAt > now + 3600000) continue // 时钟/时区异常的未来时间视为不可信
    if (source.group === 'brief' && isLowValue(r.title)) continue
    let channel: Channel = r.channel || source.channel
    if (source.group === 'ai') channel = classifyAi(r.title, r.summary || '', r.channel, 'ai')
    else if (channel !== 'kaoyan' && isKaoyan(r.title)) channel = 'kaoyan'
    const title = r.repo ? r.repo.fullName : r.title
    const id = r.repo ? `gh:${r.repo.fullName}` : r.release ? `rel:${r.release.repo}:${r.release.tag}` : `n:${hash(normalizeTitle(r.title))}`
    const ageH = r.publishedAt != null ? (now - r.publishedAt) / 3600000 : 999
    let score = r.weight * 10
    if (ageH < 6) score += 0.8
    else if (ageH < 24) score += 0.4
    if (r.publishedAt == null) score -= 1
    if (r.release) score += 1 // 版本发布优先
    if (r.repo) score += 0.5
    if (source.group === 'brief') {
      if (IMPORTANT_RE.test(r.title)) score += 1.5
      if (MINOR_RE.test(r.title)) score -= 3
    }
    out.push({
      id,
      group: source.group,
      channel,
      title,
      url: r.url,
      summary: r.summary,
      source: source.name,
      sourceId: source.id,
      publishedAt: r.publishedAt,
      dayOnly: r.dayOnly,
      fetchedAt: now,
      lang: r.lang,
      weight: r.weight,
      score,
      dupCount: 1,
      alsoFrom: [],
      companies: source.group === 'ai' ? companiesOf(`${r.title} ${r.summary || ''}`) : [],
      repo: r.repo ? { ...r.repo, growth: null } : undefined,
      release: r.release,
    })
  }
  return out
}

/** 条目所属的「简报日」：有发布时间按发布日，否则按抓取日 */
export const itemDay = (it: NewsItem) => dayKey(it.publishedAt ?? it.fetchedAt)

/** 合并去重：同一事件保留权威度/评分最高者，记录其它来源 */
export function dedupe(list: NewsItem[]): NewsItem[] {
  const sorted = [...list].sort((a, b) => b.score - a.score)
  const kept: NewsItem[] = []
  for (const it of sorted) {
    const hit = kept.find(
      (k) =>
        k.id === it.id ||
        (k.group === it.group &&
          k.lang === it.lang &&
          (k.publishedAt == null) === (it.publishedAt == null) &&
          (k.publishedAt == null || Math.abs(k.publishedAt - (it.publishedAt ?? 0)) < 48 * 3600000) &&
          similar(k.title, it.title)),
    )
    if (!hit) {
      kept.push(it)
      continue
    }
    hit.dupCount++
    hit.score += 0.6 // 多家媒体报道的事件更重要
    if (!hit.alsoFrom.includes(it.source)) hit.alsoFrom.push(it.source)
    // 保留更权威的来源与更完整的摘要
    if (it.weight > hit.weight) {
      hit.source = it.source
      hit.sourceId = it.sourceId
      hit.url = it.url
      hit.weight = it.weight
    }
    if (!hit.summary && it.summary) hit.summary = it.summary
    if (hit.publishedAt == null && it.publishedAt != null) hit.publishedAt = it.publishedAt
  }
  return kept
}

/** 某数据源刷新成功后：替换该源的旧条目，再整体去重并裁剪到最近 7 天 */
export function mergeItems(existing: NewsItem[], sourceId: string, fresh: NewsItem[], now: number): NewsItem[] {
  const minDay = dayjs(now).subtract(6, 'day').format('YYYY-MM-DD')
  const rest = existing.filter((it) => it.sourceId !== sourceId && itemDay(it) >= minDay)
  return dedupe([...fresh, ...rest])
}

export function pruneItems(list: NewsItem[], now: number): NewsItem[] {
  const minDay = dayjs(now).subtract(6, 'day').format('YYYY-MM-DD')
  return dedupe(list.filter((it) => itemDay(it) >= minDay))
}

/** 默认简报的时间下限：昨天 00:00（本地时区，即北京时间） */
export const defaultSince = (now = Date.now()) => dayjs(now).subtract(1, 'day').startOf('day').valueOf()

export interface ChannelSlice {
  items: NewsItem[]
  unknownTime: NewsItem[]
}

/** 某频道条目：day = 'today'（昨天 00:00 起）或指定日期（历史简报） */
export function selectChannel(list: NewsItem[], group: NewsGroup, channel: Channel, day: string, now = Date.now()): ChannelSlice {
  let items: NewsItem[]
  if (day === 'today') {
    const since = defaultSince(now)
    items = list.filter((it) => it.group === group && it.channel === channel && it.publishedAt != null && it.publishedAt >= since)
    const today = dayjs(now).format('YYYY-MM-DD')
    const unknownTime = list.filter((it) => it.group === group && it.channel === channel && it.publishedAt == null && dayjs(it.fetchedAt).format('YYYY-MM-DD') === today)
    return { items: sortByScore(items), unknownTime: sortByScore(unknownTime) }
  }
  items = list.filter((it) => it.group === group && it.channel === channel && it.publishedAt != null && dayjs(it.publishedAt).format('YYYY-MM-DD') === day)
  return { items: sortByScore(items), unknownTime: [] }
}

export function sortByScore(items: NewsItem[]) {
  return [...items].sort((a, b) => b.score - a.score || (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
}

/** 每日要闻：跨频道精选 8–12 条，单频道最多 3 条、同一来源最多 3 条，优先权威、多来源报道、最新 */
export function highlights(list: NewsItem[], now = Date.now(), max = 12): NewsItem[] {
  const since = defaultSince(now)
  const pool = list.filter((it) => it.group === 'brief' && it.publishedAt != null && it.publishedAt >= since && !MINOR_RE.test(it.title))
  const perChannel = new Map<Channel, number>()
  const perSource = new Map<string, number>()
  const out: NewsItem[] = []
  for (const it of sortByScore(pool)) {
    const n = perChannel.get(it.channel) ?? 0
    const ns = perSource.get(it.sourceId) ?? 0
    if (n >= 3 || ns >= 3) continue
    perChannel.set(it.channel, n + 1)
    perSource.set(it.sourceId, ns + 1)
    out.push(it)
    if (out.length >= max) break
  }
  return out
}

/** AI 精选：每日 5–10 条高价值，版本发布与模型发布优先，单类最多 4 条，同一仓库只保留最新版本 */
export function aiHighlights(list: NewsItem[], now = Date.now(), max = 10): NewsItem[] {
  const since = defaultSince(now)
  const pool = list.filter((it) => it.group === 'ai' && it.publishedAt != null && it.publishedAt >= since && it.channel !== 'github')
  const per = new Map<Channel, number>()
  const seenRepos = new Set<string>()
  let releases = 0
  const out: NewsItem[] = []
  for (const it of sortByScore(pool)) {
    if (it.release) {
      if (seenRepos.has(it.release.repo) || releases >= 2) continue
      seenRepos.add(it.release.repo)
      releases++
    }
    const n = per.get(it.channel) ?? 0
    if (n >= 4) continue
    per.set(it.channel, n + 1)
    out.push(it)
    if (out.length >= max) break
  }
  return out
}

/** GitHub 精选：优先 AI / 开发工具 / 自动化 / 效率类项目，每日 3–5 个 */
export function ghPicks(list: NewsItem[], now = Date.now(), max = 5): NewsItem[] {
  const GOOD = /ai|llm|agent|mcp|gpt|claude|llm|machine-learning|deep-learning|transformer|copilot|coding|cli|tool|automation|devops|productivity|note|editor|terminal|framework|sdk|python|rust|typescript|bots?|rag|diffusion|model/i
  const pool = list.filter((it) => it.repo && it.publishedAt != null && it.publishedAt >= now - 21 * 86400000)
  const ranked = [...pool].sort((a, b) => {
    const ga = GOOD.test(`${a.repo!.fullName} ${a.repo!.description} ${a.repo!.topics.join(' ')}`) ? 1 : 0
    const gb = GOOD.test(`${b.repo!.fullName} ${b.repo!.description} ${b.repo!.topics.join(' ')}`) ? 1 : 0
    return gb - ga || b.repo!.stars - a.repo!.stars
  })
  return ranked.slice(0, max)
}

export const recentDays = (n: number, now = Date.now()): string[] =>
  Array.from({ length: n }, (_, i) => dayjs(now).subtract(i + 1, 'day').format('YYYY-MM-DD'))

export const isBriefChannel = (c: Channel): c is BriefChannel => ['china', 'world', 'finance', 'kaoyan', 'society'].includes(c)
