"""Deterministic fallback triage used before invoking specialist agents."""
def classify_request(code: str, error: str = "") -> str:
    if error.strip():
        return "debugging"
    return "explanation"
