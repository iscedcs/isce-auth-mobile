import { NextResponse } from 'next/server';
import {
	callSessions,
	knownProductNames,
	ownRefreshToken,
	ssoSessionsOn,
} from '@/lib/sso-sessions';

/**
 * The signed-in person's browser sessions. `{ enabled: false }` when the
 * feature is off here or at isce-auth, so pages can simply hide themselves.
 */
export async function GET() {
	if (!ssoSessionsOn()) return NextResponse.json({ enabled: false });
	const refreshToken = await ownRefreshToken();
	const result = await callSessions('list', { refreshToken });
	if (!result.ok) {
		if (result.status === 404) return NextResponse.json({ enabled: false });
		return NextResponse.json(
			{ enabled: true, error: 'unavailable' },
			{ status: result.status === 401 ? 401 : 502 },
		);
	}
	const sessions = (result.body.sessions ?? []).map((s: any) => ({
		id: String(s.id),
		current: !!s.current,
		device: String(s.device ?? 'Unknown device'),
		apps: knownProductNames(s.apps),
		lastActiveAt: s.lastActiveAt,
	}));
	return NextResponse.json({ enabled: true, sessions });
}
