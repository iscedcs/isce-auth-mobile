# Sign-up, new look

Requested by the owner on 11 Dec 2026. Follows docs/specs/sign-in-redesign.md.
**The default** since 13 Dec. Way back: `?design=old` for one visit, `SIGN_UP_DESIGN=old` for everyone.

## One flow for phone and computer
1. Email. An existing account goes to sign-in with the email filled in.
2. Emailed code.
3. Myself or My business.
4. First name, last name, phone, referral code.
5. Home address, date of birth.
6. Business only: name, email, address, position, ID type, ID number.
7. Password.

## Server calls
The ones today's **phone** screens use, unchanged: `/api/request-verification-code`,
`/api/verify-code`, `/auth/check-phone`, `/api/sign-up?userType=USER`,
`/api/sign-up/business`, then `/auth/signin`.

## What differs from today
- Computer sign-up today calls isce-auth directly, lets address and date of birth be left
  empty (storing `N/A` and `1990-01-01`), and checks the code last. The new screens require
  both, as phones do, and use this site's routes.
- The date of birth is sent as `YYYY-MM-DD`. Today's phone screen sends a local midnight,
  which in Nigeria reaches the server as the day before.
- One draft (`signup_draft`, a new key in lib/signup-draft.ts) once the email is verified.
  Password and ID number are never kept.
- `components/shared/location-auto-complete.tsx` accepts an `id` and `className`.
