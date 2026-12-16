// 用 Edge headless + CDP 模拟点击底部标签，检测页面是否卡死
const { spawn } = require('node:child_process')
const http = require('node:http')

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const port = 9333
const url = process.argv[2] || 'http://localhost:4600/?w=390'
const proc = spawn(edge, ['--headless=new', '--disable-gpu', '--window-size=390,780', `--remote-debugging-port=${port}`, '--user-data-dir=D:\\Project\\WorkBench\\.test-shots\\edge-profile', 'about:blank'], { stdio: 'ignore' })

const getJson = (p) =>
  new Promise((res, rej) =>
    http.get({ host: '127.0.0.1', port, path: p }, (r) => {
      let d = ''
      r.on('data', (c) => (d += c))
      r.on('end', () => res(JSON.parse(d)))
    }).on('error', rej),
  )
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
  const logs = []
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(m.params.exceptionDetails).slice(0, 300))
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' '))
  }
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id
      pending.set(i, r)
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  const evalJs = (expr) =>
    Promise.race([
      send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }),
      sleep(4000).then(() => ({ timeout: true })),
    ])

  await send('Runtime.enable')
  await send('Page.enable')
  await send('Page.navigate', { url })
  await sleep(3000)
  console.log('initial:', JSON.stringify((await evalJs('document.querySelector(".panel.on")?.className')).result?.value))
  const tabs = ['brief', 'ai', 'schools', 'profile', 'home']
  for (const t of tabs) {
    const idx = ['home', 'brief', 'ai', 'schools', 'profile'].indexOf(t)
    const r = await evalJs(`(() => { document.querySelectorAll('.tab-item')[${idx}].click(); return 'clicked' })()`)
    console.log(`click ${t}:`, r.timeout ? 'TIMEOUT (main thread frozen)' : (r.result?.result?.value ?? JSON.stringify(r.result?.result?.description ?? r.result)))
    await sleep(1200)
    const probe = await evalJs(`document.querySelector('.panel.on')?.className`)
    console.log(`  after ${t}:`, probe.timeout ? 'TIMEOUT (frozen)' : (probe.result?.result?.value ?? JSON.stringify(probe.result?.result)))
    if (probe.timeout) break
  }
  console.log('logs:', logs.slice(0, 15).join('\n'))
  ws.close()
  proc.kill()
  process.exit(0)
})().catch((e) => {
  console.error(e)
  proc.kill()
  process.exit(1)
})
