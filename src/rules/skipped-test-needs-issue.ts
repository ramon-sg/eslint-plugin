/** @file Rule `skipped-test-needs-issue`. */
import type { Rule } from "eslint";
import type { Node } from "estree";
import { shortcutsOf } from "../scan.js";

const SKIP_METHODS = new Set(["skip", "todo", "skipIf"]);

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
   * Looks at syntax only, so that comments and templates never count, and lets
   * the line scanner decide. Each line is reported once. Skips are found at the
   * member, since `it.skip.each` may be called or used as a template tag.
   * @param context - Rule context.
   * @returns The `MemberExpression` and `CallExpression` listeners.
   */
  create(context) {
    const seen = new Set<number>();
    const check = (node: Node, { line }: { line: number }) => {
      if (seen.has(line)) return;
      if (shortcutsOf(context.sourceCode.lines[line - 1]!).includes("skipped-test")) {
        seen.add(line);
        context.report({ node, messageId: "unexplained" });
      }
    };

    return {
      MemberExpression(node) {
        const { property } = node;

        if (property.type === "Identifier" && SKIP_METHODS.has(property.name)) {
          check(node, property.loc!.start);
        }
      },
      CallExpression({ callee }) {
        if (callee.type === "Identifier" && SKIP_FUNCTIONS.has(callee.name)) {
          check(callee, callee.loc!.start);
        }
      },
    };
  },
};
