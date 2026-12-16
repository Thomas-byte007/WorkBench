import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { EventItem } from '../types'
import { dayjs } from './date'

export const isNative = () => Capacitor.isNativePlatform()

const DAILY_ID = 1001

export async function requestNotifPermission(): Promise<boolean> {
  if (!isNative()) return false
  try {
    const cur = await LocalNotifications.checkPermissions()
    if (cur.display === 'granted') return true
    const req = await LocalNotifications.requestPermissions()
    return req.display === 'granted'
  } catch {
    return false
  }
}

/** 每日院校推送：固定时间本地通知 */
export async function scheduleDailyPush(enabled: boolean, time: string) {
  if (!isNative()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: DAILY_ID }] })
    if (!enabled) return
    const [h, m] = time.split(':').map(Number)
    const ok = await requestNotifPermission()
    if (!ok) return
    await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_ID,
          title: '今日院校推荐已更新',
          body: '每天认识一所学校，点击查看它的考研数据',
          schedule: { on: { hour: h, minute: m, second: 0 }, allowWhileIdle: true },
          ongoing: false,
        },
      ],
    })
  } catch {
    /* 通知失败不影响主流程 */
  }
}

function eventIdHash(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 2000000000
  return 2000 + h
}

/** 为单个事件安排提醒通知（remind = 提前分钟数，0 表示准时） */
export async function scheduleEventReminder(ev: EventItem) {
  if (!isNative() || ev.remind === undefined || ev.allDay || !ev.startTime) return
  const at = dayjs(`${ev.date} ${ev.startTime}`).subtract(ev.remind, 'minute')
  if (!at.isAfter(dayjs())) return
  try {
    const ok = await requestNotifPermission()
    if (!ok) return
    await LocalNotifications.schedule({
      notifications: [
        {
          id: eventIdHash(ev.id),
          title: ev.remind === 0 ? '日程提醒' : '日程即将开始',
          body: `${ev.title} · ${ev.startTime}${ev.remind > 0 ? `（${ev.remind >= 60 ? `${Math.round(ev.remind / 60)}小时` : `${ev.remind}分钟`}后）` : ''}`,
          schedule: { at: at.toDate(), allowWhileIdle: true },
        },
      ],
    })
  } catch {
    /* ignore */
  }
}

export async function cancelEventReminder(id: string) {
  if (!isNative()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: eventIdHash(id) }] })
  } catch {
    /* ignore */
  }
}
