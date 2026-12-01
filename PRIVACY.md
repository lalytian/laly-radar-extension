# Privacy Policy — Laly快讯雷达站 (Laly News Radar)

_Last updated: 2026-12-02 (v1.0.8)_

## Overview

**Laly快讯雷达站 (Laly News Radar)** is a Chrome Manifest V3 Side Panel extension for browsing public AI perks, subscription quota reset trackers, third-party model leaderboards, cloud free-tier guides, open-source trending repositories, and local browser productivity tools (Bookmarks Manager, Tab Stash, Tab Freezer, and Notes). You can use all browsing, browser-tool, local note-taking, and local claim-calendar features **without creating an account**.

## 1. Data Stored & Processed Locally Only (Never Uploaded)

- **Local Notes & Screenshots**: All note text (`laly_radar_notes_v1`) and pasted/uploaded images (`laly_radar_note_images` in browser `IndexedDB`) remain strictly on your device and are never transmitted to any server.
- **Browser Bookmarks, Tab Stash & Tab Freezer**: Your Chrome bookmark tree, native Tab Groups, open tab metadata, pinned bookmark IDs, stashed tab groups (`laly_radar_tab_stash_*`), and freezer locks/domain whitelists/activity timestamps (`laly_radar_tab_freezer_*`, `laly_radar_tab_activity_v1`) are read and processed strictly inside your browser via Chrome extension APIs and `chrome.storage.local`. None of your browser tabs or bookmark trees are ever uploaded automatically or in bulk.
- **UI Preferences, Pet Mover & Read Cache**: Selected tabs/order (`laly_radar_ui_prefs`), optional Slime Pet settings (`laly_pet_mover_prefs_v1`), and short-lived public feed caches are stored locally in `chrome.storage.local`.

## 2. Optional Account Sign-In & Cloud Sync Data

If you choose to sign in via **OAuth PKCE** (`https://lalyvip.com/account` with Google or GitHub):

- **Account Identity**: User ID, display name, role, avatar URL, and verified email from `laly-account` (used solely to authenticate and isolate your data by `user_id`).
- **Content Bookmarks & GitHub Watchlist**: Item key, title, URL, category metadata (`laly_radar_favorites_v1`) synced with `https://lalyvip.com/account/api/favorites/*` only for items you explicitly star/save to Laly Favorites.
- **Claim Calendar Stamps & Permanent Badges**: Service claim dates (`YYYY-MM-DD`), key, title, vendor, URL, and permanent badge state synced with `https://lalyvip.com/account/api/claims/*`.

## 3. Data We Do NOT Collect

- We do **not** read, monitor, or collect your browsing history across third-party websites.
- `host_permissions` and `content_scripts` are strictly scoped to `https://lalyvip.com/*` and `https://halo.lalyvip.com/*`.
- We do **not** embed third-party analytics, ads, trackers, or sell/share user data with third parties.

## 4. Permissions Explanation

| Permission | Grant Mode | Purpose |
| :--- | :--- | :--- |
| `sidePanel` | Required | Display the extension UI in Chrome's native Side Panel. |
| `storage` | Required | Persist UI preferences, cached feeds, offline favorites, local notes, stash groups, freezer settings, and claim calendar records. |
| `alarms` | Required | Poll `https://lalyvip.com/deal/api/deals?must_grab=1` every 5 minutes to update the `+N` action badge, and optionally run auto-freeze sweeps after `tabs` is granted. |
| `identity` | Required | Run Chrome's `launchWebAuthFlow` for standard OAuth 2.0 PKCE authentication against `lalyvip.com`. |
| `bookmarks` | Optional (On-Demand) | Granted only when you authorize Bookmarks, bookmark a tab/stashed link, or export Laly Favorites to the `"Laly 收藏"` folder locally. |
| `favicon` | Optional (On-Demand) | Granted with `bookmarks` to render bookmark site icons via Chrome's local `/_favicon/` API. |
| `tabs` | Optional (On-Demand) | Granted only when you authorize Tab Stash or Tab Freezer to locally stash, restore, freeze (`discard`), wake, activate, and move/group open tabs. |
| `tabGroups` | Optional (On-Demand) | Granted with `tabs` so Tab Freezer can display native Chrome Tab Groups and support local drag-and-drop grouping. |
| `host_permissions` | Required | Read public feeds and sync authenticated user favorites/claims strictly on `lalyvip.com` and `halo.lalyvip.com`. |

## 5. Data Deletion & Contact

- You can sign out at any time from the top-left account drawer, revoke optional browser permissions in Chrome's extension settings, or uninstall the extension to erase all local browser storage (`chrome.storage.local` and `IndexedDB`).
- To request deletion of your cloud-synced account records, please contact the maintainer via `https://lalyvip.com/account` or open an issue on the GitHub repository.
