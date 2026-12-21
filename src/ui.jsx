import React, { useEffect, useRef, useState } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-c";
import "prismjs/components/prism-cpp";
import "prismjs/components/prism-python";
import "prismjs/components/prism-java";
import {
  X,
  Check,
  Copy,
  Download,
  Maximize2,
  BookOpen,
  Sun,
  Moon,
  CodeXml,
  Home,
  History,
  BookOpenText,
  Menu,
  ChevronRight,
  Workflow,
  ScanText,
  Layers,
  ListTree,
  SquareCode,
} from "lucide-react";
import { asset } from "./resources.js";
import { targets } from "../compiler/index.js";
export const names = { python: "Python", c: "C", cpp: "C++", java: "Java" };
export const nav = {
  home: ["Home", Home],
  workspace: ["Workspace", SquareCode],
  analysis: ["Analysis", Workflow],
  examples: ["Examples", BookOpenText],
  history: ["History", History],
};
export const steps = [
  ["Tokenization", ScanText, "tokens"],
  ["Parsing", ListTree, "parsed"],
  ["Intermediate representation", Layers, "ir"],
  ["Code generation", CodeXml, "source"],
];
export const Logo = () => (
  <a href="#home" className="logo">
    <img src={asset("/mark.svg")} alt="" />
    Parseform
  </a>
);
export const Lang = ({ id }) => <img className={"lang " + id} alt="" src={asset("/assets/" + id + ".svg")} />;
export const IconButton = ({ tip, children, ...props }) => (
  <button type="button" className="icon-btn" aria-label={tip} title={tip} {...props}>
    {children}
  </button>
);
export function Header({ page, guide, theme, toggle }) {
  const [open, set] = useState(false);
  useEffect(() => {
    set(false);
  }, [page]);
  return (
    <header>
      <div className="wrap bar">
        <Logo />
        <nav className={open ? "expanded" : ""}>
          {Object.entries(nav).map(([id, [title, I]]) => (
            <a
              key={id}
              href={"#" + id}
              onClick={() => set(false)}
              aria-current={page === id ? "page" : undefined}
            >
              <I />
              {title}
            </a>
          ))}
        </nav>
        <div className="tools">
          <button className="guide" onClick={guide} title="Grammar guide">
            <BookOpen />
            <span>Grammar guide</span>
          </button>
          <div className="vertical" />
          <IconButton tip={"Use " + (theme === "light" ? "dark" : "light") + " theme"} onClick={toggle}>
            {theme === "light" ? <Moon /> : <Sun />}
          </IconButton>
          <button className="menu icon-btn" aria-label="Navigation" onClick={() => set(!open)}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function Modal({ title, children, close, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <div className="modal-inner">
        <div className="line modal-head">
          <h2>{title}</h2>
          <IconButton tip="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Code({ program, sample = false, full = false }) {
  const { code, language } = program;
  const html = Prism.highlight(code.trimEnd(), Prism.languages[language], language);
  return (
    <div className={"code paper " + (full ? "full" : "")}>
      <div className="file">
        <Lang id={language} />
        {sample ? "example.py" : targets[language]}
        {sample && <span className="sample">Sample</span>}
      </div>
      <div className="code-scroll" tabIndex={0} aria-label="Source code">
        <pre className="linenums" aria-hidden>
          {code
            .trimEnd()
            .split("\n")
            .map((_, i) => i + 1)
            .join("\n")}
        </pre>
        <pre className="syntax">
          <code dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      </div>
    </div>
  );
}
export function CodeActions({ program, expand, notify }) {
  const [copied, set] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(program.code);
    } catch {
      const t = document.createElement("textarea");
      t.value = program.code;
      (document.querySelector("dialog[open]") || document.body).append(t);
      t.select();
      try {
        if (!document.execCommand("copy")) throw Error();
      } catch {
        notify("Select the source text and press Ctrl+C.");
        return;
      } finally {
        t.remove();
      }
    }
    set(true);
    setTimeout(() => set(false), 1800);
    notify("Code copied");
  }
  function download() {
    const url = URL.createObjectURL(new Blob([program.code], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = targets[program.language];
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <div className="actions">
      <IconButton tip="Copy code" disabled={!program} onClick={copy}>
        {copied ? <Check /> : <Copy />}
      </IconButton>
      <IconButton tip="Download code" disabled={!program} onClick={download}>
        <Download />
      </IconButton>
      {expand && (
        <>
          <div className="vertical" />
          <IconButton tip="Expand code" disabled={!program} onClick={expand}>
            <Maximize2 />
          </IconButton>
        </>
      )}
    </div>
  );
}
export function Art() {
  return (
    <svg className="art" viewBox="0 0 680 166" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="strand">
          <stop stopColor="#8457ff" stopOpacity="0" />
          <stop offset=".32" stopColor="#8849ff" />
          <stop offset=".65" stopColor="#735dff" />
          <stop offset=".85" stopColor="#3288ff" />
          <stop offset="1" stopColor="#326aff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="dot">
          <stop stopColor="#9589ff" />
          <stop offset=".22" stopColor="#7346ff" stopOpacity=".66" />
          <stop offset="1" stopColor="#773dff" stopOpacity="0" />
        </radialGradient>
        <pattern id="grid" width="17" height="17" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r=".93" fill="#848ac9" opacity=".42" />
        </pattern>
        <radialGradient id="fade">
          <stop stopColor="white" />
          <stop offset="1" />
        </radialGradient>
        <mask id="fader">
          <ellipse cx="360" cy="84" rx="312" ry="98" fill="url(#fade)" />
        </mask>
        <linearGradient id="top" x2=".94" y2=".65">
          <stop stopColor="#906cff" />
          <stop offset=".52" stopColor="#653cef" />
          <stop offset="1" stopColor="#377bfa" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#ae85ff" />
          <stop offset=".52" stopColor="#7656ff" />
          <stop offset="1" stopColor="#75cdff" />
        </linearGradient>
        <path
          id="slab"
          d="M-67 6 Q-77 0 -67 -6 L-9 -34 Q0 -39 9 -34 L67 -6 Q77 0 67 6 L9 34 Q0 38 -9 34Z"
        />
      </defs>
      <rect width="680" height="166" fill="url(#grid)" mask="url(#fader)" />
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={i}
          d={
            "M0 " +
            (86 + i * 1.7) +
            " C160 " +
            (190 - 6.4 * i) +
            " 195 " +
            (0 + i * 3.3) +
            " 327 " +
            (73 + i * 1.65) +
            " S510 " +
            (172 - 8 * i) +
            " 680 " +
            (28 + i * 4.4)
          }
          stroke="url(#strand)"
          strokeWidth=".75"
          opacity={0.3 + Math.sin(i * 0.38) * 0.18}
        />
      ))}
      {[
        [146, 101],
        [214, 54],
        [267, 93],
        [507, 47],
        [540, 71],
        [600, 115],
        [322, 32],
        [467, 128],
        [412, 142],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={i % 2 ? 9 : 6} fill="url(#dot)" />
          <circle cx={x} cy={y} r={i % 2 ? 2.4 : 1.7} fill={i % 2 ? "#bcadff" : "#87cdff"} />
        </g>
      ))}
      <g transform="translate(389 67)">
        <ellipse rx="134" ry="81" fill="url(#dot)" opacity=".52" />
        {[30, 16, 2].map((y, i) => (
          <g key={y} transform={"translate(0 " + y + ")"}>
            <use
              href="#slab"
              y="5"
              fill={i === 2 ? "#402abe" : "#151e54"}
              stroke="url(#edge)"
              strokeOpacity=".7"
            />
            <use
              href="#slab"
              fill="url(#top)"
              fillOpacity={i === 2 ? 0.96 : 0.34}
              stroke="url(#edge)"
              strokeWidth="1.5"
            />
          </g>
        ))}
        <g
          transform="translate(0 2) scale(1 .74)"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M-17 -11 -31 0 -17 11M17 -11 31 0 17 11M7 -17 -7 17" />
        </g>
      </g>
    </svg>
  );
}
export function Title({ title, desc, children }) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
        {children}
      </div>
      <Art />
    </div>
  );
}
export function Pipeline({ jump }) {
  return (
    <div className="pipeline">
      <div className="pipe-title">
        <Workflow />
        Translation pipeline
      </div>
      <div className="stages">
        {steps.map(([s, I, key], i) => (
          <React.Fragment key={key}>
            {i > 0 && <div className="link-line" />}
            <button title={s} onClick={() => jump(key)}>
              <I />
              {i === 2 ? "IR construction" : s}
            </button>
          </React.Fragment>
        ))}
      </div>
      <button className="analysis-btn" onClick={() => jump("tokens")}>
        View analysis
        <ChevronRight />
      </button>
    </div>
  );
}
