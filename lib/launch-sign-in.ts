/**
 * Where a launch sends someone who has to sign in again: the sign-in page,
 * remembering the app they were opening. `target` must already have passed
 * the allow-list. `prompt=login` stops the page continuing on its own.
 */
export function launchSignInUrl(authBase: string, target: URL): string {
	const url = new URL('/sign-in', authBase);
	url.searchParams.set('prompt', 'login');
	url.searchParams.set('redirect', target.toString());
	return url.toString();
}
