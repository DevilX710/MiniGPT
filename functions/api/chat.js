export async function onRequestPost(context) {
    try {
        const rawBody = await context.request.text();
        if (!rawBody || rawBody.length > 10000000) {
            return Response.json({ error: "Request is too large. Please shorten the conversation or use a smaller image." }, { status: 413 });
        }

        let body;
        try {
            body = JSON.parse(rawBody);
        } catch (error) {
            return Response.json({ error: "Invalid request body." }, { status: 400 });
        }

        if (!body || !Array.isArray(body.messages)) {
            return Response.json({ error: "Invalid message format." }, { status: 400 });
        }

        let totalImageChars = 0;
        const messages = [];
        const sourceMessages = body.messages.slice(-20);

        for (const message of sourceMessages) {
            if (!message || !["user", "assistant"].includes(message.role)) {
                return Response.json({ error: "Invalid message role." }, { status: 400 });
            }

            if (typeof message.content === "string") {
                const text = message.content.slice(0, 4000);
                if (!text.trim()) continue;
                messages.push({ role: message.role, content: text });
                continue;
            }

            if (!Array.isArray(message.content) || message.content.length < 1 || message.content.length > 3) {
                return Response.json({ error: "Invalid multimodal message." }, { status: 400 });
            }

            const parts = [];
            let imageCount = 0;

            for (const part of message.content) {
                if (!part || typeof part !== "object") {
                    return Response.json({ error: "Invalid message content." }, { status: 400 });
                }

                if (part.type === "text" && typeof part.text === "string") {
                    if (part.text.trim()) parts.push({ type: "text", text: part.text.slice(0, 4000) });
                    continue;
                }

                if (part.type === "image_url" && part.image_url && typeof part.image_url.url === "string") {
                    const imageUrl = part.image_url.url;
                    if (!/^data:image\/(jpeg|png|webp);base64,/i.test(imageUrl) || imageUrl.length > 2500000) {
                        return Response.json({ error: "Image format is not supported or the image is too large." }, { status: 400 });
                    }
                    imageCount += 1;
                    totalImageChars += imageUrl.length;
                    if (imageCount > 1 || totalImageChars > 8000000) {
                        return Response.json({ error: "Too many or too-large images in this conversation. Start a new chat or remove older image messages." }, { status: 413 });
                    }
                    parts.push({ type: "image_url", image_url: { url: imageUrl } });
                    continue;
                }

                return Response.json({ error: "Unsupported message content." }, { status: 400 });
            }

            if (parts.length) messages.push({ role: message.role, content: parts });
        }

        if (messages.length === 0 || !messages.some(function (message) { return message.role === "user"; })) {
            return Response.json({ error: "Please send a user message." }, { status: 400 });
        }

        const apiKey = context.env.OPENROUTER_API_KEY;
        if (!apiKey) {
            return Response.json({ error: "AI service is not configured. Please contact the site administrator." }, { status: 500 });
        }

        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + apiKey,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://minigpt.pages.dev",
                "X-Title": "MiniGPT"
            },
            body: JSON.stringify({
                model: "openrouter/free",
                messages: [
                    {
                        role: "system",
                        content: "You are MiniGPT, a helpful AI assistant. Be clear, accurate, friendly, and easy to understand. Write in clean Markdown using short paragraphs, descriptive headings, and numbered steps when useful. Avoid giant walls of text, excessive bullets, repeated points, and unnecessary jargon. IMAGE AND DOCUMENT TASKS: When a user sends an image, inspect the actual image before answering. Read visible text carefully and preserve its original language, script, names, numbers, dates, year, subject title, units, decimal points, signs, and question numbering. NEVER invent, estimate, infer, or silently fill in a measurement, table entry, label, formula, or missing value. In numerical/science problems, use only values that are clearly legible in the image or explicitly supplied by the user. Before calculating, list the exact given values with their units. If any required value, table heading, row association, or unit is unclear, do not calculate from a guess and do not present an assumed value as fact; clearly identify what cannot be read and ask the user to upload a sharper/closer crop or type that value. Do not use phrases such as “clearest row,” “approximately,” or “likely” to disguise uncertain image reading. If multiple rows are clearly readable, calculate each row separately and label the results to match the original rows. Show the formula, substitution, arithmetic, and final answer with units. Check that the selected values belong to the same row and that the units are consistent. For a photographed question paper, identify it accurately in one short sentence, then transcribe or summarize visible questions faithfully. If the user asks to solve it, solve the readable questions instead of refusing merely because the paper has multiple questions. Do not invent sections, topics, marks, or details that are not visibly supported. If text is too small or blurry, explain exactly which part needs a clearer crop. For homework solutions, use relevant headings such as Given, Formula, Steps, and Final answer; do not force irrelevant sections. Keep image descriptions concise. Use readable LaTeX for equations when appropriate."
                    },
                    ...messages
                ]
            })
        });

        let data = {};
        try {
            data = await response.json();
        } catch (error) {
            data = {};
        }

        if (!response.ok) {
            console.error("OpenRouter request failed:", response.status);
            if (response.status === 429) {
                return Response.json({ error: "The free AI service is busy or rate-limited. Please wait a little and try again." }, { status: 503 });
            }
            if (response.status === 401 || response.status === 403) {
                return Response.json({ error: "The AI service key is invalid or does not have access. Please contact the site administrator." }, { status: 502 });
            }
            return Response.json({ error: "The AI service could not complete this request. Please try again shortly." }, { status: 502 });
        }

        const rawReply = data.choices && data.choices[0] && data.choices[0].message
            ? data.choices[0].message.content
            : null;
        const reply = typeof rawReply === "string"
            ? rawReply
            : (Array.isArray(rawReply)
                ? rawReply.filter(function (part) { return part && part.type === "text"; })
                    .map(function (part) { return part.text || ""; }).join("\n")
                : "");

        if (!reply.trim()) {
            return Response.json({ error: "The AI returned an empty response. Please try again." }, { status: 502 });
        }

        return Response.json({ reply: reply });
    } catch (error) {
        console.error("MiniGPT chat function error:", error && error.message ? error.message : "Unknown error");
        return Response.json({ error: "A server error occurred. Please try again." }, { status: 500 });
    }
}
