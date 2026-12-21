// Interpret only compiler IR. No source strings, eval, web requests or dynamic imports.
export function simulate(ir, input) {
  const data = input.trim() ? input.trim().split(/\s+/) : [];
  let cursor = 0,
    budget = 50000,
    output = "";
  const funcs = new Map();
  const fail = (msg) => {
    throw new Error(msg);
  };
  function tick() {
    if (--budget < 0) fail("Step limit reached. Check loop conditions or try a smaller number.");
  }
  function checked(x) {
    if (BigInt.asIntN(64, x) !== x) fail("Integer overflow. Use smaller values.");
    return x;
  }
  function append(s) {
    output += s;
    if (output.length > 12000) fail("The simulation reached its output limit.");
  }
  function evaluate(v, env) {
    tick();
    switch (v.type) {
      case "int":
        return BigInt(v.value);
      case "text":
        return v.text;
      case "var":
        return env.get(v.name);
      case "index":
        return env.get(v.name)[Number(evaluate(v.index, env))];
      case "call": {
        const f = funcs.get(v.name);
        return evaluate(f.value, new Map(f.params.map((name, i) => [name, evaluate(v.args[i], env)])));
      }
      case "binary": {
        const a = evaluate(v.left, env),
          b = evaluate(v.right, env);
        if (b === 0n && ["/", "%"].includes(v.operator)) fail("Division by zero.");
        switch (v.operator) {
          case "+":
            return checked(a + b);
          case "-":
            return checked(a - b);
          case "*":
            return checked(a * b);
          case "/":
            return checked(a / b);
          case "%":
            return a % b;
          case "==":
            return a === b;
          case "!=":
            return a !== b;
          case ">":
            return a > b;
          case "<":
            return a < b;
          case ">=":
            return a >= b;
          case "<=":
            return a <= b;
        }
      }
    }
    fail("Unsupported expression.");
  }
  function run(body, env) {
    const val = (v) => evaluate(v, env);
    for (const i of body) {
      tick();
      switch (i.op) {
        case "function":
          funcs.set(i.name, i);
          break;
        case "declare":
          env.set(i.name, 0n);
          break;
        case "read": {
          const raw = data[cursor++];
          if (raw === undefined)
            fail("Input " + cursor + " is missing. Enter a whole number for " + i.name + ".");
          if (!/^[+-]?\d{1,19}$/.test(raw)) fail("Input " + cursor + " must be a whole number.");
          env.set(i.name, checked(BigInt(raw)));
          append(i.prompt + raw + "\n");
          break;
        }
        case "assign":
          env.set(i.name, val(i.value));
          break;
        case "array":
          env.set(i.name, i.items.map(val));
          break;
        case "print":
          append(String(val(i.value)) + "\n");
          break;
        case "assert":
          if (!val(i.test)) fail(i.message);
          break;
        case "if":
          run(val(i.test) ? i.yes : i.no, env);
          break;
        case "for": {
          const end = val(i.end);
          for (let x = val(i.start); x <= end; x++) {
            tick();
            env.set(i.name, x);
            run(i.body, env);
          }
          break;
        }
        case "while":
          while (val(i.test)) {
            tick();
            run(i.body, env);
          }
          break;
        default:
          fail("Unsupported instruction.");
      }
    }
  }
  run(ir, new Map());
  return output;
}
