import { forwardToAuthApi } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** Sign-in details for AI apps (RFC 8414). isce-auth answers; it 404s while switched off. */
export async function GET(req: Request) {
	const res = await forwardToAuthApi('/.well-known/oauth-authorization-server', req, { method: 'GET' });
	if (res.ok) res.headers.set('cache-control', 'public, max-age=300');
	return res;
}
