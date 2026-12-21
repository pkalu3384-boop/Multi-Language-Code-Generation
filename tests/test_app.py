"""Flask integration tests. No external calls or local program execution."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import app

HEADERS = {"X-Parseform": "1"}
PROGRAM = {"text": "Ask the user for two numbers and print their sum.", "language": "python"}


class AppTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        with patch.dict("os.environ", {"PISTON_EXECUTE_URL": ""}):
            self.app = app.create_app(self.directory)
        self.app.testing = True
        self.client = self.app.test_client()

    def post(self, data, path="/api/generate"):
        return self.client.post(path, json=data, headers=HEADERS)

    def test_index_and_config(self):
        index = self.client.get("/")
        self.assertIn(b'content="flask"', index.data)
        self.assertIn("frame-ancestors", index.headers["Content-Security-Policy"])
        self.assertEqual(self.client.get("/api/config").json, {"execution": False})
        for name in ("app.js", "work.js", "app.css", "assets/java.svg"):
            with self.client.get("/" + name) as result:
                self.assertEqual(result.status_code, 200)

    def test_history_separation_and_deletion(self):
        out = self.post(PROGRAM).json
        row, = self.client.get("/api/history").json
        self.assertEqual(row["code"], out["code"])
        self.assertEqual(row["text"], PROGRAM["text"])
        other = self.app.test_client()
        self.assertEqual(other.get("/api/history").json, [])
        url = "/api/history/" + str(row["id"])
        self.assertEqual(other.delete(url, headers=HEADERS).status_code, 404)
        self.assertEqual(self.client.delete(url, headers=HEADERS).status_code, 200)
        self.assertEqual(self.client.get("/api/history").json, [])

    def test_persistence_across_restarts(self):
        self.post(PROGRAM)
        client = app.create_app(self.directory).test_client()
        cookie = self.client.get_cookie("parseform")
        client.set_cookie(cookie.key, cookie.value)
        self.assertEqual(client.get("/api/history").json[0]["language"], "python")

    def test_shared_ir(self):
        results = [self.post({**PROGRAM, "language": lang}).json for lang in app.TARGETS]
        for result in results:
            self.assertEqual(result["ir"], results[0]["ir"])
            self.assertEqual(result["tokens"], results[0]["tokens"])
        self.assertEqual(len({r["code"] for r in results}), 4)

    def test_reject_invalid(self):
        self.assertEqual(self.client.post("/api/generate", json=PROGRAM).status_code, 403)
        for bad in ({}, {"text": "Read n."}, {**PROGRAM, "language": "other"},
                    {**PROGRAM, "text": None}, {**PROGRAM, "text": "x"*4001}):
            self.assertEqual(self.post(bad).status_code, 400)
        for text in ("Read n.\nPrint unknown.", "Go online.", "Print 1/0.", ""):
            response = self.post({**PROGRAM, "text": text})
            self.assertEqual(response.status_code, 422)
            self.assertIn("line", response.json)
            self.assertNotIn("code", response.json)
        self.assertFalse(self.client.get("/api/history").json)

    def test_unconfigured_runner(self):
        self.assertEqual(self.post(PROGRAM, "/api/run").status_code, 503)
        with patch.dict("os.environ", {"PISTON_EXECUTE_URL": "http://example.org/execute"}):
            c = app.create_app(self.directory).test_client()
            self.assertFalse(c.get("/api/config").json["execution"])

    @patch("app.urllib.request.build_opener")
    def test_mock_runner(self, mocked):
        with patch.dict("os.environ", {"PISTON_EXECUTE_URL": "https://sandbox.example/api/v2/execute"}):
            self.client = app.create_app(self.directory).test_client()
        self.assertTrue(self.client.get("/api/config").json["execution"])
        self.assertEqual(self.post({**PROGRAM, "text": "Go online."}, "/api/run").status_code, 422)
        mocked.assert_not_called()
        for response, stage, key, value in [
            ({"compile": {"code": 1, "stderr": "syntax error"}}, "compile", "error", "syntax error"),
            ({"run": {"code": 1, "output": "runtime error"}}, "run", "error", "runtime error"),
            ({"run": {"code": 0, "output": "12"}}, "run", "output", "12"),
        ]:
            req = mocked.return_value.open
            req.return_value.__enter__.return_value.read.return_value = json.dumps(response).encode()
            result = self.post({**PROGRAM, "code": "external source", "input": "7\n5"}, "/api/run")
            self.assertEqual(result.json, {key: value, "stage": stage})
            payload = json.loads(req.call_args.args[0].data)
            self.assertIn("print(a + b)", payload["files"][0]["content"])
            self.assertNotIn("external source", payload["files"][0]["content"])
            self.assertEqual(payload["stdin"], "7\n5")
        self.assertEqual(self.client.get("/api/history").json, [])


if __name__ == "__main__":
    unittest.main()
