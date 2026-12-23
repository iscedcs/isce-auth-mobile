import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
	CHAIN_COOKIE,
	chainCookieOptions,
	decodeChain,
	encodeChain,
	frontChannelOn,
	hopUrl,
	signedOutUrl,
} from '@/lib/sso-chain';

/**
 * Next stop of the sign-out chain (docs/specs/isce-single-sign-on-immediate-logout.md).
 * Each app visited clears its own cookies and sends the browser back here, until
 * none are left; then the person lands on the signed-out page. Nothing in the
 * request decides where the browser goes: the hops come from our own cookie and
 * are checked against the shipped products.
 */
export async function GET() {
	const authBase = process.env.NEXT_PUBLIC_URL!;
	const store = await cookies();
	const state = frontChannelOn() ? decodeChain(store.get(CHAIN_COOKIE)?.value) : null;

	if (!state) {
		// No sign-out in progress: nothing to chain.
		return NextResponse.redirect(new URL('/sign-in', authBase));
	}

	const [next, ...rest] = state.hops;
	if (next) {
		const res = NextResponse.redirect(hopUrl(next, authBase));
		res.cookies.set(CHAIN_COOKIE, encodeChain({ ...state, hops: rest }), chainCookieOptions());
		return res;
	}

	const res = NextResponse.redirect(signedOutUrl(authBase, state));
	res.cookies.set(CHAIN_COOKIE, '', { ...chainCookieOptions(), maxAge: 0 });
	return res;
}
