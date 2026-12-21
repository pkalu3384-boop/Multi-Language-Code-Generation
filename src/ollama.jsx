import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  ChevronDown,
  Cpu,
  Download,
  Info,
  Network,
  RefreshCw,
  Settings2,
  Sparkles,
  Terminal,
} from "lucide-react";
import { api, localApp } from "./api.js";
import { Code, CodeActions, Title, names } from "./ui.jsx";

const choices = [
  ["compiler", "Compiler", Terminal, "Use only the grammar and shared IR."],
  ["hybrid", "Hybrid", Network, "Try the compiler first, then your local model."],
  ["ollama", "Ollama", Bot, "Send the question directly to your selected model."],
];

export function useOllama() {
  const [service, setService] = useState({ models: [], available: false, checking: true });
  const [model, setModel] = useState("");
  const [progress, setProgress] = useState({ state: "idle" });
  const [installing, setInstalling] = useState(false);
  const serial = useRef(0);
  function choose(value) {
    setModel(value);
    try {
      localStorage.setItem("parseform.ollama.model", value);
    } catch {}
  }
  const refresh = useCallback(async () => {
    if (!localApp) return;
    const id = ++serial.current;
    setService((s) => ({ ...s, checking: true }));
    try {
      const data = await api.models();
      if (serial.current !== id) return;
      if (!Array.isArray(data.models)) throw Error();
      setService({ ...data, checking: false });
      setProgress(data.download || { state: "idle" });
      let previous = "";
      try {
        previous = localStorage.getItem("parseform.ollama.model") || "";
      } catch {}
      setModel(data.models.includes(previous) ? previous : data.models[0] || "");
    } catch {
      if (serial.current !== id) return;
      setService({
        models: [],
        available: false,
        checking: false,
        error: "Restart the Parseform AI launcher and try again.",
      });
      setModel("");
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (progress.state !== "running") return;
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const data = await api.downloadProgress();
        if (!alive) return;
        setProgress(data);
        if (data.state === "ready") refresh();
      } catch {
        if (alive)
          setProgress({ state: "error", message: "Lost connection. Refresh to check the download." });
      }
    }, 1100);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [progress, refresh]);
  async function install() {
    if (installing || progress.state === "running") return;
    setInstalling(true);
    try {
      const result = await api.installModel(service.starter);
      setProgress(result.error ? { state: "error", message: result.error } : result);
      if (result.state === "ready") refresh();
    } catch {
      setProgress({ state: "error", message: "Cannot reach Parseform. Restart the launcher." });
    } finally {
      setInstalling(false);
    }
  }
  return { model, choose, service, progress, installing, refresh, install };
}

export function ModeBar({ mode, change, settings, ai }) {
  const { model, service, progress } = ai;
  const label =
    progress.state === "running"
      ? "Downloading…"
      : service.checking
        ? "Checking Ollama…"
        : model || "Set up Ollama";
  return (
    <div className="mode-bar">
      <div className="mode-list" role="group" aria-label="Generation mode">
        {choices.map(([key, title, Icon, help]) => (
          <button key={key} title={help} aria-pressed={mode === key} onClick={() => change(key)}>
            <Icon />
            {title}
          </button>
        ))}
      </div>
      <span className="mode-hint">{choices.find((x) => x[0] === mode)[3]}</span>
      <button className="model-button" aria-label="Ollama setup" onClick={settings}>
        <Cpu />
        <span>{label}</span>
        <Settings2 />
      </button>
    </div>
  );
}

export function Setup({ ai, close }) {
  const { model, choose, service: s, progress, install, installing, refresh } = ai;
  const downloading = progress.state === "running" || installing;
  return (
    <div className="ai-setup">
      <p>
        Use a coding model on this computer. Your question goes to the local Ollama service. The grammar
        compiler works independently.
      </p>
      <div className="model-status">
        <div className="line">
          <strong>
            <Cpu />
            {s.checking ? "Checking Ollama…" : s.available ? "Ollama connected" : "Ollama unavailable"}
          </strong>
          <button className="secondary" onClick={refresh} disabled={s.checking || installing}>
            <RefreshCw />
            Refresh
          </button>
        </div>
        {s.error && <p>{s.error}</p>}
        {s.available && s.models.length > 0 && (
          <label>
            Local model
            <span className="select-model">
              <select aria-label="Local model" value={model} onChange={(e) => choose(e.target.value)}>
                {s.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </span>
          </label>
        )}
        {!s.checking && !s.available && (
          <div>
            <p>Install Ollama for Windows, open it from the Start menu, then refresh here.</p>
            <a
              className="secondary"
              href="https://ollama.com/download/windows"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download />
              Get Ollama for Windows
            </a>
          </div>
        )}
      </div>
      {s.available && !s.models.includes(s.starter) && (
        <div className="model-offer">
          <h3>Qwen2.5 Coder · 1.5B</h3>
          <p>
            Starter coding model for laptops. Download once through Ollama, then use it offline. The
            download uses about 986 MB of data.
          </p>
          <button onClick={install} disabled={downloading || s.checking} className="secondary">
            <Download />
            {downloading ? "Downloading…" : "Download model · 986 MB"}
          </button>
        </div>
      )}
      {progress.message && (
        <p role="status" className={progress.state === "error" ? "danger" : ""}>
          {progress.message}
        </p>
      )}
      <div className="model-tip">
        <Info />
        Only choose a downloaded text model. AI answers may have mistakes. Review them before using the
        code.
      </div>
      <button className="primary" onClick={close}>
        {model ? "Done" : "Back to workspace"}
      </button>
    </div>
  );
}

export function AIResponse({ program, go }) {
  const [tab, set] = useState("explanation");
  return (
    <div className="ai-response">
      <div className="line tabs">
        <div className="row">
          <button className={tab === "explanation" ? "chosen" : ""} onClick={() => set("explanation")}>
            <Sparkles />
            Explanation
          </button>
          <button className={tab === "example" ? "chosen" : ""} onClick={() => set("example")}>
            Example
          </button>
        </div>
        <button className="ai-detail" onClick={go}>
          Details
        </button>
      </div>
      <div tabIndex={0} className="ai-prose">
        {program[tab]}
      </div>
    </div>
  );
}

export function AIOrigin({ program }) {
  return (
    <div className="ai-origin">
      <Bot />
      <div>
        <strong>AI draft · {program.model}</strong>
        <p>
          {program.diagnostic
            ? "The grammar compiler could not translate this question. Hybrid mode used Ollama."
            : "Ollama answered this question directly."}{" "}
          Review the code before running it.
        </p>
      </div>
    </div>
  );
}
export function AIAnalysis({ program, notify }) {
  return (
    <>
      <Title title="AI answer details" desc="This answer has no compiler IR or simulated output." />
      <div className="analysis-origin">
        <div className="line">
          <h2>Original question</h2>
          <a className="secondary" href="#workspace">
            Workspace
          </a>
        </div>
        <pre>{program.text}</pre>
        {program.diagnostic && (
          <>
            <h3>Compiler diagnostic</h3>
            <pre>
              Line {program.diagnostic.line} · {program.diagnostic.error}
            </pre>
          </>
        )}
        <AIOrigin program={program} />
      </div>
      <section className="inspection ai-steps">
        <h2>Explanation</h2>
        <p>{program.explanation}</p>
        <h2>Suggested example</h2>
        <p>{program.example}</p>
        <div className="line">
          <h2>{names[program.language]} draft</h2>
          <CodeActions program={program} notify={notify} />
        </div>
        <Code program={program} full />
      </section>
    </>
  );
}
