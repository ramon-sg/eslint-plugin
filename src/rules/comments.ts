/** @file Comment helpers shared by the rules. */
import type { Rule } from "eslint";
import type { Comment } from "estree";

/** Tool directives and pragmas: they are not prose. */
export const DIRECTIVE_PATTERN =
  /^\s*(?:[*!]\s*)?(?:eslint|oxlint|@ts-|prettier-ignore|biome-ignore|istanbul|c8|v8 ignore|<reference|#(?:end)?region|webpack\w*:|@vite-ignore|@jsx|@__PURE__|#__PURE__)/i;

/** Consecutive `//` lines read as one paragraph. */
export interface CommentBlock {
  /** The first comment of the block. */
  node: Comment;
  /** The text of every comment in the block, one per line. */
  text: string;
}

/**
 * Every comment of the file, without the shebang.
 * @param context - Rule context.
 * @returns The comments in source order.
 */
export function commentsOf(context: Rule.RuleContext): Comment[] {
  return context.sourceCode
    .getAllComments()
    .filter((comment) => (comment.type as string) !== "Shebang");
}

/**
 * Groups `//` comments on contiguous lines, so that a paragraph is judged
 * whole. A trailing comment or a directive never joins the previous one.
 * @param context - Rule context.
 * @returns The logical blocks.
 */
export function commentBlocks(context: Rule.RuleContext): CommentBlock[] {
  const blocks: CommentBlock[] = [];
  let openLine = -1;

  for (const node of commentsOf(context)) {
    const { line, column } = node.loc!.start;
    const before = context.sourceCode.lines[line - 1]!.slice(0, column);
    const joinable =
      node.type === "Line" &&
      before.trim() === "" &&
      !DIRECTIVE_PATTERN.test(node.value);

    if (joinable && line === openLine + 1) {
      blocks.at(-1)!.text += `\n${node.value}`;
    } else {
      blocks.push({ node, text: node.value });
    }
    openLine = joinable ? line : -1;
  }

  return blocks;
}
