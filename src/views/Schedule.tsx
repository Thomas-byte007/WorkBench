import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { CATEGORY_META, type EventItem } from '../types'
import { dayjs, fmtCN, monthGrid, sortEvents, timeRangeText, todayStr, weekCN } from '../utils/date'
import { EventEditor } from '../components/EventEditor'
import { IconChevronLeft, IconChevronRight, IconCalendar, IconPlus } from '../components/Icons'
import { EmptyState } from '../components/ui'
import { isNative } from '../utils/notify'

export default function Schedule({ onBack }: { onBack: () => void }) {
  // 作为全屏页打开时拦截安卓返回键
  useEffect(() => {
    if (!onBack) return
    const handler = (ev: Event) => {
      ev.preventDefault()
      onBack()
    }
    window.addEventListener('app-back', handler)
    return () => window.removeEventListener('app-back', handler)
  }, [onBack])
  const { events } = useStore()
  const today = dayjs()
  const [viewYM, setViewYM] = useState({ y: today.year(), m: today.month() })
  const [selected, setSelected] = useState(todayStr())
  const [editor, setEditor] = useState<{ open: boolean; editing?: EventItem; presetDate?: string }>({ open: false })

  const byDate = useMemo(() => {
    const map = new Map<string, EventItem[]>()
    for (const ev of events) {
      const arr = map.get(ev.date) || []
      arr.push(ev)
      map.set(ev.date, arr)
    }
    for (const [k, arr] of map) map.set(k, sortEvents(arr))
    return map
  }, [events])

  const weeks = useMemo(() => monthGrid(viewYM.y, viewYM.m), [viewYM])
  const selDate = dayjs(selected)
  const dayEvents = sortEvents(byDate.get(selected) || [])
  const isThisMonth = viewYM.y === today.year() && viewYM.m === today.month()

  const shiftMonth = (delta: number) => {
    const d = dayjs(`${viewYM.y}-${String(viewYM.m + 1).padStart(2, '0')}-01`).add(delta, 'month')
    setViewYM({ y: d.year(), m: d.month() })
    setSelected(d.format('YYYY-MM-DD'))
  }

  return (
    <div className="detail-overlay">
      <div className="page detail-wrap">
      <div className="detail-topbar">
        <button className="back" onClick={onBack} aria-label="返回"><IconChevronLeft size={20} /></button>
        <div className="topbar-title">日程</div>
        <div className="acts" />
      </div>
      <div className="page-head">
        <div className="eyebrow">日程</div>
        <h1>日历</h1>
        <div className="sub">点选日期查看安排，右下角 + 新建事件</div>
      </div>

      <div className="card cal sect">
        <div className="cal-head">
          <div className="cal-title num">
            <span className="yr">{viewYM.y}</span>
            {viewYM.m + 1}月
          </div>
          <div className="cal-nav">
            {!isThisMonth && (
              <button className="cal-today-btn" onClick={() => { setViewYM({ y: today.year(), m: today.month() }); setSelected(todayStr()) }}>
                回今天
              </button>
            )}
            <button onClick={() => shiftMonth(-1)} aria-label="上个月"><IconChevronLeft size={18} /></button>
            <button onClick={() => shiftMonth(1)} aria-label="下个月"><IconChevronRight size={18} /></button>
          </div>
        </div>
        <div className="cal-grid">
          {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
            <div key={w} className="cal-wd">{w}</div>
          ))}
          {weeks.flat().map((d) => {
            const key = d.format('YYYY-MM-DD')
            const inMonth = d.month() === viewYM.m
            const isToday = key === todayStr()
            const evs = byDate.get(key) || []
            const shown = evs.slice(0, 3)
            return (
              <button
                key={key}
                className={`cal-cell${inMonth ? '' : ' out'}${key === selected ? ' sel' : ''}${isToday ? ' today' : ''}`}
                onClick={() => setSelected(key)}
              >
                <span className="d num">{d.date()}</span>
                <span className="dots">
                  {shown.map((e) => (
                    <span key={e.id} className="dot" style={{ background: CATEGORY_META[e.category].color }} />
                  ))}
                  {evs.length > 3 && <span className="dot more num">+{evs.length - 3}</span>}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="sect">
        <div className="sect-head">
          <div className="sect-title">
            {fmtCN(selDate)}
            <span style={{ fontWeight: 400, color: 'var(--ink3)', fontSize: 13 }}>{weekCN(selDate)}</span>
            {dayEvents.length > 0 && <span className="cnt num">{dayEvents.length}</span>}
          </div>
        </div>
        {dayEvents.length === 0 ? (
          <div className="card">
            <EmptyState icon={<IconCalendar size={24} />} title="这一天还没有安排" desc="点右下角 + 添加事件" />
          </div>
        ) : (
          <div className="card">
            {dayEvents.map((ev) => {
              const meta = CATEGORY_META[ev.category]
              const nowHM = dayjs().format('HH:mm')
              const past = ev.date < todayStr() || (ev.date === todayStr() && !ev.allDay && (ev.startTime || '99:99') < nowHM)
              return (
                <button key={ev.id} className={`ev-row${past ? ' ev-past' : ''}`} onClick={() => setEditor({ open: true, editing: ev })}>
                  <span className="ev-bar" style={{ background: meta.color }} />
                  <span className="ev-main">
                    <span className="ev-title">{ev.title}</span>
                    {ev.note && <span className="ev-note">{ev.note}</span>}
                  </span>
                  <span className="ev-time num">
                    {timeRangeText(ev.allDay, ev.startTime, ev.endTime)}
                    {isNative() && ev.remind !== undefined && <div className="sub">已设提醒</div>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <button className="fab" onClick={() => setEditor({ open: true, presetDate: selected })} aria-label="新建事件">
        <IconPlus size={26} />
      </button>

      <EventEditor
        state={editor}
        onClose={() => setEditor({ open: false })}
      />
      {/* 底部留白，避免最后的列表行被悬浮按钮遮挡 */}
      <div style={{ height: 66 }} />
      </div>
    </div>
  )
}
