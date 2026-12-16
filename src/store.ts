import { useEffect, useSyncExternalStore } from 'react'
import type { AppState, EventItem, HomeModule, RecPrefs, SchoolMark, Settings, Todo } from './types'
import { DEFAULT_PREFS, currentSchool, eligibleSchools, ensureRec, nextRec, rebuildRec, toggleBlock } from './utils/recommend'
import { DEFAULT_AI } from './utils/deepseek'

const KEY = 'workbench.v1'
const OLD_KEYS = ['workbench.v0']

export const DEFAULT_HOME_MODULES: HomeModule[] = ['digest', 'school', 'brief', 'ai', 'todo']

const defaultState = (): AppState => ({
  events: [],
  todos: [],
  marks: {},
  settings: {
    examDate: '2026-12-19',
    pushEnabled: true,
    pushTime: '08:30',
    theme: 'system',
    homeNewsCount: 4,
    briefMode: 'brief',
    hideEnglish: false,
    blockedWords: [],
    ai: { ...DEFAULT_AI },
  },
  dailyExtra: { date: '', extra: 0 },
  homeModules: [...DEFAULT_HOME_MODULES],
  rec: { order: [], cursor: 0, round: 0, history: [], day: '', blocked: [] },
  recPrefs: { ...DEFAULT_PREFS, cities: [] },
  newsRead: [],
  newsStar: [],
})

/** 旧版本地数据迁移：保留原有字段，缺失的新字段取默认值 */
function migrate(raw: any): AppState {
  const base = defaultState()
  const s = raw?.settings || {}
  return {
    ...base,
    ...raw,
    events: Array.isArray(raw?.events) ? raw.events : [],
    todos: Array.isArray(raw?.todos) ? raw.todos : [],
    marks: raw?.marks && typeof raw.marks === 'object' ? raw.marks : {},
    settings: { ...base.settings, ...s, ai: { ...DEFAULT_AI, ...(s.ai || {}) }, blockedWords: Array.isArray(s.blockedWords) ? s.blockedWords : [] },
    homeModules: Array.isArray(raw?.homeModules) && raw.homeModules.length > 0 ? raw.homeModules : [...DEFAULT_HOME_MODULES],
    rec: { ...base.rec, ...(raw?.rec || {}) },
    recPrefs: { ...base.recPrefs, ...(raw?.recPrefs || {}) },
    newsRead: Array.isArray(raw?.newsRead) ? raw.newsRead : [],
    newsStar: Array.isArray(raw?.newsStar) ? raw.newsStar : [],
  }
}

function load(): AppState {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k)
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultState()
    return migrate(JSON.parse(raw))
  } catch {
    return defaultState()
  }
}

let state: AppState = load()
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* 存储满时静默 */
  }
}

export function getState(): AppState {
  return state
}

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === 'function' ? patch(state) : patch
  state = { ...state, ...p }
  persist()
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useStore(): AppState {
  return useSyncExternalStore(subscribe, getState, getState)
}

/* ---------------- 事件 ---------------- */

export function addEvent(ev: Omit<EventItem, 'id'>) {
  const item: EventItem = { ...ev, id: uid() }
  setState((s) => ({ events: [...s.events, item] }))
  return item
}

export function updateEvent(id: string, patch: Partial<EventItem>) {
  setState((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
}

export function deleteEvent(id: string) {
  setState((s) => ({ events: s.events.filter((e) => e.id !== id) }))
}

/* ---------------- 待办 ---------------- */

export function addTodo(text: string) {
  const t: Todo = { id: uid(), text: text.trim(), done: false, createdAt: Date.now() }
  setState((s) => ({ todos: [t, ...s.todos] }))
}

export function toggleTodo(id: string) {
  setState((s) => ({ todos: s.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }))
}

export function deleteTodo(id: string) {
  setState((s) => ({ todos: s.todos.filter((t) => t.id !== id) }))
}

export function clearDoneTodos() {
  setState((s) => ({ todos: s.todos.filter((t) => !t.done) }))
}

/* ---------------- 院校标注 ---------------- */

export function setMark(schoolId: string, patch: Partial<SchoolMark>) {
  setState((s) => {
    const marks = { ...s.marks, [schoolId]: { ...s.marks[schoolId], ...patch } }
    // 收藏 / 排除后，该学校退出推荐池，推荐顺序随之重排
    const rec = rebuildRec(s.rec, s.recPrefs, marks, today())
    return { marks, rec }
  })
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ settings: { ...s.settings, ...patch } }))
}

/* ---------------- 院校推荐（首页与择校页共用同一状态） ---------------- */

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 读取推荐：每天首次访问自动前进一所未展示过的学校（在 effect 中落盘，避免渲染期更新订阅者） */
export function useRecommendation() {
  const s = useStore()
  const todayStr = today()
  const computed = ensureRec(s.rec, s.recPrefs, s.marks, todayStr)
  useEffect(() => {
    if (s.rec !== computed) setState({ rec: computed })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computed, s.rec])
  return { school: currentSchool(s.rec), state: s.rec, count: eligibleSchools(s.recPrefs, s.marks, s.rec.blocked).length }
}

export function changeDailySchool() {
  setState((s) => ({ rec: nextRec(s.rec, s.recPrefs, s.marks, today()) }))
}

export function setRecPrefs(patch: Partial<RecPrefs>) {
  setState((s) => {
    const recPrefs = { ...s.recPrefs, ...patch }
    return { recPrefs, rec: rebuildRec(s.rec, recPrefs, s.marks, today()) }
  })
}

export function blockSchool(school: string) {
  setState((s) => ({ rec: rebuildRec(toggleBlock(s.rec, school), s.recPrefs, s.marks, today()) }))
}

export function unblockSchool(school: string) {
  setState((s) => ({ rec: { ...toggleBlock(s.rec, school), day: today() } }))
}

/* ---------------- 资讯已读 / 收藏 ---------------- */

export const toggleNewsRead = (id: string) =>
  setState((s) => ({ newsRead: s.newsRead.includes(id) ? s.newsRead.filter((x) => x !== id) : [...s.newsRead.slice(-1999), id] }))
export const toggleNewsStar = (id: string) =>
  setState((s) => ({ newsStar: s.newsStar.includes(id) ? s.newsStar.filter((x) => x !== id) : [...s.newsStar, id] }))

/* ---------------- 首页模块 ---------------- */

export function setHomeModules(list: HomeModule[]) {
  setState({ homeModules: list })
}

/* ---------------- 备份与恢复 ---------------- */

/** 导出个人数据（日程、待办、院校标注与推荐进度、资讯收藏、设置；不含 API Key 与新闻缓存） */
export function exportBackup(): string {
  return JSON.stringify({ app: 'workbench', version: 2, exportedAt: new Date().toISOString(), data: state })
}

export function importBackup(json: string): boolean {
  try {
    const p = JSON.parse(json)
    const next = migrate(p?.data ?? p)
    if (!next || typeof next !== 'object' || !('events' in next)) return false
    state = next
    persist()
    listeners.forEach((l) => l())
    return true
  } catch {
    return false
  }
}

export function resetAll() {
  state = defaultState()
  persist()
  listeners.forEach((l) => l())
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
