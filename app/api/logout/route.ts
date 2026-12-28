import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { forgetThisDevice } from '@/lib/two-factor';
import { endThisBrowsersSession } from '@/lib/sso-sessions';
import {
	CHAIN_COOKIE,
	buildHops,
	chainCookieOptions,
	encodeChain,
	frontChannelOn,
} from '@/lib/sso-chain';

export async function POST() {
	// With single sign-on sessions on, end this browser's session at isce-auth
	// first (every ISCE app it opened goes with it). Never blocks the sign-out.
	const apps = await endThisBrowsersSession();
	await forgetThisDevice();
	const cookieStore = await cookies();

	// Clear legacy auth cookies
	cookieStore.set('accessToken', '', { maxAge: 0 });
	cookieStore.set('refreshToken', '', { maxAge: 0 });

	// Clear new httpOnly auth cookie, refresh token, and logged-in flag
	cookieStore.set('isce_auth_token', '', { maxAge: 0, path: '/' });
	cookieStore.set('isce_refresh_token', '', { maxAge: 0, path: '/' });
	cookieStore.set('isce_logged_in', '', { maxAge: 0, path: '/' });

	// Single sign-on: tell the page to walk through the other apps so each clears
	// its own cookies (/sso/chain), when that is switched on.
	const hops = frontChannelOn() ? buildHops() : [];
	const res = NextResponse.json({ success: true, apps, chain: hops.length > 0 });
	if (hops.length) {
		res.cookies.set(
			CHAIN_COOKIE,
			encodeChain({ hops, apps, redirect: null }),
			chainCookieOptions(),
		);
	}
	return res;
}
