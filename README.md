# AURA X — Personal Agentic AI Assistant

A full-stack personal AI assistant built with **Flask**, **SQLite**, **Google Gemini API (`gemini-3.5-flash-lite`)**, and **Tavily Web Search**.

## Features
- **AI Chat with Session Management:** ChatGPT/Gemini-style sidebar with auto-titled conversations, session switching, and Markdown/code rendering with one-click copy buttons.
- **Agentic AI Execution Engine:** Multi-step tool-calling loop with persistent run/step logging and an interactive execution history dashboard.
- **Task Manager:** Create, track, complete, and delete tasks via both natural language chat and a dedicated dashboard UI.
- **Long-Term Memory:** Categorized personal memory saved with human-in-the-loop confirmation.
- **Document Intelligence:** Upload PDFs to generate summaries and ask grounded questions with page references.
- **Web Research:** Real-time web search synthesis with clickable source citations via Tavily.
- **Voice I/O:** Browser-based Speech-to-Text and Text-to-Speech.

## Setup
```bash
git clone <your-repo-url>
cd auraX
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt