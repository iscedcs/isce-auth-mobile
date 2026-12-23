// lib/sso-chain.ts
// Sign-out that takes effect straight away (isce-infra docs/specs/isce-single-sign-on-immediate-logout.md).
// After this browser's session ends at isce-auth, the browser is sent through each
// other ISCE app's /auth/sso-clear so every app clears its own cookies at once.
// Off unless SSO_SESSIONS=on and SSO_FRONT_CHANNEL=on.
import { PRODUCTS } from '@/lib/products';

export const CHAIN_COOKIE = 'isce_logout_chain';
export const CHAIN_COOKIE_SECONDS = 60;
export const MAX_HOPS = 6;
const CLEAR_PATH = '/auth/sso-clear';

/**
 * Products that ship /auth/sso-clear. The chain visits all of them, not only the
 * ones isce-auth says were signed in: LYNCON signs in without an OAuth client (so
 * it never shows in that list), client names do not match product names, and
 * older sign-ins are not linked to the browser session. A hop to an app the
 * person was not signed in to just clears nothing. Add a product here when its
 * /auth/sso-clear is live.
 */
export const CLEARING_PRODUCT_IDS = ['connect', 'store'];

export function frontChannelOn(): boolean {
	return (
		process.env.SSO_SESSIONS === 'on' && process.env.SSO_FRONT_CHANNEL === 'on'
	);
}

export type ChainState = {
	/** App clear URLs still to visit, in order. */
	hops: string[];
	/** Names of the apps that were signed in, for the signed-out page. */
	apps: string[];
	/** Where the person was going (already checked by getSafeRedirect). */
	redirect: string | null;
};

/** The clear URL of each shipped product, keyed by exact URL. */
function clearUrls(): Map<string, string> {
	const map = new Map<string, string>();
	for (const p of PRODUCTS) {
		if (!CLEARING_PRODUCT_IDS.includes(p.id)) continue;
		try {
			const url = new URL(CLEAR_PATH, p.url);
			map.set(url.toString(), p.name);
		} catch {
			// A product without a usable URL has nothing to clear.
		}
	}
	return map;
}

/**
 * Clear URLs for every product that has one, in product order, skipping the app
 * the person signed out from (it already cleared its own cookies).
 * At most MAX_HOPS are returned.
 */
export function buildHops(skipOrigin?: string | null): string[] {
	const hops: string[] = [];
	for (const p of PRODUCTS) {
		if (!CLEARING_PRODUCT_IDS.includes(p.id)) continue;
		let url: URL;
		try {
			url = new URL(CLEAR_PATH, p.url);
		} catch {
			continue;
		}
		if (skipOrigin && url.origin === skipOrigin) continue;
		if (!hops.includes(url.toString())) hops.push(url.toString());
		if (hops.length >= MAX_HOPS) break;
	}
	return hops;
}

export function encodeChain(state: ChainState): string {
	return Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
}

/**
 * Reads the cookie back. Anything that is not one of our own clear URLs is
 * dropped, so a forged cookie can only ever send the browser to an ISCE app.
 */
export function decodeChain(raw: string | undefined | null): ChainState | null {
	if (!raw) return null;
	try {
		const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
		if (!parsed || typeof parsed !== 'object') return null;
		const known = clearUrls();
		const hops = (Array.isArray(parsed.hops) ? parsed.hops : [])
			.filter((h: unknown): h is string => typeof h === 'string' && known.has(h))
			.slice(0, MAX_HOPS);
		const apps = (Array.isArray(parsed.apps) ? parsed.apps : []).filter(
			(a: unknown): a is string => typeof a === 'string' && PRODUCTS.some((p) => p.name === a),
		);
		const redirect = typeof parsed.redirect === 'string' ? parsed.redirect : null;
		return { hops, apps, redirect };
	} catch {
		return null;
	}
}

export function chainCookieOptions() {
	return {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax' as const,
		path: '/sso',
		maxAge: CHAIN_COOKIE_SECONDS,
	};
}

/** The signed-out page, with what ended and where to go next. */
export function signedOutUrl(authBase: string, state: Pick<ChainState, 'apps' | 'redirect'>): string {
	const next = new URL('/signed-out', authBase);
	if (state.redirect) next.searchParams.set('redirect', state.redirect);
	if (state.apps.length) next.searchParams.set('apps', state.apps.join(','));
	return next.toString();
}

/** The hop URL with the way back to the chain attached. */
export function hopUrl(hop: string, authBase: string): string {
	const url = new URL(hop);
	url.searchParams.set('next', new URL('/sso/chain', authBase).toString());
	return url.toString();
}
