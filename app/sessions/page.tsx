'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Laptop, LogOut } from 'lucide-react';
import { csrfFetch } from '@/lib/csrf-client';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';

type Row = {
	id: string;
	current: boolean;
	device: string;
	apps: string[];
	lastActiveAt: string;
};

function ago(iso: string) {
	const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
	if (min < 2) return 'just now';
	if (min < 60) return `${min} minutes ago`;
	const h = Math.round(min / 60);
	if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
	return `${Math.round(h / 24)} days ago`;
}

// Screen D of the single sign-on design: where you're signed in.
export default function SessionsPage() {
	const router = useRouter();
	const [rows, setRows] = useState<Row[] | null>(null);
	const [error, setError] = useState('');
	const [busy, setBusy] = useState<string | null>(null);
	const [confirmAll, setConfirmAll] = useState(false);

	const load = useCallback(async () => {
		try {
			const res = await fetch('/api/sessions');
			if (res.status === 401) return router.replace('/sign-in');
			const data = await res.json();
			if (!data.enabled) return router.replace('/dashboard');
			if (data.error) throw new Error(data.error);
			setRows(data.sessions);
			setError('');
		} catch {
			setError("We couldn't load your sessions. Please try again.");
		}
	}, [router]);

	useEffect(() => {
		void load();
	}, [load]);

	async function end(body: Record<string, unknown>, key: string) {
		setBusy(key);
		setError('');
		try {
			const res = await csrfFetch('/api/sessions/end', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			});
			if (!res.ok) throw new Error(String(res.status));
			if (body.everywhere) {
				// With the sign-out chain on, each other app clears its own cookies on the way.
				const done = await res.json().catch(() => null);
				if (done?.chain) return window.location.assign('/sso/chain');
				return router.replace('/signed-out');
			}
			await load();
		} catch {
			setError("We couldn't sign that out. Please try again.");
		} finally {
			setBusy(null);
			setConfirmAll(false);
		}
	}

	return (
		<div className='min-h-[100svh] bg-black text-white'>
			<div className='max-w-lg mx-auto px-6 py-10 flex flex-col gap-6'>
				<button
					onClick={() => router.push('/dashboard')}
					className='flex items-center gap-2 text-sm text-white/60 hover:text-white w-fit'
				>
					<ArrowLeft className='w-4 h-4' /> Back
				</button>
				<div>
					<h1 className='text-2xl font-bold'>Where you&apos;re signed in</h1>
					<p className='text-sm text-white/50 mt-1'>
						Each row is a browser or phone signed in to your ISCE account.
					</p>
				</div>

				{error && <p className='text-sm text-red-400'>{error}</p>}
				{!rows && !error && <p className='text-sm text-white/50'>Loading…</p>}

				<ul className='flex flex-col gap-3'>
					{rows?.map((r) => (
						<li
							key={r.id}
							className='border border-white/15 bg-white/5 rounded-xl p-4 flex items-start gap-3'
						>
							<Laptop className='w-6 h-6 text-white/60 mt-0.5 shrink-0' />
							<div className='flex-1 min-w-0'>
								<p className='font-medium'>
									{r.device}
									{r.current && (
										<span className='ml-2 text-xs text-emerald-400'>This device</span>
									)}
								</p>
								<p className='text-xs text-white/50 mt-1'>
									{r.apps.length ? `${r.apps.join(', ')} · ` : ''}
									Active {ago(r.lastActiveAt)}
								</p>
							</div>
							{!r.current && (
								<button
									disabled={busy !== null}
									onClick={() => end({ sessionId: r.id }, r.id)}
									className='text-sm border border-white/20 rounded-lg px-3 py-1.5 hover:bg-white/10 disabled:opacity-50'
								>
									{busy === r.id ? 'Signing out…' : 'Sign out'}
								</button>
							)}
						</li>
					))}
				</ul>

				{rows && rows.length > 0 && (
					<button
						onClick={() => setConfirmAll(true)}
						className='flex items-center gap-2 text-sm text-red-400 hover:text-red-300 w-fit'
					>
						<LogOut className='w-4 h-4' /> Sign out everywhere
					</button>
				)}
			</div>

			<Dialog open={confirmAll} onOpenChange={setConfirmAll}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Sign out everywhere?</DialogTitle>
						<DialogDescription>
							You&apos;ll be signed out of every ISCE app on every browser and
							phone, including this one. You can sign in again any time.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<button
							onClick={() => setConfirmAll(false)}
							className='px-4 py-2 rounded-lg border border-white/20 hover:bg-white/10'
						>
							Cancel
						</button>
						<button
							disabled={busy !== null}
							onClick={() => end({ everywhere: true }, 'all')}
							className='px-4 py-2 rounded-lg bg-red-500 hover:bg-red-400 text-white disabled:opacity-50'
						>
							{busy === 'all' ? 'Signing out…' : 'Sign out everywhere'}
						</button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
