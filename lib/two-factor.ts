// Server-side helpers for two-factor authentication (isce-auth docs/specs/two-factor-auth.md).
// isce-auth decides everything; this site passes the answers on and keeps the
// "don't ask again on this device" token in a cookie the page can't read.
import { cookies, headers } from 'next/headers';
import { authLogger } from '@/lib/auth-logger';

const TRUST_COOKIE = 'isce_device_trust';
const THIRTY_DAYS = 60 * 60 * 24 * 30;

export type TwoFactorAnswer = { status: number; body: any };

/** One call to isce-auth. Never throws; a failure to reach it is a 502. */
export async function callAuth(
	path: string,
	init: { method: 'GET' | 'POST'; body?: object; accessToken?: string },
): Promise<TwoFactorAnswer> {
	const base = process.env.AUTH_API_URL || process.env.NEXT_PUBLIC_AUTH_API_URL;
	try {
		const res = await fetch(`${base}${path}`, {
			method: init.method,
			headers: {
				'Content-Type': 'application/json',
				// isce-auth names the session after this ("Chrome on Windows").
				'User-Agent': (await headers()).get('user-agent') ?? '',
				...(init.accessToken ? { Authorization: `Bearer ${init.accessToken}` } : {}),
			},
			body: init.body ? JSON.stringify(init.body) : undefined,
			cache: 'no-store',
			signal: AbortSignal.timeout(15_000),
		});
		return { status: res.status, body: await res.json().catch(() => null) };
	} catch (err) {
		authLogger.warn('TWO-FACTOR', 'isce-auth call failed', {
			path,
			error: err instanceof Error ? err.message : 'unknown',
		});
		return { status: 502, body: null };
	}
}

/** The message to show for an answer that isn't a success. */
export function problemIn({ status, body }: TwoFactorAnswer): string {
	if (status === 429) return 'Too many tries. Wait a minute, then try again.';
	const said = Array.isArray(body?.message) ? body.message[0] : body?.message;
	// isce-auth writes these for people to read.
	if ((status === 400 || status === 403 || status === 503) && typeof said === 'string') return said;
	return 'Something went wrong. Try again.';
}

export async function trustedDeviceToken(): Promise<string | undefined> {
	return (await cookies()).get(TRUST_COOKIE)?.value;
}

export async function saveTrustedDevice(token: unknown): Promise<void> {
	if (typeof token !== 'string' || !token) return;
	(await cookies()).set(TRUST_COOKIE, token, {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax',
		path: '/',
		maxAge: THIRTY_DAYS,
	});
}

/** Signing out: this browser is asked for a code next time. Never blocks the sign-out. */
export async function forgetThisDevice(): Promise<void> {
	const token = await trustedDeviceToken();
	if (!token) return;
	await callAuth('/auth/two-factor/devices/forget', {
		method: 'POST',
		body: { deviceTrustToken: token },
	});
	(await cookies()).set(TRUST_COOKIE, '', { maxAge: 0, path: '/' });
}

/** "Chrome on Windows", for the person's list of remembered devices. */
export function deviceNameFrom(userAgent: string | null): string {
	const ua = userAgent ?? '';
	const browser =
		[
			['Edg', 'Edge'],
			['OPR', 'Opera'],
			['SamsungBrowser', 'Samsung Internet'],
			['Firefox', 'Firefox'],
			['Chrome', 'Chrome'],
			['CriOS', 'Chrome'],
			['Safari', 'Safari'],
		].find(([mark]) => ua.includes(mark))?.[1] ?? 'A browser';
	const system = [
		['Android', 'Android'],
		['iPhone', 'iPhone'],
		['iPad', 'iPad'],
		['Windows', 'Windows'],
		['Mac OS X', 'Mac'],
		['Linux', 'Linux'],
	].find(([mark]) => ua.includes(mark))?.[1];
	return system ? `${browser} on ${system}` : browser;
}
