/** @file Rule `no-hardcoded-jsx-text`: visible JSX text is translated. */
import type { Rule } from "eslint";
import type { Node } from "estree";

/** What the rule reads of a JSX or expression node; ESTree has no JSX types. */
interface JsxNode {
  type: string;
  value?: unknown;
  raw?: string;
  parent: JsxNode;
  name: { name: unknown };
  expression: JsxNode;
  quasis: Array<JsxNode & { value: { cooked?: string; raw: string } }>;
  consequent: JsxNode;
  alternate: JsxNode;
  right: JsxNode;
}

/** JSX attributes whose text the user sees. */
const DEFAULT_ATTRIBUTES = ["placeholder", "title", "alt", "aria-label", "label"];

const HAS_LETTER = /\p{L}/u;

/** A character reference, such as `&nbsp;` or `&#160;`. */
const ENTITY = /&(?:#\d+|#x[\da-f]+|\w+);/gi;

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
   * a letter counts: a `#`, a dash or a number is not translated, and neither is
   * an entity.
   * @param context - Rule context.
   * @returns The JSX listeners.
   */
  create(context) {
    const attributes = new Set<string>(
      context.options[0]?.attributes ?? DEFAULT_ATTRIBUTES,
    );

    /**
     * Reports a node whose text has a letter.
     * @param node - Node to report.
     * @param text - What it would draw.
     */
    const check = (node: JsxNode, text: unknown) => {
      if (typeof text === "string" && HAS_LETTER.test(text)) {
        context.report({ node: node as unknown as Node, messageId: "hardcoded" });
      }
    };

    /**
     * Checks JSX text or a plain attribute string as written, without entities:
     * ESLint decodes them into `value` and Oxlint does not.
     * @param node - Node to report.
     * @param written - The text or the attribute string.
     */
    const checkMarkup = (node: JsxNode, written: JsxNode) => {
      const source = written.raw ?? written.value;

      if (typeof source === "string") check(node, source.replaceAll(ENTITY, " "));
    };

    /**
     * Follows an expression that ends up drawn as text. A call or a variable is
     * left alone: what it holds is unknown.
     * @param expression - ESTree expression.
     */
    const checkExpression = (expression: JsxNode): void => {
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
      JSXText: (node: unknown) => {
        const text = node as JsxNode;

        checkMarkup(text, text);
      },
      JSXExpressionContainer: (node: unknown) => {
        const { parent, expression } = node as JsxNode;

        if (parent.type !== "JSXAttribute") checkExpression(expression);
      },
      JSXAttribute: (node: unknown) => {
        const attribute = node as JsxNode;
        const value = attribute.value as JsxNode | null | undefined;

        if (!attributes.has(String(attribute.name.name))) return;
        if (value?.type === "Literal") checkMarkup(attribute, value);
        if (value?.type === "JSXExpressionContainer") {
          checkExpression(value.expression);
        }
      },
    };
  },
};
