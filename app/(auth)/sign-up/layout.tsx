import AuthHeader from '@/components/shared/authHeader';
import type { Metadata } from 'next';

export const metadata: Metadata = {
	title: 'Auth by ISCE',
	description: 'Centralized Authentication Service by ISCE',
};

export default function AuthLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<div className='group w-full'>
			{/* The new sign-up screens have their own header. */}
			<div className='group-has-[[data-new-screen]]:hidden'>
				<AuthHeader
					loading={false}
					message='Hang tight, while we take you through our account setup process, this
        will not take up much of your time.'
				/>
			</div>
			<div className='md:p-0 p-5 relative w-full h-[100svh] '>
				{children}
			</div>
		</div>
	);
}
