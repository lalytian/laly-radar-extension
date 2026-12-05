# Laly快讯雷达站 (`laly-radar-extension`)

[![MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-285a40.svg)](./public/manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/lalytian/laly-radar-extension?color=285a40)](https://github.com/lalytian/laly-radar-extension/releases/latest)

![Laly快讯雷达站](./docs/screenshots/promo-marquee-1400x560.png)

**Laly快讯雷达站** 是一款基于 React 19 + TypeScript + Tailwind CSS 构建的 Chrome / Chromium Side Panel（侧边栏）扩展（`v1.2.0`），将 AI 福利情报与高频浏览器生产力工作区聚合在一个轻量常驻面板中：覆盖 **三域快捷导航**（工具类 / 雷达网站导航 / 游戏类）、**按需双语对照翻译**、**IP 深度纯净度体检 & 类 Ping0 环境指纹校验**、**离线二维码工坊 & 阅后即焚极速短链**、**纯内存 2FA TOTP 算码**、**多币种订阅账单管家**、**浏览器书签管理**、**OneTab 标签收纳（含保态休眠与 Chrome 原生标签组管理）**、**原生 Tab Groups 内存冻结**、**纯本地图文便签**、**AI 热点与中转站目录**、**每日领取日历**，以及 **桌面史莱姆伴宠与统一积分游戏平台**。

> **免登录可用 · 最小按需授权**：25 大内置频道与浏览器书签、标签收纳、内存冻结、离线二维码、纯内存 2FA 算码、订阅账单、本地便签与打卡日历无需登录即可完整使用；`bookmarks`、`favicon`、`tabs`、`tabGroups`、`notifications`（`optional_permissions`）与网页翻译 `optional_host_permissions` 安装时不授予，仅在用户主动点击对应功能时按需请求；可选通过 `lalyvip.com`（OAuth 2.0 PKCE）登录跨设备同步收藏、日历、提醒、订阅与创建极速失效短链。

---

## 界面预览

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/15-three-domain-nav.png" alt="三域快捷导航与拖拽排序" /><br />
      <sub><b>三域快捷导航 · 工具 / 雷达导航 / 游戏切换与统一拖拽排序</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/16-bilingual-translate.png" alt="按需双语对照翻译" /><br />
      <sub><b>按需双语翻译 · 卡片译文、网页双语/整页替换与划词快译</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/17-ip-check-audit.png" alt="IP 深度纯净度体检与环境校验" /><br />
      <sub><b>IP 深度体检 · 6 源纯净度评分、分流检测与类 Ping0 环境指纹</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/18-qr-shortlink.png" alt="离线二维码工坊与极速失效短链" /><br />
      <sub><b>二维码 &amp; 短链 · 纯本地生成/截图识码与阅后即焚极速短链</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/19-totp-2fa-calc.png" alt="纯内存 2FA TOTP 验证码换算" /><br />
      <sub><b>纯内存 2FA 换算 · Web Crypto RFC 6238 离线算码零落盘</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/20-subscriptions-billing.png" alt="多币种订阅账单管家" /><br />
      <sub><b>订阅账单管家 · 7 币种汇率折算、扣款流水与日历提醒联动</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/08-default-channels.png" alt="默认 6 大高频频道" /><br />
      <sub><b>默认频道展示 · 精简 6 大高频工作区与新版顶栏</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/09-channel-catalog.png" alt="频道市场自选定制" /><br />
      <sub><b>频道市场 · 25 大内置模块分组勾选、排序与每日提醒静默</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/10-slime-pet.png" alt="史莱姆桌面伴宠与动效" /><br />
      <sub><b>史莱姆桌宠 · 物理弹跳、爬梯搬运快讯与配饰皮肤</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/11-claim-calendar.png" alt="每日领取日历与印章墙" /><br />
      <sub><b>领取日历 · 厂商 Logo 盖章、月度热力与永久勋章墙</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/12-tab-stash.png" alt="OneTab 风格标签收纳" /><br />
      <sub><b>标签收纳 · 保态休眠单组收纳、原生标签组纳管与打开整组</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/13-tab-freezer.png" alt="原生 Tab Groups 内存冻结" /><br />
      <sub><b>内存冻结 · 原生彩色 Tab Groups 分组、多选批量冻与唤醒</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/14-mini-games.png" alt="三大内置解压小游戏" /><br />
      <sub><b>解压小游戏 · 敲木鱼 / 武器强化打造 / 翻金寻宝 10×10</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/01-deals-radar.png" alt="全库福利雷达" /><br />
      <sub><b>全库福利雷达 · 今日必抢、AI 羊毛热点与全库搜索</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/02-ai-reset-radar.png" alt="AI 订阅重置雷达" /><br />
      <sub><b>AI 重置雷达 · 订阅额度重置与预告</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/03-third-party-rankings.png" alt="第三方权威榜单" /><br />
      <sub><b>第三方权威榜单 · Artificial Analysis / LMArena</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/04-claims-and-guides.png" alt="领取日历与永久勋章" /><br />
      <sub><b>AI / 云厂商指南 · 领取日历与永久勋章</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/05-federated-search.png" alt="双引擎联邦搜索" /><br />
      <sub><b>双引擎联邦搜索 · GitHub 中文检索 &amp; 4,300+ 全量导航</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/06-deep-pool-search.png" alt="本地池搜索与穿透原始数据库" /><br />
      <sub><b>本地池搜索 · 一键穿透原始数据库三层信号池</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/07-local-notes.png" alt="纯本地图文便签" /><br />
      <sub><b>纯本地图文便签 · 多页签 Markdown、Ctrl+V 粘贴截图与一键导出</b></sub>
    </td>
  </tr>
</table>

---

## 核心功能

- **三域快捷导航 & 统一拖拽排序（工具类 / 雷达网站导航 / 游戏类）**：
  - 顶部统一划分 **工具类**、**雷达网站导航**、**游戏类** 三域工作区（仅在勾选任意小游戏时显示「游戏类」），支持记忆上次打开域或设定冷启动默认视图；
  - 三域共用完全一致的 `34px` 导航条与抽屉交互：均支持在顶栏直接左右拖拽排序，也可展开 `全部 ▾` 切换到统一 **2 列排序视图**（拖拽、`置顶`、`前移`、`后移`）；工具启动器支持分组浏览、实时检索与自定义最多固定 **6 个** 高频工具。
- **按需双语对照翻译（L1 侧边栏 + L2 网页双语 / 替换 / 划词）**：
  - **L1 侧边栏卡片译文**：在福利线索、AI 热点、GitHub 开源热榜等卡片内按需点击即可中英对照切换；
  - **L2 网页翻译 & 快捷翻译抽屉**：通过 `activeTab`、`scripting`、右键 `contextMenus` 与按需 `optional_host_permissions`，支持 **网页双语对照**、**整页替换**、**右键划词弹窗** 与侧边栏快捷翻译抽屉；基于 `IntersectionObserver` 懒加载可见段落，关闭即清理全部注入 DOM 节点，绝不后台扫描浏览页面。
- **IP 深度纯净度体检 & 类 Ping0 浏览器环境指纹自检**：
  - 仅在打开频道或主动点击时按需检测（**零后台定时轮询**）；提供 **IP 与分流**、**环境指纹**、**常用检测站** 3 个子标签：
  - 支持 1 源基础直连 & **6 源深度交叉纯净度评分**（IPinfo、ipapi.is、ProxyCheck、AbuseIPDB、Scamalytics 等风险权重与置信度明细）；
  - 纯本地执行多出口分流对照（含国内直连探测）、WebRTC 公网/本地/mDNS 泄露探测，以及类 Ping0 时区/语音包/中文字体/Canvas 稳定性/WebDriver/HTTP `/echo` 请求头一致性评分（已自动忽略服务端第一方 Caddy `Via` 跳点）；内置 8 个常用检测站导航（Ping0、IPPure、IPLeak、BrowserLeaks 等），支持自由增删改查与恢复默认。
- **离线二维码工坊 & 极速失效短链 & 纯内存 2FA 换算**：
  - **离线二维码**：支持纯本地生成（L/M/Q/H 纠错率、一键读取当前标签页 URL、复制 PNG / 下载 PNG & SVG），并支持 `Ctrl+V` 粘贴截图或上传图片离线识码；识别到 `otpauth://` 二维码可一键跳转导入 **2FA 换算**；
  - **极速失效短链**：登录后按需在 `lalyvip.com` 创建 **阅后即焚（1 次点击即失效）** 或 **5 分钟 ~ 24 小时** 定时失效短链（内置防私网 SSRF 与防 `lalyvip.com` 自跳转死循环拦截，支持提前手动销毁）；
  - **纯内存 2FA 换算（零存储）**：基于浏览器 Web Crypto (`HMAC-SHA1/256/512`) 实时计算 RFC 6238 6/8 位 TOTP 验证码与倒计时进度条，支持 Base32 密钥与 `otpauth://` 批量多行解析；密钥绝不写入 `chrome.storage` 或上传服务器，切走或关闭频道立即擦除内存。
- **多币种订阅账单管家 & 日历/通知中心联动**：
  - 集中跟踪 AI 会员、VPS、域名与效率软件账单，实时汇率折算 **CNY / USD / EUR / GBP / JPY / HKD / SGD** 7 币种月度/年度总支出；
  - 支持「记一笔」推进续费周期与历史扣款流水记录、7 天内到期高亮、Wallos JSON 一键导入与 `.ics` 日历导出；并与 `chrome.alarms` 精准倒计时提醒、铃铛通知中心、免打扰时段联动。
- **默认 6 大高频频道 · 频道市场 25 模块自选**：
  - 首次打开默认聚焦 `福利雷达`、`浏览器书签`、`标签收纳`、`内存冻结`、`便签`、`收藏` 6 个核心工作区；
  - 点击顶栏「**频道市场**」打开抽屉，可随时勾选开启 25 个内置频道及云端动态频道，调整顺序或一键恢复默认。
- **浏览器工作区三件套（按需授权 · 本地默认零上传）**：
  - **浏览器书签**：树形展示 Chrome 书签，支持关键字检索、置顶直达、目录增删改、拖拽迁移，以及将打开标签直接拖入指定书签夹或单键星标同步至「Laly 收藏」；
  - **标签收纳（Tab Stash）**：支持 OneTab 风格批量/拖拽跨组收纳、多选批处理、URL 去重、分组锁定改名、Text/JSON 导入导出、**「打开整组」显式按钮**；默认启用 **保态休眠模式**（始终复用到单个统一的 `📦 休眠收纳` Chrome 折叠分组中冻结释放内存并保留登录态，内置「合并为 1 个并纳管」一键清理历史多 `📦` 分组、支持一键「转冷收纳」释放顶栏以及原生 Chrome 标签组「打开整组 / 整组收纳」）；
  - **内存冻结（Tab Freezer）**：同步展示 Chrome 原生彩色 **Tab Groups** 分组树，支持多选批量冻结/唤醒、跨组拖拽收纳、单击标签行直接激活唤醒网页、5~60 分钟后台自动定时冻结，以及当前页/固定页/有声页/锁定页 + 域名白名单四重智能保护；
  - 支持可选开启的 **云端脱敏快照同步**（默认关闭，开启后自动剔除内网地址与敏感 URL 参数，并可在账号抽屉中管理/下线已授权设备）。
- **统一游戏平台与三大轻量化解压小游戏**：
  - 按需开启 `敲木鱼`、`强化打造`、`翻金寻宝` 时自动展示游戏导航栏与 **游戏商城** 统一积分/筹码体系，纯本地零服务端开销。
- **灵动史莱姆桌面伴宠（可选开启，关闭零开销）**：
  - 支持视线跟随指针、爬梯搬运快讯、弹跳/空翻/拖拽抛落救援与 4 套配色/配饰皮肤。
- **双引擎联邦搜索 & 穿透原始数据库**：
  - **GitHub 中文联邦搜索** + **导航 4,300+ 全量目录联邦检索** + 直查后端 `raw_signals` / `primary_filtered_pool` / `classified_pool` 三层原始数据库；支持站外一键跳转 Google / 百度 / Bing / DuckDuckGo / GitHub。
- **25 个内置语义聚合栏目**：
  - **雷达导航域（12 个）**：`福利雷达`（7 视图含 `🔥 AI 羊毛热点`）、`AI热点`（事件聚类与高价值信号流）、`重置雷达`、`中转站`（3,700+ 站点域名/框架/测速目录）、`排行榜`、`开源热点`、`国内AI`、`海外AI`、`国内云`、`国外云`、`导航`、`博客`；
  - **工具域（9 个 + 快捷翻译）**：`浏览器书签`、`标签收纳`、`内存冻结`、`IP 检测`、`二维码 & 短链`、`2FA 换算`、`订阅账单`、`便签`、`收藏`；
  - **游戏域（4 个）**：`游戏商城`、`敲木鱼`、`强化打造`、`翻金寻宝`。
- **每日领取日历 & 纯本地图文便签**：
  - 打卡加盖厂商印章、月度热力日历与永久持有勋章；纯本地 Markdown 便签支持多页签与 `Ctrl+V` 截图粘贴，图文分别存于 `chrome.storage.local` 与 `IndexedDB`，永不上传。

---

## 安装与构建

### 方式 A：从 Chrome Web Store 安装（推荐）
> `v1.2.0` 已提交审核，审核通过后更新商店直达链接。

### 方式 B：从 GitHub Releases 下载安装包
1. 前往本仓库 [**Releases**](https://github.com/lalytian/laly-radar-extension/releases/latest) 页面下载 `laly-radar-extension-v*.zip` 并解压到任意文件夹。
2. 打开 Chrome 访问 `chrome://extensions/`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的文件夹（内含 `manifest.json`）。

### 方式 C：从源码自行构建

```bash
npm install
node scripts/check-line-limits.mjs  # 源码模块行数规范校验
npm run typecheck                   # TypeScript 严格类型检查
npm run test                        # 静态安全扫描 + 适配器契约 + 单元测试
npm run build                       # 构建生产产物到 dist/
npm run zip                         # 构建并生成 release/laly-radar-extension-v*.zip
```

> **说明**：若自行构建并在多台机器使用侧载版扩展且需要 `lalyvip.com` 云同步，需将本地生成的扩展 ID 加入自有后端 `ALLOWED_EXTENSION_IDS` 白名单。

---

## 隐私说明

- 扩展 **不会收集浏览历史**，无任何第三方广告或统计追踪 SDK；`bookmarks`、`favicon`、`tabs`、`tabGroups`、`notifications` 与网页翻译 `optional_host_permissions` 均采用按需申请，绝不后台静默扫页。
- 「便签」图文完全保存在本地浏览器（`chrome.storage.local` + `IndexedDB`）；**2FA 换算器** 密钥纯内存运算、切走即擦除、零存储落盘；**IP 检测** 仅在打开频道或手动点击时按需发起；**书签/标签云快照同步** 默认关闭，开启后自动脱敏内网地址与敏感参数。
- 仅在用户主动通过 OAuth 2.0 PKCE 登录 `lalyvip.com` 后，才会按账号隔离同步收藏、打卡记录、提醒、订阅或创建极速失效短链。
- 完整政策请参阅 [PRIVACY.md](./PRIVACY.md) 或 [docs/privacy.html](./docs/privacy.html)。

---

## 开源协议

基于 [MIT License](./LICENSE) 开源。
