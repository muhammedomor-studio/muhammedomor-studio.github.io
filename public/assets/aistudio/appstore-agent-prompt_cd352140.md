# Task: Fix and harden App Store (MiniAppStoreBD)

You built this project. Act as a senior engineer and fix the issues below at their root cause, to production quality.

## Rules
- Keep the current design, UI and all working features (EN/বাংলা, dark/light mode, PWA, consoles, OG previews). The only allowed visible changes are the ones this task requires.
- Recent commits say "Sync appstore from portfolio". Find the true source repo first and fix it there, so the sync does not overwrite your work.
- Verify each finding in the code before changing it. These come from a partial static review; nothing was tested on the live site, and Firestore rules and Worker code were not available.
- Never run destructive tests on production data. Use the Firebase Emulator or a test project.

## P0: Security
1. **App takeover.** `scripts/auto-approve-sync.mjs` publishes a submission without checking that `sub.ownerId` matches the existing app's `ownerId`. Enforce ownership in the script, the admin approval path and Firestore rules.
2. **Client-controlled review.** `status`, keyword flagging and `publishAfterMs` are set in the browser. Enforce them in rules and re-check on the server.
3. **Release tampering.** `releaseId` and `releaseTag` come from the submitter and are later used to publish or delete GitHub Releases. Verify on the server that the release belongs to that package and owner.
4. **Possible stored XSS.** `console.js` puts `m.dataUrl` into `src` without escaping. Escape it, and allow only base64 JPEG data URLs in rules.
5. **Rules audit.** Add `firestore.rules` to the repo with tests for apps, submissions, developers (including `verified`, `banned`, `developerId`), reviews, download events and assets.
6. **"Verified" claim.** Only keyword checks were found. Keep auto-approve off until there is real APK verification (server-computed SHA-256, package name and signature match, malware scan), or remove the claim. New updates must be signed with the same key.

## P1: Featured apps
- Automatically show the **3 most recently published apps**, newest first. The oldest drops off.
- Use a server-set `publishedAt` written on first publication, and backfill existing apps. An update to an old app does not move it to the top.
- Include `publishedAt` in both static export scripts.
- Remove manual Featured controls (`featuredPkg`, the `featured` checkbox). Leave Editor's Pick as it is, and keep the trending sort sensible.

## P1: Large APK downloads (200 MB, 500 MB and larger)
- Audit the Worker's download and chunked upload code.
- `app.js` loads the whole APK into RAM unless the size text reads as more than 60 MB. Empty or GB sizes slip through. Send large or unknown-size files to the browser's download manager.
- Serve downloads with `Accept-Ranges`, correct `206`/`Content-Range`, accurate `Content-Length`, a stable `ETag` and `Content-Disposition`. Stream; never buffer the whole file. Split parts must behave as one file under Range requests.
- Interrupted downloads must resume, and incomplete files must never be reported or counted as complete.
- Do not restart from zero silently when a download fails midway.
- Optimise speed through hosting, caching and streaming. Do not add in-page parallel downloading that holds the file in memory. Browser downloads show progress in the system notification.
- Direct upload currently stops at 200 MB. Support 500 MB+ with resumable multipart upload, or document the external-link route.

## P1: Developer account control (admin panel)
- Add a switch, usable at any time, that opens or blocks **new** developer account registration. Existing developers keep working. Show a short EN/বাংলা message when it is closed.
- Enforce the block in Firestore rules, not only in the UI.
- Let the admin create a developer account while registration is closed or open. Since sign-in is Google only, the admin enters the Google email and `developerId`; the account is linked when that verified email first signs in. No passwords.
- Keep `developerId` unique, and let only the admin create these invitations.
- Sync public profile data of new accounts to the repo (`data/developers.json`) through GitHub Actions. The repo is public: never write email, WhatsApp number or other private data there, and never put a GitHub token in browser code. Make both export scripts produce the same format.
- Test: with registration closed, a direct Firestore write cannot create an account, while an invited email can.

## P2: Other fixes
- `scripts/sync-live-seo.mjs` reads `sizeLabel` and `apkUrl`, but apps store `size` and `downloadUrl`; `iconUrl` and other fields are also dropped. Align both export scripts to one schema.
- Find out why `data/apps.json` is empty and whether the sync workflow is running.
- Make sure app names appear in the prerendered home page for SEO.
- Make README match reality (Worker usage, review delay).
- Make Terms, Privacy, contact and "report app" easy to find.

## Acceptance tests
- A second account cannot update, replace or delete another developer's app or release, including by writing to Firestore directly.
- Publishing 4 apps in turn shows the newest 3 in order.
- 200 MB and 500 MB+ downloads finish on Android Chrome over mobile data, resume after the network is switched off and on, and match the original SHA-256.
- Existing features still work.

## Deliverable
First reply with your findings and plan. Then fix P0, P1 and P2 in that order, in small commits. Finish with what changed, what was tested with results, what could not be tested, and any manual steps (rules or Worker deployment, secrets, data backfill).
