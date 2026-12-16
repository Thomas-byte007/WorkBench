import { useEffect, useState } from 'react'
import type { NewsItem } from '../news/ingest'
import { getArticle } from '../news/article'
import { zhOf } from '../utils/deepseek'
import { formatTimeAgo } from '../utils/date'
import { IconBookmark, IconBookmarkFill, IconChevronLeft, IconExternal, IconLink } from './Icons'
import { EmptyState, Skel } from './ui'

/** 资讯阅读页：来源 / 发布时间 / 摘要或全文 / 原文链接 / 收藏 */
export default function NewsReader({
  item,
  starred,
  onBack,
  onToggleStar,
}: {
  item: NewsItem
  starred: boolean
  onBack: () => void
  onToggleStar: () => void
}) {
  const [paras, setParas] = useState<string[] | null>(item.summary ? item.summary.split(/\n+/).filter(Boolean) : null)
  const [failed, setFailed] = useState(false)
  const zh = zhOf(item)

  useEffect(() => {
    let alive = true
    if (paras && !item.url.includes('qbitai.com') && !item.url.includes('yz.chsi.com.cn')) return
    getArticle(item)
      .then((p) => {
        if (alive && p.length > 0) setParas(p)
      })
      .catch(() => {
        if (alive && !paras) setFailed(true)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id])

  useEffect(() => {
    const handler = (ev: Event) => {
      ev.preventDefault()
      onBack()
    }
    window.addEventListener('app-back', handler)
    return () => window.removeEventListener('app-back', handler)
  }, [onBack])

  return (
    <div className="detail-overlay" style={{ zIndex: 46 }}>
      <div className="page detail-wrap">
        <div className="detail-topbar">
          <button className="back" onClick={onBack} aria-label="返回">
            <IconChevronLeft size={20} />
          </button>
          <div className="acts">
            <button className={`icon-btn${starred ? ' star on' : ''}`} onClick={onToggleStar} aria-label="收藏">
              {starred ? <IconBookmarkFill size={17} /> : <IconBookmark size={17} />}
            </button>
            <a className="icon-btn" href={item.url} target="_blank" rel="noreferrer" aria-label="查看原文">
              <IconExternal size={17} />
            </a>
          </div>
        </div>

        <div className="detail-hero">
          <h2 className="reader-title">{zh.title}</h2>
          {zh.title !== item.title && <div className="reader-orig">{item.title}</div>}
          <div className="reader-meta">
            <span className="tag outline">{item.source}</span>
            <span className="reader-time">{item.publishedAt ? formatTimeAgo(item.publishedAt) : '发布时间未标注'}</span>
            {item.dupCount > 1 && <span className="reader-time">{item.dupCount} 家媒体报道</span>}
          </div>
        </div>

        {paras ? (
          <div className="card reader-body">
            {paras.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        ) : failed ? (
          <EmptyState icon={<IconLink size={22} />} title="暂时无法展示正文" desc="点击下方「查看原文」在浏览器中阅读" />
        ) : (
          <div className="card reader-body">
            {[92, 100, 96, 60, 100, 88].map((w, i) => (
              <Skel key={i} w={`${w}%`} h={13} style={{ display: 'block', margin: '6px 0' }} />
            ))}
          </div>
        )}

        <a className="src-link sect" href={item.url} target="_blank" rel="noreferrer">
          <IconLink size={16} /> 查看原文
        </a>
        <div className="src-foot sect" style={{ marginTop: 10 }}>
          正文由本机直连来源页面获取，仅在本机展示；完整内容以原文为准。
        </div>
      </div>
    </div>
  )
}
