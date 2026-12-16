import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import dayOfYearPlugin from 'dayjs/plugin/dayOfYear'

dayjs.locale('zh-cn')
dayjs.extend(dayOfYearPlugin)

export { dayjs }

/** 生成某月的 6×7 日历网格（周一起始） */
export function monthGrid(year: number, month: number): dayjs.Dayjs[][] {
  const first = dayjs(`${year}-${String(month + 1).padStart(2, '0')}-01`)
  // 周一起始的偏移：周一=0
  const offset = (first.day() + 6) % 7
  const start = first.subtract(offset, 'day')
  const weeks: dayjs.Dayjs[][] = []
  let cur = start
  for (let w = 0; w < 6; w++) {
    const row: dayjs.Dayjs[] = []
    for (let d = 0; d < 7; d++) {
      row.push(cur)
      cur = cur.add(1, 'day')
    }
    weeks.push(row)
  }
  return weeks
}

export function fmtCN(d: dayjs.Dayjs): string {
  return d.format('M月D日')
}

export function weekCN(d: dayjs.Dayjs): string {
  return '星期' + '日一二三四五六'[d.day()]
}

export function todayStr(): string {
  return dayjs().format('YYYY-MM-DD')
}

export function dayKey(ms: number): string {
  return dayjs(ms).format('YYYY-MM-DD')
}

export function formatTimeAgo(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 60_000) return '刚刚'
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}分钟前`
  if (dayjs(ms).isSame(dayjs(), 'day')) return dayjs(ms).format('HH:mm')
  if (dayjs(ms).isSame(dayjs().subtract(1, 'day'), 'day')) return `昨天 ${dayjs(ms).format('HH:mm')}`
  return dayjs(ms).format('M月D日')
}

export function daysLeft(target: string): number {
  const t = dayjs(target).startOf('day')
  const n = dayjs().startOf('day')
  return t.diff(n, 'day')
}

export function dayOfYear(d: dayjs.Dayjs = dayjs()): number {
  return d.dayOfYear()
}

/** 排序：全天事件靠前，其余按开始时间（同时间按 id 稳定排序） */
export function sortEvents<T extends { allDay: boolean; startTime?: string; id: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
    const byTime = (a.startTime || '99:99').localeCompare(b.startTime || '99:99')
    return byTime !== 0 ? byTime : a.id.localeCompare(b.id)
  })
}

export function timeRangeText(allDay: boolean, start?: string, end?: string): string {
  if (allDay) return '全天'
  if (!start) return '未定时间'
  return end ? `${start} - ${end}` : start
}
