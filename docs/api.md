# API (planned)

Implemented now:

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Returns `{"status":"ok"}`. |

Planned endpoints (not implemented):

- `POST /api/tutor/explain` — request a guided concept explanation.
- `POST /api/debug/analyze` — request code debugging help.
- `POST /api/translate` — translate between natural language and code.
- `POST /api/trace` — request a safe, step-by-step execution trace.

Request and response schemas, authentication, limits, and error behavior will be designed before these endpoints are added.
