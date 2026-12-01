import React from 'react';
import { Check, Loader2, ShieldCheck } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { BrowserToolsFeatureFocus } from './types';

export interface BrowserToolsPermissionCardProps {
  lang: Lang;
  busy: boolean;
  error: string | null;
  onGrant: () => void;
  featureFocus?: BrowserToolsFeatureFocus;
}

interface FocusCopy {
  title: string;
  desc: string;
  bulletFeature: string;
}

interface CardCopy {
  general: FocusCopy;
  focus: Record<BrowserToolsFeatureFocus, FocusCopy>;
  bulletShared: string;
  bulletLocal: string;
  grantBtn: string;
  grantingBtn: string;
}

const COPY: Record<Lang, CardCopy> = {
  zh: {
    general: {
      title: '授权连接浏览器标签与标签组',
      desc: '仅申请可选权限（tabs 与 tabGroups），一次授权即可解锁标签收纳与内存冻结（含标签组管理）两项工具。',
      bulletFeature: '读取当前窗口标签页与标签组结构，执行原生标签冻结（discard）与分组收纳恢复',
    },
    focus: {
      stash: {
        title: '授权连接以启用「标签收纳箱」',
        desc: '需要读取并管理浏览器标签页（tabs 与 tabGroups 可选权限），一次授权即可全解锁浏览器工具。',
        bulletFeature: '一键收纳当前窗口普通标签页，支持防关窗兜底与按组恢复',
      },
      freezer: {
        title: '授权连接以启用「网页内存冻结」',
        desc: '需要读取并冻结非活跃标签页及管理标签组（tabs 与 tabGroups 可选权限），一次授权即可全解锁浏览器工具。',
        bulletFeature: '调用 Chrome 原生 discard 释放非活跃标签页内存，并支持标签组查看、点击激活与拖拽分组',
      },
    },
    bulletShared: '一次授权同时解锁「标签收纳」与「内存冻结」，独立于书签权限',
    bulletLocal: '未授权前零后台轮询、零报错，且可随时在 Chrome 扩展权限中撤回',
    grantBtn: '授权连接',
    grantingBtn: '正在请求权限…',
  },
  en: {
    general: {
      title: 'Connect browser tabs & tab groups',
      desc: 'Requests only optional permissions (tabs and tabGroups) to unlock Tab Stash and Tab Freezer together.',
      bulletFeature: 'Read open tabs and native tab groups, stash safely, and run native chrome.tabs.discard',
    },
    focus: {
      stash: {
        title: 'Connect permissions for Tab Stash',
        desc: 'Optional tabs and tabGroups permissions are needed to stash and restore browser tabs. Granting once unlocks all browser tools.',
        bulletFeature: 'One-click window tab stashing with anti-close protection and grouped restore',
      },
      freezer: {
        title: 'Connect permissions for Tab Freezer',
        desc: 'Optional tabs and tabGroups permissions are needed to freeze inactive tabs and organize tab groups.',
        bulletFeature: 'Use native chrome.tabs.discard to free RAM, click to activate tabs, and drag between tab groups',
      },
    },
    bulletShared: 'One grant unlocks Tab Stash and Tab Freezer (separate from bookmarks)',
    bulletLocal: 'Zero background polling or errors while ungranted; revocable anytime in Chrome settings',
    grantBtn: 'Connect Permissions',
    grantingBtn: 'Requesting…',
  },
};

export const BrowserToolsPermissionCard: React.FC<BrowserToolsPermissionCardProps> = ({
  lang,
  busy,
  error,
  onGrant,
  featureFocus,
}) => {
  const copy = COPY[lang];
  const activeFocus = featureFocus ? copy.focus[featureFocus] : copy.general;

  return (
    <div className="flex h-full flex-col p-4 overflow-y-auto radar-scroll">
      <div
        data-testid="browser-tools-permission-card"
        className="my-auto rounded-xl border p-4 space-y-3"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-start gap-2.5">
          <div
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[13px] font-bold leading-snug">{activeFocus.title}</h2>
            <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
              {activeFocus.desc}
            </p>
          </div>
        </div>

        <ul
          className="space-y-1.5 rounded-lg border p-2.5 text-[11px]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          <li className="flex items-start gap-1.5">
            <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>{activeFocus.bulletFeature}</span>
          </li>
          <li className="flex items-start gap-1.5">
            <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>{copy.bulletShared}</span>
          </li>
          <li className="flex items-start gap-1.5">
            <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>{copy.bulletLocal}</span>
          </li>
        </ul>

        {error && (
          <div
            data-testid="browser-tools-permission-error"
            className="rounded-lg px-2.5 py-2 text-[11px] font-medium"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
          >
            {error}
          </div>
        )}

        <button
          type="button"
          data-testid="browser-tools-grant-btn"
          disabled={busy}
          onClick={onGrant}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          <span>{busy ? copy.grantingBtn : copy.grantBtn}</span>
        </button>
      </div>
    </div>
  );
};
