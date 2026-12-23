import SignUpDesktop from "@/components/auth/desktop/signUpDesktop";
import SignUpMobile from "@/components/auth/mobile/signUpMobile";
import { showsNewSignUp } from "@/components/sign-in-new/design-switch";
import NewSignUp from "@/components/sign-in-new/new-sign-up";
import Responsive from "@/components/shared/responsive";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Sign Up",
  description: "Create a new ISCE account to access all services and products",
  openGraph: {
    title: "Sign Up | ISCE Auth",
    description:
      "Create a new ISCE account to access all services and products",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  if (showsNewSignUp(params.design)) {
    const text = (key: string) =>
      typeof params[key] === "string" ? (params[key] as string) : "";
    return (
      <NewSignUp
        callbackUrl={
          text("callbackUrl") || text("redirect") || text("redirect_uri") || text("url") || null
        }
        urlEmail={text("email")}
        urlReferral={text("ref") || text("referralCode") || text("referralUsername")}
      />
    );
  }

  return (
    <Responsive
      desktop={<SignUpDesktop searchParams={Promise.resolve(params)} />}
      mobile={
        <Suspense fallback={null}>
          <SignUpMobile searchParams={Promise.resolve(params)} />
        </Suspense>
      }
    />
  );
}
