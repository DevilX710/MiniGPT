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

var conversation = [];
var isLoading = false;
var STORAGE_KEY = "minigpt_chats";
var currentChatId = Date.now().toString();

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
        title: firstUserMessage ? firstUserMessage.content.slice(0, 42) : "New conversation",
        messages: conversation,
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
    var chats = loadHistory();
    historyList.innerHTML = "";
    if (!chats.length) {
        var empty = document.createElement("div");
        empty.className = "history-empty";
        empty.textContent = "Your conversations will appear here.";
        historyList.appendChild(empty);
        return;
    }
    chats.forEach(function(chat) {
        var item = document.createElement("button");
        item.className = "history-item" + (chat.id === currentChatId ? " active" : "");
        item.textContent = chat.title || (chat.messages && chat.messages[0] ? chat.messages[0].content.slice(0, 42) : "Conversation");
        item.setAttribute("type", "button");
        item.addEventListener("click", function() {
            loadChat(chat.id);
            closeMenu();
        });
        historyList.appendChild(item);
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
        copyBtn.addEventListener("click", function() { copyText(content, copyBtn); });
        actions.appendChild(copyBtn);
        message.appendChild(actions);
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
    sendBtn.disabled = state;
    sendBtn.innerHTML = state ? "…" : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
}

async function sendMessage(text) {
    text = text.trim();
    if (!text || isLoading) return;
    welcome.style.display = "none";
    createMessage("user", text);
    conversation.push({ role: "user", content: text });
    messageInput.value = "";
    messageInput.style.height = "25px";
    saveHistory();
    setLoading(true);
    showTyping();
    try {
        var response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: conversation })
        });
        var data = await response.json();
        if (!response.ok) throw new Error(data.error || "AI request failed.");
        if (!data.reply) throw new Error("The AI returned an empty response.");
        hideTyping();
        conversation.push({ role: "assistant", content: data.reply });
        createMessage("assistant", data.reply);
        saveHistory();
        scrollToBottom();
    } catch (error) {
        hideTyping();
        createMessage("assistant", "Sorry! Something went wrong.\n\n" + error.message + "\n\nPlease try again.");
        conversation.pop();
        saveHistory();
        scrollToBottom();
    } finally {
        setLoading(false);
    }
}

function startNewChat() {
    if (isLoading) return;
    saveHistory();
    conversation = [];
    currentChatId = Date.now().toString() + Math.random().toString(36).slice(2, 6);
    messagesContainer.innerHTML = "";
    welcome.style.display = "block";
    messageInput.value = "";
    messageInput.style.height = "25px";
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
    conversation = selected.messages || [];
    messagesContainer.innerHTML = "";
    if (!conversation.length) {
        welcome.style.display = "block";
        chatArea.scrollTop = 0;
        window.scrollTo(0, 0);
    } else {
        welcome.style.display = "none";
        conversation.forEach(function(message) { createMessage(message.role, message.content); });
        scrollToBottom();
    }
    renderHistory();
}

sendBtn.addEventListener("click", function() { sendMessage(messageInput.value); });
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

renderHistory();
console.log("MiniGPT initialized successfully!");
