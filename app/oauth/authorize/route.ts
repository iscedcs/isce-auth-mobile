import { NextResponse } from 'next/server';
import { forwardToAuthApi } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/**
 * Where Claude or ChatGPT sends the person to connect. isce-auth checks the
 * request and answers with a redirect: to the consent page, or back to the
 * app with an error. A request it can't send back anywhere safely (unknown
 * app, unknown return address) gets our own explanation page instead.
 */
export async function GET(req: Request) {
	const { search } = new URL(req.url);
	const res = await forwardToAuthApi(`/oauth/authorize${search}`, req, { method: 'GET' });
	if (res.status !== 400) return res;

	let reason = 'invalid_request';
	try {
		const body = await res.clone().json();
		if (body?.error === 'invalid_client') reason = 'invalid_client';
	} catch {
		// Not JSON: show the general explanation.
	}
	const problem = new URL('/oauth/problem', process.env.NEXT_PUBLIC_URL || req.url);
	problem.searchParams.set('reason', reason);
	return NextResponse.redirect(problem, 302);
}
