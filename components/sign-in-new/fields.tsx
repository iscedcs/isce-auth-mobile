/** Pieces the sign-in and reset-password steps both use. */

import { OTPInput } from 'input-otp';
import { Check, Eye, EyeOff, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RememberedAccount } from '@/lib/remembered-account';
import { Avatar, INPUT } from './frame';

export function PasswordInput({
	id,
	autoComplete,
	autoFocus,
	value,
	onChange,
	invalid,
	describedBy,
}: {
	id: string;
	autoComplete: 'current-password' | 'new-password';
	autoFocus?: boolean;
	value: string;
	onChange: (value: string) => void;
	invalid: boolean;
	describedBy?: string;
}) {
	const [shown, setShown] = useState(false);
	return (
		<div className='relative'>
			<input
				id={id}
				name={id}
				type={shown ? 'text' : 'password'}
				autoComplete={autoComplete}
				autoFocus={autoFocus}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				aria-invalid={invalid}
				aria-describedby={describedBy}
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
	);
}

/** The email being worked on; pressing it goes back to change it. */
export function EmailPill({
	email,
	account,
	onChange,
}: {
	email: string;
	account?: RememberedAccount | null;
	onChange: () => void;
}) {
	return (
		<button
			type='button'
			onClick={onChange}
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
	);
}

export function StepIcon({ children }: { children: React.ReactNode }) {
	return (
		<span
			aria-hidden='true'
			className='flex size-[52px] items-center justify-center rounded-[16px] bg-[#3DDC97]/10 text-[#3DDC97]'
		>
			{children}
		</span>
	);
}

/** Six boxes over one input, so the code can be pasted or auto-filled. */
export function CodeBoxes({
	value,
	onChange,
	onComplete,
	error,
}: {
	value: string;
	onChange: (value: string) => void;
	onComplete: (value: string) => void;
	error: string;
}) {
	return (
		<OTPInput
			id='code'
			maxLength={6}
			inputMode='numeric'
			pattern='^[0-9]*$'
			autoComplete='one-time-code'
			autoFocus
			value={value}
			onChange={onChange}
			onComplete={onComplete}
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
	);
}

const RESEND_AFTER_SECONDS = 60;

export function ResendLine({
	sentAt,
	busy,
	onResend,
}: {
	sentAt: number;
	busy: string;
	onResend: () => void;
}) {
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);

	const wait = Math.max(0, RESEND_AFTER_SECONDS - Math.floor((now - sentAt) / 1000));
	const clock = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}`;

	return (
		<p className='text-sm text-[#A1A1AA]'>
			Didn&apos;t get it? Check spam, or{' '}
			{wait > 0 ? (
				<span className='text-[#8E8E96]'>resend in {clock}</span>
			) : (
				<button
					type='button'
					onClick={onResend}
					disabled={!!busy}
					className='cursor-pointer font-semibold text-[#F4F4F5] underline underline-offset-2 hover:text-white disabled:opacity-60'
				>
					{busy === 'sending' ? 'sending…' : 'send it again'}
				</button>
			)}
		</p>
	);
}

const RULES = [
	{ label: 'At least 8 characters', met: (p: string) => p.length >= 8 },
	{ label: 'A capital letter', met: (p: string) => /[A-Z]/.test(p) },
	{ label: 'A small letter', met: (p: string) => /[a-z]/.test(p) },
	{ label: 'A number', met: (p: string) => /\d/.test(p) },
];

export const meetsRules = (password: string) => RULES.every((rule) => rule.met(password));

export function PasswordRules({ id, password }: { id: string; password: string }) {
	return (
		<ul id={id} className='grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]'>
			{RULES.map((rule) => {
				const met = rule.met(password);
				return (
					<li
						key={rule.label}
						data-met={met}
						className={`flex items-center gap-1.5 ${met ? 'text-[#3DDC97]' : 'text-[#8E8E96]'}`}
					>
						<Check className={`size-3.5 flex-none ${met ? '' : 'opacity-30'}`} aria-hidden='true' />
						{rule.label}
					</li>
				);
			})}
		</ul>
	);
}

export function CodeWarning() {
	return (
		<div className='flex gap-3 rounded-[12px] border border-[#3A3220] bg-[#1A1712] px-4 py-3.5'>
			<TriangleAlert className='size-[18px] flex-none text-[#E9C85B]' aria-hidden='true' />
			<p className='text-[13px] leading-normal text-[#E4DCC5]'>
				Never share this code with anyone. ISCE staff will never ask for it.
			</p>
		</div>
	);
}
