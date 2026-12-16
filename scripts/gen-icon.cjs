/**
 * 全量资产生成器 v2 —— 「工」字印 · 墨蓝冷调
 * 产出：
 *  - assets/icon.png (1024 主图标) / assets/splash.png (2732)
 *  - android mipmaps: ic_launcher / ic_launcher_round / ic_launcher_foreground
 *  - android drawable: ic_stat_icon.png（通知白色小图标）
 * 无第三方依赖（自实现 PNG 编码 + SDF 绘制）
 */
const zlib = require('zlib')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res')

// ---------------- PNG ----------------
const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()
function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function encodePNG(w, h, rgba) {
  const stride = w * 4
  const raw = Buffer.alloc((stride + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
function readSize(file) {
  const b = fs.readFileSync(file)
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}

// ---------------- SDF ----------------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
function sdRect(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - (hx - r)
  const qy = Math.abs(py - cy) - (hy - r)
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0)
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r
}
const mix = (c1, c2, t) => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]

// 「工」字标（1024 设计空间）：上横 + 下横 + 中竖，圆头端点
const GLYPH_W = 336 // 顶横宽度（344-680）
function sdGlyphDesign(dx, dy) {
  const dTop = sdRect(dx, dy, 512, 386, 168, 27, 27)
  const dBot = sdRect(dx, dy, 512, 638, 168, 27, 27)
  const dMid = sdRect(dx, dy, 512, 512, 26, 152, 26)
  return Math.min(dTop, dBot, dMid)
}
/** 在输出画布上求「工」字覆盖度：fill = 字宽占画布比例 */
function glyphCover(px, py, S, fill) {
  const k = (fill * S) / GLYPH_W
  const dx = (px - S / 2) / k + 512
  const dy = (py - S / 2) / k + 512
  return smooth(1, -1, sdGlyphDesign(dx, dy))
}

// ---------------- 调色 ----------------
const TILE_TOP = [0x2e, 0x45, 0x73]
const TILE_BOT = [0x16, 0x23, 0x3f]
const GLYPH = [0xf7, 0xfa, 0xff]
const SPLASH_BG = [[0xf2, 0xf5, 0xfb], [0xdf, 0xe7, 0xf4]]

/** 墨蓝圆角方 + 白「工」 */
function renderTile(S, { mask = 'none' } = {}) {
  const buf = Buffer.alloc(S * S * 4)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = x + 0.5, py = y + 0.5
      const dTile = sdRect(px, py, S / 2, S / 2, S / 2 - 1, S / 2 - 1, 0.225 * S)
      const cov = smooth(1, -1, dTile)
      let col = [0, 0, 0], alpha = 0
      if (cov > 0) {
        col = mix(TILE_TOP, TILE_BOT, clamp(py / S, 0, 1))
        alpha = cov
        const g = glyphCover(px, py, S, 0.42)
        col = mix(col, GLYPH, g)
      }
      if (mask === 'circle') {
        const dm = Math.hypot(px - S / 2, py - S / 2) - S / 2
        alpha *= smooth(1, -1, dm)
      }
      const i = (y * S + x) * 4
      buf[i] = Math.round(col[0]); buf[i + 1] = Math.round(col[1]); buf[i + 2] = Math.round(col[2]); buf[i + 3] = Math.round(clamp(alpha, 0, 1) * 255)
    }
  }
  return buf
}

/** 纯白「工」透明底（自适应图标前景 / 通知小图标） */
function renderGlyphOnly(S, fill) {
  const buf = Buffer.alloc(S * S * 4)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const g = glyphCover(x + 0.5, y + 0.5, S, fill)
      const i = (y * S + x) * 4
      buf[i] = GLYPH[0]; buf[i + 1] = GLYPH[1]; buf[i + 2] = GLYPH[2]; buf[i + 3] = Math.round(g * 255)
    }
  }
  return buf
}

// ---------------- 产出 ----------------
// 1) 主图标（1024）
fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), encodePNG(1024, 1024, renderTile(1024)))

// 2) 启动图：浅冷底 + 居中墨蓝印（按模板原尺寸）
const splashDirs = fs.readdirSync(RES).filter((d) => d.startsWith('drawable') && d !== 'drawable-v24')
for (const dir of splashDirs) {
  const file = path.join(RES, dir, 'splash.png')
  if (!fs.existsSync(file)) continue
  const { w, h } = readSize(file)
  const markS = Math.floor(Math.min(w, h) * 0.34)
  const buf = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = mix(SPLASH_BG[0], SPLASH_BG[1], clamp((x / w) * 0.55 + (y / h) * 0.6, 0, 1))
      const i = (y * w + x) * 4
      buf[i] = Math.round(c[0]); buf[i + 1] = Math.round(c[1]); buf[i + 2] = Math.round(c[2]); buf[i + 3] = 255
    }
  }
  const mk = renderTile(markS)
  const ox = Math.floor((w - markS) / 2), oy = Math.floor((h - markS) / 2)
  for (let y = 0; y < markS; y++) {
    for (let x = 0; x < markS; x++) {
      const si = (y * markS + x) * 4
      const a = mk[si + 3] / 255
      if (a <= 0) continue
      const di = ((oy + y) * w + (ox + x)) * 4
      for (let c = 0; c < 3; c++) buf[di + c] = Math.round(mk[si + c] * a + buf[di + c] * (1 - a))
      buf[di + 3] = 255
    }
  }
  fs.writeFileSync(file, encodePNG(w, h, buf))
  console.log(`splash ${dir}: ${w}x${h}`)
}

// 3) 启动器图标（传统 + 圆形 + 自适应前景）
const launcherSizes = { 'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96, 'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192 }
for (const [dir, S] of Object.entries(launcherSizes)) {
  const d = path.join(RES, dir)
  fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(d, 'ic_launcher.png'), encodePNG(S, S, renderTile(S)))
  fs.writeFileSync(path.join(d, 'ic_launcher_round.png'), encodePNG(S, S, renderTile(S, { mask: 'circle' })))
  fs.writeFileSync(path.join(d, 'ic_launcher_foreground.png'), encodePNG(S, S, renderGlyphOnly(S, 0.5)))
}

// 4) 通知白色小图标
fs.writeFileSync(path.join(RES, 'drawable', 'ic_stat_icon.png'), encodePNG(96, 96, renderGlyphOnly(96, 0.74)))

console.log('all assets regenerated (gong seal, ink-navy)')
