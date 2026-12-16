import { useEffect, useMemo, useState } from 'react'
import type { AiCat } from '../news/sources'
import { aiHighlights, defaultSince, ghPicks, sortByScore, type NewsItem } from '../news/ingest'
import { refreshNews, useNewsState } from '../news/store'
import { generateDigest, generateRepoNotes, useAiCache, zhOf } from '../utils/deepseek'
import { dayjs } from '../utils/date'
import { toggleNewsRead, toggleNewsStar, useStore } from '../store'
import NewsReader from '../components/NewsReader'
import { showToast } from '../components/Toast'
import { IconBot, IconExternal, IconGitBranch, IconRefresh, IconSparkle } from '../components/Icons'
import { EmptyState, NewsSkeleton, OfflineNote, usePullRefresh } from '../components/ui'

type Tab = 'pick' | AiCat
const TABS: { id: Tab; label: string }[] = [
  { id: 'pick', label: '精选' },
  { id: 'model', label: '大模型' },
  { id: 'dev', label: 'AI开发' },
  { id: 'github', label: 'GitHub' },
]

export default function AiFeed() {
  const news = useNewsState()
  const s = useStore()
  const ai = useAiCache()
  const [tab, setTab] = useState<Tab>('pick')
  const [reading, setReading] = useState<NewsItem | null>(null)

  const since = defaultSince()
  const inWindow = useMemo(() => news.items.filter((it) => it.group === 'ai' && it.publishedAt != null && it.publishedAt >= since), [news.items, since])
  const picks = useMemo(() => aiHighlights(news.items), [news.items])
  const gh = useMemo(() => ghPicks(news.items), [news.items])
  const repos = useMemo(() => inWindow.filter((it) => it.repo).sort((a, b) => b.repo!.stars - a.repo!.stars), [inWindow])

  const list = useMemo(() => {
    if (tab === 'pick') return picks
    if (tab === 'github') return repos
    return sortByScore(inWindow.filter((it) => it.channel === tab || (tab === 'dev' && it.channel === 'coding')))
  }, [tab, picks, repos, inWindow])
  const visible = list.filter((it) => {
    if (s.settings.blockedWords.some((w) => w && it.title.includes(w))) return false
    if (s.settings.hideEnglish && it.lang === 'en' && !ai.trans?.[it.id]) return false
    return true
  })
  const counts: Record<string, number> = {
    pick: picks.length,
    model: inWindow.filter((it) => it.channel === 'model').length,
    dev: inWindow.filter((it) => it.channel === 'dev' || it.channel === 'coding').length,
    github: repos.length,
  }

  const onRefresh = async () => {
    const r = await refreshNews(true)
    if (r.skipped === 'offline') return showToast('当前离线，展示的是本地缓存')
    if (r.skipped === 'inflight') return
    if (r.ok === 0) return showToast('刷新失败，展示的是本地缓存')
    showToast(`已更新${r.added > 0 ? `，新增 ${r.added} 条` : ''}${r.failed > 0 ? `（${r.failed} 个源暂不可用）` : ''}`)
  }
  const ptr = usePullRefresh(onRefresh)

  // 英文资讯中文化：已配置且今天尚未生成时自动触发一次
  const today = dayjs().format('YYYY-MM-DD')
  useEffect(() => {
    if (!s.settings.ai.enabled || ai.day === today || news.fetching || inWindow.length === 0 || genLock) return
    if (!inWindow.some((it) => it.lang === 'en' && !ai.trans?.[it.id])) return
    genLock = true
    void generateDigest([], inWindow, s.settings.ai)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.settings.ai.enabled, ai.day, news.fetching, inWindow.length])
  useEffect(() => {
    if (s.settings.ai.enabled) void generateRepoNotes(gh, s.settings.ai)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.settings.ai.enabled, gh.map((g) => g.id).join(',')])

  useEffect(() => {
    const handler = (ev: Event) => {
      if (!reading) return
      ev.preventDefault()
      setReading(null)
    }
    window.addEventListener('app-back', handler)
    return () => window.removeEventListener('app-back', handler)
  }, [reading])

  const open = (it: NewsItem) => {
    setReading(it)
    if (!s.newsRead.includes(it.id)) toggleNewsRead(it.id)
  }
  const lastOk = news.lastSuccessAt
  const stale = lastOk === 0 || Date.now() - lastOk > 2 * 3600_000

  return (
    <div className="page feed" ref={ptr.ref as any} {...ptr.handlers}>
      {ptr.indicator}
      <header className="feed-head">
        <div className="eyebrow">AI前沿</div>
        <h1>
          今天值得关注的变化
          <span className="h1-sub">模型 · AI 编程 · Agent · 开源项目</span>
        </h1>
        <div className="feed-status">
          <span className={`status-dot${stale ? ' warn' : ''}`} />
          <span>{lastOk ? `更新于 ${dayjs(lastOk).format('M月D日 HH:mm')}` : '尚未更新'}</span>
          <span className="flex-1" />
          <button className={`icon-btn sm${news.fetching ? ' spinning' : ''}`} onClick={() => void onRefresh()} aria-label="刷新">
            <IconRefresh size={16} />
          </button>
        </div>
      </header>

      <div className="chan-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`chan${tab === t.id ? ' on' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
            {counts[t.id] ? <i className="num">{counts[t.id] > 99 ? '99+' : counts[t.id]}</i> : null}
          </button>
        ))}
      </div>

      {stale && (news.items.length > 0 || !news.fetching) && (
        <OfflineNote text={lastOk === 0 ? '还没有获取到 AI 资讯' : `当前为缓存内容，缓存于 ${dayjs(lastOk).format('M月D日 HH:mm')}`} onRetry={() => void onRefresh()} />
      )}
      {s.settings.ai.enabled && ai.day !== today && !news.fetching && (
        <div className="note-bar">
          <IconSparkle size={14} />
          <span>AI 中文化与摘要尚未生成，可在「简报」页重新生成</span>
        </div>
      )}

      {tab === 'github' ? (
        visible.length > 0 ? (
          <div className="repo-grid">
            {visible.slice(0, 12).map((it) => {
              const r = it.repo!
              const note = ai.repos?.[r.fullName]
              const isPick = picks.some((p) => p.id === it.id) || gh.some((p) => p.id === it.id)
              return (
                <div key={it.id} className={`card repo-card${isPick ? ' pick' : ''}`}>
                  <div className="repo-head">
                    <IconGitBranch size={15} className="tint" />
                    <a className="repo-name" href={it.url} target="_blank" rel="noreferrer">
                      {r.fullName}
                    </a>
                    {isPick && <span className="tag blue">今日精选</span>}
                  </div>
                  <div className="repo-desc">{note?.intro || r.description || '仓库暂无描述'}</div>
                  {note && (
                    <div className="repo-notes">
                      {note.use && (
                        <div>
                          <b>用途</b>
                          {note.use}
                        </div>
                      )}
                      {note.value && (
                        <div>
                          <b>学习价值</b>
                          {note.value}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="repo-meta">
                    <span className="num">★ {r.stars >= 1000 ? `${(r.stars / 1000).toFixed(1)}k` : r.stars}</span>
                    {r.growth != null && r.growth !== 0 && <span className={`num ${r.growth > 0 ? 'up' : ''}`}>{r.growth > 0 ? '+' : ''}{r.growth} 较上次</span>}
                    {r.language && <span>{r.language}</span>}
                    {r.topics.slice(0, 3).map((t) => (
                      <span key={t} className="repo-topic">
                        {t}
                      </span>
                    ))}
                    <span className="flex-1" />
                    <a className="mini-btn" href={it.url} target="_blank" rel="noreferrer" aria-label="打开仓库">
                      <IconExternal size={13} /> 仓库
                    </a>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="card">
            <EmptyState icon={<IconGitBranch size={22} />} title="暂时没有可推荐的仓库" desc={news.fetching ? '正在获取…' : 'GitHub 接口可能在当前网络不可达，稍后可下拉重试'} />
          </div>
        )
      ) : visible.length > 0 ? (
        <div className="card news-list standard">
          {visible.map((it) => {
            const zh = zhOf(it)
            const read = s.newsRead.includes(it.id)
            const starred = s.newsStar.includes(it.id)
            const note = it.repo ? ai.repos?.[it.repo.fullName] : undefined
            return (
              <button key={it.id} className={`news-row${read ? ' read' : ''}`} onClick={() => (it.repo ? window.open(it.url, '_blank') : open(it))}>
                <span className="news-main">
                  <span className="news-title">{zh.title}</span>
                  {zh.title !== it.title && <span className="news-orig">{it.title}</span>}
                  {it.summary && <span className="news-summary">{it.summary}</span>}
                  <span className="news-meta">
                    {it.source}
                    <span>·</span>
                    {it.publishedAt ? dayjs(it.publishedAt).format('HH:mm') : '时间未标注'}
                    {it.lang === 'en' && !ai.trans?.[it.id] && <span className="lang">EN</span>}
                    {it.companies.map((c) => (
                      <span key={c} className="co">
                        {c}
                      </span>
                    ))}
                    {it.release && <span className="co">版本</span>}
                    {starred && <span className="star-mark">收藏</span>}
                    {it.repo && note?.value && <span className="repo-one">{note.value}</span>}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      ) : news.fetching ? (
        <NewsSkeleton rows={6} />
      ) : (
        <div className="card">
          <EmptyState icon={<IconBot size={22} />} title="这个分类暂时没有新内容" desc="近 24 小时内没有符合条件的内容" />
        </div>
      )}

      <p className="src-foot">来源：OpenAI、Google DeepMind 官方 RSS，量子位，Hacker News，TechCrunch AI，The Verge AI，GitHub 官方接口（近 21 天新建、按 Star 排序的项目代替 Trending 页面）。全部本机直连抓取。</p>
      <div style={{ height: 24 }} />

      {reading && (
        <NewsReader
          item={reading}
          starred={s.newsStar.includes(reading.id)}
          onBack={() => setReading(null)}
          onToggleStar={() => toggleNewsStar(reading.id)}
        />
      )}
    </div>
  )
}

let genLock = false
