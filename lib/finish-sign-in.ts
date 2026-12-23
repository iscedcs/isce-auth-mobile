import { BUSINESS_URL } from '@/lib/const';
import { csrfFetch } from '@/lib/csrf-client';
import { getSafeRedirect } from '@/lib/safe-redirect';

/**
 * What happens after a successful sign-in on the new screens
 * (docs/specs/sign-in-redesign.md). The rules are the same as in
 * components/signincontext.tsx: keep the two in step until the old
 * screens are removed.
 */

/** Puts the tokens in HttpOnly cookies. False if the site couldn't keep them. */
export async function saveSession(
	accessToken: string,
	refreshToken: string | null,
): Promise<boolean> {
	try {
		const res = await csrfFetch('/api/auth/set-token', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token: accessToken, refreshToken }),
		});
		return res.ok;
	} catch {
		return false;
	}
}

export interface Destination {
	url: string;
	/** True when the browser must load it afresh rather than route to it. */
	fullLoad: boolean;
}

/** Back to the product they came from, else the business app, else the dashboard. */
export function destinationAfterSignIn(
	callbackUrl: string | null,
	userType: string | undefined,
	ownOrigin: string,
): Destination {
	const safe = getSafeRedirect(callbackUrl);
	const isDashboardRedirect =
		!!safe &&
		(safe === '/' ||
			safe === `${ownOrigin}/` ||
			safe.startsWith('/dashboard') ||
			safe.startsWith(`${ownOrigin}/dashboard`));
	const launch = (target: string): Destination => ({
		url: `/api/auth/launch?url=${encodeURIComponent(target)}`,
		fullLoad: true,
	});

	if (safe && !isDashboardRedirect) return launch(safe);

	const type = userType?.toUpperCase();
	if (type === 'BUSINESS_USER' || type === 'BUSINESS') return launch(BUSINESS_URL);

	const url =
		safe && isDashboardRedirect && safe !== '/' && safe !== `${ownOrigin}/`
			? safe
			: '/dashboard';
	return { url, fullLoad: false };
}
