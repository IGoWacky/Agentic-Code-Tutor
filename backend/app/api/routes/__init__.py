"""Route modules (planned)."""
"""HTTP endpoints for execution and learning workflows."""
from fastapi import APIRouter
from app.schemas.api import CodeRequest, DebugRequest, TranslateRequest
from app.tools.code_execution import run_python
from app.tools.code_analysis import analyze_code
from app.agents.triage import classify_request
from app.services.assistant import respond

router = APIRouter()

@router.post("/api/run")
def run_code(request: CodeRequest):
    return run_python(request.code)

@router.post("/api/trace")
def trace_code(request: CodeRequest):
    return run_python(request.code, tracing=True)

@router.post("/api/analyze")
def analyze(request: CodeRequest):
    return analyze_code(request.code)

@router.post("/api/assistant")
async def assistant(request: DebugRequest):
    mode = classify_request(request.code, request.error)
    messages = [message.model_dump() for message in request.messages]
    return await respond(mode, request.code, request.error, request.expected, messages)

@router.post("/api/translate")
async def translate(request: TranslateRequest):
    messages = [message.model_dump() for message in request.messages]
    return await respond("translation", request.prompt, "", "", messages)
