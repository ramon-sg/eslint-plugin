/** @file Rule `stub-header`. */
import type { Rule } from "eslint";

const STUB_FILE = /\.stub\.[^.\\/]*$/;

const HEADER = /STUB\(\s*[^\s,()][^,()]*,\s*[^\s,()][^()]*\)/;

const HEADER_LINES = 10;

/** Reports a `*.stub.<ext>` file without its `STUB(<a>, <b>)` header. */
export const stubHeader: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "A stub file declares itself in its header" },
    schema: [],
    messages: {
      missing:
        "Stub file without a header: write `STUB(<a>, <b>)` in a comment within its first 10 lines.",
    },
  },
  /**
   * Checks the first lines of stub files.
   * @param context - Rule context.
   * @returns The `Program` listener.
   */
  create(context) {
    return {
      Program() {
        if (!STUB_FILE.test(context.filename)) return;
        const header = context.sourceCode.lines.slice(0, HEADER_LINES).join("\n");

        if (!HEADER.test(header)) {
          const at = { line: 1, column: 0 };

          context.report({ loc: { start: at, end: at }, messageId: "missing" });
        }
      },
    };
  },
};
