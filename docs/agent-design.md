# Agent design

The service uses one focused Agents SDK agent per request, selected by a deterministic route:

- **Triage:** routes requests with supplied error context to debugging; otherwise to explanation. Translation uses its explicit endpoint.
- **Tutor Agent:** explains concepts and source order for beginners.
- **Debugger Agent:** inspects supplied code and error context; instructions prohibit claiming execution.
- **Translator Agent:** converts natural language into ordered steps, pseudocode, and a Python starter.

Execution, tracing, and syntax analysis are deterministic tools and do not rely on model-invented state. In this first version, the debugger does not automatically execute student code. The provider factory selects the Agents SDK native OpenAI Responses provider when `OPENAI_API_KEY` is configured and `AI_PROVIDER` is `auto` or `openai`; Ollama uses `OpenAIChatCompletionsModel` with a local `AsyncOpenAI` client. SDK tracing is disabled. Provider failures return labeled deterministic fallback text. OpenAI requests send user code to the configured API and can incur charges; set `AI_PROVIDER=ollama` for local inference.
