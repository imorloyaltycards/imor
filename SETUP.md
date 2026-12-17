# Setting up iMor's accounts and keys

Golden rule: **keys never go in chat, email or the code.** They go straight into Vercel's
"Environment Variables" screen (encrypted), or into a file in a folder on your laptop that
Claude reads directly. Both routes keep them out of the conversation.

## 1. GitHub (code storage): free
1. Sign in to github.com (imorcards@gmail.com account).
2. Link it to Claude: https://claude.ai/connect-github
3. Claude creates a private repo `imor` and pushes the code.

## 2. Supabase (database, London): free tier
1. Go to https://supabase.com → Start your project → sign in with GitHub.
2. New project: name `imor`, **Region: West EU (London) / eu-west-2**, generate a strong
   database password and save it in your password manager.
3. When it's ready: top bar **Connect** → **Connection string** → **Transaction pooler** (port 6543).
   Copy that URI and replace `[YOUR-PASSWORD]` with the password.
4. That full string is `DATABASE_URL`. Put it in Vercel (step 4), not in chat.
   The app creates its own tables on first start.

## 3. Google Wallet: issuer already approved
A. Issuer ID
1. https://pay.google.com/business/console → **Google Wallet API**.
2. Copy the **Issuer ID** (a long number). It isn't secret; it's fine to tell Claude.

B. Service account (the "key" that lets iMor create passes)
1. https://console.cloud.google.com → create/select a project called `imor`.
2. **APIs & Services → Library** → search **Google Wallet API** → **Enable**.
3. **IAM & Admin → Service Accounts → Create service account**, name `imor-wallet`, then **Done**
   (no roles needed).
4. Click the new account → **Keys → Add key → Create new key → JSON**. A `.json` file downloads.
   **This file is secret.**
5. Copy the service account's email (ends in `iam.gserviceaccount.com`).
6. Back in the Pay & Wallet console → **Users** (or Google Wallet API → Manage) → **Invite a user**
   → paste that email → access **Developer** → Invite.

C. Handing the key over safely
- Put the downloaded JSON file in a folder on your laptop (for example `Documents/imor-keys`)
  and tell Claude the folder. Claude reads it directly and loads it into Vercel; it never appears in chat.
- Or, put it in Vercel yourself as `GOOGLE_WALLET_SERVICE_ACCOUNT_B64` (base64 of the file;
  Claude can give you the one-line command).

## 4. Vercel (hosting): free Hobby tier to start
1. https://vercel.com → sign up **with GitHub**.
2. **Add New → Project** → import the `imor` repo.
3. **Settings → Functions → Region: London (lhr1)** so data stays in the UK.
4. **Settings → Environment Variables**: add the values from `.env.example`
   (`DATABASE_URL`, `SESSION_SECRET`, `APP_URL=https://imor.co.uk`, `ADMIN_EMAILS`, Google ones…).
5. **Settings → Domains** → add `imor.co.uk` and follow the DNS instructions at your domain registrar.

Note: Vercel's Hobby plan is for non-commercial use. Once iMor charges shops, move to Pro (~$20/month).

## 5. Resend (emails for "protect your stamps"): free 3,000/month
1. https://resend.com → sign up → **Domains → Add domain** `imor.co.uk` → add the DNS records it shows.
2. **API Keys → Create** → put it in Vercel as `RESEND_API_KEY`.

## 6. Stripe (billing): no monthly fee
1. https://dashboard.stripe.com/register → sign up as **Individual / sole trader**, UK.
2. Nothing to share yet. When billing is built Claude will ask for the **test mode** keys first.

## 7. Apple Wallet: when Apple approves the developer account
1. https://developer.apple.com/account → **Certificates, Identifiers & Profiles → Identifiers → +**
   → **Pass Type IDs** → description `iMor loyalty`, identifier `pass.uk.co.imor.loyalty`.
2. Tell Claude when you're there: making the certificate needs a short guided step on your Mac
   (Keychain Access), and Claude will walk you through it live.
3. Your **Team ID** is on the Membership page (not secret).
