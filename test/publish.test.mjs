/** @file Tests for the publish step of the workflow, run against a fake `npm`. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { name, version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/**
 * The script of the publish step.
 * @returns {string} The lines under its `run: |`, without indentation.
 */
function publishScript() {
  const workflow = readFileSync(join(root, ".github/workflows/publish.yml"), "utf8");
  const step = /- name: Publish to npm\n +run: \|\n((?: {10}.*\n?)+)/.exec(workflow);
  assert.ok(step, "no publish step");

  return step[1].replaceAll(/^ {10}/gm, "");
}

/**
 * Runs the publish step with an `npm` that only answers and takes notes.
 * @param {string} view - Shell lines that play `npm view`.
 * @returns {{ output: string, calls: string[] }} What it printed and asked of `npm`.
 */
function publish(view) {
  const script = publishScript();
  const dir = mkdtempSync(join(tmpdir(), "ramon-sg-publish-"));
  const log = join(dir, "calls");

  try {
    writeFileSync(
      join(dir, "npm"),
      `#!/bin/sh\necho "$@" >> "${log}"\nif [ "$1" = view ]; then\n${view}\nfi\n`,
    );
    chmodSync(join(dir, "npm"), 0o755);
    const output = execFileSync("bash", ["-e", "-c", script], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
    });

    return { output, calls: readFileSync(log, "utf8").trim().split("\n") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const published = "publish --access public --provenance";

test("skips a version npm already has, and says so", () => {
  const { output, calls } = publish(`echo ${version}`);

  assert.deepEqual(calls, [`view ${name}@${version} version`]);
  assert.match(output, new RegExp(`${name}@${version} is already on npm`));
});

test("publishes a new version of a published package", () => {
  assert.equal(publish("exit 0").calls.at(-1), published);
});

test("publishes a package npm does not know", () => {
  assert.equal(publish("echo E404 >&2; exit 1").calls.at(-1), published);
});
