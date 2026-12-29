import { NextResponse } from 'next/server';
import { ownRefreshToken, usableAccessToken } from '@/lib/sso-sessions';
import {
	callAuth,
	deviceNameFrom,
	forgetThisDevice,
	problemIn,
	saveTrustedDevice,
} from '@/lib/two-factor';

/** What the page may ask for, and the only fields passed on for each. */
const ACTIONS: Record<string, { path: string; fields: string[] }> = {
	setup: { path: 'setup', fields: ['password', 'emailCode'] },
	enable: { path: 'enable', fields: ['code'] },
	disable: { path: 'disable', fields: ['password', 'emailCode', 'code', 'backupCode'] },
	'backup-codes': { path: 'backup-codes', fields: ['password', 'emailCode', 'code', 'backupCode'] },
	'end-devices': { path: 'devices/end', fields: ['id'] },
};

/** Changes the signed-in person's settings. CSRF is checked in proxy.ts. */
export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
	const { action } = await params;
	const allowed = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
	if (!allowed) return NextResponse.json({ error: 'Not found' }, { status: 404 });

	const sent = await req.json().catch(() => null);
	const body: Record<string, string | undefined> = {};
	for (const field of allowed.fields) {
		if (typeof sent?.[field] === 'string' && sent[field]) body[field] = sent[field];
	}

	const accessToken = await usableAccessToken();
	if (!accessToken) return NextResponse.json({ error: 'Signed out' }, { status: 401 });
	if (action === 'enable' || action === 'disable') {
		// Says which session is this one: every other one ends. Read after
		// usableAccessToken, which may have just renewed it.
		body.refreshToken = await ownRefreshToken();
	}
	if (action === 'enable') body.deviceName = deviceNameFrom(req.headers.get('user-agent'));

	const answer = await callAuth(`/auth/two-factor/${allowed.path}`, {
		method: 'POST',
		body,
		accessToken,
	});
	if (answer.status !== 200) {
		return NextResponse.json({ error: problemIn(answer) }, { status: answer.status });
	}
	if (action === 'disable') await forgetThisDevice();
	const { deviceTrustToken, ...rest } = answer.body ?? {};
	await saveTrustedDevice(deviceTrustToken);
	return NextResponse.json(rest);
}
