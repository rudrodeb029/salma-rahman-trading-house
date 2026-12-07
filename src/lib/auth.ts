import { useCallback, useEffect, useState } from 'react';

/**
 * Lightweight admin login for the /admin panel.
 *
 * Note: all business data lives in this browser's localStorage, so this is a
 * sign-in gate for the panel UI, not server-side security.
 */

const SESSION_KEY = 'srth-admin-session';
const CRED_KEY = 'srth-admin-credentials';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SALT = 'srth::v1::';

export const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_PASSWORD_HASH =
  'f118b43a53a848fdfce2a59222957714645e896982edb5bcf7e78b7462d6e080';

interface StoredCredentials {
  username: string;
  hash: string;
}

interface StoredSession {
  username: string;
  expiresAt: number;
}

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(SALT + password);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readCredentials(): StoredCredentials {
  try {
    const raw = window.localStorage.getItem(CRED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredCredentials>;
      if (parsed.username && parsed.hash) {
        return { username: parsed.username, hash: parsed.hash };
      }
    }
  } catch {
    // fall through to defaults
  }
  return { username: DEFAULT_ADMIN_USERNAME, hash: DEFAULT_PASSWORD_HASH };
}

export function getAdminUsername(): string {
  return readCredentials().username;
}

export async function verifyCredentials(username: string, password: string): Promise<boolean> {
  const creds = readCredentials();
  if (username.trim().toLowerCase() !== creds.username.toLowerCase()) return false;
  return (await hashPassword(password)) === creds.hash;
}

function readSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.username || typeof parsed.expiresAt !== 'number') return null;
    if (parsed.expiresAt < Date.now()) {
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSession(username: string) {
  const session: StoredSession = { username, expiresAt: Date.now() + SESSION_TTL_MS };
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export async function changeAdminCredentials(input: {
  currentPassword: string;
  newUsername: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const creds = readCredentials();
  if ((await hashPassword(input.currentPassword)) !== creds.hash) {
    return { ok: false, error: 'Current password is incorrect.' };
  }
  const username = input.newUsername.trim();
  if (username.length < 3) return { ok: false, error: 'Username must be at least 3 characters.' };
  if (input.newPassword.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters.' };
  }
  const next: StoredCredentials = { username, hash: await hashPassword(input.newPassword) };
  window.localStorage.setItem(CRED_KEY, JSON.stringify(next));
  writeSession(username);
  window.dispatchEvent(new Event('srth-auth-change'));
  return { ok: true };
}

export type AuthStatus = 'loading' | 'out' | 'in';

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>('loading');

  const refresh = useCallback(() => {
    setStatus(readSession() ? 'in' : 'out');
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('srth-auth-change', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('srth-auth-change', refresh);
    };
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const ok = await verifyCredentials(username, password);
    if (ok) {
      writeSession(readCredentials().username);
      window.dispatchEvent(new Event('srth-auth-change'));
    }
    return ok;
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new Event('srth-auth-change'));
  }, []);

  return { status, login, logout };
}
