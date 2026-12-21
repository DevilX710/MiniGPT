var chatArea = document.getElementById("chatArea");
var messagesContainer = document.getElementById("messages");
var welcome = document.getElementById("welcome");
var messageInput = document.getElementById("messageInput");
var sendBtn = document.getElementById("sendBtn");
var newChatBtn = document.getElementById("newChatBtn");
var menuBtn = document.getElementById("menuBtn");
var sidebar = document.getElementById("sidebar");
var sidebarBackdrop = document.getElementById("sidebarBackdrop");
var sidebarClose = document.getElementById("sidebarClose");
var sidebarNewChat = document.getElementById("sidebarNewChat");
var historyList = document.getElementById("historyList");
var folderList = document.getElementById("folderList");
var createFolderBtn = document.getElementById("createFolderBtn");
var memoryOpenBtn = document.getElementById("memoryOpenBtn");
var memoryBackdrop = document.getElementById("memoryBackdrop");
var memoryClose = document.getElementById("memoryClose");
var memoryForm = document.getElementById("memoryForm");
var memoryInput = document.getElementById("memoryInput");
var memoryList = document.getElementById("memoryList");
var voiceBtn = document.getElementById("voiceBtn");
var audioInput = document.getElementById("audioInput");
var imageInput = document.getElementById("imageInput");
var attachImageBtn = document.getElementById("attachImageBtn");
var imagePreview = document.getElementById("imagePreview");
var imagePreviewImg = document.getElementById("imagePreviewImg");
var removeImageBtn = document.getElementById("removeImageBtn");
var selectedImage = null;

var conversation = [];
var lastGeneratedImagePrompt = "";
var isLoading = false;
var activeChatController = null;
var STORAGE_KEY = "minigpt_chats";
var DRAFT_STORAGE_KEY = "minigpt_unsent_draft";
var currentChatId = Date.now().toString();
var currentChatFolderId = null;
var activeFolderId = null;

function saveDraft() {
    try {
        var draft = messageInput ? messageInput.value.slice(0, 4000) : "";
        if (draft) localStorage.setItem(DRAFT_STORAGE_KEY, draft);
        else localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch (error) {
        // Draft recovery is optional; keep the composer usable if storage is unavailable.
    }
}
function restoreDraft() {
    try {
        var draft = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (draft && messageInput && !messageInput.value) {
            messageInput.value = draft.slice(0, 4000);
            messageInput.style.height = "25px";
            messageInput.style.height = Math.min(messageInput.scrollHeight, 160) + "px";
        }
    } catch (error) {}
}
function folderStorageKey() { return STORAGE_KEY + "_folders"; }
function memoryStorageKey() { return STORAGE_KEY + "_memories"; }
function loadMemories() {
    try {
        var saved = JSON.parse(localStorage.getItem(memoryStorageKey()));
        return Array.isArray(saved) ? saved.filter(function(item) { return typeof item === "string"; }).slice(0, 20) : [];
    } catch (error) { return []; }
}
function saveMemories(memories) {
    try { localStorage.setItem(memoryStorageKey(), JSON.stringify(memories.slice(0, 20))); }
    catch (error) { window.alert("Could not save memory. Your device storage may be full."); }
}
function renderMemories() {
    if (!memoryList) return;
    memoryList.innerHTML = "";
    var memories = loadMemories();
    if (!memories.length) {
        var empty = document.createElement("div");
        empty.className = "memory-empty";
        empty.textContent = "Nothing saved yet. Add a detail above.";
        memoryList.appendChild(empty);
        return;
    }
    memories.forEach(function(memory, index) {
        var row = document.createElement("div");
        row.className = "memory-item";
        var content = document.createElement("span");
        content.textContent = memory;
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "memory-delete";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Delete saved memory");
        remove.addEventListener("click", function() {
            var updated = loadMemories();
            updated.splice(index, 1);
            saveMemories(updated);
            renderMemories();
        });
        row.appendChild(content);
        row.appendChild(remove);
        memoryList.appendChild(row);
    });
}
function openMemoryManager() {
    if (!memoryBackdrop) return;
    renderMemories();
    memoryBackdrop.hidden = false;
    document.body.classList.add("memory-open");
    if (memoryInput) memoryInput.focus();
}
function closeMemoryManager() {
    if (!memoryBackdrop) return;
    memoryBackdrop.hidden = true;
    document.body.classList.remove("memory-open");
}
function loadFolders() {
    try {
        var saved = JSON.parse(localStorage.getItem(folderStorageKey()));
        return Array.isArray(saved) ? saved : [];
    } catch (error) { return []; }
}
function saveFolders(folders) {
    try { localStorage.setItem(folderStorageKey(), JSON.stringify(folders)); }
    catch (error) { console.log("Could not save project folders."); }
}
function createFolder() {
    var name = window.prompt("Name your project folder:");
    if (!name || !name.trim()) return;
    name = name.trim().slice(0, 32);
    var folders = loadFolders();
    if (folders.some(function(folder) { return folder.name.toLowerCase() === name.toLowerCase(); })) {
        window.alert("A folder with that name already exists.");
        return;
    }
    var folder = { id: "folder-" + Date.now().toString() + Math.random().toString(36).slice(2, 6), name: name };
    folders.push(folder);
    saveFolders(folders);
    activeFolderId = folder.id;
    renderHistory();
}
function moveChatToFolder(chatId) {
    var chats = loadHistory();
    var chat = chats.find(function(item) { return item.id === chatId; });
    if (!chat) return;
    var folders = loadFolders();
    var choices = ["0. All chats"].concat(folders.map(function(folder, index) { return (index + 1) + ". " + folder.name; }));
    var answer = window.prompt("Move this chat to:\n" + choices.join("\n") + "\n\nEnter a number:");
    if (answer === null) return;
    var choice = parseInt(answer, 10);
    if (isNaN(choice) || choice < 0 || choice > folders.length) {
        window.alert("Please enter a valid folder number.");
        return;
    }
    chat.folderId = choice === 0 ? null : folders[choice - 1].id;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats)); } catch (error) {}
    if (chat.id === currentChatId) currentChatFolderId = chat.folderId;
    renderHistory();
}
function renderFolders() {
    if (!folderList) return;
    folderList.innerHTML = "";
    var allButton = document.createElement("button");
    allButton.type = "button";
    allButton.className = "folder-item" + (activeFolderId === null ? " active" : "");
    allButton.textContent = "▦  All chats";
    allButton.addEventListener("click", function() { activeFolderId = null; renderHistory(); });
    folderList.appendChild(allButton);
    loadFolders().forEach(function(folder) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "folder-item" + (activeFolderId === folder.id ? " active" : "");
        button.textContent = "▰  " + folder.name;
        button.addEventListener("click", function() { activeFolderId = folder.id; renderHistory(); });
        folderList.appendChild(button);
    });
}

function loadHistory() {
    try {
        var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return Array.isArray(saved) ? saved : [];
    } catch (error) {
        return [];
    }
}

function saveHistory() {
    if (!conversation.length) return;
    var chats = loadHistory();
    var existing = -1;
    for (var i = 0; i < chats.length; i++) {
        if (chats[i].id === currentChatId) {
            existing = i;
            break;
        }
    }
    var firstUserMessage = conversation.find(function(item) {
        return item.role === "user";
    });
    var chatData = {
        id: currentChatId,
        title: firstUserMessage ? getMessageText(firstUserMessage.content).slice(0, 42) : "New conversation",
        messages: conversation,
        folderId: currentChatFolderId,
        updated: Date.now()
    };
    if (existing >= 0) chats[existing] = chatData;
    else chats.push(chatData);
    chats.sort(function(a, b) { return b.updated - a.updated; });
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 40)));
    } catch (error) {
        console.log("Could not save chat history.");
    }
    renderHistory();
}

function renderHistory() {
    var allChats = loadHistory();
    renderFolders();
    var chats = allChats.filter(function(chat) {
        return activeFolderId === null ? true : chat.folderId === activeFolderId;
    });
    historyList.innerHTML = "";
    if (!chats.length) {
        var empty = document.createElement("div");
        empty.className = "history-empty";
        empty.textContent = activeFolderId ? "No chats in this folder yet." : "Your conversations will appear here.";
        historyList.appendChild(empty);
        return;
    }
    chats.forEach(function(chat) {
        var row = document.createElement("div");
        row.className = "history-row";
        var item = document.createElement("button");
        item.className = "history-item" + (chat.id === currentChatId ? " active" : "");
        item.textContent = chat.title || (chat.messages && chat.messages[0] ? getMessageText(chat.messages[0].content).slice(0, 42) : "Conversation");
        item.setAttribute("type", "button");
        item.addEventListener("click", function() {
            loadChat(chat.id);
            closeMenu();
        });
        var move = document.createElement("button");
        move.className = "history-move";
        move.type = "button";
        move.textContent = "···";
        move.setAttribute("aria-label", "Move chat to a folder");
        move.title = "Move to folder";
        move.addEventListener("click", function(event) {
            event.stopPropagation();
            moveChatToFolder(chat.id);
        });
        row.appendChild(item);
        row.appendChild(move);
        historyList.appendChild(row);
    });
}

function openMenu() {
    renderHistory();
    document.body.classList.add("menu-open");
    sidebar.setAttribute("aria-hidden", "false");
}
function closeMenu() {
    document.body.classList.remove("menu-open");
    sidebar.setAttribute("aria-hidden", "true");
}

function scrollToBottom() {
    chatArea.scrollTop = chatArea.scrollHeight;
    window.scrollTo(0, document.body.scrollHeight);
}

function getMessageText(content) {
    if (typeof content === "string") return content;
    if (!Array.isArray(content)) return "";
    return content.filter(function(part) { return part && part.type === "text"; }).map(function(part) { return part.text || ""; }).join("\n");
}

function escapeHTML(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&#39;');
}
function renderInlineMarkdown(value) {
    var safe = escapeHTML(value);
    var tick = String.fromCharCode(96);
    var tickPattern = new RegExp(tick + '([^' + tick + ']+)' + tick, 'g');
    safe = safe.replace(tickPattern, '<code>$1</code>');
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
    safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return safe;
}
function renderAssistantMarkdown(value) {
    var lines = String(value || '').replace(/\r/g, '').split('\n');
    var html = [], paragraph = [], listType = null;
    function flushParagraph() { if (paragraph.length) { html.push('<p>' + renderInlineMarkdown(paragraph.join(' ')) + '</p>'); paragraph = []; } }
    function closeList() { if (listType) { html.push(listType === 'ol' ? '</ol>' : '</ul>'); listType = null; } }
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (!line.trim()) { flushParagraph(); closeList(); continue; }
        var heading = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/);
        if (heading) { flushParagraph(); closeList(); var level = heading[1].length; html.push('<h' + level + '>' + renderInlineMarkdown(heading[2]) + '</h' + level + '>'); continue; }
        if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) { flushParagraph(); closeList(); html.push('<hr>'); continue; }
        var ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
        var unordered = line.match(/^\s*[-*+]\s+(.+)$/);
        if (ordered || unordered) { flushParagraph(); var wanted = ordered ? 'ol' : 'ul'; if (listType !== wanted) { closeList(); listType = wanted; html.push('<' + listType + '>'); } html.push('<li>' + renderInlineMarkdown((ordered || unordered)[1]) + '</li>'); continue; }
        closeList(); paragraph.push(line.trim());
    }
    flushParagraph(); closeList(); return html.join('');
}
var activeSpeechButton = null;
var activeSpeechUtterances = [];
var activeSpeechIndex = 0;
function splitSpeechText(value) {
    var text = String(value || "").replace(/\s+/g, " ").trim();
    var chunks = [];
    while (text.length > 0) {
        if (text.length <= 180) { chunks.push(text); break; }
        var cut = 180;
        var boundary = text.lastIndexOf(" ", cut);
        var sentence = Math.max(text.lastIndexOf(". ", cut), text.lastIndexOf("? ", cut), text.lastIndexOf("! ", cut), text.lastIndexOf("। ", cut));
        if (sentence > 70) boundary = sentence + 1;
        if (boundary < 60) boundary = cut;
        chunks.push(text.slice(0, boundary).trim());
        text = text.slice(boundary).trim();
    }
    return chunks;
}
function speakText(value, button) {
    var speech = window.speechSynthesis;
    if (!speech || !window.SpeechSynthesisUtterance) {
        window.alert("Read aloud is not supported by this browser. Try Safari's Speak Screen feature in iPhone Settings.");
        return;
    }
    if (activeSpeechButton === button && (speech.speaking || speech.pending)) {
        speech.cancel();
        activeSpeechUtterances = [];
        activeSpeechIndex = 0;
        button.textContent = "Read aloud";
        activeSpeechButton = null;
        return;
    }
    var wasAlreadyPlaying = !!activeSpeechButton;
    if (wasAlreadyPlaying) {
        speech.cancel();
        activeSpeechButton.textContent = "Read aloud";
        activeSpeechButton = null;
    }
    activeSpeechUtterances = [];
    activeSpeechIndex = 0;
    var chunks = splitSpeechText(value);
    if (!chunks.length) return;
    var voices = [];
    try { voices = speech.getVoices ? speech.getVoices() : []; } catch (e) {}
    var isBangla = /[\u0980-\u09FF]/.test(value);
    var preferred = null;
    for (var i = 0; i < voices.length; i++) {
        var lang = String(voices[i].lang || "").toLowerCase();
        if (isBangla && (lang === "bn-bd" || lang.indexOf("bn-") === 0)) { preferred = voices[i]; break; }
        if (!isBangla && (lang === "en-us" || lang === "en-gb")) { preferred = voices[i]; }
    }
    activeSpeechButton = button;
    button.textContent = "Stop";
    function playNextChunk() {
        if (activeSpeechButton !== button || activeSpeechIndex >= chunks.length) {
            if (activeSpeechButton === button) {
                button.textContent = "Read aloud";
                activeSpeechButton = null;
                activeSpeechUtterances = [];
                activeSpeechIndex = 0;
            }
            return;
        }
        var utterance = new SpeechSynthesisUtterance(chunks[activeSpeechIndex]);
        utterance.lang = isBangla ? "bn-BD" : "en-US";
        if (preferred) utterance.voice = preferred;
        utterance.rate = 0.95;
        activeSpeechUtterances.push(utterance);
        utterance.onend = function() {
            if (activeSpeechButton !== button) return;
            activeSpeechIndex++;
            playNextChunk();
        };
        utterance.onerror = function() {
            if (activeSpeechButton !== button) return;
            button.textContent = "Read aloud";
            activeSpeechButton = null;
            activeSpeechUtterances = [];
            activeSpeechIndex = 0;
        };
        try {
            speech.speak(utterance);
            if (speech.paused && speech.resume) speech.resume();
        } catch (e) {
            button.textContent = "Read aloud";
            activeSpeechButton = null;
            activeSpeechUtterances = [];
            activeSpeechIndex = 0;
        }
    }
    if (wasAlreadyPlaying) {
        window.setTimeout(playNextChunk, 120);
    } else {
        // On older iOS Safari, cancel() immediately before speak() can silently
        // suppress the first utterance. Keep the initial call inside the tap.
        playNextChunk();
    }
}
function createMessage(role, content, modelInfo) {
    var message = document.createElement("div");
    message.className = "message " + role;
    var label = document.createElement("div");
    label.className = "message-label";
    label.textContent = role === "user" ? "You" : "✦ MiniGPT";
    if (role === "assistant" && modelInfo) {
        var modelTag = document.createElement("span");
        modelTag.className = "message-model-tag";
        modelTag.textContent = String(modelInfo).slice(0, 110);
        modelTag.setAttribute("title", "Model identifier reported by the AI provider");
        label.appendChild(modelTag);
    }
    var bubble = document.createElement("div");
    bubble.className = "message-content";
    var messageText = getMessageText(content);
    if (Array.isArray(content)) {
        content.forEach(function(part) {
            if (part && part.type === "image_url" && part.image_url && part.image_url.url) {
                var image = document.createElement("img");
                image.className = "message-image";
                image.src = part.image_url.url;
                image.alt = "Attached image";
                bubble.appendChild(image);
            }
        });
    }
    if (messageText) {
        var textNode = document.createElement("div");
        if (role === "assistant") { textNode.className = "assistant-markdown"; textNode.innerHTML = renderAssistantMarkdown(messageText); }
        else { textNode.textContent = messageText; }
        bubble.appendChild(textNode);
    }
    message.appendChild(label);
    message.appendChild(bubble);

    if (role === "assistant") {
        var actions = document.createElement("div");
        actions.className = "message-actions";
        var copyBtn = document.createElement("button");
        copyBtn.textContent = "Copy";
        copyBtn.addEventListener("click", function() { copyText(messageText, copyBtn); });
        actions.appendChild(copyBtn);
        if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
            var speakBtn = document.createElement("button");
            speakBtn.textContent = "Read aloud";
            speakBtn.addEventListener("click", function() { speakText(messageText, speakBtn); });
            actions.appendChild(speakBtn);
        }
        var quickActions = document.createElement("div");
        quickActions.className = "quick-ai-actions";

        [
            { label: "Simpler", prompt: "Explain the following answer in simpler, clearer language. Keep the important facts correct:\n\n" + messageText },
            { label: "More detail", prompt: "Expand on the following answer with useful detail, while keeping it clear and well structured:\n\n" + messageText },
            { label: "Give example", prompt: "Give a concrete, easy-to-understand example that helps explain this answer:\n\n" + messageText }
        ].forEach(function(action) {
            var actionButton = document.createElement("button");
            actionButton.type = "button";
            actionButton.className = "quick-ai-action";
            actionButton.textContent = action.label;
            actionButton.addEventListener("click", function() {
                if (isLoading) return;
                sendMessage(action.prompt);
            });
            quickActions.appendChild(actionButton);
        });

        message.appendChild(actions);
        message.appendChild(quickActions);
    }
    messagesContainer.appendChild(message);
    return message;
}

function copyText(text, button) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function() {
            button.textContent = "Copied!";
        }).catch(function() {
            button.textContent = "Copy unavailable";
        });
    } else {
        var field = document.createElement("textarea");
        field.value = text;
        document.body.appendChild(field);
        field.select();
        try {
            document.execCommand("copy");
            button.textContent = "Copied!";
        } catch (error) {
            button.textContent = "Copy failed";
        }
        document.body.removeChild(field);
    }
    setTimeout(function() { button.textContent = "Copy"; }, 1800);
}

function showTyping() {
    var typing = document.createElement("div");
    typing.className = "typing";
    typing.id = "typingIndicator";
    typing.textContent = "✦ MiniGPT is thinking...";
    messagesContainer.appendChild(typing);
}
function hideTyping() {
    var typing = document.getElementById("typingIndicator");
    if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
}
function setLoading(state) {
    isLoading = state;
    var canStop = state && !!activeChatController;
    sendBtn.disabled = state && !canStop;
    sendBtn.classList.toggle("is-stop", canStop);
    sendBtn.setAttribute("aria-label", canStop ? "Stop generating" : "Send message");
    sendBtn.setAttribute("title", canStop ? "Stop generating" : "Send message");
    sendBtn.innerHTML = canStop
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>'
        : (state ? "…" : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>');
}

function isImageGenerationRequest(text) {
    var value = (text || "").toLowerCase().trim();
    if (!value) return false;
    if (/^(how|what|why|where|when)\b/.test(value) || /\b(how do i|how can i|explain|steps to)\b/.test(value)) return false;
    if (/(ছবি|চিত্র)/.test(value) && /(বানাও|তৈরি করো|আঁকো|জেনারেট)/.test(value)) return true;
    var generationVerb = /\b(generate|create|draw|paint|illustrate|render|design|make|produce)\b/.test(value);
    var imageNoun = /\b(image|picture|photo|artwork|illustration|wallpaper|poster|logo|avatar|portrait|thumbnail|cover art)\b/.test(value);
    var imagePhrase = /\b(an? image|a picture|a photo|some artwork|an illustration|a wallpaper|a poster|a logo|an avatar|a portrait)\b/.test(value);
    var explicitPictureOf = /\b(picture|image|photo|illustration|artwork) of\b/.test(value) && /\b(make|create|generate|draw|show me|give me)\b/.test(value);

    // People often paste a visual prompt as a plain description (without
    // saying "generate an image"). Recognize common image-style descriptors
    // so these prompts go to the image endpoint instead of web search.
    var visualStyleIntent = /\b(photorealistic|realistic photography|cinematic photography|digital art|concept art|oil painting|watercolor|watercolour|anime style|3d render|3d art|pixel art|vector art|studio lighting|cinematic lighting|macro photography|portrait photography|product photography|illustration style)\b/.test(value);
    var promptLikeDescription = /^(a|an|the)\s+.{8,}/.test(value);

    return (generationVerb && imageNoun) || (generationVerb && imagePhrase) ||
        explicitPictureOf || (visualStyleIntent && promptLikeDescription);
}

function isImageRefinementRequest(text) {
    var value = (text || "").toLowerCase().trim();
    if (!value || !lastGeneratedImagePrompt) return false;
    return /\b(doesn.t look like|does not look like|doesn.t resemble|not realistic|make it more|make him look|make her look|change the|improve (it|this)|try again|another version|more realistic|wrong face|wrong person|not (quite )?right|i don.t like (it|this)|looks nothing like)\b/.test(value);
}

async function sendMessage(text) {
    text = text.trim();
    if (!selectedImage && isImageRefinementRequest(text)) return generateImage("Create a revised image based on this original request: " + lastGeneratedImagePrompt + ". User feedback on the previous result: " + text + ". Improve the likeness and follow the feedback closely. If a real public figure is named in the original request, prioritize recognizable facial features and appearance.", text, lastGeneratedImagePrompt);
    if (!selectedImage && isImageGenerationRequest(text)) return generateImage(text);
    if ((!text && !selectedImage) || isLoading) return;
    if (!text && selectedImage) text = "What is in this image?";
    var userContent = selectedImage ? [{ type: "text", text: text }, { type: "image_url", image_url: { url: selectedImage } }] : text;
    welcome.style.display = "none";
    createMessage("user", userContent);
    conversation.push({ role: "user", content: userContent });
    clearSelectedImage();
    messageInput.value = "";
    messageInput.style.height = "25px";
    saveDraft();
    saveHistory();
    activeChatController = typeof AbortController !== "undefined" ? new AbortController() : null;
    setLoading(true);
    showTyping();
    var liveMessage = null;
    try {
        var response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: conversation, memories: loadMemories() }),
            signal: activeChatController ? activeChatController.signal : undefined
        });
        if (!response.ok) {
            var errorData = await response.json().catch(function() { return {}; });
            throw new Error(errorData.error || "AI request failed.");
        }

        var data;
        var finalReply = "";
        var selectedUnderlyingModel = "";
        var responseType = response.headers && response.headers.get ? (response.headers.get("content-type") || "") : "";
        if (responseType.indexOf("text/event-stream") !== -1 && response.body && response.body.getReader && window.TextDecoder) {
            // Stream text into a lightweight temporary bubble. Final Markdown/actions
            // are rendered once the stream completes, avoiding expensive mobile rerenders.
            liveMessage = document.createElement("div");
            liveMessage.className = "message assistant";
            var liveLabel = document.createElement("div");
            liveLabel.className = "message-label";
            liveLabel.textContent = "✦ MiniGPT";
            var liveBubble = document.createElement("div");
            liveBubble.className = "message-content";
            var liveText = document.createElement("div");
            liveText.className = "assistant-markdown";
            liveText.textContent = "";
            liveBubble.appendChild(liveText);
            liveMessage.appendChild(liveLabel);
            liveMessage.appendChild(liveBubble);
            messagesContainer.appendChild(liveMessage);
            scrollToBottom();

            var reader = response.body.getReader();
            var decoder = new TextDecoder();
            var streamBuffer = "";
            var streamFinished = false;
            while (!streamFinished) {
                var streamResult = await reader.read();
                streamFinished = streamResult.done;
                if (streamResult.value) streamBuffer += decoder.decode(streamResult.value, { stream: true });
                var eventBoundary;
                while ((eventBoundary = streamBuffer.indexOf("\n\n")) !== -1) {
                    var eventBlock = streamBuffer.slice(0, eventBoundary);
                    streamBuffer = streamBuffer.slice(eventBoundary + 2);
                    var eventLines = eventBlock.split("\n");
                    for (var lineIndex = 0; lineIndex < eventLines.length; lineIndex++) {
                        var eventLine = eventLines[lineIndex];
                        if (eventLine.indexOf("data:") !== 0) continue;
                        var eventData = eventLine.slice(5).trim();
                        if (eventData === "[DONE]") { streamFinished = true; break; }
                        try {
                            var chunkData = JSON.parse(eventData);
                            if (typeof chunkData.model === "string" && chunkData.model) selectedUnderlyingModel = chunkData.model;
                            if (chunkData.error) throw new Error(chunkData.error.message || "The stream failed.");
                            var delta = chunkData.choices && chunkData.choices[0] && chunkData.choices[0].delta;
                            var piece = delta && delta.content;
                            if (typeof piece === "string" && piece) {
                                finalReply += piece;
                                liveText.textContent = finalReply;
                                scrollToBottom();
                            } else if (Array.isArray(piece)) {
                                piece.forEach(function(part) {
                                    if (part && typeof part.text === "string") finalReply += part.text;
                                });
                                liveText.textContent = finalReply;
                                scrollToBottom();
                            }
                        } catch (streamError) {
                            if (streamError && streamError.message && streamError.message !== "Unexpected end of JSON input") throw streamError;
                        }
                    }
                }
            }
            if (streamBuffer.trim()) {
                var tailLines = streamBuffer.split("\n");
                tailLines.forEach(function(tailLine) {
                    if (tailLine.indexOf("data:") !== 0) return;
                    var tailData = tailLine.slice(5).trim();
                    if (!tailData || tailData === "[DONE]") return;
                    try {
                        var tailChunk = JSON.parse(tailData);
                        if (typeof tailChunk.model === "string" && tailChunk.model) selectedUnderlyingModel = tailChunk.model;
                        var tailDelta = tailChunk.choices && tailChunk.choices[0] && tailChunk.choices[0].delta;
                        if (tailDelta && typeof tailDelta.content === "string") finalReply += tailDelta.content;
                    } catch (ignore) {}
                });
            }
            if (liveMessage.parentNode) liveMessage.parentNode.removeChild(liveMessage);
            if (!finalReply.trim()) throw new Error("The AI returned an empty response. Please try again.");
            data = { reply: finalReply, sources: [], model: selectedUnderlyingModel };
        } else {
            // JSON fallback keeps older browsers and non-streaming SAGE responses compatible.
            data = await response.json();
            if (!data.reply) throw new Error("The AI returned an empty response.");
            finalReply = data.reply;
            selectedUnderlyingModel = typeof data.model === "string" ? data.model : "";
        }
        if (Array.isArray(data.sources) && data.sources.length) {
            var sourceLines = data.sources.slice(0, 8).map(function(source) {
                if (!source || typeof source.url !== "string" || (source.url.indexOf("https://") !== 0 && source.url.indexOf("http://") !== 0)) return "";
                var title = typeof source.title === "string" && source.title.trim() ? source.title.trim() : source.url;
                title = title.split("[").join("(").split("]").join(")").split("\n").join(" ").split("\r").join(" ").slice(0, 180);
                var safeUrl = source.url.split(")").join("%29").split(" ").join("%20");
                return "- [" + title + "](" + safeUrl + ")";
            }).filter(Boolean);
            if (sourceLines.length) finalReply += "\n\n**Sources**\n" + sourceLines.join("\n");
        }
        hideTyping();
        var routeLabel = response.headers && response.headers.get ? response.headers.get("X-MiniGPT-Model") : "";
        var modelLabel = selectedUnderlyingModel
            ? "Model used · " + selectedUnderlyingModel
            : (routeLabel ? "Route used · " + routeLabel : "");
        conversation.push({ role: "assistant", content: finalReply, model: modelLabel });
        createMessage("assistant", finalReply, modelLabel);
        saveHistory();
        scrollToBottom();
    } catch (error) {
        hideTyping();
        if (liveMessage && liveMessage.parentNode) liveMessage.parentNode.removeChild(liveMessage);
        if (error && error.name === "AbortError") {
            var stoppedMessage = "Generation stopped. You can send another message whenever you're ready.";
            conversation.push({ role: "assistant", content: stoppedMessage });
            createMessage("assistant", stoppedMessage);
            saveHistory();
            scrollToBottom();
            return;
        }
        var errorBubble = createMessage("assistant", "Sorry! Something went wrong.\n\n" + error.message);
        var retryActions = document.createElement("div");
        retryActions.className = "message-actions";
        var retryButton = document.createElement("button");
        retryButton.type = "button";
        retryButton.className = "retry-message-btn";
        retryButton.textContent = "↻ Try again";
        retryButton.setAttribute("aria-label", "Retry sending your last message");
        retryButton.addEventListener("click", function() {
            if (isLoading || !conversation.length) return;
            var failedMessage = conversation[conversation.length - 1];
            if (!failedMessage || failedMessage.role !== "user") return;
            conversation.pop();
            var userBubbles = messagesContainer.querySelectorAll(".message.user");
            if (userBubbles.length) userBubbles[userBubbles.length - 1].parentNode.removeChild(userBubbles[userBubbles.length - 1]);
            if (errorBubble.parentNode) errorBubble.parentNode.removeChild(errorBubble);
            selectedImage = null;
            if (Array.isArray(failedMessage.content)) {
                var failedImage = failedMessage.content.find(function(part) {
                    return part && part.type === "image_url" && part.image_url && part.image_url.url;
                });
                if (failedImage) selectedImage = failedImage.image_url.url;
            }
            sendMessage(getMessageText(failedMessage.content) || (selectedImage ? "What is in this image?" : ""));
        });
        retryActions.appendChild(retryButton);
        errorBubble.appendChild(retryActions);
        saveHistory();
        scrollToBottom();
    } finally {
        activeChatController = null;
        setLoading(false);
    }
}

function startNewChat() {
    if (isLoading) return;
    saveHistory();
    conversation = [];
    currentChatId = Date.now().toString() + Math.random().toString(36).slice(2, 6);
    currentChatFolderId = activeFolderId;
    messagesContainer.innerHTML = "";
    welcome.style.display = "block";
    messageInput.value = "";
    messageInput.style.height = "25px";
    saveDraft();
    clearSelectedImage();
    closeMenu();
    renderHistory();
    chatArea.scrollTop = 0;
    window.scrollTo(0, 0);
    messageInput.blur();
}

function loadChat(chatId) {
    var chats = loadHistory();
    var selected = chats.find(function(chat) { return chat.id === chatId; });
    if (!selected) return;
    currentChatId = selected.id;
    currentChatFolderId = selected.folderId || null;
    conversation = selected.messages || [];
    messagesContainer.innerHTML = "";
    if (!conversation.length) {
        welcome.style.display = "block";
        chatArea.scrollTop = 0;
        window.scrollTo(0, 0);
    } else {
        welcome.style.display = "none";
        conversation.forEach(function(message) { createMessage(message.role, message.content, message.model || ""); });
        scrollToBottom();
    }
    renderHistory();
}

async function generateImage(prompt, displayPrompt, originalPrompt) {
    prompt = (prompt || "").trim();
    if (!prompt || isLoading) return;
    if (selectedImage) {
        window.alert("Remove the attached photo before creating a new image.");
        return;
    }

    welcome.style.display = "none";
    createMessage("user", displayPrompt || prompt);
    conversation.push({ role: "user", content: displayPrompt || prompt });
    messageInput.value = "";
    messageInput.style.height = "25px";
    saveDraft();
    saveHistory();
    activeChatController = typeof AbortController !== "undefined" ? new AbortController() : null;
    setLoading(true);
    showTyping();

    try {
        var response = await fetch("/api/generate-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: prompt }),
            signal: activeChatController ? activeChatController.signal : undefined
        });
        var data = await response.json().catch(function() { return {}; });
        if (!response.ok || !data.image) {
            throw new Error(data.error || "Image generation failed. Please try again.");
        }

        hideTyping();
        lastGeneratedImagePrompt = originalPrompt || prompt;
        var imageMessage = createMessage("assistant", "");
        var bubble = imageMessage.querySelector(".message-content");
        var imageLink = document.createElement("a");
        imageLink.href = data.image;
        imageLink.target = "_blank";
        imageLink.rel = "noopener";
        imageLink.setAttribute("aria-label", "Open generated image");
        var image = document.createElement("img");
        image.className = "message-image generated-image";
        image.src = data.image;
        image.alt = "AI-generated image: " + prompt.slice(0, 180);
        image.loading = "eager";
        imageLink.appendChild(image);
        bubble.appendChild(imageLink);

        conversation.push({ role: "assistant", content: "" });
        saveHistory();
        scrollToBottom();
    } catch (error) {
        hideTyping();
        var message = error && error.name === "AbortError"
            ? "Image generation was stopped."
            : "Sorry! " + (error && error.message ? error.message : "Image generation failed.");
        conversation.push({ role: "assistant", content: message });
        createMessage("assistant", message);
        saveHistory();
        scrollToBottom();
    } finally {
        activeChatController = null;
        setLoading(false);
    }
}


sendBtn.addEventListener("click", function() {
    if (isLoading) {
        if (activeChatController) activeChatController.abort();
        return;
    }
    sendMessage(messageInput.value);
});

function clearSelectedImage() {
    selectedImage = null;
    imageInput.value = "";
    imagePreviewImg.removeAttribute("src");
    imagePreview.hidden = true;
    attachImageBtn.disabled = false;
}

// The photo control is a real label connected to the file input.
 // Native label activation is more reliable than a scripted file-input click on older iOS Safari.
removeImageBtn.addEventListener("click", clearSelectedImage);
function processImageFile(file) {
    if (!file) return;
    if (!file.type || file.type.indexOf("image/") !== 0) {
        window.alert("Please choose an image file.");
        return;
    }
    if (file.size > 10 * 1024 * 1024) {
        window.alert("Please choose an image smaller than 10 MB.");
        return;
    }
    var reader = new FileReader();
    reader.onload = function() {
        var source = new Image();
        source.onload = function() {
            // Preserve small printed text (especially Bangla) while staying under the API payload limit.
            var maxSide = 1800;
            var scale = Math.min(1, maxSide / Math.max(source.width, source.height));
            var canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(source.width * scale));
            canvas.height = Math.max(1, Math.round(source.height * scale));
            var context = canvas.getContext("2d");
            if (!context) {
                window.alert("This browser could not prepare the image. Please try another photo.");
                return;
            }
            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(source, 0, 0, canvas.width, canvas.height);
            var quality = 0.9;
            selectedImage = canvas.toDataURL("image/jpeg", quality);
            var attempts = 0;
            while (selectedImage.length > 2400000 && attempts < 7) {
                if (quality > 0.72) {
                    quality -= 0.04;
                } else {
                    scale *= 0.88;
                    canvas.width = Math.max(1, Math.round(source.width * scale));
                    canvas.height = Math.max(1, Math.round(source.height * scale));
                    context.fillStyle = "#ffffff";
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    context.drawImage(source, 0, 0, canvas.width, canvas.height);
                    quality = 0.84;
                }
                selectedImage = canvas.toDataURL("image/jpeg", quality);
                attempts += 1;
            }
            if (selectedImage.length > 2500000) {
                selectedImage = null;
                window.alert("This image is too detailed to upload. Please crop it into a smaller section and try again.");
                return;
            }
            imagePreviewImg.src = selectedImage;
            imagePreview.hidden = false;
            attachImageBtn.disabled = false;
        };
        source.onerror = function() { window.alert("This image could not be opened. Try another photo."); };
        source.src = reader.result;
    };
    reader.onerror = function() { window.alert("Could not read this image. Please try again."); };
    reader.readAsDataURL(file);
}

imageInput.addEventListener("change", function() {
    processImageFile(imageInput.files && imageInput.files[0]);
});

messageInput.addEventListener("input", saveDraft);
restoreDraft();

messageInput.addEventListener("paste", function(event) {
    var clipboard = event.clipboardData;
    if (!clipboard) return;
    var imageFile = null;
    if (clipboard.items) {
        for (var i = 0; i < clipboard.items.length; i++) {
            var item = clipboard.items[i];
            if (item && item.type && item.type.indexOf("image/") === 0) {
                imageFile = item.getAsFile();
                if (imageFile) break;
            }
        }
    }
    if (!imageFile && clipboard.files) {
        for (var j = 0; j < clipboard.files.length; j++) {
            if (clipboard.files[j].type && clipboard.files[j].type.indexOf("image/") === 0) {
                imageFile = clipboard.files[j];
                break;
            }
        }
    }
    if (imageFile) {
        event.preventDefault();
        processImageFile(imageFile);
    }
});

var composerShell = document.querySelector(".composer-shell");
if (composerShell) {
    ["dragenter", "dragover"].forEach(function(type) {
        composerShell.addEventListener(type, function(event) {
            event.preventDefault();
            event.stopPropagation();
            composerShell.classList.add("drag-over");
        });
    });
    ["dragleave", "drop"].forEach(function(type) {
        composerShell.addEventListener(type, function(event) {
            event.preventDefault();
            event.stopPropagation();
            composerShell.classList.remove("drag-over");
        });
    });
    composerShell.addEventListener("drop", function(event) {
        var files = event.dataTransfer && event.dataTransfer.files;
        if (!files || !files.length) return;
        for (var i = 0; i < files.length; i++) {
            if (files[i].type && files[i].type.indexOf("image/") === 0) {
                processImageFile(files[i]);
                break;
            }
        }
    });
}
messageInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage(messageInput.value);
    }
});
messageInput.addEventListener("input", function() {
    messageInput.style.height = "25px";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 110) + "px";
});
newChatBtn.addEventListener("click", startNewChat);
menuBtn.addEventListener("click", openMenu);
sidebarClose.addEventListener("click", closeMenu);
sidebarBackdrop.addEventListener("click", closeMenu);
sidebarNewChat.addEventListener("click", startNewChat);

document.querySelectorAll(".suggestion").forEach(function(button) {
    button.addEventListener("click", function() {
        sendMessage(button.getAttribute("data-prompt"));
    });
});

if (createFolderBtn) createFolderBtn.addEventListener("click", createFolder);
if (memoryOpenBtn) memoryOpenBtn.addEventListener("click", openMemoryManager);
if (memoryClose) memoryClose.addEventListener("click", closeMemoryManager);
if (memoryBackdrop) memoryBackdrop.addEventListener("click", function(event) {
    if (event.target === memoryBackdrop) closeMemoryManager();
});
function addVoiceTranscript(transcript) {
    if (!transcript) return;
    var current = messageInput.value.replace(/^\\s+|\\s+$/g, "");
    messageInput.value = current ? current + " " + transcript : transcript;
    messageInput.style.height = "25px";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 110) + "px";
    messageInput.focus();
}
function importAudioFile(file) {
    if (!file) return;
    if (!file.type || file.type.indexOf("audio/") !== 0) {
        window.alert("Please choose an audio file.");
        audioInput.value = "";
        return;
    }
    if (file.size > 12 * 1024 * 1024) {
        window.alert("Please choose an audio file smaller than 12 MB.");
        audioInput.value = "";
        return;
    }
    var extension = (file.name.split(".").pop() || "").toLowerCase();
    var formats = { mp3:"mp3", wav:"wav", m4a:"m4a", aac:"aac", ogg:"ogg", flac:"flac", webm:"webm" };
    var format = formats[extension];
    if (!format) {
        window.alert("This audio format is not supported. Try MP3, M4A, WAV, or AAC.");
        audioInput.value = "";
        return;
    }
    voiceBtn.disabled = true;
    voiceBtn.textContent = "…";
    var reader = new FileReader();
    reader.onload = function() {
        var dataUrl = String(reader.result || "");
        var base64 = dataUrl.indexOf(",") >= 0 ? dataUrl.split(",")[1] : "";
        fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audio: base64, format: format })
        }).then(function(response) {
            return response.json().then(function(data) {
                if (!response.ok) throw new Error(data.error || "Audio transcription failed.");
                return data;
            });
        }).then(function(data) {
            if (!data.text) throw new Error("No speech was detected in that recording.");
            addVoiceTranscript(data.text);
        }).catch(function(error) {
            window.alert(error.message || "Could not transcribe this audio.");
        }).then(function() {
            voiceBtn.disabled = false;
            voiceBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/></svg>';
            audioInput.value = "";
        });
    };
    reader.onerror = function() {
        voiceBtn.disabled = false;
        window.alert("Could not read this audio file.");
    };
    reader.readAsDataURL(file);
}
if (voiceBtn) voiceBtn.addEventListener("click", function() {
    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        var recognition = new SpeechRecognition();
        recognition.lang = "bn-BD";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        voiceBtn.disabled = true;
        voiceBtn.textContent = "…";
        recognition.onresult = function(event) {
            if (event.results && event.results[0] && event.results[0][0]) addVoiceTranscript(event.results[0][0].transcript);
        };
        recognition.onerror = function() { window.alert("Live voice input failed. You can import a recording instead."); };
        recognition.onend = function() {
            voiceBtn.disabled = false;
            voiceBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/></svg>';
        };
        recognition.start();
    } else {
        // Older iOS Safari does not support Web Speech Recognition.
        // Focus the composer so the user can use iPhone keyboard dictation;
        // do not open an audio file picker that looks like the image picker.
        if (messageInput) {
            messageInput.focus();
            messageInput.setAttribute("placeholder", "Use the microphone on your iPhone keyboard to dictate…");
            window.setTimeout(function() {
                messageInput.setAttribute("placeholder", "Ask anything, explore an idea...");
            }, 4500);
        }
    }
});
if (audioInput) audioInput.addEventListener("change", function() {
    importAudioFile(audioInput.files && audioInput.files[0]);
});
if (memoryForm) memoryForm.addEventListener("submit", function(event) {
    event.preventDefault();
    var value = memoryInput.value.replace(/^\s+|\s+$/g, "").slice(0, 240);
    if (!value) return;
    var memories = loadMemories();
    if (memories.some(function(item) { return item.toLowerCase() === value.toLowerCase(); })) {
        window.alert("That memory is already saved.");
        return;
    }
    if (memories.length >= 20) {
        window.alert("You can save up to 20 memories. Delete one to add another.");
        return;
    }
    memories.push(value);
    saveMemories(memories);
    memoryInput.value = "";
    renderMemories();
});
renderHistory();
console.log("MiniGPT initialized successfully!");

// Subtle ambient spotlight that follows a mouse on desktop.
// Disabled on touch devices and when reduced motion is requested.
(function initAmbientPointerGlow() {
    if (!window.matchMedia) return;
    var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;
    var glow = document.createElement("div");
    glow.id = "mini-pointer-glow";
    glow.setAttribute("aria-hidden", "true");
    document.body.appendChild(glow);
    var framePending = false;
    var latestX = 0;
    var latestY = 0;
    document.addEventListener("pointermove", function(event) {
        latestX = event.clientX;
        latestY = event.clientY;
        if (framePending) return;
        framePending = true;
        window.requestAnimationFrame(function() {
            glow.style.transform = "translate3d(" + latestX + "px," + latestY + "px,0)";
            glow.classList.add("is-visible");
            framePending = false;
        });
    }, { passive: true });
    document.addEventListener("pointerleave", function() {
        glow.classList.remove("is-visible");
    });
})();

// Neural constellation background: lightweight canvas, pauses in hidden tabs,
// and uses fewer nodes on phones to keep older devices responsive.
(function initNeuralConstellation() {
    if (!window.matchMedia || !window.requestAnimationFrame) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var canvas = document.createElement("canvas");
    canvas.id = "neural-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) {
        canvas.parentNode.removeChild(canvas);
        return;
    }
    var mobile = window.matchMedia("(max-width: 700px)").matches;
    var points = [];
    var width = 0;
    var height = 0;
    var frame = 0;
    var running = false;
    var pointer = { x: -1000, y: -1000 };
    var count = mobile ? 13 : 27;
    var linkDistance = mobile ? 105 : 145;

    function resize() {
        var ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        canvas.style.width = width + "px";
        canvas.style.height = height + "px";
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        points = [];
        for (var i = 0; i < count; i++) {
            points.push({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - .5) * (mobile ? .22 : .34),
                vy: (Math.random() - .5) * (mobile ? .22 : .34),
                r: Math.random() * 1.3 + .7
            });
        }
    }
    function draw() {
        if (!running) return;
        ctx.clearRect(0, 0, width, height);
        for (var i = 0; i < points.length; i++) {
            var p = points[i];
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < -8 || p.x > width + 8) p.vx *= -1;
            if (p.y < -8 || p.y > height + 8) p.vy *= -1;
            if (!mobile) {
                var dxp = p.x - pointer.x;
                var dyp = p.y - pointer.y;
                var distanceToPointer = Math.sqrt(dxp * dxp + dyp * dyp);
                if (distanceToPointer < 125 && distanceToPointer > 0) {
                    p.x += dxp / distanceToPointer * .28;
                    p.y += dyp / distanceToPointer * .28;
                }
            }
            for (var j = i + 1; j < points.length; j++) {
                var q = points[j];
                var dx = p.x - q.x;
                var dy = p.y - q.y;
                var distance = Math.sqrt(dx * dx + dy * dy);
                if (distance < linkDistance) {
                    var alpha = (1 - distance / linkDistance) * (mobile ? .16 : .23);
                    ctx.strokeStyle = "rgba(190,105,128," + alpha + ")";
                    ctx.lineWidth = .7;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(q.x, q.y);
                    ctx.stroke();
                }
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(224,160,177," + (mobile ? .38 : .56) + ")";
            ctx.fill();
        }
        frame = window.requestAnimationFrame(draw);
    }
    function start() {
        if (running || document.hidden) return;
        running = true;
        frame = window.requestAnimationFrame(draw);
    }
    function stop() {
        running = false;
        if (frame) window.cancelAnimationFrame(frame);
    }
    window.addEventListener("resize", resize, { passive: true });
    if (!mobile) {
        document.addEventListener("pointermove", function(event) {
            pointer.x = event.clientX;
            pointer.y = event.clientY;
        }, { passive: true });
        document.addEventListener("pointerleave", function() {
            pointer.x = -1000;
            pointer.y = -1000;
        });
    }
    document.addEventListener("visibilitychange", function() {
        if (document.hidden) stop();
        else start();
    });
    resize();
    start();
})();

// Let the welcome AI core gently tilt toward a desktop pointer.
(function initAICoreTilt() {
    var core = document.getElementById("aiCore");
    var stage = document.getElementById("aiCoreStage");
    if (!core || !stage || !window.matchMedia) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    stage.addEventListener("pointermove", function(event) {
        var rect = stage.getBoundingClientRect();
        var x = (event.clientX - rect.left) / rect.width - .5;
        var y = (event.clientY - rect.top) / rect.height - .5;
        core.style.animation = "none";
        core.style.transform = "translateY(-2px) rotateX(" + (-y * 22) + "deg) rotateY(" + (x * 24) + "deg)";
    }, { passive: true });
    stage.addEventListener("pointerleave", function() {
        core.style.animation = "";
        core.style.transform = "";
    });
})();
