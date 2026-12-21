import React, { useState, useEffect } from "react";
import { Title, Lang, names, steps, Art, Code, CodeActions, IconButton } from "./ui.jsx";
import { examples } from "./examples.js";
import { api, localApp } from "./api.js";
import {
  Binary,
  BookOpen,
  ChevronRight,
  Clock3,
  FunctionSquare,
  GitBranch,
  Layers,
  ListOrdered,
  Plus,
  Repeat2,
  Search,
  SquareCode,
  Trash2,
  Workflow,
} from "lucide-react";
const categories = {
  Arithmetic: Plus,
  Conditions: GitBranch,
  Loops: Repeat2,
  Arrays: ListOrdered,
  Functions: FunctionSquare,
  ...(localApp ? { "Local AI": Binary } : {}),
};
const library = localApp
  ? [
      ...examples,
      [
        "Binary search",
        "Local AI",
        "Implement binary search on a sorted array. Show an example and explain the time complexity.",
        "",
      ],
      [
        "Quicksort",
        "Local AI",
        "Write quicksort using a partition function. Explain how the pivot works and test it on duplicates.",
        "",
      ],
      [
        "Linked list",
        "Local AI",
        "Create a singly linked list with insertion, deletion and traversal. Explain the edge cases.",
        "",
      ],
      [
        "Shortest paths",
        "Local AI",
        "Use Dijkstra's algorithm to find distances from one vertex in a weighted graph with nonnegative weights.",
        "",
      ],
      [
        "Dynamic programming",
        "Local AI",
        "Find the length of the longest common subsequence of two strings using dynamic programming. Explain the recurrence.",
        "",
      ],
      [
        "Recursion",
        "Local AI",
        "Explain how recursion works using a small recursive function with a clear base case.",
        "",
      ],
    ]
  : examples;
export function Gallery({ load, small = false }) {
  const [filter, set] = useState("All");
  return (
    <>
      {!small && (
        <>
          <Title
            title="Example programs"
            desc="Open a working algorithm, edit its English instructions and choose a language."
          />
          <div className="filters">
            {["All", ...Object.keys(categories)].map((x) => (
              <button key={x} aria-pressed={filter === x} onClick={() => set(x)}>
                {x}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="cards">
        {library
          .slice(0, small ? 3 : undefined)
          .filter((e) => filter === "All" || e[1] === filter)
          .map((e) => {
            const [title, cat, text] = e,
              I = categories[cat];
            return (
              <button key={title} className="card" onClick={() => load(e)}>
                <div className="line">
                  <span className="category">
                    <I />
                    {cat}
                  </span>
                  <ChevronRight />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </button>
            );
          })}
      </div>
    </>
  );
}
export function HomePage({ load }) {
  return (
    <div className="home">
      <div className="hero">
        <div>
          <h1>
            Plain English to <span>source code</span>
          </h1>
          <p>
            Describe an algorithm and follow its translation into Python, C, C++ or Java, one grammar rule
            at a time.
          </p>
          <div className="row">
            <a href="#workspace" className="primary">
              <SquareCode />
              Start coding
            </a>
            <a href="#examples" className="secondary">
              <BookOpen />
              Examples
            </a>
          </div>
        </div>
        <Art />
      </div>
      <div className="highlights">
        {[
          [
            "Grammar-based parsing",
            Workflow,
            "See where tokens come from and which instruction each sentence matches.",
          ],
          [
            "One shared representation",
            Layers,
            "Explore how variables, loops and conditions map to four languages.",
          ],
          [
            "Interactive simulation",
            Binary,
            "Test an algorithm with your own numbers and inspect its output.",
          ],
        ].map(([title, I, body]) => (
          <div key={title}>
            <I />
            <h3>{title}</h3>
            <p>{body}</p>
          </div>
        ))}
      </div>
      <div className="line section-heading">
        <h2>Example programs</h2>
        <a href="#examples">View all</a>
      </div>
      <Gallery small load={load} />
      <div className="project">
        <div className="row">
          {Object.keys(names).map((k) => (
            <span key={k}>
              <Lang id={k} />
              {names[k]}
            </span>
          ))}
        </div>
        <h2>
          Development of a Multi-Language Code Generation Web Application from Plain English Algorithm
          Descriptions Using Grammar-Based Translation
        </h2>
      </div>
    </div>
  );
}
export function Picker({ load }) {
  const [q, set] = useState("");
  const rows = library.filter((e) => e.slice(0, 3).join(" ").toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <label className="search">
        <Search />
        <input placeholder="Search examples" value={q} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="choices">
        {rows.map((e) => {
          const I = categories[e[1]];
          return (
            <button key={e[0]} onClick={() => load(e)}>
              <I />
              {e[0]}
              <ChevronRight />
            </button>
          );
        })}
        {!rows.length && <p>No matching examples.</p>}
      </div>
    </>
  );
}
export function Guide({ load }) {
  const rules = [
    ["Input and output", "Ask the user for two numbers.\nPrint their sum."],
    ["Variables and arithmetic", "Declare x.\nSet x to (7 + 5) * 2.\nPrint x divided by 3."],
    ["Conditions", 'Read n.\nIf n is even then print "Even" else print "Odd".'],
    ["Loops", examples[5][2]],
    ["While", examples[7][2]],
    [
      "Array operations",
      "Create array data with [3, 5, 9].\nPrint data[0].\nPrint the largest of data.\nFor each item in data print item.",
    ],
    ["Functions", examples[9][2]],
    ["Built-in algorithms", "Read n.\nPrint the factorial of n.\nPrint the sum of numbers from 1 to n."],
  ];
  return (
    <div className="guide-body">
      <p>
        Use a period or a new line between instructions. Words and identifiers ignore case. Put text in
        double quotes. Choose a pattern below to try it in the workspace.
      </p>
      {rules.map(([name, s]) => (
        <details key={name}>
          <summary>{name}</summary>
          <pre>{s}</pre>
          <button className="secondary" onClick={() => load([name, "", s, ""])}>
            Use pattern
          </button>
        </details>
      ))}
      <h3>Grammar limits</h3>
      <p>
        Use whole numbers and keep inputs and intermediate values within the signed 64-bit range. Division
        rounds toward zero. Use +, -, *, / and % with a single comparison per condition. Count upwards
        with an inclusive end. Close multiline blocks with end if, end for or end while.
      </p>
      <p>
        Use up to 64 array items, constant indexes starting at 0, and non-recursive functions with 1–5
        integer parameters and a single return expression. Factorial accepts 0–20. Enter one integer per
        input line in downloaded programs.
      </p>
    </div>
  );
}
export function HistoryPage({ reopen, notify }) {
  const [rows, set] = useState(null),
    [q, search] = useState(""),
    [confirm, ask] = useState(null);
  useEffect(() => {
    api
      .history()
      .then(set)
      .catch(() => {
        set([]);
        notify("History is unavailable in this browser.");
      });
  }, []);
  async function remove(id) {
    try {
      await api.remove(id);
      set(rows.filter((r) => r.id !== id));
      ask(null);
    } catch {
      notify("Could not delete that entry.");
    }
  }
  const filtered = rows?.filter((x) =>
    (x.text + " " + names[x.language]).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <Title
        title="History"
        desc={
          "Your last 100 generated programs, saved " +
          (localApp ? "in SQLite for this browser session." : "in this browser on this device.")
        }
      />
      <label className="search">
        <Search />
        <input
          placeholder="Search by algorithm or language"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {rows === null ? (
        <p>Loading history…</p>
      ) : filtered.length === 0 ? (
        <div className="empty">
          <Clock3 />
          <h2>{q ? "No matching programs" : "No programs saved yet"}</h2>
          <p>{q ? "Try a different keyword." : "Generate code to save your first program here."}</p>
          <a href="#workspace" className="secondary">
            Open workspace
          </a>
        </div>
      ) : (
        <div className="records">
          {filtered.map((r) => (
            <div className="record" key={r.id}>
              <Lang id={r.language} />
              <button className="rec-body" onClick={() => reopen(r)}>
                <strong>{r.text}</strong>
                <small>
                  {names[r.language]} · {r.engine === "ollama" ? r.model + " · " : ""}
                  {new Date(r.created).toLocaleString()}
                </small>
              </button>
              {confirm === r.id ? (
                <>
                  <button className="danger" onClick={() => remove(r.id)}>
                    Delete
                  </button>
                  <button onClick={() => ask(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <button className="secondary" onClick={() => reopen(r)}>
                    Reopen
                  </button>
                  <IconButton tip="Delete program" onClick={() => ask(r.id)}>
                    <Trash2 />
                  </IconButton>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
function display(v) {
  if (v.type === "binary") return "(" + display(v.left) + " " + v.operator + " " + display(v.right) + ")";
  if (v.type === "call") return v.name + "(" + v.args.map(display).join(", ") + ")";
  if (v.type === "index") return v.name + "[" + display(v.index) + "]";
  return v.name ?? v.value ?? JSON.stringify(v.text);
}
function readable(ir, level = 0) {
  const result = [];
  for (const i of ir) {
    let text = i.name || "";
    if (i.op === "assign") text += " = " + display(i.value);
    if (i.op === "print") {
      if (i.value.type === "binary") {
        result.push([level, "calculate", display(i.value)]);
        text = "result of the calculation";
      } else text = display(i.value);
    }
    if (i.op === "array") text += " = [" + i.items.map(display).join(", ") + "]";
    if (i.op === "function") text += "(" + i.params.join(", ") + ") = " + display(i.value);
    if (i.op === "for") text += " from " + display(i.start) + " to " + display(i.end);
    if (i.test) text = display(i.test);
    if (i.op === "read") text += "  ·  " + i.prompt;
    result.push([level, i.op, text]);
    if (i.yes || i.body) result.push(...readable(i.yes || i.body, level + 1));
    if (i.no?.length) result.push([level, "else", ""], ...readable(i.no, level + 1));
  }
  return result;
}
export function Analysis({ program, sample, section, jump, notify }) {
  const [raw, set] = useState(false);
  const p = program;
  return (
    <>
      <Title title="Translation analysis" desc="Follow the compiler from English text to source code." />
      <div className="analysis-origin">
        <div className="line">
          <h2>{sample ? "Example algorithm" : "Original English input"}</h2>
          <a className="secondary" href="#workspace">
            Workspace
          </a>
        </div>
        <pre>{p.text}</pre>
      </div>
      <div className="analysis-tabs">
        {steps.map(([name, I, key]) => (
          <button key={key} aria-pressed={key === section} onClick={() => jump(key)}>
            <I />
            {name}
          </button>
        ))}
      </div>
      <div className="inspection">
        {section === "tokens" && (
          <>
            <h2>
              Recognized tokens <small>{p.tokens.length}</small>
            </h2>
            <div className="tokens">
              {p.tokens.map((t, i) => (
                <span key={i} title={"Line " + t.line + ", column " + t.column}>
                  <code>{t.raw}</code>
                  {t.type}
                </span>
              ))}
            </div>
          </>
        )}
        {section === "parsed" && (
          <>
            <h2>Parsed instructions</h2>
            {p.parsed.map((r, i) => (
              <div key={i} className="instruction">
                <small>Line {r.line}</small>
                <b>{r.rule}</b>
                <code>{r.s}</code>
              </div>
            ))}
          </>
        )}
        {section === "ir" && (
          <>
            <div className="line">
              <h2>Intermediate representation</h2>
              <button className="secondary" onClick={() => set(!raw)}>
                {raw ? "Steps" : "Raw JSON"}
              </button>
            </div>
            {raw ? (
              <pre>{JSON.stringify(p.ir, null, 2)}</pre>
            ) : (
              readable(p.ir).map(([depth, op, text], i) => (
                <div className="instruction" key={i}>
                  <small>{i + 1}</small>
                  <b style={{ marginLeft: depth * 14 }}>{op}</b>
                  <code>{text}</code>
                </div>
              ))
            )}
          </>
        )}
        {section === "source" && (
          <>
            <div className="line">
              <h2>
                {names[p.language]} {sample ? "sample" : "source"}
              </h2>
              <CodeActions program={p} notify={notify} />
            </div>
            <Code program={p} full sample={sample} />
          </>
        )}
      </div>
    </>
  );
}
