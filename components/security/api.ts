/** The Security page's calls to this site's own routes. Failures carry a message to show. */
import { csrfFetch } from '@/lib/csrf-client';

export interface TwoFactorStatus {
	available: boolean;
	enabled: boolean;
	enabledAt: string | null;
	backupCodesLeft: number;
	devices: { id: string; name: string | null; lastUsedAt: string }[];
}

/** The password, or a code sent to their email. */
export type Proof = { password: string } | { emailCode: string };

export class SignedOutError extends Error {}

export async function readStatus(): Promise<TwoFactorStatus> {
	const res = await fetch('/api/two-factor', { cache: 'no-store' });
	if (res.status === 401) throw new SignedOutError();
	if (!res.ok) throw new Error("We couldn't load your security settings. Try again.");
	return res.json();
}

export async function change<T>(action: string, body: object): Promise<T> {
	let res: Response;
	try {
		res = await csrfFetch(`/api/two-factor/${action}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});
	} catch {
		throw new Error("We couldn't reach ISCE. Check your connection and try again.");
	}
	if (res.status === 401) throw new SignedOutError();
	const answer = await res.json().catch(() => null);
	if (!res.ok) throw new Error(answer?.error || 'Something went wrong. Try again.');
	return answer;
}
