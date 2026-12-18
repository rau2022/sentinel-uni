// Sesión: login contra Keycloak a través del API Gateway (POST /api/auth/login).
// El User Service pide el token a Keycloak (cliente sentinel-mobile) y lo valida (RS256).
// Token y refresh token se guardan cifrados en el teléfono con expo-secure-store; el token
// (15 min) se renueva solo con POST /api/auth/refresh mientras la sesión de Keycloak siga activa.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, loadStoredConfig, refreshSession, setTokens, setTokensHandler, setUnauthorizedHandler, tokenSecondsLeft, type Tokens } from './api';
import { clearDraft } from './draft';
import type { User } from './types';

type Session = {
  ready: boolean;
  user: User | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

async function storeTokens(t: Tokens) {
  await SecureStore.setItemAsync('token', t.token);
  if (t.refreshToken) await SecureStore.setItemAsync('refreshToken', t.refreshToken);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const signOut = useCallback(async () => {
    setTokens(null);
    setUser(null);
    await Promise.all(['token', 'refreshToken', 'user'].map((k) => SecureStore.deleteItemAsync(k).catch(() => undefined)));
    await clearDraft(); // el borrador (texto y foto) no debe verlo el siguiente usuario
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut()); // sesión vencida o revocada → vuelve al login
    setTokensHandler((t) => void storeTokens(t)); // token renovado → se guarda cifrado
    (async () => {
      await loadStoredConfig();
      const [t, rt, u] = await Promise.all(['token', 'refreshToken', 'user'].map((k) => SecureStore.getItemAsync(k)));
      if (t && u) {
        setTokens({ token: t, refreshToken: rt });
        // Token vencido al abrir la app: se intenta renovar; si no se puede, se pide login.
        const ok = tokenSecondsLeft(t) > 60 || (await refreshSession());
        if (ok) setUser(JSON.parse(u) as User);
        else await signOut();
      }
      setReady(true);
    })();
  }, [signOut]);

  const signIn = useCallback(async (username: string, password: string) => {
    const r = await api<{ token: string; refreshToken?: string; user: User }>('/auth/login', {
      method: 'POST', body: { username, password }, auth: false,
    });
    await clearDraft();
    const tokens = { token: r.token, refreshToken: r.refreshToken ?? null };
    setTokens(tokens);
    await storeTokens(tokens);
    await SecureStore.setItemAsync('user', JSON.stringify(r.user));
    setUser(r.user);
  }, []);

  const value = useMemo(() => ({ ready, user, signIn, signOut }), [ready, user, signIn, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession fuera de SessionProvider');
  return s;
}
