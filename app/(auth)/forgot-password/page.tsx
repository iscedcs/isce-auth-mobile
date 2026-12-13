import ForgotPasswordOld from '@/components/auth/forgotPasswordOld';
import { showsNewDesign } from '@/components/sign-in-new/design-switch';
import NewForgotPassword from '@/components/sign-in-new/new-forgot-password';

export default async function ForgotPasswordPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const params = await searchParams;

	if (!showsNewDesign(params.design)) return <ForgotPasswordOld />;

	const callbackUrl =
		(params.callbackUrl as string) ??
		(params.redirect as string) ??
		(params.redirect_uri as string) ??
		null;

	return (
		<NewForgotPassword
			callbackUrl={callbackUrl}
			urlEmail={typeof params.email === 'string' ? params.email : ''}
		/>
	);
}
