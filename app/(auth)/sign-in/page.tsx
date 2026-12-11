import SignInDesktop from "@/components/auth/desktop/signInDesktop";
import SignInMobile from "@/components/auth/signInMobile";
import NewSignIn from "@/components/sign-in-new/new-sign-in";
import Responsive from "@/components/shared/responsive";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to your ISCE account to access all services and products",
  openGraph: {
    title: "Sign In | ISCE Auth",
    description:
      "Sign in to your ISCE account to access all services and products",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const callbackUrl =
    (params.callbackUrl as string) ??
    (params.redirect as string) ??
    (params.redirect_uri as string) ??
    null;

  // The new screens are the default since the owner tried them on 11 Dec.
  // Today's stay as the way back: SIGN_IN_DESIGN=old for everyone, or
  // ?design=old for one visit (docs/specs/sign-in-redesign.md).
  const useNewDesign =
    params.design === "new" ||
    (params.design !== "old" && process.env.SIGN_IN_DESIGN !== "old");

  if (useNewDesign) {
    return (
      <NewSignIn
        callbackUrl={callbackUrl}
        urlEmail={typeof params.email === "string" ? params.email : ""}
        forceLogin={params.prompt === "login"}
      />
    );
  }

  return (
    <Responsive
      desktop={<SignInDesktop searchParams={Promise.resolve(params)} />}
      mobile={<SignInMobile callbackUrl={callbackUrl} />}
    />
  );
}
