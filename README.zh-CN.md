# Laly快讯雷达站 (`laly-radar-extension`)

[English](./README.md) | **简体中文**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-v1.5.0-285a40?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/laly%E5%BF%AB%E8%AE%AF%E9%9B%B7%E8%BE%BE%E7%AB%99/pocnjohmlmkiikbecikcaffcdigeonjg)
[![MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-285a40.svg)](./public/manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/lalytian/laly-radar-extension?color=285a40)](https://github.com/lalytian/laly-radar-extension/releases/latest)

![Laly快讯雷达站](./docs/screenshots/promo-marquee-1400x560.png)

**Laly快讯雷达站（Laly Radar）** 是一款基于 **React 19 + TypeScript 5.8 + Tailwind CSS v4** 构建的 Chrome / Chromium Side Panel（侧边栏）扩展（最新完整发行版 **`v1.5.0`**，已发布至 [GitHub Releases](https://github.com/lalytian/laly-radar-extension/releases/latest) 与 [官网直连下载页](https://lalyvip.com/plugin/install)；本仓库主分支为 MIT 开源核心版源码），将 AI 行业情报、主流模型与云厂商动态、以及高频浏览器开发者效率工具聚合在一个轻量常驻面板中：覆盖 **三域快捷导航**、**按需双语对照翻译**、**IP/DNS/WebRTC 网络与环境诊断**、**离线二维码工坊 & 限时短链**、**纯内存 RFC 6238 2FA TOTP 算码**、**多币种订阅账单管家**、**浏览器书签管理**、**OneTab 标签收纳**、**Chrome 原生 Tab Groups 内存冻结**、**纯本地图文 Markdown 便签**、**AI 热点与开源趋势追踪**。

> **免登录可用 · 最小按需授权**：25 个内置频道与浏览器书签、标签收纳、内存冻结、离线二维码、纯内存 2FA 算码、订阅账单与本地便签无需登录即可完整使用；`bookmarks`、`favicon`、`tabs`、`tabGroups`、`notifications`（`optional_permissions`）与网页翻译 `optional_host_permissions` 安装时不授予，仅在用户主动点击对应功能时按需请求；可选通过 `lalyvip.com`（OAuth 2.0 PKCE）登录跨设备同步收藏、日历、提醒与订阅。

---

## 安装与构建

### 方式 A：从 Chrome Web Store 安装（推荐）
- 前往 [**Chrome Web Store — Laly快讯雷达站**](https://chromewebstore.google.com/detail/laly%E5%BF%AB%E8%AE%AF%E9%9B%B7%E8%BE%BE%E7%AB%99/pocnjohmlmkiikbecikcaffcdigeonjg) 一键安装（`v1.5.0` 同步提交审核中），或前往 [**官网直连下载页**](https://lalyvip.com/plugin/install) 获取国内直连包。

### 方式 B：从 GitHub Releases 下载安装包
1. 前往本仓库 [**Releases**](https://github.com/lalytian/laly-radar-extension/releases/latest) 页面下载 `laly-radar-extension-v*.zip` 并解压。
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

---

## 隐私说明

- 扩展 **不会收集浏览历史**，无任何第三方广告或统计追踪 SDK；`bookmarks`、`favicon`、`tabs`、`tabGroups`、`notifications` 与网页翻译 `optional_host_permissions` 均采用按需申请，绝不后台静默扫页。
- 「便签」图文完全保存在本地浏览器（`chrome.storage.local` + `IndexedDB`）；**2FA 换算器** 密钥纯内存运算、切走即擦除、零落盘；**IP 诊断** 仅在打开频道或手动点击时按需发起；**书签/标签云快照同步** 默认关闭。
- 完整政策请参阅 [PRIVACY.md](./PRIVACY.md) 或 [docs/privacy.html](./docs/privacy.html)。

---

## 开源协议

基于 [MIT License](./LICENSE) 开源。
