import { NextResponse } from 'next/server';
import {
	callAuth,
	deviceNameFrom,
	problemIn,
	saveTrustedDevice,
	trustedDeviceToken,
} from '@/lib/two-factor';

/**
 * The second step of signing in. With only a `challengeId` it tries this
 * browser's "don't ask again" cookie and answers `{ needsCode: true }` if that
 * isn't enough. CSRF is checked in proxy.ts.
 */
export async function POST(req: Request) {
	const body = await req.json().catch(() => null);
	const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
	const challengeId = text(body?.challengeId);
	const code = text(body?.code);
	const backupCode = text(body?.backupCode);
	if (!challengeId) return NextResponse.json({ error: 'Bad request' }, { status: 400 });

	const typed = !!(code || backupCode);
	const deviceTrustToken = typed ? undefined : await trustedDeviceToken();
	if (!typed && !deviceTrustToken) return NextResponse.json({ needsCode: true });

	const answer = await callAuth('/auth/signin/two-factor', {
		method: 'POST',
		body: {
			challengeId,
			code,
			backupCode,
			deviceTrustToken,
			rememberDevice: typed && body.rememberDevice === true,
			deviceName: deviceNameFrom(req.headers.get('user-agent')),
		},
	});
	// The password and email-code sign-ins answer in different shapes.
	const accessToken = answer.body?.data?.accessToken ?? answer.body?.token;
	if (answer.status !== 200 || typeof accessToken !== 'string') {
		if (!typed) return NextResponse.json({ needsCode: true });
		return NextResponse.json(
			{ error: problemIn(answer) },
			{ status: answer.status === 200 ? 502 : answer.status },
		);
	}
	await saveTrustedDevice(answer.body.deviceTrustToken);
	return NextResponse.json({
		accessToken,
		refreshToken: answer.body.data?.refreshToken ?? answer.body.refreshToken ?? null,
	});
}
