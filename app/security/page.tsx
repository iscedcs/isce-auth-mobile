import type { Metadata } from 'next';
import SecurityPage from '@/components/security/security-page';

export const metadata: Metadata = {
	title: 'Security | ISCE',
	robots: { index: false, follow: false },
};

export default function Page() {
	return <SecurityPage />;
}
