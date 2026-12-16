import { useEffect } from 'react'
import { useUpdatePrompt, skipUpdate, downloadUpdate } from '../utils/update'
import { IconRefresh } from './Icons'

/** 发现新版本时的弹窗 */
export function UpdateModal() {
  const info = useUpdatePrompt()
  useEffect(() => {
    if (!info) return
    const handler = (ev: Event) => {
      ev.preventDefault()
      skipUpdate(info.versionCode)
    }
    window.addEventListener('app-back', handler)
    return () => window.removeEventListener('app-back', handler)
  }, [info])
  if (!info) return null
  return (
    <div className="modal-mask" role="dialog" aria-modal="true">
      <div className="modal">
        <span className="modal-ic">
          <IconRefresh size={22} />
        </span>
        <div className="modal-t">发现新版本 v{info.versionName}</div>
        {info.notes && (
          <ul className="modal-notes">
            {info.notes
              .split('\n')
              .filter(Boolean)
              .map((n, i) => (
                <li key={i}>{n}</li>
              ))}
          </ul>
        )}
        <div className="modal-s">
          当前 v{info.running.name} · 安装包 {(info.size / 1024 / 1024).toFixed(1)} MB · 下载后按提示安装，数据会保留
        </div>
        <div className="modal-acts">
          <button className="btn btn-ghost" onClick={() => skipUpdate(info.versionCode)}>
            稍后
          </button>
          <button className="btn" onClick={() => downloadUpdate(info)}>
            立即更新
          </button>
        </div>
      </div>
    </div>
  )
}
