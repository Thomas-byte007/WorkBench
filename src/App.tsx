import { useEffect, useRef, useState, type ComponentType } from 'react'
import type { PluginListenerHandle } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import Home from './views/Home'
import Schedule from './views/Schedule'
import Schools from './views/Schools'
import Profile from './views/Profile'
import SchoolDetail from './views/SchoolDetail'
import Brief from './views/Brief'
import AiFeed from './views/AiFeed'
import { ToastHost } from './components/Toast'
import { IconBot, IconCap, IconHome, IconNewspaper, IconUser } from './components/Icons'
import { useStore } from './store'
import { refreshNews } from './news/store'

type Tab = 'home' | 'brief' | 'ai' | 'schools' | 'profile'

const TABS: { key: Tab; label: string; icon: ComponentType<{ size?: number }> }[] = [
  { key: 'home', label: '工作台', icon: IconHome },
  { key: 'brief', label: '简报', icon: IconNewspaper },
  { key: 'ai', label: 'AI前沿', icon: IconBot },
  { key: 'schools', label: '择校', icon: IconCap },
  { key: 'profile', label: '我的', icon: IconUser },
]

export interface Nav {
  openSchool: (id: string) => void
  openSchedule: () => void
  go: (tab: Tab) => void
}

/** 开发/截图用：?tab=brief 指定初始页，?theme=dark 临时覆盖主题 */
const TAB_KEYS: readonly string[] = TABS.map((t) => t.key)
const params = new URLSearchParams(location.search)
const initialTab = TAB_KEYS.includes(params.get('tab') || '') ? (params.get('tab') as Tab) : 'home'
const themeOverride = params.get('theme')
// 开发/截图用：?w=390 在桌面浏览器里模拟手机宽度（桌面窗口存在最小宽度限制）
const vwOverride = params.get('w')
if (vwOverride) document.documentElement.dataset.vw = vwOverride

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [detailId, setDetailId] = useState<string | null>(params.get('open') === 'detail' ? 'bda-jk' : null)
  const [scheduleOpen, setScheduleOpen] = useState(params.get('open') === 'schedule')
  const s = useStore()
  const backRef = useRef({ tab, detailId, scheduleOpen })
  backRef.current = { tab, detailId, scheduleOpen }

  /* 主题：跟随系统 / 浅色 / 深色 */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = themeOverride ? themeOverride === 'dark' : s.settings.theme === 'dark' || (s.settings.theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', dark ? '#101114' : '#F6F7F9')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [s.settings.theme])

  /* 打开应用 / 回到前台：距上次成功刷新超过 30 分钟则自动更新（不阻塞渲染） */
  useEffect(() => {
    void refreshNews()
    let handle: PluginListenerHandle | null = null
    void CapApp.addListener('resume', () => void refreshNews()).then((h) => {
      handle = h
    })
    return () => {
      void handle?.remove()
    }
  }, [])

  /* 安卓返回键：弹层 / 详情页各自拦截关闭 → 非工作台回工作台 → 工作台再按退出 */
  useEffect(() => {
    let handle: PluginListenerHandle | null = null
    void CapApp.addListener('backButton', () => {
      const ev = new CustomEvent('app-back', { cancelable: true })
      window.dispatchEvent(ev)
      if (ev.defaultPrevented) return
      const b = backRef.current
      if (b.detailId !== null) setDetailId(null)
      else if (b.scheduleOpen) setScheduleOpen(false)
      else if (b.tab !== 'home') setTab('home')
      else void CapApp.exitApp()
    }).then((h) => {
      handle = h
    })
    return () => {
      void handle?.remove()
    }
  }, [])

  const nav: Nav = {
    openSchool: (id) => setDetailId(id),
    openSchedule: () => setScheduleOpen(true),
    go: setTab,
  }

  return (
    <div className="app">
      <div className="panels">
        {TABS.map((t) => (
          <div key={t.key} className={`panel${tab === t.key ? ' on' : ''}`} aria-hidden={tab !== t.key}>
            {t.key === 'home' && <Home nav={nav} />}
            {t.key === 'brief' && <Brief />}
            {t.key === 'ai' && <AiFeed />}
            {t.key === 'schools' && <Schools nav={nav} />}
            {t.key === 'profile' && <Profile nav={nav} />}
          </div>
        ))}
      </div>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.key} className={`tab-item${tab === t.key ? ' on' : ''}`} onClick={() => setTab(t.key)} aria-label={t.label}>
            <span className="icn">
              <t.icon size={22} />
            </span>
            <span className="lbl">{t.label}</span>
          </button>
        ))}
      </nav>
      {detailId !== null && <SchoolDetail id={detailId} onBack={() => setDetailId(null)} />}
      {scheduleOpen && <Schedule onBack={() => setScheduleOpen(false)} />}
      <ToastHost />
    </div>
  )
}
