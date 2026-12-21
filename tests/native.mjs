// Offline verification only. This script accepts no user source and is never called by Flask.
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { compile, targets } from "../compiler/index.js";
import { examples } from "../src/examples.js";
import { simulate } from "../compiler/simulate.js";
const dir = mkdtempSync(join(tmpdir(), "parseform-"));
let checks = 0;
function run(cmd, args, input = "") {
  const r = spawnSync(cmd, args, {
    cwd: dir,
    encoding: "utf8",
    input,
    timeout: 10000,
    maxBuffer: 100000,
  });
  assert.equal(r.status, 0, cmd + " " + (r.error || r.stderr));
  return r.stdout.replaceAll("\r", "").trimEnd();
}
const extra = [
  [
    "for each",
    "",
    "Set scores to [50, 85, 70]. Set total to 0. For each item in scores add item to total. Print total.",
    "",
    "205",
  ],
  ["declarations", "", "Declare two variables x and y. Set x to 5. Set y to x + 2. Print y.", "", "7"],
  ["add them", "", "Read x and y. Add them and print the result.", "12\n8", "20"],
  ["largest of two", "", "Read two numbers and print the larger number.", "-12\n-2", "-2"],
  ["negative remainder", "", "Set x to -11. Print x % 3.", "", "-2"],
  ["compound", "", "Read x. Set y to (x + 5) * 3 - 2. Print y.", "7", "34"],
  [
    "nested loops",
    "",
    "For i from 1 to 2\nFor j from 1 to 3\nPrint i * j\nEnd for\nEnd for",
    "",
    "1\n2\n3\n2\n4\n6",
  ],
  ["two parameters", "", "Define function scale(x, y) that returns x * y. Print scale(12, 5).", "", "60"],
  ["negative integer division", "", "Print -7 divided by 2.", "", "-3"],
  ["long factorial", "", "Print factorial of 20.", "", "2432902008176640000"],
  ["symbols", "", 'Print "a < b, 80% and c!".', "", "a < b, 80% and c!"],
  [
    "data",
    "",
    "Create array values with [4, -2, 9]. Print the smallest of values. Print values[2].",
    "",
    "-2\n9",
  ],
  ["signed integer math", "", "Print 1000000 * 1000000.", "", "1000000000000"],
];
try {
  for (const [title, , text, input, expected] of examples.concat(extra)) {
    for (const [lang, file] of Object.entries(targets)) {
      const p = compile(text, lang);
      assert.ok(!p.error, title + " " + p.error);
      const sim = simulate(p.ir, input).trimEnd();
      assert.ok(sim === expected || sim.endsWith("\n" + expected), title + " simulator: " + sim);
      writeFileSync(join(dir, file), p.code);
      if (lang === "c" || lang === "cpp") run(lang === "c" ? "gcc" : "g++", [file, "-o", "program"]);
      const output =
        lang === "python"
          ? run("python3", [file], input + "\n")
          : lang === "java"
            ? run("java", [file], input + "\n")
            : run("./program", [], input + "\n");
      assert.equal(output.replace(/Enter [^:\n]+: /g, ""), expected, lang + " " + title + " " + output);
      checks++;
    }
    console.log(title, "passed");
  }
  console.log(checks + " cross-language runs passed.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
