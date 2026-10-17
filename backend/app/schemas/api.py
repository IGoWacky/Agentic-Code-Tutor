"""Validated API contracts for the learning workflows."""
from typing import Literal
from pydantic import BaseModel, Field

class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)

class ConversationRequest(BaseModel):
    messages: list[ConversationMessage] = Field(default_factory=list, max_length=12)

class CodeRequest(BaseModel):
    code: str = Field(max_length=20000)

class DebugRequest(CodeRequest, ConversationRequest):
    error: str = Field(default="", max_length=4000)
    expected: str = Field(default="", max_length=2000)

class TranslateRequest(ConversationRequest):
    prompt: str = Field(min_length=1, max_length=4000)

