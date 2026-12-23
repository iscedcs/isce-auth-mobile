import { getSafeRedirect } from '@/lib/safe-redirect';

export interface ProductMark {
	name: string;
	icon: string;
}

export const MARKS = {
	lyncon: { name: 'LYNCON', icon: '/assets/sign-in/lyncon.png' },
	gada: { name: 'GADA', icon: '/assets/sign-in/gada.png' },
	fiscus: { name: 'Fiscus', icon: '/assets/sign-in/fiscus.png' },
	lydya: { name: 'LYDYA', icon: '/assets/sign-in/lydya.png' },
} satisfies Record<string, ProductMark>;

const HOSTS: Record<string, ProductMark> = {
	'isce.app': MARKS.lyncon,
	'www.isce.app': MARKS.lyncon,
	'lyncon.isce.app': MARKS.lyncon,
	'test-connect.isce.app': MARKS.lyncon,
	'localhost:3154': MARKS.lyncon,
	'gada.isce.tech': MARKS.gada,
	'gada.isce.app': MARKS.gada,
	'test-events.isce.app': MARKS.gada,
	'localhost:3323': MARKS.gada,
	'wallet.isce.app': MARKS.fiscus,
	'fiscus.isce.app': MARKS.fiscus,
	'test-wallet.isce.app': MARKS.fiscus,
	'localhost:3004': MARKS.fiscus,
	'lydya.isce.app': MARKS.lydya,
	'test-lydya.isce.app': MARKS.lydya,
	'localhost:7867': MARKS.lydya,
};

/**
 * Which product to name in "Continue to …". Only ever for an address sign-in
 * would really send them back to, so a made-up link can't borrow a name.
 */
export function productFor(callbackUrl: string | null): ProductMark | null {
	const safe = getSafeRedirect(callbackUrl);
	if (!safe) return null;
	const url = new URL(safe);
	// The "connect an AI app to your store" screen.
	if (url.pathname === '/oauth/consent') return MARKS.lydya;
	return HOSTS[url.host] ?? null;
}
