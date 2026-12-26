# @ramon-sg/eslint-plugin

Lint rules against unexplained shortcuts (a `TODO` with no issue, a rule turned off or a test
skipped without saying why), for ESLint 9 or 10 and Oxlint. It also ships ready-to-extend Oxlint
configs with a strict set of general rules.

Needs Node `^22.22.2 || >=24.15.0` (yarn 1 or `engine-strict` refuse to install on others).
Tested with ESLint 9 and 10, and Oxlint 1.90.0 and 1.96.0.

## Installation

```bash
npm i -D @ramon-sg/eslint-plugin oxlint     # or eslint instead of oxlint
```

ESLint and the plugins the Oxlint configs load (sonarjs, `@stylistic`, jsdoc) come with the
package.

## Oxlint

Extend the configs by path in `.oxlintrc.json`:

```json
{
  "extends": ["./node_modules/@ramon-sg/eslint-plugin/oxlint/base.json"],
  "settings": { "jsdoc": { "mode": "typescript" } },
  "ignorePatterns": ["dist"]
}
```

`oxlint/react.json` and `oxlint/vitest.json` go on top of `base.json`, in the same `extends`
list. Add `vitest.json` only where tests run on Vitest: it turns on Oxlint's vitest plugin, whose
rules would judge the tests of other runners too.

- **Plugins.** If the repo already lists sonarjs, `@stylistic` or jsdoc in its own `jsPlugins`,
  delete those lines: Oxlint fails with `Plugin name 'sonarjs' is already registered`.
- **Not inherited:** `settings` and `ignorePatterns`. Write them in the repo's file.
- **Type-aware rules** are skipped without a word unless the repo's file asks for them, and
  that needs `oxlint-tsgolint` installed:

  ```json
  {
    "extends": ["./node_modules/@ramon-sg/eslint-plugin/oxlint/base.json"],
    "options": { "typeAware": true, "typeCheck": true }
  }
  ```

- **The repo's own `rules` win** over the inherited ones.
- Two rules are looser than usual: `no-inline-comments` lets a trailing comment with `#123`,
  `ABC-123` or `CONCESSION(` through, and `vitest/no-disabled-tests` is off, because
  `skipped-test-needs-issue` takes its place.
- **`@ts-ignore` is rejected even with a reason**, by `typescript/ban-ts-comment` in
  `base.json`: write `// @ts-expect-error <why>`.

To load only this plugin's rules, without the configs:

```json
{
  "jsPlugins": ["@ramon-sg/eslint-plugin"],
  "rules": { "ramon-sg/todo-needs-issue": "error" }
}
```

### Tests, scripts and config files

The configs relax nothing by file. Copy what you need into the repo's file:

```json
{
  "extends": ["./node_modules/@ramon-sg/eslint-plugin/oxlint/base.json"],
  "overrides": [
    {
      "files": ["**/*.{test,spec}.{js,mjs,ts,tsx}", "**/test/**", "**/__tests__/**"],
      "rules": {
        "eslint/no-magic-numbers": "off",
        "eslint/no-await-in-loop": "off",
        "eslint/max-lines-per-function": "off",
        "sonarjs/no-duplicate-string": "off",
        "jsdoc-js/require-jsdoc": "off"
      }
    },
    {
      "files": ["scripts/**"],
      "rules": {
        "eslint/no-console": "off",
        "eslint/no-await-in-loop": "off",
        "eslint/no-magic-numbers": "off"
      }
    },
    {
      "files": ["**/*.config.*"],
      "rules": { "import/no-default-export": "off" }
    }
  ]
}
```

## ESLint

In `eslint.config.js`:

```js
import ramonSg from "@ramon-sg/eslint-plugin";

export default [ramonSg.configs.recommended];
```

`recommended` turns on the four rules marked below, under the `@ramon-sg/` prefix (in Oxlint
the prefix is `ramon-sg/`). It sets no parser: for TypeScript, add it next to
`typescript-eslint`.

## Rules

Where a rule asks for an issue, `#123` counts, and so does the id of another tracker
(`ABC-123`: capitals, a dash and a number; `UTF-8` slips through as one). In a `TODO`'s
parentheses it can sit next to other words: `TODO(ana, #12)`, `TODO(org/repo#12)`.

| Rule | Reports | `recommended` and `base.json` |
|---|---|---|
| `todo-needs-issue` | A `TODO`, `FIXME`, `HACK` or `XXX` comment without `(#123)`, `(ABC-123)` or `CONCESSION(<slug>)`. The word counts if it opens the comment or is followed by `:` or `(`. | yes |
| `disable-needs-reason` | `eslint-disable`, `oxlint-disable`, `@ts-ignore`, `@ts-expect-error`, `noqa`, `nolint` or `rubocop:disable` in a comment without a reason: ` -- <why>`, an issue or `CONCESSION(<slug>)`. `@ts-` also takes `: <why>` or plain words (three letters or more), `noqa` and `rubocop:disable` a second `# <why>` (three letters or more), and `nolint` `// <why>`. | yes |
| `skipped-test-needs-issue` | `.skip`, `.todo`, `.skip.each` or `.skipIf` on `it`, `test`, `describe`, `suite`, `context`, `bench` or `t`, and `xit`, `xtest`, `xdescribe`, without an issue or `CONCESSION(<slug>)` on the line. A conditional `.skip(condition, "why")` passes; a title written as a string as first argument does not. `.skip(2)` and `it.skip(n)` are iterators, not tests, and pass. | yes |
| `stub-header` | A `*.stub.<ext>` file (not its `*.stub.test.ts`) without `STUB(<a>, <b>)` in its first 10 lines. | yes |
| `comment-language` | A comment clearly written in the other language (Spanish or English). | no |
| `no-body-comments` | A comment inside a function body without an allowed prefix. JSDoc blocks and tool directives pass. | no |
| `no-hardcoded-jsx-text` | Text written by hand in JSX, also in visible attributes. Only letters count, and entities such as `&nbsp;` don't. | no |

About `disable-needs-reason`: a file-wide disable of every rule that does give its reason
(`/* eslint-disable -- generated */`) also hides from this rule the unexplained ones below it.
And in ESLint you can't silence the rule for one line: give the directive its reason.

## Options

| Rule | Option | Default |
|---|---|---|
| `comment-language` | `language`: `"es"` or `"en"`. Required. | none |
| `comment-language` | `minWords`: shorter comments are not judged. | `4` |
| `no-body-comments` | `allow`: regular expressions a comment may start with. Replaces the default list. | `POR QUÉ:`, `OJO:`, `NOTA:`, `WHY:`, `NOTE:`, `TODO(#123)`, `TODO(ABC-123)`, `CONCESSION(…)`, `STUB(…)` |
| `no-hardcoded-jsx-text` | `attributes`: JSX attributes whose text is visible. | `placeholder`, `title`, `alt`, `aria-label`, `label` |

```json
{
  "jsPlugins": ["@ramon-sg/eslint-plugin"],
  "rules": {
    "ramon-sg/comment-language": ["error", { "language": "en" }],
    "ramon-sg/no-body-comments": ["error", { "allow": ["^\\s*WHY:", "^\\s*HACK\\(#\\d+\\)"] }],
    "ramon-sg/no-hardcoded-jsx-text": ["error", { "attributes": ["title", "alt"] }]
  }
}
```

## What stays out

Biome, Ruff, golangci-lint and RuboCop can't load these rules. For a tool that reads those
files, `shortcutOf` finds the same shortcuts in a line of any language:

```js
import { shortcutOf } from "@ramon-sg/eslint-plugin/shortcuts";

shortcutOf("x = 1  # noqa"); // "disabled-rule"
shortcutOf("# TODO(#12): paginate"); // null
```

It answers `"todo"`, `"disabled-rule"`, `"skipped-test"` or `null`. `issue-flow topics check`,
coming later, uses it. What the caller has to do:

- **Join a conditional skip** split over several lines: it reads one line at a time, and takes
  `test.skip(` alone as unexplained (the lint rule has no such limit).
- **Skip `*.md` files:** a heading such as `## TODO` reads as a comment.
- A line over 10,000 characters, such as a minified one, is not read: it answers `null`.

The configs also leave out rules that depend on one project's layout or taste (restricted
imports, `no-process-env`, `no-barrel-file`, `consistent-type-definitions`) and every per-file
override.

## Development

```bash
npm install && npm test && npm run lint
```

A new version is published with a `v*` tag (GitHub Actions, npm Trusted Publisher). A version
that is already on npm is not published again.
