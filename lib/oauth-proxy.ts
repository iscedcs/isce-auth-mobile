import { NextResponse } from 'next/server';

/**
 * Passes AI-app sign-in requests (OAuth, isce-store-api
 * docs/specs/lydya-mcp.md) through to isce-auth, so apps see auth.isce.app
 * as the issuer while isce-auth does the work. Server-side only.
 *
 * isce-auth counts requests per visitor. Coming through here they would all
 * share this server's address, so the visitor's address goes along in
 * x-isce-client-ip, vouched for by OAUTH_PROXY_SECRET. Without the secret the
 * header is left off and isce-auth counts this server instead.
 */

const AUTH_API = process.env.AUTH_API_URL || process.env.NEXT_PUBLIC_AUTH_API_URL;

/** Headers from isce-auth that callers need to see; everything else stays behind. */
const PASSED_BACK = ['content-type', 'cache-control', 'pragma', 'location', 'www-authenticate', 'retry-after'];

/** Inside Claude's 10-second limit, with room for the hop back. */
const TIMEOUT_MS = 8000;

/**
 * The visitor's address. CLIENT_IP_HEADER names the header the host sets
 * (do-connecting-ip on DigitalOcean); otherwise X-Real-IP from nginx. Never
 * X-Forwarded-For's first entry: a visitor can write that one themselves.
 */
export function visitorAddress(headers: Headers): string | null {
	const named = process.env.CLIENT_IP_HEADER?.trim().toLowerCase();
	const value = headers.get(named || 'x-real-ip')?.trim();
	return value && value.length <= 64 ? value : null;
}

export function proxyHeaders(incoming: Headers): Headers {
	const headers = new Headers();
	const secret = process.env.OAUTH_PROXY_SECRET?.trim();
	const address = visitorAddress(incoming);
	if (secret && secret.length >= 32 && address) {
		headers.set('x-isce-client-ip', address);
		headers.set('x-isce-proxy-secret', secret);
	}
	return headers;
}

/**
 * Calls isce-auth and hands back its answer. Redirects are passed on as they
 * are, not followed: /oauth/authorize answers with one.
 */
export async function forwardToAuthApi(
	path: string,
	incoming: Request,
	init: { method: 'GET' | 'POST' | 'DELETE'; body?: string; bearer?: string; contentType?: string },
): Promise<NextResponse> {
	if (!AUTH_API) {
		return NextResponse.json({ error: 'server_error', error_description: 'Sign-in is not set up.' }, { status: 503 });
	}

	const headers = proxyHeaders(incoming.headers);
	headers.set('accept', 'application/json');
	const contentType = init.contentType ?? incoming.headers.get('content-type');
	if (init.body !== undefined && contentType) headers.set('content-type', contentType);
	// Client credentials (the MCP server's token exchange) travel in Authorization.
	const authorization = incoming.headers.get('authorization');
	if (init.bearer) headers.set('authorization', `Bearer ${init.bearer}`);
	else if (authorization) headers.set('authorization', authorization);

	let upstream: Response;
	try {
		upstream = await fetch(`${AUTH_API}${path}`, {
			method: init.method,
			headers,
			body: init.body,
			redirect: 'manual',
			cache: 'no-store',
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
	} catch {
		return NextResponse.json(
			{ error: 'temporarily_unavailable', error_description: 'Sign-in is busy. Try again in a moment.' },
			{ status: 503 },
		);
	}

	const response = new NextResponse(upstream.status === 204 ? null : await upstream.arrayBuffer(), {
		status: upstream.status,
	});
	for (const name of PASSED_BACK) {
		const value = upstream.headers.get(name);
		if (value) response.headers.set(name, value);
	}
	return response;
}

/** The signed-in person's ISCE token, from the HttpOnly cookie. */
export const SESSION_COOKIE = 'isce_auth_token';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRequestId(value: string): boolean {
	return UUID.test(value);
}
