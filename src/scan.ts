/**
 * @file Line scanner behind `shortcutOf`. It knows no language: it masks
 * quoted text, finds what can open a comment and reads from there.
 */

/** The kinds of shortcut a line can take. */
export type Shortcut = "todo" | "disabled-rule" | "skipped-test";

const QUOTED = /(?<![&<])(["'`])(?:\\.|(?!\1)[^\\])*\1/g;

const OPENER = /\/\*|<!--|(?<![:/])\/\/|(?<!\S)#|(?<!\S)--(?=\s|$)|^\s*\*(?=\s|\/|$)/g;

const CLOSED_COMMENT = /^\s*(?=\*).*?\*\/|\/\*.*?\*\/|<!--.*?-->/g;

const LEAD = /^[\s/*#!-]*/;

const MARKER_FIRST = /^(?:TODO|FIXME|HACK|XXX)(?![\w-]|\.\w)/;

const MARKER_TAGGED = /(?<![\w-])(?:TODO|FIXME|HACK|XXX)[:(]/;

const CONCESSION = /CONCESSION\([\w.-]+\)/;

const TODO_ISSUE = /\(#\d+\)/;

const ISSUE = /#\d+/;

const DIRECTIVE =
  /^(?:(?:oxlint|eslint)-disable(?:-next-line|-line)?|@ts-expect-error|@ts-ignore|noqa|nolint|rubocop:disable)(?!(?!-->)[\w-]|\*(?!\/))/;

const DASH_REASON = /\s--\s+(?!\*\/|-->)\S/;

const COLON_REASON = /^\s*:\s*(?!\*\/)\S/;

const SLASH_REASON = /\s\/\/\s*\S/;

const SKIPPED =
  /(?<![\w$])(?:test|it|describe|suite|context|bench|t)\.(?:(?:skip|todo)\(|skip\.each\s*[(`]|skipIf\()|(?<![\w$.])x(?:it|test|describe)\(/;

/** A raw line split at its comment openers. */
interface Scanned {
  /** What runs: quoted text masked, closed block comments blanked. */
  code: string;
  /** The line from the first opener on, or empty. */
  comment: string;
  /** The text after each opener, without leading punctuation. */
  bodies: string[];
}

/**
 * Splits a line at what can open a comment outside quotes.
 * @param line - Raw source line.
 * @returns The code part, the comment part and each comment body.
 * @example
 * scan('f("//"); // TODO').bodies; // ["TODO"]
 */
function scan(line: string): Scanned {
  const masked = line.replaceAll(
    QUOTED,
    (text, quote: string) => quote + "_".repeat(text.length - 2) + quote,
  );

  const openers = [...masked.matchAll(OPENER)];
  const start = openers[0]?.index ?? line.length;
  const blanked = masked.replaceAll(CLOSED_COMMENT, (text) => " ".repeat(text.length));
  const end = blanked.search(OPENER);

  return {
    code: end < 0 ? blanked : blanked.slice(0, end),
    comment: line.slice(start),
    bodies: openers.map((opener) =>
      line.slice(opener.index + opener[0].length).replace(LEAD, ""),
    ),
  };
}

/**
 * Tells whether a comment holds a TODO-like marker with no issue.
 * @param scanned - The scanned line.
 * @returns `true` if the marker is unexplained.
 */
function takesTodo(scanned: Scanned): boolean {
  const { comment, bodies } = scanned;
  const marked =
    MARKER_TAGGED.test(comment) || bodies.some((body) => MARKER_FIRST.test(body));

  return marked && !TODO_ISSUE.test(comment) && !CONCESSION.test(comment);
}

/**
 * Tells whether a comment starts with a suppression that gives no reason.
 * @param scanned - The scanned line.
 * @returns `true` if a rule is turned off without saying why.
 */
function takesDisabledRule(scanned: Scanned): boolean {
  return scanned.bodies.some((body) => {
    const directive = DIRECTIVE.exec(body)?.[0];

    if (!directive) return false;
    const rest = body.slice(directive.length);

    return !(
      DASH_REASON.test(rest) ||
      ISSUE.test(rest) ||
      CONCESSION.test(rest) ||
      (directive.startsWith("@ts-") && COLON_REASON.test(rest)) ||
      (directive === "nolint" && SLASH_REASON.test(rest))
    );
  });
}

/**
 * Tells whether the code of a line skips a test without pointing to an issue.
 * @param scanned - The scanned line.
 * @param line - Raw source line, where the explanation may be anywhere.
 * @returns `true` if the skip is unexplained.
 */
function takesSkippedTest(scanned: Scanned, line: string): boolean {
  return SKIPPED.test(scanned.code) && !ISSUE.test(line) && !CONCESSION.test(line);
}

/**
 * Every shortcut a line takes without saying why.
 * @param line - Raw source line in any language.
 * @returns The shortcuts, empty if there are none.
 * @example
 * shortcutsOf("it.skip('a'); // TODO"); // ["todo", "skipped-test"]
 */
export function shortcutsOf(line: string): Shortcut[] {
  const scanned = scan(line);
  const found: Shortcut[] = [];

  if (takesTodo(scanned)) found.push("todo");
  if (takesDisabledRule(scanned)) found.push("disabled-rule");
  if (takesSkippedTest(scanned, line)) found.push("skipped-test");

  return found;
}
