import { ChevronDown, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import type { RememberedAccount } from '@/lib/remembered-account';
import { CodeBoxes, CodeWarning, EmailPill, PasswordInput, ResendLine, StepIcon } from './fields';
import {
	Avatar,
	ErrorLine,
	Heading,
	INPUT,
	Or,
	OutlineButton,
	PrimaryButton,
	ProductIcon,
} from './frame';
import type { ProductMark } from './products';

/** What is being waited for, so the right button says so and the others stay still. */
export type Busy = '' | 'checking' | 'signing-in' | 'sending';

const LINK = 'font-semibold text-[#F4F4F5] underline underline-offset-2 hover:text-white';
const QUIET_LINK = 'self-start text-sm text-[#A1A1AA] underline underline-offset-2 hover:text-white';

export function EmailStep({
	email,
	onEmail,
	product,
	busy,
	error,
	signUpHref,
	onContinue,
	onCode,
}: {
	email: string;
	onEmail: (value: string) => void;
	product: ProductMark | null;
	busy: Busy;
	error: string;
	signUpHref: string;
	onContinue: () => void;
	onCode: () => void;
}) {
	return (
		<>
			<div className='flex flex-col gap-2.5'>
				{product && (
					<span className='inline-flex items-center gap-2 self-start rounded-full border border-[#2A2A2E] bg-[#1C1C1F] py-[5px] pl-1.5 pr-3 text-[13px] text-[#D4D4D8]'>
						<ProductIcon src={product.icon} name={product.name} className='size-5' />
						Continue to {product.name}
					</span>
				)}
				<Heading title='Sign in'>One ISCE account for LYNCON, GADA, Fiscus and LYDYA.</Heading>
			</div>

			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					onContinue();
				}}
				className='flex flex-col gap-5 sm:gap-6'
			>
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
						onChange={(e) => onEmail(e.target.value)}
						aria-invalid={!!error}
						aria-describedby={error ? 'email-error' : undefined}
						className={INPUT}
					/>
					<ErrorLine id='email-error' message={error} />
				</div>
				<PrimaryButton disabled={!!busy}>
					{busy === 'checking' ? 'Checking…' : 'Continue'}
				</PrimaryButton>
			</form>

			<Or />

			<OutlineButton onClick={onCode} disabled={!!busy}>
				<Mail className='size-[18px]' aria-hidden='true' />
				{busy === 'sending' ? 'Sending…' : 'Email me a sign-in code'}
			</OutlineButton>

			<p className='text-center text-sm text-[#A1A1AA]'>
				New to ISCE?{' '}
				<Link href={signUpHref} className={LINK}>
					Create an account
				</Link>
			</p>
		</>
	);
}

export function PasswordStep({
	email,
	account,
	product,
	busy,
	error,
	forgotHref,
	onSignIn,
	onCode,
	onChangeEmail,
	onNotYou,
}: {
	email: string;
	account: RememberedAccount | null;
	product: ProductMark | null;
	busy: Busy;
	error: string;
	forgotHref: string;
	onSignIn: (password: string) => void;
	onCode: () => void;
	onChangeEmail: () => void;
	onNotYou: () => void;
}) {
	const [password, setPassword] = useState('');
	const name = account?.firstName;

	return (
		<>
			<div className='flex flex-col items-start gap-3.5'>
				<Avatar picture={account?.picture} label={name || email} className='size-[72px] text-2xl' />
				<button
					type='button'
					onClick={onChangeEmail}
					title='Change email'
					className='flex max-w-full cursor-pointer items-center gap-3 rounded-full border border-[#2A2A2E] py-2 pl-3.5 pr-3 hover:bg-[#1C1C1F]'
				>
					<span className='truncate text-sm'>{email}</span>
					<ChevronDown className='size-3.5 flex-none text-[#A1A1AA]' aria-hidden='true' />
				</button>
			</div>

			<Heading title={name ? `Welcome back, ${name}` : 'Welcome back'}>
				Enter your password to continue{product ? ` to ${product.name}` : ''}.
			</Heading>

			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					onSignIn(password);
				}}
				className='flex flex-col gap-5 sm:gap-6'
			>
				{/* So password managers file this under the right account. */}
				<input type='email' name='email' autoComplete='username' value={email} readOnly hidden />
				<div className='flex flex-col gap-2'>
					<label htmlFor='password' className='text-sm font-medium'>
						Password
					</label>
					<PasswordInput
						id='password'
						autoComplete='current-password'
						autoFocus
						value={password}
						onChange={setPassword}
						invalid={!!error}
						describedBy={error ? 'password-error' : undefined}
					/>
					<ErrorLine id='password-error' message={error} />
					<Link href={forgotHref} className={QUIET_LINK}>
						Forgot password?
					</Link>
				</div>
				<PrimaryButton disabled={!!busy}>
					{busy === 'signing-in' ? 'Signing in…' : 'Sign in'}
				</PrimaryButton>
			</form>

			<Or />

			<OutlineButton onClick={onCode} disabled={!!busy}>
				<Mail className='size-[18px]' aria-hidden='true' />
				{busy === 'sending' ? 'Sending…' : 'Email me a code instead'}
			</OutlineButton>

			<p className='text-center text-sm text-[#A1A1AA]'>
				Not you?{' '}
				<button type='button' onClick={onNotYou} className={`${LINK} cursor-pointer`}>
					Use another account
				</button>
			</p>
		</>
	);
}

export function CodeStep({
	email,
	account,
	sentAt,
	busy,
	error,
	onSignIn,
	onResend,
	onPassword,
	onChangeEmail,
}: {
	email: string;
	account: RememberedAccount | null;
	sentAt: number;
	busy: Busy;
	error: string;
	onSignIn: (code: string) => void;
	onResend: () => void;
	onPassword: () => void;
	onChangeEmail: () => void;
}) {
	const [code, setCode] = useState('');

	return (
		<>
			<EmailPill email={email} account={account} onChange={onChangeEmail} />

			<StepIcon>
				<Mail className='size-6' />
			</StepIcon>

			<Heading title='Check your email'>
				We sent a 6-digit code to <strong className='font-semibold text-[#F4F4F5]'>{email}</strong>.
				It works for 10 minutes.
			</Heading>

			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					onSignIn(code);
				}}
				className='flex flex-col gap-5 sm:gap-6'
			>
				<div className='flex flex-col gap-2.5'>
					<label htmlFor='code' className='text-sm font-medium'>
						Sign-in code
					</label>
					<CodeBoxes value={code} onChange={setCode} onComplete={onSignIn} error={error} />
					<ErrorLine id='code-error' message={error} />
					<ResendLine sentAt={sentAt} busy={busy} onResend={onResend} />
				</div>
				<PrimaryButton disabled={!!busy || code.length < 6}>
					{busy === 'signing-in' ? 'Signing in…' : 'Sign in'}
				</PrimaryButton>
			</form>

			<CodeWarning />

			<p className='text-center text-sm'>
				<button type='button' onClick={onPassword} className={`${LINK} cursor-pointer`}>
					Use your password instead
				</button>
			</p>
		</>
	);
}

/** After the password or email code, for people with two-factor authentication on. */
export function TwoFactorStep({
	email,
	account,
	busy,
	error,
	onClearError,
	onSubmit,
	onStartAgain,
}: {
	email: string;
	account: RememberedAccount | null;
	busy: Busy;
	error: string;
	onClearError: () => void;
	onSubmit: (typed: { code?: string; backupCode?: string; rememberDevice: boolean }) => void;
	onStartAgain: () => void;
}) {
	const [backup, setBackup] = useState(false);
	const [value, setValue] = useState('');
	const [remember, setRemember] = useState(true);
	const submit = (typed: string) =>
		onSubmit({ [backup ? 'backupCode' : 'code']: typed.trim(), rememberDevice: remember });

	return (
		<>
			<EmailPill email={email} account={account} onChange={onStartAgain} />

			<StepIcon>
				<ShieldCheck className='size-6' />
			</StepIcon>

			<Heading title={backup ? 'Use a backup code' : 'Enter your code'}>
				{backup
					? 'Enter one of the 10 codes you saved when you turned on two-factor authentication. Each works once.'
					: 'Open your authenticator app and enter the 6-digit code for ISCE.'}
			</Heading>

			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					submit(value);
				}}
				className='flex flex-col gap-5 sm:gap-6'
			>
				<div className='flex flex-col gap-2.5'>
					<label htmlFor={backup ? 'backup-code' : 'code'} className='text-sm font-medium'>
						{backup ? 'Backup code' : 'Authenticator code'}
					</label>
					{backup ? (
						<input
							id='backup-code'
							autoFocus
							autoComplete='off'
							autoCapitalize='characters'
							spellCheck={false}
							maxLength={20}
							placeholder='ABCDE-23456'
							value={value}
							onChange={(e) => setValue(e.target.value)}
							aria-invalid={!!error}
							aria-describedby={error ? 'code-error' : undefined}
							className={`${INPUT} font-mono tracking-widest`}
						/>
					) : (
						<CodeBoxes value={value} onChange={setValue} onComplete={submit} error={error} />
					)}
					<ErrorLine id='code-error' message={error} />
				</div>

				<label className='flex cursor-pointer items-center gap-3 text-sm text-[#D4D4D8]'>
					<input
						type='checkbox'
						checked={remember}
						onChange={(e) => setRemember(e.target.checked)}
						className='size-5 flex-none cursor-pointer accent-[#3DDC97]'
					/>
					Don&apos;t ask again on this device for 30 days
				</label>

				<PrimaryButton disabled={!!busy || value.trim().length < (backup ? 10 : 6)}>
					{busy === 'signing-in' ? 'Signing in…' : 'Sign in'}
				</PrimaryButton>
			</form>

			<p className='text-center text-sm'>
				<button
					type='button'
					onClick={() => {
						setBackup(!backup);
						setValue('');
						onClearError();
					}}
					className={`${LINK} cursor-pointer`}
				>
					{backup ? 'Use your authenticator app' : 'Use a backup code instead'}
				</button>
			</p>
		</>
	);
}
