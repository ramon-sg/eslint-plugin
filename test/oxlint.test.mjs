/**
 * @file Tests for the Oxlint configurations: the package is packed, installed in
 * a temporary folder per Oxlint version and linted there. Needs the network.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import plugin from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const versions = ["1.90.0", "1.96.0"];
const legacy = "legacy peer deps";
const names = ["base", "react", "vitest"];
const exec = promisify(execFile);

const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const configPath = (name) =>
  `./node_modules/@ramon-sg/eslint-plugin/oxlint/${name}.json`;

const extending = (...configs) => ({ extends: configs.map(configPath) });

/**
 * A test file that is clean but for how its test is skipped.
 * @param {string} opening - Line that opens the skipped test.
 * @returns {string} The source.
 */
const skipped = (opening) => `/** @file A skipped test. */
import { expect, it } from "vitest";

${opening}
  expect(true).toBe(true);
});
`;

const files = {
  "shortcuts.ts": `export const size = (n: number) => (n > 1 ? (n > 2 ? "big" : "mid") : "one");
// TODO handle zero
export const keys = ["repeated literal", "repeated literal", "repeated literal"];
`,
  "plugins.ts": `export function twice(n: number) {
  const m = n * 2;
  return m;
}
`,
  "types.d.ts": `declare module "thing" {
  export function run(value: string): void;
}
`,
  "view.tsx": `export const List = () => [1].map(() => <li />);
export const Action = () => <button />;
`,
  "view.test.ts": `import { it } from "vitest";

it.only("runs alone", () => {});
`,
  "bare-skip.test.ts": skipped('it.skip("waits", () => {'),
  "skip-titled.test.ts": skipped('it.skip("waits for #12", () => {'),
  "skip-issue.test.ts": skipped('it.skip("waits", () => { // #12'),
  "skip-concession.test.ts": skipped(
    'it.skip("waits", () => { // CONCESSION(slow-ci)',
  ),
  "skip-conditional.test.ts": `/** @file A conditional skip. */
import { test } from "@playwright/test";

test.skip(
  process.env.GPU !== "yes",
  "needs a GPU",
);
`,
  "inline-tracker.ts": `/** @file A trailing comment with an issue. */
export const size = 1; // see ABC-123
`,
  "inline.ts": `/** @file Trailing comments. */
export const size = 1; // the size
`,
  "entities.tsx": `/** @file Entities and no words. */
export const Dot = () => (
  <p title="&nbsp;" aria-label="&middot;">
    &nbsp;&middot; &copy; 2026 &#160;&#xA0;
  </p>
);
`,
  "words.tsx": `/** @file Words next to an entity. */
export const Word = () => <p>&nbsp;Hello</p>;
export const Named = () => <img alt="&copy; Acme" />;
`,
  "ignored.ts": `/** @file A silenced type error. */
// @ts-ignore the recipe has one egg too many
export const eggs = 1;
`,
  "expected.ts": `/** @file An expected type error. */
// @ts-expect-error the recipe has one egg too many
export const eggs = 1;
`,
  "vite.config.ts": `/** @file Build settings. */
export default { base: "/recipes/" };
`,
  "eslint.config.js": `/** @file Lint settings. */
export default [];
`,
  "mock.test.ts": `/** @file A mock without a type parameter. */
import { expect, it, vi } from "vitest";

it("calls the mock", () => {
  const run = vi.fn();
  run();
  expect(run).toHaveBeenCalledOnce();
});
`,
};

describe("severities and layering", () => {
  const configs = Object.fromEntries(
    names.map((name) => [name, readJson(`oxlint/${name}.json`)]),
  );

  const rules = (name) => Object.keys(configs[name].rules);
  const isReact = (rule) => /^(react|react-hooks|react-perf|jsx-a11y)\//.test(rule);
  const isVitest = (rule) => /^(vitest|jest)\//.test(rule);

  it("base has the rules of configs.recommended, no more, no less", () => {
    const own = (all, prefix) =>
      Object.entries(all)
        .filter(([rule]) => rule.startsWith(prefix))
        .map(([rule, value]) => [rule.slice(prefix.length), value])
        .toSorted(([a], [b]) => a.localeCompare(b));

    assert.deepEqual(
      own(configs.base.rules, "ramon-sg/"),
      own(plugin.configs.recommended.rules, "@ramon-sg/"),
    );
  });

  it("puts each rule in the file of its prefix", () => {
    assert.deepEqual(rules("base").filter((r) => isReact(r) || isVitest(r)), []);
    assert.deepEqual(rules("react").filter((r) => !isReact(r)), []);
    assert.deepEqual(rules("vitest").filter((r) => !isVitest(r)), []);
  });

  it("never warns, and leaves out what `extends` does not carry", () => {
    for (const name of names) {
      for (const [rule, value] of Object.entries(configs[name].rules)) {
        const severity = Array.isArray(value) ? value[0] : value;
        assert.ok(["error", "off"].includes(severity), `${name}: ${rule}`);
      }

      for (const key of ["options", "settings", "ignorePatterns"]) {
        assert.equal(configs[name][key], undefined, `${name}: ${key}`);
      }
    }
  });

  it("asks for the Node versions its strictest dependency accepts", () => {
    const { engines } = readJson("package.json");
    const jsdoc = readJson("node_modules/eslint-plugin-jsdoc/package.json");
    assert.equal(engines.node, jsdoc.engines.node);
    const [, pinned] = /^nodejs (\S+)$/m.exec(
      readFileSync(join(root, ".tool-versions"), "utf8"),
    );

    const [major, minor] = pinned.split(".").map(Number);
    assert.ok(major > 24 || (major === 24 && minor >= 15), pinned);
  });

  it("pins the plugins it loads", () => {
    assert.deepEqual(readJson("package.json").dependencies, {
      "@stylistic/eslint-plugin": "5.10.0",
      "eslint-plugin-jsdoc": "65.4.2",
      eslint: "^9.0.0 || ^10.0.0",
      "eslint-plugin-sonarjs": "4.2.3",
    });
    assert.equal(readJson("package.json").peerDependencies, undefined);
  });
});

describe("installed package", () => {
  const temps = [];
  // Per version: `store` has the real install, `dir` is the consumer's folder,
  // where the package is only a symlink, as with pnpm or bun isolated.
  const installs = new Map();

  const temp = async () => {
    const dir = await mkdtemp(join(tmpdir(), "ramon-sg-oxlint-"));
    temps.push(dir);

    return dir;
  };

  before(
    async () => {
      const packed = await temp();
      const { stdout } = await exec(
        "npm",
        ["pack", "--json", "--pack-destination", packed],
        { cwd: root },
      );

      const tarball = join(packed, JSON.parse(stdout)[0].filename);
      // The extra install leaves peer dependencies out, as yarn does.
      /** @type {[string, string, string[]][]} */
      const cases = [
        ...versions.map((version) => [version, version, []]),
        [legacy, versions[0], ["--legacy-peer-deps"]],
      ];

      await Promise.all(
        cases.map(async ([key, version, flags]) => {
          const store = await temp();
          const dir = await temp();
          for (const folder of [store, dir]) {
            await writeFile(
              join(folder, "package.json"),
              '{"private":true,"type":"module"}',
            );
          }

          // Isolated layout: the dependencies sit next to the real folder of
          // the package, out of sight of the path the consumer extends.
          await exec(
            "npm",
            [
              "install",
              "--no-audit",
              "--no-fund",
              // Fails on any dependency that does not accept this Node.
              "--engine-strict",
              "--ignore-scripts",
              ...flags,
              `oxlint@${version}`,
              tarball,
            ],
            { cwd: store },
          );
          await mkdir(join(dir, "node_modules/@ramon-sg"), { recursive: true });
          await symlink(
            join(store, "node_modules/@ramon-sg/eslint-plugin"),
            join(dir, "node_modules/@ramon-sg/eslint-plugin"),
            "junction",
          );
          for (const [name, source] of Object.entries(files)) {
            await writeFile(join(dir, name), source);
          }

          installs.set(key, { store, dir });
        }),
      );
    },
    { timeout: 600_000 },
  );

  after(async () => {
    await Promise.all(
      temps.map((dir) => rm(dir, { recursive: true, force: true })),
    );
  });

  /**
   * Lints one of the files above with a config written for the call.
   * @param {string} version - Oxlint version.
   * @param {object} config - Content of the consumer's config file.
   * @param {string} file - File to lint.
   * @returns {Promise<string[]>} Sorted codes of the diagnostics, without repeats.
   */
  const lint = async (version, config, file) => {
    const { store, dir } = installs.get(version);
    const name = `config-${Math.random().toString(36).slice(2)}.json`;
    await writeFile(join(dir, name), JSON.stringify(config));
    const bin = join(store, "node_modules/oxlint/bin/oxlint");
    const { stdout } = await exec(
      process.execPath,
      [bin, "-c", name, "-f", "json", file],
      { cwd: dir },
    ).catch((error) => error);

    let output;
    try {
      output = JSON.parse(stdout);
    } catch {
      assert.fail(`oxlint ${version} printed no report:\n${stdout}`);
    }

    for (const { severity, code, message } of output.diagnostics) {
      assert.equal(severity, "error", `${code}: ${message}`);
    }

    return [...new Set(output.diagnostics.map(({ code }) => code))].toSorted((a, b) =>
      a.localeCompare(b),
    );
  };

  const includes = (codes, ...expected) => {
    for (const code of expected) {
      assert.ok(codes.includes(code), `${code} not in ${codes.join(", ")}`);
    }
  };

  test("loads when the installer leaves peer dependencies out", async () => {
    includes(
      await lint(legacy, extending("base"), "plugins.ts"),
      "@stylistic(padding-line-between-statements)",
      "jsdoc-js(require-jsdoc)",
    );
    includes(
      await lint(legacy, extending("base"), "shortcuts.ts"),
      "sonarjs(no-duplicate-string)",
      "ramon-sg(todo-needs-issue)",
    );
  });

  for (const version of versions) {
    test(`oxlint ${version}: a skipped test that says why is accepted`, async () => {
      const config = extending("base", "vitest");
      assert.deepEqual(await lint(version, config, "bare-skip.test.ts"), [
        "ramon-sg(skipped-test-needs-issue)",
      ]);
      for (const file of ["titled", "issue", "concession"]) {
        assert.deepEqual(
          await lint(version, config, `skip-${file}.test.ts`),
          [],
          file,
        );
      }
    });

    test(`oxlint ${version}: a JSX entity is not text, as under ESLint`, async () => {
      const config = {
        jsPlugins: ["@ramon-sg/eslint-plugin"],
        categories: { correctness: "off" },
        rules: { "ramon-sg/no-hardcoded-jsx-text": "error" },
      };

      assert.deepEqual(await lint(version, config, "entities.tsx"), []);
      assert.deepEqual(await lint(version, config, "words.tsx"), [
        "ramon-sg(no-hardcoded-jsx-text)",
      ]);
    });

    test(`oxlint ${version}: base rejects @ts-ignore even with a reason`, async () => {
      assert.deepEqual(await lint(version, extending("base"), "ignored.ts"), [
        "typescript(ban-ts-comment)",
      ]);
      assert.deepEqual(await lint(version, extending("base"), "expected.ts"), []);
    });

    test(`oxlint ${version}: the README overrides let config files export by default`, async () => {
      const readme = readFileSync(join(root, "README.md"), "utf8");
      const [snippet] = [...readme.matchAll(/```json\n([\s\S]*?)```/g)]
        .map(([, json]) => json)
        .filter((json) => json.includes('"overrides"'));

      for (const file of ["vite.config.ts", "eslint.config.js"]) {
        assert.deepEqual(await lint(version, extending("base"), file), [
          "import(no-default-export)",
        ]);
        assert.deepEqual(await lint(version, JSON.parse(snippet), file), [], file);
      }
    });

    test(`oxlint ${version}: an ordinary trailing comment is an error`, async () => {
      assert.deepEqual(await lint(version, extending("base"), "inline.ts"), [
        "eslint(no-inline-comments)",
      ]);
    });

    test(`oxlint ${version}: a conditional skip and a tracker id are accepted`, async () => {
      for (const file of ["skip-conditional.test.ts", "inline-tracker.ts"]) {
        assert.deepEqual(await lint(version, extending("base"), file), [], file);
      }
    });

    test(`oxlint ${version}: vitest leaves mocks without types alone`, async () => {
      const config = extending("base", "vitest");
      const code = "vitest(require-mock-type-parameters)";
      const codes = await lint(version, config, "mock.test.ts");
      assert.ok(!codes.includes(code), codes.join());
      // The file does trigger the rule once it is on.
      includes(
        await lint(
          version,
          {
            ...config,
            rules: { "vitest/require-mock-type-parameters": "error" },
          },
          "mock.test.ts",
        ),
        code,
      );
    });

    test(`oxlint ${version}: the consumer cannot see the dependencies`, () => {
      const { dir } = installs.get(version);
      for (const name of Object.keys(readJson("package.json").dependencies)) {
        assert.equal(existsSync(join(dir, "node_modules", name)), false, name);
      }
    });

    test(`oxlint ${version}: base reports, with every plugin loaded`, async () => {
      includes(
        await lint(version, extending("base"), "shortcuts.ts"),
        "eslint(no-nested-ternary)",
        "ramon-sg(todo-needs-issue)",
        "sonarjs(no-duplicate-string)",
      );
      includes(
        await lint(version, extending("base"), "plugins.ts"),
        "@stylistic(padding-line-between-statements)",
        "jsdoc-js(require-jsdoc)",
        "jsdoc-js(require-file-overview)",
      );
    });

    test(`oxlint ${version}: a rule of the consumer turns one off`, async () => {
      const codes = await lint(
        version,
        { ...extending("base"), rules: { "sonarjs/no-duplicate-string": "off" } },
        "shortcuts.ts",
      );

      assert.ok(!codes.includes("sonarjs(no-duplicate-string)"), codes.join());
      includes(codes, "eslint(no-nested-ternary)");
    });

    test(`oxlint ${version}: react adds its rules and keeps base`, async () => {
      const react = ["react(button-has-type)", "react(jsx-key)"];
      for (const config of [
        extending("base", "react"),
        extending("react", "base"),
        { plugins: ["typescript"], ...extending("base", "react") },
      ]) {
        includes(
          await lint(version, config, "view.tsx"),
          ...react,
          "jsdoc-js(require-jsdoc)",
        );
      }

      const alone = await lint(version, extending("base"), "view.tsx");
      assert.ok(!alone.includes(react[0]), alone.join());
    });

    test(`oxlint ${version}: vitest adds its rules`, async () => {
      includes(
        await lint(
          version,
          extending("base", "react", "vitest"),
          "view.test.ts",
        ),
        "vitest(no-focused-tests)",
      );
    });

    test(`oxlint ${version}: a declaration file does not crash the plugins`, async () => {
      includes(
        await lint(version, extending("base"), "types.d.ts"),
        "jsdoc-js(require-file-overview)",
      );
    });
  }
});
