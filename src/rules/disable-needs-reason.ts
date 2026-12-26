/** @file Rule `disable-needs-reason`. */
import type { Rule } from "eslint";
import { shortcutsOf } from "../scan.js";
import { commentsOf } from "./comments.js";

/** Reports a lint or type suppression that does not say why. */
export const disableNeedsReason: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "A rule is turned off with a reason" },
    schema: [],
    messages: {
      unexplained:
        "Rule turned off without a reason: add ` -- <why>` (`@ts-expect-error` also takes `: <why>`).",
    },
  },
  /**
   * Scans each comment as one line, since a reason may wrap.
   * @param context - Rule context.
   * @returns The `Program` listener.
   */
  create(context) {
    return {
      Program() {
        for (const comment of commentsOf(context)) {
          const text = comment.value.replace(/\n\s*\*?/g, " ");

          if (shortcutsOf(`// ${text}`).includes("disabled-rule")) {
            context.report({ loc: comment.loc!, messageId: "unexplained" });
          }
        }
      },
    };
  },
};
