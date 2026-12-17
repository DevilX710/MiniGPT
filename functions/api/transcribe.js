export async function onRequestPost(context) {
    try {
        const rawBody = await context.request.text();
        if (!rawBody || rawBody.length > 18000000) {
            return Response.json({ error: "Audio file is too large. Please use a shorter recording." }, { status: 413 });
        }

        let body;
        try {
            body = JSON.parse(rawBody);
        } catch (error) {
            return Response.json({ error: "Invalid audio request." }, { status: 400 });
        }

        const audio = body && typeof body.audio === "string" ? body.audio : "";
        const format = body && typeof body.format === "string" ? body.format.toLowerCase() : "";
        const allowedFormats = ["mp3", "wav", "m4a", "aac", "ogg", "flac", "webm"];
        if (!audio || audio.length > 16000000 || !allowedFormats.includes(format) || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) {
            return Response.json({ error: "Unsupported or invalid audio file. Try MP3, M4A, WAV, or AAC." }, { status: 400 });
        }

        const apiKey = context.env.OPENROUTER_API_KEY;
        if (!apiKey) {
            return Response.json({ error: "Audio service is not configured." }, { status: 500 });
        }

        const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + apiKey,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://minigpt.pages.dev",
                "X-Title": "MiniGPT Voice"
            },
            body: JSON.stringify({
                model: "openai/whisper-large-v3",
                input_audio: { data: audio, format: format }
            })
        });

        const data = await response.json().catch(function () { return {}; });
        if (!response.ok) {
            console.error("Voice transcription failed:", response.status);
            return Response.json({ error: "Could not transcribe this recording. Try a shorter MP3 or M4A file." }, { status: 502 });
        }
        const transcript = typeof data.text === "string" ? data.text.trim() : "";
        if (!transcript) {
            return Response.json({ error: "No speech could be detected in this recording." }, { status: 422 });
        }
        return Response.json({ text: transcript });
    } catch (error) {
        console.error("MiniGPT transcription error:", error && error.message ? error.message : "Unknown error");
        return Response.json({ error: "A server error occurred while processing the recording." }, { status: 500 });
    }
}
