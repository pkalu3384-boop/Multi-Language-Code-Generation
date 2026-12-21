import { tokenize, parse, Diagnostic } from "./parser.js";
import { lower } from "./ir.js";
import { emit, targets } from "./emit.js";
export { targets };
export function compile(text, language) {
  try {
    if (!Object.hasOwn(targets, language))
      throw new Diagnostic("Choose Python, C, C++ or Java before generating code.");
    const lex = tokenize(text);
    const { tree, recognized } = parse(lex);
    const ir = lower(tree, lex.strings);
    return { text, language, tokens: lex.tokens, parsed: recognized, ir, code: emit(ir, language) };
  } catch (err) {
    if (err instanceof Diagnostic) return { error: err.message, line: err.line };
    throw err;
  }
}
