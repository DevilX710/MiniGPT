
export async function onRequestPost(context) {
    try {
        const body = await context.request.json();

        if (!Array.isArray(body.messages)) {
            return Response.json(
                { error: "Invalid message format." },
                { status: 400 }
            );
        }

        const messages = body.messages
            .filter(function (message) {
                return (
                    message &&
                    ["user", "assistant"].includes(message.role) &&
                    typeof message.content === "string"
                );
            })
            .slice(-20)
            .map(function (message) {
                return {
                    role: message.role,
                    content: message.content.slice(0, 4000)
                };
            });

        if (messages.length === 0) {
            return Response.json(
                { error: "Please send a message." },
                { status: 400 }
            );
        }

        const apiKey = context.env.OPENROUTER_API_KEY;

        if (!apiKey) {
            return Response.json(
                { error: "API key is not configured on the server." },
                { status: 500 }
            );
        }

        const response = await fetch(
            "https://openrouter.ai/api/v1/chat/completions",
            {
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
                            content: "You are MiniGPT, a helpful AI assistant. Be clear, accurate, and friendly."
                        },
                        ...messages
                    ]
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            return Response.json(
                {
                    error: data.error?.message || "OpenRouter request failed."
                },
                { status: response.status }
            );
        }

        const reply = data.choices?.[0]?.message?.content;

        if (!reply) {
            return Response.json(
                { error: "The AI returned an empty response." },
                { status: 502 }
            );
        }

        return Response.json({ reply });

    } catch (error) {
        return Response.json(
            { error: "Server error. Please try again." },
            { status: 500 }
        );
    }
}
