# Agentic Code Tutor

This is a tool that helps students who are learning to code understand the basics of coding concepts, debugging, and problems while also providing visualizations and text to logic / logic to text features.

## Planned features

- Concept explanations and guided tutoring
- Debugging help and code analysis
- Step-by-step execution traces and complexity explanations
- Natural-language-to-code and code-to-logic translation
- Specialist agents coordinated by a triage agent

These features are planned. This repository currently contains only a health endpoint and frontend starter.

## Technology

- Frontend: React, TypeScript, Vite, Tailwind CSS, Vitest
- Backend: Python, FastAPI, Pydantic, pytest
- Local inference: Ollama (no paid API required)
- Planned persistence: SQLite with SQLAlchemy, when needed
- Planned orchestration: OpenAI Agents SDK behind a provider adapter; local Ollama inference is the default target. No remote API key is required by this starter.

## Local setup

Requirements: Node.js 20+ and Python 3.11+.

### Backend

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The API listens at `http://127.0.0.1:8000`; its starter health endpoint is `GET /health`.

### Frontend

In a second terminal from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

Vite prints the local URL (usually `http://localhost:5173`). Set `VITE_API_BASE_URL` in `frontend/.env.local` if the backend uses another URL. The frontend starter does not yet call the API.

### Tests

```powershell
# From repository root, after installing frontend dependencies:
cd frontend
npm test

# In another terminal, from repository root, after backend setup:
cd backend
python -m pytest
```

See [docs/architecture.md](docs/architecture.md), [docs/agent-design.md](docs/agent-design.md), and [docs/api.md](docs/api.md) for planned design notes.
