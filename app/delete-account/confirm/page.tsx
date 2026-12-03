'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
	AlertTriangle,
	CheckCircle2,
	Loader2,
	Mail,
	ShieldAlert,
	Trash2,
} from 'lucide-react';
import { csrfFetch } from '@/lib/csrf-client';

type State = 'loading' | 'ready' | 'deleting' | 'done' | 'failed' | 'missing';

const messageFrom = (data: any, fallback: string): string => {
	const m = Array.isArray(data?.message)
		? data.message.filter(Boolean).join(', ')
		: data?.message;
	return m || data?.error || fallback;
};

/**
 * The link in the "confirm deleting your ISCE account" email (isce-auth
 * docs/specs/account-deletion-link.md). Public: the person may not be signed
 * in here. The token is in the fragment (#t=…), which never reaches a server,
 * and is cleared from the address bar once read. Deleting needs a tap,
 * because mail scanners open links on their own.
 */
export default function ConfirmAccountDeletionPage() {
	const [token, setToken] = useState<string | null>(null);
	const [state, setState] = useState<State>('loading');
	const [message, setMessage] = useState('');

	useEffect(() => {
		const found = new URLSearchParams(window.location.hash.slice(1)).get('t');
		if (found) {
			setToken(found);
			setState('ready');
			window.history.replaceState(null, '', window.location.pathname);
		} else {
			setState('missing');
		}
	}, []);

	async function confirmDeletion() {
		if (!token) return;
		setState('deleting');
		try {
			const res = await csrfFetch('/api/account/delete/confirm', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ token }),
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) {
				setMessage(
					messageFrom(data, 'Something went wrong. Try again.'),
				);
				setState('failed');
				return;
			}
			// If this device was signed in, that session belonged to the
			// deleted account.
			await csrfFetch('/api/logout', { method: 'POST' }).catch(
				() => undefined,
			);
			setState('done');
		} catch {
			setMessage('Something went wrong. Check your connection and try again.');
			setState('failed');
		}
	}

	return (
		<div className='min-h-[100svh] bg-black text-white flex flex-col'>
			<div className='flex-1 max-w-lg w-full mx-auto px-6 py-12 flex flex-col justify-center gap-8'>
				{(state === 'loading' ||
					state === 'ready' ||
					state === 'deleting') && (
					<>
						<div className='w-14 h-14 rounded-2xl bg-red-500/15 flex items-center justify-center'>
							<ShieldAlert className='w-7 h-7 text-red-400' />
						</div>
						<div className='flex flex-col gap-3'>
							<h1 className='text-2xl font-bold'>
								Delete your ISCE account?
							</h1>
							<p className='text-gray-400 text-sm leading-relaxed'>
								This removes your account from every ISCE app,
								including Gada, LYNCON, LYDYA and Fiscus. It
								can&apos;t be undone. You can sign up again with
								the same email later.
							</p>
						</div>
						<button
							type='button'
							onClick={confirmDeletion}
							disabled={state !== 'ready'}
							className='flex items-center justify-center gap-2 w-full rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold py-3.5 text-sm transition-colors disabled:opacity-60'
						>
							{state === 'deleting' ? (
								<>
									<Loader2 className='w-4 h-4 animate-spin' />
									Deleting…
								</>
							) : (
								<>
									<Trash2 className='w-4 h-4' />
									Delete my account
								</>
							)}
						</button>
						<p className='text-xs text-gray-500 text-center'>
							Changed your mind? Close this page. Nothing is
							deleted unless you tap the button.
						</p>
					</>
				)}

				{state === 'done' && (
					<>
						<div className='w-14 h-14 rounded-2xl bg-emerald-500/15 flex items-center justify-center'>
							<CheckCircle2 className='w-7 h-7 text-emerald-400' />
						</div>
						<div className='flex flex-col gap-3'>
							<h1 className='text-2xl font-bold'>
								Your account has been deleted
							</h1>
							<p className='text-gray-400 text-sm leading-relaxed'>
								You&apos;ve been signed out of ISCE. Thank you
								for using our apps.
							</p>
						</div>
					</>
				)}

				{(state === 'failed' || state === 'missing') && (
					<>
						<div className='w-14 h-14 rounded-2xl bg-amber-500/15 flex items-center justify-center'>
							<AlertTriangle className='w-7 h-7 text-amber-400' />
						</div>
						<div className='flex flex-col gap-3'>
							<h1 className='text-2xl font-bold'>
								Your account wasn&apos;t deleted
							</h1>
							<p className='text-gray-400 text-sm leading-relaxed'>
								{state === 'missing'
									? 'Open the link from the email again.'
									: message}
							</p>
						</div>
						<Link
							href='/dashboard'
							className='flex items-center justify-center w-full rounded-xl bg-white text-black font-semibold py-3.5 text-sm active:scale-95 transition-transform'
						>
							Go to my account
						</Link>
						<a
							href='mailto:support@isce.tech'
							className='flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors w-fit'
						>
							<Mail className='w-4 h-4' />
							support@isce.tech
						</a>
					</>
				)}
			</div>
		</div>
	);
}
