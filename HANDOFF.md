# MiniGPT — Client Handover

## Project

- Product: MiniGPT, a lightweight AI chat workspace.
- Live preview: https://minigpt.pages.dev
- Source repository: https://github.com/DevilX710/MiniGPT
- Hosting: Cloudflare Pages.
- AI gateway: OpenRouter, using the free-model router.
- Authentication and chat database: Supabase project named MiniGPT.

## Implemented in the repository

- Responsive chat interface with black/burgundy styling and older Safari fallbacks.
- New chat, sidebar, local conversation history, and image attachment controls.
- Cloudflare Pages Function proxy for OpenRouter; the provider secret is expected only in Cloudflare environment variables.
- Supabase email/password sign-up and sign-in.
- Confirmation-email resend action and password reset flow.
- Confirmation redirect token handling.
- Per-account local chat storage to avoid showing one account's local conversations to another account on the same browser.
- Supabase cloud conversation sync with user-scoped RLS policies.
- Request validation, image/request-size limits, and clearer AI provider error messages.
- Initial database migration and setup documentation.

## Verified during this audit

- Supabase MiniGPT project is active and healthy.
- Frontend publishable key matches the MiniGPT Supabase project. No service-role key is used in frontend code.
- Both public chat tables have Row Level Security enabled.
- Conversation policies restrict access to the authenticated owner.
- Message read/insert/delete policies also verify ownership of the parent conversation.
- Existing live schema matches the checked migration definition.
- Supabase project security check reports leaked-password protection is disabled; this remains a dashboard action.

## Required before a real public launch

### Email delivery

Custom SMTP has been entered in Supabase using Brevo SMTP credentials, but delivery is currently blocked by Brevo with `525 5.7.1 Unauthorized IP address`. This means the SMTP connection reaches Brevo, but Brevo's SMTP-key IP allowlist rejects the outbound Supabase IP. In Brevo, open Settings → Security → Authorized IPs → Unauthorized IP addresses and review the blocked IP. Authorize it only if Brevo identifies it as the expected Supabase SMTP connection; do not add the developer's home IP. After authorization, test signup, resend (respect the 30-second per-address cooldown), and password reset. Keep email confirmation enabled. The frontend now displays distinct guidance for the Brevo 525 error and the 30-second resend cooldown.

Credentials required from the company/project owner:

- SMTP provider account.
- Verified sender email/domain.
- SMTP host, port, username, and password.

Do not put these credentials in GitHub or browser JavaScript. Enter them only in Supabase Auth SMTP settings.

### Supabase Auth settings

- Set Site URL to https://minigpt.pages.dev.
- Add the production URL to the Auth redirect allow-list.
- Enable leaked-password protection.
- Configure CAPTCHA/bot detection for public sign-up.

### API abuse controls

The /api/chat endpoint is publicly callable so guest chat remains possible. Request validation and provider error handling are implemented, but a persistent rate limit or CAPTCHA verification is not yet wired to the endpoint. Before launch, add Cloudflare rate limiting and decide whether chat should require a signed-in account.

### Image storage and retention

Image data is currently carried in message payloads. Cloud chat sync stores those message payloads in Postgres JSONB. For larger-scale use, move image bytes to a private Supabase Storage bucket with per-user policies and store only private object references in message rows. Confirm the company's retention and deletion policy.

### QA still required

- Test sign-up with a non-team email after SMTP is configured.
- Test confirmation link redirect on desktop Safari/Chrome and iOS 12 Safari.
- Test resend throttling and password reset end to end.
- Test sign-in, sign-out, expired session refresh, and switching between two accounts.
- Test cloud sync from two browsers/devices and verify no cross-account data is visible.
- Test normal text prompts, multiple-turn conversations, and image questions.
- Test the app on the target older iPhone and a current desktop browser.
- Test the live Cloudflare deployment after the latest GitHub commits finish deploying.

## Important database migration note

The current live database already has the conversations and messages tables and the audited RLS policies. The live project's migration history was empty during this audit. The initial migration in supabase/migrations/ is for a fresh environment; do not apply it to the existing database until its migration history has been baselined.

## Release status

**Not yet production-ready.** The application code has received an audit and targeted fixes, but external email configuration, abuse controls, image-storage design, and end-to-end browser/device testing remain. The project should be presented as a working prototype / pre-release build until those checks pass.