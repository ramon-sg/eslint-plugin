/** @file Rule `no-body-comments`: comments belong in the function's JSDoc. */
import type { Rule } from "eslint";
import type { Comment, Function as FunctionNode } from "estree";
import { ISSUE_IN_PARENTHESES } from "../scan.js";
import { commentBlocks, DIRECTIVE_PATTERN, locOf } from "./comments.js";

/** Regular expressions a comment inside a body may start with. */
const DEFAULT_ALLOW = [
  "^\\s*(POR QUÉ|OJO|NOTA|WHY|NOTE):",
  String.raw`^\s*TODO${ISSUE_IN_PARENTHESES}`,
  "^\\s*(CONCESSION|STUB)\\([^)]*\\)",
];

/** Reports a comment inside a function body without an allowed prefix. */
export const noBodyComments: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: { description: "Comments go in the JSDoc of the function, not in its body" },
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      body: "Comment inside a function body: move it to the function's JSDoc or, if it explains a non-obvious why, start it with an allowed prefix such as `WHY:` or `NOTE:`.",
    },
  },
  /**
   * Collects the bodies, then checks the comments inside them. Directives,
   * JSDoc blocks and comments matching `allow` pass; a block of `//` lines is
   * judged by its first line.
   * @param context - Rule context.
   * @returns One listener per kind of function, and `Program:exit`.
   */
  create(context) {
    const allow: string[] = context.options[0]?.allow ?? DEFAULT_ALLOW;
    const allowed = allow.map((pattern) => new RegExp(pattern));
    const bodies: Array<[number, number]> = [];

    /**
     * Keeps the range of a function's block body.
     * @param node - Any kind of function.
     */
    const record = (node: FunctionNode) => {
      if (node.body.type === "BlockStatement") {
        bodies.push(node.body.range as [number, number]);
      }
    };

    /**
     * Tells whether a comment may stay inside a body.
     * @param node - The comment.
     * @returns `true` for directives, JSDoc and allowed prefixes.
     */
    const isAllowed = (node: Comment) =>
      (node.type === "Block" && node.value.startsWith("*")) ||
      DIRECTIVE_PATTERN.test(node.value) ||
      allowed.some((pattern) => pattern.test(node.value));

    return {
      FunctionDeclaration: record,
      FunctionExpression: record,
      ArrowFunctionExpression: record,
      "Program:exit"() {
        for (const { node } of commentBlocks(context)) {
          const [start] = node.range as [number, number];
          const inside = bodies.some(([from, to]) => start > from && start < to);

          if (inside && !isAllowed(node)) {
            context.report({ loc: locOf(node), messageId: "body" });
          }
        }
      },
    };
  },
};
