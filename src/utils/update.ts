/**
 * 应用内更新检查
 *  - 仓库根目录的 latest.json 记录最新版本（versionCode 大于当前安装版本即提示）
 *  - 打开应用 / 回到前台自动检查（6 小时内不重复），「我的」里可手动检查
 *  - 点「立即更新」用系统浏览器下载安装包，下载完成后由系统调起安装
 *  - 检查失败（离线、网络不通）时静默；手动检查会给出提示
 */
import { App as CapApp } from '@capacitor/app'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useSyncExternalStore } from 'react'

export const LATEST_URL = 'https://raw.githubusercontent.com/Thomas-byte007/WorkBench/main/latest.json'

export interface LatestInfo {
  versionCode: number
  versionName: string
  notes: string
  apk: string
  size: number
  publishedAt: string
}

export type CheckResult =
  | { state: 'none'; latest: LatestInfo; running: Running }
  | { state: 'available'; latest: LatestInfo; running: Running }
  | { state: 'skipped'; latest: LatestInfo; running: Running }
  | { state: 'error'; message: string }

interface Running {
  code: number
  name: string
}

const KEY = 'workbench.update.v1'
const AUTO_GAP = 6 * 3600_000

const getSaved = (): { skipped: number; checkedAt: number } => {
  try {
    return { skipped: 0, checkedAt: 0, ...(JSON.parse(localStorage.getItem(KEY) || '{}') || {}) }
  } catch {
    return { skipped: 0, checkedAt: 0 }
  }
}
const save = (v: { skipped: number; checkedAt: number }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    /* ignore */
  }
}

/** 当前安装的版本：原生端读取 APK 的 versionCode；浏览器里用内置常量 */
export async function getRunningVersion(): Promise<Running> {
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await CapApp.getInfo()
      return { code: Number(info.build) || 0, name: info.version || '' }
    } catch {
      /* fallthrough */
    }
  }
  return { code: 14, name: '2.0.5' }
}

/**
 * 更新信息的多个下载源：GitHub 原站在国内经常连不上，所以优先走国内可达的 jsDelivr CDN，
 * 依次尝试，哪个通用哪个；安装包也从同一个源下载。
 */
const SOURCES: { latest: string; apk: (file: string) => string }[] = [
  {
    latest: 'https://fastly.jsdelivr.net/gh/Thomas-byte007/WorkBench@main/latest.json',
    apk: (f) => `https://fastly.jsdelivr.net/gh/Thomas-byte007/WorkBench@main/${f}`,
  },
  {
    latest: 'https://cdn.jsdelivr.net/gh/Thomas-byte007/WorkBench@main/latest.json',
    apk: (f) => `https://cdn.jsdelivr.net/gh/Thomas-byte007/WorkBench@main/${f}`,
  },
  {
    latest: LATEST_URL,
    apk: (f) => `https://raw.githubusercontent.com/Thomas-byte007/WorkBench/main/${f}`,
  },
]
if (!Capacitor.isNativePlatform()) {
  // 浏览器开发调试：走 vite 代理
  SOURCES.unshift({ latest: '/np/githubraw/Thomas-byte007/WorkBench/main/latest.json', apk: (f) => f })
}
let apkResolver: ((file: string) => string) = SOURCES[0].apk

async function getText(url: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, responseType: 'text', connectTimeout: 8000, readTimeout: 8000 })
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

export async function fetchLatest(): Promise<LatestInfo> {
  let lastErr: unknown = null
  for (const src of SOURCES) {
    try {
      const j = JSON.parse(await getText(src.latest))
      if (!j || typeof j.versionCode !== 'number' || typeof j.apk !== 'string') throw new Error('更新信息格式不正确')
      apkResolver = src.apk
      return j as LatestInfo
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('所有更新源都无法访问')
}

/** 安装包地址：与刚才成功取得更新信息的源保持一致 */
export function apkUrl(info: LatestInfo): string {
  const file = info.apk.split('/').pop() || ''
  return apkResolver(file)
}

/** manual=true：忽略「稍后」与检查间隔 */
export async function checkUpdate(manual = false): Promise<CheckResult> {
  const running = await getRunningVersion()
  let latest: LatestInfo
  try {
    latest = await fetchLatest()
  } catch (e) {
    return { state: 'error', message: (e as Error).message || '检查失败' }
  }
  const saved = getSaved()
  save({ ...saved, checkedAt: Date.now() })
  if (latest.versionCode <= running.code) return { state: 'none', latest, running }
  if (!manual && saved.skipped >= latest.versionCode) return { state: 'skipped', latest, running }
  return { state: 'available', latest, running }
}

/** 打开应用 / 回到前台时调用：6 小时内不重复检查 */
export async function autoCheck(): Promise<void> {
  if (!navigator.onLine) return
  if (Date.now() - getSaved().checkedAt < AUTO_GAP) return
  const r = await checkUpdate(false)
  if (r.state === 'available') showUpdate(r.latest)
}

export function skipUpdate(versionCode: number) {
  save({ ...getSaved(), skipped: versionCode })
  hideUpdate()
}

/** 系统浏览器下载安装包；下载完成后 Android 会提示安装 */
export function downloadUpdate(info: LatestInfo) {
  hideUpdate()
  window.open(apkUrl(info), '_system')
}

/* ---------------- 弹窗状态 ---------------- */

let pending: (LatestInfo & { running: Running }) | null = null
const listeners = new Set<() => void>()

function showUpdate(latest: LatestInfo, running: Running = { code: 0, name: '' }) {
  pending = { ...latest, running }
  listeners.forEach((l) => l())
}
export { showUpdate }
function hideUpdate() {
  pending = null
  listeners.forEach((l) => l())
}

export function useUpdatePrompt() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => pending,
    () => pending,
  )
}

/** 手动检查后决定是否弹窗 */
export function promptIfAvailable(r: CheckResult): string {
  if (r.state === 'error') return `检查失败：${r.message}`
  if (r.state === 'none') return `已是最新版本（${r.running.name}）`
  showUpdate(r.latest, r.running)
  return ''
}
