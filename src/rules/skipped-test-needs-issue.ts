/** @file Rule `skipped-test-needs-issue`. */
import type { Rule } from "eslint";
import { shortcutsOf } from "../scan.js";

const SKIP_METHODS = new Set(["skip", "todo"]);

const SKIP_FUNCTIONS = new Set(["xit", "xtest", "xdescribe"]);

/** Reports a skipped test whose line names no issue. */
export const skippedTestNeedsIssue: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "A skipped test names its issue" },
    schema: [],
    messages: {
      unexplained:
        "Skipped test without an issue: add `#123` or `CONCESSION(<slug>)` on this line.",
    },
  },
  /**
   * Looks at calls only, so that comments and templates never count, and lets
   * the line scanner decide. Each line is reported once.
   * @param context - Rule context.
   * @returns The `CallExpression` listener.
   */
  create(context) {
    const seen = new Set<number>();

    return {
      CallExpression({ callee }) {
        let name;

        if (callee.type === "Identifier" && SKIP_FUNCTIONS.has(callee.name)) {
          name = callee;
        } else if (
          callee.type === "MemberExpression" &&
          callee.property.type === "Identifier" &&
          SKIP_METHODS.has(callee.property.name)
        ) {
          name = callee.property;
        }
        if (!name) return;
        const { line } = name.loc!.start;

        if (seen.has(line)) return;
        if (shortcutsOf(context.sourceCode.lines[line - 1]!).includes("skipped-test")) {
          seen.add(line);
          context.report({ node: callee, messageId: "unexplained" });
        }
      },
    };
  },
};
