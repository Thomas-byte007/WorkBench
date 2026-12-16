import { useEffect, useState } from 'react'
import { useStore, setMark } from '../store'
import { STATUS_META, type SchoolStatus } from '../types'
import { ENTRIES } from '../data/schools'
import { showToast } from '../components/Toast'
import { IconChevronLeft, IconStar, IconStarFill, IconBook, IconFlag, IconLink, IconInfo } from '../components/Icons'

export default function SchoolDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const s = useStore()
  const e = ENTRIES.find((x) => x.id === id)
  const [note, setNote] = useState('')

  const mark = e ? s.marks[e.id] : undefined

  useEffect(() => {
    if (e) {
      setMark(e.id, { viewedAt: Date.now() })
      setNote(s.marks[e.id]?.note || '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // 打开时拦截安卓返回键
  useEffect(() => {
    const handleBack = (ev: Event) => {
      ev.preventDefault()
      onBack()
    }
    window.addEventListener('app-back', handleBack)
    return () => window.removeEventListener('app-back', handleBack)
  }, [onBack])

  if (!e) {
    return (
      <div className="page">
        <button className="btn btn-ghost" onClick={onBack}>返回</button>
      </div>
    )
  }

  const toggleStar = () => {
    setMark(e.id, { starred: !mark?.starred })
    showToast(mark?.starred ? '已取消星标' : '已星标')
  }

  const setStatus = (st: SchoolStatus | undefined) => {
    setMark(e.id, { status: st })
    if (st) showToast(`已标记为「${STATUS_META[st].label}」`)
  }

  const saveNote = () => {
    if ((mark?.note || '') !== note.trim()) {
      setMark(e.id, { note: note.trim() })
      showToast('备注已保存')
    }
  }

  return (
    <div className="detail-overlay">
      <div className="page detail-wrap">
      <div className="detail-topbar">
        <button className="back" onClick={onBack} aria-label="返回"><IconChevronLeft size={20} /></button>
        <div className="acts">
          <button className={`icon-btn star${mark?.starred ? ' on' : ''}`} onClick={toggleStar} aria-label="星标">
            {mark?.starred ? <IconStarFill size={19} /> : <IconStar size={19} />}
          </button>
        </div>
      </div>

      <div className="detail-hero">
        <h2>{e.school}</h2>
        <div className="prog-line">
          <span className="prog-name">{e.college}</span>
          <span className="tag blue">{e.type}</span>
          <span className="tag outline">{e.duration}年制</span>
        </div>
        <div className="badges" style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
          <span className="tag" style={{ fontSize: 13, padding: '6px 11px' }}>{e.program}</span>
          {e.code && <span className="tag outline num">{e.code}</span>}
          {e.tier.map((t) => <span key={t} className="tag blue">{t}</span>)}
          <span className="tag outline">{e.city}</span>
        </div>
      </div>

      <div className="stat-grid sect" style={{ marginTop: 16 }}>
        <div className="card stat-cell">
          <div className="k">2026 复试线</div>
          <div className="v num">{e.line ?? '—'}</div>
          <div className="s">{e.lineNote || '统考考生进入复试基本要求'}</div>
        </div>
        <div className="card stat-cell">
          <div className="k">录取均分</div>
          <div className="v num">{e.avg ?? '—'}</div>
          <div className="s">拟录取考生初试平均分</div>
        </div>
        <div className="card stat-cell">
          <div className="k">录取人数</div>
          <div className="v num">{e.plan}</div>
          <div className="s">{e.planNote || '2026 实际拟录取'}</div>
        </div>
        <div className="card stat-cell">
          <div className="k">学费</div>
          <div className="v" style={{ fontSize: e.tuitionShort.length > 7 ? 15 : 21 }}>{e.tuitionShort}</div>
          <div className="s">{e.tuitionNote || '以当年招生简章为准'}</div>
        </div>
      </div>

      <div className="card sect" style={{ padding: '15px 16px' }}>
        <div className="sect-title" style={{ marginBottom: 10 }}><IconBook size={16} /> 初试科目</div>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 10 }}>
          {e.subjectTags.map((t) => (
            <span key={t} className={`tag${t === '408' ? ' blue' : ''}`} style={t === '408' ? undefined : undefined}>{t}</span>
          ))}
        </div>
        <div style={{ fontSize: 13.5, color: 'var(--ink2)', lineHeight: 1.6 }}>{e.subjectsFull}</div>
        {e.subjectNote && <div style={{ fontSize: 12.5, color: 'var(--amber)', marginTop: 8, lineHeight: 1.55 }}>{e.subjectNote}</div>}
      </div>

      <div className="card sect" style={{ padding: '15px 16px' }}>
        <div className="sect-title" style={{ marginBottom: 10 }}><IconFlag size={16} /> 复试与占比</div>
        <div className="kv">
          <span className="k">初复试占比</span>
          <span>{e.ratio || '以当年复试细则为准'}</span>
        </div>
        <div className="kv" style={{ marginTop: 8 }}>
          <span className="k">整体节奏</span>
          <span>{e.ratioHint}</span>
        </div>
      </div>

      {e.notes.length > 0 && (
        <div className="card sect" style={{ padding: '15px 16px 12px' }}>
          <div className="sect-title" style={{ marginBottom: 10 }}><IconInfo size={16} /> 情报笔记</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {e.notes.map((n, i) => <div key={i} className="note-li">{n}</div>)}
          </div>
        </div>
      )}

      <div className="card sect" style={{ padding: '15px 16px' }}>
        <div className="sect-title" style={{ marginBottom: 12 }}>我的标注</div>
        <div className="field-label" style={{ margin: '0 0 8px' }}>状态</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(Object.keys(STATUS_META) as SchoolStatus[]).map((st) => {
            const on = mark?.status === st
            const meta = STATUS_META[st]
            return (
              <button
                key={st}
                className="chip"
                style={on ? { background: meta.color, borderColor: meta.color, color: '#fff', fontWeight: 600 } : undefined}
                onClick={() => setStatus(on ? undefined : st)}
              >
                {meta.label}
              </button>
            )
          })}
        </div>
        <div className="field-label">我的备注</div>
        <textarea
          className="textarea"
          rows={3}
          placeholder="例如：专业课参考书、联系过的学长学姐、就业情况……"
          value={note}
          maxLength={200}
          onChange={(ev) => setNote(ev.target.value)}
          onBlur={saveNote}
        />
        <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: 8 }}>失焦自动保存 · 仅保存在本机</div>
      </div>

      <div className="src-foot sect">
        数据整理于 {e.updated} · 来源：{e.source}。分数线与录取情况每年浮动，报考前请务必以研招网及该校研究生院最新公布为准。
      </div>
      <a className="src-link" href="https://yz.chsi.com.cn/" target="_blank" rel="noreferrer">
        <IconLink size={16} /> 去研招网查询最新信息
      </a>
      </div>
    </div>
  )
}
