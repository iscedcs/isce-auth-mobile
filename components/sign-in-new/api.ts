/**
 * The calls the new sign-in and reset-password screens make to isce-auth. All are
 * public ones it already offers. Every failure becomes a SignInError whose
 * message can be shown as it is. Nothing here prints to the console.
 */

import { csrfFetch } from '@/lib/csrf-client';

const AUTH_API = process.env.NEXT_PUBLIC_AUTH_API_URL;

const OFFLINE = "We couldn't reach ISCE. Check your connection and try again.";
const TOO_MANY = 'Too many tries. Wait a minute, then try again.';

export class SignInError extends Error {}

export interface SignedIn {
	accessToken: string;
	refreshToken: string | null;
}

/** The password or email code was right, and the account also asks for an authenticator code. */
export interface SecondStepNeeded {
	challengeId: string;
}

function secondStepIn(answer: Answer): SecondStepNeeded | null {
	const { twoFactorRequired, challengeId } = answer.body ?? {};
	return answer.ok && twoFactorRequired === true && typeof challengeId === 'string'
		? { challengeId }
		: null;
}

interface Answer {
	ok: boolean;
	status: number;
	// The server's JSON.
	body: any;
}

async function post(path: string, payload: object): Promise<Answer> {
	let res: Response;
	try {
		res = await fetch(`${AUTH_API}${path}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(30_000),
		});
	} catch {
		throw new SignInError(OFFLINE);
	}
	return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
}

function serverMessage(answer: Answer): string {
	const text = answer.body?.message;
	if (typeof text === 'string') return text;
	return Array.isArray(text) && typeof text[0] === 'string' ? text[0] : '';
}

export async function hasAccount(email: string): Promise<boolean> {
	const answer = await post('/auth/check-email', { email });
	if (answer.status === 429) throw new SignInError(TOO_MANY);
	const exists = answer.body?.data?.exists;
	if (!answer.ok || typeof exists !== 'boolean') {
		throw new SignInError("We couldn't check that email. Try again.");
	}
	return exists;
}

export async function signInWithPassword(
	email: string,
	password: string,
): Promise<SignedIn | SecondStepNeeded> {
	const answer = await post('/auth/signin', { email, password, twoFactor: 'supported' });
	if (answer.status === 429) throw new SignInError(TOO_MANY);
	const secondStep = secondStepIn(answer);
	if (secondStep) return secondStep;
	const data = answer.body?.data;
	const accessToken = data?.accessToken ?? data?.token;
	if (answer.ok && typeof accessToken === 'string') {
		return { accessToken, refreshToken: data.refreshToken ?? null };
	}
	const message = serverMessage(answer);
	if (/incorrect password/i.test(message)) {
		throw new SignInError("That password isn't right.");
	}
	if (/reset your password/i.test(message)) {
		throw new SignInError(
			'This account has no password yet. Use “Forgot password?” or sign in with a code.',
		);
	}
	throw new SignInError("We couldn't sign you in. Try again.");
}

export async function sendCode(email: string): Promise<void> {
	const answer = await post('/auth/request-email-otp', { email });
	if (answer.status === 429) {
		throw new SignInError(
			"You've asked for several codes. Wait a few minutes, or use your password.",
		);
	}
	if (!answer.ok) throw new SignInError("We couldn't send a code. Try again.");
}

export async function signInWithCode(
	email: string,
	code: string,
): Promise<SignedIn | SecondStepNeeded> {
	const answer = await post('/auth/signin-with-code', { email, code, twoFactor: 'supported' });
	if (answer.status === 429) throw new SignInError(TOO_MANY);
	const secondStep = secondStepIn(answer);
	if (secondStep) return secondStep;
	if (answer.ok && typeof answer.body?.token === 'string') {
		return {
			accessToken: answer.body.token,
			refreshToken: answer.body.refreshToken ?? null,
		};
	}
	// isce-auth writes these for people to read ("That code isn't right…").
	const message = answer.status === 400 ? serverMessage(answer) : '';
	throw new SignInError(
		message || "That code didn't work. Check it, or ask for a new one.",
	);
}

/**
 * The second step, through this site's own route because it holds the "don't
 * ask again" cookie. With no code it tries only that cookie, and answers null
 * when a code is needed.
 */
export async function passSecondStep(
	challengeId: string,
	typed?: { code?: string; backupCode?: string; rememberDevice: boolean },
): Promise<SignedIn | null> {
	let res: Response;
	try {
		res = await csrfFetch('/api/auth/two-factor', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ challengeId, ...typed }),
		});
	} catch {
		throw new SignInError(OFFLINE);
	}
	const body = await res.json().catch(() => null);
	if (res.ok && typeof body?.accessToken === 'string') return body;
	if (res.ok && body?.needsCode) return null;
	throw new SignInError(body?.error || "That code didn't work. Try again.");
}

/** The two password-reset calls today's screens make, sent the same way. */

export async function requestPasswordReset(email: string): Promise<void> {
	const answer = await post('/auth/send-reset-token', { email });
	if (answer.status === 404) throw new SignInError('No ISCE account uses that email.');
	if (answer.status === 429) {
		throw new SignInError("You've asked for several codes. Wait a few minutes, then try again.");
	}
	if (!answer.ok) throw new SignInError("We couldn't send a code. Try again.");
}

/** The server only checks the code here, so a bad one is reported separately. */
export class ResetCodeError extends SignInError {}

export async function resetPassword(email: string, code: string, password: string): Promise<void> {
	// The email ties the code to one account (isce-auth: password-reset-code.md).
	const answer = await post('/auth/reset-password', {
		email,
		resetCode: code,
		newPassword: password,
		confirmPassword: password,
	});
	if (answer.ok) return;
	if (answer.status === 429) throw new SignInError(TOO_MANY);
	const message = serverMessage(answer);
	if (/too many wrong codes/i.test(message)) {
		throw new ResetCodeError('Too many wrong codes. Ask for a new one.');
	}
	if (/expired/i.test(message)) {
		throw new ResetCodeError('That code has expired. Ask for a new one.');
	}
	if (/invalid reset code/i.test(message)) {
		throw new ResetCodeError("That code isn't right. Check the email and try again.");
	}
	throw new SignInError("We couldn't change your password. Try again.");
}

/** If the check itself fails, sign-up carries on, as today: the server refuses duplicates. */
export async function phoneTaken(phone: string): Promise<boolean> {
	try {
		const answer = await post('/auth/check-phone', { phone });
		return !!answer.body?.data?.exists;
	} catch {
		return false;
	}
}

/**
 * Sign-up goes through this site's own routes, the ones the phone screens use
 * today. They answer with `error` and sometimes the server's own `details`.
 */
async function local(path: string, payload: object, fallback: string): Promise<void> {
	let res: Response;
	try {
		res = await csrfFetch(path, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload),
		});
	} catch {
		throw new SignInError(OFFLINE);
	}
	const body = await res.json().catch(() => null);
	const failed =
		!res.ok || body?.error || body?.success === false || Number(body?.statusCode) >= 400;
	if (!failed) return;
	if (res.status === 429) throw new SignInError(TOO_MANY);
	const said = [body?.details?.message, body?.message]
		.map((m) => (Array.isArray(m) ? m.filter(Boolean).join(', ') : m))
		.find((m) => typeof m === 'string' && m.trim());
	throw new SignInError(said || fallback);
}

export const sendSignUpCode = (email: string) =>
	local('/api/request-verification-code', { email }, "We couldn't send a code. Try again.");

export const checkSignUpCode = (email: string, code: string) =>
	local(
		'/api/verify-code',
		{ email, code },
		"That code didn't work. Check it, or ask for a new one.",
	);

export const createAccount = (path: string, payload: object) =>
	local(path, payload, "We couldn't create your account. Try again.");
