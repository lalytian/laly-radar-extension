import type { Lang } from '../../types/radar';
import { extractTabHostname } from '../browser-tools/activity';
import {
  createStashId,
  normalizeStashUrlKey,
  normalizeStashableUrl,
  sanitizeFavIconUrl,
} from './storage';
import type {
  StashedTabItem,
  StashGroup,
  StashImportParseResult,
} from './types';

export function collectExistingUrlKeys(groups: StashGroup[]): Set<string> {
  const keys = new Set<string>();
  for (const group of groups) {
    for (const item of group.tabs) {
      const key = normalizeStashUrlKey(item.url);
      if (key) keys.add(key);
    }
  }
  return keys;
}

export function filterStashGroups(groups: StashGroup[], query: string): StashGroup[] {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) {
    return groups;
  }

  const out: StashGroup[] = [];
  for (const group of groups) {
    if (group.name.toLowerCase().includes(q)) {
      out.push(group);
      continue;
    }
    const matchingTabs = group.tabs.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
    );
    if (matchingTabs.length > 0) {
      out.push({ ...group, tabs: matchingTabs });
    }
  }
  return out;
}

export function exportStashAsOneTabText(groups: StashGroup[]): string {
  return groups
    .filter((group) => group.tabs.length > 0)
    .map((group) =>
      group.tabs
        .map((item) => {
          const singleLineTitle =
            item.title.replace(/[\r\n]+/g, ' ').trim() ||
            extractTabHostname(item.url) ||
            item.url;
          return `${item.url} | ${singleLineTitle}`;
        })
        .join('\n')
    )
    .join('\n\n');
}

export function exportStashAsJson(
  groups: StashGroup[],
  now: number = Date.now()
): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: now,
      groups,
    },
    null,
    2
  );
}

function makeImportError(
  errorCode: 'empty_input' | 'invalid_json' | 'invalid_schema' | 'no_valid_items'
): StashImportParseResult {
  switch (errorCode) {
    case 'empty_input':
      return {
        ok: false,
        errorCode,
        messageZh: '请先粘贴 OneTab 文本或 JSON 备份内容',
        messageEn: 'Paste OneTab text or JSON backup content first.',
      };
    case 'invalid_json':
      return {
        ok: false,
        errorCode,
        messageZh: 'JSON 格式解析失败，请检查括号与引号是否完整',
        messageEn: 'Invalid JSON syntax. Please check braces and quotes.',
      };
    case 'invalid_schema':
      return {
        ok: false,
        errorCode,
        messageZh: 'JSON 结构不支持，需包含 version: 1 与 groups 数组或分组列表',
        messageEn: 'Unsupported JSON schema. Expected { version: 1, groups: [...] } or group array.',
      };
    case 'no_valid_items':
      return {
        ok: false,
        errorCode,
        messageZh: '未检测到可导入的有效网页链接（或全部因重复/受限被跳过）',
        messageEn: 'No valid importable URLs found (all lines were invalid, restricted, or duplicates).',
      };
  }
}

function collectExistingIds(groups: StashGroup[]): {
  groupIds: Set<string>;
  itemIds: Set<string>;
} {
  const groupIds = new Set<string>();
  const itemIds = new Set<string>();
  for (const group of groups) {
    groupIds.add(group.id);
    for (const item of group.tabs) {
      itemIds.add(item.id);
    }
  }
  return { groupIds, itemIds };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseStashImportPayload(
  rawInput: string,
  existingGroups: StashGroup[],
  dedupe: boolean,
  now: number = Date.now()
): StashImportParseResult {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return makeImportError('empty_input');
  }

  const seenUrlKeys = dedupe ? collectExistingUrlKeys(existingGroups) : new Set<string>();
  const { groupIds: seenGroupIds, itemIds: seenItemIds } =
    collectExistingIds(existingGroups);
  const safeNow =
    typeof now === 'number' && Number.isFinite(now) && now > 0
      ? Math.trunc(now)
      : Date.now();

  let addedTabs = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;
  const newGroups: StashGroup[] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return makeImportError('invalid_json');
    }

    let rawGroups: unknown[];
    if (Array.isArray(parsed)) {
      rawGroups = parsed;
    } else if (isPlainObject(parsed)) {
      if ('version' in parsed && parsed.version !== undefined && parsed.version !== 1) {
        return makeImportError('invalid_schema');
      }
      if (Array.isArray(parsed.groups)) {
        rawGroups = parsed.groups;
      } else if (Array.isArray(parsed.tabs)) {
        rawGroups = [
          {
            name: typeof parsed.name === 'string' ? parsed.name : '',
            locked: Boolean(parsed.locked),
            createdAt: parsed.createdAt,
            tabs: parsed.tabs,
          },
        ];
      } else if (Array.isArray(parsed.items)) {
        rawGroups = [
          {
            name:
              typeof parsed.name === 'string'
                ? parsed.name
                : typeof parsed.title === 'string'
                  ? parsed.title
                  : '',
            locked: Boolean(parsed.locked),
            createdAt: parsed.createdAt,
            tabs: parsed.items,
          },
        ];
      } else {
        return makeImportError('invalid_schema');
      }
    } else {
      return makeImportError('invalid_schema');
    }

    if (rawGroups.length === 0) {
      return makeImportError('no_valid_items');
    }

    let validGroupShapeSeen = false;
    for (const rawGroup of rawGroups) {
      if (!isPlainObject(rawGroup)) {
        skippedInvalid += 1;
        continue;
      }
      const rawTabList = Array.isArray(rawGroup.tabs)
        ? rawGroup.tabs
        : Array.isArray(rawGroup.items)
          ? rawGroup.items
          : null;
      if (!rawTabList) {
        skippedInvalid += 1;
        continue;
      }
      validGroupShapeSeen = true;

      const createdAt =
        typeof rawGroup.createdAt === 'number' &&
        Number.isFinite(rawGroup.createdAt) &&
        rawGroup.createdAt > 0
          ? Math.trunc(rawGroup.createdAt)
          : safeNow;

      const importedTabs: StashedTabItem[] = [];
      for (const rawTab of rawTabList) {
        if (!isPlainObject(rawTab)) {
          skippedInvalid += 1;
          continue;
        }
        const cleanUrl = normalizeStashableUrl(
          typeof rawTab.url === 'string' ? rawTab.url : null
        );
        if (!cleanUrl) {
          skippedInvalid += 1;
          continue;
        }
        const urlKey = normalizeStashUrlKey(cleanUrl);
        if (dedupe && seenUrlKeys.has(urlKey)) {
          skippedDuplicates += 1;
          continue;
        }
        if (dedupe && urlKey) {
          seenUrlKeys.add(urlKey);
        }

        let itemId = typeof rawTab.id === 'string' ? rawTab.id.trim() : '';
        if (!itemId || seenItemIds.has(itemId)) {
          itemId = createStashId('tab');
          while (seenItemIds.has(itemId)) {
            itemId = createStashId('tab');
          }
        }
        seenItemIds.add(itemId);

        const title =
          typeof rawTab.title === 'string' && rawTab.title.trim()
            ? rawTab.title.trim()
            : extractTabHostname(cleanUrl) || cleanUrl;
        const favIconUrl = sanitizeFavIconUrl(
          typeof rawTab.favIconUrl === 'string' ? rawTab.favIconUrl : undefined
        );
        const rawStashedAt = rawTab.stashedAt ?? rawTab.addedAt;
        const stashedAt =
          typeof rawStashedAt === 'number' &&
          Number.isFinite(rawStashedAt) &&
          rawStashedAt > 0
            ? Math.trunc(rawStashedAt)
            : createdAt;

        const item: StashedTabItem = {
          id: itemId,
          url: cleanUrl,
          title,
          stashedAt,
        };
        if (favIconUrl) {
          item.favIconUrl = favIconUrl;
        }
        importedTabs.push(item);
        addedTabs += 1;
      }

      if (importedTabs.length > 0) {
        let groupId = typeof rawGroup.id === 'string' ? rawGroup.id.trim() : '';
        if (!groupId || seenGroupIds.has(groupId)) {
          groupId = createStashId('grp');
          while (seenGroupIds.has(groupId)) {
            groupId = createStashId('grp');
          }
        }
        seenGroupIds.add(groupId);

        const groupName =
          typeof rawGroup.name === 'string'
            ? rawGroup.name.trim()
            : typeof rawGroup.title === 'string'
              ? rawGroup.title.trim()
              : '';

        newGroups.push({
          id: groupId,
          name: groupName,
          createdAt,
          locked: Boolean(rawGroup.locked),
          tabs: importedTabs,
        });
      }
    }

    if (!validGroupShapeSeen) {
      return makeImportError('invalid_schema');
    }
    if (addedTabs === 0) {
      return makeImportError('no_valid_items');
    }

    return {
      ok: true,
      newGroups,
      addedTabs,
      skippedDuplicates,
      skippedInvalid,
    };
  }

  // OneTab text format: groups separated by blank lines; each line "URL | Title" or bare URL
  const lines = trimmed.split(/\r?\n/);
  const blocks: string[][] = [];
  let currentBlock: string[] = [];

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine) {
      if (currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
      continue;
    }
    currentBlock.push(cleanLine);
  }
  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  for (let blockIdx = 0; blockIdx < blocks.length; blockIdx += 1) {
    const block = blocks[blockIdx];
    const blockTabs: StashedTabItem[] = [];
    const blockTimestamp = safeNow - blockIdx;

    for (const line of block) {
      const pipeMatch =
        line.match(/^(\S+?)\s*\|\s*(.*)$/) ?? line.match(/^(.+?)\s+\|\s*(.*)$/);
      const candidateUrl = pipeMatch ? pipeMatch[1] : line;
      const rawTitle = pipeMatch ? pipeMatch[2].trim() : '';

      const cleanUrl = normalizeStashableUrl(candidateUrl);
      if (!cleanUrl) {
        skippedInvalid += 1;
        continue;
      }

      const urlKey = normalizeStashUrlKey(cleanUrl);
      if (dedupe && seenUrlKeys.has(urlKey)) {
        skippedDuplicates += 1;
        continue;
      }
      if (dedupe && urlKey) {
        seenUrlKeys.add(urlKey);
      }

      let itemId = createStashId('tab');
      while (seenItemIds.has(itemId)) {
        itemId = createStashId('tab');
      }
      seenItemIds.add(itemId);

      blockTabs.push({
        id: itemId,
        url: cleanUrl,
        title: rawTitle || extractTabHostname(cleanUrl) || cleanUrl,
        stashedAt: blockTimestamp,
      });
      addedTabs += 1;
    }

    if (blockTabs.length > 0) {
      let groupId = createStashId('grp');
      while (seenGroupIds.has(groupId)) {
        groupId = createStashId('grp');
      }
      seenGroupIds.add(groupId);

      newGroups.push({
        id: groupId,
        name: '',
        createdAt: blockTimestamp,
        locked: false,
        tabs: blockTabs,
      });
    }
  }

  if (addedTabs === 0) {
    return makeImportError('no_valid_items');
  }

  return {
    ok: true,
    newGroups,
    addedTabs,
    skippedDuplicates,
    skippedInvalid,
  };
}

export function formatStashGroupDate(createdAt: number, lang: Lang): string {
  if (!Number.isFinite(createdAt) || createdAt <= 0) {
    return lang === 'zh' ? '未知时间' : 'Unknown time';
  }
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) {
    return lang === 'zh' ? '未知时间' : 'Unknown time';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function downloadStashTextFile(format: 'text' | 'json', content: string): void {
  if (typeof document === 'undefined') return;
  const isJson = format === 'json';
  const blob = new Blob([content], {
    type: isJson ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = isJson ? 'laly-tab-stash.json' : 'laly-tab-stash.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
