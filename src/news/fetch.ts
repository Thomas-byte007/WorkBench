/**
 * 网络请求层：原生端走 CapacitorHttp（无跨域限制），浏览器开发端走 vite 同源代理（/np/<key>），脚本环境直连。
 * 统一超时与一次重试；HTTP 状态错误不重试。
 */
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { PROXY_HOSTS } from './sources'

export const UA =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

export const isNative = () => Capacitor.isNativePlatform()

async function once(url: string, timeout: number, headers: Record<string, string>): Promise<string> {
  if (isNative()) {
    const res = await CapacitorHttp.get({ url, headers: { 'User-Agent': UA, Accept: '*/*', ...headers }, responseType: 'text', connectTimeout: timeout, readTimeout: timeout })
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
  }
  if (typeof window !== 'undefined') {
    const u = new URL(url)
    const key = PROXY_HOSTS[u.host]
    const res = await fetch(key ? `/np/${key}${u.pathname}${u.search}` : url, { headers, signal: AbortSignal.timeout(timeout) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  }
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*', ...headers }, signal: AbortSignal.timeout(timeout) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return await res.text()
}

export async function fetchText(url: string, opts: { timeout?: number; headers?: Record<string, string>; retry?: boolean } = {}): Promise<string> {
  const timeout = opts.timeout ?? 12000
  try {
    return await once(url, timeout, opts.headers ?? {})
  } catch (e) {
    // 网络类错误（超时 / 断连）重试一次；HTTP 4xx/5xx 不重试
    if (opts.retry === false || /^HTTP \d+/.test((e as Error).message)) throw e
    await new Promise((r) => setTimeout(r, 600))
    return await once(url, timeout, opts.headers ?? {})
  }
}

export const isOnline = () => typeof navigator === 'undefined' || navigator.onLine
