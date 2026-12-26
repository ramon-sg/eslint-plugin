/** @file Tests for the rules and the plugin object, against the built `dist`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, test } from "node:test";
import { ESLint, Linter, RuleTester } from "eslint";
import plugin from "../dist/index.js";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

/**
 * Runs one rule of the plugin through ESLint's `RuleTester`.
 * @param {string} name - Rule name without prefix.
 * @param {Parameters<RuleTester["run"]>[2]} cases - Valid and invalid cases.
 */
const run = (name, cases) => {
  tester.run(name, plugin.rules[name], cases);
};

/**
 * Expected errors for one message.
 * @param {string} messageId - Message id of the rule.
 * @param {...number} lines - Line of each expected report.
 * @returns {Array<{ messageId: string, line: number }>} The expectations.
 */
const at = (messageId, ...lines) => lines.map((line) => ({ messageId, line }));

run("todo-needs-issue", {
  valid: [
    "// TODO(#12): paginate",
    "// TODO(ABC-123): paginate",
    "// TODO(ana, #12): paginate",
    "/* TODO(org/repo#12) */",
    "// la lista de TODOs vive en otra parte\nconst a = 1;",
    'const s = "// TODO: not a comment";',
    "const s = `\n// TODO: inside a template\n`;",
    "/*\n * HACK CONCESSION(slow-ci)\n */",
  ],
  invalid: [
    { code: "// TODO paginate", errors: at("unexplained", 1) },
    { code: "const a = 1; // FIXME: rounding", errors: at("unexplained", 1) },
    { code: "/*\nTODO: paginate\n*/", errors: at("unexplained", 2) },
    { code: "/**\n * Sum.\n * XXX overflow\n */", errors: at("unexplained", 3) },
    {
      code: "// TODO x eslint-disable\nconst a = 1;",
      errors: at("unexplained", 1),
    },
  ],
});

run("disable-needs-reason", {
  valid: [
    "// eslint-disable-next-line no-console -- the only output\nf();",
    "// @ts-expect-error: wrong upstream types\nf();",
    "/* eslint-disable no-console\n -- generated file */",
    "const s = '// @ts-ignore';",
    "// @ts-expect-error the recipe lacks an egg\nf();",
    "// @ts-ignore no types published\nf();",
    "// oxlint-disable-next-line no-console ABC-123\nf();",
  ],
  invalid: [
    {
      code: "// oxlint-disable-next-line no-console\nf();",
      errors: at("unexplained", 1),
    },
    { code: "f();\n// @ts-expect-error\nf();", errors: at("unexplained", 2) },
    { code: "/*\n * @ts-ignore\n */\nf();", errors: at("unexplained", 1) },
    { code: "// TODO: eslint\n// @ts-ignore", errors: at("unexplained", 2) },
    { code: "// @ts-expect-error --\nf();", errors: at("unexplained", 1) },
    { code: "/* @ts-ignore */ call();", errors: at("unexplained", 1) },
    {
      code: "// oxlint-disable-next-line no-console boot output\nf();",
      errors: at("unexplained", 1),
    },
  ],
});

run("skipped-test-needs-issue", {
  valid: [
    "it.skip('adds #12', fn);",
    "list.skip(2);",
    "// it.skip('adds', fn);",
    "const s = `\nit.skip('x')\n`;",
    "list.skipIf(x)(fn);",
    "it.skip.each([1])('adds #12', fn);",
    "it.skip('adds ABC-123', fn);",
    "test.skip(!ok, 'needs a color printer');",
    "test.skip(({ browserName }) => browserName === 'webkit', 'not in webkit');",
    "test.skip(\n  process.env.GPU !== 'yes',\n  'needs a GPU',\n);",
    "test.describe.skip(isCI, `needs ${name}`);",
    "it.skip(1);",
    "values.let(() => it.skip(2));",
    "t.skip(5);",
    "context.skip(1);",
    "it.skip(n);",
    "it.skip(\n  n,\n);",
    "test.skip(\n  2,\n);",
  ],
  invalid: [
    { code: "it.skip('adds', fn);", errors: at("unexplained", 1) },
    {
      code: "describe('s', () => {\n  xit('adds', fn);\n});",
      errors: at("unexplained", 2),
    },
    { code: "it.todo('a'); it.todo('b');", errors: at("unexplained", 1) },
    { code: "it.skip.each([1])('a', fn);", errors: at("unexplained", 1) },
    { code: "it.skip.each`\n  a\n  ${1}\n`('a', fn);", errors: at("unexplained", 1) },
    { code: "test.skip();", errors: at("unexplained", 1) },
    { code: "test.skip(condition);", errors: at("unexplained", 1) },
    { code: "test.skip(name, fn);", errors: at("unexplained", 1) },
    { code: "test.skip(\n  condition,\n);", errors: at("unexplained", 1) },
    { code: "it.skip(true);", errors: at("unexplained", 1) },
    { code: "test.skip(condition, '');", errors: at("unexplained", 1) },
    { code: "it.skip(\n  'title',\n  fn,\n);", errors: at("unexplained", 1) },
    { code: "test.todo(condition, 'reason');", errors: at("unexplained", 1) },
    {
      code: "test.skip(isCI, 'reason'); it.skip('title', fn);",
      errors: at("unexplained", 1),
    },
    { code: "test.skipIf(ci)('a', fn);", errors: at("unexplained", 1) },
    { code: "describe.skip.each(t)('s', fn);", errors: at("unexplained", 1) },
    { code: "/* istanbul ignore next */ it.skip('a', fn);", errors: at("unexplained", 1) },
  ],
});

run("stub-header", {
  valid: [
    { code: "// STUB(payments, gateway)\nexport {};", filename: "a.stub.js" },
    { code: "export {};", filename: "stub.js" },
    { code: "export {};", filename: "a.stub/b.js" },
    { code: "export {};", filename: "mailer.stub.integration.test.ts" },
    { code: "export {};", filename: "x.stub.test.ts" },
  ],
  invalid: [
    { code: "export {};", filename: "a.stub.js", errors: at("missing", 1) },
    {
      code: `${"\n".repeat(10)}// STUB(payments, gateway)`,
      filename: "src/a.stub.ts",
      errors: at("missing", 1),
    },
    {
      code: "// STUB(payments)\nexport {};",
      filename: "a.stub.js",
      errors: at("missing", 1),
    },
  ],
});

const ES = [{ language: "es" }];
const EN = [{ language: "en" }];
const ENGLISH = "// Returns the path of the cache for this user\n";
const SPANISH = "// Devuelve la ruta del archivo de este usuario\n";

run("comment-language", {
  valid: [
    { code: SPANISH, options: ES },
    { code: ENGLISH, options: EN },
    { code: "// El parser SÍ acepta comas al final", options: ES },
    { code: "// El parser no lee el header: lo hace otro worker", options: ES },
    { code: "// Usa `if the file is not there` como guarda", options: ES },
    { code: "// Parses José Pérez records quickly", options: EN },
    { code: "// no retry, no cache, no logging", options: EN },
    { code: "// Reads the `la de los` literal from disk", options: EN },
    { code: "// not this one", options: ES },
    { code: ENGLISH, options: [{ language: "es", minWords: 20 }] },
    {
      code: "// eslint-disable-next-line no-console -- it has to show up in the log of this run",
      options: ES,
    },
  ],
  invalid: [
    { code: ENGLISH, options: ES, errors: at("wrongLanguage", 1) },
    { code: SPANISH, options: EN, errors: at("wrongLanguage", 1) },
    {
      code: "/** Lee el nombre del archivo de la ruta. */",
      options: EN,
      errors: at("wrongLanguage", 1),
    },
    {
      code: "// Returns the path\n// when it is in the cache",
      options: ES,
      errors: at("wrongLanguage", 1),
    },
  ],
});

/**
 * Wraps lines in a function body, which starts on line 2.
 * @param {string} body - Lines of the body.
 * @returns {string} The source.
 */
const inFunction = (body) => `const f = () => {\n${body}\n  return 1;\n};`;

run("no-body-comments", {
  valid: [
    "/** Sum. */\nfunction f() {}\n// outside any body",
    inFunction(
      "// POR QUÉ: a\nf();\n// OJO: b\nf();\n// NOTA: c\nf();\n// WHY: d\nf();\n// NOTE: e",
    ),
    inFunction(
      "// TODO(#3) x\nf();\n// CONCESSION(slow-ci) x\nf();\n// STUB(a, b)",
    ),
    inFunction("// TODO(ABC-123) x"),
    inFunction("// TODO(#12, #13) x"),
    inFunction("// TODO(ana, #12) x"),
    inFunction("// TODO(org/repo#12) x"),
    inFunction("// TODO(ana, ABC-123) x"),
    inFunction("// NOTE: first line\n// and second"),
    inFunction("/** @type {number} */\nconst a = 1;"),
    inFunction("// eslint-disable-next-line no-console -- boot\nf();"),
    { code: inFunction("// SAFETY: x"), options: [{ allow: ["^\\s*SAFETY:"] }] },
  ],
  invalid: [
    { code: inFunction("// loose"), errors: at("body", 2) },
    {
      code: "function f() {\n  const g = function () {\n    /* loose */\n  };\n}",
      errors: at("body", 3),
    },
    {
      code: inFunction("f(); // NOTE: kept\nf(); // loose"),
      errors: at("body", 3),
    },
    { code: inFunction("// TODO: no issue"), errors: at("body", 2) },
    { code: inFunction("// TODO(ana) x"), errors: at("body", 2) },
    {
      code: inFunction("// NOTE: x"),
      options: [{ allow: [] }],
      errors: at("body", 2),
    },
  ],
});

run("no-hardcoded-jsx-text", {
  valid: [
    "<p>{t('hello')}</p>;",
    "<p>#{1} - {2}</p>;",
    "<div className='flex gap' data-testid='x' />;",
    "<p>&nbsp;</p>;\n<p>&middot; &#160; &#xA0;</p>;\n<p>&copy; 2026</p>;",
    "<p>&eacute;</p>;",
    "<img alt='&nbsp;' title=\"&copy; 2026\" />;",
    "<p className={ok ? 'red' : 'blue'}>{ok ? t('a') : '-'}</p>;",
    { code: "<input placeholder='Type here' />;", options: [{ attributes: [] }] },
  ],
  invalid: [
    { code: "<p>Hello there</p>;", errors: at("hardcoded", 1) },
    { code: "<input placeholder='Type here' />;", errors: at("hardcoded", 1) },
    { code: "<p>&nbsp;Hello</p>;", errors: at("hardcoded", 1) },
    { code: "<img alt='&copy; Acme' />;", errors: at("hardcoded", 1) },
    { code: "<p>{'&nbsp;'}</p>;", errors: at("hardcoded", 1) },
    { code: "<p>AT&T</p>;", errors: at("hardcoded", 1) },
    {
      code: "<p>{'Hello'}</p>;\n<p>{`Item ${id}`}</p>;\n<p>{ok ? 'Maybe' : '-'}</p>;\n<p>{ok && 'shown'}</p>;\n<img alt={'Icon'} />;",
      errors: at("hardcoded", 1, 2, 3, 4, 5),
    },
    {
      code: "<Empty hint='Nothing here' />;",
      options: [{ attributes: ["hint"] }],
      errors: at("hardcoded", 1),
    },
  ],
});

/**
 * Lints a source with every rule of the plugin turned on.
 * @param {string} code - Source to lint.
 * @param {string} filename - Name of the linted file.
 * @returns {import("eslint").Linter.LintMessage[]} The messages.
 */
const lintAll = (code, filename = "a.js") =>
  new Linter().verify(
    code,
    {
      plugins: { "@ramon-sg": plugin },
      rules: Object.fromEntries(
        Object.keys(plugin.rules).map((name) => [
          `@ramon-sg/${name}`,
          name === "comment-language" ? ["error", { language: "es" }] : "error",
        ]),
      ),
    },
    { filename },
  );

test("no rule breaks on an empty file, no comments, or a shebang", () => {
  for (const code of [
    "",
    "const a = 1;",
    "#!/usr/bin/env node\n",
    "#!/usr/bin/env node with the flags of this script\nconst a = 1;",
  ]) {
    assert.deepEqual(lintAll(code), [], code);
  }
});

test("comment-language requires its language option", () => {
  const config = {
    plugins: { "@ramon-sg": plugin },
    rules: { "@ramon-sg/comment-language": "error" },
  };

  assert.throws(() => new Linter().verify("", config), /language/);
});

test("configs.recommended turns on the first four rules as errors", () => {
  const { recommended } = plugin.configs;

  assert.deepEqual(recommended.rules, {
    "@ramon-sg/todo-needs-issue": "error",
    "@ramon-sg/disable-needs-reason": "error",
    "@ramon-sg/skipped-test-needs-issue": "error",
    "@ramon-sg/stub-header": "error",
  });
  const messages = new Linter().verify("// TODO x", [recommended]);

  assert.deepEqual(
    messages.map((message) => message.ruleId),
    ["@ramon-sg/todo-needs-issue"],
  );
});

test("disable-needs-reason does not offer a plain reason for @ts-ignore", () => {
  const message = plugin.rules["disable-needs-reason"].meta.messages.unexplained;

  assert.match(message, /@ts-expect-error/);
  assert.doesNotMatch(message, /@ts-ignore/);
});

test("meta names the Oxlint prefix and the package version", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );

  assert.deepEqual(plugin.meta, { name: "ramon-sg", version: manifest.version });
});

describe("disable-needs-reason is not silenced by the directive it reports", () => {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [plugin.configs.recommended],
  });

  const cases = [
    ["/* eslint-disable */\nfoo();", 1],
    ["foo(); // eslint-disable-line", 1],
    ["/* eslint-disable*/", 1],
    ["a();\n  /* oxlint-disable */\n/* eslint-disable */", 2],
    ["a();\nfoo(); // eslint-disable-line", 2],
  ];

  for (const [code, line] of cases) {
    it(JSON.stringify(code), async () => {
      const [{ messages }] = await eslint.lintText(code, { filePath: "a.js" });
      const found = messages.find(
        (message) => message.ruleId === "@ramon-sg/disable-needs-reason",
      );

      assert.equal(found?.line, line);
    });
  }
});
