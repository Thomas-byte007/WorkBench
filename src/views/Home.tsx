import { useEffect, useMemo, useState } from 'react'
import { useStore, addTodo, toggleTodo, deleteTodo, clearDoneTodos, useRecommendation, changeDailySchool, blockSchool, setMark } from '../store'
import { CATEGORY_META } from '../types'
import { dayjs, daysLeft, sortEvents, timeRangeText, todayStr, weekCN } from '../utils/date'
import { ENTRIES } from '../data/schools'
import { pickForSchool } from '../utils/recommend'
import { highlights, aiHighlights, ghPicks, type NewsItem } from '../news/ingest'
import { useNewsState } from '../news/store'
import { generateDigest, useAiCache, zhOf } from '../utils/deepseek'
import { EventEditor, type EditorState } from '../components/EventEditor'
import { showToast } from '../components/Toast'
import { IconCalendar, IconCheck, IconChevronRightSm, IconGitBranch, IconPlus, IconRefresh, IconSparkle, IconStar, IconStarFill, IconThumbsDown, IconTrending, IconX } from '../components/Icons'
import { NewsSkeleton } from '../components/ui'
import type { Nav } from '../App'

function greeting(): string {
  const h = dayjs().hour()
  if (h < 5) return '夜深了'
  if (h < 11) return '早上好'
  if (h < 13) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export function HomeRow({ item, title, onClick }: { item: NewsItem; title: string; onClick: () => void }) {
  return (
    <button className="home-row" onClick={onClick}>
      <span className="home-row-title">{title}</span>
      <span className="home-row-meta">
        {item.source} · {item.publishedAt ? dayjs(item.publishedAt).format('HH:mm') : '时间未标注'}
      </span>
    </button>
  )
}

export default function Home({ nav }: { nav: Nav }) {
  const s = useStore()
  const news = useNewsState()
  const ai = useAiCache()
  const { school } = useRecommendation()
  const today = todayStr()
  const [editor, setEditor] = useState<EditorState>({ open: false })
  const [newTodo, setNewTodo] = useState('')
  const [showAllTodos, setShowAllTodos] = useState(false)

  // 开启 AI 摘要且今天尚未生成时，抓到数据后自动生成一次（失败不重试到手动触发，避免重复消耗 Token）
  const briefTop = useMemo(() => highlights(news.items).slice(0, 5), [news.items])
  const aiTop = useMemo(() => aiHighlights(news.items), [news.items])
  const ghTop = useMemo(() => ghPicks(news.items), [news.items])
  const needDigest = s.settings.ai.enabled && ai.day !== today && !ai.digest
  useEffect(() => {
    if (!needDigest || news.fetching || news.items.length === 0 || generateLock.recent) return
    generateLock.recent = true
    void generateDigest(highlights(news.items), aiHighlights(news.items), s.settings.ai)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needDigest, news.fetching, news.items.length])

  const left = daysLeft(s.settings.examDate)
  const examDay = dayjs(s.settings.examDate)
  const todayEvents = sortEvents(s.events.filter((e) => e.date === today))
  const undone = s.todos.filter((t) => !t.done)
  const pick = school ? pickForSchool(school, s.recPrefs) : null
  const pickStarred = pick ? !!s.marks[pick.entry.id]?.starred : false

  const shownDigest = ai.day === today && ai.digest ? ai.digest.overview : []

  const submitTodo = () => {
    if (!newTodo.trim()) {
      showToast('先写点内容再添加')
      return
    }
    addTodo(newTodo)
    setNewTodo('')
  }

  const modules: Record<string, React.ReactNode> = {
    digest: (
      <section key="digest" className="sect">
        <div className="sect-head">
          <div className="sect-title">
            <IconSparkle size={15} className="tint" /> 今日速览
          </div>
          {s.settings.ai.enabled && shownDigest.length > 0 && (
            <button className="sect-act" onClick={() => void generateDigest(highlights(news.items), aiHighlights(news.items), s.settings.ai)}>
              重新生成
            </button>
          )}
        </div>
        <div className="digest-card">
          {shownDigest.length > 0 ? (
            <ol className="digest-list">
              {shownDigest.map((d, i) => (
                <li key={i} className="digest-item">
                  <div className="digest-t">{d.title}</div>
                  <div className="digest-s">{d.summary}</div>
                  {d.impact && <div className="digest-i">影响：{d.impact}</div>}
                </li>
              ))}
            </ol>
          ) : news.items.length === 0 ? (
            news.fetching ? (
              <NewsSkeleton rows={3} />
            ) : (
              <div className="digest-empty">暂无数据，进入「简报」下拉刷新</div>
            )
          ) : (
            <ol className="digest-list">
              {briefTop.map((it) => (
                <li key={it.id} className="digest-item">
                  <div className="digest-t">{it.title}</div>
                  <div className="digest-s">
                    {it.source} · {it.publishedAt ? dayjs(it.publishedAt).format('HH:mm') : '时间未标注'}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {!s.settings.ai.enabled && <div className="digest-foot">规则精选 · 在「我的」配置 DeepSeek 可生成 AI 摘要</div>}
        </div>
      </section>
    ),
    brief: (
      <section key="brief" className="sect">
        <div className="sect-head">
          <div className="sect-title">每日简报</div>
          <button className="sect-act" onClick={() => nav.go('brief')}>
            全部 <IconChevronRightSm />
          </button>
        </div>
        <div className="card">
          {briefTop.length > 0 ? (
            briefTop.slice(0, s.settings.homeNewsCount).map((it) => (
              <HomeRow key={it.id} item={it} title={it.title} onClick={() => nav.go('brief')} />
            ))
          ) : (
            <div className="home-row-empty">{news.fetching ? '正在更新…' : '暂无简报，进入「简报」刷新'}</div>
          )}
        </div>
      </section>
    ),
    ai: (
      <section key="ai" className="sect">
        <div className="sect-head">
          <div className="sect-title">AI 资讯</div>
          <button className="sect-act" onClick={() => nav.go('ai')}>
            全部 <IconChevronRightSm />
          </button>
        </div>
        <div className="card">
          {aiTop.length > 0 ? (
            aiTop.slice(0, 3).map((it) => (
              <HomeRow key={it.id} item={it} title={zhOf(it).title} onClick={() => nav.go('ai')} />
            ))
          ) : (
            <div className="home-row-empty">{news.fetching ? '正在更新…' : '暂无 AI 资讯，进入「AI前沿」刷新'}</div>
          )}
        </div>
      </section>
    ),
    school: (
      <section key="school" className="sect">
        <div className="sect-head">
          <div className="sect-title">今日院校</div>
          <button className="sect-act" onClick={changeDailySchool}>
            <IconRefresh size={13} /> 换一所
          </button>
        </div>
        <div className="duo">
          <div className="card duo-school">
            {pick ? (
              <>
                <div className="duo-tags">
                  {pick.entry.tier.map((t) => (
                    <span key={t} className="tag blue">
                      {t}
                    </span>
                  ))}
                  <span className="tag outline">{pick.entry.city}</span>
                </div>
                <h3 onClick={() => nav.openSchool(pick.entry.id)}>{pick.school}</h3>
                <div className="duo-prog">
                  {pick.entry.program} · {pick.entry.type}
                </div>
                <div className="duo-stats">
                  <span>
                    <b className="num">{pick.entry.line ?? '—'}</b>复试线
                  </span>
                  <span>
                    <b className="num">{pick.entry.avg ?? '—'}</b>均分
                  </span>
                </div>
                <div className="duo-acts">
                  <button
                    className="mini-btn"
                    onClick={() => {
                      setMark(pick.entry.id, { starred: !pickStarred })
                      showToast(pickStarred ? '已取消收藏' : '已收藏，退出推荐池')
                    }}
                  >
                    {pickStarred ? <IconStarFill size={14} /> : <IconStar size={14} />} {pickStarred ? '已收藏' : '收藏'}
                  </button>
                  <button
                    className="mini-btn"
                    onClick={() => {
                      blockSchool(pick.school)
                      showToast('已移出推荐，可在择校页屏蔽管理中恢复')
                    }}
                  >
                    <IconThumbsDown size={14} /> 不感兴趣
                  </button>
                </div>
              </>
            ) : (
              <div className="home-row-empty">推荐池为空，请在择校页调整偏好</div>
            )}
          </div>
          <div className="card duo-gh">
            <div className="duo-gh-head">
              <IconGitBranch size={14} /> GitHub
            </div>
            {ghTop[0] ? (
              <a href={ghTop[0].url} target="_blank" rel="noreferrer" className="duo-gh-body">
                <div className="duo-gh-name">{ghTop[0].repo!.fullName.split('/')[1]}</div>
                <div className="duo-gh-desc">{(ai.repos?.[ghTop[0].repo!.fullName]?.intro || ghTop[0].repo!.description || '暂无简介').slice(0, 46)}</div>
                <div className="duo-gh-meta">
                  <IconTrending size={12} /> {ghTop[0].repo!.stars >= 1000 ? `${(ghTop[0].repo!.stars / 1000).toFixed(1)}k` : ghTop[0].repo!.stars} stars
                  {ghTop[0].repo!.growth != null && ghTop[0].repo!.growth > 0 && <span> · +{ghTop[0].repo!.growth}</span>}
                </div>
              </a>
            ) : (
              <div className="duo-gh-body home-row-empty">{news.fetching ? '正在更新…' : '进入「AI前沿」查看'}</div>
            )}
            <button className="mini-btn" onClick={() => nav.go('ai')}>
              更多项目 <IconChevronRightSm />
            </button>
          </div>
        </div>
      </section>
    ),
    todo: (
      <section key="todo" className="sect">
        <div className="sect-head">
          <div className="sect-title">
            今日待办 {undone.length > 0 && <span className="cnt num">{undone.length}</span>}
          </div>
          <div className="sect-acts">
            {s.todos.some((t) => t.done) && (
              <button className="sect-act" onClick={() => { clearDoneTodos(); showToast('已清除完成的待办') }}>
                清除已完成
              </button>
            )}
            <button className="sect-act" onClick={() => nav.openSchedule()}>
              日程 {todayEvents.length > 0 && <span className="cnt num">{todayEvents.length}</span>}
            </button>
          </div>
        </div>
        <div className="card">
          <div className="todo-add">
            <input className="input" placeholder="添加一条待办，回车确认" value={newTodo} maxLength={60} onChange={(e) => setNewTodo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submitTodo()} />
            <button className="btn btn-soft btn-sm" onClick={submitTodo} aria-label="添加">
              <IconPlus size={15} />
            </button>
          </div>
          {s.todos.length === 0 ? (
            <div className="home-row-empty">今天要做点什么？记下来就不怕忘</div>
          ) : (
            (showAllTodos ? s.todos : s.todos.slice(0, 3)).map((t) => (
              <div key={t.id} className={`todo-row${t.done ? ' done' : ''}`}>
                <button className="todo-check" onClick={() => toggleTodo(t.id)} aria-label="完成">
                  <IconCheck size={13} />
                </button>
                <span className="todo-text">{t.text}</span>
                <button className="todo-del" onClick={() => deleteTodo(t.id)} aria-label="删除">
                  <IconX size={15} />
                </button>
              </div>
            ))
          )}
          {s.todos.length > 3 && (
            <button className="home-more" onClick={() => setShowAllTodos(!showAllTodos)}>
              {showAllTodos ? '收起' : `查看全部 ${s.todos.length} 条`}
            </button>
          )}
        </div>
        {todayEvents.length > 0 && (
          <div className="card" style={{ marginTop: 10 }}>
            {todayEvents.map((ev) => {
              const meta = CATEGORY_META[ev.category]
              const past = !ev.allDay && (ev.startTime || '99') < dayjs().format('HH:mm')
              return (
                <button key={ev.id} className={`ev-row${past ? ' ev-past' : ''}`} onClick={() => setEditor({ open: true, editing: ev })}>
                  <span className="ev-bar" style={{ background: meta.color }} />
                  <span className="ev-main">
                    <span className="ev-title">{ev.title}</span>
                    {ev.note && <span className="ev-note">{ev.note}</span>}
                  </span>
                  <span className="ev-time num">{timeRangeText(ev.allDay, ev.startTime, ev.endTime)}</span>
                </button>
              )
            })}
          </div>
        )}
      </section>
    ),
  }

  return (
    <div className="page">
      <header className="home-head">
        <div>
          <div className="eyebrow">
            {dayjs().format('M月D日')} · {weekCN(dayjs())}
          </div>
          <h1>{greeting()}</h1>
          <div className="exam-line">
            距考研初试 <b className="num">{left >= 0 ? left : 0}</b> 天 <span>· {examDay.format('M月D日')}</span>
          </div>
        </div>
        <button className="icon-btn" onClick={() => nav.openSchedule()} aria-label="日程">
          <IconCalendar size={20} />
          {todayEvents.length > 0 && <i className="dot-badge" />}
        </button>
      </header>

      {s.homeModules.map((id) => modules[id])}
      <div className="home-foot">已了解 {Object.values(s.marks).filter((m) => m.viewedAt).length} / {ENTRIES.length} 个项目 · 本轮推荐 {s.rec.order.length} 所</div>
      <EventEditor state={editor} onClose={() => setEditor({ open: false })} />
    </div>
  )
}

/** 自动生成摘要的节流：同一会话内只自动尝试一次 */
const generateLock = { recent: false }
