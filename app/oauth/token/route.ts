import { forwardToAuthApi } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** Called by Claude's and ChatGPT's servers and the MCP server, never by a browser. */
export async function POST(req: Request) {
	const res = await forwardToAuthApi('/oauth/token', req, { method: 'POST', body: await req.text() });
	res.headers.set('cache-control', 'no-store');
	res.headers.set('pragma', 'no-cache');
	return res;
}
