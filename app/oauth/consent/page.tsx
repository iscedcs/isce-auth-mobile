import ConsentClient from '@/components/oauth/consent-client';
import type { Metadata } from 'next';

export const metadata: Metadata = {
	title: 'Connect an app to LYDYA',
	robots: { index: false, follow: false },
};

/** Where Claude or ChatGPT sends the person to allow a connection (isce-store-api docs/specs/lydya-mcp.md). */
export default async function OAuthConsentPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const params = await searchParams;
	const requestId = typeof params.request === 'string' ? params.request : '';
	return <ConsentClient requestId={requestId} />;
}
