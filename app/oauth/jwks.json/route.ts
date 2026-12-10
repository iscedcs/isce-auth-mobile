import { forwardToAuthApi } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** The public key for AI tokens only (not ISCE's normal sign-in key). */
export async function GET(req: Request) {
	const res = await forwardToAuthApi('/oauth/jwks.json', req, { method: 'GET' });
	if (res.ok) res.headers.set('cache-control', 'public, max-age=300');
	return res;
}
