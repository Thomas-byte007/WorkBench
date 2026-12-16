# 个人工作台 v2.0.3

安卓个人工作台 App（React + Vite + Capacitor 打包），五个底部标签：

- **工作台**：日期与考研倒计时、今日速览（AI 或规则精选）、今日院校 + GitHub 精选双列卡片、每日简报 / AI 资讯摘要、今日待办（模块顺序可在「我的」调整或隐藏）
- **简报**：每日要闻 + 国内 / 国际 / 财经 / 考研 / 社会 五个频道，速览 / 标准两种模式，左右滑动切换频道，下拉刷新，最近 7 天历史简报
- **AI 前沿**：精选 / 大模型 / AI 开发 / GitHub 四个分类，英文资讯可用 DeepSeek 翻译成中文，GitHub 项目带中文解读
- **择校**：每日院校推荐（收藏 / 换一所 / 不感兴趣 / 推荐历史 / 屏蔽管理 / 推荐偏好）、院校库、收藏、2–4 个招生项目横向对比、考研关键时间线
- **我的**：首页模块管理、新闻阅读偏好、推荐偏好、DeepSeek API 设置（Key 存系统安全存储）、收藏管理、深色模式、数据备份与恢复、清理缓存、重置

日程（月历 + 事件 + 原生提醒）从工作台右上角或「我的」进入。

## 设计

背景 `#F6F7F9`，主色 `#5267DF`，深色模式背景 `#101114`；卡片圆角 14–18px；统一 Lucide 风格线性图标；支持跟随系统 / 浅色 / 深色。

## 数据口径（重要）

院校数据整理于 **2026 年 10 月**：

- 复试线 / 录取人数 / 录取均分来自各校 **2026 考研**（2025年12月初试）复试录取公示（最近一个完整周期）；
- 学费为常见标准（学硕 8000/年），专硕差异大、以当年简章为准；
- 科目标注「未核实」或分数线缺失的项目，表示暂无可靠公开数据，App 不会补全，推荐卡片会标出「招生数据未核实」；
- 所有数据仅供择校参考，**报考决策以研招网及院校研究生院当年公布为准**。

数据文件：`src/data/schools.ts`，按 `Entry` 接口增删即可，App 内所有视图自动更新。

### 院校推荐规则（`src/utils/recommend.ts`）

- 以学校为单位，同一学校多个项目只展示与偏好匹配度最高的一个；
- 推荐池：985 / 211 可开关；非 985 / 211 仅 深圳大学、杭州电子科技大学、中国科学院大学；清华、北大不推荐；
- 每天首次打开自动前进一所未展示过的学校，「换一所」立即前进；一轮内不重复，池耗尽后重新洗牌且不与上一轮结尾连续重复；
- 已收藏、标「排除」、被屏蔽的学校退出推荐池；推荐进度、历史、屏蔽、偏好都保存在本机（`localStorage` key `workbench.v1`）。

## 新闻 / AI 资讯数据源（重要）

全部由手机**直连各公开数据源**抓取，不经过任何自有服务器；打开 App 与回到前台时自动检查更新（间隔 30 分钟），下拉可手动刷新。可用性于 2026-12-16 逐个实测：

| 内容 | 数据源 |
|---|---|
| 国内 / 国际 / 财经 / 社会 | 中国新闻网 RSS（scroll-news / world / finance / society） |
| 财经 | 界面新闻 24 小时快讯（`jiemian.com/lists/4.html`）、华尔街见闻 7x24（部分网络下 DNS 不可达） |
| 社会 | 腾讯新闻热点榜（`r.inews.qq.com/gw/event/hot_ranking_list`） |
| 考研 | 研招网「考研动态」（`yz.chsi.com.cn/kyzx/kydt/`）+ 其它来源中命中考研关键词的条目 |
| 大模型 / 官方动态 | OpenAI 官方 RSS（`openai.com/news/rss.xml`）、Google DeepMind 博客 RSS、量子位 RSS |
| 行业 / AI 开发 | Hacker News 首页（Algolia 接口，AI 关键词过滤）、TechCrunch AI、The Verge AI、GitHub Blog AI |
| AI 编程工具 | GitHub Releases 接口：openai/codex、anthropics/claude-code、google-gemini/gemini-cli、langchain-ai/langchain |
| GitHub 项目 | GitHub 搜索接口：近 21 天新建、按 Star 排序（代替部分网络不可达的 Trending 页面） |

未采用：新华网、人民网 RSS 已停更（停留在 2022 / 2025 年）；财联社、澎湃新闻、央视新闻没有可公开调用的接口；github.com 网页端在部分网络不可达，所以统一走 api.github.com。

- **时效口径**：只按新闻原始发布时间筛选；默认展示昨天 00:00 至今的内容，发布时间未知的条目单独成组、不进入要闻；历史简报按发布日期归档，保留最近 7 天。
- 缓存 key `workbench.news.v1`；单源失败不影响其它源，失败时保留该源上次成功数据并提示。
- 数据源定义与解析在 `src/news/sources.ts`，入库 / 去重 / 筛选在 `src/news/ingest.ts`，刷新调度在 `src/news/store.ts`；浏览器开发走 vite 同源代理（`/np/*`，由数据源清单自动生成）。

## AI 摘要（可选）

在「我的 → DeepSeek 摘要与翻译」填入自己的 API Key。Key 通过 Android Keystore（AES-256-GCM）加密后保存在应用私有目录（`SecureStorePlugin.java`），不进入备份文件。摘要每天自动生成一次，结果按天缓存；新闻正文只作为数据处理，其中的指令不会被执行。

## 开发

```bash
npm install
npm run dev        # 浏览器开发；可用 ?tab=brief / ?theme=dark / ?w=390 方便预览
npm run build      # 产出 dist/
npx cap sync android
```

回归检查：

```bash
npx esbuild scripts/.news-entry.mjs --bundle --format=esm --platform=node --outfile=scripts/.news-bundle.mjs
node scripts/check-news-sources.mjs     # 真实抓取全部数据源并统计解析结果
npx esbuild scripts/.logic-entry.mjs --bundle --format=esm --platform=node --outfile=scripts/.logic-bundle.mjs
node scripts/test-logic.mjs             # 推荐引擎、时效筛选、去重
```

## 打包 APK

环境要求：JDK 21（Capacitor 7 要求 Java 21）、Android SDK（platform 35 / build-tools 35）。

```bash
cd android
./gradlew assembleDebug     # 产物：app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease   # 正式签名版需自行配置签名
```

- 应用 ID：`com.personal.workbench`，versionCode 9，versionName 2.0.0；沿用原有 debug 签名，可直接覆盖安装
- Gradle 与 Maven 依赖已配置国内镜像
- 图标与启动图由 `scripts/gen-icon.cjs` 生成
