'use client';

import { ArrowLeft, Check, KeyRound, Mail } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useMemo, useRef, useState } from 'react';
import { requestPasswordReset, resetPassword, ResetCodeError, SignInError } from './api';
import { CodeBoxes, CodeWarning, EmailPill, PasswordInput, ResendLine, StepIcon } from './fields';
import { ErrorLine, Frame, Heading, INPUT, PrimaryButton, ProductIcon } from './frame';
import { productFor } from './products';

/**
 * The new "forgot password" screens: email, emailed code, new password, done
 * (docs/specs/forgot-password-redesign.md). Nothing here prints to the console.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RULES = [
	{ label: 'At least 8 characters', met: (p: string) => p.length >= 8 },
	{ label: 'A capital letter', met: (p: string) => /[A-Z]/.test(p) },
	{ label: 'A small letter', met: (p: string) => /[a-z]/.test(p) },
	{ label: 'A number', met: (p: string) => /\d/.test(p) },
];

type Step = 'email' | 'code' | 'password' | 'done';
type Busy = '' | 'sending' | 'saving';

const BACK =
	'flex cursor-pointer items-center gap-2 self-start text-sm text-[#A1A1AA] hover:text-white';

export default function NewForgotPassword({
	callbackUrl,
	urlEmail,
}: {
	callbackUrl: string | null;
	urlEmail: string;
}) {
	const [step, setStep] = useState<Step>('email');
	const [email, setEmail] = useState(() =>
		EMAIL.test(urlEmail.trim()) ? urlEmail.trim() : '',
	);
	const [code, setCode] = useState('');
	const [password, setPassword] = useState('');
	const [again, setAgain] = useState('');
	const [busy, setBusy] = useState<Busy>('');
	const [error, setError] = useState('');
	const [sent, setSent] = useState<{ email: string; at: number } | null>(null);
	const working = useRef(false);

	const product = useMemo(() => productFor(callbackUrl), [callbackUrl]);

	/** Back to sign-in, keeping where to return to and who they are. */
	const signInHref = (() => {
		const params = new URLSearchParams();
		if (callbackUrl) params.set('redirect', callbackUrl);
		params.set('prompt', 'login');
		if (EMAIL.test(email.trim())) params.set('email', email.trim());
		return `/sign-in?${params.toString()}`;
	})();

	const go = (next: Step) => {
		setError('');
		setStep(next);
	};

	/** Runs one request at a time and puts whatever goes wrong under the field. */
	const run = async (what: Busy, task: () => Promise<void>) => {
		if (working.current) return;
		working.current = true;
		setBusy(what);
		setError('');
		try {
			await task();
		} catch (e) {
			// A bad code only shows up at the last step; go back to where it's typed.
			if (e instanceof ResetCodeError) {
				setCode('');
				setStep('code');
			}
			setError(e instanceof SignInError ? e.message : 'Something went wrong. Try again.');
		}
		working.current = false;
		setBusy('');
	};

	const send = async (to: string) => {
		await requestPasswordReset(to);
		setSent({ email: to, at: Date.now() });
		setCode('');
	};

	const onSend = (e: FormEvent) => {
		e.preventDefault();
		run('sending', async () => {
			const to = email.trim();
			if (!EMAIL.test(to)) throw new SignInError('Enter your email address.');
			setEmail(to);
			// Don't send a second code to someone who just asked for one.
			if (sent?.email !== to || Date.now() - sent.at > 60_000) await send(to);
			go('code');
		});
	};

	const onCode = (value: string) => {
		if (value.length === 6) go('password');
	};

	const onSave = (e: FormEvent) => {
		e.preventDefault();
		run('saving', async () => {
			if (!RULES.every((rule) => rule.met(password))) {
				throw new SignInError('Your password needs everything in the list.');
			}
			if (password !== again) throw new SignInError("The two passwords don't match.");
			await resetPassword(code, password);
			setPassword('');
			setAgain('');
			go('done');
		});
	};

	return (
		<Frame showProducts={false}>
			{step === 'email' && (
				<>
					<Link href={signInHref} className={BACK}>
						<ArrowLeft className='size-4' aria-hidden='true' />
						Back to sign in
					</Link>
					<div className='flex flex-col gap-2.5'>
						{product && (
							<span className='inline-flex items-center gap-2 self-start rounded-full border border-[#2A2A2E] bg-[#1C1C1F] py-[5px] pl-1.5 pr-3 text-[13px] text-[#D4D4D8]'>
								<ProductIcon src={product.icon} name={product.name} className='size-5' />
								Continue to {product.name}
							</span>
						)}
						<Heading title='Reset your password'>
							We&apos;ll email you a code to set a new one.
						</Heading>
					</div>
					<form noValidate onSubmit={onSend} className='flex flex-col gap-5 sm:gap-6'>
						<div className='flex flex-col gap-2'>
							<label htmlFor='email' className='text-sm font-medium'>
								Email
							</label>
							<input
								id='email'
								name='email'
								type='email'
								autoComplete='username'
								autoCapitalize='none'
								spellCheck={false}
								placeholder='you@example.com'
								value={email}
								onChange={(e) => {
									setEmail(e.target.value);
									setError('');
								}}
								aria-invalid={!!error}
								aria-describedby={error ? 'email-error' : undefined}
								className={INPUT}
							/>
							<ErrorLine id='email-error' message={error} />
						</div>
						<PrimaryButton disabled={!!busy}>
							{busy === 'sending' ? 'Sending…' : 'Send me a code'}
						</PrimaryButton>
					</form>
				</>
			)}

			{step === 'code' && sent && (
				<>
					<EmailPill email={email} onChange={() => go('email')} />
					<StepIcon>
						<Mail className='size-6' />
					</StepIcon>
					<Heading title='Check your email'>
						We sent a 6-digit code to{' '}
						<strong className='font-semibold text-[#F4F4F5]'>{email}</strong>. It works for 1
						hour.
					</Heading>
					<form
						noValidate
						onSubmit={(e: FormEvent) => {
							e.preventDefault();
							onCode(code);
						}}
						className='flex flex-col gap-5 sm:gap-6'
					>
						<div className='flex flex-col gap-2.5'>
							<label htmlFor='code' className='text-sm font-medium'>
								Reset code
							</label>
							<CodeBoxes value={code} onChange={setCode} onComplete={onCode} error={error} />
							<ErrorLine id='code-error' message={error} />
							<ResendLine
								key={sent.at}
								sentAt={sent.at}
								busy={busy}
								onResend={() => run('sending', () => send(email))}
							/>
						</div>
						<PrimaryButton disabled={!!busy || code.length < 6}>Continue</PrimaryButton>
					</form>
					<CodeWarning />
				</>
			)}

			{step === 'password' && (
				<>
					<button type='button' onClick={() => go('code')} className={BACK}>
						<ArrowLeft className='size-4' aria-hidden='true' />
						Back to the code
					</button>
					<StepIcon>
						<KeyRound className='size-6' />
					</StepIcon>
					<Heading title='Choose a new password'>
						For <strong className='font-semibold text-[#F4F4F5]'>{email}</strong>.
					</Heading>
					<form noValidate onSubmit={onSave} className='flex flex-col gap-5 sm:gap-6'>
						{/* So password managers file this under the right account. */}
						<input type='email' name='email' autoComplete='username' value={email} readOnly hidden />
						<div className='flex flex-col gap-2'>
							<label htmlFor='password' className='text-sm font-medium'>
								New password
							</label>
							<PasswordInput
								id='password'
								autoComplete='new-password'
								autoFocus
								value={password}
								onChange={(value) => {
									setPassword(value);
									setError('');
								}}
								invalid={!!error}
								describedBy='password-rules'
							/>
							<ul id='password-rules' className='grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]'>
								{RULES.map((rule) => {
									const met = rule.met(password);
									return (
										<li
											key={rule.label}
											data-met={met}
											className={`flex items-center gap-1.5 ${met ? 'text-[#3DDC97]' : 'text-[#8E8E96]'}`}
										>
											<Check
												className={`size-3.5 flex-none ${met ? '' : 'opacity-30'}`}
												aria-hidden='true'
											/>
											{rule.label}
										</li>
									);
								})}
							</ul>
						</div>
						<div className='flex flex-col gap-2'>
							<label htmlFor='confirm' className='text-sm font-medium'>
								Type it again
							</label>
							<PasswordInput
								id='confirm'
								autoComplete='new-password'
								value={again}
								onChange={(value) => {
									setAgain(value);
									setError('');
								}}
								invalid={!!error}
								describedBy={error ? 'save-error' : undefined}
							/>
							<ErrorLine id='save-error' message={error} />
						</div>
						<PrimaryButton disabled={!!busy}>
							{busy === 'saving' ? 'Saving…' : 'Save new password'}
						</PrimaryButton>
					</form>
				</>
			)}

			{step === 'done' && (
				<>
					<StepIcon>
						<Check className='size-6' />
					</StepIcon>
					<Heading title='Password changed'>
						Sign in with your new password{product ? ` to continue to ${product.name}` : ''}.
					</Heading>
					<Link
						href={signInHref}
						className='flex h-[52px] w-full items-center justify-center rounded-[12px] bg-[#F4F4F5] text-base font-semibold text-[#0B0B0C] outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-[#3DDC97] sm:h-[50px]'
					>
						Sign in
					</Link>
				</>
			)}
		</Frame>
	);
}
