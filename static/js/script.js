const chatArea = document.getElementById("chat-area");
const userInput = document.getElementById("user-input");
const sendButton = document.getElementById("send-btn");

let currentSessionId = null;


// NAVIGATION

function showSection(section, element) {
    document.querySelectorAll("nav a").forEach(link => link.classList.remove("active"));
    if (element) element.classList.add("active");

    document.getElementById("chat-section").hidden = section !== "chat";
    document.getElementById("documents-section").hidden = section !== "documents";
    document.getElementById("research-section").hidden = section !== "research";
    document.getElementById("other-section").hidden = section !== "tasks";
    document.getElementById("memory-section").hidden = section !== "memory";
    document.getElementById("agent-section").hidden = section !== "agent";

    if (section === "tasks") loadTasksDashboard();
    if (section === "memory") loadMemories();
    if (section === "agent") loadAgentRuns();
}


// NEW CHAT

function newChat() {
    currentSessionId = null;
    chatArea.innerHTML = "";
    document.getElementById("welcome").style.display = "block";
    userInput.value = "";
    showSection("chat", document.querySelector("nav a"));
    loadSessions();
}


// RENDER MARKDOWN + COPY BUTTON ON CODE BLOCKS

function renderMessageContent(container, text, isAI) {
    if (isAI && typeof marked !== "undefined") {
        container.innerHTML = marked.parse(text || "");
        container.querySelectorAll("pre").forEach(pre => {
            const btn = document.createElement("button");
            btn.className = "copy-code-btn";
            btn.textContent = "Copy";
            btn.onclick = () => {
                const code = pre.querySelector("code") ? pre.querySelector("code").innerText : pre.innerText;
                navigator.clipboard.writeText(code);
                btn.textContent = "Copied!";
                setTimeout(() => (btn.textContent = "Copy"), 1500);
            };
            pre.style.position = "relative";
            pre.appendChild(btn);
        });
    } else {
        container.textContent = text;
    }
}

function addMessage(message, type) {
    const el = document.createElement("div");
    el.className = "message " + type;
    renderMessageContent(el, message, type === "ai-message");
    chatArea.appendChild(el);
    chatArea.scrollTop = chatArea.scrollHeight;
}


// SEND CHAT MESSAGE

async function sendMessage() {
    const message = userInput.value.trim();
    if (!message) return;

    document.getElementById("welcome").style.display = "none";
    addMessage(message, "user-message");
    userInput.value = "";
    sendButton.disabled = true;

    const loadingMessage = document.createElement("div");
    loadingMessage.className = "message ai-message";
    loadingMessage.textContent = "AURA X is thinking...";
    chatArea.appendChild(loadingMessage);

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, session_id: currentSessionId })
        });
        const data = await response.json();
        loadingMessage.remove();

        if (!response.ok) throw new Error(data.error || "Unable to get a response.");

        if (data.session_id) {
            currentSessionId = data.session_id;
            loadSessions();
        }

        addMessage(data.reply || data.error || "No response received.", "ai-message");
        speakText(data.reply || "");
    } catch (error) {
        loadingMessage.remove();
        addMessage(error.message || "Something went wrong.", "ai-message");
    } finally {
        sendButton.disabled = false;
        userInput.focus();
    }
}

function suggestMessage(message) {
    showSection("chat", document.querySelector("nav a"));
    document.getElementById("welcome").style.display = "none";
    userInput.value = message;
    sendMessage();
}

userInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});


// TASKS DASHBOARD

async function loadTasksDashboard() {
    const list = document.getElementById("tasks-list");
    const summaryBox = document.getElementById("task-summary");
    if (!list) return;

    list.innerHTML = "<p class='document-status'>Loading tasks...</p>";
    try {
        const res = await fetch("/tasks");
        const data = await res.json();
        summaryBox.textContent = (data.summary || "").replace(/\n/g, " · ");

        const tasks = data.tasks || [];
        list.innerHTML = "";
        if (tasks.length === 0) {
            list.innerHTML = "<p class='document-status'>No tasks yet. Add one above!</p>";
            return;
        }

        tasks.forEach(t => {
            const card = document.createElement("div");
            card.className = "dashboard-item";

            const info = document.createElement("div");
            info.innerHTML = `<strong>${t.task}</strong><div class="meta">${t.due_date ? "Due: " + t.due_date + " · " : ""}Status: <span class="badge ${t.status === "Completed" ? "done" : "pending"}">${t.status}</span></div>`;

            const actions = document.createElement("div");
            actions.style.display = "flex";
            actions.style.gap = "8px";

            if (t.status !== "Completed") {
                const doneBtn = document.createElement("button");
                doneBtn.className = "primary-btn small-btn";
                doneBtn.textContent = "Complete";
                doneBtn.onclick = async () => {
                    await fetch(`/tasks/${t.id}/complete`, { method: "POST" });
                    loadTasksDashboard();
                };
                actions.appendChild(doneBtn);
            }

            const delBtn = document.createElement("button");
            delBtn.className = "primary-btn small-btn danger-btn";
            delBtn.textContent = "Delete";
            delBtn.onclick = async () => {
                await fetch(`/tasks/${t.id}`, { method: "DELETE" });
                loadTasksDashboard();
            };
            actions.appendChild(delBtn);

            card.append(info, actions);
            list.appendChild(card);
        });
    } catch (err) {
        list.innerHTML = `<p class="document-status">Failed to load tasks: ${err.message}</p>`;
    }
}

async function createTaskFromUI() {
    const input = document.getElementById("new-task-input");
    const dateInput = document.getElementById("new-task-date");
    const status = document.getElementById("task-status");
    const task = input.value.trim();

    if (!task) {
        status.textContent = "Please enter a task name.";
        return;
    }

    const res = await fetch("/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, due_date: dateInput.value || null })
    });
    const data = await res.json();
    status.textContent = data.message || data.error || "";
    input.value = "";
    dateInput.value = "";
    loadTasksDashboard();
}


// PDF UPLOAD & QA

let uploadedDocument = false;

document.getElementById("pdf-file").addEventListener("change", function() {
    const file = this.files[0];
    document.getElementById("file-name").textContent = file ? file.name : "No file selected";
});

async function uploadPDF() {
    const file = document.getElementById("pdf-file").files[0];
    const button = document.getElementById("upload-btn");
    const status = document.getElementById("upload-status");

    if (!file) { status.textContent = "Please select a PDF file."; return; }
    if (!file.name.toLowerCase().endsWith(".pdf")) { status.textContent = "Only PDF files are allowed."; return; }
    if (file.size > 10 * 1024 * 1024) { status.textContent = "File size must be below 10 MB."; return; }

    const formData = new FormData();
    formData.append("file", file);
    button.disabled = true;
    button.textContent = "Uploading...";
    status.textContent = "Processing your document...";

    try {
        const res = await fetch("/upload-pdf", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "PDF upload failed.");
        uploadedDocument = true;
        document.getElementById("summary-card").hidden = false;
        document.getElementById("question-card").hidden = false;
        status.textContent = data.message;
    } catch (err) {
        status.textContent = err.message;
    } finally {
        button.disabled = false;
        button.textContent = "Upload Document";
    }
}

async function generateSummary() {
    const button = document.getElementById("summary-btn");
    const output = document.getElementById("summary-content");
    button.disabled = true;
    output.textContent = "AURA X is reading your document...";
    try {
        const res = await fetch("/summarize-pdf", { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Summary generation failed.");
        renderMessageContent(output, data.summary, true);
    } catch (err) {
        output.textContent = err.message;
    } finally {
        button.disabled = false;
    }
}

async function askPDFQuestion() {
    const question = document.getElementById("pdf-question").value.trim();
    const button = document.getElementById("question-btn");
    const output = document.getElementById("answer-content");
    if (!question) { output.textContent = "Please enter a question."; return; }
    button.disabled = true;
    output.textContent = "Finding the answer in your document...";
    try {
        const res = await fetch("/ask-pdf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Unable to answer your question.");
        renderMessageContent(output, data.answer, true);
    } catch (err) {
        output.textContent = err.message;
    } finally {
        button.disabled = false;
    }
}


// WEB RESEARCH

async function startResearch() {
    const query = document.getElementById("research-query").value.trim();
    const button = document.getElementById("research-btn");
    const status = document.getElementById("research-status");
    const answerBox = document.getElementById("research-answer");
    const sourcesBox = document.getElementById("research-sources");

    if (!query) { status.textContent = "Please enter a research topic."; return; }
    button.disabled = true;
    button.textContent = "Researching...";
    status.textContent = "Searching the web and preparing your report...";
    document.getElementById("research-result-card").hidden = true;
    document.getElementById("research-sources-card").hidden = true;

    try {
        const res = await fetch("/research", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Research failed.");

        renderMessageContent(answerBox, data.answer, true);
        document.getElementById("research-result-card").hidden = false;

        sourcesBox.replaceChildren();
        (data.sources || []).forEach((s, i) => {
            const item = document.createElement("div");
            item.style.marginBottom = "12px";
            item.innerHTML = `<strong>${i + 1}. ${s.title}</strong><br><a href="${s.url}" target="_blank" rel="noopener noreferrer" style="color:#b99aff;overflow-wrap:anywhere;">${s.url}</a>`;
            sourcesBox.appendChild(item);
        });
        document.getElementById("research-sources-card").hidden = false;
        status.textContent = "Research completed successfully!";
    } catch (err) {
        status.textContent = err.message;
    } finally {
        button.disabled = false;
        button.textContent = "Start Research";
    }
}


// MEMORY DASHBOARD

async function loadMemories() {
    const memoryList = document.getElementById("memory-list");
    const status = document.getElementById("memory-status");
    memoryList.replaceChildren();
    status.textContent = "Loading your memories...";

    try {
        const res = await fetch("/memories");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Unable to load memories.");

        const memories = data.memories || [];
        if (memories.length === 0) {
            status.textContent = "No memories saved yet. Tell AURA X something to remember!";
            return;
        }
        status.textContent = `You have ${memories.length} saved memories.`;

        memories.forEach(memory => {
            const card = document.createElement("div");
            card.className = "dashboard-item";

            const info = document.createElement("div");
            info.innerHTML = `<span style="color:#b99aff;font-size:12px;font-weight:600;">${memory.category || "General"}</span><p style="margin-top:4px;">${memory.memory}</p>`;

            const delBtn = document.createElement("button");
            delBtn.className = "primary-btn small-btn danger-btn";
            delBtn.textContent = "Delete";
            delBtn.onclick = async () => {
                if (!confirm("Delete this saved memory?")) return;
                await fetch(`/memories/${memory.id}`, { method: "DELETE" });
                loadMemories();
            };

            card.append(info, delBtn);
            memoryList.appendChild(card);
        });
    } catch (err) {
        status.textContent = err.message;
    }
}


// AGENTIC AI + EXECUTION DASHBOARD

async function runAgent() {
    const goal = document.getElementById("agent-goal").value.trim();
    const button = document.getElementById("agent-btn");
    const status = document.getElementById("agent-status");
    const resultCard = document.getElementById("agent-result-card");
    const resultBox = document.getElementById("agent-result");
    const stepsCard = document.getElementById("agent-steps-card");
    const stepsBox = document.getElementById("agent-steps");

    if (!goal) { status.textContent = "Please enter a goal for AURA X."; return; }

    button.disabled = true;
    button.textContent = "Running...";
    status.textContent = "AURA X is planning and executing your goal...";
    resultCard.hidden = true;
    stepsCard.hidden = true;

    try {
        const res = await fetch("/agent", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ goal })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Agent execution failed.");

        renderMessageContent(resultBox, data.result || "Goal completed.", true);
        resultCard.hidden = false;

        stepsBox.replaceChildren();
        (data.steps || []).forEach((step, idx) => {
            const item = document.createElement("div");
            item.className = "dashboard-item";
            item.innerHTML = `<div><strong>Step ${idx + 1}: ${step.tool_name || "Action"}</strong> <span class="badge ${step.status === "Completed" ? "done" : "pending"}">${step.status}</span><p class="meta">${step.result || ""}</p></div>`;
            stepsBox.appendChild(item);
        });
        if ((data.steps || []).length > 0) stepsCard.hidden = false;

        status.textContent = "Agent completed successfully!";
        loadAgentRuns();
    } catch (err) {
        status.textContent = err.message || "Something went wrong.";
    } finally {
        button.disabled = false;
        button.textContent = "Run Agent";
    }
}

async function loadAgentRuns() {
    const list = document.getElementById("agent-runs-list");
    if (!list) return;

    list.innerHTML = "<p class='document-status'>Loading agent runs...</p>";
    try {
        const res = await fetch("/agent/runs");
        const data = await res.json();
        const runs = data.runs || [];
        list.innerHTML = "";

        if (runs.length === 0) {
            list.innerHTML = "<p class='document-status'>No agent runs yet. Run a goal above!</p>";
            return;
        }

        runs.forEach(run => {
            const card = document.createElement("div");
            card.className = "dashboard-item";
            card.style.flexDirection = "column";
            card.style.alignItems = "stretch";

            const top = document.createElement("div");
            top.style.display = "flex";
            top.style.justifyContent = "space-between";
            top.style.alignItems = "center";
            top.style.gap = "12px";

            top.innerHTML = `<div><strong>#${run.id} — ${run.goal}</strong><div class="meta">Status: <span class="badge ${run.status === "Completed" ? "done" : "pending"}">${run.status}</span></div></div>`;

            const toggleBtn = document.createElement("button");
            toggleBtn.className = "primary-btn small-btn";
            toggleBtn.textContent = "View Steps";

            const stepsDiv = document.createElement("div");
            stepsDiv.hidden = true;
            stepsDiv.style.marginTop = "10px";

            toggleBtn.onclick = async () => {
                if (!stepsDiv.hidden) {
                    stepsDiv.hidden = true;
                    toggleBtn.textContent = "View Steps";
                    return;
                }
                const sRes = await fetch(`/agent/runs/${run.id}`);
                const sData = await sRes.json();
                stepsDiv.innerHTML = (sData.steps || []).map(
                    s => `<div class="meta" style="margin-bottom:6px;"><strong>Step ${s.step_number} (${s.tool_name})</strong> [${s.status}]: ${s.result || ""}</div>`
                ).join("") || "<p class='meta'>No steps recorded.</p>";
                stepsDiv.hidden = false;
                toggleBtn.textContent = "Hide Steps";
            };

            top.appendChild(toggleBtn);
            card.append(top, stepsDiv);
            list.appendChild(card);
        });
    } catch (err) {
        list.innerHTML = `<p class="document-status">Failed to load runs: ${err.message}</p>`;
    }
}


// VOICE ASSISTANT

const VOICE_LANG = "en-IN";

function startVoiceInput() {
    runSpeechRecognition("user-input", "voice-btn");
}

function startAgentVoiceInput() {
    runSpeechRecognition("agent-goal", "agent-voice-btn");
}

function runSpeechRecognition(targetInputId, buttonId) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Your browser does not support voice input. Please use Chrome or Edge.");
        return;
    }

    const inputEl = document.getElementById(targetInputId);
    const btnEl = document.getElementById(buttonId);
    const originalText = btnEl.textContent;

    const recognition = new SpeechRecognition();
    recognition.lang = VOICE_LANG;
    recognition.interimResults = false;
    btnEl.textContent = "⏺";
    btnEl.disabled = true;

    recognition.onresult = e => {
        inputEl.value = e.results[0][0].transcript;
        inputEl.focus();
    };
    recognition.onerror = e => alert("Voice input error: " + e.error);
    recognition.onend = () => {
        btnEl.textContent = originalText;
        btnEl.disabled = false;
    };
    recognition.start();
}

function speakText(text) {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = VOICE_LANG;
    const stopBtn = document.getElementById("stop-voice-btn");
    if (stopBtn) stopBtn.hidden = false;
    utterance.onend = () => { if (stopBtn) stopBtn.hidden = true; };
    utterance.onerror = () => { if (stopBtn) stopBtn.hidden = true; };
    window.speechSynthesis.speak(utterance);
}

function stopSpeaking() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    const stopBtn = document.getElementById("stop-voice-btn");
    if (stopBtn) stopBtn.hidden = true;
}


// CHAT SESSIONS SIDEBAR

async function loadSessions() {
    try {
        const res = await fetch("/sessions");
        const data = await res.json();
        const list = document.getElementById("sessionList");
        if (!list) return;

        list.innerHTML = "";
        (data.sessions || []).forEach(s => {
            const item = document.createElement("div");
            item.className = "session-item" + (s.id === currentSessionId ? " active" : "");

            const titleSpan = document.createElement("span");
            titleSpan.className = "session-title";
            titleSpan.textContent = s.title;
            titleSpan.onclick = () => openSession(s.id);

            const delBtn = document.createElement("button");
            delBtn.className = "delete-session-btn";
            delBtn.title = "Delete chat";
            delBtn.innerHTML = "&times;";
            delBtn.onclick = async e => {
                e.stopPropagation();
                await fetch(`/sessions/${s.id}`, { method: "DELETE" });
                if (currentSessionId === s.id) newChat();
                else loadSessions();
            };

            item.append(titleSpan, delBtn);
            list.appendChild(item);
        });
    } catch (err) {
        console.error("Failed to load sessions:", err);
    }
}

async function openSession(sessionId) {
    try {
        currentSessionId = sessionId;
        showSection("chat", document.querySelector("nav a"));

        const res = await fetch(`/history?session_id=${sessionId}`);
        const data = await res.json();
        const messages = data.history || [];

        const welcome = document.getElementById("welcome");
        if (welcome) welcome.style.display = messages.length > 0 ? "none" : "block";

        chatArea.innerHTML = "";
        messages.forEach(item => {
            addMessage(item.message, item.role === "user" ? "user-message" : "ai-message");
        });
        loadSessions();
    } catch (err) {
        console.error("Failed to open session:", err);
    }
}

window.addEventListener("DOMContentLoaded", loadSessions);