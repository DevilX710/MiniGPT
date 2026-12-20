# MiniGPT image generation setup

MiniGPT image generation uses Cloudflare Workers AI and the FLUX.1 Schnell model.

## Required Cloudflare settings

The feature is deliberately free-only. It does not call a paid fallback if the free allowance is exhausted.

1. Open the Cloudflare dashboard and select your account.
2. Open **Workers & Pages → Workers AI** (or the Workers AI page in the dashboard).
3. Create a Workers AI API token. Use the Cloudflare Workers AI token template, or grant the token **Workers AI Read** and **Workers AI Edit/Write** permissions.
4. Copy your Cloudflare Account ID from the Workers AI page.
5. Open **Workers & Pages → Pages → minigpt → Settings → Variables and Secrets**.
6. Add these as encrypted secrets / environment variables for the **Production** environment:
   - `CF_ACCOUNT_ID`: your Cloudflare Account ID
   - `CF_API_TOKEN`: the Workers AI API token
7. Save the settings and trigger a new deployment (or redeploy the latest commit).

Do not put the API token in `index.html`, `script.js`, GitHub source, or a chat message. Only add it in Cloudflare's secret settings.

## Free usage

Cloudflare currently lists 10,000 Workers AI Neurons per day on its Workers Free plan. If the free allowance is exhausted, image requests stop until the allowance resets. MiniGPT does not switch to a paid provider.

## Current behavior

- Use the sparkle button in the message composer to switch into image-creation mode.
- Describe the image and press Send.
- The generated image appears in the conversation.
- Use **Open image to save** to open the image separately; on older iOS Safari, saving may require long-pressing the opened image.
- Generated image pixels are not stored in local chat history, to avoid filling the iPhone's storage. The prompt and a text record remain in the conversation.


## Triggering a fresh Pages deployment

After adding `CF_ACCOUNT_ID` and `CF_API_TOKEN` as Production secrets, a new production deployment is required. If the Cloudflare dashboard does not offer a retry action, pushing a new commit to the repository's connected production branch (usually `main`) should start a fresh build automatically. Confirm that the Pages project is connected to this GitHub repository and check the Deployments page for the new build.
