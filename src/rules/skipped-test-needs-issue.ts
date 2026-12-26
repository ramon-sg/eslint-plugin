/** @file Rule `skipped-test-needs-issue`. */
import type { Rule } from "eslint";
import type { MemberExpression, Node, Position } from "estree";
import { shortcutsOf } from "../scan.js";
import { locOf } from "./comments.js";

const SKIP_METHODS = new Set(["skip", "todo", "skipIf"]);

const SKIP_FUNCTIONS = new Set(["xit", "xtest", "xdescribe"]);

/**
 * Tells whether a node is a string or a template literal.
 * @param node - Argument of a call.
 * @returns `true` for text written in place.
 */
function isText(node: Node): boolean {
  return (
    node.type === "TemplateLiteral" ||
    (node.type === "Literal" && typeof node.value === "string")
  );
}

/**
 * Tells whether a node is a non-empty string or template literal.
 * @param node - Argument of a call.
 * @returns `true` if it can be a reason.
 */
function isReason(node: Node): boolean {
  if (!isText(node)) return false;
  if (node.type !== "TemplateLiteral") return (node as { value: string }).value !== "";

  return node.expressions.length > 0 || node.quasis.some(({ value }) => value.raw !== "");
}

/**
 * Tells whether `.skip` is called as `.skip(condition, "reason")`, on any number
 * of lines.
 * @param node - The `.skip` member.
 * @returns `true` if the first argument is no title and the last one a reason.
 */
function isConditionalSkip(node: MemberExpression): boolean {
  const { parent } = node as Rule.Node & MemberExpression;

  if (parent.type !== "CallExpression" || parent.callee !== node) return false;
  const args = parent.arguments;

  return args.length > 1 && !isText(args[0]) && isReason(args[args.length - 1]);
}

/**
 * Tells whether `.skip` only takes a count, on any number of lines: a number, or
 * for `it`, which is also an iterator elsewhere, a name.
 * @param node - The `.skip` member.
 * @returns `true` if it drops elements instead of a test.
 */
function isCount(node: MemberExpression): boolean {
  const { parent } = node as Rule.Node & MemberExpression;

  if (parent.type !== "CallExpression" || parent.callee !== node) return false;
  const [first, ...others] = parent.arguments;

  if (!first || others.length > 0) return false;
  if (first.type === "Literal") return typeof first.value === "number";
  const { object } = node;

  return (
    first.type === "Identifier" &&
    first.name !== "undefined" &&
    object.type === "Identifier" &&
    object.name === "it"
  );
}

/** Reports a skipped test whose line names no issue. */
export const skippedTestNeedsIssue: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "A skipped test names its issue" },
    schema: [],
    messages: {
      unexplained:
        "Skipped test without an issue: add `#123`, `ABC-123` or `CONCESSION(<slug>)` on this line, or skip on a condition with its reason: `test.skip(condition, \"why\")`.",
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

    /**
     * Reports the node if its line skips a test and was not reported yet.
     * @param node - Node to report.
     * @param position - Where the skip is written.
     */
    const check = (node: Node, position: Position) => {
      const { line } = position;

      if (seen.has(line)) return;
      if (shortcutsOf(context.sourceCode.lines[line - 1]).includes("skipped-test")) {
        seen.add(line);
        context.report({ node, messageId: "unexplained" });
      }
    };

    return {
      MemberExpression(node) {
        const { property } = node;

        if (property.type !== "Identifier" || !SKIP_METHODS.has(property.name)) return;
        if (property.name === "skip" && (isCount(node) || isConditionalSkip(node))) return;
        check(node, locOf(property).start);
      },
      CallExpression({ callee }) {
        if (callee.type === "Identifier" && SKIP_FUNCTIONS.has(callee.name)) {
          check(callee, locOf(callee).start);
        }
      },
    };
  },
};
