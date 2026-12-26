/**
 * @file Tests for both ESLint majors: the package is packed and installed next to
 * each one in a temporary folder, where the rule tests run, the config loads and
 * the types compile. Needs the network.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("..", import.meta.url));
const name = "@ramon-sg/eslint-plugin";
const exec = promisify(execFile);

/** The exact version tested of each ESLint major. */
const eslintVersions = { 9: "9.39.5", 10: "10.17.0" };
const majors = Object.keys(eslintVersions);

const read = (path) => readFileSync(join(root, path), "utf8");

/** What a typed config file does with the plugin. */
const consumer = `import plugin from "${name}";
import { shortcutOf, type Shortcut } from "${name}/shortcuts";
import { defineConfig } from "eslint/config";

export const found: Shortcut | null = shortcutOf("x = 1");

export default defineConfig([plugin.configs.recommended, { plugins: { own: plugin } }]);
`;

const compilerOptions = {
  module: "NodeNext",
  target: "ES2022",
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: ["node"],
};

describe("installed next to ESLint", () => {
  const temps = [];
  const folders = new Map();

  const temp = async () => {
    const dir = await mkdtemp(join(tmpdir(), "ramon-sg-eslint-"));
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

      await Promise.all(
        majors.map(async (major) => {
          const dir = await temp();
          await writeFile(join(dir, "package.json"), '{"private":true,"type":"module"}');
          await exec(
            "npm",
            [
              "install",
              "--no-audit",
              "--no-fund",
              "--engine-strict",
              "--ignore-scripts",
              `eslint@${eslintVersions[major]}`,
              "typescript@5.9.3",
              "@types/node@24.19.5",
              tarball,
            ],
            { cwd: dir },
          );
          folders.set(major, dir);
        }),
      );
    },
    { timeout: 600_000 },
  );

  after(async () => {
    await Promise.all(temps.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  /**
   * Runs a Node script of a consumer's folder.
   * @param {string} dir - The folder.
   * @param {...string} args - Script and arguments.
   * @returns {Promise<string>} What it printed; fails with it if it exits with an error.
   */
  const node = async (dir, ...args) => {
    // Inside `node --test` a child would report to this run instead of its own.
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const { stdout } = await exec(process.execPath, args, { cwd: dir, env }).catch(
      (error) => assert.fail(`${error.stdout}${error.stderr}`),
    );

    return stdout;
  };

  for (const major of majors) {
    test(`eslint ${major}: the plugin shares the consumer's copy`, () => {
      const dir = folders.get(major);
      const { version } = JSON.parse(
        readFileSync(join(dir, "node_modules/eslint/package.json"), "utf8"),
      );

      assert.equal(version.split(".")[0], major);
      assert.equal(existsSync(join(dir, "node_modules", name, "node_modules/eslint")), false);
    });

    test(`eslint ${major}: the rule tests pass`, async () => {
      const dir = folders.get(major);
      await mkdir(join(dir, "rules"), { recursive: true });
      const source = read("test/rules.test.mjs")
        .replace('"../dist/index.js"', `"${name}"`)
        .replace('"../package.json"', `"../node_modules/${name}/package.json"`);

      await writeFile(join(dir, "rules/rules.test.mjs"), source);
      const report = await node(dir, "--test-reporter=tap", "rules/rules.test.mjs");

      assert.match(report, /^# pass [1-9]\d{2,}$/m);
      assert.match(report, /^# fail 0$/m);
    });

    test(`eslint ${major}: the README config loads and reports`, async () => {
      const dir = folders.get(major);
      const [, config] = /In `eslint\.config\.js`:\n\n```js\n([\s\S]*?)```/.exec(
        read("README.md"),
      );

      await writeFile(join(dir, "eslint.config.js"), config);
      await writeFile(join(dir, "a.js"), "// TODO paginate\n/* eslint-disable */\n");
      await writeFile(
        join(dir, "lint.mjs"),
        `import { ESLint } from "eslint";
const [{ messages }] = await new ESLint().lintFiles(["a.js"]);
// A message without a rule is ESLint's own, about the unused directive.
const found = messages.filter(({ ruleId }) => ruleId);
console.log(JSON.stringify(found.map(({ ruleId, line }) => [ruleId, line])));
`,
      );

      assert.deepEqual(JSON.parse(await node(dir, "lint.mjs")), [
        ["@ramon-sg/todo-needs-issue", 1],
        ["@ramon-sg/disable-needs-reason", 2],
      ]);
    });

    test(`eslint ${major}: the types compile for a consumer`, async () => {
      const dir = folders.get(major);
      await writeFile(join(dir, "consumer.ts"), consumer);
      await writeFile(
        join(dir, "tsconfig.json"),
        JSON.stringify({ compilerOptions, files: ["consumer.ts"] }),
      );
      await node(dir, "node_modules/typescript/bin/tsc", "-p", "tsconfig.json");
    });
  }
});
