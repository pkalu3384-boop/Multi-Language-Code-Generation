"""Small Ollama client for the local desktop app. Never evaluates a model's answer."""
import json
import re
import socket
from threading import Lock, Thread
from urllib import error, request

BASE = "http://127.0.0.1:11434/api/"
STARTER = "qwen2.5-coder:1.5b"
LANGUAGES = {"python": "Python 3", "c": "C17", "cpp": "C++17", "java": "Java"}
FIELDS = ("explanation", "code", "example")
SCHEMA = {
    "type": "object", "additionalProperties": False,
    "properties": {key: {"type": "string"} for key in FIELDS},
    "required": list(FIELDS),
}


class AIError(Exception):
    """A short user-facing message without private request content."""


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _open(path, payload=None, timeout=4):
    data = json.dumps(payload).encode() if payload is not None else None
    req = request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    # Do not forward private questions through system proxy settings or redirects.
    opener = request.build_opener(request.ProxyHandler({}), NoRedirect())
    try:
        return opener.open(req, timeout=timeout)
    except error.HTTPError as exc:
        exc.close()
        if exc.code == 404:
            raise AIError("Model unavailable. Refresh the local model list.") from exc
        if exc.code == 500:
            raise AIError("Ollama could not load or run this model. Try a smaller coding model.") from exc
        raise AIError("Ollama rejected the request. Check the model and your Ollama version.") from exc
    except (socket.timeout, TimeoutError) as exc:
        raise AIError("Ollama timed out. Try a shorter question or a smaller model.") from exc
    except (OSError, error.URLError) as exc:
        raise AIError("Start Ollama on this computer, then click Refresh.") from exc


def _decode(raw):
    try:
        value = json.loads(raw)
    except (ValueError, UnicodeError, RecursionError) as exc:
        raise AIError("The local response is incomplete. Try again with a shorter question.") from exc
    if not isinstance(value, dict) or value.get("error"):
        raise AIError("Ollama reported an error. Check that the model is available locally.")
    return value


def _json(path, payload=None, timeout=4):
    try:
        with _open(path, payload, timeout) as response:
            return _decode(response.read(2_000_000))
    except OSError as exc:
        raise AIError("The local model stopped responding. Retry or choose a smaller model.") from exc


def _remote(data):
    return any(data.get(key) for key in ("remote_model", "remote_host", "remote", "cloud"))


def _allowed(name):
    return (isinstance(name, str) and len(name) <= 200 and "cloud" not in name.lower()
            and ".." not in name and re.fullmatch(r"[\w.\-]+(?:/[\w.\-]+)*(?::[\w.\-]+)?", name))


def models():
    records = _json("tags").get("models")
    if not isinstance(records, list):
        raise AIError("Could not read the installed models. Update Ollama and try again.")
    result = []
    for item in records:
        if not isinstance(item, dict) or _remote(item):
            continue
        name = item.get("name") or item.get("model")
        if _allowed(name) and "embed" not in name.lower():
            result.append(name)
    return sorted(set(result), key=lambda x: (x != STARTER, "coder" not in x.lower(), x))


def ask(question, language, model):
    if not _allowed(model) or model not in models():
        raise AIError("Select an installed local model in Ollama setup.")
    details = _json("show", {"model": model}, timeout=12)
    if _remote(details) or not (details.get("model_info") or details.get("details")):
        raise AIError("Cannot confirm a local model. Choose a downloaded model instead.")
    capabilities = details.get("capabilities", [])
    if capabilities and "completion" not in capabilities:
        raise AIError("Choose a text generation model, such as Qwen2.5 Coder.")
    system = (
        "You are a programming tutor. Answer the student's programming question in simple English. "
        f"Use {LANGUAGES[language]} for all source code. "
        "Return a JSON object with three strings. explanation: concise reasoning for a student, "
        "including complexity where relevant. code: one complete working source file without markdown "
        "fences, with necessary imports and an entry point. For conceptual questions give a short "
        "illustrative program. example: a small example and expected result, never claim you ran it. "
        "Use standard libraries. For Java use public class Main. If unclear, state your assumptions. "
        "Do not provide commands to execute on the host or request credentials."
    )
    result = _json("chat", {
        "model": model, "stream": False, "format": SCHEMA,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": question}],
        "options": {"temperature": 0.1, "num_predict": 2304, "num_ctx": 8192},
    }, timeout=240)
    if result.get("done") is not True or result.get("done_reason") == "length" or _remote(result):
        raise AIError("Incomplete local answer. Shorten the question and try again.")
    message = result.get("message")
    if not isinstance(message, dict) or not isinstance(message.get("content"), str):
        raise AIError("The selected model did not return a usable answer.")
    answer = _decode(message["content"])
    if any(not isinstance(answer.get(k), str) or not answer[k].strip() or
           len(answer[k]) > 25000 or "\x00" in answer[k] for k in FIELDS):
        raise AIError("The answer is missing code, an explanation or an example. Retry generation.")
    code = answer["code"].strip()
    fenced = re.fullmatch(r"```[^\n]*\n(.*?)\n```", code, flags=re.S)
    if fenced:
        code = fenced.group(1).strip()
    if not code or "```" in code:
        raise AIError("The model returned multiple fragments. Ask for a single complete program.")
    return {"engine": "ollama", "model": model, "code": code + "\n",
            "explanation": answer["explanation"].strip(), "example": answer["example"].strip()}


class ModelDownload:
    """Only the fixed starter model can be pulled, after an explicit user click."""
    def __init__(self):
        self.lock = Lock()
        self.state = {"state": "idle", "message": ""}

    def status(self):
        with self.lock:
            return dict(self.state)

    def _set(self, state, message):
        with self.lock:
            self.state = {"state": state, "message": message}

    def start(self):
        with self.lock:
            if self.state["state"] == "running":
                return dict(self.state)
            self.state = {"state": "running", "message": "Contacting Ollama…"}
            Thread(target=self._pull, daemon=True).start()
            return dict(self.state)

    def _pull(self):
        try:
            with _open("pull", {"model": STARTER, "stream": True}, timeout=120) as response:
                while True:
                    raw = response.readline(65536)
                    if not raw:
                        break
                    if not raw.strip():
                        continue
                    item = _decode(raw)
                    status = item.get("status", "")
                    if status == "success":
                        self._set("ready", "Model downloaded. Ready to use.")
                        return
                    total, complete = item.get("total"), item.get("completed", 0)
                    if isinstance(total, int) and total > 0 and isinstance(complete, int):
                        self._set("running", f"Downloading model layer · {min(100, 100*complete//total)}%")
                    elif isinstance(status, str):
                        self._set("running", status[:100] or "Preparing the model…")
        except (OSError, AIError, ValueError):
            pass
        self._set("error", "Download interrupted. Check Ollama, internet access and free disk space. Retry to resume.")
