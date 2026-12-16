
var chatArea = document.getElementById("chatArea");
var messagesContainer = document.getElementById("messages");
var welcome = document.getElementById("welcome");
var messageInput = document.getElementById("messageInput");
var sendBtn = document.getElementById("sendBtn");
var newChatBtn = document.getElementById("newChatBtn");

var conversation = [];
var isLoading = false;

var STORAGE_KEY = "minigpt_chats";
var currentChatId = Date.now().toString();

function loadHistory() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch (error) {
        return [];
    }
}

function saveHistory() {
    var chats = loadHistory();

    var existing = chats.findIndex(function(chat) {
        return chat.id === currentChatId;
    });

    var chatData = {
        id: currentChatId,
        messages: conversation,
        updated: Date.now()
    };

    if (existing >= 0) {
        chats[existing] = chatData;
    } else if (conversation.length > 0) {
        chats.push(chatData);
    }

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch (error) {
        console.log("Could not save chat history.");
    }
}

function scrollToBottom() {
    chatArea.scrollTop = chatArea.scrollHeight;
}

function createMessage(role, content) {
    var message = document.createElement("div");
    message.className = "message " + role;

    var label = document.createElement("div");
    label.className = "message-label";
    label.textContent = role === "user" ? "You" : "✦ MiniGPT";

    var bubble = document.createElement("div");
    bubble.className = "message-content";
    bubble.textContent = content;

    message.appendChild(label);
    message.appendChild(bubble);

    if (role === "assistant") {
        var actions = document.createElement("div");
        actions.className = "message-actions";

        var copyBtn = document.createElement("button");
        copyBtn.textContent = "Copy";

        copyBtn.addEventListener("click", function() {
            copyText(content, copyBtn);
        });

        actions.appendChild(copyBtn);
        message.appendChild(actions);
    }

    messagesContainer.appendChild(message);
    scrollToBottom();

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

    setTimeout(function() {
        button.textContent = "Copy";
    }, 1800);
}

function showTyping() {
    var typing = document.createElement("div");
    typing.className = "typing";
    typing.id = "typingIndicator";
    typing.textContent = "✦ MiniGPT is thinking...";
    messagesContainer.appendChild(typing);
    scrollToBottom();
}

function hideTyping() {
    var typing = document.getElementById("typingIndicator");

    if (typing) {
        typing.remove();
    }
}

function setLoading(state) {
    isLoading = state;
    sendBtn.disabled = state;
    sendBtn.textContent = state ? "…" : "↑";
}

async function sendMessage(text) {
    text = text.trim();

    if (!text || isLoading) return;

    welcome.style.display = "none";

    createMessage("user", text);

    conversation.push({
        role: "user",
        content: text
    });

    messageInput.value = "";
    messageInput.style.height = "25px";

    saveHistory();

    setLoading(true);
    showTyping();

    try {
        var response = await fetch("/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: conversation
            })
        });

        var data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "AI request failed.");
        }

        if (!data.reply) {
            throw new Error("The AI returned an empty response.");
        }

        hideTyping();

        conversation.push({
            role: "assistant",
            content: data.reply
        });

        createMessage("assistant", data.reply);
        saveHistory();

    } catch (error) {
        hideTyping();

        var errorMessage =
            "Sorry! Something went wrong.\n\n" +
            error.message +
            "\n\nPlease try again.";

        createMessage("assistant", errorMessage);

        conversation.pop();
        saveHistory();

    } finally {
        setLoading(false);
        messageInput.focus();
    }
}

function startNewChat() {
    if (isLoading) return;

    saveHistory();

    conversation = [];
    currentChatId = Date.now().toString();

    messagesContainer.innerHTML = "";
    welcome.style.display = "flex";
    messageInput.value = "";

    scrollToBottom();
}

function loadChat(chatId) {
    var chats = loadHistory();

    var selected = chats.find(function(chat) {
        return chat.id === chatId;
    });

    if (!selected) return;

    currentChatId = selected.id;
    conversation = selected.messages || [];

    messagesContainer.innerHTML = "";

    if (conversation.length === 0) {
        welcome.style.display = "flex";
    } else {
        welcome.style.display = "none";

        conversation.forEach(function(message) {
            createMessage(message.role, message.content);
        });
    }
}

// Send button
sendBtn.addEventListener("click", function() {
    sendMessage(messageInput.value);
});

// Enter to send
messageInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage(messageInput.value);
    }
});

// Auto resize input
messageInput.addEventListener("input", function() {
    messageInput.style.height = "25px";
    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 110) + "px";
});

// New conversation
newChatBtn.addEventListener("click", startNewChat);

// Suggested prompts
document.querySelectorAll(".suggestion").forEach(function(button) {
    button.addEventListener("click", function() {
        sendMessage(button.getAttribute("data-prompt"));
    });
});

console.log("MiniGPT initialized successfully!");
