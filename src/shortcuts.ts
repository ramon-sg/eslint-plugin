/**
 * @file Public entry `@ramon-sg/eslint-plugin/shortcuts`: the shortcut patterns
 * for tools that read files ESLint does not, in any language.
 */
import { shortcutsOf, type Shortcut } from "./scan.js";

export type { Shortcut };

/** A longer line was generated, and scanning it is slow or overflows the stack. */
const MAX_LINE_LENGTH = 10_000;

/**
 * The shortcut a line takes without saying why, or null. Works on any language.
 * A line over 10,000 characters is not read: it answers `null`.
 * @param line - Raw source line.
 * @returns The first shortcut found, or `null`.
 * @example
 * shortcutOf("x = 1  # noqa"); // "disabled-rule"
 * shortcutOf("// TODO(#12): paginate"); // null
 */
export function shortcutOf(line: string): Shortcut | null {
  if (line.length > MAX_LINE_LENGTH) return null;

  return shortcutsOf(line)[0] ?? null;
}
