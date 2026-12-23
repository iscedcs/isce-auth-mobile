import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { callSessions, ssoSessionsOn } from '@/lib/sso-sessions';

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
	const result = await callSessions(
		'end',
		everywhere ? { everywhere: true } : { sessionId },
	);
	if (!result.ok) {
		return NextResponse.json({ error: 'Could not end it' }, { status: result.status === 401 ? 401 : 502 });
	}
	const res = NextResponse.json({ success: true });
	if (everywhere) {
		// This browser's session was one of them.
		const store = await cookies();
		for (const name of ['isce_auth_token', 'isce_refresh_token', 'isce_logged_in']) {
			store.set(name, '', { maxAge: 0, path: '/' });
		}
	}
	return res;
}
