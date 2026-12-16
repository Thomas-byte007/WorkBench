import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { showToast } from './Toast'
import { addEvent, deleteEvent, updateEvent } from '../store'
import { CATEGORY_META, type Category, type EventItem } from '../types'
import { todayStr } from '../utils/date'
import { isNative, cancelEventReminder, scheduleEventReminder } from '../utils/notify'
import { IconCheck, IconTrash } from './Icons'

export interface EditorState {
  open: boolean
  editing?: EventItem
  presetDate?: string
}

const REMIND_OPTIONS = [
  { v: -1, label: '不提醒' },
  { v: 0, label: '准时' },
  { v: 15, label: '提前15分钟' },
  { v: 60, label: '提前1小时' },
  { v: 1440, label: '前一天' },
]

export function EventEditor({ state, onClose }: { state: EditorState; onClose: () => void }) {
  const editing = state.editing
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(todayStr())
  const [allDay, setAllDay] = useState(false)
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('')
  const [category, setCategory] = useState<Category>('meeting')
  const [note, setNote] = useState('')
  const [remind, setRemind] = useState(-1)
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    if (!state.open) return
    setConfirmDel(false)
    if (editing) {
      setTitle(editing.title)
      setDate(editing.date)
      setAllDay(editing.allDay)
      setStart(editing.startTime || '09:00')
      setEnd(editing.endTime || '')
      setCategory(editing.category)
      setNote(editing.note)
      setRemind(editing.remind === undefined ? -1 : editing.remind)
    } else {
      setTitle('')
      setDate(state.presetDate || todayStr())
      setAllDay(false)
      setStart('09:00')
      setEnd('')
      setCategory('study')
      setNote('')
      setRemind(-1)
    }
  }, [state.open, editing, state.presetDate])

  const save = () => {
    const t = title.trim()
    if (!t) {
      showToast('先给事件起个名字吧')
      return
    }
    if (!allDay && !/^\d{2}:\d{2}$/.test(start)) {
      showToast('请填写开始时间或选择全天')
      return
    }
    const payload = {
      title: t,
      date,
      allDay,
      startTime: allDay ? undefined : start,
      endTime: allDay || !end ? undefined : end,
      category,
      note: note.trim(),
      remind: isNative() && remind >= 0 && !allDay ? remind : undefined,
    }
    if (editing) {
      updateEvent(editing.id, payload)
      if (isNative()) {
        cancelEventReminder(editing.id).then(() => scheduleEventReminder({ ...editing, ...payload }))
      }
      showToast('已保存')
    } else {
      const item = addEvent(payload)
      if (isNative()) scheduleEventReminder(item)
      showToast('已添加到日程')
    }
    onClose()
  }

  const remove = () => {
    if (!editing) return
    if (!confirmDel) {
      setConfirmDel(true)
      return
    }
    if (isNative()) cancelEventReminder(editing.id)
    deleteEvent(editing.id)
    showToast('已删除')
    onClose()
  }

  return (
    <Sheet open={state.open} onClose={onClose} title={editing ? '编辑事件' : '新建事件'}>
      <div className="field-label">标题</div>
      <input
        className="input"
        placeholder="例如：下午和导师开会"
        value={title}
        maxLength={40}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus={!editing}
      />

      <div className="field-label">日期</div>
      <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />

      <div className="field-label">时间</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {allDay ? (
          <span style={{ fontSize: 14, color: 'var(--ink2)' }}>全天事件</span>
        ) : (
          <div className="time-pair" style={{ flex: 1 }}>
            <input className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            <span className="time-sep">—</span>
            <input className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} placeholder="可选" />
          </div>
        )}
        <button
          className="chip"
          style={allDay ? { background: 'var(--tint)', color: 'var(--primary-deep)', borderColor: 'var(--primary)', fontWeight: 600 } : undefined}
          onClick={() => setAllDay(!allDay)}
        >
          全天
        </button>
      </div>

      <div className="field-label">分类</div>
      <div style={{ display: 'flex', gap: 8 }}>
        {(Object.keys(CATEGORY_META) as Category[]).map((c) => {
          const meta = CATEGORY_META[c]
          const on = category === c
          return (
            <button
              key={c}
              className="chip"
              style={on ? { background: meta.tint, color: meta.color, borderColor: meta.color, fontWeight: 600 } : undefined}
              onClick={() => setCategory(c)}
            >
              {meta.label}
            </button>
          )
        })}
      </div>

      {isNative() && (
        <>
          <div className="field-label">提醒</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {REMIND_OPTIONS.map((o) => (
              <button key={o.v} className={`chip${remind === o.v ? ' on' : ''}`} onClick={() => setRemind(o.v)}>
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="field-label">备注</div>
      <textarea
        className="textarea"
        rows={2}
        placeholder="地点、参会人、要带的东西…（可选）"
        value={note}
        maxLength={120}
        onChange={(e) => setNote(e.target.value)}
      />

      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        {editing && (
          <button className="btn btn-danger-ghost" style={{ flex: 'none', padding: '12px 16px' }} onClick={remove}>
            {confirmDel ? <IconCheck size={18} /> : <IconTrash size={18} />}
            {confirmDel ? '确认删除' : ''}
          </button>
        )}
        <button className="btn btn-primary btn-block" onClick={save}>保存</button>
      </div>
      {editing && !confirmDel && (
        <div style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--ink3)', marginTop: 10 }}>
          再点一次「删除」以确认
        </div>
      )}
    </Sheet>
  )
}
