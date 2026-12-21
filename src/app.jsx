import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  CodeXml,
  CornerDownLeft,
  Info,
  Play,
  RefreshCw,
  Sparkles,
  Terminal,
  Text,
  Trash2,
} from "lucide-react";
import { compile } from "../compiler/index.js";
import { api, localApp } from "./api.js";
import { examples } from "./examples.js";
import { Header, Title, Modal, Lang, names, steps, nav, Code, CodeActions, Pipeline } from "./ui.jsx";
import { Guide, Picker, Gallery, Analysis, HomePage, HistoryPage } from "./pages.jsx";
import { simulatorWorker } from "./resources.js";
import { AIAnalysis, AIOrigin, AIResponse, ModeBar, Setup, useOllama } from "./ollama.jsx";
import "./styles.css";
import "./ollama.css";
const demo = compile(examples[0][2], "python");
const route = () => {
  const [p, k] = location.hash.slice(1).split("/");
  return [Object.hasOwn(nav, p) ? p : "workspace", steps.some((s) => s[2] === k) ? k : "tokens"];
};
function Console({ result, enabled, input, setInput }) {
  const [tab, change] = useState("console"),
    [log, setLog] = useState(null),
    [busy, setBusy] = useState(false);
  const worker = useRef(null),
    job = useRef(0);
  useEffect(() => {
    setLog(null);
    change("console");
    setBusy(false);
    return () => {
      job.current++;
      worker.current?.terminate();
    };
  }, [result]);
  async function execute(real) {
    const id = ++job.current;
    setBusy(true);
    change("console");
    setLog(null);
    const done = (data) => {
      if (job.current !== id) return;
      setBusy(false);
      setLog({ ...data, real });
    };
    if (real) {
      try {
        done(await api.run(result.text, result.language, input));
      } catch (e) {
        done({ error: e.message });
      }
      return;
    }
    try {
      const w = (worker.current = simulatorWorker());
      const timeout = setTimeout(() => {
        w.terminate();
        done({ error: "Simulation timed out." });
      }, 2000);
      const finish = (data) => {
        clearTimeout(timeout);
        w.terminate();
        done(data);
      };
      w.onmessage = (e) => finish(e.data);
      w.onerror = () => finish({ error: "Simulation worker unavailable." });
      w.postMessage({ ir: result.ir, input });
    } catch (e) {
      done({ error: e.message });
    }
  }
  return (
    <div className="console">
      <div className="line tabs">
        <div className="row">
          <button className={tab === "console" ? "chosen" : ""} onClick={() => change("console")}>
            <Terminal />
            Console
          </button>
          <button className={tab === "input" ? "chosen" : ""} onClick={() => change("input")}>
            Input{input.trim() && <i />}
          </button>
        </div>
        <div className="row">
          {result && (
            <button
              className="simulate"
              onClick={() => execute(false)}
              disabled={busy}
              title="Simulate the intermediate representation locally"
            >
              Simulate
            </button>
          )}
          <button
            className="run"
            title={
              !enabled
                ? "Online execution is disabled"
                : !result
                  ? "Generate code to run it"
                  : "Run code remotely"
            }
            disabled={!enabled || !result || busy}
            onClick={() => execute(true)}
          >
            <Play />
            Run code
          </button>
        </div>
      </div>
      <div className="console-body" aria-live="polite">
        {tab === "input" ? (
          <textarea
            autoFocus
            maxLength={4096}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter runtime input, one integer per line"
            aria-label="Runtime input"
          />
        ) : busy ? (
          <p>Running…</p>
        ) : log ? (
          <div className="logs">
            <small>
              {log.real
                ? log.error
                  ? log.stage === "compile"
                    ? "Compilation error"
                    : "Execution error"
                  : "Program output"
                : log.error
                  ? "Simulation error"
                  : "IR simulation"}
            </small>
            <pre className={log.error ? "danger" : ""}>
              {log.error || log.output || "Completed without output."}
            </pre>
          </div>
        ) : (
          <div className="hint">
            <Info />
            <div>
              <strong>
                {enabled ? "Isolated execution configured" : "Online execution is disabled"}
              </strong>
              <p>
                {enabled
                  ? "Generate a program, supply input and run it."
                  : result
                    ? "Use Input to test values with Simulate, or download the code."
                    : "You can still generate and download code."}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
function App() {
  const [[page, section], navigate] = useState(route);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("parseform.theme") || "dark";
    } catch {
      return "dark";
    }
  });
  const ai = useOllama();
  const [mode, setMode] = useState(() => {
    if (!localApp) return "compiler";
    try {
      const saved = localStorage.getItem("parseform.mode");
      if (["compiler", "hybrid", "ollama"].includes(saved)) return saved;
    } catch {}
    return "hybrid";
  });
  const [text, write] = useState(examples[0][2]),
    [lang, select] = useState(""),
    [input, setInput] = useState(examples[0][3]);
  const [program, setProgram] = useState(null),
    [modal, open] = useState(""),
    [notice, toast] = useState(""),
    [enabled, enable] = useState(false);
  const [busy, loading] = useState(false),
    [error, fail] = useState(null),
    [pristine, preview] = useState(true);
  const area = useRef(),
    gutter = useRef(),
    ticker = useRef(),
    right = useRef(),
    revision = useRef(0);
  const notify = (msg) => {
    clearTimeout(ticker.current);
    toast(msg);
    ticker.current = setTimeout(() => toast(""), 2600);
  };
  const jump = (key) => {
    location.hash = "analysis/" + key;
  };
  useEffect(() => {
    const change = () => {
      const [name, part] = route();
      navigate([name, part]);
      open("");
      if (name !== page) window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [page]);
  useEffect(() => {
    document.title = nav[page][0] + " · Parseform";
  }, [page]);
  useEffect(() => {
    api
      .config()
      .then((c) => enable(c.execution))
      .catch(() => notify("Cannot connect to the runner."));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("parseform.theme", theme);
    } catch {}
  }, [theme]);
  const reset = () => {
    revision.current++;
    loading(false);
    setProgram(null);
    fail(null);
    preview(false);
  };
  function switchMode(next) {
    if (next === mode) return;
    reset();
    setMode(next);
    try {
      localStorage.setItem("parseform.mode", next);
    } catch {}
  }
  function edit(v) {
    reset();
    write(v);
    setInput("");
  }
  function choose(v) {
    if (v === lang) return;
    reset();
    select(v);
  }
  function load(e) {
    reset();
    if (e[1] === "Local AI" && mode === "compiler") switchMode("hybrid");
    write(e[2]);
    setInput(e[3]);
    open("");
    location.hash = "workspace";
    notify(e[0] + " loaded");
  }
  function reopen(r) {
    reset();
    write(r.text);
    select(r.language);
    setInput("");
    setMode(r.mode || "compiler");
    if (r.engine === "ollama") {
      setProgram(r);
      if (ai.service.models.includes(r.model)) ai.choose(r.model);
      location.hash = "workspace";
      return;
    }
    const p = compile(r.text, r.language);
    if (p.error) fail(p);
    else setProgram({ ...p, code: r.code });
    location.hash = "workspace";
  }
  async function generate() {
    if (busy) return;
    fail(null);
    if (!text.trim()) {
      fail({ error: "Enter an algorithm or choose an example." });
      area.current.focus();
      return;
    }
    if (!lang) {
      fail({ error: "Select a target language to generate code." });
      return;
    }
    if (mode === "ollama" && !ai.model) {
      open("setup");
      return;
    }
    const id = ++revision.current;
    loading(true);
    try {
      const p = await api.generate(text, lang, mode, ai.model);
      if (id !== revision.current) return;
      preview(false);
      if (p.error) {
        setProgram(null);
        fail(p);
        return;
      }
      setProgram(p);
      notify(
        p.warning || (p.engine === "ollama" ? "Ollama answer ready" : names[lang] + " code generated"),
      );
      if (window.innerWidth <= 850)
        requestAnimationFrame(() => right.current?.scrollIntoView({ behavior: "smooth" }));
    } catch (e) {
      if (id === revision.current) fail({ error: e.message });
    } finally {
      if (id === revision.current) loading(false);
    }
  }
  useEffect(() => {
    const fn = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && page === "workspace" && !modal) {
        e.preventDefault();
        generate();
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  });
  const shown = program || (pristine && mode !== "ollama" ? demo : null);
  const close = () => open("");
  return (
    <>
      <Header
        page={page}
        theme={theme}
        toggle={() => setTheme(theme === "dark" ? "light" : "dark")}
        guide={() => open("guide")}
      />
      <main className="wrap" key={page}>
        {page === "workspace" ? (
          <>
            <Title
              title="Code workspace"
              desc={
                localApp
                  ? "Translate algorithms or ask a programming question on your laptop."
                  : "Translate plain English algorithms into executable code."
              }
            />
            {localApp && (
              <ModeBar mode={mode} change={switchMode} ai={ai} settings={() => open("setup")} />
            )}
            <div className="workspace">
              <section className="panel input-panel">
                <div className="line panel-head">
                  <h2>
                    <Text />
                    {mode === "ollama" ? "Programming question" : "English input"}
                  </h2>
                  <button
                    className="secondary examples"
                    onClick={() => open("examples")}
                    aria-label="Example programs"
                  >
                    <BookOpen />
                    Examples
                    <ChevronDown />
                  </button>
                </div>
                <div className="input-box paper">
                  <div className="editor">
                    <pre className="linenums" ref={gutter} aria-hidden>
                      {text
                        .split("\n")
                        .map((_, i) => i + 1)
                        .join("\n")}
                    </pre>
                    <textarea
                      value={text}
                      ref={area}
                      maxLength={4000}
                      spellCheck="false"
                      wrap="soft"
                      onChange={(e) => edit(e.target.value)}
                      onScroll={(e) => {
                        gutter.current.scrollTop = e.target.scrollTop;
                      }}
                      placeholder={
                        mode === "ollama"
                          ? "Explain binary search and write a working example."
                          : "Ask the user for two numbers and print their sum."
                      }
                      aria-label="English algorithm"
                    />
                  </div>
                  <div className="line counter">
                    <span>{text.length.toLocaleString("en-US")} / 4,000</span>
                    <button
                      onClick={() => {
                        edit("");
                        area.current.focus();
                      }}
                      disabled={!text}
                    >
                      <Trash2 />
                      Clear input
                    </button>
                  </div>
                </div>
                <div className="lower">
                  <h3>Target language</h3>
                  <div className="languages" role="group" aria-label="Select target language">
                    {Object.keys(names).map((k) => (
                      <button key={k} onClick={() => choose(k)} aria-pressed={lang === k}>
                        <Lang id={k} />
                        {names[k]}
                      </button>
                    ))}
                  </div>
                  {error && (
                    <div className="error" role="alert">
                      <AlertCircle />
                      <div>
                        {error.diagnostic && (
                          <p>
                            Line {error.diagnostic.line} · {error.diagnostic.error}
                          </p>
                        )}
                        {error.line && <b>Line {error.line} · </b>}
                        {error.error}
                        {error.setup && (
                          <button className="ai-help" onClick={() => open("setup")}>
                            Ollama setup
                          </button>
                        )}
                        {localApp && error.line && mode === "compiler" && (
                          <button className="ai-help" onClick={() => switchMode("ollama")}>
                            Switch to Ollama
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  <button className="generate primary" onClick={generate} disabled={busy}>
                    {program ? <RefreshCw /> : <Sparkles />}
                    {busy
                      ? "Generating…"
                      : mode === "ollama"
                        ? "Ask Ollama"
                        : program
                          ? "Regenerate code"
                          : "Generate code"}
                    <kbd>
                      Ctrl <CornerDownLeft />
                    </kbd>
                  </button>
                </div>
              </section>
              <section className="panel output-panel" ref={right}>
                <div className="line panel-head">
                  <h2>
                    <CodeXml />
                    {program?.engine === "ollama" ? "AI draft" : "Generated code"}
                  </h2>
                  <CodeActions program={shown} notify={notify} expand={() => open("expanded")} />
                </div>
                {busy && mode !== "compiler" ? (
                  <div className="code paper waiting" role="status">
                    <Sparkles />
                    <strong>Working on your question…</strong>
                    <span>The first model load can take a few minutes.</span>
                  </div>
                ) : shown ? (
                  <Code program={shown} sample={!program} />
                ) : (
                  <div className="code paper waiting">
                    <CodeXml />
                    <strong>{lang ? names[lang] + " output" : "Source code"}</strong>
                    <span>
                      {lang
                        ? mode === "ollama"
                          ? "Click Ask Ollama to get code and an explanation."
                          : "Click Generate code to translate your algorithm."
                        : "Select a language and generate your code."}
                    </span>
                  </div>
                )}
                {program?.engine === "ollama" ? (
                  <AIResponse key={program.code} program={program} go={() => jump("source")} />
                ) : mode === "ollama" ? (
                  <div className="ai-origin">
                    <Info />
                    <p>
                      Ollama gives you a code draft, an explanation and an example. Review and test the
                      draft before using it.
                    </p>
                  </div>
                ) : (
                  <Console result={program} enabled={enabled} input={input} setInput={setInput} />
                )}
              </section>
            </div>
            {program?.engine === "ollama" ? (
              <AIOrigin program={program} />
            ) : (
              mode !== "ollama" && <Pipeline jump={jump} />
            )}
          </>
        ) : page === "home" ? (
          <HomePage load={load} />
        ) : page === "examples" ? (
          <Gallery load={load} />
        ) : page === "history" ? (
          <HistoryPage reopen={reopen} notify={notify} />
        ) : program?.engine === "ollama" ? (
          <AIAnalysis program={program} notify={notify} />
        ) : mode === "ollama" ? (
          <>
            <Title
              title="AI answer details"
              desc="Ask a question to see the model, explanation and example here. Select Compiler to inspect grammar and IR."
            />
            <a className="secondary" href="#workspace">
              Back to workspace
            </a>
          </>
        ) : (
          <Analysis
            program={program || demo}
            sample={!program}
            section={section}
            jump={jump}
            notify={notify}
          />
        )}
      </main>
      {modal === "setup" && localApp && (
        <Modal title="Ollama setup" close={close}>
          <Setup ai={ai} close={close} />
        </Modal>
      )}
      {modal === "examples" && (
        <Modal title="Example programs" close={close}>
          <Picker load={load} />
        </Modal>
      )}
      {modal === "guide" && (
        <Modal title="Grammar guide" close={close}>
          <Guide load={load} />
        </Modal>
      )}
      {modal === "expanded" && shown && (
        <Modal wide title={names[shown.language] + " source" + (program ? "" : " sample")} close={close}>
          <CodeActions program={shown} notify={notify} />
          <Code program={shown} full sample={!program} />
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          <Check />
          {notice}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
