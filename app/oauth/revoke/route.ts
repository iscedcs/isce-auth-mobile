import { forwardToAuthApi } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** Token revocation (RFC 7009): ends the app's connection. */
export async function POST(req: Request) {
	return forwardToAuthApi('/oauth/revoke', req, { method: 'POST', body: await req.text() });
}
