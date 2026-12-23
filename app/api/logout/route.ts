import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { endThisBrowsersSession } from '@/lib/sso-sessions';

export async function POST() {
	// With single sign-on sessions on, end this browser's session at isce-auth
	// first (every ISCE app it opened goes with it). Never blocks the sign-out.
	const apps = await endThisBrowsersSession();
	const cookieStore = await cookies();

	// Clear legacy auth cookies
	cookieStore.set('accessToken', '', { maxAge: 0 });
	cookieStore.set('refreshToken', '', { maxAge: 0 });

	// Clear new httpOnly auth cookie, refresh token, and logged-in flag
	cookieStore.set('isce_auth_token', '', { maxAge: 0, path: '/' });
	cookieStore.set('isce_refresh_token', '', { maxAge: 0, path: '/' });
	cookieStore.set('isce_logged_in', '', { maxAge: 0, path: '/' });

	return NextResponse.json({ success: true, apps });
}
