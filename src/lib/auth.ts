import { storageGet, storageRemove, storageSet } from './cache';
import type { AuthProvider, AuthSession, AuthUser } from '../types/radar';

export const AUTH_BASE = 'https://lalyvip.com/auth';
export const AUTH_SESSION_KEY = 'laly_radar_auth_session';

export class AuthBackendUnavailableError extends Error {
  constructor(message = 'Backend /auth endpoint returned 404') {
    super(message);
    this.name = 'AuthBackendUnavailableError';
  }
}

export class AuthCancelledError extends Error {
  constructor(message = 'User cancelled OAuth flow') {
    super(message);
    this.name = 'AuthCancelledError';
  }
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function generateRandomString(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

/**
 * RFC 7636 PKCE S256 challenge = BASE64URL(SHA256(ASCII(verifier)))
 */
export async function computePkceChallenge(verifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return base64UrlEncode(new Uint8Array(digest));
}

export function buildAuthLoginUrl(params: {
  provider: AuthProvider;
  redirectUri: string;
  codeChallenge: string;
  state: string;
}): string {
  const qs = new URLSearchParams({
    provider: params.provider,
    redirect_uri: params.redirectUri,
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
    state: params.state,
  });
  return `${AUTH_BASE}/login?${qs.toString()}`;
}

export function parseAuthCallbackUrl(callbackUrl: string, expectedState: string): { code: string } {
  const parsed = new URL(callbackUrl);
  const err = parsed.searchParams.get('error');
  if (err) {
    const desc = parsed.searchParams.get('error_description') || err;
    throw new Error(desc);
  }
  const state = parsed.searchParams.get('state') || '';
  if (!expectedState || state !== expectedState) {
    throw new Error('OAuth state 校验失败');
  }
  const code = parsed.searchParams.get('code') || '';
  if (!code) {
    throw new Error('OAuth 回调缺少授权码 code');
  }
  return { code };
}

export function getExtensionRedirectUri(): string {
  if (typeof chrome !== 'undefined' && chrome.identity?.getRedirectURL) {
    return chrome.identity.getRedirectURL('oauth');
  }
  return '';
}

function launchWebAuthFlow(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.identity?.launchWebAuthFlow) {
      reject(new Error('当前环境不支持 chrome.identity.launchWebAuthFlow（请在 Chrome 扩展内使用）'));
      return;
    }
    chrome.identity.launchWebAuthFlow({ url, interactive: true }, (redirectUrl) => {
      const lastErr = chrome.runtime?.lastError?.message;
      if (lastErr) {
        if (/did not approve|cancel|closed/i.test(lastErr)) {
          reject(new AuthCancelledError(lastErr));
        } else {
          reject(new Error(lastErr));
        }
        return;
      }
      if (!redirectUrl) {
        reject(new AuthCancelledError('未返回回调地址'));
        return;
      }
      resolve(redirectUrl);
    });
  });
}

export async function loadAuthSession(): Promise<AuthSession | null> {
  const s = await storageGet<AuthSession>(AUTH_SESSION_KEY);
  if (!s || !s.access_token || !s.refresh_token || !s.user) {
    return null;
  }
  return s;
}

export async function saveAuthSession(session: AuthSession): Promise<void> {
  await storageSet(AUTH_SESSION_KEY, session);
}

export async function clearAuthSession(): Promise<void> {
  await storageRemove(AUTH_SESSION_KEY);
}

interface RawTokenPayload {
  access_token: string;
  expires_in?: number;
  refresh_token: string;
  user: AuthUser;
}

function toAuthSession(payload: RawTokenPayload): AuthSession {
  const ttlSec = typeof payload.expires_in === 'number' && payload.expires_in > 0
    ? payload.expires_in
    : 1800;
  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Date.now() + ttlSec * 1000,
    user: payload.user,
  };
}

export async function loginWithProvider(provider: AuthProvider): Promise<AuthSession> {
  const redirectUri = getExtensionRedirectUri();
  if (!redirectUri) {
    throw new Error('仅支持在 Chrome 扩展上下文中发起 OAuth 登录');
  }

  const codeVerifier = generateRandomString(32);
  const codeChallenge = await computePkceChallenge(codeVerifier);
  const state = generateRandomString(16);

  const loginUrl = buildAuthLoginUrl({
    provider,
    redirectUri,
    codeChallenge,
    state,
  });

  const callbackUrl = await launchWebAuthFlow(loginUrl);
  const { code } = parseAuthCallbackUrl(callbackUrl, state);

  const res = await fetch(`${AUTH_BASE}/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 404) {
    throw new AuthBackendUnavailableError();
  }
  const data = (await res.json().catch(() => ({}))) as Partial<RawTokenPayload> & { error?: string };
  if (!res.ok || !data.access_token || !data.refresh_token || !data.user) {
    throw new Error(data.error || `OAuth 换取 Token 失败（HTTP ${res.status}）`);
  }

  const session = toAuthSession(data as RawTokenPayload);
  await saveAuthSession(session);
  await bridgeWebCookie(session.access_token);
  return session;
}

export async function bridgeWebCookie(accessToken: string): Promise<boolean> {
  if (!accessToken) return false;
  try {
    const res = await fetch(`${AUTH_BASE}/bridge-cookie`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Laly-Client': 'ext',
      },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncSessionFromWeb(): Promise<AuthSession | null> {
  try {
    const res = await fetch(`${AUTH_BASE}/session-exchange`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Laly-Client': 'ext',
      },
      body: '{}',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json().catch(() => ({}))) as Partial<RawTokenPayload>;
    if (!data.access_token || !data.refresh_token || !data.user) {
      return null;
    }
    const session = toAuthSession(data as RawTokenPayload);
    await saveAuthSession(session);
    return session;
  } catch {
    return null;
  }
}

export async function refreshAuthSession(session: AuthSession): Promise<AuthSession> {
  const res = await fetch(`${AUTH_BASE}/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
    signal: AbortSignal.timeout(10000),
  });

  if (res.status === 401 || res.status === 403) {
    await clearAuthSession();
    throw new Error('登录状态已过期，请重新登录');
  }
  if (res.status === 404) {
    throw new AuthBackendUnavailableError();
  }
  const data = (await res.json().catch(() => ({}))) as Partial<RawTokenPayload> & { error?: string };
  if (!res.ok || !data.access_token || !data.refresh_token || !data.user) {
    throw new Error(data.error || `刷新登录态失败（HTTP ${res.status}）`);
  }

  const next = toAuthSession(data as RawTokenPayload);
  await saveAuthSession(next);
  return next;
}

export async function fetchAuthMe(accessToken: string): Promise<AuthUser> {
  const res = await fetch(`${AUTH_BASE}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 404) {
    throw new AuthBackendUnavailableError();
  }
  const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
  if (!res.ok || !data.user) {
    throw new Error(data.error || `获取用户信息失败（HTTP ${res.status}）`);
  }
  return data.user;
}

export async function getValidAccessToken(): Promise<string | null> {
  const session = await loadAuthSession();
  if (!session) return null;
  if (session.expires_at - Date.now() > 60_000) {
    return session.access_token;
  }
  try {
    const refreshed = await refreshAuthSession(session);
    return refreshed.access_token;
  } catch {
    return null;
  }
}

export async function logoutAuthSession(): Promise<void> {
  const session = await loadAuthSession();
  try {
    await fetch(`${AUTH_BASE}/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refresh_token: session?.refresh_token || '',
        also_logout_web: true,
      }),
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    // Best-effort server revocation
  }
  await clearAuthSession();
}

export async function authorizedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getValidAccessToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status !== 401) return res;

  const current = await loadAuthSession();
  if (!current) return res;
  try {
    const refreshed = await refreshAuthSession(current);
    const retryHeaders = new Headers(init.headers);
    retryHeaders.set('Authorization', `Bearer ${refreshed.access_token}`);
    return fetch(url, { ...init, headers: retryHeaders });
  } catch {
    return res;
  }
}
