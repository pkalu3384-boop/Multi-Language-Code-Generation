import { Diagnostic } from "./parser.js";
const reserved = new Set(
  "and or not if elif else for while def return in range from is as print input int str list dict set len abs pow open zip exit quit type float long double short unsigned signed const static struct bool boolean char void auto register restrict sizeof extern union enum inline volatile typedef switch case break continue default do class interface implements new null true false none public private protected package import try except finally catch raise throw throws assert this self extends super abstract native strictfp final synchronized transient instanceof instanceof goto yield pass global lambda nonlocal del async await with match return main scanf printf std cin cout endl using namespace template typename operator delete friend virtual access alignas alignof constexpr noexcept thread_local static_assert const_cast decltype reinterpret_cast dynamic_cast static_cast consteval concept requires nullptr char16_t char32_t wchar_t xor compl bitand bitor and_eq or_eq not_eq xor_eq mutable typeid export explicit inline asm module record var scanner pfscan pfinput pfdiv pfmod pfnext number numbers integer integers is equal equals not less than greater plus minus times modulo mod divided over by then end resultof array function".split(
    " ",
  ),
);
const variable = (name) => ({ type: "var", name });
const number = (value) => ({ type: "int", value: String(value) });
const op = (operator, left, right) => ({ type: "binary", operator, left, right });
const at = (name, index) => ({ type: "index", name, index });
const message = (text) => ({ type: "text", text });
const display = (value) => ({ op: "print", value });
const namePattern = /^[a-z][a-z0-9_]{0,29}$/;
const priority = {
  "==": 1,
  "!=": 1,
  ">": 1,
  "<": 1,
  ">=": 1,
  "<=": 1,
  "+": 2,
  "-": 2,
  "*": 3,
  "/": 3,
  "%": 3,
};
const expressions = [
  [/\b(?:is )?(?:greater than or equal to|at least|greater than or equal)\b/g, ">="],
  [/\b(?:is )?(?:less than or equal to|at most|less than or equal)\b/g, "<="],
  [/\b(?:is )?(?:greater than|more than|above)\b/g, ">"],
  [/\b(?:is )?(?:less than|below)\b/g, "<"],
  [/\b(?:is )?not equal to\b/g, "!="],
  [/\b(?:is equal to|equals|equal to|is)\b/g, "=="],
  [/\bplus\b/g, "+"],
  [/\bminus\b/g, "-"],
  [/\b(?:times|multiplied by)\b/g, "*"],
  [/\b(?:over|divided by)\b/g, "/"],
  [/\b(?:modulo|mod)\b/g, "%"],
];

export function lower(tree, strings) {
  const functions = new Map(),
    ir = [],
    ord = ["first", "second", "third"],
    used = new Set();
  let line = 1,
    serial = 0;
  const fail = (msg) => {
    throw new Diagnostic(msg, line);
  };
  const valid = (name) => {
    if (!namePattern.test(name) || reserved.has(name) || name.startsWith("pf_") || functions.has(name))
      fail(
        "Choose a different variable name for “" +
          name +
          "”. Use a short identifier such as x, score or total.",
      );
    return name;
  };
  function fresh(env, preferred) {
    let name = preferred;
    while (env.vars.has(name) || functions.has(name) || used.has(name)) name = preferred + ++serial;
    used.add(name);
    return name;
  }
  function bind(env, name, kind = "int", length = 0) {
    valid(name);
    if (env.vars.has(name))
      fail("“" + name + "” is already declared. Use “set " + name + " to …” to change it.");
    env.vars.set(name, { kind, length });
    used.add(name);
  }
  function lookup(env, name, kind = "int") {
    const entry = env.vars.get(name);
    if (!entry) fail("“" + name + "” has no value yet. Read it or set it before using it.");
    if (entry.kind !== kind)
      fail(
        "“" +
          name +
          "” is " +
          (entry.kind === "array"
            ? "an array. Use an index such as " + name + "[0]."
            : "a number, not an array."),
      );
    return entry;
  }
  function expr(raw, env, comparison = false) {
    let s = raw.trim().replace(/^the /, "");
    if (((s === "result" && !env.vars.has("result")) || s === "it") && env.last) s = env.last;
    if (comparison && s.startsWith("( ") && s.endsWith(" )")) {
      let nesting = 0;
      if (
        s
          .split(" ")
          .slice(0, -1)
          .every((x) => {
            nesting += x === "(" ? 1 : x === ")" ? -1 : 0;
            return nesting > 0;
          })
      )
        s = s.slice(2, -2);
    }
    if (s === "it" || s === "number" || s === "the number") {
      if (env.inputs.length !== 1) fail("Which number do you mean? Use a variable name.");
      s = env.inputs[0];
    }
    s = s.replace(
      /\b(?:the )?(first|second|third) number\b/g,
      (_, rank) => env.inputs[ord.indexOf(rank)] || fail("Read the " + rank + " number first."),
    );
    let parity = s.match(/^(.+?) (?:is )?(even|odd|positive|negative|zero)$/);
    if (parity && comparison) {
      const v = expr(parity[1], env);
      if (["even", "odd"].includes(parity[2]))
        return op(parity[2] === "even" ? "==" : "!=", op("%", v, number(2)), number(0));
      return op({ positive: ">", negative: "<", zero: "==" }[parity[2]], v, number(0));
    }
    for (let [re, value] of expressions) s = s.replace(re, value);
    const tokens = s.split(/\s+/);
    let pos = 0;
    function need(k) {
      if (tokens[pos++] !== k) fail("Expected “" + k + "” in “" + raw + "”.");
    }
    function parse(min = 1, depth = 0) {
      if (depth > 28) fail("This expression is too deeply nested.");
      const t = tokens[pos++];
      let lhs;
      if (t === "(") {
        lhs = parse(1, depth + 1);
        need(")");
      } else if (t === "-") lhs = op("-", number(0), parse(4, depth + 1));
      else if (/^\d+$/.test(t || "")) {
        if (t.length > 15) fail("Use integer literals of at most 15 digits.");
        lhs = number(BigInt(t));
      } else if (t && namePattern.test(t)) {
        if (tokens[pos] === "(") {
          if (!functions.has(t)) fail("Define “" + t + "” before calling it.");
          pos++;
          const args = [];
          if (tokens[pos] !== ")") {
            do {
              args.push(parse(1, depth + 1));
              if (tokens[pos] !== ",") break;
              pos++;
            } while (true);
          }
          need(")");
          if (args.length !== functions.get(t))
            fail("“" + t + "” expects " + functions.get(t) + " argument(s).");
          lhs = { type: "call", name: t, args };
        } else if (tokens[pos] === "[") {
          const entry = lookup(env, t, "array");
          pos++;
          const index = parse(1, depth + 1);
          need("]");
          if (index.type !== "int" || +index.value >= entry.length)
            fail("Use a fixed index from 0 to " + (entry.length - 1) + " for " + t + ".");
          lhs = at(t, index);
        } else {
          lookup(env, t);
          lhs = variable(t);
        }
      } else fail("Expected a number, variable or expression in “" + raw + "”.");
      while (
        pos < tokens.length &&
        Object.hasOwn(priority, tokens[pos]) &&
        priority[tokens[pos]] >= min
      ) {
        const sign = tokens[pos++],
          p = priority[sign];
        if (
          p === 1 &&
          (!comparison || depth !== 0 || (lhs.type === "binary" && priority[lhs.operator] === 1))
        )
          fail("Use one comparison per condition. Nest an if block for more tests.");
        const rhs = parse(p + 1, depth + 1);
        if ((sign === "/" || sign === "%") && rhs.type === "int" && rhs.value === "0")
          fail("Division by zero is undefined. Use a nonzero divisor.");
        lhs = op(sign, lhs, rhs);
      }
      return lhs;
    }
    if (tokens.length > 90) fail("Split this expression into shorter assignments.");
    const result = parse();
    if (pos !== tokens.length)
      fail(
        "Unexpected “" + tokens[pos] + "” in “" + raw + "”. Use one arithmetic operator between values.",
      );
    if (comparison && !(result.type === "binary" && priority[result.operator] === 1))
      fail("Give a full condition such as “if score >= 50”.");
    return result;
  }
  const copy = (env) => ({ ...env, vars: new Map(env.vars), inputs: [...env.inputs] });
  function block(rows, env, out, depth = 0) {
    let activeRow = 0;
    const push = (item) => out.push({ line, ...item });
    function set(name, value, declare = false) {
      if (declare || !env.vars.has(name)) {
        bind(env, name);
        push({ op: "declare", name });
      } else {
        lookup(env, name);
        if (env.vars.get(name).fixed) fail("A loop variable cannot be changed inside its loop.");
      }
      push({ op: "assign", name, value });
      env.last = name;
    }
    function read(names) {
      if (names.length < 1 || names.length > 3 || new Set(names).size !== names.length)
        fail("Read one, two or three distinct numbers at a time.");
      names.forEach((name, i) => {
        if (!env.vars.has(name)) {
          bind(env, name);
          push({ op: "declare", name });
        } else {
          lookup(env, name);
          if (env.vars.get(name).fixed) fail("Use a new name for input, outside the loop counter.");
        }
        const prompt =
          names.length === 1
            ? "Enter " + (name === "n" ? "a number" : name) + ": "
            : "Enter " + ord[i] + " number: ";
        push({ op: "read", name, prompt });
      });
      const previous = rows[activeRow - 1];
      env.inputs =
        names.length === 1 &&
        previous?.kind === "simple" &&
        /^(?:read|input|get|take|ask|accept|enter) /.test(previous.s) &&
        env.inputs.length < 3 &&
        !env.inputs.includes(names[0])
          ? [...env.inputs, ...names]
          : names;
      env.last = undefined;
    }
    function implied(count) {
      if (!env.inputs.length)
        read(
          ["n", "a", "b", "c"]
            .slice(count === 1 ? 0 : 1, count === 1 ? 1 : count + 1)
            .map((x) => fresh(env, x)),
        );
      if (env.inputs.length !== count)
        fail("Expected " + count + " number(s). Name the variables explicitly.");
      return env.inputs.map(variable);
    }
    function loop(name, start, end, body) {
      push({ op: "for", name, start, end, body });
    }
    function aggregate(kind, args) {
      const sign = { sum: "+", product: "*", difference: "-", quotient: "/" }[kind];
      if (args.length < 2 || (["difference", "quotient"].includes(kind) && args.length !== 2))
        fail("Specify the numbers for the " + kind + " explicitly.");
      if (sign) {
        if (sign === "/" && args[1]?.type === "int" && args[1].value === "0")
          fail("Division by zero is undefined.");
        return args.reduce((a, b) => op(sign, a, b));
      }
      const name = fresh(env, kind);
      set(name, args[0]);
      for (const v of args.slice(1))
        push({
          op: "if",
          test: op(kind === "largest" ? ">" : "<", v, variable(name)),
          yes: [{ op: "assign", name, value: v }],
          no: [],
        });
      return variable(name);
    }
    function fold(kind, start, end) {
      const name = fresh(env, kind === "sum" ? "total" : "factorial"),
        idx = fresh(env, "i");
      set(name, number(kind === "sum" ? 0 : 1));
      loop(idx, start, end, [
        { op: "assign", name, value: op(kind === "sum" ? "+" : "*", variable(name), variable(idx)) },
      ]);
      return variable(name);
    }
    function value(raw) {
      let s = raw
        .replace(/^the /, "")
        .replace(/^(?:a |an )?(?:value of |result of )/, "")
        .replace(/^(?:call )/, "");
      let m;
      s = s
        .replace(/^(?:greater|larger|maximum|biggest)(?= |$)/, "largest")
        .replace(/^(?:smaller|minimum)(?= |$)/, "smallest");
      if (env.vars.get(s)?.kind === "int") return variable(s);
      if (/^@\d+$/.test(s)) return message(strings[+s.slice(1)]);
      if ((m = s.match(/^(?:length|size) of (?:array )?(\w+)$/)))
        return number(lookup(env, m[1], "array").length);
      if ((m = s.match(/^factorial(?: of)? (.+)$/))) {
        const n = /^(?:a number|an integer)$/.test(m[1]) ? implied(1)[0] : expr(m[1], env);
        const name = fresh(env, "limit");
        set(name, n);
        push({
          op: "assert",
          test: op(">=", variable(name), number(0)),
          message: "Factorial requires a non-negative integer.",
        });
        push({
          op: "assert",
          test: op("<=", variable(name), number(20)),
          message: "Factorial is limited to 20.",
        });
        return fold("factorial", number(1), variable(name));
      }
      if (
        (m = s.match(
          /^sum (?:of )?(?:all )?(?:(?:the )?(?:numbers|integers) )?(?:from )?(.+?) (?:to|through) (.+)$/,
        ))
      )
        return fold("sum", expr(m[1], env), expr(m[2], env));
      if ((m = s.match(/^sum of (?:the )?first (.+?) (?:natural )?(?:numbers|integers)$/))) {
        const n = m[1] === "n" && !env.vars.has("n") ? implied(1)[0] : expr(m[1], env);
        return fold("sum", number(1), n);
      }
      if (
        (m = s.match(
          /^(?:their (sum|product|difference|quotient|largest|smallest)|(sum|product|difference|quotient|largest|smallest)(?: number)?(?: (?:of|among|between|in))?(?: (.+))?)$/,
        ))
      ) {
        const kind = m[1] || m[2],
          rest = (m[3] || "")
            .replace(/^the /, "")
            .replace(/^(?:all )?(?:elements (?:in|of) )?(?:array )?/, "");
        let args;
        if (!rest || rest === "numbers" || rest === "them") {
          if (env.inputs.length < 2) fail("Which numbers? Try “read two numbers” first.");
          args = env.inputs.map(variable);
        } else if (/^(two|three|2|3) (?:numbers|integers)$/.test(rest))
          args = implied(/^(two|2)/.test(rest) ? 2 : 3);
        else if (env.vars.get(rest)?.kind === "array") {
          let { length } = lookup(env, rest, "array");
          if (!["sum", "largest", "smallest", "product"].includes(kind))
            fail("Use sum, product, largest or smallest with an array.");
          const target = fresh(env, kind === "sum" ? "total" : kind),
            index = fresh(env, "i");
          set(target, at(rest, number(0)));
          const v = at(rest, variable(index)),
            t = variable(target);
          let step = {
            op: "assign",
            name: target,
            value: ["sum", "product"].includes(kind) ? op(kind === "sum" ? "+" : "*", t, v) : v,
          };
          if (["largest", "smallest"].includes(kind))
            step = { op: "if", test: op(kind === "largest" ? ">" : "<", v, t), yes: [step], no: [] };
          loop(index, number(1), number(length - 1), [step]);
          return variable(target);
        } else args = rest.split(/ , (?:and )?| and /).map((p) => expr(p, env));
        return aggregate(kind, args);
      }
      return expr(s, env);
    }
    for (let j = 0; j < rows.length; j++) {
      activeRow = j;
      const row = rows[j];
      line = row.line;
      const { s, kind } = row;
      if (kind === "if" || kind === "while") {
        const test = expr(row.test || row.header, env, true),
          yes = [],
          no = [];
        block(row.yes || row.body, copy(env), yes, depth + 1);
        if (row.no) block(row.no, copy(env), no, depth + 1);
        line = row.line;
        push(kind === "if" ? { op: "if", test, yes, no } : { op: "while", test, body: yes });
        continue;
      }
      if (kind === "for") {
        const each = row.header.match(/^each (\w+) in (?:array )?(\w+)$/);
        if (each) {
          const [, name, source] = each;
          const { length } = lookup(env, source, "array"),
            inner = copy(env);
          bind(inner, name);
          const counter = "pf_counter" + ++serial;
          // Loop counter is internal and cannot hide a user variable.
          const body = [
            { op: "declare", name },
            { op: "assign", name, value: at(source, variable(counter)) },
          ];
          block(row.body, inner, body, depth + 1);
          line = row.line;
          loop(counter, number(0), number(length - 1), body);
          continue;
        }
        const spec = row.header.match(/^(?:each )?(\w+) (?:from|=) (.+?) (?:to|through) (.+)$/);
        if (!spec) fail("Try “for i from 1 to n” followed by a body and “end for”.");
        const [, name, lo, hi] = spec,
          inner = copy(env),
          body = [];
        bind(inner, name);
        inner.vars.get(name).fixed = true;
        const start = expr(lo, env),
          end = expr(hi, env);
        block(row.body, inner, body, depth + 1);
        line = row.line;
        loop(name, start, end, body);
        continue;
      }
      if (kind === "function") {
        const match = row.definition.match(
          /^(\w+) (?:\( (.*?)\)|(?:with |of )?(.+?)) (?:that )?returns? (.+)$/,
        );
        if (!match || depth || ir.some((t) => t.op !== "function"))
          fail("Define functions first. Try “define function square(x) that returns x * x”.");
        const name = valid(match[1]),
          local = { vars: new Map(), inputs: [] };
        const params = (match[2] || match[3] || "").trim().split(/ , | and /);
        if (params.length > 5 || params.includes(name))
          fail("Use one to five named function parameters, distinct from the function.");
        for (const param of params) bind(local, param);
        const result = expr(match[4], local);
        functions.set(name, params.length);
        push({ op: "function", name, params, value: result });
        continue;
      }
      let m;
      if (
        (m = s.match(
          /^(?:ask(?: (?:the )?user)?(?: (?:for|to (?:enter|input|provide)))?|read|input|get|take(?: input)?|accept|enter) (.+)$/,
        ))
      ) {
        let q = m[1]
          .replace(/^to (?:enter|input|provide) /, "")
          .replace(/ as (?:an )?inputs?$/, "")
          .replace(/ from (?:the )?user$/, "")
          .replace(/^(?:the )?user (?:for )?/, "");
        if (/^(?:a |an |one |1 )?(?:number|integer|value)$/.test(q)) {
          read(["n"]);
          continue;
        }
        if (/^(?:two|three|2|3) (?:numbers|integers|values)$/.test(q)) {
          read(["a", "b", "c"].slice(0, /^(two|2)/.test(q) ? 2 : 3));
          continue;
        }
        const count = q.match(/^(two|three|2|3) (?:numbers|integers|values)\b/);
        q = q.replace(
          /^(?:(?:two|three|2|3|a|an|one|the) )?(?:numbers?|integers?|values?|variables?) (?:named |called |as )?/,
          "",
        );
        const names = q.split(/ , (?:and )?| and /);
        if (count && names.length !== (/^(two|2)$/.test(count[1]) ? 2 : 3))
          fail("The input count and variable names do not match.");
        if (names.some((n) => !namePattern.test(n)))
          fail("Name the input, for example “read score” or “ask the user for two numbers”.");
        read(names);
        continue;
      }
      if (
        (m = s.match(
          /^(?:check|determine|find|print|display|show) (?:whether |if )?(.+?) (?:is )?(even or odd|odd or even|positive (?:or negative|, negative (?:, )?or zero)|negative or positive)(?: or zero)?$/,
        ))
      ) {
        const v = /^(?:a number|an integer)$/.test(m[1]) ? implied(1)[0] : expr(m[1], env);
        const print = (t) => [display(message(t))],
          zero = number(0);
        if (/even/.test(m[2]))
          push({
            op: "if",
            test: op("==", op("%", v, number(2)), zero),
            yes: print("Even"),
            no: print("Odd"),
          });
        else
          push({
            op: "if",
            test: op(">", v, zero),
            yes: print("Positive"),
            no: [{ op: "if", test: op("<", v, zero), yes: print("Negative"), no: print("Zero") }],
          });
        continue;
      }
      if (
        (m = s.match(
          /^(?:declare|create|let|set|initialize) (?:an )?(?:array )?(\w+) (?:=|as|with|to|be|to be) \[ (.+) \]$/,
        ))
      ) {
        const items = m[2].split(" , ").map((item) => expr(item, env));
        if (items.length > 64) fail("Arrays can have at most 64 elements.");
        bind(env, m[1], "array", items.length);
        push({ op: "array", name: m[1], items });
        continue;
      }
      if ((m = s.match(/^declare (?:(two|three) )?(?:(?:integer )?variables|integers) (.+)$/))) {
        const names = m[2].split(/ , (?:and )?| and /);
        if (names.length < 2 || names.length > 3 || (m[1] && names.length !== (m[1] === "two" ? 2 : 3)))
          fail("Declare two or three names, such as “declare variables x and y”.");
        for (const name of names) set(name, number(0), true);
        env.last = undefined;
        continue;
      }
      if ((m = s.match(/^declare (?:an? )?(?:integer |variable )?(\w+)$/))) {
        set(m[1], number(0), true);
        continue;
      }
      if (
        (m = s.match(
          /^(?:(set|let|declare|initialize|assign) (?:an? integer |variable )?)?(\w+) (?:=|to|as|be|equal to|with) (.+)$/,
        ))
      ) {
        const result = value(m[3]);
        if (result.type === "text") fail("Variables hold whole numbers. Use print for quoted text.");
        set(m[2], result, ["let", "declare", "initialize"].includes(m[1]));
        continue;
      }
      if ((m = s.match(/^(increment|decrement) (\w+)(?: by (.+))?$/))) {
        lookup(env, m[2]);
        set(m[2], op(m[1] === "increment" ? "+" : "-", variable(m[2]), expr(m[3] || "1", env)));
        continue;
      }
      if ((m = s.match(/^(add|subtract) (.+?) (to|from) (\w+)$/))) {
        if ((m[1] === "add") !== (m[3] === "to")) fail("Use “add x to y” or “subtract x from y”.");
        lookup(env, m[4]);
        set(m[4], op(m[1] === "add" ? "+" : "-", variable(m[4]), expr(m[2], env)));
        continue;
      }
      if ((m = s.match(/^(multiply|divide) (\w+) by (.+)$/))) {
        set(m[2], expr(m[2] + (m[1] === "divide" ? " / " : " * ") + m[3], env));
        continue;
      }
      if (
        (m = s.match(
          /^(?:print|display|show|output) (?:the )?(?:numbers |integers )?(?:from )?(.+?) (?:to|through) (.+)$/,
        ))
      ) {
        if (!/\bsum\b/.test(s)) {
          const name = fresh(env, "i");
          loop(name, expr(m[1], env), expr(m[2], env), [display(variable(name))]);
          continue;
        }
      }
      const show = s.match(/^(?:print|display|output|show|write) (.+)$/);
      if (show && env.vars.get(show[1])?.kind === "array") {
        const name = fresh(env, "i");
        loop(name, number(0), number(env.vars.get(show[1]).length - 1), [
          display(at(show[1], variable(name))),
        ]);
        continue;
      }
      let calc = s
        .replace(/^(?:find|compute|calculate) /, "")
        .replace(
          /^(add|multiply|subtract|divide) (?:them|the numbers|both numbers)$/,
          (_, verb) =>
            "their " +
            { add: "sum", multiply: "product", subtract: "difference", divide: "quotient" }[verb],
        )
        .replace(
          /^(add|multiply) (.+) and (.+)$/,
          (_, verb, x, y) => (verb === "add" ? "sum" : "product") + " of " + x + " and " + y,
        );
      if (/^(add|multiply) (?:two|three|2|3) (?:numbers|integers)$/.test(calc))
        calc = calc.replace("add ", "sum of ").replace("multiply ", "product of ");
      if (/^(subtract|divide) (?:two|2) (?:numbers|integers)$/.test(calc))
        calc = calc.replace("subtract ", "difference of ").replace("divide ", "quotient of ");
      if (/^sum (?:numbers|integers) /.test(calc)) calc = calc.replace("sum ", "sum of ");
      const result = value(show ? show[1] : calc);
      if (show || j === rows.length - 1) push(display(result));
      else {
        if (result.type === "text") fail("Use print to output a message.");
        if (result.type === "var") env.last = result.name;
        else set(env.vars.has("result") ? "result" : fresh(env, "result"), result);
      }
    }
  }
  block(tree, { vars: new Map(), inputs: [] }, ir);
  return ir;
}
