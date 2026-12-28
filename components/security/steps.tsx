import { Check, Copy, Download, KeyRound, Laptop, ShieldCheck, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { FormEvent, useState } from 'react';
import { CodeBoxes, PasswordInput, StepIcon } from '@/components/sign-in-new/fields';
import {
	ErrorLine,
	Heading,
	INPUT,
	OutlineButton,
	PrimaryButton,
} from '@/components/sign-in-new/frame';
import type { Proof, TwoFactorStatus } from './api';

const LINK =
	'cursor-pointer font-semibold text-[#F4F4F5] underline underline-offset-2 hover:text-white';

const day = (iso: string) =>
	new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });

function CopyButton({ text, label }: { text: string; label: string }) {
	const [state, setState] = useState<'' | 'copied' | 'failed'>('');
	return (
		<OutlineButton
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(text);
					setState('copied');
				} catch {
					setState('failed');
				}
				setTimeout(() => setState(''), 2500);
			}}
		>
			{state === 'copied' ? (
				<Check className='size-[18px] text-[#3DDC97]' aria-hidden='true' />
			) : (
				<Copy className='size-[18px]' aria-hidden='true' />
			)}
			<span aria-live='polite'>
				{state === 'copied' ? 'Copied' : state === 'failed' ? "Couldn't copy" : label}
			</span>
		</OutlineButton>
	);
}

export function TurnedOff({ available, onStart }: { available: boolean; onStart: () => void }) {
	const steps = [
		{ icon: Smartphone, text: 'Get an authenticator app, such as Google Authenticator.' },
		{ icon: ShieldCheck, text: 'Add ISCE to it. One setup covers every ISCE app.' },
		{ icon: KeyRound, text: 'Save 10 backup codes, in case you lose your phone.' },
	];
	return (
		<>
			<StepIcon>
				<ShieldCheck className='size-6' />
			</StepIcon>
			<Heading title='Two-factor authentication'>
				{available
					? 'Add a second lock to your account. Even someone who knows your password can’t sign in without a code from your phone.'
					: 'This isn’t available on your account yet.'}
			</Heading>
			{available && (
				<>
					<ol className='flex flex-col gap-4'>
						{steps.map(({ icon: Icon, text }) => (
							<li key={text} className='flex items-center gap-3.5 text-[15px] text-[#D4D4D8]'>
								<Icon className='size-5 flex-none text-[#3DDC97]' aria-hidden='true' />
								{text}
							</li>
						))}
					</ol>
					<PrimaryButton type='button' onClick={onStart}>
						Turn it on
					</PrimaryButton>
					<p className='text-center text-[13px] text-[#8E8E96]'>
						You&apos;ll be signed out on your other devices.
					</p>
				</>
			)}
		</>
	);
}

export function TurnedOn({
	status,
	busy,
	error,
	onNewCodes,
	onTurnOff,
	onEndDevice,
}: {
	status: TwoFactorStatus;
	busy: boolean;
	error: string;
	onNewCodes: () => void;
	onTurnOff: () => void;
	onEndDevice: (id: string) => void;
}) {
	const few = status.backupCodesLeft <= 3;
	return (
		<>
			<span className='inline-flex items-center gap-2 self-start rounded-full bg-[#3DDC97]/10 px-3 py-1.5 text-[13px] font-medium text-[#3DDC97]'>
				<ShieldCheck className='size-4' aria-hidden='true' />
				On{status.enabledAt ? ` since ${day(status.enabledAt)}` : ''}
			</span>
			<Heading title='Two-factor authentication'>
				Signing in on a new device needs a code from your authenticator app.
			</Heading>
			<ErrorLine id='security-error' message={error} />

			<section className='flex items-center gap-3.5 border-t border-[#2A2A2E] pt-5'>
				<KeyRound className='size-5 flex-none text-[#A1A1AA]' aria-hidden='true' />
				<div className='min-w-0 flex-1'>
					<h2 className='text-[15px] font-medium'>Backup codes</h2>
					<p className={`text-sm ${few ? 'text-[#E9C85B]' : 'text-[#A1A1AA]'}`}>
						{status.backupCodesLeft} of 10 left
					</p>
				</div>
				<button type='button' onClick={onNewCodes} className={`${LINK} text-sm`}>
					Make new ones
				</button>
			</section>

			<section className='flex flex-col gap-3 border-t border-[#2A2A2E] pt-5'>
				<h2 className='text-[15px] font-medium'>Devices that aren&apos;t asked for a code</h2>
				{status.devices.length === 0 && <p className='text-sm text-[#A1A1AA]'>None.</p>}
				<ul className='flex flex-col gap-3.5'>
					{status.devices.map((device) => (
						<li key={device.id} className='flex items-center gap-3.5'>
							<Laptop className='size-5 flex-none text-[#A1A1AA]' aria-hidden='true' />
							<div className='min-w-0 flex-1'>
								<p className='truncate text-sm'>{device.name ?? 'A device'}</p>
								<p className='text-[13px] text-[#8E8E96]'>Last used {day(device.lastUsedAt)}</p>
							</div>
							<button
								type='button'
								disabled={busy}
								onClick={() => onEndDevice(device.id)}
								aria-label={`Ask for a code again on ${device.name ?? 'this device'}`}
								className={`${LINK} text-sm disabled:opacity-60`}
							>
								Ask again
							</button>
						</li>
					))}
				</ul>
			</section>

			<button
				type='button'
				onClick={onTurnOff}
				className='cursor-pointer self-start border-t border-transparent pt-1 text-sm text-[#FF8A80] underline underline-offset-2 hover:text-white'
			>
				Turn off two-factor authentication
			</button>
		</>
	);
}

/** The password, or an emailed code for people who joined without choosing a password. */
export function ConfirmItsYou({
	email,
	busy,
	error,
	onProof,
	onSendCode,
	onClearError,
}: {
	email: string;
	busy: boolean;
	error: string;
	onProof: (proof: Proof) => void;
	onSendCode: () => void;
	onClearError: () => void;
}) {
	const [byEmail, setByEmail] = useState(false);
	const [value, setValue] = useState('');
	const submit = (typed: string) => onProof(byEmail ? { emailCode: typed } : { password: typed });

	return (
		<>
			<Heading title='Confirm it’s you'>
				{byEmail ? (
					<>
						We sent a 6-digit code to{' '}
						<strong className='font-semibold text-[#F4F4F5]'>{email}</strong>.
					</>
				) : (
					'Enter your ISCE password to change your security settings.'
				)}
			</Heading>
			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					submit(value);
				}}
				className='flex flex-col gap-5'
			>
				<div className='flex flex-col gap-2.5'>
					<label htmlFor={byEmail ? 'code' : 'password'} className='text-sm font-medium'>
						{byEmail ? 'Code from your email' : 'Password'}
					</label>
					{byEmail ? (
						<CodeBoxes value={value} onChange={setValue} onComplete={() => {}} error={error} />
					) : (
						<>
							<input type='email' name='email' autoComplete='username' value={email} readOnly hidden />
							<PasswordInput
								id='password'
								autoComplete='current-password'
								autoFocus
								value={value}
								onChange={setValue}
								invalid={!!error}
								describedBy={error ? 'proof-error' : undefined}
							/>
						</>
					)}
					<ErrorLine id='proof-error' message={error} />
				</div>
				<PrimaryButton disabled={busy || (byEmail ? value.length < 6 : !value)}>
					{busy ? 'Checking…' : 'Continue'}
				</PrimaryButton>
			</form>
			<p className='text-center text-sm'>
				<button
					type='button'
					disabled={busy}
					onClick={() => {
						setValue('');
						onClearError();
						if (!byEmail) onSendCode();
						setByEmail(!byEmail);
					}}
					className={LINK}
				>
					{byEmail ? 'Use your password' : 'Email me a code instead'}
				</button>
			</p>
		</>
	);
}

export function ScanStep({
	secret,
	otpauthUri,
	busy,
	error,
	onCode,
}: {
	secret: string;
	otpauthUri: string;
	busy: boolean;
	error: string;
	onCode: (code: string) => void;
}) {
	const [code, setCode] = useState('');
	return (
		<>
			<Heading title='Add ISCE to your app'>
				In your authenticator app, choose to add an account, then scan this.
			</Heading>
			<div className='flex justify-center rounded-[16px] bg-white p-5'>
				<QRCodeSVG value={otpauthUri} size={196} level='M' title='Setup code for your authenticator app' />
			</div>
			<div className='flex flex-col gap-3'>
				<p className='text-sm text-[#A1A1AA]'>On the phone with the app? Open it, or copy the key.</p>
				<a
					href={otpauthUri}
					className='flex h-[50px] items-center justify-center gap-2.5 rounded-[12px] border border-[#3A3A40] text-[15px] font-medium hover:bg-[#1C1C1F]'
				>
					<Smartphone className='size-[18px]' aria-hidden='true' />
					Open in authenticator app
				</a>
				<p className='text-balance text-center font-mono text-sm tracking-wider text-[#D4D4D8]'>
					{secret.match(/.{1,4}/g)?.join(' ')}
				</p>
				<CopyButton text={secret} label='Copy the key' />
			</div>
			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					onCode(code);
				}}
				className='flex flex-col gap-5 border-t border-[#2A2A2E] pt-5'
			>
				<div className='flex flex-col gap-2.5'>
					<label htmlFor='code' className='text-sm font-medium'>
						Then enter the 6-digit code it shows
					</label>
					<CodeBoxes value={code} onChange={setCode} onComplete={onCode} error={error} />
					<ErrorLine id='code-error' message={error} />
				</div>
				<PrimaryButton disabled={busy || code.length < 6}>
					{busy ? 'Turning on…' : 'Turn on'}
				</PrimaryButton>
			</form>
		</>
	);
}

export function BackupCodes({
	codes,
	justTurnedOn,
	onDone,
}: {
	codes: string[];
	justTurnedOn: boolean;
	onDone: () => void;
}) {
	const [saved, setSaved] = useState(false);
	const text = `ISCE backup codes\nEach code works once.\n\n${codes.join('\n')}\n`;
	const download = () => {
		const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
		const link = document.createElement('a');
		link.href = url;
		link.download = 'isce-backup-codes.txt';
		link.click();
		URL.revokeObjectURL(url);
	};
	return (
		<>
			<StepIcon>
				<KeyRound className='size-6' />
			</StepIcon>
			<Heading title='Save your backup codes'>
				{justTurnedOn ? 'Two-factor authentication is on. ' : 'Your old codes no longer work. '}
				If you lose your phone, one of these gets you in. We won&apos;t show them again.
			</Heading>
			<ul className='grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-[14px] border border-[#2A2A2E] bg-[#0B0B0C] p-5 text-center font-mono text-[15px] tracking-wider'>
				{codes.map((code) => (
					<li key={code}>{code}</li>
				))}
			</ul>
			<div className='grid grid-cols-2 gap-3'>
				<CopyButton text={text} label='Copy' />
				<OutlineButton onClick={download}>
					<Download className='size-[18px]' aria-hidden='true' />
					Download
				</OutlineButton>
			</div>
			<label className='flex cursor-pointer items-center gap-3 text-sm text-[#D4D4D8]'>
				<input
					type='checkbox'
					checked={saved}
					onChange={(e) => setSaved(e.target.checked)}
					className='size-5 flex-none cursor-pointer accent-[#3DDC97]'
				/>
				I&apos;ve saved these somewhere safe
			</label>
			<PrimaryButton type='button' disabled={!saved} onClick={onDone}>
				Done
			</PrimaryButton>
		</>
	);
}

/** Turning it off, or new backup codes, also needs the second step itself. */
export function SecondProof({
	turningOff,
	busy,
	error,
	onClearError,
	onSubmit,
}: {
	turningOff: boolean;
	busy: boolean;
	error: string;
	onClearError: () => void;
	onSubmit: (typed: { code?: string; backupCode?: string }) => void;
}) {
	const [backup, setBackup] = useState(false);
	const [value, setValue] = useState('');
	return (
		<>
			<Heading title={turningOff ? 'Turn it off?' : 'Make new backup codes'}>
				{turningOff
					? 'Your password alone will be enough to sign in, and you’ll be signed out on your other devices.'
					: 'Your current backup codes will stop working.'}
			</Heading>
			<form
				noValidate
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					onSubmit(backup ? { backupCode: value.trim() } : { code: value });
				}}
				className='flex flex-col gap-5'
			>
				<div className='flex flex-col gap-2.5'>
					<label htmlFor={backup ? 'backup-code' : 'code'} className='text-sm font-medium'>
						{backup ? 'Backup code' : 'Code from your authenticator app'}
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
							className={`${INPUT} font-mono tracking-widest`}
						/>
					) : (
						<CodeBoxes value={value} onChange={setValue} onComplete={() => {}} error={error} />
					)}
					<ErrorLine id='code-error' message={error} />
				</div>
				<PrimaryButton disabled={busy || value.trim().length < (backup ? 10 : 6)}>
					{busy ? 'Checking…' : turningOff ? 'Turn off' : 'Make new codes'}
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
					className={LINK}
				>
					{backup ? 'Use your authenticator app' : 'Use a backup code instead'}
				</button>
			</p>
		</>
	);
}
