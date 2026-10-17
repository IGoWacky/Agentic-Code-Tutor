# Architecture

The application uses a React + TypeScript single-page frontend and a FastAPI JSON API. Pydantic validates requests, deterministic execution and trace tools run in a local Python subprocess, and assistant requests use specialist instructions through the OpenAI Agents SDK. Provider selection uses the OpenAI Responses API when a key is configured, Ollama's OpenAI compatible local Chat Completions endpoint when local inference is selected, or a labeled deterministic fallback. Browser state is sufficient for the current workflows, so no database is present.

```text
Browser (React/Vite) -> FastAPI/Pydantic -> execution or trace subprocess
Browser (React/Vite) -> FastAPI -> triage -> specialist agent -> OpenAI API or local Ollama
```

Trace records include event index, source line, event kind, bounded repr snapshots, and call stack. Playback reads saved events. The subprocess timeout and temporary directory are development safeguards, not isolation from hostile code; keep this API local and trusted.
