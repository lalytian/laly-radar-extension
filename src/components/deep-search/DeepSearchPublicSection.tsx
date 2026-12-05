import React from 'react';
import { ExternalLink, GitBranch, Lock } from 'lucide-react';
import { formatLocalDateTime, formatRelativeTime, openExternalUrl } from '../../lib/format';
import { t } from '../../lib/i18n';
import type { AuthProvider, DeepSearchResponse, Lang, RadarCard } from '../../types/radar';

interface DeepSearchPublicSectionProps {
  lang: Lang;
  query: string;
  data: DeepSearchResponse;
  authBusy?: boolean;
  loginError?: string | null;
  onLogin?: (provider: AuthProvider) => void;
  publicRawCards?: RadarCard[];
  publicRawTotal?: number;
  publicRawError?: string;
  onOpenRawPoolTab?: (query: string) => void;
}

export const DeepSearchPublicSection: React.FC<DeepSearchPublicSectionProps> = ({
  lang,
  query,
  data,
  authBusy,
  loginError,
  onLogin,
  publicRawCards,
  publicRawTotal,
  publicRawError,
  onOpenRawPoolTab,
}) => {
  const pub = data.public_summary ?? {};
  return (
    <div className="p-3">
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            <Lock className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[13px] font-bold">{t(lang, 'penetratePublicModeTitle')}</h3>
            <p className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
              &ldquo;{data.query}&rdquo;
            </p>
          </div>
        </div>

        {pub.error ? (
          <p
            className="rounded-lg border px-2.5 py-1.5 text-[11px]"
            style={{
              background: 'var(--warn-bg)',
              borderColor: 'var(--line)',
              color: 'var(--warn-fg)',
            }}
          >
            {pub.error}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div
              className="rounded-lg border px-2.5 py-2"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                {t(lang, 'penetrateOffersMatched')}
              </div>
              <div
                className="mt-0.5 text-[17px] font-bold tabular-nums"
                style={{ color: 'var(--accent)' }}
              >
                {pub.offers_matched ?? 0}
              </div>
            </div>
            <div
              className="rounded-lg border px-2.5 py-2"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                {t(lang, 'penetrateSpecsMatched')}
              </div>
              <div
                className="mt-0.5 text-[17px] font-bold tabular-nums"
                style={{ color: 'var(--accent)' }}
              >
                {pub.specs_matched ?? 0}
              </div>
            </div>
          </div>
        )}

        <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {pub.hint || t(lang, 'penetrateLoginHint')}
        </p>

        {onLogin && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={Boolean(authBusy)}
              onClick={() => onLogin('google')}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50 hover:border-[var(--accent)]"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <span className="font-bold text-[#4285F4]">G</span>
              <span className="truncate">
                {authBusy ? t(lang, 'authSigningIn') : t(lang, 'authContinueGoogle')}
              </span>
            </button>
            <button
              type="button"
              disabled={Boolean(authBusy)}
              onClick={() => onLogin('github')}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
              style={{
                background: '#285a40',
                borderColor: '#285a40',
                color: '#fffefa',
              }}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span className="truncate">
                {authBusy ? t(lang, 'authSigningIn') : t(lang, 'authContinueGithub')}
              </span>
            </button>
          </div>
        )}

        {loginError && (
          <p className="text-[11px] leading-snug" style={{ color: 'var(--danger-fg)' }}>
            {loginError}
          </p>
        )}
      </div>

      {publicRawError && (
        <div
          className="mt-2.5 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'var(--line)',
            color: 'var(--warn-fg)',
          }}
        >
          {publicRawError}
        </div>
      )}

      {publicRawCards && publicRawCards.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
              {t(lang, 'penetratePublicRawTitle')} ({publicRawTotal ?? publicRawCards.length})
            </span>
            {onOpenRawPoolTab && (
              <button
                type="button"
                onClick={() => onOpenRawPoolTab(query)}
                className="text-[11px] font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                {t(lang, 'penetrateOpenRawTab')}
              </button>
            )}
          </div>

          {publicRawCards.slice(0, 15).map((card) => (
            <article
              key={card.id}
              className="rounded-xl border p-2.5 space-y-1.5"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-start justify-between gap-2">
                {card.url ? (
                  <a
                    href={card.url}
                    onClick={(e) => {
                      e.preventDefault();
                      openExternalUrl(card.url);
                    }}
                    className="group inline-flex min-w-0 flex-1 items-start gap-1 text-[12.5px] font-semibold leading-snug hover:underline"
                    style={{ color: 'var(--ink)' }}
                  >
                    <span className="break-words">{card.title}</span>
                    <ExternalLink
                      className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                      style={{ color: 'var(--accent)' }}
                    />
                  </a>
                ) : (
                  <h4 className="min-w-0 flex-1 text-[12.5px] font-semibold leading-snug break-words">
                    {card.title}
                  </h4>
                )}
                {card.createdAt && (() => {
                  const rel = formatRelativeTime(card.createdAt, lang);
                  const abs = formatLocalDateTime(card.createdAt);
                  const full = formatLocalDateTime(card.createdAt, { withYear: true });
                  const label = rel && abs && rel !== abs ? `${rel} · ${abs}` : abs || rel;
                  return (
                    <span
                      className="shrink-0 text-[10.5px] tabular-nums"
                      style={{ color: 'var(--muted)' }}
                      title={full || undefined}
                    >
                      {label}
                    </span>
                  );
                })()}
              </div>

              {card.badges.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {card.badges.slice(0, 4).map((b, idx) => (
                    <span
                      key={`${card.id}:pb:${idx}`}
                      className={`laly-badge ${
                        b.tone === 'accent'
                          ? 'laly-badge-accent'
                          : b.tone === 'blue'
                            ? 'laly-badge-blue'
                            : b.tone === 'purple'
                              ? 'laly-badge-purple'
                              : b.tone === 'warn'
                                ? 'laly-badge-warn'
                                : 'laly-badge-muted'
                      }`}
                    >
                      {b.text}
                    </span>
                  ))}
                </div>
              )}

              {card.summary && (
                <p className="line-clamp-2 text-[11.5px] leading-relaxed break-words" style={{ color: 'var(--muted)' }}>
                  {card.summary}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
