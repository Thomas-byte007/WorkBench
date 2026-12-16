import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { PROXY_HOSTS } from './src/news/sources'

// 浏览器开发时，新闻 / GitHub 数据源经 vite 同源代理转发；原生 App 走 CapacitorHttp 直连，不经过代理。
// 代理列表由数据源清单自动生成，新增数据源无需再改这里。
const proxy = Object.fromEntries(
  Object.entries(PROXY_HOSTS).map(([host, key]) => [
    `/np/${key}`,
    {
      target: `https://${host}`,
      changeOrigin: true,
      rewrite: (p: string) => p.replace(new RegExp(`^/np/${key}`), ''),
    },
  ]),
)

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true, proxy },
})
