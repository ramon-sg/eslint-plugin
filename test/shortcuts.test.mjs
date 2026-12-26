/** @file Tests for `shortcutOf`, against the built `dist`. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { shortcutOf } from "../dist/shortcuts.js";

/**
 * Registers one test per expected result.
 * @param {string} name - What the lines have in common.
 * @param {string | null} expected - What `shortcutOf` must answer for each.
 * @param {string[]} lines - Raw source lines.
 */
const all = (name, expected, lines) => {
  test(name, () => {
    for (const line of lines) assert.equal(shortcutOf(line), expected, line);
  });
};

all("todo: first word of a comment, in any language", "todo", [
  "// TODO fix this",
  "  # FIXME later",
  "/* HACK */",
  " * XXX remove",
  "-- TODO drop the column",
  "<!-- TODO -->",
  "/** TODO */",
  "const a = 1; // TODO",
  "{/* TODO */}",
  "color: #fff; /* TODO */",
  "fn f<'a>(x: &'a str) {} // TODO",
]);

all("todo: followed by a colon or a parenthesis", "todo", [
  "// pending, TODO: fix",
  "# see TODO(ana) below",
  "// TODO: fix #12",
]);

all("todo: explained, a word, or outside a comment", null, [
  "// TODO(#12): fix",
  "# FIXME broken (#3)",
  "// HACK CONCESSION(slow-ci)",
  "// la lista de TODOs",
  "// TODOs: 3",
  "// revisar TODO el flujo",
  "const TODO = 1;",
  'const s = "// TODO: x";',
  "const u = 'http://example.com/TODO';",
  "url: http://example.com/#TODO",
  "const re = /TODO:/;",
  "i--; TODO();",
  "this.#TODO()",
]);

all("disabled rule without a reason", "disabled-rule", [
  "// eslint-disable-next-line no-console",
  "/* eslint-disable */",
  "x(); // oxlint-disable-line",
  "// oxlint-disable-next-line no-console --",
  "/* eslint-disable -- */",
  "// @ts-expect-error",
  "// @ts-ignore",
  "// @ts-expect-error:",
  "import os  # noqa",
  "x = 1  # noqa: E501",
  "x = 1  # type: ignore  # noqa",
  "f() //nolint",
  "f() //nolint:errcheck",
  "# rubocop:disable Metrics/AbcSize",
  "<!-- eslint-disable -->",
]);

all("disabled rule with a reason, or nothing disabled", null, [
  "// eslint-disable-next-line no-console -- the only output",
  "/* eslint-disable -- generated file */",
  "// @ts-expect-error: the types are wrong",
  "// @ts-ignore -- no types published",
  "x = 1  # noqa: E501 -- long url",
  "f() //nolint:errcheck // best effort",
  "# rubocop:disable Metrics/AbcSize -- a table",
  "# rubocop:disable Metrics/AbcSize (#4)",
  "x = 1  # noqa #7",
  "// eslint-disable-next-line x CONCESSION(legacy-api)",
  "/* eslint-enable */",
  "// oxlint-enable no-console",
  "# rubocop:enable Metrics/AbcSize",
  'const s = "// eslint-disable";',
  "// never use eslint-disable here",
  "// the eslint-disable* comments",
  "const noqa = 1;",
]);

all("skipped test without an issue", "skipped-test", [
  'it.skip("adds", () => {});',
  "  test.todo('adds');",
  "describe.skip(`suite`, fn);",
  "suite.skip('s', fn); context.skip('c', fn);",
  "bench.skip('b', fn);",
  "t.skip();",
  "test.describe.skip('s', fn);",
  "xit('adds', fn);",
  "xtest('adds', fn);",
  "  xdescribe('suite', fn);",
]);

all("skipped test explained, or not a test", null, [
  'it.skip("adds #12", () => {});',
  "it.skip('adds', fn); // #12",
  "it.skip('adds', fn); // CONCESSION(flaky-ci)",
  "list.skip(2);",
  "query.todo(1);",
  "commit.skip(1); exit(0);",
  "// it.skip('adds', fn);",
  ' * it.skip("x")',
  'const s = "it.skip(";',
]);

all("disabled rule closed with no space", "disabled-rule", [
  "/*eslint-disable*/",
  "/* eslint-disable*/",
  "/* oxlint-disable*/",
  "/* @ts-ignore*/",
  "<!--eslint-disable-->",
]);

all("skipped test after a closed block comment", "skipped-test", [
  "/* istanbul ignore next */ it.skip('a', fn);",
  "/** @type {x} */ test.skip('a')",
  "<!-- a --> it.skip('a')",
  " */ it.skip('a')",
  " * ends here */ xit('a')",
]);

all("skipped test inside a comment, around block comments", null, [
  "/* it.skip('a') */",
  "// /* a */ it.skip('a')",
  "/* a */ // it.skip('a')",
  " * see /* a */",
]);

all("chained skip", "skipped-test", [
  "it.skip.each([1, 2])('adds %s', fn);",
  "it.skip.each`",
  "test.skipIf(isCI)('adds', fn);",
  "describe.skip.each(table)('s', fn);",
]);

all("chained skip that is explained or not a test", null, [
  "list.skip(2);",
  "list.skipIf(x);",
  "it.skip.each([1])('adds #12', fn);",
  "const s = it.skip;",
]);

all("todo: a filename is not a pending item", null, [
  "// TODO.md has the list",
  "git diff -- TODO.md",
]);

all("todo: followed by a period", "todo", ["// TODO. later", "// TODO."]);

all("disabled rule: @ts- directives take a reason after a space", null, [
  "// @ts-expect-error the recipe has one egg too many",
  "// @ts-ignore no types published",
  "/* @ts-expect-error wrong upstream types */",
  "{/* @ts-ignore old lib */}",
  "// @ts-expect-error bad",
]);

all("disabled rule: punctuation, code or two letters are no reason", "disabled-rule", [
  "// @ts-expect-error ---",
  "// @ts-expect-error ok",
  "// @ts-ignore 123 ...",
  "/* @ts-ignore */",
  "/* @ts-ignore */ call(value);",
  "// eslint-disable-next-line no-console only output",
  "x = 1  # noqa E501 long url",
  "# rubocop:disable Metrics/AbcSize a table",
  "f() //nolint errcheck",
]);

all("skipped test: conditional, with a reason", null, [
  'test.skip(!printer.color, "needs a color printer");',
  'test.skip(({ browserName }) => browserName === "webkit", "not in webkit");',
  'test.skip(process.env.GPU !== "yes", `needs ${name}`);',
  'test.describe.skip(isCI, "needs a GPU");',
  'it.skip(isCI, "no network", );',
  'test.skip(isCI /* slow */, "no network"); // flaky',
]);

all("skipped test: not a condition with a reason", "skipped-test", [
  'it.skip("title", fn);',
  "test.skip();",
  "test.skip(condition);",
  "test.skip(name, fn);",
  'test.skip(condition, "");',
  'test.skip("title", "not a reason");',
  "test.skip(`title ${a}`, 'x');",
  'test.skip(isCI, "a" + b);',
  "test.skip(",
  'test.todo(condition, "reason");',
  'test.skip(isCI, "reason"); it.skip("title", fn);',
  'it.skip("title", () => run(a, "b"));',
]);

all("an issue of another tracker explains as #n does", null, [
  "// TODO(ABC-123): wait for the API",
  "// TODO: later (ABC-123)",
  "# FIXME(AB2-7)",
  'it.skip("adds ABC-1", fn);',
  "it.skip('adds', fn); // ABC-123",
  "// eslint-disable-next-line no-console ABC-123",
  "x = 1  # noqa ABC-123",
]);

all("not an issue id", "todo", [
  "// TODO(abc-123): fix",
  "// TODO(A-1): fix",
  "// TODO: fix ABC-123",
]);

all("skip with a count or an iterator is not a test", null, [
  "it.skip(1)",
  "values.let { it.skip(2) }",
  "t.skip(5);",
  "context.skip(1)",
  "test.skip(1_000);",
  "values.skip(2.5);  t.skip(1.5)",
  "let rest = values.map(|it| it.skip(2usize));",
  "it.skip(n)",
  "values.let { it.skip(offset) }",
  "it.skip( n, )",
]);

all("skip with anything else still reports", "skipped-test", [
  "test.skip(condition)",
  "test.skip()",
  "t.skip(reason);",
  "it.skip(true);",
  'it.skip("title", fn)',
  "it.skip(n, fn)",
  "it.skip(page.size)",
  "test.todo(1);",
  "list.skip(1); it.skip('a', fn);",
]);

all("noqa and rubocop:disable take a reason after a second #", null, [
  "x = 1  # noqa: E501  # long url",
  "x = 1  # noqa  # generated table",
  "# rubocop:disable Metrics/AbcSize # reason",
  "def f # rubocop:disable Metrics/AbcSize # a table of cases",
]);

all("a second # with no words is no reason", "disabled-rule", [
  "x = 1  # noqa: E501  #",
  "x = 1  # noqa: E501  # ok",
  "# rubocop:disable Metrics/AbcSize # --- 12",
  "// eslint-disable-next-line no-console # boot output",
]);

all("an issue anywhere inside the parentheses of a TODO", null, [
  "// TODO(#12, #13): paginate",
  "// TODO(ana, #12): paginate",
  "// TODO(org/repo#12): paginate",
  "// TODO(ana, ABC-123): paginate",
  "# FIXME (blocked by ABC-123)",
]);

all("parentheses with no issue", "todo", [
  "// TODO(ana): paginate",
  "// TODO(ana, abc-123): paginate",
  "// TODO(ana) then #12",
]);

test("a line over 10,000 characters is not read", () => {
  const todo = "// TODO ";

  assert.equal(shortcutOf(todo.padEnd(10_000, "a")), "todo");
  assert.equal(shortcutOf(todo.padEnd(10_001, "a")), null);
  assert.equal(shortcutOf(`"${"a".repeat(10_000_000)}" // TODO`), null);
});
