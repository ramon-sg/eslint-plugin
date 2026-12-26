/** @file Rule `disable-needs-reason`. */
import type { Rule } from "eslint";
import { shortcutsOf } from "../scan.js";
import { commentsOf, locOf } from "./comments.js";

/**
 * The column, on the comment's line, that the reported directive does not cover.
 * ESLint silences what starts at or after the directive, so it needs `-1`.
 * Oxlint refuses a negative column and does not silence an empty span at column
 * 0. ESLint is told apart by the method it reads inline directives with.
 * @param context - Rule context.
 * @returns `-1` under ESLint, `0` under Oxlint.
 */
function reportColumn(context: Rule.RuleContext): -1 | 0 {
  return "applyInlineConfig" in context.sourceCode ? -1 : 0;
}

/** Reports a lint or type suppression that does not say why. */
export const disableNeedsReason: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "A rule is turned off with a reason" },
    schema: [],
    messages: {
      unexplained:
        "Rule turned off without a reason: add ` -- <why>` (`@ts-expect-error` and `@ts-ignore` also take the reason after a space or `:`).",
    },
  },
  /**
   * Scans each comment as one line, since a reason may wrap. The report goes
   * before the comment, at the start of its line, or the directive being
   * reported would silence it.
   * @param context - Rule context.
   * @returns The `Program` listener.
   */
  create(context) {
    const column = reportColumn(context);

    return {
      Program() {
        for (const comment of commentsOf(context)) {
          const text = comment.value.replaceAll(/\n\s*\*?/g, " ");

          if (shortcutsOf(`// ${text}`).includes("disabled-rule")) {
            const at = { line: locOf(comment).start.line, column };

            context.report({ loc: { start: at, end: at }, messageId: "unexplained" });
          }
        }
      },
    };
  },
};
