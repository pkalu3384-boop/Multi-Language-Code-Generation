"""Launch a single loopback instance, or reopen the existing workspace."""
import http.client
import os
from pathlib import Path
import subprocess
import webbrowser

HOST = "127.0.0.1"
PORT = 8000
URL = f"http://{HOST}:{PORT}/"


def open_window():
    if os.name == "nt":
        for key in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            if not os.environ.get(key):
                continue
            for rel in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"):
                browser = Path(os.environ[key]) / rel
                if browser.is_file():
                    try:
                        subprocess.Popen([str(browser), "--app=" + URL])
                        return
                    except OSError:
                        continue
    webbrowser.open(URL)


def running():
    connection = http.client.HTTPConnection(HOST, PORT, timeout=2)
    try:
        connection.request("GET", "/api/config")
        response = connection.getresponse()
        return response.status == 200 and response.getheader("X-Parseform-Edition") == "hybrid"
    except (OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


def launch(factory):
    from waitress import create_server
    if running():
        open_window()
        return
    try:
        server = create_server(factory(), host=HOST, port=PORT, threads=6)
    except OSError as exc:
        raise SystemExit("Cannot start on port 8000. Close the previous server and try again.") from exc
    print(f"Parseform is available at {URL}  (Ctrl+C to stop)")
    open_window()
    server.run()
