# MiniGPT

A lightweight, responsive AI chat workspace built with plain HTML, CSS, and JavaScript. The interface is intentionally small and includes compatibility fallbacks for older mobile browsers.

**Live preview:** https://minigpt.pages.dev

## Features

- AI chat through a Cloudflare Pages Function and OpenRouter.
- Image attachments with client-side resizing before upload.
- Email/password accounts through Supabase Auth.
- Email confirmation resend and password reset flows.
- Local conversation history and private, per-account cloud history.
- Black and burgundy interface with responsive layout and a lightweight PWA manifest.

## Architecture

| Layer | Service |
| --- | --- |
| Frontend | Static HTML, CSS, JavaScript |
| Hosting / API proxy | Cloudflare Pages |
| AI provider | OpenRouter (openrouter/free) |
| Authentication | Supabase Auth |
| Conversation storage | Supabase Postgres with Row Level Security |

The browser calls /api/chat. The OpenRouter secret stays in the Cloudflare Pages environment and must never be placed in frontend files.

## Cloudflare Pages configuration

- Connect the main branch of this repository.
- Serve the repository root as the static output.
- Keep the Pages Functions directory enabled (functions/).
- The root _headers file applies baseline browser security headers and a Content Security Policy.
- Add OPENROUTER_API_KEY as an encrypted environment variable for Production and Preview as appropriate.
- Redeploy after changing environment variables.

## Supabase configuration

The current Supabase project is the separate MiniGPT project in the owner's organization. The frontend uses its public publishable key; that key is designed to be exposed in a browser. Never put a Supabase secret/service-role key in this repository.

Required Auth settings:

1. Set the Site URL to https://minigpt.pages.dev.
2. Add https://minigpt.pages.dev/** to allowed Redirect URLs (or the exact root URL if preferred).
3. Keep email confirmation enabled.
4. Custom SMTP is entered with Brevo, but email delivery is not yet working: Brevo currently rejects the Supabase connection with `525 5.7.1 Unauthorized IP address`. Resolve the SMTP-key IP allowlist in Brevo before inviting real users. Supabase's built-in sender is restricted to pre-authorized team addresses and has a very low project-wide sending limit; it is not a production mail service.
5. Enable leaked-password protection in Auth security settings.
6. Add CAPTCHA/bot protection before public signup.

The email provider account, sender identity/domain, SMTP host, username, and password must be supplied by the project owner/company. Do not commit SMTP credentials.

## Database

The schema is:

- public.conversations: one row per conversation, owned by an Auth user.
- public.messages: user/assistant messages belonging to an owned conversation.

Both tables have Row Level Security enabled. Policies scope every operation to auth.uid() and verify conversation ownership for message operations.

The live database already contains these tables and policies. The initial migration in supabase/migrations/ is a reproducible schema definition for a fresh environment. The live project's migration history was empty when this repository was audited, so do not push the initial migration to that already-provisioned database until its migration history has been baselined.

## Local development

Use a static server that supports Cloudflare Pages Functions, for example:

~~~bash
npx wrangler pages dev .
~~~

Set the OpenRouter secret through a local .dev.vars file (never commit it):

~~~text
OPENROUTER_API_KEY=your_openrouter_key
~~~

## Important launch checks

- Configure and test custom SMTP using a company-owned sender identity.
- Confirm the production Site URL and redirect allow-list in Supabase.
- Enable leaked-password protection and CAPTCHA/bot protection.
- Add Cloudflare rate limiting or equivalent abuse controls to /api/chat; the route currently relies on provider limits and request-size validation, not a persistent per-user quota.
- Decide whether chat requests should require a signed-in account. At present, local/guest chat is supported and the AI endpoint is publicly callable.
- Decide the image-retention policy. Image data is currently included in conversation payloads; cloud chat sync stores message content in Postgres JSONB. A private Storage bucket is preferable before large-scale image usage.
- Test signup, email confirmation, resend, sign-in, password reset, sign-out, account switching, cloud sync, image chat, and older iOS Safari on real devices.
- Review the company's privacy notice, terms, retention policy, and support contact before public launch.

## Current limitations

- openrouter/free selects from free models. Availability, latency, and provider rate limits can vary; this is suitable for a prototype or low-volume trial, not a guaranteed enterprise inference service.
- Cloudflare/Supabase account settings and SMTP credentials are external configuration and cannot be completed from source code alone.
- The app has not yet had a full browser/device QA pass after the latest changes.