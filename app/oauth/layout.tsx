import { Jost } from 'next/font/google';

// Headings on the AI-app pages use Jost, which matches the ISCE wordmark.
const jost = Jost({
	variable: '--font-jost',
	subsets: ['latin'],
	weight: ['300', '400', '500'],
});

export default function OAuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return <div className={jost.variable}>{children}</div>;
}
