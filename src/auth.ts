import axios from 'axios';
import { config } from './config';

/**
 * Validate a Sanctum bearer token by calling Laravel /api/customer/me.
 * Small in-memory cache (TTL 30 s) to avoid hammering Laravel per request.
 */
const tokenCache = new Map<string, { customerId: number; expiresAt: number }>();
const TTL_MS = 30_000;

function extractCustomerId(body: any): number | null {
  if (!body) return null;
  return (
    body?.customer?.id ??
    body?.id ??
    body?.customerId ??
    null
  );
}

export async function validateCustomerToken(token: string): Promise<{ customerId: number } | null> {
  const now = Date.now();
  const cached = tokenCache.get(token);
  if (cached && cached.expiresAt > now) return { customerId: cached.customerId };

  try {
    const res = await axios.get(`${config.laravelUrl}/api/customer/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      timeout: 4000,
      validateStatus: () => true,
    });
    if (res.status !== 200) return null;
    const id = extractCustomerId(res.data?.responseBody);
    if (!id) return null;
    const customerId = Number(id);
    tokenCache.set(token, { customerId, expiresAt: now + TTL_MS });
    return { customerId };
  } catch {
    return null;
  }
}

/**
 * Authorize a subscribe request: does this customer own this booking's ride?
 * Uses the same Laravel endpoint the app polls — 200 means yes, 404 means no.
 */
export async function customerOwnsBooking(token: string, bookingId: number): Promise<boolean> {
  try {
    const res = await axios.get(`${config.laravelUrl}/api/customer/ride-status/${bookingId}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      timeout: 4000,
      validateStatus: () => true,
    });
    return res.status === 200;
  } catch {
    return false;
  }
}
