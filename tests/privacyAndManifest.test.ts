import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Chrome Web Store compliance, privacy parity & repo hygiene (AC-1, AC-4)', () => {
  it('enforces exact least-privilege manifest permissions and content_scripts origin matching', () => {
    const manifest = JSON.parse(readText('public/manifest.json')) as {
      manifest_version: number;
      version: string;
      permissions: string[];
      optional_permissions: string[];
      host_permissions: string[];
      optional_host_permissions?: string[];
      content_scripts: Array<{ matches: string[]; js: string[] }>;
    };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.version).toBe('1.2.0');
    expect(manifest.permissions).toEqual([
      'sidePanel',
      'storage',
      'alarms',
      'identity',
      'activeTab',
      'scripting',
      'contextMenus',
    ]);
    expect(manifest.host_permissions).not.toContain('<all_urls>');
    expect(manifest.host_permissions).not.toContain('*://*/*');
    expect(manifest.optional_permissions).toEqual([
      'bookmarks',
      'favicon',
      'tabs',
      'tabGroups',
      'notifications',
    ]);
    expect(manifest.host_permissions).toEqual([
      'https://lalyvip.com/*',
      'https://halo.lalyvip.com/*',
    ]);
    expect(manifest.optional_host_permissions).toEqual(['https://*/*', 'http://*/*']);
    expect(manifest.content_scripts).toHaveLength(2);
    expect(manifest.content_scripts[0].matches).toEqual(['https://lalyvip.com/*']);
    expect(manifest.content_scripts[1].matches).toEqual(['https://lalyvip.com/*']);
  });

  it('contains zero deprecated v1 routes or wildcard subdomain matches across manifest & privacy docs', () => {
    const files = [
      'public/manifest.json',
      'PRIVACY.md',
      'docs/privacy.html',
      'docs/CHROME_WEB_STORE_LISTING.md',
    ].filter((relPath) => fs.existsSync(path.join(ROOT, relPath)));
    const forbiddenPatterns = [
      '/me/tab-stash-snapshot',
      '/me/sessions',
      'must_grab=1',
      '*.lalyvip.com',
    ];

    for (const relPath of files) {
      const content = readText(relPath);
      for (const pattern of forbiddenPatterns) {
        expect(content, `${relPath} must not contain "${pattern}"`).not.toContain(pattern);
      }
    }
  });

  it('maintains 100% parity between PRIVACY.md and docs/privacy.html for v1.2.0 routes, permissions & alarms', () => {
    const requiredTokens = [
      '2026-12-05',
      'v1.2.0',
      '/account/api/me/bookmarks/snapshot',
      '/account/api/me/devices',
      '/deal/api/plugin/pulse',
      '/deal/api/blog/feed',
      '/deal/api/translate',
      '/deal/api/ip-check',
      '/deal/api/shortlink',
      'laly_radar_shortlinks_v1',
      'sidePanel',
      'storage',
      'alarms',
      'identity',
      'activeTab',
      'scripting',
      'contextMenus',
      'optional_host_permissions',
      'bookmarks',
      'favicon',
      'tabs',
      'tabGroups',
      'notifications',
      'laly-reminders-check',
      'laly-tab-freezer-sweep',
      'autoFreezeMinutes',
    ];

    for (const relPath of ['PRIVACY.md', 'docs/privacy.html']) {
      const content = readText(relPath);
      for (const token of requiredTokens) {
        expect(content, `${relPath} missing required token "${token}"`).toContain(token);
      }
      expect(content).toMatch(/one-shot|一次性/i);
      expect(content).toMatch(/0 reminders = 0|0 条提醒时后台唤醒次数为 0/i);
    }
  });

  it('ignores release/ and *.zip in .gitignore and keeps zero tracked zips in git index', () => {
    const gitignoreLines = readText('.gitignore')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));

    expect(gitignoreLines).toContain('release/');
    expect(gitignoreLines).toContain('*.zip');

    const trackedZips = execFileSync('git', ['ls-files', '--', '*.zip', 'release/'], {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim();
    expect(trackedZips).toBe('');
  });
});
