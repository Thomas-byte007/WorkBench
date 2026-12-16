import { useEffect, useMemo, useState } from 'react'
import {
  useStore,
  updateSettings,
  resetAll,
  exportBackup,
  importBackup,
  setHomeModules,
  DEFAULT_HOME_MODULES,
} from '../store'
import { HOME_MODULES, type BriefMode, type Theme } from '../types'
import { daysLeft } from '../utils/date'
import { isNative, scheduleDailyPush, requestNotifPermission } from '../utils/notify'
import { clearAiCache, getApiKey, setApiKey, testConnection, type AiSettings } from '../utils/deepseek'
import { checkUpdate, getRunningVersion, promptIfAvailable } from '../utils/update'
import { clearNewsCache, useNewsState } from '../news/store'
import { ENTRIES } from '../data/schools'
import { showToast } from '../components/Toast'
import { Sheet } from '../components/Sheet'
import { Switch, SettingRow, SectionTitle } from '../components/ui'
import { RecPrefsSheet, BlockManagerSheet } from '../components/RecSheets'
import { IconTarget, IconBell, IconInfo, IconTrash, IconLayout, IconNewspaper, IconSliders, IconKey, IconMoon, IconDatabase, IconCopy, IconShield, IconStar, IconArrowUp, IconArrowDown, IconCalendar, IconBookmark, IconRefresh } from '../components/Icons'
import type { Nav } from '../App'

const VERSION = 'v2.0.5'

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg sm">
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export default function Profile({ nav }: { nav: Nav }) {
  const s = useStore()
  const news = useNewsState()
  const [confirmReset, setConfirmReset] = useState(false)
  const [modulesOpen, setModulesOpen] = useState(false)
  const [wordsOpen, setWordsOpen] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [starsOpen, setStarsOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoreText, setRestoreText] = useState('')
  const [word, setWord] = useState('')
  const [keyInput, setKeyInput] = useState('')
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [testing, setTesting] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const [verName, setVerName] = useState('')
  useEffect(() => {
    void getRunningVersion().then((v) => setVerName(`v${v.name}`))
  }, [])

  useEffect(() => {
    void getApiKey().then((k) => setHasKey(k.length > 0))
  }, [])
  const ai: AiSettings = s.settings.ai

  const onPushToggle = async () => {
    const next = !s.settings.pushEnabled
    updateSettings({ pushEnabled: next })
    if (isNative()) {
      if (next) {
        const ok = await requestNotifPermission()
        if (!ok) {
          showToast('通知权限未开启，请在系统设置中允许')
          updateSettings({ pushEnabled: false })
          return
        }
      }
      await scheduleDailyPush(next, s.settings.pushTime)
      showToast(next ? `每天 ${s.settings.pushTime} 推送院校卡片` : '已关闭每日推送')
    } else {
      showToast(next ? '网页版暂不支持推送，安卓 App 内生效' : '已关闭')
    }
  }
  const onPushTime = async (v: string) => {
    updateSettings({ pushTime: v })
    if (isNative() && s.settings.pushEnabled) await scheduleDailyPush(true, v)
  }

  const saveKey = async () => {
    const v = keyInput.trim()
    await setApiKey(v)
    setHasKey(v.length > 0)
    setKeyInput('')
    showToast(v ? 'API Key 已加密保存到本机安全存储' : '已清除 API Key')
    if (!v) updateSettings({ ai: { ...ai, enabled: false } })
  }

  const onTest = async () => {
    if (!keyInput.trim() && !hasKey) return showToast('请先填写 API Key')
    setTesting(true)
    const r = await testConnection(ai, keyInput.trim() || undefined)
    setTesting(false)
    showToast(r.message)
  }

  const cacheKB = useMemo(() => Math.round(JSON.stringify({ items: news.items, sources: news.sources }).length / 1024), [news.items, news.sources])
  const starredNews = news.items.filter((it) => s.newsStar.includes(it.id))
  const starredSchools = ENTRIES.filter((e) => s.marks[e.id]?.starred).length

  const moveModule = (id: string, dir: -1 | 1) => {
    const list = [...s.homeModules]
    const i = list.indexOf(id as any)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    setHomeModules(list)
  }
  const toggleModule = (id: string, on: boolean) => {
    if (on) {
      // 恢复时按默认顺序插回
      const defaults = DEFAULT_HOME_MODULES.filter((m) => m === id || !s.homeModules.includes(m))
      setHomeModules(defaults)
    } else setHomeModules(s.homeModules.filter((m) => m !== id))
  }

  const copyBackup = async () => {
    const json = exportBackup()
    try {
      await navigator.clipboard.writeText(json)
      showToast('备份已复制到剪贴板')
    } catch {
      showToast('复制失败，请改用「下载备份文件」')
    }
  }
  const downloadBackup = () => {
    const blob = new Blob([exportBackup()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `workbench-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const doRestore = () => {
    if (importBackup(restoreText)) {
      setRestoreOpen(false)
      setRestoreText('')
      showToast('数据已恢复')
    } else showToast('备份文件无法识别，请粘贴完整的 JSON')
  }

  const onReset = () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    resetAll()
    clearNewsCache()
    clearAiCache()
    setConfirmReset(false)
    showToast('已恢复初始状态')
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="eyebrow">我的</div>
        <h1>设置</h1>
      </div>

      <SectionTitle>备考与提醒</SectionTitle>
      <div className="card">
        <SettingRow
          icon={<IconTarget size={18} />}
          tint="var(--tint)"
          title="考研初试日期"
          sub={`还剩 ${Math.max(0, daysLeft(s.settings.examDate))} 天 · 以官方公布为准`}
          right={<input className="set-input num" type="date" value={s.settings.examDate} onChange={(e) => updateSettings({ examDate: e.target.value })} />}
        />
        <SettingRow icon={<IconBell size={18} />} tint="var(--teal-tint)" title="每日院校推送" sub={isNative() ? '每天在设定时间推送今日院校卡片' : '安装安卓 App 后生效'} right={<Switch on={s.settings.pushEnabled} onChange={onPushToggle} />} />
        {s.settings.pushEnabled && (
          <SettingRow icon={<IconBell size={18} />} tint="var(--amber-tint)" title="推送时间" right={<input className="set-input num" type="time" value={s.settings.pushTime} onChange={(e) => onPushTime(e.target.value)} />} />
        )}
        <SettingRow icon={<IconCalendar size={18} />} tint="var(--violet-tint)" title="日程与事件提醒" sub="为单个事件设置提前提醒" onClick={nav.openSchedule} right={<span className="chev">›</span>} />
      </div>

      <SectionTitle>工作台与阅读</SectionTitle>
      <div className="card">
        <SettingRow icon={<IconLayout size={18} />} tint="var(--tint)" title="首页模块管理" sub="调整模块顺序，或隐藏暂时不用的模块" onClick={() => setModulesOpen(true)} right={<span className="chev">›</span>} />
        <div className="set-row">
          <span className="set-ic" style={{ background: 'var(--teal-tint)', color: 'var(--teal)' }}>
            <IconNewspaper size={18} />
          </span>
          <div className="set-main">
            <div className="set-t">简报默认模式</div>
            <div className="set-s">速览：只看标题；标准：带摘要</div>
          </div>
        </div>
        <div className="set-pad">
          <Seg<BriefMode>
            value={s.settings.briefMode}
            options={[
              ['brief', '速览'],
              ['standard', '标准'],
            ]}
            onChange={(v) => updateSettings({ briefMode: v })}
          />
        </div>
        <div className="set-row">
          <span className="set-ic" style={{ background: 'var(--amber-tint)', color: 'var(--amber)' }}>
            <IconNewspaper size={18} />
          </span>
          <div className="set-main">
            <div className="set-t">首页简报条数</div>
          </div>
          <div className="set-ctl">
            <div className="seg sm">
              {[3, 4, 5].map((n) => (
                <button key={n} className={s.settings.homeNewsCount === n ? 'on' : ''} onClick={() => updateSettings({ homeNewsCount: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <SettingRow icon={<IconNewspaper size={18} />} tint="var(--red-tint)" title="屏蔽关键词" sub={s.settings.blockedWords.length ? `已屏蔽 ${s.settings.blockedWords.length} 个词` : '标题含关键词的资讯不展示'} onClick={() => setWordsOpen(true)} right={<span className="chev">›</span>} />
        <SettingRow icon={<IconMoon size={18} />} tint="var(--violet-tint)" title="深色模式" sub="跟随系统或手动选择" right={<Seg<Theme> value={s.settings.theme} options={[['system', '自动'], ['light', '浅色'], ['dark', '深色']]} onChange={(v) => updateSettings({ theme: v })} />} />
      </div>

      <SectionTitle>院校推荐</SectionTitle>
      <div className="card">
        <SettingRow icon={<IconSliders size={18} />} tint="var(--tint)" title="推荐偏好" sub="院校层次、城市、初试科目、学位类型" onClick={() => setPrefsOpen(true)} right={<span className="chev">›</span>} />
        <SettingRow icon={<IconShield size={18} />} tint="var(--amber-tint)" title="屏蔽管理" sub={s.rec.blocked.length ? `已屏蔽 ${s.rec.blocked.length} 所学校` : '被标记「不感兴趣」的学校'} onClick={() => setBlockOpen(true)} right={<span className="chev">›</span>} />
        <SettingRow icon={<IconStar size={18} />} tint="var(--teal-tint)" title="我的收藏" sub={`${starredSchools} 个招生项目 · 资讯收藏在下方`} onClick={() => nav.go('schools')} right={<span className="chev">›</span>} />
      </div>

      <SectionTitle>AI 摘要（可选）</SectionTitle>
      <div className="card">
        <SettingRow
          icon={<IconKey size={18} />}
          tint="var(--tint)"
          title="DeepSeek 摘要与翻译"
          sub={ai.enabled ? `已开启 · ${ai.model}` : hasKey ? '已保存 Key，开关开启后生效' : '填入你自己的 API Key 后可用'}
          onClick={() => setAiOpen(!aiOpen)}
          right={<Switch on={ai.enabled} onChange={(v) => updateSettings({ ai: { ...ai, enabled: v } })} />}
        />
        {aiOpen && (
          <div className="ai-form">
            <div className="src-foot" style={{ marginBottom: 10 }}>Key 加密保存在本机安全存储，不会进入备份文件。摘要每天最多自动生成一次；失败或手动重新生成才会再次调用。</div>
            <label className="field-label">API Key {hasKey ? <span className="tag teal">已保存</span> : <span className="tag outline">未配置</span>}</label>
            <div className="row-input">
              <input className="input" type="password" autoComplete="off" placeholder="sk-…" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
              <button className="btn btn-soft btn-sm" onClick={() => void saveKey()} disabled={!keyInput.trim()}>
                保存
              </button>
            </div>
            {hasKey && !keyInput && (
              <button
                className="link-btn"
                onClick={() => {
                  setKeyInput('')
                  void setApiKey('').then(() => {
                    setHasKey(false)
                    updateSettings({ ai: { ...ai, enabled: false } })
                    showToast('已清除 API Key')
                  })
                }}
              >
                清除已保存的 Key
              </button>
            )}
            <label className="field-label">接口地址</label>
            <input className="input" value={ai.baseUrl} onChange={(e) => updateSettings({ ai: { ...ai, baseUrl: e.target.value } })} placeholder="https://api.deepseek.com" />
            <label className="field-label">模型</label>
            <input className="input" value={ai.model} onChange={(e) => updateSettings({ ai: { ...ai, model: e.target.value } })} placeholder="deepseek-chat" />
            <div className="row-input" style={{ marginTop: 14 }}>
              <button className="btn btn-soft btn-sm" onClick={() => void onTest()} disabled={testing}>
                {testing ? '连接中…' : '测试连接'}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  clearAiCache()
                  showToast('已清除已生成的摘要缓存')
                }}
              >
                清除摘要缓存
              </button>
            </div>
            <div className="src-foot" style={{ marginTop: 10 }}>只有打开开关才会发起请求；未配置时所有资讯照常可读。使用自己的 Key 会产生 DeepSeek 账户费用。</div>
          </div>
        )}
      </div>

      <SectionTitle>收藏管理</SectionTitle>
      <div className="card">
        <SettingRow icon={<IconBookmark size={18} />} tint="var(--amber-tint)" title="资讯收藏" sub={starredNews.length ? `${starredNews.length} 条` : '在阅读页点书签收藏'} onClick={() => setStarsOpen(true)} right={<span className="chev">›</span>} />
      </div>

      <SectionTitle>数据</SectionTitle>
      <div className="card">
        <SettingRow icon={<IconCopy size={18} />} tint="var(--tint)" title="数据备份与恢复" sub="日程、待办、院校标注、推荐进度、设置" onClick={() => setBackupOpen(true)} right={<span className="chev">›</span>} />
        <SettingRow
          icon={<IconDatabase size={18} />}
          tint="var(--teal-tint)"
          title="清理新闻缓存"
          sub={`${cacheKB} KB · 已收藏与已读记录不受影响`}
          onClick={() => {
            clearNewsCache()
            showToast('新闻缓存已清理，下拉刷新可重新获取')
          }}
          right={<span className="chev">›</span>}
        />
        <SettingRow
          icon={<IconTrash size={18} />}
          tint="var(--red-tint)"
          title={<span style={{ color: confirmReset ? 'var(--red)' : undefined }}>{confirmReset ? '再次点击确认清空' : '重置所有数据'}</span>}
          sub={confirmReset ? '日程、待办、标注、推荐进度将被清空，不可恢复' : '清空本机的全部个人数据'}
          onClick={onReset}
          right={<button className={`btn btn-sm ${confirmReset ? 'btn-danger-ghost' : 'btn-ghost'}`}>{confirmReset ? '确认' : '重置'}</button>}
        />
      </div>

      <SectionTitle>关于</SectionTitle>
      <div className="card">
        <SettingRow
          icon={<IconRefresh size={18} />}
          tint="var(--teal-tint)"
          title="检查更新"
          sub={checking ? '正在检查…' : `当前 ${verName}`}
          onClick={() => {
            if (checking) return
            setChecking(true)
            void checkUpdate(true).then((r) => {
              setChecking(false)
              const msg = promptIfAvailable(r)
              if (msg) showToast(msg)
            })
          }}
          right={<span className="chev">›</span>}
        />
      </div>
      <div className="card" style={{ padding: '15px 16px', marginTop: 12 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <IconInfo size={16} style={{ color: 'var(--ink3)', flex: 'none', marginTop: 2 }} />
          <div style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.7 }}>
            个人工作台 {VERSION} · 院校数据整理于 2026-10
            <br />
            院校录取数据来自各校 2026 年复试录取公示（2025 年 12 月初试的考研周期）及研招网公开信息。分数线、学费、招生人数每年都会变化，<b>报考决策请以教育部、研招网及目标院校研究生院当年正式公布为准</b>。标注「未核实」的科目与缺失的分数线表示暂无可靠公开数据，App 不会替你补全。
            <br />
            新闻与 AI 资讯由本机直连各公开数据源抓取，按原始发布时间筛选，缓存 7 天；不经过任何自有服务器。
            <br />
            日程、待办、院校标注、推荐进度全部保存在本机；API Key 加密保存在系统安全存储。
          </div>
        </div>
      </div>
      <div style={{ height: 24 }} />

      <Sheet open={modulesOpen} onClose={() => setModulesOpen(false)} title="首页模块管理">
        <div className="src-foot" style={{ marginTop: -4, marginBottom: 10 }}>上下调整顺序；关闭的模块不再出现在工作台。</div>
        <div className="card">
          {HOME_MODULES.map((m) => {
            const on = s.homeModules.includes(m.id)
            const idx = s.homeModules.indexOf(m.id)
            return (
              <div key={m.id} className="set-row">
                <span className="set-ic" style={{ background: on ? 'var(--tint)' : 'var(--bg2)', color: 'var(--primary)' }}>
                  <IconLayout size={16} />
                </span>
                <div className="set-main">
                  <div className="set-t">{m.label}</div>
                </div>
                <div className="set-ctl mod-ctl">
                  {on && (
                    <>
                      <button className="icon-btn sm" disabled={idx <= 0} onClick={() => moveModule(m.id, -1)} aria-label="上移">
                        <IconArrowUp size={15} />
                      </button>
                      <button className="icon-btn sm" disabled={idx >= s.homeModules.length - 1} onClick={() => moveModule(m.id, 1)} aria-label="下移">
                        <IconArrowDown size={15} />
                      </button>
                    </>
                  )}
                  <Switch on={on} onChange={(v) => toggleModule(m.id, v)} />
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ height: 8 }} />
      </Sheet>

      <Sheet open={wordsOpen} onClose={() => setWordsOpen(false)} title="屏蔽关键词">
        <div className="row-input" style={{ marginBottom: 12 }}>
          <input className="input" placeholder="输入关键词，回车添加" value={word} maxLength={12} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (s.settings.blockedWords.includes(word.trim()) ? showToast('已存在') : (updateSettings({ blockedWords: [...s.settings.blockedWords, word.trim()] }), setWord('')))} />
          <button className="btn btn-soft btn-sm" onClick={() => word.trim() && (updateSettings({ blockedWords: [...s.settings.blockedWords, word.trim()] }), setWord(''))}>
            添加
          </button>
        </div>
        {s.settings.blockedWords.length === 0 ? (
          <div className="empty" style={{ padding: '12px 0 20px' }}>
            <div className="t2">标题含关键词的资讯将不再展示</div>
          </div>
        ) : (
          <div className="chip-wrap">
            {s.settings.blockedWords.map((w) => (
              <button key={w} className="chip on" onClick={() => updateSettings({ blockedWords: s.settings.blockedWords.filter((x) => x !== w) })}>
                {w} ✕
              </button>
            ))}
          </div>
        )}
        <div style={{ height: 8 }} />
      </Sheet>

      <Sheet open={backupOpen} onClose={() => setBackupOpen(false)} title="备份与恢复">
        <div className="src-foot" style={{ marginTop: -4, marginBottom: 12 }}>备份包含日程、待办、院校标注、推荐进度、资讯收藏与设置；不包含 API Key 和新闻缓存。</div>
        <button className="btn btn-soft" style={{ width: '100%' }} onClick={() => void copyBackup()}>
          <IconCopy size={16} /> 复制备份到剪贴板
        </button>
        <button className="btn btn-ghost" style={{ width: '100%', marginTop: 8 }} onClick={downloadBackup}>
          下载备份文件
        </button>
        <button className="btn btn-ghost" style={{ width: '100%', marginTop: 8 }} onClick={() => { setBackupOpen(false); setRestoreOpen(true) }}>
          从备份恢复…
        </button>
        <div style={{ height: 8 }} />
      </Sheet>

      <Sheet open={restoreOpen} onClose={() => setRestoreOpen(false)} title="恢复数据">
        <div className="src-foot" style={{ marginTop: -4, marginBottom: 10 }}>粘贴完整的备份 JSON，恢复后会覆盖当前数据。</div>
        <textarea className="input" rows={7} placeholder='{"app":"workbench",…}' value={restoreText} onChange={(e) => setRestoreText(e.target.value)} />
        <button className="btn btn-soft" style={{ width: '100%', marginTop: 10 }} disabled={!restoreText.trim()} onClick={doRestore}>
          恢复
        </button>
        <div style={{ height: 8 }} />
      </Sheet>

      <Sheet open={starsOpen} onClose={() => setStarsOpen(false)} title="资讯收藏">
        {starredNews.length === 0 ? (
          <div className="empty" style={{ padding: '12px 0 20px' }}>
            <div className="t2">在阅读页点书签即可收藏资讯</div>
          </div>
        ) : (
          <div className="card">
            {starredNews.map((it) => (
              <a key={it.id} className="hist-item" href={it.url} target="_blank" rel="noreferrer">
                <span className="hi-name" style={{ whiteSpace: 'normal' }}>
                  {it.title}
                </span>
                <span className="hi-time num">{it.source}</span>
              </a>
            ))}
          </div>
        )}
        <div style={{ height: 8 }} />
      </Sheet>

      <RecPrefsSheet open={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <BlockManagerSheet open={blockOpen} onClose={() => setBlockOpen(false)} />
    </div>
  )
}
