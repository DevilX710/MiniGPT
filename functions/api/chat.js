export async function onRequestPost(context) {
    try {
        const body = await context.request.json();

        if (!Array.isArray(body.messages)) {
            return Response.json({ error: "Invalid message format." }, { status: 400 });
        }

        const messages = body.messages
            .filter(function (message) {
                return message && ["user", "assistant"].includes(message.role) &&
                    (typeof message.content === "string" || Array.isArray(message.content));
            })
            .slice(-20)
            .map(function (message) {
                if (typeof message.content === "string") {
                    return { role: message.role, content: message.content.slice(0, 4000) };
                }

                const parts = message.content.slice(0, 3).filter(function (part) {
                    if (!part || typeof part !== "object") return false;
                    if (part.type === "text") return typeof part.text === "string";
                    if (part.type === "image_url" && part.image_url && typeof part.image_url.url === "string") {
                        return /^data:image\/(jpeg|png|webp);base64,/i.test(part.image_url.url) &&
                            part.image_url.url.length <= 2500000;
                    }
                    return false;
                }).map(function (part) {
                    if (part.type === "text") return { type: "text", text: part.text.slice(0, 4000) };
                    return { type: "image_url", image_url: { url: part.image_url.url } };
                });

                return { role: message.role, content: parts };
            });

        if (messages.length === 0) {
            return Response.json({ error: "Please send a message." }, { status: 400 });
        }

        const apiKey = context.env.OPENROUTER_API_KEY;
        if (!apiKey) {
            return Response.json({ error: "API key is not configured on the server." }, { status: 500 });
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
                        content: "You are MiniGPT, a helpful AI assistant. Be clear, accurate, and friendly. When a user shares an image, inspect it carefully and answer questions about its visible contents."
                    },
                    ...messages
                ]
            })
        });

        const data = await response.json();
        if (!response.ok) {
            return Response.json({ error: data.error?.message || "OpenRouter request failed." }, { status: response.status });
        }

        const reply = data.choices?.[0]?.message?.content;
        if (!reply || typeof reply !== "string") {
            return Response.json({ error: "The AI returned an empty response." }, { status: 502 });
        }
        return Response.json({ reply });
    } catch (error) {
        return Response.json({ error: "Server error. Please try again." }, { status: 500 });
    }
}
