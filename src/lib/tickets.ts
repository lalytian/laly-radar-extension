export const DEAL_TICKETS_API = 'https://lalyvip.com/deal/api/tickets';

export interface InvalidReportInput {
  kind?: string;
  title: string;
  description: string;
  targetType?: string;
  targetId?: string;
  targetUrl?: string;
}

export interface InvalidReportOutcome {
  ok: boolean;
  reason?: 'auth_required' | 'invalid_input' | 'network_error';
  ticketId?: string;
}

/**
 * Submit an invalid/broken-link/relay report ticket.
 * Strictly requires an authenticated Bearer token per backend spec-v2 & security lock.
 */
export async function submitInvalidReport(
  input: InvalidReportInput,
  accessToken?: string
): Promise<InvalidReportOutcome> {
  if (!accessToken) {
    return { ok: false, reason: 'auth_required' };
  }
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title) {
    return { ok: false, reason: 'invalid_input' };
  }

  const baseBody = description || title;
  const cleanUrl = input.targetUrl?.trim() ?? '';
  const bodyWithUrl =
    cleanUrl && !baseBody.includes(cleanUrl)
      ? `${baseBody}\n目标链接：${cleanUrl}`
      : baseBody;
  const bodyText = bodyWithUrl.slice(0, 2000);

  try {
    const res = await fetch(DEAL_TICKETS_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      body: JSON.stringify({
        kind: input.kind ?? '报失效',
        title,
        body: bodyText,
        description: description || title,
        target_type: input.targetType,
        target_id: input.targetId,
        target_url: cleanUrl || undefined,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: 'auth_required' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'network_error' };
    }
    const json = (await res.json()) as {
      public_id?: string;
      id?: string | number;
      ticket_id?: string | number;
      data?: { public_id?: string; id?: string | number; ticket_id?: string | number };
    };
    const tid =
      json.data?.public_id ??
      json.data?.ticket_id ??
      json.data?.id ??
      json.public_id ??
      json.ticket_id ??
      json.id;
    return {
      ok: true,
      ticketId: tid !== undefined ? String(tid) : undefined,
    };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}
