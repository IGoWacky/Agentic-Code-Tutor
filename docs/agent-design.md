# Agent design (planned)

The following agents are placeholders; none contains AI logic yet:

- **Triage Agent**: classify a request and select a specialist.
- **Tutor Agent**: explain concepts and guide learning with questions and examples.
- **Debugger Agent**: inspect supplied code and explain likely bugs and fixes.
- **Translator Agent**: convert between natural-language logic and code.

Planned tools include code execution (in a future isolated environment), static code analysis, execution tracing, and complexity analysis. Arbitrary code execution is not implemented. Model access should be local through Ollama by default; an orchestration layer must not assume a paid remote API is configured.
