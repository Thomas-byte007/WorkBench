import { useMemo, useState } from 'react'
import { useStore, setMark, blockSchool, changeDailySchool, useRecommendation } from '../store'
import { STATUS_META, type SchoolStatus } from '../types'
import { ENTRIES, type Entry } from '../data/schools'
import { pickForSchool, eligibleSchools } from '../utils/recommend'
import { IconSearch, IconChevronRightSm, IconBook, IconStar, IconStarFill, IconInfo, IconFlag, IconRefresh, IconCheck, IconCompare, IconThumbsDown, IconSliders, IconHistory, IconX, IconShield } from '../components/Icons'
import { BlockManagerSheet, RecPrefsSheet } from '../components/RecSheets'
import { showToast } from '../components/Toast'
import { formatTimeAgo } from '../utils/date'
import type { Nav } from '../App'

type Seg = 'rec' | 'library' | 'mine' | 'compare'

const TIMELINE = [
  { t: '大纲发布', d: '预计 6月下旬-7月', s: '各科考试大纲公布，注意专业课是否变动', month: 6 },
  { t: '招生简章发布', d: '预计 8月-9月', s: '关注目标院校的专业目录、名额、科目变动', month: 8 },
  { t: '网上预报名', d: '预计 9月下旬', s: '研招网 yz.chsi.com.cn 开放预报名', month: 9 },
  { t: '正式报名', d: '预计 10月', s: '逾期不补，务必确认报名成功并缴费', month: 10 },
  { t: '网上（现场）确认', d: '预计 10月底-11月初', s: '上传材料、确认个人报考信息', month: 11 },
  { t: '打印准考证', d: '预计 12月中旬', s: '研招网下载，建议多打几份', month: 12 },
  { t: '初试', d: '预计 12月下旬', s: '政治 / 英语 / 数学 / 408，稳住心态', month: 12 },
]

function TimelineCard() {
  const now = new Date().getMonth() + 1
  return (
    <div className="card sect" style={{ padding: '16px 16px 6px' }}>
      <div className="sect-title" style={{ marginBottom: 14 }}>
        <IconFlag size={16} /> 考研关键时间线
      </div>
      <div className="timeline">
        {TIMELINE.map((item) => {
          const done = now > item.month
          const near = !done && now >= item.month - 1
          return (
            <div key={item.t} className={`tl-item${done ? ' done' : ''}${near ? ' near' : ''}`}>
              <div className="tl-dot" />
              <div className="tl-body">
                <div className="t">{item.t}</div>
                <div className="d num">{item.d}</div>
                <div className="s">{item.s}</div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="src-foot" style={{ paddingBottom: 12 }}>具体日期以教育部及研招网当年公告为准。</div>
    </div>
  )
}

function StatMini({ v, k, dim }: { v: string; k: string; dim?: boolean }) {
  return (
    <div className="sc-stat">
      <div className={`v num${dim ? ' dim' : ''}`}>{v}</div>
      <div className="k">{k}</div>
    </div>
  )
}

function SchoolCard({ e, onClick, starred, status, onStar }: { e: Entry; onClick: () => void; starred: boolean; status?: SchoolStatus; onStar?: () => void }) {
  return (
    <button className="card school-card" style={{ width: '100%', textAlign: 'left', marginBottom: 10 }} onClick={onClick}>
      <div className="sc-top">
        <div style={{ minWidth: 0 }}>
          <div className="sc-name">
            {starred && <IconStarFill size={15} style={{ color: '#dc6803', flex: 'none' }} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.school}</span>
          </div>
          <div className="sc-prog">
            {e.college} · {e.program} · <b className="nw" style={{ color: 'var(--ink1)' }}>{e.type}</b>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
          {status && <span className="tag" style={{ color: '#fff', background: STATUS_META[status].color, fontSize: 10, padding: '3px 7px' }}>{STATUS_META[status].label}</span>}
          <span className="tag outline">{e.city}</span>
          {onStar && (
            <button
              aria-label={starred ? '取消星标' : '星标'}
              onClick={(ev) => {
                ev.stopPropagation()
                onStar()
              }}
              style={{ color: starred ? '#dc6803' : '#c3cbd8', display: 'flex', padding: 3 }}
            >
              {starred ? <IconStarFill size={17} /> : <IconStar size={17} style={{ opacity: 0.6 }} />}
            </button>
          )}
        </div>
      </div>
      <div className="sc-stats">
        <StatMini v={e.line != null ? String(e.line) : '官网'} k="26考研复试线" dim={e.line == null} />
        <StatMini v={e.avg != null ? String(e.avg) : '—'} k="录取均分" dim={e.avg == null} />
        <StatMini v={e.tuitionShort} k="学费" />
        <StatMini v={e.plan} k="录取" />
      </div>
    </button>
  )
}

export default function Schools({ nav }: { nav: Nav }) {
  const s = useStore()
  const { school, state: rec } = useRecommendation()
  const [seg, setSeg] = useState<Seg>('rec')
  const [q, setQ] = useState('')
  const [tier, setTier] = useState<'all' | '985' | '211'>('all')
  const [type, setType] = useState<'all' | '学硕' | '专硕'>('all')
  const [sortAsc, setSortAsc] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [cmp, setCmp] = useState<string[]>([])
  const [cmpQ, setCmpQ] = useState('')

  const poolCount = eligibleSchools(s.recPrefs, s.marks, rec.blocked).length
  const pick = school ? pickForSchool(school, s.recPrefs) : null
  const starred = pick ? !!s.marks[pick.entry.id]?.starred : false
  const history = [...rec.history].reverse().slice(0, 6)

  const list = useMemo(() => {
    let arr = ENTRIES.filter((e) => {
      if (q && !(e.school.includes(q) || e.program.includes(q) || e.city.includes(q) || e.college.includes(q))) return false
      if (tier !== 'all' && !e.tier.includes(tier) && !(tier === '211' && e.tier.includes('双一流'))) return false
      if (type !== 'all' && e.type !== type) return false
      return true
    })
    arr = [...arr].sort((a, b) => (sortAsc ? (a.line ?? 999) - (b.line ?? 999) : (b.line ?? -1) - (a.line ?? -1)))
    return arr
  }, [q, tier, type, sortAsc])

  const withStatus = ENTRIES.filter((e) => s.marks[e.id]?.status)
  const starredIds = Object.entries(s.marks).filter(([, m]) => m.starred).map(([id]) => id)
  const groups: { st: SchoolStatus; items: Entry[] }[] = (['shortlist', 'watch', 'backup', 'excluded'] as SchoolStatus[])
    .map((st) => ({ st, items: withStatus.filter((e) => s.marks[e.id]?.status === st) }))
    .filter((g) => g.items.length > 0)

  const toggleStar = (e: Entry) => {
    const cur = s.marks[e.id]?.starred
    setMark(e.id, { starred: !cur })
    showToast(cur ? '已取消收藏' : '已收藏，退出推荐池')
  }

  const cmpEntries = cmp.map((id) => ENTRIES.find((e) => e.id === id)!).filter(Boolean)
  const cmpCandidates = ENTRIES.filter((e) => !cmp.includes(e.id) && (cmpQ ? e.school.includes(cmpQ) || e.program.includes(cmpQ) : false)).slice(0, 8)

  const rows: [string, (e: Entry) => string][] = [
    ['层次', (e) => e.tier.join(' / ')],
    ['城市', (e) => e.city],
    ['学院', (e) => e.college],
    ['专业', (e) => `${e.program}（${e.code}）`],
    ['学位 / 学制', (e) => `${e.type} · ${e.duration}年`],
    ['初试科目', (e) => e.subjectTags.join(' · ')],
    ['复试线', (e) => (e.line != null ? String(e.line) : '见官网')],
    ['录取均分', (e) => (e.avg != null ? String(e.avg) : '—')],
    ['录取人数', (e) => e.plan],
    ['学费', (e) => e.tuitionShort ?? ''],
    ['初复占比', (e) => e.ratio ?? '以当年复试细则为准'],
  ]

  return (
    <div className="page">
      <div className="page-head">
        <div className="eyebrow">考研 · 择校情报</div>
        <h1>择校</h1>
        <div className="sub">每天认识一所匹配的学校，慢慢建立你的选校清单</div>
      </div>

      <div className="seg sect" style={{ marginBottom: 14 }}>
        <button className={seg === 'rec' ? 'on' : ''} onClick={() => setSeg('rec')}>推荐</button>
        <button className={seg === 'library' ? 'on' : ''} onClick={() => setSeg('library')}>院校库</button>
        <button className={seg === 'mine' ? 'on' : ''} onClick={() => setSeg('mine')}>收藏{starredIds.length > 0 ? ` · ${starredIds.length}` : ''}</button>
        <button className={seg === 'compare' ? 'on' : ''} onClick={() => setSeg('compare')}>对比{cmp.length > 0 ? ` · ${cmp.length}` : ''}</button>
      </div>

      {seg === 'rec' && (
        <>
          <div className="rec-toolbar">
            <button className="chip" onClick={() => setPrefsOpen(true)}>
              <IconSliders size={14} /> 推荐偏好
            </button>
            <button className="chip" onClick={() => setBlockOpen(true)}>
              <IconShield size={14} /> 屏蔽管理{rec.blocked.length > 0 ? ` · ${rec.blocked.length}` : ''}
            </button>
          </div>

          <div className="card daily-hero sect" style={{ marginBottom: 10 }}>
            <div className="kicker">
              <span className="t">
                <span className="tag blue">今日推荐</span>
                <span className="dim num">第 {rec.round + 1} 轮 · 累计展示 {rec.history.length} 所</span>
              </span>
              <button className="sect-act" onClick={changeDailySchool} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <IconRefresh size={13} /> 换一所
              </button>
            </div>
            {pick ? (
              <>
                <h2 onClick={() => nav.openSchool(pick.entry.id)}>{pick.school}</h2>
                <div className="prog">
                  {pick.entry.college} · {pick.entry.program}（{pick.entry.type}）
                </div>
                <div className="badges">
                  {pick.entry.tier.map((t) => (
                    <span key={t} className="tag blue">
                      {t}
                    </span>
                  ))}
                  <span className="tag outline">{pick.entry.city}</span>
                  {pick.flagged && <span className="tag amber">招生数据未核实</span>}
                  {pick.entry.line != null && pick.entry.line >= 360 && <span className="tag red">高分竞争区</span>}
                  {pick.entry.line != null && pick.entry.line < 300 && <span className="tag teal">相对友好</span>}
                </div>
                <div className="daily-stats">
                  <div className="d-stat">
                    <div className="v num">{pick.entry.line ?? '—'}</div>
                    <div className="k">26考研复试线</div>
                  </div>
                  <div className="d-stat">
                    <div className="v num">{pick.entry.avg ?? '—'}</div>
                    <div className="k">录取均分</div>
                  </div>
                  <div className="d-stat">
                    <div className="v">{pick.entry.type}</div>
                    <div className="k">{pick.entry.duration}年制</div>
                  </div>
                </div>
                <div className="daily-cta">
                  <span className="hint">初试科目：{pick.entry.subjectTags.join(' · ')}</span>
                  <button className="btn btn-soft btn-sm" onClick={() => nav.openSchool(pick.entry.id)}>
                    查看详情 <IconChevronRightSm />
                  </button>
                </div>
                <div className="rec-acts">
                  <button
                    className="mini-btn"
                    onClick={() => {
                      setMark(pick.entry.id, { starred: !starred })
                      showToast(starred ? '已取消收藏' : '已收藏，退出推荐池')
                    }}
                  >
                    {starred ? <IconStarFill size={14} /> : <IconStar size={14} />} {starred ? '已收藏' : '收藏'}
                  </button>
                  <button
                    className="mini-btn"
                    onClick={() => {
                      blockSchool(pick.school)
                      showToast('已屏蔽，可在屏蔽管理中恢复')
                    }}
                  >
                    <IconThumbsDown size={14} /> 不感兴趣
                  </button>
                </div>
              </>
            ) : (
              <div className="empty" style={{ padding: '22px 0 26px' }}>
                <div className="t1">推荐池为空</div>
                <div className="t2">放宽偏好、恢复被屏蔽的学校，或取消部分收藏</div>
              </div>
            )}
          </div>

          <div className="card sect" style={{ padding: '12px 16px', marginBottom: 10 }}>
            <div className="t-stat" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600 }}>
              <IconCheck size={15} style={{ color: 'var(--teal)' }} /> 已了解 {Object.values(s.marks).filter((m) => m.viewedAt).length} / {ENTRIES.length} 个项目
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ink3)', marginTop: 4 }}>推荐池 {poolCount} 所 · 已展示 {rec.history.length} 次 · 收藏和「排除」的学校不再推荐</div>
          </div>

          {history.length > 0 && (
            <div className="card sect" style={{ padding: '12px 4px' }}>
              <div className="sect-head" style={{ padding: '0 12px 6px' }}>
                <div className="sect-title">
                  <IconHistory size={15} className="tint" /> 推荐历史
                </div>
              </div>
              {history.map((h) => {
                const e = ENTRIES.find((x) => x.school === h.school)
                if (!e) return null
                return (
                  <button key={h.school + h.at} className="hist-item" onClick={() => nav.openSchool(e.id)}>
                    <span className="hi-name">{h.school}</span>
                    <span className="hi-meta">{e.program}</span>
                    <span className="hi-time num">{formatTimeAgo(h.at)}</span>
                  </button>
                )
              })}
            </div>
          )}

          <TimelineCard />

          <div className="src-foot sect" style={{ padding: '0 6px' }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginTop: 4 }}>
              <IconInfo size={14} style={{ flex: 'none', marginTop: 2 }} />
              <span>录取数据主要来自各校 2026 年复试录取公示（26考研为最近一个完整周期）。分数线每年浮动，报录情况以研招网和院校研究生院当年公布为准。</span>
            </div>
          </div>
        </>
      )}

      {seg === 'library' && (
        <>
          <div className="search-wrap">
            <span className="s-icon"><IconSearch size={17} /></span>
            <input className="input" placeholder="搜学校 / 专业 / 城市" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="chip-row" style={{ marginBottom: 8 }}>
            {(['all', '985', '211'] as const).map((t) => (
              <button key={t} className={`chip${tier === t ? ' on' : ''}`} onClick={() => setTier(t)}>
                {t === 'all' ? '全部层次' : t === '985' ? '985' : '211/双一流'}
              </button>
            ))}
          </div>
          <div className="chip-row" style={{ marginBottom: 12 }}>
            {(['all', '学硕', '专硕'] as const).map((t) => (
              <button key={t} className={`chip${type === t ? ' on' : ''}`} onClick={() => setType(t)}>
                {t === 'all' ? '学硕+专硕' : t}
              </button>
            ))}
            <button className={`chip${sortAsc ? ' on' : ''}`} onClick={() => setSortAsc(!sortAsc)}>
              分数线 {sortAsc ? '从低到高' : '从高到低'}
            </button>
          </div>
          {list.length === 0 ? (
            <div className="card">
              <div className="empty">
                <div className="glyph"><IconSearch size={22} /></div>
                <div className="t1">没有匹配的院校</div>
                <div className="t2">换个关键词试试</div>
              </div>
            </div>
          ) : (
            list.map((e) => (
              <SchoolCard key={e.id} e={e} starred={!!s.marks[e.id]?.starred} status={s.marks[e.id]?.status} onStar={() => toggleStar(e)} onClick={() => nav.openSchool(e.id)} />
            ))
          )}
        </>
      )}

      {seg === 'mine' && (
        <>
          {starredIds.length > 0 && (
            <div className="sect">
              <div className="sect-head"><div className="sect-title"><IconStarFill size={15} style={{ color: '#dc6803' }} /> 收藏</div></div>
              {ENTRIES.filter((e) => starredIds.includes(e.id)).map((e) => (
                <SchoolCard key={e.id} e={e} starred status={s.marks[e.id]?.status} onClick={() => nav.openSchool(e.id)} />
              ))}
            </div>
          )}
          {groups.map((g) => (
            <div className="sect" key={g.st}>
              <div className="sect-head">
                <div className="sect-title">
                  {STATUS_META[g.st].label} <span className="cnt num">{g.items.length}</span>
                </div>
              </div>
              {g.items.map((e) => (
                <SchoolCard key={e.id} e={e} starred={!!s.marks[e.id]?.starred} status={g.st} onClick={() => nav.openSchool(e.id)} />
              ))}
            </div>
          ))}
          {starredIds.length === 0 && groups.length === 0 && (
            <div className="card">
              <div className="empty">
                <div className="glyph"><IconBook size={22} /></div>
                <div className="t1">清单还是空的</div>
                <div className="t2">在院校详情页或推荐卡片点收藏，就会出现在这里</div>
              </div>
            </div>
          )}
        </>
      )}

      {seg === 'compare' && (
        <>
          <div className="search-wrap">
            <span className="s-icon"><IconSearch size={17} /></span>
            <input className="input" placeholder="搜索学校或专业加入对比（最多 4 个）" value={cmpQ} onChange={(e) => setCmpQ(e.target.value)} />
          </div>
          {cmpCandidates.length > 0 && (
            <div className="card" style={{ marginBottom: 12 }}>
              {cmpCandidates.map((e) => (
                <button
                  key={e.id}
                  className="hist-item"
                  onClick={() => {
                    if (cmp.length >= 4) return showToast('最多对比 4 个项目')
                    setCmp([...cmp, e.id])
                    setCmpQ('')
                  }}
                >
                  <span className="hi-name">
                    {e.school} <span className="dim">{e.program}</span>
                  </span>
                  <span className="hi-meta">{e.type}</span>
                  <IconChevronRightSm />
                </button>
              ))}
            </div>
          )}
          {cmpEntries.length === 0 ? (
            <div className="card">
              <div className="empty">
                <div className="glyph"><IconCompare size={22} /></div>
                <div className="t1">还没有选择对比项目</div>
                <div className="t2">搜索并加入 2–4 个招生项目，横向比较分数线、科目与学费</div>
              </div>
            </div>
          ) : (
            <div className="cmp-wrap card">
              <div className="cmp-scroll">
                <table className="cmp-table">
                  <thead>
                    <tr>
                      <th className="cmp-k" />
                      {cmpEntries.map((e) => (
                        <th key={e.id}>
                          <div className="cmp-school">{e.school}</div>
                          <div className="cmp-prog">{e.program}</div>
                          <button className="cmp-x" onClick={() => setCmp(cmp.filter((x) => x !== e.id))} aria-label="移除">
                            <IconX size={13} />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(([k, f]) => (
                      <tr key={k}>
                        <td className="cmp-k">{k}</td>
                        {cmpEntries.map((e) => (
                          <td key={e.id} className={/线|均分/.test(k) ? 'num hl' : ''}>
                            {f(e)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="src-foot" style={{ marginTop: 10 }}>同一学校存在多个学院 / 专业时，请在院校库中分别加入对比。</div>
            </div>
          )}
        </>
      )}

      <div style={{ height: 24 }} />
      <RecPrefsSheet open={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <BlockManagerSheet open={blockOpen} onClose={() => setBlockOpen(false)} />
    </div>
  )
}
