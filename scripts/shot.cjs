// 用 Edge headless + CDP 按手机宽度截图；SHOTS 环境变量指定若干滚动位置（如 "0,700,1400"）
const { spawn } = require('node:child_process')
const http = require('node:http')
const fs = require('node:fs')

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const port = 9334
const [, , url = 'http://localhost:4600/?w=390', out = 'D:\\Project\\WorkBench\\.test-shots\\page.png', theme = ''] = process.argv
const positions = (process.env.SHOTS || '0').split(',').map(Number)
const proc = spawn(edge, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, '--user-data-dir=D:\\Project\\WorkBench\\.test-shots\\edge-profile2', 'about:blank'], { stdio: 'ignore' })
const getJson = (p) =>
  new Promise((res, rej) =>
    http.get({ host: '127.0.0.1', port, path: p }, (r) => {
      let d = ''
      r.on('data', (c) => (d += c))
      r.on('end', () => res(JSON.parse(d)))
    }).on('error', rej),
  )
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// 找到页面里真正在滚动的元素
const SCROLLER = `document.querySelector('.panel.on .page')`
;(async () => {
  let targets
  for (let i = 0; i < 40; i++) {
    try {
      targets = await getJson('/json')
      break
    } catch {
      await sleep(250)
    }
  }
  const page = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    }
  }
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id
      pending.set(i, r)
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: Number(process.env.W || 390), height: 844, deviceScaleFactor: 2, mobile: true })
  await send('Page.navigate', { url })
  await sleep(3500)
  if (process.env.ZOOM) await ev(`document.documentElement.style.fontSize='${process.env.ZOOM}'`)
  if (theme) await ev(`document.documentElement.dataset.theme='${theme}'`)
  const tab = new URL(url).searchParams.get('tab')
  if (tab) {
    const idx = ['home', 'brief', 'ai', 'schools', 'profile'].indexOf(tab)
    await ev(`document.querySelectorAll('.tab-item')[${idx}].click()`)
    await sleep(1200)
  }
  console.log('scrollWidth', await ev('document.documentElement.scrollWidth'))
  console.log('scrollers', await ev(`[...document.querySelectorAll('*')].filter(e=>{const cs=getComputedStyle(e);return /(auto|scroll)/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+20}).map(e=>e.tagName+'.'+String(e.className).replace(/ /g,'.')+' '+e.clientHeight+'/'+e.scrollHeight+' top='+Math.round(e.getBoundingClientRect().top)).join(' ; ')`))
  console.log('maxScroll', await ev(`(() => { const e = ${SCROLLER}; return e ? e.scrollHeight - e.clientHeight : 0 })()`))
  for (const sy of positions) {
    await ev(`(() => { const e = ${SCROLLER}; if (e) e.scrollTop = ${sy}; return 1 })()`)
    await sleep(600)
    const s2 = await send('Page.captureScreenshot', { format: 'png' })
    const file = positions.length > 1 ? out.replace('.png', `-${sy}.png`) : out
    fs.writeFileSync(file, Buffer.from(s2.result.data, 'base64'))
    console.log('saved', file)
  }
  ws.close()
  proc.kill()
  process.exit(0)
})().catch((e) => {
  console.error(e)
  proc.kill()
  process.exit(1)
})
