// Viewport batch queue & in-page dedupe cache with 401/429 backoff.
// Exclusively imported by pageTranslateScript.ts (and unit tests) so Rollup inlines it into page-translate.js.
import {
  VIEWPORT_BATCH_MAX_CHARS,
  VIEWPORT_BATCH_MAX_ITEMS,
  VIEWPORT_ITEM_MAX_CHARS,
  normalizeDomText,
  sliceViewportBatch,
  type ViewportQueueEntry,
} from './pageTranslateDom';

export interface QueueTranslateResponse {
  ok: boolean;
  items?: Array<{ id: string; text: string; engine?: string; cached?: boolean }>;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSec?: number;
}

export interface ViewportQueueSnapshot {
  translatedCount: number;
  pendingCount: number;
  inFlight: boolean;
  pausedUntil: number | null;
  errorCode?: string;
  errorMessage?: string;
}

export interface ViewportQueueDeps {
  sendBatch: (
    tgt: string,
    items: Array<{ id: string; text: string }>
  ) => Promise<QueueTranslateResponse>;
  applyTranslation: (el: Element, translatedText: string) => boolean;
  onStateChange?: (snap: ViewportQueueSnapshot) => void;
  flushDelayMs?: number;
  now?: () => number;
}

export class ViewportTranslateQueue {
  private active = false;
  private tgt = 'zh-CN';
  private translatedCount = 0;
  private inFlight = false;
  private pausedUntil: number | null = null;
  private errorCode: string | undefined;
  private errorMessage: string | undefined;
  private seq = 0;
  private pending: ViewportQueueEntry[] = [];
  private readonly pageCache = new Map<string, { text: string; engine: string }>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private resumeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly deps: ViewportQueueDeps;

  constructor(deps: ViewportQueueDeps) {
    this.deps = deps;
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  private makeKey(tgt: string, text: string): string {
    return `${tgt}|${normalizeDomText(text)}`;
  }

  getCached(tgt: string, text: string): { text: string; engine: string } | null {
    return this.pageCache.get(this.makeKey(tgt, text)) ?? null;
  }

  setCached(tgt: string, text: string, translated: string, engine = 'laly'): void {
    this.pageCache.set(this.makeKey(tgt, text), { text: translated, engine });
  }

  getSnapshot(): ViewportQueueSnapshot {
    return {
      translatedCount: this.translatedCount,
      pendingCount: this.pending.length,
      inFlight: this.inFlight,
      pausedUntil: this.pausedUntil,
      errorCode: this.errorCode,
      errorMessage: this.errorMessage,
    };
  }

  start(tgt: string): void {
    this.clearTimers();
    this.active = true;
    this.tgt = tgt;
    this.translatedCount = 0;
    this.inFlight = false;
    this.pausedUntil = null;
    this.errorCode = undefined;
    this.errorMessage = undefined;
    this.pending = [];
    this.emit();
  }

  stop(): void {
    this.active = false;
    this.inFlight = false;
    this.pausedUntil = null;
    this.errorCode = undefined;
    this.errorMessage = undefined;
    this.pending = [];
    this.translatedCount = 0;
    this.clearTimers();
    this.emit();
  }

  enqueue(el: Element, rawText: string): boolean {
    if (!this.active) return false;
    const text = normalizeDomText(rawText);
    if (!text) return false;

    const cached = this.getCached(this.tgt, text);
    if (cached) {
      if (this.deps.applyTranslation(el, cached.text)) {
        this.translatedCount += 1;
      }
      this.emit();
      return false;
    }

    this.seq += 1;
    this.pending.push({ id: `p${this.seq}`, el, text });
    this.scheduleFlush(this.deps.flushDelayMs ?? 120);
    this.emit();
    return true;
  }

  scheduleFlush(delayMs = 120): void {
    if (!this.active || this.inFlight || this.pending.length === 0) return;
    if (this.pausedUntil && this.pausedUntil > this.now()) return;
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushOnce();
    }, delayMs);
  }

  async flushOnce(): Promise<void> {
    if (!this.active || this.inFlight || this.pending.length === 0) return;
    if (this.pausedUntil && this.pausedUntil > this.now()) return;

    const uncached: ViewportQueueEntry[] = [];
    for (const entry of this.pending) {
      if (entry.el.isConnected === false) continue;
      const hit = this.getCached(this.tgt, entry.text);
      if (hit) {
        if (this.deps.applyTranslation(entry.el, hit.text)) {
          this.translatedCount += 1;
        }
      } else {
        uncached.push(entry);
      }
    }
    this.pending = uncached;
    if (this.pending.length === 0) {
      this.emit();
      return;
    }

    const { batch, rest } = sliceViewportBatch(
      this.pending,
      VIEWPORT_BATCH_MAX_ITEMS,
      VIEWPORT_BATCH_MAX_CHARS,
      VIEWPORT_ITEM_MAX_CHARS
    );
    this.pending = rest;
    if (batch.length === 0) {
      this.emit();
      return;
    }

    const batchTgt = this.tgt;
    this.inFlight = true;
    this.emit();

    const res = await this.deps.sendBatch(
      batchTgt,
      batch.map((b) => ({ id: b.id, text: b.text }))
    );
    this.inFlight = false;

    if (!this.active || batchTgt !== this.tgt) return;

    if (!res.ok) {
      this.errorCode = res.errorCode;
      this.errorMessage = res.errorMessage;
      this.pending = [...batch, ...this.pending];

      if (res.errorCode === 'RATE_LIMITED') {
        const waitSec = Math.max(1, Math.min(300, Number(res.retryAfterSec ?? 10) || 10));
        this.pausedUntil = this.now() + waitSec * 1000;
        if (this.resumeTimer !== null) clearTimeout(this.resumeTimer);
        this.resumeTimer = setTimeout(() => {
          this.resumeTimer = null;
          this.pausedUntil = null;
          this.errorCode = undefined;
          this.errorMessage = undefined;
          this.emit();
          this.scheduleFlush(80);
        }, waitSec * 1000);
      }
      this.emit();
      return;
    }

    this.errorCode = undefined;
    this.errorMessage = undefined;
    this.pausedUntil = null;

    const byId = new Map((res.items ?? []).map((it) => [it.id, it]));
    for (const entry of batch) {
      const translated = byId.get(entry.id);
      if (!translated?.text) continue;
      this.setCached(batchTgt, entry.text, translated.text, translated.engine || 'laly');
      // Avoid inserting identical text (e.g. brand names like "GitHub") as duplicate bilingual line
      if (normalizeDomText(translated.text).toLowerCase() === normalizeDomText(entry.text).toLowerCase()) {
        continue;
      }
      if (entry.el.isConnected !== false && this.deps.applyTranslation(entry.el, translated.text)) {
        this.translatedCount += 1;
      }
    }

    this.emit();
    if (this.pending.length > 0) {
      this.scheduleFlush(100);
    }
  }

  private clearTimers(): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  private emit(): void {
    this.deps.onStateChange?.(this.getSnapshot());
  }
}
