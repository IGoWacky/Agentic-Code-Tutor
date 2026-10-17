"""Small deterministic Python source analysis helpers."""
import ast

def analyze_code(code: str) -> dict[str, object]:
    try:
        tree = ast.parse(code)
        return {"valid":True,"lines":len(code.splitlines()),"functions":[n.name for n in ast.walk(tree) if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef))],"loops":sum(isinstance(n,(ast.For,ast.While)) for n in ast.walk(tree)),"names":sorted({n.id for n in ast.walk(tree) if isinstance(n,ast.Name)})}
    except SyntaxError as exc:
        return {"valid":False,"error":exc.msg,"line":exc.lineno}
