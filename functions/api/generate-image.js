function json(data, status) {
    return Response.json(data, {
        status: status || 200,
        headers: { "Cache-Control": "no-store" }
    });
}

export async function onRequestPost(context) {
    try {
        const env = context.env || {};
        const accountId = env.CF_ACCOUNT_ID;
        const apiToken = env.CF_API_TOKEN;

        if (!accountId || !apiToken) {
            return json({
                error: "Image generation is not configured yet. The site owner must add the Cloudflare Workers AI credentials."
            }, 503);
        }

        let body = {};
        try { body = await context.request.json(); }
        catch (_) { return json({ error: "Please enter a description for your image." }, 400); }

        const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
        const isRonaldoRequest = /\b(cristiano\s+ronaldo|cr7|ronaldo)\b/i.test(prompt);
        const finalPrompt = isRonaldoRequest
            ? prompt + ". The subject must clearly and recognizably be Cristiano Ronaldo, the Portuguese footballer, not a generic player. Prioritize his recognizable real facial likeness. If a football shirt is visible, use the correct number 7, never 11. Keep the face clear and realistic. Show both hands clearly with anatomically correct human proportions, five distinct fingers on each visible hand, natural finger joints and realistic thumbs; no fused, extra, missing, twisted or duplicated fingers. Keep wrists and arms naturally connected and posed."
            : prompt;
        if (!prompt) return json({ error: "Please describe the image you want to create." }, 400);
        if (prompt.length > 1200) {
            return json({ error: "Please keep image descriptions under 1,200 characters." }, 400);
        }

        const response = await fetch(
            "https://api.cloudflare.com/client/v4/accounts/" +
                encodeURIComponent(accountId) +
                "/ai/run/@cf/leonardo/phoenix-1.0",
            {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + apiToken,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    prompt: finalPrompt,
                    width: 1024,
                    height: 1024,
                    num_steps: 25,
                    guidance: 3,
                    negative_prompt: "deformed hands, extra fingers, missing fingers, fused fingers, malformed anatomy, distorted face, blurry face, duplicate limbs, extra arms, extra legs"
                }),
                signal: context.request.signal
            }
        );

        if (!response.ok) {
            const details = await response.text().catch(function () { return ""; });
            console.error("Workers AI image request failed:", response.status, details.slice(0, 1000));

            if (response.status === 401 || response.status === 403) {
                return json({ error: "Cloudflare rejected the image-generation credentials. Check that CF_API_TOKEN is a Workers AI API token with permission to run Workers AI models, and that CF_ACCOUNT_ID belongs to the same account." }, 502);
            }
            if (response.status === 402 || response.status === 429) {
                return json({ error: "Cloudflare Workers AI is temporarily unavailable or its free usage allowance has been reached. Try again after the limit resets." }, 429);
            }
            if (response.status === 400) {
                let diagnostic = details.slice(0, 1200);
                try {
                    const parsed = JSON.parse(details);
                    diagnostic = JSON.stringify(parsed.errors || parsed.messages || parsed).slice(0, 1200);
                } catch (_) {}
                return json({
                    error: "Cloudflare rejected the Leonardo Phoenix 1.0 request (HTTP 400). Details: " + (diagnostic || "No error details returned. Check Pages Function logs.")
                }, 502);
            }
            if (response.status === 404) {
                return json({ error: "Cloudflare could not find this Workers AI account or model. Double-check CF_ACCOUNT_ID and that Workers AI is available on this account. (Cloudflare error 404)" }, 502);
            }
            return json({ error: "Cloudflare image generation failed (HTTP " + response.status + "). Check the Pages Function logs for the detailed Cloudflare error, then try again." }, 502);
        }

        const contentType = (response.headers.get("content-type") || "").toLowerCase();
        let imageDataUrl = "";

        // Phoenix may return the generated picture as raw JPEG/PNG bytes,
        // rather than the JSON { result: { image: "..." } } envelope.
        if (contentType.indexOf("image/") === 0) {
            const bytes = new Uint8Array(await response.arrayBuffer());
            let binary = "";
            const chunkSize = 0x8000;
            for (let offset = 0; offset < bytes.length; offset += chunkSize) {
                binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + chunkSize));
            }
            if (bytes.length) {
                imageDataUrl = "data:" + contentType.split(";")[0] + ";base64," + btoa(binary);
            }
        } else {
            const data = await response.json().catch(function () { return {}; });
            let image = data && data.result && data.result.image;
            if (typeof image === "string" && image) {
                imageDataUrl = image.indexOf("data:image/") === 0
                    ? image
                    : "data:image/jpeg;base64," + image;
            }
            if (!imageDataUrl) {
                console.error("Workers AI returned no image. Content-Type:", contentType,
                    "Response:", JSON.stringify(data).slice(0, 1200));
            }
        }

        if (!imageDataUrl) {
            return json({ error: "Cloudflare completed the request but returned an image format MiniGPT could not read. Please try again." }, 502);
        }

        return json({ image: imageDataUrl, model: "@cf/leonardo/phoenix-1.0" });
    } catch (error) {
        if (error && error.name === "AbortError") {
            return json({ error: "Image generation was stopped." }, 499);
        }
        console.error("MiniGPT image generation error:", error && error.message ? error.message : "Unknown error");
        return json({ error: "A server error occurred while generating the image." }, 500);
    }
}
