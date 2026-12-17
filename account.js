/* MiniGPT accounts + private cloud chat sync. iOS 12-friendly, no framework. */
(function () {
    var SUPABASE_URL = "https://thohehmsxvyperpwfngm.supabase.co";
    var SUPABASE_KEY = "sb_publishable_FrMDQr-nMjskm8p61t79qQ_zbxE3Fl2";
    var AUTH_REDIRECT_URL = "https://minigpt.pages.dev/";
    var SESSION_KEY = "minigpt_supabase_session";
    var session = readSession();
    var currentUser = session && session.user ? session.user : null;
    var mode = "signin";

    function migrateLegacyHistory() {
        try {
            var legacy = localStorage.getItem("minigpt_chats");
            var destination = currentUser ? "minigpt_chats_user_" + currentUser.id : "minigpt_chats_guest";
            if (!legacy || localStorage.getItem(destination)) return;
            var chats = JSON.parse(legacy);
            if (!Array.isArray(chats)) return;
            if (currentUser) {
                chats.forEach(function (chat) { chat.legacyLocalOnly = true; });
            }
            localStorage.setItem(destination, JSON.stringify(chats));
        } catch (e) {}
    }
    migrateLegacyHistory();

    function setStorageScope() {
        if (typeof STORAGE_KEY !== "undefined") {
            STORAGE_KEY = currentUser ? "minigpt_chats_user_" + currentUser.id : "minigpt_chats_guest";
        }
    }
    setStorageScope();
    var syncQueue = Promise.resolve();
    var remoteIds = {};
    var syncedCounts = {};

    var accountBtn = document.getElementById("accountBtn");
    var accountBackdrop = document.getElementById("accountBackdrop");
    var accountClose = document.getElementById("accountClose");
    var authForm = document.getElementById("authForm");
    var authEmail = document.getElementById("authEmail");
    var authPassword = document.getElementById("authPassword");
    var authSubmit = document.getElementById("authSubmit");
    var authModeToggle = document.getElementById("authModeToggle");
    var authForgotBtn = document.getElementById("authForgotBtn");
    var authResendBtn = document.getElementById("authResendBtn");
    var authMessage = document.getElementById("authMessage");
    var authFormPanel = document.getElementById("authFormPanel");
    var accountUserPanel = document.getElementById("accountUserPanel");
    var accountEmail = document.getElementById("accountEmail");
    var accountSignOut = document.getElementById("accountSignOut");

    function readSession() {
        try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
        catch (e) { return null; }
    }
    function storeSession(value) {
        var previousUserId = currentUser && currentUser.id ? currentUser.id : null;
        session = value;
        currentUser = value && value.user ? value.user : null;
        var nextUserId = currentUser && currentUser.id ? currentUser.id : null;
        if (previousUserId !== nextUserId) {
            remoteIds = {};
            syncedCounts = {};
            syncQueue = Promise.resolve();
            if (typeof conversation !== "undefined") conversation = [];
            if (typeof messagesContainer !== "undefined") messagesContainer.innerHTML = "";
            if (typeof welcome !== "undefined") welcome.style.display = "block";
            if (typeof messageInput !== "undefined") {
                messageInput.value = "";
                messageInput.style.height = "25px";
            }
            if (typeof clearSelectedImage === "function") clearSelectedImage();
            if (typeof currentChatId !== "undefined") currentChatId = Date.now().toString() + Math.random().toString(36).slice(2, 6);
        }
        setStorageScope();
        try {
            if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
            else localStorage.removeItem(SESSION_KEY);
        } catch (e) {}
        updateAccountUI();
    }
    function updateAccountUI() {
        if (currentUser) {
            var email = currentUser.email || "Your account";
            accountBtn.textContent = email.charAt(0).toUpperCase();
            accountBtn.setAttribute("aria-label", "Account: " + email);
            accountEmail.textContent = email;
            authFormPanel.hidden = true;
            accountUserPanel.hidden = false;
        } else {
            accountBtn.textContent = "Sign in";
            accountBtn.setAttribute("aria-label", "Sign in");
            authFormPanel.hidden = false;
            accountUserPanel.hidden = true;
        }
    }
    function showMessage(message, isError) {
        authMessage.textContent = message || "";
        authMessage.className = "auth-message" + (isError ? " is-error" : " is-success");
    }
    function showModal() {
        updateAccountUI();
        showMessage("", false);
        accountBackdrop.hidden = false;
        document.body.classList.add("account-open");
    }
    function hideModal() {
        accountBackdrop.hidden = true;
        document.body.classList.remove("account-open");
    }
    function setMode(nextMode) {
        mode = nextMode;
        var resetMode = mode === "reset";
        document.getElementById("authHeading").textContent = mode === "signup" ? "Create your account" : (resetMode ? "Choose a new password" : "Welcome back");
        document.getElementById("authSubheading").textContent = mode === "signup" ? "Save your conversations across devices." : (resetMode ? "Set a new password for your account." : "Sign in to continue your workspace.");
        authSubmit.textContent = mode === "signup" ? "Create account" : (resetMode ? "Update password" : "Sign in");
        authModeToggle.textContent = mode === "signup" ? "Already have an account? Sign in" : "New to MiniGPT? Create account";
        authPassword.autocomplete = mode === "signup" || resetMode ? "new-password" : "current-password";
        var emailLabel = document.querySelector('label[for="authEmail"]');
        var passwordLabel = document.querySelector('label[for="authPassword"]');
        authEmail.hidden = resetMode;
        authEmail.required = !resetMode;
        if (emailLabel) emailLabel.hidden = resetMode;
        if (passwordLabel) passwordLabel.textContent = resetMode ? "New password" : "Password";
        authPassword.placeholder = resetMode ? "Enter your new password" : "At least 6 characters";
        authModeToggle.hidden = resetMode;
        if (authForgotBtn) authForgotBtn.hidden = mode !== "signin";
        if (authResendBtn) authResendBtn.hidden = mode !== "signin";
        showMessage("", false);
    }
    function parseResponse(response) {
        return response.text().then(function (raw) {
            var data = {};
            try { data = raw ? JSON.parse(raw) : {}; } catch (e) {}
            if (!response.ok) {
                var rawMessage = data.msg || data.message || data.error_description || data.error || "Request failed (" + response.status + ").";
                var combinedMessage = rawMessage + " " + (data.error_code || "");
                var message = rawMessage;
                if (/525|unauthorized ip address/i.test(combinedMessage)) {
                    message = "Brevo blocked the SMTP connection because its sending IP is not authorized. In Brevo, open Settings → Security → Authorized IPs and review the blocked IP. Only authorize the server IP if Brevo identifies it as the trusted Supabase connection; your home IP is not the right one.";
                } else if (/only request this after\s*30 seconds|after 30 seconds/i.test(rawMessage)) {
                    message = "Please wait 30 seconds before requesting another confirmation email. This is a temporary resend cooldown, not the overall SMTP sending limit.";
                } else if (/email rate limit exceeded|over_email_send_rate_limit/i.test(combinedMessage)) {
                    message = "The email provider rate limit was reached. Wait before retrying. If this continues, check Supabase Auth SMTP settings and the provider's delivery logs.";
                }
                var error = new Error(message);
                error.code = data.error_code || "";
                error.status = response.status;
                throw error;
            }
            return data;
        });
    }
    function authRequest(path, body, accessToken, method) {
        var headers = { "Content-Type": "application/json", "apikey": SUPABASE_KEY };
        if (accessToken) headers.Authorization = "Bearer " + accessToken;
        return fetch(SUPABASE_URL + "/auth/v1/" + path, {
            method: method || "POST",
            headers: headers,
            body: (method || "POST") === "GET" ? undefined : JSON.stringify(body || {})
        }).then(parseResponse);
    }
    function saveAuthSession(data) {
        if (!data || !data.access_token || !data.user) return false;
        var value = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
            user: data.user
        };
        storeSession(value);
        return true;
    }
    function refreshSession() {
        if (!session || !session.refresh_token) return Promise.reject(new Error("Please sign in again."));
        return authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token })
            .then(function (data) {
                if (!saveAuthSession(data)) throw new Error("Your session expired. Please sign in again.");
                return session;
            })
            .catch(function (error) {
                storeSession(null);
                throw error;
            });
    }
    function ensureFreshSession() {
        if (!session || !session.access_token) return Promise.reject(new Error("Please sign in to sync chats."));
        if (session.expires_at && session.expires_at < Math.floor(Date.now() / 1000) + 60) {
            return refreshSession();
        }
        return Promise.resolve(session);
    }
    function apiRequest(path, options) {
        options = options || {};
        return ensureFreshSession().then(function () {
            var headers = {
                "apikey": SUPABASE_KEY,
                "Authorization": "Bearer " + session.access_token,
                "Content-Type": "application/json"
            };
            if (options.prefer) headers.Prefer = options.prefer;
            return fetch(SUPABASE_URL + "/rest/v1/" + path, {
                method: options.method || "GET",
                headers: headers,
                body: options.body ? JSON.stringify(options.body) : undefined
            }).then(parseResponse);
        });
    }
    function saveLocalChatMeta(chatId, remoteId) {
        var chats = loadHistory();
        for (var i = 0; i < chats.length; i++) {
            if (chats[i].id === chatId) {
                chats[i].remoteId = remoteId;
                break;
            }
        }
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats)); } catch (e) {}
    }
    function syncChat(chat, ownerId) {
        if (!session || !currentUser || currentUser.id !== ownerId || !chat || !chat.messages) return Promise.resolve();
        var remoteId = chat.remoteId || remoteIds[chat.id];
        var create = remoteId ? Promise.resolve(remoteId) : apiRequest("conversations?select=id", {
            method: "POST",
            prefer: "return=representation",
            body: [{ user_id: currentUser.id, title: chat.title || "New chat" }]
        }).then(function (rows) {
            if (!session || !currentUser || currentUser.id !== ownerId) return null;
            if (!rows || !rows[0] || !rows[0].id) throw new Error("Could not create cloud conversation.");
            remoteIds[chat.id] = rows[0].id;
            saveLocalChatMeta(chat.id, rows[0].id);
            return rows[0].id;
        });
        return create.then(function (id) {
            if (!id || !session || !currentUser || currentUser.id !== ownerId) return null;
            var synced = syncedCounts[chat.id] || 0;
            var newMessages = chat.messages.slice(synced);
            if (!newMessages.length) return null;
            var rows = newMessages.map(function (message) {
                return {
                    conversation_id: id,
                    user_id: ownerId,
                    role: message.role,
                    content: message.content
                };
            });
            return apiRequest("messages", { method: "POST", body: rows, prefer: "return=minimal" })
                .then(function () { syncedCounts[chat.id] = synced + newMessages.length; });
        }).then(function () {
            if (!session || !currentUser || currentUser.id !== ownerId) return null;
            var id = remoteIds[chat.id] || remoteId;
            if (id) {
                return apiRequest("conversations?id=eq." + encodeURIComponent(id), {
                    method: "PATCH",
                    body: { title: chat.title || "New chat", updated_at: new Date().toISOString() },
                    prefer: "return=minimal"
                });
            }
        });
    }
    function queueSync(chat) {
        if (!session || !chat) return;
        var ownerId = currentUser.id;
        var snapshot;
        try { snapshot = JSON.parse(JSON.stringify(chat)); } catch (e) { return; }
        syncQueue = syncQueue.then(function () {
            if (!session || !currentUser || currentUser.id !== ownerId) return null;
            return syncChat(snapshot, ownerId);
        })
            .catch(function (error) {
                console.warn("MiniGPT cloud sync:", error.message);
                showMessage("Chat saved on this device. Cloud sync will retry when you are online.", true);
            });
    }
    function loadCloudChats() {
        if (!session || !currentUser) return Promise.resolve();
        var ownerId = currentUser.id;
        return apiRequest("conversations?select=id,title,updated_at,created_at&order=updated_at.desc&limit=40")
            .then(function (cloudChats) {
                if (!session || !currentUser || currentUser.id !== ownerId) return;
                var localChats = loadHistory();
                var merged = localChats.slice();
                var chain = Promise.resolve();
                (cloudChats || []).forEach(function (cloud) {
                    chain = chain.then(function () {
                        if (!session || !currentUser || currentUser.id !== ownerId) return null;
                        return apiRequest("messages?select=role,content,created_at&conversation_id=eq." +
                            encodeURIComponent(cloud.id) + "&order=created_at.asc&limit=200")
                            .then(function (rows) {
                                if (!session || !currentUser || currentUser.id !== ownerId) return;
                                var existing = null;
                                for (var i = 0; i < merged.length; i++) {
                                    if (merged[i].remoteId === cloud.id) { existing = merged[i]; break; }
                                }
                                var id = existing ? existing.id : "cloud-" + cloud.id;
                                var chat = {
                                    id: id,
                                    remoteId: cloud.id,
                                    title: cloud.title || "Conversation",
                                    messages: (rows || []).map(function (row) { return { role: row.role, content: row.content }; }),
                                    updated: new Date(cloud.updated_at || cloud.created_at).getTime()
                                };
                                remoteIds[id] = cloud.id;
                                syncedCounts[id] = chat.messages.length;
                                var replaced = false;
                                for (var j = 0; j < merged.length; j++) {
                                    if (merged[j].id === id) { merged[j] = chat; replaced = true; break; }
                                }
                                if (!replaced) merged.push(chat);
                            });
                    });
                });
                return chain.then(function () {
                    if (!session || !currentUser || currentUser.id !== ownerId) return;
                    merged.sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
                    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged.slice(0, 40))); } catch (e) {}
                    renderHistory();
                    var current = loadHistory().filter(function (chat) { return !chat.remoteId && !chat.legacyLocalOnly; });
                    current.forEach(queueSync);
                });
            });
    }

    var previousSaveHistory = window.saveHistory;
    window.saveHistory = function () {
        if (previousSaveHistory) previousSaveHistory();
        if (!session || !currentUser) return;
        var chats = loadHistory();
        for (var i = 0; i < chats.length; i++) {
            if (chats[i].id === currentChatId) {
                if (remoteIds[currentChatId]) {
                    chats[i].remoteId = remoteIds[currentChatId];
                    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats)); } catch (e) {}
                }
                queueSync(chats[i]);
                break;
            }
        }
    };

    accountBtn.addEventListener("click", showModal);
    accountClose.addEventListener("click", hideModal);
    accountBackdrop.addEventListener("click", function (event) {
        if (event.target === accountBackdrop) hideModal();
    });
    authModeToggle.addEventListener("click", function () {
        setMode(mode === "signin" ? "signup" : "signin");
    });
    authForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var email = authEmail.value.replace(/^\s+|\s+$/g, "").toLowerCase();
        var password = authPassword.value;
        if ((mode !== "reset" && !email) || !password) {
            showMessage(mode === "reset" ? "Enter your new password." : "Enter your email and password.", true);
            return;
        }
        if (password.length < 6) { showMessage("Password must be at least 6 characters.", true); return; }
        authSubmit.disabled = true;
        authSubmit.textContent = mode === "signup" ? "Creating account…" : (mode === "reset" ? "Updating password…" : "Signing in…");
        var request = mode === "signup"
            ? authRequest("signup?redirect_to=" + encodeURIComponent(AUTH_REDIRECT_URL), { email: email, password: password })
            : (mode === "reset"
                ? authRequest("user", { password: password }, session && session.access_token, "PUT")
                : authRequest("token?grant_type=password", { email: email, password: password }));
        request.then(function (data) {
            if (mode === "reset") {
                var resetSession = session;
                storeSession(null);
                setMode("signin");
                updateAccountUI();
                showMessage("Password updated. Sign in with your new password.", false);
                if (resetSession && resetSession.access_token) {
                    authRequest("logout", {}, resetSession.access_token).catch(function () {});
                }
                return;
            }
            if (saveAuthSession(data)) {
                showMessage("You're signed in. Loading your chats…", false);
                return loadCloudChats().then(function () {
                    hideModal();
                    renderHistory();
                });
            }
            if (mode === "signup") {
                setMode("signin");
                if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                    showMessage("An account with this email already exists. Please sign in.", true);
                } else {
                    showMessage("Account created! Check your email to confirm it, then sign in.", false);
                }
            } else {
                showMessage("Sign in did not return a session. Please try again.", true);
            }
        }).catch(function (error) {
            var message = error.message || "Could not complete that request.";
            if (/invalid login credentials/i.test(message)) {
                message = "Email or password is incorrect. If you just created this account, confirm your email first.";
            } else if (/email not confirmed/i.test(message)) {
                message = "Please confirm your email address before signing in. You can request another confirmation email below.";
            }
            showMessage(message, true);
        }).then(function () {
            authSubmit.disabled = false;
            authSubmit.textContent = mode === "signup" ? "Create account" : (mode === "reset" ? "Update password" : "Sign in");
        });
    });
    if (authForgotBtn) {
        authForgotBtn.addEventListener("click", function () {
            var email = authEmail.value.replace(/^\s+|\s+$/g, "").toLowerCase();
            if (!email) {
                showMessage("Enter your account email first.", true);
                authEmail.focus();
                return;
            }
            authForgotBtn.disabled = true;
            authForgotBtn.textContent = "Requesting…";
            authRequest("recover?redirect_to=" + encodeURIComponent(AUTH_REDIRECT_URL), { email: email })
                .then(function () {
                    showMessage("If an account exists for that email, a password reset link has been requested.", false);
                })
                .catch(function (error) {
                    showMessage(error.message || "Could not request a password reset.", true);
                })
                .then(function () {
                    authForgotBtn.disabled = false;
                    authForgotBtn.textContent = "Forgot password?";
                });
        });
    }

    if (authResendBtn) {
        authResendBtn.addEventListener("click", function () {
            var email = authEmail.value.replace(/^\s+|\s+$/g, "").toLowerCase();
            if (!email) {
                showMessage("Enter your email address first.", true);
                authEmail.focus();
                return;
            }
            authResendBtn.disabled = true;
            authResendBtn.textContent = "Sending…";
            authRequest("resend", { type: "signup", email: email })
                .then(function () {
                    showMessage("If this account is awaiting confirmation, a new email has been requested.", false);
                })
                .catch(function (error) {
                    showMessage(error.message || "Could not request a confirmation email.", true);
                })
                .then(function () {
                    authResendBtn.disabled = false;
                    authResendBtn.textContent = "Resend confirmation email";
                });
        });
    }

    accountSignOut.addEventListener("click", function () {
        var oldSession = session;
        storeSession(null);
        hideModal();
        showMessage("", false);
        renderHistory();
        if (oldSession && oldSession.access_token) {
            authRequest("logout", {}, oldSession.access_token).catch(function () {});
        }
    });

    function handleAuthRedirect() {
        var hash = window.location.hash || "";
        var query = window.location.search || "";
        var params = new URLSearchParams(hash.charAt(0) === "#" ? hash.slice(1) : hash);
        var queryParams = new URLSearchParams(query.charAt(0) === "?" ? query.slice(1) : query);
        var redirectError = params.get("error_description") || queryParams.get("error_description") || params.get("error") || queryParams.get("error");
        if (redirectError) {
            showModal();
            showMessage(decodeURIComponent(redirectError.replace(/\+/g, " ")), true);
            return Promise.resolve(true);
        }
        if (hash.indexOf("access_token=") === -1) return Promise.resolve(false);
        var accessToken = params.get("access_token");
        var redirectType = params.get("type") || "";
        if (!accessToken) return Promise.resolve(false);

        return fetch(SUPABASE_URL + "/auth/v1/user", {
            method: "GET",
            headers: {
                "apikey": SUPABASE_KEY,
                "Authorization": "Bearer " + accessToken
            }
        }).then(parseResponse).then(function (user) {
            saveAuthSession({
                access_token: accessToken,
                refresh_token: params.get("refresh_token"),
                expires_in: parseInt(params.get("expires_in") || "3600", 10),
                user: user
            });
            if (window.history && window.history.replaceState) {
                window.history.replaceState(null, document.title, window.location.pathname + window.location.search);
            }
            if (redirectType === "recovery") {
                setMode("reset");
                showModal();
                authFormPanel.hidden = false;
                accountUserPanel.hidden = true;
                showMessage("Email verified. Enter your new password below.", false);
                return true;
            }
            return loadCloudChats().then(function () {
                showMessage("Email confirmed. You're signed in.", false);
                hideModal();
                return true;
            });
        });
    }

    setMode("signin");
    updateAccountUI();
    handleAuthRedirect().then(function (handled) {
        if (!handled && session && session.access_token) {
            return ensureFreshSession().then(loadCloudChats).catch(function (error) {
                console.warn("MiniGPT session restore:", error.message);
            });
        }
    }).catch(function (error) {
        showModal();
        showMessage("Email confirmation could not finish: " + (error.message || "Please try signing in."), true);
    });
    window.MiniGPTAuth = { open: showModal, signOut: function () { accountSignOut.click(); } };
})();
