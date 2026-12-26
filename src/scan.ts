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

/** An issue: `#123`, or the id of another tracker such as `ABC-123`. */
const ISSUE_ID = String.raw`(?:#\d+|\b[A-Z][A-Z0-9]+-\d+\b)`;

/** Parentheses with an issue anywhere inside, as in `(ana, #12)`. */
export const ISSUE_IN_PARENTHESES = String.raw`\([^()]*${ISSUE_ID}[^()]*\)`;

const TODO_ISSUE = new RegExp(ISSUE_IN_PARENTHESES);

const ISSUE = new RegExp(ISSUE_ID);

const DIRECTIVE =
  /^(?:(?:oxlint|eslint)-disable(?:-next-line|-line)?|@ts-expect-error|@ts-ignore|noqa|nolint|rubocop:disable)(?!(?!-->)[\w-]|\*(?!\/))/;

const DASH_REASON = /\s--\s+(?!\*\/|-->)\S/;

const COLON_REASON = /^\s*:\s*(?!\*\/)\S/;

/** Three letters or more, as `ban-ts-comment` asks of a description. */
const PLAIN_REASON = /(?:\p{L}[^\p{L}]*){3}/u;

const SLASH_REASON = /\s\/\/\s*\S/;

/** A second `#` followed by three letters or more. */
const HASH_REASON = /#(?:[^\p{L}]*\p{L}){3}/u;

const HASH_DIRECTIVES = new Set(["noqa", "rubocop:disable"]);

const SKIPPED =
  /(?<![\w$])(?:test|it|describe|suite|context|bench|t)\.(?:(?:skip|todo)\(|skip\.each\s*[(`]|skipIf\()|(?<![\w$.])x(?:it|test|describe)\(/;

const SKIPPED_ALL = new RegExp(SKIPPED.source, "g");

const TITLE_START = /^["'`]/;

/** A number as Kotlin, Rust or JavaScript write it, such as `2` or `1_000usize`. */
const NUMBER_ARGUMENT = /^\d[\w.]*$/;

/** A lone name, not a literal such as `true`. */
const NAME_ARGUMENT = /^(?!(?:true|false|null|undefined)$)[A-Za-z_$][\w$]*$/;

/** A whole argument that is a non-empty string, once quoted text is masked. */
const MASKED_STRING = /^(["'`])_+\1$/;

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
 * Tells whether the text after a directive explains it. The other directives
 * take a rule list there, so plain words only count for `@ts-`.
 * @param directive - The suppression found.
 * @param rest - What follows it in the comment.
 * @returns `true` if a reason is given.
 */
function givesReason(directive: string, rest: string): boolean {
  if (DASH_REASON.test(rest) || ISSUE.test(rest) || CONCESSION.test(rest)) return true;
  if (directive === "nolint") return SLASH_REASON.test(rest);
  if (HASH_DIRECTIVES.has(directive)) return HASH_REASON.test(rest);
  if (!directive.startsWith("@ts-")) return false;

  return COLON_REASON.test(rest) || PLAIN_REASON.test(rest.split("*/")[0]);
}

/**
 * Tells whether a comment starts with a suppression that gives no reason.
 * @param scanned - The scanned line.
 * @returns `true` if a rule is turned off without saying why.
 */
function takesDisabledRule(scanned: Scanned): boolean {
  return scanned.bodies.some((body) => {
    const directive = DIRECTIVE.exec(body)?.[0] ?? "";

    return directive !== "" && !givesReason(directive, body.slice(directive.length));
  });
}

/**
 * The arguments of a call, split at its top-level commas.
 * @param rest - Masked code after the opening parenthesis.
 * @returns The arguments, or `null` if the call does not close on the line.
 */
function argumentsOf(rest: string): string[] | null {
  const args: string[] = [];
  let depth = 0;
  let from = 0;

  for (const { 0: mark, index } of rest.matchAll(/[([{}\]),]/g)) {
    if ("([{".includes(mark)) {
      depth += 1;
    } else if (depth > 0) {
      if (mark !== ",") depth -= 1;
    } else {
      args.push(rest.slice(from, index).trim());
      from = index + 1;
      if (mark !== ",") return args.filter(Boolean);
    }
  }

  return null;
}

/**
 * Tells whether a skip is `.skip(condition, "reason")`.
 * @param skip - The matched skip, such as `test.skip(`.
 * @param rest - Masked code after it.
 * @returns `true` if the first argument is no title and the last one a reason.
 */
function isConditionalSkip(skip: string, rest: string): boolean {
  if (!skip.endsWith(".skip(")) return false;
  const args = argumentsOf(rest);

  if (!args || args.length < 2) return false;

  return !TITLE_START.test(args[0]) && MASKED_STRING.test(args.at(-1) ?? "");
}

/**
 * Tells whether a skip drops elements of a sequence instead of a test, as
 * `.skip(2)` does. `it` is also the iterator of Kotlin and Rust, so there a
 * name counts too.
 * @param skip - The matched skip, such as `it.skip(`.
 * @param rest - Masked code after it.
 * @returns `true` if the only argument is a count.
 */
function isCount(skip: string, rest: string): boolean {
  if (!skip.endsWith(".skip(")) return false;
  const args = argumentsOf(rest);

  if (args?.length !== 1) return false;

  return NUMBER_ARGUMENT.test(args[0]) || (skip === "it.skip(" && NAME_ARGUMENT.test(args[0]));
}

/**
 * Tells whether the code of a line skips a test and says neither why nor when.
 * @param scanned - The scanned line.
 * @param line - Raw source line, where the explanation may be anywhere.
 * @returns `true` if the skip is unexplained.
 */
function takesSkippedTest(scanned: Scanned, line: string): boolean {
  const { code } = scanned;
  const bare = [...code.matchAll(SKIPPED_ALL)].some((match) => {
    const rest = code.slice(match.index + match[0].length);

    return !isCount(match[0], rest) && !isConditionalSkip(match[0], rest);
  });

  return bare && !ISSUE.test(line) && !CONCESSION.test(line);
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
