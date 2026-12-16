import { useEffect, useState } from 'react'

interface ToastMsg {
  id: number
  text: string
}

let seq = 0
const emitter = new EventTarget()

export function showToast(text: string) {
  emitter.dispatchEvent(new CustomEvent('toast', { detail: { id: ++seq, text } }))
}

export function ToastHost() {
  const [msg, setMsg] = useState<ToastMsg | null>(null)

  useEffect(() => {
    let timer: number | undefined
    const onToast = (e: Event) => {
      const { id, text } = (e as CustomEvent).detail as ToastMsg
      setMsg({ id, text })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setMsg(null), 2000)
    }
    emitter.addEventListener('toast', onToast)
    return () => {
      emitter.removeEventListener('toast', onToast)
      window.clearTimeout(timer)
    }
  }, [])

  if (!msg) return null
  return <div className="toast" key={msg.id}>{msg.text}</div>
}
