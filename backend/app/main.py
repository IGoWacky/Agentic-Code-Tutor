"""FastAPI application entry point."""

from fastapi import FastAPI

app = FastAPI(title="Agentic Coding Assistant API", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    """Return a simple service health status."""
    return {"status": "ok"}
