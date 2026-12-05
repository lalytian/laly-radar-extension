import React from 'react';
import { isChunkLoadError } from '../lib/lazyWithRetry';
import type { Lang } from '../types/radar';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  lang?: Lang;
  scope?: 'root' | 'view';
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

const COPY: Record<
  Lang,
  {
    rootTitle: string;
    viewTitle: string;
    chunkHint: string;
    generalHint: string;
    retry: string;
    reload: string;
  }
> = {
  zh: {
    rootTitle: '侧边栏遇到异常',
    viewTitle: '当前视图加载异常',
    chunkHint: '插件刚刚更新或重载，模块资源需要重新加载。',
    generalHint: '渲染遇到意外错误，请重试或刷新侧边栏。',
    retry: '重试',
    reload: '刷新侧边栏',
  },
  en: {
    rootTitle: 'Side Panel Error',
    viewTitle: 'View Failed to Load',
    chunkHint: 'Extension was updated or reloaded; module assets need a refresh.',
    generalHint: 'An unexpected render error occurred. Retry or reload the panel.',
    retry: 'Retry',
    reload: 'Reload Panel',
  },
};

/** Isolate render and lazy-chunk failures so the side panel never collapses to a blank screen. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const normalized = error instanceof Error ? error : new Error(String(error ?? 'Unknown error'));
    return { hasError: true, error: normalized };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.warn('[Laly ErrorBoundary]', this.props.scope ?? 'view', error, info?.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = (): void => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    if (this.props.fallback !== undefined) {
      return this.props.fallback;
    }

    const lang: Lang = this.props.lang === 'en' ? 'en' : 'zh';
    const copy = COPY[lang];
    const scope = this.props.scope ?? 'view';
    const chunkErr = isChunkLoadError(this.state.error);
    const title = scope === 'root' ? copy.rootTitle : copy.viewTitle;
    const hint = chunkErr ? copy.chunkHint : copy.generalHint;
    const errMsg = this.state.error?.message?.trim() || '';

    return (
      <div
        data-testid="error-boundary-fallback"
        data-error-scope={scope}
        className="m-3 rounded-xl border p-4 text-center space-y-2.5"
        style={{
          background: 'var(--card, var(--paper, #fffefb))',
          borderColor: 'var(--line, #e4ddd0)',
          color: 'var(--ink, #1f2937)',
        }}
      >
        <div className="space-y-1">
          <p className="text-[13px] font-bold">{title}</p>
          <p className="text-[11.5px]" style={{ color: 'var(--muted, #6b7280)' }}>
            {hint}
          </p>
          {errMsg && (
            <p
              className="text-[10.5px] break-words rounded px-2 py-1"
              style={{
                background: 'var(--bg, #f8f5ef)',
                color: 'var(--muted, #6b7280)',
              }}
            >
              {errMsg.slice(0, 180)}
            </p>
          )}
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            data-testid="error-boundary-retry"
            onClick={this.handleRetry}
            className="inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
            style={{
              background: 'var(--bg, #f8f5ef)',
              borderColor: 'var(--line, #d6cfc2)',
              color: 'var(--ink, #1f2937)',
            }}
          >
            {copy.retry}
          </button>
          <button
            type="button"
            data-testid="error-boundary-reload"
            onClick={this.handleReload}
            className="inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
            style={{
              background: 'var(--accent, #285a40)',
              borderColor: 'var(--accent, #285a40)',
              color: '#fffefa',
            }}
          >
            {copy.reload}
          </button>
        </div>
      </div>
    );
  }
}
