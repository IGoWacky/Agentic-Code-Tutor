# Architecture (planned)

The application will use a React + TypeScript single-page frontend and a FastAPI JSON API. The API will validate inputs and outputs with Pydantic, route requests through a triage agent, and call focused tutoring, debugging, or translation capabilities. Local model inference is intended to use Ollama through a provider adapter. SQLite and SQLAlchemy may be added when durable user/session data is needed.

```text
Browser (React/Vite) -> FastAPI routes -> Triage -> specialist agents/tools -> Ollama
```

Only the starter UI and `GET /health` endpoint exist today. Agent routing, inference, persistence, and all product workflows are planned.
