// 院校数据不变量校验（合并新数据后跑一遍）：id 唯一、tier 合法、分数区间合理、avg>=line、必填字段齐全
// 用法：npx esbuild src/data/schools.ts --bundle --format=esm --outfile=scripts/.schools-bundle.mjs && node scripts/check-schools.mjs
import { ENTRIES } from './.schools-bundle.mjs'

const errs = []
const ids = new Set()
const TIERS = ['985', '211', '双一流', '双非']

for (const e of ENTRIES) {
  const tag = e.id || e.school || '<无id>'
  if (ids.has(e.id)) errs.push(`${tag}: 重复 id`)
  ids.add(e.id)
  if (!e.school || !e.city || !e.college || !e.program) errs.push(`${tag}: 缺基本字段`)
  if (!['学硕', '专硕'].includes(e.type)) errs.push(`${tag}: type 非法 ${e.type}`)
  if (!Array.isArray(e.tier) || e.tier.length === 0) errs.push(`${tag}: tier 为空`)
  for (const t of e.tier || []) if (!TIERS.includes(t)) errs.push(`${tag}: tier 非法 ${t}`)
  if (e.line !== null && (e.line < 200 || e.line > 460)) errs.push(`${tag}: line 可疑 ${e.line}`)
  if (e.avg !== null && (e.avg < 200 || e.avg > 470)) errs.push(`${tag}: avg 可疑 ${e.avg}`)
  if (e.avg !== null && e.line !== null && e.avg < e.line) errs.push(`${tag}: avg(${e.avg}) < line(${e.line}) 可疑`)
  // subjectTags 允许为空（科目未核实的条目，subjectsFull 会写明「未查到/以当年目录为准」）
  if (!e.subjects || typeof e.subjectsFull !== 'string' || !e.subjectsFull) errs.push(`${tag}: 科目字段不全`)
  if (!Array.isArray(e.notes) || e.notes.length === 0) errs.push(`${tag}: notes 为空`)
  if (!e.source) errs.push(`${tag}: 缺 source`)
  if (!e.tuitionShort) errs.push(`${tag}: 缺 tuitionShort`)
}

console.log(`共 ${ENTRIES.length} 条，覆盖 ${new Set(ENTRIES.map((e) => e.school)).size} 所学校`)
if (errs.length) {
  console.log(`问题 ${errs.length} 个:\n` + errs.join('\n'))
  process.exit(1)
}
console.log('校验通过')
