// Every backend traverses the same structured IR. Literal text never becomes an identifier.
export const targets = { python: "main.py", c: "main.c", cpp: "main.cpp", java: "Main.java" };
export function emit(ir, language) {
  const py = language === "python",
    java = language === "java",
    c = language === "c",
    cpp = language === "cpp";
  const out = [],
    integer = java ? "long" : "long long",
    semi = py ? "" : ";";
  let level = 0,
    serial = 0;
  const add = (str) => out.push(str ? "    ".repeat(level) + str : "");
  const statement = (s) => add(s + semi);
  const open = (title) => {
    add(title + (py ? ":" : " {"));
    level++;
  };
  const close = () => {
    level--;
    if (!py) add("}");
  };
  function quoted(text) {
    return JSON.stringify(text);
  }
  const functions = ir.filter((i) => i.op === "function"),
    main = ir.filter((i) => i.op !== "function");
  const hasInput = JSON.stringify(main).includes('"op":"read"');
  const operators = new Set();
  // Parity comparisons are identical under both remainder conventions.
  const parity = (v) =>
    ["==", "!="].includes(v.operator) &&
    v.left?.operator === "%" &&
    v.left.right?.value === "2" &&
    v.right?.value === "0";
  function expr(node, outer = 0) {
    switch (node.type) {
      case "int":
        return (
          node.value + (!py && (outer >= 2 || Number(node.value) > 2147483647) ? (java ? "L" : "LL") : "")
        );
      case "var":
        return node.name;
      case "text":
        return quoted(node.text);
      case "index":
        return (
          node.name + "[" + (java && node.index.type !== "int" ? "(int) " : "") + expr(node.index) + "]"
        );
      case "call":
        return node.name + "(" + node.args.map((x) => expr(x)).join(", ") + ")";
      case "binary": {
        const sign = node.operator;
        if (parity(node)) return expr(node.left.left, 3) + " % 2 " + sign + " 0";
        if (sign === "/" || sign === "%") {
          operators.add(sign);
          return (
            (sign === "/" ? "pfdiv" : "pfmod") + "(" + expr(node.left) + ", " + expr(node.right) + ")"
          );
        }
        const prec = sign === "*" ? 3 : ["+", "-"].includes(sign) ? 2 : 1;
        const raw = expr(node.left, prec) + " " + sign + " " + expr(node.right, prec + 1);
        return outer > prec ? "(" + raw + ")" : raw;
      }
    }
    throw Error("Unknown IR expression");
  }
  function print(v, text) {
    statement(
      py
        ? "print(" + v + ")"
        : java
          ? "System.out.println(" + v + ")"
          : c
            ? 'printf("' +
              (text ? "%s" : "%lld") +
              '\\n", ' +
              (text ? v : "(long long) (" + v + ")") +
              ")"
            : "std::cout << " + v + ' << "\\n"',
    );
  }
  function stop(msg) {
    print(quoted(msg), true);
    statement(py ? "raise SystemExit(1)" : java ? "return" : "return 1");
  }
  function header(kw, test) {
    return kw + " " + (py ? test : "(" + test + ")");
  }
  function render(list) {
    const pending = new Set();
    let afterRead = false;
    for (const i of list) {
      const { name, op } = i;
      if (op === "declare") {
        pending.add(name);
        continue;
      }
      const declaration = pending.delete(name) && !py ? integer + " " : "";
      if (afterRead && op !== "read") add("");
      if (!afterRead && op === "read") add((py ? "# " : "// ") + "Read input");
      if (op === "print" && afterRead) add((py ? "# " : "// ") + "Display the result");
      afterRead = op === "read";
      switch (op) {
        case "read": {
          const p = quoted(i.prompt);
          if (py) statement(name + " = int(input(" + p + "))");
          if (c) {
            if (declaration) statement(declaration + name);
            statement('printf("%s", ' + p + ")");
            add('if (scanf("%lld", &' + name + ") != 1) return 1;");
          }
          if (cpp) {
            if (declaration) statement(declaration + name);
            statement("std::cout << " + p);
            add("if (!(std::cin >> " + name + ")) return 1;");
          }
          if (java) {
            statement("System.out.print(" + p + ")");
            statement(declaration + name + " = pfscan.nextLong()");
          }
          break;
        }
        case "assign":
          statement(declaration + name + " = " + expr(i.value));
          break;
        case "array": {
          const items = i.items.map((x) => expr(x)).join(", ");
          statement(
            py
              ? name + " = [" + items + "]"
              : (java ? "long[] " + name : integer + " " + name + "[]") + " = {" + items + "}",
          );
          break;
        }
        case "print":
          print(expr(i.value), i.value.type === "text");
          break;
        case "if":
        case "while": {
          open(header(op, expr(i.test)));
          render(i.yes || i.body);
          close();
          if (i.no?.length) {
            open("else");
            render(i.no);
            close();
          }
          break;
        }
        case "assert": {
          let t = expr(i.test);
          open(header("if", (py ? "not " : "!") + "(" + t + ")"));
          stop(i.message);
          close();
          break;
        }
        case "for": {
          const a = expr(i.start),
            b = expr(i.end),
            end = "pf_end" + ++serial;
          if (py) open("for " + name + " in range(" + a + ", " + b + " + 1)");
          else {
            statement("" + integer + " " + end + " = " + b);
            open(
              "for (" +
                integer +
                " " +
                name +
                " = " +
                a +
                "; " +
                name +
                " <= " +
                end +
                "; ++" +
                name +
                ")",
            );
          }
          render(i.body);
          if (!py) add("if (" + name + " == " + end + ") break;");
          close();
          break;
        }
      }
    }
  }
  // Collect needed helpers through the expression tree, including functions.
  function scan(v) {
    if (!v || typeof v !== "object") return;
    if (parity(v)) {
      scan(v.left.left);
      return;
    }
    if (v.type === "binary" && (v.operator === "/" || v.operator === "%")) operators.add(v.operator);
    for (const child of Object.values(v)) scan(child);
  }
  scan(ir);
  if (c) {
    add("#include <stdio.h>");
    if (operators.size) add("#include <stdlib.h>");
    add("");
  }
  if (cpp) {
    add("#include <iostream>");
    if (operators.size) add("#include <cstdlib>");
    add("");
  }
  if (java) {
    if (hasInput) {
      add("import java.util.Scanner;");
      add("");
    }
    open("public class Main");
  }
  function fn(name, params) {
    open(
      (py ? "def " : java ? "static long " : "long long ") +
        name +
        "(" +
        params.map((p) => (py ? p : integer + " " + p)).join(", ") +
        ")",
    );
  }
  for (const sign of operators) {
    fn(sign === "/" ? "pfdiv" : "pfmod", ["x", "y"]);
    open(header("if", "y == 0"));
    if (py) statement('raise ZeroDivisionError("Division by zero")');
    else if (java) statement('throw new ArithmeticException("Division by zero")');
    else {
      statement(c ? 'fprintf(stderr, "Division by zero\\n")' : 'std::cerr << "Division by zero\\n"');
      statement(c ? "exit(1)" : "std::exit(1)");
    }
    close();
    if (py) {
      statement("q = abs(x) // abs(y)");
      open("if (x < 0) != (y < 0)");
      statement("q = -q");
      close();
      statement("return " + (sign === "/" ? "q" : "x - q * y"));
    } else statement("return x " + sign + " y");
    close();
    add("");
  }
  for (const f of functions) {
    fn(f.name, f.params);
    statement("return " + expr(f.value));
    close();
    add("");
  }
  if (!py) open(java ? "public static void main(String[] args)" : c ? "int main(void)" : "int main()");
  if (java && hasInput) {
    statement("Scanner pfscan = new Scanner(System.in)");
    add("");
  }
  render(main);
  if (c || cpp) statement("return 0");
  if (!py) close();
  if (java) close();
  return out.join("\n").trimEnd() + "\n";
}
