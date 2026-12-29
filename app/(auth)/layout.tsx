'use client';
import { getSafeRedirect } from '@/lib/safe-redirect';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';

function AuthLayoutInner({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	const router = useRouter();
	const pathname = usePathname();
	const search = useSearchParams();

	useEffect(() => {
		try {
			const raw =
				search.get('redirect') ??
				search.get('callbackUrl') ??
				search.get('redirect_uri') ??
				null;

			const safe = getSafeRedirect(raw);
			if (safe) {
				sessionStorage.setItem('redirect_hint', safe);
			}
		} catch {
			// Nothing to show; the page carries on.
		}
	}, [search]);

	/**---------------------------------------------------------
   * Redirect logged-in users AWAY from sign-in/sign-up pages
   -----------------------------------------------------------*/
	useEffect(() => {
		// Read each time, not kept: a session ended on another device clears the
		// flag while this layout stays up, and a stale "yes" would bounce the
		// person between sign-in and the dashboard for ever.
		const isLoggedIn = document.cookie
			.split('; ')
			.some((c) => c.startsWith('isce_logged_in='));
		if (!isLoggedIn) return;

		const restricted = ['/sign-in', '/sign-up', '/signup', '/register'];

		const isRestricted = restricted.includes(pathname);

		const hasRedirect = search.has('redirect_uri');
		const forcedLogin = search.get('prompt') === 'login';

		if (isLoggedIn && isRestricted && !hasRedirect && !forcedLogin) {
			router.replace('/dashboard');
		}
	}, [pathname, router, search]);

	return <>{children}</>;
}

export default function AuthLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<Suspense fallback={null}>
			<AuthLayoutInner>{children}</AuthLayoutInner>
		</Suspense>
	);
}
