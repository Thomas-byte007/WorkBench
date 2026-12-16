/**
 * 院校推荐引擎：持久化的随机无放回推荐
 *  - 以「学校」为单位去重（同校多个学院/专业只出现一次，展示匹配度最高的项目）
 *  - 推荐池顺序持久化；每天自动前进一所未展示过的学校，「换一所」立即前进
 *  - 每所展示过的学校记入推荐历史；一轮内绝不重复，池耗尽后重新洗牌，且新轮开头不与上一轮结尾连续重复
 *  - 已星标（收藏）、已标「排除」、已屏蔽的学校退出推荐池；偏好变化后保留当前学校并重排其余
 */
import { ENTRIES, type Entry } from '../data/schools'
import type { RecPrefs, RecState } from '../types'

export interface SchoolPick {
  school: string
  entry: Entry
  reasons: string[]
  flagged: boolean // 招生数据/科目缺乏可靠信息
}

export const DEFAULT_PREFS: RecPrefs = { allow985: true, allow211: true, cities: [], subjects: 'any', degree: 'all' }
export const EXTRA_SCHOOLS = ['深圳大学', '杭州电子科技大学', '中国科学院大学']
export const EXCLUDED_SCHOOLS = ['清华大学', '北京大学']
export const ALL_CITIES = [...new Set(ENTRIES.map((e) => e.city))].sort((a, b) => a.localeCompare(b, 'zh'))

const is985 = (e: Entry) => e.tier.includes('985')
const is211 = (e: Entry) => e.tier.includes('211')
const unknownSubjects = (e: Entry) => /未核实|待核实|以简章为准/.test(e.subjects)

/** 单个项目与偏好的匹配分；返回 null 表示不符合硬性条件 */
function scoreEntry(e: Entry, prefs: RecPrefs): number | null {
  if (prefs.degree !== 'all' && e.type !== prefs.degree) return null
  if (prefs.subjects === '11408' && e.subjects !== '11408') return null
  if (prefs.subjects === '408' && !e.subjectTags.includes('408')) return null
  let s = 0
  if (e.subjects === '11408') s += 3
  else if (e.subjectTags.includes('408')) s += 1.5
  else if (!unknownSubjects(e)) s += 0.3
  if (e.type === '学硕') s += 0.3
  if (e.line != null && e.avg != null) s += 1
  else if (e.line != null) s += 0.5
  if (e.planNote || e.lineNote) s += 0.1
  return s
}

/** 某学校在当前偏好下是否可推荐，以及匹配度最高的项目 */
export function pickForSchool(school: string, prefs: RecPrefs): SchoolPick | null {
  if (EXCLUDED_SCHOOLS.includes(school)) return null
  const entries = ENTRIES.filter((e) => e.school === school)
  if (entries.length === 0) return null
  const is985School = entries.some(is985)
  const is211School = entries.some(is211)
  if (is985School ? !prefs.allow985 : is211School ? !prefs.allow211 : !EXTRA_SCHOOLS.includes(school)) return null
  if (prefs.cities.length > 0 && !prefs.cities.includes(entries[0].city)) return null
  let best: { e: Entry; s: number } | null = null
  for (const e of entries) {
    const s = scoreEntry(e, prefs)
    if (s == null) continue
    if (!best || s > best.s || (s === best.s && (e.line ?? 0) < (best.e.line ?? 0))) best = { e, s }
  }
  if (!best) return null
  const e = best.e
  const reasons: string[] = [e.subjects, e.type, e.city, ...e.tier]
  const flagged = unknownSubjects(e) || e.line == null
  return { school, entry: e, reasons, flagged }
}

export const isStarred = (marks: Record<string, any>, school: string) =>
  ENTRIES.some((e) => e.school === school && (marks[e.id]?.starred || marks[e.id]?.status === 'excluded'))

export const eligibleSchools = (prefs: RecPrefs, marks: Record<string, any>, blocked: string[]) => {
  const schools = [...new Set(ENTRIES.map((e) => e.school))]
  return schools.filter((s) => !blocked.includes(s) && pickForSchool(s, prefs) != null && !isStarred(marks, s))
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 首轮：未了解过的学校排前面；之后全随机 */
export function buildOrder(pool: string[], marks: Record<string, any>, firstRound: boolean, avoid: string[] = []): string[] {
  const viewed = new Set(Object.entries(marks).filter(([, m]) => m?.viewedAt).map(([id]) => ENTRIES.find((e) => e.id === id)?.school))
  let order = firstRound ? [...shuffle(pool.filter((s) => !viewed.has(s))), ...shuffle(pool.filter((s) => viewed.has(s)))] : shuffle(pool)
  // 新一轮的开头避开上一轮结尾展示过的学校
  for (let i = 0; i < Math.min(3, order.length); i++) {
    if (avoid.includes(order[i])) {
      const j = order.findIndex((s, k) => k > 2 && !avoid.includes(s))
      if (j > 0) [order[i], order[j]] = [order[j], order[i]]
    }
  }
  return order
}

export const emptyRec = (): RecState => ({ order: [], cursor: 0, round: 0, history: [], day: '', blocked: [] })

const HIST_MAX = 400

function advance(state: RecState, pool: string[], marks: Record<string, any>, today: string, step: number): RecState {
  if (pool.length === 0) return { ...state, order: [], cursor: 0, day: today }
  const eligible = new Set(pool)
  let cursor = state.cursor
  let order = state.order
  let round = state.round
  if (order.length === 0) {
    order = buildOrder(pool, marks, round === 0, state.history.slice(-3).map((h) => h.school))
    cursor = -1 // 下面的循环会先自增，保证新顺序的第 0 所也会被展示
  }
  let hops = 0
  let guard = order.length * 3 + 10 // 安全阀：顺序表里混有不再符合条件的学校时也能终止
  // 从当前位置向后找 step 所可推荐的学校；越界则重新洗牌进入下一轮
  while (hops < step && guard-- > 0) {
    cursor++
    if (cursor >= order.length) {
      const tail = order.slice(-3)
      round++
      order = buildOrder(pool, marks, false, tail)
      cursor = -1
    }
    if (eligible.has(order[cursor])) hops++
  }
  const school = order[cursor]
  const history = [...state.history, { school, at: Date.now() }].slice(-HIST_MAX)
  return { order, cursor, round, history, day: today, blocked: state.blocked }
}

/** 读取推荐：首次调用初始化；跨天时自动前进一所。首页与择校页共用 */
export function ensureRec(state: RecState, prefs: RecPrefs, marks: Record<string, any>, today: string): RecState {
  let s = state
  if (s.order.length === 0) {
    s = advance({ ...s, cursor: -1, day: today }, eligibleSchools(prefs, marks, s.blocked), marks, today, 1)
    return s
  }
  if (s.day === today) return s
  return advance(s, eligibleSchools(prefs, marks, s.blocked), marks, today, 1)
}

export const currentSchool = (s: RecState) => s.order[s.cursor] ?? null

/** 换一所 */
export function nextRec(state: RecState, prefs: RecPrefs, marks: Record<string, any>, today: string): RecState {
  const pool = eligibleSchools(prefs, marks, state.blocked)
  return advance(state, pool, marks, today, 1)
}

/** 偏好变化 / 屏蔽变化：保留当前学校，重排其余；当前学校不再符合条件时前进一所 */
export function rebuildRec(state: RecState, prefs: RecPrefs, marks: Record<string, any>, today: string): RecState {
  const pool = eligibleSchools(prefs, marks, state.blocked)
  const cur = currentSchool(state)
  const rest = pool.filter((s) => s !== cur)
  const order = cur && pool.includes(cur) ? [cur, ...buildOrder(rest, marks, state.round === 0, state.history.slice(-3).map((h) => h.school))] : buildOrder(pool, marks, state.round === 0, state.history.slice(-3).map((h) => h.school))
  const base: RecState = { ...state, order, cursor: 0, day: today }
  if (cur && pool.includes(cur)) return base
  return advance({ ...base, cursor: -1 }, pool, marks, today, 1)
}

export function toggleBlock(state: RecState, school: string): RecState {
  const blocked = state.blocked.includes(school) ? state.blocked.filter((s) => s !== school) : [...state.blocked, school]
  return { ...state, blocked }
}
