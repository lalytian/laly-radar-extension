# Privacy Policy — Laly快讯雷达站 (Laly News Radar)

_Last updated: 2026-11-27_

## Overview

**Laly快讯雷达站 (Laly News Radar)** is a Chrome Manifest V3 Side Panel extension for browsing public AI perks, subscription quota reset trackers, third-party model leaderboards, cloud free-tier guides, open-source trending repositories, and personal notes. You can use all browsing, local note-taking, and local claim-calendar features **without creating an account**.

## 1. Data Stored Locally Only (Never Uploaded)

- **Local Notes & Screenshots**: All note text (`laly_radar_notes_v1`) and pasted/uploaded images (`laly_radar_note_images` in browser `IndexedDB`) remain strictly on your device and are never transmitted to any server.
- **UI Preferences & Read Cache**: Selected tab/sort/language preferences (`laly_radar_ui_prefs`) and short-lived public feed caches are stored locally in `chrome.storage.local`.

## 2. Optional Account Sign-In & Cloud Sync Data

If you choose to sign in via **OAuth PKCE** (`https://lalyvip.com/account` with Google or GitHub):

- **Account Identity**: User ID, display name, role, avatar URL, and verified email from `laly-account` (used solely to authenticate and isolate your data by `user_id`).
- **Content Bookmarks & GitHub Watchlist**: Item key, title, URL, category metadata (`laly_radar_favorites_v1`) synced with `https://lalyvip.com/account/api/favorites/*`.
- **Claim Calendar Stamps & Permanent Badges**: Service claim dates (`YYYY-MM-DD`), key, title, vendor, URL, and permanent badge state synced with `https://lalyvip.com/account/api/claims/*`.

## 3. Data We Do NOT Collect

- We do **not** read, monitor, or collect your browsing history across third-party websites.
- `host_permissions` and `content_scripts` are strictly scoped to `https://lalyvip.com/*` and `https://halo.lalyvip.com/*`.
- We do **not** embed third-party analytics, ads, trackers, or sell/share user data with third parties.

## 4. Permissions Explanation

| Permission | Purpose |
| :--- | :--- |
| `sidePanel` | Display the extension UI in Chrome's native Side Panel. |
| `storage` | Persist UI preferences, cached feeds, offline bookmarks, local notes, and claim calendar records. |
| `alarms` | Poll `https://lalyvip.com/deal/api/deals?must_grab=1` every 5 minutes to update the `+N` action badge. |
| `identity` | Run Chrome's `launchWebAuthFlow` for standard OAuth 2.0 PKCE authentication against `lalyvip.com`. |
| `host_permissions` | Read public feeds and sync authenticated user bookmarks/claims strictly on `lalyvip.com` and `halo.lalyvip.com`. |

## 5. Data Deletion & Contact

- You can sign out at any time from the top-left account drawer or uninstall the extension to erase all local browser storage (`chrome.storage.local` and `IndexedDB`).
- To request deletion of your cloud-synced account records, please contact the maintainer via `https://lalyvip.com/account` or open an issue on the GitHub repository.
