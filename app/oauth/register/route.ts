import { forwardToAuthApi } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** Dynamic client registration (RFC 7591); isce-auth accepts only Claude's and ChatGPT's return addresses. */
export async function POST(req: Request) {
	return forwardToAuthApi('/oauth/register', req, { method: 'POST', body: await req.text() });
}
