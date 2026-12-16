// 推荐引擎 / 新闻时效 / 去重的逻辑回归（不依赖网络）
// 用法：npx esbuild scripts/.logic-entry.mjs --bundle --format=esm --platform=node --outfile=scripts/.logic-bundle.mjs && node scripts/test-logic.mjs
import * as R from './.logic-bundle.mjs'
import * as M from './.logic-bundle.mjs'

let fails = 0
const ok = (cond, msg) => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
}
const DAY = 86400000

/* ---------- 推荐引擎 ---------- */
const prefs = { ...R.DEFAULT_PREFS }
const pool = R.eligibleSchools(prefs, {}, [])
console.log(`推荐池 ${pool.length} 所（共 ${new Set(M.ENTRIES.map((e) => e.school)).size} 所）`)
ok(!pool.includes('清华大学') && !pool.includes('北京大学'), '清华、北大不在推荐池')
ok(pool.includes('深圳大学') && pool.includes('杭州电子科技大学') && pool.includes('中国科学院大学'), '深大 / 杭电 / 国科大在推荐池')
ok(!pool.includes('南京邮电大学') && !pool.includes('南方科技大学'), '其它非 985/211 不在推荐池')
ok(pool.every((s) => R.pickForSchool(s, prefs).entry.program.length > 0), '每所学校都选出匹配度最高的项目')

let s = R.ensureRec(R.emptyRec(), prefs, {}, '2026-12-16')
ok(s.history.length === 1 && s.order.length === pool.length, '首次访问初始化顺序并记录历史')
ok(s.day === '2026-12-16', '记录当天日期')
const same = R.ensureRec(s, prefs, {}, '2026-12-16')
ok(same === s, '同一天重复访问不前进')
const nextDay = R.ensureRec(s, prefs, {}, '2026-12-17')
ok(nextDay !== s && nextDay.history.length === 2 && nextDay.history[1].school !== nextDay.history[0].school, '跨天自动前进一所未展示过的学校')

// 一整轮无重复
let st = R.ensureRec(R.emptyRec(), prefs, {}, '2026-12-16')
const seen = [R.currentSchool(st)]
for (let i = 1; i < pool.length; i++) {
  st = R.nextRec(st, prefs, {}, '2026-12-16')
  seen.push(R.currentSchool(st))
}
// seen 共 pool.length 所（初始 1 + 前进 pool.length-1 次），恰好走完一轮
ok(new Set(seen).size === pool.length, `一轮内 ${pool.length} 所无重复`)
st = R.nextRec(st, prefs, {}, '2026-12-16')
ok(st.round === 1 && R.currentSchool(st) !== seen[seen.length - 1], '池耗尽后进入下一轮，且开头不与上一轮结尾重复')
ok(st.history.length === pool.length + 1, '推荐历史完整记录每一次展示')
const round2 = [R.currentSchool(st)]
for (let i = 1; i < pool.length; i++) {
  st = R.nextRec(st, prefs, {}, '2026-12-16')
  round2.push(R.currentSchool(st))
}
ok(st.round === 1, '第二轮走完时仍处于第 2 轮')
ok(new Set(round2).size === pool.length, '第二轮同样无重复')

// 同校多项目只出现一次
const multi = M.ENTRIES.filter((e) => e.school === '浙江大学')
ok(multi.length > 1 && seen.filter((x) => x === '浙江大学').length <= 1, '同一学校在一轮中只出现一次')

// 收藏后退出推荐池
const cur = R.currentSchool(st)
const pick = R.pickForSchool(cur, prefs)
const marked = { [pick.entry.id]: { starred: true } }
const afterStar = R.rebuildRec(st, prefs, marked, '2026-12-16')
ok(!R.eligibleSchools(prefs, marked, []).includes(cur), '收藏后退出推荐池')
ok(R.currentSchool(afterStar) !== cur, '当前学校被收藏后自动前进到下一所')

// 屏蔽
const blocked = R.toggleBlock(st, '深圳大学')
ok(!R.eligibleSchools(prefs, {}, blocked.blocked).includes('深圳大学'), '屏蔽后退出推荐池')
ok(R.eligibleSchools(prefs, {}, R.toggleBlock(blocked, '深圳大学').blocked).includes('深圳大学'), '恢复后重新进入推荐池')

// 偏好：城市 / 科目 / 学位
const hz = R.eligibleSchools({ ...prefs, cities: ['杭州'] }, {}, [])
ok(hz.length > 0 && hz.every((x) => R.pickForSchool(x, { ...prefs, cities: ['杭州'] }).entry.city === '杭州'), '城市偏好生效')
const only11408 = R.eligibleSchools({ ...prefs, subjects: '11408' }, {}, [])
ok(only11408.every((x) => R.pickForSchool(x, { ...prefs, subjects: '11408' }).entry.subjects === '11408'), '仅推荐 11408 项目')
ok(only11408.length < pool.length, '11408 筛选缩小推荐池')
const onlyXue = R.eligibleSchools({ ...prefs, degree: '学硕' }, {}, [])
ok(onlyXue.every((x) => R.pickForSchool(x, { ...prefs, degree: '学硕' }).entry.type === '学硕'), '学位类型偏好生效')

// 空池不挂起
const empty = R.ensureRec(R.emptyRec(), { ...prefs, allow985: false, allow211: false, cities: ['乌鲁木齐'] }, {}, '2026-12-16')
ok(empty.order.length === 0 && R.currentSchool(empty) === null, '推荐池为空时安全返回空')
const emptyNext = R.nextRec(empty, prefs, {}, '2026-12-16')
ok(emptyNext.history.length === 1, '空池恢复偏好后可以继续推荐')

// 已了解过的学校首轮排后
const v1 = M.ENTRIES.find((e) => e.school === pool[0])
const v2 = M.ENTRIES.find((e) => e.school === pool[1])
const viewedMarks = { [v1.id]: { viewedAt: 1 }, [v2.id]: { viewedAt: 2 } }
const viewedSchools = new Set([v1.school, v2.school])
const o = R.buildOrder(pool, viewedMarks, true)
ok(o.slice(-viewedSchools.size).every((x) => viewedSchools.has(x)), '已了解过的学校在首轮排到末尾')

// 标记「排除」同样退出
const ex = { [pick.entry.id]: { status: 'excluded' } }
ok(!R.eligibleSchools(prefs, ex, []).includes(cur), '标记「排除」后退出推荐池')

// 同校多项目优先展示匹配度最高的
const zju = R.pickForSchool('浙江大学', prefs)
ok(zju && zju.reasons[0] === zju.entry.subjects, '推荐卡片展示该项目的初试科目')

/* ---------- 新闻时效 / 去重 ---------- */
const now = Date.now()
const src = { id: 't', name: '测试源', group: 'brief', url: 'https://t.example', proxy: 't', weight: 1, channel: 'china', parse: () => [] }
const mk = (title, hoursAgo, extra = {}) => ({ title, url: 'https://t.example/' + encodeURIComponent(title), publishedAt: now - hoursAgo * 3600000, lang: 'zh', weight: 1, channel: 'china', ...extra })
const items = M.ingest({ items: [mk('国务院发布重要政策文件', 2), mk('八天前的旧闻不应出现在简报里', 24 * 8), mk('某地举办学术研讨会', 1), mk('震惊！明星出轨现场', 1), mk('没有发布时间的新闻', 0, { publishedAt: null })], source: src, now })
ok(items.length === 3, '超出一周的旧闻、低价值内容不入库')
const slice = M.selectChannel(items, 'brief', 'china', 'today', now)
ok(slice.items.length === 2 && slice.unknownTime.length === 1, '无发布时间的新闻单独成组')
const hl = M.highlights(items, now)
ok(hl.some((it) => it.title.includes('国务院')), '重要政策进入每日要闻')
ok(!hl.some((it) => it.title.includes('研讨会')), '研讨会类内容不进入要闻')

const old = mk('昨天的新闻', 30)
const y = M.selectChannel([...items, ...M.ingest({ items: [old], source: src, now })], 'brief', 'china', 'today', now)
ok(y.items.some((it) => it.title === '昨天的新闻'), '昨天 00:00 之后的新闻在默认简报中')
const yesterday = M.dayjs(now).subtract(1, 'day').format('YYYY-MM-DD')
const hist = M.selectChannel([...items, ...M.ingest({ items: [old], source: src, now })], 'brief', 'china', yesterday, now)
ok(hist.items.some((it) => it.title === '昨天的新闻') && !hist.items.some((it) => it.title.includes('国务院')), '历史简报按发布日期筛选')

const dup = M.ingest({ items: [mk('欧盟称将释放积极信号', 2), mk('欧盟称将释放积极信号：美欧制裁清单或调整', 2), mk('完全不同的另一条新闻', 2)], source: { ...src, id: 't2' }, now })
const merged = M.mergeItems(items, 't2', dup, now)
ok(merged.length === items.length + 2, '同一事件的相似标题被合并去重')
ok(merged.some((it) => it.dupCount === 2), '合并后记录来源数')

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`)
process.exit(fails ? 1 : 0)
