import { NextResponse } from 'next/server';

const AUTH_API =
	process.env.AUTH_API_URL || process.env.NEXT_PUBLIC_AUTH_API_URL;

/**
 * POST /api/account/delete/confirm → POST /user/delete-my-account/confirm.
 * Public: the token from the email is the proof, and the person may not be
 * signed in on this device.
 */
export async function POST(req: Request) {
	try {
		const body = await req.json().catch(() => null);
		const token = typeof body?.token === 'string' ? body.token : '';
		if (!token) {
			return NextResponse.json(
				{ error: 'Open the link from the email again.' },
				{ status: 400 },
			);
		}

		const res = await fetch(`${AUTH_API}/user/delete-my-account/confirm`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token }),
		});

		const data = await res.json().catch(() => ({}));
		return NextResponse.json(data, { status: res.status });
	} catch (err) {
		console.error('[Delete Account Confirm Proxy]', err);
		return NextResponse.json(
			{ error: 'Something went wrong. Try again.' },
			{ status: 500 },
		);
	}
}
