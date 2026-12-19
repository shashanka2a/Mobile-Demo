/**
 * Server-side ArcGIS OAuth 2.0 App Authentication (client_credentials) token service.
 *
 * Security invariants:
 * - Reads ARCGIS_CLIENT_ID and ARCGIS_CLIENT_SECRET exclusively on the server.
 * - Never logs, returns, or serializes credentials or raw tokens into logs.
 * - Caches valid tokens in memory with proactive renewal before expiry and
 *   deduplicates concurrent refresh requests.
 */

const ARCGIS_TOKEN_ENDPOINT = 'https://www.arcgis.com/sharing/rest/oauth2/token';
const RENEWAL_BUFFER_MS = 120_000; // Renew 2 minutes prior to expiration
const DEFAULT_EXPIRATION_MINUTES = 120; // Request 2-hour app tokens

export type ArcGisAuthErrorCode =
  | 'ARCGIS_CONFIG_MISSING'
  | 'ARCGIS_AUTH_INVALID'
  | 'ARCGIS_NETWORK_ERROR';

export interface ArcGisTokenResult {
  ok: true;
  configured: true;
  authenticated: true;
  token: string;
  expiresAt: number; // Unix ms
  expiresIn: number; // Remaining seconds
  cached: boolean;
}

export interface ArcGisTokenError {
  ok: false;
  configured: boolean;
  authenticated: false;
  errorCode: ArcGisAuthErrorCode;
  message: string;
  httpStatus: number;
}

export type ArcGisTokenResponse = ArcGisTokenResult | ArcGisTokenError;

interface CachedToken {
  token: string;
  expiresAt: number;
}

// Module-level cache persists across requests in the same server instance.
let cachedToken: CachedToken | null = null;
let inFlightRequest: Promise<ArcGisTokenResponse> | null = null;

function getCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.ARCGIS_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.ARCGIS_CLIENT_SECRET?.trim() || '';
  if (!clientId || !clientSecret) {
    return null;
  }
  return { clientId, clientSecret };
}

export function isArcGisConfigured(): boolean {
  return getCredentials() !== null;
}

export function clearArcGisTokenCache(): void {
  cachedToken = null;
}

async function fetchNewArcGisToken(): Promise<ArcGisTokenResponse> {
  const creds = getCredentials();
  if (!creds) {
    return {
      ok: false,
      configured: false,
      authenticated: false,
      errorCode: 'ARCGIS_CONFIG_MISSING',
      message:
        'ArcGIS OAuth credentials are not configured. Set ARCGIS_CLIENT_ID and ARCGIS_CLIENT_SECRET in .env.local (or Vercel environment variables).',
      httpStatus: 503,
    };
  }

  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    grant_type: 'client_credentials',
    expiration: String(DEFAULT_EXPIRATION_MINUTES),
    f: 'json',
  });

  try {
    const response = await fetch(ARCGIS_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      cache: 'no-store',
    });

    const data = (await response.json().catch(() => null)) as
      | {
          access_token?: string;
          expires_in?: number;
          error?: {
            code?: number;
            error?: string;
            message?: string;
            error_description?: string;
          };
          error_description?: string;
        }
      | null;

    if (!response.ok || !data || data.error || !data.access_token) {
      cachedToken = null;
      const reason =
        data?.error?.error_description ||
        data?.error?.message ||
        data?.error_description ||
        `HTTP ${response.status}`;

      return {
        ok: false,
        configured: true,
        authenticated: false,
        errorCode: 'ARCGIS_AUTH_INVALID',
        message: `ArcGIS OAuth authentication failed (${reason}). Verify ARCGIS_CLIENT_ID and ARCGIS_CLIENT_SECRET.`,
        httpStatus: 502,
      };
    }

    const expiresInSec =
      typeof data.expires_in === 'number' && data.expires_in > 0
        ? data.expires_in
        : DEFAULT_EXPIRATION_MINUTES * 60;
    const expiresAt = Date.now() + expiresInSec * 1000;

    cachedToken = {
      token: data.access_token,
      expiresAt,
    };

    return {
      ok: true,
      configured: true,
      authenticated: true,
      token: data.access_token,
      expiresAt,
      expiresIn: expiresInSec,
      cached: false,
    };
  } catch {
    return {
      ok: false,
      configured: true,
      authenticated: false,
      errorCode: 'ARCGIS_NETWORK_ERROR',
      message:
        'Unable to reach the ArcGIS OAuth token service. Check network connectivity and try again.',
      httpStatus: 503,
    };
  }
}

export async function getArcGisAccessToken(options?: {
  forceRefresh?: boolean;
}): Promise<ArcGisTokenResponse> {
  const forceRefresh = options?.forceRefresh ?? false;

  if (!forceRefresh && cachedToken) {
    const remainingMs = cachedToken.expiresAt - Date.now();
    if (remainingMs > RENEWAL_BUFFER_MS) {
      return {
        ok: true,
        configured: true,
        authenticated: true,
        token: cachedToken.token,
        expiresAt: cachedToken.expiresAt,
        expiresIn: Math.floor(remainingMs / 1000),
        cached: true,
      };
    }
  }

  if (forceRefresh) {
    cachedToken = null;
  }

  if (!inFlightRequest) {
    inFlightRequest = fetchNewArcGisToken().finally(() => {
      inFlightRequest = null;
    });
  }

  return inFlightRequest;
}
