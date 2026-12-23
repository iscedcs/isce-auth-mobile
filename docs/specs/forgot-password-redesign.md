# Forgot password, new look

Approved by the owner on 11 Dec 2026. Follows docs/specs/sign-in-redesign.md.

## Screens (all at `/forgot-password`)
1. **Reset your password**: email, filled in from `?email=`; names the product they came from.
2. **Check your email**: six code boxes, resend after 60 seconds.
3. **Choose a new password**: new and confirm, with the rules ticked off as they're met.
4. **Password changed**: back to `/sign-in` with `redirect`, `email` and `prompt=login`.

## What stays the same
- The server calls: `POST /auth/send-reset-token` `{ email }` and
  `POST /auth/reset-password` `{ resetCode, newPassword, confirmPassword }`. No server change.
- The server checks the code only with the new password, so a wrong or expired code
  is reported at step 3 and sends the person back to step 2.

## What differs from today
- The new password must have 8 characters, a capital letter, a small letter and a number.
  Today's screen only checks the two entries match (the server asks for 8 characters).
- Nothing about the reset is kept in sessionStorage. A page reload starts again at step 1.

## Way back
Same switch as sign-in: `?design=old` for one visit, `SIGN_IN_DESIGN=old` for everyone.
Today's screens and their `/verify`, `/reset`, `/success` pages are unchanged.
