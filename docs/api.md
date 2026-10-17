# API

Start the service from `backend` with `python -m uvicorn app.main:app --reload`. Inputs are validated with Pydantic.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Returns `{"status":"ok"}`. |
| POST | `/api/run` | Runs Python and returns stdout, stderr, status, duration, and timeout. |
| POST | `/api/trace` | Runs Python and returns bounded execution snapshots. |
| POST | `/api/analyze` | Returns syntax validity and a compact AST summary. |
| POST | `/api/assistant` | Routes to explanation or debugging using error context. |
| POST | `/api/translate` | Translates a prompt into steps, pseudocode, and Python. |

Example request:

```json
{"code":"print(1 + 1)"}
```

Assistant responses contain `mode`, `content`, `provider` (`openai`, `ollama`, or `fallback`), and optional `setup_message`. `AI_PROVIDER=auto` selects OpenAI only when `OPENAI_API_KEY` is set, otherwise it selects Ollama. OpenAI calls send submitted code to the configured API. Python execution is for trusted local use and must not be exposed as a public arbitrary code runner.

Tutor requests to `/api/assistant` accept `code`, optional `error` and `expected`, and an optional `messages` array. Translation requests to `/api/translate` accept `prompt` and the same optional message history. Each message has a `role` (`user` or `assistant`) and `content`; up to 12 messages of 4,000 characters each are accepted. Send earlier turns in order so the tutor can answer follow-up questions with their context. For example:

```json
{
  "code": "for number in numbers:\n    print(number)",
  "messages": [
    {"role": "user", "content": "Please explain this code."},
    {"role": "assistant", "content": "It prints each number."},
    {"role": "user", "content": "Why does it print several times?"}
  ]
}
```
