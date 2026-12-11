import { OTPInput } from 'input-otp';
import { ChevronDown, Eye, EyeOff, Mail, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import type { RememberedAccount } from '@/lib/remembered-account';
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
	const [shown, setShown] = useState(false);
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
					<div className='relative'>
						<input
							id='password'
							name='password'
							type={shown ? 'text' : 'password'}
							autoComplete='current-password'
							autoFocus
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							aria-invalid={!!error}
							aria-describedby={error ? 'password-error' : undefined}
							className={`${INPUT} pr-[52px]`}
						/>
						<button
							type='button'
							onClick={() => setShown(!shown)}
							aria-label={shown ? 'Hide password' : 'Show password'}
							className='absolute right-1 top-1/2 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center text-[#A1A1AA] hover:text-white'
						>
							{shown ? <EyeOff className='size-5' /> : <Eye className='size-5' />}
						</button>
					</div>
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

const RESEND_AFTER_SECONDS = 60;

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
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);

	const wait = Math.max(0, RESEND_AFTER_SECONDS - Math.floor((now - sentAt) / 1000));
	const clock = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}`;

	return (
		<>
			<button
				type='button'
				onClick={onChangeEmail}
				title='Change email'
				className='flex max-w-full cursor-pointer items-center gap-2.5 self-start rounded-full border border-[#2A2A2E] py-1.5 pl-1.5 pr-3 hover:bg-[#1C1C1F]'
			>
				<Avatar
					picture={account?.picture}
					label={account?.firstName || email}
					className='size-7 text-xs'
				/>
				<span className='truncate text-sm'>{email}</span>
			</button>

			<span
				aria-hidden='true'
				className='flex size-[52px] items-center justify-center rounded-[16px] bg-[#3DDC97]/10 text-[#3DDC97]'
			>
				<Mail className='size-6' />
			</span>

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
					<OTPInput
						id='code'
						maxLength={6}
						inputMode='numeric'
						pattern='^[0-9]*$'
						autoComplete='one-time-code'
						autoFocus
						value={code}
						onChange={setCode}
						onComplete={onSignIn}
						// A code pasted with spaces ("482 910") still goes in.
						pasteTransformer={(text) => text.replace(/\D/g, '')}
						aria-describedby={error ? 'code-error' : undefined}
						containerClassName='w-full'
						render={({ slots }) => (
							<div className='grid w-full grid-cols-6 gap-2'>
								{slots.map((slot, i) => (
									<div
										key={i}
										className={`flex h-[58px] min-w-0 items-center justify-center rounded-[12px] border bg-[#131315] text-2xl font-semibold sm:bg-[#0B0B0C] ${
											slot.isActive
												? 'border-[#3DDC97] ring-[3px] ring-[#3DDC97]/20'
												: error
													? 'border-[#FF8A80]'
													: 'border-[#3A3A40]'
										}`}
									>
										{slot.char}
									</div>
								))}
							</div>
						)}
					/>
					<ErrorLine id='code-error' message={error} />
					<p className='text-sm text-[#A1A1AA]'>
						Didn&apos;t get it? Check spam, or{' '}
						{wait > 0 ? (
							<span className='text-[#8E8E96]'>resend in {clock}</span>
						) : (
							<button
								type='button'
								onClick={onResend}
								disabled={!!busy}
								className={`${LINK} cursor-pointer disabled:opacity-60`}
							>
								{busy === 'sending' ? 'sending…' : 'send it again'}
							</button>
						)}
					</p>
				</div>
				<PrimaryButton disabled={!!busy || code.length < 6}>
					{busy === 'signing-in' ? 'Signing in…' : 'Sign in'}
				</PrimaryButton>
			</form>

			<div className='flex gap-3 rounded-[12px] border border-[#3A3220] bg-[#1A1712] px-4 py-3.5'>
				<TriangleAlert className='size-[18px] flex-none text-[#E9C85B]' aria-hidden='true' />
				<p className='text-[13px] leading-normal text-[#E4DCC5]'>
					Never share this code with anyone. ISCE staff will never ask for it.
				</p>
			</div>

			<p className='text-center text-sm'>
				<button type='button' onClick={onPassword} className={`${LINK} cursor-pointer`}>
					Use your password instead
				</button>
			</p>
		</>
	);
}
