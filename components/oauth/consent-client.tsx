'use client';

/* eslint-disable @next/next/no-img-element -- store logos and profile photos come from many hosts */

import { csrfFetch } from '@/lib/csrf-client';
import { getAppEnv } from '@/lib/products';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';

/**
 * "ChatGPT wants to connect to your LYDYA store": the page an AI app sends
 * the person to (isce-store-api docs/specs/lydya-mcp.md, sections 6.1 and
 * 6.3). They pick the store and what the app may do, then confirm it's them
 * with their password or an email code. Nothing here prints to the console.
 */

interface SessionUser {
	email: string;
	firstName?: string;
	lastName?: string;
	displayPicture?: string | null;
}

interface ConnectRequest {
	id: string;
	label: string;
	app: { name: string; kind: string };
	returnsTo: string;
	loopback: boolean;
	scopes: string[];
	/** One entry per product the app asks for. Older isce-auth answers leave it out: that means LYDYA only. */
	products?: RequestProduct[];
}

interface RequestProduct {
	product: string;
	label: string;
	target: string | null;
	required: string;
	scopes: string[];
}

interface Store {
	id: string;
	name: string;
	slug: string;
	logoUrl: string | null;
	role: 'OWNER' | 'STAFF';
}

interface Permission {
	scope: string;
	title: string;
	note: (company: string) => string;
	warn?: boolean;
	on: boolean;
	required?: boolean;
}

/** Spec section 6.3: the first is required; only products and orders start on. */
const PERMISSIONS: Permission[] = [
	{
		scope: 'lydya.read',
		title: 'See your store, products, orders and sales',
		note: () => 'Always on: nothing works without it',
		on: true,
		required: true,
	},
	{
		scope: 'lydya.products',
		title: 'Manage products, stock, photos and sections',
		note: () => 'New products start hidden',
		on: true,
	},
	{
		scope: 'lydya.orders',
		title: 'Handle orders: accept, ship, hand over',
		note: () => 'Marking delivered asks for your code',
		on: true,
	},
	{
		scope: 'lydya.orders.money',
		title: "Cancel orders and handle buyers' problems",
		note: () => 'Cancelling needs your approval on LYDYA',
		warn: true,
		on: false,
	},
	{
		scope: 'lydya.messages',
		title: "Read and reply to buyers' messages",
		note: () => 'Links only to isce.app pages',
		on: false,
	},
	{
		scope: 'lydya.buyers.contact',
		title: "See buyers' phone numbers and addresses",
		note: (company) => `Shares your buyers' details with ${company}`,
		warn: true,
		on: false,
	},
	{
		scope: 'lydya.settings',
		title: 'Change store settings, pay links and staff',
		note: () => 'Staff changes need your approval on LYDYA',
		on: false,
	},
	{
		scope: 'offline_access',
		title: 'Stay connected',
		note: () => 'Ends after 30 days unused, 90 days at most',
		on: true,
	},
];

/** What each non-LYDYA scope means, in plain words. GADA and LYNCON add theirs as they ship. */
const EXTRA_PERMISSIONS: Record<string, { title: string; note: string }> = {
	'gada.read': { title: 'See your GADA events and sales', note: 'Look only. Nothing is changed.' },
	'lyncon.read': {
		title: 'See your LYNCON cards, phone numbers, links, videos, files, forms and statistics',
		note: 'Look only. Nothing is changed. Works on all your profiles.',
	},
	'lyncon.content': {
		title: 'Add, edit, hide and reorder links, socials, videos and card details, and add or hide phone numbers',
		note: 'Changing your main phone number needs your approval on LYNCON. Never edits or deletes a number. Never your card address, wallets, plan or paired cards.',
	},
	'lyncon.contacts': {
		title: 'See people who left their details, and form answers',
		note: 'Their names, emails and phone numbers. They did not agree to an AI reading them, so leave it off unless you need it.',
	},
};

const SWITCH_CLASS =
	"appearance-none flex-none w-11 h-[26px] m-0 rounded-full bg-[#3A3A40] relative cursor-pointer transition-colors checked:bg-[#3DDC97] disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3DDC97] after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:size-5 after:rounded-full after:bg-[#F4F4F5] after:transition-[left] checked:after:left-[21px]";

const AUTH_API = process.env.NEXT_PUBLIC_AUTH_API_URL;

const LYDYA_WEB = {
	local: 'http://localhost:7867',
	test: 'https://test-lydya.isce.app',
	production: 'https://lydya.isce.app',
}[getAppEnv()];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who receives buyers' details if that box is ticked. */
function companyFor(label: string): string {
	if (label === 'ChatGPT') return 'OpenAI';
	if (label === 'Claude') return 'Anthropic';
	return "the app's maker";
}

function initials(text: string): string {
	const words = text.trim().split(/\s+/).filter(Boolean);
	return (words.length > 1 ? words[0][0] + words[1][0] : text.slice(0, 2)).toUpperCase();
}

/** The message in an error answer, from isce-auth, LYDYA or our own routes. */
async function messageFrom(res: Response, fallback: string): Promise<string> {
	try {
		const body = await res.json();
		const text = body?.error_description ?? body?.message;
		if (typeof text === 'string' && text.trim()) return text;
		if (Array.isArray(text) && typeof text[0] === 'string') return text[0];
	} catch {
		// Not JSON: use the fallback.
	}
	return fallback;
}

type Phase = 'loading' | 'problem' | 'ready' | 'confirm' | 'leaving';

export default function ConsentClient({ requestId }: { requestId: string }) {
	const [phase, setPhase] = useState<Phase>('loading');
	const [problem, setProblem] = useState('');
	const [user, setUser] = useState<SessionUser | null>(null);
	const [request, setRequest] = useState<ConnectRequest | null>(null);
	const [stores, setStores] = useState<Store[] | null>(null);
	const [storesError, setStoresError] = useState('');
	const [storeId, setStoreId] = useState('');
	const [chosen, setChosen] = useState<Record<string, boolean>>({});
	const [extraOn, setExtraOn] = useState<Record<string, boolean>>({});
	// The permissions of the other products: only the required one starts on.
	const [extraScopeOn, setExtraScopeOn] = useState<Record<string, boolean>>({});
	// LYDYA is a switch like the other products (docs/specs/isce-mcp-no-store.md).
	const [lydyaOn, setLydyaOn] = useState(true);
	// With no store yet: let the assistant help plan one (it cannot open one).
	const [planOn, setPlanOn] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const [password, setPassword] = useState('');
	const [useCode, setUseCode] = useState(false);
	const [code, setCode] = useState('');
	const [codeSentAt, setCodeSentAt] = useState<number | null>(null);
	const [now, setNow] = useState(() => Date.now());
	const secretRef = useRef<HTMLInputElement>(null);

	const consentPath = `/oauth/consent?request=${encodeURIComponent(requestId)}`;

	function goSignIn(anotherAccount = false) {
		const params = new URLSearchParams({ redirect_uri: consentPath });
		if (anotherAccount) params.set('prompt', 'login');
		window.location.replace(`/sign-in?${params.toString()}`);
	}

	useEffect(() => {
		if (!UUID.test(requestId)) {
			setProblem("This link isn't complete. Go back to the app and start connecting again.");
			setPhase('problem');
			return;
		}
		let cancelled = false;
		(async () => {
			const session = await fetch('/api/auth/session', { cache: 'no-store' });
			const sessionBody = session.ok ? await session.json() : null;
			if (!sessionBody?.authenticated || !sessionBody.user?.email) {
				goSignIn();
				return;
			}
			if (cancelled) return;
			setUser(sessionBody.user);

			const [requestRes, storesRes] = await Promise.all([
				fetch(`/api/oauth/requests/${requestId}`, { cache: 'no-store' }),
				fetch('/api/oauth/stores', { cache: 'no-store' }),
			]);
			if (requestRes.status === 401) {
				goSignIn();
				return;
			}
			if (!requestRes.ok) {
				const message = await messageFrom(requestRes, 'This request has expired. Go back to the app and start again.');
				if (!cancelled) {
					setProblem(message);
					setPhase('problem');
				}
				return;
			}
			const info: ConnectRequest = await requestRes.json();

			let list: Store[] = [];
			let listError = '';
			if (storesRes.ok) list = (await storesRes.json()).stores ?? [];
			else listError = await messageFrom(storesRes, "We couldn't load your stores. Refresh the page to try again.");

			if (cancelled) return;
			setRequest(info);
			setStores(list);
			setStoresError(listError);
			setStoreId(list.length === 1 ? list[0].id : '');
			// With other products in the request, planning help is opt-in; on its own it is the whole point.
			setPlanOn(!(info.products ?? []).some((p) => p.product !== 'LYDYA'));
			setChosen(
				Object.fromEntries(
					PERMISSIONS.filter((p) => info.scopes.includes(p.scope)).map((p) => [p.scope, p.on]),
				),
			);
			setExtraOn(
				Object.fromEntries(
					(info.products ?? []).filter((p) => p.product !== 'LYDYA').map((p) => [p.product, true]),
				),
			);
			setExtraScopeOn(
				Object.fromEntries(
					(info.products ?? [])
						.filter((p) => p.product !== 'LYDYA')
						.flatMap((p) => p.scopes.map((scope) => [scope, scope === p.required] as const)),
				),
			);
			setPhase('ready');
		})().catch(() => {
			if (cancelled) return;
			setProblem('Something went wrong. Refresh the page to try again.');
			setPhase('problem');
		});
		return () => {
			cancelled = true;
		};
	}, [requestId]);

	// The "send again" wait on the email code.
	useEffect(() => {
		if (!codeSentAt) return;
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [codeSentAt]);

	useEffect(() => {
		if (phase === 'confirm') secretRef.current?.focus();
	}, [phase, useCode]);

	// No `products` means an older isce-auth: LYDYA only, exactly as before.
	const hasLydya = !request?.products || request.products.some((p) => p.product === 'LYDYA');
	const extras = useMemo(() => (request?.products ?? []).filter((p) => p.product !== 'LYDYA'), [request]);
	const multi = extras.length > 0;
	const anyExtraOn = extras.some((p) => extraOn[p.product]);
	const store = stores?.find((s) => s.id === storeId) ?? null;
	const noStore = hasLydya && !storesError && stores?.length === 0;
	// Planning help is offered only if isce-auth knows it; an older one keeps the old "create a store first" page.
	const canPlan = noStore && !!request?.scopes.includes('lydya.guide');
	const needsStore = noStore && !canPlan;
	// The store permissions are shown only while LYDYA is on and there is a store to work in.
	const lydyaActive = hasLydya && !noStore && (!multi || lydyaOn);
	const planActive = canPlan && planOn;
	const shown = useMemo(
		() =>
			request && hasLydya
				? PERMISSIONS.filter(
						(p) => request.scopes.includes(p.scope) && (lydyaActive || p.scope === 'offline_access'),
					)
				: [],
		[request, hasLydya, lydyaActive],
	);
	const canAllow = (lydyaActive && !!storeId) || planActive || anyExtraOn;
	const label = request?.label ?? 'This app';
	// "An app on your computer" starts a sentence; inside one it reads "the app".
	const inSentence = request?.loopback ? 'the app' : label;
	const company = companyFor(label);
	const waitSeconds = codeSentAt ? Math.max(0, 60 - Math.floor((now - codeSentAt) / 1000)) : 0;

	/** Refreshes the sign-in cookie if it has run out, so the answer isn't refused for that. */
	async function stillSignedIn(): Promise<boolean> {
		const session = await fetch('/api/auth/session', { cache: 'no-store' }).catch(() => null);
		if (session?.ok) return true;
		goSignIn();
		return false;
	}

	async function answer(approve: boolean) {
		if (!request || busy) return;
		setBusy(true);
		setError('');
		try {
			if (!(await stillSignedIn())) return;
			const payload: Record<string, unknown> = { approve };
			if (approve) {
				const lydyaScopes = Object.entries(chosen)
					.filter(([, on]) => on)
					.map(([scope]) => scope);
				if (!multi && !noStore) {
					// Only LYDYA, with a store: the same body as before.
					payload.storeId = storeId;
					payload.scopes = lydyaScopes;
				} else {
					const products: { product: string; scopes: string[]; targetId?: string }[] = [];
					if (lydyaActive) {
						products.push({
							product: 'LYDYA',
							scopes: lydyaScopes.filter((scope) => scope !== 'offline_access'),
							targetId: storeId,
						});
					} else if (planActive) {
						// No store: planning help only. It reaches no store and cannot open one.
						products.push({ product: 'LYDYA', scopes: ['lydya.guide'] });
					}
					for (const item of extras) {
						if (extraOn[item.product]) {
							products.push({
								product: item.product,
								scopes: item.scopes.filter((scope) => scope === item.required || extraScopeOn[scope]),
							});
						}
					}
					payload.products = products;
					payload.scopes = lydyaScopes.includes('offline_access') ? ['offline_access'] : [];
				}
				if (useCode) payload.code = code.trim();
				else payload.password = password;
			}
			const res = await csrfFetch(`/api/oauth/requests/${request.id}/decision`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload),
			});
			if (!res.ok) {
				const message = await messageFrom(
					res,
					approve ? "That didn't work. Try again." : 'You can close this page.',
				);
				if (approve) setError(message);
				else {
					setProblem(message);
					setPhase('problem');
				}
				return;
			}
			const { redirectTo } = await res.json();
			setPassword('');
			setCode('');
			setPhase('leaving');
			window.location.assign(redirectTo);
		} catch {
			setError('Something went wrong. Check your connection and try again.');
		} finally {
			setBusy(false);
		}
	}

	async function sendCode() {
		if (!user || busy || waitSeconds > 0) return;
		setBusy(true);
		setError('');
		try {
			const res = await fetch(`${AUTH_API}/auth/request-email-otp`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email: user.email }),
			});
			if (res.status === 429) {
				setError('Too many codes asked for. Wait a few minutes, or use your password.');
				return;
			}
			if (!res.ok) {
				setError(await messageFrom(res, "We couldn't send a code. Try again, or use your password."));
				return;
			}
			setUseCode(true);
			setCodeSentAt(Date.now());
			setNow(Date.now());
		} catch {
			setError("We couldn't send a code. Check your connection and try again.");
		} finally {
			setBusy(false);
		}
	}

	function onConfirm(event: FormEvent) {
		event.preventDefault();
		if (useCode ? code.trim().length < 4 : !password) {
			setError(useCode ? 'Enter the code from your email.' : 'Enter your password.');
			return;
		}
		void answer(true);
	}

	const name = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email : '';

	return (
		<div className='min-h-dvh bg-[#0B0B0C] text-[#F4F4F5] flex flex-col'>
			<header className='flex items-center justify-between gap-4 px-5 py-5 md:px-8 md:py-6'>
				<span className='flex items-center gap-2.5'>
					<img src='/assets/isce_white_full_logo.png' alt='ISCE' className='h-[22px] w-auto block' />
					<span className='text-sm text-[#A1A1AA] pl-2.5 border-l border-[#2A2A2E]'>Account</span>
				</span>
				{user && (
					<span className='inline-flex min-w-0 items-center gap-2 text-[13px] text-[#A1A1AA]'>
						{user.displayPicture ? (
							<img
								src={user.displayPicture}
								alt=''
								className='size-7 flex-none rounded-full object-cover bg-[#1C1C1F]'
							/>
						) : (
							<span className='size-7 flex-none rounded-full bg-[#2F2A1A] text-[#E9C85B] text-[11px] font-semibold inline-flex items-center justify-center'>
								{initials(name)}
							</span>
						)}
						<span className='truncate max-w-[45vw]'>{user.email}</span>
					</span>
				)}
			</header>

			<main className='flex-1 flex justify-center items-start px-4 pt-2 pb-12 md:px-6 md:pt-6'>
				{phase === 'loading' && (
					<Card>
						<p className='text-[15px] text-[#A1A1AA]' role='status'>
							Getting things ready…
						</p>
					</Card>
				)}

				{phase === 'problem' && (
					<Card>
						<div className='flex flex-col gap-3 max-w-md'>
							<h1 className='m-0 font-[family-name:var(--font-jost)] font-normal text-[28px] leading-tight'>
								This can&apos;t go ahead
							</h1>
							<p className='m-0 text-[15px] leading-relaxed text-[#A1A1AA]'>{problem}</p>
							<p className='m-0 text-[13px] text-[#8E8E96]'>You can close this page.</p>
						</div>
					</Card>
				)}

				{phase === 'leaving' && (
					<Card>
						<p className='text-[15px] text-[#A1A1AA]' role='status'>
							Taking you back to {inSentence}…
						</p>
					</Card>
				)}

				{(phase === 'ready' || phase === 'confirm') && request && (
					<div className='w-full max-w-[940px] box-border bg-[#131315] border border-[#2A2A2E] rounded-[22px] p-5 md:p-8 flex flex-wrap gap-7 md:gap-9'>
						<section className='flex-[1_1_320px] min-w-0 flex flex-col gap-5 break-words'>
							<div className='flex items-center gap-3.5' aria-hidden='true'>
								<img src='/assets/lydya-icon.png' alt='' className='size-12 flex-none rounded-2xl' />
								<svg width='40' height='14' viewBox='0 0 40 14' fill='none' stroke='#8E8E96' strokeWidth='1.6'>
									<path d='M1 4h36' />
									<path d='m33 0 4 4-4 4' />
									<path d='M39 10H3' />
									<path d='m7 14-4-4 4-4' />
								</svg>
								<span className='size-12 rounded-2xl bg-[#F4F4F5] text-[#0B0B0C] flex items-center justify-center'>
									<svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8'>
										<path d='M4 5h16v11H9l-5 4V5Z' />
										<path d='M8 10h8' />
										<path d='M8 13h5' />
									</svg>
								</span>
							</div>

							<div className='flex flex-col gap-2.5'>
								<h1 className='m-0 font-[family-name:var(--font-jost)] font-normal text-[22px] md:text-[26px] leading-[1.25] text-balance'>
									{multi ? `${label} wants to connect to your ISCE account` : `${label} wants to connect to your LYDYA store`}
								</h1>
								<p className='m-0 text-sm leading-[1.55] text-[#A1A1AA]'>
									{multi
										? `It will act for you${user?.firstName ? `, ${user.firstName},` : ''} only in the products you leave switched on, and only in the ways you allow.`
										: `It will act for you${user?.firstName ? `, ${user.firstName},` : ''} only in the store you pick, and only in the ways you switch on.`}
								</p>
								{request.loopback && (
									<p className='m-0 text-[13px] leading-[1.55] text-[#E9C85B]'>
										This is an app running on this computer
										{request.app.name ? ` (it calls itself “${request.app.name}”)` : ''}, such as Claude Code.
										Only allow it if you started it yourself just now.
									</p>
								)}
							</div>

							{hasLydya && (
								<StorePicker
									canPlan={canPlan}
									stores={stores ?? []}
									error={storesError}
									storeId={storeId}
									onPick={setStoreId}
									disabled={phase === 'confirm'}
									label={inSentence}
									onSwitchAccount={() => goSignIn(true)}
								/>
							)}

							<div className='p-[18px] rounded-[14px] bg-[#0E1A14] border border-[#1E3A2C] flex flex-col gap-2.5'>
								<span className='flex items-center gap-2 text-sm font-semibold text-[#BFF2D9]'>
									<svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden='true'>
										<path d='M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z' />
									</svg>
									{label} can never
								</span>
								<ul className='m-0 pl-[18px] text-[13px] leading-[1.7] text-[#C9E9D9] list-disc'>
									<li>take money out of Fiscus or see bank details</li>
									<li>see your ID or KYC documents</li>
									<li>close your store or change who owns it</li>
									<li>change your password or sign-in</li>
								</ul>
							</div>

							<p className='m-0 text-[13px] leading-[1.55] text-[#A1A1AA]'>
								After you allow, you&apos;ll go back to{' '}
								<strong className='text-[#F4F4F5] font-semibold'>
									{request.loopback ? 'the app on this computer' : request.returnsTo}
								</strong>
								. Didn&apos;t start this yourself? Press Cancel.
							</p>
							<p className='m-0 text-[13px] text-[#8E8E96]'>
								Not {name}?{' '}
								<button
									type='button'
									onClick={() => goSignIn(true)}
									className='underline underline-offset-2 text-[#F4F4F5] hover:text-white bg-transparent border-0 p-0 cursor-pointer'
								>
									Use another account
								</button>
							</p>
						</section>

						<section className='flex-[1.25_1_400px] min-w-0 flex flex-col gap-1.5'>
							{phase === 'ready' ? (
								<>
									{hasLydya && multi && !noStore && (
										<label className='flex items-center gap-3.5 pb-3 cursor-pointer'>
											<span className='flex-1 min-w-0 text-sm font-semibold'>Use LYDYA for you</span>
											<input
												type='checkbox'
												role='switch'
												aria-label='Connect LYDYA'
												checked={lydyaOn}
												onChange={(event) => setLydyaOn(event.target.checked)}
												className={SWITCH_CLASS}
											/>
										</label>
									)}
									{canPlan && (
										<div className='flex flex-col mb-1'>
											<label className='flex items-center gap-3.5 py-2.5 cursor-pointer'>
												<span className='flex-1 min-w-0 flex flex-col gap-0.5'>
													<span className='text-sm font-semibold'>Help me plan a LYDYA store</span>
													<span className='text-xs text-[#8E8E96]'>
														You have no store yet. {inSentence} can suggest names, categories and a first product list.
														It cannot open a store or see anything of yours on LYDYA.
													</span>
												</span>
												<input
													type='checkbox'
													role='switch'
													aria-label='Help me plan a store'
													checked={planOn}
													onChange={(event) => setPlanOn(event.target.checked)}
													className={SWITCH_CLASS}
												/>
											</label>
										</div>
									)}
									{lydyaActive && <h2 className='m-0 mb-1 text-sm font-semibold'>{label} will be able to</h2>}
									{shown.map((permission, index) => (
										<label
											key={permission.scope}
											className={`flex items-center gap-3.5 py-2.5 ${index < shown.length - 1 ? 'border-b border-[#222226]' : ''} ${permission.required ? '' : 'cursor-pointer'}`}
										>
											<span className='flex-1 min-w-0 flex flex-col gap-0.5'>
												<span className='text-sm font-medium'>{permission.title}</span>
												<span className={`text-xs ${permission.warn ? 'text-[#E9C85B]' : 'text-[#8E8E96]'}`}>
													{permission.note(company)}
												</span>
											</span>
											<input
												type='checkbox'
												role='switch'
												checked={permission.required ? true : !!chosen[permission.scope]}
												disabled={permission.required}
												onChange={(event) =>
													setChosen((current) => ({ ...current, [permission.scope]: event.target.checked }))
												}
												className="appearance-none flex-none w-11 h-[26px] m-0 rounded-full bg-[#3A3A40] relative cursor-pointer transition-colors checked:bg-[#3DDC97] disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3DDC97] after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:size-5 after:rounded-full after:bg-[#F4F4F5] after:transition-[left] checked:after:left-[21px]"
											/>
										</label>
									))}

									{extras.map((item) => (
										<div key={item.product} className='flex flex-col mt-2 border-t border-[#222226]'>
											<label className='flex items-center gap-3.5 py-3 cursor-pointer'>
												<span className='flex-1 min-w-0 text-sm font-semibold'>Also connect {item.label}</span>
												<input
													type='checkbox'
													role='switch'
													aria-label={`Connect ${item.label}`}
													checked={!!extraOn[item.product]}
													onChange={(event) => setExtraOn((current) => ({ ...current, [item.product]: event.target.checked }))}
													className={SWITCH_CLASS}
												/>
											</label>
											{extraOn[item.product] &&
												item.scopes.map((scope) => {
													const locked = scope === item.required;
													return (
														<label
															key={scope}
															className={`flex items-center gap-3.5 py-2.5 ${locked ? '' : 'cursor-pointer'}`}
														>
															<span className='flex-1 min-w-0 flex flex-col gap-0.5'>
																<span className='text-sm font-medium'>
																	{EXTRA_PERMISSIONS[scope]?.title ?? `Use ${item.label} for you`}
																</span>
																{EXTRA_PERMISSIONS[scope]?.note && (
																	<span className='text-xs text-[#8E8E96]'>{EXTRA_PERMISSIONS[scope].note}</span>
																)}
															</span>
															<input
																type='checkbox'
																role='switch'
																checked={locked ? true : !!extraScopeOn[scope]}
																disabled={locked}
																onChange={(event) =>
																	setExtraScopeOn((current) => ({ ...current, [scope]: event.target.checked }))
																}
																className={SWITCH_CLASS}
															/>
														</label>
													);
												})}
										</div>
									))}

									{store?.role === 'STAFF' && (
										<p className='m-0 mt-2 text-[13px] leading-[1.55] text-[#A1A1AA]'>
											You work in this store, so {inSentence} can only do what the owner lets you do.
										</p>
									)}
									{error && <ErrorText>{error}</ErrorText>}

									<div className='flex gap-3 mt-[18px]'>
										<button
											type='button'
											disabled={busy}
											onClick={() => void answer(false)}
											className='flex-1 h-[50px] rounded-xl border border-[#3A3A40] bg-transparent text-[#F4F4F5] font-medium text-[15px] cursor-pointer disabled:opacity-60'
										>
											Cancel
										</button>
										{needsStore ? (
											<a
												href={`${LYDYA_WEB}/set-up`}
												className='flex-1 h-[50px] rounded-xl bg-[#F4F4F5] text-[#0B0B0C] font-semibold text-base inline-flex items-center justify-center'
											>
												Create a store
											</a>
										) : (
											<button
												type='button'
												disabled={busy || !canAllow}
												onClick={() => {
													setError('');
													setPhase('confirm');
												}}
												className='flex-1 h-[50px] rounded-xl bg-[#F4F4F5] text-[#0B0B0C] font-semibold text-base cursor-pointer border-0 disabled:opacity-50 disabled:cursor-not-allowed'
											>
												Allow
											</button>
										)}
									</div>
									<p className='m-0 mt-2.5 text-[13px] leading-[1.55] text-[#8E8E96]'>
										{multi
											? "We'll email you about this connection. Disconnect any time from the AI assistants page of each product."
											: "We'll email you about this connection. Disconnect any time in LYDYA › AI assistants."}
									</p>
								</>
							) : (
								<form onSubmit={onConfirm} className='flex flex-col gap-4'>
									<div className='flex flex-col gap-2'>
										<h2 className='m-0 font-[family-name:var(--font-jost)] font-normal text-2xl'>Confirm it&apos;s you</h2>
										<p className='m-0 text-[15px] leading-[1.55] text-[#A1A1AA]'>
											{useCode
												? `Enter the code we emailed to ${user?.email}.`
												: multi || !hasLydya || noStore
													? `Enter your ISCE password to let ${inSentence} into your account.`
													: `Enter your ISCE password to let ${inSentence} into ${store?.name ?? 'your store'}.`}
										</p>
									</div>

									{/* Lets password managers match the saved sign-in. */}
									<input type='email' name='username' autoComplete='username' value={user?.email ?? ''} readOnly hidden />

									{useCode ? (
										<label className='flex flex-col gap-2'>
											<span className='text-[13px] font-medium text-[#A1A1AA]'>Code</span>
											<input
												ref={secretRef}
												type='text'
												inputMode='numeric'
												autoComplete='one-time-code'
												maxLength={10}
												value={code}
												onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
												className='h-[52px] px-4 rounded-xl border border-[#3A3A40] bg-[#0B0B0C] text-[#F4F4F5] text-xl tracking-[0.4em] outline-none focus:border-[#F4F4F5]'
											/>
										</label>
									) : (
										<label className='flex flex-col gap-2'>
											<span className='text-[13px] font-medium text-[#A1A1AA]'>Password</span>
											<input
												ref={secretRef}
												type='password'
												name='password'
												autoComplete='current-password'
												value={password}
												onChange={(event) => setPassword(event.target.value)}
												className='h-[52px] px-4 rounded-xl border border-[#3A3A40] bg-[#0B0B0C] text-[#F4F4F5] text-base outline-none focus:border-[#F4F4F5]'
											/>
										</label>
									)}

									<div className='flex flex-wrap gap-x-4 gap-y-1 text-[13px]'>
										{useCode ? (
											<>
												<button
													type='button'
													onClick={() => void sendCode()}
													disabled={busy || waitSeconds > 0}
													className='bg-transparent border-0 p-0 underline underline-offset-2 text-[#F4F4F5] cursor-pointer disabled:text-[#8E8E96] disabled:no-underline disabled:cursor-default'
												>
													{waitSeconds > 0 ? `Send again in ${waitSeconds}s` : 'Send the code again'}
												</button>
												<button
													type='button'
													onClick={() => {
														setUseCode(false);
														setError('');
													}}
													className='bg-transparent border-0 p-0 underline underline-offset-2 text-[#F4F4F5] cursor-pointer'
												>
													Use my password instead
												</button>
											</>
										) : (
											<button
												type='button'
												onClick={() => void sendCode()}
												disabled={busy}
												className='bg-transparent border-0 p-0 underline underline-offset-2 text-[#F4F4F5] cursor-pointer disabled:opacity-60'
											>
												Email me a code instead
											</button>
										)}
									</div>

									{error && <ErrorText>{error}</ErrorText>}

									<div className='flex gap-3 mt-2'>
										<button
											type='button'
											disabled={busy}
											onClick={() => {
												setError('');
												setPhase('ready');
											}}
											className='flex-1 h-[50px] rounded-xl border border-[#3A3A40] bg-transparent text-[#F4F4F5] font-medium text-[15px] cursor-pointer disabled:opacity-60'
										>
											Back
										</button>
										<button
											type='submit'
											disabled={busy}
											className='flex-1 h-[50px] rounded-xl bg-[#F4F4F5] text-[#0B0B0C] font-semibold text-base cursor-pointer border-0 disabled:opacity-60'
										>
											{busy ? 'Checking…' : request.loopback ? 'Allow' : `Allow ${label}`}
										</button>
									</div>
								</form>
							)}
						</section>
					</div>
				)}
			</main>
		</div>
	);
}

function Card({ children }: { children: React.ReactNode }) {
	return (
		<div className='w-full max-w-[560px] box-border bg-[#131315] border border-[#2A2A2E] rounded-[22px] p-8 md:p-10'>
			{children}
		</div>
	);
}

function ErrorText({ children }: { children: React.ReactNode }) {
	return (
		<p className='m-0 mt-1 text-[13px] leading-[1.55] text-[#FF8A8A]' role='alert'>
			{children}
		</p>
	);
}

function StorePicker({
	stores,
	error,
	storeId,
	onPick,
	disabled,
	label,
	onSwitchAccount,
	canPlan,
}: {
	canPlan: boolean;
	stores: Store[];
	error: string;
	storeId: string;
	onPick: (id: string) => void;
	disabled: boolean;
	label: string;
	onSwitchAccount: () => void;
}) {
	if (error) {
		return (
			<div className='flex flex-col gap-2'>
				<span className='text-[13px] font-medium text-[#A1A1AA]'>Store</span>
				<ErrorText>{error}</ErrorText>
			</div>
		);
	}
	if (stores.length === 0) {
		return (
			<div className='flex flex-col gap-2'>
				<span className='text-[13px] font-medium text-[#A1A1AA]'>Store</span>
				<div className='p-4 rounded-xl border border-[#5C4D14] bg-[#1C1808] flex flex-col gap-1.5'>
					<p className='m-0 text-[15px] font-semibold'>{canPlan ? 'No LYDYA store yet' : 'Create a store first'}</p>
					<p className='m-0 text-[13px] leading-[1.55] text-[#A1A1AA]'>
						{canPlan ? (
							<>
								You can still connect. Open your store on LYDYA when you are ready, then connect {label} again to
								let it work in the store.{' '}
								<a href={`${LYDYA_WEB}/set-up`} className='underline underline-offset-2 text-[#F4F4F5]'>
									Open a store
								</a>
								.
							</>
						) : (
							<>This account doesn&apos;t have a LYDYA store. Create one, then connect {label} again.</>
						)}{' '}
						Is your store on another account?{' '}
						<button
							type='button'
							onClick={onSwitchAccount}
							className='underline underline-offset-2 text-[#F4F4F5] bg-transparent border-0 p-0 cursor-pointer'
						>
							Sign in with that one
						</button>
					</p>
				</div>
			</div>
		);
	}
	// min-w-0: a fieldset is otherwise as wide as its longest line, and spills out of the column.
	return (
		<fieldset className='m-0 p-0 min-w-0 border-0 flex flex-col gap-2' disabled={disabled}>
			<legend className='mb-2 text-[13px] font-medium text-[#A1A1AA]'>
				{stores.length > 1 ? 'Pick the store' : 'Store'}
			</legend>
			{stores.map((store) => {
				const picked = store.id === storeId;
				return (
					<label
						key={store.id}
						className={`min-h-14 flex items-center gap-3 px-3.5 py-2 rounded-xl border bg-[#0B0B0C] cursor-pointer ${picked ? 'border-[#F4F4F5]' : 'border-[#3A3A40]'} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#3DDC97]`}
					>
						<input
							type='radio'
							name='store'
							value={store.id}
							checked={picked}
							onChange={() => onPick(store.id)}
							className='sr-only'
						/>
						{store.logoUrl ? (
							<img src={store.logoUrl} alt='' className='size-8 flex-none rounded-[9px] object-cover bg-[#1C1C1F]' />
						) : (
							<span className='size-8 flex-none rounded-[9px] bg-[#C9A227] text-[#0B0B0C] font-bold text-[13px] inline-flex items-center justify-center'>
								{initials(store.name)}
							</span>
						)}
						<span className='flex-1 min-w-0 flex flex-col'>
							<span className='text-sm font-semibold truncate'>{store.name}</span>
							<span className='text-xs text-[#A1A1AA] truncate' title={store.slug}>
								{store.role === 'STAFF' ? 'You work here' : `${new URL(LYDYA_WEB).host}/store/${store.slug}`}
							</span>
						</span>
						{stores.length > 1 && (
							<span
								className={`size-5 flex-none rounded-full border-2 ${picked ? 'border-[#3DDC97] bg-[#3DDC97] shadow-[inset_0_0_0_3px_#0B0B0C]' : 'border-[#3A3A40]'}`}
								aria-hidden='true'
							/>
						)}
					</label>
				);
			})}
		</fieldset>
	);
}
