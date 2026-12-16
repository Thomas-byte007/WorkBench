import { Sheet } from './Sheet'
import { Switch } from './ui'
import { IconThumbsDown } from './Icons'
import { ENTRIES } from '../data/schools'
import { ALL_CITIES, EXTRA_SCHOOLS, eligibleSchools } from '../utils/recommend'
import { setRecPrefs, unblockSchool, useStore } from '../store'
import { showToast } from './Toast'

export function RecPrefsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore()
  const p = s.recPrefs
  const set = (patch: Partial<typeof p>) => setRecPrefs(patch)
  const pool = eligibleSchools(p, s.marks, s.rec.blocked).length

  return (
    <Sheet open={open} onClose={onClose} title="推荐偏好">
      <div className="src-foot" style={{ marginTop: -4, marginBottom: 4 }}>
        偏好只影响推荐结果，院校库仍可搜索全部 {ENTRIES.length} 个项目。当前推荐池 {pool} 所。
      </div>

      <div className="field-label">院校层次</div>
      <div className="card">
        <div className="set-row">
          <div className="set-main">
            <div className="set-t">985 院校</div>
            <div className="set-s">只保留具有现实报考可能的计算机相关项目</div>
          </div>
          <Switch on={p.allow985} onChange={(v) => set({ allow985: v })} />
        </div>
        <div className="set-row">
          <div className="set-main">
            <div className="set-t">211 院校</div>
            <div className="set-s">中档及以上 211</div>
          </div>
          <Switch on={p.allow211} onChange={(v) => set({ allow211: v })} />
        </div>
        <div className="set-row">
          <div className="set-main">
            <div className="set-t">非 985 / 211</div>
            <div className="set-s">仅包含：{EXTRA_SCHOOLS.join('、')}</div>
          </div>
        </div>
      </div>

      <div className="field-label">城市{p.cities.length > 0 ? `（已选 ${p.cities.length}）` : '（不限）'}</div>
      <div className="chip-wrap">
        <button className={`chip${p.cities.length === 0 ? ' on' : ''}`} onClick={() => set({ cities: [] })}>
          不限
        </button>
        {ALL_CITIES.map((c) => (
          <button
            key={c}
            className={`chip${p.cities.includes(c) ? ' on' : ''}`}
            onClick={() => set({ cities: p.cities.includes(c) ? p.cities.filter((x) => x !== c) : [...p.cities, c] })}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="field-label">初试科目</div>
      <div className="chip-wrap">
        {([
          ['any', '不限'],
          ['11408', '数一英一 408'],
          ['408', '含 408'],
        ] as const).map(([v, l]) => (
          <button key={v} className={`chip${p.subjects === v ? ' on' : ''}`} onClick={() => set({ subjects: v })}>
            {l}
          </button>
        ))}
      </div>

      <div className="field-label">学位类型</div>
      <div className="chip-wrap">
        {([
          ['all', '学硕 + 专硕'],
          ['学硕', '仅学硕'],
          ['专硕', '仅专硕'],
        ] as const).map(([v, l]) => (
          <button key={v} className={`chip${p.degree === v ? ' on' : ''}`} onClick={() => set({ degree: v })}>
            {l}
          </button>
        ))}
      </div>
      <div style={{ height: 8 }} />
    </Sheet>
  )
}

export function BlockManagerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore()
  const blocked = s.rec.blocked
  return (
    <Sheet open={open} onClose={onClose} title="屏蔽管理">
      <div className="src-foot" style={{ marginTop: -4, marginBottom: 10 }}>
        已屏蔽的学校不再出现在推荐中，但仍可在院校库中搜索。恢复后重新进入推荐池。
      </div>
      {blocked.length === 0 ? (
        <div className="empty" style={{ padding: '18px 0 26px' }}>
          <div className="t1">还没有屏蔽任何学校</div>
          <div className="t2">在推荐卡片点「不感兴趣」即可屏蔽</div>
        </div>
      ) : (
        <div className="card">
          {blocked.map((b) => {
            const e = ENTRIES.find((x) => x.school === b)
            return (
              <div key={b} className="block-row">
                <span className="set-ic" style={{ background: 'var(--tint)', color: 'var(--primary)' }}>
                  <IconThumbsDown size={16} />
                </span>
                <div className="set-main">
                  <div className="set-t">{b}</div>
                  <div className="set-s">{e ? `${e.city} · ${e.tier.join(' / ')}` : ''}</div>
                </div>
                <button
                  className="btn btn-soft btn-sm"
                  onClick={() => {
                    unblockSchool(b)
                    showToast(`已恢复「${b}」到推荐池`)
                  }}
                >
                  恢复
                </button>
              </div>
            )
          })}
        </div>
      )}
      <div style={{ height: 8 }} />
    </Sheet>
  )
}
