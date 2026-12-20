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
        if (!prompt) return json({ error: "Please describe the image you want to create." }, 400);
        if (prompt.length > 1200) {
            return json({ error: "Please keep image descriptions under 1,200 characters." }, 400);
        }

        const response = await fetch(
            "https://api.cloudflare.com/client/v4/accounts/" +
                encodeURIComponent(accountId) +
                "/ai/run/@cf/black-forest-labs/flux-1-schnell",
            {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + apiToken,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    prompt: prompt,
                    width: 1024,
                    height: 1024,
                    num_steps: 4
                }),
                signal: context.request.signal
            }
        );

        if (!response.ok) {
            const details = await response.text().catch(function () { return ""; });
            console.error("Workers AI image request failed:", response.status, details.slice(0, 500));
            if (response.status === 401 || response.status === 403) {
                return json({ error: "Cloudflare rejected the image-generation credentials. Please check the Workers AI API token permissions." }, 502);
            }
            if (response.status === 429 || response.status === 402) {
                return json({ error: "MiniGPT has reached a free image-generation limit or the service is busy. Please try again after the limit resets." }, 429);
            }
            return json({ error: "The image service could not generate this picture right now. Please try again later." }, 502);
        }

        const data = await response.json().catch(function () { return {}; });
        const image = data && data.result && data.result.image;
        if (!data.success || typeof image !== "string" || !image) {
            console.error("Workers AI returned no image:", JSON.stringify(data.errors || []).slice(0, 500));
            return json({ error: "The image service returned no picture. Please try a different description." }, 502);
        }

        return json({ image: "data:image/jpeg;base64," + image, model: "@cf/black-forest-labs/flux-1-schnell" });
    } catch (error) {
        if (error && error.name === "AbortError") {
            return json({ error: "Image generation was stopped." }, 499);
        }
        console.error("MiniGPT image generation error:", error && error.message ? error.message : "Unknown error");
        return json({ error: "A server error occurred while generating the image." }, 500);
    }
}
