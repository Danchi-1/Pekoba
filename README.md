# Pekoba — Personal Knowledge Base Agent

Pekoba is an AI-powered personal knowledge base agent. Upload PDF, Markdown, or plain text documents, organise them into topic-specific Knowledge Bases, and chat with them using natural language. Every answer is grounded exclusively in your uploaded content and includes exact source citations from the matching document chunks.

---

## Features

| Feature | Status |
|---|---|
| Document upload (PDF, MD, TXT) | ✅ Supported |
| Semantic vector search (RAG) | ✅ Supported |
| Source citations per answer | ✅ Supported |
| Multiple Knowledge Bases | ✅ Supported |
| Chat history per KB | ✅ Supported |
| Re-indexing | ✅ Supported |
| Dark mode | ✅ Supported |
| Word documents (.docx) | ⚠️ Not yet (convert to PDF first) |
| Images / spreadsheets | ❌ Not supported |
| General AI knowledge (no docs) | ❌ Not supported |

---

## Architecture

```
pekoba/
├── index.html              # Single-page frontend (multi-view SPA)
├── styles.css              # Vanilla CSS design system (dual light/dark theme)
├── js/
│   ├── state.js            # Shared in-memory state
│   ├── api.js              # API client (all backend calls)
│   ├── ui.js               # DOM rendering helpers
│   └── app.js              # Event wiring and navigation controller
├── backend/
│   ├── main.py             # FastAPI application entry point
│   ├── config.py           # Environment variables and path constants
│   ├── api/                # Route handlers
│   ├── services/
│   │   ├── chat_service.py       # Orchestrates RAG + LLM
│   │   ├── document_service.py   # File storage and text extraction
│   │   ├── embedding_service.py  # OpenRouter text-embedding-3-small
│   │   ├── kb_service.py         # Knowledge Base CRUD
│   │   ├── llm_service.py        # OpenRouter LLM calls
│   │   ├── rag_service.py        # Vector similarity search
│   │   └── user_service.py       # User context
│   ├── models/             # Pydantic schemas
│   ├── storage/            # Local file and vector data
│   └── utils/              # Shared utilities
├── render.yaml             # Render deployment configuration
├── requirements.txt        # Python dependencies (root-level for Render)
└── start.sh                # Dev startup script
```

### How RAG Works

1. **Upload** — User uploads a document (PDF/MD/TXT) to a Knowledge Base.
2. **Index** — The document is chunked into overlapping text segments. Each chunk is sent to OpenRouter's `text-embedding-3-small` API to generate a 1536-dimensional vector embedding.
3. **Store** — Chunks and embeddings are persisted to local JSON storage.
4. **Query** — The user's chat message is also embedded and cosine-similarity-matched against stored chunk vectors.
5. **Generate** — The top-matching chunks are injected as context into a prompt sent to `nvidia/nemotron-3-nano-30b-a3b:free` (free tier via OpenRouter). The response is returned with source citations.

---

## Prerequisites

- **Python 3.11+**
- **OpenRouter API key** (free tier works) — [openrouter.ai/keys](https://openrouter.ai/keys)

---

## Local Setup

### 1. Clone the repo

```bash
git clone https://github.com/your-username/pekoba.git
cd pekoba
```

### 2. Create a Python virtual environment

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Set up environment variables

```bash
cp .env.example .env
```

Edit `.env` and add your key:

```env
OPENROUTER_API_KEY=sk-or-xxxxxxxxxxxxxxxxxx
```

### 5. Start the backend

From the project root:

```bash
bash start.sh
```

Or directly:

```bash
cd backend && uvicorn main:app --reload --port 8000
```

### 6. Open the frontend

Open `index.html` directly in your browser (file:// works), or serve it with any static server:

```bash
# Using Python's built-in server
python3 -m http.server 5500
# Then open http://localhost:5500
```

The frontend is pre-configured to connect to `http://localhost:8000` (the FastAPI backend).

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | ✅ Yes | Your OpenRouter key for embeddings and LLM calls |

---

## Supported File Formats

| Format | Extension | Processing |
|---|---|---|
| PDF | `.pdf` | Text extracted via PyMuPDF |
| Markdown | `.md` | Read as plain text |
| Plain text | `.txt` | Read as plain text |
| Word (DOCX) | `.docx` | ⚠️ Not supported — convert to PDF |

---

## Deployment (Render)

The project includes a `render.yaml` for one-click deployment on [Render](https://render.com).

1. Fork or connect this repo to Render.
2. In the Render dashboard, add `OPENROUTER_API_KEY` as an environment variable.
3. Render will use `start.sh` as the start command and `requirements.txt` for dependencies.
4. Deploy the frontend separately on Vercel (or any static host) — the production URL is pre-added to CORS.

> **Note:** Storage (uploaded files and vector data) is written to the local filesystem. On Render's free tier, this resets on redeploy. For persistent storage, mount a Render Disk or migrate to an external vector store.

---

## Limitations

- **AI won't respond without an API key.** The `OPENROUTER_API_KEY` must be present at runtime.
- **AI only knows your documents.** Pekoba is not a general-purpose assistant — it retrieves context exclusively from your uploaded files.
- **Upload documents first.** The AI cannot answer questions if no documents have been indexed into the selected Knowledge Base.
- **DOCX is not supported.** Despite appearing in the UI's feature list, the backend only processes PDF, MD, and TXT files. Convert DOCX to PDF before uploading.
- **No persistent storage on free Render.** Files are stored locally and lost on redeploy.

---

## License

MIT — see [LICENSE](LICENSE).
