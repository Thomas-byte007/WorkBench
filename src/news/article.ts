/**
 * 应用内阅读：正文提取（量子位 / 微信公众号 / 研招网页面），失败时回退到抓取到的摘要
 */
import type { NewsItem } from '../news/ingest'
import { fetchText } from '../news/fetch'
import { decodeEntities } from '../news/sources'

const BALANCED_DIV_RE = /<div[\s>]|<\/div>/g

function extractDivHtml(html: string, openIdx: number): string | null {
  const openEnd = html.indexOf('>', openIdx)
  if (openEnd < 0) return null
  const re = BALANCED_DIV_RE
  re.lastIndex = openEnd + 1
  let depth = 1
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    if (m[0] === '</div>') {
      depth--
      if (depth === 0) return html.slice(openEnd + 1, m.index)
    } else depth++
  }
  return null
}

function htmlToParagraphs(seg: string, maxChars = 6000): string[] {
  const text = seg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
  const lines = decodeEntities(text)
    .split('\n')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 2)
  const out: string[] = []
  let total = 0
  for (const line of lines) {
    if (total + line.length > maxChars) break
    out.push(line)
    total += line.length
  }
  return out
}

const body = (html: string, startMarker: string, endMarkers: string[]): string[] | null => {
  const start = html.indexOf(startMarker)
  if (start < 0) return null
  const bodyStart = html.indexOf('>', start) + 1
  let end = html.length
  for (const marker of endMarkers) {
    const i = html.indexOf(marker, bodyStart + 10)
    if (i > 0 && i < end) end = i
  }
  const paras = htmlToParagraphs(html.slice(bodyStart, end))
  return paras.length >= 3 ? paras : null
}

/** 该链接是否支持抓取全文 */
export const canFetchFull = (url: string) => /qbitai\.com|mp\.weixin\.qq\.com|yz\.chsi\.com\.cn/.test(url)

export async function getArticle(item: NewsItem): Promise<string[]> {
  const url = item.url
  const fallback = item.summary ? item.summary.split(/\n+/).filter(Boolean) : null
  if (canFetchFull(url)) {
    try {
      const html = await fetchText(url, { retry: false })
      let paras: string[] | null = null
      if (url.includes('qbitai.com')) {
        const i = html.indexOf('<div class="article">')
        const inner = i >= 0 ? extractDivHtml(html, i) : null
        paras = inner ? htmlToParagraphs(inner) : null
      } else if (url.includes('mp.weixin.qq.com')) {
        paras = body(html, 'id="js_content"', ['id="js_tags"', 'rich_media_tool', '<script', 'id="js_profile_qrcode"'])
      } else if (url.includes('yz.chsi.com.cn')) {
        const m = /<div\s+class="detail"/.exec(html)
        const inner = m?.index !== undefined ? extractDivHtml(html, m.index) : null
        paras = inner ? htmlToParagraphs(inner) : null
      }
      if (paras && paras.length >= 3) return paras
    } catch {
      /* 回退到摘要 */
    }
  }
  if (fallback) return fallback
  throw new Error('no article available')
}
