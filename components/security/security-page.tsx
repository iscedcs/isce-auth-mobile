'use client';

import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sendCode } from '@/components/sign-in-new/api';
import { Frame, Heading, PrimaryButton } from '@/components/sign-in-new/frame';
import { change, Proof, readStatus, SignedOutError, TwoFactorStatus } from './api';
import { BackupCodes, ConfirmItsYou, SecondProof, TurnedOff, TurnedOn, ScanStep } from './steps';

type Screen =
	| { name: 'home' }
	| { name: 'confirm'; next: 'setup' | 'disable' | 'backup-codes' }
	| { name: 'scan'; secret: string; otpauthUri: string }
	| { name: 'second-proof'; next: 'disable' | 'backup-codes'; proof: Proof }
	| { name: 'codes'; codes: string[]; justTurnedOn: boolean };

/** Account security: two-factor authentication (isce-auth docs/specs/two-factor-auth.md). */
export default function SecurityPage() {
	const router = useRouter();
	const [status, setStatus] = useState<TwoFactorStatus | null>(null);
	const [email, setEmail] = useState('');
	const [screen, setScreen] = useState<Screen>({ name: 'home' });
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const working = useRef(false);

	const show = (next: Screen) => {
		setError('');
		setScreen(next);
	};

	/** One request at a time; whatever goes wrong is shown on the screen. */
	const run = useCallback(
		async (task: () => Promise<void>) => {
			if (working.current) return;
			working.current = true;
			setBusy(true);
			setError('');
			try {
				await task();
			} catch (e) {
				if (e instanceof SignedOutError) router.replace('/sign-in');
				else setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
			} finally {
				working.current = false;
				setBusy(false);
			}
		},
		[router],
	);

	const load = useCallback(
		() =>
			run(async () => {
				// The session first: it may renew the tokens the second call uses.
				const session = await fetch('/api/auth/session', { cache: 'no-store' });
				if (!session.ok) throw new SignedOutError();
				setEmail((await session.json()).user?.email ?? '');
				setStatus(await readStatus());
			}),
		[run],
	);

	useEffect(() => {
		void load();
	}, [load]);

	const onProof = (proof: Proof) => {
		if (screen.name !== 'confirm') return;
		const { next } = screen;
		// Checked together with the authenticator code on the next screen.
		if (next !== 'setup') return show({ name: 'second-proof', next, proof });
		void run(async () => {
			const made = await change<{ secret: string; otpauthUri: string }>('setup', proof);
			show({ name: 'scan', ...made });
		});
	};

	const onFirstCode = (code: string) =>
		run(async () => {
			const { backupCodes } = await change<{ backupCodes: string[] }>('enable', { code });
			show({ name: 'codes', codes: backupCodes, justTurnedOn: true });
		});

	const onSecondProof = (typed: { code?: string; backupCode?: string }) =>
		run(async () => {
			if (screen.name !== 'second-proof') return;
			const answer = await change<{ backupCodes?: string[] }>(screen.next, {
				...screen.proof,
				...typed,
			});
			if (answer.backupCodes) {
				return show({ name: 'codes', codes: answer.backupCodes, justTurnedOn: false });
			}
			setStatus(await readStatus());
			show({ name: 'home' });
		});

	const home = () => {
		show({ name: 'home' });
		void load();
	};

	return (
		<Frame showProducts={false}>
			{screen.name !== 'codes' && (
				<button
					type='button'
					onClick={() => (screen.name === 'home' ? router.push('/dashboard') : home())}
					className='flex cursor-pointer items-center gap-2 self-start text-sm text-[#A1A1AA] hover:text-white'
				>
					<ArrowLeft className='size-4' aria-hidden='true' />
					{screen.name === 'home' ? 'Your account' : 'Security'}
				</button>
			)}

			{screen.name === 'home' && !status && (
				<>
					<Heading title='Security'>{error || 'Loading…'}</Heading>
					{error && (
						<PrimaryButton type='button' onClick={load} disabled={busy}>
							Try again
						</PrimaryButton>
					)}
				</>
			)}
			{screen.name === 'home' && status && !status.enabled && (
				<TurnedOff
					available={status.available}
					onStart={() => show({ name: 'confirm', next: 'setup' })}
				/>
			)}
			{screen.name === 'home' && status?.enabled && (
				<TurnedOn
					status={status}
					busy={busy}
					error={error}
					onNewCodes={() => show({ name: 'confirm', next: 'backup-codes' })}
					onTurnOff={() => show({ name: 'confirm', next: 'disable' })}
					onEndDevice={(id) =>
						run(async () => {
							await change('end-devices', { id });
							setStatus(await readStatus());
						})
					}
				/>
			)}
			{screen.name === 'confirm' && (
				<ConfirmItsYou
					email={email}
					busy={busy}
					error={error}
					onProof={onProof}
					onSendCode={() => run(() => sendCode(email))}
					onClearError={() => setError('')}
				/>
			)}
			{screen.name === 'scan' && (
				<ScanStep
					secret={screen.secret}
					otpauthUri={screen.otpauthUri}
					busy={busy}
					error={error}
					onCode={onFirstCode}
				/>
			)}
			{screen.name === 'second-proof' && (
				<SecondProof
					turningOff={screen.next === 'disable'}
					busy={busy}
					error={error}
					onClearError={() => setError('')}
					onSubmit={onSecondProof}
				/>
			)}
			{screen.name === 'codes' && (
				<BackupCodes
					codes={screen.codes}
					justTurnedOn={screen.justTurnedOn}
					onDone={home}
				/>
			)}
		</Frame>
	);
}
