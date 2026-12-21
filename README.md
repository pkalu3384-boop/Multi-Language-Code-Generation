# Multi-Language-Code-Generation

CSA1407 - COMPILER DESIGN

## Parseform

**Development of a Multi-Language Code Generation Web Application from Plain English Algorithm Descriptions Using Grammar-Based Translation**

Parseform translates structured English into Python, C, C++ and Java. A deterministic compiler recognizes a restricted grammar, checks names and types, builds a shared intermediate representation (IR) and emits one source file. It needs no AI account or API key. The React assets, fonts, highlighting and compiler bundle are included.

## Open from the Windows desktop

1. Download this repository with **Code → Download ZIP** and extract it.
2. Open the **desktop** folder and double-click **Install-Parseform.bat** once.
3. Parseform opens immediately. Use the **Parseform** desktop icon next time. You can also pin the shortcut to the taskbar for single-click access.

The installer copies the standalone HTML and icon to `%LOCALAPPDATA%\Parseform\Desktop` for your Windows account. It uses the Windows desktop location, including redirected desktops. It opens an app window in Edge or Chrome when available, with the default HTML application as a fallback. It requires no Python, administrator access or package downloads. Run the installer again from a newer extracted copy to update it.

**Portable option** — Open [Parseform.html](desktop/Parseform.html) after downloading the file. You can move this one file to your desktop or a USB drive. The compiler, examples, analysis and IR simulator are embedded. History depends on the browser and file location. Keep the file in the same place to retain local history. The desktop version does not use the Flask database or a remote runner.

To remove the installed shortcut, delete the Parseform desktop icon and the `%LOCALAPPDATA%\Parseform\Desktop` folder. Browser data is managed separately.

## Run the full Flask and SQLite version on Windows

1. Extract the entire ZIP to a writable folder.
2. Use 64-bit Python 3.11 or 3.12. If you install Python, enable the launcher or add Python to PATH.
3. Double-click **Start-Parseform.bat**. On first use, the launcher creates a virtual environment and installs the packages in requirements.txt. This step needs internet access.
4. The browser opens [the local workspace](http://127.0.0.1:8000/). Keep the command window open. Press Ctrl+C there to stop the server.
5. Start the same launcher again for future sessions. After installation, translation, history and simulation work offline.

If the launcher does not open the browser, visit the local workspace link above. Port 8000 must be available. Opening the HTML directly bypasses Flask. The Windows launcher is included for convenience. The integration tests were run on Linux with Python 3.12.

### Manual start in Windows PowerShell

Run from the extracted project folder.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

### Manual start on Linux or macOS

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

## Three-minute capstone demonstration

1. Open Workspace. The starting Python sample illustrates the result. No language is selected. Click **Generate code** to show the selection check.
2. Select **Python**, then click **Generate code**. Open **Input**, enter 7 and 5 on separate lines, and choose **Simulate**. The final line is 12.
3. Open **Analysis**. Show the original sentence, token categories and line positions, the parsed input and output, and the IR. Use **Raw JSON** to show the addition expression inside the print instruction.
4. Return to Workspace and select **Java**. Generate again. The input and IR remain the same. The output now uses Scanner and a Main class. Download Main.java.
5. Open **Examples**, choose **Student grading**, select a language and generate. Try 90, 75 and 49 in separate simulations. Inspect the nested conditional nodes.
6. Replace the text with `Read n. Print missing + 1.` to demonstrate a diagnostic for an undeclared variable. Reopen the working program from **History**.

The grammar guide in the header contains editable patterns. Ctrl+Enter generates in the workspace. The output editor is read-only. Edit the English and regenerate to keep source, analysis and simulation synchronized.

## Architecture

| Location | Responsibility |
| --- | --- |
| app.py | Flask API, persistent SQLite history, program generation and optional remote execution |
| compiler/parser.js | Tokenization with positions, sentence normalization, recursive block recognition |
| compiler/ir.js | Name and type checks, precedence parser, desugaring into shared IR |
| compiler/emit.js | Four language targets, declarations, expression formatting and runtime helpers |
| compiler/simulate.js | Bounded interpreter for the structured IR |
| src/app.jsx and src/pages.jsx | Workspace, home page, analysis, examples, grammar guide and history |
| src/ui.jsx and src/styles.css | Editor, syntax highlighting, responsive layout and themes |
| src/api.js and src/work.js | Storage adapter and dedicated simulation worker |
| public and dist | Static sources and prebuilt assets, including third-party licenses |
| tests | Grammar, diagnostic, output and Flask regression tests |

The local backend loads a fixed JavaScript compiler bundle into MiniRacer. It calls the compiler with the English text as data. Flask never evaluates the generated Python, C, C++ or Java source. The separately hosted browser demo imports the same compiler modules directly and saves its last 100 records in browser storage. Its history is independent from the Flask edition.

### API

All application requests use the same origin. For POST and DELETE include the X-Parseform header with value 1. The server accepts JSON request bodies.

| Method | Path | Result |
| --- | --- | --- |
| GET | /api/config | Availability of native execution |
| POST | /api/generate | Takes text and language. Returns text, language, tokens, parsed instructions, IR and code. Stores successful results. |
| GET | /api/history | Up to 100 latest entries for this browser session, newest first |
| DELETE | /api/history/{id} | Removes one entry belonging to the current browser session |
| POST | /api/run | Takes text, language and input. Regenerates code and sends it to a configured remote service. Returns 503 when disabled. |

Language IDs are python, c, cpp and java. Invalid requests return 400, grammar errors return 422 with an error and line, and the runner adapter returns 502 for an unavailable upstream service. Execution responses include output or error and a stage indicating compile or run.

### History and privacy

The local app creates instance/history.sqlite3 and instance/session.key at first startup. Each row contains an ID, anonymous owner key, original input, language, source code and UTC timestamp. The signed browser cookie links a session to its records. Runtime inputs are excluded from history. Clearing cookies or changing browser profiles breaks the link to earlier entries. Keep the instance folder private and exclude it when sharing the project. This local teaching project binds to the loopback interface. It has no multi-user login or public hosting hardening.

## Simulation and execution

**Simulate** walks only the IR in a dedicated browser worker. It echoes the provided numbers, then shows the output. The simulator limits operations to 50,000, output to 12,000 characters and worker time to two seconds. It detects missing or malformed input, division by zero and signed 64-bit overflow. A program can hit these limits even if a native implementation would finish.

**Run code** starts disabled. Generation, analysis, download, simulation and history stay available. To enable native execution in the Flask edition, an operator must supply the complete HTTPS execute URL for an isolated [Piston-compatible service](https://github.com/engineer-man/piston#api) on a separate host. Use a service with the required runtimes installed, disabled outbound network access, resource limits and an access policy appropriate for students. Verify its isolation before use. The adapter cannot verify the operator's sandbox configuration.

Set PISTON_EXECUTE_URL in the server environment to the URL ending in /api/v2/execute. Optionally supply PISTON_TOKEN for bearer authentication. Restart the app. The adapter uses a fixed target filename, the selected language, version wildcard, freshly regenerated source, standard input and time limits. Clicking Run code transmits the generated source and input to that service. No service or credentials are bundled. Remote communication was tested with mocked success and failure responses only.

For an offline native demonstration, download a program, inspect it and run it in an appropriate development environment. For Java, retain the filename Main.java. Provide one integer per input line.

## Development and verification

Node.js is optional unless rebuilding or running the JavaScript tests. Use Node 22 or newer and npm from the project folder.

```sh
npm ci
npm run build
npm test
python -m unittest discover -s tests -v
```

Use the virtual environment's Python for the last command. Restart Flask after rebuilding. The build bundles the browser app, the compiler used by Flask and the self-contained desktop/Parseform.html file.

For a separate offline cross-language test, use a Linux development machine with python3, gcc, g++, and a JDK with Java source-file mode. Run `node tests/native.mjs`. This script compiles or runs only the included test fixtures in a temporary directory. It does not accept external programs and is never invoked by the web application.

Validation of this release covered 64 compiler and simulator tests, 7 Flask integration tests, and 25 fixture programs run in 4 languages for 100 native runs. See GRAMMAR.md for the supported syntax and implementation limits.
