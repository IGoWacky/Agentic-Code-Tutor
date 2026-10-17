import asyncio
from types import ModuleType

from fastapi.testclient import TestClient

from app.main import app
from app.api import routes
from app.tools.code_execution import run_python
from app.services.assistant import choose_provider, configured_model, openai_failure_message, respond

client = TestClient(app)

def test_assistant_route_accepts_and_forwards_conversation_history(monkeypatch) -> None:
    captured = {}
    async def fake_respond(mode, source, error, expected, messages):
        captured.update(mode=mode, source=source, messages=messages)
        return {"mode":mode,"content":"Follow-up answer","provider":"ollama","setup_message":None}
    monkeypatch.setattr(routes, "respond", fake_respond)

    response = client.post("/api/assistant", json={
        "code":"print('hello')",
        "messages":[
            {"role":"user", "content":"Explain this."},
            {"role":"assistant", "content":"It prints hello."},
            {"role":"user", "content":"Why does print show text?"},
        ],
    })

    assert response.status_code == 200
    assert response.json()["content"] == "Follow-up answer"
    assert captured["messages"][-1]["content"] == "Why does print show text?"

def test_run_returns_output() -> None:
    response = client.post("/api/run", json={"code": "print(1 + 1)"})
    assert response.status_code == 200
    assert response.json()["stdout"] == "2\n"
    assert response.json()["return_code"] == 0

def test_trace_records_real_line_and_variable_state() -> None:
    response = client.post("/api/trace", json={"code": "value = 2\nvalue += 3\nprint(value)"})
    assert response.status_code == 200
    events = response.json()["trace"]
    assert any(event["line"] == 2 and "value" in event["variables"] for event in events)

def test_run_reports_syntax_error() -> None:
    response = client.post("/api/run", json={"code": "if True print('bad')"})
    assert response.status_code == 200
    assert "SyntaxError" in response.json()["stderr"]
    assert response.json()["return_code"] != 0

def test_output_is_bounded_while_running() -> None:
    response = client.post("/api/run", json={"code": "print('x' * 1000000)"})
    assert response.json()["stdout"] == "x" * 12000

def test_large_trace_is_not_mistaken_for_invalid_output() -> None:
    response = client.post("/api/trace", json={"code": "for number in range(80):\n    value = number * 2"})
    result = response.json()
    assert result["return_code"] == 0
    assert "could not be read" not in result["stderr"]
    assert len(result["trace"]) > 100

def test_trace_limit_does_not_stop_program_execution() -> None:
    result = run_python("for number in range(1000):\n    value = number\nprint('finished')", tracing=True)
    assert result["return_code"] == 0
    assert result["stdout"] == "finished\n"
    assert len(result["trace"]) == 500
    assert "trace was shortened" in result["stderr"].lower()

def test_run_enforces_timeout() -> None:
    result = run_python("while True: pass", timeout=0.15)
    assert result["timed_out"] is True
    assert result["return_code"] == 124

def test_request_size_is_validated() -> None:
    response = client.post("/api/run", json={"code": "x" * 20001})
    assert response.status_code == 422

def test_assistant_uses_a_labeled_fallback_when_model_call_fails(monkeypatch) -> None:
    fake_agents = ModuleType("agents")
    fake_agents.Agent = lambda **kwargs: object()
    fake_agents.AsyncOpenAI = lambda **kwargs: object()
    fake_agents.OpenAIChatCompletionsModel = lambda **kwargs: object()
    fake_agents.set_tracing_disabled = lambda disabled: None
    class FailedRunner:
        @staticmethod
        async def run(agent, prompt):
            raise RuntimeError("mocked local model unavailable")
    fake_agents.Runner = FailedRunner
    monkeypatch.setitem(__import__("sys").modules, "agents", fake_agents)
    monkeypatch.setenv("AI_PROVIDER", "ollama")
    response = client.post("/api/assistant", json={"code": "print('hello')"})
    assert response.status_code == 200
    assert response.json()["provider"] == "fallback"
    assert "Fallback explanation" in response.json()["content"]

def test_provider_auto_prefers_openai_only_when_key_exists() -> None:
    assert choose_provider("auto", None) == "ollama"
    assert choose_provider("auto", "test-key") == "openai"
    assert choose_provider("ollama", "test-key") == "ollama"

def test_openai_default_model_is_configurable(monkeypatch) -> None:
    monkeypatch.delenv("OPENAI_MODEL", raising=False)
    assert configured_model("openai") == "gpt-5.4-mini"
    monkeypatch.setenv("OPENAI_MODEL", "project-approved-model")
    assert configured_model("openai") == "project-approved-model"

def test_openai_agent_path_uses_mocked_agents_sdk(monkeypatch) -> None:
    captured = {}
    fake_agents = ModuleType("agents")
    class FakeAgent:
        def __init__(self, **kwargs):
            captured.update(kwargs)
    class FakeRunner:
        @staticmethod
        async def run(agent, prompt):
            return type("Result", (), {"final_output":"Mocked OpenAI tutoring response"})()
    fake_agents.Agent = FakeAgent
    fake_agents.AsyncOpenAI = object
    fake_agents.OpenAIChatCompletionsModel = object
    fake_agents.Runner = FakeRunner
    fake_agents.set_tracing_disabled = lambda disabled: None
    monkeypatch.setitem(__import__("sys").modules, "agents", fake_agents)
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "test-only-key")
    monkeypatch.setenv("OPENAI_MODEL", "test-model")

    result = asyncio.run(respond("explanation", "print(1)", "", ""))
    assert result["provider"] == "openai"
    assert result["content"] == "Mocked OpenAI tutoring response"
    assert captured["model"] == "test-model"

def test_followup_history_is_included_in_agent_prompt(monkeypatch) -> None:
    captured = {}
    fake_agents = ModuleType("agents")
    fake_agents.Agent = lambda **kwargs: object()
    fake_agents.AsyncOpenAI = lambda **kwargs: object()
    fake_agents.OpenAIChatCompletionsModel = lambda **kwargs: object()
    fake_agents.set_tracing_disabled = lambda disabled: None
    class FollowupRunner:
        @staticmethod
        async def run(agent, prompt):
            captured["prompt"] = prompt
            return type("Result", (), {"final_output":"The loop repeats for each number."})()
    fake_agents.Runner = FollowupRunner
    monkeypatch.setitem(__import__("sys").modules, "agents", fake_agents)
    monkeypatch.setenv("AI_PROVIDER", "ollama")

    result = asyncio.run(respond("explanation", "for n in numbers: print(n)", "", "", [
        {"role":"user", "content":"Please explain this code."},
        {"role":"assistant", "content":"It prints each number."},
        {"role":"user", "content":"Why does it print several times?"},
    ]))

    assert result["provider"] == "ollama"
    assert "Assistant: It prints each number." in captured["prompt"]
    assert "User: Why does it print several times?" in captured["prompt"]

def test_explicit_openai_without_key_returns_setup_message(monkeypatch) -> None:
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    result = asyncio.run(respond("explanation", "print(1)", "", ""))
    assert result["provider"] == "fallback"
    assert "OPENAI_API_KEY" in result["setup_message"]

def test_rate_limit_diagnosis_distinguishes_quota_from_throttling() -> None:
    quota_error = type("RateLimitError", (Exception,), {"body":{"error":{"code":"insufficient_quota"}}})()
    throttle_error = type("RateLimitError", (Exception,), {"body":{"error":{"code":"rate_limit_exceeded"}}})()
    assert "billing" in openai_failure_message(quota_error).lower()
    assert "wait briefly" in openai_failure_message(throttle_error).lower()

def test_permission_error_points_to_endpoint_and_model_access() -> None:
    error = type("PermissionDeniedError", (Exception,), {"body":{"error":{"code":"permission_denied"}}})()
    message = openai_failure_message(error)
    assert "Responses API" in message
    assert "model is enabled" in message

