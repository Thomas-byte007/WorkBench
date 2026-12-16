/**
 * 新闻 / AI 资讯数据源定义与解析器（纯函数，无平台依赖；原生端与脚本回归测试共用）
 *
 * 可用性于 2026-12-16 逐个实测（见 scripts/check-news-sources.mjs）：
 *  - 新华网 RSS、人民网 RSS 已停更（停留在 2022 / 2025），财联社 / 澎湃 / 央视新闻无公开可用接口，均不采用；
 *  - github.com 网页端（Trending / Releases Atom）在部分网络下不可达，GitHub 相关内容统一走 api.github.com。
 */

export type BriefChannel = 'china' | 'world' | 'finance' | 'kaoyan' | 'society'
export type AiCat = 'model' | 'coding' | 'dev' | 'github' | 'industry'
export type NewsGroup = 'brief' | 'ai'
export type Channel = BriefChannel | AiCat

export interface RawNews {
  title: string
  url: string
  summary?: string
  /** 发布时间戳（ms）；null = 无法确认发布时间 */
  publishedAt: number | null
  /** 只有日期没有时刻（如研招网列表），展示时不显示时分 */
  dayOnly?: boolean
  lang: 'zh' | 'en'
  weight: number // 来源权威度 0–1，参与「每日要闻」排序
  channel: Channel
  /** GitHub 仓库 / Release 信息 */
  repo?: { fullName: string; description: string; language: string | null; stars: number; topics: string[]; created: number }
  release?: { repo: string; tag: string }
}

export interface NewsSource {
  id: string
  name: string // 展示用来源名
  group: NewsGroup
  url: string
  proxy: string // vite 开发代理前缀（/np/<proxy>）
  weight: number
  channel: Channel
  /** 关键词过滤：标题需命中任一（用于综合类来源裁剪出 AI / 考研内容） */
  filter?: RegExp
  timeout?: number
  parse: (text: string) => RawNews[]
}

/* ---------------- 通用解析 ---------------- */

export interface FeedItem {
  title: string
  url: string
  summary?: string
  publishedAt: number | null
  extra?: Record<string, string>
}

const NAMED: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…', middot: '·', copy: '©',
}

export const decodeEntities = (s: string) =>
  s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, code: string) => {
    const lower = code.toLowerCase()
    if (lower.startsWith('#x')) {
      const n = parseInt(lower.slice(2), 16)
      return Number.isFinite(n) ? String.fromCodePoint(n) : m
    }
    if (lower.startsWith('#')) {
      const n = parseInt(lower.slice(1), 10)
      return Number.isFinite(n) && n <= 0x10ffff ? String.fromCodePoint(n) : m
    }
    return NAMED[lower] ?? m
  })

export const stripTags = (s: string) =>
  decodeEntities(s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()

/** 解析各种常见日期字符串；解析失败返回 null（绝不用抓取时间冒充） */
export function parseDate(raw: string | undefined | null): number | null {
  if (!raw) return null
  const s = raw.trim()
  let t = Date.parse(s)
  if (Number.isNaN(t) && /^\d{4}-\d{2}-\d{2}$/.test(s)) t = Date.parse(`${s}T00:00:00+08:00`)
  if (Number.isNaN(t)) {
    const m = s.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/)
    if (m) t = Date.parse(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T00:00:00+08:00`)
  }
  return Number.isNaN(t) ? null : t
}

const cdata = (block: string, tag: string): string => {
  const re = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))</${tag}>`)
  const m = block.match(re)
  return m ? (m[1] ?? m[2] ?? '') : ''
}

/** RSS 2.0 */
export function parseRss(text: string, max = 40): FeedItem[] {
  const out: FeedItem[] = []
  for (const b of text.match(/<item>[\s\S]*?<\/item>/g) || []) {
    const title = stripTags(cdata(b, 'title'))
    const url = cdata(b, 'link').trim()
    if (!title || !url.startsWith('http')) continue
    const content = cdata(b, 'content:encoded')
    const desc = cdata(b, 'description')
    const summary = stripTags(content || desc)
    const extra: Record<string, string> = {}
    const cat = stripTags(cdata(b, 'category'))
    if (cat) extra.category = cat
    out.push({
      title,
      url,
      summary: summary && summary !== title ? summary.slice(0, 400) : undefined,
      publishedAt: parseDate(cdata(b, 'pubDate')),
      extra,
    })
    if (out.length >= max) break
  }
  return out
}

/** Atom */
export function parseAtom(text: string, max = 40): FeedItem[] {
  const out: FeedItem[] = []
  for (const b of text.match(/<entry>[\s\S]*?<\/entry>/g) || []) {
    const title = stripTags(cdata(b, 'title'))
    const href = b.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"|<link[^>]*href="([^"]+)"[^>]*rel="alternate"/)
    const url = (href?.[1] || href?.[2] || '').trim()
    if (!title || !url.startsWith('http')) continue
    const summary = stripTags(cdata(b, 'summary') || cdata(b, 'content'))
    out.push({ title, url, summary: summary && summary !== title ? summary.slice(0, 400) : undefined, publishedAt: parseDate(cdata(b, 'published') || cdata(b, 'updated')) })
    if (out.length >= max) break
  }
  return out
}

const hasCJK = (s: string) => /[\u4e00-\u9fff]/.test(s)
const langOf = (s: string): 'zh' | 'en' => (hasCJK(s) ? 'zh' : 'en')

type Pack = (src: { name: string; weight: number; channel: Channel }, items: FeedItem[]) => RawNews[]
const pack: Pack = (src, items) =>
  items.map((it) => ({ title: it.title, url: it.url, summary: it.summary, publishedAt: it.publishedAt, lang: langOf(it.title), weight: src.weight, channel: src.channel }))

/* ---------------- 每日简报各源 ---------------- */

/** 中国新闻网 RSS（滚动 / 国际 / 财经 / 社会），频道由数据源定义决定 */
export function parseChinanews(text: string): FeedItem[] {
  return parseRss(text, 60).map((it) => ({ ...it, lang: 'zh' as const }))
}

/** 界面新闻「24小时快讯」列表页 */
export function parseJiemianLive(text: string): RawNews[] {
  const out: RawNews[] = []
  let day = ''
  for (const m of text.matchAll(/<div class="col-date">([\d-]+)<\/div>|<div class="item-news[^"]*">([\s\S]*?)(?=<div class="item-news|<div class="col-date|<\/div>\s*<\/div>\s*<\/div>\s*$)/g)) {
    if (m[1]) { day = m[1]; continue }
    const block = m[2]
    const time = block.match(/item-date">\s*(\d{1,2}:\d{2})/)
    const a = block.match(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/)
    if (!a || !day || !time) continue
    const publishedAt = parseDate(`${day} ${time[1]}:00`)
    if (publishedAt == null) continue
    const body = stripTags(block).replace(/^【[^】]*】\s*/, '').slice(0, 240)
    out.push({ title: stripTags(a[2]), url: a[1], summary: body, publishedAt, lang: 'zh', weight: 0.7, channel: 'finance' })
  }
  return out.slice(0, 50)
}

/** 腾讯新闻热点榜（无摘要的榜单条目按 pubish time 取自接口 time 字段） */
export function parseQqHot(text: string): RawNews[] {
  let j: any
  try { j = JSON.parse(text) } catch { return [] }
  const list = Array.isArray(j?.idlist?.[0]?.newslist) ? j.idlist[0].newslist : []
  const out: RawNews[] = []
  let i = 0
  for (const r of list) {
    const title: string | undefined = r?.longtitle || r?.title
    const url: string | undefined = r?.url || r?.surl
    if (!title || typeof url !== 'string' || !url.startsWith('http') || r?.articletype === '560') continue
    const publishedAt = typeof r?.timestamp === 'number' ? r.timestamp * 1000 : parseDate(r?.time)
    const abstract = typeof r?.abstract === 'string' ? stripTags(r.abstract) : ''
    out.push({
      title,
      url,
      summary: abstract && abstract !== title ? abstract.slice(0, 300) : undefined,
      publishedAt,
      lang: 'zh',
      weight: 0.75 - i * 0.006, // 榜单越靠前权重略高
      channel: 'society',
    })
    i++
    if (out.length >= 40) break
  }
  return out
}

/** 华尔街见闻 7x24 快讯 */
export function parseWallstcn(text: string): RawNews[] {
  let j: any
  try { j = JSON.parse(text) } catch { return [] }
  const list = Array.isArray(j?.data?.items) ? j.data.items : []
  const out: RawNews[] = []
  for (const r of list) {
    const body: string = (typeof r?.title === 'string' && r.title.trim()) || (typeof r?.content_text === 'string' ? r.content_text : '')
    const title = stripTags(body).slice(0, 80)
    if (!title) continue
    const full = typeof r?.content_text === 'string' ? stripTags(r.content_text) : ''
    const publishedAt = typeof r?.display_time === 'number' ? r.display_time * 1000 : null
    out.push({
      title,
      url: typeof r?.uri === 'string' && r.uri.startsWith('http') ? r.uri : 'https://wallstreetcn.com/live/global',
      summary: full && full.startsWith(title) ? full.slice(title.length).trim().slice(0, 300) : full.slice(0, 300) || undefined,
      publishedAt,
      lang: 'zh',
      weight: 0.8,
      channel: 'finance',
    })
    if (out.length >= 40) break
  }
  return out
}

/** 研招网「考研动态」列表页（只有日期，没有时刻） */
export function parseChsi(text: string): RawNews[] {
  const out: RawNews[] = []
  const seen = new Set<string>()
  for (const li of text.split(/<li[\s>]/i).slice(1)) {
    const seg = li.slice(0, li.includes('</li>') ? li.indexOf('</li>') : 1200)
    const titleDiv = seg.match(/<div\s+class="title">([\s\S]*?)<\/div>/)
    if (!titleDiv) continue
    const title = stripTags(titleDiv[1])
    if (title.length < 6 || seen.has(title)) continue
    const hrefs = [...titleDiv[1].matchAll(/href=['"]([^'"]+)['"]/g)].map((x) => x[1])
    let url = hrefs.length > 0 ? hrefs[hrefs.length - 1] : (seg.match(/href=['"]([^'"]+)['"]/)?.[1] ?? '')
    if (!url) continue
    if (!/^https?:/.test(url)) url = 'https://yz.chsi.com.cn' + url
    seen.add(title)
    const d = seg.match(/(\d{4})-(\d{2})-(\d{2})/)
    out.push({ title, url, publishedAt: d ? parseDate(`${d[1]}-${d[2]}-${d[3]}`) : null, dayOnly: true, lang: 'zh', weight: 0.9, channel: 'kaoyan' })
    if (out.length >= 30) break
  }
  return out
}

/* ---------------- AI 资讯各源 ---------------- */

const AI_RE = /\bAI\b|A\.I\.|LLM|GPT|Claude|Gemini|OpenAI|Anthropic|DeepSeek|Qwen|Kimi|通义|智谱|大模型|人工智能|生成式|机器学习|Agent|智能体|MCP|RAG\b|LangChain|Copilot|Cursor|Codex|transformer|neural|model|机器人|Hugging ?Face|Midjourney|Sora|推理|芯片|GPU|NVIDIA|英伟达/i

/** Hacker News 首页（Algolia 搜索接口），只保留 AI 相关 */
export function parseHn(text: string): RawNews[] {
  let j: any
  try { j = JSON.parse(text) } catch { return [] }
  const hits = Array.isArray(j?.hits) ? j.hits : []
  const out: RawNews[] = []
  for (const h of hits) {
    const title: string = h?.title || ''
    const url: string = h?.url || (h?.objectID ? `https://news.ycombinator.com/item?id=${h.objectID}` : '')
    if (!title || !url || !AI_RE.test(title)) continue
    out.push({
      title,
      url,
      summary: `${h?.points ?? 0} points · ${h?.num_comments ?? 0} comments`,
      publishedAt: typeof h?.created_at_i === 'number' ? h.created_at_i * 1000 : parseDate(h?.created_at),
      lang: 'en',
      weight: 0.7,
      channel: 'industry',
    })
  }
  return out.slice(0, 25)
}

/** GitHub Releases（api.github.com/repos/<owner>/<repo>/releases），优先正式版，全是预发布时才取预发布 */
export function parseGhRelease(text: string, repo: string): RawNews[] {
  let j: any
  try { j = JSON.parse(text) } catch { return [] }
  if (!Array.isArray(j)) return []
  const stable = j.filter((r) => !r?.prerelease && !r?.draft)
  const list = (stable.length > 0 ? stable : j).slice(0, 3)
  return list.map((r) => ({
    title: `${repo.split('/')[1]} ${r.tag_name || r.name || ''} 发布`,
    url: r?.html_url || `https://github.com/${repo}/releases`,
    summary: typeof r?.body === 'string' ? r.body.replace(/\r/g, '').split('\n').map((l: string) => l.replace(/^\s*[-*#>]\s*/, '').replace(/\s+/g, ' ').trim()).filter((l: string) => l.length > 1).slice(0, 4).join('\n').slice(0, 500) : undefined,
    publishedAt: parseDate(r?.published_at || r?.created_at),
    lang: 'en',
    weight: 0.95,
    channel: 'coding' as const,
    release: { repo, tag: r?.tag_name || '' },
  }))
}

/** GitHub 搜索：近 21 天新建、按 Star 排序（代替不可达的 Trending 页面） */
export function parseGhSearch(text: string): RawNews[] {
  let j: any
  try { j = JSON.parse(text) } catch { return [] }
  const items = Array.isArray(j?.items) ? j.items : []
  const out: RawNews[] = []
  for (const r of items) {
    if (!r?.full_name || r.fork) continue
    out.push({
      title: `${r.full_name} · ${r.stargazers_count ?? 0} stars`,
      url: r.html_url || `https://github.com/${r.full_name}`,
      summary: r.description || '',
      publishedAt: parseDate(r?.created_at),
      lang: langOf(r.description || r.full_name),
      weight: 0.9,
      channel: 'github',
      repo: { fullName: r.full_name, description: r.description || '', language: r.language ?? null, stars: r.stargazers_count ?? 0, topics: r.topics || [], created: parseDate(r?.created_at) ?? Date.now() },
    })
  }
  return out.slice(0, 15)
}

const cleanGhBlog = (s: string) => stripTags(s.replace(/<p>The post <a[^>]*>[\s\S]*?<\/a> appeared first on <a[^>]*>[\s\S]*?<\/a><\/p>/i, ''))

/* ---------------- 数据源清单 ---------------- */

const RSS = (id: string, name: string, url: string, proxy: string, weight: number, channel: Channel, max = 40, filter?: RegExp): NewsSource => ({
  id, name, group: 'brief', url, proxy, weight, channel, filter,
  parse: (t) => pack({ name, weight, channel }, parseRss(t, max)),
})

const d = new Date()
const since = new Date(d.getTime() - 21 * 86400000).toISOString().slice(0, 10)

export const NEWS_SOURCES: NewsSource[] = [
  // ---- 每日简报 ----
  { ...RSS('chn-scroll', '中国新闻网', 'https://www.chinanews.com.cn/rss/scroll-news.xml', 'chinanews', 1, 'china', 60), parse: (t) => pack({ name: '中国新闻网', weight: 1, channel: 'china' }, parseChinanews(t)) },
  { id: 'chn-world', name: '中国新闻网', group: 'brief', url: 'https://www.chinanews.com.cn/rss/world.xml', proxy: 'chinanews', weight: 0.95, channel: 'world', parse: (t) => pack({ name: '中国新闻网', weight: 0.95, channel: 'world' }, parseChinanews(t)) },
  { id: 'chn-finance', name: '中国新闻网', group: 'brief', url: 'https://www.chinanews.com.cn/rss/finance.xml', proxy: 'chinanews', weight: 0.95, channel: 'finance', parse: (t) => pack({ name: '中国新闻网', weight: 0.95, channel: 'finance' }, parseChinanews(t)) },
  { id: 'chn-society', name: '中国新闻网', group: 'brief', url: 'https://www.chinanews.com.cn/rss/society.xml', proxy: 'chinanews', weight: 0.9, channel: 'society', parse: (t) => pack({ name: '中国新闻网', weight: 0.9, channel: 'society' }, parseChinanews(t)) },
  { id: 'jiemian', name: '界面新闻', group: 'brief', url: 'https://www.jiemian.com/lists/4.html', proxy: 'jiemian', weight: 0.7, channel: 'finance', parse: parseJiemianLive },
  { id: 'qq-hot', name: '腾讯新闻热点', group: 'brief', url: 'https://r.inews.qq.com/gw/event/hot_ranking_list?page_size=50', proxy: 'qqnews', weight: 0.75, channel: 'society', parse: parseQqHot },
  { id: 'wallstcn', name: '华尔街见闻', group: 'brief', url: 'https://api-one.wallstcn.com/apiv1/content/lives?channel=global-channel&limit=50', proxy: 'wallstcn', weight: 0.8, channel: 'finance', parse: parseWallstcn },
  { id: 'chsi-kydt', name: '研招网', group: 'brief', url: 'https://yz.chsi.com.cn/kyzx/kydt/', proxy: 'chsi', weight: 0.9, channel: 'kaoyan', parse: parseChsi },

  // ---- AI 前沿 ----
  { ...RSS('openai', 'OpenAI', 'https://openai.com/news/rss.xml', 'openai', 0.95, 'model', 30), group: 'ai' },
  { ...RSS('deepmind', 'Google DeepMind', 'https://deepmind.google/blog/rss.xml', 'deepmind', 0.9, 'model', 25), group: 'ai' },
  { ...RSS('qbitai', '量子位', 'https://www.qbitai.com/feed', 'qbitai', 0.85, 'model', 20), group: 'ai', filter: AI_RE },
  { id: 'hn', name: 'Hacker News', group: 'ai', url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40', proxy: 'hn', weight: 0.7, channel: 'industry', parse: parseHn },
  { ...RSS('techcrunch', 'TechCrunch AI', 'https://techcrunch.com/category/artificial-intelligence/feed/', 'techcrunch', 0.8, 'industry', 25), group: 'ai' },
  { id: 'verge', name: 'The Verge AI', group: 'ai', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', proxy: 'verge', weight: 0.75, channel: 'industry', parse: (t) => pack({ name: 'The Verge AI', weight: 0.75, channel: 'industry' }, parseAtom(t, 25)) },
  { id: 'gh-copilot', name: 'GitHub Changelog', group: 'ai', url: 'https://github.blog/changelog/label/copilot/feed/', proxy: 'ghblog', weight: 0.85, channel: 'coding', parse: (t) => parseRss(t, 15).map((it) => ({ title: it.title, url: it.url, summary: cleanGhBlog(it.summary || ''), publishedAt: it.publishedAt, lang: 'en' as const, weight: 0.85, channel: 'coding' as const })) },
  { ...RSS('gh-blog-ai', 'GitHub Blog', 'https://github.blog/ai/rss/', 'ghblog', 0.8, 'dev', 15, AI_RE), group: 'ai' },
  { id: 'rel-codex', name: 'GitHub Releases', group: 'ai', url: 'https://api.github.com/repos/openai/codex/releases?per_page=3', proxy: 'ghapi', weight: 0.95, channel: 'coding', parse: (t) => parseGhRelease(t, 'openai/codex') },
  { id: 'rel-claude', name: 'GitHub Releases', group: 'ai', url: 'https://api.github.com/repos/anthropics/claude-code/releases?per_page=3', proxy: 'ghapi', weight: 0.95, channel: 'coding', parse: (t) => parseGhRelease(t, 'anthropics/claude-code') },
  { id: 'rel-gemini', name: 'GitHub Releases', group: 'ai', url: 'https://api.github.com/repos/google-gemini/gemini-cli/releases?per_page=3', proxy: 'ghapi', weight: 0.9, channel: 'coding', parse: (t) => parseGhRelease(t, 'google-gemini/gemini-cli') },
  { id: 'rel-langchain', name: 'GitHub Releases', group: 'ai', url: 'https://api.github.com/repos/langchain-ai/langchain/releases?per_page=3', proxy: 'ghapi', weight: 0.85, channel: 'dev', parse: (t) => parseGhRelease(t, 'langchain-ai/langchain') },
  { id: 'gh-search', name: 'GitHub', group: 'ai', url: `https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=30`, proxy: 'ghapi', weight: 0.9, channel: 'github', timeout: 15000, parse: parseGhSearch },
  { ...RSS('solidot', 'Solidot', 'https://www.solidot.org/index.rss', 'solidot', 0.6, 'industry', 10, AI_RE), group: 'ai' },
]

export const SOURCE_MAP: Record<string, NewsSource> = Object.fromEntries(NEWS_SOURCES.map((s) => [s.id, s]))

/** 浏览器开发代理用：host → proxy key（vite.config.ts 引用，保证与数据源清单同步） */
export const PROXY_HOSTS: Record<string, string> = Object.fromEntries(NEWS_SOURCES.map((s) => [new URL(s.url).host, s.proxy]))

export const BRIEF_CHANNELS: { id: BriefChannel; label: string; desc: string }[] = [
  { id: 'china', label: '国内', desc: '国家政策、经济民生、重大社会事件' },
  { id: 'world', label: '国际', desc: '国际局势、重要国际新闻' },
  { id: 'finance', label: '财经', desc: 'A股美股、宏观经济、产业动态' },
  { id: 'kaoyan', label: '考研', desc: '招生政策、推免统考、院校调整' },
  { id: 'society', label: '社会', desc: '具有公共影响力的社会事件' },
]

export const AI_CATS: { id: AiCat; label: string }[] = [
  { id: 'model', label: '大模型' },
  { id: 'dev', label: 'AI开发' },
  { id: 'github', label: 'GitHub' },
]

/* ---------------- 关键词分类 ---------------- */

export const COMPANY_RE: [RegExp, string][] = [
  [/\bOpenAI\b|GPT-?\d|ChatGPT/i, 'OpenAI'],
  [/\bAnthropic\b|Claude/i, 'Anthropic'],
  [/DeepMind|Gemini|Google/i, 'Google'],
  [/DeepSeek|深度求索/i, 'DeepSeek'],
  [/Qwen|通义千问|阿里云|千问/i, 'Qwen'],
  [/智谱|GLM|ChatGLM/i, '智谱'],
  [/Kimi|Moonshot|月之暗面/i, 'Kimi'],
  [/Meta|Llama/i, 'Meta'],
  [/Mistral/i, 'Mistral'],
  [/xAI|Grok/i, 'xAI'],
  [/微软|Microsoft|Copilot/i, 'Microsoft'],
  [/英伟达|NVIDIA/i, 'NVIDIA'],
]

const KAOKAO_RE = /考研|研究生|研考|招生|推免|硕士|博士|教育部|学硕|专硕|复试|调剂|初试|报考|研招网|分数线|国家线|408|计算机学科|升学/
const LOW_VALUE_RE = /明星|出轨|离婚|综艺|追星|粉丝|八卦|娱乐圈|红毯|直播带货|低价|优惠券|点击领取|震惊|惊呆|网友炸锅|标题党|领取|福利|抽奖|竞猜|彩票|生肖|风水|运势/

const CODING_RE = /Codex|Claude Code|Cursor|Copilot|Gemini CLI|coding agent|AI 编程|AI编程|代码助手|代码补全|IDE\b|VS ?Code|JetBrains|Cursor|Windsurf|Cline|Aider|代码生成|vibe coding|编程助手/i
const DEV_RE = /\bAgent\b|智能体|MCP|RAG\b|LangChain|LangGraph|LangSmith|多智能体|workflow|工作流|框架|SDK|API\b|fine-?tun|微调|向量|embedding|提示词|prompt|Hugging ?Face|transformer|推理框架|vLLM|PyTorch|TensorFlow|开源模型|权重|benchmark|评测|上下文|context window|token/i
const MODEL_RE = /GPT-?\d|GPT|o[134]-mini|\bClaude|Gemini|DeepSeek|Qwen|通义|智谱|GLM|Kimi|Llama|Mistral|Grok|Gemma|模型发布|全新模型|新模型|开源|下一代|模型更新|multimodal|多模态|版本|旗舰|旗舰模型|模型/i
const INDUSTRY_RE = /融资|收购|估值|裁员|招聘|岗位|就业|营收|财报|上市|IPO|官司|诉讼|监管|禁令|芯片|算力|数据中心|创业|公司|市场|行业|企业|jobs|hiring|layoff|funding|acquisition|acqui|regulat|ban\b|antitrust|revenue|valuation|startup/i

/** AI 资讯分类：按标题（含摘要）关键词判定；GitHub 条目保持原分类 */
export function classifyAi(title: string, _summary: string, channel: Channel, sourceGroup: NewsGroup): AiCat {
  if (sourceGroup === 'ai' && (channel === 'github' || channel === 'coding')) return channel
  // 只看标题：摘要正文里常混入无关关键词（如文章底部的工具推荐）
  const text = title
  if (CODING_RE.test(text)) return 'coding'
  if (DEV_RE.test(text)) return 'dev'
  if (INDUSTRY_RE.test(text) && !MODEL_RE.test(text)) return 'industry'
  if (MODEL_RE.test(text)) return 'model'
  return 'industry'
}

/** 是否低价值内容（娱乐八卦 / 营销 / 标题党） */
export const isLowValue = (title: string) => LOW_VALUE_RE.test(title)

/** 「每日要闻」重要度加成：国家级政策 / 重大会议 / 部委发布 */
export const IMPORTANT_RE = /国务院|习近平|国家主席|总书记|总理|中共中央|全国人大|政协|央行|人民银行|教育部|发改委|财政部|商务部|外交部|最高法|最高检|国家出台|首次|正式发布|宣布|签署|会谈|会晤|降准|降息|关税|决议|条例|意见|规划|政策|部令|公告|开通|启动|全面|暂停|制裁|协议|台风|地震|洪水|召回|事故|通缉|判决|立案|调查/
/** 要闻降权：地方性、仪式性、研讨会类 */
export const MINOR_RE = /研讨会|座谈会|培训班|研修班|论坛|开幕|闭幕|参观|调研|考察|文艺|晚会|书画|展览|摄影|马拉松|村委会|社区|街道|慰问|志愿者|征文|大赛|举报电话|温馨提示|致.*的一封信/

/** 考研相关：综合类来源中命中关键词的条目归入考研频道 */
export const isKaoyan = (title: string) => KAOKAO_RE.test(title)
