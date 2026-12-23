// lib/sso-sessions.ts
// Server-side helpers for single sign-on sessions (isce-infra docs/specs/isce-single-sign-on.md, §10).
// Everything here is off unless SSO_SESSIONS=on, and isce-auth answers 404 until its own
// SSO_GLOBAL_LOGOUT is on, so either switch alone is enough to put the old behaviour back.
import { cookies } from 'next/headers';
import { authLogger } from '@/lib/auth-logger';
import { PRODUCTS } from '@/lib/products';

export function ssoSessionsOn(): boolean {
	return process.env.SSO_SESSIONS === 'on';
}

function authApiBase(): string | undefined {
	return process.env.AUTH_API_URL || process.env.NEXT_PUBLIC_AUTH_API_URL;
}

const WEEK = 60 * 60 * 24 * 7;

/**
 * An access token that works now: the cookie's, or a fresh one made from the
 * refresh cookie (the rotated tokens are written back, as /api/auth/session does,
 * unless `persist` is false: a sign-out is about to clear them anyway).
 * Null when this browser has no usable session.
 */
export async function usableAccessToken(
	persist = true,
): Promise<string | null> {
	const store = await cookies();
	const token = store.get('isce_auth_token')?.value;
	if (token) {
		try {
			const { exp } = JSON.parse(atob(token.split('.')[1]));
			if (!exp || exp > Math.floor(Date.now() / 1000) + 5) return token;
		} catch {}
	}
	const refreshToken = store.get('isce_refresh_token')?.value;
	const base = authApiBase();
	if (!refreshToken || !base) return null;
	try {
		const res = await fetch(`${base}/auth/refresh`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ refreshToken }),
			signal: AbortSignal.timeout(5000),
		});
		if (!res.ok) return null;
		const data = await res.json();
		if (!persist) return data.accessToken;
		const secure = process.env.NODE_ENV === 'production';
		const payload = JSON.parse(atob(data.accessToken.split('.')[1]));
		const now = Math.floor(Date.now() / 1000);
		store.set('isce_auth_token', data.accessToken, {
			httpOnly: true,
			secure,
			sameSite: 'lax',
			path: '/',
			maxAge: Math.max((payload.exp || now + 3600) - now, 0),
		});
		store.set('isce_refresh_token', data.refreshToken, {
			httpOnly: true,
			secure,
			sameSite: 'lax',
			path: '/',
			maxAge: WEEK,
		});
		return data.accessToken;
	} catch {
		return null;
	}
}

export type SessionsCall =
	| { ok: true; body: any }
	| { ok: false; status: number };

/** POST to isce-auth's /auth/sessions/<path> as the signed-in person. */
export async function callSessions(
	path: 'list' | 'end',
	body: Record<string, unknown>,
	persist = true,
): Promise<SessionsCall> {
	const base = authApiBase();
	const access = await usableAccessToken(persist);
	if (!base || !access) return { ok: false, status: 401 };
	try {
		const res = await fetch(`${base}/auth/sessions/${path}`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${access}`,
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(5000),
		});
		if (!res.ok) return { ok: false, status: res.status };
		return { ok: true, body: await res.json() };
	} catch (err) {
		authLogger.warn('SESSIONS', 'isce-auth sessions call failed', {
			path,
			error: err instanceof Error ? err.message : 'unknown',
		});
		return { ok: false, status: 502 };
	}
}

/** This browser's own refresh token, to say which session is "this one". */
export async function ownRefreshToken(): Promise<string | undefined> {
	return (await cookies()).get('isce_refresh_token')?.value;
}

/**
 * Names of the ISCE apps this browser was signed in to, for the signed-out
 * page. Only names we ship are ever kept, so a made-up value can't put text
 * on the page.
 */
export function knownProductNames(names: unknown): string[] {
	if (!Array.isArray(names)) return [];
	// isce-auth names its clients like "Store Web (LYDYA)"; show the product's own name.
	const found: string[] = [];
	for (const n of names) {
		if (typeof n !== 'string') continue;
		const lower = n.toLowerCase();
		const product = PRODUCTS.find((p) => lower === p.name.toLowerCase() || lower.includes(`(${p.name.toLowerCase()})`));
		if (product && !found.includes(product.name)) found.push(product.name);
	}
	return found;
}

/** The app names this browser's session had sign-ins for (empty when unknown). */
export async function thisBrowsersApps(): Promise<string[]> {
	if (!ssoSessionsOn()) return [];
	const refreshToken = await ownRefreshToken();
	if (!refreshToken) return [];
	const listed = await callSessions('list', { refreshToken }, false);
	if (!listed.ok) return [];
	const mine = (listed.body.sessions ?? []).find((s: any) => s.current);
	return knownProductNames(mine?.apps);
}

/**
 * Ends this browser's session at isce-auth, before its cookies are cleared.
 * Returns the app names that were signed in (for the signed-out page). Never
 * throws: a failure leaves the tokens to die at their next refresh.
 */
export async function endThisBrowsersSession(): Promise<string[]> {
	if (!ssoSessionsOn()) return [];
	const refreshToken = await ownRefreshToken();
	if (!refreshToken) return [];
	let apps: string[] = [];
	const listed = await callSessions('list', { refreshToken }, false);
	if (listed.ok) {
		const mine = (listed.body.sessions ?? []).find((s: any) => s.current);
		apps = knownProductNames(mine?.apps);
	}
	const ended = await callSessions('end', { refreshToken }, false);
	authLogger.log('SESSIONS', 'End this browser session', {
		ok: ended.ok,
		status: ended.ok ? 200 : ended.status,
	});
	return apps;
}
