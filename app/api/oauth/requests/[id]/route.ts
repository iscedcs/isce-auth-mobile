import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, forwardToAuthApi, isRequestId } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

/** What the consent page shows: which app, where it returns to, what it asks for. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isRequestId(id)) {
		return NextResponse.json({ message: 'This request has expired. Start again from the app.' }, { status: 404 });
	}
	const token = (await cookies()).get(SESSION_COOKIE)?.value;
	if (!token) return NextResponse.json({ reason: 'signed_out' }, { status: 401 });

	const res = await forwardToAuthApi(`/oauth/requests/${id}`, req, { method: 'GET', bearer: token });
	res.headers.set('cache-control', 'no-store');
	return res;
}
