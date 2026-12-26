/** @file Rule `todo-needs-issue`. */
import type { Rule } from "eslint";
import { shortcutsOf } from "../scan.js";
import { commentsOf, locOf } from "./comments.js";

/** Reports a TODO, FIXME, HACK or XXX comment that names no issue. */
export const todoNeedsIssue: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: { description: "A TODO, FIXME, HACK or XXX names its issue" },
    schema: [],
    messages: {
      unexplained:
        "Marker without an issue: write `TODO(#123): …`, `TODO(ABC-123): …` or `CONCESSION(<slug>)` on this line.",
    },
  },
  /**
   * Scans each line of each comment.
   * @param context - Rule context.
   * @returns The `Program` listener.
   */
  create(context) {
    return {
      Program() {
        for (const comment of commentsOf(context)) {
          comment.value.split("\n").forEach((text, index) => {
            if (!shortcutsOf(`// ${text.replace(/^\s*\*+/, "")}`).includes("todo")) return;
            const { line, column } = locOf(comment).start;
            const at = { line: line + index, column: index ? 0 : column };

            context.report({ loc: { start: at, end: at }, messageId: "unexplained" });
          });
        }
      },
    };
  },
};
