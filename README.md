# Laly快讯雷达站 (`laly-radar-extension`)

[![MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-285a40.svg)](./public/manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/lalytian/laly-radar-extension?color=285a40)](https://github.com/lalytian/laly-radar-extension/releases/latest)

![Laly快讯雷达站](./docs/screenshots/promo-marquee-1400x560.png)

**Laly快讯雷达站** 是一款基于 React 19 + TypeScript + Tailwind CSS 构建的 Chrome / Chromium Side Panel（侧边栏）扩展，将实时 AI 福利情报、AI 热点与订阅重置追踪、权威榜单、GitHub 开源热点，与可自由编排的浏览器书签、OneTab 风格标签收纳、原生 Tab Groups 内存冻结、每日领取日历、桌面史莱姆伴宠及轻量化解压小游戏集于一栏。

> **免登录可用 · 按需云同步**：18 大模块全部本地与公开功能无需登录即可完整使用；`bookmarks`、`favicon`、`tabs`、`tabGroups` 均声明在 `optional_permissions` 按需授权，纯本地运行不上传标签页或书签树；可选通过 `lalyvip.com`（Google / GitHub OAuth PKCE）登录，将个人收藏、每日领取记录与永久勋章跨设备云同步。

---

## 界面预览

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/08-default-channels.png" alt="默认 6 大高频频道" /><br />
      <sub><b>1. 默认频道展示 · 精简 6 大高频工作区与新版顶栏</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/09-channel-catalog.png" alt="频道市场自选定制" /><br />
      <sub><b>2. 频道市场 · 18 大模块六分组勾选、排序与每日提醒静默</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/10-slime-pet.png" alt="史莱姆桌面伴宠与动效" /><br />
      <sub><b>3. 史莱姆桌宠 · 物理弹跳、爬梯搬运快讯与配饰皮肤</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/11-claim-calendar.png" alt="每日领取日历与印章墙" /><br />
      <sub><b>4. 领取日历 · 厂商 Logo 盖章、月度热力与永久勋章墙</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/12-tab-stash.png" alt="OneTab 风格标签收纳" /><br />
      <sub><b>5. 标签收纳 · 多选批处理、防关窗兜底与分组锁定恢复</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/13-tab-freezer.png" alt="原生 Tab Groups 内存冻结" /><br />
      <sub><b>6. 内存冻结 · 原生彩色 Tab Groups 分组、多选批量冻与唤醒</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/14-mini-games.png" alt="三大内置解压小游戏" /><br />
      <sub><b>7. 解压小游戏 · 敲木鱼 / 武器强化打造 / 翻金寻宝 10×10</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/02-ai-reset-radar.png" alt="AI 订阅重置雷达" /><br />
      <sub><b>8. AI 重置雷达 · 订阅额度重置与预告</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/03-third-party-rankings.png" alt="第三方权威榜单" /><br />
      <sub><b>9. 第三方权威榜单 · Artificial Analysis / LMArena</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/05-federated-search.png" alt="双引擎联邦搜索" /><br />
      <sub><b>10. 双引擎联邦搜索 · GitHub 中文检索 &amp; 4,300+ 全量导航</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/06-deep-pool-search.png" alt="本地池搜索与穿透原始数据库" /><br />
      <sub><b>11. 本地池搜索 · 一键穿透原始数据库三层信号池</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/07-local-notes.png" alt="纯本地图文便签" /><br />
      <sub><b>12. 纯本地图文便签 · 多页签 Markdown、Ctrl+V 粘贴截图与导出</b></sub>
    </td>
  </tr>
</table>

---

## 核心功能

- **默认 6 大高频频道 · 频道市场 18 模块自选**：
  - 首次打开默认聚焦 `福利雷达`、`浏览器书签`、`标签收纳`、`内存冻结`、`便签`、`收藏` 六个高频工作区；顶栏自适应单行展示 **Laly 门户** 与 **GitHub** 快捷入口；
  - 点击顶栏「**频道市场**」打开六大分类抽屉，可随时勾选开启 18 个频道中的任意模块、调整顺序或一键恢复默认（10 秒无操作自动收起）；频道市场图标采用温和单次脉冲动效提示发现，用户每日点击一次后当日自动静默不再闪烁。
- **灵动史莱姆桌面伴宠（可选开启，关闭零开销）**：
  - 顶栏一键开关召唤软萌史莱姆：视线跟随光标、收到新快讯或触发演示时沿梯子往返「新快讯 → 已入库」并弹出提示气泡；
  - 支持左键弹跳、双击后空翻、拖拽抛落（触发降落伞/无人机/落叶/英雄着陆等救援动作）、炫彩粒子画布，以及右键切换 4 套果冻配色与 4 款配饰（默认关闭，关闭后零内存/零渲染开销）。
- **每日领取日历 & 厂商 Logo 永久勋章墙**：
  - 点击福利/AI/云卡片链接或「今日去领」自动加盖当日厂商印章，顶栏角标实时显示今日已领数；
  - 日历视图支持查看月度打卡热力与连续打卡天数、选中历史日期手动补签或撤销，支持将 Oracle Cloud Always Free / Cloudflare 等长期权益一键点亮金色双环 **永久持有勋章**。
- **浏览器工作区三件套（按需授权 · 100% 本地处理）**：
  - **浏览器书签**：树形展示 Chrome 书签，支持关键字检索、置顶直达、目录增删改与单键星标同步至「Laly 收藏」；
  - **标签收纳（Tab Stash）**：OneTab 风格一键收纳其余/全部标签（内置安全空白页防关窗兜底），支持**多选复选框与点击快速切换选中**批量恢复/收藏/移除、分组锁定改名、URL 自动去重与文本/JSON 导入导出；
  - **内存冻结（Tab Freezer）**：同步展示 Chrome 原生彩色 **Tab Groups** 分组树，支持**多选批量冻结/唤醒**、跨组拖拽收纳、单击标签行直接激活并唤醒网页、5~60 分钟后台自动定时冻结，以及当前页/固定页/有声页/锁定页 + 域名白名单四重保护。
- **三大轻量化解压小游戏**：
  - 按需开启 `敲木鱼`（多皮肤、自定义功德飘字、自动连敲与合成音效）、`强化打造`（+0~+15 经典武器强化、垫子仪式、保护券与烟花特效）、`翻金寻宝`（筹码升阶扩图至 10×10、护盾/雷达/拆弹事件格、Lv.2+ 防单格连刷隐形衰减与连败保护）。
- **实时 AI 福利情报 ·「🔥 AI 热点」折叠卡片 · 双引擎联邦与穿透搜索**：
  - 覆盖 **福利雷达**（`福利线索` / `🔥 AI 热点` 紧凑折叠卡片 / `原始数据` / `今日必抢`）、`重置雷达`、`开源热点`、`排行榜`、`国内/海外 AI 与云指南`、`导航`（含 4,300+ 全量站点与 GitHub 中文联邦搜索）与 **穿透原始池** 三层信号直查。
- **纯本地图文便签 & 后台更新提醒**：
  - 支持多便签页签 Markdown、`Ctrl+V` 直接粘贴剪贴板截图（`chrome.storage.local` + `IndexedDB` 永不上传云端）与全文导出；`chrome.alarms` 每 5 分钟轻量检查最新必抢线索并更新 `+N` 角标。

---

## 安装与构建

### 方式 A：从 Chrome Web Store 安装（推荐）
> 上架审核通过后补充商店安装链接。

### 方式 B：从 GitHub Releases 下载安装包
1. 前往本仓库 [**Releases**](https://github.com/lalytian/laly-radar-extension/releases/latest) 页面下载 `laly-radar-extension-v*.zip` 并解压到任意文件夹。
2. 打开 Chrome 访问 `chrome://extensions/`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的文件夹（内含 `manifest.json`）。

### 方式 C：从源码自行构建

```bash
npm install
npm run typecheck   # TypeScript 严格类型检查
npm run test        # 静态安全扫描 + 适配器契约测试
npm run build       # 构建生产产物到 dist/
npm run zip         # 构建并生成 release/laly-radar-extension-v*.zip
```

> **说明**：若自行构建并在多台机器使用侧载版扩展且需要 `lalyvip.com` 云同步，需将本地生成的扩展 ID 加入自有后端 `ALLOWED_EXTENSION_IDS` 白名单。

---

## 隐私说明

- 扩展 **不会收集浏览历史**，无任何第三方广告或统计追踪 SDK。
- 「便签」文字与图片完全保存在本地浏览器（`chrome.storage.local` + `IndexedDB`），永不上传服务器。
- 仅在用户主动通过 OAuth PKCE 登录 `lalyvip.com` 后，才会按账号隔离同步收藏列表与领取日历记录。
- 完整政策请参阅 [PRIVACY.md](./PRIVACY.md) 或 [docs/privacy.html](./docs/privacy.html)。

---

## 开源协议

基于 [MIT License](./LICENSE) 开源。
