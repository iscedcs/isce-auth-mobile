import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, forwardToAuthApi, isRequestId } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** Where a code may be sent: an https site, or Claude Code on this computer. isce-auth checked it first. */
function isAppReturnAddress(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	try {
		const url = new URL(value);
		if (url.protocol === 'https:') return true;
		return url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
	} catch {
		return false;
	}
}

/**
 * The person's answer on the consent page. proxy.ts checks the CSRF token
 * (it's under /api). Only the fields isce-auth expects are passed on, and the
 * password or code is never logged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isRequestId(id)) {
		return NextResponse.json({ message: 'This request has expired. Start again from the app.' }, { status: 404 });
	}
	const token = (await cookies()).get(SESSION_COOKIE)?.value;
	if (!token) return NextResponse.json({ reason: 'signed_out' }, { status: 401 });

	let input: Record<string, unknown>;
	try {
		input = await req.json();
	} catch {
		return NextResponse.json({ message: 'Something went wrong. Try again.' }, { status: 400 });
	}

	const body: Record<string, unknown> = { approve: input?.approve === true };
	if (body.approve) {
		if (Array.isArray(input.scopes)) {
			body.scopes = input.scopes.filter((scope) => typeof scope === 'string').slice(0, 20);
		}
		if (typeof input.storeId === 'string') body.storeId = input.storeId;
		if (Array.isArray(input.products)) {
			// One entry per product: its name, its permissions and what it is limited to.
			body.products = input.products.slice(0, 5).map((item: any) => ({
				product: typeof item?.product === 'string' ? item.product : '',
				scopes: Array.isArray(item?.scopes)
					? item.scopes.filter((scope: unknown) => typeof scope === 'string').slice(0, 20)
					: [],
				...(typeof item?.targetId === 'string' ? { targetId: item.targetId } : {}),
			}));
		}
		if (typeof input.password === 'string' && input.password) body.password = input.password;
		else if (typeof input.code === 'string' && input.code.trim()) body.code = input.code.trim();
	}

	const res = await forwardToAuthApi(`/oauth/requests/${id}/decision`, req, {
		method: 'POST',
		body: JSON.stringify(body),
		bearer: token,
		contentType: 'application/json',
	});
	if (!res.ok) return res;

	const answer = await res.json().catch(() => null);
	if (!isAppReturnAddress(answer?.redirectTo)) {
		return NextResponse.json({ message: 'Something went wrong. Start again from the app.' }, { status: 502 });
	}
	return NextResponse.json({ redirectTo: answer.redirectTo }, { headers: { 'cache-control': 'no-store' } });
}
