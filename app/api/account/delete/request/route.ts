import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const AUTH_API =
	process.env.AUTH_API_URL || process.env.NEXT_PUBLIC_AUTH_API_URL;

/**
 * POST /api/account/delete/request → POST /user/delete-my-account/request.
 * Emails a link to confirm deleting the signed-in account (isce-auth
 * docs/specs/account-deletion-link.md). Nothing is deleted yet.
 */
export async function POST() {
	try {
		const cookieStore = await cookies();
		const token = cookieStore.get('isce_auth_token')?.value;

		if (!token) {
			return NextResponse.json(
				{ error: 'Not authenticated' },
				{ status: 401 },
			);
		}

		const res = await fetch(`${AUTH_API}/user/delete-my-account/request`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
			},
		});

		const data = await res.json().catch(() => ({}));
		return NextResponse.json(data, { status: res.status });
	} catch (err) {
		console.error('[Delete Account Request Proxy]', err);
		return NextResponse.json(
			{ error: "We couldn't send the email. Try again." },
			{ status: 500 },
		);
	}
}
