"""Integration tests against a temporary loopback Ollama protocol double."""
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sqlite3
import tempfile
from threading import Thread
import time
import unittest
from unittest.mock import patch

import app
import local_ai
from launcher import launch

HEADERS = {"X-Parseform": "1"}


class OllamaDouble(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.server.requests.append((self.path, None))
        if self.path == "/api/tags":
            self.respond({"models": [{"name": name} for name in self.server.models]})
        else:
            self.send_error(404)

    def respond(self, data):
        raw = (json.dumps(data) if isinstance(data, dict) else data).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.requests.append((self.path, data))
        if self.path == "/api/show":
            self.respond(self.server.details)
        elif self.path == "/api/chat":
            self.respond(self.server.answer)
        elif self.path == "/api/pull":
            self.server.models.append(data["model"])
            self.respond('{"status":"pulling","total":10,"completed":4}\n{"status":"success"}\n')
        else:
            self.send_error(404)


def server():
    fake = ThreadingHTTPServer(("127.0.0.1", 0), OllamaDouble)
    fake.requests = []
    fake.models = ["test-coder:1b", "test:cloud", "remote-cloud:latest", "nomic-embed-text"]
    fake.details = {"capabilities": ["completion"], "details": {"family": "test"}}
    fake.answer = {"done": True, "message": {"content": json.dumps({
        "explanation": "This is a test explanation.",
        "example": "Expected result is 42.",
        "code": "print(42)"})}}
    Thread(target=fake.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
    return fake


class LocalAITest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.fake = server()
        self.addCleanup(self.fake.server_close)
        self.addCleanup(self.fake.shutdown)
        base = "http://127.0.0.1:%d/api/" % self.fake.server_port
        self.enterContext(patch.object(local_ai, "BASE", base))
        self.enterContext(patch.dict("os.environ", {"PISTON_EXECUTE_URL": ""}))
        self.app = app.create_app(self.root)
        self.app.testing = True
        self.client = self.app.test_client()

    def generate(self, **params):
        data = dict(text="Explain binary search.", language="python", mode="hybrid", model="test-coder:1b")
        return self.client.post("/api/generate", json={**data, **params}, headers=HEADERS)

    def test_local_only_selection(self):
        data = self.client.get("/api/ollama").json
        self.assertEqual(data["models"], ["test-coder:1b"])
        for model in ("test:cloud", "other", "https://example.invalid", "../name", "abc:cloud"):
            self.assertEqual(self.generate(model=model).status_code, 503)
        self.assertFalse(any(x[0] == "/api/chat" for x in self.fake.requests))

    def test_hybrid_compiler_first(self):
        result = self.generate(text="Read n. Print n * 2.", model="").json
        self.assertEqual(result["engine"], "compiler")
        self.assertIn("ir", result)
        self.assertEqual(self.fake.requests, [])

    def test_strict_diagnostics(self):
        self.assertEqual(self.generate(mode="compiler").status_code, 422)
        self.assertEqual(self.generate(text="  ").status_code, 422)
        self.assertEqual(self.generate(mode="other").status_code, 400)
        self.assertEqual(self.generate(language="").status_code, 400)
        self.assertEqual(self.fake.requests, [])

    def test_missing_model_keeps_diagnostic(self):
        data = self.generate(model="").json
        self.assertIn("diagnostic", data)
        self.assertTrue(data["setup"])
        self.assertEqual(data["diagnostic"]["line"], 1)

    def test_hybrid_answer_and_history(self):
        result = self.generate().json
        self.assertEqual(result["engine"], "ollama")
        self.assertIn("error", result["diagnostic"])
        self.assertNotIn("ir", result)
        self.assertEqual(result["code"], "print(42)\n")
        self.assertEqual([x[0] for x in self.fake.requests], ["/api/tags", "/api/show", "/api/chat"])
        chat = self.fake.requests[-1][1]
        self.assertEqual(chat["messages"][1]["content"], "Explain binary search.")
        self.assertEqual(chat["format"], local_ai.SCHEMA)
        self.assertFalse(chat["stream"])
        stored, = self.client.get("/api/history").json
        for key in result:
            self.assertEqual(stored[key], result[key])
        self.assertEqual(self.app.test_client().get("/api/history").json, [])
        self.assertEqual(self.client.delete("/api/history/" + str(stored["id"]), headers=HEADERS).status_code, 200)

    def test_direct_questions_all_targets(self):
        for lang, title in local_ai.LANGUAGES.items():
            r = self.generate(text="Print 42.", mode="ollama", language=lang)
            self.assertEqual(r.status_code, 200)
            self.assertIsNone(r.json["diagnostic"])
            self.assertIn(title, self.fake.requests[-1][1]["messages"][0]["content"])

    def test_model_alias_to_cloud_never_receives_prompt(self):
        for attr in ("remote_host", "remote_model"):
            self.fake.details[attr] = "hidden provider"
            self.assertEqual(self.generate().status_code, 503)
            del self.fake.details[attr]
        self.fake.details["capabilities"] = ["embedding"]
        self.assertEqual(self.generate().status_code, 503)
        self.assertFalse(any(path == "/api/chat" for path, _ in self.fake.requests))

    def test_invalid_answers_not_saved(self):
        for bad in ({"done": False}, {"done": True, "done_reason": "length"},
                    {"done": True, "message": {"content": "not json"}},
                    {"done": True, "message": {"content": '{"code":"hello"}'}}):
            self.fake.answer = bad
            self.assertEqual(self.generate().status_code, 503)
        self.assertEqual(self.client.get("/api/history").json, [])

    def test_model_download_is_explicit_and_fixed(self):
        path = "/api/ollama/download"
        self.assertEqual(self.client.post(path, json={}).status_code, 403)
        self.assertEqual(self.client.post(path, json={"confirm": "another"}, headers=HEADERS).status_code, 400)
        self.assertEqual(self.fake.requests, [])
        body = {"confirm": local_ai.STARTER}
        self.assertEqual(self.client.post(path, json=body, headers=HEADERS).status_code, 202)
        for _ in range(100):
            status = self.client.get("/api/ollama/progress").json
            if status["state"] != "running":
                break
            time.sleep(0.01)
        self.assertEqual(status["state"], "ready")
        self.assertEqual(self.client.get("/api/ollama").json["models"][0], local_ai.STARTER)
        self.client.post(path, json=body, headers=HEADERS)
        self.assertEqual([body for path, body in self.fake.requests if path == "/api/pull"],
                         [{"model": local_ai.STARTER, "stream": True}])

    def test_inaccessible_service(self):
        with patch("local_ai._open", side_effect=local_ai.AIError("Start Ollama")):
            status = self.client.get("/api/ollama").json
            self.assertFalse(status["available"])
            self.assertEqual(self.generate().status_code, 503)
            self.assertEqual(self.generate(text="Print 42.").status_code, 200)

    def test_execution_refuses_ai_mode(self):
        with patch.dict("os.environ", {"PISTON_EXECUTE_URL": "https://sandbox.example/execute"}):
            alternate = app.create_app(self.root).test_client()
        with patch("app.run_remote") as runner:
            r = alternate.post("/api/run", json={"mode":"ollama","text":"Print 1.","language":"c"},
                               headers=HEADERS)
            self.assertEqual(r.status_code, 400)
            runner.assert_not_called()

    def test_upgrade_preserves_existing_history(self):
        old = self.root / "old"
        old.mkdir()
        with closing(sqlite3.connect(old / "history.sqlite3")) as db:
            db.executescript("""
                CREATE TABLE program(id INTEGER PRIMARY KEY,owner TEXT,text TEXT,language TEXT,
                                     code TEXT,created TEXT);
                INSERT INTO program VALUES(1,'original','Print 1.','python','print(1)','old date');
            """)
        client = app.create_app(old).test_client()
        with client.session_transaction() as s:
            s["owner"] = "original"
        self.assertEqual(client.get("/api/history").json[0]["code"], "print(1)")

    def test_existing_window(self):
        with patch("launcher.running", return_value=True), patch("launcher.open_window") as show:
            launch(lambda: self.fail("Server should not restart"))
            show.assert_called_once()


if __name__ == "__main__":
    unittest.main()
