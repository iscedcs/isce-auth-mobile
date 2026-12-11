'use client';

import { destinationAfterSignIn, saveSession } from '@/lib/finish-sign-in';
import {
	forgetAccount,
	recallAccount,
	RememberedAccount,
	rememberAccount,
} from '@/lib/remembered-account';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import {
	hasAccount,
	sendCode,
	SignedIn,
	SignInError,
	signInWithCode,
	signInWithPassword,
} from './api';
import { Frame } from './frame';
import { productFor } from './products';
import { Busy, CodeStep, EmailStep, PasswordStep } from './steps';

/**
 * The new sign-in screens: email, then password or an emailed code
 * (docs/specs/sign-in-redesign.md). Nothing here prints to the console.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Step = 'email' | 'password' | 'code';

export default function NewSignIn({
	callbackUrl,
	urlEmail,
	forceLogin,
}: {
	callbackUrl: string | null;
	urlEmail: string;
	forceLogin: boolean;
}) {
	const router = useRouter();
	const [step, setStep] = useState<Step>('email');
	const [email, setEmail] = useState(() =>
		EMAIL.test(urlEmail.trim()) ? urlEmail.trim() : '',
	);
	const [account, setAccount] = useState<RememberedAccount | null>(null);
	const [busy, setBusy] = useState<Busy>('');
	const [error, setError] = useState('');
	const [codeSent, setCodeSent] = useState<{ email: string; at: number } | null>(null);
	// A ref, because the sixth digit and the button can both arrive at once.
	const working = useRef(false);

	const product = useMemo(() => productFor(callbackUrl), [callbackUrl]);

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

	const onPasswordSignIn = (password: string) =>
		run('signing-in', async () => {
			if (!password) throw new SignInError('Enter your password.');
			return finish(await signInWithPassword(email, password));
		});

	const onCodeSignIn = (code: string) =>
		run('signing-in', async () => {
			if (code.length < 6) throw new SignInError('Enter all 6 digits from your email.');
			return finish(await signInWithCode(email, code));
		});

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
		</Frame>
	);
}
