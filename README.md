# Laly Radar (`laly-radar-extension`)

**English** | [简体中文](./README.zh-CN.md)

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-v1.5.0-285a40?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/laly%E5%BF%AB%E8%AE%AF%E9%9B%B7%E8%BE%BE%E7%AB%99/pocnjohmlmkiikbecikcaffcdigeonjg)
[![MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-285a40.svg)](./public/manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/lalytian/laly-radar-extension?color=285a40)](https://github.com/lalytian/laly-radar-extension/releases/latest)

![Laly Radar Side Panel](./docs/screenshots/promo-marquee-1400x560.png)

**Laly Radar** is an open-source Chrome / Chromium **Manifest V3 Side Panel** extension built with **React 19, TypeScript 5.8, Vite 6, Zustand 5, and Tailwind CSS v4**. Paired with the web portal at [lalyvip.com](https://lalyvip.com), it combines real-time AI industry intelligence, model benchmark & pricing radar, bilingual reading translation, network diagnostics, and browser workspace tools in a single lightweight side panel.

> **Open-Source Core & Full Releases**: The `main` branch hosts the MIT-licensed open-source core (`v1.2.0`). For the latest full packaged release (**`v1.5.0`**, including per-device Privacy Vault Lock, 2FA/OTA unlock, unified `我的 → 设置与权限`, local/cloud bookmarks & tab stash split, domain lookup, and enhanced bilingual translation), download directly from [**GitHub Releases**](https://github.com/lalytian/laly-radar-extension/releases/latest), [**lalyvip.com/plugin/install**](https://lalyvip.com/plugin/install), or the [**Chrome Web Store**](https://chromewebstore.google.com/detail/laly%E5%BF%AB%E8%AE%AF%E9%9B%B7%E8%BE%BE%E7%AB%99/pocnjohmlmkiikbecikcaffcdigeonjg).

> **Local-first & least-privilege by design**: Core workspaces (bookmarks, tab stash, native Tab Groups memory freezer, offline QR tools, in-memory RFC 6238 TOTP calculator, multi-currency subscription ledger, and local Markdown notes) run without sign-in. Sensitive Chrome APIs (`bookmarks`, `favicon`, `tabs`, `tabGroups`, `notifications`) and webpage translation host access use `optional_permissions` / `optional_host_permissions` and are requested strictly on demand. Optional cloud sync connects to [lalyvip.com](https://lalyvip.com) via **OAuth 2.0 PKCE**.

---

## Key Capabilities

### 1. AI Intelligence & Developer Radar
- **AI Industry News & Event Clustering**: Live stream of AI releases, model launches, and structured daily briefings synced with [lalyvip.com](https://lalyvip.com).
- **LLM Benchmarks & Cloud Provider Guides**: Quick-reference views for third-party model leaderboards (Artificial Analysis / LMArena), API pricing comparisons, GitHub open-source trending repos, and developer resource directories.
- **Federated Search**: Unified search across GitHub repositories, 4,300+ curated developer links, and multi-layer intelligence feeds from the side panel.

### 2. On-Demand Bilingual Translation (L1 + L2)
- **Side Panel Card Translation**: One-click bilingual toggle for AI news and GitHub trending cards.
- **Webpage Bilingual / Full-Page / Selection Translation**: Uses `activeTab`, `scripting`, `contextMenus`, and on-demand `optional_host_permissions` with `IntersectionObserver` lazy paragraph rendering. Toggling off removes all injected DOM nodes cleanly with zero background scanning.

### 3. Developer & Network Diagnostics
- **On-Demand IP, DNS & WebRTC Diagnostics**: Strictly user-initiated (zero background polling). Supports multi-source IP risk/purity scoring, split-routing checks, WebRTC local/public/mDNS leak checks, and browser environment consistency inspection.
- **Offline QR Studio & Expiring Short Links**: Client-side QR generation (PNG/SVG export, L/M/Q/H error correction), `Ctrl+V` screenshot QR decoding (`jsqr`), direct `otpauth://` handoff, and optional expiring short links with SSRF guards.
- **Zero-Storage In-Memory 2FA (RFC 6238 TOTP)**: Real-time 6/8-digit `HMAC-SHA1/256/512` TOTP generation via browser **Web Crypto API**. Secrets stay strictly in memory—never persisted to `chrome.storage` or sent over the network—and are wiped on view exit.

### 4. Browser Productivity Workspace
- **Native Tab Groups Memory Freezer**: Tree view of Chrome's native colored Tab Groups with batch discard/wake, drag-and-drop grouping, scheduled auto-freeze (5–60 min), and four-layer protection (active, pinned, audible, domain allowlist).
- **OneTab-Style Tab Stash**: Batch session stashing with deduplication, Text/JSON import/export, and state-preserving collapsed group hibernation.
- **Bookmarks, Subscription Ledger & Local Notes**: Tree bookmark organizer, 7-currency developer subscription tracker (`CNY/USD/EUR/GBP/JPY/HKD/SGD` with `.ics` export and `chrome.alarms` reminders), and local-only multi-tab Markdown notes (`chrome.storage.local` + `IndexedDB` for pasted screenshots).

---

## Interface Preview

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/15-three-domain-nav.png" alt="Three-Domain Navigation" /><br />
      <sub><b>Three-Domain Workspace Navigation &amp; Drag-and-Drop Ordering</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/16-bilingual-translate.png" alt="Bilingual Webpage Translation" /><br />
      <sub><b>On-Demand Bilingual Webpage &amp; Selection Translation</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/17-ip-check-audit.png" alt="Network and WebRTC Diagnostics" /><br />
      <sub><b>On-Demand IP, Split-Routing &amp; WebRTC Environment Diagnostics</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/19-totp-2fa-calc.png" alt="In-Memory RFC 6238 TOTP Calculator" /><br />
      <sub><b>Zero-Storage Web Crypto RFC 6238 TOTP Calculator</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/13-tab-freezer.png" alt="Native Tab Groups Memory Freezer" /><br />
      <sub><b>Native Chrome Tab Groups Memory Freezer &amp; Batch Controls</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/20-subscriptions-billing.png" alt="Multi-Currency Subscription Tracker" /><br />
      <sub><b>Multi-Currency Developer Subscription &amp; Renewal Tracker</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/03-third-party-rankings.png" alt="LLM Leaderboards" /><br />
      <sub><b>LLM Benchmarks &amp; Model Capability Radar</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/07-local-notes.png" alt="Local Markdown Notes" /><br />
      <sub><b>Local-Only Multi-Tab Markdown Notes (IndexedDB Screenshots)</b></sub>
    </td>
  </tr>
</table>

---

## Tech Stack & Engineering Guardrails

- **UI & State**: React 19.1, TypeScript 5.8 (strict), Vite 6, Tailwind CSS v4, Zustand 5, `@floating-ui/react`, `motion`
- **Extension Platform**: Chrome Manifest V3 (`sidePanel`, `service_worker`, `optional_permissions`, `optional_host_permissions`, `chrome.alarms`, OAuth 2.0 PKCE)
- **Verification**: Vitest unit & adapter contract suite, static security scan, and automated module line-limit checks (`scripts/check-line-limits.mjs`)

---

## Installation & Build

### Option A: Chrome Web Store (Recommended)
Install directly from the [**Chrome Web Store**](https://chromewebstore.google.com/detail/laly%E5%BF%AB%E8%AE%AF%E9%9B%B7%E8%BE%BE%E7%AB%99/pocnjohmlmkiikbecikcaffcdigeonjg) (currently live at `v1.2.1`; `v1.3.x` in review).

### Option B: GitHub Releases
1. Download `laly-radar-extension-v*.zip` from [**Releases**](https://github.com/lalytian/laly-radar-extension/releases/latest) and extract it.
2. Open `chrome://extensions/`, enable **Developer mode**, and click **Load unpacked**.

### Option C: Build from Source

```bash
npm install
node scripts/check-line-limits.mjs  # Enforce modular file-size limits
npm run typecheck                   # Strict TypeScript check
npm run test                        # Static security scan + contract & unit tests
npm run build                       # Production bundle -> dist/
npm run zip                         # Package release zip -> release/
```

---

## Privacy & Security

- **No browsing-history collection**, no third-party analytics or ad SDKs.
- All elevated browser permissions and translation host permissions are requested strictly on demand when the user activates the corresponding feature.
- Local notes stay in `chrome.storage.local` + `IndexedDB`; TOTP secrets exist strictly in volatile memory; optional bookmark/tab cloud sync is off by default and strips private-network URLs and sensitive query parameters.
- See [PRIVACY.md](./PRIVACY.md) and [docs/privacy.html](./docs/privacy.html) for full details.

---

## Related Projects

- **Web Portal**: [lalyvip.com](https://lalyvip.com) — Bilingual AI industry news, LLM API pricing & capability comparisons, GitHub trending tracker, and developer directory
- **Engineering Blog**: [halo.lalyvip.com](https://halo.lalyvip.com) — Technical deep dives and architecture notes

---

## License

Released under the [MIT License](./LICENSE).
