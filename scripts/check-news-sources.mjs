// 真实数据源回归验证：抓取 → 解析 → 入库 → 去重/时间筛选 → 各频道条数
// 用法：npx esbuild scripts/.news-entry.mjs --bundle --format=esm --platform=node --outfile=scripts/.news-bundle.mjs && node scripts/check-news-sources.mjs
import { NEWS_SOURCES } from './.news-bundle.mjs'
import * as M from './.news-bundle.mjs'

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
const only = process.argv[2]
const now = Date.now()
let items = []
let pass = 0
const total = only ? 1 : NEWS_SOURCES.length

for (const src of NEWS_SOURCES) {
  if (only && src.id !== only) continue
  const t0 = Date.now()
  try {
    const res = await fetch(src.url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(20000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const text = await res.text()
    let raw = src.parse(text)
    if (src.filter) raw = raw.filter((it) => src.filter.test(it.title))
    const ing = M.ingest({ items: raw, source: src, now })
    const fresh = raw.filter((it) => it.publishedAt == null || it.publishedAt >= now - 7 * 86400000).length
    const withTime = raw.filter((it) => it.publishedAt != null).length
    const ok = ing.length > 0
    if (ok) pass++
    console.log(`${ok ? 'PASS' : 'FAIL'} ${src.id.padEnd(14)} ${String(Date.now() - t0).padStart(5)}ms raw=${String(raw.length).padStart(3)} in7d=${String(fresh).padStart(3)} withTime=${withTime}/${raw.length} ingested=${ing.length} | ${raw[0] ? raw[0].title.slice(0, 40) : '-'}`)
    items = M.mergeItems(items, src.id, ing, now)
  } catch (e) {
    console.log(`FAIL ${src.id.padEnd(14)} ${String(Date.now() - t0).padStart(5)}ms ${e.message}`)
  }
}

console.log(`\n数据源：${pass}/${total} 可用，合计 ${items.length} 条（去重后）`)
if (!only) {
  const hi = M.highlights(items)
  console.log(`\n每日要闻 ${hi.length} 条：`)
  for (const it of hi) console.log(`  [${it.channel}] ${it.title.slice(0, 46)} | ${it.source} | ${it.publishedAt ? M.dayjs(it.publishedAt).format('MM-DD HH:mm') : '时间未知'}${it.dupCount > 1 ? ` | ${it.dupCount}源` : ''}`)
  for (const ch of ['china', 'world', 'finance', 'kaoyan', 'society']) {
    const s = M.selectChannel(items, 'brief', ch, 'today')
    console.log(`频道 ${ch}: ${s.items.length} 条 + 时间未知 ${s.unknownTime.length}`)
  }
  const ai = M.aiHighlights(items)
  console.log(`\nAI 精选 ${ai.length} 条：`)
  for (const it of ai) console.log(`  [${it.channel}] ${it.title.slice(0, 50)} | ${it.source} | ${it.lang}`)
  const gh = M.ghPicks(items)
  console.log(`\nGitHub ${gh.length} 个：`)
  for (const it of gh) console.log(`  ${it.repo.fullName} ★${it.repo.stars} ${it.repo.language} | ${(it.repo.description || '').slice(0, 50)}`)
  const cats = {}
  for (const it of items.filter((x) => x.group === 'ai')) cats[it.channel] = (cats[it.channel] || 0) + 1
  console.log('\nAI 分类分布', cats)
}
process.exit(only ? 0 : 0)
