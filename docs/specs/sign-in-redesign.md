# New sign-in screens

Status: steps 1 to 3 merged (#51) and tried by the owner on 2026-12-11; made the default the same day.

The new dark sign-in design (chosen 10 Dec, to match the permission screen already live),
built **beside** today's screens. They were off until the owner tried them; now they are the default.

## What people will see

One thing at a time, on computer and phone.

| Step | Shows | Can do |
|---|---|---|
| 1. Email | "Sign in", plus "Continue to LYDYA" (or GADA, Fiscus, LYNCON) when they came from a product | Continue · Email me a sign-in code · Create an account |
| 2. Password | Their email, photo or initial, "Welcome back, Bisi" | Sign in · Forgot password · Email me a code instead · Not you? |
| 3. Code | "Check your email", six digits, a countdown before resend | Sign in · Resend · Use your password instead |

Real ISCE and product logos. An email with no account goes to sign-up with the email filled
in, as phones do today. Wrong password, wrong or expired code, too many tries and "no
connection" each get a plain message under the field.

## How it is switched

Merging to `main` puts code on auth.isce.app at once.

| Address or setting | Shows |
|---|---|
| `/sign-in` | New screens (the default) |
| `/sign-in?design=old` | Today's screens, for one visit |
| Vercel variable `SIGN_IN_DESIGN=old` | Today's screens for everyone (the way back) |
| `/sign-in?design=new` | New screens, even when the variable says old |

To undo: set `SIGN_IN_DESIGN=old` on Vercel and redeploy. No data to roll back.

## What does not change

- Today's sign-in components are not edited. `app/(auth)/sign-in/page.tsx` only chooses
  which set to show.
- After signing in: the same `/api/auth/set-token` call with CSRF, the same
  `lib/safe-redirect.ts` allowlist, the same destination rules (back to the product, business
  users to the business app, everyone else to the dashboard).
- `redirect`, `redirect_uri`, `callbackUrl`, `email` and `prompt` work as they do now, so
  every product and the AI permission screen keep working.
- Sign-up and forgot-password pages. They keep today's look until they are designed.
- isce-auth (the server). No change.

## Changes to behaviour or data (STRICT areas)

1. **Sign-in by email code is new on this website.** It uses two routes isce-auth already
   offers to the public (`request-email-otp`, `signin-with-code`; see isce-auth
   `docs/specs/signin-with-code.md`). Codes last 10 minutes and stop after 5 wrong tries.
   The website only offers it for an email that already has an account, so it never creates
   one this way.
2. **The browser remembers the last person who signed in** (email, first name, photo
   address) so step 2 can greet them. Nothing secret, kept only on that device, removed by
   "Not you?". We do not look up a name or photo from an email before sign-in, because that
   would let anyone find out who an email belongs to.
3. If the "does this email have an account" check fails, the new screen says so and stays.
   Today it sends the person to sign-up.

## In the design, not in this version

| Left out | Why |
|---|---|
| Choose an account | The site holds one signed-in account today; holding several needs its own security work |
| Sign in with an ISCE tag, "Forgot your email?" | Need server work |
| Language picker | There is only English |
| "Security" link in the footer | No such page yet. Help, Privacy and Terms go to isce.app |
| "Sign in with ISCE" button for other websites | A later project |

## Code

- `components/sign-in-new/`: the three steps and their frame.
- `lib/finish-sign-in.ts`: save the session and decide where to go (same rules as today).
- `lib/remembered-account.ts`: item 2 above.
- No console output.

## Checks before it goes live

1. Type check, lint, build.
2. A local run against a stand-in server (the local `.env` points at live), covering each
   step and each error, with computer and phone screenshots for the owner.
3. After merging, the owner tries `/sign-in?design=new&prompt=login` on auth.isce.app with a password and
   with a code, once from LYDYA. Done 2026-12-11: all worked.
4. Only then does the default change (done the same day).
