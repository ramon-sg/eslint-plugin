/** @file Rule `no-hardcoded-jsx-text`: visible JSX text is translated. */
import type { Rule } from "eslint";

/** JSX attributes whose text the user sees. */
const DEFAULT_ATTRIBUTES = ["placeholder", "title", "alt", "aria-label", "label"];

const HAS_LETTER = /\p{L}/u;

/** Reports text written by hand in JSX. */
export const noHardcodedJsxText: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "Visible JSX text goes through a translation function" },
    schema: [
      {
        type: "object",
        properties: { attributes: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      hardcoded:
        'Text written by hand in JSX: render it with your translation function, such as {t("key")}.',
    },
  },
  /**
   * Checks loose text, strings in braces and visible attributes. Only text with
   * a letter counts: a `#`, a dash or a number is not translated.
   * @param context - Rule context.
   * @returns The JSX listeners.
   */
  create(context) {
    const attributes = new Set<string>(
      context.options[0]?.attributes ?? DEFAULT_ATTRIBUTES,
    );

    const check = (node: any, text: unknown) => {
      if (typeof text === "string" && HAS_LETTER.test(text)) {
        context.report({ node, messageId: "hardcoded" });
      }
    };
    /**
     * Follows an expression that ends up drawn as text. A call or a variable is
     * left alone: what it holds is unknown.
     * @param expression - ESTree expression.
     */
    const checkExpression = (expression: any): void => {
      if (expression.type === "Literal") {
        check(expression, expression.value);
      } else if (expression.type === "TemplateLiteral") {
        for (const quasi of expression.quasis) {
          check(quasi, quasi.value.cooked ?? quasi.value.raw);
        }
      } else if (expression.type === "ConditionalExpression") {
        checkExpression(expression.consequent);
        checkExpression(expression.alternate);
      } else if (expression.type === "LogicalExpression") {
        checkExpression(expression.right);
      }
    };

    return {
      JSXText: (node: any) => check(node, node.value),
      JSXExpressionContainer: (node: any) => {
        if (node.parent.type !== "JSXAttribute") checkExpression(node.expression);
      },
      JSXAttribute: (node: any) => {
        if (!attributes.has(String(node.name.name))) return;
        if (node.value?.type === "Literal") check(node, node.value.value);
        if (node.value?.type === "JSXExpressionContainer") {
          checkExpression(node.value.expression);
        }
      },
    };
  },
};
