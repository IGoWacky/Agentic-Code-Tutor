"""Provider-selectable OpenAI Agents SDK workflow with honest fallbacks."""
import asyncio
import os

def choose_provider(preference: str, api_key: str | None) -> str:
    """Choose explicitly, or prefer OpenAI only after the user supplies a key."""
    selected = preference.strip().lower()
    if selected == "auto":
        return "openai" if api_key else "ollama"
    if selected not in {"openai", "ollama"}:
        raise ValueError("AI_PROVIDER must be auto, openai, or ollama")
    return selected

def configured_model(provider: str) -> str:
    if provider == "openai":
        return os.getenv("OPENAI_MODEL", "gpt-5.4-mini")
    return os.getenv("OLLAMA_MODEL", "llama3.2")

def openai_failure_message(exc: Exception) -> str:
    """Give different next steps for temporary throttles versus exhausted quota."""
    body = getattr(exc, "body", None)
    details = body.get("error", body) if isinstance(body, dict) else {}
    code = str(details.get("code") or getattr(exc, "code", "") or "").lower()
    message = str(details.get("message") or getattr(exc, "message", "") or exc).lower()
    quota_markers = ("insufficient_quota", "credit_balance_exhausted", "spend_limit", "usage_limit", "exceeded your current quota", "billing")
    if any(marker in code or marker in message for marker in quota_markers):
        return "OpenAI reports an API quota, credit, or spending limit. Check API Platform billing, credit balance, and organization/project usage limits. ChatGPT subscriptions and API billing are separate."
    if "rate_limit" in code or "rate limit" in message or "requests per" in message or "tokens per" in message:
        return "OpenAI temporarily rate-limited requests or tokens. Wait briefly, reduce request frequency, and check the model's organization/project rate limits."
    if type(exc).__name__ == "PermissionDeniedError" or "permission" in code:
        if any(marker in code or marker in message for marker in ("model_not_found", "model access", "model_access")):
            return "OpenAI denied access to the configured model. In the API project used by this key, confirm the model is enabled, then set OPENAI_MODEL to a model available to that project."
        return "OpenAI denied this request. In the API project used by this key, check that the key can write to the Responses API and that the selected model is enabled. Also confirm the intended organization/project and any required organization verification."
    return f"OpenAI request failed ({type(exc).__name__}). Check API billing and limits, the API key, model access, and network connection."

def fallback(mode: str, source: str, error: str, expected: str, reason: str) -> str:
    if mode == "translation":
        return (f"Fallback guide ({reason}):\n\n" +
            "1. Identify the input and desired output.\n2. Break the process into ordered steps.\n3. Repeat steps for collections and use conditions for decisions.\n\nPseudocode:\n" +
            "START\n  read input\n  process input according to the described rule\n  display result\nEND\n\nPython starter:\n# Clarify the input and rule, then implement the steps above\n")
    if mode == "debugging":
        return (f"Fallback analysis ({reason}):\n" +
            f"Reported error: {error or 'No error provided'}\n" +
            (f"Expected behavior: {expected}\n" if expected else "") +
            "Check the line named in the error, verify variable values and types, then compare actual and expected behavior. Run the code to collect evidence before applying a fix.\n\n" +
            f"Static analysis: {source.count(chr(10)) + 1} source line(s).")
    lines = [line.strip() for line in source.splitlines() if line.strip()]
    steps = "\n".join(f"{index}. `{line}`" for index, line in enumerate(lines, 1)) or "Enter a Python example to begin."
    return f"Fallback explanation ({reason}):\n\n" + steps + "\n\nThis explanation follows source order. Run the code in Visualizer to inspect actual variable values and control flow."

async def respond(mode: str, source: str, error: str, expected: str, messages: list[dict[str, str]] | None = None) -> dict[str, str | None]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    try:
        provider = choose_provider(os.getenv("AI_PROVIDER", "auto"), api_key or None)
    except ValueError as exc:
        return {"mode":mode,"content":fallback(mode, source, error, expected, "model provider is not configured"),"provider":"fallback","setup_message":str(exc)}
    model_name = configured_model(provider)
    if provider == "openai" and not api_key:
        reason = "OpenAI API key is not configured"
        return {"mode":mode,"content":fallback(mode, source, error, expected, reason),"provider":"fallback","setup_message":"Set OPENAI_API_KEY in the ignored local .env file, then restart the backend."}
    instructions = {
        "explanation":"Explain the student's Python code step by step for a beginner. Say what each important line does and why.",
        "debugging":"Debug the supplied Python carefully. Never claim execution. Give likely cause, evidence, relevant line, minimal fix, and why it works.",
        "translation":"Translate the algorithm request into steps, pseudocode, and Python. State ambiguity instead of inventing requirements."
    }.get(mode, "Help a beginner understand Python clearly.")
    context = "\n".join(f"{message['role'].title()}: {message['content']}" for message in (messages or []))
    prompt = f"Source or request:\n{source}\n\nError:\n{error}\nExpected behavior:\n{expected}"
    if context:
        prompt += f"\n\nConversation so far:\n{context}\n\nContinue the conversation by answering the latest user message. Keep your response appropriate for a beginner."
    try:
        from agents import Agent, AsyncOpenAI, OpenAIChatCompletionsModel, Runner, set_tracing_disabled
        set_tracing_disabled(True)
        if provider == "openai":
            # The Agents SDK's native OpenAI provider uses the Responses API.
            # It reads the user-supplied OPENAI_API_KEY from the process environment.
            agent = Agent(name=mode.title() + " Agent", instructions=instructions, model=model_name)
        else:
            base_url = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/") + "/v1"
            client = AsyncOpenAI(base_url=base_url, api_key="ollama-local", timeout=30.0, max_retries=0)
            agent = Agent(name=mode.title() + " Agent", instructions=instructions, model=OpenAIChatCompletionsModel(model=model_name, openai_client=client))
        result = await asyncio.wait_for(Runner.run(agent, prompt), timeout=45)
        return {"mode":mode,"content":result.final_output,"provider":provider,"setup_message":None}
    except Exception as exc:
        if provider == "openai":
            message = openai_failure_message(exc)
        else:
            message = f"Local model unavailable ({type(exc).__name__}). Install Ollama, pull {model_name}, and try again."
        return {"mode":mode,"content":fallback(mode, source, error, expected, "AI provider unavailable"),"provider":"fallback","setup_message":message}
