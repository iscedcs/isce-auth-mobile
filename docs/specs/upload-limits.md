# Upload limits on the account site (step 1)

Status: **approved by the owner** (29 Dec 2026).

## The problem
`POST /api/upload` on auth.isce.app puts a file in ISCE's public picture storage (`isce-image`).
Its sign-in check is commented out. The CSRF check does not help: any caller can make up a
matching pair. The route does not check the file type and has no size limit of its own. So anyone can
fill our storage, or host any file on our storage address.

It cannot be used to read or delete files. Since 29 Dec its storage key reaches only `isce-image`.

## Who uses it
| Caller | Sends | Needs sign-in there? |
|---|---|---|
| Fiscus app (profile photo, business logo) | Picture shrunk to 512 px | Sends no proof to this route |
| Fiscus website, `/api/profile-photo` | JPG, PNG or WebP, from its own server | Checks for its own sign-in cookie, passes none on |

No page on the account site calls it, and no other caller was found in the ISCE repos on this
machine. Apps outside those repos were not checked.

The four files in storage today with the Fiscus names are all under 31 KB. The 377 files stored under
this naming style include no web pages or programs, judging by file name. Other ISCE apps may name
files the same way, so this does not prove which app each came from.

## What changes
1. **Real pictures only.** JPEG, PNG, WebP or GIF, decided from the file's first bytes. The name
   and type the caller claims are ignored. Everything else is refused with 415, including SVG,
   HTML, PDF and video.
2. **Size limit: 4 MB.** Larger files get 413. Vercel already refuses requests over about 4.5 MB
   on live, so this mainly makes the limit ours, and the same on test.
3. **Names we choose.** `<time>-<random>.<type>` replaces the sender's file name, which can
   contain personal details. The stored content type comes from the check in point 1.
4. **Upload limit: 30 in 10 minutes per internet address**, set as a Vercel Firewall rule for
   `POST /api/upload` on this project. Over the limit gets 429.

Unchanged: the address, the CSRF check, the success answer `{ success, url }`, and files already stored.
Neither Fiscus client needs an update.

## Why these limits
- 10 minutes is the longest window Vercel's Pro plan allows, so "per hour" is not available.
- Many phones on one mobile network can share an address, and everyone using the Fiscus website
  shares its server's addresses. 30 is far above today's use, but it must be raised if Fiscus grows.
- Vercel charges for this feature by use. Check the price shown before turning it on.

## What this does not fix
Someone can still upload real pictures without signing in, up to the limit, and can get round the
limit by using many addresses. Vercel also counts each region separately. Step 2 closes this:
both Fiscus clients send proof of sign-in, then the site requires it.

## Security note (STRICT area: `app/api/**`)
This makes the route stricter. No check is relaxed, and no new data is collected or logged.

## Build
- `lib/image-type.ts`: the first-bytes check, following connect-nest `src/uploads/file-type.util.ts`.
- `app/api/upload/route.ts`: points 1 to 3. Errors are logged without file names.
- No new packages, settings or database changes.

## Tests
- Unit: each allowed type passes. HTML, SVG, PDF, video, an empty file and a renamed file are
  refused. A file just over 4 MB is refused. The sender's file name never appears in the link.
- On test: upload the way each Fiscus client does, open the picture signed out, then delete it.
- On live: the same check once, deleting only the file it made.

## Rollout
1. Merge to `main` and check on test.
2. Put **only this change** on `release`. The new dashboard and 2FA stay on test.
3. Add the firewall rule in watch-only mode, so it blocks nobody. The test server is not on Vercel,
   so this rule can only be tried on live.
4. After a few days, look at what it would have blocked, then turn on blocking.

**Way back:** return to the previous Vercel deployment, or switch the firewall rule off.
