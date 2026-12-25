/**
 * Sign-out that takes effect straight away on every device
 * (isce-infra docs/specs/isce-single-sign-on-all-devices.md).
 *
 * A token is checked by its signature, so it stays good until it expires.
 * isce-auth lists the sessions ended recently; a token whose `sid` is on the
 * list is refused. Server only. Off unless SSO_INSTANT_SIGNOUT=on.
 */
const REFRESH_MS = 5000;
const TIMEOUT_MS = 2000;

let ended = new Set<string>();
let fetchedAt = 0;
let inflight: Promise<void> | null = null;

async function refresh(): Promise<void> {
	const base = (
		process.env.AUTH_API_URL || process.env.NEXT_PUBLIC_AUTH_API_URL
	)?.replace(/\/+$/, '');
	const key = process.env.INTERNAL_API_KEY;
	if (!base || !key) return;
	try {
		const res = await fetch(`${base}/internal/sessions/ended`, {
			headers: { 'x-internal-key': key },
			cache: 'no-store',
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) return;
		const body = (await res.json()) as { ids?: unknown };
		if (Array.isArray(body.ids)) ended = new Set(body.ids as string[]);
	} catch {
		// isce-auth unreachable: the last list stands.
	}
}

/** The list is at most 5 seconds old. */
export async function isSessionEnded(sid: unknown): Promise<boolean> {
	if (process.env.SSO_INSTANT_SIGNOUT !== 'on') return false;
	if (typeof sid !== 'string' || !sid) return false;

	if (Date.now() - fetchedAt >= REFRESH_MS) {
		inflight ??= refresh().finally(() => {
			fetchedAt = Date.now();
			inflight = null;
		});
		await inflight;
	}
	return ended.has(sid);
}
