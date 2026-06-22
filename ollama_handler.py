import urllib.request
import urllib.error
import json
import sys

OLLAMA_BASE = "http://localhost:11434"


def _post(path: str, payload: dict) -> dict:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{OLLAMA_BASE}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=600) as resp:
        return json.loads(resp.read())


def _get(path: str) -> dict:
    with urllib.request.urlopen(f"{OLLAMA_BASE}{path}", timeout=10) as resp:
        return json.loads(resp.read())


def list_models() -> list[str]:
    result = _get("/api/tags")
    return [m["name"] for m in result.get("models", [])]


def chat(model: str, messages: list[dict]) -> str:
    """
    Streamt die Antwort des Modells und gibt den vollständigen Text zurück.
    - think: False  → deaktiviert Qwen3-Thinking-Modus (verhindert Hänger)
    - stream: True  → Tokens erscheinen live im Log
    """
    payload = {
        "model": model,
        "messages": messages,
        "stream": True,
        "think": False,   # Qwen3: kein internes Chain-of-Thought
    }
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{OLLAMA_BASE}/api/chat",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    tokens: list[str] = []
    print(f"[Modell → POST /api/chat stream=true think=false] ", end="", flush=True)
    sys.stdout.flush()

    with urllib.request.urlopen(req, timeout=600) as resp:
        print("[verbunden] ", end="", flush=True)
        for raw_line in resp:
            line = raw_line.strip()
            if not line:
                continue
            try:
                chunk = json.loads(line)
            except json.JSONDecodeError:
                continue

            token = chunk.get("message", {}).get("content", "")
            if token:
                tokens.append(token)
                print(token, end="", flush=True)

            if chunk.get("done"):
                break

    print()   # Zeilenumbruch nach dem Stream
    return "".join(tokens)


def generate(model: str, prompt: str) -> str:
    result = _post("/api/generate", {"model": model, "prompt": prompt, "stream": False})
    return result["response"]
