'use client';

export type ClientArcGisAuthStatus =
  | 'initializing'
  | 'authenticated'
  | 'unconfigured'
  | 'invalid_credentials'
  | 'offline'
  | 'error';

export interface ClientArcGisAuthState {
  status: ClientArcGisAuthStatus;
  authenticated: boolean;
  configured: boolean;
  token: string | null;
  expiresAt: number | null;
  message: string | null;
  errorCode: string | null;
}

interface TokenApiResponse {
  configured: boolean;
  authenticated: boolean;
  token?: string;
  expiresAt?: number;
  expiresIn?: number;
  errorCode?: string;
  message?: string;
}

const CLIENT_RENEWAL_BUFFER_MS = 90_000; // Renew 90s prior to expiration

const ARCGIS_SERVERS = [
  'https://www.arcgis.com/sharing/rest',
  'https://utility.arcgis.com',
  'https://basemapstyles-api.arcgis.com',
  'https://ibasemaps-api.arcgis.com',
];

let currentState: ClientArcGisAuthState = {
  status: 'initializing',
  authenticated: false,
  configured: false,
  token: null,
  expiresAt: null,
  message: null,
  errorCode: null,
};

let renewalTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(state: ClientArcGisAuthState) => void>();

function emit(next: ClientArcGisAuthState) {
  currentState = next;
  listeners.forEach((fn) => fn(next));
}

export function subscribeArcGisAuth(
  listener: (state: ClientArcGisAuthState) => void
): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function getArcGisAuthState(): ClientArcGisAuthState {
  return currentState;
}

async function applyTokenToArcGisSdk(token: string, expiresAt: number): Promise<void> {
  const [{ default: esriConfig }, { default: IdentityManager }] = await Promise.all([
    import('@arcgis/core/config'),
    import('@arcgis/core/identity/IdentityManager'),
  ]);

  esriConfig.apiKey = token;

  for (const server of ARCGIS_SERVERS) {
    IdentityManager.registerToken({
      server,
      token,
      expires: expiresAt,
      ssl: true,
    });
  }
}

function scheduleRenewal(expiresAt: number) {
  if (renewalTimer) {
    clearTimeout(renewalTimer);
    renewalTimer = null;
  }
  const delayMs = Math.max(15_000, expiresAt - Date.now() - CLIENT_RENEWAL_BUFFER_MS);
  renewalTimer = setTimeout(() => {
    void initializeArcGisAuth({ forceRefresh: true });
  }, delayMs);
}

export function stopArcGisAuthRenewal() {
  if (renewalTimer) {
    clearTimeout(renewalTimer);
    renewalTimer = null;
  }
}

export async function initializeArcGisAuth(options?: {
  forceRefresh?: boolean;
}): Promise<ClientArcGisAuthState> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offlineState: ClientArcGisAuthState = {
      status: 'offline',
      authenticated: false,
      configured: currentState.configured,
      token: null,
      expiresAt: null,
      message: 'Device is offline. ArcGIS authentication and online satellite imagery require a connection.',
      errorCode: 'OFFLINE',
    };
    emit(offlineState);
    return offlineState;
  }

  try {
    const url = options?.forceRefresh ? '/api/arcgis/token?refresh=1' : '/api/arcgis/token';
    const res = await fetch(url, { cache: 'no-store' });
    const data = (await res.json().catch(() => null)) as TokenApiResponse | null;

    if (!res.ok || !data || !data.authenticated || !data.token) {
      const errorCode = data?.errorCode || 'ARCGIS_ERROR';
      const status: ClientArcGisAuthStatus =
        errorCode === 'ARCGIS_CONFIG_MISSING'
          ? 'unconfigured'
          : errorCode === 'ARCGIS_AUTH_INVALID'
          ? 'invalid_credentials'
          : 'error';

      const next: ClientArcGisAuthState = {
        status,
        authenticated: false,
        configured: Boolean(data?.configured),
        token: null,
        expiresAt: null,
        message:
          data?.message ||
          'ArcGIS authentication is unavailable. Check server credentials.',
        errorCode,
      };
      emit(next);
      return next;
    }

    const expiresAt = data.expiresAt || Date.now() + 3600_000;
    await applyTokenToArcGisSdk(data.token, expiresAt);
    scheduleRenewal(expiresAt);

    const next: ClientArcGisAuthState = {
      status: 'authenticated',
      authenticated: true,
      configured: true,
      token: data.token,
      expiresAt,
      message: null,
      errorCode: null,
    };
    emit(next);
    return next;
  } catch {
    const next: ClientArcGisAuthState = {
      status: 'error',
      authenticated: false,
      configured: false,
      token: null,
      expiresAt: null,
      message: 'Failed to reach /api/arcgis/token.',
      errorCode: 'NETWORK_ERROR',
    };
    emit(next);
    return next;
  }
}
