import { useEffect, useState, type ReactNode } from 'react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}

/** 底部抽屉（带退场动画） */
export function Sheet({ open, onClose, title, children }: SheetProps) {
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (open) setClosing(false)
  }, [open])

  const close = () => {
    if (closing) return
    setClosing(true)
    setTimeout(onClose, 230)
  }

  // 打开时拦截安卓返回键
  useEffect(() => {
    if (!open) return
    const onBack = (ev: Event) => {
      ev.preventDefault()
      close()
    }
    window.addEventListener('app-back', onBack)
    return () => window.removeEventListener('app-back', onBack)
  })

  if (!open) return null

  return (
    <>
      <div className={`scrim${closing ? ' closing' : ''}`} onClick={close} />
      <div className={`sheet${closing ? ' closing' : ''}`} role="dialog">
        <div className="sheet-grab" />
        <div className="sheet-head">
          <div className="sheet-title">{title}</div>
          <button className="sheet-x" onClick={close} aria-label="关闭">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </>
  )
}
