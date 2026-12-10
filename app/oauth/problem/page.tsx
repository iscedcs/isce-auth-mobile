/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';

export const metadata: Metadata = {
	title: "This app can't connect",
	robots: { index: false, follow: false },
};

// Our own words only: the app's error text never reaches this page.
const REASONS: Record<string, string> = {
	invalid_client: "This app isn't one that can connect to ISCE. For now only Claude and ChatGPT can.",
	invalid_request: "The app asked in a way we can't accept. Go back to the app and try connecting again.",
};

export default async function OAuthProblemPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { reason } = await searchParams;
	const message = REASONS[typeof reason === 'string' ? reason : ''] ?? REASONS.invalid_request;
	return (
		<div className='min-h-dvh bg-[#0B0B0C] text-[#F4F4F5] flex flex-col'>
			<header className='px-5 py-5 md:px-8 md:py-6'>
				<img src='/assets/isce_white_full_logo.png' alt='ISCE' className='h-[22px] w-auto block' />
			</header>
			<main className='flex-1 flex justify-center items-start px-4 pt-2 pb-12 md:pt-6'>
				<div className='w-full max-w-[560px] box-border bg-[#131315] border border-[#2A2A2E] rounded-[22px] p-8 md:p-10 flex flex-col gap-3'>
					<h1 className='m-0 font-[family-name:var(--font-jost)] font-normal text-[28px] leading-tight'>
						This app can&apos;t connect
					</h1>
					<p className='m-0 text-[15px] leading-relaxed text-[#A1A1AA]'>{message}</p>
					<p className='m-0 text-[13px] text-[#8E8E96]'>You can close this page.</p>
				</div>
			</main>
		</div>
	);
}
