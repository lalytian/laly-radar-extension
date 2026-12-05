import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DomainSwitcher } from '../src/components/DomainSwitcher';
import { ToolDockBar } from '../src/components/ToolDockBar';
import {
  ALL_TOOL_TAB_IDS,
  DEFAULT_PINNED_TOOL_IDS,
  MAX_PINNED_TOOLS,
  getTabDomain,
  normalizePinnedToolIds,
  movePinnedTool,
  pickTabForDomain,
  reorderPinnedTools,
  resolveStartupNavigation,
  splitTabsByDomain,
  togglePinnedTool,
} from '../src/lib/domainNavigation';
import { DEFAULT_ENABLED_TABS } from '../src/lib/tabRegistry';

describe('3-Domain Navigation & Pinned Tool Dock', () => {
  it('partitions all channels into tools, radar, and games (hiding games when unchecked)', () => {
    expect(getTabDomain('bookmarks')).toBe('tools');
    expect(getTabDomain('ip-check')).toBe('tools');
    expect(getTabDomain('totp-calc')).toBe('tools');
    expect(getTabDomain('notes')).toBe('tools');
    expect(getTabDomain('deals')).toBe('radar');
    expect(getTabDomain('nav')).toBe('radar');
    expect(getTabDomain('blog')).toBe('radar');
    expect(getTabDomain('wooden-fish')).toBe('games');

    const defaultSplit = splitTabsByDomain(DEFAULT_ENABLED_TABS);
    expect(defaultSplit.tools).toEqual(['bookmarks', 'tab-stash', 'tab-freezer', 'notes', 'saved']);
    expect(defaultSplit.radar).toEqual(['deals']);
    expect(defaultSplit.games).toEqual([]);

    const withGame = splitTabsByDomain([...DEFAULT_ENABLED_TABS, 'wooden-fish']);
    expect(withGame.games).toEqual(['game-mall', 'wooden-fish']);
  });

  it('defaults new users to Tools domain while honoring remember/fixed startup modes', () => {
    // New user (no saved prefs) -> defaults to Tools (bookmarks)
    expect(
      resolveStartupNavigation({
        hasSavedPrefs: false,
        startupDomainMode: 'remember',
        enabledTabs: DEFAULT_ENABLED_TABS,
        pinnedToolIds: DEFAULT_PINNED_TOOL_IDS,
      })
    ).toEqual({ domain: 'tools', tab: 'bookmarks' });

    // Returning user in remember mode -> resumes last opened radar tab
    expect(
      resolveStartupNavigation({
        hasSavedPrefs: true,
        savedActiveTab: 'deals',
        startupDomainMode: 'remember',
        enabledTabs: DEFAULT_ENABLED_TABS,
        pinnedToolIds: DEFAULT_PINNED_TOOL_IDS,
      })
    ).toEqual({ domain: 'radar', tab: 'deals' });

    // User locked startup mode to radar -> opens radar even if last active was bookmarks
    expect(
      resolveStartupNavigation({
        hasSavedPrefs: true,
        savedActiveTab: 'bookmarks',
        lastTabByDomain: { radar: 'nav', tools: 'notes' },
        startupDomainMode: 'radar',
        enabledTabs: ['deals', 'nav', 'bookmarks'],
        pinnedToolIds: DEFAULT_PINNED_TOOL_IDS,
      })
    ).toEqual({ domain: 'radar', tab: 'nav' });

    // User locked startup mode to games, but no games checked -> falls back gracefully to tools
    expect(
      resolveStartupNavigation({
        hasSavedPrefs: true,
        savedActiveTab: 'deals',
        startupDomainMode: 'games',
        enabledTabs: DEFAULT_ENABLED_TABS,
        pinnedToolIds: DEFAULT_PINNED_TOOL_IDS,
      })
    ).toEqual({ domain: 'tools', tab: 'bookmarks' });
  });

  it('supports manual pin/unpin, 6-tool cap, min-1 guard, and drag reorder on Tool Dock', () => {
    expect(normalizePinnedToolIds(['deals', 'ip-check', 'ip-check', 'notes'])).toEqual([
      'ip-check',
      'notes',
    ]);

    // Pin up to MAX_PINNED_TOOLS (6)
    let pinned = [...DEFAULT_PINNED_TOOL_IDS];
    const add1 = togglePinnedTool(pinned, 'ip-check');
    expect(add1.changed).toBe(true);
    expect(add1.limitReached).toBe(false);
    pinned = add1.pinned;

    const add2 = togglePinnedTool(pinned, 'totp-calc');
    expect(add2.changed).toBe(true);
    expect(add2.pinned).toHaveLength(MAX_PINNED_TOOLS);
    pinned = add2.pinned;

    // 7th pin hits cap
    const overflow = togglePinnedTool(pinned, 'qr-shortlink');
    expect(overflow.changed).toBe(false);
    expect(overflow.limitReached).toBe(true);

    // Unpin works and keeps at least 1 pinned tool
    const removed = togglePinnedTool(['notes'], 'notes');
    expect(removed.changed).toBe(false);
    expect(removed.pinned).toEqual(['notes']);

    // Drag reorder moves item cleanly
    expect(reorderPinnedTools(['bookmarks', 'tab-stash', 'notes'], 'notes', 'bookmarks')).toEqual([
      'notes',
      'bookmarks',
      'tab-stash',
    ]);

    // Stepwise left/right move helper + boundary no-ops
    expect(movePinnedTool(['bookmarks', 'tab-stash', 'notes'], 'tab-stash', 'left')).toEqual([
      'tab-stash',
      'bookmarks',
      'notes',
    ]);
    expect(movePinnedTool(['bookmarks', 'tab-stash', 'notes'], 'tab-stash', 'right')).toEqual([
      'bookmarks',
      'notes',
      'tab-stash',
    ]);
    expect(movePinnedTool(['bookmarks', 'tab-stash', 'notes'], 'bookmarks', 'left')).toEqual([
      'bookmarks',
      'tab-stash',
      'notes',
    ]);
    expect(movePinnedTool(['bookmarks', 'tab-stash', 'notes'], 'notes', 'right')).toEqual([
      'bookmarks',
      'tab-stash',
      'notes',
    ]);
    expect(movePinnedTool(['bookmarks', 'tab-stash', 'notes'], 'ip-check', 'left')).toEqual([
      'bookmarks',
      'tab-stash',
      'notes',
    ]);

    expect(ALL_TOOL_TAB_IDS).toContain('ip-check');
    expect(ALL_TOOL_TAB_IDS).toContain('qr-shortlink');
    expect(ALL_TOOL_TAB_IDS).toContain('totp-calc');
    expect(
      pickTabForDomain('games', {
        enabledTabs: DEFAULT_ENABLED_TABS,
        pinnedToolIds: DEFAULT_PINNED_TOOL_IDS,
      })
    ).toBeNull();
  });

  it('hides Games tab in DomainSwitcher when hasGames=false and shows it when hasGames=true', () => {
    const htmlNoGames = renderToStaticMarkup(
      React.createElement(DomainSwitcher, {
        lang: 'zh',
        activeDomain: 'tools',
        hasGames: false,
        walletPoints: 0,
        onSelectDomain: vi.fn(),
      })
    );
    expect(htmlNoGames).toContain('domain-tab-tools');
    expect(htmlNoGames).toContain('domain-tab-radar');
    expect(htmlNoGames).not.toContain('domain-tab-games');

    const htmlWithGames = renderToStaticMarkup(
      React.createElement(DomainSwitcher, {
        lang: 'zh',
        activeDomain: 'games',
        hasGames: true,
        walletPoints: 250,
        onSelectDomain: vi.fn(),
      })
    );
    expect(htmlWithGames).toContain('domain-tab-games');
    expect(htmlWithGames).toContain('250');
  });

  it('renders ToolDockBar pinned tools, transient active tool chip, and launcher button', () => {
    const html = renderToStaticMarkup(
      React.createElement(ToolDockBar, {
        lang: 'zh',
        activeTab: 'ip-check',
        pinnedToolIds: ['bookmarks', 'tab-stash', 'notes'],
        onSelectTool: vi.fn(),
        onTogglePinTool: () => ({ limitReached: false }),
        onReorderPinnedTool: vi.fn(),
        onResetPinnedTools: vi.fn(),
        onOpenQuickTranslate: vi.fn(),
      })
    );
    expect(html).toContain('data-testid="tool-dock-bar"');
    expect(html).toContain('data-testid="main-tab-bookmarks"');
    expect(html).toContain('draggable="true"');
    expect(html).toContain('data-testid="tool-dock-transient"');
    expect(html).toContain('data-testid="tool-dock-pin-transient"');
    expect(html).toContain('data-testid="tool-dock-launcher-btn"');

    const launcherHtml = renderToStaticMarkup(
      React.createElement(ToolDockBar, {
        lang: 'zh',
        activeTab: 'bookmarks',
        pinnedToolIds: ['bookmarks', 'tab-stash', 'notes'],
        onSelectTool: vi.fn(),
        onTogglePinTool: () => ({ limitReached: false }),
        onReorderPinnedTool: vi.fn(),
        onResetPinnedTools: vi.fn(),
        onOpenQuickTranslate: vi.fn(),
        defaultLauncherOpen: true,
      })
    );
    expect(launcherHtml).toContain('data-testid="tool-dock-sort-toggle"');
    expect(launcherHtml).toContain('data-testid="tool-dock-search"');
    expect(launcherHtml).toContain('data-testid="tool-pin-rank-bookmarks"');
    expect(launcherHtml).not.toContain('data-testid="tool-dock-pinned-order"');
    expect(launcherHtml).toContain('#1');
    expect(launcherHtml).toContain('浏览器工具');
    expect(launcherHtml).toContain('本地工作区');
    for (const toolId of ALL_TOOL_TAB_IDS) {
      expect(launcherHtml).toContain(`data-testid="tool-launch-${toolId}"`);
    }
    expect(launcherHtml).toContain('data-testid="tool-launch-translate"');

    const sortHtml = renderToStaticMarkup(
      React.createElement(ToolDockBar, {
        lang: 'zh',
        activeTab: 'bookmarks',
        pinnedToolIds: ['bookmarks', 'tab-stash', 'notes'],
        onSelectTool: vi.fn(),
        onTogglePinTool: () => ({ limitReached: false }),
        onReorderPinnedTool: vi.fn(),
        onResetPinnedTools: vi.fn(),
        onOpenQuickTranslate: vi.fn(),
        defaultLauncherOpen: true,
        defaultSortMode: true,
      })
    );
    expect(sortHtml).toContain('data-testid="tool-dock-pinned-order"');
    expect(sortHtml).toContain('data-testid="tool-pin-top-tab-stash"');
    expect(sortHtml).toContain('data-testid="tool-pin-move-left-tab-stash"');
    expect(sortHtml).toContain('data-testid="tool-pin-move-right-bookmarks"');
    expect(sortHtml).toContain('data-testid="tool-pinned-chip-bookmarks"');
  });
});
