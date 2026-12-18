// Cliente del API Gateway: la app móvil usa EXACTAMENTE el mismo backend que la web
// (WAF → Traefik → microservicios) y el mismo JWT RS256 emitido por Keycloak.
import * as SecureStore from 'expo-secure-store';

const DEFAULT_URL = process.env.EXPO_PUBLIC_API_URL ?? '';
let baseUrl = DEFAULT_URL;
let token: string | null = null;
let refreshToken: string | null = null;
let onUnauthorized: () => void = () => {};
let onTokens: (t: Tokens) => void = () => {};

export type Tokens = { token: string; refreshToken: string | null };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** URL del servidor (túnel HTTPS o IP de la PC). Se puede cambiar desde la pantalla de login. */
export const getServerUrl = () => baseUrl;

export async function setServerUrl(url: string) {
  baseUrl = url.trim().replace(/\/+$/, '');
  await SecureStore.setItemAsync('serverUrl', baseUrl);
}

export function setTokens(t: Tokens | null) {
  token = t?.token ?? null;
  refreshToken = t?.refreshToken ?? null;
}
export const getToken = () => token;
export function setUnauthorizedHandler(fn: () => void) { onUnauthorized = fn; }
/** Se llama cuando el token se renueva, para guardarlo cifrado en el teléfono. */
export function setTokensHandler(fn: (t: Tokens) => void) { onTokens = fn; }

/** Carga del almacenamiento cifrado del teléfono (Keychain en iOS, Keystore en Android). */
export async function loadStoredConfig() {
  baseUrl = (await SecureStore.getItemAsync('serverUrl')) ?? DEFAULT_URL;
}

/** Segundos de vida que le quedan al JWT (lee su "exp"). */
export function tokenSecondsLeft(jwt: string | null) {
  if (!jwt) return 0;
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(globalThis.atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))) as { exp?: number };
    return exp ? exp - Date.now() / 1000 : 0;
  } catch {
    return 0;
  }
}

// ── Renovación del token (dura 15 min) con el refresh token de Keycloak ──
let refreshing: Promise<boolean> | null = null;

/** Pide un token nuevo a POST /api/auth/refresh. Varias llamadas a la vez comparten la misma petición. */
export function refreshSession(): Promise<boolean> {
  if (!refreshToken || !baseUrl) return Promise.resolve(false);
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const r = (await res.json()) as { token: string; refreshToken?: string };
      setTokens({ token: r.token, refreshToken: r.refreshToken ?? refreshToken });
      onTokens({ token: r.token, refreshToken });
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

type Options = { method?: string; body?: unknown; form?: FormData; auth?: boolean };

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { auth = true } = opts;
  if (!baseUrl) throw new ApiError('Configura la URL del servidor', 0);
  // Renueva antes de que venza (menos de 60 s de vida).
  if (auth && token && tokenSecondsLeft(token) < 60) await refreshSession();
  let r = await send(path, opts);
  // 401: el token venció o fue revocado → se intenta renovar UNA vez y se repite la petición.
  if (r.status === 401 && auth && (await refreshSession())) r = await send(path, opts);
  const { status, data } = r;
  const err = (data as { error?: string; message?: string | string[] } | null);
  // Go responde { error }; NestJS responde { message, error: "Unauthorized" } → primero message.
  const msg = (Array.isArray(err?.message) ? err?.message.join('. ') : err?.message) ?? err?.error;
  if (status === 401 && auth) {
    onUnauthorized();
    throw new ApiError('Tu sesión expiró. Vuelve a iniciar sesión.', 401);
  }
  if (status === 403 && !msg) throw new ApiError('Bloqueado por el WAF o sin permiso (403)', 403);
  if (status === 413) throw new ApiError('La foto es demasiado grande (413)', 413);
  if (status === 429) throw new ApiError('Demasiados intentos. Espera un minuto y vuelve a probar.', 429);
  if (status < 200 || status >= 300) throw new ApiError(msg ?? `Error ${status}`, status);
  return data as T;
}

async function send(path: string, { method = 'GET', body, form, auth = true }: Options) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    if (form) {
      // Subida de archivos: el fetch global de Expo SDK 58 (expo/fetch) no acepta partes
      // { uri, name, type } de React Native; XMLHttpRequest de React Native sí las envía.
      return await xhrUpload(`${baseUrl}/api${path}`, method, headers, form);
    }
    const res = await fetch(`${baseUrl}/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    return { status: res.status, data: (await res.json().catch(() => ({}))) as unknown };
  } catch {
    throw new ApiError(`No se pudo conectar con ${baseUrl}. Revisa la URL y que el servidor esté encendido.`, 0);
  }
}

function xhrUpload(url: string, method: string, headers: Record<string, string>, form: FormData) {
  return new Promise<{ status: number; data: unknown }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.timeout = 60000;
    xhr.onload = () => {
      let data: unknown = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* respuesta sin JSON (p. ej. 403 del WAF) */ }
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error('network'));
    xhr.ontimeout = () => reject(new Error('timeout'));
    xhr.send(form);
  });
}

/**
 * Descarga la evidencia con el JWT y la devuelve como data URI para el componente <Image>.
 * (Pasar la cabecera Authorization directamente a <Image> no es fiable en Android, por eso
 * la imagen se descarga igual que el resto de la API y se muestra desde memoria.)
 */
export async function evidenceDataUri(incidentId: string): Promise<string> {
  if (token && tokenSecondsLeft(token) < 60) await refreshSession();
  const get = () => fetch(`${baseUrl}/api/incidents/${incidentId}/evidence`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  let res = await get();
  if (res.status === 401 && (await refreshSession())) res = await get();
  if (!res.ok) throw new ApiError(`No se pudo cargar la evidencia (${res.status})`, res.status);
  const type = (res.headers.get('content-type') ?? 'image/jpeg').split(';')[0];
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x2000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x2000));
  return `data:${type};base64,${globalThis.btoa(bin)}`;
}

/** Estado de los microservicios, igual que las etiquetas de la web. */
export async function health(): Promise<Array<[string, boolean]>> {
  const services = ['users', 'incidents', 'triage', 'notifications', 'audit'];
  return Promise.all(services.map(async (s) => {
    try {
      const r = await fetch(`${baseUrl}/api/health/${s}`);
      return [s, r.ok] as [string, boolean];
    } catch {
      return [s, false] as [string, boolean];
    }
  }));
}
