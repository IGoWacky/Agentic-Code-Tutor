"""Timed local Python execution. A subprocess timeout is not a security sandbox."""
import json
import os
import subprocess
import sys
import tempfile
import time
from typing import Any

MAX_OUTPUT = 12000
MAX_EVENTS = 500
MAX_TRACE_BYTES = 500_000


def _runner_source(code: str, tracing: bool) -> str:
    payload = json.dumps(code)
    return f'''import contextlib, io, json, sys
code = json.loads({payload!r})
class BoundedOutput(io.TextIOBase):
    def __init__(self): self.parts, self.size = [], 0
    def write(self, text):
        remaining = {MAX_OUTPUT} - self.size
        if remaining > 0:
            self.parts.append(text[:remaining]); self.size += min(len(text), remaining)
        return len(text)
    def getvalue(self): return "".join(self.parts)
output = BoundedOutput()
errors = BoundedOutput()
trace = []
stack = []
trace_bytes = 0
trace_truncated = False
status = 0
def tracer(frame, event, arg):
    global trace_bytes, trace_truncated
    if trace_truncated: return None
    if frame.f_code.co_filename != "<student>": return tracer
    if event == "call": stack.append(frame.f_code.co_name)
    if event in ("call", "line", "return", "exception"):
        variables = {{k:repr(v)[:300] for k,v in list(frame.f_locals.items())[:40] if not k.startswith("__")}}
        event_data = {{"index":len(trace),"line":frame.f_lineno,"event":event,"description":event,"variables":variables,"stack":stack[-50:]}}
        event_size = len(json.dumps(event_data))
        if len(trace) >= {MAX_EVENTS} or trace_bytes + event_size > {MAX_TRACE_BYTES}:
            trace_truncated = True
            sys.settrace(None)
            return None
        trace.append(event_data)
        trace_bytes += event_size
    if event == "return" and stack: stack.pop()
    return tracer
try:
    compiled = compile(code, "<student>", "exec")
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(errors):
        sys.settrace(tracer if {tracing!r} else None)
        exec(compiled, {{"__name__":"__main__"}})
except BaseException as exc:
    status = 1
    errors.write(f"{{type(exc).__name__}}: {{exc}}\\n")
finally:
    sys.settrace(None)
if trace_truncated:
    errors.write("Execution trace was shortened to stay within the trace size limit. The program continued to completion.\\n")
with open(sys.argv[1], "w", encoding="utf-8") as result_file:
    json.dump({{"stdout":output.getvalue(),"stderr":errors.getvalue(),"trace":trace}}, result_file, ensure_ascii=True)
sys.exit(status)
'''


def run_python(code: str, timeout: float = 3.0, tracing: bool = False) -> dict[str, Any]:
    """Run trusted local snippets in a temporary working directory with a timeout."""
    if len(code) > 20000:
        return {"stdout":"", "stderr":"Source exceeds 20,000 characters", "return_code":1, "duration_ms":0, "timed_out":False, "trace":[]}
    start = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="coding-tutor-") as workdir:
        env = {"PATH":os.environ.get("PATH", ""),"PYTHONIOENCODING":"utf-8","PYTHONUNBUFFERED":"1"}
        result_path = os.path.join(workdir, "__coding_tutor_result.json")
        try:
            process = subprocess.run(
                [sys.executable, "-I", "-c", _runner_source(code, tracing), result_path],
                cwd=workdir,
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=timeout,
            )
            with open(result_path, encoding="utf-8") as result_file:
                result = json.load(result_file)
            return {
                "stdout":result.get("stdout", "")[-MAX_OUTPUT:],
                "stderr":result.get("stderr", "")[-MAX_OUTPUT:],
                "return_code":process.returncode,
                "duration_ms":round((time.perf_counter()-start)*1000, 2),
                "timed_out":False,
                "trace":result.get("trace", []),
            }
        except subprocess.TimeoutExpired:
            return {"stdout":"", "stderr":f"Execution timed out after {timeout:g} seconds", "return_code":124, "duration_ms":round((time.perf_counter()-start)*1000, 2), "timed_out":True, "trace":[]}
        except (json.JSONDecodeError, OSError):
            return {"stdout":"", "stderr":"Execution result could not be read. The program may have exited before completing.", "return_code":1, "duration_ms":round((time.perf_counter()-start)*1000, 2), "timed_out":False, "trace":[]}
