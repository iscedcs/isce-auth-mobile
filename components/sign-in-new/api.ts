/**
 * The calls the new sign-in and reset-password screens make to isce-auth. All are
 * public ones it already offers. Every failure becomes a SignInError whose
 * message can be shown as it is. Nothing here prints to the console.
 */

const AUTH_API = process.env.NEXT_PUBLIC_AUTH_API_URL;

const OFFLINE = "We couldn't reach ISCE. Check your connection and try again.";
const TOO_MANY = 'Too many tries. Wait a minute, then try again.';

export class SignInError extends Error {}

export interface SignedIn {
	accessToken: string;
	refreshToken: string | null;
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
): Promise<SignedIn> {
	const answer = await post('/auth/signin', { email, password });
	if (answer.status === 429) throw new SignInError(TOO_MANY);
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

export async function signInWithCode(email: string, code: string): Promise<SignedIn> {
	const answer = await post('/auth/signin-with-code', { email, code });
	if (answer.status === 429) throw new SignInError(TOO_MANY);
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

export async function resetPassword(code: string, password: string): Promise<void> {
	const answer = await post('/auth/reset-password', {
		resetCode: code,
		newPassword: password,
		confirmPassword: password,
	});
	if (answer.ok) return;
	if (answer.status === 429) throw new SignInError(TOO_MANY);
	const message = serverMessage(answer);
	if (/expired/i.test(message)) {
		throw new ResetCodeError('That code has expired. Ask for a new one.');
	}
	if (/invalid reset code/i.test(message)) {
		throw new ResetCodeError("That code isn't right. Check the email and try again.");
	}
	throw new SignInError("We couldn't change your password. Try again.");
}
