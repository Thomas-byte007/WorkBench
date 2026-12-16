import { useEffect, useMemo, useRef, useState } from 'react'
import { BRIEF_CHANNELS, type BriefChannel } from '../news/sources'
import { highlights, selectChannel, recentDays, type NewsItem } from '../news/ingest'
import { refreshNews, useNewsState } from '../news/store'
import { generateDigest, useAiCache } from '../utils/deepseek'
import { dayjs } from '../utils/date'
import { toggleNewsRead, toggleNewsStar, updateSettings, useStore } from '../store'
import NewsReader from '../components/NewsReader'
import { Sheet } from '../components/Sheet'
import { showToast } from '../components/Toast'
import { IconChevronDown, IconHistory, IconRefresh, IconSparkle, IconNewspaper } from '../components/Icons'
import { EmptyState, NewsSkeleton, OfflineNote, usePullRefresh } from '../components/ui'

type Chan = 'headline' | BriefChannel
const TABS: { id: Chan; label: string }[] = [{ id: 'headline', label: '要闻' }, ...BRIEF_CHANNELS.map((c) => ({ id: c.id, label: c.label }))]

const SWIPE_INTENT = 12
const SWIPE_COMMIT = 56

export default function Brief() {
  const news = useNewsState()
  const s = useStore()
  const ai = useAiCache()
  const [chan, setChan] = useState<Chan>('headline')
  const [day, setDay] = useState<'today' | string>('today')
  const [reading, setReading] = useState<NewsItem | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [digestOpen, setDigestOpen] = useState(false)
  const readingRef = useRef<NewsItem | null>(null)
  readingRef.current = reading
  const mode = s.settings.briefMode

  const items = useMemo(() => {
    if (day === 'today' && chan === 'headline') return { items: highlights(news.items), unknownTime: [] as NewsItem[] }
    const ch: BriefChannel = chan === 'headline' ? 'china' : chan
    return selectChannel(news.items, 'brief', ch, day)
  }, [news.items, chan, day])
  const visible = items.items.filter((it) => !s.settings.blockedWords.some((w) => w && it.title.includes(w)))

  const counts = useMemo(() => {
    const m: Record<string, number> = { headline: highlights(news.items).length }
    for (const c of BRIEF_CHANNELS) m[c.id] = selectChannel(news.items, 'brief', c.id, 'today').items.length
    return m
  }, [news.items])

  const onRefresh = async () => {
    const r = await refreshNews(true)
    if (r.skipped === 'offline') return showToast('当前离线，展示的是本地缓存')
    if (r.skipped === 'inflight') return
    if (r.ok === 0) return showToast('刷新失败，展示的是本地缓存')
    showToast(`已更新${r.added > 0 ? `，新增 ${r.added} 条` : ''}${r.failed > 0 ? `（${r.failed} 个源暂不可用）` : ''}`)
  }
  const ptr = usePullRefresh(onRefresh)
  useEffect(() => {
    document.body.classList.toggle('ptr-lock', ptr.refreshing)
  }, [ptr.refreshing])

  // 今日速览：已配置且今天尚未生成时自动生成一次
  const today = dayjs().format('YYYY-MM-DD')
  useEffect(() => {
    if (!s.settings.ai.enabled || ai.day === today || ai.digest || news.fetching || news.items.length === 0 || genLock) return
    genLock = true
    void generateDigest(highlights(news.items), [], s.settings.ai)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.settings.ai.enabled, ai.day, news.fetching, news.items.length])

  useEffect(() => {
    const handler = (ev: Event) => {
      if (!readingRef.current) return
      ev.preventDefault()
      setReading(null)
    }
    window.addEventListener('app-back', handler)
    return () => window.removeEventListener('app-back', handler)
  }, [])

  /* 左右滑动切换频道 */
  const idx = TABS.findIndex((t) => t.id === chan)
  const prevIdx = useRef(idx)
  const enter = idx > prevIdx.current ? 'next' : idx < prevIdx.current ? 'prev' : null
  prevIdx.current = idx
  const [dragX, setDragX] = useState<number | null>(null)
  const swipe = useRef({ id: -1, x0: 0, y0: 0, dx: 0, active: false, horiz: false })
  const following = useRef(false)
  const suppressClick = useRef(false)
  const settleTimer = useRef<number | null>(null)

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipe.current.active) return
    if (settleTimer.current !== null) {
      window.clearTimeout(settleTimer.current)
      settleTimer.current = null
      setDragX(0)
    }
    swipe.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, active: true, horiz: false }
    suppressClick.current = false
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = swipe.current
    if (!g.active || e.pointerId !== g.id) return
    g.dx = e.clientX - g.x0
    const dy = e.clientY - g.y0
    if (!g.horiz) {
      if (Math.abs(g.dx) < SWIPE_INTENT && Math.abs(dy) < SWIPE_INTENT) return
      if (Math.abs(g.dx) > Math.abs(dy) * 1.15) {
        g.horiz = true
        suppressClick.current = true
        following.current = true
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
      } else {
        g.active = false
        return
      }
    }
    const edge = (g.dx > 0 && idx === 0) || (g.dx < 0 && idx === TABS.length - 1)
    setDragX(Math.round(g.dx * (edge ? 0.25 : 1)))
  }
  const settle = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = swipe.current
    if (!g.active || e.pointerId !== g.id) return
    const { dx, horiz } = g
    swipe.current = { id: -1, x0: 0, y0: 0, dx: 0, active: false, horiz: false }
    following.current = false
    if (!horiz) return
    const go = dx <= -SWIPE_COMMIT ? 1 : dx >= SWIPE_COMMIT ? -1 : 0
    const next = idx + go
    if (go !== 0 && next >= 0 && next < TABS.length) {
      setChan(TABS[next].id)
      setDragX(null)
    } else {
      setDragX(0)
      settleTimer.current = window.setTimeout(() => {
        setDragX(null)
        settleTimer.current = null
      }, 220)
    }
  }
  const onPointerCancel = () => {
    if (!swipe.current.active) return
    swipe.current = { id: -1, x0: 0, y0: 0, dx: 0, active: false, horiz: false }
    following.current = false
    if (dragX !== null) {
      setDragX(0)
      settleTimer.current = window.setTimeout(() => {
        setDragX(null)
        settleTimer.current = null
      }, 220)
    }
  }
  const onClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) {
      e.preventDefault()
      e.stopPropagation()
      suppressClick.current = false
    }
  }

  const open = (it: NewsItem) => {
    setReading(it)
    if (!s.newsRead.includes(it.id)) toggleNewsRead(it.id)
  }

  const lastOk = news.lastSuccessAt
  const stale = lastOk === 0 || Date.now() - lastOk > 2 * 3600_000
  const okSources = Object.values(news.sources).filter((x) => x.ok).length
  const days = recentDays(7)
  const dayCount = (d: string) => news.items.filter((it) => it.group === 'brief' && it.publishedAt != null && dayjs(it.publishedAt).format('YYYY-MM-DD') === d).length
  const digest = ai.day === today ? ai.digest?.overview ?? [] : []

  return (
    <div className="page feed" ref={ptr.ref as any} {...ptr.handlers}>
      {ptr.indicator}
      <header className="feed-head">
        <div className="eyebrow">每日简报</div>
        <h1>
          {day === 'today' ? '今天' : dayjs(day).format('M月D日')}的简报
          <span className="h1-sub">{day === 'today' ? '昨天 00:00 至今' : '历史简报'}</span>
        </h1>
        <div className="feed-status">
          <span className={`status-dot${stale ? ' warn' : ''}`} />
          <span>{lastOk ? `更新于 ${dayjs(lastOk).format('M月D日 HH:mm')}` : '尚未更新'}</span>
          {okSources > 0 && <span className="dim">· {okSources} 个源可用</span>}
          <span className="flex-1" />
          <button className={`icon-btn sm${news.fetching ? ' spinning' : ''}`} onClick={() => void onRefresh()} aria-label="刷新">
            <IconRefresh size={16} />
          </button>
          <button className="icon-btn sm" onClick={() => setHistoryOpen(true)} aria-label="历史简报">
            <IconHistory size={16} />
          </button>
        </div>
      </header>

      <div className="chan-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`chan${chan === t.id ? ' on' : ''}`} onClick={() => setChan(t.id)}>
            {t.label}
            {counts[t.id] ? <i className="num">{counts[t.id] > 99 ? '99+' : counts[t.id]}</i> : null}
          </button>
        ))}
      </div>

      {day !== 'today' && (
        <div className="note-bar">
          <span>
            正在查看 {dayjs(day).format('M月D日')}（{['日', '一', '二', '三', '四', '五', '六'][dayjs(day).day()]}）的简报
          </span>
          <button className="note-act" onClick={() => setDay('today')}>
            回到今天
          </button>
        </div>
      )}
      {stale && day === 'today' && (news.items.length > 0 || !news.fetching) && (
        <OfflineNote text={lastOk === 0 ? '还没有获取到新闻' : `当前为缓存内容，缓存于 ${dayjs(lastOk).format('M月D日 HH:mm')}`} onRetry={() => void onRefresh()} />
      )}

      {chan === 'headline' && digest.length > 0 && day === 'today' && (
        <section className="card digest-block">
          <button className="digest-block-head" onClick={() => setDigestOpen(!digestOpen)}>
            <span className="sect-title">
              <IconSparkle size={15} className="tint" /> AI 摘要
              <span className="tag blue">今日</span>
            </span>
            <IconChevronDown size={18} style={{ transform: digestOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
          </button>
          {digestOpen ? (
            <ol className="digest-list">
              {digest.map((d, i) => (
                <li key={i} className="digest-item">
                  <div className="digest-t">{d.title}</div>
                  <div className="digest-s">{d.summary}</div>
                  {d.impact && <div className="digest-i">影响：{d.impact}</div>}
                  {d.urls?.length > 0 && (
                    <div className="digest-src">
                      来源：
                      {d.urls.slice(0, 3).map((u, k) => (
                        <a key={k} href={u} target="_blank" rel="noreferrer">
                          原文{k + 1}
                        </a>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <div className="digest-one">{digest.map((d) => d.title).join(' · ')}</div>
          )}
        </section>
      )}

      <div className={`feed-mode`}>
        <div className="seg sm">
          <button className={mode === 'brief' ? 'on' : ''} onClick={() => updateSettings({ briefMode: 'brief' })}>
            速览
          </button>
          <button className={mode === 'standard' ? 'on' : ''} onClick={() => updateSettings({ briefMode: 'standard' })}>
            标准
          </button>
        </div>
      </div>

      <div
        key={chan}
        className={`hot-swipe${enter === 'next' ? ' hot-enter-next' : enter === 'prev' ? ' hot-enter-prev' : ''}`}
        style={{ transform: dragX !== null ? `translateX(${dragX}px)` : undefined, transition: following.current ? 'none' : 'transform 0.2s ease-out' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={settle}
        onPointerCancel={onPointerCancel}
        onClickCapture={onClickCapture}
      >
        {visible.length > 0 ? (
          <div className={`card news-list${mode === 'standard' ? ' standard' : ''}`}>
            {visible.map((it, i) => {
              const read = s.newsRead.includes(it.id)
              const starred = s.newsStar.includes(it.id)
              return (
                <button key={it.id} className={`news-row${read ? ' read' : ''}`} onClick={() => open(it)}>
                  {chan === 'headline' && mode === 'brief' && <span className={`rank num${i < 3 ? ' top' : ''}`}>{i + 1}</span>}
                  <span className="news-main">
                    <span className="news-title">{it.title}</span>
                    {mode === 'standard' && it.summary && <span className="news-summary">{it.summary}</span>}
                    <span className="news-meta">
                      {it.source}
                      <span>·</span>
                      {it.publishedAt ? (it.dayOnly ? dayjs(it.publishedAt).format('M月D日') : dayjs(it.publishedAt).format('HH:mm')) : '时间未标注'}
                      {it.dupCount > 1 && <span className="multi"> {it.dupCount}源</span>}
                      {starred && <span className="star-mark">收藏</span>}
                    </span>
                  </span>
                </button>
              )
            })}
            {items.unknownTime.length > 0 && (
              <>
                <div className="list-divider">发布时间未标注（{items.unknownTime.length}）</div>
                {items.unknownTime.map((it) => (
                  <button key={it.id} className={`news-row${s.newsRead.includes(it.id) ? ' read' : ''}`} onClick={() => open(it)}>
                    <span className="news-main">
                      <span className="news-title">{it.title}</span>
                      <span className="news-meta">
                        {it.source}
                        <span>·</span>抓取于 {dayjs(it.fetchedAt).format('HH:mm')}
                      </span>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        ) : news.fetching && day === 'today' ? (
          <NewsSkeleton rows={6} />
        ) : (
          <div className="card">
            <EmptyState
              icon={<IconNewspaper size={22} />}
              title={day === 'today' ? '这个频道暂时没有新内容' : '这一天没有该频道的存档'}
              desc={day === 'today' ? '没有足够的重要新闻时宁可少展示' : '最近 7 天的简报才保留在本机'}
              action={
                day === 'today' ? (
                  <button className="btn btn-soft btn-sm" onClick={() => void onRefresh()}>
                    刷新
                  </button>
                ) : undefined
              }
            />
          </div>
        )}
      </div>

      <p className="src-foot">新闻来自中国新闻网、界面新闻、腾讯新闻热点、研招网等公开数据源，按原始发布时间筛选，本机直连抓取、不经任何服务器。</p>
      <div style={{ height: 24 }} />

      {reading && (
        <NewsReader
          item={reading}
          starred={s.newsStar.includes(reading.id)}
          onBack={() => setReading(null)}
          onToggleStar={() => toggleNewsStar(reading.id)}
        />
      )}

      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="历史简报">
        <div className="src-foot" style={{ marginTop: -4, marginBottom: 10 }}>保留最近 7 天，按新闻发布日期归档</div>
        {days.map((d) => {
          const n = dayCount(d)
          return (
            <button
              key={d}
              className="hist-row"
              onClick={() => {
                setDay(d)
                setHistoryOpen(false)
              }}
            >
              <span>
                {dayjs(d).format('M月D日')}（{['日', '一', '二', '三', '四', '五', '六'][dayjs(d).day()]}）
              </span>
              <span className="hist-n num">{n > 0 ? `${n} 条` : '无存档'}</span>
            </button>
          )
        })}
      </Sheet>
    </div>
  )
}

let genLock = false
