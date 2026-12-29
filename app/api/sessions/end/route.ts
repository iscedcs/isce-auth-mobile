import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { forgetThisDevice } from '@/lib/two-factor';
import { callSessions, ssoSessionsOn, thisBrowsersApps } from '@/lib/sso-sessions';
import {
	CHAIN_COOKIE,
	buildHops,
	chainCookieOptions,
	encodeChain,
	frontChannelOn,
} from '@/lib/sso-chain';

/**
 * End one other session (`{ sessionId }`) or all of them (`{ everywhere: true }`).
 * Ending this browser's own session is /api/logout. CSRF is checked in proxy.ts.
 */
export async function POST(req: Request) {
	if (!ssoSessionsOn()) return NextResponse.json({ error: 'off' }, { status: 404 });
	let body: any = null;
	try {
		body = await req.json();
	} catch {}
	const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : null;
	const everywhere = body?.everywhere === true;
	if (!!sessionId === everywhere) {
		return NextResponse.json({ error: 'Bad request' }, { status: 400 });
	}
	// This browser's apps, read before the session is ended, to clear them too.
	const apps = everywhere && frontChannelOn() ? await thisBrowsersApps() : [];
	const result = await callSessions(
		'end',
		everywhere ? { everywhere: true } : { sessionId },
	);
	if (!result.ok) {
		return NextResponse.json({ error: 'Could not end it' }, { status: result.status === 401 ? 401 : 502 });
	}
	const hops = everywhere && frontChannelOn() ? buildHops() : [];
	const res = NextResponse.json({ success: true, chain: hops.length > 0 });
	if (hops.length) {
		res.cookies.set(
			CHAIN_COOKIE,
			encodeChain({ hops, apps, redirect: null }),
			chainCookieOptions(),
		);
	}
	if (everywhere) {
		// This browser's session was one of them.
		await forgetThisDevice();
		const store = await cookies();
		for (const name of ['isce_auth_token', 'isce_refresh_token', 'isce_logged_in']) {
			store.set(name, '', { maxAge: 0, path: '/' });
		}
	}
	return res;
}
