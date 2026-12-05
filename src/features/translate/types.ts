export type TranslateSourceLang = 'auto' | 'zh-CN' | 'en' | 'ja' | 'ko';
export type TranslateTargetLang = 'zh-CN' | 'en' | 'ja' | 'ko';
export type PageTranslateMode = 'bilingual' | 'replace' | 'snippet';

export interface TranslateInputItem {
  id: string;
  text: string;
}

export interface TranslateRequestPayload {
  src: TranslateSourceLang;
  tgt: TranslateTargetLang;
  items: TranslateInputItem[];
}

export interface TranslateResultItem {
  id: string;
  text: string;
  engine: string;
  cached: boolean;
  elapsed_ms: number;
}

export interface TranslateResponseEnvelope {
  ok: boolean;
  data: {
    src: string;
    tgt: string;
    items: TranslateResultItem[];
  } | null;
  meta?: {
    count?: number;
    total_elapsed_ms?: number;
  } | null;
  error?:
    | string
    | {
        code?: string;
        message?: string;
        retry_after?: number;
      }
    | null;
  retry_after?: number;
}

export type TranslateErrorCode =
  | 'AUTH_REQUIRED'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'BAD_REQUEST'
  | 'RESTRICTED_PAGE'
  | 'PERMISSION_REQUIRED'
  | 'SERVER';

export interface TranslateBatchResponse {
  ok: boolean;
  src: TranslateSourceLang;
  tgt: TranslateTargetLang;
  items: TranslateResultItem[];
  errorCode?: TranslateErrorCode;
  errorMessage?: string;
  retryAfterSec?: number;
}

export interface PageTranslateStatus {
  active: boolean;
  mode: PageTranslateMode;
  tgt: TranslateTargetLang;
  translatedCount: number;
  pendingCount: number;
  pausedUntil: number | null;
  errorCode?: TranslateErrorCode;
  errorMessage?: string;
}

export interface TranslateLimits {
  maxItems: number;
  maxTotalChars: number;
  maxItemChars: number;
}

export const TRANSLATE_API_ENDPOINT = 'https://lalyvip.com/deal/api/translate';

/** Hard limits locked by POST /deal/api/translate contract. */
export const TRANSLATE_API_LIMITS: TranslateLimits = {
  maxItems: 30,
  maxTotalChars: 8000,
  maxItemChars: 2000,
};

/** Stricter L2 viewport batching limits to protect backend quota. */
export const TRANSLATE_VIEWPORT_LIMITS: TranslateLimits = {
  maxItems: 15,
  maxTotalChars: 4000,
  maxItemChars: 2000,
};

export const AUTH_REQUIRED_ZH = '登录 Laly 账号免费开启翻译';
export const AUTH_REQUIRED_EN = 'Sign in to Laly to unlock free translation';

export const TRANSLATE_LANG_OPTIONS: Array<{
  code: TranslateTargetLang;
  labelZh: string;
  labelEn: string;
}> = [
  { code: 'zh-CN', labelZh: '简体中文', labelEn: 'Chinese (Simplified)' },
  { code: 'en', labelZh: 'English', labelEn: 'English' },
  { code: 'ja', labelZh: '日本語', labelEn: 'Japanese' },
  { code: 'ko', labelZh: '한국어', labelEn: 'Korean' },
];
