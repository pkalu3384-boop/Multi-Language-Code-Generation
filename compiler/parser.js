// The lexer preserves the source location and spelling for the analysis view.
export class Diagnostic extends Error {
  constructor(message, line = 1) {
    super(message);
    this.line = line;
  }
}
const commands =
  "ask|read|get|input|take|enter|accept|print|show|display|output|write|declare|initialize|create|set|let|calculate|compute|find|check|determine|add|subtract|multiply|divide|increment|decrement|if|else|for|while|define|return|end|sum|repeat";
const words = new Set(
  (
    commands +
    "|and|then|do|to|of|their|is|by|as|the|a|an|in|from|with|whether|that|named|user|number|numbers|integer|integers|array|function|each|returns"
  ).split("|"),
);
const operators = new Set(
  "even odd positive negative plus minus times divided greater less equal than sum product difference quotient largest smallest factorial modulo".split(
    " ",
  ),
);
const lexeme =
  /[ \t\r]+|\n|"(?:[^"\\\n]|\\["\\])*"|[A-Za-z][A-Za-z0-9_]*|\d+|==|!=|<=|>=|[-+*/%=<>()\[\].,;:!?]|./gy;
export function tokenize(text) {
  if (typeof text !== "string" || !text.trim())
    throw new Diagnostic("Enter an algorithm or choose an example to get started.");
  if (text.length > 4000) throw new Diagnostic("Keep your algorithm under 4,001 characters.");
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u2028\u2029]/.test(text))
    throw new Diagnostic("Remove non-printable characters from your algorithm.");
  let line = 1,
    start = 0,
    tokens = [],
    statements = [],
    current = [],
    strings = [];
  function finish() {
    if (!current.length) return;
    let sentence = current.map((t) => t.key).join(" ");
    // Normalization uses complete tokens only. Quoted text cannot turn into syntax.
    sentence = sentence
      .replace(
        /^(?:please )?(?:(?:write|create) (?:a |an )?(?:program|algorithm|code) (?:that |to )?)?/,
        "",
      )
      .replace(/\botherwise\b/g, "else")
      .replace(/\belse if\b/g, "elseif")
      .replace(/\bend (if|while|for|function|loop)\b/g, "end_$1")
      .replace(
        /\b(?:and |, )?then (?!(?:print|show|write|display|output|set|let|if|read|ask|add|subtract|increment|decrement|calculate|compute|find|check|for|while|return|multiply|divide)\b)/g,
        "then ",
      )
      .replace(new RegExp(" (?:, )?(?:and then |and |then |, )(?=(?:" + commands + ")\\b)", "g"), " | ")
      .replace(/ (?:, )?else(if)?\b/g, " | else$1")
      .replace(/ (end_(?:if|while|for|function|loop))$/, " | $1")
      .replace(/ +do\b| +then\b| *:/g, " | ");
    // Inline blocks without "then" are separated by a verb.
    for (let part of sentence
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean)) {
      const head = part.match(/^(if|elseif|for|while|else)\b/);
      const cut = head
        ? part
            .slice(head[0].length)
            .search(
              / (?:print|output|show|display|write|set|let|increment|decrement|add|subtract|multiply|divide|ask|read|if|for|while|calculate|compute|find|check|return)\b/,
            )
        : -1;
      const pieces =
        cut < 0 ? [part] : [part.slice(0, head[0].length + cut), part.slice(head[0].length + cut + 1)];
      for (let piece of pieces)
        statements.push({
          s: piece.replace(/ ,$/, "").trim(),
          line: current[0].line,
          group: current[0].index,
        });
    }
    current = [];
  }
  for (let m of text.matchAll(lexeme)) {
    const raw = m[0],
      k = raw.toLowerCase();
    if (raw === "\n") {
      finish();
      line++;
      start = m.index + 1;
      continue;
    }
    if (/^[ \t\r]+$/.test(raw)) continue;
    if (raw === "!" && /\w/.test(text[m.index + 1] || ""))
      throw new Diagnostic("Use != for inequality. Use “factorial of n” for factorial.", line);
    if (raw === '"') throw new Diagnostic("Close the text with a double quote on the same line.", line);
    let type = raw.startsWith('"')
      ? "string"
      : /^\d/.test(raw)
        ? "integer"
        : /^[a-z]/.test(k)
          ? words.has(k)
            ? "keyword"
            : operators.has(k)
              ? "operation"
              : "name"
          : /^[()\[\].,;:!?]$/.test(raw) && raw !== "!="
            ? "punctuation"
            : /^[-+*/%=<>!]/.test(raw)
              ? "operator"
              : null;
    if (type === "string" && /[\t\r]/.test(raw))
      throw new Diagnostic("Use spaces inside messages.", line);
    if (!type)
      throw new Diagnostic("Unsupported character “" + raw + "”. Put messages in double quotes.", line);
    if (raw === "." && /\d/.test(text[m.index - 1]) && /\d/.test(text[m.index + 1]))
      throw new Diagnostic("Use whole numbers. Decimal literals are outside this grammar.", line);
    const key = type === "string" ? "@" + (strings.push(JSON.parse(raw)) - 1) : k;
    const token = { raw, type, line, column: m.index - start + 1, key, index: tokens.length };
    tokens.push(token);
    if (/[.;!?]/.test(raw) && raw.length === 1) finish();
    else current.push(token);
    if (tokens.length > 800) throw new Diagnostic("This program exceeds the 800-token limit.", line);
  }
  finish();
  if (!statements.length) throw new Diagnostic("Write at least one instruction.");
  return { tokens, statements, strings };
}

export function parse({ statements, strings }) {
  let cursor = 0,
    recognized = [];
  const next = () => statements[cursor];
  function take(rule) {
    const row = statements[cursor++];
    recognized.push({ ...row, rule, s: row.s.replace(/@(\d+)/g, (_, n) => JSON.stringify(strings[n])) });
    return row;
  }
  function expectEnd(kind, start, inline) {
    if (
      next()?.s === "end_" + kind ||
      next()?.s === "end" ||
      (["while", "for"].includes(kind) && next()?.s === "end_loop")
    )
      take("End " + kind);
    else if (!inline)
      throw new Diagnostic("Close this block with “end " + kind + "” on a new line.", start.line);
  }
  function body(start, depth) {
    const inline = next()?.group === start.group;
    let rows = [];
    while (next() && !/^(?:else|elseif|end)\b|^end_/.test(next().s)) {
      rows.push(statement(depth + 1));
      if (inline && next()?.group !== start.group) break;
    }
    if (!rows.length) throw new Diagnostic("The block needs a body. Try “print 1”.", start.line);
    return { rows, inline };
  }
  function branch(depth, child = false) {
    if (depth > 12) throw new Diagnostic("Use at most 12 nested branches.", next().line);
    const row = take(child ? "Else if" : "If condition");
    const yes = body(row, depth);
    let no = [],
      inline = yes.inline;
    if (next()?.s.startsWith("elseif ")) no = [branch(depth + 1, true)];
    else if (next()?.s === "else") {
      const tail = body(take("Else"), depth);
      no = tail.rows;
      inline = inline && tail.inline;
    }
    if (!child) expectEnd("if", row, inline);
    return { ...row, kind: "if", test: row.s.split(" ").slice(1).join(" "), yes: yes.rows, no };
  }
  function statement(depth) {
    const { s, line } = next();
    if (depth > 12) throw new Diagnostic("Use at most 12 nested blocks.", line);
    if (/^if /.test(s)) return branch(depth);
    if (/^(else|elseif|end)\b|^end_/.test(s))
      throw new Diagnostic("This “" + s + "” has no matching open block.", line);
    let match = s.match(/^(for|while) (.+)$/);
    if (match) {
      const row = take(match[1] === "for" ? "For loop" : "While loop"),
        inner = body(row, depth);
      expectEnd(match[1], row, inner.inline);
      return { ...row, kind: match[1], header: match[2], body: inner.rows };
    }
    if (/^(?:define|create) (?:a )?function /.test(s)) {
      const row = take("Function definition");
      let definition = s.replace(/^(?:define|create) (?:a )?function /, "");
      if (!/ returns? | that returns? /.test(definition)) {
        if (!next()?.s.startsWith("return "))
          throw new Diagnostic(
            "A function must return a single expression. Try “define function square(x) that returns x * x”.",
            line,
          );
        definition += " " + take("Return expression").s;
        expectEnd("function", row, false);
      }
      return { ...row, kind: "function", definition };
    }
    const rules = [
      [/^(?:ask|read|get|take|input|enter|accept) /, "Input"],
      [/^(?:check|determine) /, "Classification"],
      [/^(?:set|let|declare|initialize|create|store|assign) |^[a-z]\w* = /, "Assignment"],
      [/^(?:print|show|display|output|write) /, "Output"],
      [/^(?:increment|decrement|add|subtract|multiply|divide) /, "Arithmetic"],
      [/^(?:compute|calculate|find|sum|factorial|largest|smallest) /, "Calculation"],
    ];
    const rule = rules.find(([re]) => re.test(s));
    if (!rule)
      throw new Diagnostic(
        "I could not parse “" +
          s.slice(0, 65) +
          "”. Start with a supported verb such as read, set, if, for or print.",
        line,
      );
    return { ...take(rule[1]), kind: "simple" };
  }
  let tree = [];
  while (next()) tree.push(statement(0));
  return { tree, recognized };
}
