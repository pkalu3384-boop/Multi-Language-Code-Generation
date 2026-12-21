"""Local Flask edition. Generated programs never run inside this process."""
from contextlib import closing
from datetime import timedelta
import json
import os
from pathlib import Path
import secrets
import sqlite3
import urllib.error
import urllib.parse
import urllib.request

import local_ai
from flask import Flask, abort, jsonify, request, send_from_directory, session
from py_mini_racer import MiniRacer, JSTimeoutException, JSOOMException

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
TARGETS = {"python": ("python", "main.py"), "c": ("c", "main.c"),
           "cpp": ("c++", "main.cpp"), "java": ("java", "Main.java")}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def run_remote(endpoint, token, lang, code, stdin):
    """Send only freshly compiled source to an operator-configured remote Piston host."""
    runtime, filename = TARGETS[lang]
    content = {"language": runtime, "version": "*",
               "files": [{"name": filename, "content": code}],
               "stdin": stdin, "compile_timeout": 10000, "run_timeout": 2500,
               "compile_cpu_time": 10000, "run_cpu_time": 2000}
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(endpoint, data=json.dumps(content).encode(), headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=16) as res:
        result = json.loads(res.read(98304))
    if not isinstance(result, dict):
        raise ValueError("Invalid runner response")
    for stage in ("compile", "run"):
        if stage == "compile" and stage not in result:
            continue
        data = result.get(stage)
        if not isinstance(data, dict) or "code" not in data:
            raise ValueError("Incomplete runner response")
        msg = str(data.get("output") or data.get("stderr") or data.get("stdout")
                  or data.get("message") or "")[:16000]
        if data.get("code") != 0 or data.get("signal") or data.get("status"):
            return {"error": msg or "Process failed.", "stage": stage}
    return {"output": msg, "stage": "run"}


def create_app(folder=None):
    folder = Path(folder or ROOT / "instance")
    folder.mkdir(exist_ok=True, parents=True)
    key = folder / "session.key"
    if not key.exists():
        key.write_bytes(secrets.token_bytes(32))
    app = Flask(__name__, static_folder=None)
    app.config.update(SECRET_KEY=key.read_bytes(), MAX_CONTENT_LENGTH=65536,
                      PERMANENT_SESSION_LIFETIME=timedelta(days=365),
                      SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Strict",
                      SESSION_COOKIE_NAME="parseform")
    app.config["TRUSTED_HOSTS"] = ["127.0.0.1", "localhost", "[::1]"]
    download = local_ai.ModelDownload()
    db_path = folder / "history.sqlite3"
    bundle = (DIST / "compiler.bundle.js").read_text(encoding="utf-8")
    html = (DIST / "index.html").read_text(encoding="utf-8").replace(
        'name="backend" content="browser"', 'name="backend" content="flask"')
    endpoint = os.environ.get("PISTON_EXECUTE_URL", "").strip()
    url = urllib.parse.urlsplit(endpoint)
    enabled = bool(url.scheme == "https" and url.hostname and not url.username and
                   url.path.endswith("/execute") and not url.query and not url.fragment)
    with closing(sqlite3.connect(db_path)) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS program (
                id INTEGER PRIMARY KEY, owner TEXT NOT NULL, text TEXT NOT NULL,
                language TEXT NOT NULL, code TEXT NOT NULL,
                created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE INDEX IF NOT EXISTS history_by_owner ON program(owner, id DESC);
        """)

        # Existing installations keep their programs and their owner cookies.
        if "metadata" not in {r[1] for r in db.execute("PRAGMA table_info(program)")}:
            db.execute("ALTER TABLE program ADD COLUMN metadata TEXT NOT NULL DEFAULT '{}'")
            db.commit()

    @app.before_request
    def scope():
        if request.method in {"POST", "DELETE"}:
            if request.headers.get("X-Parseform") != "1" or request.headers.get("Sec-Fetch-Site") == "cross-site":
                abort(403)
        if "owner" not in session:
            session.permanent = True
            session["owner"] = secrets.token_urlsafe(24)

    @app.after_request
    def protect(resp):
        resp.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["X-Parseform-Edition"] = "hybrid"
        return resp

    @app.get("/")
    def index():
        return html

    @app.get("/<path:asset>")
    def assets(asset):
        if asset.startswith("api/"):
            abort(404)
        return send_from_directory(DIST, asset)

    @app.get("/api/config")
    def config():
        return jsonify(execution=enabled)

    @app.get("/api/ollama")
    def ollama_status():
        status = dict(starter=local_ai.STARTER, download=download.status())
        try:
            return jsonify(**status, available=True, models=local_ai.models())
        except local_ai.AIError as exc:
            return jsonify(**status, available=False, models=[], error=str(exc))

    @app.get("/api/ollama/progress")
    def download_progress():
        return jsonify(download.status())

    @app.post("/api/ollama/download")
    def download_model():
        if request.get_json(silent=True) != {"confirm": local_ai.STARTER}:
            return jsonify(error="Confirm the starter model download first."), 400
        try:
            if local_ai.STARTER in local_ai.models():
                return jsonify(state="ready", message="Already installed.")
        except local_ai.AIError as exc:
            return jsonify(error=str(exc)), 503
        return jsonify(download.start()), 202

    @app.get("/api/history")
    def history():
        with closing(sqlite3.connect(db_path)) as db:
            db.row_factory = sqlite3.Row
            rows = db.execute("SELECT id,text,language,code,created,metadata FROM program "
                              "WHERE owner=? ORDER BY id DESC LIMIT 100", (session["owner"],))
            records = []
            for row in rows:
                item = dict(row)
                item.update(json.loads(item.pop("metadata")))
                records.append(item)
            return jsonify(records)

    @app.delete("/api/history/<int:pid>")
    def delete(pid):
        with closing(sqlite3.connect(db_path)) as db, db:
            deleted = db.execute("DELETE FROM program WHERE owner=? AND id=?",
                                 (session["owner"], pid)).rowcount
            if not deleted:
                abort(404)
        return jsonify(ok=True)

    @app.post("/api/generate")
    @app.post("/api/run")
    def translate():
        execute = request.path == "/api/run"
        if execute and not enabled:
            return jsonify(error="Online execution is disabled."), 503
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return jsonify(error="Send a JSON object."), 400
        text, lang, stdin = body.get("text"), body.get("language"), body.get("input", "")
        if (not isinstance(text, str) or len(text) > 4000 or not isinstance(lang, str)
                or lang not in TARGETS or not isinstance(stdin, str) or len(stdin) > 4096):
            return jsonify(error="Check the algorithm, runtime input and target language."), 400
        mode, model = body.get("mode", "compiler"), body.get("model", "")
        if (mode not in ("compiler", "hybrid", "ollama") or not isinstance(model, str)
                or len(model) > 200 or (execute and mode != "compiler")):
            return jsonify(error="Choose the compiler for isolated execution."), 400
        if not text.strip():
            return jsonify(error="Enter an algorithm or programming question.", line=1), 422
        result = {}
        if mode != "ollama":
            try:
                # English is passed as data to a fixed compiler, never evaluated as JavaScript.
                with MiniRacer() as js:
                    js.set_hard_memory_limit(48000000)
                    js.eval(bundle, timeout_sec=1)
                    result = js.call("Parseform.compile", text, lang, timeout_sec=1)
            except (JSTimeoutException, JSOOMException):
                return jsonify(error="Compiler limit reached. Use shorter instructions."), 422
            if "error" not in result:
                result["engine"] = "compiler"
            elif mode == "compiler":
                return jsonify(result), 422

        if mode == "ollama" or "error" in result:
            diagnostic = result if "error" in result else None
            if not model:
                return jsonify(error="Choose a model in Ollama setup to answer this question.",
                               setup=True, diagnostic=diagnostic), 422
            try:
                answer = local_ai.ask(text, lang, model)
            except local_ai.AIError as exc:
                return jsonify(error=str(exc), setup=True, diagnostic=diagnostic), 503
            result = dict(text=text, language=lang, diagnostic=diagnostic, **answer)
        result["mode"] = mode
        if execute:
            try:
                return jsonify(run_remote(endpoint, os.environ.get("PISTON_TOKEN", ""),
                                          lang, result["code"], stdin))
            except (OSError, ValueError, urllib.error.URLError):
                return jsonify(error="The remote runner is unavailable. Try simulation."), 502
        owner = session["owner"]
        with closing(sqlite3.connect(db_path)) as db, db:
            metadata = {k: result[k] for k in ("engine", "mode", "model", "explanation", "example",
                                             "diagnostic") if k in result}
            db.execute("INSERT INTO program(owner,text,language,code,metadata) VALUES(?,?,?,?,?)",
                       (owner, text, lang, result["code"], json.dumps(metadata)))
            db.execute("DELETE FROM program WHERE owner=? AND id NOT IN "
                       "(SELECT id FROM program WHERE owner=? ORDER BY id DESC LIMIT 100)",
                       (owner, owner))
        return jsonify(result)
    return app


if __name__ == "__main__":
    from launcher import launch
    launch(create_app)
