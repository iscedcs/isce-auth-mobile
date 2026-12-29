"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ChevronRight,
  KeyRound,
  Laptop,
  LogOut,
  Shield,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { PRODUCTS, type Product } from "@/lib/products";
import { getRedirect } from "@/lib/auth-flow";
import { getSafeRedirect } from "@/lib/safe-redirect";
import { csrfFetch } from "@/lib/csrf-client";
import { Avatar, Frame, ProductIcon } from "@/components/sign-in-new/frame";
import { MARKS, type ProductMark } from "@/components/sign-in-new/products";
import { DeleteAccountDialog } from "@/components/forms/delete-account-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** How each product in lib/products.ts looks here, by its id. */
const LOOKS: Record<string, { mark: ProductMark; about: string }> = {
  gada: { mark: MARKS.gada, about: "Events and tickets" },
  connect: { mark: MARKS.lyncon, about: "Your digital business card" },
  store: { mark: MARKS.lydya, about: "Shop, or open your own store" },
  wallet: { mark: MARKS.fiscus, about: "Send, receive and keep money" },
};

interface SessionUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayPicture?: string;
  userType?: string;
}

const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[#3DDC97]";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Single sign-on sessions: signing out ends every ISCE app on this browser,
  // so ask first (screen B). Off, the button works as it always did.
  const [sessionsOn, setSessionsOn] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [confirmLogout, setConfirmLogout] = useState(false);
  // Two-factor authentication: null until it is offered to this person.
  const [twoFactor, setTwoFactor] = useState<"On" | "Off" | null>(null);
  // The rows appear together, so nothing moves under a finger as they load.
  const [rowsReady, setRowsReady] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/auth/session");
        const data = res.ok ? await res.json() : null;
        if (!data?.authenticated) {
          router.replace("/sign-in");
          return;
        }
        setUser(data.user);
      } catch {
        router.replace("/sign-in");
        return;
      }
      // After the session, which may have renewed the tokens these two use.
      const sessions = fetch("/api/sessions")
        .then((r) => r.json())
        .then((d) => {
          setSessionsOn(d?.enabled === true);
          setSessionCount(d?.sessions?.length ?? 0);
        })
        .catch(() => {});
      const secondFactor = fetch("/api/two-factor")
        .then((r) => r.json())
        .then((d) => {
          if (d?.available === true) setTwoFactor(d.enabled ? "On" : "Off");
        })
        .catch(() => {});
      await Promise.all([sessions, secondFactor]);
      setRowsReady(true);
    }
    void load();
  }, [router]);

  const handleLaunch = (product: Product) => {
    if (!product.active || !user) return;

    const safe = getSafeRedirect(getRedirect()) || "/";

    // Use server-side launch to avoid exposing token to JS
    const launchUrl = `/api/auth/launch?url=${encodeURIComponent(product.url)}&redirect=${encodeURIComponent(safe)}`;
    window.location.href = launchUrl;
  };

  const handleLogout = async () => {
    setConfirmLogout(false);
    let apps: string[] = [];
    let chain = false;
    try {
      const res = await csrfFetch("/api/logout", { method: "POST" });
      if (!res.ok) throw new Error(`logout ${res.status}`);
      const body = await res.json().catch(() => null);
      apps = body?.apps ?? [];
      chain = body?.chain === true;
    } catch {
      // Stay put: going to sign-in while the cookies are still set looks signed out but isn't.
      window.alert("We couldn't sign you out. Please try again.");
      return;
    }
    // Each other app clears its own cookies on the way to the signed-out page.
    if (chain) {
      window.location.assign("/sso/chain");
      return;
    }
    router.replace(
      sessionsOn
        ? `/signed-out${apps.length ? `?apps=${encodeURIComponent(apps.join(","))}` : ""}`
        : "/sign-in?prompt=login",
    );
  };

  const fullName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();

  return (
    <Frame
      wide
      action={
        <button
          type="button"
          onClick={() => (sessionsOn ? setConfirmLogout(true) : handleLogout())}
          className={`${FOCUS} flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-[#3A3A40] px-3.5 text-sm font-medium hover:bg-[#1C1C1F]`}
        >
          <LogOut className="size-4" aria-hidden="true" />
          Sign out
        </button>
      }
    >
      {/* Who is signed in */}
      <div className="flex min-h-[60px] items-center gap-4 sm:min-h-[70px] sm:gap-5">
        {user ? (
          <>
            <Avatar
              picture={user.displayPicture}
              label={fullName || user.email || "I"}
              className="size-14 text-xl sm:size-16 sm:text-2xl"
            />
            <div className="min-w-0">
              <h1 className="font-[family-name:var(--font-jost)] text-2xl leading-tight break-words sm:text-4xl">
                {fullName || "Your account"}
              </h1>
              <p className="mt-0.5 truncate text-[15px] text-[#A1A1AA]">
                {user.email}
              </p>
            </div>
          </>
        ) : (
          <>
            <span className="size-14 flex-none animate-pulse rounded-full bg-[#1C1C1F] sm:size-16" />
            <span className="h-8 w-48 animate-pulse rounded-lg bg-[#1C1C1F]" />
            <span className="sr-only">Loading your account</span>
          </>
        )}
      </div>

      <div className="mt-9 grid gap-9 sm:mt-11 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <section aria-labelledby="apps">
          <h2 id="apps" className="mb-3.5 text-[15px] font-medium text-[#D4D4D8]">
            Your ISCE apps
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {PRODUCTS.map((product) => {
              const look = LOOKS[product.id];
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={!product.active}
                  onClick={() => handleLaunch(product)}
                  className={`${FOCUS} group flex cursor-pointer items-center gap-4 rounded-[18px] border border-[#2A2A2E] bg-[#131315] p-4 text-left transition-colors enabled:hover:border-[#4A4A52] enabled:hover:bg-[#19191C] disabled:cursor-default disabled:opacity-50 sm:min-h-[188px] sm:flex-col sm:items-stretch sm:p-6`}
                >
                  <span className="flex flex-none items-start justify-between">
                    {look && (
                      <ProductIcon
                        src={look.mark.icon}
                        name={look.mark.name}
                        className="size-12 !rounded-[12px] sm:size-14 sm:!rounded-[14px]"
                      />
                    )}
                    <ArrowUpRight
                      className="hidden size-5 text-[#6B6B73] transition-colors group-hover:text-white sm:block"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="min-w-0 flex-1 sm:flex sm:flex-col sm:justify-end">
                    <span className="block text-[17px] font-semibold sm:text-lg">
                      {product.name}
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-[#A1A1AA]">
                      {product.active ? look?.about : "Coming soon"}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-5 flex-none text-[#6B6B73] sm:hidden"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="account">
          <h2
            id="account"
            className="mb-3.5 text-[15px] font-medium text-[#D4D4D8]"
          >
            Account and security
          </h2>
          {rowsReady ? (
            <>
              <div className="divide-y divide-[#2A2A2E] overflow-hidden rounded-[18px] border border-[#2A2A2E] bg-[#131315]">
                {twoFactor && (
                  <Row
                    icon={ShieldCheck}
                    title="Two-factor authentication"
                    note={
                      twoFactor === "On"
                        ? "New devices need a code"
                        : "Add a second lock"
                    }
                    badge={twoFactor}
                    onClick={() => router.push("/security")}
                  />
                )}
                {sessionsOn && (
                  <Row
                    icon={Laptop}
                    title="Where you're signed in"
                    note={
                      sessionCount === 0
                        ? "Your browsers and phones"
                        : sessionCount === 1
                          ? "Only this device"
                          : `${sessionCount} devices`
                    }
                    onClick={() => router.push("/sessions")}
                  />
                )}
                <Row
                  icon={KeyRound}
                  title="Password"
                  note="Reset it with an emailed code"
                  onClick={() => router.push("/reset-password")}
                />
                {user?.userType === "SUPER_ADMIN" && (
                  <Row
                    icon={Shield}
                    title="Super admin panel"
                    note="Users, reports and settings"
                    onClick={() => router.push("/superadmin")}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteDialog(true)}
                className={`${FOCUS} mt-4 cursor-pointer rounded px-1 py-1.5 text-sm text-[#8E8E96] hover:text-[#FF8A80]`}
              >
                Delete my account
              </button>
            </>
          ) : (
            <div
              aria-hidden="true"
              className="h-[231px] animate-pulse rounded-[18px] border border-[#2A2A2E] bg-[#131315]"
            />
          )}
        </section>
      </div>

      <DeleteAccountDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
      />

      <Dialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <DialogContent className="rounded-[18px] border-[#2A2A2E] bg-[#131315] text-[#F4F4F5] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sign out of all ISCE apps?</DialogTitle>
            <DialogDescription className="text-[#A1A1AA]">
              You&apos;ll be signed out of LYNCON, GADA, Fiscus and LYDYA on
              this browser.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className={`${FOCUS} h-11 cursor-pointer rounded-[10px] border border-[#3A3A40] px-4 text-sm font-medium hover:bg-[#1C1C1F]`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className={`${FOCUS} h-11 cursor-pointer rounded-[10px] bg-[#F4F4F5] px-4 text-sm font-semibold text-[#0B0B0C] hover:bg-white`}
            >
              Sign out
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  );
}

function Row({
  icon: Icon,
  title,
  note,
  badge,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  note: string;
  badge?: "On" | "Off";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full cursor-pointer items-center gap-3.5 px-5 py-4 text-left outline-none transition-colors hover:bg-[#19191C] focus-visible:bg-[#19191C] focus-visible:ring-2 focus-visible:ring-[#3DDC97] focus-visible:ring-inset"
    >
      <Icon className="size-5 flex-none text-[#A1A1AA]" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        <span className="mt-0.5 block text-[13px] text-[#8E8E96]">{note}</span>
      </span>
      {badge && (
        <span
          className={`rounded-full px-2.5 py-0.5 text-[13px] font-medium ${
            badge === "On"
              ? "bg-[#3DDC97]/15 text-[#3DDC97]"
              : "bg-[#2A2A2E] text-[#D4D4D8]"
          }`}
        >
          {badge}
        </span>
      )}
      <ChevronRight
        className="size-4 flex-none text-[#6B6B73] group-hover:text-white"
        aria-hidden="true"
      />
    </button>
  );
}
