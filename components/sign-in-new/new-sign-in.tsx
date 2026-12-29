'use client';

import { destinationAfterSignIn, saveSession } from '@/lib/finish-sign-in';
import {
	forgetAccount,
	recallAccount,
	RememberedAccount,
	rememberAccount,
} from '@/lib/remembered-account';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
	hasAccount,
	passSecondStep,
	SecondStepNeeded,
	sendCode,
	SignedIn,
	SignInError,
	signInWithCode,
	signInWithPassword,
} from './api';
import { Frame } from './frame';
import { productFor } from './products';
import { Busy, CodeStep, EmailStep, PasswordStep, TwoFactorStep } from './steps';

/**
 * The new sign-in screens: email, then password or an emailed code
 * (docs/specs/sign-in-redesign.md). Nothing here prints to the console.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Set just before we send an already signed-in person on to a product. If they
 * are back here within this window the product refused the hand-off, so show
 * the form instead of sending them round again.
 */
const CONTINUE_KEY = 'isce_sso_continue_at';
const CONTINUE_WINDOW_MS = 30_000;

type Step = 'email' | 'password' | 'code' | 'two-factor';

export default function NewSignIn({
	callbackUrl,
	urlEmail,
	forceLogin,
	autoContinue = true,
}: {
	callbackUrl: string | null;
	urlEmail: string;
	forceLogin: boolean;
	/** False switches the "already signed in, carry on" step off (SSO_CONTINUE=off). */
	autoContinue?: boolean;
}) {
	const router = useRouter();
	const [step, setStep] = useState<Step>('email');
	// A product sent them here and they may already be signed in: look before
	// showing a form (docs/specs/isce-single-sign-on.md, quick win B).
	const [continuing, setContinuing] = useState(() => autoContinue && !!callbackUrl && !forceLogin);
	const [email, setEmail] = useState(() =>
		EMAIL.test(urlEmail.trim()) ? urlEmail.trim() : '',
	);
	const [account, setAccount] = useState<RememberedAccount | null>(null);
	const [busy, setBusy] = useState<Busy>('');
	const [error, setError] = useState('');
	const [codeSent, setCodeSent] = useState<{ email: string; at: number } | null>(null);
	const [challengeId, setChallengeId] = useState('');
	// A ref, because the sixth digit and the button can both arrive at once.
	const working = useRef(false);

	const product = useMemo(() => productFor(callbackUrl), [callbackUrl]);

	useEffect(() => {
		if (!continuing) return;
		let leaving = false;
		(async () => {
			try {
				const last = Number(sessionStorage.getItem(CONTINUE_KEY) ?? 0);
				if (Date.now() - last < CONTINUE_WINDOW_MS) return;
				const res = await fetch('/api/auth/session', { cache: 'no-store' });
				if (!res.ok) return;
				const body = await res.json();
				if (!body?.authenticated) return;
				const next = destinationAfterSignIn(callbackUrl, body.user?.userType, window.location.origin);
				// Only a hand-off to a product; the dashboard has its own redirect.
				if (!next.fullLoad) return;
				sessionStorage.setItem(CONTINUE_KEY, String(Date.now()));
				leaving = true;
				window.location.href = next.url;
			} catch {
				// Not signed in, or the check failed: show the form.
			}
		})().finally(() => {
			if (!leaving) setContinuing(false);
		});
	}, [continuing, callbackUrl]);

	const withParams = (path: string, withEmail?: string) => {
		const params = new URLSearchParams();
		if (callbackUrl) params.set('redirect', callbackUrl);
		if (forceLogin) params.set('prompt', 'login');
		if (withEmail) params.set('email', withEmail);
		const query = params.toString();
		return query ? `${path}?${query}` : path;
	};

	const go = (next: Step) => {
		setError('');
		setStep(next);
	};

	/** Runs one request at a time and puts whatever goes wrong under the field. */
	const run = async (what: Busy, task: () => Promise<'leaving' | void>) => {
		if (working.current) return;
		working.current = true;
		setBusy(what);
		setError('');
		let leaving = false;
		try {
			leaving = (await task()) === 'leaving';
		} catch (e) {
			setError(e instanceof SignInError ? e.message : 'Something went wrong. Try again.');
		}
		// On the way to another page the buttons stay as they are.
		if (!leaving) {
			working.current = false;
			setBusy('');
		}
	};

	/** The typed email, if an account has it. Otherwise off to sign-up, as phones do today. */
	const knownEmail = async (): Promise<string | null> => {
		const typed = email.trim().toLowerCase();
		if (!EMAIL.test(typed)) throw new SignInError('Enter your email address.');
		if (!(await hasAccount(typed))) {
			router.push(withParams('/sign-up', typed));
			return null;
		}
		setEmail(typed);
		setAccount(recallAccount(typed));
		return typed;
	};

	const onContinue = () =>
		run('checking', async () => {
			if (!(await knownEmail())) return 'leaving';
			go('password');
		});

	const emailACode = async (to: string) => {
		// Don't send a second code to someone who just asked for one.
		if (codeSent?.email !== to || Date.now() - codeSent.at > 60_000) {
			await sendCode(to);
			setCodeSent({ email: to, at: Date.now() });
		}
		go('code');
	};

	const onCodeInstead = () =>
		run('sending', async () => {
			const to = step === 'email' ? await knownEmail() : email;
			if (!to) return 'leaving';
			await emailACode(to);
		});

	const onResend = () =>
		run('sending', async () => {
			await sendCode(email);
			setCodeSent({ email, at: Date.now() });
		});

	const finish = async ({ accessToken, refreshToken }: SignedIn): Promise<'leaving'> => {
		if (!(await saveSession(accessToken, refreshToken))) {
			throw new SignInError("We couldn't keep you signed in. Try again.");
		}
		const user = await fetch('/api/auth/session', { cache: 'no-store' })
			.then((res) => (res.ok ? res.json() : null))
			.then((body) => body?.user)
			.catch(() => null);
		rememberAccount({
			email,
			firstName: user?.firstName ?? '',
			picture: user?.displayPicture ?? null,
		});
		const next = destinationAfterSignIn(callbackUrl, user?.userType, window.location.origin);
		if (next.fullLoad) window.location.href = next.url;
		else router.push(next.url);
		return 'leaving';
	};

	/** Straight in, or on to the authenticator code unless this browser is remembered. */
	const finishOrAsk = async (result: SignedIn | SecondStepNeeded): Promise<'leaving' | void> => {
		if (!('challengeId' in result)) return finish(result);
		const remembered = await passSecondStep(result.challengeId);
		if (remembered) return finish(remembered);
		setChallengeId(result.challengeId);
		go('two-factor');
	};

	const onSecondStep = (typed: { code?: string; backupCode?: string; rememberDevice: boolean }) =>
		run('signing-in', async () => {
			const signedIn = await passSecondStep(challengeId, typed);
			if (!signedIn) throw new SignInError('Enter the code from your authenticator app.');
			return finish(signedIn);
		});

	const onPasswordSignIn = (password: string) =>
		run('signing-in', async () => {
			if (!password) throw new SignInError('Enter your password.');
			return finishOrAsk(await signInWithPassword(email, password));
		});

	const onCodeSignIn = (code: string) =>
		run('signing-in', async () => {
			if (code.length < 6) throw new SignInError('Enter all 6 digits from your email.');
			return finishOrAsk(await signInWithCode(email, code));
		});

	if (continuing) {
		return (
			<Frame showProducts={false}>
				<p className='text-center text-[15px] text-[#A1A1AA]'>
					{product ? `Taking you to ${product.name}…` : 'Taking you back…'}
				</p>
			</Frame>
		);
	}

	return (
		<Frame showProducts={step === 'email'}>
			{step === 'email' && (
				<EmailStep
					email={email}
					onEmail={(value) => {
						setEmail(value);
						setError('');
					}}
					product={product}
					busy={busy}
					error={error}
					signUpHref={withParams('/sign-up')}
					onContinue={onContinue}
					onCode={onCodeInstead}
				/>
			)}
			{step === 'password' && (
				<PasswordStep
					email={email}
					account={account}
					product={product}
					busy={busy}
					error={error}
					forgotHref={withParams('/forgot-password', email)}
					onSignIn={onPasswordSignIn}
					onCode={onCodeInstead}
					onChangeEmail={() => go('email')}
					onNotYou={() => {
						forgetAccount();
						setAccount(null);
						setEmail('');
						go('email');
					}}
				/>
			)}
			{step === 'code' && codeSent && (
				<CodeStep
					email={email}
					account={account}
					sentAt={codeSent.at}
					busy={busy}
					error={error}
					onSignIn={onCodeSignIn}
					onResend={onResend}
					onPassword={() => go('password')}
					onChangeEmail={() => go('email')}
				/>
			)}
			{step === 'two-factor' && (
				<TwoFactorStep
					email={email}
					account={account}
					busy={busy}
					error={error}
					onClearError={() => setError('')}
					onSubmit={onSecondStep}
					onStartAgain={() => go('email')}
				/>
			)}
		</Frame>
	);
}
