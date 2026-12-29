import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { forgetThisDevice } from '@/lib/two-factor';
import { getSafeRedirect } from '@/lib/safe-redirect';
import { endThisBrowsersSession, ssoSessionsOn } from '@/lib/sso-sessions';
import {
	CHAIN_COOKIE,
	buildHops,
	chainCookieOptions,
	encodeChain,
	frontChannelOn,
} from '@/lib/sso-chain';

// Get allowed origins from environment variable
function getAllowedOrigins(): string[] {
	const origins = process.env.NEXT_PUBLIC_ALLOWED_APP_ORIGINS || '';
	return origins
		.split(',')
		.map((origin) => origin.trim())
		.filter(Boolean);
}

// Check if origin is allowed
function isOriginAllowed(origin: string | null): boolean {
	if (!origin) return false;
	const allowed = getAllowedOrigins();
	return allowed.includes(origin);
}

// Create CORS headers
function getCorsHeaders(origin: string | null) {
	const headers: Record<string, string> = {};

	if (origin && isOriginAllowed(origin)) {
		headers['Access-Control-Allow-Origin'] = origin;
		headers['Access-Control-Allow-Credentials'] = 'true';
		headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
		headers['Access-Control-Allow-Headers'] =
			'Content-Type, Authorization, X-Requested-With';
		headers['Access-Control-Max-Age'] = '86400'; // 24 hours
	}

	return headers;
}

// Handle OPTIONS preflight request
export async function OPTIONS(req: Request) {
	const origin = req.headers.get('origin');
	const headers = getCorsHeaders(origin);

	return new NextResponse(null, {
		status: 204,
		headers,
	});
}

export async function GET(req: Request) {
	const origin = req.headers.get('origin');
	const url = new URL(req.url);
	const redirectParam =
		url.searchParams.get('redirect') ||
		url.searchParams.get('callbackUrl') ||
		url.searchParams.get('redirect_uri') ||
		'/';

	// Build callback
	const authBase = process.env.NEXT_PUBLIC_URL!;
	let callbackUrl = `${authBase}/sign-in?prompt=login&redirect=${encodeURIComponent(
		redirectParam,
	)}`;
	let chain: string | null = null;
	let chainApps: string[] = [];

	// Single sign-on sessions: end this browser's session at isce-auth (before
	// the cookies below are cleared) and land on the signed-out page. A failed
	// call changes nothing for the person; the tokens die at their next refresh.
	if (ssoSessionsOn() && (await cookies()).get('isce_refresh_token')) {
		const apps = await endThisBrowsersSession();
		chainApps = apps;
		const safe = getSafeRedirect(redirectParam);
		const next = new URL('/signed-out', authBase);
		if (safe) next.searchParams.set('redirect', safe);
		if (apps.length) next.searchParams.set('apps', apps.join(','));
		callbackUrl = next.toString();
	}

	// Sign-out that takes effect straight away: walk the browser through the other
	// ISCE apps so each clears its own cookies before the signed-out page. The app
	// being signed out of has already cleared its own. This does not depend on what
	// isce-auth knew about the session (see CLEARING_PRODUCT_IDS).
	if (frontChannelOn()) {
		const safe = getSafeRedirect(redirectParam);
		const hops = buildHops(safe ? new URL(safe).origin : null);
		if (hops.length) {
			chain = encodeChain({ hops, apps: chainApps, redirect: safe });
			callbackUrl = new URL('/sso/chain', authBase).toString();
		}
	}

	await forgetThisDevice();

	const res = NextResponse.redirect(callbackUrl);
	if (chain) res.cookies.set(CHAIN_COOKIE, chain, chainCookieOptions());

	// Add CORS headers
	const corsHeaders = getCorsHeaders(origin);
	Object.entries(corsHeaders).forEach(([key, value]) => {
		res.headers.set(key, value);
	});

	// Cleared through cookies(), not on the response: forgetThisDevice() above
	// writes there too, and when a route uses both, Next drops `Max-Age=0` from
	// the response's cookies and leaves blank ones behind.
	const store = await cookies();

	// ❗Delete ALL NextAuth cookies
	store.set('next-auth.session-token', '', {
		path: '/',
		maxAge: 0,
	});

	store.set('__Secure-next-auth.session-token', '', {
		path: '/',
		maxAge: 0,
		secure: true,
		httpOnly: true,
	});

	store.set('next-auth.callback-url', '', {
		path: '/',
		maxAge: 0,
	});

	// Any optional custom cookies
	store.set('accessToken', '', {
		path: '/',
		maxAge: 0,
	});

	store.set('refreshToken', '', {
		path: '/',
		maxAge: 0,
	});

	store.set('isce_auth_token', '', {
		path: '/',
		maxAge: 0,
	});

	// The refresh token and the logged-in flag keep this site's session alive:
	// /api/auth/session refreshes from the refresh token, so leaving it behind
	// signed the person straight back in after a product's Logout.
	store.set('isce_refresh_token', '', {
		path: '/',
		maxAge: 0,
	});

	store.set('isce_logged_in', '', {
		path: '/',
		maxAge: 0,
	});

	return res;
}
