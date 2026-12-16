export type Category = 'meeting' | 'study' | 'life' | 'other'

export interface EventItem {
  id: string
  title: string
  date: string // YYYY-MM-DD
  allDay: boolean
  startTime?: string // HH:mm
  endTime?: string
  category: Category
  note: string
  remind?: number // 提前提醒分钟数（仅原生 App 生效）
}

export interface Todo {
  id: string
  text: string
  done: boolean
  createdAt: number
}

export type SchoolStatus = 'watch' | 'shortlist' | 'backup' | 'excluded'

export interface SchoolMark {
  status?: SchoolStatus
  starred?: boolean
  note?: string
  viewedAt?: number
}

export type Theme = 'system' | 'light' | 'dark'
export type BriefMode = 'brief' | 'standard'

export interface Settings {
  examDate: string
  pushEnabled: boolean
  pushTime: string
  theme: Theme
  /** 首页简报展示条数 3–5 */
  homeNewsCount: number
  briefMode: BriefMode
  /** 隐藏未翻译的英文 AI 资讯 */
  hideEnglish: boolean
  /** 标题含这些词的资讯不展示 */
  blockedWords: string[]
  ai: {
    enabled: boolean
    baseUrl: string
    model: string
  }
}

/** 院校推荐偏好 */
export interface RecPrefs {
  allow985: boolean
  allow211: boolean
  cities: string[] // 空 = 不限
  subjects: 'any' | '11408' | '408'
  degree: 'all' | '学硕' | '专硕'
}

/** 推荐进度（持久化，跨天 / 跨年 / 重启保留） */
export interface RecState {
  order: string[] // 当前轮的随机顺序（学校名）
  cursor: number
  round: number
  history: { school: string; at: number }[]
  day: string // 最近一次展示日期
  blocked: string[]
}

export type HomeModule = 'digest' | 'brief' | 'ai' | 'school' | 'todo'

export interface AppState {
  events: EventItem[]
  todos: Todo[]
  marks: Record<string, SchoolMark>
  settings: Settings
  dailyExtra: { date: string; extra: number } // 旧版字段，仅用于兼容读取
  homeModules: HomeModule[] // 首页模块顺序；不在列表中的模块为隐藏
  rec: RecState
  recPrefs: RecPrefs
  newsRead: string[]
  newsStar: string[]
}

export const CATEGORY_META: Record<Category, { label: string; color: string; tint: string }> = {
  meeting: { label: '会议', color: '#3a57c4', tint: '#edf1fb' },
  study: { label: '学习', color: '#0f8a80', tint: '#e4f3f1' },
  life: { label: '生活', color: '#c2620a', tint: '#fdf1e2' },
  other: { label: '其他', color: '#6a55de', tint: '#efecfd' },
}

export const STATUS_META: Record<SchoolStatus, { label: string; color: string }> = {
  watch: { label: '关注', color: '#3a57c4' },
  shortlist: { label: '备选', color: '#0f8a80' },
  backup: { label: '保底', color: '#c2620a' },
  excluded: { label: '排除', color: '#9aa5b5' },
}

export const HOME_MODULES: { id: HomeModule; label: string }[] = [
  { id: 'digest', label: '今日速览' },
  { id: 'brief', label: '每日简报' },
  { id: 'ai', label: 'AI 资讯' },
  { id: 'school', label: '今日院校' },
  { id: 'todo', label: '今日待办' },
]
