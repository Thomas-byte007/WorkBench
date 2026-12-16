import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconWifiOff } from './Icons'

/* ---------------- 骨架屏 ---------------- */

export function Skel({ w, h = 14, style }: { w: string | number; h?: number; style?: React.CSSProperties }) {
  return <i className="skel" style={{ width: w, height: h, ...style }} />
}

export function NewsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="card skel-card">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel-row">
          <Skel w="64%" h={15} />
          <Skel w="30%" h={11} />
        </div>
      ))}
    </div>
  )
}

/* ---------------- 状态提示 ---------------- */

export function EmptyState({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="glyph">{icon}</div>
      <div className="t1">{title}</div>
      {desc && <div className="t2">{desc}</div>}
      {action && <div className="empty-act">{action}</div>}
    </div>
  )
}

export function OfflineNote({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="note-bar">
      <IconWifiOff size={15} />
      <span>{text}</span>
      {onRetry && (
        <button className="note-act" onClick={onRetry}>
          重试
        </button>
      )}
    </div>
  )
}

/* ---------------- 分段 / 开关 / 设置行 ---------------- */

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button role="switch" aria-checked={on} className={`switch${on ? ' on' : ''}`} onClick={() => onChange(!on)} />
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="sect-head">
      <div className="sect-title">{children}</div>
      {right}
    </div>
  )
}

export function SettingRow({
  icon,
  tint,
  title,
  sub,
  right,
  onClick,
}: {
  icon: ReactNode
  tint: string
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  onClick?: () => void
}) {
  const main = (
    <div className="set-main" onClick={onClick} role={onClick ? 'button' : undefined}>
      <div className="set-t">{title}</div>
      {sub && <div className="set-s">{sub}</div>}
    </div>
  )
  const iconEl = (
    <span className="set-ic" style={{ background: tint }}>
      {icon}
    </span>
  )
  // 右侧有控件时只让文字区域响应点击，避免点开关时同时触发整行事件
  if (right) {
    return (
      <div className="set-row">
        {iconEl}
        {main}
        <div className="set-ctl">{right}</div>
      </div>
    )
  }
  if (onClick) {
    return (
      <button className="set-row set-btn" onClick={onClick}>
        {iconEl}
        {main}
      </button>
    )
  }
  return (
    <div className="set-row">
      {iconEl}
      {main}
    </div>
  )
}

/* ---------------- 下拉刷新（挂在纵向滚动容器上） ---------------- */

const PULL_TRIGGER = 68

/** 用法：const ptr = usePullRefresh(async () => {...}); <div ref={ptr.ref} {...ptr.handlers}> */
export function usePullRefresh(onRefresh: () => Promise<void> | void, enabled = true) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [pull, setPull] = useState(0) // 当前下拉位移（px）
  const st = useRef({ y0: 0, active: false, dragging: false })
  const [refreshing, setRefreshing] = useState(false)

  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      if (!enabled || refreshing || (ref.current?.scrollTop ?? 1) > 0) return
      st.current = { y0: e.touches[0].clientY, active: true, dragging: false }
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = st.current
      if (!s.active || !ref.current) return
      const dy = e.touches[0].clientY - s.y0
      if (!s.dragging) {
        if (dy < 8) return
        if (ref.current.scrollTop > 0) {
          s.active = false
          return
        }
        s.dragging = true
      }
      setPull(Math.min(120, dy * 0.45))
    },
    onTouchEnd: async () => {
      const s = st.current
      s.active = false
      if (!s.dragging) return
      s.dragging = false
      if (pull >= PULL_TRIGGER) {
        setRefreshing(true)
        setPull(44)
        try {
          await onRefresh()
        } finally {
          setRefreshing(false)
        }
      }
      setPull(0)
    },
  }

  useEffect(() => {
    document.body.classList.toggle('ptr-lock', pull > 0)
  }, [pull])

  const indicator = (
    <div className="ptr" style={{ height: refreshing ? 44 : pull, opacity: Math.min(1, pull / PULL_TRIGGER) }}>
      <span className={`ptr-spin${refreshing ? ' spinning' : ''}`} />
      <span className="ptr-text">{refreshing ? '正在刷新…' : pull >= PULL_TRIGGER ? '松开刷新' : '下拉刷新'}</span>
    </div>
  )
  return { ref, handlers, indicator, refreshing }
}
