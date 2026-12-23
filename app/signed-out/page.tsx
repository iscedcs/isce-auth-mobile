import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { getSafeRedirect } from '@/lib/safe-redirect';
import { knownProductNames } from '@/lib/sso-sessions';

export const metadata: Metadata = { title: 'Signed out' };

// Screen C of the single sign-on design: you are signed out, here is what ended,
// and nothing signs you back in until you choose to.
export default async function SignedOutPage({
	searchParams,
}: {
	searchParams: Promise<{ redirect?: string; apps?: string }>;
}) {
	const { redirect, apps } = await searchParams;
	const ended = knownProductNames((apps ?? '').split(',').filter(Boolean));
	const safe = getSafeRedirect(redirect);
	const signIn =
		safe ?
			`/sign-in?prompt=login&redirect=${encodeURIComponent(safe)}`
		:	'/sign-in?prompt=login';

	return (
		<div className='min-h-[100svh] bg-black text-white flex items-center justify-center px-6'>
			<div className='max-w-sm w-full flex flex-col items-center text-center gap-5'>
				<CheckCircle2 className='w-12 h-12 text-emerald-400' />
				<h1 className='text-2xl font-bold'>You&apos;ve been signed out of ISCE</h1>
				<p className='text-sm text-white/60 leading-relaxed'>
					{ended.length ?
						`You're signed out of ${ended.join(', ')} on this browser.`
					:	"You're signed out of your ISCE apps on this browser."}
				</p>
				<Link
					href={signIn}
					className='w-full rounded-xl bg-white text-black font-medium py-3 hover:bg-white/90 transition'
				>
					Sign in again
				</Link>
			</div>
		</div>
	);
}
