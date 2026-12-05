import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, ExternalLink, Moon, Settings2, Trash2, X } from 'lucide-react';
import { openExternalUrl } from '../lib/format';
import type { NotificationItem } from '../lib/notifications';
import type { Lang } from '../types/radar';

interface NotificationDrawerProps {
  lang: Lang;
  items: NotificationItem[];
  quietHoursActive: boolean;
  onSelectItem: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  onClearRead: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  lang,
  items,
  quietHoursActive,
  onSelectItem,
  onMarkAllRead,
  onClearRead,
  onOpenSettings,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');

  const counts = useMemo(() => {
    let unread = 0;
    let read = 0;
    for (const item of items) {
      if (item.read) read += 1;
      else unread += 1;
    }
    return { all: items.length, unread, read };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === 'unread') return items.filter((it) => !it.read);
    if (filter === 'read') return items.filter((it) => it.read);
    return items;
  }, [filter, items]);

  const formatRelTime = (iso: string): string => {
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return '';
    const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 1) return lang === 'zh' ? '刚刚' : 'just now';
    if (diffMin < 60) return lang === 'zh' ? `${diffMin} 分钟前` : `${diffMin}m ago`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return lang === 'zh' ? `${diffH} 小时前` : `${diffH}h ago`;
    return iso.slice(5, 10);
  };

  return (
    <div
      data-testid="notif-drawer"
      className="mb-2 rounded-lg border p-2.5 space-y-2 max-h-[52vh] flex flex-col"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Bell className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="text-[12px] font-bold truncate" style={{ color: 'var(--accent)' }}>
            {lang === 'zh' ? '消息通知中心' : 'Notifications'}
          </span>
          {quietHoursActive && (
            <span
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
              style={{ background: 'var(--soft)', color: 'var(--muted)' }}
            >
              <Moon className="h-2.5 w-2.5" />
              {lang === 'zh' ? '免打扰中' : 'Quiet'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="notif-mark-all-read"
            disabled={counts.unread === 0}
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--accent)]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <CheckCheck className="h-3 w-3" />
            <span>{lang === 'zh' ? '全部已读' : 'Read all'}</span>
          </button>
          <button
            type="button"
            data-testid="notif-clear-read"
            disabled={counts.read === 0}
            onClick={onClearRead}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--accent)]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Trash2 className="h-3 w-3" />
            <span>{lang === 'zh' ? '清空' : 'Clear'}</span>
          </button>
          <button
            type="button"
            data-testid="notif-open-settings"
            onClick={onOpenSettings}
            title={lang === 'zh' ? '通知与伴宠设置' : 'Notification settings'}
            className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
            style={{ color: 'var(--muted)' }}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'zh' ? '收起' : 'Collapse'}
            className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1">
        {(['all', 'unread', 'read'] as const).map((key) => {
          const active = filter === key;
          const label =
            key === 'all'
              ? lang === 'zh'
                ? '全部'
                : 'All'
              : key === 'unread'
                ? lang === 'zh'
                  ? '未读'
                  : 'Unread'
                : lang === 'zh'
                  ? '已读'
                  : 'Read';
          return (
            <button
              key={key}
              type="button"
              data-testid={`notif-filter-${key}`}
              onClick={() => setFilter(key)}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors"
              style={
                active
                  ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                  : { background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }
              }
            >
              <span>{label}</span>
              <span className="tabular-nums opacity-85">{counts[key]}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto radar-scroll space-y-1.5 pr-0.5">
        {visibleItems.length === 0 ? (
          <div
            data-testid="notif-empty"
            className="rounded-md border border-dashed px-3 py-4 text-center text-[11px]"
            style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <p>
              {filter === 'unread'
                ? lang === 'zh'
                  ? '当前没有未读消息'
                  : 'No unread notifications'
                : lang === 'zh'
                  ? '暂无通知记录，登录并与门户互通后自动同步'
                  : 'No notifications yet'}
            </p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {lang === 'zh' ? '配置插件弹窗与史莱姆联动' : 'Configure alerts & pet cues'}
            </button>
          </div>
        ) : (
          visibleItems.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`notif-item-${item.id}`}
              onClick={() => onSelectItem(item)}
              className="w-full rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer hover:border-[var(--accent)]"
              style={{
                background: item.read ? 'transparent' : 'var(--paper)',
                borderColor: item.read ? 'var(--line)' : 'var(--accent)',
                opacity: item.read ? 0.72 : 1,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {!item.read && (
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}
                  <span className="truncate text-[11.5px] font-semibold" style={{ color: 'var(--ink)' }}>
                    {item.title}
                  </span>
                </div>
                <span className="shrink-0 text-[10px] tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatRelTime(item.createdAt)}
                </span>
              </div>
              {item.body && (
                <p className="mt-0.5 line-clamp-2 text-[10.5px]" style={{ color: 'var(--muted)' }}>
                  {item.body}
                </p>
              )}
              {item.targetUrl && !item.targetTab && (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    openExternalUrl(item.targetUrl!);
                  }}
                  className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  <ExternalLink className="h-2.5 w-2.5" />
                  {lang === 'zh' ? '打开链接' : 'Open link'}
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
};
