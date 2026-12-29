'use client';

import GoogleAddressField from '@/components/shared/location-auto-complete';
import { PhoneInput } from '@/components/shared/phone-input';
import { getRedirect } from '@/lib/auth-flow';
import { destinationAfterSignIn, saveSession } from '@/lib/finish-sign-in';
import { rememberAccount } from '@/lib/remembered-account';
import { getSafeRedirect } from '@/lib/safe-redirect';
import { clearAllSignupDrafts, DRAFT_KEYS, loadDraft, saveDraft } from '@/lib/signup-draft';
import { signUpForBusinessSchema, signUpForIndividualSchema } from '@/schemas/mobile/sign-up';
import { isValidPhoneNumber } from 'libphonenumber-js';
import { ArrowLeft, Building2, Check, Mail, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
	checkSignUpCode,
	createAccount,
	hasAccount,
	phoneTaken,
	sendSignUpCode,
	SignInError,
	signInWithPassword,
} from './api';
import {
	CodeBoxes,
	CodeWarning,
	EmailPill,
	meetsRules,
	PasswordInput,
	PasswordRules,
	ResendLine,
	StepIcon,
} from './fields';
import { ErrorLine, Frame, Heading, INPUT, PrimaryButton, ProductIcon } from './frame';
import { productFor } from './products';

/**
 * The new sign-up screens (docs/specs/sign-up-redesign.md): one flow for phone
 * and computer. Nothing here prints to the console.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_TYPES = ['CAC', 'TIN', 'NIN', 'BVN'];

type Step = 'email' | 'code' | 'type' | 'about' | 'address' | 'business' | 'password' | 'done';

type Busy = '' | 'working' | 'sending';

interface Values {
	email: string;
	accountType: 'USER' | 'BUSINESS_USER';
	firstName: string;
	lastName: string;
	phone: string;
	referral: string;
	address: string;
	dob: string;
	businessName: string;
	businessEmail: string;
	businessAddress: string;
	position: string;
	identificationType: string;
	// Never written to the draft (lib/signup-draft.ts drops this key).
	idNumber: string;
}

const EMPTY: Values = {
	email: '',
	accountType: 'USER',
	firstName: '',
	lastName: '',
	phone: '',
	referral: '',
	address: '',
	dob: '',
	businessName: '',
	businessEmail: '',
	businessAddress: '',
	position: '',
	identificationType: '',
	idNumber: '',
};

type Errors = Partial<Record<keyof Values | 'form' | 'code' | 'confirm' | 'password', string>>;

/** The first thing wrong with each field, in the words today's forms use. */
function problems(
	shape: Record<string, { safeParse: (v: unknown) => any }>,
	entries: Record<string, unknown>,
): Errors {
	const found: Record<string, string> = {};
	for (const [field, value] of Object.entries(entries)) {
		const result = shape[field].safeParse(value);
		if (!result.success) found[field] = result.error.issues[0].message;
	}
	return found as Errors;
}

const BACK =
	'flex cursor-pointer items-center gap-2 text-sm text-[#A1A1AA] hover:text-white disabled:opacity-60';
const PHONE_BOX =
	'h-[52px] rounded-[12px] border border-[#3A3A40] bg-[#131315] px-2 focus-within:border-[#3DDC97] sm:h-[50px] sm:bg-[#0B0B0C]';

/** A labelled box with its error underneath. Pass children to use another control. */
function Field({
	id,
	label,
	error,
	children,
	...input
}: {
	id: string;
	label: string;
	error?: string;
	children?: React.ReactNode;
} & React.InputHTMLAttributes<HTMLInputElement>) {
	return (
		<div className='flex flex-col gap-2'>
			<label htmlFor={id} className='text-sm font-medium'>
				{label}
			</label>
			{children ?? (
				<input
					id={id}
					name={id}
					aria-invalid={!!error}
					aria-describedby={error ? `${id}-error` : undefined}
					{...input}
					className={`${INPUT} [color-scheme:dark] read-only:text-[#A1A1AA]`}
				/>
			)}
			<ErrorLine id={`${id}-error`} message={error ?? ''} />
		</div>
	);
}

export default function NewSignUp({
	callbackUrl,
	urlEmail,
	urlReferral,
}: {
	callbackUrl: string | null;
	urlEmail: string;
	urlReferral: string;
}) {
	const router = useRouter();
	const [step, setStep] = useState<Step>('email');
	const [values, setValues] = useState<Values>(() => ({
		...EMPTY,
		email: EMAIL.test(urlEmail.trim()) ? urlEmail.trim() : '',
		referral: urlReferral.trim(),
	}));
	const [verified, setVerified] = useState('');
	const [referralFixed, setReferralFixed] = useState(!!urlReferral.trim());
	const [code, setCode] = useState('');
	const [sent, setSent] = useState<{ email: string; at: number } | null>(null);
	const [password, setPassword] = useState('');
	const [again, setAgain] = useState('');
	const [busy, setBusy] = useState<Busy>('');
	const [errors, setErrors] = useState<Errors>({});
	const [restored, setRestored] = useState(false);
	const working = useRef(false);

	const product = useMemo(() => productFor(callbackUrl), [callbackUrl]);
	const business = values.accountType === 'BUSINESS_USER';

	// A reload part-way through keeps what was typed, except passwords and ID number.
	useEffect(() => {
		const draft = loadDraft<{ values: Values; verified: string }>(DRAFT_KEYS.redesign);
		const saved = draft?.values;
		const sameEmail =
			!urlEmail || saved?.values.email === urlEmail.trim().toLowerCase();
		if (saved?.verified && sameEmail) {
			setValues((now) => ({
				...now,
				...saved.values,
				referral: now.referral || saved.values.referral,
			}));
			setVerified(saved.verified);
			setStep('type');
		}
		const referral = urlReferral.trim() || sessionStorage.getItem('referral_code') || '';
		if (referral) {
			sessionStorage.setItem('referral_code', referral);
			setValues((now) => ({ ...now, referral }));
			setReferralFixed(true);
		}
		setRestored(true);
	}, [urlEmail, urlReferral]);

	useEffect(() => {
		if (!restored || !verified || step === 'done') return;
		saveDraft(DRAFT_KEYS.redesign, { values, verified }, 0);
	}, [restored, values, verified, step]);

	const set = (field: keyof Values) => (value: string) => {
		setValues((now) => ({ ...now, [field]: value }));
		setErrors((now) => ({ ...now, [field]: undefined, form: undefined }));
	};
	const typed = (field: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) =>
		set(field)(e.target.value);

	const go = (next: Step) => {
		setErrors({});
		setStep(next);
	};

	/** Stops at the step if something is wrong with it. */
	const passes = (found: Errors) => {
		setErrors(found);
		return Object.keys(found).length === 0;
	};

	/** One request at a time; what goes wrong is shown under `where`. */
	const run = async (what: Busy, where: keyof Errors, task: () => Promise<'leaving' | void>) => {
		if (working.current) return;
		working.current = true;
		setBusy(what);
		setErrors({});
		let leaving = false;
		try {
			leaving = (await task()) === 'leaving';
		} catch (e) {
			setErrors({
				[where]: e instanceof SignInError ? e.message : 'Something went wrong. Try again.',
			});
		}
		if (!leaving) {
			working.current = false;
			setBusy('');
		}
	};

	const withParams = (path: string, email?: string) => {
		const params = new URLSearchParams();
		if (callbackUrl) params.set('redirect', callbackUrl);
		params.set('prompt', 'login');
		if (email) params.set('email', email);
		return `${path}?${params.toString()}`;
	};

	const submit = (handler: () => void) => (e: FormEvent) => {
		e.preventDefault();
		handler();
	};

	const sendCode = async (to: string) => {
		await sendSignUpCode(to);
		setSent({ email: to, at: Date.now() });
		setCode('');
	};

	const onEmail = () =>
		run('working', 'email', async () => {
			const email = values.email.trim().toLowerCase();
			if (!EMAIL.test(email)) throw new SignInError('Enter your email address.');
			set('email')(email);
			if (verified === email) return go('type');
			if (await hasAccount(email)) {
				// No referral code here: referrals are only for new people.
				router.push(withParams('/sign-in', email));
				return 'leaving';
			}
			if (sent?.email !== email || Date.now() - sent.at > 60_000) await sendCode(email);
			go('code');
		});

	const onCode = (value: string) =>
		run('working', 'code', async () => {
			if (value.length < 6) throw new SignInError('Enter all 6 digits from your email.');
			try {
				await checkSignUpCode(values.email, value);
			} catch (e) {
				// Empty the boxes, so the next six digits are checked as they're typed.
				setCode('');
				throw e;
			}
			setVerified(values.email);
			go('type');
		});

	const onAbout = () => {
		const found = problems(signUpForIndividualSchema.shape, {
			firstName: values.firstName.trim(),
			lastName: values.lastName.trim(),
		});
		if (!isValidPhoneNumber(values.phone)) found.phone = 'Enter a valid phone number.';
		if (!passes(found)) return;
		run('working', 'phone', async () => {
			if (await phoneTaken(values.phone)) {
				throw new SignInError('That phone number already has an account.');
			}
			go('address');
		});
	};

	const onAddress = () => {
		const born = new Date(values.dob);
		const found = problems(signUpForIndividualSchema.shape, { address: values.address.trim() });
		if (!values.dob || Number.isNaN(born.getTime())) found.dob = 'Enter your date of birth.';
		else if (born > new Date()) found.dob = 'Date of birth cannot be in the future.';
		if (passes(found)) go(business ? 'business' : 'password');
	};

	const onBusiness = () => {
		const found = problems(signUpForBusinessSchema.shape, {
			businessName: values.businessName.trim(),
			businessEmail: values.businessEmail.trim(),
			businessAddress: values.businessAddress.trim(),
			identificationType: values.identificationType,
			idNumber: values.idNumber.trim(),
		});
		if (passes(found)) go('password');
	};

	const onCreate = () => {
		const found: Errors = {};
		if (!meetsRules(password)) found.password = 'Your password needs everything in the list.';
		else if (password !== again) found.confirm = "The two passwords don't match.";
		// A restored draft has no ID number: ask for it again.
		if (business && !values.idNumber.trim()) {
			setStep('business');
			return setErrors({ idNumber: 'Enter the ID number again.' });
		}
		if (!passes(found)) return;

		run('working', 'form', async () => {
			const person = {
				firstName: values.firstName.trim(),
				lastName: values.lastName.trim(),
				phone: values.phone,
				email: values.email,
				address: values.address.trim(),
				password,
				confirmpassword: password,
				referralCode: values.referral.trim() || null,
			};
			if (business) {
				const [year, month, day] = values.dob.split('-');
				await createAccount('/api/sign-up/business', {
					...person,
					businessName: values.businessName.trim(),
					businessEmail: values.businessEmail.trim(),
					businessAddress: values.businessAddress.trim(),
					identificationType: values.identificationType,
					idNumber: values.idNumber.trim(),
					position: values.position.trim() || null,
					displayPicture: null,
					dob: `${month}/${day}/${year}`,
				});
			} else {
				// The plain date, so the day can't slip across time zones.
				await createAccount('/api/sign-up?userType=USER', { ...person, dob: values.dob });
			}

			clearAllSignupDrafts();
			try {
				const signedIn = await signInWithPassword(values.email, password);
				// A new account has no second step.
				if ('challengeId' in signedIn) throw new Error();
				if (!(await saveSession(signedIn.accessToken, signedIn.refreshToken))) throw new Error();
			} catch {
				// The account exists; they just have to sign in themselves.
				setPassword('');
				setAgain('');
				go('done');
				return;
			}
			rememberAccount({ email: values.email, firstName: person.firstName, picture: null });
			const next = destinationAfterSignIn(
				getSafeRedirect(callbackUrl) || getRedirect(),
				values.accountType,
				window.location.origin,
			);
			window.location.href =
				next.url === '/dashboard' && values.referral
					? `/dashboard?referralCode=${encodeURIComponent(values.referral)}`
					: next.url;
			return 'leaving';
		});
	};

	const order: Step[] = business
		? ['email', 'code', 'type', 'about', 'address', 'business', 'password']
		: ['email', 'code', 'type', 'about', 'address', 'password'];

	const back = (to: Step) => (
		<div className='flex items-center justify-between'>
			<button type='button' onClick={() => go(to)} disabled={!!busy} className={BACK}>
				<ArrowLeft className='size-4' aria-hidden='true' />
				Back
			</button>
			<span className='text-[13px] text-[#8E8E96]'>
				Step {order.indexOf(step) + 1} of {order.length}
			</span>
		</div>
	);

	const next = (label: string) => (
		<PrimaryButton disabled={!!busy}>{busy ? 'One moment…' : label}</PrimaryButton>
	);

	return (
		<Frame showProducts={step === 'email'}>
			{step === 'email' && (
				<>
					<div className='flex flex-col gap-2.5'>
						{product && (
							<span className='inline-flex items-center gap-2 self-start rounded-full border border-[#2A2A2E] bg-[#1C1C1F] py-[5px] pl-1.5 pr-3 text-[13px] text-[#D4D4D8]'>
								<ProductIcon src={product.icon} name={product.name} className='size-5' />
								Continue to {product.name}
							</span>
						)}
						<Heading title='Create your account'>
							One ISCE account for LYNCON, GADA, Fiscus and LYDYA.
						</Heading>
					</div>
					<form noValidate onSubmit={submit(onEmail)} className='flex flex-col gap-5 sm:gap-6'>
						<Field
							id='email'
							label='Email'
							type='email'
							autoComplete='username'
							autoCapitalize='none'
							spellCheck={false}
							placeholder='you@example.com'
							value={values.email}
							onChange={typed('email')}
							error={errors.email}
						/>
						{next('Continue')}
					</form>
					<p className='text-center text-sm text-[#A1A1AA]'>
						Already have an account?{' '}
						<Link
							href={withParams('/sign-in')}
							className='font-semibold text-[#F4F4F5] underline underline-offset-2'
						>
							Sign in
						</Link>
					</p>
				</>
			)}

			{step === 'code' && sent && (
				<>
					{back('email')}
					<EmailPill email={values.email} onChange={() => go('email')} />
					<StepIcon>
						<Mail className='size-6' />
					</StepIcon>
					<Heading title='Check your email'>
						We sent a 6-digit code to{' '}
						<strong className='font-semibold text-[#F4F4F5]'>{values.email}</strong>.
					</Heading>
					<form
						noValidate
						onSubmit={submit(() => onCode(code))}
						className='flex flex-col gap-5 sm:gap-6'
					>
						<div className='flex flex-col gap-2.5'>
							<label htmlFor='code' className='text-sm font-medium'>
								Verification code
							</label>
							<CodeBoxes
								value={code}
								onChange={setCode}
								onComplete={onCode}
								error={errors.code ?? ''}
							/>
							<ErrorLine id='code-error' message={errors.code ?? ''} />
							<ResendLine
								key={sent.at}
								sentAt={sent.at}
								busy={busy}
								onResend={() => run('sending', 'code', () => sendCode(values.email))}
							/>
						</div>
						{next('Continue')}
					</form>
					<CodeWarning />
				</>
			)}

			{step === 'type' && (
				<>
					{back('email')}
					<Heading title='Who is this account for?'>
						You can use every ISCE product either way.
					</Heading>
					<div className='flex flex-col gap-3'>
						{(
							[
								['USER', 'Myself', 'A personal account.', User],
								[
									'BUSINESS_USER',
									'My business',
									'Asks for your business details and an ID.',
									Building2,
								],
							] as const
						).map(([value, title, about, Icon]) => (
							<button
								key={value}
								type='button'
								onClick={() => {
									set('accountType')(value);
									go('about');
								}}
								className='flex cursor-pointer items-center gap-4 rounded-[14px] border border-[#3A3A40] p-4 text-left outline-none hover:border-[#3DDC97] focus-visible:ring-2 focus-visible:ring-[#3DDC97]'
							>
								<StepIcon>
									<Icon className='size-6' />
								</StepIcon>
								<span className='flex flex-col gap-1'>
									<span className='text-base font-semibold'>{title}</span>
									<span className='text-sm text-[#A1A1AA]'>{about}</span>
								</span>
							</button>
						))}
					</div>
				</>
			)}

			{step === 'about' && (
				<>
					{back('type')}
					<Heading title='About you'>Use your name as it appears on your ID.</Heading>
					<form noValidate onSubmit={submit(onAbout)} className='flex flex-col gap-5'>
						<Field
							id='firstName'
							label='First name'
							autoComplete='given-name'
							autoFocus
							value={values.firstName}
							onChange={typed('firstName')}
							error={errors.firstName}
						/>
						<Field
							id='lastName'
							label='Last name'
							autoComplete='family-name'
							value={values.lastName}
							onChange={typed('lastName')}
							error={errors.lastName}
						/>
						<Field id='phone' label='Phone number' error={errors.phone}>
							<PhoneInput
								name='phone'
								value={values.phone}
								onChange={set('phone')}
								className={PHONE_BOX}
								inputClassName='text-base'
							/>
						</Field>
						<Field
							id='referral'
							label={referralFixed ? 'Referred by' : 'Referral code (optional)'}
							autoCapitalize='none'
							spellCheck={false}
							readOnly={referralFixed}
							value={values.referral}
							onChange={typed('referral')}
						/>
						{next('Continue')}
					</form>
				</>
			)}

			{step === 'address' && (
				<>
					{back('about')}
					<Heading title='Address and birthday'>Where you live, and when you were born.</Heading>
					<form noValidate onSubmit={submit(onAddress)} className='flex flex-col gap-5'>
						<Field id='address' label='Home address' error={errors.address}>
							<GoogleAddressField
								id='address'
								value={values.address}
								onChange={set('address')}
								// The shared input brings its own text size and focus ring.
								className={`${INPUT} md:text-base focus-visible:border-[#3DDC97] focus-visible:ring-[#3DDC97]/20`}
							/>
						</Field>
						<Field
							id='dob'
							label='Date of birth'
							type='date'
							autoComplete='bday'
							value={values.dob}
							onChange={typed('dob')}
							error={errors.dob}
						/>
						{next('Continue')}
					</form>
				</>
			)}

			{step === 'business' && (
				<>
					{back('address')}
					<Heading title='Your business'>
						Tell us about the business this account is for.
					</Heading>
					<form noValidate onSubmit={submit(onBusiness)} className='flex flex-col gap-5'>
						<Field
							id='businessName'
							label='Business name'
							autoComplete='organization'
							autoFocus
							value={values.businessName}
							onChange={typed('businessName')}
							error={errors.businessName}
						/>
						<Field
							id='businessEmail'
							label='Business email'
							type='email'
							autoCapitalize='none'
							value={values.businessEmail}
							onChange={typed('businessEmail')}
							error={errors.businessEmail}
						/>
						<Field
							id='businessAddress'
							label='Business address'
							value={values.businessAddress}
							onChange={typed('businessAddress')}
							error={errors.businessAddress}
						/>
						<Field
							id='position'
							label='Your position (optional)'
							placeholder='e.g. Managing Director'
							value={values.position}
							onChange={typed('position')}
						/>
						<Field id='identificationType' label='ID type' error={errors.identificationType}>
							<select
								id='identificationType'
								value={values.identificationType}
								onChange={(e) => set('identificationType')(e.target.value)}
								aria-invalid={!!errors.identificationType}
								className={`${INPUT} [color-scheme:dark]`}
							>
								<option value=''>Choose one</option>
								{ID_TYPES.map((type) => (
									<option key={type} value={type}>
										{type}
									</option>
								))}
							</select>
						</Field>
						<Field
							id='idNumber'
							label='ID number'
							autoComplete='off'
							value={values.idNumber}
							onChange={typed('idNumber')}
							error={errors.idNumber}
						/>
						{next('Continue')}
					</form>
				</>
			)}

			{step === 'password' && (
				<>
					{back(business ? 'business' : 'address')}
					<Heading title='Set a password'>
						For <strong className='font-semibold text-[#F4F4F5]'>{values.email}</strong>.
					</Heading>
					<form noValidate onSubmit={submit(onCreate)} className='flex flex-col gap-5'>
						<input
							type='email'
							name='email'
							autoComplete='username'
							value={values.email}
							readOnly
							hidden
						/>
						<div className='flex flex-col gap-2'>
							<label htmlFor='password' className='text-sm font-medium'>
								Password
							</label>
							<PasswordInput
								id='password'
								autoComplete='new-password'
								autoFocus
								value={password}
								onChange={(value) => {
									setPassword(value);
									setErrors({});
								}}
								invalid={!!errors.password}
								describedBy='password-rules'
							/>
							<PasswordRules id='password-rules' password={password} />
							<ErrorLine id='password-error' message={errors.password ?? ''} />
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
									setErrors({});
								}}
								invalid={!!errors.confirm}
							/>
							<ErrorLine id='confirm-error' message={errors.confirm ?? ''} />
						</div>
						<ErrorLine id='form-error' message={errors.form ?? ''} />
						<PrimaryButton disabled={!!busy}>
							{busy ? 'Creating your account…' : 'Create account'}
						</PrimaryButton>
					</form>
				</>
			)}

			{step === 'done' && (
				<>
					<StepIcon>
						<Check className='size-6' />
					</StepIcon>
					<Heading title='Account created'>Sign in to continue.</Heading>
					<Link
						href={withParams('/sign-in', values.email)}
						className='flex h-[52px] w-full items-center justify-center rounded-[12px] bg-[#F4F4F5] text-base font-semibold text-[#0B0B0C] sm:h-[50px]'
					>
						Sign in
					</Link>
				</>
			)}
		</Frame>
	);
}
