# Agentic Coding Assistant

A Python learning workspace for explanations, debugging, running code, stepping through deterministic execution traces, and translating algorithm descriptions. Agent orchestration uses the OpenAI Agents SDK. It can call the OpenAI API when you configure a key, use local Ollama, or use labeled deterministic fallbacks.

## Features

- **Tutor:** line ordered explanations using an OpenAI, Ollama, or fallback agent.
- **Debugger:** beginner friendly diagnoses that do not claim code was run unless a run tool was used.
- **Visualizer:** inspect recorded line, call, return, and exception events with variable and call stack snapshots. Playback uses stored trace events.
- **Translator:** get starter pseudocode and Python from an algorithm description.
- **Python execution:** temporary working directory, stripped environment, 3 second timeout, bounded source and returned output.

## Stack and architecture

React 19, TypeScript, Vite, Tailwind CSS 4, FastAPI, Pydantic, Python tracing, and the OpenAI Agents SDK. OpenAI uses its native Responses provider; Ollama uses its OpenAI compatible Chat Completions API. See [architecture](docs/architecture.md), [agent design](docs/agent-design.md), and [API examples](docs/api.md).

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- OpenAI and Ollama are optional; deterministic fallback responses work without either

## Run locally (PowerShell)

Terminal one, from the repository root:

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Terminal two:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL (usually `http://localhost:5173`). The API listens on `http://127.0.0.1:8000`. Set `VITE_API_BASE_URL` in `frontend/.env.local` to change the frontend API target. Copy `.env.example` to `.env` for backend configuration; `.env` is gitignored.

## OpenAI or local AI setup

To use OpenAI, set `OPENAI_API_KEY` in `.env` and leave `AI_PROVIDER=auto` (or set `AI_PROVIDER=openai`). The default model is `gpt-5.4-mini`, a coding-focused mini model available through the Responses API; configure `OPENAI_MODEL` to choose another model enabled for your project. Keep the key in `.env` or a secret manager; do not commit it. In `auto` mode, OpenAI is selected only when a key is configured. Requests then send submitted code and prompts to OpenAI and may incur API charges. Set `AI_PROVIDER=ollama` to keep model requests local even when a key is present.

The OpenAI provider uses the Agents SDK's native Responses integration. SDK tracing is disabled; model requests still go to OpenAI as configured.

### Ollama local option

Install [Ollama](https://ollama.com/download), start its service, and pull a compact model:

```powershell
ollama pull llama3.2
```

The local endpoint defaults to `http://127.0.0.1:11434/v1` and model `llama3.2`. The SDK's `OpenAIChatCompletionsModel` uses an explicitly configured local client with a placeholder credential. If Ollama is stopped or the model is missing, the app stays up and the UI identifies fallback responses.

## Tests and checks

From the repository root:

```powershell
cd backend
python -m pytest
cd ..\frontend
npm test
npm run build
```

Deterministic and mocked agent tests do not need Ollama, an OpenAI key, or network access. Live model calls are optional and can be checked by configuring a provider and asking the Tutor a question.

## API

- `GET /health` → `{ "status": "ok" }`
- `POST /api/run` → `{ "code": "print(1 + 1)" }`; returns stdout, stderr, return code, time, timeout status.
- `POST /api/trace` → same input plus recorded execution events.
- `POST /api/analyze` → syntax and AST summary.
- `POST /api/assistant` → `{ "code": "...", "error": "...", "expected": "..." }` for tutor/debugger.
- `POST /api/translate` → `{ "prompt": "..." }`.

Interactive documentation: `http://127.0.0.1:8000/docs`.

## Execution safety and trace limitations

The runner applies a wall clock timeout, bounds ordinary Python stdout/stderr capture, uses a temporary working directory and Python isolated mode, and strips most inherited environment variables. **This is not a secure sandbox.** Python can still access host files and the network; code using low-level writes can bypass Python-level output capture, and resource limits vary by platform. Keep this service on a trusted local machine. Never expose it as a public arbitrary code runner; public hosting requires hardened isolation, quotas, and network/filesystem restrictions.

Tracing uses `sys.settrace`, caps traces at 500 events, and stores truncated `repr` strings for variables. It supports useful everyday line, call, return, and exception inspection, but does not completely model mutation deltas, generators, async tasks, threads, native extensions, or all Python runtime behavior. When the trace cap is reached, the limit event may end the run.

## Troubleshooting

- For API connection messages, start Uvicorn from `backend` and check `/health`.
- For OpenAI fallback responses, check `OPENAI_API_KEY`, `OPENAI_MODEL`, and account access; use `AI_PROVIDER=openai` to require OpenAI.
- For Ollama fallback responses, start Ollama, pull `llama3.2`, and verify the configured URL and model.
- Run `npm install` under `frontend` before starting Vite or Vitest.
- Long execution and large outputs are truncated or timed out intentionally.

## Next improvements

1. Add strong execution isolation and hard resource quotas.
2. Improve trace mutation snapshots and coverage for nested and asynchronous constructs.
3. Add mocked agent/provider tests and browser-level workflow coverage.
