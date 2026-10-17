"""FastAPI application entry point."""
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import router

load_dotenv()
app = FastAPI(title="Agentic Coding Assistant API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])
app.include_router(router)

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
