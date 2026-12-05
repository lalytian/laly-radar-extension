# Privacy Policy — Laly快讯雷达站 (Laly News Radar)

_Last updated: 2026-12-05 (v1.2.0)_

## Overview

**Laly快讯雷达站 (Laly News Radar)** is a Chrome Manifest V3 Side Panel extension for browsing public AI perks, AI industry news, subscription quota reset trackers, API relay directories, third-party model leaderboards, cloud free-tier guides, Halo blog posts, open-source trending repositories, and local browser productivity tools (Bookmarks Manager, Tab Stash, Tab Freezer, Notes, and Subscriptions & Billing). You can use all public browsing, Halo blog aggregation, browser-tool, local note-taking, and local claim-calendar features **without creating an account**.

## 1. Data Stored & Processed Locally Only (Never Uploaded)

- **Local Notes & Screenshots**: All note text (`laly_radar_notes_v1`) and pasted/uploaded images (`laly_radar_note_images` in browser `IndexedDB`) remain strictly on your device and are never transmitted to any server.
- **Browser Bookmarks, Tab Stash & Tab Freezer**: Your Chrome bookmark tree, native Tab Groups, open tab metadata, pinned bookmark IDs, stashed tab groups (`laly_radar_tab_stash_*`), and Tab Freezer locks/domain whitelists/activity timestamps (`laly_radar_tab_freezer_*`, `laly_radar_tab_activity_v1`) are read and processed strictly inside your browser via Chrome extension APIs and `chrome.storage.local`. By default (`cloudSyncEnabled: false`), none of your browser tabs or bookmark trees are uploaded to any server; local-bridge reading on `https://lalyvip.com/*` stays strictly on your device.
- **Local Mini-Game Wallet (`laly_radar_game_wallet_v1`)**: Points, Wooden Fish / Mallet tiers, forged weapon state, chips, and Game Mall inventory exist purely locally in `chrome.storage.local` and are never transmitted to any remote server.
- **UI Preferences, Pet Mover & Read Cache**: Selected tabs/order (`laly_radar_ui_prefs`), optional Slime Pet settings (`laly_pet_mover_prefs_v1`), and short-lived public feed caches (including read-only Halo blog aggregation from `https://lalyvip.com/deal/api/blog/feed` with fallback to `https://halo.lalyvip.com/apis/api.content.halo.run/v1alpha1/posts`) are stored locally in `chrome.storage.local`.

## 2. Optional Account Sign-In & Cloud Sync Data

If you choose to sign in via **OAuth 2.0 PKCE** (`https://lalyvip.com/account` with Google or GitHub):

- **Account Identity**: User ID, display name, role, avatar URL, and verified email from `laly-account` (used solely to authenticate and isolate your data by `user_id`).
- **Content Favorites, Halo Posts & Watchlist Follows**: Item key, title, URL, category metadata (`laly_radar_favorites_v1`) synced with `https://lalyvip.com/account/api/favorites/*` only for items (including deals, tools, relays, or Halo blog posts) you explicitly star/save, plus tracked AI news events, reset products, and GitHub repositories synced with `/account/api/me/follows`.
- **Claim Calendar Stamps & Permanent Badges**: Service claim dates (`YYYY-MM-DD`), key, title, vendor, URL, and permanent badge state synced with `https://lalyvip.com/account/api/claims/*`.
- **Synced Preferences & Notifications**: Channel order, quiet hours, notification channel rules, and Slime Pet appearance/activity settings synced with `/account/api/me/preferences` and `/account/api/notifications/*` (bi-directional read-state sync with `https://lalyvip.com/*`).
- **Reminders & Subscriptions Ledger**: Daily/countdown reminders (`laly_radar_reminders_v1`) and multi-currency subscription items (`laly_radar_subscriptions_v1`) are stored locally in guest mode and optionally synced to `/account/api/reminders/*` and `/account/api/subscriptions/*` when signed in.
- **Opt-In Sanitized Browser Snapshots (`cloudSyncEnabled: false` by default)**: Only when you explicitly enable cross-device snapshot sync (`cloudSyncEnabled: true`) does the extension sanitize your selected bookmark folders or Tab Stash groups—skipping `chrome://`, `file://`, `localhost`, and private/CGNAT IPs (`10.x`, `172.16-31.x`, `192.168.x`, `100.64.x–100.127.x`), stripping sensitive query parameters (`token`, `code`, `key`, `secret`, etc.), and applying your configured `overflowPolicy` (`latest_2000`, `folder_only`, or `gzip_snapshot`)—before uploading to `/account/api/me/bookmarks/snapshot`. You can view or revoke authorized devices at `/account/api/me/devices` or delete all cloud snapshots in one click at any time without affecting local Chrome bookmarks.
- **User-Initiated Translation (`https://lalyvip.com/deal/api/translate`)**: 仅在用户主动触发翻译时（点击侧边栏卡片译文切换、快捷翻译、双语翻译当前页，或点击网页右键菜单「翻译选中文本 / 翻译当前页面」），将当前选中文本或当前页可见段落发送至 `https://lalyvip.com/deal/api/translate` 执行翻译，不自动扫描或后台上报浏览历史。Only when explicitly triggered by the user are the selected text or visible viewport paragraphs sent to `https://lalyvip.com/deal/api/translate` for translation; the extension never auto-scans third-party pages or uploads browsing history in the background.
- **User-Initiated IP & Network Check (`https://lalyvip.com/deal/api/ip-check`, `/deal/api/ip-check/echo`)**: 仅在用户主动打开「IP 检测」频道或手动点击「刷新基础 / 深度纯净度体检 / 查指定 IP」时向 `https://lalyvip.com/deal/api/ip-check` 发起只读检测，无任何后台自动轮询或静默上报 IP 行为；可选的「环境指纹」自检仅在用户切入该子页或点击重检时在浏览器本地内存计算，不上传服务端；用户自行配置的可选第三方 CORS 端点及自定义检测站点（`laly_radar_ip_check_sources_v1`、`laly_radar_ip_check_sites_v1`）仅存本地 `chrome.storage.local`，绝不上传至服务端或同步快照。Only when you explicitly open the IP Check channel or trigger a basic/deep check does the extension query `https://lalyvip.com/deal/api/ip-check` on demand (zero background IP polling or automatic reporting); optional browser environment fingerprint checks run strictly locally in memory on demand, and optional user-configured CORS endpoints and check-site bookmarks stay strictly local in `chrome.storage.local`.
- **Offline QR Studio, Ephemeral Shortlink (`https://lalyvip.com/deal/api/shortlink`) & Memory-Only 2FA TOTP Calculator**: 二维码生成/识图与「2FA 换算」TOTP 计算均在浏览器本地离线运行（**2FA 密钥不落盘 `chrome.storage`、切走即清、零联网上传**）；仅在用户主动点击创建或删除短链时向 `https://lalyvip.com/deal/api/shortlink` 发送目标链接，近期短链记录（`laly_radar_shortlinks_v1`）仅存本地 `chrome.storage.local`。QR generation/decoding and 2FA TOTP calculation run strictly offline in your browser (2FA secrets are never written to storage or uploaded and are wiped from memory on tab leave); shortlink requests go to `https://lalyvip.com/deal/api/shortlink` only when you explicitly create or delete a link.

## 3. Data We Do NOT Collect

- We do **not** read, monitor, or collect your browsing history across third-party websites. Page translation is strictly user-initiated via `activeTab` + `scripting` (zero `<all_urls>` global host permissions).
- `host_permissions` are strictly scoped to `https://lalyvip.com/*` and `https://halo.lalyvip.com/*`; `content_scripts` are strictly scoped to `https://lalyvip.com/*` only (zero subdomain wildcards).
- We do **not** embed third-party analytics, ads, trackers, use remote executable code (zero `eval` / `new Function`), or sell/share user data with third parties.

## 4. Permissions Explanation

| Permission | Grant Mode | Purpose |
| :--- | :--- | :--- |
| `sidePanel` | Required | Display the extension UI in Chrome's native Side Panel and open it from the toolbar icon or `https://lalyvip.com/*` quick-open bridge. |
| `storage` | Required | Persist UI preferences, cached feeds, offline favorites, local notes, stash groups, freezer settings, reminders, subscriptions, mini-game wallet, and claim calendar records. |
| `alarms` | Required | Polls `https://lalyvip.com/deal/api/plugin/pulse` (5-minute default interval, controlled by `https://lalyvip.com/plugin/channels.json`) to update the `+N` action badge; schedules one-shot CST `when` reminder alarms (`laly-reminders-check`) only when active reminders exist (0 reminders = 0 background wakeups); and runs the conditional `laly-tab-freezer-sweep` alarm only when `tabs` optional permission is granted AND `autoFreezeMinutes > 0`. |
| `identity` | Required | Run Chrome's `launchWebAuthFlow` for standard OAuth 2.0 PKCE authentication against `https://lalyvip.com/account`. |
| `activeTab` | Required | Grants temporary access to the currently active tab **only** when the user explicitly triggers bilingual page or selection translation; avoids `<all_urls>` global host access and never runs automatically in the background. |
| `scripting` | Required | Injects the local on-demand bilingual translation script (`page-translate.js`) into the user-triggered active tab to render lazy viewport translations (`<span class="laly-bi-trans">`) and the selection translation popover, and cleanly removes injected DOM nodes when toggled off. |
| `contextMenus` | Required | Adds right-click context menu entries ("Laly 翻译选中文本" and "Laly 双语翻译当前页面（开/关）") so users can explicitly invoke translation on demand. |
| `bookmarks` | Optional (On-Demand, ungranted at install) | Granted only when you authorize Bookmarks, bookmark a tab/stashed link, or export Laly Favorites to the `"Laly 收藏"` folder locally. |
| `favicon` | Optional (On-Demand, ungranted at install) | Granted with `bookmarks` to render bookmark site icons via Chrome's local `/_favicon/` API. |
| `tabs` | Optional (On-Demand, ungranted at install) | Granted only when you authorize Tab Stash or Tab Freezer to locally stash, restore, freeze (`discard`), wake, activate, and move/group open tabs. |
| `tabGroups` | Optional (On-Demand, ungranted at install) | Granted with `tabs` so Tab Freezer can display native Chrome Tab Groups and support local drag-and-drop grouping. |
| `notifications` | Optional (On-Demand, ungranted at install) | Granted only when you enable Chrome desktop popup notifications in settings; triggers coalesced alerts for deals, resets, reminders, and renewals respectful of your quiet hours. |
| `host_permissions` | Required (`https://lalyvip.com/*`, `https://halo.lalyvip.com/*`) | Read public feeds/pulse/channels, aggregate read-only Halo blog posts (`/deal/api/blog/feed` with fallback to `halo.lalyvip.com`), and sync authenticated user favorites, follows, claims, reminders, subscriptions, preferences, notifications, devices, and opt-in snapshots strictly on `lalyvip.com` and `halo.lalyvip.com`. |
| `optional_host_permissions` | Optional (On-Demand, ungranted at install: `https://*/*`, `http://*/*`) | Requested **only** when the user explicitly clicks the Side Panel's Bilingual / Replace / Snippet page-translate buttons so the extension can inject `page-translate.js` into whichever tab the user chooses without requiring right-click `activeTab`. Ungranted at install, zero background scanning, and revocable anytime in Chrome settings. |
| `content_scripts` | Required (`https://lalyvip.com/*` only) | Runs strictly on `https://lalyvip.com/*` (zero wildcard) to bridge login state, preference updates, and authorized local bridge requests between `lalyvip.com` and the Side Panel extension. |

## 5. Data Deletion & Contact

- You can sign out at any time from the top-left account drawer, revoke optional browser permissions in Chrome's extension settings, or uninstall the extension to erase all local browser storage (`chrome.storage.local` and `IndexedDB`).
- To request deletion of your cloud-synced account records, please contact the maintainer via `https://lalyvip.com/account` or open an issue on the repository.
