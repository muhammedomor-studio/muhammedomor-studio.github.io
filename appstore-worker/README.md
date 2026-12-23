# App Store Worker & Telegram Developer Bot (Private Repo)

This repository is automatically synced from the main portfolio's `appstore-worker/` folder via GitHub Actions. Do not edit files here manually — edit them in the portfolio and push to `main`.

## One-Time Setup Checklist

1. **Connect to Cloudflare Workers Builds**
   - Open Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository** → select **`muhammedomor-studio/appstore-worker`**.
   - Every push to `main` auto-deploys this Worker with zero manual copying.

2. **Add Encrypted Secrets in Cloudflare Worker Settings**
   - `FIREBASE_SERVICE_ACCOUNT_JSON` — JSON key from Firebase Console (`miniappstorebd`) → Project Settings → Service accounts → Generate new private key.
   - `FIREBASE_WEB_API_KEY` — Your Web API Key from `miniappstorebd` `firebaseConfig`.
   - `GITHUB_PAT` — Classic PAT with `repo` scope (for uploading/deleting APK releases in `muhammedomor-studio/appstore`).
   - `TELEGRAM_BOT_TOKEN` — Token from `@BotFather`.
   - `TELEGRAM_WEBHOOK_SECRET` — Any random 24+ character secret string.
   - `ADMIN_TELEGRAM_ID` — Your numeric Telegram user ID (get from `@userinfobot`).
   - *(Optional)* `TELEGRAM_CHANNEL_ID` — e.g. `@MiniAppStoreBD` to auto-post newly approved apps.

3. **Register Telegram Webhook (once)**
   Open in browser:
   ```
   https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://<YOUR-WORKER-URL>/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>
   ```

4. **Link Worker in Admin Console**
   - Open `https://omor.is-a.dev/appstore/console/#settings`
   - Set **Worker Base URL** (`https://<YOUR-WORKER-URL>`), **Telegram Bot Username**, and **Auto-Broadcast** toggle.
   - Save Settings Live.

5. **Paste `firestore.rules` in `miniappstorebd` Firebase Console**
   - Firebase Console → `miniappstorebd` → Firestore Database → Rules → paste the workspace `firestore.rules` → Publish.
   - Also enable **Google Sign-In** in Authentication and add `omor.is-a.dev` to Authorized domains.
