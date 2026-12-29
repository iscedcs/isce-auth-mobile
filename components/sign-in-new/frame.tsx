/* eslint-disable @next/next/no-img-element -- small local logos, and profile photos from many hosts */

import { Inter, Jost } from 'next/font/google';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { MARKS } from './products';

const inter = Inter({ subsets: ['latin'] });
// Headings use Jost, which matches the ISCE wordmark.
const jost = Jost({ variable: '--font-jost', subsets: ['latin'], weight: ['400'] });

const SITE = 'https://isce.app';

/** The page around every step: the two rails of the ISCE mark, header, card and footer. */
export function Frame({
	children,
	showProducts = false,
	wide = false,
	action,
}: {
	children: React.ReactNode;
	showProducts?: boolean;
	/** A full page of its own (the dashboard) instead of one card in the middle. */
	wide?: boolean;
	/** Sits beside Help in the header. */
	action?: React.ReactNode;
}) {
	// Wide pages line the header and footer up with their content, clear of the rails.
	const edge = wide ? 'mx-auto w-full max-w-[1080px] sm:px-12' : 'sm:px-8';
	return (
		// Fixed to the window and scrolling on its own, so the padded, fixed-height
		// box today's sign-in folder puts around its pages can't squeeze it.
		<div data-new-screen className='fixed inset-0 z-10 overflow-y-auto overflow-x-hidden bg-[#0B0B0C]'>
		<div
			className={`${inter.className} ${jost.variable} relative flex min-h-full flex-col overflow-hidden text-[#F4F4F5]`}
		>
			<Rails wide={wide} />

			<header className={`relative flex items-center justify-between py-6 pl-10 pr-6 ${edge}`}>
				<div className='flex items-center gap-2.5'>
					<img src='/assets/sign-in/isce.png' alt='ISCE' className='block h-5 w-auto sm:h-[22px]' />
					<span className='hidden border-l border-[#2A2A2E] pl-2.5 text-sm text-[#A1A1AA] sm:block'>
						Account
					</span>
				</div>
				<div className='flex items-center gap-5'>
					<a href={`${SITE}/support`} className='py-2 text-sm text-[#A1A1AA] hover:text-white'>
						Help
					</a>
					{action}
				</div>
			</header>

			{wide ? (
				<main className='relative mx-auto w-full max-w-[1080px] flex-1 pb-10 pl-10 pr-6 pt-4 sm:px-12 sm:pt-12'>
					{children}
				</main>
			) : (
				<main className='relative flex flex-1 flex-col pb-6 pl-10 pr-6 sm:items-center sm:justify-center sm:gap-7 sm:px-6 sm:pb-12'>
					<div className='flex w-full flex-col gap-5 pt-6 sm:max-w-[440px] sm:gap-6 sm:rounded-[20px] sm:border sm:border-[#2A2A2E] sm:bg-[#131315] sm:p-10'>
						{children}
					</div>

					{showProducts && (
						<ul className='hidden flex-wrap justify-center gap-2.5 sm:flex'>
							{Object.values(MARKS).map((mark) => (
								<li
									key={mark.name}
									className='inline-flex items-center gap-2 rounded-full border border-[#222226] py-[5px] pl-1.5 pr-3 text-[13px] text-[#D4D4D8]'
								>
									<ProductIcon src={mark.icon} name={mark.name} className='size-[22px]' />
									{mark.name}
								</li>
							))}
						</ul>
					)}

					<p className='mt-auto flex items-center justify-center gap-2 pt-8 text-[13px] text-[#8E8E96] sm:mt-0 sm:pt-0'>
						<Lock className='size-3.5' aria-hidden='true' />
						<span>
							Only enter your password on{' '}
							<strong className='font-semibold text-[#D4D4D8]'>auth.isce.app</strong>
						</span>
					</p>
				</main>
			)}

			<footer className={`relative hidden flex-wrap justify-between gap-x-6 gap-y-3 py-5 text-[13px] text-[#8E8E96] sm:flex ${edge}`}>
				<span>© {new Date().getFullYear()} ISCE Digital Concept Ltd</span>
				<nav className='flex gap-5 text-[#A1A1AA]'>
					<a href={`${SITE}/privacy`} className='hover:text-white'>
						Privacy
					</a>
					<a href={`${SITE}/terms`} className='hover:text-white'>
						Terms
					</a>
				</nav>
			</footer>
		</div>
		</div>
	);
}

/** The "||" of the ISCE mark, run the height of the page. */
function Rails({ wide }: { wide: boolean }) {
	const rail = 'absolute inset-y-0 w-[3px] bg-[#18181B] sm:w-1';
	const accent = 'absolute h-[72px] w-[3px] bg-[#3DDC97] sm:h-24 sm:w-1';
	// Left of the card, or of the whole page when it is wide.
	const first = wide ? 'left-3 lg:left-[calc(50%-540px)]' : 'left-3 sm:left-[calc(50%-272px)]';
	const second = wide
		? 'left-[21px] lg:left-[calc(50%-528px)]'
		: 'left-[21px] sm:left-[calc(50%-260px)]';
	return (
		<div aria-hidden='true' className='pointer-events-none'>
			<div className={`${rail} ${first}`} />
			<div className={`${rail} ${second}`} />
			<div className={`${accent} ${first} top-[120px] sm:top-[262px]`} />
			<div
				className={`${accent} ${second} top-[142px] sm:top-[290px]`}
			/>
		</div>
	);
}

/** LYNCON's mark has no background of its own, so it sits on a black tile. */
export function ProductIcon({
	src,
	name,
	className,
}: {
	src: string;
	name: string;
	className: string;
}) {
	if (name === MARKS.lyncon.name) {
		return (
			<span
				className={`${className} inline-flex flex-none items-center justify-center rounded-[6px] border border-[#2A2A2E] bg-black`}
			>
				<img src={src} alt='' className='size-[64%]' />
			</span>
		);
	}
	return <img src={src} alt='' className={`${className} flex-none rounded-[6px]`} />;
}

/** Their photo, or the first letter of their name or email when there is none. */
export function Avatar({
	picture,
	label,
	className,
}: {
	picture: string | null | undefined;
	label: string;
	className: string;
}) {
	const [broken, setBroken] = useState(false);
	return (
		<span
			aria-hidden='true'
			className={`${className} flex flex-none items-center justify-center overflow-hidden rounded-full bg-[#2F2A1A] font-semibold text-[#E9C85B]`}
		>
			{picture && !broken ? (
				<img
					src={picture}
					alt=''
					referrerPolicy='no-referrer'
					onError={() => setBroken(true)}
					className='size-full object-cover'
				/>
			) : (
				label.trim().charAt(0).toUpperCase()
			)}
		</span>
	);
}

export function Heading({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<div className='flex flex-col gap-2'>
			<h1 className='font-[family-name:var(--font-jost)] text-[32px] leading-tight sm:text-4xl'>
				{title}
			</h1>
			<p className='break-words text-[15px] leading-normal text-[#A1A1AA]'>{children}</p>
		</div>
	);
}

const BUTTON =
	'flex h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-[#3DDC97] disabled:cursor-default disabled:opacity-60 sm:h-[50px]';

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
	return (
		<button
			type='submit'
			{...props}
			className={`${BUTTON} bg-[#F4F4F5] text-base font-semibold text-[#0B0B0C] enabled:hover:bg-white`}
		/>
	);
}

export function OutlineButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
	return (
		<button
			type='button'
			{...props}
			className={`${BUTTON} border border-[#3A3A40] font-medium text-[#F4F4F5] enabled:hover:bg-[#1C1C1F]`}
		/>
	);
}

export function Or() {
	return (
		<div className='flex items-center gap-3 text-[13px] text-[#8E8E96]'>
			<span className='h-px flex-1 bg-[#2A2A2E]' />
			or
			<span className='h-px flex-1 bg-[#2A2A2E]' />
		</div>
	);
}

export function ErrorLine({ id, message }: { id: string; message: string }) {
	if (!message) return null;
	return (
		<p id={id} role='alert' className='text-sm leading-snug text-[#FF8A80]'>
			{message}
		</p>
	);
}

export const INPUT =
	'h-[52px] w-full rounded-[12px] border border-[#3A3A40] bg-[#131315] px-4 text-base text-[#F4F4F5] outline-none placeholder:text-[#8E8E96] focus:border-[#3DDC97] focus:ring-[3px] focus:ring-[#3DDC97]/20 aria-invalid:border-[#FF8A80] sm:h-[50px] sm:bg-[#0B0B0C]';
