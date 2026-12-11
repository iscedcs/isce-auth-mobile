/**
 * The last person who signed in on this browser, so the new password screen
 * can greet them. Only their email, first name and photo address, kept on the
 * device; nothing here can sign anyone in. We deliberately don't look these
 * up from the server for a typed email, which would tell anyone who an email
 * belongs to.
 */

export interface RememberedAccount {
	email: string;
	firstName: string;
	picture: string | null;
}

const KEY = 'isce_last_account';

/** The remembered person, only if it's the email being signed in with. */
export function recallAccount(email: string): RememberedAccount | null {
	try {
		const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
		if (saved?.email !== email.trim().toLowerCase()) return null;
		return {
			email: saved.email,
			firstName: typeof saved.firstName === 'string' ? saved.firstName : '',
			picture: typeof saved.picture === 'string' ? saved.picture : null,
		};
	} catch {
		return null;
	}
}

export function rememberAccount(account: RememberedAccount): void {
	try {
		window.localStorage.setItem(
			KEY,
			JSON.stringify({
				email: account.email.trim().toLowerCase(),
				firstName: account.firstName,
				picture: account.picture?.startsWith('https://') ? account.picture : null,
			}),
		);
	} catch {
		// Storage is off (some private windows): we just won't greet them next time.
	}
}

export function forgetAccount(): void {
	try {
		window.localStorage.removeItem(KEY);
	} catch {
		// Nothing was saved.
	}
}
