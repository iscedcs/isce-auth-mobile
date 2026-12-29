import { NextResponse } from 'next/server';
import { usableAccessToken } from '@/lib/sso-sessions';
import { callAuth } from '@/lib/two-factor';

/** The signed-in person's settings. `{ available: false }` while it is switched off at isce-auth. */
export async function GET() {
	const accessToken = await usableAccessToken();
	if (!accessToken) return NextResponse.json({ error: 'Signed out' }, { status: 401 });
	const { status, body } = await callAuth('/auth/two-factor', { method: 'GET', accessToken });
	if (status === 200) return NextResponse.json(body);
	// An isce-auth from before two-factor has no such route.
	if (status === 404) return NextResponse.json({ available: false });
	return NextResponse.json({ error: 'Unavailable' }, { status: status === 401 ? 401 : 502 });
}
