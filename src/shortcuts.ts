/**
 * @file Public entry `@ramon-sg/eslint-plugin/shortcuts`: the shortcut patterns
 * for tools that read files ESLint does not, in any language.
 */
import { shortcutsOf, type Shortcut } from "./scan.js";

export type { Shortcut };

/**
 * The shortcut a line takes without saying why, or null. Works on any language.
 * @param line - Raw source line.
 * @returns The first shortcut found, or `null`.
 * @example
 * shortcutOf("x = 1  # noqa"); // "disabled-rule"
 * shortcutOf("// TODO(#12): paginate"); // null
 */
export function shortcutOf(line: string): Shortcut | null {
  return shortcutsOf(line)[0] ?? null;
}
