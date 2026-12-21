import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, targets } from "../compiler/index.js";
import { simulate } from "../compiler/simulate.js";
import { examples } from "../src/examples.js";

const valid = (source, lang = "python") => {
  const p = compile(source, lang);
  assert.equal(p.error, undefined, source + " -> " + p.error);
  return p;
};
for (const [name, , text, input, expected] of examples)
  test(name + " has a shared IR and expected outcome", () => {
    const data = Object.keys(targets).map((target) => valid(text, target));
    for (const p of data) {
      assert.deepEqual(p.ir, data[0].ir);
      assert.ok(p.tokens.length && p.parsed.length && p.code.length);
      const output = simulate(p.ir, input).trimEnd();
      assert.ok(output === expected || output.endsWith("\n" + expected));
    }
  });
for (const [s, input, result] of [
  ["Read a. Read b. Print their sum.", "4 6", "10"],
  ["Declare two variables x and y. Set x to 5. Set y to x + 2. Print y.", "", "7"],
  [
    "Set scores to [50, 85, 70]. Set total to 0. For each item in scores add item to total. Print total.",
    "",
    "205",
  ],
  ["Take two numbers as input and print their sum.", "6 17", "23"],
  ["Read a and b. Add them and print the result.", "8 2", "10"],
  ["Read a number. Check whether it is even or odd.", "-11", "Odd"],
  ["Read a number. Check whether it is positive or negative.", "-4", "Negative"],
  ["Read three numbers. Print their largest.", "12 12 3", "12"],
  ["Find the largest of two numbers.", "-12 -2", "-2"],
  ["Print the sum of the first 10 natural numbers.", "", "55"],
  ["Read n. Calculate the factorial of n and print it.", "0", "1"],
  ["Read n. Calculate the factorial of n and print it.", "5", "120"],
  ["Read two numbers. Print their quotient.", "-12 5", "-2"],
  ["Set x to 7. Multiply x by 3. Subtract 5 from x. Print x.", "", "16"],
  ["Set sum to 0. For i from 1 to 5 add i to sum. Print sum.", "", "15"],
  ['Read n. If (n > 5) then print "Above" otherwise print "Below".', "6", "Above"],
  ["Define function doubleIt(x) that returns x + x. Print doubleIt(3 + 2).", "", "10"],
  ["Set items to [4, 3, -2]. Print items[1] + 6.", "", "9"],
  [
    'Read score. If score >= 90 then print "A" else if score >= 50 then print "B" else print "C".',
    "35",
    "C",
  ],
  ['Print "Do not split. And print 91!".', "", "Do not split. And print 91!"],
  ["Set x to 5. Print 3 * (x - 2) - (1 + 2).", "", "6"],
  ["Print -17 % 3.", "", "-2"],
])
  test(s + " " + input, () =>
    assert.equal(simulate(valid(s).ir, input).trimEnd().split("\n").at(-1), result),
  );
for (const bad of [
  "",
  "Fly to the moon.",
  "Print x.",
  "Read a and b. Print it.",
  "Read the numbers.",
  "Read 3 numbers a and b.",
  "Read a. Print their sum.",
  "Set x to 3. Print x +.",
  "Print 1 / 0.",
  "Print 1.5.",
  'Set x to 1.\nIf x > 0\nPrint "a".',
  "Read n. If n then print n.",
  'Print "Unclosed.',
  "Print 4 * 5 and do magic.",
  "Read x. Print x y.",
  "Set y to 6. If y > 1 > 0 then print y.",
  "Define function f(x) that returns f(x).",
  "Set xs to [1,2]. Print xs[3].",
  "For i from 1 to 4 increment i.",
  "Set class to 2.",
  'Read x. Set x to "foo".',
  "Read x and x.",
  "Read 4 numbers.",
  "Read a number. Check if it is prime.",
  "Print 2.\nOpen a website.",
  "Set x to 1. Print unknown(2).",
]) {
  test("Reject " + bad, () => {
    const p = compile(bad, "cpp");
    assert.ok(p.error && p.line && !p.code, bad);
  });
}
test("Line numbers and tokens are tied to original input", () => {
  const p = valid("Read A.\n  Print A.");
  assert.equal(p.tokens[3].column, 3);
  assert.equal(p.tokens[3].line, 2);
  assert.equal(compile("Read n.\nPrint count.", "c").line, 2);
});
test("Target is mandatory", () => assert.ok(compile("Print 1.", "").error));
test("Limit non-terminating loops", () =>
  assert.throws(() => simulate(valid("Set n to 1. While n > 0 do set n to 1.").ir, ""), /limit/));
test("Validate runtime data", () => {
  const p = valid("Read a and b. Print a / b.");
  assert.throws(() => simulate(p.ir, "1"), /missing/);
  assert.throws(() => simulate(p.ir, "2 0"), /zero/);
  assert.throws(() => simulate(p.ir, "hello 0"), /whole/);
  assert.throws(() => simulate(valid("Print the factorial of 21.").ir, ""), /limited/);
  assert.throws(() => simulate(valid("Print 999999999999 * 999999999999.").ir, ""), /overflow/);
});
