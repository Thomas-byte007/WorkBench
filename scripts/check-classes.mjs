// 统计源码里用到但 CSS 未定义的类名（样式体检用）
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const files = walk('src').filter((f) => /\.tsx$/.test(f))
const used = new Set()
for (const f of files) {
  const t = readFileSync(f, 'utf8')
  for (const m of t.matchAll(/className=(?:"([^"]*)"|\{[`'"]([^`'"]*)[`'"]\}|\{`([^`]*)`\})/g)) {
    const s = m[1] ?? m[2] ?? m[3] ?? ''
    for (const w of s.matchAll(/[a-zA-Z][a-zA-Z0-9-]*/g)) if (!/^(on|undefined|style)$/.test(w[0])) used.add(w[0])
  }
  for (const m of t.matchAll(/classList\.(?:add|toggle|remove)\('([^']+)'/g)) used.add(m[1])
}
const css = readFileSync('src/styles.css', 'utf8')
const defined = new Set([...css.matchAll(/\.([a-zA-Z][a-zA-Z0-9-]*)/g)].map((m) => m[1]))
const missing = [...used].filter((c) => !defined.has(c)).sort()
console.log('used', used.size, 'defined', defined.size)
console.log('MISSING:', missing.join(' '))
const unused = [...defined].filter((c) => !used.has(c) && !/^(skel|ptr|hot|detail|app|panels|panel|tabbar|tab-item|icn|lbl|page|card|sect|input|btn|chip|tag|empty|num|dim|flex-1)$/.test(c)).sort()
console.log('UNUSED:', unused.join(' '))
